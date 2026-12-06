// The island's rock: all of it the Stone-Cliff Generator's (Crag's), built from its own recipes off the page's thread
// while the island is already walkable. Columnar basalt walls face the sea under the cliffs, as before; and now its
// sea rocks: stacks off the cliffs (with a pine set on each: flora.ts), skerries and clinker lava at the water's edge,
// column groups at the cliffs' feet, banks of rounded boulders on the beaches with their tide marks, and under the
// sea boulders, drowned columns, pillow lava and an arch to swim through.
//
// Crag can now stand rock from a mask (standMask) and draw many copies (standMany). The walls' places are still
// worked out here from the map's cliff lines, and the copies drawn by levels.ts, as in the first island: the mask
// stands a kit along a contour and this island's cliffs are a drawn line with a strength, not a contour.
import { params, settings, quality } from './settings';
import * as THREE from 'three/webgpu';
import { dress, kitOf, normalise, type Recipe, type Rock } from '@crag/core';
import { FIELDS } from './fields';
import { createFoot, createRock, createScatter, standMany, type Many, type Scatter } from '@crag/three';
import type { RockLook } from './rocklook';
import { sample, CELL, EXTENT, LAKE, SEA, SIZE, type IslandMap } from './map';

const files = import.meta.glob('@crag/rocks/*/*/recipe.json', { eager: true, import: 'default' }) as Record<string, { id: string; surface?: object }>;
const RECIPES: Record<string, { id: string; surface?: object; form?: object }> = {};
for (const r of Object.values(files)) RECIPES[r.id] = r;
type Layers = { break?: object; weather?: object; seed?: number };
const recipeOf = (id: string, surface: object = {}, form: object = {}, more: Layers = {}) => { const r = RECIPES[id] as (typeof RECIPES)[string] & Layers; if (!r) throw new Error(`Crag has no rock called ${id}`); return normalise({ ...r, surface: { ...r.surface, ...surface }, form: { ...r.form, ...form }, break: { ...r.break, ...more.break }, weather: { ...r.weather, ...more.weather }, ...(more.seed ? { seed: more.seed } : {}) } as never); };

// A built rock is kept in the browser's own store, so that only the first visit waits for Crag to build it (a full
// build takes tens of seconds; Crag keeps none itself).
// The rock's baked maps are 1,024 pixels a side. At 2,048 the island's rock was about 9 GB of pictures on the graphics
// card and 985 MB cooked, too much for the site on GitHub Pages and for most visitors' machines (5 December). A
// quarter of that now. ?rockmap=2048 has the finer rock (its cooked files, if kept, are in cooked-v5/rock-2048/).
const MAP = Math.min(4096, Math.max(256, Number(params.get('rockmap')) || (settings.rock === 'small' ? 256 : 1024)));
const STORE = 'island-crag', VERSION = MAP === 2048 ? 'v5-1' : `v5-1:m${MAP}`;
const store = () => new Promise<IDBDatabase | null>((resolve) => { try { const open = indexedDB.open(STORE, 1); open.onupgradeneeded = () => open.result.createObjectStore('rocks'); open.onsuccess = () => resolve(open.result); open.onerror = () => resolve(null); } catch { resolve(null); } });
const kept = async (key: string) => { const db = await store(); if (!db) return null; return new Promise<Rock | null>((resolve) => { const get = db.transaction('rocks').objectStore('rocks').get(key); get.onsuccess = () => resolve((get.result as Rock) ?? null); get.onerror = () => resolve(null); }); };
const keep = async (key: string, rock: Rock) => { const db = await store(); if (!db) return; try { db.transaction('rocks', 'readwrite').objectStore('rocks').put(rock, key); } catch { /* (a full store only means the next visit builds again) */ } };

