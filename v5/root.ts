// Rooting: the ground under and round what stands on it.
//
// A rock or a tree was a thing set down on the ground: the gold grass or the leaf litter ran unbroken to the line
// where a cliff's face came out of it, and a lone tree on the plain stood on the same turf as the open field. Skyrim's
// builders paint the ground under each object (its region editor has a setting for it, and the best-known mountain
// overhaul smooths the ground's colour round every mesh): it is a large part of why its forests and mountains look
// grown and not placed. See the research notes named in MISSING-V5.md.
//
// Nothing is added to the ground's shader (it holds as many pictures as WebGPU lets one shader hold). The ground and
// the grass already read what lies where from two pictures (ground.ts: rock, scree, leaf litter, grass; and how thick
// the grass grows); those pictures are painted here, once the rock is stood and the trees are planted:
//  - round each built rock, out to about three metres: bare stone against its foot, scree beyond it, the grass thinned;
//  - under each tree and shrub: fallen leaves, and the grass thinner and shorter, out to a little past its trunk's
//    spread.
// Not on sand (a boulder on the black beach stands in black sand) and not under water.
import type * as THREE from 'three/webgpu';

export interface Standing { positions: ArrayLike<number>; scale: ArrayLike<number>; count: number; height: number; reach: number }

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function rootTheGround(uniforms: { uSplat1: { value: THREE.DataTexture }; uSplat2: { value: THREE.DataTexture }; uGrid: { value: number }; uExtent: { value: number } }, groundAt: (x: number, z: number) => number, sea: number, footAt: ((x: number, z: number) => number) | null, stands: Standing[]) {
  const N = uniforms.uGrid.value, extent = uniforms.uExtent.value, cell = extent / (N - 1), half = extent / 2;
  const s1 = uniforms.uSplat1.value.image.data as unknown as Uint8Array, s2 = uniforms.uSplat2.value.image.data as unknown as Uint8Array;
  let rocky = 0, leafy = 0;
  // ---- round the rock ----
  if (footAt) for (let j = 0, c = 0; j < N; j++) for (let i = 0; i < N; i++, c++) {
    const x = i * cell - half, z = j * cell - half, d = footAt(x, z);
    if (d > 3.6) continue;
    const o = c * 4, dry = smooth(0.2, 1.0, groundAt(x, z) - sea) * (1 - smooth(0.25, 0.7, s2[o] / 255));
    if (dry <= 0) continue;
    // (stone against the foot, to a metre and a half; scree to three; both a little uneven, by the cell's own lot)
    const lot = (((i * 73856093) ^ (j * 19349663)) >>> 0) % 1000 / 1000, stone = dry * smooth(1.7, 0.2, d + 0.5 * lot), scree = dry * smooth(3.4, 0.6, d + 0.8 * lot);
    s1[o] = Math.max(s1[o], Math.round(200 * stone));
    s1[o + 1] = Math.max(s1[o + 1], Math.round(215 * scree));
    s1[o + 2] = Math.round(s1[o + 2] * (1 - 0.7 * scree));
    s1[o + 3] = Math.round(s1[o + 3] * (1 - 0.85 * scree));
    s2[o + 3] = Math.round(s2[o + 3] * (1 - 0.9 * scree));
    rocky++;
  }
  // ---- under the trees ----
  for (const s of stands) for (let k = 0; k < s.count; k++) {
    const x = s.positions[k * 3], z = s.positions[k * 3 + 2], size = s.scale[k] ?? 1, tall = s.height * size;
    // (a tree's ring is a little wider than its roots' flare; a shrub's is its own spread)
    const r = tall > 3.5 ? Math.min(3.2, Math.max(1.3, 0.16 * tall + 0.25 * s.reach * size)) : Math.min(1.6, Math.max(0.8, 0.6 * s.reach * size));
    const ci = (x + half) / cell, cj = (z + half) / cell, n = Math.ceil(r / cell) + 1;
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      const i = Math.round(ci) + di, j = Math.round(cj) + dj;
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const d = Math.hypot((i - ci) * cell, (j - cj) * cell), f = smooth(r, 0.25 * r, d);
      if (f <= 0) continue;
      const o = (j * N + i) * 4, dry = smooth(0.6, 1.6, groundAt(i * cell - half, j * cell - half) - sea) * (1 - smooth(0.25, 0.7, s2[o] / 255)), w = f * dry;
      if (w <= 0) continue;
      s1[o + 2] = Math.max(s1[o + 2], Math.round(235 * w));
      s1[o + 3] = Math.round(s1[o + 3] * (1 - 0.6 * w));
      s2[o + 3] = Math.round(s2[o + 3] * (1 - 0.75 * w));
      leafy++;
    }
  }
  uniforms.uSplat1.value.needsUpdate = true; uniforms.uSplat2.value.needsUpdate = true;
  return { rocky, leafy };
}
