// The birds: Beastiary's seven (the owner, 4 December: "add the birds from there to the island").
//
//  - seagulls on four beaches round the coast, three to a beach: they stand, walk, hop and peck on the sand, take off
//    when the walker comes close (or when they have stood long enough), wheel over the beach flapping and gliding,
//    and come down again;
//  - ravens inland, in pairs on the dirt paths of the plains and the hill, doing the same, higher;
//  - brown seabirds out over the sea, in pairs off four sides of the island, always on the wing, low over the water;
//  - the four penguins (king, African, crested, little blue) in eight colonies round the coast, on beach sand and the bars:
//    they stand, waddle, flap their flippers and shake their heads, and run from a walker who comes too close.
//
// Every bird is one of Beastiary's skinned beasts (createBeast) playing the tool's own clips: `takeoff`, `fly`,
// `glide`, `land`, `idle`, `walk`, `hop` and `peck` for a flyer, `waddle`, `run`, `idle`, `flap` and `shake` for a
// penguin. The tool moves the joints; where the bird is, which way it faces, how it banks and which clip it plays
// are decided here. Nothing of the tool is changed.
//
// Two things the tool does not do are worked round here. A clip always starts at its beginning, so a change of clip
// is made at the moment the two agree: the tool's `land` begins from the top of the wing's stroke, its `glide` from
// a quarter of the way down it, and the wing's beat is counted here so the change falls there. And `takeoff` and
// `land` are made to be played once but the tool loops every clip, so each is left just before it would begin again.
import * as THREE from 'three/webgpu';
import { createBeast, loadModel, type Beast } from '@beastiary/three';
import type { Recipe } from '@beastiary/core';
import seagull from '@beastiary/beasts/model/seagull/recipe.json';
import seagullFile from '@beastiary/beasts/model/seagull/model.glb?url';
import raven from '@beastiary/beasts/model/raven/recipe.json';
import ravenFile from '@beastiary/beasts/model/raven/model.glb?url';
import brownSeabird from '@beastiary/beasts/model/brown-seabird/recipe.json';
import brownSeabirdFile from '@beastiary/beasts/model/brown-seabird/model.glb?url';
import kingPenguin from '@beastiary/beasts/model/king-penguin/recipe.json';
import kingPenguinFile from '@beastiary/beasts/model/king-penguin/model.glb?url';
import africanPenguin from '@beastiary/beasts/model/african-penguin/recipe.json';
import africanPenguinFile from '@beastiary/beasts/model/african-penguin/model.glb?url';
import crestedPenguin from '@beastiary/beasts/model/crested-penguin/recipe.json';
import crestedPenguinFile from '@beastiary/beasts/model/crested-penguin/model.glb?url';
import littleBluePenguin from '@beastiary/beasts/model/little-blue-penguin/recipe.json';
import littleBluePenguinFile from '@beastiary/beasts/model/little-blue-penguin/model.glb?url';
import { SEA, sample, type IslandMap, type Zone } from './map';
import { SPOTS } from './spots';

type Game = {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; map: IslandMap;
  world: { groundAt(x: number, z: number): number; waterAt(x: number, z: number): number; edge: number };
  zoneAt(x: number, z: number): Zone;
  stands?: { positions: ArrayLike<number>; scale: ArrayLike<number>; count: number; height: number }[];
  onUpdate: ((dt: number, t: number) => void)[];
};
type Place = { x: number; z: number };
/** How far off a bird on the ground is still moved and drawn, and one in the air, metres. */
const GROUND_SEEN = 170, AIR_SEEN = 420;

