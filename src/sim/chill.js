import { clamp } from '../core/math.js';

// The shiver. Every PERIOD seconds a tremor runs through the titan: first a warning
// you can feel coming (TELL), then the shake itself (SHAKE), a front that rolls along
// the body from ahead of you. Whatever ice it passes lets go:
//   floors with { frost: 1 }   drop, and freeze back a few seconds later
//   level.ice, k 'spike'       icicles. They fall on whoever is under them, and shots
//                              bring them down early
//   level.ice, k 'pillar'      the big ones. They come down and stand: a block you can
//                              climb, until the next shiver breaks it and drops another.
//                              With { flat } it jams crosswise instead: a floor, a bridge
// Immune cells lose their footing. RIG's boots hold.
// run.chill = { k: how hard it's shaking 0..1, tell: how close it is 0..1, n: how many
// so far, front: where it is now, hold: true to stop the clock }. A level sets
// level.chill = true (or { period, wait }) and calls stepChill from its step().
export const PERIOD = 10, TELL = 1.7, SHAKE = 1.5, SPEED = 42, REGROW = 3;
const G = 46, AHEAD = 34;

export function makeChill(run) {
  const o = run.level.chill || {}, T = run.T;
  const c = run.chill = { t: -(o.wait ?? 3), period: o.period || PERIOD, k: 0, tell: 0, n: 0, front: null, hold: !!o.hold, ice: [] };
  for (const q of run.level.ice || []) {
    const i = { ...q, st: 'hang', stT: 0, grow: 1, dy: 0, vy: 0 };
    if (q.k === 'pillar') { i.b = (q.flat ? T.floors : T.blocks).find(b => b.pillar === q.id); i.b.live = false; i.land = i.b.y0; if (!q.flat) { i.h = i.b.y1 - i.b.y0; i.w = i.b.x1 - i.b.x0; } }
    else { const g = T.ground(q.x, q.y - q.l - .2); i.land = g ? g.y : q.y - 30; }
    c.ice.push(i);
  }
  c.frost = T.floors.filter(f => f.frost);
  return c;
}

export function stepChill(run, dt) {
  const c = run.chill || makeChill(run), P = c.period;
  if (!c.hold || c.t > P - TELL) c.t += dt;             // once it has begun it runs its course
  const was = c.tell; c.tell = clamp((c.t - (P - TELL)) / TELL, 0, 1);
  if (c.tell > 0 && !was) run.emit('chillTell', { n: c.n, t: TELL });
  if (c.t >= P) { c.t -= P; c.n++; c.tell = 0; c.from = run.p.x + AHEAD; c.shake = SHAKE; run.emit('chillShake', { n: c.n, x: c.from }); }
  if (c.shake > 0) {
    c.shake -= dt; const u = SHAKE - c.shake; c.k = Math.sin(Math.PI * clamp(u / SHAKE, 0, 1)) ** .6;
    c.front = c.shake > 0 ? c.from - SPEED * u : -1e9;    // at the end, whatever it hasn't reached yet goes too
    for (const f of c.frost) if (f.live && f.hit !== c.n && (f.x0 + f.x1) / 2 + f.px >= c.front) { f.hit = c.n; f.live = false; f.gone = REGROW; f.fall = 0; run.emit('frostDrop', { x: (f.x0 + f.x1) / 2 + f.px, y: (f.y0 + f.y1) / 2 + f.py, w: f.x1 - f.x0 }); }
    for (const i of c.ice) if (i.x >= c.front && i.hit !== c.n) { i.hit = c.n; if (i.st === 'stand') shatter(run, i); if (i.st === 'hang') drop(run, i, i.k === 'pillar' ? .35 : 0); }
    for (const f of run.foes) if (f.on && f.jolt !== false && f.hitN !== c.n && f.x >= c.front) { f.hitN = c.n; f.vy = 6; f.on = null; f.stun = Math.max(f.stun || 0, .5); }
  } else { c.k = 0; c.front = null; }
  for (const i of c.ice) stepIce(run, i, dt);
}
export function drop(run, i, wait = 0) { i.st = 'fall'; i.stT = -wait; i.vy = 0; i.dy = 0; run.emit('iceDrop', { x: i.x, y: i.y, big: i.k === 'pillar' }); }
function shatter(run, i) { i.b.live = false; i.st = 'hang'; i.stT = 0; run.emit('iceBreak', { x: i.x, y: i.land, h: i.h || i.l, w: i.flat ? i.b.x1 - i.b.x0 : i.w, big: i.k === 'pillar', flat: i.flat }); }

