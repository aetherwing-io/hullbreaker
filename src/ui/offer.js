import { gunKey, gunSpec } from '../sim/guns/index.js';
import { spare, inReach, alone } from '../sim/cells.js';
import { el, kick } from './dom.js';
import { capsule, cell, dose } from './hud.js';
import { save } from './save.js';
import { SIGN, glyph, turn } from './glyphs.js';
import { Berth, busy } from './room.js';

// Beside a cell he could take: the pair it would leave him with, and that gun's
// name. It changes the moment the cell does. Only ever the nearest one.
// It's always a sum, and a big one: this half, and this, make that. Before his very first it ends in a question mark.
// With a full gun one half has to go. Which one, he sees before he presses: it's in front of the one that stays, goes
// grey and falls. Taking it needs a key then, and that stands under the row whenever he's close enough for it to work.
//
// How loud it is. All of that, and big, is for a gun he has never had, and only while nobody is after him. In a fight, and for a gun he
// knows, it's what he'd hold and its name, small, at the ring; beside a boss on the side where the picture ends, and only from close by.
// And there's nothing at all
//   for the gun he has already,
//   for a ring he can't get at from where he stands: a floor in between, or more than a jump up,
//   for one he has read about and left behind, with a full gun. If he goes right up to it, he's told again.
const NEAR = 7.5, FAR = 9, UP = 6.4, BESIDE = 4.5, JUMP = 6.6, READ = .8, CALM = 1.5, SOON = .18;
// Can he get at it from the floor at `base`?
function open(run, c, base) {
  const p = run.p, up = c.y - base; if (inReach(p, c)) return true; if (up > JUMP) return false;
  if (up < -.2) { const g = run.T.ground(c.x, base + .3); return !g || g.y < c.y + .1; }
  return up < 2.5 || run.sees(p.x, base + 1, p.x, c.y) || run.sees(c.x, base + 1, c.x, c.y);
}
// What he'd hold. The same rule as taking it: a third cell pushes one out (cells.out).
export function after(run, cell) {
  const cells = [...run.cells, cell]; if (cells.length > 2) cells.out = spare({ cells, adapted: run.adapted }, cells.length - 1);
  return cells;
}
// Words beside a cell go on the side RIG isn't, if they fit there. was: the side now; w: how wide they are.
export const left = (p, c, q, was, w) => ((Math.abs(p.x - c.x) < .6 ? was : p.x > c.x) ? q.x > w : q.x > innerWidth - w);
export class Offer {
  constructor(root, input) { this.input = input; this.box = el('offer', `<div><span></span>${capsule()}<b></b><em></em></div>`); this.hint = this.box.querySelector('em'); this.sum = this.box.querySelector('span'); this.cap = this.box.querySelector('.cap'); this.name = this.box.querySelector('b'); root.append(this.box); this.c = null; this.key = ''; this.push = 0; this.berth = new Berth(); this.hot = 0; this.read = new WeakMap(); }
  // Where the words are, in pixels, or would be in another of its places (room.js). u: one rem.
  area(u, i = this.berth.i) { const l = this.side !== !!(i & 1), y = this.q.y - (i & 2 ? UP * u : 0) + this.push; const h = this.small ? 1.4 : 2.7; return { left: l ? this.q.x - this.w : this.q.x + 4 * u, right: l ? this.q.x - 4 * u : this.q.x + this.w, top: y - h * u, bottom: y + (this.ask ? h + 3 : h) * u }; }
  // quiet: true, nothing at all. 'key': a moment without words, so only the key itself, and only where it works.
  // said: where the titan's words are, if he's talking. A row that would lie in them hangs just below them instead.
  frame(run, quiet, screen, dt, u, said) {
    const p = run.p, off = c => Math.hypot(c.x - p.x, c.y - p.y - .9);
    let best = null, bd = FAR; const full = run.cells.length > 1, now = gunKey(run.cells), boss = run.boss && !run.boss.done, base = this.base = p.st === 'air' ? Math.min(this.base ?? p.y, p.y) : p.y;
    this.hot = alone(run) ? Math.max(0, this.hot - dt) : CALM;
    // His own cell, knocked loose, is for catching and not for reading about. A gift comes to him anyway.
    const bare = quiet === 'key'; if (quiet !== true && p.st !== 'down') for (const c of run.pickups) {
      if (c.heal || c.loose || c.seek || c.gone || bare && !(full && inReach(p, c))) continue; const o = off(c), r = this.read.get(c); if (r && o > FAR && r.t > READ) r.past = r.key;
      const d = o - (c === this.c ? FAR - NEAR : 0); if (d >= Math.min(bd, boss ? BESIDE : NEAR)) continue;
      const key = gunKey(after(run, c.el)); if (full && key === now || !open(run, c, base) || full && r?.past === key && !inReach(p, c)) continue; bd = d; best = c;
    }
    const was = this.c; this.c = best; this.told = false; if (!best) { this.box.classList.remove('on'); return; }
    const cells = after(run, best.el), pair = gunKey(cells), first = !save.taught.fuse, small = this.small = bare || !!boss || !first && (this.hot > 0 || !!save.guns[pair] || this.read.get(best)?.past === pair || this.read.get(best)?.tight === pair), sum = !small, dead = c => c === run.adapted, out = best.lock ? null : cells.out;
    // The key, whenever it works. And until he has used it: that he has to jump first, if it hangs over his head.
    const ask = this.ask = full && !best.lock && !best.gift, near = ask && inReach(p, best), new_ = bare ? false : ask ? !save.taught.take : !(save.taught.fuse > 2), hop = !near && !best.lock && new_ && p.on && Math.abs(best.x - p.x) < 2.2 && best.y > p.y + (ask ? 1.6 : p.h + .8), how = this.input.scheme, key = cells.join('') + '|' + run.adapted + bare + small + first + out + ask + new_ + hop + how;
    const r = this.read.get(best); if (r?.key === pair) r.t += dt; else this.read.set(best, { key: pair, t: 0, past: r?.past, tight: r?.tight });
    if (key !== this.key || best !== was) {
      const turned = best === was; this.key = key; this.box.classList.toggle('full', !!out && sum); this.box.classList.toggle('lite', small); this.box.classList.toggle('bare', bare); this.sum.innerHTML = sum ? `${out ? `<i class="goes">${cell(out, 'a', dead(out))}</i>` : ''}${cell(cells[0], 'a', dead(cells[0]))}${SIGN.plus}${cell(cells[1], 'b', dead(cells[1]))}${SIGN.is}` : ''; this.box.classList.toggle('sum', sum); const down = `${glyph(this.input, 'down')}${how === 'touch' || how === 'pad' ? turn(180) : ''}`; this.hint.innerHTML = hop ? glyph(this.input, 'jump') + (ask ? `<i>THEN</i>${down}` : '') : ask ? down + (new_ ? '<i>TAKE IT</i>' : '') : ''; dose(this.cap, cells, run.adapted && cells.includes(run.adapted) ? run.adapted : null); this.name.textContent = first ? '?' : gunSpec(gunKey(cells)).name; this.box.classList.toggle('first', first); this.full = this.box.firstChild.offsetWidth; if (turned) kick(this.box, 'turn');
    }
    if (best !== was) this.due = small ? SOON : 0; this.due -= dt; this.box.classList.toggle('on', this.due <= 0 || near);   // not for every ring he runs past
    this.told = near || hop; this.box.classList.toggle('here', this.told);
    const q = this.q = screen(best.x, best.y); q.y = Math.min(innerHeight * .93, Math.max(innerHeight * .1, q.y));
    const room = Math.max(q.x, innerWidth - q.x) - 5.4 * u, k = Math.max(.6, Math.min(1, Math.floor(room / this.full * 20) / 20)); this.w = this.full * k + 5.4 * u; if (k !== this.k) { this.k = k; this.box.firstChild.style.scale = k; }   // a long name beside a bubble in the middle of a phone
    this.side = boss ? (q.x < innerWidth / 2 ? q.x > this.w : innerWidth - q.x < this.w) : left(p, best, q, best === was && this.side, this.w);
    const B = this.berth; this.push = 0;
    B.settle(run, dt, screen, i => this.area(u, i), best !== was);
    if (said && best) for (const i of [B.i, B.i ^ 1]) {
      this.push = 0; const a = this.area(u, i), d = said.bottom - a.top + .5 * u; if (!(a.left < said.right && a.right > said.left && a.top < said.bottom && d > 0)) { if (i === B.i) break; continue; }
      this.push = d; const c = this.area(u, i); if (d < 12 * u && c.left > 0 && c.right < innerWidth && c.bottom < innerHeight * .9 && !busy(run, screen, c)) { B.i = i; break; } this.push = 0;
    }
    if (B.dim && full && !small) this.read.get(best).tight = pair;   // no room for a big one here: then a small one, and it stays small
    this.left = this.side !== !!(B.i & 1); this.box.classList.toggle('left', this.left); this.box.classList.toggle('up', B.i > 1); this.box.classList.toggle('dim', B.dim && run.cells.length > 1);   // with room in his gun this is the one thing he should see, whoever sleeps behind it
    this.box.firstChild.style.translate = this.push ? `0 ${this.push.toFixed(1)}px` : '';
    this.box.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
  }
}
