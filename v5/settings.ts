// What the island draws, as the player has it set: the presets (phone, low, medium, high) and each setting on its own.
// A weaker machine loads and plays the island with less of it; the rest see it whole.
//
// The choice is made on a start screen before anything is loaded (most of the cost is in what is built during the
// load), kept in the browser, and changed on the island from a panel (O, or the button at the top right). Some
// settings act at once and some only decide what the next load builds; the panel says which.
// A link can fix the preset (?quality=low) or any one setting (?grass=0.5, ?plants=fewer ...): what the link says wins.

/** The link's own options, as every part of the island reads them. */
export const params = new URLSearchParams(location.search);

export type Settings = {
  /** How many pixels the picture is drawn with, millions (it is stretched to the window). */
  pixels: number;
  /** How much of the grass is drawn, 0.3 to 1. */
  grass: number;
  /** The land mirrored in the sea and the wet sand. */
  mirror: boolean;
  /** The sun's shadow traced across the whole island (the near shadow map is always there). */
  sunShadow: boolean;
  /** Contact shade: the soft dark where things meet. */
  shade: boolean;
  /** The far distance a little soft. */
  blur: boolean;
  /** Blowing sand, falling and drifting leaves, motes. */
  air: boolean;
  /** Fish, crabs and the rest: all of them, without the small schools, or none. */
  animals: 'all' | 'few' | 'none';
  birds: boolean;
  /** The plants on the ground and under water: every kind out to its full distance, or the main kinds nearer in. */
  plants: 'all' | 'fewer' | 'least';
  /** The trees: each kept in its full form to its usual distance, or handed to its lighter forms sooner. */
  trees: 'full' | 'lighter' | 'least';
  /** The near shadow map's fineness (4,096, 2,048 or 1,024 pixels a side; below fine, only land, rock and trees cast). */
  shadows: 'fine' | 'coarse' | 'least';
  /** The rock's baked maps: 1,024 pixels a side, or 256 (a phone has not the memory for the full ones). */
  rock: 'full' | 'small';
};
export type Quality = 'phone' | 'low' | 'medium' | 'high';
/** A device worked by touch: it is given controls on the screen (touch.ts) and offered the phone preset. */
export const TOUCH = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
document.documentElement.classList.toggle('touch', TOUCH || params.has('touch'));

export const PRESETS: Record<Quality, Settings> = {
  phone: { pixels: 0.6, grass: 0.3, mirror: false, sunShadow: false, shade: false, blur: false, air: false, animals: 'none', birds: false, plants: 'least', trees: 'least', shadows: 'least', rock: 'small' },
  low: { pixels: 1.2, grass: 0.45, mirror: false, sunShadow: false, shade: false, blur: false, air: false, animals: 'few', birds: true, plants: 'fewer', trees: 'lighter', shadows: 'coarse', rock: 'full' },
  medium: { pixels: 1.6, grass: 0.7, mirror: true, sunShadow: true, shade: false, blur: false, air: true, animals: 'all', birds: true, plants: 'all', trees: 'full', shadows: 'fine', rock: 'full' },
  high: { pixels: 2, grass: 1, mirror: true, sunShadow: true, shade: true, blur: true, air: true, animals: 'all', birds: true, plants: 'all', trees: 'full', shadows: 'fine', rock: 'full' },
};
/** The settings that only decide what a load builds: changing one is seen after a reload. (On the phone preset the
 * reflections and the long shadows are not made at all unless they are on at the load, to spare its memory.) */
export const atLoad = (): (keyof Settings)[] => ['animals', 'birds', 'plants', 'trees', 'shadows', 'rock', ...(state.quality === 'phone' ? (['mirror', 'sunShadow'] as const) : [])];

const KEY = 'island-settings';
type Kept = { quality: Quality; own: Partial<Settings> };
const isQuality = (q: unknown): q is Quality => q === 'phone' || q === 'low' || q === 'medium' || q === 'high';
const kept = (): Kept | null => { try { const k = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return k && isQuality(k.quality) ? { quality: k.quality, own: k.own && typeof k.own === 'object' ? k.own : {} } : null; } catch { return null; } };
const keep = (k: Kept) => { try { localStorage.setItem(KEY, JSON.stringify(k)); } catch { /* (no storage: asked again next time) */ } };

/** What the link itself fixes, setting by setting. */
const fromLink = (): Partial<Settings> => {
  const out: Partial<Settings> = {}, yes = (k: string) => (params.has(k) ? params.get(k) !== '0' : undefined), one = <T extends string>(k: string, of: readonly T[]) => (of.includes(params.get(k) as T) ? (params.get(k) as T) : undefined);
  const set = <K extends keyof Settings>(k: K, v: Settings[K] | undefined) => { if (v !== undefined) out[k] = v; };
  set('pixels', Number(params.get('pixels')) > 0 ? Number(params.get('pixels')) : undefined);
  set('grass', Number(params.get('grass')) > 0 ? Number(params.get('grass')) : undefined);
  set('mirror', yes('mirror')); set('sunShadow', yes('trace')); set('shade', yes('shade')); set('blur', yes('dof')); set('air', yes('air')); set('birds', yes('birds'));
  set('animals', one('animals', ['all', 'few', 'none'] as const)); set('plants', one('plants', ['all', 'fewer', 'least'] as const)); set('trees', one('trees', ['full', 'lighter', 'least'] as const)); set('shadows', one('shadows', ['fine', 'coarse', 'least'] as const)); set('rock', one('rock', ['full', 'small'] as const));
  return out;
};