// (a few at a time, so that the page keeps a core to draw with)
let busy = 0; const queue: (() => void)[] = [], MOST = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));
const turn = () => new Promise<void>((go) => { if (busy < MOST) { busy++; go(); } else queue.push(go); });
// Cooked rock. The store above is one browser's: a first visit in any other browser, or after its data is cleared,
// built all the rock again (a minute and a half to three). Skyrim ships everything built; so the built rock can be
// saved once to files under `public/cooked-v5/rock/` (one a rock, gzipped: about 10 MB each from 89 MB) and a browser
// with nothing kept reads those in place of building. A file is named by a hash of the rock's key (the store's
// version, its whole recipe, its piece and its detail), so a rock whose recipe has changed finds no file and is
// built as before. To cook: `python3 v5/cook-receiver.py`, then open the island with `?cook` (cook.md).
// (?rockfiles=0 does not read the files; ?rockstore=0 does not read or write the browser's store, for testing them)
const COOKED = `${import.meta.env.BASE_URL}cooked-v5/rock${MAP === 1024 ? '' : `-${MAP}`}/`, query = params;
// (a phone keeps no rock in the browser's store: the store's copy is made while the page still holds its own, twice
// the memory at the load's fullest, and the files are in the browser's own cache after a first visit anyway)
const LEAN = quality() === 'phone';
const useStore = query.get('rockstore') !== '0' && !LEAN, useFiles = query.get('rockfiles') !== '0';
const nameOf = async (key: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
let listed: Promise<Set<string>> | null = null;
const cookedList = () => (listed ??= fetch(`${COOKED}index.json`, { cache: 'no-cache' }).then(async (r) => new Set<string>(r.ok && /json/.test(r.headers.get('content-type') ?? '') ? ((await r.json()) as string[]) : [])).catch(() => new Set<string>()));
/** A built rock as one run of bytes: a header (the rock, with each array's kind and place in its stead) and the arrays after it. */
const packRock = (rock: Rock): BlobPart[] => {
  const arrays: Uint8Array[] = []; let at = 0;
  const walk = (v: unknown): unknown => {
    if (ArrayBuffer.isView(v)) { const a = v as Uint8Array, n = a.byteLength, here = at; arrays.push(new Uint8Array(a.buffer, a.byteOffset, n)); const pad = (8 - (n % 8)) % 8; if (pad) arrays.push(new Uint8Array(pad)); at += n + pad; return { $: v.constructor.name, at: here, n }; }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, w]) => [k, walk(w)]));
    return v;
  };
  const head = new TextEncoder().encode(JSON.stringify(walk(rock))), pad = (8 - ((4 + head.length) % 8)) % 8;
  return [new Uint32Array([head.length]), head, new Uint8Array(pad), ...arrays] as BlobPart[];
};
const KINDS_OF: Record<string, new (b: ArrayBuffer) => ArrayBufferView> = { Float32Array, Uint32Array, Uint16Array, Uint8Array, Int32Array, Int16Array, Int8Array, Float64Array, Uint8ClampedArray };
const unpackRock = (bytes: ArrayBuffer): Rock => {
  const n = new Uint32Array(bytes, 0, 1)[0], from = 4 + n + ((8 - ((4 + n) % 8)) % 8);
  // (each array gets a buffer of its own: kept in the store as views of one buffer, every one would carry the whole of it)
  const back = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(back);
    if (v && typeof v === 'object') { const o = v as { $?: string; at?: number; n?: number }; if (o.$ && KINDS_OF[o.$]) return new KINDS_OF[o.$](bytes.slice(from + o.at!, from + o.at! + o.n!)); return Object.fromEntries(Object.entries(v).map(([k, w]) => [k, back(w)])); }
    return v;
  };
  return back(JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n)))) as Rock;
};
let reading = 0; const waiting: (() => void)[] = [];
const gate = async () => { while (reading >= 2) await new Promise<void>((go) => waiting.push(go)); reading++; };
const cooked = async (key: string): Promise<Rock | null> => {
  try {
    if (!useFiles) return null;
    const name = await nameOf(key);
    if (!(await cookedList()).has(name)) return null;
    // (on a phone two files at a time: each is held three times over while it is unpacked, and all of them at once
    // was several hundred megabytes for a moment)
    if (LEAN) await gate();
    try {
      const got = await fetch(`${COOKED}${name}.rock`);
      if (!got.ok || !got.body) return null;
      return unpackRock(await new Response(got.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    } finally { if (LEAN) { reading--; waiting.shift()?.(); } }
  } catch (err) { console.warn('A cooked rock could not be read; it is built instead:', err); return null; }
};
/** What this visit's rock came from, and the keys of all of it (for cooking). */
export const rockFrom = { store: 0, files: 0, built: 0, keys: new Set<string>() };
/** Saves every rock this visit used to files, through the receiver (`python3 v5/cook-receiver.py`). */
export const cookRock = async (say: (done: number, of: number) => void, to = 'http://127.0.0.1:5231/') => {
  const names: string[] = []; let done = 0, bytes = 0;
  for (const key of rockFrom.keys) {
    const rock = await kept(key);
    if (!rock) continue;
    const name = await nameOf(key), body = await new Response(new Blob(packRock(rock)).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const put = await fetch(`${to}${name}.rock`, { method: 'PUT', body });
    if (!put.ok) throw new Error(`the receiver refused ${name}: ${put.status}`);
    names.push(name); bytes += body.byteLength; say(++done, rockFrom.keys.size);
  }
  const put = await fetch(`${to}index.json`, { method: 'PUT', body: JSON.stringify(names) });
  if (!put.ok) throw new Error(`the receiver refused the list: ${put.status}`);
  return { rocks: names.length, bytes };
};
const buildRock = async (recipe: Recipe, piece?: string, detail?: number) => {
  const key = `${VERSION}:${JSON.stringify(recipe)}:${piece ?? ''}:${detail ?? 1}`, had = useStore ? await kept(key) : null;
  rockFrom.keys.add(key);
  if (had) { rockFrom.store++; return had; }
  const file = await cooked(key);
  if (file) { rockFrom.files++; if (useStore) void keep(key, file); return file; }
  rockFrom.built++;
  await turn();
  const rock = await new Promise<Rock>((resolve, reject) => {
    const worker = new Worker(new URL('./crag-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ rock?: Rock; error?: string }>) => { worker.terminate(); if (e.data.rock) resolve(e.data.rock); else reject(new Error(e.data.error)); };
    worker.onerror = (e) => reject(new Error(e.message));
    worker.postMessage({ recipe, piece, detail, map: MAP });
  }).finally(() => { const next = queue.shift(); if (next) next(); else busy--; });
  if (useStore) void keep(key, rock);
  return rock;
};

type Spot = { x: number; y: number; z: number; turn: number; scale: [number, number, number] };
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function standCliffs(scene: THREE.Scene, map: IslandMap, groundAt: (x: number, z: number) => number, look: RockLook, blocks?: (x: number, z: number, r: number) => void, crown?: (spots: number[][]) => void, turf?: RockLook, land?: { height: Float32Array; size: number; extent: number; colour: THREE.ColorRepresentation; renderer?: THREE.WebGPURenderer; /** where the trees stand (x, y, z each), so that no rock is set down on one */ trees?: { positions: Float32Array; count: number }[] }) {
  // (Crag's foot blend, for every rock on the island: the ground's colour up each rock from the ground's own line)
  const foot = land ? createFoot({ height: land.height, size: land.size, extent: land.extent, colour: land.colour, band: 0.4, strength: 0.92 }) : undefined;
  // The cliffs are three kinds of rock, each along its own stretches of the coast (fields.ts): columnar basalt;
  // massive jointed crag (Crag's granite kit in dark andesite); and layered ash and tuff (its canyon kit in ochre-grey).
  const KITS = [
    recipeOf('basalt-kit', { lichen: 0 }, { height: 12 }),
    recipeOf('granite-kit', { colour: '#5a5753', colourDark: '#2b2927', tintVary: 0.22, stain: 0.5, speckle: 0.15, pits: 0.3 }, { height: 12 }, { break: { rough: 0.5, loss: 0.12 }, weather: { round: 0.45, open: 0.7, recess: 0.2 } }),
    recipeOf('canyon-kit', { colour: '#7d6a50', colourDark: '#3b3128', tintVary: 0.3, bands: 0.6, stain: 0.7 }, { height: 12 }),
  ];
  const kitAt = (x: number, z: number) => (FIELDS.ash(x, z) > 0.5 ? 2 : FIELDS.crag(x, z) > 0.5 ? 1 : 0);
  const rand = rng(5);
  // Where the walls stand: along the shore line wherever the map says cliff, a wall's width apart, facing the sea.
  // Each kit gives its walls and its cap (a wall whose top rounds over and falls back into the ground behind).
  const PIECES = KITS.map((k) => kitOf(k).filter((p) => !p.name.includes('@') && (p.role === 'wall' || p.role === 'cap')).map((p) => p.name));
  const walls: Spot[][][] = PIECES.map((names) => names.map(() => [])), seen: [number, number, number][] = [];
  const half = EXTENT / 2, toSea = (x: number, z: number) => { const e = 2, dx = sample(map.shore, x - e, z) - sample(map.shore, x + e, z), dz = sample(map.shore, x, z - e) - sample(map.shore, x, z + e), l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  for (let j = 2; j < SIZE - 2; j += 2) for (let i = 2; i < SIZE - 2; i += 2) {
    const c = j * SIZE + i, d = map.shore[c];
    if (d < 0.5 || d > 2.6 || map.cliff[c] < 0.72) continue;
    const x = i * CELL - half, z = j * CELL - half, kind = kitAt(x, z), width = (KITS[kind].form as { width: number }).width;
    if (seen.some(([sx, sz, w]) => Math.hypot(sx - x, sz - z) < Math.min(w, width) * 0.68)) continue;
    seen.push([x, z, width]);
    const [sx, sz] = toSea(x, z), tall = 0.9 + 0.35 * rand(), top = Math.max(groundAt(x - sx * 3, z - sz * 3), groundAt(x - sx * 6, z - sz * 6)) + 0.4;
    // The land's own cliff is a steep slope, not a wall, so one upright row of rock either stands clear of its rim
    // or is buried at its foot. So there are two rows: one at the foot, in the water, to about two thirds of the
    // height; and behind and above it the kit's cap (a wall whose top rounds over and falls back into the ground),
    // its top level with the land and its back set into it, so no gap shows between the grass and the rock.
    const names = PIECES[kind], cap = names.indexOf('cap'), plain = cap >= 0 ? names.length - 1 : names.length, turn = Math.atan2(sx, sz), rise = top - SEA;
    const out = 1.1 + 1.5 * rand();
    walls[kind][Math.floor(rand() * plain)].push({ x: x + sx * out, y: SEA - 1.2 - 1.5 * rand(), z: z + sz * out, turn: turn + (rand() - 0.5) * 0.3, scale: [1.12 + 0.25 * rand(), Math.min(1.8, Math.max(0.45, ((rise * (0.82 + 0.2 * rand()) + 1.5) / 12) * tall)), 1 + 0.3 * rand()] });
    const back = 1.6 + 1.2 * rand(), wx = x - sx * back, wz = z - sz * back, sy = Math.min(1.2, Math.max(0.35, (rise * 0.7) / 12));
    walls[kind][cap >= 0 && rand() < 0.7 ? cap : Math.floor(rand() * plain)].push({ x: wx, y: top - 12 * sy, z: wz, turn: turn + (rand() - 0.5) * 0.25, scale: [1.12 + 0.25 * rand(), sy, 1] });
  }
  // The loose and standing rock. Each kind is tried at random places and kept where its rule holds.
  // (d: metres inland of the shore, negative at sea; h: the ground above the sea; k, bar, beach: the map's shares)
  type At = { d: number; h: number; k: number; bar: number; beach: number; stones: number; reef: number; /** metres to the nearest sea stack */ near: number; forest: number; /** which rock the cliffs are here: 0 columns, 1 crag, 2 ash */ rock: number; mount: number; field: number; slope: number; /** metres to the nearest path, to about 14 (99 past that, and for kinds that do not ask) */ way: number; /** metres to the stream's spring, and to its fall; how much a place is in the stream's water */ spring: number; fall: number; wet: number; banky: number; /** a low shore that is neither beach nor cliff: an earth bank at the water */ plain: boolean; platform: number; ledges: number; /** metres of lake water over a place (0 out of the lake) */ pond: number };
  interface Kind { id: string; in?: string; surface?: object; form?: object; more?: Layers; count: number; apart: number; size: [number, number]; where: (a: At) => boolean; y: (ground: number, s: number) => number; block?: number; crown?: boolean; squat?: number; /** stands by the stream (other rock keeps off its banks) */ brook?: boolean; /** how many different rocks of this kind are built, each from a seed of its own */ seeds?: number; turf?: boolean; /** tried all along both streams, not only at the spring and the fall */ along?: boolean; /** lies on the lake's bed */ lake?: boolean; /** stands beside a path: `way` is measured for it */ wayside?: boolean }
  // (every rock is the island's own dark basalt, with none of Crag's lichen: its bright spots read as paint here)
  const DARK = { colour: '#34322f', lichen: 0 }, BLACK = { colour: '#262524', lichen: 0 }, DROWNED = { colour: '#3a3a3c', lichen: 0 };
  const BOULDER = { width: 2.3, height: 1.45, depth: 1.9 };
  // (Crag's beach boulders are sea-worn smooth, which at this size reads as a blob: these are broken and pitted, as basalt is)
  const ROUGH: Layers = { break: { rough: 0.32, chips: 16, chipDepth: 0.55, loss: 0.08 }, weather: { round: 0.7, open: 0.25 } }, PITTED = { pits: 0.55, speckle: 0.15, tintVary: 0.3 };
  const KINDS: Kind[] = [
    // The rocks off the cliffs, after the stacks of Japan's coasts: no two alike, and none a thin spire (which the sea
    // would have brought down, and which no pine could root on). Broad rugged stacks, craggy islets, low humps, a
    // leaning slab, heaps of great boulders, an arch, and a few in the cliffs' own columns; each kind built from several
    // seeds, each copy widened and turned its own way, with turf on its ledges and pines on them (flora.ts). None is
    // undercut at the water line: drawn tall, a stack's notch stood clear of the sea and read as one rock set on another.
    { id: 'natural-arch', surface: { colour: '#4e4a46', colourDark: '#282624', varnish: 0 }, form: { depth: 5 }, count: 2, apart: 22, size: [1.1, 1.6], where: (a) => a.d < -4 && a.d > -60 && (a.k > 0.3 || a.bar > 0.3) && a.h > -5 && a.h < -1, y: (g, s) => g - 1.3 * s, block: 3.3, crown: true, turf: true, squat: -0.1 },
    { id: 'sea-stack', surface: { ...DARK, moss: 0.25, waterline: 0 }, form: { undercut: 0, width: 8, depth: 7, taper: 0.38 }, seeds: 4, count: 12, apart: 20, size: [0.9, 1.7], where: (a) => a.d < -4 && a.d > -60 && (a.k > 0.3 || a.bar > 0.3) && a.h > -5 && a.h < -1, y: (g, s) => g - 1.3 * s, block: 3.3, crown: true, turf: true, squat: -0.3 },
    { id: 'seamount-pinnacle', surface: { colour: '#4a4744', colourDark: '#262423', coralline: 0, algae: 0, silt: 0, moss: 0.25 }, form: { width: 9, depth: 8 }, seeds: 3, count: 9, apart: 26, size: [1, 1.8], where: (a) => a.d < -4 && a.d > -60 && (a.k > 0.3 || a.bar > 0.3) && a.h > -5 && a.h < -1, y: (g, s) => g - 1.3 * s, block: 3.3, crown: true, turf: true, squat: -0.15 },
    { id: 'gneiss-crag', surface: { colour: '#5e5a55', colourDark: '#2c2a28', bands: 0.4, moss: 0.3 }, form: { width: 8, depth: 6.5, height: 6 }, seeds: 3, count: 10, apart: 16, size: [1.1, 2.2], where: (a) => a.d < -3 && a.d > -70 && (a.k > 0.2 || a.bar > 0.2) && a.h > -4.6 && a.h < -0.8, y: (g, s) => g - 1.3 * s, block: 3.3, crown: true, turf: true, squat: 0.1 },
    { id: 'whaleback', surface: { ...DARK, moss: 0.3 }, seeds: 2, count: 6, apart: 22, size: [1.1, 1.9], where: (a) => a.d < -3 && a.d > -70 && (a.k > 0.2 || a.bar > 0.2) && a.h > -4.6 && a.h < -0.8, y: (g, s) => g - 1.3 * s, block: 3.3, crown: true, turf: true, squat: -0.5 },
    { id: 'tilted-slab', surface: { colour: '#55514d', colourDark: '#2a2826' }, form: { depth: 4.5, height: 5 }, seeds: 2, count: 5, apart: 24, size: [1.3, 2.2], where: (a) => a.d < -3 && a.d > -70 && (a.k > 0.2 || a.bar > 0.2) && a.h > -4.6 && a.h < -0.8, y: (g, s) => g - 1.3 * s, block: 3.3, crown: true, turf: true, squat: 0 },
    { id: 'boulder-cluster', surface: { ...DARK, ...PITTED }, seeds: 2, count: 6, apart: 20, size: [1.6, 2.6], where: (a) => a.d < -3 && a.d > -70 && (a.k > 0.2 || a.bar > 0.2) && a.h > -4.6 && a.h < -0.8, y: (g, s) => g - 1.3 * s, block: 3.3, crown: true, turf: true, squat: 0 },
    { id: 'sea-stack', in: 'basalt-knob', surface: DARK, form: { undercut: 0, width: 8, depth: 7 }, count: 5, apart: 24, size: [0.9, 1.8], where: (a) => a.rock === 0 && a.d < -4 && a.d > -60 && a.k > 0.3 && a.h > -5 && a.h < -1, y: (g, s) => g - 1.3 * s, block: 3.3, crown: true, turf: true, squat: -0.3 },
    // (and broken rock round every stack's foot, standing out of the water)
    { id: 'shore-boulders', surface: { ...BLACK, ...PITTED }, form: BOULDER, more: ROUGH, count: 60, apart: 2.6, size: [1.1, 2.6], where: (a) => a.near < 13 && a.near > 3 && a.h > -4.2 && a.h < -0.4, y: (g, s) => g - 0.3 * s, block: 1.0 },
    { id: 'skerry', surface: DARK, count: 18, apart: 15, size: [0.7, 1.5], where: (a) => a.d < -1.5 && a.d > -16 && (a.k > 0.3 || a.bar > 0.3) && a.h > -2.2, y: (g) => Math.min(SEA - 0.45, g + 0.5), block: 3.6 },
    { id: 'aa-lava', surface: BLACK, count: 18, apart: 12, size: [0.7, 1.4], where: (a) => a.d > -3 && a.d < 5 && (a.bar > 0.4 || (a.k > 0.25 && a.k < 0.8)), y: (g) => Math.max(g, SEA - 0.5) - 0.35, block: 3.2 },
    // the cliffs' broken feet: column groups standing off the walls, and fallen lengths among them
    { id: 'basalt-column-group', surface: DARK, count: 70, apart: 5, size: [0.8, 1.9], where: (a) => (a.rock === 0 && a.d > -7 && a.d < 6 && a.k > 0.5 && a.h > -2) || (a.bar > 0.5 && a.h > -0.6), y: (g, s) => g - 0.9 * s, block: 1.5, squat: 0.6 },
    { id: 'basalt-column-lengths', surface: DARK, count: 30, apart: 3, size: [1, 1.8], where: (a) => a.rock === 0 && a.d > -4 && a.d < 4 && a.k > 0.45 && a.h > -1.2, y: (g, s) => g - 0.1 * s },
    // the beaches' stone: banks of rounded boulders, the colour of the sand, where the stone fields lie
    { id: 'beach-boulders', surface: { ...BLACK, ...PITTED }, form: BOULDER, more: ROUGH, count: 150, apart: 2.2, size: [0.45, 1.25], where: (a) => a.stones > 0.35 && a.h > 0.9 && a.h < 3.4 && a.d > 0 && a.d < 34, y: (g, s) => g - 0.4 * s, block: 1.0 },
    { id: 'shore-boulders', surface: { ...BLACK, ...PITTED }, form: BOULDER, more: ROUGH, count: 70, apart: 2.4, size: [0.5, 1.3], where: (a) => a.stones > 0.3 && a.h > -0.8 && a.h < 0.6, y: (g, s) => g - 0.4 * s, block: 1.0 },
    // The low shores that are neither beach nor cliff were a bare earth bank at the water. They are rock now, of kinds
    // used nowhere else on the island: flat platforms the waves have cut, some holding pools, lying at the water
    // line; low ledges stepping up the bank; heaps of boulders; and a line of loose boulders along the water.
    { id: 'wave-cut-platform', surface: DARK, seeds: 2, count: 44, apart: 8, size: [0.8, 1.5], where: (a) => a.plain && a.platform > 0.4 && a.d > -7 && a.d < 1.5 && a.h > -1.6 && a.h < 0.5, y: () => SEA - 0.3 },
    { id: 'rock-pool-platform', surface: DARK, count: 22, apart: 10, size: [0.8, 1.4], where: (a) => a.plain && a.platform > 0.4 && a.d > -7 && a.d < 1 && a.h > -1.4 && a.h < 0.4, y: () => SEA - 0.45 },
    { id: 'ledge-outcrop', surface: { ...DARK, bands: 0.2, stain: 0.4 }, seeds: 2, count: 60, apart: 5.5, size: [0.8, 1.6], where: (a) => a.plain && a.ledges > 0.4 && a.d > 0.3 && a.d < 6 && a.h > 0.3 && a.h < 4, y: (g, s) => g - 0.55 * s, block: 2, turf: true },
    { id: 'boulder-cluster', surface: { ...DARK, ...PITTED }, count: 50, apart: 5, size: [0.6, 1.3], where: (a) => a.plain && a.platform < 0.6 && a.d > -3.5 && a.d < 3 && a.h > -1.5 && a.h < 2, y: (g, s) => g - 0.3 * s, block: 2 },
    { id: 'shore-boulders', surface: { ...BLACK, ...PITTED }, form: BOULDER, more: ROUGH, count: 110, apart: 2.4, size: [0.4, 1.2], where: (a) => a.plain && a.d > -2.5 && a.d < 2 && a.h > -1.2 && a.h < 1.4, y: (g, s) => g - 0.4 * s, block: 1.0 },
    // The mount: a few crags breaking out of its wooded slopes, and standing stones in its summit clearing.
    { id: 'gneiss-crag', surface: { ...DARK, bands: 0.4, moss: 0.3 }, form: { width: 7, depth: 6, height: 5 }, seeds: 2, count: 16, apart: 16, size: [0.8, 1.8], where: (a) => a.mount > 0.6 && a.h > 5 && a.slope > 0.38 && a.field < 0.05, y: (g, s) => g - 1.4 * s, turf: true },
    { id: 'standing-stone', surface: { ...DARK, moss: 0.2 }, seeds: 2, count: 6, apart: 8, size: [0.8, 1.5], where: (a) => a.field > 0.5 && a.slope < 0.4, y: (g, s) => g - 0.5 * s },
    // The stream: boulders heaped round its spring, where it comes out of the hill; and more beside its fall.
    { id: 'shore-boulders', surface: { ...DARK, ...PITTED }, form: BOULDER, more: ROUGH, count: 5, apart: 2.2, size: [0.7, 1.5], where: (a) => a.spring > 2.4 && a.spring < 6.5 && a.fall > 9, y: (g, s) => g - 0.35 * s, brook: true, turf: true },
    { id: 'beach-boulders', surface: { ...DARK, ...PITTED }, form: BOULDER, more: ROUGH, count: 5, apart: 2.4, size: [0.6, 1.6], where: (a) => a.fall > 3 && a.fall < 10 && a.wet < 0.3 && a.h + SEA < drop[2] + 1.6, y: (g, s) => g - 0.35 * s, brook: true, turf: true },
    // (and stones standing in the stream and on its banks all the way down, mossed on top)
    { id: 'seabed-boulders', surface: { ...DARK, ...PITTED }, form: BOULDER, more: ROUGH, count: 16, apart: 3.2, size: [0.3, 0.85], where: (a) => a.banky > 0.35 && a.spring > 7 && a.fall > 9, y: (g, s) => g - 0.3 * s, brook: true, turf: true },
    // (Crag's own river rock: boulders standing in the bed with the water round them, and rounded ones along the banks, down both streams)
    { id: 'midstream-boulders', surface: DARK, count: 36, apart: 4.5, size: [0.5, 1.15], where: (a) => a.wet > 0.6 && a.spring > 5 && a.fall > 4 && a.d > 6, y: (g, s) => g - 0.3 * s, brook: true, along: true, turf: true },
    { id: 'river-boulders', surface: DARK, count: 60, apart: 2.6, size: [0.5, 1.3], where: (a) => a.banky > 0.45 && a.wet < 0.7 && a.spring > 4 && a.fall > 4 && a.d > 6, y: (g, s) => g - 0.25 * s, brook: true, along: true, turf: true },
    // (and on the lake's bed, for a diver: boulders, and heads of rock in the deep middle)
    { id: 'seabed-boulders', surface: { ...DROWNED, ...PITTED }, form: BOULDER, more: ROUGH, count: 40, apart: 3.5, size: [0.5, 1.6], where: (a) => a.pond > 2.2, y: (g, s) => g - 0.35 * s, lake: true },
    { id: 'reef-rock', surface: DROWNED, count: 7, apart: 9, size: [0.7, 1.3], where: (a) => a.pond > 4.5, y: (g, s) => g - 0.4 * s, lake: true },
    // (stones in the forest, with moss on their tops: Crag's, in place of Foliage's smooth mossy boulder)
    { id: 'beach-boulders', surface: { ...DARK, ...PITTED }, form: BOULDER, more: ROUGH, count: 44, apart: 8, size: [0.3, 0.8], where: (a) => a.forest > 0.6 && a.h > 4 && a.d > 12, y: (g, s) => g - 0.45 * s, block: 1.0, turf: true },
    // the reef: ridges with gullies between, mounds and heads of rock, pillow lava, and boulders, all where the reef field lies
    { id: 'spur-and-groove', surface: DROWNED, count: 28, apart: 20, size: [0.9, 1.6], where: (a) => a.reef > 0.5 && a.h < -3.8 && a.h > -22, y: (g, s) => g - 0.5 * s },
    { id: 'reef-rock', surface: DROWNED, count: 120, apart: 6, size: [0.8, 2], where: (a) => a.reef > 0.3 && a.h < -3 && a.h > -24, y: (g, s) => g - 0.4 * s },
    { id: 'coral-bommie', surface: DROWNED, count: 44, apart: 11, size: [0.7, 1.3], where: (a) => a.reef > 0.55 && a.h < -6.5 && a.h > -24, y: (g, s) => g - 0.5 * s },
    { id: 'pillow-lava-mound', surface: { lichen: 0 }, count: 28, apart: 16, size: [0.6, 1.15], where: (a) => a.reef > 0.4 && a.h < -5.5 && a.h > -24, y: (g, s) => g - 0.5 * s },
    { id: 'seabed-boulders', surface: { ...DROWNED, ...PITTED }, form: BOULDER, more: ROUGH, count: 100, apart: 3, size: [0.5, 1.4], where: (a) => a.reef > 0.2 && a.h < -2.5 && a.h > -24, y: (g, s) => g - 0.35 * s },
    { id: 'drowned-columns', surface: { lichen: 0 }, count: 36, apart: 9, size: [0.8, 1.6], where: (a) => a.h < -3 && a.h > -16 && (a.k > 0.4 || a.reef > 0.7), y: (g, s) => g - 0.5 * s },
    { id: 'swim-through', surface: DROWNED, count: 8, apart: 50, size: [0.9, 1.2], where: (a) => a.reef > 0.5 && a.h < -7.5 && a.h > -24, y: (g, s) => g - 0.7 * s },
    // The mount's paths ran between bare earth banks (the owner, walking island 5: more stone on the slopes and cliffs
    // on either side). Rock breaks out of the banks now, both sides, all the way up: stepped ledges and small crags
    // in the cut above and below the path where it is steep, leaning slabs, heaps of boulders, and loose boulders
    // along the path's edge. None stands on the path itself. (Added last in the list, so that every rock placed
    // before these stands where it stood.)
    { id: 'ledge-outcrop', surface: { ...DARK, bands: 0.2, stain: 0.4, moss: 0.3 }, seeds: 2, count: 60, apart: 5, size: [1, 2.1], where: (a) => a.mount > 0.35 && a.h > 4 && a.way < 12 && a.slope > 0.2 && a.field < 0.05, y: (g, s) => g - 0.25 * s, block: 2, turf: true, wayside: true },
    { id: 'gneiss-crag', surface: { ...DARK, bands: 0.4, moss: 0.3 }, form: { width: 6, depth: 5, height: 4.5 }, seeds: 2, count: 24, apart: 9, size: [0.7, 1.5], where: (a) => a.mount > 0.35 && a.h > 4 && a.way < 15 && a.way > 4 && a.slope > 0.32 && a.field < 0.05, y: (g, s) => g - 0.8 * s, turf: true, wayside: true },
    { id: 'tilted-slab', surface: { ...DARK, moss: 0.3 }, form: { depth: 4, height: 4 }, count: 10, apart: 12, size: [0.7, 1.2], where: (a) => a.mount > 0.35 && a.h > 4 && a.way < 15 && a.way > 4 && a.slope > 0.28 && a.field < 0.05, y: (g, s) => g - 0.7 * s, turf: true, squat: 0, wayside: true },
    { id: 'boulder-cluster', surface: { ...DARK, ...PITTED, moss: 0.3 }, count: 20, apart: 7, size: [0.6, 1.2], where: (a) => a.mount > 0.35 && a.h > 4 && a.way < 11 && a.field < 0.05, y: (g, s) => g - 0.2 * s, block: 2, turf: true, wayside: true },
    { id: 'beach-boulders', surface: { ...DARK, ...PITTED }, form: BOULDER, more: ROUGH, count: 120, apart: 2.2, size: [0.4, 1.2], where: (a) => a.mount > 0.35 && a.h > 4 && a.way < 8 && a.field < 0.05, y: (g, s) => g - 0.35 * s, block: 1.0, turf: true, wayside: true },
  ];
  // No rock on a tree. The trees are placed first (flora.ts) and knew nothing of the rock, so a boulder set down
  // where one stood had its trunk coming up through the stone. A rock on land is not placed where a trunk would
  // be inside it.
  const TREE_CELL = 8, treeCells = new Map<number, number[]>(), tkey = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
  for (const t of land?.trees ?? []) for (let i = 0; i < t.count; i++) { const x = t.positions[i * 3], z = t.positions[i * 3 + 2], k = tkey(Math.floor(x / TREE_CELL), Math.floor(z / TREE_CELL)); let c = treeCells.get(k); if (!c) treeCells.set(k, (c = [])); c.push(x, z); }
  const treeWithin = (x: number, z: number, r: number) => {
    for (let j = Math.floor((z - r) / TREE_CELL); j <= Math.floor((z + r) / TREE_CELL); j++) for (let i = Math.floor((x - r) / TREE_CELL); i <= Math.floor((x + r) / TREE_CELL); i++) { const c = treeCells.get(tkey(i, j)); if (c) for (let k = 0; k < c.length; k += 2) if (Math.hypot(c[k] - x, c[k + 1] - z) < r) return true; }
    return false;
  };
  // (metres to the nearest path: rings of eight looks, going out)
  const wayTo = (x: number, z: number) => { for (const d of [2.5, 4.5, 7, 10, 14]) for (let k = 0; k < 8; k++) if (sample(map.path, x + d * Math.cos(k * 0.7854 + d), z + d * Math.sin(k * 0.7854 + d)) > 0.3) return d; return 99; };
  const head = map.streams[0].pts[0], drop = map.streams[0].fall ? map.streams[0].pts[map.streams[0].fall[1]] : [1e6, 1e6];
  const stood: [number, number][] = [];
  const stands = KINDS.flatMap((kind) => Array.from({ length: kind.seeds ?? 1 }, (_, v) => ({ ...kind, count: Math.ceil(kind.count / (kind.seeds ?? 1)), more: { ...kind.more, ...(v ? { seed: 500 + 97 * v + kind.id.length } : {}) } }))).map((kind, n) => {
    const spots: Spot[][] = [];
    let recipe = recipeOf(kind.id, kind.surface, kind.form, kind.more);
    if (kind.in) try { recipe = normalise({ ...dress(RECIPES[kind.id] as never, RECIPES[kind.in] as never), surface: { ...(dress(RECIPES[kind.id] as never, RECIPES[kind.in] as never) as { surface: object }).surface, ...kind.surface }, form: { ...(RECIPES[kind.id].form as object), ...kind.form } } as never); } catch (err) { console.warn(`Crag could not dress ${kind.id}:`, err); }
    const pieces = kitOf(recipe).map((p) => p.name), r = rng(40 + n), form = recipe.form as { height: number };
    for (const _ of pieces) spots.push([]);
    const taken: Spot[] = [];
    for (let t = 0; t < 45000 && taken.length < kind.count * pieces.length; t++) {
      let x = (r() - 0.5) * (EXTENT - 60), z = (r() - 0.5) * (EXTENT - 60); const size = r(), turn = r() * 6.283, tall = r(), which = Math.floor(r() * pieces.length);
      if (kind.along) { const all = map.streams[t % 3 ? 1 : 0].pts, c = all[Math.floor(r() * all.length)]; x = c[0] + (r() - 0.5) * 14; z = c[1] + (r() - 0.5) * 14; }
      else if (kind.brook) { const all = map.streams[t % 3 === 2 ? 1 : 0].pts, c = t % 3 === 0 ? head : t % 3 === 1 && kind.id !== 'seabed-boulders' ? drop : all[Math.floor(r() * all.length)]; x = c[0] + (r() - 0.5) * 18; z = c[1] + (r() - 0.5) * 18; }
      else if (kind.lake) { x = LAKE.x + (r() - 0.5) * 2 * (LAKE.r + 10); z = LAKE.z + (r() - 0.5) * 2 * (LAKE.r + 10); }
      const g = groundAt(x, z), a: At = { d: sample(map.shore, x, z), h: g - SEA, k: sample(map.cliff, x, z), bar: sample(map.bar, x, z), beach: sample(map.beach, x, z), stones: FIELDS.stones(x, z), reef: FIELDS.reef(x, z), near: stood.reduce((m, o) => Math.min(m, Math.hypot(o[0] - x, o[1] - z)), 1e9), forest: sample(map.forest, x, z), rock: kitAt(x, z), mount: sample(map.mount, x, z), field: sample(map.field, x, z), way: kind.wayside ? wayTo(x, z) : 99, slope: Math.hypot(groundAt(x + 1.5, z) - groundAt(x - 1.5, z), groundAt(x, z + 1.5) - groundAt(x, z - 1.5)) / 3, spring: Math.hypot(x - head[0], z - head[1]), fall: Math.hypot(x - drop[0], z - drop[1]), wet: sample(map.stream, x, z), banky: sample(map.bank, x, z), plain: false, platform: FIELDS.platform(x, z), ledges: FIELDS.ledges(x, z), pond: sample(map.lake, x, z) > 0.5 ? map.lakeLevel - g : 0 };
      a.plain = a.beach < 0.3 && a.k < 0.55 && a.bar < 0.3 && a.stones < 0.5;
      if (!kind.where(a)) continue;
      if (kind.crown && a.near < kind.apart) continue;
      // (nothing stands on a path or in the lake)
      // (a wayside rock may stand on a path's soft shoulder, right at its edge, but not on the trodden way)
      if ((kind.wayside ? sample(map.path, x, z) > 0.04 || sample(map.verge, x, z) > 0.6 : sample(map.verge, x, z) > 0.02) || (!kind.lake && sample(map.lake, x, z) > 0.02) || (!kind.brook && sample(map.bank, x, z) > 0.3)) continue;
      if (taken.some((o) => Math.hypot(o.x - x, o.z - z) < kind.apart)) continue;
      const s = kind.size[0] + (kind.size[1] - kind.size[0]) * size * size, wide = kind.crown ? 1 + 0.5 * r() : 1, spot: Spot = { x, y: kind.y(g, s), z, turn, scale: [s * wide, s * (1 - (kind.squat ?? 0.15) * tall), s * (kind.crown ? 1 + 0.5 * r() : 1)] };
      // (the rock's reach over the ground, from its recipe's width and depth, and half a metre for the trunk)
      if (g > SEA + 0.3 && treeWithin(x, z, 0.5 * Math.max((form as { width?: number }).width ?? 3, (form as { depth?: number }).depth ?? 3) * s * wide + 0.5)) continue;
      taken.push(spot); spots[which].push(spot);
      if (kind.crown) stood.push([x, z]);
    }
    return { kind, recipe, pieces, spots };
  });
  const laid = [1e9, 0, 0, 0, 0, 0];
  const group = new THREE.Group(); group.name = 'crag';
  scene.add(group);
  const sets: Many[] = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  // Each built rock is drawn as instanced copies at Crag's own four levels of detail, chosen copy by copy.
  // No rock floats: a copy whose underside would show above the ground anywhere round its foot is let down until it
  // does not (the sea floor falls away under a stack; a boulder sits on a slope). A wall keeps its top, level with
  // the land behind, and is drawn out downward instead, its columns longer.
  const seat = (rock: Rock, p: Spot, wall: boolean, most = 3) => {
    const b = rock.pieces[0].bounds, r = 0.42 * Math.max((b.max[0] - b.min[0]) * p.scale[0], (b.max[2] - b.min[2]) * p.scale[2]);
    let low = groundAt(p.x, p.z);
    for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 4, d = k < 8 ? r : 0.55 * r; low = Math.min(low, groundAt(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d)); }
    const need = low - 0.35, base = p.y + b.min[1] * p.scale[1];
    if (base <= need) return;
    if (wall) { const top = p.y + b.max[1] * p.scale[1], sy = Math.min(most, (top - need) / (b.max[1] - b.min[1])); p.scale = [p.scale[0], sy, p.scale[2]]; p.y = Math.min(top - b.max[1] * sy, need - b.min[1] * sy); }
    else p.y -= base - need;
  };
  // The top of all the rock, for the walker to stand on: every copy's upward faces drawn into a grid of heights,
  // half a metre a cell, kept in tiles only where there is rock. A walker may come onto a rock from above (a jump, or
  // a step up) and is stopped by its sides as by a cliff; nothing passes through. Crag's build hands over no
  // collision shape (see MISSING.md), so this is made from its third level of detail.
  const TILE = 16, STEP = 0.5, PER = TILE / STEP, tiles = new Map<number, Float32Array>();
  const tileOf = (i: number, j: number, make: boolean) => { const key = (Math.floor(i / PER) + 4096) * 8192 + Math.floor(j / PER) + 4096; let t = tiles.get(key); if (!t && make) tiles.set(key, (t = new Float32Array(PER * PER).fill(-1e9))); return t; };
  const mod = (n: number) => ((n % PER) + PER) % PER;
  const topAt = (x: number, z: number) => { const i = Math.floor(x / STEP), j = Math.floor(z / STEP), t = tileOf(i, j, false); return t ? t[mod(j) * PER + mod(i)] : -1e9; };
  // The foot of the rock: how far each place on the land is from the nearest built rock, metres (0 under it), on the
  // ground's own grid. Made once every rock is stood. Two things read it: the ground is turned to bare stone and
  // scree round each rock's foot and its grass thinned (root.ts), and broken stone is scattered there (the shingle's
  // mask, below). Before, a cliff met gold grass or leaf litter along a clean line, like a thing set down on a table.
  let footOf: Float32Array | null = null;
  const FN = land?.size ?? 0, fCell = land ? land.extent / (FN - 1) : 1, fHalf = land ? land.extent / 2 : 0;
  const measureFeet = () => {
    if (!land) return;
    const d = new Float32Array(FN * FN).fill(1e3), q = fCell * 0.25;
    for (const key of tiles.keys()) {
      const ti = Math.floor(key / 8192) - 4096, tj = (key % 8192) - 4096;
      const i0 = Math.max(0, Math.floor((ti * TILE + fHalf) / fCell) - 1), i1 = Math.min(FN - 1, Math.ceil(((ti + 1) * TILE + fHalf) / fCell) + 1), j0 = Math.max(0, Math.floor((tj * TILE + fHalf) / fCell) - 1), j1 = Math.min(FN - 1, Math.ceil(((tj + 1) * TILE + fHalf) / fCell) + 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i * fCell - fHalf, z = j * fCell - fHalf;
        if (Math.max(topAt(x - q, z - q), topAt(x + q, z - q), topAt(x - q, z + q), topAt(x + q, z + q)) > groundAt(x, z) + 0.3) d[j * FN + i] = 0;
      }
    }
    // (distance in cells, two sweeps: each cell from its done neighbours)
    const D = 1.4142;
    for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) { const c = j * FN + i; let v = d[c]; if (i > 0) v = Math.min(v, d[c - 1] + 1); if (j > 0) { v = Math.min(v, d[c - FN] + 1); if (i > 0) v = Math.min(v, d[c - FN - 1] + D); if (i < FN - 1) v = Math.min(v, d[c - FN + 1] + D); } d[c] = v; }
    for (let j = FN - 1; j >= 0; j--) for (let i = FN - 1; i >= 0; i--) { const c = j * FN + i; let v = d[c]; if (i < FN - 1) v = Math.min(v, d[c + 1] + 1); if (j < FN - 1) { v = Math.min(v, d[c + FN] + 1); if (i < FN - 1) v = Math.min(v, d[c + FN + 1] + D); if (i > 0) v = Math.min(v, d[c + FN - 1] + D); } d[c] = v; }
    for (let c = 0; c < d.length; c++) d[c] *= fCell;
    footOf = d;
  };
  /** Metres from a place to the nearest built rock (0 under it; large before the rock is all stood). */
  const footAt = (x: number, z: number) => {
    if (!footOf) return 1e3;
    const u = Math.min(FN - 1.001, Math.max(0, (x + fHalf) / fCell)), v = Math.min(FN - 1.001, Math.max(0, (z + fHalf) / fCell)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = j * FN + i;
    return (footOf[o] * (1 - f) + footOf[o + 1] * f) * (1 - g) + (footOf[o + FN] * (1 - f) + footOf[o + FN + 1] * f) * g;
  };
  const stamp = (rock: Rock, places: Spot[]) => {
    const l = rock.pieces[0].levels[Math.min(2, rock.pieces[0].levels.length - 1)], P = l.positions, I = l.indices, w = new Float32Array(9);
    for (const p of places) {
      const cos = Math.cos(p.turn), sin = Math.sin(p.turn);
      for (let k = 0; k < I.length; k += 3) {
        for (let v = 0; v < 3; v++) { const o = I[k + v] * 3, lx = P[o] * p.scale[0], lz = P[o + 2] * p.scale[2]; w[v * 3] = p.x + lx * cos + lz * sin; w[v * 3 + 1] = p.y + P[o + 1] * p.scale[1]; w[v * 3 + 2] = p.z - lx * sin + lz * cos; }
        // (only faces that look up, and not the slivers that stand nearly on edge)
        const area = (w[3] - w[0]) * (w[8] - w[2]) - (w[6] - w[0]) * (w[5] - w[2]);
        if (Math.abs(area) < 1e-4) continue;
        const i0 = Math.floor(Math.min(w[0], w[3], w[6]) / STEP), i1 = Math.floor(Math.max(w[0], w[3], w[6]) / STEP), j0 = Math.floor(Math.min(w[2], w[5], w[8]) / STEP), j1 = Math.floor(Math.max(w[2], w[5], w[8]) / STEP);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const cx = (i + 0.5) * STEP, cz = (j + 0.5) * STEP;
          const a = ((w[3] - cx) * (w[8] - cz) - (w[6] - cx) * (w[5] - cz)) / area, b = ((w[6] - cx) * (w[2] - cz) - (w[0] - cx) * (w[8] - cz)) / area, c = 1 - a - b;
          if (a < -0.02 || b < -0.02 || c < -0.02) continue;
          const h = a * w[1] + b * w[4] + c * w[7], t = tileOf(i, j, true)!, o = mod(j) * PER + mod(i);
          if (h > t[o]) t[o] = h;
        }
      }
    }
  };
  const add = (rock: Rock, places: Spot[], wall = false, grown = false, keepTop = wall) => {
    if (!places.length) return;
    for (const p of places) seat(rock, p, keepTop, wall ? 3 : 1.4 * p.scale[1]);
    stamp(rock, places);
    // Drawn by Crag's own standMany(): one draw call a level of detail, each copy's level chosen every frame, a copy
    // handing over from one level to the next by a dither, and copies out of sight still casting their shadows. (The
    // WebGL island had to write this itself, levels.ts; Crag has since taken the design in.) Its foot blend fades the
    // ground's colour onto each copy where it meets the land.
    const piece = rock.pieces[0].bounds, count = rock.pieces[0].levels.length - (LEAN && rock.pieces[0].levels.length > 2 ? 1 : 0);
    const span = Math.hypot(piece.max[0] - piece.min[0], piece.max[1] - piece.min[1], piece.max[2] - piece.min[2]);
    const f = Math.min(2.2, Math.max(0.7, span / 9)), until = [22 * f, 60 * f, 190 * f].slice(count < rock.pieces[0].levels.length ? 1 : 0).slice(0, Math.max(0, count - 1));
    // (Crag's close-up detail is two things: a relief that marches each pixel's line of sight into the rock's height
    // map, and a fine grain. The relief cost 35 ms of a frame at the waterfall, where rock fills the view; standMany()
    // has no way to leave it out, so the rock's meshes are made first with the grain alone and handed to it as a
    // rock already loaded, which it draws as given. See MISSING-V2.md.)
    // (a phone is not given a rock's fullest mesh: the next one down is drawn from the first step, which leaves out
    // most of the rock's triangles and of what the page and the card hold for it)
    const levels = rock.pieces[0].levels, drawn = LEAN && levels.length > 2 ? ({ ...rock, pieces: [{ ...rock.pieces[0], levels: levels.slice(1) }, ...rock.pieces.slice(1)] } as Rock) : rock;
    const made = createRock(drawn, { detail: { relief: 0, grain: 1 } }), lod = made.children[0] as THREE.LOD;
    const plain = { source: 'island', id: rock.id, pieces: [{ name: rock.pieces[0].name, bounds: rock.pieces[0].bounds, levels: lod.levels.map((l) => ({ geometry: (l.object as THREE.Mesh).geometry, material: (l.object as THREE.Mesh).material as THREE.MeshStandardNodeMaterial })) }], dispose() { /* (kept for the island's life) */ } };
    // (`compute`, with ?rocklists=card: each copy's level chosen on the graphics card. Measured here it was slower than
    // the page choosing (12.6 ms of page time standing against 5.5), and its first frame took 29 seconds to compile.)
    const set = standMany(plain as never, places, { compute: land?.renderer, always: 70, until, far: Math.max(400, 1500 * f), foot, dress: (material) => { /* (dark basalt mirrors little of the sky: left at full, its smooth faces shone pale and read as tan, blurred stone) */ material.envMapIntensity = 0.3; material.color.setScalar(0.6); (grown && turf ? turf : look).dress(material); } });
    sets.push(set); group.add(set.group);
  };
  // Where things can grow on a built rock: places on its fullest mesh that face up, well apart, the highest first.
  const ledgesOf = (rock: Rock, most: number) => {
    const l = rock.pieces[0].levels[0], p = l.positions, nm = l.normals, b = rock.pieces[0].bounds, apart = 0.2 * Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]), found: number[][] = [];
    const ups: number[] = []; for (let i = 0; i < p.length; i += 3) if (nm[i + 1] > 0.82 && p[i + 1] > 0.25 * b.max[1]) ups.push(i);
    ups.sort((a, c) => p[c + 1] - p[a + 1]);
    for (const i of ups) { if (found.length >= most) break; if (found.every((f) => Math.hypot(f[0] - p[i], f[1] - p[i + 1], f[2] - p[i + 2]) > apart)) found.push([p[i], p[i + 1], p[i + 2]]); }
    return found;
  };
  const v3 = new THREE.Vector3();
  const jobs: Promise<unknown>[] = [
    ...KITS.flatMap((kit, k) => PIECES[k].map((name, i) => buildRock(kit, name).then((r) => add(r, walls[k][i], true, true), (err) => console.warn(`Crag could not build ${name}:`, err?.message ?? err)))),
    ...stands.flatMap((st) => st.pieces.map((piece, i) => buildRock(st.recipe, st.pieces.length > 1 ? piece : undefined).then((r) => {
      add(r, st.spots[i], false, !!st.kind.turf, !!st.kind.crown || !!st.kind.wayside);
      if (st.kind.crown && crown) {
        // (a pine on the top, and on the ledges below it smaller pines and tufts of grass: [x, y, z, turn, size, which])
        const ledges = ledgesOf(r, 7), out: number[][] = [], lot = rng(st.spots[i].length * 31 + i);
        for (const p of st.spots[i]) { m4.compose(at.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.turn), size.set(...p.scale)); ledges.forEach((l, n) => { v3.set(l[0], l[1], l[2]).applyMatrix4(m4); if (v3.y < SEA + 1.6) return; const pick = lot(); out.push([v3.x, v3.y - 0.25, v3.z, lot() * 6.283, n === 0 ? 0.6 + 0.3 * p.scale[0] : 0.3 + 0.35 * lot(), n === 0 ? 0 : pick < 0.45 ? 1 : 2]); }); }
        crown(out);
      }
    }, (err) => console.warn(`Crag could not build ${st.kind.id}:`, err?.message ?? err)))),
  ];
  // The waterfall's rock: Crag's waterfall step (a face with a bench, wet and mossed), set across the stream where
  // its bed drops, facing down it, its top at the lip and its foot in the pool.
  if (map.streams[0].fall) {
    const st = map.streams[0], i = st.fall![1], lip = st.pts[i - 1], foot = st.pts[i], a = st.pts[Math.max(0, i - 4)], b = st.pts[Math.min(st.pts.length - 1, i + 4)], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
    // (without its bench and with little undercut: a plain face with a level top, for the water to run over and fall clear of)
    const step = recipeOf('waterfall-step', { ...DARK, lichen: 0 }, { height: 7.5, width: 12, depth: 6, bench: 0, undercut: 0.1 });
    jobs.push(buildRock(step).then((rock) => {
      const bounds = rock.pieces[0].bounds, y = foot[2] - 0.9;
      // (its height is set by the rock's own top where the water crosses it, not by its highest point: the top is a
      // hand under the water there, so the stream runs over rock and there is no gap beneath it)
      const P = rock.pieces[0].levels[0].positions; let crest = 0;
      for (let k = 0; k < P.length; k += 3) if (Math.abs(P[k] * 1.1) < 1.7 && P[k + 2] > bounds.max[2] - 5 && P[k + 1] > crest) crest = P[k + 1];
      const sy = Math.max(0.6, (lip[3] - 0.1 - y) / (crest || bounds.max[1]));
      // (its face stands just behind the falling water, so the water comes down in front of the rock)
      // (and stands forward of the lip by more than a square of the drawn ground, which cannot make a sheer step and slopes there: the rock hides that slope)
      const back = -1.5 - bounds.max[2];
      add(rock, [{ x: lip[0] - (dx / len) * back, y, z: lip[1] - (dz / len) * back, turn: Math.atan2(dx, dz), scale: [1.1, sy, 1] }], false, true, true);
    }, (err) => console.warn('Crag could not build the waterfall step:', err?.message ?? err)));
  }
  // The spring: a crag standing at the head of the hill stream, the water welling out from under its foot.
  {
    const st = map.streams[0], h = st.pts[0], a = st.pts[8], dl = Math.hypot(a[0] - h[0], a[1] - h[1]) || 1, crag = recipeOf('gneiss-crag', { ...DARK, bands: 0.3, moss: 0.3 }, { width: 6, depth: 5, height: 4.5 });
    // (and a lower one either side of its pool, so the spring lies in a hollow of rock and not of earth)
    const ux = (a[0] - h[0]) / dl, uz = (a[1] - h[1]) / dl, pool = st.pts[2];
    // (each a different rock: the gneiss crag over the water, a leaning slate crag and a quartzite crag at its sides, a tor behind)
    const round: [Recipe, Spot][] = [
      [crag, { x: h[0] - ux * 1.6, y: h[2] - 0.6, z: h[1] - uz * 1.6, turn: Math.atan2(ux, uz), scale: [1.1, 1, 1.1] }],
      [recipeOf('slate-crag', { ...DARK, moss: 0.3 }), { x: pool[0] - uz * 5.4 - ux * 0.6, y: h[2] - 1.1, z: pool[1] + ux * 5.4 - uz * 0.6, turn: Math.atan2(ux, uz) + 1.9, scale: [0.9, 0.66, 0.85] }],
      [recipeOf('quartzite-crag', { ...DARK, moss: 0.3 }), { x: pool[0] + uz * 5.6 + ux * 0.8, y: h[2] - 1.2, z: pool[1] - ux * 5.6 + uz * 0.8, turn: Math.atan2(ux, uz) - 2.3, scale: [0.8, 0.5, 0.95] }],
      [recipeOf('granite-tor', { ...DARK, moss: 0.3 }), { x: h[0] - ux * 5.2 - uz * 4.2, y: h[2] - 0.9, z: h[1] - uz * 5.2 + ux * 4.2, turn: Math.atan2(ux, uz) + 0.7, scale: [0.7, 0.6, 0.7] }],
    ];
    for (const [recipe, spot] of round) jobs.push(buildRock(recipe).then((rock) => add(rock, [spot], false, true), (err) => console.warn('Crag could not build a spring crag:', err?.message ?? err)));
  }
  // The streams' rock. Crag has rock made for a river: a cut bank (a low face the water has cut into), a ledge
  // outcrop, and a gorge wall. They stand along both streams, a face on one bank and often a ledge on the other, each
  // with its foot in the bed and its top at the bank's; and the ravine below the fall is walled with the gorge wall
  // on both sides, out from the ends of the fall's own step. None stands on a path, in the lake or at the sea.
  {
    type Site = { x: number; z: number; tx: number; tz: number; off: number; base: number; top: number; wide: number; turn: number };
    const lot = rng(77), cuts: Site[] = [], shelves: Site[] = [], gorge: Site[] = [], upper: Site[] = [], tops: Spot[] = [];
    const free = (x: number, z: number) => sample(map.verge, x, z) < 0.02 && sample(map.lake, x, z) < 0.02 && sample(map.shore, x, z) > 6 && !(Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 22 && sample(map.lakeEdge, x, z) < 7);
    map.streams.forEach((st) => {
      const n = st.pts.length, F = st.fall ? st.fall[1] : -1e6;
      let side = lot() < 0.5 ? 1 : -1;
      for (let i = 18 + Math.floor(lot() * 10); i < n - 8; i += 14 + Math.floor(lot() * 12)) {
        const p = st.pts[i], a = st.pts[i - 4], b = st.pts[i + 4], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / dl, uz = (b[1] - a[1]) / dl;
        if ((i > F - 6 && i < F + 90) || p[3] <= p[2] + 0.05 || p[4] === 0) continue;
        side = -side;
        for (const sd of lot() < 0.7 ? [side, -side] : [side]) {
          // (out from the stream's middle, on this bank; the rock looks back at the water)
          const ox = -uz * sd, oz = ux * sd, rim = groundAt(p[0] + ox * 6.5, p[1] + oz * 6.5);
          if (!free(p[0] + ox * 4, p[1] + oz * 4)) continue;
          const face = sd === side && rim - p[3] > 0.7, site = { x: p[0], z: p[1], tx: -ox, tz: -oz, turn: (lot() - 0.5) * 0.5, wide: 0.45 + 0.5 * lot() };
          if (face) cuts.push({ ...site, off: 2.9 + 0.5 * lot(), base: p[2] - 0.5, top: rim + 0.2 + 0.3 * lot() });
          else shelves.push({ ...site, off: 2.3 + 0.6 * lot(), base: p[2] - 0.4, top: p[3] + 0.3 + 0.5 * lot() });
        }
      }
      if (st.fall) {
        // The fall stands in a bowl of rock, not a box of earth. Walls ring the pool: a headwall out from each end of
        // the fall's step, turned in at the corners, then down both sides of the ravine, close enough to overlap; and
        // behind them a second, higher row set back into the slope, so no bare ground shows over the first. At the top
        // crags stand on both sides of the lip, and faces line the stream above it.
        const lipP = st.pts[F - 1], la = st.pts[F - 5], lb = st.pts[F + 4], ll = Math.hypot(lb[0] - la[0], lb[1] - la[1]) || 1, lx = (lb[0] - la[0]) / ll, lz = (lb[1] - la[1]) / ll, footP = st.pts[F];
        const rimAt = (x: number, z: number, ox: number, oz: number, from: number) => Math.max(groundAt(x + ox * (from + 3), z + oz * (from + 3)), groundAt(x + ox * (from + 6), z + oz * (from + 6)), groundAt(x + ox * (from + 9), z + oz * (from + 9)));
        for (const [along, off, bend] of [[-0.6, 10.4, 1.05], [1.6, 8.6, 0.55], [6, 7.2, 0.12], [11.5, 6.2, 0], [17, 5.2, 0], [22.5, 4.5, 0], [28, 4], [33.5, 3.8, 0], [39.5, 3.6, 0]]) for (const sd of [1, -1]) {
          // (near the fall the line is the fall's own; further down, the stream's as it bends)
          let x: number, z: number, ux = lx, uz = lz, bed = footP[2], water = footP[3];
          if (along < 9) { x = lipP[0] + lx * along; z = lipP[1] + lz * along; }
          else { const k = Math.min(n - 6, F + Math.round(along * 2)), p = st.pts[k], a = st.pts[k - 4], b = st.pts[k + 4], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; x = p[0]; z = p[1]; ux = (b[0] - a[0]) / dl; uz = (b[1] - a[1]) / dl; bed = p[2]; water = p[3]; }
          const ox = -uz * sd, oz = ux * sd, e = bend ?? 0, tx = -ox * Math.cos(e) + ux * Math.sin(e), tz = -oz * Math.cos(e) + uz * Math.sin(e), rim = rimAt(x, z, ox, oz, off);
          if (rim - water < 1.4) continue;
          gorge.push({ x, z, tx, tz, off, base: bed - 0.9, top: Math.min(rim, water + 9) + 0.2 + 0.5 * lot(), wide: 0.8 + 0.3 * lot(), turn: (lot() - 0.5) * 0.22 });
          // (the row behind, where the slope goes on up above the first)
          const high = rimAt(x, z, ox, oz, off + 4);
          if (high - water > 4.5) upper.push({ x, z, tx, tz, off: off + 3.6 + lot(), base: water + 1.5, top: high + 0.6 + 0.8 * lot(), wide: 0.7 + 0.35 * lot(), turn: (lot() - 0.5) * 0.4 });
        }
        // (the shoulders: the banks rise above the step's top on both sides of the notch the water leaves by. A wall
        // stands on each, on the step's own line and looking down the fall, so the step is the foot of a taller face.)
        for (const sd of [1, -1]) for (const [out, wide] of [[6.6, 0.8], [15, 0.7]]) {
          const x = lipP[0] + lx * 0.9 - lz * sd * out, z = lipP[1] + lz * 0.9 + lx * sd * out, rim = Math.max(groundAt(x - lx * 3, z - lz * 3), groundAt(x - lx * 6, z - lz * 6), groundAt(x - lx * 9, z - lz * 9));
          if (rim - lipP[3] > 1) upper.push({ x, z, tx: lx, tz: lz, off: out > 10 ? 1.5 : 0, base: lipP[3] - 0.8, top: rim + 0.5 + 0.6 * lot(), wide, turn: sd * (out > 10 ? -0.5 : -0.12) });
        }
        // (the stream above the lip, between faces of rock for its last strides)
        for (let k = 1; k <= 4; k++) for (const sd of [1, -1]) {
          const i = F - 4 - k * 10 + (sd > 0 ? 0 : 5), p = st.pts[i], a = st.pts[i - 4], b = st.pts[i + 4], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / dl, uz = (b[1] - a[1]) / dl, ox = -uz * sd, oz = ux * sd;
          cuts.push({ x: p[0], z: p[1], tx: -ox, tz: -oz, off: 2.6 + 0.5 * lot(), base: p[2] - 0.5, top: groundAt(p[0] + ox * 6.5, p[1] + oz * 6.5) + 0.5 + 0.5 * lot(), wide: 0.5 + 0.3 * lot(), turn: (lot() - 0.5) * 0.4 });
        }
        // (and crags on the rim at both sides of the lip, and over the corners of the bowl)
        for (const [along, off, size] of [[-2.5, 6.6, 1.05], [-6.5, 10.5, 0.8], [1.5, 13.5, 0.95], [8, 12.5, 0.75]]) for (const sd of [1, -1]) {
          const x = lipP[0] + lx * along - lz * sd * off, z = lipP[1] + lz * along + lx * sd * off;
          if (sample(map.verge, x, z) < 0.02) { const top: Spot = { x, y: groundAt(x, z) - 1.3 * size, z, turn: lot() * 6.283, scale: [size * (0.85 + 0.4 * lot()), size * (0.7 + 0.5 * lot()), size * (0.85 + 0.4 * lot())] }; /* (and not on a tree) */ if (!treeWithin(x, z, 3.5 * size)) tops.push(top); }
        }
      }
    });
    // No one rock over and over: each of the three places (a high bank, a low bank, the ravine) has several of Crag's
    // rocks, some built twice from different seeds, and the sites take them in turn, so neighbours are never the same
    // rock; each copy also has its own width, height and turn.
    type Variant = [id: string, form: object, seed: number];
    const HIGH: Variant[] = [['cut-bank', { undercut: 0.3 }, 0], ['shale-bank', {}, 0], ['scalloped-channel', {}, 0], ['cut-bank', { undercut: 0.3 }, 1], ['shale-bank', {}, 1]];
    const LOW: Variant[] = [['ledge-outcrop', {}, 0], ['boulder-jam', {}, 0], ['fluted-bedrock', {}, 0], ['ledge-outcrop', {}, 1], ['potholed-bedrock', {}, 0], ['split-boulder', {}, 0], ['boulder-jam', {}, 1]];
    const WALL: Variant[] = [['gorge-wall', { undercut: 0.2 }, 0], ['buttress', {}, 0], ['undercut-wall', { undercut: 0.4 }, 0], ['dolomite-ledges', {}, 0], ['gorge-wall', { undercut: 0.2 }, 1], ['overhang-wall', { overhang: 0.3 }, 0], ['varnished-wall', {}, 0], ['buttress', {}, 1]];
    const stand = (variants: Variant[], sites: Site[], tallest: number) => variants.forEach(([id, form, seed], v) => {
      const mine = sites.filter((_, k) => k % variants.length === v);
      if (mine.length) jobs.push(buildRock(recipeOf(id, { ...DARK, moss: 0.35 }, form, seed ? { seed: 700 + 53 * seed + id.length } : {})).then((rock) => {
        const b = rock.pieces[0].bounds, high = b.max[1] - b.min[1];
        add(rock, mine.map((s) => { const sy = Math.min(tallest, Math.max(0.3, (s.top - s.base) / high)), out = s.off + b.max[2]; return { x: s.x - s.tx * out, y: s.base - b.min[1] * sy, z: s.z - s.tz * out, turn: Math.atan2(s.tx, s.tz) + s.turn, scale: [s.wide, sy, 1] as [number, number, number] }; }), false, true);
      }, (err) => console.warn(`Crag could not build ${id}:`, err?.message ?? err)));
    });
    stand(HIGH, cuts, 1.5); stand(LOW, shelves, 1.3); stand(WALL, gorge, 1.3);
    // (the upper row from the same walls, taken in another order so that one never stands over itself)
    stand([WALL[3], WALL[5], WALL[1], WALL[6], WALL[2]].map(([id, form, seed]): Variant => [id, form, seed + 2]), upper, 1.2);
    (['gneiss-crag', 'slate-crag', 'quartzite-crag', 'granite-tor'] as const).forEach((id, v) => { const mine = tops.filter((_, k) => k % 4 === v); if (mine.length) jobs.push(buildRock(recipeOf(id, { ...DARK, moss: 0.3 })).then((rock) => add(rock, mine, false, true), (err) => console.warn(`Crag could not build ${id}:`, err?.message ?? err))); });
  }
  // The stone banks' shingle: Crag's own river cobbles in its dark diabase, stood round the walker by its scatter
  // (one draw call a size, a cap on their number), only where the stone fields lie on the beaches and on the reef.
  let shingle: Scatter | null = null;
  // (?scree=0 leaves the broken stone at the rocks' feet out)
  const scree = params.get('scree') !== '0';
  const band = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  try {
    // (its cobbles in the island's own dark stone: dressed in diabase their surface would not close)
    const cobble = recipeOf('river-cobbles', { colour: '#302f2e', colourDark: '#171616', tintVary: 0.35, stain: 0.2, speckle: 0.25, sheen: 0.25 });
    const pieces = kitOf(cobble).map((p) => p.name);
    jobs.push(Promise.all(pieces.map((piece) => buildRock(cobble, pieces.length > 1 ? piece : undefined))).then((stones) => {
      shingle = createScatter(stones, {
        /* (its cap counts stones as if they lay everywhere; they lie on a tenth of the ground, so the cap is set to the whole disc and far fewer are drawn) */ ground: groundAt, radius: 55, reach: 260, density: 5, most: 60000, least: 0.3, largest: 1.5, sink: 0.3, levels: [1, 3], near: 45, seed: 9,
        mask: (x, z) => { const h = groundAt(x, z) - SEA; /* (broken stone at the foot of every rock on dry land, thickest against it and gone three metres out; none on a path) */ const foot = h > 0.4 && scree ? footAt(x, z) : 1e3, skirt = foot > 0.15 && foot < 3.2 && sample(map.path, x, z) < 0.04 ? 0.5 * (1 - band(0.5, 3.2, foot)) : 0; if (h > 4 || h < -24) return skirt; const k = sample(map.cliff, x, z); if (sample(map.verge, x, z) > 0.3) return 0; /* (and stones in a stream's bed and along its banks) */ const brook = h > 0.3 ? Math.max(0.9 * sample(map.bank, x, z), 0.55 * sample(map.beachy, x, z) * FIELDS.stones(x + 60, z)) : 0; if (brook > 0.05) return Math.max(brook, skirt); return Math.max(skirt, h > -0.5 ? FIELDS.stones(x, z) * band(-0.5, 0.1, h) * (1 - band(2.3, 3.0, h)) * (1 - band(0.3, 0.6, k)) : 0.35 * FIELDS.reef(x, z) * band(-2.5, -3.5, h)); },
        size: (x, z) => 0.7 + 0.9 * FIELDS.stones(x + 31, z - 17),
      });
      shingle.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) { m.envMapIntensity = 0.3; m.color.setScalar(0.6); look.dress(m as never); } });
      group.add(shingle.group);
    }, (err) => console.warn('Crag could not build the shingle:', err?.message ?? err)));
  } catch (err) { console.warn('Crag could not dress the shingle:', err); }
  const knobs: Spot[] = stands.flatMap((st) => st.spots.flat());
  return { group, sets, topAt, footAt, walls: walls.flat(2).length, knobs: knobs.length, done: Promise.allSettled(jobs).then((all) => { measureFeet(); return all; }), update(_eye: THREE.Vector3, _sees: THREE.Frustum, camera?: THREE.Camera) {
    if (!camera) return;
    // (every kind of rock chooses its copies' levels every frame: measured, all 125 cost the page nothing to speak of)
    for (const set of sets) set.update(camera);
    // The shingle is another matter. Crag's scatter keeps room for as many stones as its cap (60,000 for each of its
    // eight meshes: the cap counts stones as if they lay everywhere, and here they lie on a tenth of the ground), and
    // each time it lays them it sends all of that room to the graphics card, about 30 MB, to draw under 900 stones:
    // 11 ms of the page's time on every frame of a walk. So it is laid again only once the eye has moved or turned
    // enough to matter, and then only the part of each buffer that holds stones is sent.
    const e = camera.matrixWorld.elements;
    if (shingle && (Math.hypot(e[12] - laid[0], e[13] - laid[1], e[14] - laid[2]) > 0.6 || Math.hypot(e[8] - laid[3], e[9] - laid[4], e[10] - laid[5]) > 0.04)) {
      laid[0] = e[12]; laid[1] = e[13]; laid[2] = e[14]; laid[3] = e[8]; laid[4] = e[9]; laid[5] = e[10];
      shingle.update(camera);
      shingle.group.traverse((o) => {
        const m = o as THREE.InstancedMesh;
        if (!m.isInstancedMesh) return;
        const used = Math.max(m.count, (m.userData.all as number | undefined) ?? 0);
        for (const [attr, size] of [[m.instanceMatrix, 16], [m.geometry.getAttribute('aFade') as THREE.BufferAttribute | undefined, 1]] as const) if (attr && !(attr as unknown as { isStorageInstancedBufferAttribute?: boolean }).isStorageInstancedBufferAttribute) { attr.clearUpdateRanges(); attr.addUpdateRange(0, Math.max(1, used) * size); }
      });
    }
  } };
}
