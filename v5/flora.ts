// What grows and lies on the island: every plant, log and loose stone is the Foliage tool's own (its recipes grown by
// its `grow`, drawn with its materials, wind and impostors). What is done here and not by the tool: putting them on
// a land that is not flat, by zone (the tool lays a scene out on a level disc), and drawing only what is near the
// walker (the tool has no culling for a wide land). See MISSING.md.
//
// Two ways of standing:
//  - the grove: trees, big stones and logs, placed once over the whole island. Far trees are the tool's impostors.
//  - the ring: ferns, fallen leaves and small shrubs, laid cell by cell round the walker as they walk.
// (The grass itself is the field in grass.ts.)
import { params, settings, quality } from './settings';
import { step, words } from './loading';
import { wind } from './wind';
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { addWind, createPlant, loadBarkPack, loadLeafPack, windSettingsOf, type Plant } from '@foliage/three';
import { grow } from '@foliage/core';
import { bakeGamePlant, prepareGameBark } from '@foliage/three/game';
import { createForest, impostorLevelAsync, withFade, FADE_ATTRIBUTE, type ForestPlacement, type ForestSpecies } from '@foliage/three/world';
import { SHADOW_REACH, type Ground } from './ground';
import type { TerrainData } from '@terrain/core';
import { growPlant } from './plants';
import { createNoise, fbm } from '@terrain/core';
import { sample, SEA, EXTENT, LAKE, type IslandMap } from './map';
import { FIELDS } from './fields';

interface Game { light: { sun: THREE.DirectionalLight }; renderer: THREE.WebGPURenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; ground: Ground; map: IslandMap; land: { data: TerrainData }; world: { clear?: (x: number, z: number, r: number) => [number, number] }; onUpdate: ((dt: number, t: number) => void)[]; [k: string]: unknown }

const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** What a place is, for deciding what grows there. */
interface Place { forest: number; hill: number; orchard: number; isle: number; plains: number; bar: number; cliff: number; beach: number; shore: number; above: number; slope: number; sand: number; dry: number; /** 0 to 1: where trees gather out on open ground. */ copse: number; /** 1 in the forest's cedar stand, and in the bamboo grove. */ cedar: number; bamboo: number; /** The fields things gather in (fields.ts). */ stones: number; tuft: number; sasa: number; ferny: number; reefy: number; kelp: number; meadow: number; /** The blue mountain, and its flower field; 1 off the paths and out of the lake; the lake's wet margin. */ mount: number; field: number; grove: number; clear: number; marsh: number; /** the margin in bands: in the shallows, the bank's first metre and a half, the damp bank behind */ wade: number; brink: number; damp: number; /** 1 where small plants may stand (off the paths, out of the water); the lake's open water. */ bare: number; pond: number; /** metres of lake water over the bed, where it is deep enough to dive (0 elsewhere) */ lakebed: number }

type Weight = (p: Place) => number;
interface Spec {
  id: string; changes?: Record<string, unknown>; detail: number;
  /** How likely one stands at a place the layer tries (the grove), or how many stand on a square metre (the ring). */
  at: Weight;
  scale: [number, number];
  /** Seed variants grown (default 1). */
  variants?: number;
  /** The radius a walker is kept out of, as a share of the plant's reach times its scale (0: walked through). */
  block?: number;
  /** Sunk into the ground by this share of its height. */
  sink?: number;
  /** Lies along the slope (fallen leaves, logs, stones). */
  flat?: boolean;
  shadow?: boolean;
  /** How far from the walker it is laid, metres (the ring; default 85). */
  reach?: number;
  /** The ring: a fuller model of the same plant for copies nearer than `until` metres. */
  close?: { detail: number; until: number };
  /** The grove: where its levels hand over, metres (the grown plant, its near form, its far form), and its near form's triangles. */
  levels?: [number, number, number]; budget?: number;
  /** The grove: its bark drawn by the tool's full bark material near the eye, not its baked picture (which is soft on a smooth, banded culm seen at arm's length). */
  sharp?: boolean;
  /** The ring: its petals give off light of this colour, this strongly (the blue mountain's flowers). */
  glow?: [string, number];
  /** The ring: a plant of the water or its edge (the others are kept out of the lake and the streams); one that floats on the lake. */
  wet?: boolean; float?: boolean;
}

const dryLand: Weight = (p) => (p.above > 3.2 && p.slope < 30 ? 1 : 0) * (1 - p.sand) * p.clear;
// (the mountain's trees hold on to steeper ground than the island's)
const highLand: Weight = (p) => (p.above > 3.2 && p.slope < 46 ? 1 : 0) * (1 - p.sand) * p.clear * p.mount;
// ---- the grove ----
// (out on the plains and hills trees stand in copses, with open ground between)
const open = (p: Place) => p.plains + 0.7 * p.hill;
// The blue mountain: blue Atlas cedar and blue spruce on its crags and round its flower field, blue juniper under them.
// (the tool's cedar grows its needles on spurs (`leafShape: 'spur'`), and below full detail each spur's card is drawn as
// a bare dark square. Grown as plain needles in tufts, as its spruce is, the squares are gone)
const CEDAR = { foliage: { leafShape: 'needle', leafSize: 0.85, leafAspect: 0.7, tufts: 3.2 } };
// A volcanic island off Japan in late autumn (JAPAN-RESEARCH.md). The forest is ginkgo, beech and cherry over dark
// camellia: each kind stands in two or three colours from lemon to deep orange, since the Foliage tool has no tint
// for one copy of a tree. Where a kind is not in the tool, the nearest of its recipes is changed to stand for it,
// and MISSING.md says which.
const wood = (p: Place) => p.forest * (1 - p.cedar) * (1 - p.bamboo);
const coast = (p: Place) => smooth(70, 6, p.shore);
const PINE = { surface: { bark: '#4a3b33', barkDeep: '#1e1612', barkAccent: '#7a665a', leaf: '#263f26' }, foliage: { newGrowth: 0, leafSize: 0.62, tufts: 3.4, needleShoots: 0.85 } };
const pines = (p: Place) => dryLand(p) * (coast(p) * (0.16 * p.cliff + 0.05 * p.beach) + 0.014 * p.hill + 0.03 * p.isle + 0.5 * p.bar);
const TREES: Spec[] = [
  // (a stand of cedar in the forest: the tool's redwood, smaller)
  { id: 'redwood', changes: { structure: { height: 26, trunkRadius: 0.5, flare: 0.5, bareTrunk: 0.5 }, surface: { bark: '#5a4034', barkDeep: '#2a1a14', barkAccent: '#7a5a48', leaf: '#274330' } }, detail: 0.3, scale: [0.5, 0.72], block: 0.05, at: (p) => dryLand(p) * 0.75 * p.forest * p.cedar },
  { id: 'ginkgo-autumn', changes: { structure: { bareTrunk: 0.42 }, surface: { autumn: '#f2cf2e' } }, detail: 0.3, scale: [0.6, 0.95], block: 0.05, at: (p) => dryLand(p) * (0.2 * wood(p) + 0.1 * p.isle + open(p) * (0.002 + 0.04 * p.copse)) },
  { id: 'ginkgo-autumn', changes: { structure: { bareTrunk: 0.5 }, surface: { autumn: '#eeb012' }, seed: 4071 }, detail: 0.3, scale: [0.6, 0.95], block: 0.05, at: (p) => dryLand(p) * (0.15 * wood(p) + 0.06 * p.isle + open(p) * 0.03 * p.copse) },
  { id: 'beech-autumn', changes: { season: 0.56, structure: { bareTrunk: 0.45 }, surface: { autumn: '#e8a418' } }, detail: 0.26, scale: [0.42, 0.62], block: 0.04, at: (p) => dryLand(p) * (0.13 * wood(p) + open(p) * 0.012 * p.copse) },
  { id: 'beech-autumn', changes: { season: 0.56, structure: { bareTrunk: 0.5 }, surface: { autumn: '#dc7a1a' }, seed: 4072 }, detail: 0.26, scale: [0.42, 0.6], block: 0.04, at: (p) => dryLand(p) * 0.07 * wood(p) },
  // (the island's own cherry in orange leaf: the tool's fruiting cherry with the fruit taken off)
  { id: 'cherry-in-fruit', changes: { season: 0.5, structure: { height: 8.5, bareTrunk: 0.45 }, foliage: { fruit: 0, leavesPerBranch: 30 }, surface: { leaf: '#c98a1e', autumn: '#e8801c', bark: '#3e2c28', barkDeep: '#1e1412' } }, detail: 0.32, scale: [0.85, 1.25], block: 0.07, at: (p) => dryLand(p) * (0.09 * wood(p) + 0.08 * p.isle + open(p) * (0.004 + 0.04 * p.copse)) },
  // (zelkova: the tool's elm, its cousin, turned gold)
  { id: 'elm', changes: { season: 0.52, surface: { leaf: '#c9a326', autumn: '#e6ac1e' } }, detail: 0.24, scale: [0.4, 0.58], block: 0.05, at: (p) => dryLand(p) * (0.03 * wood(p) + open(p) * (0.003 + 0.04 * p.copse)) },
  { id: 'japanese-maple', changes: { season: 0.58, surface: { leaf: '#b8641c', autumn: '#e0701a' } }, detail: 0.35, scale: [1.3, 2.1], block: 0.06, at: (p) => dryLand(p) * (0.035 * wood(p) + 0.03 * p.isle + open(p) * 0.015 * p.copse) },
  // (black pine, along the cliffs, the backs of the beaches and on the hills: the tool's Scots pine, darkened and
  // crooked; its stone pine for the broad flat crowns; its niwaki pine on the most open rock)
  { id: 'scots-pine', changes: { structure: { height: 11, trunkRadius: 0.34, wander: 1.3, gnarl: 1, flatTop: 0.5, bareTrunk: 0.5, crook2: 24 }, ...PINE }, detail: 0.6, variants: 2, scale: [0.7, 1.15], block: 0.05, at: (p) => 0.55 * pines(p) },
  { id: 'stone-pine', changes: { structure: { height: 9, wander: 0.9 }, ...PINE }, detail: 0.6, scale: [0.7, 1.1], block: 0.05, at: (p) => 0.3 * pines(p) },
  { id: 'cloud-pine', changes: { foliage: { needleShoots: 0.85, tufts: 4 } }, detail: 0.6, scale: [1.2, 2.0], block: 0.08, at: (p) => dryLand(p) * (coast(p) * 0.05 * p.cliff + 0.008 * p.hill + 0.3 * p.bar) },
  // (a few blue Atlas cedars stand round the mount's summit clearing; the rest of the mount is the island's own forest)
  { id: 'blue-atlas-cedar', changes: CEDAR, detail: 0.6, variants: 2, scale: [0.5, 0.9], block: 0.05, /* (the grown tree is kept to 32 m, not 14: its thinned form's needles are plainly coarser, and the change was seen from the summit's clearing; there are nine of them) */ levels: [32, 70, 130], at: (p) => dryLand(p) * (p.field > 0.04 && p.field < 0.7 ? 0.5 : 0) },
  { id: 'alder', changes: { season: 0.55, structure: { height: 7 }, surface: { leaf: '#b89a2a', autumn: '#d8b02a' } }, detail: 0.3, scale: [0.7, 1.1], block: 0.05, at: (p) => dryLand(p) * 0.02 * p.hill * (0.3 + p.copse) },
];
// (a bamboo grove is one thick stand of tall timber bamboo, green culms a hand thick with their leaves high up: its
// own layer, close-set, at the forest's edge. The tool's giant bamboo, grown at nearly full detail so that it is as
// full near the eye as its far forms are.)
const BAMBOO: Spec[] = [
  { id: 'giant-bamboo', sharp: true, levels: [16, 50, 140], budget: 10000, changes: { structure: { height: 14, culms: 10, radius: 0.1, arch: 0.22, spread: 1.1, branches: 0.75, nodes: 34 }, foliage: { leavesPerBranch: 18 }, surface: { bark: '#70784a', barkDeep: '#3c4228', barkAccent: '#a8a57e', leaf: '#6f773c' } }, detail: 1, variants: 3, scale: [0.8, 1.15], block: 0.12, at: (p) => dryLand(p) * 0.9 * p.bamboo },
];