const state: { quality: Quality; own: Partial<Settings> } = { quality: 'high', own: {} };
/** The settings as they now stand. */
export const settings: Settings = { ...PRESETS.high };
/** The settings this load was built with (a setting in AT_LOAD that has since changed wants a reload). */
export const loadedWith: Settings = { ...PRESETS.high };
const settle = () => { Object.assign(settings, PRESETS[state.quality], state.own, fromLink()); };
export const quality = () => state.quality;
/** Whether any setting differs from its preset's. */
export const custom = () => (Object.keys(state.own) as (keyof Settings)[]).some((k) => state.own[k] !== PRESETS[state.quality][k]);
/** Whether what is set now can only be seen after a reload. */
export const wantsReload = () => atLoad().some((k) => settings[k] !== loadedWith[k]);

const heard: ((s: Settings) => void)[] = [];
/** Has a part of the island told whenever a setting changes (and at once, with the settings as they are). */
export const onSettings = (fn: (s: Settings) => void) => { heard.push(fn); fn(settings); };
const tell = () => { settle(); keep({ quality: state.quality, own: state.own }); for (const fn of heard) fn(settings); };
export const setQuality = (q: Quality) => { state.quality = q; state.own = {}; tell(); };
export const set = <K extends keyof Settings>(k: K, v: Settings[K]) => { if (PRESETS[state.quality][k] === v) delete state.own[k]; else state.own[k] = v; tell(); };

/** A guess at the preset this machine can run, from what the browser will say of it. Apple's chips are told apart by
 * their cores (8: the plain M chips; 10 to 12: the Pro; more: the Max and up); a machine with little memory is low. */
const guess = (): Quality => {
  const cores = navigator.hardwareConcurrency || 4, memory = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8;
  if (TOUCH && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) return 'phone';
  if (memory < 8 || cores <= 8) return 'low';
  return cores <= 12 ? 'medium' : 'high';
};

const ABOUT: Record<Quality, [string, string]> = {
  phone: ['Phone', 'For a phone or tablet. The smallest picture, sparse grass, fewer kinds of tree, simple rock, no fish or birds, and none of the effects.'],
  low: ['Low', 'For a lighter laptop. A smaller picture, thinner grass, fewer plants and fish, no reflections or soft shading. Quickest to load.'],
  medium: ['Medium', 'Everything on the island, with a slightly smaller picture and the soft shading and far blur left off.'],
  high: ['High', 'The island as it was made, with every effect on. For a fast machine with plenty of memory.'],
};

/** The presets offered: the phone's only on a device worked by touch (or where it is already the one set). */
const offered = (): Quality[] => [...(TOUCH || state.quality === 'phone' ? (['phone'] as const) : []), 'low', 'medium', 'high'];

/** Settles the settings before anything is built: from the link, from an earlier visit, or by asking on the start screen. */
export async function choose(): Promise<void> {
  const linked = params.get('quality'), was = kept();
  if (isQuality(linked)) { state.quality = linked; state.own = was?.quality === linked ? was.own : {}; }
  else if (was) { state.quality = was.quality; state.own = was.own; }
  else {
    const host = document.getElementById('choose');
    if (host) {
      const suggested = guess();
      host.innerHTML = `<div id="choose-box"><h1>Gold Island</h1><p>Choose how much of the island to draw. You can change it on the island at any time.</p><p class="choose-note">A first load takes 3 to 5 minutes, depending on your machine. Later visits are quicker.</p>
        <div id="choose-list">${offered().map((q) => `<button type="button" data-q="${q}"${q === suggested ? ' class="suggested"' : ''}><b>${ABOUT[q][0]}</b>${q === suggested ? '<i>Suggested for this device</i>' : ''}<span>${ABOUT[q][1]}</span></button>`).join('')}</div></div>`;
      host.classList.add('open');
      state.quality = await new Promise<Quality>((resolve) => host.addEventListener('click', (ev) => { const q = (ev.target as HTMLElement).closest<HTMLElement>('[data-q]')?.dataset.q; if (isQuality(q)) resolve(q); }));
      host.classList.remove('open');
    }
    keep({ quality: state.quality, own: {} });
  }
  settle();
  Object.assign(loadedWith, settings);
  // (the loading screen says which, and lets it be chosen again)
  const note = document.getElementById('load-quality');
  if (note) {
    note.innerHTML = `Quality: ${ABOUT[state.quality][0]}${custom() ? ' (changed)' : ''} · <button type="button">change</button>`;
    note.querySelector('button')!.addEventListener('click', () => { try { localStorage.removeItem(KEY); } catch { /* */ } const to = new URL(location.href); to.searchParams.delete('quality'); location.replace(to); });
  }
}

