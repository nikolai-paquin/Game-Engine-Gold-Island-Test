// The picture's finish: what turns a correctly lit scene into a golden afternoon. A little glow round what is very
// bright, then (after the tone curve) more contrast, fuller colour, a warm cast and darker corners. And high cloud,
// lit by the low sun, so that the sky is not one plain wash.
//
// WebGPU: three's node pipeline. The scene is drawn once into a wide-range picture (four samples a pixel), and the
// glow, the tone curve and the grade are nodes over it. None of the tools has any of this (see MISSING.md).
import { quality, params } from './settings';
// (a phone draws two samples a pixel, not four: half the memory of the picture it draws into)
const AA = quality() === 'phone' ? 2 : 4;
import * as THREE from 'three/webgpu';
import { rtt, perspectiveDepthToViewZ, reference, screenSize, cameraPosition, clamp, diffuseColor, dot, float, materialReference, max, min, mix, mrt, normalView, normalize, output, packNormalToRGB, pass, positionWorld, pow, renderOutput, sample, screenUV, smoothstep, texture, uniform, unpackRGBToNormal, vec2, vec3, vec4, velocity } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { ssgi } from 'three/addons/tsl/display/SSGINode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;

export type LookName = 'plain' | 'shaded' | 'bounced';

export function createLook(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false;
  // The far blur: what is far off is a little soft, as it is to the eye (and to any lens) looking at something
  // nearer. Not a lens's whole depth of field (three has that, in several passes, and it blurs what is near as well):
  // one pass over the lit picture. Each pixel is the mean of itself and twelve round it, on a disc that is nothing up
  // to 80 m and grows to a little over a pixel by 500 m and past it (the sky too). A neighbour counts only by how far off
  // it is itself, so a near trunk or a blade of grass stays sharp against the soft distance and does not smear into it.
  // (key F, ?dof=0 leaves it out, ?dof=2 doubles it)
  const blur = uniform(Number(params.get('dof') ?? 1) || 0), wanted = params.get('dof') !== '0';
  const nearSoft = uniform(Math.min(0.6, Math.max(0, Number(params.get('soft') ?? 0.3) || 0)));
  const SPIRAL = Array.from({ length: 12 }, (_, k) => { const r = Math.sqrt((k + 0.5) / 12), a = k * 2.39996; return [r * Math.cos(a), r * Math.sin(a)]; });
  const farBlur = (lit: V, depth: V): V => {
    // (the neighbours are read from a copy of the picture at half its size, each of whose pixels is already the mean
    // of four. Read from the picture itself, eight neighbours on a disc six pixels across at full screen missed most
    // of what lay between them: far leaves came out as eight sharp copies, not a blur, and sparkled with every move
    // of the wind. The owner's recording of 2 December, 7.39 pm.)
    const src = rtt(vec4(lit, 1), null, null, { resolutionScale: 0.5 } as never) as V, near = reference('near', 'float', camera) as V, far = reference('far', 'float', camera) as V;
    const soft = (uv: V): V => smoothstep(60, 380, (perspectiveDepthToViewZ(depth.sample(uv).r, near, far) as V).negate());
    const here = soft(screenUV).mul(blur) as V, reach = vec2(1).div(screenSize).mul(screenSize.y.mul(0.0019)).mul(here) as V;
    let sum: V = src.sample(screenUV).rgb, weight: V = float(1);
    for (const [x, y] of SPIRAL) { const uv = screenUV.add(reach.mul(vec2(x, y))) as V, w = soft(uv).add(0.02) as V; sum = sum.add(src.sample(uv).rgb.mul(w)); weight = weight.add(w); }
    // (what is near is the picture itself, untouched; the soft copy comes in over the first of the distance)
    // (never the soft copy alone: at its most, two parts of it to one of the picture itself, and that only at the
    // far end. The first version was all soft copy from about 145 m, which the owner found too strong to look real.)
    // (and a little of the soft copy everywhere, near things too: the owner found what he walked up to hard and
    // pixelled, and the horizon still sharp. Near, three parts in ten; far, up to eight in ten. ?soft=0 for none near.)
    return mix(lit, sum.div(weight), clamp(here.mul(0.8).add(nearSoft), 0, 0.8));
  };
  // The finish, the same after either way of drawing the scene: the guard, the glow, the tone curve, the grade.
  const finish = (drawn: V, smooth: boolean, depth?: V) => {
    // A guard before the glow: one pixel that comes out without end bright (a blade of grass bent flat by a gust can
    // do it) would be spread by the glow into a burst of white. Such a pixel is put back within what the scene really is.
    const guarded = min(max(drawn.rgb, vec3(0)), vec3(16)) as V, safe: V = wanted && depth ? farBlur(guarded, depth) : guarded;
    // The glow. Island 2's is three's UnrealBloomPass at strength 0.1; three's bloom node at the same three numbers
    // gives about half as much on WebGPU (measured on the sun's halo and the glint on wet sand from the same spot:
    // island 2's profile lies on this island's at 0.2, not 0.1), so island 3 had almost none. The two blurs read the
    // same line for line; why the node comes out weaker was not found. (?glow=0.1 sets the strength, ?glow=0 leaves it out)
    const glow = bloom(vec4(safe, 1), Number(params.get('glow') ?? 0.2) || 0.2, 0.6, 3.2) as V;
    const lit = params.get('glow') === '0' ? safe : safe.add(glow.rgb);
    // (the tone curve and the screen's colour space, by the renderer's own settings)
    const toned = renderOutput(vec4(lit, 1)) as V, shown = (smooth ? (fxaa(toned) as V) : toned).rgb;
    // (the contrast curve at 0.26 and the colour at 1.2, down from island 2's 0.34 and 1.24: softer, at the owner's word. ?grade=2 for island 2's)
    const hard = params.get('grade') === '2';
    let c: V = mix(shown, shown.mul(shown).mul(float(3).sub(shown.mul(2))), hard ? 0.34 : 0.26);
    c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, hard ? 1.24 : 1.2).mul(vec3(1.045, 1.0, 0.925));
    const q = screenUV.sub(0.5) as V;
    return { node: vec4(clamp(c.mul(float(1).sub(dot(q, q).mul(0.5))), 0, 1), 1) as V, glow };
  };
  type Made = { node: V; glow: V; gi?: V; strength?: { value: number } };
  const made: Partial<Record<LookName, Made>> = {};
  const looks: Record<LookName, () => Made> = {
    // Plain: four samples a pixel, as the WebGL island has. For a while island 3 smoothed its edges afterwards instead
    // (FXAA, ?aa=0), which is cheaper on the graphics card, but far trees and thin grass broke up into pixels: only
    // real samples hold a leaf smaller than a pixel. (?aa=0 smooths afterwards, ?aa=2 draws two samples)
    plain: () => { const samples = Number(params.get('aa') ?? AA), scenePass = pass(scene, camera, { samples }) as V; return finish(scenePass.getTextureNode('output') as V, !samples, scenePass.getTextureNode('depth') as V); },
    // Shaded: the plain way, with contact shade laid over it: the dark where a rock meets the sand, a trunk the
    // ground, a stone its neighbour, which neither the shadow map nor the sky's light gives. The scene is drawn as
    // before (the same samples a pixel) with its normals alongside; three's GTAO works the shade out from the
    // picture's depth at half size, three's denoise smooths it, and the picture is multiplied by it. This is what is
    // kept of the bounced light below, which failed here.
    shaded: () => {
      // (?shade=mask draws the normals alongside so the grass field can be left out of the shade, by the fourth
      // place of the normals carrying each material's `aoMapIntensity`, which grass.ts sets to 0. It was not needed once
      // the shade came from the depth's own shape, so by default there is no extra picture and the field is shaded
      // like everything else.)
      const samples = Number(params.get('aa') ?? AA), masked = params.get('shade') === 'mask', scenePass = pass(scene, camera, { samples }) as V;
      if (masked) scenePass.setMRT(mrt({ output, normal: vec4(packNormalToRGB(normalView), materialReference('aoMapIntensity', 'float')) }));
      const colour = scenePass.getTextureNode('output') as V, depth = scenePass.getTextureNode('depth') as V;
      // (the shade is worked out from the shape the depth itself has, not from the normals the materials paint: the
      // sand's rippled normals on its flat mesh came out as dark blocks a metre across)
      const shade = ao(depth, null as never, camera as THREE.PerspectiveCamera) as V;
      shade.resolutionScale = 0.5; shade.radius.value = 0.7; shade.samples.value = 12;
      const smoothed = denoise(shade.getTextureNode(), depth, null as never, camera as THREE.PerspectiveCamera) as V;
      const strength = uniform(0.75), takes: V = masked ? (scenePass.getTextureNode('normal') as V).a.mul(strength) : strength;
      const lit = vec4(colour.rgb.mul(mix(float(1), smoothed.r, takes)), 1);
      return { ...finish(lit, !samples, depth), gi: shade, strength };
    },
    // Bounced: the scene is drawn once a pixel with its colours, normals and motion alongside. Rays are then marched
    // through the picture's own depth for light bounced between surfaces and for shade in creases and under plants
    // (three's SSGI), and the result is steadied over several frames (three's TRAA), which is also what smooths its
    // edges: TRAA cannot be used with samples. The path and its settings are the no-assets WebGPU island's
    // (`src/main.js` there). SSGI's results are read with getAONode() and getGINode(), as that island found it must be.
    // NOT USED on this island, and reachable only by `?gi=bounced`, to show why (MISSING-V5.md): Foliage's leaf and
    // bark materials cannot be drawn in this pass at all (it needs each point's motion, two more values handed from
    // corner to pixel than WebGPU's sixteen leave them), so near trees vanish; and its shade turns the grass dark
    // and wiry.
    bounced: () => {
      const scenePass = pass(scene, camera, { samples: 0 }) as V;
      scenePass.setMRT(mrt({ output, diffuseColor, normal: packNormalToRGB(normalView), velocity }));
      const colour = scenePass.getTextureNode('output') as V, albedo = scenePass.getTextureNode('diffuseColor') as V, depth = scenePass.getTextureNode('depth') as V, motion = scenePass.getTextureNode('velocity') as V;
      const normal = sample((uv: V) => unpackRGBToNormal(scenePass.getTextureNode('normal').sample(uv)));
      const gi = ssgi(colour, depth, normal, camera as THREE.PerspectiveCamera) as V;
      gi.sliceCount.value = 2; gi.stepCount.value = 8; gi.radius.value = 9; gi.thickness.value = 0.6; gi.giIntensity.value = 5; gi.aoIntensity.value = 1.3;
      // (?gi=bounce or ?gi=shade takes only the one or the other, for seeing and timing each)
      const only = params.get('gi'), shade: V = only === 'bounce' ? float(1) : gi.getAONode().r, bounce: V = only === 'shade' ? vec3(0) : albedo.rgb.mul(gi.getGINode().rgb);
      const lit = vec4(colour.rgb.mul(shade).add(bounce), 1);
      return { ...finish(traa(lit, depth, motion, camera as THREE.PerspectiveCamera) as V, false), gi };
    },
  };
  const state = { name: 'plain' as LookName };
  const set = (name: LookName) => { const l = (made[name] ??= looks[name]()); state.name = name; pipeline.outputNode = l.node; pipeline.needsUpdate = true; return l; };
  set('plain');
  return { pipeline, get glow() { return made[state.name]!.glow; }, get gi() { return made[state.name]?.gi; }, get shade() { return made.shaded?.strength; }, get name() { return state.name; }, /** how strong the far blur is (1 as made, 0 none) */ blur, set, resize(_ratio: number) { /* (the pass takes the renderer's own size) */ }, render(_dt: number) { pipeline.render(); } };
}

