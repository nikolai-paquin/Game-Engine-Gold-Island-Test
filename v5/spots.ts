// Six fixed views, for comparing this island with islands 2 and 3 picture against picture.
// `?spot=beach` (or forest, cliffs, air, lake, orchard) opens on one; `game.spot('lake')` jumps to one.
// Five are a walker's view, so islands 2 and 3 reach the same place by `?x=&z=&yaw=`; the sixth is from the air,
// which those two only reach with a free camera from the console (see MISSING-V5.md).
import type * as THREE from 'three/webgpu';

export interface Spot { x: number; z: number; yaw: number; /** From the air: the eye's height and what it looks at. */ air?: { y: number; at: [number, number, number] } }
export const SPOTS: Record<string, Spot> = {
  beach: { x: -60, z: 20, yaw: 2.2 }, // the black sand, toward the low sun over the wooded mount
  forest: { x: 200, z: 100, yaw: 2.2 },
  cliffs: { x: 110, z: -275, yaw: 3.3 }, // from the sea, the north coast's wall
  air: { x: -140, z: -150, yaw: 0, air: { y: 90, at: [110, 10, 60] } },
  lake: { x: 100, z: -55, yaw: 2.2 }, // across the lake toward the sun,
  orchard: { x: 150, z: -150, yaw: 2.2 },
  // (two close looks, for what the six do not show: the shallows and foam at the beach's edge, and the boulders' skin)
  shore: { x: -107, z: 60, yaw: 0, air: { y: 22.2, at: [-128, 20, 78.5] } },
  rock: { x: -68, z: 25, yaw: 0, air: { y: 24, at: [-76, 22.4, 31] } },
};
/** The eye's height over the ground (or the sea) at a spot: the same in every island's capture. */
export const EYE = 1.7;

type Game = { freeCam: boolean; camera: THREE.PerspectiveCamera; player: { place(x: number, z: number, yaw?: number): void; pitch: number }; world: { groundAt(x: number, z: number): number; sea: number } };
export function goTo(game: Game, name: string) {
  const s = SPOTS[name]; if (!s) return false;
  game.player.place(s.x, s.z, s.yaw); game.player.pitch = 0;
  const c = game.camera;
  // (a free camera: the walker stands at the spot, so the shadow map and the rings of plants are laid round it)
  game.freeCam = true;
  if (s.air) { c.position.set(s.x, s.air.y, s.z); c.lookAt(...s.air.at); }
  else { const y = Math.max(game.world.groundAt(s.x, s.z), game.world.sea) + EYE; c.position.set(s.x, y, s.z); c.lookAt(s.x - Math.sin(s.yaw) * 10, y, s.z - Math.cos(s.yaw) * 10); }
  c.updateMatrixWorld();
  return true;
}
