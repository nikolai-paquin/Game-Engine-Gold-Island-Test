// The Terrain tool's sea, as the island needs it.
//
// On WebGL the island changed three lines of the tool's sea shader by text (clearer, darker shallows over black sand;
// foam with holes; and a sea that closes over with distance). The WebGPU sea is the tool's own compiled function and
// cannot be changed that way, and it has no settings for its shallows or foam. Island 3 therefore only did the third
// (on the material's opacity) and kept the tool's pale, milky shallows and flat white foam.
//
// Here all three are back, worked out from what the tool's function hands its material: the colour, how much it
// hides, and how much is foam. Its colour is `mix(mix(shallow, deepWater, hidden), white, foam)`; with the foam, the
// depth (from the island's own height picture) and the sea's tone known, that is undone, the shallows' colour swapped
// for island 2's, and the foam put back with holes. Two things are not the tool's own and so not island 2's exactly:
// the foam's lace is the island's noise picture, not the tool's noise (the tool does not hand its lace out), and the
// depth has no swell in it. See MISSING-V5.md.
import { params } from './settings';
import * as THREE from 'three/webgpu';
import { cameraPosition, clamp, dot, float, floor, ivec2, length, max, mix, positionWorld, smoothstep, sqrt, texture, textureLoad, time, vec2, vec3 } from 'three/tsl';
import type { Ground } from './ground';
import { EXTENT } from './map';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;

export function clearShallows(terrain: THREE.Object3D, sea: number, ground: Ground, seaColour: THREE.ColorRepresentation) {
  const N = ground.uniforms.uGrid.value, P = positionWorld as V, eye = cameraPosition as V;
  const g = clamp(P.xz.div(EXTENT).add(0.5).mul(N - 1), 0, N - 1.001), i = floor(g), f = g.sub(i), c = ivec2(i);
  const h = (dx: number, dz: number): V => (textureLoad(ground.uniforms.uHeight.value, c.add(ivec2(dx, dz))) as V).r;
  const deep = float(sea).sub(mix(mix(h(0, 0), h(1, 0), f.x), mix(h(0, 1), h(1, 1), f.x), f.y));
  const away = length(vec3(P.x.sub(eye.x), eye.y.sub(sea).mul(2), P.z.sub(eye.z)));
  const closed = smoothstep(14, 46, away).mul(smoothstep(0.4, 2.2, deep)).mul(0.985).mul(smoothstep(sea, sea + 0.3, eye.y));
  // (?sea=tool leaves the shallows and the foam the tool's own, as island 3 has them)
  const own = params.get('sea') !== 'tool';
  // The foam's lace: holes and strings at four sizes, drifting (the tool's own recipe, on the island's noise picture).
  const noise = (at: V, ch: 'r' | 'g' | 'b' | 'a'): V => (texture(ground.uniforms.uNoise.value, at.div(8)) as V)[ch].sub(0.5).mul(2.4);
  const at = P.xz as V, t = time as V;
  const ripple = noise(at.div(2.1).add(vec2(t.mul(0.35), t.mul(0.21))), 'r').add(noise(at.div(0.7).sub(vec2(t.mul(0.3), t.mul(-0.42))), 'g').mul(0.5));
  const lace = smoothstep(-0.1, 0.55, ripple.mul(0.5).add(noise(at.div(0.31).add(vec2(t.mul(0.2), 0)), 'b').mul(0.55)).add(noise(at.div(0.11).sub(vec2(0, t.mul(0.15))), 'a').mul(0.4)).add(noise(at.div(0.043), 'r').mul(0.25))) as V;
  const T = new THREE.Color(seaColour), tone = vec3(T.r, T.g, T.b) as V;
  // (the tool's shallows, and island 2's: darker and clearer, so the black bed shows)
  const was = mix(tone, vec3(0.25, 0.62, 0.58), 0.55).mul(1.5) as V, now = mix(tone, vec3(0.1, 0.4, 0.4), 0.6).mul(1.15) as V;
  const hidden = smoothstep(0, 14, deep) as V;
  terrain.traverse((o) => {
    if (!/^sea/.test(o.name)) return;
    const m = (o as THREE.Mesh).material as (THREE.MeshPhysicalNodeMaterial & { userData: { islandSea?: boolean } }) | undefined;
    if (!m || !m.opacityNode || m.userData.islandSea) return;
    m.userData.islandSea = true;
    // (what the tool's function handed back: found through the material's own colour node, `water[0].xyz`)
    const water = (m.colorNode as V)?.node?.node as V;
    // (kept for whoever else needs the water's slope and foam: mirror.ts)
    if (water && typeof water.element === 'function') (m.userData as { islandWater?: V }).islandWater = water;
    if (!own || !water || typeof water.element !== 'function') {
      if (own) console.warn('The sea material has changed: its shallows and foam are left the tool\'s own');
      m.opacityNode = max(m.opacityNode as V, closed);
      m.needsUpdate = true;
      return;
    }
    const colour = water.element(0).xyz as V, alpha = water.element(0).w as V, foam = water.element(1).z as V;
    // (the water's colour with the foam taken off; then how much of it was the crest's paler water)
    const bare = colour.sub(foam.mul(0.9)).div(max(float(1).sub(foam), 0.04)) as V, span = was.sub(tone) as V;
    const crest = clamp(dot(bare.sub(was.mul(float(1).sub(hidden))).sub(tone.mul(hidden)), span).div(max(hidden, 0.001).mul(dot(span, span))), 0, 0.3) as V;
    const body = mix(now, mix(tone, now, crest), hidden) as V;
    // (foam: thinner where its lace has holes, and grey-green in them, so a sheet of it is not a flat patch)
    m.colorNode = mix(body, mix(vec3(0.5, 0.63, 0.64), vec3(0.97), smoothstep(0.25, 0.9, lace)), foam.mul(lace.mul(0.7).add(0.3)));
    // (how far the tool had thinned the sheet where the water runs out at the beach: kept)
    const thinned = clamp(alpha.div(mix(mix(0.3, 0.95, sqrt(hidden)), 1, foam)), 0, 1) as V;
    const hides = max(mix(mix(0.16, 0.95, hidden.mul(float(2).sub(hidden))), 1, foam.mul(lace.mul(0.75).add(0.25))), closed).mul(thinned) as V;
    // (and the tool's thinning against whatever stands in the water, which is the rest of its opacity node)
    m.opacityNode = (m.opacityNode as V).div(max(alpha, 0.0001)).mul(hides);
    m.needsUpdate = true;
  });
}
