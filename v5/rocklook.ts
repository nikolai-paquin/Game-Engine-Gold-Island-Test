// What the island adds to Crag's rock where it is drawn, laid on the rock's own material:
//  - a fine grain near the eye. A Crag rock wears one baked picture over its whole skin, so from a few paces a face
//    is smooth. A small repeating picture of pitted basalt is laid over it by place in the world, from three sides,
//    in its colour, its roughness and its relief, and fades out with distance. (The WebGL island had this; the first
//    WebGPU port left it out, taking Crag's new close-up detail to stand in for it, and the rock went smooth: that
//    detail comes in only where a pixel is smaller than a texel of the rock's maps, which is nearer than a walker
//    usually stands);
//  - a dark wet band at the sea's line;
//  - dry grass and moss on what faces up, well above the sea (the ledges and tops of stacks and cliffs).
// The ground's colour at each rock's foot is Crag's own foot blend now (rock.ts). See MISSING-V3.md.
import { params } from './settings';
import * as THREE from 'three/webgpu';
import { abs, cameraPosition, cameraViewMatrix, clamp, distance, float, max, materialNormal, mix, normalWorldGeometry, normalize, positionWorld, pow, smoothstep, texture, vec3, vec4 } from 'three/tsl';
import { lay } from '@crag/three';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;

const lattice = (seed: number, n: number) => { const a = new Float32Array(n * n); let s = seed | 0; for (let i = 0; i < a.length; i++) { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; a[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296; } return a; };

/** A repeating picture of rock grain: its tone in red, its relief's slope in green and blue, its pits in alpha. */
function grain(size = 256): THREE.DataTexture {
  const h = new Float32Array(size * size), pit = new Float32Array(size * size);
  // (smooth noise at five sizes, each on a lattice that wraps, so the picture repeats without a seam)
  for (let o = 0, cells = 6, gain = 0.5; o < 5; o++, cells *= 2, gain *= 0.55) {
    const l = lattice(11 + o, cells);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const u = (i / size) * cells, v = (j / size) * cells, i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0, su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv), i1 = (i0 + 1) % cells, j1 = (j0 + 1) % cells;
      const n = (l[j0 * cells + i0] * (1 - su) + l[j0 * cells + i1] * su) * (1 - sv) + (l[j1 * cells + i0] * (1 - su) + l[j1 * cells + i1] * su) * sv;
      // (the two coarsest are folded, which gives ridges and cracks; the finer ones are grain)
      h[j * size + i] += gain * (o < 2 ? 1 - Math.abs(2 * n - 1) : n);
    }
  }
  // (pits: the gas holes of basalt, each a small round hollow, scattered on a wrapping grid)
  const cells = 22, at = lattice(71, 40);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = (i / size) * cells, v = (j / size) * cells, ci = Math.floor(u), cj = Math.floor(v);
    let deep = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = ((ci + di + cells) % cells), b = ((cj + dj + cells) % cells), k = (b * cells + a) * 3;
      if (at[k + 2] < 0.45) continue;
      const r = 0.12 + 0.2 * at[k + 2], d = Math.hypot(u - (ci + di + at[k]), v - (cj + dj + at[k + 1])) / r;
      if (d < 1) deep = Math.max(deep, (1 - d * d) * (0.5 + 0.5 * at[k + 2]));
    }
    pit[j * size + i] = deep;
  }
  let lo = Infinity, hi = -Infinity;
  for (let c = 0; c < h.length; c++) { h[c] -= 0.5 * pit[c]; lo = Math.min(lo, h[c]); hi = Math.max(hi, h[c]); }
  const px = new Uint8Array(size * size * 4), w = (i: number, j: number) => h[((j + size) % size) * size + ((i + size) % size)];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const o = (j * size + i) * 4, dx = (w(i + 1, j) - w(i - 1, j)) * 5, dz = (w(i, j + 1) - w(i, j - 1)) * 5;
    px[o] = Math.round(255 * ((h[j * size + i] - lo) / (hi - lo)));
    px[o + 1] = Math.round(255 * Math.min(1, Math.max(0, 0.5 - dx))); px[o + 2] = Math.round(255 * Math.min(1, Math.max(0, 0.5 - dz)));
    px[o + 3] = Math.round(255 * pit[j * size + i]);
  }
  const t = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export interface RockLook { /** Adds the grain, the wet band (and the turf) to a rock's material (once). */ dress(material: THREE.MeshStandardNodeMaterial): void }