// Where the tip is, how long the thing is.
export const tip = i => (i.k === 'pillar' ? i.y - i.h : i.y - i.l * i.grow) + i.dy;
function stepIce(run, i, dt) {
  const p = run.p; i.stT += dt;
  if (i.st === 'hang') {
    i.grow = Math.min(1, i.grow + dt / 4);
    if (i.k !== 'pillar' && i.grow > .5 && Math.abs(i.x - p.x) < 24) for (const s of run.shots) if (!s.dead && Math.abs(s.x - i.x) < .55 && s.y > tip(i) - .2 && s.y < i.y) { drop(run, i); break; }
    return;
  }
  if (i.st !== 'fall' || i.stT < 0) return;
  i.vy = Math.max(i.vy - G * dt, -30); i.dy += i.vy * dt;
  const y = tip(i), h = i.k === 'pillar' ? i.h : i.l * i.grow, hw = (i.k === 'pillar' ? i.w * .5 : .22) + .3;
  if (Math.abs(p.x - i.x) < hw && y < p.y + p.h && y + h > p.y + .3) run.hurt(1, i.x, p.y + 2, 'ice');
  for (const f of run.foes) if (!f.dead && !f.part && f.iced !== i && Math.abs(f.x - i.x) < hw + (f.w || 1) * .4 && y < f.y + (f.h || 1) && y + h > f.y) { f.iced = i; run.strike(f, i.k === 'pillar' ? 140 : 46, 'R', { x: f.x, y: f.y + (f.h || 1), vx: 0, vy: -20, blast: true }); }
  if (y > i.land) return;
  if (i.k === 'pillar') { i.st = 'stand'; i.dy = 0; i.grow = 0; i.b.live = true; if (!i.flat && Math.abs(p.x - i.x) < i.w / 2 + p.hw && p.y < i.land + i.h && p.y + p.h > i.land) p.x = i.x + (Math.sign(p.x - i.x) || 1) * (i.w / 2 + p.hw + .05); run.shake(i.x, i.land, .5); run.emit('iceLand', { x: i.x, y: i.land, w: i.flat ? i.b.x1 - i.b.x0 : i.w, big: true, flat: i.flat }); }
  else { i.st = 'hang'; i.grow = 0; i.dy = 0; run.emit('iceLand', { x: i.x, y: i.land, w: .5 }); }
}

// For level.danger: how bad it is to be at (x, y) in t seconds, from what anybody can
// see by now. Only once the warning has started.
export function chillDanger(run, x, y, t) {
  const c = run.chill; if (!c || !(c.tell > 0 || c.shake > 0)) return 0;
  const now = c.tell > 0 ? (c.tell - 1) * TELL : SHAKE - c.shake, from = c.tell > 0 ? run.p.x + AHEAD : c.from; let bad = 0;
  for (const i of c.ice) {
    if (Math.abs(i.x - x) > 2.4 || y > i.y || y < i.land - 1) continue;
    const hw = (i.k === 'pillar' ? i.w * .5 : .22) + .7; if (Math.abs(i.x - x) > hw) continue;
    let at; if (i.st === 'fall') at = Math.sqrt(2 * Math.max(0, tip(i) - y - 1.7) / G) * (i.vy < -8 ? .5 : 1) + Math.max(0, -i.stT);
    else if (i.hit === c.n && c.shake > 0) continue;
    else at = Math.max(0, (from - i.x) / SPEED) - now + (i.k === 'pillar' ? .35 : 0) + Math.sqrt(2 * Math.max(0, i.y - (i.h || i.l) - y - 1.7) / G);
    if (t > at - .25 && t < at + .4) bad = Math.max(bad, 1);
  }
  return bad;
}
