// The land mirrored in the sea and in the wet sand.
//
// The sea and the wet sand already mirror the sky: both are glossy materials lit by the scene's environment, which is
// the sky. But the sky is all they mirror: the wooded mount stood over water that showed plain sky where its own
// reflection should lie. Here the mirror's ray is followed from the water over the island's height picture (the one
// the traced sun shadow uses: trace.ts), and where it strikes land or a tree's crown the mirror's own sky is
// turned off and that land put in: its colour from the island's own ground pictures, lit or in traced
// shadow, hazed by how far it is. And where the land is in the mirror, or the water lies in a hill's traced shadow,
// the sun's glitter is taken off.
//
// The ray's march (`landTrace`: steps each 24% longer than the last, out to about 540 m) and the idea of colouring
// the strike from the map are the no-assets WebGPU island's (`src/world.js`, `src/water.js` there). Added here: four
// halvings after the strike, so the mirrored skyline is not stepped. It is not hardware ray tracing, and it mirrors
// the land's shape and the crowns, not single trunks, rocks or cliffs.
//
// Terrain's sea material is not changed or asked anything: the term is added to its `emissiveNode` from here, with the
// water's slope taken from what the tool's own function hands its material (as sea.ts does). See MISSING-V5.md.
import * as THREE from 'three/webgpu';
import { EnvironmentBRDF, Fn, If, Loop, cameraFar, cameraNear, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dot, exp, float, max, min, mix, normalize, perspectiveDepthToViewZ, positionView, positionWorld, reference, reflect, smoothstep, step, texture, uniform, vec2, vec3, vec4, viewportDepthTexture, viewportSharedTexture } from 'three/tsl';
import type { Trace } from './trace';
import { TINTS, type Ground } from './ground';
import type { Light } from './light';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;

export interface Mirror { on: { value: number }; /** How many materials took it. */ joined: number }

