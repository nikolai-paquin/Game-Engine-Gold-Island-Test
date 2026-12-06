// For a phone: the island's pictures made small after they are made.
//
// A phone's browser gives a page far less memory than a laptop's does, and takes the page away when it asks for more
// (Safari on an iPhone 11 Pro reloaded the island half way through its load). Most of what the island holds is
// pictures: every kind of tree has its leaves, its baked bark and its far picture at 1,024 pixels a side, the rock
// three maps a kind, and each is held twice, once by the page and once by the graphics card. The tools that make
// them have no smaller setting for some of these, so here they are made as the tools make them and then reduced:
// each picture over `cap` pixels a side is averaged down to it, and the full one is let go.
import * as THREE from 'three/webgpu';

type Pic = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };

/** Every texture a material draws with, wherever in it they are held (a node material keeps them inside its nodes). */
function texturesOf(material: THREE.Material, into: Set<THREE.Texture>, seen: Set<object>) {
  const stack: [unknown, number][] = [[material, 0]];
  while (stack.length) {
    const [v, depth] = stack.pop()!;
    if (!v || typeof v !== 'object' || seen.has(v as object)) continue;
    seen.add(v as object);
    const o = v as Record<string, unknown> & { isTexture?: boolean; isObject3D?: boolean; isBufferGeometry?: boolean; isBufferAttribute?: boolean };
    if (o.isTexture) { into.add(o as unknown as THREE.Texture); continue; }
    if (depth > 14 || ArrayBuffer.isView(o) || o.isObject3D || o.isBufferGeometry || o.isBufferAttribute) continue;
    if (Array.isArray(o)) { if (typeof o[0] !== 'number') for (const x of o) stack.push([x, depth + 1]); continue; }
    for (const key of Object.keys(o)) { if (key === 'parent' || key === 'renderer') continue; const c = o[key]; if (c && typeof c === 'object') stack.push([c, depth + 1]); }
  }
}

/** A picture of four bytes a pixel averaged down by `f` each way. */
function smaller(p: Pic, f: number): Pic {
  const w = Math.floor(p.width / f), h = Math.floor(p.height / f), out = new Uint8Array(w * h * 4), from = p.data, n = f * f;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let v = 0; v < f; v++) { let i = ((y * f + v) * p.width + x * f) * 4; for (let u = 0; u < f; u++, i += 4) { r += from[i]; g += from[i + 1]; b += from[i + 2]; a += from[i + 3]; } }
    const o = (y * w + x) * 4;
    out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
  }
  return { data: out, width: w, height: h };
}

/** Reduces every picture under `root` that is over `cap` pixels a side (those the page itself holds as bytes: the
 * tools' baked ones). Returns how many were reduced and the megabytes let go, counting the graphics card's copy. */
export function shrinkPictures(root: THREE.Object3D, cap: (name: string) => number) {
  const seen = new Set<object>(), done = new Set<THREE.Texture>();
  let count = 0, bytes = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh & { customDepthMaterial?: THREE.Material };
    const materials = [mesh.material, mesh.customDepthMaterial].flat().filter(Boolean) as THREE.Material[];
    if (!materials.length) return;
    let top: THREE.Object3D = o; while (top.parent && top.parent !== root) top = top.parent;
    const most = cap(top.name || o.name), found = new Set<THREE.Texture>();
    for (const m of materials) texturesOf(m, found, seen);
    for (const t of found) {
      if (done.has(t)) continue;
      done.add(t);
      const p = t.image as Pic | undefined;
      if (!p?.data || !(p.data instanceof Uint8Array || p.data instanceof Uint8ClampedArray) || p.data.length !== p.width * p.height * 4 || (t as unknown as { isDataArrayTexture?: boolean }).isDataArrayTexture) continue;
      let f = 1; while (Math.max(p.width, p.height) / f > most && p.width % (f * 2) === 0 && p.height % (f * 2) === 0) f *= 2;
      if (f === 1) continue;
      const mips = t.mipmaps?.length ?? 0;
      // (a picture that came with its own smaller copies keeps those that are small enough: its leaves' are made to
      // hold their cover as they shrink, which plain averaging does not)
      const own = mips ? (t.mipmaps as unknown as Pic[]).findIndex((m) => m.width === p.width / f) : -1;
      if (own >= 0) { const kept = (t.mipmaps as unknown as Pic[]).slice(own); t.image = kept[0] as never; t.mipmaps = kept as never; }
      else { t.image = smaller(p, f) as never; t.mipmaps = []; t.generateMipmaps = true; }
      // (the card's copy of the full picture is let go, and the small one is sent when it is next drawn)
      t.dispose(); t.needsUpdate = true;
      count++; bytes += 2 * p.width * p.height * 4 * (1 - 1 / (f * f)) * 1.33;
    }
  });
  return { count, megabytes: Math.round(bytes / 1048576) };
}
