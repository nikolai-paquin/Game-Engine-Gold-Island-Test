// The grass field. Blades in tufts on a fixed square of random places that wraps round the walker, so nothing is
// built or moved on the page's thread as they walk: the vertex shader puts each tuft on the ground from the world's
// height picture, leaves it out where the world's grass picture says none grows, and colours it by zone from the
// same colours the ground wears. Three squares overlap: fine and thick near, sparser and broader far. Each tuft has
// its own distance at which it shrinks away, so a square ends in a thinning and not a line.
//
// This is what the Foliage tool has no mode for: its grasses are patches of thousands of triangles, grown and placed
// one by one (see MISSING.md).
import * as THREE from 'three/webgpu';
import { Fn, attribute, clamp, cos, dot, float, floor, fract, ivec2, length, max, mix, mod, normalize, output, pmremTexture, positionView, pow, property, reference, sin, smoothstep, step, texture, textureLoad, transformNormalToView, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { TINTS, type Ground } from './ground';
import { EXTENT, SEA } from './map';
import { wind } from './wind';

/** One tuft: a few tapering blades, each two quads and a tip, leaning its own way. A vertex holds its tuft's root
 * offset and how far up the blade it is (position), which way the blade's width runs (aSide) and leans (aLean). */
function tuft(blades: number, seed: number, fine: boolean): THREE.InstancedBufferGeometry {
  let s = seed * 2654435761;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 8) / 16777216; };
  const position: number[] = [], side: number[] = [], lean: number[] = [], index: number[] = [];
  for (let b = 0; b < blades; b++) {
    const turn = rand() * 6.283, away = Math.sqrt(rand()) * 0.18, where = rand() * 6.283, ox = Math.cos(where) * away, oz = Math.sin(where) * away;
    const tip = rand() * 6.283, far = 0.1 + rand() * 0.42, lx = Math.cos(tip) * far, lz = Math.sin(tip) * far, tall = 0.5 + rand() * 0.5, wx = Math.cos(turn) * 0.5, wz = Math.sin(turn) * 0.5, base = position.length / 3;
    // (near the eye a blade has two bends in it; far off, one)
    const rungs = fine ? [[0, 1], [0.38, 0.85], [0.72, 0.55]] : [[0, 1], [0.5, 0.72]];
    for (const [t, w] of rungs) for (const e of [-1, 1]) { position.push(ox, t * tall, oz); side.push(wx * e * w, wz * e * w); lean.push(lx, lz); }
    position.push(ox, tall, oz); side.push(0, 0); lean.push(lx, lz);
    for (let r = 0; r + 1 < rungs.length; r++) { const a = base + r * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    { const a = base + (rungs.length - 1) * 2; index.push(a, a + 1, a + 2); }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(position.length), 3));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 2));
  g.setAttribute('aLean', new THREE.Float32BufferAttribute(lean, 2));
  g.setIndex(index);
  return g;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;

