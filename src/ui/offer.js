import { gunKey, gunSpec } from '../sim/guns/index.js';
import { spare, inReach } from '../sim/cells.js';
import { el, kick } from './dom.js';
import { capsule, cell, dose } from './hud.js';
import { save } from './save.js';
import { SIGN, glyph, turn } from './glyphs.js';
import { Berth } from './room.js';

// Beside a cell he could take: the pair it would leave him with, and that gun's
// name. It changes the moment the cell does. Only ever the nearest one.
// The first few times it's a sum: what he has, and this, make that. With a full gun it takes a
// key, and that stands under it until he's used it once.
const NEAR = 7.5, FAR = 9, SUMS = 3, UP = 4.4;
// What he'd hold. The same rule as taking it: a third cell pushes one out.
export function after(run, cell) {
  const cells = [...run.cells, cell]; if (cells.length > 2) spare({ cells, adapted: run.adapted }, cells.length - 1);
  return cells;
}
// Words beside a cell go on the side RIG isn't, if they fit there. was: the side now; w: how wide they are.
export const left = (p, c, q, was, w) => ((Math.abs(p.x - c.x) < .6 ? was : p.x > c.x) ? q.x > w : q.x > innerWidth - w);
export class Offer {
  constructor(root, input) { this.input = input; this.box = el('offer', `<div><span></span>${capsule()}<b></b><em></em></div>`); this.hint = this.box.querySelector('em'); this.sum = this.box.querySelector('span'); this.cap = this.box.querySelector('.cap'); this.name = this.box.querySelector('b'); root.append(this.box); this.c = null; this.key = ''; this.berth = new Berth(); }
  // Where the words are, in pixels, or would be in another of its places (room.js). u: one rem.
  area(u, i = this.berth.i) { const l = this.side !== !!(i & 1), y = this.q.y - (i & 2 ? UP * u : 0); return { left: l ? this.q.x - this.w : this.q.x + 4 * u, right: l ? this.q.x - 4 * u : this.q.x + this.w, top: y - 1.6 * u, bottom: y + (this.ask ? 4.6 : 1.6) * u }; }
  frame(run, quiet, screen, dt, u) {
    const p = run.p, off = c => Math.hypot(c.x - p.x, c.y - p.y - .9);
    let best = null, bd = FAR;
    // His own cell, knocked loose, is for catching and not for reading about. A gift comes to him anyway.
    if (!quiet && p.st !== 'down') for (const c of run.pickups) { if (c.heal || c.loose || c.seek || c.gone) continue; const d = off(c) - (c === this.c ? FAR - NEAR : 0); if (d < Math.min(bd, NEAR)) { bd = d; best = c; } }
    const was = this.c; this.c = best; this.box.classList.toggle('on', !!best); if (!best) return;
    const cells = after(run, best.el), sum = !(save.taught.mix >= SUMS) && cells.length > 1, ask = this.ask = run.cells.length > 1 && !save.taught.take && !best.lock, how = this.input.scheme, key = cells.join('') + '|' + run.adapted + sum + ask + how;
    if (key !== this.key || best !== was) {
      const turned = best === was; this.key = key; this.sum.innerHTML = sum ? `${cell(cells[0])}${SIGN.plus}${cell(cells[1])}${SIGN.is}` : ''; this.box.classList.toggle('sum', sum); this.hint.innerHTML = ask ? `${glyph(this.input, 'down')}${how === 'touch' || how === 'pad' ? turn(180) : ''}<i>TAKE IT</i>` : ''; dose(this.cap, cells, run.adapted && cells.includes(run.adapted) ? run.adapted : null); this.name.textContent = gunSpec(gunKey(cells)).name; this.w = this.box.firstChild.offsetWidth * 1.3 + 20; if (turned) kick(this.box, 'turn');
    }
    this.box.classList.toggle('here', ask && inReach(p, best));
    const q = this.q = screen(best.x, best.y); q.y = Math.min(innerHeight * .93, Math.max(innerHeight * .1, q.y)); this.side = left(p, best, q, best === was && this.side, this.w);
    const B = this.berth; B.settle(run, dt, screen, i => this.area(u, i), best !== was); this.left = this.side !== !!(B.i & 1); this.box.classList.toggle('left', this.left); this.box.classList.toggle('up', B.i > 1); this.box.classList.toggle('dim', B.dim);
    this.box.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
  }
}