// (shrubs: dark glossy evergreens under the forest and along the coast, low and in the trees' shade; none in flower
// but the camellia, sparingly)
const SHRUBS: Spec[] = [
  { id: 'camellia', changes: { foliage: { panicles: 10 }, surface: { leaf: '#1f2e18' } }, detail: 0.3, scale: [0.8, 1.5], at: (p) => dryLand(p) * (0.04 * wood(p) + 0.03 * p.isle + coast(p) * 0.02 * p.cliff) * (0.3 + 0.7 * p.ferny) },
  { id: 'cherry-laurel', changes: { structure: { height: 1.5 }, surface: { leaf: '#243a1c' } }, detail: 0.3, scale: [0.7, 1.3], at: (p) => dryLand(p) * coast(p) * (0.09 * p.cliff + 0.03 * p.beach) * p.ferny },
  { id: 'azalea', changes: { foliage: { blossom: 0, panicles: 0 }, surface: { leaf: '#7a4e1e' } }, detail: 0.3, scale: [0.8, 1.4], at: (p) => dryLand(p) * 0.09 * p.hill * p.sasa },
  { id: 'hydrangea', changes: { season: 0.7, surface: { petal: '#a8703a', leaf: '#8a7a2e' } }, detail: 0.3, scale: [0.8, 1.3], at: (p) => dryLand(p) * (0.012 * wood(p) + 0.02 * p.isle) },
  { id: 'blue-star-juniper', detail: 0.3, scale: [1.2, 2.4], at: (p) => dryLand(p) * 0.12 * p.field },
  { id: 'hazel', changes: { season: 0.56, structure: { height: 1.6 }, surface: { leaf: '#c2a22a', autumn: '#dcae20' } }, detail: 0.25, scale: [0.6, 1.0], at: (p) => dryLand(p) * open(p) * 0.06 * p.copse * p.tuft },
];