export function createGrass(ground: Ground, toSun: THREE.Vector3, sunColour: THREE.Color, quality = 1, scene?: THREE.Scene) {
  const group = new THREE.Group(); group.name = 'grass';
  const uTime = uniform(0), uWind = uniform(0.3), uWindDir = uniform(new THREE.Vector2(wind.direction.x, wind.direction.y)), uEye = uniform(new THREE.Vector3()), uSunView = uniform(new THREE.Vector3());
  // (every blade is lit as ground tipped a little toward the sun: a field's light is even, not blade by blade)
  const lit = new THREE.Vector3(toSun.x * 0.7, 1, toSun.z * 0.7).normalize();
  // (the sun's colour read as a uniform: so the light can be changed in place)
  const uSun = uniform(sunColour) as V, sunGrey = dot(uSun, vec3(1 / 3)) as V;
  const N = ground.uniforms.uGrid.value, C = (c: THREE.Color) => vec3(c.r, c.g, c.b);
  const noise = (uv: V): V => texture(ground.uniforms.uNoise.value, uv);
  // (the ground's height between the height picture's cells: the same sum the ground mesh and the walker use)
  const groundAt = (p: V): V => {
    const g = clamp(p.div(EXTENT).add(0.5).mul(N - 1), 0, N - 1.001), i = floor(g), f = g.sub(i), c = ivec2(i);
    const h = (dx: number, dz: number): V => (textureLoad(ground.uniforms.uHeight.value, c.add(ivec2(dx, dz))) as V).r;
    return mix(mix(h(0, 0), h(1, 0), f.x), mix(h(0, 1), h(1, 1), f.x), f.y);
  };
  const layer = (reach: number, count: number, blades: number, width: number, widen: number, seed: number) => {
    const geometry = tuft(blades, seed, reach < 20), places = new Float32Array(count * 4);
    let s = seed * 40503 + 17;
    const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 8) / 16777216; };
    for (let i = 0; i < count; i++) { places[i * 4] = (rand() * 2 - 1) * reach; places[i * 4 + 1] = (rand() * 2 - 1) * reach; places[i * 4 + 2] = rand(); places[i * 4 + 3] = rand(); }
    geometry.setAttribute('aPlace', new THREE.InstancedBufferAttribute(places, 4));
    geometry.instanceCount = count; geometry.userData.full = count;

    // The blade, as nodes: the WebGL island's vertex shader step for step.
    const aPlace = attribute('aPlace', 'vec4') as V, aSide = attribute('aSide', 'vec2') as V, aLean = attribute('aLean', 'vec2') as V, at = attribute('position', 'vec3') as V;
    const root = mod(aPlace.xy.sub(uEye.xz).add(reach), 2 * reach).sub(reach).add(uEye.xz) as V, mapAt = root.div(EXTENT).add(0.5);
    const s1 = texture(ground.uniforms.uSplat1.value, mapAt) as V, s2 = texture(ground.uniforms.uSplat2.value, mapAt) as V, nA = noise(root.div(110));
    const thick = s2.a, far = length(root.sub(uEye.xz)) as V, bed = groundAt(root);
    // (thinned where the picture says the grass is thin; none at or under the sea; and each tuft ends at a distance of its own)
    const grows = step(aPlace.z.mul(0.9).add(0.05), thick).mul(step(SEA + 0.25, bed));
    const ends = fract(aPlace.z.mul(7.31).add(aPlace.w.mul(3.17))).mul(0.66).add(0.32).mul(reach);
    const tall = aPlace.w.mul(0.75).add(0.5).mul(thick.mul(0.7).add(0.3)).mul(nA.b.mul(0.55).add(0.72)).mul(float(1).add(s2.g.mul(0.35)).sub(s2.b.mul(0.45)).sub(s1.b.mul(0.3))).mul(0.78).mul(grows).mul(float(1).sub(smoothstep(ends.mul(0.7), ends, far)));
    const ca = cos(aPlace.w.mul(6.2831)), sa = sin(aPlace.w.mul(6.2831)), turn = (v: V): V => vec2(v.x.mul(ca).sub(v.y.mul(sa)), v.x.mul(sa).add(v.y.mul(ca)));
    const t = at.y;
    const gust = sin(uTime.mul(1.8).add(root.x.mul(0.31)).add(root.y.mul(0.26)).add(aPlace.z.mul(3))).mul(0.4).add(sin(uTime.mul(0.65).add(root.x.mul(0.057)).sub(root.y.mul(0.041))).mul(0.85)).add(noise(root.div(45).add(vec2(0.028, 0.011).mul(uTime))).a.sub(0.5).mul(2));
    // (the wind's strength now: the blades shiver in a lull; in a gust they toss and lean over downwind, in waves)
    const blow = uWind.mul(noise(root.div(70).sub(uWindDir.mul(uTime).mul(0.06))).g.mul(0.9).add(0.55));
    const bend = turn(aLean).add(uWindDir.mul(gust.mul(blow.mul(0.3).add(0.04)).add(blow.mul(0.45)))) as V;
    const flat = root.add(turn(at.xz)).add(turn(aSide).mul(far.mul(widen).add(width)).mul(step(0.001, tall))).add(bend.mul(t).mul(t).mul(tall));
    const y = bed.sub(0.03).add(t.mul(tall).mul(float(1).sub(dot(bend, bend).mul(0.22))));
    // The zone's colour, as the ground has it, patchy across the field; dark at the root, straw-pale at the tip.
    let tint: V = mix(mix(C(TINTS.plains), C(TINTS.hill), s2.g), C(TINTS.orchard), s2.b);
    tint = mix(tint, C(TINTS.forest), s1.b.mul(0.7));
    tint = mix(tint, C(TINTS.hill), nA.g.sub(0.45).mul(0.55));
    tint = tint.mul(nA.r.mul(0.42).add(0.78));
    tint = mix(tint, tint.mul(vec3(0.86, 1.02, 0.62)), smoothstep(0.6, 1, aPlace.z).mul(0.55));
    tint = mix(tint, vec3(0.62, 0.47, 0.2), smoothstep(0.7, 1, aPlace.w).mul(0.4));
    const blade = varying(mix(tint.mul(0.5), mix(tint.mul(1.3), vec3(0.86, 0.72, 0.4), aPlace.z.mul(0.28)), t).mul(aPlace.w.mul(0.26).add(0.88))) as V, upBlade = varying(t) as V;

    const material = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
    material.positionNode = vec3(flat.x, y, flat.y);
    material.colorNode = blade;
    material.normalNode = transformNormalToView(vec3(lit.x, lit.y, lit.z));
    // (looking toward the sun, light comes through the blades, unless they stand in shadow. Island 2 read how sunlit a
    // blade was from the light it had just been given; a node material cannot read that back, so the sun's shadow on
    // the blade is noted as it is taken (receivedShadowNode), and the light through the blade is added to the lit
    // colour afterwards by that much. Island 3 had no way to hold it back and used a weaker light everywhere.)
    const shade = property('float', 'grassShade') as V;
    material.receivedShadowNode = ((shadow: V) => Fn(() => { shade.assign(float(shadow)); return shadow; })()) as never;
    const sunlit = clamp(shade.mul(sunGrey).mul(Math.max(0, lit.dot(toSun)) / (Math.PI * 0.8)), 0, 1);
    const through = blade.mul(uSun).mul(pow(max(dot(normalize(positionView), uSunView), 0), 3)).mul(sunlit).mul(upBlade.mul(0.75).add(0.25)).mul(0.5);
    // The sky's light on the blades. On WebGL three lights a Lambert material from the scene's environment (the sky's
    // lamp, at the scene's strength); on WebGPU its Lambert node material takes no light from it at all and instead
    // multiplies its colour by the environment as a mirror would see it. That left island 3's grass with the sun and
    // the back-light only: darker and more orange than island 2's, most of all in shade. Here the mirror is taken off
    // and the sky's light put in as WebGL has it: the environment, fully blurred, where the blade's normal points.
    material.setupEnvironment = () => null as never;
    const sky = scene?.environment ? blade.mul((pmremTexture(scene.environment, vec3(lit.x, lit.y, lit.z), float(1)) as V).rgb).mul(reference('environmentIntensity', 'float', scene)) : vec3(0);
    material.outputNode = vec4((output as V).rgb.add(through).add(sky), (output as V).a);
    // (the field takes no contact shade: look.ts reads this, which does nothing else on a material with no such map)
    material.aoMapIntensity = 0;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = `grass-${reach}`;
    group.add(mesh);
  };
  layer(15, Math.round(46000 * quality), 4, 0.02, 0.0009, 3);
  layer(46, Math.round(105000 * quality), 3, 0.024, 0.0011, 9);
  layer(130, Math.round(130000 * quality), 2, 0.03, 0.0021, 15);
  return {
    group,
    /** Draws this share of the tufts (0 to 1): for a machine that cannot keep up. */
    setDensity(share: number) { for (const m of group.children as THREE.Mesh<THREE.InstancedBufferGeometry>[]) m.geometry.instanceCount = Math.max(1, Math.round(m.geometry.userData.full * share)); },
    update(time: number, camera: THREE.Camera, toSunWorld: THREE.Vector3) {
      uTime.value = time; uWind.value = wind.strength; uWindDir.value.set(wind.direction.x, wind.direction.y);
      camera.getWorldPosition(uEye.value);
      uSunView.value.copy(toSunWorld).transformDirection(camera.matrixWorldInverse);
    },
  };
}