/** High cloud on a dome behind everything: streaks and patches from the world's noise picture, lit warm on the
 * sun's side and cool away from it. */
export function createClouds(noise: THREE.Texture, toSun: THREE.Vector3, lit: THREE.Color, shade: THREE.Color) {
  const uTime = uniform(0), N = (uv: V): V => texture(noise, uv);
  const d = normalize(positionWorld.sub(cameraPosition)) as V;
  const p = d.xz.div(d.y.add(0.22)).mul(0.3).add(vec2(0.002, 0.0008).mul(uTime)) as V;
  const n = N(p.mul(0.23)).r.mul(0.55).add(N(p.mul(0.57).add(0.3)).g.mul(0.3)).add(N(p.mul(1.4).add(0.7)).b.mul(0.15));
  const cover = smoothstep(0.46, 0.68, n), thick = smoothstep(0.52, 0.86, n), toward = pow(max(dot(d, vec3(toSun.x, toSun.y, toSun.z)), 0), 3);
  // (read as uniforms: so the cloud's colours can be changed in place)
  const L = uniform(lit) as V, S = uniform(shade) as V;
  const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false });
  material.colorNode = mix(mix(L, L.mul(2.1), toward), S, thick.mul(0.75));
  material.opacityNode = cover.mul(smoothstep(0, 0.16, d.y)).mul(0.85);
  // (a dome far out, carried with the eye: always behind the land, in front of the sky)
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), material);
  mesh.name = 'clouds'; mesh.frustumCulled = false; mesh.renderOrder = -0.5;
  mesh.onBeforeRender = (_r, _s, cam) => { mesh.position.copy((cam as THREE.Camera).position); mesh.updateMatrixWorld(); };
  return { mesh, update(time: number) { uTime.value = time; } };
}