const ORCHARD: Spec[] = [
  { id: 'persimmon-in-fruit', levels: [26, 70, 150], budget: 14000, changes: { season: 0.5, structure: { height: 5 }, foliage: { fruit: 260, fruitSize: 0.045, leavesPerBranch: 5 }, surface: { leaf: '#b8801e', autumn: '#e08a18' } }, detail: 0.5, variants: 2, scale: [1.25, 1.6], block: 0.12, at: () => 0.72 },
  { id: 'orange-tree', changes: { structure: { height: 3.4 }, foliage: { fruit: 220, fruitSize: 0.04 }, surface: { leaf: '#2c4a20' } }, detail: 0.5, scale: [1.2, 1.5], block: 0.12, at: () => 0.28 },
];
// (Foliage's own logs and a few mossed stones; the island's rock is Crag's, in rock.ts)
const SOLIDS: Spec[] = [
  // (the forest's mossed stones are Crag's now: rock.ts)
  { id: 'fallen-log', detail: 0.6, scale: [1.3, 2.2], block: 0, sink: 0.12, flat: true, at: (p) => dryLand(p) * 0.03 * p.forest },
  { id: 'mossy-log', changes: { surface: { moss: 0.22, mossColour: '#4f4a22' } }, detail: 0.6, scale: [1.2, 2], block: 0, sink: 0.12, flat: true, at: (p) => dryLand(p) * 0.02 * p.forest },
  { id: 'old-stump', changes: { surface: { moss: 0.2, mossColour: '#4f4a22' } }, detail: 0.6, scale: [1, 1.7], block: 0.6, at: (p) => dryLand(p) * 0.016 * p.forest },
  // (driftwood lies at the top of the tide, in the stone banks)
  { id: 'driftwood-root', changes: { surface: { bark: '#6a6258' } }, detail: 1, scale: [1, 1.8], block: 0, sink: 0.15, flat: true, at: (p) => p.sand * p.stones * (p.above > 1.0 && p.above < 2.2 ? 0.03 : 0) },
  { id: 'driftwood-branch', changes: { surface: { bark: '#6a6258' } }, detail: 1, scale: [1, 1.6], block: 0, sink: 0.05, flat: true, at: (p) => p.sand * (p.above > 0.8 && p.above < 1.3 ? 0.03 : 0) },
];
// ---- the ring ----
// (the sea's plants stand wholly under water: each kind only where the water is deeper than it is tall, and none in
// the surf's reach, where waves would tear it out)
const sunk = (p: Place, top: number, bottom: number) => (p.above < top && p.above > bottom ? 1 : 0);
// (with fewer ground plants set (settings.ts) the flowers, fungi and the small things of the sea bed are left out, and
// what is left is drawn seven tenths as far: fewer kinds to grow at the load and fewer draws a frame)
// (and with the least, the phone's, under half as far)
const FEWER = settings.plants !== 'all', NEARER = settings.plants === 'least' ? 0.45 : FEWER ? 0.7 : 1;
const LEFT_OUT = new Set(['bluebell', 'wood-anemone', 'gentian', 'delphinium', 'grape-hyacinth', 'chrysanthemum', 'marsh-marigold', 'chanterelle', 'twig-scatter', 'yellow-flag', 'pondweed', 'hornwort', 'water-milfoil', 'sargassum', 'oarweed', 'bull-kelp', 'coralline-crust', 'sea-urchin', 'starfish', 'sea-anemone', 'tree-coral', 'sea-fan', 'dulse']);
const SEA_REACH = 52 * NEARER;
const RING_ALL: Spec[] = [
  // the forest floor: a carpet of the ginkgo's leaves, ferns turned bronze in drifts, twigs and gold mushrooms
  { id: 'ginkgo-litter', detail: 0.12, close: { detail: 0.35, until: 14 }, variants: 2, scale: [1.1, 1.9], flat: true, reach: 66, at: (p) => p.dry * (0.2 * p.forest + 0.06 * p.isle) },
  { id: 'leaf-scatter', changes: { surface: { leaf: '#c99420', autumn: '#dba41c' } }, detail: 0.12, close: { detail: 0.35, until: 14 }, scale: [1, 1.7], flat: true, reach: 66, at: (p) => p.dry * (0.1 * p.forest + 0.03 * p.isle + 0.02 * p.orchard) },
  { id: 'holly-fern', changes: { surface: { leaf: '#7a702a' } }, detail: 0.25, scale: [0.9, 1.5], reach: 66, at: (p) => p.dry * (0.16 * p.forest + 0.06 * p.isle) * p.ferny },
  { id: 'dry-bracken', detail: 0.06, close: { detail: 0.2, until: 16 }, variants: 2, scale: [0.9, 1.5], reach: 95, at: (p) => p.dry * (0.09 * p.forest + 0.05 * p.isle + 0.04 * p.plains + 0.05 * p.hill) * p.ferny * (1 - p.tuft) },
  { id: 'twig-scatter', detail: 0.4, scale: [1, 1.6], flat: true, reach: 40, at: (p) => p.dry * 0.04 * p.forest },
  { id: 'chanterelle', detail: 0.5, scale: [1.2, 2], reach: 30, at: (p) => p.dry * 0.03 * p.forest * p.ferny },
  // the open ground: pampas grass in drifts (susuki: the tool's pampas, taller, dried, with smaller, fuller plumes),
  // and dwarf bamboo in carpets on the hills, turned straw-olive
  { id: 'pampas', changes: { structure: { height: 1.7, dryness: 0.8, seedHeads: 34, density: 700, plume: 0.2, spikeletSize: 2.2, patchRadius: 0.75 }, surface: { leaf: '#c2a550', straw: '#eadfb8' } }, detail: 0.3, variants: 3, scale: [0.9, 1.35], reach: 120, close: { detail: 0.9, until: 11 }, at: (p) => p.dry * (0.2 * p.plains + 0.12 * p.hill) * p.tuft },
  { id: 'dwarf-bamboo', changes: { surface: { leaf: '#a39a45', bark: '#a8a055' } }, detail: 0.1, close: { detail: 0.2, until: 16 }, variants: 2, scale: [1.1, 1.7], reach: 95, at: (p) => p.dry * 0.11 * p.hill * p.sasa * (1 - p.tuft) },
  // the coast: leopard plant in flower on the cliffs (the tool's marsh marigold, grown large) and gold chrysanthemum,
  // each in patches; sedge and dune grass thick along the top of the beach, where the gold grass thins into sand
  { id: 'marsh-marigold', changes: { structure: { stemHeight: 0.5, stems: 14 }, foliage: { leafSize: 0.17 }, surface: { leaf: '#3a4a22' } }, detail: 0.4, scale: [1.1, 1.7], reach: 45, at: (p) => p.dry * coast(p) * 0.12 * p.cliff * p.ferny * p.ferny },
  { id: 'chrysanthemum', changes: { structure: { stemHeight: 0.3, headSize: 0.012, petalLength: 0.008 }, surface: { petal: '#e8b414', centre: '#d89a10', leaf: '#6a6a3a' } }, detail: 0.4, scale: [1, 1.5], reach: 45, at: (p) => p.dry * smooth(30, 4, p.shore) * 0.14 * p.cliff * p.ferny * p.ferny },
  { id: 'sedge', changes: { structure: { dryness: 0.8 }, surface: { leaf: '#b8a04a', straw: '#d2bb68' } }, detail: 0.25, variants: 2, scale: [0.9, 1.5], reach: 95, at: (p) => (p.above > 2.0 && p.above < 4.6 ? 0.2 * p.sand * (0.25 + 0.75 * p.ferny) * (1 - p.stones) : 0) },
  { id: 'dune-grass', changes: { season: 0.75, structure: { dryness: 0.85 }, surface: { leaf: '#a8984e', straw: '#d6c27a' } }, detail: 0.25, scale: [0.7, 1.1], reach: 70, at: (p) => (p.above > 2.6 && p.above < 5 ? 0.08 * p.sand * p.ferny : 0) },
  { id: 'creeping-juniper', changes: { surface: { leaf: '#4a5a34' } }, detail: 0.3, scale: [1.4, 2.4], reach: 70, at: (p) => (p.above > 3 && p.above < 5.5 ? 0.03 * p.sand * p.ferny * p.ferny : 0) },
  // the strand: one line of wrack at the tide's top
  { id: 'tide-wrack', detail: 0.3, scale: [0.5, 0.9], flat: true, reach: 60, at: (p) => p.sand * (p.above > 0.8 && p.above < 1.1 ? 0.07 : 0) },
  // (the stone banks' shingle is Crag's own cobbles: rock.ts)
  // the lake's margin, in bands from the water outward: reeds and club-rush standing in the shallows, cattail at the
  // water's edge, flag and marigold on the first of the bank, sedge on the damp ground behind
  { id: 'reeds', wet: true, changes: { structure: { dryness: 0.7 }, surface: { leaf: '#a89a4a', straw: '#d0bd78' } }, detail: 0.1, close: { detail: 0.25, until: 16 }, variants: 2, scale: [0.9, 1.4], reach: 110, at: (p) => 0.18 * (p.wade + 0.3 * p.brink) * p.ferny * p.ferny },
  { id: 'cattail', wet: true, changes: { surface: { leaf: '#8f8a40' } }, detail: 0.3, scale: [0.9, 1.3], reach: 110, at: (p) => 0.09 * (0.45 * p.wade + p.brink) * (1 - p.ferny) * p.tuft },
  { id: 'club-rush', wet: true, detail: 0.3, scale: [0.9, 1.3], reach: 90, at: (p) => 0.05 * (p.wade + 0.2 * p.brink) * p.sasa },
  { id: 'yellow-flag', wet: true, detail: 0.15, close: { detail: 0.35, until: 12 }, scale: [0.9, 1.3], reach: 80, at: (p) => 0.05 * p.brink * (1 - p.pond) },
  { id: 'marsh-marigold', wet: true, detail: 0.4, scale: [1, 1.5], reach: 60, at: (p) => 0.05 * p.brink * (1 - p.pond) * p.sasa },
  // (and behind them on the damp bank, a belt of sedge tussocks: the same sedge as the beach's top, so nothing new is grown)
  { id: 'sedge', wet: true, changes: { structure: { dryness: 0.8 }, surface: { leaf: '#b8a04a', straw: '#d2bb68' } }, detail: 0.25, variants: 2, scale: [0.8, 1.3], reach: 95, at: (p) => 0.3 * p.damp * (0.35 + 0.65 * p.ferny) },
  // (on the lake itself: a few rafts of lilies lying on the water, pondweed under it; the rest is open water)
  { id: 'water-lily', wet: true, float: true, detail: 0.4, variants: 2, scale: [1, 1.6], reach: 90, at: (p) => 0.045 * p.pond * p.ferny },
  { id: 'pondweed', wet: true, detail: 0.3, scale: [1, 1.6], reach: 50, at: (p) => 0.03 * p.pond },
  // (and on its bed, for a diver: beds of hornwort and water-milfoil gathered in patches, taller pondweed among them, bare silt between)
  { id: 'hornwort', wet: true, detail: 0.3, variants: 2, scale: [1.1, 2], reach: 55, at: (p) => (p.lakebed > 0 ? 0.17 * p.ferny : 0) },
  { id: 'water-milfoil', wet: true, detail: 0.3, variants: 2, scale: [1.2, 2.4], reach: 55, at: (p) => (p.lakebed > 0 ? 0.14 * p.sasa * (1 - 0.6 * p.ferny) : 0) },
  { id: 'pondweed', wet: true, detail: 0.3, scale: [1.6, 2.8], reach: 55, at: (p) => (p.lakebed > 0 && p.lakebed < 6 ? 0.08 * p.tuft : 0) },
  // the blue mountain: a field of pale blue stars that give off their own light, bluebells and gentians among
  // them, spires of delphinium, blue fescue for its turf, and small glowing caps in the shade
  { id: 'wood-anemone', glow: ['#1f48ff', 0.75], changes: { structure: { stemHeight: 0.26, petalLength: 0.045, petalWidth: 0.017, petalCurl: 0.3, stems: 9 }, surface: { petal: '#3f6cf5', centre: '#bcd2ff', leaf: '#3f6a6a', bark: '#4a7070' } }, detail: 0.08, close: { detail: 0.3, until: 10 }, variants: 3, scale: [1.3, 2.1], reach: 36, at: (p) => p.dry * p.field * 1.7 },
  { id: 'bluebell', glow: ['#2a44ff', 0.7], changes: { surface: { petal: '#4a5ae8', leaf: '#3f6a5a' } }, detail: 0.08, close: { detail: 0.3, until: 10 }, variants: 2, scale: [1.4, 2.2], reach: 32, at: (p) => p.dry * 1.0 * p.field },
  { id: 'gentian', glow: ['#2a4cff', 1.2], detail: 0.12, close: { detail: 0.3, until: 9 }, scale: [1.3, 2], reach: 28, at: (p) => p.dry * 0.5 * p.field },
  { id: 'delphinium', glow: ['#4a6cff', 0.9], changes: { surface: { petal: '#6f8cf5' } }, detail: 0.35, scale: [0.9, 1.3], reach: 70, at: (p) => p.dry * 0.035 * p.field * p.ferny },
  { id: 'blue-fescue', detail: 0.12, close: { detail: 0.3, until: 12 }, variants: 2, scale: [1.6, 2.6], reach: 60, at: (p) => p.dry * 0.2 * p.field },
  { id: 'grape-hyacinth', glow: ['#2a3cff', 0.6], detail: 0.15, close: { detail: 0.35, until: 9 }, scale: [1.3, 2], reach: 30, at: (p) => p.dry * p.field * 0.3 * p.tuft },
  // under the sea. Seagrass in meadows on the sand; the reef's cover of crust, urchins, anemones and coral; and kelp
  // in forests: oarweed and sugar kelp low, giant and bull kelp standing up through deep water
  { id: 'eelgrass', changes: { structure: { density: 260, patchRadius: 1.6, height: 1.0 }, surface: { leaf: '#46582c' } }, detail: 0.25, variants: 2, scale: [1, 1.5], reach: SEA_REACH, at: (p) => sunk(p, -3, -12) * (1 - p.reefy) * 0.42 * p.meadow },
  { id: 'sargassum', detail: 0.35, variants: 2, scale: [1.8, 3], reach: SEA_REACH, at: (p) => sunk(p, -3.4, -9) * (0.03 + 0.45 * p.reefy) },
  { id: 'sugar-kelp', changes: { surface: { leaf: '#8a6a22' } }, detail: 0.4, scale: [0.7, 1.1], reach: SEA_REACH, at: (p) => sunk(p, -4, -14) * (0.34 * p.kelp + 0.16 * p.reefy) },
  { id: 'oarweed', changes: { surface: { leaf: '#7a5e20' } }, detail: 0.4, scale: [0.9, 1.4], reach: SEA_REACH, at: (p) => sunk(p, -3.6, -18) * (0.45 * p.kelp + 0.2 * p.reefy) },
  { id: 'giant-kelp', detail: 0.25, variants: 2, scale: [0.45, 0.62], reach: SEA_REACH, at: (p) => sunk(p, -7.5, -60) * 0.42 * p.kelp },
  { id: 'bull-kelp', detail: 0.25, scale: [0.4, 0.55], reach: SEA_REACH, at: (p) => sunk(p, -8, -60) * 0.16 * p.kelp },
  { id: 'coralline-crust', detail: 0.5, scale: [1, 2.4], flat: true, reach: SEA_REACH, at: (p) => sunk(p, -2.5, -30) * 0.4 * p.reefy },
  { id: 'sea-urchin', changes: { surface: { bark: '#141218' } }, detail: 0.5, scale: [1.5, 2.6], flat: true, reach: 30, at: (p) => sunk(p, -2.5, -30) * (0.004 + 0.1 * p.reefy) },
  { id: 'starfish', detail: 0.5, scale: [1, 1.8], flat: true, reach: 30, at: (p) => sunk(p, -2.5, -30) * 0.008 },
  { id: 'sea-anemone', detail: 0.4, scale: [1, 1.8], reach: 30, at: (p) => sunk(p, -2.5, -20) * 0.1 * p.reefy },
  { id: 'tree-coral', changes: { surface: { bark: '#e0701e' } }, detail: 0.4, scale: [1, 2], reach: 40, at: (p) => sunk(p, -4.5, -40) * 0.13 * p.reefy },
  { id: 'sea-fan', changes: { surface: { bark: '#c8402a' } }, detail: 0.4, scale: [0.8, 1.5], reach: 40, at: (p) => sunk(p, -5, -40) * 0.09 * p.reefy },
  { id: 'table-coral', changes: { surface: { bark: '#9a8660' } }, detail: 0.4, scale: [1, 2.2], reach: 40, at: (p) => sunk(p, -4, -30) * 0.08 * p.reefy },
  { id: 'brain-coral', detail: 0.4, scale: [0.8, 1.6], reach: 40, at: (p) => sunk(p, -4, -30) * 0.05 * p.reefy },
  { id: 'dulse', detail: 0.4, scale: [1, 1.8], reach: 35, at: (p) => sunk(p, -2.8, -20) * 0.2 * p.reefy },
];
// A phone has not the memory for every kind of tree (each kind is its own models and its own pictures: with all
// twenty-seven the page held over a gigabyte, and Safari on an iPhone took it away half way through the load). So on
// the phone preset each tree stands in one colour and one form (a kind's other colours stand as its first), and the
// kinds that are few on the island are left out.
const LEAN = quality() === 'phone';
const NOT_ON_PHONE = new Set(['elm', 'alder', 'cloud-pine', 'stone-pine', 'hydrangea', 'hazel', 'azalea', 'mossy-log', 'driftwood-branch']);
const fewerKinds = (specs: Spec[]): Spec[] => {
  if (!LEAN) return specs;
  const first = new Map<string, Spec & { ats: Weight[] }>();
  for (const s of specs) {
    if (NOT_ON_PHONE.has(s.id)) continue;
    const had = first.get(s.id);
    if (had) { had.ats.push(s.at); continue; }
    const ats = [s.at], one: Spec & { ats: Weight[] } = { ...s, variants: 1, ats, at: (p) => { let sum = 0; for (const at of ats) sum += at(p); return sum; } };
    first.set(s.id, one);
  }
  return [...first.values()];
};
// (and on a phone each ground plant is one model: no second form of it, and no fuller one for the copies at the
// walker's feet, which between them were a fifth of what the page held)
const RING: Spec[] = (FEWER ? RING_ALL.filter((r) => !LEFT_OUT.has(r.id)).map((r) => (r.reach && r.reach !== SEA_REACH ? { ...r, reach: r.reach * NEARER } : r)) : RING_ALL).map((r) => (LEAN ? { ...r, variants: 1, close: undefined } : r));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export async function plantIsland(game: Game) {
  const { map, scene, renderer } = game, data = game.land.data;
  const ground = game.ground.at;
  const sand = new Float32Array(data.size * data.size), G = data.ground.length, SAND = data.ground.indexOf('sand');
  for (let c = 0; c < sand.length; c++) sand[c] = data.materials[c * G + SAND] / 255;
  const gather = createNoise(91), stands = createNoise(92), groves = createNoise(93);
  // (the cedar stand and the bamboo grove take the highest tenth or so of a slow noise: found by trying it)
  const cut = (() => { const a: number[] = [], b: number[] = [], r = rng(3); for (let i = 0; i < 6000; i++) { const x = (r() - 0.5) * EXTENT, z = (r() - 0.5) * EXTENT; a.push(fbm(stands, x / 70, z / 70, 2, 0.5)); b.push(fbm(groves, x / 55, z / 55, 2, 0.5)); } a.sort((p, q) => p - q); b.sort((p, q) => p - q); return { cedar: a[Math.floor(a.length * 0.86)], bamboo: b[Math.floor(b.length * 0.8)] }; })();
  const place = (x: number, z: number): Place => {
    const forest = sample(map.forest, x, z), hill = sample(map.hill, x, z), orchard = sample(map.orchard, x, z), isle = sample(map.isle, x, z), shore = sample(map.shore, x, z), bar = sample(map.bar, x, z), mount = sample(map.mount, x, z), lake = sample(map.lake, x, z), stream = sample(map.stream, x, z), water = (1 - smooth(0.02, 0.25, lake)) * (1 - smooth(0.05, 0.4, stream)), clear = (1 - smooth(0.05, 0.4, sample(map.verge, x, z))) * water * (1 - smooth(0.4, 0.8, sample(map.beachy, x, z))), bare = (1 - smooth(0.02, 0.3, sample(map.path, x, z))) * water * (1 - smooth(0.25, 0.6, sample(map.beachy, x, z)));
    const above = sample(data.height, x, z) - SEA, slope = sample(data.slope, x, z), sandy = sample(sand, x, z);
    const plains = shore > 0 ? Math.max(0, 1 - forest - hill - orchard - isle - bar - mount * sample(map.field, x, z)) : 0;
    // (the lake's margin: the shallows, and the bank within a few metres of the water)
    const off = Math.hypot(x - LAKE.x, z - LAKE.z), ht = sample(data.height, x, z);
    // The margin in bands, by how far a place is from the water's edge (Skyrim's grass rule: a kind grows at least or
    // at most so far from water, above it or below; before this every margin plant shared one strip and stood mixed).
    //  wade: in the water, to under half a metre deep. brink: the first metre and a half of bank, and a stream's
    //  banks. damp: the bank behind it, to seven metres back and not much over a metre above the water.
    const edge = off < LAKE.r + 22 ? sample(map.lakeEdge, x, z) : 99, over = ht - map.lakeLevel, streamside = 0.6 * sample(map.bank, x, z) * (stream < 0.05 ? 1 : 0) * (above > 0.6 ? 1 : 0);
    const wade = edge < 6 && lake > 0.02 ? smooth(map.lakeLevel - 0.45, map.lakeLevel - 0.2, ht) : 0;
    const brink = Math.max(edge < 6 && lake <= 0.02 ? smooth(1.9, 1.1, edge) * smooth(0.9, 0.2, over) : 0, streamside);
    const damp = edge < 9 && lake <= 0.02 ? smooth(0.9, 1.9, edge) * smooth(7.5, 5, edge) * smooth(1.7, 1.0, over) * smooth(-0.05, 0.1, over) : 0;
    const marsh = Math.max(wade, brink);
    // (pond: the shallows, to a diver's depth of two metres or so; lakebed: metres of water over the deep bed)
    const depth = lake > 0.5 ? map.lakeLevel - ht : 0, pond = smooth(0.25, 0.6, depth) * smooth(2.6, 1.8, depth), lakebed = depth > 1.2 ? depth : 0;
    return { forest, hill, orchard, isle, plains, bar, cliff: sample(map.cliff, x, z), beach: sample(map.beach, x, z), shore, above, slope, sand: sandy, dry: above > 2.6 && slope < (mount > 0.5 ? 44 : 34) ? (1 - smooth(0.25, 0.6, sandy)) * bare : 0, mount, field: sample(map.field, x, z), grove: sample(map.grove, x, z), clear, marsh, wade, brink, damp, bare, pond, lakebed, copse: smooth(0.12, 0.5, fbm(gather, x / 46, z / 46, 2, 0.5)), cedar: forest > 0.5 ? smooth(cut.cedar, cut.cedar + 0.03, fbm(stands, x / 70, z / 70, 2, 0.5)) : 0, bamboo: smooth(cut.bamboo, cut.bamboo + 0.03, fbm(groves, x / 55, z / 55, 2, 0.5)) * smooth(0.25, 0.5, forest) * smooth(0.97, 0.7, forest),
      stones: FIELDS.stones(x, z), tuft: FIELDS.pampas(x, z), sasa: FIELDS.sasa(x, z), ferny: FIELDS.fern(x, z), reefy: above < 0 ? Math.max(FIELDS.reef(x, z), 0.5 * Math.min(1, Math.max(sample(map.cliff, x, z), bar))) : 0, kelp: above < 0 ? FIELDS.kelp(x, z) : 0, meadow: above < 0 ? FIELDS.meadow(x, z) : 0 };
  };

  // The scanned bark and leaf packs the recipes name, loaded before anything is made.
  const barks: Record<string, Awaited<ReturnType<typeof loadBarkPack>>> = {}, leaves: Record<string, Awaited<ReturnType<typeof loadLeafPack>>> = {};
  const grown = new Map<string, ReturnType<typeof growPlant>>();
  const growOf = (spec: Spec, v: number) => {
    const key = `${spec.id}|${JSON.stringify(spec.changes ?? {})}|${spec.detail}|${v}`;
    let g = grown.get(key);
    if (!g) { const base = growPlant(spec.id, { ...spec.changes, detail: spec.detail }); g = v ? growPlant(spec.id, { ...spec.changes, detail: spec.detail, seed: ((base.recipe.seed as number) + v * 1013) >>> 0 }) : base; grown.set(key, g); }
    return g;
  };
  const [trees, bamboo, shrubs, orchard, logs] = [TREES, BAMBOO, SHRUBS, ORCHARD, SOLIDS].map(fewerKinds);
  const all = [...trees, ...bamboo, ...shrubs, ...orchard, ...logs, ...RING];
  const wanted = { bark: new Set<string>(), leaf: new Set<string>() };
  for (const [i, spec] of all.entries()) {
    await step(0.1 + 0.05 * i / all.length, `Growing ${words(spec.id)}`);
    const r = growOf(spec, 0).recipe as unknown as { surface: { barkPack?: string }; foliage?: { leafPack?: string } };
    if (r.surface.barkPack && r.surface.barkPack !== 'none') wanted.bark.add(r.surface.barkPack);
    if (r.foliage?.leafPack && r.foliage.leafPack !== 'none') wanted.leaf.add(r.foliage.leafPack);
  }
  await step(0.15, 'Loading bark and leaves');
  await Promise.all([...[...wanted.bark].map(async (n) => { barks[n] = await loadBarkPack(`${import.meta.env.BASE_URL}foliage3-assets/bark`, n).catch(() => null); }), ...[...wanted.leaf].map(async (n) => { leaves[n] = await loadLeafPack(`${import.meta.env.BASE_URL}foliage3-assets/leaf`, n).catch(() => null); })]);

  // (where the load's time goes, by kind of work, seconds: game.spent)
  const spent: Record<string, number> = {}; game.spent = spent;
  const clocked = <T,>(what: string, fn: () => T): T => { const t = performance.now(); const out = fn(); const done = () => { spent[what] = (spent[what] ?? 0) + (performance.now() - t) / 1000; }; if (out instanceof Promise) void out.then(done, done); else done(); return out; };
  const plants: Plant[] = [];
  /** A grown plant's parts, ready to be drawn many times over. */
  const made = new Map<string, { g: ReturnType<typeof growPlant>; plant: Plant; meshes: THREE.Mesh[] }>();
  const partsOf = (spec: Spec, v: number) => {
    const mk = `${spec.id}|${JSON.stringify(spec.changes ?? {})}|${spec.detail}|${v}`, had = made.get(mk);
    if (had) return had;
    const g = clocked('grow', () => growOf(spec, v)), r = g.recipe as unknown as { surface: { barkPack?: string }; foliage?: { leafPack?: string } };
    const plant = clocked('plant', () => createPlant(g.geometry, g.recipe, { bark: barks[r.surface.barkPack ?? ''] ?? null, leaf: leaves[r.foliage?.leafPack ?? ''] ?? null }));
    plants.push(plant);
    const out = { g, plant, meshes: Object.values(plant.parts).filter((m): m is THREE.Mesh => !!m) };
    made.set(mk, out);
    return out;
  };
  const compose = (x: number, y: number, z: number, yaw: number, scale: number, flat: boolean, tilt?: THREE.Vector3) => {
    _q.setFromAxisAngle(UP, yaw);
    if (flat) {
      if (tilt) _n.copy(tilt);
      else { const e = 0.7; _n.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize(); }
      _q.premultiply(_q2.setFromUnitVectors(UP, _n));
    }
    return _m.compose(_p.set(x, y, z), _q, _s.setScalar(scale));
  };
  // How a flat thing of radius R lies on ground that is not flat: the plane that fits the ground best under the whole
  // of it (not the slope at its middle alone, which on a bank that curves left the far edge of a patch of fallen
  // leaves standing in the air), that plane's height at the middle, and `off`: how far above the ground the plane
  // still stands at its worst place.
  const lain = { y: 0, off: 0, dev: 0, n: new THREE.Vector3() };
  const RING_AT = [...Array.from({ length: 6 }, (_, k) => [0.5 * Math.cos(k * 1.0472 + 0.4), 0.5 * Math.sin(k * 1.0472 + 0.4)]), ...Array.from({ length: 8 }, (_, k) => [0.95 * Math.cos(k * 0.7854), 0.95 * Math.sin(k * 0.7854)])];
  const _ys = new Float32Array(RING_AT.length + 1);
  const lie = (x: number, z: number, R: number) => {
    let sy = (_ys[0] = ground(x, z)), bx = 0, bz = 0, xx = 0;
    RING_AT.forEach(([u, w], k) => { const y = (_ys[k + 1] = ground(x + u * R, z + w * R)); sy += y; bx += u * R * y; bz += w * R * y; xx += u * u * R * R; });
    // (the rings are even all round, so the three parts of the fit come apart)
    const a = sy / _ys.length, b = bx / xx, c = bz / xx;
    let off = a - _ys[0], under = -off;
    RING_AT.forEach(([u, w], k) => { const d = a + b * u * R + c * w * R - _ys[k + 1]; off = Math.max(off, d); under = Math.max(under, -d); });
    // (`dev`: the most the ground leaves the plane either way, above it or below)
    lain.y = a; lain.off = off; lain.dev = Math.max(off, under); lain.n.set(-b, 1, -c).normalize();
    return lain;
  };
  /** The lowest ground under a thing that stands upright with a foot of radius r: where it is set, so that on a
   * slope its downhill side is in the ground too and not in the air. */
  const foot = (x: number, z: number, r: number) => { let y = ground(x, z); for (let k = 0; k < 8; k++) y = Math.min(y, ground(x + r * Math.cos(k * 0.7854), z + r * Math.sin(k * 0.7854))); return y; };

  // A build of its own for each instanced mesh that shares a tool material with others. Foliage's wind reads the
  // instance's matrix from an array written into the shader as it is built, for the one mesh being built; three r187
  // then hands that same build to every other mesh with the same material and the same kind of geometry, as long as
  // the geometry has fewer than eight attributes (it binds its own instance matrix per mesh, and takes the build to
  // be free of any one mesh). So the second pile of logs was drawn with the first pile's places: its bark went
  // elsewhere, and only the cut ends and the core (other materials) stayed. With eight attributes three makes each
  // mesh's build its own. The spare ones are never read by a shader, so they are never sent to the card.
  const ownBuild = (g: THREE.BufferGeometry) => { for (let i = 0; Object.keys(g.attributes).length < 8; i++) g.setAttribute(`spare${i}`, new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count), 1)); return g; };

  // ---- the grove: placed once ----
  const grove = Object.assign(new THREE.Group(), { stats: { triangles: 0, calls: 0, instances: 0, impostors: 0 }, barkOf: (r: { surface: { barkPack?: string } }) => barks[r.surface.barkPack ?? ''] ?? null });
  grove.name = 'grove';
  const solids = new THREE.Group(); solids.name = 'solids';
  const blocks: [number, number, number][] = [];
  const taken = new Map<number, [number, number, number][]>(), tkey = (x: number, z: number) => Math.floor(x / 12) * 4096 + Math.floor(z / 12);
  const free = (x: number, z: number, r: number) => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const [ox, oz, or] of taken.get(tkey(x + dx * 12, z + dz * 12)) ?? []) if (Math.hypot(ox - x, oz - z) < r + or) return false;
    return true;
  };
  const take = (x: number, z: number, r: number) => { const k = tkey(x, z); let l = taken.get(k); if (!l) taken.set(k, (l = [])); l.push([x, z, r]); };
  const lists = new Map<string, { spec: Spec; v: number; at: number[] }>();
  const woods: ForestSpecies[] = [], stood: ForestPlacement[] = [];
  // (where each kind of tree stands and how tall and wide it is: for the traced sun shadow's picture of the canopy, trace.ts)
  const crowns: { positions: Float32Array; scale: Float32Array; count: number; height: number; reach: number }[] = [];
  const layer = async (span: [number, number, string], specs: Spec[], spacing: number, seed: number, into: THREE.Group, opts: { rows?: number; where?: Weight } = {}) => {
    const [from, to, verb] = span;
    await step(from, verb === 'Setting' ? 'Setting stones and logs' : 'Marking out the ground');
    let made = 0;
    const rand = rng(seed), half = EXTENT / 2 - 30, cos = Math.cos(opts.rows ?? 0), sin = Math.sin(opts.rows ?? 0);
    for (let gz = -half; gz < half; gz += spacing) for (let gx = -half; gx < half; gx += spacing) {
      const jitter = opts.rows !== undefined ? 0.18 : 0.9;
      const ux = gx + (rand() - 0.5) * spacing * jitter, uz = gz + (rand() - 0.5) * spacing * jitter, x = ux * cos - uz * sin, z = ux * sin + uz * cos, pick = rand(), size = rand(), yaw = rand() * Math.PI * 2, vr = rand();
      if (Math.abs(x) > half || Math.abs(z) > half) continue;
      if (sample(map.shore, x, z) < -20) continue;
      const p = place(x, z);
      if (opts.where && opts.where(p) <= 0) continue;
      // (no tree, shrub, log or stone on a path or beside it, or in the water)
      if (p.clear < 0.5) continue;
      let sum = 0;
      for (const spec of specs) {
        sum += spec.at(p);
        if (pick >= sum) continue;
        const v = Math.floor(vr * (spec.variants ?? 1)), g = growOf(spec, v), scale = spec.scale[0] + (spec.scale[1] - spec.scale[0]) * size * size, reach = Math.max(0.5, g.reach * scale * (into === grove ? 0.22 : 0.7));
        if (!free(x, z, reach)) break;
        take(x, z, reach);
        // (stones and logs are gathered by the square of land they lie in, so that a square out of sight is not drawn)
        const key = `${specs.indexOf(spec)}:${seed}:${v}:${into === grove ? 0 : Math.floor((x + 500) / 125) + 8 * Math.floor((z + 500) / 125)}`;
        let l = lists.get(key);
        if (!l) lists.set(key, (l = { spec, v, at: [] }));
        l.at.push(x, z, yaw, scale);
        if (spec.block) blocks.push([x, z, Math.max(0.3, g.reach * scale * spec.block)]);
        break;
      }
    }
    const kinds = lists.size;
    for (const [key, l] of lists) {
      await step(from + (to - from) * (0.15 + 0.85 * made++ / kinds), `${verb} ${words(l.spec.id)}`);
      // (a tree's own parts are made below, by the tool's forest; only a log's or a stone's are wanted here)
      const { g, plant, meshes } = into === grove ? { g: growOf(l.spec, l.v), plant: null as never, meshes: [] } : partsOf(l.spec, l.v), n = l.at.length / 4;
      if (into === grove) {
        // A tree or shrub is the Foliage tool's own, drawn its own way: the grown plant near the eye with its baked
        // bark, then its game forms (its leaves thinned to a budget, near and far), then its impostor; and its
        // forest draws every copy, choosing levels and fading between them.
        const r = g.recipe as unknown as { kind: string; surface: { barkPack?: string }; foliage?: { leafPack?: string } }, tree = r.kind !== 'bush';
        const packs = { bark: barks[r.surface.barkPack ?? ''] ?? null, leaf: leaves[r.foliage?.leafPack ?? ''] ?? null };
        const detailed = clocked('plant', () => createPlant(g.geometry, g.recipe, (l.spec.sharp ? packs : { ...packs, barkQuality: 'baked' }) as never));
        // (the game forms are thinned from the very plant drawn near the eye. They were thinned from the recipe at
        // full detail, three times the leaves of the plant drawn here, so a tree grew thicker as it was walked away from)
        // (on a phone the thinned forms are lighter and their bark's pictures a quarter the size)
        const bake = await clocked('thin', () => bakeGamePlant(renderer as never, g.recipe, { from: g.geometry as never, plant: packs as never, nearBudget: LEAN ? (tree ? 3500 : 2000) : l.spec.budget ?? (tree ? 7500 : 4000), farBudget: LEAN ? (tree ? 1200 : 600) : tree ? 1800 : 900, ...(LEAN ? { nearBarkSize: 256, farBarkSize: 128 } : {}) }));
        // (the blue cedar's far form comes out black on WebGPU: its thinned needles lose their colour, so from 42 m to
        // 120 m the tree was a black shape that turned blue as it was walked up to. Its near form is used that far
        // instead, and its impostor is baked from that. See MISSING-V3.md.)
        const far = /cedar/.test(l.spec.id) ? bake.near : bake.farLeaf ?? bake.far;
        const levels = [{ object: detailed, until: l.spec.levels?.[0] ?? (tree ? 14 : 11) }, { object: bake.near as THREE.Object3D, until: l.spec.levels?.[1] ?? (tree ? 42 : 28) }, { object: far as THREE.Object3D, until: l.spec.levels?.[2] ?? (tree ? 120 : 70), castShadow: tree }, await clocked('impostor', () => impostorLevelAsync(renderer as never, far as THREE.Object3D, { wind: (LEAN ? (bake.near as Partial<Plant>).wind : null) ?? detailed.wind }))];
        // (and on a phone the grown tree itself is never drawn: its thinned near form stands in for it from the
        // first step, so the grown tree's model is not kept, by the page or by the graphics card)
        if (LEAN) { levels.shift(); grown.delete(`${l.spec.id}|${JSON.stringify(l.spec.changes ?? {})}|${l.spec.detail}|${l.v}`); }
        woods.push({ name: l.spec.id, levels } as ForestSpecies);
        const positions = new Float32Array(n * 3), yaw = new Float32Array(n), scale = new Float32Array(n);
        // (each tree is set on the lowest ground under its foot, so that on a slope the downhill side of its base is in
        // the ground and not in the air; at a cliff's edge by no more than a metre, or it would be sunk to the cliff's foot)
        for (let i = 0; i < n; i++) { const x = l.at[i * 4], z = l.at[i * 4 + 1], sc = l.at[i * 4 + 3]; positions.set([x, Math.max(foot(x, z, Math.max(0.45, 0.07 * g.height) * sc), ground(x, z) - Math.min(1, 0.09 * g.height * sc)) - 0.05, z], i * 3); yaw[i] = l.at[i * 4 + 2]; scale[i] = l.at[i * 4 + 3]; }
        stood.push({ count: n, positions, yaw, scale });
        crowns.push({ positions, scale, count: n, height: g.height, reach: g.reach });
        grove.stats.instances += n;
        lists.delete(key);
        continue;
      }
      for (const part of meshes) {
        const mesh = new THREE.InstancedMesh(ownBuild(part.geometry), part.material, n);
        for (let i = 0; i < n; i++) {
          const x = l.at[i * 4], z = l.at[i * 4 + 1], scale = l.at[i * 4 + 3];
          // (a log lies on the plane that fits the ground along its whole length; a stump stands on the lowest ground under it)
          const base = l.spec.flat ? lie(x, z, g.reach * scale).y : Math.max(foot(x, z, Math.max(0.3, 0.6 * g.reach * scale)), ground(x, z) - 0.5);
          mesh.setMatrixAt(i, compose(x, base - (l.spec.sink ?? 0) * g.height * scale - 0.04, z, l.at[i * 4 + 2], scale, !!l.spec.flat, l.spec.flat ? lain.n : undefined));
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.name = part.name; mesh.castShadow = l.spec.shadow ?? true; mesh.receiveShadow = true; mesh.frustumCulled = into !== grove;
        if (into !== grove) { mesh.computeBoundingSphere(); mesh.userData.middle = mesh.boundingSphere!.center.clone(); }
        mesh.customDepthMaterial = part.customDepthMaterial;
        mesh.userData.grown = [g.recipe, g.geometry, plant.wind];
        into.add(mesh);
        grove.stats.calls++; grove.stats.triangles += (part.geometry.index!.count / 3) * n;
      }
      grove.stats.instances += n;
      lists.delete(key);
    }
  };
  await layer([0.16, 0.18, 'Setting'], logs, 5, 11, solids);
  await layer([0.18, 0.32, 'Planting'], orchard, 6.2, 12, grove, { rows: 0.5, where: (p) => (p.orchard > 0.55 && p.above > 3 ? 1 : 0) });
  await layer([0.32, 0.76, 'Planting'], trees, 4, 13, grove, { where: (p) => (p.orchard < 0.3 ? 1 : 0) });
  await layer([0.76, 0.8, 'Planting'], bamboo, 2.3, 16, grove);
  await layer([0.8, 0.91, 'Planting'], shrubs, 3.6, 14, grove, { where: (p) => (p.orchard < 0.3 ? 1 : 0) });
  scene.add(solids);
  await step(0.91, 'Baking the bark');
  // (the grown trees' bark, baked ahead; a phone draws no grown tree)
  if (!LEAN) await clocked('bark', () => prepareGameBark(renderer as never, woods.map((w) => w.levels[0].object)));
  await step(0.92, 'Standing the forest');
  // The far trees, baked. Foliage's forest chooses every tree's level on every frame and fills each level's buffers
  // again, the trees across the island too, which only ever show its last level (the impostor: one picture of the
  // tree). Skyrim keeps its far trees as a fixed list for each block of land, drawn as they are (its .BTT files), and
  // only the trees in the loaded cells are chosen one by one. So here: the tool's forest stops at FAR_FROM metres
  // (its impostor level is given an end), and past that each kind is one fixed batch of its impostors, made once,
  // with every tree of the kind in it. The island is a kilometre across, which is one of Skyrim's far blocks, so
  // there is one batch a kind and not a grid of them. A copy nearer the eye than FAR_FROM is folded to a point in
  // the shader (the tool's forest is drawing that tree), by a place handed in beside each copy; nothing is chosen
  // or sent on a frame. The batch wears the tool's own impostor material, copied field for field (three's own
  // clone of a node material drops what the tool sets on it), with only its place wrapped. (?fartrees=0: the
  // tool's forest draws every tree at every distance, as before.)
  // (with lighter trees set, each tree is handed to its lighter forms at two thirds of the distance)
  // (and with the least, the phone's, at under half of it)
  const SOONER = settings.trees === 'least' ? 0.45 : settings.trees === 'lighter' ? 0.66 : 1;
  if (SOONER < 1) for (const w of woods) for (const l of w.levels as { until?: number }[]) if (l.until) l.until *= SOONER;
  const FAR_FROM = SOONER < 0.5 ? 100 : SOONER < 1 ? 130 : 190, bakeFar = params.get('fartrees') !== '0';
  if (bakeFar) for (const w of woods) { const last = w.levels[w.levels.length - 1] as { until?: number }; last.until = FAR_FROM; }
  const forest = createForest(scene, renderer as never, woods, stood, { sun: game.light.sun, band: 0.18 });
  const farTrees = new THREE.Group(); farTrees.name = 'far-trees';
  if (bakeFar && forest) {
    const eyeIs = TSL.cameraPosition as unknown as { sub(v: unknown): { length(): { greaterThan(n: number): unknown } } };
    forest.meshes.forEach((levels, k) => {
      const parts = levels[levels.length - 1] ?? [], pl = stood[k], n = pl?.count ?? 0;
      if (!n) return;
      // (each copy's place: as the tool's forest sets it, four centimetres into the ground)
      const at = new Float32Array(n * 3), mats = new Float32Array(n * 16);
      for (let i = 0; i < n; i++) {
        const x = pl.positions[i * 3], y = pl.positions[i * 3 + 1] - 0.04, z = pl.positions[i * 3 + 2];
        at[i * 3] = x; at[i * 3 + 1] = y; at[i * 3 + 2] = z;
        _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, pl.yaw?.[i] ?? 0), _s.setScalar(pl.scale?.[i] ?? 1)).toArray(mats, i * 16);
      }
      for (const src of parts) {
        const from = src.material as THREE.Material & Record<string, unknown>;
        if (!(from as { isNodeMaterial?: boolean }).isNodeMaterial || !from.positionNode) continue;
        const material = new (from.constructor as new () => THREE.Material & Record<string, unknown>)();
        for (const key of Object.keys(from)) if (!['uuid', 'id', 'version', 'userData', 'name'].includes(key) && !key.startsWith('_')) material[key] = from[key];
        material.name = 'impostor-far';
        material.userData = { wind: from.userData.wind, fwImpostor: from.userData.fwImpostor };
        const place = TSL.attribute('farAt', 'vec3') as unknown;
        material.positionNode = TSL.select(eyeIs.sub(place).length().greaterThan(FAR_FROM - 0.5) as never, from.positionNode as never, TSL.vec3(0, 0, 0) as never);
        const geometry = new THREE.BufferGeometry();
        for (const [name, a] of Object.entries(src.geometry.attributes)) if (!(a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) geometry.setAttribute(name, a);
        geometry.setIndex(src.geometry.index);
        geometry.setAttribute('farAt', new THREE.InstancedBufferAttribute(at, 3));
        const mesh = new THREE.InstancedMesh(geometry, material, n);
        (mesh.instanceMatrix.array as Float32Array).set(mats); mesh.instanceMatrix.needsUpdate = true;
        mesh.name = `far-${woods[k].name}`; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = src.receiveShadow;
        farTrees.add(mesh);
      }
    });
    scene.add(farTrees);
  }
  game.farTrees = farTrees;
  await step(0.93, 'Scattering the forest floor');
  game.stands = crowns;
  game.grove = grove; game.forest = forest; game.woods = woods.map((w, i) => ({ name: w.name, count: stood[i].count, at: [stood[i].positions[0], stood[i].positions[2]] }));

  // (the walker goes round trunks and stones)
  const hash = new Map<number, [number, number, number][]>(), hkey = (x: number, z: number) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
  for (const b of blocks) { const k = hkey(b[0], b[1]); let l = hash.get(k); if (!l) hash.set(k, (l = [])); l.push(b); }
  game.world.clear = (x, z, radius) => {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const [ox, oz, or] of hash.get(hkey(x + dx * 8, z + dz * 8)) ?? []) {
      const d = Math.hypot(x - ox, z - oz), min = or + radius;
      if (d < min && d > 1e-4) { x = ox + ((x - ox) / d) * min; z = oz + ((z - oz) / d) * min; }
    }
    return [x, z];
  };

  // ---- the ring: laid as the walker goes ----
  // (On WebGPU Foliage's plant materials cost about four times what they do on WebGL for the same triangles, and a
  // ring kind drawn whole to its full reach made the summit's clearing 11.8 million triangles and 100 ms a frame. So
  // the heavy kinds have two forms, as the pampas had: the full one within a few strides of the eye, and a lighter
  // one, grown at a third of the detail, from there out, each handing over to the other by dither.)
  const CELL = 8, REACH = 85 * NEARER, FURTHEST = Math.max(REACH, ...RING.map((r) => r.reach ?? 0)), /* (WebGPU allows a shader sixteen inputs a vertex. Up to 1,024 copies, Foliage's node materials read each copy's matrix from a buffer; over that they take it as four more inputs, which with a leaf's own puts it over the limit and the mesh is not drawn. No kind of ring plant has stood more than about 800 at once.) */ MOST = 1024, CLOSE = 400;
  // A small plant's stem wears Foliage's bark material, which on WebGPU is dear out of all proportion to a stem a few
  // pixels wide: the stems of the summit's flowers alone were 26 ms of a frame (asking it to leave out its relief march
  // made no difference). So in the ring a stem is a plain material in the recipe's own bark colour, in Foliage's own
  // wind so that it still moves with its leaves. Stones, stumps and logs keep the tool's bark.
  const stems = new Map<THREE.Material, THREE.Material>();
  const stemOf = (part: THREE.Mesh, g: ReturnType<typeof growPlant>, plant: Plant): THREE.Material => {
    const was = part.material as THREE.Material;
    if (was.constructor.name !== 'BarkNodeMaterial') return was;
    let plain = stems.get(was);
    if (!plain) { const colour = (g.recipe as unknown as { surface: { bark?: string } }).surface.bark ?? '#5a4a3a'; plain = addWind(new THREE.MeshStandardNodeMaterial({ color: colour, roughness: 0.9, metalness: 0 }), plant.wind, windSettingsOf(g.geometry as never, g.recipe as never)); stems.set(was, plain); }
    return plain;
  };
  // Two ring kinds that are the same plant grown the same way (the beach's sedge and the lake margin's) are handed the
  // same parts (partsOf keeps one of each), and so the same geometry. Each kind hangs its own list of fades on its
  // geometry, so the second kind's list took the place of the first's, and the first kind's plants were drawn by the
  // other's fades: stippled or gone, for no reason of their own (the owner's recording of 4 December: the sedge on the
  // black sand, after the lake's sedge was added). A geometry that already carries a fade is given a twin for the
  // next kind: the same buffers, its own fade.
  const own = (g: THREE.BufferGeometry) => {
    if (!g.getAttribute(FADE_ATTRIBUTE)) return g;
    const o = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(g.attributes)) if (name !== FADE_ATTRIBUTE) o.setAttribute(name, attribute);
    o.setIndex(g.index);
    for (const group of g.groups) o.addGroup(group.start, group.count, group.materialIndex);
    o.boundingBox = g.boundingBox; o.boundingSphere = g.boundingSphere; o.drawRange.start = g.drawRange.start; o.drawRange.count = g.drawRange.count; o.userData = g.userData;
    return o;
  };
  const ring = RING.flatMap((spec) => Array.from({ length: spec.variants ?? 1 }, (_, v) => {
    const { g, meshes, plant } = partsOf(spec, v);
    // (each copy comes in by keeping more and more of its pixels, the Foliage forest's own screen door: nothing grows)
    // (room for as many copies as this kind has ever stood at once, and no more: on WebGPU each mesh's copies are a
    // buffer the renderer looks after every frame, whatever is in it, so 115 meshes with room for 1,024 each were
    // 5 ms of the page's time standing still)
    const cap = Math.min(MOST, spec.flat || /pampas|bracken/.test(spec.id) ? 1024 : /fern|yellow-flag|reeds|pondweed|water-lily|dwarf-bamboo|sedge|eelgrass|kelp|oarweed|sargassum|bluebell|gentian|anemone|delphinium|hyacinth|fescue|chrysanthemum|marigold|hornwort|milfoil/.test(spec.id) ? 512 : 256);
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    const drawn = meshes.map((part) => {
      const geometry = own(part.geometry);
      geometry.setAttribute(FADE_ATTRIBUTE, fade);
      const mesh = new THREE.InstancedMesh(geometry, withFade(stemOf(part, g, plant)), cap);
      mesh.count = 0; mesh.visible = false; mesh.name = `ring-${spec.id}`; mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.customDepthMaterial = part.customDepthMaterial;
      scene.add(mesh);
      return mesh;
    });
    // (flowers that give off light: their petals' own material is given the light's colour to emit)
    if (spec.glow) for (const part of meshes) { const m = part.material as THREE.MeshStandardMaterial; if (/petal|flower|cap/i.test(part.name) && m.emissive) { m.emissive = new THREE.Color(spec.glow[0]); m.emissiveIntensity = spec.glow[1]; } }
    // (and the fuller model for the copies nearest the eye, where the coarse one's plume is a few broad triangles)
    let close: { drawn: THREE.InstancedMesh[]; fade: THREE.InstancedBufferAttribute } | null = null;
    if (spec.close) {
      const fine = partsOf({ ...spec, detail: spec.close.detail }, v), f = new THREE.InstancedBufferAttribute(new Float32Array(CLOSE), 1);
      if (spec.glow) for (const part of fine.meshes) { const m = part.material as THREE.MeshStandardMaterial; if (/petal|flower|cap/i.test(part.name) && m.emissive) { m.emissive = new THREE.Color(spec.glow[0]); m.emissiveIntensity = spec.glow[1]; } }
      close = { fade: f, drawn: fine.meshes.map((part) => { const geometry = own(part.geometry); geometry.setAttribute(FADE_ATTRIBUTE, f); const mesh = new THREE.InstancedMesh(geometry, withFade(stemOf(part, fine.g, fine.plant)), CLOSE); mesh.count = 0; mesh.visible = false; mesh.name = `ring-${spec.id}-close`; mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); return mesh; }) };
    }
    return { spec, v, g, drawn, fade, close, cap, tris: g.triangles };
  }));
  // (the most of each that can stand on a square metre anywhere: what a cell tries)
  const somewhere: Place[] = [];
  { const r = rng(17); for (let i = 0; i < 30000; i++) somewhere.push(place((r() - 0.5) * (EXTENT - 40), (r() - 0.5) * (EXTENT - 40))); }
  const most = RING.map((spec) => { let m = 0; for (const p of somewhere) m = Math.max(m, spec.at(p)); return m * 1.15; });
  type Cell = { mats: Float32Array[]; ranks: Float32Array[] };
  const cells = new Map<number, Cell>(), ckey = (i: number, j: number) => (i + 512) * 1024 + (j + 512);
  const fill = (i: number, j: number): Cell => {
    const rand = rng(i * 73856093 ^ j * 19349663), lists: { rank: number; m: number[] }[][] = ring.map(() => []);
    RING.forEach((spec, s) => {
      const tries = most[s] * CELL * CELL, whole = Math.floor(tries) + (rand() < tries % 1 ? 1 : 0);
      for (let k = 0; k < whole; k++) {
        const x = (i + rand()) * CELL, z = (j + rand()) * CELL, chance = rand(), size = rand(), yaw = rand() * 6.283, rank = rand(), vr = rand();
        const p = place(x, z);
        if (chance * most[s] >= spec.at(p)) continue;
        // (only the water's own plants stand in the lake and the streams; nothing stands on a path)
        if (!spec.wet && p.bare < 0.5) continue;
        if (spec.wet && sample(map.path, x, z) > 0.2) continue;
        const v = Math.floor(vr * (spec.variants ?? 1)), slot = ring.findIndex((r) => r.spec === spec && r.v === v);
        let scale = spec.scale[0] + (spec.scale[1] - spec.scale[0]) * size;
        if (spec.flat) {
          // (fallen leaves and the like: laid on the plane that fits the ground under the whole patch. Where the ground
          // curves too much for a patch that size to lie on it (its edge in the air, or its middle under the ground),
          // the patch is not left out, which thinned the bed of leaves on every bank: it is laid as a few smaller
          // patches over the same ground, each on its own plane. Half the size leaves the plane a quarter as far.)
          const R = ring[slot].g.reach, put = (px: number, pz: number, sc: number) => { lie(px, pz, R * sc); compose(px, lain.y - Math.max(0, lain.off - 0.04) + 0.015, pz, yaw, sc, true, lain.n); lists[slot].push({ rank, m: _m.toArray() }); };
          if (lie(x, z, R * scale).dev <= 0.06) put(x, z, scale);
          else {
            const small = Math.max(0.62 * scale, 0.7), n = Math.max(2, Math.min(3, Math.round((scale * scale) / (small * small)))), out = R * (scale - small * 0.6);
            for (let k = 0; k < n; k++) put(x + out * Math.cos(yaw + (k * 6.2832) / n), z + out * Math.sin(yaw + (k * 6.2832) / n), small);
          }
          continue;
        } else compose(x, spec.float ? map.lakeLevel + 0.02 : ground(x, z) - 0.03, z, yaw, scale, false);
        lists[slot].push({ rank, m: _m.toArray() });
      }
    });
    return { mats: lists.map((l) => { l.sort((a, b) => a.rank - b.rank); const out = new Float32Array(l.length * 16); l.forEach((e, k) => out.set(e.m, k * 16)); return out; }), ranks: lists.map((l) => Float32Array.from(l, (e) => e.rank)) };
  };
  let lastX = NaN, lastZ = NaN, wasDry = true;
  // A cell is filled the first time the ring comes near it, and filling one is dear where much grows (every try of
  // every kind asks the map what the ground is like there: some 20 ms for a cell of the mount's flower field). It was
  // done on the spot, a whole row of cells at once as the walker crossed into new ground: the owner's recorded runs
  // froze for half a second at the same places each time, and never on a second pass. Now a few milliseconds of each
  // frame go on filling cells, the nearest first and a little way beyond the ring's reach, and the ring is laid from
  // what is filled: a cell not yet filled lies at the ring's rim, where its plants would still be coming in from nothing.
  const AHEAD = 24, FILL_MS = 3;
  let filledNear = false, lastLaid = 0;
  const fillSome = (cx: number, cz: number, ms: number) => {
    const until = performance.now() + ms, R = FURTHEST + AHEAD, todo: [number, number, number][] = [];
    for (let j = Math.floor((cz - R) / CELL); j <= Math.floor((cz + R) / CELL); j++) for (let i = Math.floor((cx - R) / CELL); i <= Math.floor((cx + R) / CELL); i++) {
      const d = Math.hypot((i + 0.5) * CELL - cx, (j + 0.5) * CELL - cz);
      if (d <= R + CELL && !cells.has(ckey(i, j))) todo.push([d, i, j]);
    }
    todo.sort((a, b) => a[0] - b[0]);
    for (const [d, i, j] of todo) { if (performance.now() >= until) return; cells.set(ckey(i, j), fill(i, j)); if (d <= FURTHEST + CELL) filledNear = true; }
  };
  // (from above, the sea closes over by 46 m (sea.ts), so sea plants further off than that are not laid until the eye is under water)
  const firstSea = RING.findIndex((r) => r.id === 'eelgrass'), DRY_REACH = 40;
  // Each plant of the ring has its own distance at which it comes in, and grows from nothing over the last stretch of
  // it: so the ring's edge is a thinning, and nothing appears a cell at a time.
  const near: [number, number, number][] = [];
  // (how far each kind is drawn just now. Where a kind has more copies in reach than it has room for (1,024: fallen
  // leaves on broken ground), it is drawn less far, so that its furthest still come in a pixel at a time and are not
  // cut off whole; it is let out again as there is room.)
  const drawnTo = ring.map((r) => r.spec.reach ?? REACH);
  const lay = (cx: number, cz: number, dry = true) => {
    // (laid again once the eye has gone a stride: every laying sends every kind's copies to the graphics card afresh)
    // (or once a cell within reach has been filled since, but not more than four times a second)
    const first = Number.isNaN(lastX), now = performance.now();
    if (Math.hypot(cx - lastX, cz - lastZ) < 1 && dry === wasDry && !(filledNear && now - lastLaid > 250)) return;
    wasDry = dry; filledNear = false; lastLaid = now;
    const reachOf = (spec: Spec) => { const r = spec.reach ?? REACH; return dry && RING.indexOf(spec) >= firstSea ? Math.min(r, DRY_REACH) : r; };
    lastX = cx; lastZ = cz;
    const counts = ring.map(() => 0), nears = ring.map(() => 0), i0 = Math.floor((cx - FURTHEST) / CELL), i1 = Math.floor((cx + FURTHEST) / CELL), j0 = Math.floor((cz - FURTHEST) / CELL), j1 = Math.floor((cz + FURTHEST) / CELL);
    // (the cells nearest the eye first: a kind that has more copies in reach than it has room for then loses its
    // furthest, where they are coming in a pixel at a time anyway. Taken row by row, it lost whole cells on one side
    // of the walker, and patches of leaves went out a few steps ahead: the owner's recording of 2 December.)
    near.length = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot((i + 0.5) * CELL - cx, (j + 0.5) * CELL - cz); if (d <= FURTHEST + CELL) near.push([d, i, j]); }
    near.sort((a, b) => a[0] - b[0]);
    const full = ring.map(() => 0);
    for (const [mid, i, j] of near) {
      const key = ckey(i, j);
      let cell = cells.get(key);
      // (the very first laying, behind the loading screen, fills what it needs there and then)
      if (!cell) { if (!first) continue; cells.set(key, (cell = fill(i, j))); }
      const far = Math.hypot((i + 0.5) * CELL - cx, (j + 0.5) * CELL - cz) - CELL;
      ring.forEach((r, s) => {
        const reach = Math.min(reachOf(r.spec), drawnTo[s]);
        if (far > reach) return;
        if (counts[s] >= r.cap && cell!.ranks[s].length && !full[s]) full[s] = mid;
        const ranks = cell!.ranks[s], mats = cell!.mats[s], out = r.drawn[0].instanceMatrix.array as Float32Array;
        for (let k = 0; k < ranks.length && counts[s] < r.cap; k++) {
          const o = k * 16, comes = reach * (0.8 + 0.2 * (1 - ranks[k])), d = Math.hypot(mats[o + 12] - cx, mats[o + 14] - cz);
          if (d >= comes) continue;
          let share = 1 - smooth(comes, comes * 0.72, d);
          const until = r.spec.close?.until ?? 0;
          if (r.close && d < until && nears[s] < CLOSE) {
            // (the two models keep opposite shares of the pixels as one hands over to the other)
            const t = smooth(until * 0.65, until, d), to = r.close.drawn[0].instanceMatrix.array as Float32Array;
            to.set(mats.subarray(o, o + 16), nears[s] * 16); (r.close.fade.array as Float32Array)[nears[s]++] = t;
            if (t <= 0) continue;
            share = -t;
          }
          const at = counts[s] * 16;
          (r.fade.array as Float32Array)[counts[s]] = share;
          for (let e = 0; e < 12; e++) out[at + e] = mats[o + e];
          out[at + 12] = mats[o + 12]; out[at + 13] = mats[o + 13]; out[at + 14] = mats[o + 14]; out[at + 15] = 1;
          counts[s]++;
        }
      });
    }
    ring.forEach((r, s) => { const first = r.drawn[0].instanceMatrix.array as Float32Array; for (const mesh of r.drawn) { if (mesh !== r.drawn[0]) (mesh.instanceMatrix.array as Float32Array).set(first.subarray(0, counts[s] * 16)); mesh.count = counts[s]; /* (a mesh with no copies is not looked at by the renderer at all) */ mesh.visible = counts[s] > 0; if (counts[s]) mesh.instanceMatrix.needsUpdate = true; } r.fade.needsUpdate = true; if (r.close) { const first = r.close.drawn[0].instanceMatrix.array as Float32Array; for (const mesh of r.close.drawn) { if (mesh !== r.close.drawn[0]) (mesh.instanceMatrix.array as Float32Array).set(first.subarray(0, nears[s] * 16)); mesh.count = nears[s]; mesh.visible = nears[s] > 0; if (nears[s]) mesh.instanceMatrix.needsUpdate = true; } r.close.fade.needsUpdate = true; } });
    ring.forEach((r, s) => { drawnTo[s] = full[s] ? Math.max(20, Math.min(drawnTo[s], full[s]) - 3) : Math.min(r.spec.reach ?? REACH, drawnTo[s] + 0.6); });
    if (cells.size > 3600) for (const [key] of cells) { const i = Math.floor(key / 1024) - 512, j = (key % 1024) - 512; if (Math.hypot((i + 0.5) * CELL - cx, (j + 0.5) * CELL - cz) > FURTHEST + 40) cells.delete(key); }
    game.ringCount = counts.reduce((a, b) => a + b, 0);
  };

  const eye = new THREE.Vector3(), sees = new THREE.Frustum(), wide = new THREE.PerspectiveCamera(), toClip = new THREE.Matrix4();
  game.onUpdate.push((_dt, t) => {
    // (the plants sway by the wind's strength now: barely in a lull, well in a gust. Their bend goes by the square of
    // this, and past about a half the slender ones are bent flat, so it is kept under that)
    for (const plant of plants) plant.update(t, 0.12 + 0.38 * wind.strength);
    const camera = game.camera;
    camera.updateMatrixWorld();
    camera.getWorldPosition(eye);
    if (!Number.isNaN(lastX)) fillSome(eye.x, eye.z, FILL_MS);
    lay(eye.x, eye.z, eye.y > SEA + 0.2);
    // (what the camera sees, and a little more each side, so that a quick turn does not find trees missing)
    wide.fov = Math.min(150, camera.fov * 1.3); wide.aspect = camera.aspect; wide.near = 0.1; wide.far = 3000; wide.updateProjectionMatrix();
    sees.setFromProjectionMatrix(toClip.multiplyMatrices(wide.projectionMatrix, camera.matrixWorldInverse));
    forest?.tick(t, 0.12 + 0.38 * wind.strength);
    for (const m of solids.children) { const mid = m.userData.middle as THREE.Vector3 | undefined; if (mid) { const d = Math.hypot(mid.x - eye.x, mid.z - eye.z); m.visible = d < 330; m.castShadow = d < 190; } }
  });
  game.block = (x: number, z: number, r: number) => { const k = hkey(x, z); let l = hash.get(k); if (!l) hash.set(k, (l = [])); l.push([x, z, r]); };
  // Pines set on the sea stacks, once Crag has built them and their tops are known (rock.ts).
  game.crown = (spots: number[][]) => {
    // (which: 0 a cloud pine for the top, 1 a small crooked black pine, 2 a tuft of dry grass)
    const KINDS: Spec[] = [
      // (they stand off shore and are never seen close, and all of them are drawn wherever the walker is: so they are light)
      { id: 'cloud-pine', changes: { foliage: { tufts: 3 } }, detail: 0.3, scale: [1, 1], at: () => 0 },
      { id: 'scots-pine', changes: { structure: { height: 5, trunkRadius: 0.16, wander: 1.6, gnarl: 1, flatTop: 0.6, bareTrunk: 0.35, crook2: 30 }, ...PINE, foliage: { newGrowth: 0, leafSize: 0.75, tufts: 2.4 } }, detail: 0.22, scale: [1, 1], at: () => 0 },
      { id: 'sedge', changes: { structure: { dryness: 0.85, height: 0.6 }, surface: { leaf: '#b8a04a', straw: '#d2bb68' } }, detail: 0.15, scale: [1, 1], at: () => 0 },
    ];
    KINDS.forEach((spec, k) => {
      const mine = spots.filter((s) => (s[5] ?? 0) === k);
      if (!mine.length) return;
      const { g, meshes } = partsOf(spec, 0);
      for (const part of meshes) {
        const mesh = new THREE.InstancedMesh(ownBuild(part.geometry), part.material, mine.length);
        mine.forEach(([x, y, z, yaw, scale], i) => mesh.setMatrixAt(i, compose(x, y, z, yaw, scale * (k === 2 ? 2.2 : 1), false)));
        mesh.name = `crown-${part.name}`; mesh.castShadow = k < 2; mesh.receiveShadow = true; mesh.frustumCulled = false;
        mesh.customDepthMaterial = part.customDepthMaterial; mesh.userData.grown = [g.recipe];
        scene.add(mesh);
      }
    });
  };
  game.flora = { plants, grove, solids, ring, blocks, forest };
  game.probe = (id: string, changes = {}) => { const g = growPlant(id, changes); return { id, tris: g.triangles, h: +g.height.toFixed(2), reach: +g.reach.toFixed(2) }; };
}
