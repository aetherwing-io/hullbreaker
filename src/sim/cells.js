import { hypot, clamp } from '../core/math.js';
import { TUNE } from './player.js';
const NEXT = { R: 'A', A: 'S', S: 'B', B: 'R' };

const RING = .95, SURE = 3, SOON = .5, AGAIN = .8, STAY = .3;
// "This one, now." From three metres off, or half a second before he'd touch it, a cell stays
// what it is and his shots go straight through it, also those already on their way. It goes
// on when he has left.
export const settled = (run, c) => c.hold > 0;
const touches = (p, c, x, y, r) => hypot(c.x - x, c.y - clamp(c.y, y + .3, y + p.h - .1)) < r + p.hw;
function nearly(p, c) {
  const d = hypot(c.x - p.x, c.y - p.y - .9); if (d < SURE || c.hold > 0 && d < SURE + 1) return true;
  // From his first step he counts as running: he will be, before he's there.
  if (d > 22) return false; const air = p.st === 'air', vx = p.on && Math.abs(p.vx) > 1 ? Math.sign(p.vx) * Math.max(TUNE.run, Math.abs(p.vx)) : p.vx;
  for (let t = .1; t <= SOON + .01; t += .1) if (touches(p, c, p.x + vx * t, p.y + (air ? p.vy * t - 31 * t * t : p.on ? 0 : p.vy * t), RING + .3)) return true;
  return false;
}

// Floating cells. A capsule ("cap") bobs in place and changes element when shot.
// A dropped cell tumbles, settles, and fades if it's ignored.
export function dropCell(run, x, y, el, o = {}) {
  if (el === '?') { const pool = 'RASB'.split('').filter(e => e !== run.adapted && !run.cells.includes(e)); el = run.rng.pick(pool.length ? pool : ['R', 'A', 'S', 'B']); }
  const c = { x, y, el, vx: o.vx ?? run.rng.range(-2, 2), vy: o.vy ?? 8, t: 0, cap: !!o.cap, loose: !!o.loose, life: o.life ?? (o.loose ? 5 : 16), swap: 0, h: .8 };
  c.x0 = x; c.y0 = y;
  run.pickups.push(c);
  return c;
}
export function stepCells(run, dt) {
  const p = run.p, able = p.st !== 'down' && !run.out; let at = null, bd = Infinity;
  for (const c of run.pickups) {
    c.t += dt; c.swap = Math.max(0, c.swap - dt); c.wait = Math.max(0, (c.wait || 0) - dt);
    if (c.cap && !c.heal) c.hold = able && nearly(p, c) ? .25 : Math.max(0, (c.hold || 0) - dt);
    if (c.heal) { c.y = c.y0 + Math.sin(c.t * 2.4) * .16; }
    else if (c.cap) { c.y = c.y0 + Math.sin(c.t * 2.2) * .22; }
    else if (c.seek && c.t > .5 && !full(run)) { // a gift: it hangs a moment, then comes to him
      const dx = p.x - c.x, dy = p.y + .9 - c.y, d = hypot(dx, dy) || 1, k = Math.min(1, 7 * dt), v = 9 + (c.t - .5) * 9;
      c.vx += (dx / d * v - c.vx) * k; c.vy += (dy / d * v - c.vy) * k; c.x += c.vx * dt; c.y += c.vy * dt; if (c.t > c.life) c.gone = true;
    }
    else {
      c.vy = Math.max(c.vy - 26 * dt, -7); c.vx *= 1 - 1.4 * dt;
      const g = run.T.ground(c.x, c.y + .1, .1);
      c.x += c.vx * dt; c.y += c.vy * dt;
      if (g && c.y < g.y + .75) { c.y = g.y + .75; c.vy = Math.abs(c.vy) > 5 ? -c.vy * .35 : 0; c.vx *= .9; }
      if (c.t > c.life) c.gone = true;
    }
    // His body, from boots to helmet, against the ring you see (view/shots.js).
    const on = !c.gone && able && !(c.loose && c.t < .35) && touches(p, c, p.x, p.y, RING);
    if (!on) { c.fill = Math.max(0, (c.fill || 0) - dt * 3); c.want = c.left = false; continue; }
    // Armor he has no room for waits for him. With a free slot, what he touches he takes.
    if (c.heal ? p.hp < TUNE.armor : !full(run)) { take(run, c); continue; }
    if (c.heal) continue;
    const d = hypot(c.x - p.x, c.y - p.y - .9); if (d < bd) { bd = d; at = c; }
  }
  // A full gun gives nothing away in passing. He has to stay in the ring, or press down in it.
  // Running through is not staying; hanging at the top of a jump is.
  for (const c of run.pickups) if (c !== at && c.fill > 0) c.fill = Math.max(0, c.fill - dt * 3);
  if (at) {
    if (p.held.down && !p.held.down0) { at.want = true; at.left = false; }
    const v = p.st === 'air' ? Math.abs(p.vx) : hypot(p.vx, p.vy); if (!at.left) at.fill = (at.fill || 0) + dt * (at.want ? 4 : clamp(1.3 - v / 4, 0, 1));
    if (at.fill >= STAY) take(run, at);
  }
  run.pickups = run.pickups.filter(c => !c.gone);
}
const full = run => run.cells.length > 1;
// How far the ring he stands in has filled, 0 to 1.
export const filled = c => clamp((c.fill || 0) / STAY, 0, 1);
// Which cell to give up: the one the titan has antibodies for, else the older.
export function spare(run, n = run.cells.length) {
  const i = run.adapted ? run.cells.slice(0, n).indexOf(run.adapted) : 0;
  return run.cells.splice(Math.max(0, i), 1)[0];
}
function take(run, c) {
  c.gone = true;
  if (c.heal) { run.heal(c.heal); run.emit('heal', { x: c.x, y: c.y }); return; }
  run.cells.push(c.el);
  // Whatever else he's standing in stays there until he has stepped out of it: a table full of cells is not a mill.
  for (const q of run.pickups) if (q !== c) { q.left = true; q.fill = 0; }
  let out = null;
  if (run.cells.length > 2) out = spare(run, run.cells.length - 1);
  run.emit('cell', { x: c.x, y: c.y, el: c.el, out });
  run.regun();
  run.heat = Math.min(3.99, run.heat + .04);
}
// Called by shots. True if the capsule soaked it up.
export function pokeCell(run, s) {
  for (const c of run.pickups) {
    if (!c.cap || c.wait > 0 || c.heal || settled(run, c)) continue;
    if (hypot(c.x - s.x, c.y - s.y) < .75 + (s.r || 0)) {
      c.el = NEXT[c.el]; c.swap = .42; c.wait = AGAIN;   // a beam lying on it would run through all four before he could read one
      run.emit('cycle', { x: c.x, y: c.y, el: c.el });
      return true;
    }
  }
  return false;
}
