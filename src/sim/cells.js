import { hypot, clamp } from '../core/math.js';
const NEXT = { R: 'A', A: 'S', S: 'B', B: 'R' };

const RING = .95, SURE = 3;
// Close enough to read what it would make: from here on it stays what it is, and his
// shots go straight through it.
export const settled = (run, c) => hypot(c.x - run.p.x, c.y - run.p.y - .9) < SURE;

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
  const p = run.p;
  for (const c of run.pickups) {
    c.t += dt; c.swap = Math.max(0, c.swap - dt);
    if (c.heal) { c.y = c.y0 + Math.sin(c.t * 2.4) * .16; }
    else if (c.cap) { c.y = c.y0 + Math.sin(c.t * 2.2) * .22; }
    else if (c.seek && c.t > .5) { // a gift: it hangs a moment, then comes to him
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
    // What he touches, he takes, from boots to helmet: his body against the ring you see (view/shots.js).
    const near = hypot(c.x - p.x, c.y - clamp(c.y, p.y + .3, p.y + p.h - .1)) < RING + p.hw;
    if (!c.gone && p.st !== 'down' && !run.out && !(c.loose && c.t < .35) && near) take(run, c);
  }
  run.pickups = run.pickups.filter(c => !c.gone);
}
// Which cell to give up: the one the titan has antibodies for, else the older.
export function spare(run, n = run.cells.length) {
  const i = run.adapted ? run.cells.slice(0, n).indexOf(run.adapted) : 0;
  return run.cells.splice(Math.max(0, i), 1)[0];
}
function take(run, c) {
  c.gone = true;
  if (c.heal) { run.heal(c.heal); run.emit('heal', { x: c.x, y: c.y }); return; }
  run.cells.push(c.el);
  let out = null;
  if (run.cells.length > 2) out = spare(run, run.cells.length - 1);
  run.emit('cell', { x: c.x, y: c.y, el: c.el, out });
  run.regun();
  run.heat = Math.min(3.99, run.heat + .04);
}
// Called by shots. True if the capsule soaked it up.
export function pokeCell(run, s) {
  for (const c of run.pickups) {
    if (!c.cap || c.swap > 0 || c.heal || settled(run, c)) continue;
    if (hypot(c.x - s.x, c.y - s.y) < .75 + (s.r || 0)) {
      c.el = NEXT[c.el]; c.swap = .42;
      run.emit('cycle', { x: c.x, y: c.y, el: c.el });
      return true;
    }
  }
  return false;
}
