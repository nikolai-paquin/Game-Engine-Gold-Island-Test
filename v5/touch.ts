// Controls for a screen worked by touch: the left thumb moves, the right looks, and three buttons do the rest.
//
// A thumb put down on the left half of the screen gets a stick under it, wherever it lands (so it works the same
// held upright or on its side, and for any size of hand): pushed a little it walks, pushed to its edge it runs.
// A finger dragged anywhere else turns the head. The buttons are at the lower right: jump, dive or surface (shown
// only in water deep enough to swim), and first or third person. The walker itself is worked as the keyboard works
// it (player.ts): the stick holds its keys down, and the buttons press them.
import type { Player } from './player';

const REACH = 56;

export function touchControls(player: Player) {
  const root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML = `<div id="touch-stick"><i></i></div><div id="touch-buttons"><button type="button" data-do="view" aria-label="First or third person">View</button><button type="button" data-do="dive" aria-label="Dive or surface" hidden>Dive</button><button type="button" data-do="jump" aria-label="Jump">Jump</button></div><div id="touch-hint">Left thumb to walk · drag to look</div>`;
  document.body.appendChild(root);
  const stick = root.querySelector<HTMLElement>('#touch-stick')!, knob = stick.querySelector<HTMLElement>('i')!, hint = root.querySelector<HTMLElement>('#touch-hint')!;
  const dive = root.querySelector<HTMLElement>('[data-do="dive"]')!;

  let moving = -1, looking = -1, ox = 0, oy = 0, lx = 0, ly = 0;
  const keys = ['w', 'a', 's', 'd', 'shift'] as const;
  const push = (x: number, y: number) => {
    // (x, y: how far the stick is pushed, each -1 to 1; eight ways, as the keys go, and a run at its edge)
    const far = Math.hypot(x, y);
    const want = { w: y < -0.38, s: y > 0.38, a: x < -0.38, d: x > 0.38, shift: far > 0.92 };
    for (const k of keys) player.hold(k, far > 0.2 && want[k]);
  };
  const letGo = () => { moving = -1; push(0, 0); stick.classList.remove('on'); knob.style.transform = ''; };

  root.addEventListener('pointerdown', (ev) => {
    if ((ev.target as HTMLElement).closest('button')) return;
    ev.preventDefault();
    hint.classList.add('gone');
    try { root.setPointerCapture(ev.pointerId); } catch { /* (a pointer that is already gone) */ }
    if (moving < 0 && ev.clientX < innerWidth * 0.5) {
      moving = ev.pointerId; ox = ev.clientX; oy = ev.clientY;
      stick.style.left = `${ox}px`; stick.style.top = `${oy}px`; stick.classList.add('on');
    } else if (looking < 0) { looking = ev.pointerId; lx = ev.clientX; ly = ev.clientY; }
  });
  root.addEventListener('pointermove', (ev) => {
    if (ev.pointerId === moving) {
      let dx = ev.clientX - ox, dy = ev.clientY - oy;
      const far = Math.hypot(dx, dy);
      if (far > REACH) { dx *= REACH / far; dy *= REACH / far; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      push(dx / REACH, dy / REACH);
    } else if (ev.pointerId === looking) {
      // (a turn of the head for a drag across about two thirds of a phone's width)
      const k = 0.0052;
      player.yaw -= (ev.clientX - lx) * k; player.pitch = Math.min(1.35, Math.max(-1.35, player.pitch - (ev.clientY - ly) * k));
      lx = ev.clientX; ly = ev.clientY;
    }
  });
  const up = (ev: PointerEvent) => { if (ev.pointerId === moving) letGo(); else if (ev.pointerId === looking) looking = -1; };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('lostpointercapture', up);
  // (a page that is left with a thumb down must not walk on by itself)
  addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); looking = -1; } });
  root.addEventListener('contextmenu', (ev) => ev.preventDefault());

  const key = (k: string) => dispatchEvent(new KeyboardEvent('keydown', { key: k }));
  for (const b of root.querySelectorAll<HTMLElement>('button')) {
    const what = b.dataset.do!;
    b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); hint.classList.add('gone'); b.classList.add('down'); if (what === 'jump') player.hold(' ', true); else key(what === 'dive' ? 'c' : 'v'); });
    const off = () => { b.classList.remove('down'); if (what === 'jump') player.hold(' ', false); };
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
  }
  // (the dive button is there only while there is water to dive in, and says which way it goes)
  setInterval(() => { dive.hidden = !player.swimming; dive.textContent = player.dived ? 'Surface' : 'Dive'; }, 300);
}
