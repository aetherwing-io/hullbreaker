import { clamp, damp, hypot } from '../../core/math.js';
import { to } from './index.js';
import { move } from '../body.js';
import { nerve, predict } from '../brain.js';
import { acidAt, hiccup, plop, calm } from './gut.js';

// Shoal: fish that learned to live in it. They go for whatever falls in, all of them,
// at once. With nothing to eat they go for you, if you're close to the surface: one
// after another, over the float you're on. The acid boils first, right where each one
// comes up. Under the surface nothing reaches them; in the air anything does; and one
// that lands on a deck is only a fish. A hiccup throws them all up, helpless. Give each { pool: [x0, x1] }; they never leave it.
const G = 30, DEEP = .8, TELL = .62, REACH = 6;
const SCHOOL = new WeakMap();
const school = run => { let S = SCHOOL.get(run); if (!S) SCHOOL.set(run, S = { next: 0, last: -9, bites: 0, deck: null, at: -1, list: [], ate: -9 }); if (S.at !== run.frame) { S.at = run.frame; S.list = run.foes.filter(f => f.k === 'shoal' && !f.dead); lead(run, S); } return S; };

export const shoal = {
  hp: 5, w: 1.6, h: .7, points: 60, heat: .03, touch: 0, adapts: false,
  init(run, f, o) { f.hw = .36; f.pool = o.pool || [f.x - 9, f.x + 9]; f.y = acidAt(run, f.x) - DEEP; f.ghost = true; f.on = null; f.fly = true; f.jolt = false; f.hicT = run.level.hicAt; f.slot = run.rng.range(-1, 1); f.a = 0; to(f, 'swim'); },
  onDie(run, f) { run.emit('fishDie', { x: f.x, y: f.y + .25, f }); },
  step(run, f, dt) {
    const S = school(run), p = run.p, acid = acidAt(run, f.x), n = nerve(run);
    f.ghost = f.st === 'swim' || f.st === 'boil'; f.touch = f.st === 'leap' && !f.tossed && f.stT > .06 ? 1 : 0;
    if (hiccup(run, f) && f.ghost) { f.tossed = true; f.vy = run.rng.range(13, 17); f.vx = run.rng.range(-2, 2); f.ghost = false; f.y = acid; to(f, 'leap'); run.emit('fishUp', { x: f.x, y: acid, f }); }
    switch (f.st) {
      case 'swim': {
        const mid = clamp(p.x, f.pool[0], f.pool[1]), want = clamp(mid + f.slot * 4.5 + Math.sin(f.t * .7 + f.id) * 2, f.pool[0] + .6, f.pool[1] - .6), d = want - f.x;
        f.vx = damp(f.vx, clamp(d * 1.8, -7, 7), 3, dt); f.x += f.vx * dt; if (Math.abs(f.vx) > .4) f.dir = Math.sign(f.vx); f.y = acid - DEEP + Math.sin(f.t * 2.1 + f.id) * .12; f.a = 0; return;
      }
      // It's under there, and it has decided.
      case 'boil': {
        const d = f.from - f.x; f.vx = clamp(d * 9, -13, 13); f.x += f.vx * dt; f.y = acid - DEEP * .8;
        if (f.stT > f.wait) { const h = clamp(f.ty - acid + .55, 1.7, REACH), vy = Math.sqrt(2 * G * (h + DEEP * .8)), T = vy / G; f.vy = vy; f.vx = clamp((f.tx - f.x) / T, -9, 9); f.dir = Math.sign(f.vx) || f.dir; to(f, 'leap'); run.emit('fishUp', { x: f.x, y: acid, f }); }
        return;
      }
      case 'leap': {
        f.vy -= G * dt; f.a = Math.atan2(f.vy, Math.abs(f.vx)); const up = f.vy > 0; move(run.T, f, dt, { fly: up });
        if (up && f.roof) f.vy = Math.min(f.vy, 0); if (f.wall) f.vx *= -.4;
        if (f.on) { f.vx *= .3; f.vy = 0; f.flops = 0; to(f, 'flop'); run.emit('flop', { x: f.x, y: f.y, f }); return; }
        if (f.vy < 0 && f.y < acid - .2) { run.emit('plop', { x: f.x, y: acid, big: .5, fish: true }); f.bait = 0; f.tossed = false; to(f, 'swim'); }
        return;
      }
      // A fish on a deck. It works its way to the edge, a flop at a time.
      case 'flop': {
        f.vy = Math.max(f.vy - 36 * dt, -20); const was = f.on; move(run.T, f, dt); f.a = damp(f.a, 0, 10, dt);
        if (f.on) { f.vx = damp(f.vx, 0, 9, dt); f.vy = 0; f.rest = (f.rest || 0) + dt; if (f.rest > .5) { f.rest = 0; f.flops++; const o = f.on, l = f.x - o.x0 - (o.px || 0), r = o.x1 + (o.px || 0) - f.x; f.dir = l < r ? -1 : 1; f.vx = f.dir * 4.2; f.vy = 6; f.on = null; f.y += .02; run.emit('flop', { x: f.x, y: f.y, f }); } }
        if (f.y < acid - .2) { run.emit('plop', { x: f.x, y: acid, big: .5, fish: true }); f.tossed = false; to(f, 'swim'); }
        if (f.y < run.kill - 6) f.dead = f.lost = true;
        return;
      }
    }
  },
};
// One mind for all of them. Food first. Then you.
function lead(run, S) {
  const p = run.p, t = run.time, n = nerve(run), L = S.list; if (!L.length) return;
  for (const q of run.foes) if (!q.dead && !q.wet && q.k !== 'shoal' && q.k !== 'lodger' && !q.part && !q.boss && q.on === null && q.vy < 0 && q.y < acidAt(run, q.x)) { q.wet = t; plop(run, q.x); }
  const free = L.filter(f => f.st === 'swim' && f.stT > .35);
  const food = (run.plops || []).find(q => !q.gone && t - q.t < 1.6);
  if (food) {
    const near = free.filter(f => food.x > f.pool[0] - 1 && food.x < f.pool[1] + 1).sort((a, b) => Math.abs(a.x - food.x) - Math.abs(b.x - food.x)).slice(0, 4);
    if (near.length) { food.gone = true; S.ate = t; S.next = t + 2.1; near.forEach((f, i) => go(run, f, food.x + (i % 2 ? .4 : -.4), acidAt(run, food.x) + 1.1 + i * .3, (i % 2 ? 1 : -1) * (1.3 + i * .3), .34 + i * .13, true)); run.emit('feast', { x: food.x, y: acidAt(run, food.x) }); }
    return;
  }
  // Someone standing on a float is looking around. One leap, then they're left alone for a
  // good while, longer each time. Whoever moves on is fair game again.
  const D = S.deck, off = D && !p.on && (p.x < D.x0 - .4 || p.x > D.x1 + .4);
  if (off || p.on && p.on !== D) { S.deck = p.on; S.bites = 0; S.next = Math.min(S.next, Math.max(S.last + 1.05 - n * .4, t + (off ? 0 : .5))); }
  if (t < S.next || calm(run) || !free.length || p.st === 'down' || p.st === 'recover') return;
  const acid = acidAt(run, p.x), high = p.y - acid; if (high < -.5 || high > REACH - 1.1) return;
  const T = TELL - n * .16, q = predict(run, T + .5), x = clamp(q.x, p.x - 9, p.x + 9), y = p.y + .7;
  const one = free.filter(f => x > f.pool[0] - 1.5 && x < f.pool[1] + 1.5).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]; if (!one) return;
  S.side = -(S.side || 1); S.last = t; S.next = t + (!S.deck ? 1.05 - n * .4 : run.level.floats?.some(q => q.heavy && q.f === S.deck) ? 3 : 7.5 + 3 * S.bites++); go(run, one, x, y, S.side * 2.5, T, false);
  const two = n > .08 && !S.deck && free.find(f => f !== one && Math.abs(f.x - x) < 9); if (two) go(run, two, x + (Math.sign(run.p.vx) || S.side) * 1.8, y, -S.side * 2.7, T + .22, false);   // and one for where you'd dodge to
}
// Where to come up: beside the thing, in open acid. Never under a deck, where nobody
// would see it boil; if there's no open spot in reach, not at all.
const open = (run, x) => { const a = acidAt(run, x); return !run.T.solid(x, a + .4) && ![-.4, 0, .4].some(d => run.T.ground(x + d, a + 2.6)?.y > a - .3) && !run.level.floats?.some(q => q.f && x > q.f.x0 - .4 && x < q.f.x1 + .4 && Math.abs(q.y - a) < 6); };
function go(run, f, x, y, off, wait, bait) {
  let from = null; for (const k of [1, -1, 1.3, -1.3, 1.6, -1.6, .6, -.6]) { const c = x + off * k; if (c > f.pool[0] && c < f.pool[1] && open(run, c)) { from = c; break; } }
  if (from === null && !bait) return;
  f.from = from ?? clamp(x + off, f.pool[0], f.pool[1]); f.tx = x; f.ty = y; f.wait = wait; f.bait = bait ? 1 : 0; to(f, 'boil'); run.emit('boil', { x: f.from, y: acidAt(run, f.from), t: wait, f });
}
