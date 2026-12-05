// Sand blowing along the beaches in a gust: streamers of it snaking over the ground downwind, in a box that wraps round the
// walker. Each is placed in the vertex shader from the world's pictures, so they run only over dry sand, and they are
// carried by how far the wind has gone, so they slow and thin away as a gust dies and are gone in a lull.
import * as THREE from 'three/webgpu';
import { abs, attribute, clamp, dot, float, floor, fract, ivec2, length, mix, mod, pow, sin, smoothstep, step, texture, textureLoad, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import type { Ground } from './ground';
import { EXTENT, SEA } from './map';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;
import { wind } from './wind';

export function createBlowingSand(ground: Ground, count = 1500, reach = 36) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4);
  let s = 4177;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 8) / 16777216; };
  for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  const uEye = uniform(new THREE.Vector3()), uTravel = uniform(0), uGust = uniform(0), uDir = uniform(new THREE.Vector2(wind.direction.x, wind.direction.y));
  const N = ground.uniforms.uGrid.value, seed = attribute('aSeed', 'vec4') as V, corner0 = attribute('position', 'vec3') as V;
  const noise = (uv: V): V => texture(ground.uniforms.uNoise.value, uv);
  const groundAt = (p: V): V => {
    const g = clamp(p.div(EXTENT).add(0.5).mul(N - 1), 0, N - 1.001), i = floor(g), f = g.sub(i), c = ivec2(i);
    const h = (dx: number, dz: number): V => (textureLoad(ground.uniforms.uHeight.value, c.add(ivec2(dx, dz))) as V).r;
    return mix(mix(h(0, 0), h(1, 0), f.x), mix(h(0, 1), h(1, 1), f.x), f.y);
  };
  // (carried downwind, each at its own pace, snaking a little from side to side)
  const across = vec2(uDir.y.negate(), uDir.x) as V;
  const from = seed.xy.mul(2 * reach).add(uDir.mul(uTravel).mul(seed.z.mul(0.8).add(0.6))).add(across.mul(sin(uTravel.mul(0.35).add(seed.w.mul(30)))).mul(0.6));
  const at = mod(from.sub(uEye.xz).add(reach), 2 * reach).sub(reach).add(uEye.xz) as V;
  const bed = groundAt(at), sandy = (texture(ground.uniforms.uSplat2.value, at.div(EXTENT).add(0.5)) as V).r;
  // (each comes and goes; only over dry sand; none at the box's edge)
  const life = sin(fract(seed.w.mul(7).add(uTravel.mul(0.045).mul(seed.z.add(0.5)))).mul(3.14159));
  const show = uGust.mul(smoothstep(0.55, 0.9, sandy)).mul(step(SEA + 0.2, bed)).mul(smoothstep(1, 0.75, length(at.sub(uEye.xz)).div(reach))).mul(life).mul(seed.z.mul(0.6).add(0.4)) as V;
  // (a streamer lies on the sand, long downwind and narrow across, each corner at the ground's own height there)
  const reachLen = seed.w.mul(3.2).add(1.6).mul(uGust.mul(0.6).add(0.6)), wide = seed.z.mul(0.55).add(0.25);
  const corner = at.add(uDir.mul(corner0.x).mul(reachLen)).add(across.mul(corner0.y).mul(wide).mul(step(0.004, show))) as V;
  const wisp4 = varying(vec4(corner.mul(0.5).sub(uDir.mul(uTravel).mul(0.5)), seed.w, seed.z)) as V, streak = varying(vec3(corner0.xy, show)) as V;
  // (soft at its edges and ends, and broken into wisps drawn out along the wind, which stream through it)
  const grain = vec2(dot(wisp4.xy, uDir).mul(0.07), dot(wisp4.xy, across).mul(0.9)) as V;
  const wisp = smoothstep(0.38, 0.72, noise(grain.add(wisp4.zw)).r.mul(0.6).add(noise(grain.mul(vec2(2.3, 1.7)).add(wisp4.wz)).g.mul(0.4)));
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, color: 0x6f665a });
  material.positionNode = vec3(corner.x, groundAt(corner).add(0.035).add(seed.z.mul(0.05)), corner.y);
  material.opacityNode = streak.z.mul(wisp).mul(float(1).sub(pow(abs(streak.y).mul(2), 2))).mul(float(1).sub(pow(abs(streak.x).mul(2), 2))).mul(0.42);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.name = 'blowing-sand'; mesh.renderOrder = 5;
  return {
    mesh,
    update(_time: number, camera: THREE.Camera) {
      uTravel.value = wind.travel; uGust.value = wind.gust; uDir.value.set(wind.direction.x, wind.direction.y);
      camera.getWorldPosition(uEye.value);
      mesh.visible = wind.gust > 0.01;
    },
  };
}
