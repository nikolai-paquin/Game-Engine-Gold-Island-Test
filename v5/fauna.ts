// The island's animals, from the Beastiary tool (read from its own folder, as the other tools are; none of it is
// edited here). Three of its beasts, each a model the owner made in Tripo with a recipe that says how it moves:
//
//  - red arowana, a shoal wheeling in the lake (a fresh-water fish), drawn as one instanced mesh whose swim is worked
//    out in the vertex shader (Beastiary's createShoal);
//  - sturgeon, a few cruising over the sea bed off the black-sand beach, the same way;
//  - dolphins, a pod of five further out where the sea is ten metres deep, wheeling just under the surface so that
//    a back and a fin break it now and then (the same instanced drawing, their swim up and down);
//  - a whale shark, alone, on a slow wide circle beyond the dolphins where the sea is deepest near the beach, five
//    metres under the surface. It is a skinned beast, not an instance, so it wears its recipe's whole look (the
//    greyed colour, the crisp spots, the skin's grain) and bends its spine into the turn;
//  - blue swimmer crabs on the wet sand at the beach's edge, each a skinned beast with jointed legs that walks
//    sideways, stops, and walks on (Beastiary's createBeast and its walk and idle clips);
//  - horseshoe crabs on the sea bed in the shallows off the same beach, creeping forward under a hand to a few
//    metres of water, their tails swaying;
//  - and fourteen more, added together: in the lake (fresh water) blue koi, three kinds of oscar, peacock bass and
//    two arapaima, each kind a small wheel of its own at its own depth; in the sea off the black-sand beach a school
//    of yellowfin tuna, giant and spotted groupers and black sturgeon low over the bed, two leopard sharks, pink
//    jellyfish drifting and pulsing in mid water, and blue and red lobsters walking the shallow bed.
//
// Where they are put is this island's choice and is found from its own ground: the shoals over water deep enough to
// hold them, the crabs between the wash and the dry sand, the horseshoe crabs on the bed just beyond the wash. `?without=animals` leaves them out.
import { params, settings } from './settings';
import * as THREE from 'three/webgpu';
import { createBeast, createShoal, loadModel, water, type Beast } from '@beastiary/three';
import type { Recipe } from '@beastiary/core';
import arowana from '@beastiary/beasts/model/red-arowana/recipe.json';
import sturgeon from '@beastiary/beasts/model/sturgeon/recipe.json';
import crab from '@beastiary/beasts/model/blue-swimmer-crab/recipe.json';
import dolphin from '@beastiary/beasts/model/dolphin/recipe.json';
import whaleShark from '@beastiary/beasts/model/whale-shark/recipe.json';
import horseshoe from '@beastiary/beasts/model/horseshoe-crab/recipe.json';
import crabLimbs from '@beastiary/beasts/model/blue-swimmer-crab/limbs.json';
import arowanaFile from '@beastiary/beasts/model/red-arowana/model.glb?url';
import sturgeonFile from '@beastiary/beasts/model/sturgeon/model.glb?url';
import crabFile from '@beastiary/beasts/model/blue-swimmer-crab/model.glb?url';
import dolphinFile from '@beastiary/beasts/model/dolphin/model.glb?url';
import whaleSharkFile from '@beastiary/beasts/model/whale-shark/model.glb?url';
import horseshoeFile from '@beastiary/beasts/model/horseshoe-crab/model.glb?url';
import blueKoi from '@beastiary/beasts/model/blue-koi/recipe.json';
import blueKoiFile from '@beastiary/beasts/model/blue-koi/model.glb?url';
import greenOscar from '@beastiary/beasts/model/green-oscar/recipe.json';
import greenOscarFile from '@beastiary/beasts/model/green-oscar/model.glb?url';
import tigerOscar from '@beastiary/beasts/model/tiger-oscar/recipe.json';
import tigerOscarFile from '@beastiary/beasts/model/tiger-oscar/model.glb?url';
import redOscar from '@beastiary/beasts/model/red-oscar/recipe.json';
import redOscarFile from '@beastiary/beasts/model/red-oscar/model.glb?url';
import peacockBass from '@beastiary/beasts/model/peacock-bass/recipe.json';
import peacockBassFile from '@beastiary/beasts/model/peacock-bass/model.glb?url';
import arapaima from '@beastiary/beasts/model/arapaima/recipe.json';
import arapaimaFile from '@beastiary/beasts/model/arapaima/model.glb?url';
import yellowfinTuna from '@beastiary/beasts/model/yellowfin-tuna/recipe.json';
import yellowfinTunaFile from '@beastiary/beasts/model/yellowfin-tuna/model.glb?url';
import giantGrouper from '@beastiary/beasts/model/giant-grouper/recipe.json';
import giantGrouperFile from '@beastiary/beasts/model/giant-grouper/model.glb?url';
import spottedGrouper from '@beastiary/beasts/model/spotted-grouper/recipe.json';
import spottedGrouperFile from '@beastiary/beasts/model/spotted-grouper/model.glb?url';
import leopardShark from '@beastiary/beasts/model/leopard-shark/recipe.json';
import leopardSharkFile from '@beastiary/beasts/model/leopard-shark/model.glb?url';
import blackSturgeon from '@beastiary/beasts/model/black-sturgeon/recipe.json';
import blackSturgeonFile from '@beastiary/beasts/model/black-sturgeon/model.glb?url';
import pinkJellyfish from '@beastiary/beasts/model/pink-jellyfish/recipe.json';
import pinkJellyfishFile from '@beastiary/beasts/model/pink-jellyfish/model.glb?url';
import blueLobster from '@beastiary/beasts/model/blue-lobster/recipe.json';
import blueLobsterFile from '@beastiary/beasts/model/blue-lobster/model.glb?url';
import redLobster from '@beastiary/beasts/model/red-lobster/recipe.json';
import redLobsterFile from '@beastiary/beasts/model/red-lobster/model.glb?url';
import blueLobsterLimbs from '@beastiary/beasts/model/blue-lobster/limbs.json';
import redLobsterLimbs from '@beastiary/beasts/model/red-lobster/limbs.json';
import { LAKE, SEA } from './map';
import { SPOTS } from './spots';

