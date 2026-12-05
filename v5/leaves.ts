// Leaves coming down in the forest: a few hundred small cards in a box that wraps round the walker, each falling and
// turning at its own pace, placed in the vertex shader from the world's pictures (so they fall only where the map
// says forest, and land on the ground). Nothing is moved on the page's thread.
import * as THREE from 'three/webgpu';
import { abs, attribute, clamp, cos, float, floor, fract, ivec2, length, mix, mod, sin, smoothstep, step, texture, textureLoad, uniform, varying, vec2, vec3 } from 'three/tsl';
import type { Ground } from './ground';
import { EXTENT, SEA } from './map';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;

export function createFallingLeaves(ground: Ground, count = 240, reach = 26) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.35, 0.5, 0, -0.35, 0.5, 0, 0.35, -0.5, 0, 0.35], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4);
  let s = 991;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 8) / 16777216; };
  for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  const uTime = uniform(0), uEye = uniform(new THREE.Vector3());
  const N = ground.uniforms.uGrid.value, seed = attribute('aSeed', 'vec4') as V, corner = attribute('position', 'vec3') as V;
  let at: V = mod(seed.xy.mul(2 * reach).sub(uEye.xz).add(reach), 2 * reach).sub(reach).add(uEye.xz);
  const mapAt0 = at.div(EXTENT).add(0.5);
  const floorY = (textureLoad(ground.uniforms.uHeight.value, ivec2(floor(clamp(mapAt0.mul(N - 1), 0, N - 1)))) as V).r;
  // (each falls from the canopy to the ground and begins again, drifting and rocking as it comes)
  const fall = fract(seed.z.add(uTime.mul(seed.w.mul(0.04).add(0.045)))) as V, high = floorY.add(float(1).sub(fall).mul(13));
  const litter = (texture(ground.uniforms.uSplat1.value, mapAt0) as V).b;
  at = at.add(vec2(sin(uTime.mul(0.7).add(seed.w.mul(40))), cos(uTime.mul(0.55).add(seed.z.mul(31)))).mul(fall.mul(1.2).add(0.5))).add(vec2(1.6, 0.6).mul(fall));
  const a = uTime.mul(seed.z.mul(2.5).add(1.5)).add(seed.w.mul(6.28)), b = uTime.mul(seed.w.mul(1.7).add(1.1));
  const p0 = corner.mul(seed.w.mul(0.05).add(0.07)), p1x = p0.x.mul(cos(a)).sub(p0.z.mul(sin(a))), p1z = p0.x.mul(sin(a)).add(p0.z.mul(cos(a)));
  const turned = vec3(p1x, p1z.mul(sin(b)), p1z.mul(cos(b)));
  const middle = vec3(at.x, high, at.y) as V;
  // (only under the forest; none at the box's edge, over the sea, or within arm's reach of the eye, where one card fills the view)
  const there = smoothstep(0.3, 0.6, litter).mul(smoothstep(1, 0.8, length(at.sub(uEye.xz)).div(reach))).mul(smoothstep(0, 0.06, fall)).mul(smoothstep(1, 0.97, fall)).mul(step(SEA + 0.4, floorY)).mul(smoothstep(1.2, 3.5, length(middle.sub(uEye))));
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  material.positionNode = middle.add(turned.mul(there));
  material.colorNode = varying(mix(vec3(0.95, 0.62, 0.08), vec3(1, 0.8, 0.16), seed.z).mul(abs(sin(b)).mul(0.5).add(0.75)));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.name = 'falling-leaves';
  return { mesh, update(time: number, camera: THREE.Camera) { uTime.value = time; camera.getWorldPosition(uEye.value); } };
}

/** Leaves the wind picks up off the forest floor: now and then, here and there, a handful lift together, tumble a few
 * metres down the wind close over the ground, and settle. Each handful waits most of the time, goes on only some of
 * its turns, and comes up somewhere else each time; a harder wind carries them further and higher. Placed in the
 * vertex shader like the falling leaves: nothing is moved on the page's thread. `blow` is the wind's strength, 0 to 1.
 * (?blown=0 leaves them out; ?blown=all sends every handful up on every turn, to see them by.) */
