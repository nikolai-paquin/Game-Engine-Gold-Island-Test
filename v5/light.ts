// The light: the Terrain tool's own sky and daylight model (its createSky and daylight), set up as its stage sets
// them up, but in a scene measured in metres with a walker's camera. A low golden sun in hazy air.
import { settings } from './settings';
import * as THREE from 'three/webgpu';
import { densityFogFactor, fog, reference } from 'three/tsl';
import { brightness, createSky, daylight, type Rgb } from '@terrain/webgpu';
import { SHADOW_REACH } from './ground';

const UNIT = 1 / 30; // what a kilolux is in the renderer's units (the tool's stage's own figure)
const EXPOSURE = 0.9, METER = 116, DIM = 0.8;
const BOUNCE: Rgb = [0.2, 0.16, 0.09]; // the light gold ground sends back up

export interface Light {
  sun: THREE.DirectionalLight;
  /** Where the sun stands: degrees round from north, and up. */
  azimuth: number; elevation: number;
  falling: { sun: Rgb; sky: Rgb };
  toSun: THREE.Vector3;
  /** The colours of cloud in this light: its sunlit side and its shaded one. */
  cloud: { lit: THREE.Color; shade: THREE.Color };
  /** Keeps the sun's shadow round a place. */
  follow(at: THREE.Vector3): void;
  /** The sun's light and the sky's on the ground, as colours (shaders read them as uniforms, so the light can be changed in one place). */
  tones: { sun: THREE.Color; sky: THREE.Color };
  /** The haze the materials read: kept the same as the scene's own (see createLight). */
  haze: { color: THREE.Color; density: number };
}

export function createLight(renderer: THREE.WebGPURenderer, scene: THREE.Scene, look = { elevation: 14, azimuth: 236, turbidity: 3.2, haze: 0.0019, exposure: 0.92 }): Light {
  const sky = createSky();
  // (the sky is a node now, not a mesh: it is the scene's background)
  scene.backgroundNode = sky.seen;
  const day = daylight({ elevation: look.elevation, azimuth: look.azimuth, turbidity: look.turbidity, cloud: 0 });
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.color.setRGB(day.sun[0] * UNIT, day.sun[1] * UNIT, day.sun[2] * UNIT);
  const toSun = new THREE.Vector3(...day.toSun);
  scene.add(sun, sun.target);
  const up = Math.sin(THREE.MathUtils.degToRad(day.elevation)), turned = Math.cos(THREE.MathUtils.degToRad((90 - day.elevation) / 2));
  const exposure = look.exposure * EXPOSURE * Math.pow(METER / (brightness(day.sky) + brightness(day.sun) * turned), DIM);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  sky.set({ day, scale: UNIT, floor: day.horizon.map((v) => v * UNIT * 0.5) as Rgb, bounce: BOUNCE.map((v, k) => ((v * (day.sky[k] + day.sun[k] * up)) / Math.PI) * UNIT) as Rgb });
  // (the haze takes the horizon's colour, warmed toward the sun's: golden air)
  const haze = new THREE.FogExp2(0xffffff, look.haze);
  haze.color.setRGB((day.horizon[0] * 0.5 + day.sun[0] * 0.2) * UNIT, (day.horizon[1] * 0.44 + day.sun[1] * 0.15) * UNIT, (day.horizon[2] * 0.3 + day.sun[2] * 0.06) * UNIT);
  scene.fog = haze;
  // The haze as a node of the scene's own. Foliage's WebGPU materials only take a scene's haze when they write their
  // own tone curve (which this island tells them not to: main.ts) or when the scene has a `fogNode`; with neither, as
  // on island 3, no plant was hazed at all, and the far woods on the mount stood out dark and sharp against a hazed
  // shore. The node reads `now`, which main.ts keeps the same as whichever haze the scene has (air, or water when dived).
  const now = { color: haze.color.clone(), density: haze.density };
  (scene as THREE.Scene & { fogNode: unknown }).fogNode = fog(reference('color', 'color', now), densityFogFactor(reference('density', 'float', now)));
  // The sky lights the shade: its lamp drawn once into the scene's environment.
  const skyScene = new THREE.Scene();
  skyScene.add(sky.lamp);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(skyScene, 0, 0.1, 100, { size: 128 }).texture;
  pmrem.dispose();

  // The sun's shadow map, kept round the walker.
  sun.castShadow = true;
  // (shade under trees is lit by the sky and by light through and off the leaves: not black)
  sun.shadow.intensity = 0.62;
  scene.environmentIntensity = 1.35;
  // (settings.ts: a coarser map on a weaker machine)
  const MAP = settings.shadows === 'least' ? 1024 : settings.shadows === 'coarse' ? 2048 : 4096;
  sun.shadow.mapSize.set(MAP, MAP);
  const reach = SHADOW_REACH, cam = sun.shadow.camera;
  cam.left = -reach; cam.right = reach; cam.top = reach; cam.bottom = -reach; /* (the sun stands 350 m off: only what is within 110 m of the walker along its line can shadow what they see, and a shorter box halves what is drawn into the shadow map) */ cam.near = 240; cam.far = 460;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.2;
  const follow = (at: THREE.Vector3) => {
    // (moved in whole texels of the map, so that shadows' edges do not swim as the walker moves)
    const step = (reach * 2) / MAP * 8;
    const x = Math.round(at.x / step) * step, z = Math.round(at.z / step) * step, y = Math.round(at.y / step) * step;
    sun.target.position.set(x, y, z);
    sun.position.set(x, y, z).addScaledVector(toSun, 350);
    sun.target.updateMatrixWorld();
  };
  follow(new THREE.Vector3());
  const tones = { sun: sun.color.clone(), sky: new THREE.Color().setRGB(day.sky[0] * UNIT, day.sky[1] * UNIT, day.sky[2] * UNIT) };
  return { haze: now, tones, sun, azimuth: look.azimuth, elevation: look.elevation, falling: { sun: day.sun.map((v) => v * UNIT) as Rgb, sky: day.sky.map((v) => v * UNIT) as Rgb }, toSun, follow, cloud: { lit: new THREE.Color().setRGB((day.horizon[0] * 0.6 + day.sun[0] * 0.3) * UNIT, (day.horizon[1] * 0.55 + day.sun[1] * 0.24) * UNIT, (day.horizon[2] * 0.5 + day.sun[2] * 0.16) * UNIT), shade: new THREE.Color().setRGB(day.zenith[0] ? day.horizon[0] * 0.34 * UNIT : 0.3, day.horizon[1] * 0.33 * UNIT, day.horizon[2] * 0.42 * UNIT) } };
}
