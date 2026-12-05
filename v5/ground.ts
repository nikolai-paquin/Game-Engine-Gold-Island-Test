// The ground, and the world's shared pictures.
//
// One mesh for the whole land, shaded from pictures every other system reads too: the heights, and two pictures of
// what lies where (rock, scree, leaf litter, grass; sand, hill, orchard, how thick the grass grows). The ground, the
// grass field and the placing of plants all read the same ones, so they agree, and nothing is worked out again as the
// walker moves.
//
// The grain is the Terrain tool's ground packs (baked from Natural Textures presets): each divided by its own mean
// colour and tinted by zone, laid at two sizes so its repeat does not show, with rock laid three ways on steep
// faces. Unlike the Terrain tool's own land shader this one leaves room for a shadow map, so trees and rocks shadow
// the ground in the one pass.
import * as THREE from 'three/webgpu';
import { abs, atan, cameraPosition, clamp, cos, dFdx, dFdy, dot, float, floor, int, length, max, mix, mod, normalLocal, normalize, positionWorld, pow, sin, smoothstep, texture, transformNormalToView, uniform, vec2, vec3 } from 'three/tsl';
import { loadGroundPacks } from '@terrain/webgpu';
import type { TerrainData } from '@terrain/core';
import { EXTENT, SEA, sample, type IslandMap, LAKE } from './map';

export const GRID = 641; // vertices along each side of the ground: every system's heights are these
export const SHADOW_REACH = 82; // metres round the walker that real shadows fall

/** The colours of the ground by zone, shared with the grass. */
export const TINTS = {
  plains: new THREE.Color('#b9993f'), hill: new THREE.Color('#b08238'), orchard: new THREE.Color('#a99a44'), forest: new THREE.Color('#a8792a'),
  litter: new THREE.Color('#c08a2e'), sand: new THREE.Color('#2a2829'), rock: new THREE.Color('#403c3a'), scree: new THREE.Color('#77614c'),
  /** The blue mountain's turf: the grey-blue of blue fescue. */ mount: new THREE.Color('#3f6072'),
};

export interface Ground {
  mesh: THREE.Mesh;
  /** The ground's height at a place, metres: what everything stands on. */
  at(x: number, z: number): number;
  /** Fills `out` with the ground's upward direction at a place. */
  normalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3;
  uniforms: { uHeight: { value: THREE.DataTexture }; uSplat1: { value: THREE.DataTexture }; uSplat2: { value: THREE.DataTexture }; uSplat3: { value: THREE.DataTexture }; uNoise: { value: THREE.DataTexture }; uExtent: { value: number }; uGrid: { value: number }; uUnder: { value: number }; uUnderTime: { value: number } };
}

