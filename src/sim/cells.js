import { hypot, clamp } from '../core/math.js';
import { TUNE } from './player.js';
export const NEXT = { R: 'A', A: 'S', S: 'B', B: 'R' };

const RING = .95, SURE = 3, SOON = .5, AGAIN = .8, HELD = 1.6, WAIT = .2, EARLY = .2, SLOW = .25, DARK = .85, LOOK = .5;
// "This one, now." From three metres off, or half a second before he'd touch it, a cell stays
// what it is and his shots go straight through it, also those already on their way. It goes
// on when he has left.
export const settled = (run, c) => c.hold > 0 || !!c.keep;
const touches = (p, c, x, y, r) => hypot(c.x - x, c.y - clamp(c.y, y + .3, y + p.h - .1)) < r + p.hw;
// Close enough for the key, and the arrow and the label show it exactly then. As tall as he stands: the
// key itself makes him duck, and that mustn't take him out from under it. People stop beside a ring, not
// in it: standing, he reaches further. On the run he doesn't, or every slide near one would cost him his gun.
// more: a ring bobs, so the key goes a hand further than what's shown.
export const inReach = (p, c, more = 0) => !c.lock && !c.same && hypot(c.x - p.x, c.y - clamp(c.y, p.y + .3, p.y + 1.6)) < RING + (p.on && Math.abs(p.vx) < 3 ? 1 : .3) + p.hw + more;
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
  const c = { x, y, el, vx: o.vx ?? run.rng.range(-2, 2), vy: o.vy ?? 8, t: 0, cap: !!o.cap, loose: !!o.loose, life: o.life ?? (o.loose ? 5 : 16), swap: 0, h: .8, base: undefined, sink: 0 };
  c.x0 = x; c.y0 = y;
  run.pickups.push(c);
  return c;
}
// What floats belongs to the floor under it. When that has gone for good, it doesn't stay hanging where nobody can get it any
// more: after a moment it sinks to the next one below. Plates that grow back keep theirs, and over an abyss it stays.
const OVER = 1.5, DEEP = 26, SINK = 5;
function settle(run, c, dt) {
  const T = run.T; if (c.base === undefined) { const g = T.ground(c.x, c.y0, .3); c.base = g && c.y0 - g.y < 7 ? g.o : null; }
  if (!c.base || c.base.live || c.base.loose < 60) return;
  if ((c.sink += dt) < .5) return; const g = T.ground(c.x, c.y0, .1); if (!g || c.y0 - g.y > DEEP || run.tide && g.y < run.tide.y) return;
  if (c.y0 > g.y + OVER) c.y0 = Math.max(g.y + OVER, c.y0 - SINK * dt); else { c.base = g.o; c.sink = 0; }
}
export function stepCells(run, dt) {
  const p = run.p, able = p.st !== 'down' && !run.out; let at = null, bd = Infinity;
  if (run.fusing > 0 && (run.fusing -= dt) <= 0) run.slow = 1;
  for (const c of run.pickups) {
    c.t += dt; c.swap = Math.max(0, c.swap - dt); c.wait = Math.max(0, (c.wait || 0) - dt); if (c.wait < HELD - AGAIN && run.time - c.lit > .25) c.wait = 0;
    c.same = !c.heal && full(run) && c.el === run.cells[Math.max(0, run.adapted ? run.cells.indexOf(run.adapted) : 0)];   // it would push out its own kind: nothing to be had, so no arrow and no key
    if (c.lock) { c.y = c.y0; continue; }   // it holds a gate shut (sim/lock.js)
    // The first one of his life isn't left behind: jump past it, and it comes after him.
    if (c.come && able && (c.gift || !full(run)) && p.x > c.x + .6 && p.x < c.x + 12) { c.cap = c.come = false; c.seek = true; c.t = 1; c.life = 99; }
    if (c.cap && !c.heal) c.hold = able && nearly(p, c) ? .25 : Math.max(0, (c.hold || 0) - dt);
    if (c.cap || c.heal && !c.seek) settle(run, c, dt);
    if (c.heal && !c.seek) { c.y = c.y0 + Math.sin(c.t * 2.4) * .16; }
    else if (c.cap) { c.y = c.y0 + Math.sin(c.t * 2.2) * .22; }
    else if (c.seek && c.t > .5 && (c.heal ? p.hp < TUNE.armor : c.gift || !full(run))) { // a gift: it hangs a moment, then comes to him
      const dx = p.x - c.x, dy = p.y + .9 - c.y, d = hypot(dx, dy) || 1, k = Math.min(1, 7 * dt), v = 9 + (c.t - .5) * 9;
      c.vx += (dx / d * v - c.vx) * k; c.vy += (dy / d * v - c.vy) * k; c.x += c.vx * dt; c.y += c.vy * dt; if (c.t > c.life) c.gone = true;
    }
    else {
      c.vy = Math.max(c.vy - 26 * dt, -7); c.vx *= 1 - 1.4 * dt;
      const g = run.T.ground(c.x, c.y + .1, .1); if (c.vy > 0 && run.T.solid(c.x, c.y + .5) && !run.T.solid(c.x, c.y)) c.vy = -2;   // off a ceiling, not through it: on top of a closed lid nobody can fetch it
      c.x += c.vx * dt; c.y += c.vy * dt;
      if (g && c.y < g.y + .75) { c.y = g.y + .75; c.vy = Math.abs(c.vy) > 5 ? -c.vy * .35 : 0; c.vx *= .9; }
      if (c.t > c.life) c.gone = true;
    }
    if (c.gone || !able || c.loose && c.t < .35) continue;
    // His body, from boots to helmet, against the ring you see (view/shots.js). Armor he has no
    // room for waits for him. With a free slot, what he touches he takes.
    if (c.heal ? p.hp < TUNE.armor : c.gift || !full(run)) { if (touches(p, c, p.x, p.y, RING)) take(run, c); continue; }
    // Full already: it stays, and says so. Once each time he comes to it, or he takes it for broken.
    if (c.heal) { const on = touches(p, c, p.x, p.y, RING); if (on && !c.met && run.time - (run.fullAt ?? -9) > 1) { run.fullAt = run.time; run.emit('healFull', { x: c.x, y: c.y }); } c.met = on; continue; }
    if (!inReach(p, c, .25)) continue;
    const d = hypot(c.x - p.x, c.y - p.y - .9); if (d < bd) { bd = d; at = c; }
  }
  // A full gun gives nothing away by itself. Not in passing, and not while he stands there and
  // rests either: he presses down in the ring, or it stays. One press, one cell; it may come a
  // little before he's there. They change places when he lets go of the key, or after WAIT: if
  // he jumps before that, he only wanted down through the floor.
  if (p.held.down && !p.held.down0) run.asked = run.time;
  if (p.press?.jump || !able) { run.asked = -9; run.pick = null; }
  if (at && run.time - (run.asked ?? -9) < EARLY) { run.pick = at; run.asked = -9; }
  const c = run.pick; for (const q of run.pickups) if (q !== c && q.fill > 0) q.fill = Math.max(0, q.fill - dt * 5);
  if (c) { if (c.gone || !full(run)) run.pick = null; else if ((c.fill = (c.fill || 0) + dt / WAIT) >= 1 || !p.held.down) take(run, c, true); }
  run.pickups = run.pickups.filter(c => !c.gone);
}
const full = run => run.cells.length > 1;
// Nobody is after him: no boss, no duel, no shot near him, and nobody awake who's right beside him or sees him from near by. Then there's time to
// look at something. Whoever crawls about under his floor doesn't count, unless he's nearer than `close`.
export function alone(run, close = 3) {
  if (run.boss && !run.boss.done || run.duel) return false; const p = run.p;
  for (const b of run.bolts) if (hypot(b.x - p.x, b.y - p.y) < 14) return false;
  for (const f of run.foes) { if (f.dead || f.ghost || f.part || f.asleep || f.den || f.shy === true) continue; const d = hypot(f.x - p.x, f.y - p.y); if (d < close || d < 12 && run.sees(f.x, f.y + (f.h || 1) * .5, p.x, p.y + .9)) return false; }
  return true;
}
// How far the ring he stands in has filled, 0 to 1.
export const filled = c => clamp(c.fill || 0, 0, 1);
// Which cell to give up: the one the titan has antibodies for, else the older.
export function spare(run, n = run.cells.length) {
  const i = run.adapted ? run.cells.slice(0, n).indexOf(run.adapted) : 0;
  return run.cells.splice(Math.max(0, i), 1)[0];
}
function take(run, c, asked = false) {
  c.gone = true; run.asked = -9; run.pick = null;
  if (c.heal) { run.heal(c.heal); run.emit('heal', { x: c.x, y: c.y }); return; }
  run.cells.push(c.el);
  let out = null;
  if (run.cells.length > 2) out = spare(run, run.cells.length - 1);
  run.emit('cell', { x: c.x, y: c.y, el: c.el, out, asked });
  run.regun();
  // Two halves, one gun. For the very first of his life the world waits, whoever is there; for the next two if he's never had that
  // gun and nobody is after him. Half a gun fetched back in a fight is nothing new: that one just slams into the corner. While the world waits: as long as the
  // big halves darken the picture (ui/fuse.js), or he'd run on blind. While run.fusing counts, nobody asleep
  // wakes up, and nothing hurts him until it's light and he's had half a second to look.
  if (out) run.emit('half', { x: run.p.x, y: run.p.y + 1.15, el: out, dir: run.p.dir });
  if (run.cells.length > 1) {
    // The card darkens the whole picture: then nobody at all may be near, seen or not. But what his first gate gives him is a lesson, whoever looks on.
    const [a, b] = run.cells, key = run.gun.key, lesson = run.lessons > 0 && !run.boss, big = lesson && (!run.made.size || c.gift || !run.made.has(key) && alone(run, 12)); run.made.add(key); if (lesson) run.lessons--; if (big) { run.slow = SLOW; run.fusing = DARK * SLOW; run.p.grace = Math.max(run.p.grace, run.fusing + LOOK); }
    run.emit('fuse', { x: c.x, y: c.y, a, b, key, out, lesson, big });
  }
  run.heat = Math.min(3.99, run.heat + .04);
}
// Called by shots. True if the capsule soaked it up.
export function pokeCell(run, s) {
  for (const c of run.pickups) {
    if (!c.cap || c.heal || settled(run, c)) continue;
    if (hypot(c.x - s.x, c.y - s.y) < .75 + (s.r || 0)) {
      if (c.lock) { c.lock.hit(); return true; }
      c.lit = run.time; if (c.wait > 0) continue;
      c.el = NEXT[c.el]; c.swap = .42; c.wait = HELD;   // a beam lying on it would run through all four before he could read one. Shot by shot it's half as long (AGAIN)
      run.emit('cycle', { x: c.x, y: c.y, el: c.el });
      return true;
    }
  }
  return false;
}
