// Under the sea. None of the tools draws water from below (the Terrain tool's sea is a surface seen from above), so
// this is built here: when the eye goes under, the air's haze gives way to thick blue-green water, the sky and the
// sea's top are put away, and in their place are the water's own depth all round and the surface seen from beneath,
// bright overhead where the sky shows through and dark beyond, rippling. The page is tinted over the top of it.
import * as THREE from 'three/webgpu';
import { cameraPosition, dot, exp, length, max, mix, positionWorld, positionWorldDirection, pow, sin, smoothstep, uniform, vec2, vec3 } from 'three/tsl';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type V = any;

export function createUnderwater(scene: THREE.Scene, camera: THREE.Camera, sea: number, above: THREE.Object3D[], strength = 1.6, levelAt?: (x: number, z: number) => number) {
  const air = scene.fog as THREE.FogExp2, lum = air.color.r * 0.3 + air.color.g * 0.5 + air.color.b * 0.2;
  // (the water's colour, as bright as the day's own haze is)
  const water = new THREE.Color().setRGB(0.045 * lum, 0.3 * lum, 0.52 * lum), thick = 0.03;
  const deep = new THREE.FogExp2(0, thick); deep.color.copy(water);

  const uTime = uniform(0), uThick = uniform(thick), W = vec3(water.r, water.g, water.b) as V, skyC = new THREE.Color().setRGB(1.5 * lum, 2.2 * lum, 2.1 * lum), SKY = vec3(skyC.r, skyC.g, skyC.b) as V;
  // (the water's colour by how far up or down one looks: level and below is the fog's own colour, so the bed fades into it)
  const depthOf = (y: V): V => W.mul(y.greaterThan(0).select(mix(1, 1.3, smoothstep(0, 0.9, y)), mix(0.75, 1, smoothstep(-0.9, -0.1, y))));
  // The water all round: a little lighter looking up, darker looking straight down. (On WebGPU the sky is the scene's
  // background node, so the water all round is one too, put in its place while the eye is under.)
  const round = depthOf((positionWorldDirection as V).y);

  // The surface from beneath.
  const wave = (p: V, t: V): V => {
    // (ripples running many ways at once, none of them square to another)
    const one = (a: number, dx: number, dz: number, k: number, w: number): V => sin(dot(p, vec2(dx, dz)).mul(k).add(t.mul(w))).mul(a);
    return one(0.5, 0.81, 0.37, 1.1, 1.2).add(one(0.42, -0.43, 0.9, 1.9, -1.5)).add(one(0.34, 0.96, -0.28, 3.1, 2.1)).add(one(0.26, 0.22, 0.97, 5.3, -2.7)).add(one(0.18, -0.74, -0.67, 8.9, 3.3)).add(one(0.12, 0.59, -0.81, 14.7, -4.2));
  };
  const at = positionWorld as V, to = at.sub(cameraPosition), far = length(to), dir = to.div(far);
  // (the ripples tip the surface, which moves the edge of the window the sky shows through, and glints)
  const p = at.xz, e = 0.06, h0 = wave(p, uTime);
  const tip = vec2(wave(p.add(vec2(e, 0)), uTime).sub(h0), wave(p.add(vec2(0, e)), uTime).sub(h0)).div(e).mul(0.035) as V;
  const up = dir.y.add(dot(tip, dir.xz).mul(0.9)), windowed = smoothstep(0.6, 0.8, up);
  const seen = mix(W.mul(0.7), SKY, windowed).add(SKY.mul(0.6).mul(pow(max(0, tip.x.mul(0.8).add(tip.y.mul(0.6))), 2)).mul(windowed));
  // (far off it is lost in the water, whose colour is the one drawn all round: no edge shows where the sheet ends)
  const topLook = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
  topLook.colorNode = mix(depthOf(dir.y), seen, exp(uThick.mul(-0.55).mul(far)));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), topLook);
  top.rotation.x = Math.PI / 2; top.position.y = sea - 0.03; top.frustumCulled = false;
  // (the water scatters the day's light about: the bed is lit from all round, blue-green)
  const glow = new THREE.AmbientLight(new THREE.Color(0.35, 0.8, 1.0), 0); scene.add(glow);
  const group = new THREE.Group(); group.name = 'underwater'; group.add(top); group.visible = false;
  let sky: unknown = null;
  scene.add(group);

  const tint = document.createElement('div');
  tint.style.cssText = 'position:fixed;inset:0;pointer-events:none;mix-blend-mode:multiply;opacity:0;transition:opacity .25s;background:radial-gradient(ellipse at 50% 35%,#d6f1ee 0%,#9ccdd2 60%,#5f9fb0 100%)';
  document.getElementById('stage')!.after(tint);

  const eye = new THREE.Vector3();
  let under = false;
  // (under water the sky's light and the sun reach rock and weed only weakly: without this they glare against the bed)
  const suns: THREE.DirectionalLight[] = []; scene.traverse((o) => { if ((o as THREE.DirectionalLight).isDirectionalLight) suns.push(o as THREE.DirectionalLight); });
  const day = { sky: scene.environmentIntensity, sun: suns.map((l) => l.intensity) };
  return {
    get under() { return under; },
    update(time: number) {
      camera.getWorldPosition(eye);
      // (the water the eye is in: the sea, or the lake, whose surface is at its own level)
      const level = levelAt ? levelAt(eye.x, eye.z) : sea, now = eye.y < level - 0.04;
      top.position.y = level - 0.03;
      if (now !== under) {
        under = now;
        scene.fog = under ? deep : air;
        group.visible = under;
        // (the sky's place is taken by the water all round, and given back on surfacing)
        if (under) { sky = scene.backgroundNode; scene.backgroundNode = round; } else scene.backgroundNode = sky as never;
        for (const o of above) o.visible = !under;
        tint.style.opacity = under ? '1' : '0';
        scene.environmentIntensity = under ? day.sky * 0.22 : day.sky; suns.forEach((l, i) => { l.intensity = under ? day.sun[i] * 0.7 : day.sun[i]; });
      }
      // (a lake's water is clearer than the sea's and lies in a bowl of dark ground with little sky over it: it is
      // given more of the scattered light, and thinner water, or its bed is black)
      const fresh = Math.abs(level - sea) > 0.5;
      glow.intensity = under ? strength * (fresh ? 3.2 : 1) : 0; deep.density = thick * (fresh ? 0.6 : 1); uThick.value = deep.density;
      if (!under) return;
      uTime.value = time;
      top.position.x = eye.x; top.position.z = eye.z;
    },
  };
}
