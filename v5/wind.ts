// The island's wind: one breeze that everything moving reads (the trees, the grass, the sand blowing on the beaches).
// It is not steady. It ebbs and flows over a few minutes, swells and drops away over half a minute or so within
// that, gusts come through within a swell every few seconds, and it is never quite still; each visit's is its own. The tools sway their plants at a strength they are
// given, but none says how a wind rises and falls (see MISSING.md).
import * as THREE from 'three/webgpu';

const seed = Math.random() * 1000;
const hash = (n: number) => { const s = Math.sin(n * 127.1 + seed) * 43758.5453; return s - Math.floor(s); };
/** A value that wanders smoothly between 0 and 1 as x goes on. */
const wander = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u; };
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const wind = {
  /** How hard it blows now, 0 (still) to 1 (the hardest this breeze gets). */
  strength: 0.25,
  /** 0 to 1: how much of a gust this is, for what only shows in one (sand lifting off the beach). */
  gust: 0,
  /** How far the air has gone, metres: what is carried by it moves by this, so it never jumps when the wind changes. */
  travel: 0,
  /** The way it blows, over the ground (x, z): from the sea in the west, across the island. */
  direction: new THREE.Vector2(0.9, 0.42).normalize(),
  time: 0,
  /** For checks: when set, the wind is held at this strength. */
  hold: undefined as number | undefined,
};

export function advanceWind(dt: number) {
  const t = (wind.time += dt);
  const swell = step(0.25, 0.75, wander(t / 17)), gusts = wander(t / 5.3 + 40), flutter = wander(t / 1.2 + 90);
  // (and under all of that it ebbs and flows: a minute or two when the swells are faint, then a while when they
  // come at their full strength, one passing slowly into the other)
  const flow = 0.4 + 0.7 * step(0.2, 0.8, wander(t / 80 + 200));
  const free = Math.min(1, Math.max(0, 0.1 + 0.9 * flow * swell * (0.3 + 0.7 * gusts) + 0.1 * (flutter - 0.5)));
  const aim = wind.hold ?? free;
  // (air has weight: it comes up quicker than it dies away)
  wind.strength += (aim - wind.strength) * Math.min(1, dt * (aim > wind.strength ? 1.6 : 0.8));
  wind.gust = step(0.4, 0.8, wind.strength);
  wind.travel += dt * (1.2 + 7.5 * wind.strength);
}
