// The mount's motes of light, drifting up over its summit clearing. (The island's fresh water is in water.ts.)
import * as THREE from 'three/webgpu';
import { cos, exp, float, fract, instancedBufferAttribute, length, mod, pow, sin, smoothstep, uniform, uv, varying, vec2, vec3 } from 'three/tsl';
import { MOUNT, type IslandMap } from './map';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;

/** Motes of blue light over the mountain's summit clearing: a few hundred round the eye, rising slowly, each winking
 * on its own time. They show only on the mountain. (WebGPU draws a point as one pixel, so each is a small square
 * that faces the eye: three's sprite, all in one draw call.) */
export function createMotes(_map: IslandMap, groundAt: (x: number, z: number) => number) {
  const N = 420, BOX = 46, seeds = new Float32Array(N * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const uTime = uniform(0), uEye = uniform(new THREE.Vector3()), uShow = uniform(0), uBase = uniform(0);
  const seed = instancedBufferAttribute(new THREE.InstancedBufferAttribute(seeds, 4)) as V;
  // (each mote keeps its place in a box that goes with the eye, wrapping round, and rises through it)
  const rise = fract(seed.y.add(uTime.mul(seed.w.mul(0.02).add(0.012)))).mul(9);
  const flat = mod(vec2(seed.x, seed.z).mul(BOX).sub(uEye.xz), BOX).sub(BOX / 2).add(uEye.xz).add(vec2(sin(uTime.mul(0.5).add(seed.w.mul(40))), cos(uTime.mul(0.4).add(seed.x.mul(40)))).mul(0.6)) as V;
  const glow = varying(pow(sin(uTime.mul(seed.w.add(0.6)).add(seed.z.mul(30))).mul(0.5).add(0.5), 3).mul(0.65).add(0.35).mul(smoothstep(BOX / 2, BOX / 2 - 8, length(flat.sub(uEye.xz))))) as V;
  const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.positionNode = vec3(flat.x, rise.add(uBase).add(0.2), flat.y);
  material.scaleNode = seed.w.mul(0.07).add(0.05);
  const d = length((uv() as V).sub(0.5)).mul(2), core = exp(d.mul(d).mul(-5));
  material.colorNode = vec3(0.35, 0.6, 1).mul(core).mul(glow).mul(uShow).mul(1.6);
  material.opacityNode = float(1);
  const points = new THREE.Sprite(material); points.count = N;
  points.frustumCulled = false; points.name = 'motes'; points.renderOrder = 5;
  return {
    points,
    update(time: number, camera: THREE.PerspectiveCamera, _height: number) {
      // (only over the summit clearing)
      const e = camera.position, on = Math.hypot(e.x - MOUNT.x, e.z - MOUNT.z) < 45 ? Math.min(1, 1.6 - Math.hypot(e.x - MOUNT.x, e.z - MOUNT.z) / 28) : 0;
      points.visible = on > 0;
      if (!points.visible) return;
      uTime.value = time; uEye.value.copy(e); uShow.value = on; uBase.value = groundAt(e.x, e.z) - 1.5;
    },
  };
}
