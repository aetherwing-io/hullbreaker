import { gunKey, gunSpec } from '../sim/guns/index.js';
import { spare, inReach } from '../sim/cells.js';
import { el, kick } from './dom.js';
import { capsule, cell, dose } from './hud.js';
import { save } from './save.js';
import { SIGN, glyph, turn } from './glyphs.js';
import { Berth, busy } from './room.js';

// Beside a cell he could take: the pair it would leave him with, and that gun's
// name. It changes the moment the cell does. Only ever the nearest one.
// It's always a sum, and a big one: this half, and this, make that. Before his very first it ends in a question mark.
// With a full gun one half has to go. Which one, he sees before he presses: it's in front of the one that stays, goes
// grey and falls. Taking it needs a key then, and that stands under the row while he's close enough for it to work, until he's used it once.
const NEAR = 7.5, FAR = 9, UP = 6.4;
// What he'd hold. The same rule as taking it: a third cell pushes one out (cells.out).
export function after(run, cell) {
  const cells = [...run.cells, cell]; if (cells.length > 2) cells.out = spare({ cells, adapted: run.adapted }, cells.length - 1);
  return cells;
}
// Words beside a cell go on the side RIG isn't, if they fit there. was: the side now; w: how wide they are.
export const left = (p, c, q, was, w) => ((Math.abs(p.x - c.x) < .6 ? was : p.x > c.x) ? q.x > w : q.x > innerWidth - w);
export class Offer {
  constructor(root, input) { this.input = input; this.box = el('offer', `<div><span></span>${capsule()}<b></b><em></em></div>`); this.hint = this.box.querySelector('em'); this.sum = this.box.querySelector('span'); this.cap = this.box.querySelector('.cap'); this.name = this.box.querySelector('b'); root.append(this.box); this.c = null; this.key = ''; this.push = 0; this.berth = new Berth(); }
  // Where the words are, in pixels, or would be in another of its places (room.js). u: one rem.
  area(u, i = this.berth.i) { const l = this.side !== !!(i & 1), y = this.q.y - (i & 2 ? UP * u : 0) + this.push; return { left: l ? this.q.x - this.w : this.q.x + 4 * u, right: l ? this.q.x - 4 * u : this.q.x + this.w, top: y - 2.7 * u, bottom: y + (this.ask ? 6 : 2.7) * u }; }
  // said: where the titan's words are, if he's talking. A row that would lie in them hangs just below them instead.
  frame(run, quiet, screen, dt, u, said) {
    const p = run.p, off = c => Math.hypot(c.x - p.x, c.y - p.y - .9);
    let best = null, bd = FAR;
    // His own cell, knocked loose, is for catching and not for reading about. A gift comes to him anyway.
    if (!quiet && p.st !== 'down') for (const c of run.pickups) { if (c.heal || c.loose || c.seek || c.gone) continue; const d = off(c) - (c === this.c ? FAR - NEAR : 0); if (d < Math.min(bd, NEAR)) { bd = d; best = c; } }
    const was = this.c; this.c = best; this.box.classList.toggle('on', !!best); if (!best) return;
    const cells = after(run, best.el), sum = cells.length > 1, first = sum && !save.taught.fuse, dead = c => c === run.adapted, out = best.lock ? null : cells.out, ask = this.ask = run.cells.length > 1 && !save.taught.take && !best.lock && !best.gift, how = this.input.scheme, key = cells.join('') + '|' + run.adapted + sum + first + out + ask + how;
    if (key !== this.key || best !== was) {
      const turned = best === was; this.key = key; this.box.classList.toggle('full', !!out); this.sum.innerHTML = sum ? `${out ? `<i class="goes">${cell(out, 'a', dead(out))}</i>` : ''}${cell(cells[0], 'a', dead(cells[0]))}${SIGN.plus}${cell(cells[1], 'b', dead(cells[1]))}${SIGN.is}` : ''; this.box.classList.toggle('sum', sum); this.hint.innerHTML = ask ? `${glyph(this.input, 'down')}${how === 'touch' || how === 'pad' ? turn(180) : ''}<i>TAKE IT</i>` : ''; dose(this.cap, cells, run.adapted && cells.includes(run.adapted) ? run.adapted : null); this.name.textContent = first ? '?' : gunSpec(gunKey(cells)).name; this.box.classList.toggle('first', first); this.full = this.box.firstChild.offsetWidth; if (turned) kick(this.box, 'turn');
    }
    this.box.classList.toggle('here', ask && inReach(p, best));
    const q = this.q = screen(best.x, best.y); q.y = Math.min(innerHeight * .93, Math.max(innerHeight * .1, q.y));
    const room = Math.max(q.x, innerWidth - q.x) - 5.4 * u, k = Math.max(.6, Math.min(1, Math.floor(room / this.full * 20) / 20)); this.w = this.full * k + 5.4 * u; if (k !== this.k) { this.k = k; this.box.firstChild.style.scale = k; }   // a long name beside a bubble in the middle of a phone
    this.side = left(p, best, q, best === was && this.side, this.w);
    const B = this.berth; this.push = 0;
    B.settle(run, dt, screen, i => this.area(u, i), best !== was);
    if (said && best) for (const i of [B.i, B.i ^ 1]) {
      this.push = 0; const a = this.area(u, i), d = said.bottom - a.top + .5 * u; if (!(a.left < said.right && a.right > said.left && a.top < said.bottom && d > 0)) { if (i === B.i) break; continue; }
      this.push = d; const c = this.area(u, i); if (d < 12 * u && c.left > 0 && c.right < innerWidth && c.bottom < innerHeight * .9 && !busy(run, screen, c)) { B.i = i; break; } this.push = 0;
    }
    this.left = this.side !== !!(B.i & 1); this.box.classList.toggle('left', this.left); this.box.classList.toggle('up', B.i > 1); this.box.classList.toggle('dim', B.dim && run.cells.length > 1);   // with room in his gun this is the one thing he should see, whoever sleeps behind it
    this.box.firstChild.style.translate = this.push ? `0 ${this.push.toFixed(1)}px` : '';
    this.box.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
  }
}
