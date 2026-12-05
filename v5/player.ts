// The walker: first and third person. None of the tools has one (the Terrain tool's walk view climbs cliffs and
// walks on water), so this is built here: gravity, a jump, a limit on how steep a slope can be climbed, swimming,
// round obstacles to walk about (trees and rocks), and a plain figure to see in third person.
import * as THREE from 'three/webgpu';

export interface World {
  /** The ground's height at a place, metres. */
  groundAt(x: number, z: number): number;
  sea: number;
  /** The level of the water at a place, where it is not the sea's (the lake). */
  waterAt?: (x: number, z: number) => number;
  /** Half the width of the land a walker is kept to. */
  edge: number;
  /** Pushes a place out of whatever stands there. */
  clear?(x: number, z: number, radius: number): [number, number];
}

const WALK = 4.5, RUN = 8.5, SWIM = 2.6, DIVE = 3.2, JUMP = 5.2, GRAVITY = 16, EYE = 1.68, STEEP = 1.15; // (STEEP: the rise over the run that stops a walker, about 49 degrees)

export class Player {
  readonly position = new THREE.Vector3();
  readonly figure = new THREE.Group();
  yaw = 0; pitch = -0.05;
  third = false;
  swimming = false;
  /** Under the water, swimming wherever the walker looks. */
  dived = false;
  speed = 0;
  private vy = 0; private grounded = true; private stride = 0;
  /** How long the walker has been pushing against something without moving, seconds; and where they started. */
  private held0 = 0; private home: [number, number, number] | null = null;
  private readonly held = new Set<string>();
  private readonly limbs: THREE.Object3D[] = [];
  private boom = 4.2;
  private eye = EYE; private sink = 0; private toggle = false;

