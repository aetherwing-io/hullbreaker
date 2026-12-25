import { clamp } from '../core/math.js';
import { el } from './dom.js';
import { save } from './save.js';
import { CM, PADS } from './touch.js';

// Put the buttons where your thumbs are. Drag them on the live picture; it's
// remembered for this size of screen. Works with a finger, a pencil or a pointer.
export class Arrange {
  constructor(touch, sound) {
    this.touch = touch; this.sound = sound; this.drags = new Map();
    this.box = el('arrange', '<b>PUT THEM WHERE YOUR THUMBS ARE</b><div><button data-k="less">SMALLER</button><button data-k="more">BIGGER</button><button data-k="reset">RESET</button><button data-k="done">DONE</button></div>');
    const on = (t, f) => touch.root.addEventListener(t, e => { if (this.open) f(e); });
    on('pointerdown', e => {
      const b = e.target.closest?.('button'); if (b) { this.down = b; b.classList.add('dn'); return; }
      const x = e.clientX, y = e.clientY, k = PADS.map(k => [k, Math.hypot(x - touch.at[k].x, y - touch.at[k].y) / touch.at[k].r]).filter(q => q[1] < 1.5).sort((a, b) => a[1] - b[1])[0]?.[0];
      if (k && ![...this.drags.values()].some(d => d.k === k)) { this.drags.set(e.pointerId, { k, dx: x - touch.at[k].x, dy: y - touch.at[k].y }); touch.b[k].classList.add('grab'); }
    });
    on('pointermove', e => { const d = this.drags.get(e.pointerId); if (d) this.put(d.k, e.clientX - d.dx, e.clientY - d.dy); });
    const up = e => {
      const d = this.drags.get(e.pointerId); if (d) { this.drags.delete(e.pointerId); touch.b[d.k].classList.remove('grab'); save.put(); return; }
      const b = this.down; this.down = null; if (!b) return; b.classList.remove('dn'); if (e.type === 'pointerup' && b.contains(document.elementFromPoint(e.clientX, e.clientY))) this.act(b.dataset.k);
    };
    on('pointerup', up); on('pointercancel', up);
  }
  show(done) { this.open = this.touch.editing = true; this.done = done; this.touch.release(); this.touch.root.append(this.box); }
  hide() { this.open = this.touch.editing = false; this.drags.clear(); this.box.remove(); save.put(); this.done?.(); }
  // Each keeps to its own thumb's half: the half is how a touch knows what it's for.
  put(k, x, y) {
    const t = this.touch, a = t.at[k], near = a.near, r = a.r; x = near ? clamp(x, r, t.w / 2 - r * .5) : clamp(x, t.w / 2 + r * .5, t.w - r); y = clamp(y, r, t.h - r);
    t.mine[k] = [+((near ? x - t.pad.L : t.w - t.pad.R - x) / CM).toFixed(2), +((t.h - t.pad.B * .6 - y) / CM).toFixed(2)]; t.place();
  }
  act(k) {
    const t = this.touch, M = t.mine; this.sound?.ui?.(k === 'done' ? 'go' : 'move'); if (k === 'done') return this.hide();
    if (k === 'reset') for (const q in M) delete M[q]; else M.size = clamp(Math.round(((M.size || 1) + (k === 'more' ? .1 : -.1)) * 10) / 10, .7, 1.6);
    t.place(); save.put();
  }
}