export function createMirror(scene: THREE.Scene, terrain: THREE.Object3D, ground: Ground & { nodes?: { gloss: V } }, trace: Trace, light: Light, extent: number, sea: number): Mirror {
  const uOn = uniform(1), C = (c: THREE.Color): V => vec3(c.r, c.g, c.b);
  /** How far along a ray the land or its canopy is struck, metres (0: it flies clear). */
  const landTrace = Fn(([from, dir]: [V, V]) => {
    const hit = float(0).toVar(), t = float(2.5).toVar(), clear = float(0).toVar();
    Loop(26, () => {
      If(hit.equal(0), () => {
        const q = from.add(dir.mul(t));
        If(q.y.lessThan(trace.read(q.xz).b), () => { hit.assign(t); }).Else(() => { clear.assign(t); });
        t.mulAssign(1.24);
      });
    });
    // (the strike lies between the last clear step and this one: halved four times, or the skyline in the water is stepped)
    If(hit.greaterThan(0), () => {
      Loop(4, () => {
        const mid = clear.add(hit).mul(0.5), q = from.add(dir.mul(mid));
        If(q.y.lessThan(trace.read(q.xz).b), () => { hit.assign(mid); }).Else(() => { clear.assign(mid); });
      });
    });
    return hit;
  });
  // What is really there, where the picture has it. The march over the height picture knows the land's shape and
  // the crowns, and makes its colours up: it cannot show a tree, a rock, a cliff's columns or the colour the land
  // really is (the owner saw a plain orange shape in the wet sand where a dune with trees on it stood behind). So the
  // mirror's ray is first followed through the picture itself: each step is placed on the screen and compared with
  // how deep the picture is there, and where the ray goes behind something the picture's own colour at that spot is
  // what the mirror shows. That is the real land, lit, shaded and hazed as it is drawn. It only knows what is on the
  // screen: for what is off it, or hidden, the height picture's answer is still used.
  const screenTrace = Fn(([from, dir]: [V, V]) => {
    const out = vec3(0).toVar(), t = float(0.5).toVar(), clear = float(0).toVar(), hit = float(0).toVar();
    const onScreen = (q: V): V => { const c = (cameraProjectionMatrix as V).mul(vec4(q, 1)); return vec2(c.x.div(c.w).mul(0.5).add(0.5), c.y.div(c.w).mul(-0.5).add(0.5)); };
    // (behind what is drawn there, but not so far behind that the ray has merely passed at the back of it)
    const inside = (q: V, thick: V): V => {
      const uv = onScreen(q), gap = (perspectiveDepthToViewZ(viewportDepthTexture(uv) as V, cameraNear, cameraFar) as V).sub(q.z);
      return uv.x.greaterThan(0).and(uv.x.lessThan(1)).and(uv.y.greaterThan(0)).and(uv.y.lessThan(1)).and(q.z.lessThan(0)).and(gap.greaterThan(0.04)).and(gap.lessThan(thick));
    };
    Loop(24, () => {
      If(hit.equal(0), () => {
        If(inside(from.add(dir.mul(t)), max(float(1.5), t.mul(0.6))), () => { hit.assign(t); }).Else(() => { clear.assign(t); });
        t.mulAssign(1.25);
      });
    });
    If(hit.greaterThan(0), () => {
      Loop(4, () => { const mid = clear.add(hit).mul(0.5); If(inside(from.add(dir.mul(mid)), max(float(1.5), mid.mul(0.6))), () => { hit.assign(mid); }).Else(() => { clear.assign(mid); }); });
      const uv = onScreen(from.add(dir.mul(hit)));
      // (fading out toward the screen's edges, where what would be mirrored next is not in the picture)
      const edge = smoothstep(0, 0.06, min(min(uv.x, float(1).sub(uv.x)), min(uv.y, float(1).sub(uv.y))));
      out.assign(vec3(uv, edge));
    });
    return out;
  });
  // (uniforms: so the light can be changed in place)
  const sun = uniform(light.tones.sun) as V, sky = uniform(light.tones.sky) as V;
  const gold = C(new THREE.Color('#b07c22')), dark = C(new THREE.Color('#2c3a1e'));
  const hazeColour = reference('color', 'color', light.haze) as V, hazeDensity = reference('density', 'float', light.haze) as V;
  /** The land's light in a mirror at `P`, to add to it, and how much of the mirror the land fills (where the mirror's own sky and sun are to be turned off). */
  const landIn = (P: V, N: V, rough: V): { add: V; filled: V; share: V; pictured: V; real: V } => {
    const toEye = normalize(cameraPosition.sub(P)) as V, R = reflect(toEye.negate(), N) as V, up = normalize(vec3(R.x, R.y.abs().add(0.02), R.z)) as V;
    const struck = landTrace(P.add(vec3(0, 0.2, 0)), up).toVar() as V, at = P.add(up.mul(struck)) as V;
    const uv = at.xz.div(extent).add(0.5), s1 = (texture(ground.uniforms.uSplat1.value, uv) as V).level(0), s2 = (texture(ground.uniforms.uSplat2.value, uv) as V).level(0), h = trace.read(at.xz);
    // (the ground there, by zone, as the grass field has it; sand and rock dark; and a crown where one stands, mostly gold)
    let land: V = mix(mix(C(TINTS.plains), C(TINTS.hill), s2.g), C(TINTS.orchard), s2.b);
    land = mix(land, C(TINTS.litter), s1.b.mul(0.7));
    land = mix(mix(land, C(TINTS.sand), s2.r), C(TINTS.rock), s1.r);
    // (a wall of land, where the height changes fast along the ray: bare rock. Crag's cliffs are not in the picture,
    // but they stand against just such walls, and without this a cliff's foot mirrored the gold of the land behind it)
    const way = normalize(vec3(up.x, 0, up.z).add(vec3(0.0001, 0, 0))).xz as V, wall = smoothstep(0.7, 1.4, trace.read(at.xz.add(way.mul(2.5))).a.sub(trace.read(at.xz.sub(way.mul(2.5))).a).abs().div(5));
    land = mix(land, C(TINTS.rock).mul(0.6), wall);
    const patch = (texture(ground.uniforms.uNoise.value, at.xz.div(90)) as V).level(0), crown = smoothstep(1.5, 4, h.b.sub(h.a)).mul(float(1).sub(wall)) as V;
    land = mix(land, mix(gold, dark, smoothstep(0.55, 0.7, patch.g)).mul(patch.r.mul(0.5).add(0.75)), crown);
    // (lit by the sun where the traced shadow lets it, and by the sky; a crown more than the ground, since low sun
    // comes through leaves as well as off them. Then the haze between there and the eye)
    const lit = trace.reaches(at.add(vec3(0, 1.5, 0)), true);
    let seen: V = land.mul(sun.mul(lit).mul(mix(0.22, 0.42, crown)).add(sky.mul(0.3)));
    const through = hazeDensity.mul(struck.add(cameraPosition.sub(P).length()));
    seen = mix(seen, hazeColour, float(1).sub(exp(through.mul(through).negate())));
    // (how much of what the mirror faces it sends to the eye: three's own figure for a glossy surface)
    const share = EnvironmentBRDF({ dotNV: max(dot(N, toEye), 0), specularColor: vec3(0.04), specularF90: float(1), roughness: rough } as never) as V;
    const Nv = normalize((cameraViewMatrix as V).mul(vec4(N, 0)).xyz) as V, found = screenTrace(positionView, reflect(normalize(positionView), Nv)).toVar() as V;
    const pictured = (viewportSharedTexture(found.xy, float(0)) as V).rgb;
    // (the height picture's made-up land only stands in away from the eye, where its shape is what reads; near the eye
    // a mirror shows what the picture really has or nothing)
    const guessed = smoothstep(0, 0.5, struck).mul(smoothstep(25, 60, cameraPosition.sub(P).length())) as V;
    const filled = max(guessed, found.z).mul(uOn) as V;
    return { add: mix(seen, pictured, found.z).mul(share).mul(filled), filled, share, pictured, real: found.z.mul(uOn) as V };
  };
  let joined = 0;
  // ---- the sea ----
  terrain.traverse((o) => {
    if (!/^sea/.test(o.name)) return;
    const mesh = o as THREE.Mesh, m = mesh.material as (THREE.MeshPhysicalNodeMaterial & { userData: { islandWater?: V; mirrored?: boolean } }) | undefined, water = m?.userData.islandWater;
    if (!m || !water || m.userData.mirrored) return;
    m.userData.mirrored = true;
    const P = positionWorld as V, N = normalize(vec3(water.element(1).x.negate(), 1, water.element(1).y.negate())) as V;
    // (only from above the water: under it the surface is a window, not this mirror)
    const { add, filled } = landIn(P, N, m.roughnessNode ?? float(0.16));
    const above = step(sea, cameraPosition.y);
    // Where land fills the mirror, the water's own mirror (the sky, and the sun's glitter) is turned off and the land's
    // light put in. It was done at first by taking the sky back out of the light: but the sky is several times
    // brighter than the land, so any error in guessing what three had put in left a strong colour behind, and the
    // mirrored island came out as red-orange cliffs.
    m.specularIntensityNode = ((m.specularIntensityNode as V) ?? float(1)).mul(float(1).sub(filled.mul(above)));
    m.emissiveNode = ((m.emissiveNode as V) ?? vec3(0)).add(add.mul(above));
    // The sun's glitter is the sun's own light on the water, so it goes where the water is in a hill's traced shadow
    // and where land fills the mirror. (The sea takes no shadow otherwise, as before: with this switched off it is 1.)
    mesh.receiveShadow = true;
    const lit = trace.reaches(P.add(vec3(0, 0.3, 0)));
    m.receivedShadowNode = ((shadow: V) => mix(float(1), (shadow as V).mul(0).add(lit.mul(float(1).sub(filled))), uOn)) as never;
    m.needsUpdate = true; joined++;
  });
  if (!joined) console.warn('The sea material has changed: the land is not mirrored in the sea');
  // ---- the lake and the streams (the island's own water: water.ts) ----
  scene.traverse((o) => {
    if (o.name !== 'fresh-water') return;
    const m = (o as THREE.Mesh).material as (THREE.MeshPhysicalNodeMaterial & { userData: { tip?: V; mirrored?: boolean } }) | undefined, tip = m?.userData.tip;
    if (!m || !tip || m.userData.mirrored) return;
    m.userData.mirrored = true;
    const P = positionWorld as V, { add, filled } = landIn(P, normalize(vec3(tip.x, 1, tip.y)), float(m.roughness));
    m.specularIntensityNode = ((m.specularIntensityNode as V) ?? float(1)).mul(float(1).sub(filled));
    m.emissiveNode = ((m.emissiveNode as V) ?? vec3(0)).add(add);
    // (this water takes the shadow map's shadow already; the traced one and the land in the mirror take the glitter off as on the sea)
    const lit = trace.reaches(P.add(vec3(0, 0.3, 0))), before = m.receivedShadowNode as unknown as ((shadow: V) => V) | null;
    m.receivedShadowNode = ((shadow: V) => { const s = (shadow as V).mul(mix(float(1), lit.mul(float(1).sub(filled)), uOn)); return before ? before(s) : s; }) as never;
    m.needsUpdate = true; joined++;
  });
  // ---- the wet sand ----
  // A film over the wet band at the waterline, drawn after the solid things so that it can read the picture: where
  // the mirror's ray finds something, the film shows it, as strongly as wet sand at that angle mirrors anything.
  // (The sand's own material is not touched: it still mirrors the sky and the sun where nothing stands behind.)
  if (ground.nodes?.gloss) {
    const from = ground.mesh.geometry, at = from.getAttribute('position'), index = from.getIndex()!, keep: number[] = [];
    const wet = (v: number) => { const y = at.getY(v); return y > sea - 0.5 && y < sea + 1.1; };
    for (let k = 0; k < index.count; k += 3) { const a = index.getX(k), b = index.getX(k + 1), c = index.getX(k + 2); if (wet(a) || wet(b) || wet(c)) keep.push(a, b, c); }
    const band = new THREE.BufferGeometry();
    band.setAttribute('position', at); band.setAttribute('normal', from.getAttribute('normal')); band.setIndex(keep);
    const film = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const shown = Fn(() => {
      const out = vec4(0).toVar(), gloss = ground.nodes!.gloss as V;
      // (only what the picture really has: the sand never shows the made-up land)
      If(gloss.greaterThan(0.02), () => { const { share, pictured, real } = landIn(positionWorld as V, vec3(0, 1, 0), float(0.16)); /* (`share` is three numbers, all alike here, the mirror's colour being grey; one of them is the film's opacity. Handed over whole, three complained that the four places were overfilled and took the first itself.) */ out.assign(vec4(pictured, share.x.mul(real).mul(gloss))); });
      return out;
    })() as V;
    film.colorNode = shown.rgb; film.opacityNode = shown.a;
    const mesh = new THREE.Mesh(band, film);
    mesh.name = 'wet-sand-mirror'; mesh.renderOrder = 1; mesh.frustumCulled = false;
    scene.add(mesh); joined++;
  }
  return { on: uOn, joined };
}
