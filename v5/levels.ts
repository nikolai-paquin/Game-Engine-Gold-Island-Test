// Many copies of one thing at levels of detail, chosen copy by copy every frame: the fullest mesh near the eye, a
// cheaper one further off. Three things keep the choosing from being seen:
//  - where one level hands over to the next, a copy is drawn at both for a stretch, each keeping the pixels the other
//    leaves out (a screen-door dither), so one fades into the other and nothing swaps;
//  - a copy out of sight is not drawn, but if it stands near enough for its shadow to fall into view it is still
//    drawn into the shadow map, so shadows do not come and go as the walker turns;
//  - the lists are made afresh each frame from where each copy stands, so nothing depends on the path walked.
//
// None of the tools draws its work this way over a wide land (see MISSING.md).
import * as THREE from 'three/webgpu';

export interface LevelPart { geometry: THREE.BufferGeometry; material: THREE.Material; depth?: THREE.Material }
export interface Level { parts: LevelPart[]; /** Drawn out to this far, metres. */ until: number; shadow: boolean }

const _sphere = new THREE.Sphere();

/** Makes a material leave out a share of its pixels by each copy's `aFade`: 1 and over draws all of it; under 1,
 * that share; below zero, the share a copy fading the other way leaves out. */
function fading(material: THREE.Material) {
  if (material.userData.fading) return;
  material.userData.fading = true;
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFadeShare;').replace('void main() {', 'void main() {\n  vFadeShare = aFade;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFadeShare;').replace('void main() {', `void main() {
  { float door = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (vFadeShare < 0.0 ? -vFadeShare < 1.0 - door : vFadeShare < door) discard; }`);
  };
  material.customProgramCacheKey = () => `${key.call(material)}|fading`;
  material.needsUpdate = true;
}

export class Levels {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[][];
  private readonly fades: THREE.InstancedBufferAttribute[][];
  private readonly counts: number[];
  private readonly lists: { seen: number[]; unseen: number[]; fade: number[] }[];
  /** `always`: copies nearer than this are drawn into the shadow map even when out of sight. `band`: the width of a
   * hand-over, as a share of the distance it happens at. */
  constructor(private readonly levels: Level[], private readonly matrices: Float32Array, private readonly radius: number, name: string, private readonly always = 80, private readonly band = 0.2) {
    const n = matrices.length / 16;
    this.group.name = name;
    this.counts = levels.map(() => 0);
    this.lists = levels.map(() => ({ seen: [], unseen: [], fade: [] }));
    this.fades = levels.map((l) => l.parts.map(() => new THREE.InstancedBufferAttribute(new Float32Array(n).fill(2), 1)));
    this.meshes = levels.map((l, k) => l.parts.map((part, p) => {
      fading(part.material);
      const geometry = part.geometry;
      geometry.setAttribute('aFade', this.fades[k][p]);
      const mesh = new THREE.InstancedMesh(geometry, part.material, n);
      mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = l.shadow; mesh.receiveShadow = true; mesh.name = `${name}-${k}`;
      if (part.depth) mesh.customDepthMaterial = part.depth;
      // (into the shadow map go the copies out of sight too: they are listed after the seen ones)
      mesh.userData.all = 0;
      mesh.onBeforeShadow = () => { mesh.userData.seen = mesh.count; mesh.count = mesh.userData.all; };
      mesh.onAfterShadow = () => { mesh.count = mesh.userData.seen; };
      this.group.add(mesh);
      return mesh;
    }));
  }

  get copies() { return this.matrices.length / 16; }
  drawn() { return this.counts.slice(); }

  /** Chooses each copy's level for an eye and what it can see. */
  update(eye: THREE.Vector3, sees: THREE.Frustum) {
    const m = this.matrices, n = m.length / 16, levels = this.levels, last = levels.length - 1;
    for (const l of this.lists) { l.seen.length = 0; l.unseen.length = 0; l.fade.length = 0; }
    for (let i = 0; i < n; i++) {
      const x = m[i * 16 + 12], y = m[i * 16 + 13], z = m[i * 16 + 14], d = Math.hypot(x - eye.x, z - eye.z, (y - eye.y) * 0.5);
      let k = 0;
      while (k <= last && d > levels[k].until) k++;
      if (k > last) continue;
      let seen = true;
      if (d > this.radius) { _sphere.center.set(x, y + this.radius * 0.5, z); _sphere.radius = this.radius; seen = sees.intersectsSphere(_sphere); }
      if (!seen) { if (d < this.always && levels[k].shadow) this.lists[k].unseen.push(i); continue; }
      // (how far through the hand-over to the next level this copy is: 0 before it, 1 at the line)
      const wide = levels[k].until * this.band, through = k < last ? Math.min(1, Math.max(0, (d - (levels[k].until - wide)) / wide)) : 0;
      this.lists[k].seen.push(i); this.lists[k].fade.push(through > 0 ? 1 - through : 2);
      if (through > 0) { this.lists[k + 1].seen.push(i); this.lists[k + 1].fade.push(-through); }
    }
    this.lists.forEach((list, k) => {
      const seen = list.seen.length, all = seen + list.unseen.length;
      this.counts[k] = seen;
      this.meshes[k].forEach((mesh, p) => {
        const out = mesh.instanceMatrix.array as Float32Array, fade = this.fades[k][p].array as Float32Array;
        for (let j = 0; j < seen; j++) { out.set(m.subarray(list.seen[j] * 16, list.seen[j] * 16 + 16), j * 16); fade[j] = list.fade[j]; }
        for (let j = 0; j < list.unseen.length; j++) { out.set(m.subarray(list.unseen[j] * 16, list.unseen[j] * 16 + 16), (seen + j) * 16); fade[seen + j] = 2; }
        mesh.count = seen; mesh.userData.all = all; mesh.visible = all > 0;
        mesh.instanceMatrix.needsUpdate = true; this.fades[k][p].needsUpdate = true;
      });
    });
  }
}