// (the same small generator the island's other parts use for their own choices: Mulberry32, Tommy Ettinger, public domain)
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export async function createBirds(game: Game) {
  const { world, map } = game, group = new THREE.Group(), pick = rng(71), began = performance.now();
  group.name = 'birds';
  game.scene.add(group);
  // (their pictures are kept small, as the later fish's are: seven more at the tool's full size would not fit the card)
  const small = { most: 1024 };
  const [gullM, ravenM, brownM, kingM, africanM, crestedM, littleM] = await Promise.all([seagullFile, ravenFile, brownSeabirdFile, kingPenguinFile, africanPenguinFile, crestedPenguinFile, littleBluePenguinFile].map((f) => loadModel(f, undefined, small)));
  const length = (r: unknown) => Number((r as { size?: { length?: number } }).size?.length ?? 0.5), beats = (r: unknown) => Number((r as { motion?: { speed?: number } }).motion?.speed ?? 2.6);
  /** One bird, a little larger or smaller than its recipe says. */
  const make = (recipe: unknown, model: typeof gullM, detail: number, grown = 1) => {
    const long = Math.round(length(recipe) * grown * (0.92 + 0.16 * pick()) * 100) / 100;
    const beast = createBeast({ ...(recipe as Recipe), size: { length: long } } as Recipe, { preset: () => undefined, model, detail });
    beast.object.rotation.order = 'YXZ';
    group.add(beast.object);
    return { beast, long };
  };

  // ---- where they live ----
  const edge = world.edge, ground = (x: number, z: number) => world.groundAt(x, z);
  const flat = (x: number, z: number, most: number) => Math.max(Math.abs(ground(x + 1.5, z) - ground(x - 1.5, z)), Math.abs(ground(x, z + 1.5) - ground(x, z - 1.5))) < most;
  // (where a tree stands, by eight-metre squares: a raven does not come down among trunks)
  const treed = new Set<number>(), square = (x: number, z: number) => Math.floor(x / 8 + 512) * 1024 + Math.floor(z / 8 + 512);
  for (const s of game.stands ?? []) if (s.height > 3) for (let k = 0; k < s.count; k++) treed.add(square(s.positions[k * 3], s.positions[k * 3 + 2]));
  const open = (x: number, z: number) => { for (let i = -8; i <= 8; i += 8) for (let j = -8; j <= 8; j += 8) if (treed.has(square(x + i, z + j))) return false; return true; };
  /** Dry sand beside the sea: a little over the water, nearly level, the sea within twenty metres. */
  const onBeach = (x: number, z: number) => {
    const h = ground(x, z);
    if (h < SEA + 0.3 || h > SEA + 1.7 || !flat(x, z, 0.5)) return false;
    for (let k = 0; k < 8; k++) { const px = x + Math.cos(k * 0.7854) * 20, pz = z + Math.sin(k * 0.7854) * 20; if (ground(px, pz) < SEA - 0.3 && world.waterAt(px, pz) === SEA) return true; }
    return false;
  };
  const beaches: Place[] = [], fields: Place[] = [];
  for (let x = -edge + 20; x <= edge - 20; x += 10) for (let z = -edge + 20; z <= edge - 20; z += 10) {
    if (onBeach(x, z)) beaches.push({ x, z });
  }
  // (the ravens: on the dirt paths of the plains and the hill. In the open field the grass stands a metre high and a
  // raven on the ground in it cannot be seen at all; on a path it stands in the open.)
  const onPath = (x: number, z: number) => sample(map.path, x, z) > 0.4;
  for (let x = -edge + 20; x <= edge - 20; x += 5) for (let z = -edge + 20; z <= edge - 20; z += 5) {
    const zone = game.zoneAt(x, z);
    if ((zone === 'plains' || zone === 'hill') && sample(map.path, x, z) > 0.6 && ground(x, z) > SEA + 3 && flat(x, z, 0.7) && open(x, z) && sample(map.lakeEdge, x, z) > 10) fields.push({ x, z });
  }
  const apart = (p: Place, q: Place) => Math.hypot(p.x - q.x, p.z - q.z);
  /** `n` of the places, the first the nearest to `first`, each next one the furthest from those taken. */
  const spread = (all: Place[], first: Place, n: number, taken: Place[] = []) => {
    const out: Place[] = [];
    if (!all.length) return out;
    out.push(all.reduce((a, b) => (apart(a, first) < apart(b, first) ? a : b)));
    while (out.length < n) { let best: Place | null = null, most = 60; for (const p of all) { const d = Math.min(...[...out, ...taken].map((q) => apart(p, q))); if (d > most) { most = d; best = p; } } if (!best) break; out.push(best); }
    return out;
  };
  const gullHomes = spread(beaches, SPOTS.shore, 4);
  // (the penguins: colonies all round the coast, on the sand of the beaches and on the rock and sand bars off the
  // shore, none on the gulls' own sand. The first is the nearest to the black beach; each next one is the furthest
  // from those already chosen, so they are not all by where the walk begins.)
  const COLONIES = 8;
  /** Shore a penguin keeps to: low, nearly level, within sixteen metres of the waterline (sand, bar or shore rock). */
  const onShore = (x: number, z: number) => { const h = ground(x, z), d = sample(map.shore, x, z); return h > SEA + 0.1 && h < SEA + 3.5 && d > 0 && d < 16 && flat(x, z, 0.9); };
  const bars: Place[] = [];
  for (let x = -edge + 20; x <= edge - 20; x += 5) for (let z = -edge + 20; z <= edge - 20; z += 5) if (game.zoneAt(x, z) === 'bar' && onShore(x, z)) bars.push({ x, z });
  const along = [...beaches.filter((p) => onShore(p.x, p.z)), ...bars].filter((p) => gullHomes.every((h) => apart(p, h) > 45));
  const colonies = spread(along, SPOTS.shore, COLONIES), colony = colonies[0] ?? null;
  const ravenHomes = spread(fields, SPOTS.beach, 3);
  // (the seabirds: seventy metres off the shore, on four sides)
  const seaHomes: Place[] = [];
  for (let k = 0; k < 4; k++) {
    const a = 0.4 + k * 1.5708, ux = Math.cos(a), uz = Math.sin(a), far = edge - 30;
    let d = far;
    while (d > 60 && ground(ux * d, uz * d) < SEA - 3) d -= 5;
    const out = Math.min(far, d + 70);
    seaHomes.push({ x: ux * out, z: uz * out });
  }

  // ---- the flyers ----
  interface Kind {
    /** Wing beats a second; metres a second in level flight and on foot; how near the walker may come. */
    rate: number; cruise: number; walk: number; flee: number;
    /** How high over its home it wheels (a range) and how wide; how far it keeps over land and over water. */
    high: [number, number]; wide: [number, number]; overLand: number; overSea: number;
    /** How much of its time in the air it glides (0 to 1), and whether it ever comes down. */
    glides: number; lands: boolean;
    /** How far from its home it may stand, and what ground it keeps to there (any dry, level ground if not said). */
    roam: number; floor?(x: number, z: number): boolean;
  }
  type State = 'stand' | 'takeoff' | 'fly' | 'approach' | 'land';
  interface Flyer {
    beast: Beast; kind: Kind; name: string; home: Place; ok(x: number, z: number): boolean;
    x: number; y: number; z: number; heading: number; bank: number; pitch: number; v: number;
    state: State; doing: 'idle' | 'walk' | 'peck' | 'hop'; t: number; until: number; patience: number;
    /** In the air: the wing's beat (whole beats since the clip began), whether it is gliding and for how long more,
     * how long until it next may, how long until it comes down, its circle, and where it means to land. */
    phase: number; gliding: boolean; glideFor: number; glideIn: number; air: number; R: number; A: number; dir: number; lot: number; spot: Place; from: number;
  }
  const flyers: Flyer[] = [];
  const stand = (b: Flyer) => { b.state = 'stand'; b.doing = 'idle'; b.t = 0; b.until = 1 + pick() * 4; b.patience = 25 + pick() * 60; b.bank = b.pitch = 0; b.v = 0; b.beast.play('idle', 0.8 + 0.4 * pick()); };
  const flap = (b: Flyer, from = 0) => { b.gliding = false; b.beast.play('fly', b.kind.rate); if (from) b.beast.update(from / b.kind.rate); b.phase = from; b.glideIn = (2 + 6 * pick()) * (1.2 - b.kind.glides); };
  const aloft = (b: Flyer) => { b.state = 'fly'; b.t = 0; b.air = b.kind.lands ? 22 + pick() * 40 : Infinity; b.v = b.kind.cruise; flap(b); };
  const flyer = (name: string, recipe: unknown, model: typeof gullM, detail: number, kind: Kind, home: Place, inAir: boolean) => {
    const { beast } = make(recipe, model, detail), ok = (x: number, z: number) => Math.hypot(x - home.x, z - home.z) < kind.roam && ground(x, z) > SEA + 0.05 && flat(x, z, 0.9) && (!kind.floor || kind.floor(x, z));
    const b: Flyer = { beast, kind, name, home, ok, x: home.x, y: 0, z: home.z, heading: pick() * 6.2832, bank: 0, pitch: 0, v: 0, state: 'stand', doing: 'idle', t: 0, until: 0, patience: 0, phase: 0, gliding: false, glideFor: 0, glideIn: 0, air: 0,
      R: kind.wide[0] + pick() * (kind.wide[1] - kind.wide[0]), A: kind.high[0] + pick() * (kind.high[1] - kind.high[0]), dir: pick() < 0.5 ? 1 : -1, lot: pick() * 6.2832, spot: home, from: 0 };
    if (inAir) {
      const a = pick() * 6.2832;
      b.x = home.x + Math.cos(a) * b.R; b.z = home.z + Math.sin(a) * b.R; b.heading = Math.atan2(-Math.sin(a) * b.dir, Math.cos(a) * b.dir);
      b.y = Math.max(SEA, ground(home.x, home.z)) + b.A;
      aloft(b);
    } else {
      for (let t = 0; t < 300; t++) { const a = pick() * 6.2832, d = Math.sqrt(pick()) * kind.roam * 0.7, x = home.x + Math.cos(a) * d, z = home.z + Math.sin(a) * d; if (ok(x, z) && flyers.every((o) => Math.hypot(o.x - x, o.z - z) > 1.2)) { b.x = x; b.z = z; break; } }
      b.y = ground(b.x, b.z);
      stand(b);
    }
    flyers.push(b);
    return b;
  };
  const GULL: Kind = { rate: beats(seagull), cruise: 9, walk: 0.2, flee: 7, high: [14, 26], wide: [22, 42], overLand: 13, overSea: 4, glides: 0.55, lands: true, roam: 16 };
  const RAVEN: Kind = { rate: beats(raven) * 1.15, cruise: 10, walk: 0.24, flee: 10, high: [24, 38], wide: [30, 60], overLand: 20, overSea: 8, glides: 0.25, lands: true, roam: 24, floor: onPath };
  const SEABIRD: Kind = { rate: beats(brownSeabird) * 1.25, cruise: 11.5, walk: 0, flee: 0, high: [3, 9], wide: [45, 70], overLand: 14, overSea: 2.2, glides: 0.6, lands: false, roam: 0 };
  // (on each beach one gull begins in the air; of each pair of ravens, one)
  gullHomes.forEach((h) => { for (let i = 0; i < 3; i++) flyer('seagull', seagull, gullM, 0.5, GULL, h, i === 2); });
  ravenHomes.forEach((h) => { for (let i = 0; i < 2; i++) flyer('raven', raven, ravenM, 0.5, RAVEN, h, i === 1); });
  seaHomes.forEach((h) => { for (let i = 0; i < 2; i++) { const b = flyer('brown-seabird', brownSeabird, brownM, 0.35, SEABIRD, h, true); b.beast.object.traverse((o) => { o.castShadow = false; }); } });

  /** Turns the bird toward a place, no faster than `most` radians a second; gives the turn it made. */
  const steer = (b: Flyer, x: number, z: number, dt: number, most: number) => { const w = clamp(wrap(Math.atan2(x - b.x, z - b.z) - b.heading) * 2.2, -most, most); b.heading += w * dt; return w; };
  /** Moves it on through the air toward the height it wants; the body leans into the turn and tips with the climb. */
  const carry = (b: Flyer, dt: number, w: number, want: number, down: number) => {
    const climb = clamp((want - b.y) * 0.9, -down, 2.6);
    b.x += Math.sin(b.heading) * b.v * dt; b.z += Math.cos(b.heading) * b.v * dt; b.y += climb * dt;
    const ease = Math.min(1, dt * 3);
    b.bank += (clamp(-w * 0.5, -0.65, 0.65) - b.bank) * ease; b.pitch += (-Math.atan2(climb, Math.max(3, b.v)) * 0.7 - b.pitch) * ease;
    return climb;
  };
  /** The wing's beat moved on: whether it has just passed the top of the stroke, and the place a glide begins from. */
  const beat = (b: Flyer, dt: number) => { const before = b.phase; b.phase += dt * b.kind.rate; return { top: Math.floor(before) !== Math.floor(b.phase), quarter: Math.floor(before - 0.26) !== Math.floor(b.phase - 0.26) }; };
  const clear = (b: Flyer, x: number, z: number) => { const g = ground(x, z); return g > SEA + 0.3 ? g + b.kind.overLand : SEA + b.kind.overSea; };

  const stepFlyer = (b: Flyer, dt: number, eye: THREE.Vector3, clock: number) => {
    const k = b.kind, near = Math.hypot(b.x - eye.x, b.z - eye.z);
    b.t += dt;
    if (b.state === 'stand') {
      b.patience -= dt;
      if (near < k.flee || b.patience <= 0) {
        // (away from the walker, if it is the walker that put it up)
        if (near < k.flee) b.heading = Math.atan2(b.x - eye.x, b.z - eye.z) + (pick() - 0.5) * 0.8;
        b.state = 'takeoff'; b.t = 0; b.from = b.y; b.beast.play('takeoff', k.rate);
      } else {
        if (b.t >= b.until) {
          const lot = pick();
          b.t = 0;
          if (lot < 0.4) { b.doing = 'walk'; b.until = 2 + pick() * 4; b.heading += (pick() - 0.5) * 2; b.beast.play('walk', 2.2); }
          else if (lot < 0.68) { b.doing = 'peck'; b.until = 4; b.beast.play('peck', 2.5); }
          else if (lot < 0.78) { b.doing = 'hop'; b.until = 2.5; b.heading += (pick() - 0.5) * 1.2; b.beast.play('hop', 1.6); }
          else { b.doing = 'idle'; b.until = 2 + pick() * 6; b.beast.play('idle', 0.8 + 0.4 * pick()); }
        }
        if (b.doing === 'walk' || b.doing === 'hop') {
          const v = b.doing === 'walk' ? k.walk : k.walk * 1.6, nx = b.x + Math.sin(b.heading) * v * dt, nz = b.z + Math.cos(b.heading) * v * dt;
          if (b.ok(nx, nz)) { b.x = nx; b.z = nz; } else b.heading += (1.2 + pick()) * dt * 3;
        }
        b.y = ground(b.x, b.z);
      }
    } else if (b.state === 'takeoff') {
      // (the first of its five beats is the crouch; then it is away, and climbing over whatever is ahead)
      const T = 5 / k.rate, u = (b.t / T) * 5;
      b.v = k.cruise * smooth(1, 4.5, u);
      b.x += Math.sin(b.heading) * b.v * dt; b.z += Math.cos(b.heading) * b.v * dt;
      b.from += 2.2 * smooth(2, 5, u) * dt; b.y = b.from = Math.max(b.from, ground(b.x, b.z));
      if (b.t >= T - 0.03) aloft(b);
    } else if (b.state === 'fly') {
      const h = b.home, a = Math.atan2(b.z - h.z, b.x - h.x), out = Math.hypot(b.x - h.x, b.z - h.z), lead = out > b.R * 1.6 ? 0 : b.dir * 0.7;
      const w = steer(b, h.x + Math.cos(a + lead) * b.R, h.z + Math.sin(a + lead) * b.R, dt, 1.1);
      const want = Math.max(Math.max(SEA, ground(h.x, h.z)) + b.A * (1 + 0.3 * Math.sin(clock * 0.07 + b.lot)), clear(b, b.x, b.z), clear(b, b.x + Math.sin(b.heading) * 15, b.z + Math.cos(b.heading) * 15));
      const climb = carry(b, dt, w, want, 3);
      if (b.gliding) {
        b.glideFor -= dt; b.v += (k.cruise * 0.9 - b.v) * Math.min(1, dt);
        if (b.glideFor <= 0 || climb > 1.2) flap(b, 0.26);
      } else {
        const at = beat(b, dt);
        b.v += (k.cruise - b.v) * Math.min(1, dt); b.glideIn -= dt; b.air -= dt;
        if (b.glideIn <= 0 && climb < 0.8 && at.quarter && k.glides > 0) { b.gliding = true; b.glideFor = (1.5 + 3.5 * pick()) * (0.5 + k.glides); b.beast.play('glide', 1); }
        else if (b.air <= 0 && k.lands) {
          // (somewhere on its own ground the walker is not standing)
          for (let t = 0; t < 60; t++) { const q = pick() * 6.2832, d = Math.sqrt(pick()) * k.roam * 0.7, x = h.x + Math.cos(q) * d, z = h.z + Math.sin(q) * d; if (b.ok(x, z) && Math.hypot(x - eye.x, z - eye.z) > k.flee * 2.5) { b.spot = { x, z }; b.state = 'approach'; b.t = 0; break; } }
          if (b.state === 'fly') b.air = 8;
        }
      }
    } else if (b.state === 'approach') {
      const s = b.spot, far = Math.hypot(s.x - b.x, s.z - b.z), at = beat(b, dt), slope = ground(s.x, s.z) + 0.4 + clamp((far - 3) * 0.35, 0, b.A), over = b.y - slope;
      // (still high over the place, it wheels down round it, the circle closing as it sinks; once on the slope down
      // to it, it flies straight in)
      let w: number;
      if (over > 3) { const a = Math.atan2(b.z - s.z, b.x - s.x) + b.dir * 0.7, r = clamp(over * 2.5, 10, b.R); w = steer(b, s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, dt, 1.3); }
      else w = steer(b, s.x, s.z, dt, far < 14 ? 3 : 1.5);
      b.v += (Math.min(k.cruise, 4.5 + far * 0.15) - b.v) * Math.min(1, dt * 1.5);
      carry(b, dt, w, Math.max(slope, ground(b.x, b.z) + 0.3), 3.5);
      if (Math.hypot(s.x - eye.x, s.z - eye.z) < k.flee * 1.5 || b.t > 45) { b.state = 'fly'; b.t = 0; b.air = 10 + pick() * 15; }
      else if (far < 4 && b.y - ground(b.x, b.z) < 1.6 && at.top) { b.state = 'land'; b.t = 0; b.from = b.y - ground(b.x, b.z); b.beast.play('land', k.rate); }
    } else {
      // (coming down: it loses its way and its height together, and is on its feet at four fifths of the clip)
      const T = 5 / k.rate, u = b.t / T, ease = Math.min(1, dt * 4);
      b.v *= 1 - Math.min(1, dt * 2.6);
      b.x += Math.sin(b.heading) * b.v * dt; b.z += Math.cos(b.heading) * b.v * dt;
      b.y = Math.max(ground(b.x, b.z), SEA - 0.05) + b.from * (1 - smooth(0, 0.75, u));
      b.bank -= b.bank * ease; b.pitch -= b.pitch * ease;
      if (b.t >= T - 0.03) stand(b);
    }
    b.beast.object.position.set(b.x, b.y, b.z);
    b.beast.object.rotation.set(b.pitch, b.heading, b.bank);
  };

  // ---- the penguins ----
  interface Penguin { beast: Beast; home: Place; x: number; z: number; heading: number; doing: 'idle' | 'waddle' | 'flap' | 'shake' | 'run'; t: number; until: number; pace: number; rate: number }
  const penguins: Penguin[] = [];
  const onColony = (home: Place, x: number, z: number) => Math.hypot(x - home.x, z - home.z) < 15 && onShore(x, z);
  // (drawn larger than the tool's recipes, which are true to life: at 0.9, 0.65, 0.5 and 0.33 m tall they all felt
  // too small beside the walker (the owner, 4 December). Now about 1.25, 1.0, 0.85 and 0.65 m; the recipes are not changed.)
  // (six to a colony: four of one kind and two of the next, as real colonies are mostly one kind; the kinds take turns
  // round the coast, so all four are met on a walk round it)
  const KINDS = [[kingPenguin, kingM, 1.4], [africanPenguin, africanM, 1.55], [crestedPenguin, crestedM, 1.7], [littleBluePenguin, littleM, 2]] as const;
  for (const [k, home] of colonies.entries()) for (let i = 0; i < 6; i++) {
    const [recipe, model, grown] = KINDS[(k + (i < 4 ? 0 : 1)) % 4];
    const { beast, long } = make(recipe, model, 0.5, grown), rate = beats(recipe) * (0.9 + 0.2 * pick());
    let x = home.x, z = home.z;
    for (let t = 0; t < 80; t++) { const a = pick() * 6.2832, d = Math.sqrt(pick()) * 11, px = home.x + Math.cos(a) * d, pz = home.z + Math.sin(a) * d; if (onColony(home, px, pz) && penguins.every((o) => Math.hypot(o.x - px, o.z - pz) > 1.6)) { x = px; z = pz; break; } }
    beast.play('idle', 1);
    // (a waddle's two steps carry it about half its own height; the taller the bird, the further)
    penguins.push({ beast, home, x, z, heading: pick() * 6.2832, doing: 'idle', t: 0, until: pick() * 5, pace: 0.5 * long * rate, rate });
  }
  const stepPenguin = (p: Penguin, dt: number, eye: THREE.Vector3) => {
    const near = Math.hypot(p.x - eye.x, p.z - eye.z);
    p.t += dt;
    if (near < 4.5 && p.doing !== 'run') { p.doing = 'run'; p.t = 0; p.until = 2 + pick() * 2; p.heading = Math.atan2(p.x - eye.x, p.z - eye.z) + (pick() - 0.5) * 0.9; p.beast.play('run', 1); }
    else if (p.t >= p.until) {
      const lot = pick();
      p.t = 0;
      if (p.doing === 'run' && near < 8) p.until = 1.5;
      else if (lot < 0.4) { p.doing = 'waddle'; p.until = 3 + pick() * 6; p.heading += (pick() - 0.5) * 2.4; p.beast.play('waddle', p.rate); }
      else if (lot < 0.52) { p.doing = 'flap'; p.until = 3; p.beast.play('flap', 1); }
      else if (lot < 0.64) { p.doing = 'shake'; p.until = 3; p.beast.play('shake', 1); }
      else { p.doing = 'idle'; p.until = 3 + pick() * 8; p.beast.play('idle', 1); }
    }
    if (p.doing === 'waddle' || p.doing === 'run') {
      const v = p.doing === 'run' ? p.pace * 3.2 : p.pace, nx = p.x + Math.sin(p.heading) * v * dt, nz = p.z + Math.cos(p.heading) * v * dt;
      if (onColony(p.home, nx, nz)) { p.x = nx; p.z = nz; } else p.heading += (1 + pick()) * dt * 2.5;
    }
    p.beast.object.position.set(p.x, ground(p.x, p.z), p.z);
    p.beast.object.rotation.y = p.heading;
  };
  for (const p of penguins) stepPenguin(p, 0, new THREE.Vector3(1e6, 0, 1e6));

  const eye = new THREE.Vector3();
  let clock = 0;
  game.onUpdate.push((dt) => {
    clock += dt;
    game.camera.getWorldPosition(eye);
    for (const b of flyers) {
      const far = Math.hypot(b.x - eye.x, b.z - eye.z), seen = far < (b.state === 'stand' ? GROUND_SEEN : AIR_SEEN);
      b.beast.object.visible = seen;
      if (!seen) continue;
      stepFlyer(b, dt, eye, clock);
      b.beast.update(dt);
    }
    for (const p of penguins) {
      const seen = Math.hypot(p.x - eye.x, p.z - eye.z) < GROUND_SEEN;
      p.beast.object.visible = seen;
      if (!seen) continue;
      stepPenguin(p, dt, eye);
      p.beast.update(dt);
    }
  });
  return { seconds: Math.round((performance.now() - began) / 100) / 10, group, flyers, penguins, gullHomes, ravenHomes, seaHomes, colony, colonies, triangles: [...flyers, ...penguins].reduce((n, b) => n + b.beast.geometry.stats.triangles, 0) };
}
