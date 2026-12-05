// Sun shadow traced across the whole island.
//
// The shadow map only reaches 82 m round the walker (ground.ts SHADOW_REACH), so beyond it nothing shaded anything:
// a hill threw no shadow on the plain behind it and the far woods none on their own floor. Here the sun's ray from
// each lit point is followed over a picture of the island's height, and what it finds multiplies the shadow map's
// shadow: hills throw long shadows at any distance, and beyond the shadow map's reach so do the trees' crowns.
//
// The idea and its first form here are the no-assets WebGPU island's (`sunTrace` in its `src/world.js`): a ray
// marched in the shader toward the sun, 22 steps each 27% longer than the last, over a picture of the land and of the
// land with its canopy. That march is still here (`?trace=march`). It is not what runs by default, for two reasons
// found on this island: it is asked at every corner of every blade and leaf on every frame (2 to 4 ms, on an island
// already over its frame budget), and steps that grow to 9 m stride over a lone tree's crown, so trees on the plain
// threw short blobs.
//
// By default the same ray is followed once, when the island is made: the sun does not move here, nor does the land.
// For every cell of the map the height below which a point is in shadow is worked out (a sweep from the sunward
// side, each cell taking the higher of the land and the shadow one step toward the sun, lowered by the sun's slope),
// once for the land and once for the land with its crowns. A lit point then asks one cell, not twenty-two, and a
// lone tree throws its whole shadow. Each step of the sweep reads between cells, which softens a shadow's edge a
// little more the farther it has run, as a real one is.
//
// The picture is this island's own: its height grid, and a crown on it wherever Foliage's forest has a tree (each
// tree's own height and reach). It is not hardware ray tracing (browsers do not give WebGPU that), and single trunks
// and rocks are not in the picture: near shadows are still the shadow map's.
//
// It is joined on from here through each material's `receivedShadowNode`, which three calls with the shadow map's
// shadow: the tools' materials are not changed and are not asked anything. See MISSING-V5.md.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, cameraProjectionMatrixInverse, cameraWorldMatrix, float, getViewPosition, max, min, mix, nodeObject, positionWorld, screenUV, smoothstep, texture, uniform, varying, vec3, vec4 } from 'three/tsl';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;

/** How deep the pixel being drawn is, as the graphics card has it (0 to 1): read from the pixel's own coordinate, so
 * it needs nothing handed on from the mesh's corners. three's own `depth` node works it out from the point's place
 * seen from the eye, which does. */
class PixelDepth extends THREE.Node {
  constructor() { super('float'); }
  generate(builder: { getBuiltin(name: string, property: string, type: string): string }) { return `${builder.getBuiltin('position', 'fragCoord', 'vec4<f32>')}.z`; }
}

/** Where one kind of tree stands: each copy's foot and size, and the grown tree's height and reach at size 1. */
export interface Stand { positions: ArrayLike<number>; scale: ArrayLike<number>; count: number; height: number; reach: number }

/** How dark the ground's own colour goes in full traced shade (1: not at all). */
const GROUND_SHADE = 0.6;

export interface Trace {
  /** The land's height (red) and the land with its canopy (green), metres. */
  picture: THREE.DataTexture;
  /** 1 while tracing, 0 while not (a real branch in the shader: off costs nothing to speak of). */
  on: { value: number };
  /** The picture at a place on the map: the shadow's height from the land and from the canopy, the canopy's top, the land. */
  read(xz: V): V;
  /** How much of the sun gets to a place, 0 to 1, before it is made a shadow as deep as the shadow map's. */
  reaches(p: V, own?: boolean): V;
  /** How much of the sun reaches a place, 0 to 1. `own`: the place is itself part of a plant, so its own crown does not shade it. */
  sun(p: V, own?: boolean): V;
  /** Joins the traced shadow to every lit material in the scene that takes shadows and has not been joined yet. Returns how many it joined. */
  join(scene: THREE.Object3D): number;
  update(walker: THREE.Vector3): void;
  /** What was joined, by kind of material: for the write-up. */
  joined: Record<string, number>;
  /** Cells of the picture raised by built rock. */
  rocky: number;
}

