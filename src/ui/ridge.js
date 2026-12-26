import { save } from './save.js';
import { FIRST } from '../levels/beasts.js';
import { MENU } from '../core/finale.js';

// Which monster he means, and how he gets from one to the next: left and right, pad or keys (Menu.side), a swipe, or the names
// at the foot of the title. For whoever has beaten the titan; before that there's one monster, and nothing says there are more.
const FAR = 48, SOON = 700;   // a swipe: at least so many px, in at most so many ms, and clearly sideways
export class Ridge {
  // onTurn(by): he wants the next one. by: 1 to the right, -1 to the left.
  constructor(root, onTurn) {
    this.who = FIRST; this.swiped = -1e9; if (!MENU) return; let at = null;
    root.addEventListener('touchstart', e => { const t = e.touches; at = t.length === 1 ? { x: t[0].clientX, y: t[0].clientY, t: performance.now() } : null; }, { passive: true });
    root.addEventListener('touchcancel', () => { at = null; });
    root.addEventListener('touchend', e => { const a = at, t = e.changedTouches[0]; at = null; if (!a || !t || performance.now() - a.t > SOON) return; const dx = t.clientX - a.x, dy = t.clientY - a.y; if (Math.abs(dx) < FAR || Math.abs(dx) < 1.6 * Math.abs(dy)) return; if (e.cancelable) e.preventDefault(); this.swiped = performance.now(); onTurn(dx < 0 ? 1 : -1); });
    root.addEventListener('click', e => { if (performance.now() - this.swiped < 400) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);   // a swipe across a row doesn't press it: no click after it, and if one comes all the same it goes nowhere
  }
  get list() { const L = save.beasts(); return MENU && save.done ? L : L.slice(0, 1); }
  get beast() { return this.list.find(b => b.id === this.who) || this.list[0]; }
  back() { this.who = save.who; this.who = this.beast.id; }   // to the one he was last at, if it's open
  get at() { return this.list.indexOf(this.beast); }
  // Side by side, as they stand along the ridge: at either end there's no further.
  turn(by) { const L = this.list, n = this.at + by; if (n < 0 || n >= L.length) return false; this.who = save.who = L[n].id; save.put(); return true; }
}