type Game = {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; map: { lakeLevel: number };
  world: { groundAt(x: number, z: number): number; waterAt(x: number, z: number): number; edge: number };
  onUpdate: ((dt: number, t: number) => void)[];
};
/** How far off a crab is still moved, and still drawn, metres. */
const NEAR = 70, SEEN = 160;

// (the same small generator the island's other parts use for their own choices: Mulberry32, Tommy Ettinger, public domain)
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export async function createFauna(game: Game) {
  const { scene, world } = game, group = new THREE.Group();
  group.name = 'animals';
  scene.add(group);
  const [arowanaModel, sturgeonModel, crabModel, horseshoeModel, dolphinModel, whaleSharkModel] = await Promise.all([loadModel(arowanaFile), loadModel(sturgeonFile), loadModel(crabFile, crabLimbs as never), loadModel(horseshoeFile), loadModel(dolphinFile), loadModel(whaleSharkFile)]);
  const length = (r: unknown) => Number((r as { size?: { length?: number } }).size?.length ?? 0.5);
  // (two of the tool's recipes are small beside a person, and are drawn larger here; the recipes are not changed.
  // A shoal draws each fish at 0.7 to 1.1 of its recipe's length, so the dolphins at 2.4 m ran from 1.7 m, a calf, and
  // the giant grouper at 1.2 m was no giant. Now the dolphins are 2.0 to 3.2 m and the giant groupers 1.3 to 2.0 m.)
  const sized = <T,>(recipe: T, metres: number): T => ({ ...recipe, size: { ...(recipe as { size?: object }).size, length: metres } });

  // The arowana in the lake: a wheel of them a little under the surface, kept inside the part of the lake deep
  // enough to cover them.
  const lakeLevel = game.map.lakeLevel;
  let reach = 6;
  for (let r = 8; r <= LAKE.r; r += 2) { let ok = true; for (let a = 0; a < 12; a++) if (lakeLevel - world.groundAt(LAKE.x + Math.cos(a * 0.5236) * r, LAKE.z + Math.sin(a * 0.5236) * r) < 2.6) ok = false; if (!ok) break; reach = r; }
  // Swimming free in the lake. Beastiary's shoal turns every fish on one wheel about the shoal's middle, and with six
  // kinds each on a wheel about the same point the lake was a roundabout (the owner, 2 December). Here each fish goes
  // its own way: it wanders, turning a little this way and that; where the water ahead is too shallow for the depth
  // it keeps, or it is at the lake's edge, it turns back toward the middle; and it rises and sinks a little as it
  // goes. The tool's own update is still run, for the beat of the tail, and its wheel's places are then written over
  // (the fish are instances whose place and heading are two attributes: nothing of the tool is changed).
  const roam = (shoal: ReturnType<typeof createShoal>, seed: number, long: number, water = lakeLevel, radius = LAKE.r, headroom = 0.3, /** for those that keep to the bed: how far over it they swim, wherever it goes */ over?: number) => {
    // (the fish's places are written as they lie in the world from the shoal's middle: a turned shoal is set square)
    shoal.object.rotation.y = 0;
    const geometry = (shoal.object as THREE.Mesh).geometry, place = geometry.getAttribute('place') as THREE.BufferAttribute, way = geometry.getAttribute('way') as THREE.BufferAttribute;
    const P = place.array as Float32Array, W = way.array as Float32Array, r = rng(seed), c = shoal.object.position, depthAt = (x: number, z: number) => water - world.groundAt(c.x + x, c.z + z);
    const fish = Array.from({ length: place.count }, (_, i) => {
      // (each begins somewhere in the lake where the water is deep enough for it)
      const y = P[i * 3 + 1]; let x = 0, z = 0;
      for (let t = 0; t < 40; t++) { const a = r() * 6.2832, d = Math.sqrt(r()) * (radius - 4); x = Math.cos(a) * d; z = Math.sin(a) * d; if (depthAt(x, z) > water - (c.y + y) + 0.9) break; x = 0; z = 0; }
      return { x, z, y, heading: r() * 6.2832, turn: 0, speed: long * 0.9 * (0.6 + 0.6 * r()), bob: r() * 6.2832, shy: 0 };
    });
    let clock = 0;
    return (dt: number) => {
      shoal.update(dt); clock += dt;
      fish.forEach((f, i) => {
        f.turn += (r() - 0.5) * dt * 3; f.turn *= 1 - Math.min(1, dt * 0.8);
        const look = Math.max(2.5, long * 3), ax = f.x + Math.sin(f.heading) * look, az = f.z + Math.cos(f.heading) * look;
        if (Math.hypot(ax, az) > radius - 2 || depthAt(ax, az) < (over === undefined ? water - (c.y + f.y) + 0.8 : over + long * 0.9 + 0.8)) f.shy = 1.2;
        if (f.shy > 0) { f.shy -= dt; let d = Math.atan2(-f.x, -f.z) - f.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); f.heading += Math.sign(d) * Math.min(Math.abs(d), dt * 1.4); f.turn = 0; }
        else f.heading += f.turn * dt;
        f.x += Math.sin(f.heading) * f.speed * dt; f.z += Math.cos(f.heading) * f.speed * dt;
        // (and never in the bed or out of the water, whatever the bank does under it: it rides up over a rise)
        const bed = world.groundAt(c.x + f.x, c.z + f.z) + 0.35 - c.y, top = water - headroom - c.y;
        const want = over === undefined ? f.y : bed - 0.35 + over + (0.5 + 0.5 * Math.sin(f.bob)) * long * 0.6;
        P[i * 3] = f.x; P[i * 3 + 1] = Math.min(top, Math.max(bed, want + Math.sin(clock * 0.3 + f.bob) * long * 0.3)); P[i * 3 + 2] = f.z; W[i * 4] = f.heading;
      });
      place.needsUpdate = true; way.needsUpdate = true;
    };
  };
  // All round the island. Every kind of sea fish stood off the one black-sand beach, so a swimmer who went in from
  // any other shore found the sea empty (the owner, 4 December). Each kind now has several home waters spread round
  // the whole coast, at the depth it keeps, and a few of its fish swim free in each as before. A kind is still ONE
  // shoal of Beastiary's (one mesh, one material, one draw): only how many fish it holds grew. On each frame the fish
  // of the homes within sight of the eye are moved and written to the front of the shoal's two attributes, and the
  // shoal is told to draw that many; the rest are neither moved nor drawn.
  type Home = { x: number; z: number; r: number };
  /** A place for a home on the line out from the island's middle at angle `a`: the water nearest the shore that is
   * `deep` metres deep, then half the home's width further out. Where the shelf never gets that deep, its deepest. */
  const coastHome = (a: number, deep: number, r: number): Home | null => {
    const ux = Math.cos(a), uz = Math.sin(a), far = world.edge - 25;
    let at = -1, deepest = -1, most = 0;
    for (let d = far; d >= 40; d -= 3) { const depth = SEA - world.groundAt(ux * d, uz * d); if (depth > most) { most = depth; deepest = d; } if (depth < deep) break; at = d; }
    if (at < 0) { if (most < 2.5) return null; at = deepest; }
    const d = Math.min(far, at + 0.5 * r);
    return { x: ux * d, z: uz * d, r };
  };
  /** Homes for one kind: its first where it always was, and `more` round the coast, the ring turned by `turn` so that
   * the kinds' homes fall between each other's. */
  const homesOf = (first: { x: number; z: number }, r: number, deep: number, more: number, turn: number) => {
    const homes: Home[] = [{ x: first.x, z: first.z, r }];
    for (let k = 0; k < more; k++) { const h = coastHome(turn + (k / more) * 6.2832, deep, r); if (h && !homes.some((o) => Math.hypot(o.x - h.x, o.z - h.z) < r)) homes.push(h); }
    return homes;
  };
  /** Homes for the stretches of shore the rings above leave more than 60 m from any fish (a bay between two lines
   * out from the middle, the strait behind an islet): for each such stretch, the deepest water within 70 m of it. */
  const gapHomes = (r: number, least: number) => {
    const all = Object.values(seaHomes).flat(), added: Home[] = [];
    for (let x = -world.edge + 10; x <= world.edge - 10; x += 10) for (let z = -world.edge + 10; z <= world.edge - 10; z += 10) {
      const depth = SEA - world.groundAt(x, z);
      if (depth < 1.5 || depth > 3 || world.waterAt(x, z) !== SEA) continue;
      if ([...all, ...added].some((h) => Math.hypot(h.x - x, h.z - z) - h.r < 60)) continue;
      let best = { x, z, depth };
      for (let d = 10; d <= 70; d += 10) for (let k = 0; k < 12; k++) { const px = x + Math.cos(k * 0.5236) * d, pz = z + Math.sin(k * 0.5236) * d; if (Math.hypot(px, pz) > world.edge * 1.3 || Math.abs(px) > world.edge - 10 || Math.abs(pz) > world.edge - 10) continue; const dp = SEA - world.groundAt(px, pz); if (dp > best.depth && world.waterAt(px, pz) === SEA) best = { x: px, z: pz, depth: dp }; }
      if (best.depth >= least) added.push({ x: best.x, z: best.z, r });
    }
    return added;
  };
  const SIGHT = 230;
  const roamWide = (shoal: ReturnType<typeof createShoal>, seed: number, long: number, homes: Home[], each: number, /** how far under the surface they swim (a range), or how far over the bed they keep */ level: { under: [number, number] } | { over: number }, headroom = 0.3, sight = SIGHT) => {
    shoal.object.rotation.y = 0; shoal.object.frustumCulled = false;
    const geometry = (shoal.object as THREE.Mesh).geometry as THREE.InstancedBufferGeometry, place = geometry.getAttribute('place') as THREE.BufferAttribute, way = geometry.getAttribute('way') as THREE.BufferAttribute;
    const P = place.array as Float32Array, W = way.array as Float32Array, r = rng(seed), c = shoal.object.position, over = 'over' in level ? level.over : undefined;
    const depthAt = (x: number, z: number) => SEA - world.groundAt(x, z), total = Math.min(place.count, homes.length * each);
    const fish = Array.from({ length: total }, (_, i) => {
      const h = homes[Math.floor(i / each)], under = 'under' in level ? level.under[0] + r() * (level.under[1] - level.under[0]) : 0;
      // (each begins somewhere in its home where the water is deep enough for it)
      let x = h.x, z = h.z;
      for (let t = 0; t < 40; t++) { const a = r() * 6.2832, d = Math.sqrt(r()) * (h.r - 4); x = h.x + Math.cos(a) * d; z = h.z + Math.sin(a) * d; if (depthAt(x, z) > (over === undefined ? under + 0.9 : over + 0.9)) break; x = h.x; z = h.z; }
      // (its own beat, size and pace: the tool's, as it first made them)
      return { h, x, z, under, heading: r() * 6.2832, turn: 0, speed: long * 0.9 * (0.6 + 0.6 * r()), bob: r() * 6.2832, shy: 0, phase: W[i * 4 + 1], size: W[i * 4 + 2], rate: W[i * 4 + 3] };
    });
    // (the tool's own step is kept only for its clock, the beat of the tails: told it has one fish, it moves one)
    shoal.setCount(1);
    let clock = 0;
    const near = new Map<Home, boolean>();
    return (dt: number, eye: THREE.Vector3) => {
      shoal.update(dt); clock += dt;
      for (const h of homes) near.set(h, Math.hypot(h.x - eye.x, h.z - eye.z) < sight + h.r);
      let n = 0;
      for (const f of fish) {
        if (!near.get(f.h)) continue;
        const h = f.h;
        f.turn += (r() - 0.5) * dt * 3; f.turn *= 1 - Math.min(1, dt * 0.8);
        const look = Math.max(2.5, long * 3), ax = f.x + Math.sin(f.heading) * look, az = f.z + Math.cos(f.heading) * look;
        if (Math.hypot(ax - h.x, az - h.z) > h.r - 2 || depthAt(ax, az) < (over === undefined ? f.under + 0.8 : over + long * 0.9 + 0.8)) f.shy = 1.2;
        if (f.shy > 0) { f.shy -= dt; let d = Math.atan2(h.x - f.x, h.z - f.z) - f.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); f.heading += Math.sign(d) * Math.min(Math.abs(d), dt * 1.4); f.turn = 0; }
        else f.heading += f.turn * dt;
        f.x += Math.sin(f.heading) * f.speed * dt; f.z += Math.cos(f.heading) * f.speed * dt;
        // (never in the bed or out of the water)
        const bed = world.groundAt(f.x, f.z) + 0.35, top = SEA - headroom;
        // (over ground higher than the water can cover it, a sea stack's foot say, it is not drawn till it has swum off)
        if (bed > top) continue;
        const want = over === undefined ? SEA - f.under : bed - 0.35 + over + (0.5 + 0.5 * Math.sin(f.bob)) * long * 0.6;
        P[n * 3] = f.x - c.x; P[n * 3 + 1] = Math.min(top, Math.max(bed, want + Math.sin(clock * 0.3 + f.bob) * long * 0.3)) - c.y; P[n * 3 + 2] = f.z - c.z;
        W[n * 4] = f.heading; W[n * 4 + 1] = f.phase; W[n * 4 + 2] = f.size; W[n * 4 + 3] = f.rate;
        n++;
      }
      geometry.instanceCount = n; shoal.object.visible = n > 0;
      if (n) { place.needsUpdate = true; way.needsUpdate = true; }
    };
  };
  /** Homes over the whole sea, not only along the shore: one to each square of `spacing` metres, set off a little by
   * lot, wherever the sea is between `least` and `most` metres deep. */
  const seaGrid = (spacing: number, least: number, most: number, seed: number, r: number) => {
    const lot = rng(seed), out: Home[] = [], edge = world.edge - 8;
    for (let x = -edge + spacing / 2; x < edge; x += spacing) for (let z = -edge + spacing / 2; z < edge; z += spacing) {
      const px = x + (lot() - 0.5) * spacing * 0.7, pz = z + (lot() - 0.5) * spacing * 0.7;
      if (Math.abs(px) > edge || Math.abs(pz) > edge) continue;
      const depth = SEA - world.groundAt(px, pz);
      if (depth >= least && depth <= most && world.waterAt(px, pz) === SEA) out.push({ x: px, z: pz, r });
    }
    return out;
  };
  // Small fish in schools. The big fish go each its own way; small ones keep together. Each home has one school: a
  // middle that wanders its home water at a swimming pace, turning back at the home's edge and from the shallows, and
  // the fish each at a place of their own round it (a ball pressed flat, `ball` metres across the way they swim),
  // turning as one when the middle turns, with a little sway of their own. As with the big fish, a kind is one shoal
  // of the tool's and only the schools within sight are moved and drawn.
  const schoolWide = (shoal: ReturnType<typeof createShoal>, seed: number, homes: Home[], each: number, pace: number, ball: number, sight: number) => {
    shoal.object.rotation.y = 0; shoal.object.frustumCulled = false;
    const geometry = (shoal.object as THREE.Mesh).geometry as THREE.InstancedBufferGeometry, place = geometry.getAttribute('place') as THREE.BufferAttribute, way = geometry.getAttribute('way') as THREE.BufferAttribute;
    const P = place.array as Float32Array, W = way.array as Float32Array, r = rng(seed), c = shoal.object.position;
    const packs = homes.map((h) => { const depth = SEA - world.groundAt(h.x, h.z); return { h, x: h.x, z: h.z, heading: r() * 6.2832, turn: 0, shy: 0, under: Math.max(0.7, Math.min(depth - 1.2, 0.8 + r() * 4.5)), near: false }; });
    const total = Math.min(place.count, homes.length * each);
    const fish = Array.from({ length: total }, (_, i) => {
      let a = 0, b = 0, d = 0; do { a = r() * 2 - 1; b = r() * 2 - 1; d = r() * 2 - 1; } while (a * a + b * b + d * d > 1);
      return { p: packs[Math.floor(i / each)], ox: a * ball * 0.7, oy: b * ball * 0.28, oz: d * ball * 0.5, wob: r() * 6.2832, phase: W[i * 4 + 1], size: W[i * 4 + 2], rate: W[i * 4 + 3] };
    });
    shoal.setCount(1);
    let clock = 0;
    return (dt: number, eye: THREE.Vector3) => {
      shoal.update(dt); clock += dt;
      for (const p of packs) {
        p.near = Math.hypot(p.h.x - eye.x, p.h.z - eye.z) < sight + p.h.r;
        if (!p.near) continue;
        p.turn += (r() - 0.5) * dt * 2; p.turn *= 1 - Math.min(1, dt * 0.6);
        const ax = p.x + Math.sin(p.heading) * (ball + 3), az = p.z + Math.cos(p.heading) * (ball + 3);
        if (Math.hypot(ax - p.h.x, az - p.h.z) > p.h.r - 2 || SEA - world.groundAt(ax, az) < p.under + 0.9) p.shy = 1.5;
        if (p.shy > 0) { p.shy -= dt; let d = Math.atan2(p.h.x - p.x, p.h.z - p.z) - p.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); p.heading += Math.sign(d) * Math.min(Math.abs(d), dt * 0.7); p.turn = 0; }
        else p.heading += p.turn * dt;
        p.x += Math.sin(p.heading) * pace * dt; p.z += Math.cos(p.heading) * pace * dt;
      }
      let n = 0;
      for (const f of fish) {
        const p = f.p;
        if (!p.near) continue;
        const sn = Math.sin(p.heading), cs = Math.cos(p.heading), side = f.oz + Math.sin(clock * 0.9 + f.wob) * 0.2, x = p.x + sn * f.ox + cs * side, z = p.z + cs * f.ox - sn * side;
        const bed = world.groundAt(x, z) + 0.3, y = Math.min(SEA - 0.25, Math.max(bed, SEA - p.under + f.oy + Math.sin(clock * 0.5 + f.wob * 2) * 0.12));
        // (a fish whose place in the school is over the shallows or a rock just now is not drawn, rather than drawn in the ground)
        if (bed > SEA - 0.3) continue;
        P[n * 3] = x - c.x; P[n * 3 + 1] = y - c.y; P[n * 3 + 2] = z - c.z;
        W[n * 4] = p.heading + Math.sin(clock * 1.3 + f.wob) * 0.12; W[n * 4 + 1] = f.phase; W[n * 4 + 2] = f.size; W[n * 4 + 3] = f.rate;
        n++;
      }
      geometry.instanceCount = n; shoal.object.visible = n > 0;
      if (n) { place.needsUpdate = true; way.needsUpdate = true; }
    };
  };
  /** The sea's kinds, each stepped every frame with the eye's place. */
  const wide: ((dt: number, eye: THREE.Vector3) => void)[] = [], seaHomes: Record<string, Home[]> = {};
  const MORE = 8;
  // (`detail: 1` throughout this file: each model as it was made. Beastiary's lighter mesh, at a half, comes out of
  // its simplifier in pieces: the dolphin's had 6,315 edges with a triangle on one side only, out of about 16,500, and
  // the body showed slits and torn flippers from any distance, swimming or still. At full detail it has 800, and none
  // that show. The fault is the tool's; nothing in its folder was changed.)
  const lakeShoal = createShoal(arowana as unknown as Recipe, arowanaModel, { count: 36, spread: Math.min(reach, 20) / length(arowana), detail: 1 });
  lakeShoal.object.position.set(LAKE.x, lakeLevel - 1.5, LAKE.z);
  const lakeStep = roam(lakeShoal, 7, length(arowana));
  group.add(lakeShoal.object);

  // The sturgeon in the sea: out from the black-sand beach until the bed is four metres down, then low over it.
  const from = SPOTS.shore, away = new THREE.Vector2(from.x, from.z).normalize();
  let sx = from.x, sz = from.z;
  for (let d = 0; d < 260 && SEA - world.groundAt(sx, sz) < 4.2; d += 3) { sx = from.x + away.x * d; sz = from.z + away.y * d; }
  // A travelling school (Beastiary's 'school' form): the fish packed close, all swimming the same way along a long
  // figure of eight, so that they cover ground instead of wheeling about one spot. The road is laid along the shore
  // (its long way across the line out to sea), and before the school is made the bed is read all the way round it:
  // where the water over the road is too shallow for the pack, the road is drawn in until it is not. `level` says
  // how the pack is held: its top fish `under` metres below the surface, or its lowest `over` metres off the highest
  // bed on its road.
  // (a turn about the upright that lays the road's long way along the shore)
  const shoreYaw = Math.atan2(away.x, away.y);
  const travelling = (recipe: unknown, model: Parameters<typeof createShoal>[1], count: number, cx: number, cz: number, want: number, level: { under?: number; over?: number }, detail: number) => {
    const long = length(recipe), pack = 0.9 * long * 0.62 * Math.cbrt(count) * 0.6 + 0.25 * long, c = Math.cos(shoreYaw), sn = Math.sin(shoreYaw);
    let reach = want, y = SEA - 1;
    for (;; reach *= 0.8) {
      let bed = -Infinity;
      for (let i = 0; i < 72; i++) { const t = (i / 72) * 6.2832, lx = reach * Math.sin(t), lz = reach * 0.55 * Math.sin(2 * t); bed = Math.max(bed, world.groundAt(cx + lx * c + lz * sn, cz - lx * sn + lz * c)); }
      y = level.under !== undefined ? SEA - level.under - pack : bed + (level.over ?? 0.5) + pack;
      if ((y - pack >= bed + 0.4 && y + pack <= SEA - 0.1) || reach < 8) { y = Math.min(Math.max(y, bed + 0.4 + pack), Math.max(bed + 0.4 + pack, SEA - 0.1 - pack)); break; }
    }
    const shoal = createShoal(recipe as Recipe, model, { count, form: 'school', range: reach / long, detail, rise: [-0.25, 0.25] });
    shoal.object.position.set(cx, y, cz); shoal.object.rotation.y = shoreYaw;
    group.add(shoal.object);
    return { shoal, reach };
  };
  { const homes = (seaHomes.sturgeon = homesOf({ x: sx, z: sz }, 45, 4.2, MORE, 0.2)); var seaShoal = travelling(sturgeon, sturgeonModel, homes.length * 5, sx, sz, 45, { over: 0.5 }, 1).shoal; wide.push(roamWide(seaShoal, 21, length(sturgeon), homes, 5, { over: 0.9 })); }
  // (the sea's fish swim free too, as the lake's do: the owner, 4 December. Each kind keeps within a round of water
  // about where its school was put, wide for the swimmers and narrow for those that keep to the bed, and each fish
  // goes its own way in it; the tool's travelling road and its wheels are written over as in the lake.)

  // The dolphins: on out past the sturgeon until the bed is ten metres down, a wheel twenty metres across, each
  // keeping between a body's depth under the surface and just touching it.
  let dx = sx, dz = sz;
  for (let d = 0; d < 420 && SEA - world.groundAt(dx, dz) < 10; d += 4) { dx = sx + away.x * d; dz = sz + away.y * d; }
  // (since the school form came: they travel a figure of eight some 140 m long, the highest of them with its back
  // and fin through the surface)
  { const homes = (seaHomes.dolphin = homesOf({ x: dx, z: dz }, 70, 10, MORE, 0.55)); var pod = travelling(sized(dolphin, 2.9), dolphinModel, homes.length * 4, dx, dz, 70, { under: 0.2 }, 1).shoal; wide.push(roamWide(pod, 22, 2.9, homes, 4, { under: [0.35, 2.4] }, -0.1)); }
  // (the dolphins may come up until their backs break the surface)

  // The whale shark: on out past the dolphins until the bed is sixteen metres down, then a circle fifty metres
  // across at about a metre a second.
  let wx = dx, wz = dz;
  // (no further than 150 m beyond the dolphins: the first form of this walked on until the bed was sixteen metres down,
  // which on this shelf is past the edge of the land's square, out of the walker's reach; the deepest place found is taken)
  { let deepest = world.groundAt(wx, wz); for (let d = 0; d <= 150; d += 5) { const x = dx + away.x * d, z = dz + away.y * d, bed = world.groundAt(x, z); if (bed < deepest) { deepest = bed; wx = x; wz = z; } if (SEA - bed >= 16) break; } }
  const shark = createBeast(whaleShark as unknown as Recipe, { preset: () => undefined, model: whaleSharkModel, detail: 1 });
  shark.play('swim', Number((whaleShark as { motion?: { speed?: number } }).motion?.speed ?? 0.35));
  // (it leans into its turn: the circle is always to the same side)
  shark.swim({ pace: 0.8, turn: -0.18 });
  group.add(shark.object);
  const lap = { angle: 0, radius: 25, depth: Math.max(2, Math.min(5, SEA - world.groundAt(wx, wz) - 4)) };
  const cruise = (dt: number) => {
    lap.angle += dt / lap.radius;
    shark.object.position.set(wx + Math.sin(lap.angle) * lap.radius, SEA - lap.depth - 1.2 + Math.sin(lap.angle * 3) * 0.8, wz + Math.cos(lap.angle) * lap.radius);
    shark.object.rotation.y = lap.angle + Math.PI / 2;
    shark.update(dt);
  };
  cruise(0);

  // The crabs: on the wet sand round the same beach, between a hand under the sea's level and a stride above it.
  const pick = rng(53), crabs: { beast: Beast; x: number; z: number; yaw: number; way: number; until: number; walking: boolean }[] = [];
  const onWetSand = (x: number, z: number) => { const h = world.groundAt(x, z); return h > SEA - 0.12 && h < SEA + 0.55; };
  for (let tries = 0; tries < 4000 && crabs.length < 7; tries++) {
    const x = from.x + (pick() - 0.5) * 90, z = from.z + (pick() - 0.5) * 90;
    if (!onWetSand(x, z) || crabs.some((c) => Math.hypot(c.x - x, c.z - z) < 2.5)) continue;
    const beast = createBeast({ ...(crab as unknown as Recipe), seed: crabs.length + 1, size: { length: Math.round((0.26 + pick() * 0.14) * 100) / 100 } }, { preset: () => undefined, model: crabModel, detail: 1 });
    beast.play('idle', 1);
    group.add(beast.object);
    crabs.push({ beast, x, z, yaw: pick() * Math.PI * 2, way: pick() < 0.5 ? 1 : -1, until: pick() * 4, walking: false });
  }
  const place = (c: (typeof crabs)[number]) => { c.beast.object.position.set(c.x, world.groundAt(c.x, c.z), c.z); c.beast.object.rotation.y = c.yaw; };
  crabs.forEach(place);

  // The horseshoe crabs: on the bed off the same beach, where the water is between a hand and two and a half metres
  // deep. Each creeps the way it faces, slowly turning, and turns back when the bed ahead is too deep or too dry.
  const creepers: { beast: Beast; x: number; z: number; yaw: number; bend: number }[] = [];
  const onShallowBed = (x: number, z: number) => { const d = SEA - world.groundAt(x, z); return d > 0.25 && d < 2.5; };
  for (let tries = 0; tries < 6000 && creepers.length < 6; tries++) {
    const x = from.x + (pick() - 0.5) * 150, z = from.z + (pick() - 0.5) * 150;
    if (!onShallowBed(x, z) || creepers.some((c) => Math.hypot(c.x - x, c.z - z) < 4)) continue;
    const beast = createBeast({ ...(horseshoe as unknown as Recipe), seed: creepers.length + 1, size: { length: Math.round((0.36 + pick() * 0.2) * 100) / 100 } }, { preset: () => undefined, model: horseshoeModel, detail: 1 });
    beast.play('swim', 0.5);
    group.add(beast.object);
    creepers.push({ beast, x, z, yaw: pick() * Math.PI * 2, bend: (pick() - 0.5) * 0.2 });
  }
  const settle = (c: (typeof creepers)[number]) => { c.beast.object.position.set(c.x, world.groundAt(c.x, c.z), c.z); c.beast.object.rotation.y = c.yaw; };
  creepers.forEach(settle);

  // The fourteen added together. Their pictures are kept small (1024 across): with twenty kinds on the island, each
  // at the tool's full 4096 would take more of the graphics card's memory than everything else here. They are drawn
  // at half detail, which Beastiary's simplifier now makes without tearing (it was mended on 2026-12-02: the
  // dolphin's half-detail mesh went from 6,315 open edges to 13; the animals above were left at full detail).
  const small = { most: 1024 }, HALF = 0.5;
  const [koiM, greenM, tigerM, redM, bassM, arapaimaM, tunaM, giantM, spottedM, leopardM, blackM, jellyM, blueLobsterM, redLobsterM] = await Promise.all([
    loadModel(blueKoiFile, undefined, small), loadModel(greenOscarFile, undefined, small), loadModel(tigerOscarFile, undefined, small), loadModel(redOscarFile, undefined, small),
    loadModel(peacockBassFile, undefined, small), loadModel(arapaimaFile, undefined, small), loadModel(yellowfinTunaFile, undefined, small), loadModel(giantGrouperFile, undefined, small),
    loadModel(spottedGrouperFile, undefined, small), loadModel(leopardSharkFile, undefined, small), loadModel(blackSturgeonFile, undefined, small), loadModel(pinkJellyfishFile, undefined, small),
    loadModel(blueLobsterFile, blueLobsterLimbs as never, small), loadModel(redLobsterFile, redLobsterLimbs as never, small),
  ]);
  // A school: one kind on a wheel of its own. Each is only moved and drawn while the eye is within sight of it.
  const schools: { shoal: ReturnType<typeof createShoal>; x: number; z: number; step?: (dt: number) => void; far?: number }[] = [];
  const school = (recipe: unknown, model: typeof koiM, count: number, across: number, x: number, y: number, z: number, rise: [number, number]) => {
    const shoal = createShoal(recipe as Recipe, model, { count, spread: across / length(recipe), detail: HALF, rise });
    shoal.object.position.set(x, y, z);
    group.add(shoal.object);
    schools.push({ shoal, x, z });
  };
  // in the lake, each kind at its own depth and reach
  const inLake = (recipe: unknown, model: typeof koiM, count: number, across: number, under: number) => { school(recipe, model, count, Math.min(reach, across), LAKE.x, lakeLevel - under, LAKE.z, [-0.4, 0.4]); const s = schools[schools.length - 1]; s.step = roam(s.shoal, 11 + schools.length, length(recipe)); };
  inLake(blueKoi, koiM, 5, 14, 1.0);
  inLake(greenOscar, greenM, 3, 9, 2.0); inLake(tigerOscar, tigerM, 3, 7, 2.4); inLake(redOscar, redM, 3, 11, 2.8);
  inLake(peacockBass, bassM, 3, 17, 3.0);
  inLake(arapaima, arapaimaM, 2, 12, 3.8);
  // in the sea: along the shore from the beach by `along` metres, then out until the bed is `deep` metres down
  const side = new THREE.Vector2(-away.y, away.x);
  // (never more than 180 m out: where the shelf is too shallow to reach `deep` by then, the deepest place found is taken)
  // (the school just made, set swimming free within `round` metres of where it was put)
  const freeInSea = (seed: number, long: number, round: number, over: number) => { const s = schools[schools.length - 1]; s.far = round; s.step = roam(s.shoal, seed, long, SEA, round, 0.3, over); };
  const offshore = (deep: number, along: number) => {
    let best = { x: from.x + side.x * along, z: from.z + side.y * along, bed: Infinity };
    for (let d = 0; d <= 180; d += 3) {
      const x = from.x + side.x * along + away.x * d, z = from.z + side.y * along + away.y * d, bed = world.groundAt(x, z);
      if (bed < best.bed) best = { x, z, bed };
      if (SEA - bed >= deep) break;
    }
    return best;
  };
  // (the tuna and the black sturgeon travel as schools; the groupers and the leopard sharks, which keep to a place, do not)
  const wideShoals: ReturnType<typeof createShoal>[] = [];
  { const at = offshore(12, 60), homes = (seaHomes.tuna = homesOf(at, 60, 12, MORE, 0.9)), t = travelling(yellowfinTuna, tunaM, homes.length * 12, at.x, at.z, 60, { under: 2 }, HALF); wideShoals.push(t.shoal); wide.push(roamWide(t.shoal, 23, length(yellowfinTuna), homes, 12, { under: [1.6, 6] })); }
  /** A kind that keeps to a place, in every one of its homes: one shoal of the tool's, not listed among the lake's schools. */
  const keepers = (name: string, recipe: unknown, model: typeof koiM, each: number, at: { x: number; z: number; bed: number }, r: number, deep: number, over: number, seed: number, long: number, turn: number) => {
    const homes = (seaHomes[name] = homesOf(at, r, deep, MORE, turn)), shoal = createShoal(recipe as Recipe, model, { count: homes.length * each, spread: 6 / length(recipe), detail: HALF, rise: [0, 0.6] });
    shoal.object.position.set(at.x, at.bed + over, at.z); group.add(shoal.object); wideShoals.push(shoal); wide.push(roamWide(shoal, seed, long, homes, each, { over }));
  };
  keepers('giantGrouper', sized(giantGrouper, 1.8), giantM, 2, offshore(6, -50), 22, 6, 1.0, 25, 1.8, 1.3);
  keepers('spottedGrouper', spottedGrouper, spottedM, 3, offshore(4, -25), 18, 4, 0.6, 26, length(spottedGrouper), 1.65);
  keepers('leopardShark', leopardShark, leopardM, 2, offshore(5, 40), 30, 5, 0.8, 27, length(leopardShark), 2.0);
  { const at = offshore(5, 85), homes = (seaHomes.blackSturgeon = [...homesOf(at, 35, 5, MORE, 2.35), ...gapHomes(35, 3.2)]), t = travelling(blackSturgeon, blackM, homes.length * 4, at.x, at.z, 35, { over: 0.5 }, HALF); wideShoals.push(t.shoal); wide.push(roamWide(t.shoal, 24, length(blackSturgeon), homes, 4, { over: 0.8 })); }

  // The small fish, everywhere. The sea still felt empty (the owner, 4 December): dolphins could be seen all round, but
  // little else, since the other kinds are few and keep low. Beastiary has no small sea fish of its own, so its models
  // are grown small: the tuna at a quarter of a metre makes a silver baitfish, and the lake's oscars, koi and bass, at
  // their own small sizes, stand for reef fish. Schools of baitfish in every 48 m square of the whole sea, in mid
  // water; schools of bass further apart; and the bright small ones low over the bed wherever the water is two to
  // eight metres deep, all round every shore. They are seen from near, so they are grown light and only those within
  // about 85 metres of the eye are moved and drawn. (?smallfish=0 leaves them out)
  if (params.get('smallfish') !== '0' && settings.animals === 'all') {
    const LIGHT = 0.15, NEAR = 85;
    const schoolOf = (name: string, recipe: unknown, model: typeof koiM, homes: Home[], each: number, pace: number, ball: number, seed: number) => {
      if (!homes.length) return;
      seaHomes[name] = homes;
      const shoal = createShoal(recipe as Recipe, model, { count: homes.length * each, detail: LIGHT });
      shoal.object.position.set(homes[0].x, SEA - 2, homes[0].z); group.add(shoal.object); wideShoals.push(shoal);
      wide.push(schoolWide(shoal, seed, homes, each, pace, ball, NEAR));
    };
    schoolOf('baitfish', sized(yellowfinTuna, 0.28), tunaM, seaGrid(48, 2.6, 99, 51, 22), 42, 0.75, 3.4, 61);
    schoolOf('bass', sized(peacockBass, 0.45), bassM, seaGrid(90, 4, 99, 52, 30), 12, 0.6, 4, 62);
    // (the reef fish: each goes its own way over the bed, fourteen to a home, the four kinds' homes dealt out in turn)
    const reef = seaGrid(34, 2, 8, 53, 15), kinds: [string, unknown, typeof koiM, number][] = [['tigerOscar', tigerOscar, tigerM, 0.3], ['blueKoi', sized(blueKoi, 0.38), koiM, 0.38], ['redOscar', redOscar, redM, 0.3], ['greenOscar', greenOscar, greenM, 0.3]];
    kinds.forEach(([name, recipe, model, long], k) => {
      const homes = reef.filter((_, i) => i % kinds.length === k);
      if (!homes.length) return;
      seaHomes[name] = homes;
      const shoal = createShoal(recipe as Recipe, model, { count: homes.length * 14, detail: LIGHT });
      shoal.object.position.set(homes[0].x, SEA - 2, homes[0].z); group.add(shoal.object); wideShoals.push(shoal);
      wide.push(roamWide(shoal, 63 + k, long, homes, 14, { over: 0.45 }, 0.3, NEAR));
    });
  }

  // The jellyfish: four in mid water where the bed is seven metres down, each a skinned beast (its bell's pulse is
  // the recipe's coat, which an instance does not wear), rising and sinking slowly and drifting in a small circle.
  const jellies: { beast: Beast; x: number; z: number; low: number; high: number; turn: number }[] = [];
  { const at = offshore(8, 20);
    for (let i = 0; i < 4; i++) {
      const beast = createBeast({ ...(pinkJellyfish as unknown as Recipe), seed: i + 1, size: { length: Math.round((0.3 + pick() * 0.25) * 100) / 100 } }, { preset: () => undefined, model: jellyM, detail: HALF });
      beast.play('swim', Number((pinkJellyfish as { motion?: { speed?: number } }).motion?.speed ?? 0.55));
      group.add(beast.object);
      const x = at.x + (pick() - 0.5) * 14, z = at.z + (pick() - 0.5) * 14;
      const low = world.groundAt(x, z) + 1.2;
      beast.object.position.set(x, low, z);
      jellies.push({ beast, x, z, low, high: Math.max(low + 0.6, SEA - 1.6), turn: pick() * 6.28 });
    } }

  // The lobsters: two blue and two red on the shallow bed with the horseshoe crabs, walking the way they face.
  for (const [recipe, model] of [[blueLobster, blueLobsterM], [redLobster, redLobsterM], [blueLobster, blueLobsterM], [redLobster, redLobsterM]] as const) {
    for (let tries = 0; tries < 3000; tries++) {
      const x = from.x + (pick() - 0.5) * 150, z = from.z + (pick() - 0.5) * 150;
      if (!onShallowBed(x, z) || SEA - world.groundAt(x, z) < 0.8 || creepers.some((c) => Math.hypot(c.x - x, c.z - z) < 4)) continue;
      const beast = createBeast({ ...(recipe as unknown as Recipe), seed: creepers.length + 1 }, { preset: () => undefined, model, detail: HALF });
      beast.play('walk', 1.2);
      group.add(beast.object);
      const c = { beast, x, z, yaw: pick() * Math.PI * 2, bend: (pick() - 0.5) * 0.2 };
      creepers.push(c); settle(c);
      break;
    }
  }

  const eye = new THREE.Vector3();
  let clock = 0;
  game.onUpdate.push((dt) => {
    clock += dt;
    game.camera.getWorldPosition(eye);
    // (the rippling light is only on the animals when the eye is under the water with them)
    water.time.value = clock;
    water.amount.value = eye.y < world.waterAt(eye.x, eye.z) ? 1 : 0;
    lakeStep(dt); for (const stepSea of wide) stepSea(dt, eye); cruise(dt);
    for (const s of schools) { const seen = Math.hypot(s.x - eye.x, s.z - eye.z) < 220 + (s.far ?? 0); s.shoal.object.visible = seen; if (seen) { if (s.step) s.step(dt); else s.shoal.update(dt); } }
    for (const j of jellies) {
      const far = Math.hypot(j.x - eye.x, j.z - eye.z);
      j.beast.object.visible = far < SEEN;
      if (far > SEEN) continue;
      // (up and down over two minutes, round a circle a metre and a half across)
      j.turn += dt * 0.05;
      j.beast.object.position.set(j.x + Math.sin(j.turn * 3) * 0.75, j.low + (j.high - j.low) * (0.5 + 0.5 * Math.sin(j.turn)), j.z + Math.cos(j.turn * 3) * 0.75);
      j.beast.update(dt);
    }
    for (const c of crabs) {
      const far = Math.hypot(c.x - eye.x, c.z - eye.z);
      c.beast.object.visible = far < SEEN;
      if (far > NEAR) continue;
      c.until -= dt;
      if (c.until <= 0) {
        // a crab walks a few seconds, then stands a few; each time it sets off it may turn and may go the other way
        c.walking = !c.walking;
        c.until = c.walking ? 2 + pick() * 4 : 1.5 + pick() * 5;
        if (c.walking) { c.yaw += (pick() - 0.5) * 1.6; if (pick() < 0.35) c.way = -c.way; }
        c.beast.play(c.walking ? 'walk' : 'idle', c.walking ? 1.8 : 1);
      }
      if (c.walking) {
        // sideways: along the crab's own left or right, at a quarter of a metre a second
        const step = 0.24 * dt * c.way, nx = c.x + Math.cos(c.yaw) * step, nz = c.z - Math.sin(c.yaw) * step;
        if (onWetSand(nx, nz)) { c.x = nx; c.z = nz; place(c); } else { c.way = -c.way; c.yaw += 0.5; }
      }
      c.beast.update(dt);
    }
    for (const c of creepers) {
      const far = Math.hypot(c.x - eye.x, c.z - eye.z);
      c.beast.object.visible = far < SEEN;
      if (far > NEAR) continue;
      // forward, at six centimetres a second, along a slow curve
      c.yaw += c.bend * dt;
      const nx = c.x + Math.sin(c.yaw) * 0.06 * dt, nz = c.z + Math.cos(c.yaw) * 0.06 * dt;
      if (onShallowBed(nx, nz)) { c.x = nx; c.z = nz; } else { c.yaw += 0.6 * dt * (c.bend < 0 ? -1 : 1) + 0.02; }
      settle(c);
      c.beast.update(dt);
    }
  });
  return { group, whaleShark: shark, crabs: crabs.map((c) => c.beast), horseshoes: creepers.map((c) => c.beast), jellyfish: jellies.map((j) => j.beast), seaHomes, shoals: [lakeShoal, seaShoal, pod, ...wideShoals, ...schools.map((s) => s.shoal)], triangles: lakeShoal.triangles + seaShoal.triangles + pod.triangles + wideShoals.reduce((n, s) => n + s.triangles, 0) + schools.reduce((n, s) => n + s.shoal.triangles, 0) + [...crabs, ...creepers, ...jellies].reduce((n, c) => n + c.beast.geometry.stats.triangles, 0) };
}