export function createTrace(heights: Float32Array, N: number, extent: number, toSun: THREE.Vector3, stands: Stand[], reach: number, sea: number, depth = 0.62, marched = false, /** the top of the built rock at a place (far below where there is none): rock.ts */ rockTop?: (x: number, z: number) => number): Trace {
  // ---- the picture: the land, and the land with a crown on it where a tree stands ----
  const cell = extent / (N - 1), cellOf = (m: number) => (m + extent / 2) / cell;
  // The built rock is part of the land that throws shadow: the cliffs, stacks, crags and boulders Crag stands on it.
  // They were left out (the picture was the height grid alone), so a sea cliff twenty metres high threw no shadow
  // past the shadow map's 82 m, and from across the island the walls stood on evenly lit ground. Each cell takes
  // the highest rock over it (four readings: the rock's own grid is twice as fine). The land the mirror and the
  // crowns read (alpha) is left as it was. (?rockshade=0 leaves the rock out again)
  const solid = new Float32Array(heights); let rocky = 0;
  if (rockTop) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell - extent / 2, z = j * cell - extent / 2, q = cell * 0.25, c = j * N + i;
    const r = Math.max(rockTop(x - q, z - q), rockTop(x + q, z - q), rockTop(x - q, z + q), rockTop(x + q, z + q));
    if (r > solid[c] + 0.3) { solid[c] = r; rocky++; }
  }
  const top = new Float32Array(solid);
  for (const s of stands) {
    // (shrubs, stones and logs are left out: a crown under a few metres shades nothing a hill's width away)
    if (s.height < 3.5) continue;
    for (let i = 0; i < s.count; i++) {
      const x = s.positions[i * 3], y = s.positions[i * 3 + 1], z = s.positions[i * 3 + 2], k = s.scale[i] ?? 1, h = s.height * k, r = Math.max(1.2, s.reach * k * 0.85);
      const ci = cellOf(x), cj = cellOf(z), n = Math.ceil(r / cell);
      for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
        const a = Math.round(ci) + di, b = Math.round(cj) + dj;
        if (a < 0 || b < 0 || a >= N || b >= N) continue;
        const d = Math.hypot((a - ci) * cell, (b - cj) * cell) / r;
        if (d >= 1) continue;
        // (a crown is a dome: its full height in the middle, a little over half at its edge)
        const at = b * N + a, crown = y + h * (0.55 + 0.45 * Math.sqrt(1 - d * d));
        if (crown > top[at]) top[at] = crown;
      }
    }
  }
  // ---- the shadow's height over every cell: below it a point is shaded, above it lit ----
  // (a sweep from the sunward side: a cell's shadow is the higher of the land and the shadow one step toward the
  // sun, lowered by how far the sun's ray climbs in that step)
  const flat = Math.hypot(toSun.x, toSun.z), dx = toSun.x / flat, dz = toSun.z / flat, along = 1.25 / Math.max(Math.abs(dx), Math.abs(dz)), sx = dx * along, sz = dz * along, drop = (toSun.y / flat) * along * cell;
  const sweep = (h: Float32Array) => {
    const out = new Float32Array(N * N).fill(-1e4), xFirst = Math.abs(dx) >= Math.abs(dz);
    // (cells nearer the sun first, along both axes; the inner loop runs along the sun's larger axis, so the cells a
    // step toward the sun are always done already)
    const order = (d: number) => (d > 0 ? Array.from({ length: N }, (_, k) => N - 1 - k) : Array.from({ length: N }, (_, k) => k)), is = order(dx), js = order(dz);
    const at = (i: number, j: number) => { const c = j * N + i; return Math.max(h[c], out[c]); };
    const cellAt = (i: number, j: number) => {
      const qi = i + sx, qj = j + sz;
      if (qi < 0 || qj < 0 || qi > N - 1 || qj > N - 1) return;
      const i0 = Math.min(N - 2, Math.floor(qi)), j0 = Math.min(N - 2, Math.floor(qj)), fi = qi - i0, fj = qj - j0;
      out[j * N + i] = (at(i0, j0) * (1 - fi) + at(i0 + 1, j0) * fi) * (1 - fj) + (at(i0, j0 + 1) * (1 - fi) + at(i0 + 1, j0 + 1) * fi) * fj - drop;
    };
    if (xFirst) for (const j of js) for (const i of is) cellAt(i, j); else for (const i of is) for (const j of js) cellAt(i, j);
    return out;
  };
  const shadeLand = sweep(solid), shadeWood = sweep(top);
  // (16-bit floats: WebGPU reads a 32-bit float picture only cell by cell, never smoothly. Red and green are the
  // shadow's height from the land and from the land with its crowns; blue the crowns' tops; alpha the land.)
  const px = new Uint16Array(N * N * 4), half = (v: number) => THREE.DataUtils.toHalfFloat(Math.max(v, sea - 30));
  for (let c = 0; c < N * N; c++) { px[c * 4] = half(shadeLand[c]); px[c * 4 + 1] = half(shadeWood[c]); px[c * 4 + 2] = half(top[c]); px[c * 4 + 3] = half(heights[c]); }
  const picture = new THREE.DataTexture(px, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  picture.minFilter = picture.magFilter = THREE.LinearFilter; picture.wrapS = picture.wrapT = THREE.ClampToEdgeWrapping; picture.needsUpdate = true;

  const uOn = uniform(1), uWalker = uniform(new THREE.Vector3()), uToSun = uniform(toSun.clone());
  const read = (xz: V): V => (texture(picture, xz.div(extent).add(0.5).mul((N - 1) / N).add(0.5 / N)) as V).level(0);
  const far = (p: V): V => smoothstep(reach * 0.75, reach, p.xz.sub(uWalker.xz).length());
  // (the canopy only beyond the shadow map's reach: nearer, real trees throw real shadows)
  const both = (p: V, land: V, wood: V, under = false): V => land.clamp().mul(mix(float(1), wood.clamp().mul(0.75).add(0.25), under ? float(1) : far(p)));
  const march = (own: boolean, under = false) => Fn(([p]: [V]) => {
    const out = float(1).toVar();
    If(uOn.greaterThan(0.5), () => {
      if (marched) {
        // (the no-assets island's march, on this island's picture: blue is the canopy, alpha the land)
        const land = float(1).toVar(), wood = float(1).toVar(), t = float(1.6).toVar();
        const from: V = own ? max(p.y, read(p.xz).b) : p.y;
        Loop(22, () => {
          const q = p.add(uToSun.mul(t)), h = read(q.xz);
          land.assign(min(land, q.y.sub(h.a).add(0.35).mul(9).div(t)));
          wood.assign(min(wood, from.add(uToSun.y.mul(t)).sub(h.b).add(1.5).mul(5).div(t)));
          t.mulAssign(1.27);
        });
        out.assign(both(p, land, wood, under));
      } else {
        // (one asking: is the point above the shadow's height here? A point on a plant is taken to its own crown's
        // top for the canopy's shade: a tree does not stand in its own)
        const h = read(p.xz), from: V = own ? max(p.y, h.b) : p.y;
        out.assign(both(p, p.y.sub(h.r).add(0.45).div(0.7), from.sub(h.g).add(0.6).div(0.9), under));
      }
    });
    return out;
  });
  const plain = march(false), plant = march(true);
  // (how much of the sun gets there, 0 to 1; and that as a shadow as deep as the shadow map's own: shade is lit by the sky, not black)
  const reaches = (p: V, own = false): V => (own ? plant(p) : plain(p));
  const sun = (p: V, own = false): V => mix(1, reaches(p, own), depth);

  const joined: Record<string, number> = {};
  const join = (scene: THREE.Object3D) => {
    let n = 0;
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.receiveShadow || /^(sea|surf|fresh-water)/.test(mesh.name)) return;
      for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as (THREE.NodeMaterial & { userData: { traced?: boolean } })[]) {
        if (!m || !m.isNodeMaterial || m.lights === false || m.userData.traced) continue;
        m.userData.traced = true;
        const kind = m.constructor.name, own = /Leaf|Bark|Impostor|Fw|Lite|Field/.test(kind) || /^(foliage|impostor)/.test(m.name);
        // Asked pixel by pixel, which with one asking a point costs nothing to speak of, and with NOTHING handed from
        // a mesh's corners to its pixels to do it. WebGPU lets a material hand on sixteen values, and Foliage's leaf
        // and bark materials are at or one short of that already (with the facing of the surface counted in). Twice
        // this joined-on shadow cost them one more and their pipelines silently failed to build: first as a value
        // worked out at the corners, then as the point's place seen from the eye (which they turned out not to hand
        // on already). Logs and stumps lost their bark and some near plants their leaves. So the point's place is now
        // worked back from the pixel itself: where it is on the screen and how deep, which every pixel has for nothing.
        // (The march, ?trace=march, is too dear by the pixel and keeps a value from the corners: it breaks those
        // same materials, and is for looking at the ground's shadows only.)
        const isGround = mesh.name === 'ground', seenAt = (cameraWorldMatrix as V).mul(vec4(getViewPosition(screenUV, nodeObject(new PixelDepth()), cameraProjectionMatrixInverse), 1)).xyz as V;
        const got: V = isGround ? reaches(positionWorld) : marched ? varying(reaches((positionWorld as V).add(vec3(0, 0.3, 0)), own)) : reaches(seenAt.add(vec3(0, 0.3, 0)), own);
        const traced: V = mix(1, got, depth);
        // The ground's own colour is dimmed too. Away from the walker no grass is drawn, and the ground there is
        // painted as bright as the grass that would stand on it; low sun on flat ground is a small part of that, so a
        // shadow that only took the sun away could hardly be seen. (Near the walker the grass takes real shadow.)
        // (the grass field the same, so that it and the ground it thins into stay one colour in a hill's shadow)
        if ((isGround || /^grass-/.test(mesh.name)) && m.colorNode) m.colorNode = (m.colorNode as V).mul(mix(GROUND_SHADE, 1, got));
        const before = m.receivedShadowNode as unknown as ((shadow: V) => V) | null;
        m.receivedShadowNode = ((shadow: V) => { const both = (shadow as V).mul(traced); return before ? before(both) : both; }) as never;
        m.needsUpdate = true;
        joined[kind] = (joined[kind] ?? 0) + 1; n++;
      }
    });
    return n;
  };
  return { picture, on: uOn, sun, read, reaches, join, joined, /** cells of the picture raised by built rock */ rocky, update(walker) { uWalker.value.copy(walker); } };
}