export function createBlownLeaves(ground: Ground, dir: THREE.Vector2, share = 0.4, handfuls = 20, each = 5, reach = 24) {
  const count = handfuls * each, geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.35, 0.5, 0, -0.35, 0.5, 0, 0.35, -0.5, 0, 0.35], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4), owns = new Float32Array(count * 4);
  let s = 4177;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 8) / 16777216; };
  for (let h = 0; h < handfuls; h++) {
    const shared = [rand(), rand(), rand(), rand()];
    // (a handful shares its place and its moment; each leaf has its own step aside, its own delay and its own size)
    for (let k = 0; k < each; k++) { seeds.set(shared, (h * each + k) * 4); owns.set([rand() - 0.5, rand() - 0.5, rand(), rand()], (h * each + k) * 4); }
  }
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute('aOwn', new THREE.InstancedBufferAttribute(owns, 4));
  geometry.instanceCount = count;
  const uTime = uniform(0), uEye = uniform(new THREE.Vector3()), uBlow = uniform(0.3);
  const N = ground.uniforms.uGrid.value, seed = attribute('aSeed', 'vec4') as V, own = attribute('aOwn', 'vec4') as V, corner = attribute('position', 'vec3') as V;
  // (a turn lasts 10 to 14 seconds; the leaves are in the air for the first three tenths of it, on two turns in five)
  const turn = seed.z.add(uTime.mul(seed.w.mul(0.03).add(0.07))) as V, n = floor(turn) as V;
  const h1 = fract(sin(n.mul(12.9898).add(seed.w.mul(78.233))).mul(43758.5453)) as V, h2 = fract(sin(n.mul(39.346).add(seed.w.mul(11.135))).mul(24634.6345)) as V;
  const t = clamp(fract(turn).sub(own.z.mul(0.05)).div(0.3), 0, 1) as V, hard = uBlow.mul(0.9).add(0.55) as V;
  const start = mod(seed.xy.add(vec2(h1, h2)).mul(2 * reach).sub(uEye.xz).add(reach), 2 * reach).sub(reach).add(uEye.xz).add(own.xy.mul(2.6)) as V;
  const along = vec2(dir.x, dir.y), across = vec2(-dir.y, dir.x);
  const at = start.add(along.mul(t).mul(own.w.mul(4.5).add(2.5)).mul(hard)).add(across.mul(sin(t.mul(8).add(own.w.mul(20)))).mul(0.35).mul(t)) as V;
  const mapAt = at.div(EXTENT).add(0.5), floorY = (textureLoad(ground.uniforms.uHeight.value, ivec2(floor(clamp(mapAt.mul(N - 1), 0, N - 1)))) as V).r;
  const litter = (texture(ground.uniforms.uSplat1.value, start.div(EXTENT).add(0.5)) as V).b;
  // (one long low arc, with a skip or two along the ground in it)
  const arc = sin(t.mul(3.1416)) as V, high = floorY.add(0.04).add(arc.mul(own.w.mul(0.7).add(0.15)).mul(hard)).add(abs(sin(t.mul(9.42).add(own.z.mul(3)))).mul(0.07).mul(arc));
  const a = t.mul(own.w.mul(9).add(7)).add(own.z.mul(6.28)), b = t.mul(own.z.mul(8).add(6)).add(own.w.mul(6.28));
  const p0 = corner.mul(own.w.mul(0.05).add(0.07)), p1x = p0.x.mul(cos(a)).sub(p0.z.mul(sin(a))), p1z = p0.x.mul(sin(a)).add(p0.z.mul(cos(a)));
  const turned = vec3(p1x, p1z.mul(sin(b)), p1z.mul(cos(b)));
  const middle = vec3(at.x, high, at.y) as V;
  const there = step(h1, share).mul(smoothstep(0.3, 0.6, litter)).mul(smoothstep(0, 0.07, t)).mul(smoothstep(1, 0.9, t)).mul(smoothstep(1, 0.8, length(at.sub(uEye.xz)).div(reach))).mul(step(SEA + 0.4, floorY)).mul(smoothstep(1.0, 2.5, length(middle.sub(uEye))));
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  material.positionNode = middle.add(turned.mul(there));
  material.colorNode = varying(mix(vec3(0.95, 0.62, 0.08), vec3(1, 0.8, 0.16), own.z).mul(abs(sin(b)).mul(0.5).add(0.75)));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.name = 'blown-leaves';
  return { mesh, update(time: number, camera: THREE.Camera, blow: number) { uTime.value = time; uBlow.value = blow; camera.getWorldPosition(uEye.value); } };
}
