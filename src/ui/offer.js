import { gunKey, gunSpec } from '../sim/guns/index.js';
import { spare } from '../sim/cells.js';
import { el, kick } from './dom.js';
import { capsule, cell, dose } from './hud.js';
import { save } from './save.js';
import { SIGN } from './glyphs.js';

// Beside a cell he could take: the pair it would leave him with, and that gun's
// name. It changes the moment the cell does. Only ever the nearest one.
// The first few times it's a sum: what he has, and this, make that.
const NEAR = 7.5, FAR = 9, SUMS = 3;
// What he'd hold. The same rule as taking it: a third cell pushes one out.
export function after(run, cell) {
  const cells = [...run.cells, cell]; if (cells.length > 2) spare({ cells, adapted: run.adapted }, cells.length - 1);
  return cells;
}
// Words beside a cell go on the side RIG isn't, if they fit there. was: the side now; w: how wide they are.
export const left = (p, c, q, was, w) => ((Math.abs(p.x - c.x) < .6 ? was : p.x > c.x) ? q.x > w : q.x > innerWidth - w);
export class Offer {
  constructor(root) { this.box = el('offer', `<div><span></span>${capsule()}<b></b></div>`); this.sum = this.box.querySelector('span'); this.cap = this.box.querySelector('.cap'); this.name = this.box.querySelector('b'); root.append(this.box); this.c = null; this.key = ''; }
  area(u) { return { left: this.q.x - (this.left ? this.w : 0), right: this.q.x + (this.left ? 0 : this.w), top: this.q.y - 1.6 * u, bottom: this.q.y + 1.6 * u }; }
  frame(run, quiet, screen) {
    const p = run.p, off = c => Math.hypot(c.x - p.x, c.y - p.y - .9);
    let best = null, bd = FAR;
    // His own cell, knocked loose, is for catching and not for reading about. A gift comes to him anyway.
    if (!quiet && p.st !== 'down') for (const c of run.pickups) { if (c.heal || c.loose || c.seek || c.gone) continue; const d = off(c) - (c === this.c ? FAR - NEAR : 0); if (d < Math.min(bd, NEAR)) { bd = d; best = c; } }
    const was = this.c; this.c = best; this.box.classList.toggle('on', !!best); if (!best) return;
    const cells = after(run, best.el), sum = !(save.taught.mix >= SUMS) && cells.length > 1, key = cells.join('') + '|' + run.adapted + sum;
    if (key !== this.key || best !== was) {
      const turned = best === was; this.key = key; this.sum.innerHTML = sum ? `${cell(cells[0])}${SIGN.plus}${cell(cells[1])}${SIGN.is}` : ''; this.box.classList.toggle('sum', sum); dose(this.cap, cells, run.adapted && cells.includes(run.adapted) ? run.adapted : null); this.name.textContent = gunSpec(gunKey(cells)).name; this.w = this.box.firstChild.offsetWidth * 1.3 + 20; if (turned) kick(this.box, 'turn');
    }
    const q = this.q = screen(best.x, best.y); q.y = Math.min(innerHeight * .93, Math.max(innerHeight * .1, q.y)); this.left = left(p, best, q, best === was && this.left, this.w); this.box.classList.toggle('left', this.left);
    this.box.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
  }
}
