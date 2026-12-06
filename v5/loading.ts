// The loading screen: how far the island has got, and what is being made. The mark spins and the bar slides on the
// browser's own compositor, so both keep moving while the page's thread is busy building.
import './controls';
import { gpuNote } from './watch';

const root = document.getElementById('load')!, fill = document.getElementById('load-fill')!, label = document.getElementById('load-what')!, count = document.getElementById('load-count')!;
let shown = 0, paused = -1e9;

// The bar's drawing, as the portfolio draws its rules (its src/lib/fillet.ts and ornament.ts): lines a pixel wide in
// white with a soft glow under them, used as a mask; a lozenge and the rule's start, the double rule (two lines 3px
// apart, stretched to any length), and the rule meeting a lozenge at the far end.
{
  const H = 20, cy = 10, END = 14;
  const image = (w: number, body: string, stretch = false) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${H}' viewBox='0 0 ${w} ${H}'${stretch ? " preserveAspectRatio='none'" : ''} fill='none' stroke='white' stroke-width='1'><defs><filter id='g' filterUnits='userSpaceOnUse' x='0' y='0' width='${w}' height='${H}'><feGaussianBlur stdDeviation='2'/></filter></defs><g filter='url(#g)' stroke-width='3' opacity='0.35'>${body}</g>${body}</svg>`)}")`;
  const lead = image(END, `<path d='M1.5 ${cy}L5.25 ${cy - 2.6}L9 ${cy}L5.25 ${cy + 2.6}ZM8.5 ${cy - 1.5}H${END}M8.5 ${cy + 1.5}H${END}'/>`);
  const rule = image(10, `<path d='M0 ${cy - 1.5}H10M0 ${cy + 1.5}H10'/>`, true);
  const end = image(END, `<path d='M0 ${cy - 1.5}H5.5M0 ${cy + 1.5}H5.5M5 ${cy}L8.75 ${cy - 2.6}L12.5 ${cy}L8.75 ${cy + 2.6}Z'/>`);
  document.getElementById('load-bar')!.style.setProperty('--rule', `${lead} 0 0 / ${END}px ${H}px no-repeat, ${rule} ${END}px 0 / calc(100% - ${2 * END}px) ${H}px no-repeat, ${end} 100% 0 / ${END}px ${H}px no-repeat`);
}

/** Lets the browser draw. A page that is not being shown is given no frames (and slow timers), so once a frame has
 * failed to come, a message is waited for instead and the load does not stall. */
let frames = true;
const breathe = () => new Promise<void>((resolve) => {
  if (!frames || document.hidden) { const c = new MessageChannel(); c.port1.onmessage = () => resolve(); c.port2.postMessage(0); return; }
  const late = setTimeout(() => { frames = false; resolve(); }, 120);
  requestAnimationFrame(() => { clearTimeout(late); setTimeout(resolve, 0); });
});

// What the load is made of, in order, each beginning at a share of the bar that the callers of `step` use. The list
// is drawn under the bar: done, doing, to come.
const STAGES: [number, string][] = [[0, 'Land'], [0.07, 'Sea and sky'], [0.09, 'Grass'], [0.1, 'Plants'], [0.94, 'Animals'], [0.955, 'Birds'], [0.965, 'Rock'], [0.98, 'Light'], [0.99, 'Materials'], [0.995, 'First look']];
const list = document.getElementById('load-stages'), clock = document.getElementById('load-time');
const items = STAGES.map(([, name]) => { const li = document.createElement('li'); li.textContent = name; list?.appendChild(li); return li; });

// How long is left. The shares the callers give are not shares of the time (the plants are given most of the bar,
// the rock a hundredth of it, and the rock takes far longer than that), so the last load on this browser is
// remembered: when each share was reached, and how long the whole took. The bar and the percentage then show time
// gone out of that total, and the time left is the rest of it. On a first load there is nothing to go by: the bar
// shows the callers' shares and only the time so far is given.
let KEY = `island-load:${location.search}`, began = performance.now();
const last = (): { total: number; marks: [number, number][]; assets?: number } | null => { try { const b = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return b && b.total > 0 && Array.isArray(b.marks) && b.marks.length > 1 ? b : null; } catch { return null; } };
let before = last();
/** The load begins now (after the start screen), and is remembered apart for each quality. */
export const begin = (kind: string) => { KEY = `island-load:${kind}:${location.search}`; began = performance.now(); before = last(); of = before?.assets ?? ASSETS[kind] ?? 0; };
// How many things have been made, out of how many. A thing is whatever the load names as it makes it (a kind of
// plant grown, planted or thinned, a pack of bark, a kind of rock stood), so the count is of the names the callers of
// `step` have given, and the rocks by their own number. How many there will be is not known until they are made: it
// is what the last load on this browser counted, or failing that the figure counted here for each quality on
// 6 December (a load that makes more than that raises it).
const ASSETS: Record<string, number> = { phone: 203, low: 221, medium: 244, high: 244 };
const named = new Set<string>(); let rocks = 0, of = 0;
const made = () => named.size + rocks;
const marks: [number, number][] = [[0, 0]];
let unseen = document.hidden, bar = 0, over = false;
/** When the last load first reached this share, in milliseconds, and when it first went beyond it. */
const lastTime = (share: number): [number, number] => {
  const m = before!.marks;
  let i = 0;
  while (i + 1 < m.length && m[i + 1][0] <= share) i++;
  if (i + 1 >= m.length) return [m[i][1], before!.total];
  // (a share between two that were recorded: partway between their times; one that was recorded: its own time, and
  // the next one's as where it ends)
  const f = m[i][0] === share ? 0 : (share - m[i][0]) / (m[i + 1][0] - m[i][0]), at = m[i][1] + f * (m[i + 1][1] - m[i][1]);
  return [at, m[i + 1][1]];
};
const time = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Draws the bar, the percentage, the time and the list of stages as they now stand. */
const show = () => {
  if (over) return;
  const gone = performance.now() - began;
  let part = shown, left = '';
  if (before && shown < 1) {
    // (time gone, but never before this share began last time nor past where the next one began: a slower or faster
    // load than the last holds at a stage's edge instead of running off)
    const [from, to] = lastTime(shown), now = Math.min(Math.max(gone, from), to);
    part = Math.min(0.995, now / before.total);
    left = before.total - now > 4000 ? `about ${time(before.total - now)} left` : 'nearly there';
  }
  bar = shown >= 1 ? 1 : Math.max(bar, part);
  // (the light's solid part reaches this share of the bar; its 40px soft edge runs on ahead and off the end)
  fill.style.transform = `translateX(calc(${(bar - 1) * 100}% + ${(80 - bar * 40).toFixed(1)}px))`;
  { const n = made(); /* (a finished load made what it made, whatever was expected) */ if ((n > of && of) || (shown >= 1 && n)) of = n; count.textContent = `${Math.round(bar * 100)}%${n ? ` · ${n.toLocaleString('en')}${of ? ` of ${of.toLocaleString('en')}` : ''} assets` : ''}`; }
  if (clock) clock.textContent = shown >= 1 ? `${time(gone)}` : before ? `${time(gone)} so far · ${left}` : `${time(gone)} so far · first load here, so no estimate yet`;
  let doing = 0;
  for (let i = 0; i < STAGES.length; i++) if (shown >= STAGES[i][0]) doing = i;
  items.forEach((li, i) => { li.className = shown >= 1 || i < doing ? 'done' : i === doing ? 'doing' : ''; });
};
// (between steps, while the page's thread is free, the clock still runs)
const ticking = setInterval(show, 250);
show();

/** Says what is being made and how far through the whole load it is (0 to 1), then lets it be seen. */
export async function step(share: number, what: string) {
  const to = Math.max(shown, Math.min(1, share));
  if (to > shown) marks.push([to, performance.now() - began]);
  shown = to;
  unseen ||= document.hidden;
  { const rock = /^Building the rock \((\d+)/.exec(what); if (rock) rocks = Math.max(rocks, Number(rock[1])); else if (!/^(Saving the rock|Ready)/.test(what)) named.add(what); }
  label.textContent = what;
  show();
  // (no more than a pause every twentieth of a second: the pauses are not to be what the load waits on)
  if (performance.now() - paused < 50 && shown < 1) return;
  await breathe();
  paused = performance.now();
}

export async function loaded() {
  await step(1, 'Ready');
  over = true;
  clearInterval(ticking);
  // (a load that ran while the page was not shown is slowed by the browser and is not one to estimate from)
  if (!unseen) try { localStorage.setItem(KEY, JSON.stringify({ total: Math.round(performance.now() - began), assets: made(), marks: marks.map(([s, t]) => [s, Math.round(t)]) })); } catch { /* (no storage: no estimate next time) */ }
  (window as unknown as { loadAssets: number }).loadAssets = made();
  root.classList.add('full');
  await new Promise((r) => setTimeout(r, document.hidden ? 0 : 550));
  root.classList.add('done');
  setTimeout(() => { root.style.display = 'none'; }, 1200);
}

/** The load has stopped. Under the reason, in small type, is where it stopped and where in the code the fault was
 * raised: a phone has no console to read it from, so a picture of this screen is what there is to go on. */
export function failed(why: string, err?: unknown) {
  if (over) return;
  const at = `${label.textContent} · ${count.textContent} · ${time(performance.now() - began)}`;
  over = true; clearInterval(ticking); if (clock) clock.textContent = ''; root.classList.add('failed'); label.textContent = `Could not build the island: ${why}`; count.textContent = '';
  const stack = String((err as Error)?.stack ?? '').split('\n').filter((l) => l.trim() && !l.includes(String((err as Error)?.message ?? '\0'))).slice(0, 7).map((l) => l.trim().replace(/https?:\/\/[^ )]*\//g, '').replace(/^at /, '')).join('\n');
  const detail = document.createElement('pre');
  detail.id = 'load-detail'; detail.textContent = `${String((err as Error)?.name ?? '')}: ${String((err as Error)?.message ?? err ?? why)}\nat: ${at}\n${gpuNote()}\n${stack}`;
  label.after(detail);
}

/** A fault nothing caught (the load's own are `failed`): said in a small box at the foot of the screen, once,
 * with where in the code it was raised. */
let told = false;
export function fault(err: unknown) {
  // (a stray fault while loading does not stop the load: it is said, and the load goes on)
  if (root.classList.contains('failed')) return;
  if (told) return; told = true;
  const box = document.createElement('pre');
  box.id = 'fault';
  box.textContent = `Something went wrong: ${String((err as Error)?.message ?? err)}\n${String((err as Error)?.stack ?? '').split('\n').filter((l) => l.trim()).slice(0, 6).map((l) => l.trim().replace(/https?:\/\/[^ )]*\//g, '')).join('\n')}\n${gpuNote()}\n(tap to close)`;
  box.addEventListener('click', () => box.remove());
  document.body.appendChild(box);
}
addEventListener('error', (e) => fault(e.error ?? e.message));
addEventListener('unhandledrejection', (e) => fault(e.reason));

/** A plant's id as words: `golden-aspen` → `golden aspen`. */
export const words = (id: string) => id.replace(/-/g, ' ');