/** A picture of smooth noise that repeats without a seam: four different noises, one a channel. */
export function noiseTexture(size = 256): THREE.DataTexture {
  const px = new Uint8Array(size * size * 4);
  for (let ch = 0; ch < 4; ch++) {
    const field = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (const period of [8, 16, 32, 64]) {
      const lattice = new Float32Array(period * period);
      let s = (ch + 1) * 7919 + period * 104729;
      for (let i = 0; i < lattice.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; lattice[i] = (s >>> 8) / 16777216; }
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = (x / size) * period, v = (y / size) * period, i = Math.floor(u), j = Math.floor(v);
        let f = u - i, g = v - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
        const a = lattice[(j % period) * period + (i % period)], b = lattice[(j % period) * period + ((i + 1) % period)], c = lattice[((j + 1) % period) * period + (i % period)], d = lattice[((j + 1) % period) * period + ((i + 1) % period)];
        field[y * size + x] += amp * ((a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g);
      }
      total += amp; amp *= 0.5;
    }
    for (let i = 0; i < field.length; i++) px[i * 4 + ch] = Math.round(255 * Math.min(1, Math.max(0, (field[i] / total - 0.5) * 1.7 + 0.5)));
  }
  const t = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function createGround(map: IslandMap, data: TerrainData, anisotropy = 8): Promise<Ground> {
  const N = GRID, step = EXTENT / (N - 1), half = EXTENT / 2;
  // The heights: the map's, read at this mesh's own vertices.
  const H = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = sample(data.height, i * step - half, j * step - half);
  const at = (x: number, z: number) => {
    const u = Math.min(N - 1.001, Math.max(0, (x + half) / step)), v = Math.min(N - 1.001, Math.max(0, (z + half) / step)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = j * N + i;
    return (H[o] * (1 - f) + H[o + 1] * f) * (1 - g) + (H[o + N] * (1 - f) + H[o + N + 1] * f) * g;
  };
  const normalAt = (x: number, z: number, out: THREE.Vector3) => out.set(at(x - step, z) - at(x + step, z), 2 * step, at(x, z - step) - at(x, z + step)).normalize();

  const position = new Float32Array(N * N * 3), normal = new Float32Array(N * N * 3), index = new Uint32Array((N - 1) * (N - 1) * 6), v3 = new THREE.Vector3();
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 3) {
    const x = i * step - half, z = j * step - half;
    position[k] = x; position[k + 1] = H[j * N + i]; position[k + 2] = z;
    normalAt(x, z, v3); normal[k] = v3.x; normal[k + 1] = v3.y; normal[k + 2] = v3.z;
  }
  for (let j = 0, k = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; index[k++] = a; index[k++] = c; index[k++] = b; index[k++] = b; index[k++] = c; index[k++] = d; }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere(); geometry.computeBoundingBox();

  // What lies where, as two pictures. 1: rock, scree, leaf litter, grass. 2: sand, hill, orchard, how thick the grass grows.
  const G = data.ground.length, share = (kind: string) => { const k = data.ground.indexOf(kind), out = new Float32Array(data.size * data.size); for (let c = 0; c < out.length; c++) out[c] = data.materials[c * G + k] / 255; return out; };
  const rock = share('rock'), scree = share('scree'), litter = share('soil'), grass = share('grass'), sand = share('sand');
  const s1 = new Uint8Array(N * N * 4), s2 = new Uint8Array(N * N * 4), /* (3: a path, the blue mountain, the lake, the mountain's flower field) */ s3 = new Uint8Array(N * N * 4), byte = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v)));
  // (the fall's bowl and the ravine below it are bare rock underfoot, with no sand, strand or grass: whatever ground
  // shows between the cliffs stood there is stone like them, and not a wall of earth)
  const gorgePts: number[][] = []; let bowl: number[] | null = null;
  for (const st of map.streams) if (st.fall) { const F = st.fall[1]; bowl = st.pts[F + 6]; for (let k = F - 44; k < Math.min(st.pts.length, F + 96); k += 4) gorgePts.push([st.pts[k][0], st.pts[k][1], k < F ? 9 : 13]); }
  const gorgeAt = (x: number, z: number) => { if (!bowl || Math.abs(x - bowl[0]) > 80 || Math.abs(z - bowl[1]) > 80) return 0; let m = 1 - smooth(15, 23, Math.hypot(x - bowl[0], z - bowl[1])); for (const [px, pz, r] of gorgePts) m = Math.max(m, 1 - smooth(r - 5, r, Math.hypot(x - px, z - pz))); return m; };
  for (let j = 0, c = 0; j < N; j++) for (let i = 0; i < N; i++, c++) {
    const x = i * step - half, z = j * step - half, o = c * 4, above = H[c] - SEA, g = sample(grass, x, z), /* (low ground by the sea is sand, whatever the land says lies there: leaf litter ran down onto the beaches) */ low = 1 - smooth(1.2, 3.0, above), sandy = Math.max(sample(sand, x, z), low), forest = sample(map.forest, x, z), slope = sample(data.slope, x, z);
    s1[o] = byte(sample(rock, x, z)); s1[o + 1] = byte(sample(scree, x, z)); s1[o + 2] = byte(sample(litter, x, z) * (1 - low)); s1[o + 3] = byte(g);
    // (grass grows on dry ground that is not sand or bare rock, thinner under the forest's trees and on scree)
    const thick = smooth(2.2, 5.2, above) * (1 - smooth(30, 40, slope)) * (1 - smooth(0.04, 0.75, sandy)) * (1 - 0.92 * forest) * (1 - 0.5 * sample(scree, x, z)) * (1 - sample(map.bar, x, z)) * (1 - smooth(0.02, 0.3, sample(map.path, x, z))) * (1 - smooth(0.02, 0.3, sample(map.lake, x, z))) * (1 - smooth(0.02, 0.3, sample(map.stream, x, z))) * (1 - smooth(0.08, 0.5, sample(map.beachy, x, z))) * (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 22 && sample(map.lakeEdge, x, z) < 8 ? smooth(map.lakeLevel + 0.1, map.lakeLevel + 0.45, H[c]) : 1);
    s3[o] = byte(sample(map.path, x, z)); s3[o + 1] = 0; /* (the mount wears the island's own colours now: no blue turf or slate) */ s3[o + 2] = byte(Math.max(sample(map.lake, x, z), sample(map.stream, x, z))); s3[o + 3] = byte(sample(map.beachy, x, z));
    s2[o] = byte(sandy); s2[o + 1] = byte(sample(map.hill, x, z)); s2[o + 2] = byte(sample(map.orchard, x, z)); s2[o + 3] = byte(thick);
    { const gorge = gorgeAt(x, z); if (gorge > 0) { s1[o] = Math.max(s1[o], byte(gorge)); s2[o] = byte(sandy * (1 - gorge)); s2[o + 3] = byte(thick * (1 - gorge)); s3[o + 3] = byte(sample(map.beachy, x, z) * (1 - gorge)); } }
  }
  const picture = (px: Uint8Array) => { const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const heights = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType);
  heights.minFilter = heights.magFilter = THREE.NearestFilter; heights.needsUpdate = true;

  // The ground packs: the Terrain tool's own loader, which stacks them as layers of one picture each for colour and
  // lean (so the ground's shader holds three pictures for them and not eight; a WebGPU shader may hold sixteen in all).
  const names = ['straw', 'forest-floor', 'sand', 'basalt'];
  const packs = await loadGroundPacks(`${import.meta.env.BASE_URL}terrain3-assets/ground`, names, { anisotropy: Math.min(4, anisotropy) });
  if (!packs) throw new Error('the ground packs could not be loaded');
  const tiles = packs.tiles;
  // (each pack's mean colour, as light: the grain is the pack over its mean)
  const meanOf = (k: number) => { const c = new THREE.Color().setRGB(packs.means[k][0] / 255, packs.means[k][1] / 255, packs.means[k][2] / 255, THREE.SRGBColorSpace); return vec3(c.r + 0.004, c.g + 0.004, c.b + 0.004); };

  // The shore, everywhere: how far each place is from the water's edge (smoothed, so that it is the coast's sweep and
  // not the grid's steps) and which way is straight up the beach. The sand's ripples are made by the water lapping in,
  // so they lie along lines that keep one distance from the edge: the sand is laid by this picture (see sand() below).
  const SHORE = 512, shoreData = new Float32Array(SHORE * SHORE * 4);
  {
    let d = new Float32Array(SHORE * SHORE);
    const cell = EXTENT / SHORE, at = (i: number, j: number) => d[Math.min(SHORE - 1, Math.max(0, j)) * SHORE + Math.min(SHORE - 1, Math.max(0, i))];
    for (let j = 0; j < SHORE; j++) for (let i = 0; i < SHORE; i++) d[j * SHORE + i] = sample(map.shore, ((i + 0.5) / SHORE - 0.5) * EXTENT, ((j + 0.5) / SHORE - 0.5) * EXTENT);
    for (let k = 0; k < 3; k++) { const o = new Float32Array(d.length); for (let j = 0; j < SHORE; j++) for (let i = 0; i < SHORE; i++) { let t = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) t += at(i + di, j + dj); o[j * SHORE + i] = t / 9; } d = o; }
    for (let j = 0; j < SHORE; j++) for (let i = 0; i < SHORE; i++) {
      const gx = (at(i + 2, j) - at(i - 2, j)) / (4 * cell), gz = (at(i, j + 2) - at(i, j - 2)) / (4 * cell), l = Math.hypot(gx, gz) || 1, c = (j * SHORE + i) * 4;
      shoreData[c] = gx / l; shoreData[c + 1] = gz / l; shoreData[c + 2] = d[j * SHORE + i]; shoreData[c + 3] = 1;
    }
  }
  // (kept as 16-bit floats: WebGPU reads a 32-bit float picture only cell by cell, never smoothly between cells)
  const shoreHalf = new Uint16Array(shoreData.length); for (let k = 0; k < shoreData.length; k++) shoreHalf[k] = THREE.DataUtils.toHalfFloat(Math.max(-60000, Math.min(60000, shoreData[k])));
  const shoreTexture = new THREE.DataTexture(shoreHalf, SHORE, SHORE, THREE.RGBAFormat, THREE.HalfFloatType); shoreTexture.minFilter = shoreTexture.magFilter = THREE.LinearFilter; shoreTexture.needsUpdate = true;

  const uUnder = uniform(0), uUnderTime = uniform(0);
  const uniforms = { uHeight: { value: heights }, uSplat1: { value: picture(s1) }, uSplat2: { value: picture(s2) }, uSplat3: { value: picture(s3) }, uNoise: { value: noiseTexture() }, uExtent: { value: EXTENT }, uGrid: { value: N }, uUnder, uUnderTime };

  // The ground's look, as nodes (three's shading language for WebGPU). It is the WebGL island's shader step for step.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type V = any;
  const C = (c: THREE.Color) => vec3(c.r, c.g, c.b);
  const noise = (uv: V): V => texture(uniforms.uNoise.value, uv);
  const packC = (k: number, uv: V): V => (texture(packs.colour, uv) as V).depth(int(k)).rgb;
  const packN = (k: number, uv: V): V => (texture(packs.normal, uv) as V).depth(int(k)).xyz;
  const grey = (c: V): V => dot(c, vec3(0.3, 0.59, 0.11));
  // (how often each pack repeats in a metre; the fine leaf and straw packs are laid a little larger than life, or they shimmer)
  const TILE = [1 / (tiles[0] * 2.2), 1 / (tiles[1] * 1.15), 1 / tiles[2], 1 / tiles[3]];
  const turn = (uv: V, c: number, sn: number): V => vec2(uv.x.mul(c).sub(uv.y.mul(sn)), uv.x.mul(sn).add(uv.y.mul(c)));
  // A pack's grain: its colour over its own mean. A pack is a small square laid over and over, and the eye finds the
  // square at once; so it is laid twice more, turned and at other sizes, and patches of the world's noise say which
  // shows where. Far off it gives way to its mean, mottled a little.
  const grain = (k: number, uv: V, far: V): V => {
    const mean = meanOf(k), turned = turn(uv, 0.788, 0.616).mul(0.83).add(vec2(0.37, 0.61)), other = turn(uv, -0.454, -0.891).mul(1.19).add(vec2(0.13, 0.29));
    const patches = noise(uv.mul(0.043)).rgb.add(noise(uv.mul(0.31)).gbr.sub(0.5).mul(0.35));
    let near: V = mix(packC(k, uv), packC(k, turned), smoothstep(0.42, 0.58, patches.r));
    near = mix(near, packC(k, other), smoothstep(0.5, 0.66, patches.g));
    const mottled = mean.mul(float(0.8).add(noise(uv.mul(0.019).add(0.2)).a.mul(0.4)));
    return mix(near, mottled, far.mul(0.9)).div(mean);
  };
  const P = positionWorld as V, xz = P.xz as V, mapAt = xz.div(EXTENT).add(0.5), up = normalize(normalLocal) as V;
  const sp1 = texture(uniforms.uSplat1.value, mapAt) as V, sp2 = texture(uniforms.uSplat2.value, mapAt) as V, sp3 = texture(uniforms.uSplat3.value, mapAt) as V;
  const eyeDist = length(P.sub(cameraPosition)) as V, far = smoothstep(10, 70, eyeDist) as V;
  const nA = noise(xz.div(110)), nB = noise(xz.div(13));
  const wRock = sp1.r, wScree = sp1.g, wLitter = sp1.b, wGrass = sp1.a, wSand = sp2.r, above = P.y.sub(SEA);
  const all = wScree.add(wLitter).add(wGrass).add(wSand).add(1e-4);

  // Grass ground: the zone's colour, the straw pack's grain; darker near the eye, where the blades hide it.
  const gG = grain(0, xz.mul(TILE[0]), far);
  let tint: V = mix(mix(C(TINTS.plains), C(TINTS.hill), sp2.g), C(TINTS.orchard), sp2.b);
  tint = mix(tint, C(TINTS.hill), nA.g.sub(0.45).mul(0.55));
  tint = tint.mul(nA.r.mul(0.42).add(0.78));
  const cGrass = tint.mul(mix(0.62, 1.12, smoothstep(25, 95, eyeDist))).mul(mix(vec3(grey(gG)), gG, 0.5));
  // The forest's floor: drifts of fresh gold leaves, older brown ones, and bare dark earth between.
  const gL = grain(1, xz.mul(TILE[1]), far), nC = noise(xz.div(31).add(0.4)), nD = noise(xz.div(5.3).add(0.7));
  const driftL = smoothstep(0.38, 0.7, nC.r.add(nD.g.sub(0.5).mul(0.5))), bareL = smoothstep(0.6, 0.82, nC.b.add(nD.r.sub(0.5).mul(0.45)));
  const litterTint = C(TINTS.litter), leafTint = mix(litterTint.mul(vec3(0.82, 0.74, 0.62)), litterTint.mul(vec3(1.3, 1.22, 0.95)), driftL);
  let cLitter: V = leafTint.mul(mix(vec3(grey(gL)), gL, 0.8)).mul(nA.b.mul(0.4).add(0.8));
  cLitter = mix(cLitter, vec3(0.2, 0.135, 0.08).mul(grey(gL).mul(0.6).add(0.7)), bareL.mul(0.7));

  // Sand: its pack is rippled, and the ripples lie along the shore (see the shore picture above). Up the pack goes the
  // distance from the water's edge; across it a straight measure along the shore, one of six set ways, the nearest
  // showing and one giving way to the next where the coast turns.
  const shore = (uv: V): V => texture(shoreTexture, uv);
  const shoreAt = (uvAt: V): V => {
    // (the distance read as a curve through the picture's cells: read plainly, each cell's edge kinks every ripple)
    const st = uvAt.mul(SHORE).sub(0.5), i = floor(st), f = st.sub(i), f2 = f.mul(f), f3 = f2.mul(f);
    const w0 = float(1).sub(f.mul(3)).add(f2.mul(3)).sub(f3).div(6), w1 = float(4).sub(f2.mul(6)).add(f3.mul(3)).div(6), w3 = f3.div(6), w2 = float(1).sub(w0).sub(w1).sub(w3);
    const g0 = w0.add(w1), g1 = w2.add(w3), h0 = i.sub(0.5).add(w1.div(g0)).div(SHORE), h1 = i.add(1.5).add(w3.div(g1)).div(SHORE);
    return g0.y.mul(g0.x.mul(shore(h0).b).add(g1.x.mul(shore(vec2(h1.x, h0.y)).b))).add(g1.y.mul(g0.x.mul(shore(vec2(h0.x, h1.y)).b).add(g1.x.mul(shore(h1).b))));
  };
  const shoreWay = normalize(shore(mapAt).rg.add(1e-5)) as V;
  const sixth = mod(atan(shoreWay.y, shoreWay.x).div(Math.PI).mul(6).add(12), 6) as V, first = floor(sixth) as V, giving = smoothstep(0.3, 0.7, sixth.sub(first)) as V;
  const sv = shoreAt(mapAt).mul(TILE[2]), svx = dFdx(sv), svy = dFdy(sv), sq = xz.mul(TILE[2]), sqx = dFdx(sq), sqy = dFdy(sq);
  const sandMixed = smoothstep(0.42, 0.58, noise(sq.mul(0.043)).r.add(noise(sq.mul(0.31)).g.sub(0.5).mul(0.35)));
  let gS: V = vec3(0), sandLean: V = vec2(0);
  for (let k = 0; k < 2; k++) {
    const a = mod(first.add(k), 6).mul(0.5235988), share = k === 0 ? float(1).sub(giving) : giving, along = vec2(sin(a).negate(), cos(a)) as V;
    const uv = vec2(dot(sq, along), sv) as V, ux = vec2(dot(sqx, along), svx) as V, uy = vec2(dot(sqy, along), svy) as V, uv2 = uv.mul(0.83).add(vec2(0.37, 0.61));
    const cA = (texture(packs.colour, uv) as V).depth(int(2)).grad(ux, uy).rgb, cB = (texture(packs.colour, uv2) as V).depth(int(2)).grad(ux.mul(0.83), uy.mul(0.83)).rgb;
    gS = gS.add(mix(cA, cB, sandMixed).mul(share));
    const tA = (texture(packs.normal, uv) as V).depth(int(2)).grad(ux, uy).xy, tB = (texture(packs.normal, uv2) as V).depth(int(2)).grad(ux.mul(0.83), uy.mul(0.83)).xy;
    const tilt = mix(tA, tB, sandMixed).mul(2).sub(1);
    // (the pack's own lean, turned to the world: its width along the shore, its height up the beach)
    sandLean = sandLean.add(along.mul(tilt.x).add(shoreWay.mul(tilt.y)).mul(share));
  }
  const meanS = meanOf(2);
  gS = mix(gS, meanS.mul(float(0.8).add(noise(sq.mul(0.019).add(0.2)).a.mul(0.4))), far.mul(0.9)).div(meanS);
  const cSand = C(TINTS.sand).mul(grey(gS).mul(0.75).add(0.55)).mul(nB.r.mul(0.3).add(0.85));

  // Rock, laid three ways so that it does not smear down a cliff.
  let w3: V = pow(abs(up), vec3(4)); w3 = w3.div(w3.x.add(w3.y).add(w3.z));
  const meanR = meanOf(3);
  const gR = packC(3, P.zy.mul(TILE[3])).mul(w3.x).add(packC(3, xz.mul(TILE[3])).mul(w3.y)).add(packC(3, P.xy.mul(TILE[3])).mul(w3.z)).div(meanR);
  const cRock = C(TINTS.rock).mul(mix(vec3(grey(gR)), gR, 0.4)).mul(nA.a.mul(0.45).add(0.8));
  const cScree = C(TINTS.scree).mul(grey(gR)).mul(nB.g.mul(0.5).add(0.75));

  let col: V = cGrass.mul(wGrass).add(cLitter.mul(wLitter)).add(cSand.mul(wSand)).add(cScree.mul(wScree)).div(all);
  let rough: V = wGrass.mul(0.95).add(wLitter.mul(0.9)).add(wSand.mul(0.7)).add(wScree.mul(0.9)).div(all);
  const steep = clamp(max(wRock, smoothstep(0.24, 0.4, float(1).sub(up.y).add(nB.g.sub(0.5).mul(0.1)))), 0, 1) as V;
  col = mix(col, cRock, steep); rough = mix(rough, 0.78, steep);
  // A dirt path: bare trodden earth with the rock pack's grain for grit, and small pale stones trodden into it.
  const nP = noise(xz.div(1.7).add(0.31)), nQ = noise(xz.div(0.43).add(0.57));
  const grit = grey(packC(3, xz.mul(TILE[3] * 2.3)).div(meanR)), stones = smoothstep(0.7, 0.78, nQ.g).mul(smoothstep(0.45, 0.6, nP.b));
  let cPath: V = vec3(0.21, 0.145, 0.085).mul(grit.mul(0.3).add(0.8)).mul(nP.r.mul(0.3).add(0.82)).mul(nB.r.mul(0.25).add(0.85)).mul(float(1).sub(smoothstep(0.6, 1, sp3.r).mul(0.22)));
  cPath = mix(cPath, vec3(0.34, 0.3, 0.24).mul(nQ.r.mul(0.3).add(0.8)), stones.mul(0.8));
  const path = smoothstep(0.25, 0.75, sp3.r.add(nB.g.sub(0.5).mul(0.3)));
  col = mix(col, cPath, path); rough = mix(rough, 0.93, path);
  // The shore of fresh water: a strip of pale sand and darker mud, wetter toward the water; and the bed under it.
  const strand = smoothstep(0.2, 0.7, sp3.a.add(nB.r.sub(0.5).mul(0.35)));
  const cStrand = mix(vec3(0.3, 0.24, 0.16), vec3(0.17, 0.13, 0.09), smoothstep(0.35, 0.75, nA.b.add(nB.g.sub(0.5).mul(0.6)))).mul(grey(gS).mul(0.8).add(0.6)).mul(mix(1, 0.6, smoothstep(0.75, 1, sp3.a)));
  col = mix(col, cStrand, strand); rough = mix(rough, 0.85, strand);
  col = mix(col, vec3(0.09, 0.08, 0.06).mul(nB.r.mul(0.6).add(0.7)), smoothstep(0.1, 0.6, sp3.b));
  // Under the forest the ground is in the canopy's shade; past where real shadows reach it is darkened to match.
  col = col.mul(float(1).sub(smoothstep(SHADOW_REACH * 0.78, SHADOW_REACH, eyeDist).mul(0.3).mul(wLitter).div(all)));
  // Wet at the waterline, darker with depth under it.
  const wet = float(1).sub(smoothstep(0.05, 0.9, above.add(nB.a.sub(0.5).mul(0.3)))).mul(float(1).sub(steep));
  col = col.mul(mix(1, 0.55, wet)); rough = mix(rough, 0.16, wet.mul(smoothstep(-0.4, 0.05, above)));
  // Seen from under the water (the sea's bed, and the lake's): paler in the water's scattered light, with the
  // surface's ripples of light playing over it, fainter with depth.
  const c1 = noise(xz.div(5).add(vec2(0.03, 0.019).mul(uUnderTime))).r, c2 = noise(xz.div(3.7).sub(vec2(0.024, 0.034).mul(uUnderTime))).g;
  const ripple = pow(max(0, float(1).sub(abs(c1.sub(c2)).mul(3))), 4);
  const lit = col.mul(2.4).add(vec3(0.05, 0.075, 0.07)).add(vec3(0.2, 0.3, 0.27).mul(ripple).mul(smoothstep(-14, -0.5, above)));
  const sunk = uUnder.mul(max(float(1).sub(smoothstep(0.15, 0.25, above)), smoothstep(0.45, 0.55, sp3.b))) as V;
  col = mix(col, lit, sunk); rough = mix(rough, 1, sunk);
  col = col.mul(mix(1, 0.5, smoothstep(0, -4, above)));
  let tn: V = packN(0, xz.mul(TILE[0])).mul(wGrass).add(packN(1, xz.mul(TILE[1])).mul(wLitter)).add(vec3(sandLean.mul(0.5).add(0.5), 1).mul(wSand.add(wScree))).div(all);
  tn = mix(tn, packN(3, xz.mul(TILE[3])), steep).mul(2).sub(1);
  const groundUp = normalize(up.add(vec3(tn.x, 0, tn.y).mul(mix(0.85, 0.12, far))));

  const material = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  material.colorNode = col; material.roughnessNode = rough; material.normalNode = transformNormalToView(groundUp);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'ground'; mesh.receiveShadow = true; mesh.castShadow = false;
  // (how glossy the wet sand at the waterline is, 0 to 1: for the land's reflection in it, mirror.ts)
  return { mesh, at, normalAt, uniforms, nodes: { gloss: wet.mul(smoothstep(-0.4, 0.05, above)).mul(float(1).sub(sunk)) } };
}
