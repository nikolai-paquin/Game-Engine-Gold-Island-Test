import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { screenOutput, registerGPU } from '@foliage/three/gpu';
import { createTerrain } from '@terrain/webgpu';
import { step, loaded, failed, fault } from './loading';
import { watchDevice } from './watch';
import { advanceWind, wind } from './wind';
import { buildMap, zoneAt, sample, EXTENT, LAKE, SEA, ZONE_NAMES } from './map';
import { buildLand } from './land';
import { createLight } from './light';
import { createGround } from './ground';
import { Player } from './player';
import { createClouds, createLook } from './look';
import { goTo } from './spots';
import { params, settings, set, onSettings, settingsPanel, quality, TOUCH } from './settings';

const stage = document.getElementById('stage')!, hud = document.getElementById('hud')!, zoneLabel = document.getElementById('zone')!;
// (the link's own options, and what the player has set: settings.ts)
// (?nodetrace: three's shader errors say where in the code the faulty node was made)
if (params.has('nodetrace')) (THREE as unknown as { Node: { captureStackTrace: boolean } }).Node.captureStackTrace = true;
// (how much grass and how fine the picture: settings.ts)

// WebGPU only: three's WebGPURenderer, and no fall-back to WebGL (the tools' WebGPU versions have none either).
// (?timing has the graphics card time each frame's passes, for game.gpu(); it is off otherwise)
const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', trackTimestamp: params.has('timing') });
// (?ratio=N sets the picture's fineness outright, for measuring)
// (and no finer than the graphics card can draw in a frame at this window's size. At full screen, 1728 x 1080, the
// picture at 1.25 is 2.9 million pixels and took 17 ms in the forest and by the lake, measured 4 December: just over
// a frame, so every walk began with stutter until the rule further down had stepped the picture down, each step a
// blank frame. At 1.0 the same views took 13 and 15 ms. The picture is held to about two million pixels from the
// start: 1.25 still in a small window, about 1.0 at full screen. With the soft copy mixed in (look.ts) the
// difference is hard to see. ?ratio=1.25 for the finer picture whatever the size.)
// (the player's picture size, settings.ts, is that many million pixels; below the full two the picture may be coarser than 0.85)
const coarsest = () => (settings.pixels >= 2 ? 0.85 : 0.55);
const fits = () => Math.max(coarsest(), Math.sqrt((settings.pixels * 1e6) / Math.max(1, innerWidth * innerHeight)));
const mostRatio = params.has('ratio') ? Number(params.get('ratio')) : Math.min(1.25, devicePixelRatio, fits());
let ratio = mostRatio;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.15, 6000);
let look: ReturnType<typeof createLook>;
const resize = () => { if (!params.has('ratio')) ratio = Math.min(ratio, fits()); renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); look?.resize(ratio); camera.aspect = innerWidth / innerHeight; /* (a tall window, a phone held upright, is given a taller angle of view, so that it sees as far to each side as a square one) */ camera.fov = camera.aspect < 1 ? Math.min(92, (2 * Math.atan(Math.tan((62 * Math.PI) / 360) / camera.aspect) * 180) / Math.PI) : 62; camera.updateProjectionMatrix(); };
/** Parts of the island that could not be made on this run (each is tried on its own, so one fault does not stop the rest). */
const missing: string[] = [];
const attempt = async <T>(what: string, make: () => T | Promise<T>): Promise<T | null> => { try { return await make(); } catch (err) { missing.push(what); console.warn(`WebGPU island: ${what} not made:`, err); return null; } };