type Row = { key: keyof Settings; name: string; note: string; options: [string, Settings[keyof Settings]][] };
const ON_OFF: [string, boolean][] = [['Off', false], ['On', true]];
const ROWS: Row[] = [
  { key: 'pixels', name: 'Picture size', note: 'How finely the picture is drawn', options: [['Least', 0.6], ['Small', 1.2], ['Medium', 1.6], ['Full', 2]] },
  { key: 'grass', name: 'Grass', note: 'How thick the grass is', options: [['Sparse', 0.3], ['Thin', 0.45], ['Medium', 0.7], ['Full', 1]] },
  { key: 'mirror', name: 'Reflections', note: 'The land mirrored in the sea and wet sand', options: ON_OFF },
  { key: 'sunShadow', name: 'Long shadows', note: 'The sun\'s shadow traced across the island', options: ON_OFF },
  { key: 'shade', name: 'Soft shading', note: 'The soft dark where things meet', options: ON_OFF },
  { key: 'blur', name: 'Far blur', note: 'The distance a little out of focus', options: ON_OFF },
  { key: 'air', name: 'Sand and leaves in the air', note: 'Blowing sand, falling leaves, motes', options: ON_OFF },
  { key: 'plants', name: 'Ground plants', note: 'Flowers, ferns, reeds, kelp and coral', options: [['Least', 'least'], ['Fewer', 'fewer'], ['All', 'all']] },
  { key: 'trees', name: 'Tree detail', note: 'How far off a tree keeps its full form', options: [['Least', 'least'], ['Lighter', 'lighter'], ['Full', 'full']] },
  { key: 'animals', name: 'Fish and animals', note: 'In the lake, the sea and on the sand', options: [['None', 'none'], ['Fewer', 'few'], ['All', 'all']] },
  { key: 'birds', name: 'Birds', note: 'Gulls, ravens, seabirds and penguins', options: ON_OFF },
  { key: 'shadows', name: 'Near shadows', note: 'How sharp the shadows close by are', options: [['Least', 'least'], ['Coarse', 'coarse'], ['Fine', 'fine']] },
  { key: 'rock', name: 'Rock detail', note: 'How fine the rock\'s surface is', options: [['Small', 'small'], ['Full', 'full']] },
];

/** The panel on the island: the presets, every setting, and the frame rate to judge them by. `fps` says the frame rate now. */
export function settingsPanel(fps: () => number) {
  const button = document.createElement('button');
  button.id = 'set-button'; button.type = 'button'; button.innerHTML = 'Settings <kbd>O</kbd>';

  const panel = document.createElement('div');
  panel.id = 'set'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Settings');
  document.body.append(button, panel);
  const draw = () => {
    const mark = (on: boolean) => (on ? ' class="on"' : '');
    panel.innerHTML = `<div id="set-box"><header><h2>Settings</h2><span id="set-fps"></span><button type="button" id="set-close">Close <kbd>O</kbd></button></header>
      <div class="set-row set-quality"><div><b>Quality</b><small>${custom() ? 'Changed from the preset below' : 'Sets everything below at once'}</small></div><div class="set-options">${offered().map((q) => `<button type="button" data-quality="${q}"${mark(q === state.quality && !custom())}>${ABOUT[q][0]}</button>`).join('')}</div></div>
      ${ROWS.map((r) => `<div class="set-row"><div><b>${r.name}</b><small>${r.note}${atLoad().includes(r.key) ? ' · <em>after a reload</em>' : ''}</small></div><div class="set-options">${r.options.map(([label, v], i) => `<button type="button" data-key="${r.key}" data-i="${i}"${mark(settings[r.key] === v)}>${label}</button>`).join('')}</div></div>`).join('')}
      <footer>${wantsReload() ? '<span>Some changes are seen after a reload.</span><button type="button" id="set-reload">Reload now</button>' : '<span>Changes are kept for your next visit.</span>'}</footer></div>`;
  };
  const open = () => panel.classList.contains('open');
  const show = (on: boolean) => { if (on) { draw(); document.exitPointerLock?.(); } panel.classList.toggle('open', on); button.blur(); };
  button.addEventListener('click', () => show(!open()));
  panel.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement, b = t.closest<HTMLElement>('button');
    if (t === panel || b?.id === 'set-close') return show(false);
    if (!b) return;
    if (b.id === 'set-reload') { const to = new URL(location.href); to.searchParams.delete('quality'); return location.replace(to); }
    const top = panel.querySelector('#set-box')!.scrollTop;
    if (isQuality(b.dataset.quality)) setQuality(b.dataset.quality);
    else if (b.dataset.key) { const row = ROWS.find((r) => r.key === b.dataset.key)!; set(row.key, row.options[Number(b.dataset.i)][1] as never); }
    draw(); panel.querySelector('#set-box')!.scrollTop = top;
  });
  addEventListener('keydown', (ev) => {
    if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.code === 'KeyO') show(!open()); else if (ev.code === 'Escape' || ev.code === 'KeyH') show(false);
  });
  setInterval(() => { if (!open()) return; const at = panel.querySelector('#set-fps'); if (at) at.textContent = `${fps()} frames a second`; }, 500);
}