let shared: THREE.DataTexture | null = null;

/** `turf`: dry grass and moss on what faces up, well above the sea. */
export function createRockLook(sea: number, turf = false): RockLook {
  const picture = (shared ??= grain());
  const P = positionWorld as V, up = normalize(normalWorldGeometry) as V;
  let share: V = pow(abs(up), vec3(4)); share = share.div(share.x.add(share.y).add(share.z));
  // (the grain read from three sides and mixed by which way the face looks: tone, slope along the face's two directions, pits)
  const read = (at: V): { value: V; bump: V } => {
    const x = texture(picture, at.zy) as V, y = texture(picture, at.xz) as V, z = texture(picture, at.xy) as V;
    const bump = vec3(0, x.b.sub(0.5), x.g.sub(0.5)).mul(share.x).add(vec3(y.g.sub(0.5), 0, y.b.sub(0.5)).mul(share.y)).add(vec3(z.g.sub(0.5), z.b.sub(0.5), 0).mul(share.z));
    return { value: x.mul(share.x).add(y.mul(share.y)).add(z.mul(share.z)), bump };
  };
  const far = distance(P, cameraPosition) as V, near = float(1).sub(smoothstep(14, 55, far)) as V, close = float(1).sub(smoothstep(3, 14, far)) as V;
  const broad = read(P.div(2.3)), mid = read(P.div(0.61).add(0.37)), fine = read(P.div(0.17).add(0.71));
  const tone = broad.value.r.mul(0.45).add(mid.value.r.mul(0.35)).add(mix(mid.value.r, fine.value.r, close).mul(0.2)) as V;
  const bump = broad.bump.mul(0.7).add(mid.bump).add(fine.bump.mul(close).mul(0.8)).mul(near.mul(0.75).add(0.25)) as V;
  const pits = max(mid.value.a, fine.value.a.mul(close)) as V;
  const wet = smoothstep(sea - 1.2, sea - 0.3, P.y).mul(float(1).sub(smoothstep(float(sea + 0.15), broad.value.r.mul(0.8).add(sea + 0.9), P.y))) as V;
  const grown = turf ? (smoothstep(0.7, 0.9, up.y).mul(smoothstep(sea + 1.3, sea + 2.6, P.y)).mul(smoothstep(0.3, 0.5, broad.value.r.mul(0.6).add(mid.value.r.mul(0.4)))) as V) : null;
  return {
    dress(material) {
      // (?rocklook=0 leaves the island's layers off, to see the tool's rock as it comes)
      if (params.get('rocklook') === '0') return;
      const fresh = lay(material, turf ? 'island-look-turf' : 'island-look', {
        colour: (rgb: V) => {
          let c: V = rgb.mul(mix(1, tone.add(0.5).mul(float(1).sub(pits.mul(0.45))), near.mul(0.6).add(0.3)));
          c = c.mul(float(1).sub(wet.mul(0.4)));
          if (grown) c = mix(c, mix(vec3(0.36, 0.26, 0.06), vec3(0.2, 0.17, 0.05), smoothstep(0.35, 0.7, fine.value.r.mul(0.5).add(broad.value.g))).mul(mid.value.r.mul(0.9).add(0.55)), grown.mul(0.92));
          return c;
        },
        roughness: (rough: V) => { let r: V = clamp(rough.add(float(0.5).sub(tone).mul(0.35)), 0.25, 1); r = mix(r, 0.55, wet.mul(0.7)); if (grown) r = mix(r, 0.97, grown); return r; },
      });
      // (and the grain's relief, on the rock's own lit direction)
      if (fresh) { material.normalNode = normalize((materialNormal as V).add(((cameraViewMatrix as V).mul(vec4(bump, 0)) as V).xyz.mul(2.4))); material.needsUpdate = true; }
    },
  };
}