  constructor(private readonly world: World, private readonly camera: THREE.PerspectiveCamera, private readonly canvas: HTMLCanvasElement) {
    this.buildFigure();
    const key = (ev: KeyboardEvent) => {
      const k = ev.key.toLowerCase();
      if (ev.type === 'keyup') { this.held.delete(k); return; }
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (k === 'v' && !ev.repeat) this.third = !this.third;
      if (k === 'c' && !ev.repeat) this.toggle = true;
      if (['w', 'a', 's', 'd', ' ', 'r', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { this.held.add(k); ev.preventDefault(); }
    };
    addEventListener('keydown', key); addEventListener('keyup', key); addEventListener('blur', () => this.held.clear());
    let dragging = false;
    canvas.addEventListener('pointerdown', () => { dragging = true; if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
    addEventListener('pointerup', () => { dragging = false; });
    addEventListener('pointermove', (ev) => {
      if (document.pointerLockElement !== canvas && !dragging) return;
      this.yaw -= ev.movementX * 0.0023; this.pitch = Math.min(1.35, Math.max(-1.35, this.pitch - ev.movementY * 0.0023));
    });
    canvas.addEventListener('wheel', (ev) => { this.boom = Math.min(12, Math.max(2, this.boom * Math.exp(ev.deltaY * 0.001))); }, { passive: true });
  }

  /** Puts the walker down at a place. */
  place(x: number, z: number, yaw = this.yaw) { this.position.set(x, Math.max(this.world.groundAt(x, z), (this.world.waterAt ? this.world.waterAt(x, z) : this.world.sea) - 1.2), z); this.yaw = yaw; this.vy = 0; }

  /** Lets code hold a key down (for checks run from outside). */
  hold(key: string, down: boolean) { if (down) this.held.add(key); else this.held.delete(key); }

  update(dt: number) {
    const w = this.world, p = this.position, has = (...k: string[]) => k.some((x) => this.held.has(x));
    const ahead = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0), aside = (has('d') ? 1 : 0) - (has('a') ? 1 : 0);
    this.yaw -= ((has('arrowright') ? 1 : 0) - (has('arrowleft') ? 1 : 0)) * 1.6 * dt;
    // (the water here: the sea, or the lake where the walker is in it)
    const sea = w.waterAt ? w.waterAt(p.x, p.z) : w.sea;
    const ground = w.groundAt(p.x, p.z), float = sea - 1.25;
    this.swimming = this.dived || (ground < float && p.y <= float + 0.3);
    // C dives where the water is deep enough to go under, and surfaces again. A diver who comes into the shallows surfaces.
    if (this.toggle) { this.toggle = false; if (this.dived) this.dived = false; else if (this.swimming && ground < sea - 2.6) { this.dived = true; this.sink = 0.9; } }
    if (this.dived && ground > sea - 1.7) this.dived = false;
    const level = this.dived ? Math.cos(this.pitch) : 1;
    const pace = this.dived ? (has('shift') ? DIVE * 1.5 : DIVE) : this.swimming ? SWIM : has('shift') ? RUN : WALK;
    let moved = 0;
    if (ahead || aside) {
      const len = Math.hypot(ahead, aside), fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const dx = ((fx * ahead * level + rx * aside) / len) * pace * dt, dz = ((fz * ahead * level + rz * aside) / len) * pace * dt;
      // (each way on its own, so that a walker stopped by a slope slides along its foot)
      for (const [sx, sz] of [[dx, 0], [0, dz]] as const) {
        if (!sx && !sz) continue;
        let nx = Math.min(w.edge, Math.max(-w.edge, p.x + sx)), nz = Math.min(w.edge, Math.max(-w.edge, p.z + sz));
        const run = Math.hypot(nx - p.x, nz - p.z) || 1e-6;
        // (the rise is read half a metre ahead: one step's is too small to tell a cliff from a bump)
        const probe = 0.5 / run, rise = w.groundAt(p.x + (nx - p.x) * probe, p.z + (nz - p.z) * probe) - Math.max(ground, float);
        // (a walker who has pushed at a ledge for most of a second climbs it, if it is no higher than they can reach:
        // without this a walker who dropped between rocks, or into a pool with steep sides, could not get out)
        const climb = this.held0 > 0.7 && w.groundAt(nx, nz) - p.y < 2.6;
        if (!climb && (this.grounded || this.dived) && rise / 0.5 > STEEP) continue;
        if (!climb && !this.grounded && !this.dived && w.groundAt(nx, nz) > p.y + 0.4) continue;
        if (climb && w.groundAt(nx, nz) > p.y + 0.4) { p.y = w.groundAt(nx, nz); this.vy = 0; this.grounded = true; this.held0 = 0; }
        if (w.clear) [nx, nz] = w.clear(nx, nz, 0.35);
        moved += Math.hypot(nx - p.x, nz - p.z);
        p.x = nx; p.z = nz;
      }
    }
    this.held0 = (ahead || aside) && moved < 0.2 * pace * dt ? this.held0 + dt : 0;
    // (R: back to where the walk began, for a walker who is stuck all the same)
    if (!this.home) this.home = [p.x, p.y, p.z];
    if (has('r')) { p.set(...this.home); this.vy = 0; this.grounded = true; this.dived = false; }
    const under = Math.max(w.groundAt(p.x, p.z), float);
    if (this.dived) {
      // (under water: up and down with the look, sinking a little at first, kept between the bed and the surface)
      this.sink = Math.max(0, this.sink - dt);
      p.y += (Math.sin(this.pitch) * ahead * pace - (this.sink > 0 ? 1.9 : 0)) * dt;
      p.y = Math.min(sea - 1.15, Math.max(w.groundAt(p.x, p.z) + 0.3, p.y));
      moved = Math.max(moved, Math.abs(Math.sin(this.pitch) * ahead) * pace * dt);
      this.vy = 0; this.grounded = true;
    } else if (this.grounded && has(' ') && !this.swimming) { this.vy = JUMP; this.grounded = false; }
    if (this.grounded && !this.dived) {
      // (kept to the ground going down a slope, dropped off anything steeper than a step; a swimmer below the
      // surface rises to it)
      if (p.y - under > 0.6) this.grounded = false; else p.y = this.swimming && p.y < under ? Math.min(under, p.y + 3 * dt) : under;
    }
    if (!this.grounded) {
      this.vy -= GRAVITY * dt; p.y += this.vy * dt;
      if (p.y <= under) { p.y = under; this.vy = 0; this.grounded = true; }
    }
    this.speed = moved / Math.max(dt, 1e-4);
    this.stride += moved * (this.swimming ? 1.2 : 1.9);

    // The camera.
    this.eye += ((this.dived ? 0.5 : this.swimming ? 1.5 : EYE) - this.eye) * (1 - Math.pow(0.002, dt));
    const eye = this.eye, cam = this.camera, top = (x: number, z: number) => (this.dived ? w.groundAt(x, z) : Math.max(w.groundAt(x, z), sea));
    const dirX = -Math.sin(this.yaw) * Math.cos(this.pitch), dirY = Math.sin(this.pitch), dirZ = -Math.cos(this.yaw) * Math.cos(this.pitch);
    this.figure.visible = this.third;
    this.figure.position.copy(p);
    this.pose(moved > 0 ? Math.min(1, this.speed / WALK) : 0, dt);
    if (ahead || aside || !this.third) this.figure.rotation.y = this.yaw + Math.PI;
    if (!this.third) {
      // (a little bob with each step)
      cam.position.set(p.x, p.y + eye + (this.grounded && !this.swimming ? Math.sin(this.stride * 2) * 0.03 * Math.min(1, this.speed / WALK) : 0), p.z);
    } else {
      let back = this.boom;
      // (the camera comes in rather than go under the ground)
      for (let k = 0; k < 6; k++) {
        const cx = p.x - dirX * back, cz = p.z - dirZ * back, cy = p.y + eye + 0.35 - dirY * back;
        if (cy > top(cx, cz) + 0.35) break;
        back *= 0.78;
      }
      cam.position.set(p.x - dirX * back, Math.max(p.y + eye + 0.35 - dirY * back, top(p.x - dirX * back, p.z - dirZ * back) + 0.3), p.z - dirZ * back);
      if (this.dived) cam.position.y = Math.min(cam.position.y, sea - 0.3);
    }
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  // A plain figure: a walker in a cloak, so that third person has someone in it.
  private buildFigure() {
    const cloth = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.92 }), skin = new THREE.MeshStandardMaterial({ color: 0xb98a66, roughness: 0.7 }), dark = new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.85 });
    const add = (mesh: THREE.Mesh, parent: THREE.Object3D = this.figure) => { mesh.castShadow = true; parent.add(mesh); return mesh; };
    const torso = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 6, 14), cloth)); torso.position.y = 1.17; torso.scale.set(1, 1, 0.72);
    const cloak = add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 0.86, 14, 1, true), cloth)); cloak.position.y = 1.0; cloak.scale.z = 0.8; (cloak.material as THREE.Material).side = THREE.DoubleSide;
    const head = add(new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skin)); head.position.y = 1.63;
    const hood = add(new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), dark)); hood.position.set(0, 1.645, -0.015);
    for (const side of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(side * 0.1, 0.86, 0);
      const l = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.68, 4, 10), dark), leg); l.position.y = -0.43;
      const arm = new THREE.Group(); arm.position.set(side * 0.26, 1.42, 0);
      const a = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.5, 4, 10), cloth), arm); a.position.y = -0.3;
      this.figure.add(leg, arm); this.limbs.push(leg, arm);
    }
    this.figure.visible = false;
  }

  private pose(walk: number, dt: number) {
    const swing = Math.sin(this.stride) * 0.75 * walk, ease = 1 - Math.pow(0.001, dt);
    const to = [swing, -swing * 0.8, -swing, swing * 0.8];
    this.limbs.forEach((l, i) => { l.rotation.x += ((this.swimming ? (i % 2 ? -2.4 + to[i] * 0.4 : to[i] * 0.5) : to[i]) - l.rotation.x) * ease; });
    this.figure.rotation.x += ((this.dived ? 1.35 - this.pitch * 0.8 : this.swimming ? 1.25 : 0) - this.figure.rotation.x) * ease;
    if (this.swimming) this.figure.position.y += this.dived ? 0.3 : 0.9;
  }
}
