// The controls, drawn as keys in outline with a body under each cap, pressed in turn. They are shown twice: one at a
// time on the loading screen, and all together in a panel on the island (H, or the button at the top right).
// Every movement here is a CSS animation of `transform` or `opacity`, which the browser's compositor runs on its own,
// so the keys keep pressing and the cards keep turning while the page's thread is busy building the island.

import { params, TOUCH } from './settings';

/** One key: its label, when in the 2.8 s round it goes down (seconds), and how it is drawn. */
const key = (label: string, at = 0, kind = '') => `<span class="key ${kind}" style="--at:${at}s"><b>${label}</b></span>`;
const row = (...parts: string[]) => `<div class="ctl-row">${parts.join('')}</div>`;
const mouse = (kind: string) => `<span class="mouse ${kind}"><b><i></i></b></span>`;

type Control = { name: string; note: string; art: string };
// (on a screen worked by touch: the stick, the drag and the buttons of touch.ts)
const stick = (kind = '') => `<span class="tstick ${kind}"><i></i></span>`, tap = (label: string) => `<span class="tbtn">${label}</span>`;
const BY_TOUCH: Control[] = [
  { name: 'Walk', note: 'Put your left thumb down and push the way you want to go', art: row(stick()) },
  { name: 'Look around', note: 'Drag a finger anywhere on the right', art: row('<span class="arrow">◂</span>', '<span class="tswipe"><i></i></span>', '<span class="arrow">▸</span>') },
  { name: 'Run', note: 'Push the stick all the way out', art: row(stick('far')) },
  { name: 'Jump', note: 'The Jump button', art: row(tap('Jump')) },
  { name: 'Dive and surface', note: 'The Dive button, in deep water. Under water you swim where you look', art: row(tap('Dive')) },
  { name: 'First or third person', note: 'The View button', art: row(tap('View')) },
  { name: 'Either way up', note: 'Hold the phone upright or on its side', art: row('<span class="tphone"></span>') },
];
const BY_KEYS: Control[] = [
  { name: 'Walk', note: 'W A S D. The arrow keys walk and turn', art: row(key('W', 0)) + row(key('A', 0.7), key('S', 1.4), key('D', 2.1)) },
  { name: 'Look around', note: 'Click the island, then move the mouse', art: row('<span class="arrow">◂</span>', mouse('look'), '<span class="arrow">▸</span>') },
  { name: 'Run', note: 'Hold Shift while walking', art: row(key('Shift', 0, 'mid held'), key('W', 0.25, 'held')) },
  { name: 'Jump', note: 'Space', art: row(key('Space', 0, 'wide')) },
  { name: 'Dive and surface', note: 'C in deep water. Under water you swim where you look', art: row(key('C')) },
  { name: 'First or third person', note: 'V', art: row(key('V')) },
  { name: 'Camera distance', note: 'Scroll, in third person', art: row('<span class="arrow">▴</span>', mouse('wheel'), '<span class="arrow">▾</span>') },
  { name: 'Back to the start', note: 'R, if you get stuck', art: row(key('R')) },
  { name: 'Free the pointer', note: 'Esc', art: row(key('Esc', 0, 'mid')) },
  { name: 'Show the controls', note: 'H, at any time on the island', art: row(key('H')) },
];
const BY_HAND = TOUCH || params.has('touch'), CONTROLS = BY_HAND ? BY_TOUCH : BY_KEYS;
/** The picture's switches, which are for looking at how the island is drawn and are listed in the panel only. */
const PICTURE: [string, string][] = [['B', 'contact shade'], ['F', 'focus blur'], ['M', 'land mirrored in the water'], ['T', 'traced shadow']];

const card = (c: Control) => `<div class="ctl"><div class="ctl-art"><div class="ctl-tilt">${c.art}</div></div><div class="ctl-name">${c.name}</div><div class="ctl-note">${c.note}</div></div>`;

// The loading screen: the cards one on top of another, each shown for its turn. The turn is one animation shared by
// all of them and started later for each, so nothing here waits on a timer.
{
  const host = document.getElementById('load-keys');
  if (host) {
    const TURN = 3.6, n = CONTROLS.length, whole = TURN * n, share = 100 / n, fade = share * 0.1;
    const style = document.createElement('style');
    style.textContent = `@keyframes ctl-turn { 0% { opacity: 0; } ${fade.toFixed(2)}%, ${(share - fade).toFixed(2)}% { opacity: 1; } ${share.toFixed(2)}%, 100% { opacity: 0; } }
      @keyframes ctl-dot { 0%, ${share.toFixed(2)}% { opacity: 1; } ${(share + 0.01).toFixed(2)}%, 100% { opacity: .25; } }`;
    document.head.appendChild(style);
    host.innerHTML = `<h2>Controls</h2><div class="ctl-stack">${CONTROLS.map(card).join('')}</div><div class="ctl-dots">${CONTROLS.map(() => '<i></i>').join('')}</div>`;
    host.querySelectorAll<HTMLElement>('.ctl-stack > .ctl').forEach((el, i) => { el.style.animation = `ctl-turn ${whole}s linear ${(i * TURN).toFixed(2)}s infinite both`; });
    host.querySelectorAll<HTMLElement>('.ctl-dots > i').forEach((el, i) => { /* (no fill before its turn: a dot whose turn has not come is dim) */ el.style.animation = `ctl-dot ${whole}s step-end ${(i * TURN).toFixed(2)}s infinite`; });
  }
}

// On the island: a button and the H key open a panel of all of them. H or Esc, or a click off the panel, closes it.
{
  const button = document.createElement('button');
  button.id = 'keys-button'; button.type = 'button'; button.innerHTML = 'Controls <kbd>H</kbd>';
  const panel = document.createElement('div');
  panel.id = 'keys'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Controls');
  panel.innerHTML = `<div id="keys-box"><header><h2>Controls</h2><button type="button" id="keys-close">Close <kbd>H</kbd></button></header>
    <div id="keys-grid">${CONTROLS.map(card).join('')}</div>
    ${BY_HAND ? '' : `<p id="keys-more">The picture: ${PICTURE.map(([k, what]) => `<kbd>${k}</kbd> ${what}`).join(' · ')}</p>`}</div>`;
  document.body.append(button, panel);
  const set = (open: boolean) => { panel.classList.toggle('open', open); button.blur(); };
  button.addEventListener('click', () => set(!panel.classList.contains('open')));
  panel.addEventListener('click', (ev) => { if (ev.target === panel || (ev.target as HTMLElement).closest('#keys-close')) set(false); });
  addEventListener('keydown', (ev) => {
    if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.code === 'KeyH') set(!panel.classList.contains('open'));
    else if (ev.code === 'Escape' || ev.code === 'KeyO') set(false);
  });
}

export {};