async function start() {
  // (?shaders keeps every shader the graphics card is given, for finding out why one came out wrong: window.__mods)
  if (params.has('shaders')) {
    const mods: { label: string; code: string; at: number }[] = ((window as unknown as { __mods: unknown }).__mods = []) as never;
    const proto = (globalThis as unknown as { GPUDevice: { prototype: { createShaderModule(d: { label?: string; code: string }): unknown } } }).GPUDevice.prototype, make = proto.createShaderModule;
    proto.createShaderModule = function (d) { mods.push({ label: d.label ?? '', code: d.code, at: performance.now() }); return make.call(this, d); };
  }
  if (!(navigator as unknown as { gpu?: unknown }).gpu) throw new Error('this browser has no WebGPU');
  await renderer.init();
  { const device = (renderer.backend as unknown as { device?: GPUDevice }).device; if (device) watchDevice(device); }
  if (!(renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend) throw new Error('WebGPU could not be started here');
  renderer.shadowMap.enabled = true;
  // (?shadow=basic|pcf|vsm, for measuring)
  renderer.shadowMap.type = ({ basic: THREE.BasicShadowMap, pcf: THREE.PCFShadowMap, vsm: THREE.VSMShadowMap } as Record<string, THREE.ShadowMapType>)[params.get('shadow') ?? 'pcf'] ?? THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  stage.appendChild(renderer.domElement);
  // Foliage's node materials are switched on before any plant is made. They can write their own tone curve; here the
  // whole picture has one (look.ts), so they are told to hand over plain light (set again every frame: a bake resets it).
  registerGPU(); screenOutput.value = 0;
  look = createLook(renderer, scene, camera);
  addEventListener('resize', resize); resize();
  await step(0.02, 'Raising the island');
  const map = buildMap();
  const land = buildLand(map);
  const light = createLight(renderer, scene);
  await step(0.06, 'Laying the ground');
  // The world's ground and its shared pictures (ground.ts): what everything stands on and reads.
  const ground = await createGround(map, land.data, 8);
  scene.add(ground.mesh);
  await step(0.07, 'Filling the sea and sky');
  // The sea, its surf and the sky are the Terrain tool's. Its own drawing of the land is left out: the ground above
  // takes its place (MISSING.md says why).
  const terrain = createTerrain(land.data, land.recipe, { colour: land.colour, normal: land.normal }, { triangles: 20000, drift: false, tracks: false, wind: 7 });
  for (const name of ['land', 'land-quarters', 'walls', 'models', 'rocks', 'rocks-far', 'cliffs', 'cliffs-mid', 'rocks-near', 'cliffs-near-a', 'cliffs-near-b', 'formations', 'falls', 'mist']) { const part = terrain.children.find((c) => c.name === name); if (part) terrain.remove(part); }
  await attempt('the sea\'s shallows and foam', async () => (await import('./sea')).clearShallows(terrain, SEA, ground, land.recipe.water.sea));
  scene.add(terrain);
  terrain.setSun(light.azimuth, light.elevation, 0.6, light.falling);

  // (the water at a place: the lake's inside its outline, the sea's everywhere else)
  const waterAt = (x: number, z: number) => (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 22 && sample(map.lakeEdge, x, z) < 1 ? map.lakeLevel : SEA);
  const world = { groundAt: ground.at, sea: SEA, waterAt, edge: EXTENT / 2 - 20, clear: undefined as undefined | ((x: number, z: number, r: number) => [number, number]) };
  const player = new Player(world, camera, renderer.domElement);
  scene.add(player.figure);
  player.place(Number(params.get('x') ?? -60), Number(params.get('z') ?? 20), Number(params.get('yaw') ?? 0.6));
  if (params.has('third')) player.third = true;
  void attempt('the walker\'s clothes', async () => (await import('./dress')).dressFigure(player.figure));

  await step(0.09, 'Sowing the grass');
  // (?only=a,b makes just those parts, and ?without=a,b leaves parts out: for finding a fault or a cost)
  const only = params.get('only')?.split(','), without = params.get('without')?.split(',') ?? [], wanted = (part: string) => (only ? only.includes(part) : !without.includes(part));
  const clouds = wanted('clouds') ? await attempt('the clouds', () => { const c = createClouds(ground.uniforms.uNoise.value, light.toSun, light.cloud.lit, light.cloud.shade); scene.add(c.mesh); return c; }) : null;
  const grass = wanted('grass') ? await attempt('the grass', async () => { const g = (await import('./grass')).createGrass(ground, light.toSun, light.sun.color, 1, scene); scene.add(g.group); return g; }) : null;
  const seaParts = terrain.children.filter((c) => /^(sea|surf)/.test(c.name));
  const deep = wanted('underwater') ? await attempt('the view under water', async () => (await import('./underwater')).createUnderwater(scene, camera, SEA, [...(clouds ? [clouds.mesh] : []), ...seaParts], light.sun.intensity * 0.55, waterAt)) : null;
  const blown = wanted('sand') ? await attempt('the blowing sand', async () => { const b = (await import('./sandblow')).createBlowingSand(ground); scene.add(b.mesh); return b; }) : null;
  const falling = wanted('leaves') ? await attempt('the falling leaves', async () => { const f = (await import('./leaves')).createFallingLeaves(ground); scene.add(f.mesh); return f; }) : null;
  const adrift = wanted('leaves') && params.get('blown') !== '0' ? await attempt('the leaves in the wind', async () => { const f = (await import('./leaves')).createBlownLeaves(ground, wind.direction, params.get('blown') === 'all' ? 1.1 : 0.4); scene.add(f.mesh); return f; }) : null;
  const motes = wanted('motes') ? await attempt('the motes', async () => { const m = (await import('./extras')).createMotes(map, ground.at); scene.add(m.points); return m; }) : null;
  const streams = wanted('water') ? await attempt('the fresh water', async () => { const w = (await import('./water')).createFreshWater(map, ground.at); scene.add(w.group); return w; }) : null;
  const game = { THREE, TSL, renderer, scene, camera, terrain, ground, grass, map, land, light, player, world, missing, zoneAt: (x: number, z: number) => zoneAt(map, x, z), onUpdate: [] as ((dt: number, t: number) => void)[], stats: { fps: 0, triangles: 0, calls: 0 }, freeCam: false, wind };
  (window as unknown as { game: typeof game }).game = game;
  // (the six fixed views: ?spot=name opens on one, game.spot(name) jumps to one, game.walk() gives the walker back)
  Object.assign(game, { spot: (name: string) => goTo(game as never, name), walk: () => { game.freeCam = false; } });

  await step(0.1, 'Growing the plants');
  if (wanted('plants')) await attempt('the plants', async () => (await import('./flora')).plantIsland(game as never));
  // (the animals are Beastiary's: fish in the lake and the sea, crabs on the wet sand: fauna.ts)
  await step(0.94, 'Stocking the lake and the sea');
  if (wanted('animals') && settings.animals !== 'none') await attempt('the animals', async () => { const fauna = await (await import('./fauna')).createFauna(game as never); Object.assign(game, { fauna }); return fauna; });
  // (and its birds: gulls on the beaches, ravens inland, seabirds over the sea, a colony of penguins: birds.ts)
  await step(0.955, 'Bringing the birds');
  if (wanted('birds') && settings.birds) await attempt('the birds', async () => { const birds = await (await import('./birds')).createBirds(game as never); Object.assign(game, { birds }); return birds; });
  await step(0.965, 'Standing the cliffs');
  const crag = wanted('rock') ? await attempt('the rock', async () => {
    const { standCliffs } = await import('./rock'), { createRockLook } = await import('./rocklook');
    const heights = ground.uniforms.uHeight.value.image.data as unknown as Float32Array;
    return standCliffs(scene, map, world.groundAt, createRockLook(SEA, false), (game as unknown as { block: (x: number, z: number, r: number) => void }).block, (game as unknown as { crown: (spots: number[][]) => void }).crown, createRockLook(SEA, true), { height: heights, size: ground.uniforms.uGrid.value, extent: EXTENT, colour: '#1c1b1c', renderer: params.get('rocklists') === 'card' ? renderer : undefined, trees: (game as unknown as { stands?: { positions: Float32Array; count: number }[] }).stands });
  }) : null;
  if (crag) {
    Object.assign(game, { crag });
    // (the walker stands on the ground or on the rock above it, whichever is higher)
    world.groundAt = (x: number, z: number) => Math.max(ground.at(x, z), crag.topAt(x, z));
    // The rock is waited for. Kept from an earlier visit it is there at once; on a first visit it is built now (about
    // a minute and a half), with the count shown. It was built behind the walk before, which made the first minutes
    // of a first visit stutter (the builders and the page shared the processor) and rock appeared as it was walked past.
    let built = false; void crag.done.then(() => { built = true; });
    for (const began = performance.now(); !built && performance.now() - began < 900000;) { await step(0.97, `Building the rock (${crag.sets.length} kinds so far)`); await new Promise((r) => setTimeout(r, 400)); }
    // (said once more with all of it, so that the load's count of what it made is the same however fast the rock came)
    await step(0.97, `Building the rock (${crag.sets.length} kinds so far)`);
  }

  // (?cook: every rock this visit used is saved to files for browsers that have none kept: rock.ts, cook.md)
  if (crag && params.has('cook')) await attempt('the rock saved to files', async () => {
    const { cookRock, rockFrom } = await import('./rock');
    const out = await cookRock((done, of) => { void step(0.975, `Saving the rock to files (${done} of ${of})`); });
    Object.assign(game, { cooked: out, rockFrom }); console.info('Rock cooked:', out);
  });
  if (crag) void import('./rock').then(({ rockFrom }) => Object.assign(game, { rockFrom }));
  // The ground under and round what stands on it: stone and scree at the rocks' feet, fallen leaves and thinner grass
  // under the trees (root.ts). (?root=0 leaves it out)
  if (params.get('root') !== '0') await attempt('the ground under rock and trees', async () => {
    const rooted = (await import('./root')).rootTheGround(ground.uniforms as never, ground.at, SEA, crag ? crag.footAt : null, (game as unknown as { stands?: never[] }).stands ?? []);
    Object.assign(game, { rooted });
  });

  // The sun's shadow traced across the island and joined to every lit material's shadow (trace.ts).
  // (?trace=0 leaves it out altogether, for timing; ?trace=march follows the ray in the shader on every frame, as the
  // no-assets island does, for comparison; the T key switches it while walking)
  await step(0.98, 'Tracing the sun\'s shadow');
  // (on the phone preset neither this nor the mirror is made unless it is set on: each is pictures a phone has no room for)
  const spare = quality() === 'phone';
  const trace = spare && !settings.sunShadow && !settings.mirror ? null : await attempt('the traced sun shadow', async () => {
    const { createTrace } = await import('./trace'), { SHADOW_REACH } = await import('./ground');
    const t = createTrace(ground.uniforms.uHeight.value.image.data as unknown as Float32Array, ground.uniforms.uGrid.value, EXTENT, light.toSun, (game as unknown as { stands?: never[] }).stands ?? [], SHADOW_REACH, SEA, light.sun.shadow.intensity, params.get('trace') === 'march', crag && params.get('rockshade') !== '0' ? crag.topAt : undefined);
    if (params.get('trace') !== '0') t.join(scene);
    return t;
  });
  const tracing = !!trace && params.get('trace') !== '0';
  if (tracing) Object.assign(game, { trace });
  // The land mirrored in the sea and the wet sand (mirror.ts), over the same picture of the island's height.
  // (?mirror=0 leaves it out altogether; the M key switches it while walking)
  const mirror = trace && params.get('mirror') !== '0' && (settings.mirror || !spare) ? await attempt('the land in the water', async () => (await import('./mirror')).createMirror(scene, terrain, ground as never, trace, light, EXTENT, SEA)) : null;
  if (mirror) Object.assign(game, { mirror });
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // (each is a setting, so the panel shows it and the next visit keeps it: settings.ts)
    if (e.code === 'KeyT' && tracing) set('sunShadow', !settings.sunShadow);
    if (e.code === 'KeyM' && mirror) set('mirror', !settings.mirror);
    // (B: contact shade, laid over the plain picture: look.ts)
    if (e.code === 'KeyB') set('shade', !settings.shade);
    if (e.code === 'KeyF') set('blur', !settings.blur);
  });

  // Every material is made ready before the walk begins. WebGPU builds a material's program the first time it is
  // drawn, which showed as a hitch each time a new plant, rock or level of detail came into view. So for this one
  // step every mesh is shown and every instanced mesh has a copy, the renderer is asked to prepare the whole scene,
  // and they are put back.
  // (contact shade is on unless ?shade=0; ?shade=mask leaves the grass field out of it; B switches it while walking.
  // ?gi=bounced draws the bounced-light path that failed here, to show why.)
  { const want = params.get('gi') === 'bounced' ? 'bounced' : settings.shade ? 'shaded' : 'plain'; if (want !== 'plain') await attempt('the contact shade', () => look.set(want)); }
  // (a phone's pictures are made small before any more of them are sent to its graphics card: lean.ts)
  if (spare) await attempt('the pictures made small', async () => { const { shrinkPictures } = await import('./lean'); const out = shrinkPictures(scene, (name) => (/^crag/.test(name) ? 128 : 512)); Object.assign(game, { shrunk: out }); return out; });
  await step(0.99, 'Preparing the materials');
  // (not on a phone. Drawing every mesh on the island at once sends every model and picture to the graphics card and
  // makes every pipeline in one frame: on an iPhone 11 Pro the card gave out there, and the next thing asked of it
  // failed ("Unable to make command encoder"). A phone makes each thing ready as it first comes into view, and
  // takes the hitch.)
  if (!spare) await attempt('the materials made ready', async () => {
    const was: [THREE.Object3D, boolean, number | undefined, boolean][] = [];
    scene.traverse((o) => { const m = o as THREE.InstancedMesh; was.push([o, o.visible, m.isInstancedMesh ? m.count : undefined, o.frustumCulled]); o.visible = true; o.frustumCulled = false; if (m.isInstancedMesh && m.count === 0) m.count = 1; });
    try {
      await renderer.compileAsync(scene, camera);
      // And then everything is really drawn, once, the way the walk draws it. `compileAsync` makes the materials
      // ready for the bare canvas, but the walk draws into its own picture (four samples a pixel, a wide range of
      // light) and into the shadow map, and the graphics card wants a pipeline for each of those again: the owner's
      // recorded walk showed single frames of 150 to 500 ms each time a new kind of plant or rock first came into
      // view, and none on a second visit. So here every mesh on the island is in view at once, for each way the
      // picture can be drawn, behind the loading screen.
      const first = look.name;
      for (const name of first === 'bounced' || spare ? [first] : (['plain', 'shaded'] as const).filter((n) => n !== first).concat(first as never)) {
        look.set(name as never); camera.updateMatrixWorld(); look.render(0);
        await new Promise((r) => requestAnimationFrame(r));
      }
    } finally { for (const [o, visible, count, culled] of was) { o.visible = visible; o.frustumCulled = culled; if (count !== undefined) (o as THREE.InstancedMesh).count = count; } }
  });
  const eye = new THREE.Vector3(), sees = new THREE.Frustum(), toClip = new THREE.Matrix4(), wide = new THREE.PerspectiveCamera();
  let busy = 0, worst = 0, sinceJoin = 0;
  const parts: Record<string, number> = {};
  let last = performance.now(), time = 0, frames = 0, since = 0, slow = 0, density = settings.grass, best = 0, resized = false, air = true;
  // One whole frame's work: everything that moves, then the picture.
  const timed = <T,>(what: string, fn: () => T): T => { const t = performance.now(); const out = fn(); parts[what] = (parts[what] ?? 0) + performance.now() - t; return out; };
  const draw = (dt: number) => {
    advanceWind(dt);
    if (!game.freeCam) player.update(dt);
    camera.updateMatrixWorld();
    timed('plants', () => { for (const fn of game.onUpdate) fn(dt, time); });
    camera.getWorldPosition(eye);
    wide.fov = Math.min(150, camera.fov * 1.3); wide.aspect = camera.aspect; wide.near = 0.1; wide.far = 3000; wide.updateProjectionMatrix();
    sees.setFromProjectionMatrix(toClip.multiplyMatrices(wide.projectionMatrix, camera.matrixWorldInverse));
    timed('rock', () => crag?.update(eye, sees, camera));
    grass?.update(time, camera, light.toSun);
    light.follow(player.position);
    // (anything made since the last look is joined too: a level of detail first shown, a rock stood late)
    if (trace) { trace.update(player.position); if (tracing && ++sinceJoin > 180) { sinceJoin = 0; trace.join(scene); } }
    terrain.advance(dt);
    // (the renderer is handed over too: the sea's small waves are worked out on the graphics card each frame)
    timed('sea', () => terrain.prepare(camera, renderer));
    clouds?.update(time);
    deep?.update(time);
    ground.uniforms.uUnder.value = deep?.under ? 1 : 0; ground.uniforms.uUnderTime.value = time;
    falling?.update(time, camera);
    adrift?.update(time, camera, wind.strength);
    motes?.update(time, camera, renderer.domElement.height);
    streams?.update(time, camera, renderer.domElement.height);
    if (!air) for (const o of airy) o.visible = false;
    blown?.update(time, camera);
    { const f = scene.fog as THREE.FogExp2 | null; if (f) { light.haze.color.copy(f.color); light.haze.density = f.density; } }
    screenOutput.value = 0;
    renderer.info.reset();
    timed('render', () => look.render(dt));
  };
  // For measuring, with ?timing: the graphics card's time for a frame, milliseconds, the middle of n frames as they
  // are drawn in the ordinary way (`game.gpu()`), from the card's own timestamps at the start and end of every pass.
  //
  // It is the time from the first pass's start to the last pass's end. Island 3's `game.gpu()` asked three for its
  // figure (`resolveTimestampsAsync`), which adds every pass's own duration together; on this card the passes overlap
  // (six of them start together and each is timed to the same end), so that sum counted the same milliseconds several
  // times: it read 52 ms in the forest while the island ran at 60 frames a second. `game.gpu(n, true)` gives both
  // figures. three keeps its timestamps in a pool it does not hand out; they are read from it here. See MISSING-V5.md.
  type Pool = { pendingResolve: Promise<unknown> | null; resultBuffer: GPUBuffer; resolveBuffer: GPUBuffer; querySet: GPUQuerySet; device: GPUDevice; currentQueryIndex: number; queryOffsets: Map<string, number> };
  const span = async (): Promise<{ span: number; sum: number } | null> => {
    const p = (renderer.backend as unknown as { timestampQueryPool?: { render?: Pool } }).timestampQueryPool?.render;
    if (!p) return null;
    if (p.pendingResolve) await p.pendingResolve;
    if (p.resultBuffer.mapState !== 'unmapped' || p.currentQueryIndex === 0) return null;
    const offsets = new Map(p.queryOffsets), count = p.currentQueryIndex, bytes = count * 8;
    p.currentQueryIndex = 0; p.queryOffsets.clear();
    const encoder = p.device.createCommandEncoder();
    encoder.resolveQuerySet(p.querySet, 0, count, p.resolveBuffer, 0); encoder.copyBufferToBuffer(p.resolveBuffer, 0, p.resultBuffer, 0, bytes);
    p.device.queue.submit([encoder.finish()]);
    await p.resultBuffer.mapAsync(GPUMapMode.READ, 0, bytes);
    const times = new BigUint64Array(p.resultBuffer.getMappedRange(0, bytes)), frames = new Map<string, { lo: number; hi: number; sum: number }>();
    for (const [uid, o] of offsets) {
      const f = /:f(\d+)$/.exec(uid)?.[1] ?? '', a = Number(times[o]) / 1e6, b = Number(times[o + 1]) / 1e6;
      if (!(b > a) || !(a > 0)) continue;
      const got = frames.get(f) ?? { lo: Infinity, hi: -Infinity, sum: 0 };
      got.lo = Math.min(got.lo, a); got.hi = Math.max(got.hi, b); got.sum += b - a; frames.set(f, got);
    }
    p.resultBuffer.unmap();
    const last = [...frames.values()].pop();
    return last ? { span: last.hi - last.lo, sum: last.sum } : null;
  };
  Object.assign(game, { look, async gpu(n = 10, both = false) {
    if (!params.has('timing')) return NaN;
    const spans: number[] = [], sums: number[] = [];
    for (let i = 0; i < n + 3; i++) { await new Promise((r) => requestAnimationFrame(r)); const got = await span(); if (i >= 3 && got) { spans.push(got.span); sums.push(got.sum); } }
    const mid = (a: number[]) => (a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
    return both ? { span: mid(spans), sum: mid(sums) } : mid(spans);
  } });
  const frame = (now: number) => {
    const real = (now - last) / 1000, dt = Math.min(0.05, real); last = now; time += dt;
    if (resized) { resized = false; resize(); }
    // (how long the page's own thread spends on a frame, apart from the graphics card: shown in the corner)
    const began = performance.now();
    // (a fault in one frame is said once, loading.ts, and the next frame is still drawn)
    try { draw(dt); } catch (err) { fault(err); }
    busy += performance.now() - began; if (performance.now() - began > worst) worst = performance.now() - began;
    frames++; since += real;
    if (since > 0.5) {
      const cpu = busy / Math.max(1, frames), spike = worst; busy = 0; worst = 0;
      Object.assign(game.stats, { cpu, spike, parts: { ...parts } }); for (const k in parts) parts[k] = 0;
      const fps = (game.stats.fps = Math.round(frames / since)); frames = 0;
      const p = player.position, info = renderer.info.render;
      const calls = (info as unknown as { drawCalls: number }).drawCalls; game.stats.triangles = info.triangles; game.stats.calls = calls;
      zoneLabel.textContent = ZONE_NAMES[zoneAt(map, p.x, p.z)];
      hud.textContent = `${fps} fps · page ${cpu.toFixed(1)} ms (worst ${spike.toFixed(0)}) · ${(info.triangles / 1e6).toFixed(2)} M tris · ${calls} calls · x ${p.x.toFixed(0)} z ${p.z.toFixed(0)} · ${player.third ? 'third' : 'first'} person (V) · WebGPU${missing.length ? ` · missing: ${missing.join(', ')}` : ''}${player.swimming ? (player.dived ? ' · C surface' : ' · C dive') : ''}`;
      // A machine that cannot keep up is given a coarser picture, then thinner grass; one with room to spare, the fine picture back.
      // (it only ever steps down: stepping back up when there was room made the picture go and come, and each change
      // of size showed as a blank frame)
      if (!params.has('fixed') && !document.hidden) {
        best = Math.max(best, fps);
        // (On a screen that has shown 60, anything under 57 for three seconds counts: the owner's recorded walk sat at
        // 54 in the thick of the forest at full screen, which the old mark of 48 let stand. An eighth off the
        // picture's fineness at a time is enough there: at that size the graphics card is the limit, and 1.0 holds 60.)
        const smooth = best >= 58;
        slow = fps < (best <= 33 ? 26 : smooth ? 57 : 48) ? slow + since : 0;
        if (slow > (smooth ? 3 : 4) && ratio > coarsest()) { ratio = Math.max(coarsest(), ratio - (smooth ? 0.125 : 0.2)); slow = 0; resized = true; }
        else if (slow > 4 && density > 0.35) { density -= 0.2; grass?.setDensity(density); slow = 0; }
      }
      since = 0;
    }
    requestAnimationFrame(frame);
  };
  // The first frames are drawn behind the loading screen, looking all the way round. Whatever the renderer still has
  // to make ready the first time a thing is drawn (shadow passes, the picture's finish, each plant's levels) it makes
  // here: without this the first second of every walk ran at one or two frames a second.
  // (with coarse near shadows set, only the land, the rock and the trees cast them: the plants on the ground and on
  // the cliff tops, the animals and the birds were 85 of the shadow map's 212 draws a frame, for shadows a hand wide)
  if (settings.shadows !== 'fine') for (const c of scene.children) if (/^(crown-|ring-|animals|birds)/.test(c.name)) c.traverse((o) => { o.castShadow = false; });
  // What the player has set, and changes on the island (settings.ts): each of these acts at once.
  const airy = [blown?.mesh, falling?.mesh, adrift?.mesh, motes?.points].filter(Boolean) as THREE.Object3D[];
  onSettings((s) => {
    const to = Math.min(1.25, devicePixelRatio, fits());
    if (!params.has('ratio') && to !== ratio) { ratio = to; resized = true; }
    density = s.grass; grass?.setDensity(density);
    if (mirror) mirror.on.value = s.mirror ? 1 : 0;
    if (tracing) trace!.on.value = s.sunShadow ? 1 : 0;
    if (look.name !== 'bounced' && look.name !== (s.shade ? 'shaded' : 'plain')) void attempt('the contact shade', () => look.set(s.shade ? 'shaded' : 'plain'));
    look.blur.value = s.blur ? Number(params.get('dof') ?? 1) || 1 : 0;
    if (s.air && !air) for (const o of airy) o.visible = true;
    air = s.air;
  });
  settingsPanel(() => game.stats.fps);
  // (a device worked by touch has a stick and buttons on the screen: touch.ts)
  if (TOUCH || params.has('touch')) void import('./touch').then(({ touchControls }) => touchControls(player));
  await step(0.995, 'Looking round');
  // (a phone looks only ahead, and a fault in these frames does not stop it: turning all the way round sent everything
  // round the walker to the graphics card inside a second, and on an iPhone 11 Pro the card refused a buffer there.
  // What is behind is made ready when the walker turns to it.)
  { const yaw0 = player.yaw; for (let k = 0; k < (spare ? 3 : 12); k++) { if (!spare) player.yaw = yaw0 + (k * Math.PI) / 4; if (spare) { try { draw(0.016); } catch (err) { fault(err); } } else draw(0.016); await new Promise((r) => requestAnimationFrame(r)); } player.yaw = yaw0; last = performance.now(); }
  if (params.has('spot')) goTo(game as never, params.get('spot')!);
  void loaded();
  requestAnimationFrame(frame);
}
// (a graphics card that has given out says so in its own words, which mean nothing to a visitor)
const plainly = (why: string) => (/command encoder|device (is|was) lost|out of memory/i.test(why) ? 'this device\'s graphics memory ran out. Close other tabs and apps and reload, or choose a lower quality.' : why);
start().catch((err) => { failed(plainly(String(err?.message ?? err)), err); console.error(err); });
