// The island's fresh water: the lake, the streams and the fall, as ONE surface.
//
// It was three kinds of sheet (a lake sheet, strips along the streams, a falling sheet), each with edges of its own,
// laid so that they met. Every meeting was a seam: a step in height, a change of colour, a straight edge in the air
// where one stopped. So there is now one field of water level over the land (the lake's level where the lake is,
// each stream's own falling level along its channel, the greater of the two where they meet), and one mesh made from
// it on the map's own grid: a square is water wherever that level stands above the ground AS IT IS DRAWN. The water
// has no edge of its own anywhere; it ends where the ground comes up through it. One material draws all of it, by
// how deep it is and how fast it runs.
//
// The one break in the field is the fall, where the level drops at once: the water above the lip is a patch of its
// own, everything else (the pool, the stream on to the lake, the lake, its outlet) is one mesh, and the falling sheet hangs between them.
//
// None of the tools has fresh water for a land handed to it (see MISSING.md).
import * as THREE from 'three/webgpu';
import { abs, attribute, cos, dot, float, floor, fract, instancedBufferAttribute, length, max, mix, normalize, positionWorld, sin, smoothstep, sqrt, transformNormalToView, uniform, uv, varying, vec2, vec3 } from 'three/tsl';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;
import { CELL, EXTENT, SIZE, sample, type IslandMap } from './map';

interface Wet { /** metres to the nearest point of a stream's line */ d: number; /** the water's level */ w: number; /** which way it runs, and how fast */ fx: number; fz: number; churn: number }

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createFreshWater(map: IslandMap, groundAt: (x: number, z: number) => number) {
  const half = EXTENT / 2, group = new THREE.Group(); group.name = 'fresh-water';
  const time = uniform(0) as V;
  const cellOf = (m: number) => Math.round((m + half) / CELL), at = (i: number) => i * CELL - half;
  // (the lake and every stream that meets it are patch 0, one mesh; only the water above a fall, which meets nothing
  // but the fall's own lip, is patch 1. It was the other way round, and the water below the fall then ran into the lake as a second mesh.)
  const patches: Map<number, Wet>[] = [new Map(), new Map()];
  const stamp = (patch: number, x: number, z: number, reach: number, w: number, fx: number, fz: number, churn: number, ok?: (x: number, z: number) => boolean) => {
    const r = Math.ceil(reach / CELL), ci = cellOf(x), cj = cellOf(z);
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 1 || j < 1 || i > SIZE - 2 || j > SIZE - 2) continue;
      const X = at(i), Z = at(j), d = Math.hypot(X - x, Z - z);
      if (d > reach || (ok && !ok(X, Z))) continue;
      const key = j * SIZE + i, had = patches[patch].get(key);
      if (!had || d < had.d) patches[patch].set(key, { d, w, fx, fz, churn });
    }
  };
  const falls: { top: number[]; foot: number[]; dx: number; dz: number }[] = [];
  for (const st of map.streams) {
    const n = st.pts.length, lip = st.fall ? st.fall[1] - 1 : -1;
    const dirAt = (i: number) => { const a = st.pts[Math.max(0, i - 3)], b = st.pts[Math.min(n - 1, i + 3)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; };
    let side: ((x: number, z: number) => number) | null = null, over = 0;
    if (lip >= 0) {
      const a = st.pts[lip - 4], b = st.pts[lip + 5], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, L = st.pts[lip];
      side = (x, z) => (x - L[0]) * dx + (z - L[1]) * dz;
      // (the water runs on past the lip over the top of the fall's rock, to its edge, in a narrow notch)
      over = 1.9;
      for (let e = 0.25; e <= over; e += 0.25) stamp(1, L[0] + dx * e, L[1] + dz * e, 1.7, L[3], dx * 2, dz * 2, 0.5, (x, z) => side!(x, z) <= over + 0.3);
      falls.push({ top: [L[0] + dx * over, L[3], L[1] + dz * over], foot: st.pts[lip + 1], dx, dz });
    }
    st.pts.forEach((p, i) => {
      // (a point with no water of its own is the lake's: its sill)
      if (p[3] <= p[2] + 0.05) return;
      const [dx, dz] = dirAt(i);
      if (lip >= 0 && i <= lip) { const toLip = (lip - i) * 0.5; stamp(1, p[0], p[1], 1.7 + 5.8 * smooth(3, 9, toLip), p[3], dx * (1 + smooth(4, 0, toLip)), dz * (1 + smooth(4, 0, toLip)), 0, (x, z) => side!(x, z) <= 0.3); }
      else if (lip >= 0) { const fromFoot = (i - lip - 1) * 0.5; stamp(0, p[0], p[1], fromFoot < 9 ? 10 : 7.5, p[3], dx, dz, 1 - smooth(0, 8, fromFoot), (x, z) => side!(x, z) > 0.2); }
      else stamp(0, p[0], p[1], 7.5, p[3], dx, dz, 0);
    });
  }
  // (the lake: its level over its whole outline and a little beyond, under the beach. Where a stream's water is
  // there too, the higher of the two stands, so a stream runs into the lake and the lake runs out into a stream
  // with no step.)
  for (let j = 1; j < SIZE - 1; j++) for (let i = 1; i < SIZE - 1; i++) {
    const key = j * SIZE + i;
    if (map.lakeEdge[key] > 4.5) continue;
    const had = patches[0].get(key);
    // (where the outlet has already begun to fall, its own level stands: the lake does not reach out over it and end in a step)
    if (had && had.w < map.lakeLevel - 0.08) continue;
    if (had) { had.w = Math.max(had.w, map.lakeLevel); const still = smooth(4.5, -2, map.lakeEdge[key]); had.fx *= 1 - still; had.fz *= 1 - still; }
    else patches[0].set(key, { d: 0, w: map.lakeLevel, fx: 0, fz: 0, churn: 0 });
  }

  // The water's look, as nodes (the WebGL island's shader step for step): its colour by how deep it is, lapping at
  // still edges, noise carried downstream on running water, foam, and ripples that tip its face.
  const hash = (p: V): V => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
  const noise = (p: V): V => { const i = floor(p), f = fract(p), u = f.mul(f).mul(float(3).sub(f.mul(2))); return mix(mix(hash(i), hash(i.add(vec2(1, 0))), u.x), mix(hash(i.add(vec2(0, 1))), hash(i.add(vec2(1, 1))), u.x), u.y); };
  // (the slope of a patch of noise: what tips the water's face)
  const slope = (p: V): V => { const c = noise(p); return vec2(noise(p.add(vec2(0.35, 0))).sub(c), noise(p.add(vec2(0, 0.35))).sub(c)); };
  const q = (positionWorld as V).xz, t = time, flow = varying(attribute('aFlow', 'vec3')) as V, depth = varying(attribute('aDepth', 'float')) as V, run = length(flow.xy) as V;
  const lapWave = sin(t.mul(0.9).add(q.x.mul(0.21)).add(q.y.mul(0.17)));
  const lap = float(1).sub(smoothstep(0, 0.3, run)).mul(lapWave.mul(0.035).add(sin(t.mul(1.7).sub(q.x.mul(0.33))).mul(0.02)));
  const deep = max(depth.add(lap), 0) as V;
  // (pale and clear over the sand at the edge, green-blue in a hand's depth, the water's dark blue beyond a stride's)
  const dark = new THREE.Color('#134a55');
  let col: V = mix(mix(vec3(0.34, 0.5, 0.44), vec3(0.07, 0.34, 0.36), smoothstep(0, 0.3, deep)), vec3(dark.r, dark.g, dark.b), smoothstep(0.25, 1, deep));
  let alpha: V = mix(0.25, 0.93, smoothstep(0, 0.55, deep));
  // (noise carried along with running water: drawn twice, each from a fresh start half a turn apart, and the two
  // mixed, so the pattern travels downstream for ever without stretching out)
  const pa = fract(t.mul(0.2)), pb = fract(t.mul(0.2).add(0.5)), mixing = abs(float(1).sub(pa.mul(2)));
  const qa = q.sub(flow.xy.mul(pa).mul(5)), qb = q.sub(flow.xy.mul(pb).mul(5));
  const streak = mix(noise(qa.mul(1.9)), noise(qb.mul(1.9).add(3.7)), mixing).mul(0.6).add(mix(noise(qa.mul(5.3)), noise(qb.mul(5.3).add(1.9)), mixing).mul(0.4));
  // (foam: a thin broken line where still water is a finger deep, lapping; and white water where it runs fast or is churned under a fall)
  const edge = smoothstep(0.075, 0, deep).mul(smoothstep(0.25, 0.7, streak.add(lapWave.mul(0.25))));
  const white = max(edge.mul(0.85), smoothstep(float(0.72).sub(flow.z.mul(0.45)), float(0.9).sub(flow.z.mul(0.35)), streak).mul(smoothstep(0.6, 1.6, run).mul(0.12).add(flow.z.mul(0.75)))) as V;
  col = mix(col, vec3(0.93, 0.96, 0.95), white); alpha = max(alpha, white.mul(0.85));
  // (ripples: three sizes of noise. On still water they drift with the wind in patches; on running water they are
  // carried downstream.)
  const running = smoothstep(0, 0.5, run), gust = noise(q.mul(0.06).add(vec2(0.03, 0.02).mul(t))).mul(0.65).add(0.35);
  const calm = slope(q.mul(0.55).add(vec2(0.11, 0.07).mul(t))).mul(1.4).add(slope(q.mul(1.7).add(vec2(-0.23, 0.31).mul(t)))).add(slope(q.mul(5.3).add(vec2(0.6, -0.45).mul(t))).mul(0.7));
  const carried = mix(slope(qa.mul(1.4)).mul(1.3).add(slope(qa.mul(4.1))), slope(qb.mul(1.4).add(2.3)).mul(1.3).add(slope(qb.mul(4.1).add(5.1))), mixing);
  const tip = mix(calm.mul(gust), carried, running).mul(0.38) as V;
  const material = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.07, metalness: 0, transparent: true, envMapIntensity: 1.25 });
  material.colorNode = col; material.opacityNode = alpha;
  material.normalNode = transformNormalToView(normalize(vec3(tip.x, 1, tip.y)));
  // (the ripples' slope, kept for the land's reflection in this water: mirror.ts)
  material.userData.tip = tip;

  // One mesh a patch: a square of the grid is water if all four of its corners are in the patch and the level
  // stands above the drawn ground at any of them; so the sheet always runs one square on under the bank.
  for (const patch of patches) {
    const pos: number[] = [], depth: number[] = [], flow: number[] = [], index: number[] = [], made = new Map<number, number>();
    const vertex = (key: number) => {
      let v = made.get(key);
      if (v === undefined) { const w = patch.get(key)!, x = at(key % SIZE), z = at(Math.floor(key / SIZE)); v = pos.length / 3; made.set(key, v); pos.push(x, w.w, z); depth.push(w.w - groundAt(x, z)); flow.push(w.fx, w.fz, w.churn); }
      return v;
    };
    for (const key of patch.keys()) {
      const corners = [key, key + 1, key + SIZE, key + SIZE + 1];
      if (!corners.every((c) => patch.has(c))) continue;
      // (not out in the sea, whose own water takes over at the shore)
      if (corners.every((c) => map.shore[c] < 0.5)) continue;
      if (!corners.some((c) => { const w = patch.get(c)!; return w.w > groundAt(at(c % SIZE), at(Math.floor(c / SIZE))) - 0.02; })) continue;
      const [a, b, c, d] = corners.map(vertex);
      index.push(a, c, b, b, c, d);
    }
    if (!index.length) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1)); geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
    geometry.setIndex(index);
    // (every face of it looks up: the level's small steps from one stream point to the next must not tip the light)
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'fresh-water'; mesh.receiveShadow = true; mesh.renderOrder = 2; mesh.frustumCulled = false;
    group.add(mesh);
  }

  // The falling water: from the edge of the fall's rock down into the pool, thrown outward as it falls.
  // (ropes of white water with darker water between, thin and broken at its sides)
  const fallAt = uv() as V, fallBase = new THREE.Color('#1e6670');
  const ropes = noise(vec2(fallAt.x.mul(3.2), fallAt.y.mul(0.3).sub(t.mul(2.4)))).mul(0.65).add(noise(vec2(fallAt.x.mul(9), fallAt.y.mul(1.1).sub(t.mul(5.5)))).mul(0.35)) as V;
  const foam = smoothstep(0.28, 0.72, ropes), sides = smoothstep(1, 0.55, abs(fallAt.x).add(ropes.sub(0.5).mul(0.25)));
  const falling = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.25, metalness: 0, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1 });
  falling.colorNode = mix(vec3(fallBase.r, fallBase.g, fallBase.b).mul(1.5), vec3(0.93, 0.97, 0.98), foam.mul(0.7).add(0.25));
  falling.opacityNode = sides.mul(foam.mul(0.58).add(0.4));
  // (each fall is two sheets, one a little behind the other and narrower, so that from the side it has some body and
  // nothing shows through it; each starts back on the rock's top as a flat run with the stream, goes over the edge
  // in a curve and comes down thrown outward, widening as it falls)
  for (const f of falls) for (const layer of [0, 1]) {
    const pos: number[] = [], uv: number[] = [], index: number[] = [], rows = 16, y1 = f.top[1] + 0.03 - 0.05 * layer, y0 = f.foot[3] - 0.15, lead = 3;
    for (let r = 0; r <= rows + lead; r++) {
      // (it leaves the rock's edge with the stream's speed: out quickly at first, so it is clear of the rock all the way down)
      const t = Math.max(0, (r - lead) / rows), back = r < lead ? (lead - r) * 0.55 : 0, bow = 2.6 * Math.sqrt(t) - back - 0.4 * layer * (0.3 + t), w = (1.5 - 0.22 * layer) * (1 + 0.35 * t);
      const x = f.top[0] + f.dx * bow, z = f.top[2] + f.dz * bow, y = y1 + (y0 - y1) * t, v = (y1 - y0) * t - back;
      pos.push(x - f.dz * w, y, z + f.dx * w, x + f.dz * w, y, z - f.dx * w); uv.push(-1, v + 3.1 * layer, 1, v + 3.1 * layer);
      if (r) { const k = r * 2; index.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(index); geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, falling); mesh.name = 'fall'; mesh.renderOrder = 3 + layer; group.add(mesh);
  }

  // Mist. Where the water lands it throws up spray that hangs in the bowl and drifts off downstream; a little comes
  // off the crest too. Soft round puffs that face the eye, each born small, swelling and fading as it rises, over and
  // over. It is what makes a fall read as heavy, and it softens where the sheet meets the pool.
  // (WebGPU draws a point as one pixel, so each puff is a small square that faces the eye: three's sprite, drawn in
  // one call with a number for each copy)
  for (const f of falls) {
    const count = 110, drop = f.top[1] - f.foot[3], seeds = new Float32Array(count * 4);
    for (let k = 0; k < count; k++) { seeds[k * 4] = Math.random(); seeds[k * 4 + 1] = Math.random(); seeds[k * 4 + 2] = Math.random(); seeds[k * 4 + 3] = k < count * 0.72 ? 0 : k < count * 0.9 ? 1 : 2; }
    const seed = instancedBufferAttribute(new THREE.InstancedBufferAttribute(seeds, 4)) as V;
    // (kind 0: thrown up from the foot; 1: hanging down the fall's own height; 2: drifting off the crest)
    const kind = seed.w, life = fract(t.mul(seed.x.mul(0.12).add(0.16)).add(seed.y.mul(7))) as V, turn = seed.z.mul(6.283), wide = seed.x;
    const down = vec2(f.dx, f.dz) as V, across = vec2(-f.dz, f.dx) as V, foot = vec3(f.top[0] + f.dx * 2.6, f.foot[3], f.top[2] + f.dz * 2.6) as V;
    const r0 = wide.mul(2.6).add(0.4).mul(life.add(0.5));
    const xz0 = across.mul(cos(turn)).mul(r0).mul(1.2).add(down.mul(sin(turn).mul(r0).mul(0.7).add(life.mul(life).mul(3.5)))), y0 = seed.y.mul(3.2).add(1.2).mul(sqrt(life)).add(0.2), size0 = life.mul(3.6).add(1.3);
    const xz1 = across.mul(wide.sub(0.5)).mul(2.6).sub(down.mul(float(2.6).sub(sqrt(seed.y).mul(2.6)))).add(down.mul(life).mul(0.7)), y1 = float(drop).mul(float(1).sub(seed.y)).sub(life.mul(1.5)), size1 = life.mul(1.6).add(0.9);
    const xz2 = across.mul(wide.sub(0.5)).mul(3).sub(down.mul(2.4)).add(down.mul(life).mul(1.8)), y2 = life.mul(0.9).add(drop + 0.2), size2 = life.mul(1.3).add(0.6);
    const isFoot = kind.lessThan(0.5), isHang = kind.lessThan(1.5);
    const xz = isFoot.select(xz0, isHang.select(xz1, xz2)), y = isFoot.select(y0, isHang.select(y1, y2)), size = isFoot.select(size0, isHang.select(size1, size2));
    const fade = varying(sin(life.mul(3.1416)).mul(isFoot.select(0.075, 0.045)).mul(seed.z.mul(0.4).add(0.6))) as V;
    const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
    material.positionNode = foot.add(vec3(xz.x, y, xz.y));
    material.scaleNode = size;
    const soft = smoothstep(1, 0.15, length((uv() as V).sub(0.5)).mul(2));
    material.colorNode = vec3(0.9, 0.87, 0.8);
    material.opacityNode = soft.mul(soft).mul(fade);
    const puffs = new THREE.Sprite(material); puffs.count = count; puffs.name = 'mist'; puffs.frustumCulled = false; puffs.renderOrder = 6; group.add(puffs);
  }
  return {
    group,
    update(t: number, camera?: THREE.PerspectiveCamera, height = 600) {
      time.value = t;
      void camera; void height;
      // (the whole water rises and falls a finger's width, slowly: its edge laps on the beach)
      for (const m of group.children) if (m.name === 'fresh-water') m.position.y = 0.018 * Math.sin(t * 0.55) + 0.008 * Math.sin(t * 1.3);
    },
  };
}
