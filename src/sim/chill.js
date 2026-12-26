import { clamp } from '../core/math.js';

// The shiver. Every PERIOD seconds a tremor runs through the titan: first a warning
// you can feel coming (TELL), then the shake itself (SHAKE), a front that rolls along
// the body from ahead of you. Whatever ice it passes lets go:
//   floors with { frost: 1 }   drop, and freeze back a few seconds later
//   level.ice, k 'spike'       icicles. They fall on whoever is under them, and shots
//                              bring them down early
//   level.ice, k 'pillar'      the big ones. They come down and stand: a block you can
//                              climb, until the next shiver breaks it and drops another.
//                              With { flat } it jams crosswise instead: a floor, a bridge.
//                              With { pipe: n } it's one of an organ, and falls and breaks when that says so (sim/organ.js)
// c.near = 12: the next one is a lesson. It comes from close by, and leaves him the slab he's on.
// Immune cells lose their footing. RIG's boots hold.
// run.chill = { k: how hard it's shaking 0..1, tell: how close it is 0..1, n: how many
// so far, front: where it is now, hold: true to stop the clock }. A level sets
// level.chill = true (or { period, wait }) and calls stepChill from its step().
export const PERIOD = 10, TELL = 1.7, SHAKE = 1.5, SPEED = 42, REGROW = 1.5;
const HARD = 1e9, SOFT = 75;   // a standing pillar: no gun breaks it; this much fire takes its outside off
const G = 46, AHEAD = 34;
// How a slab falls. Always a little faster than RIG does (30 t²): he must never sink through
// something that still looks like floor.
export const PULL = 36;

export function makeChill(run) {
  const o = run.level.chill || {}, T = run.T;
  const c = run.chill = { t: -(o.wait ?? 3), period: o.period || PERIOD, k: 0, tell: 0, n: 0, front: null, hold: !!o.hold, ice: [] };
  const slabs = T.floors.filter(f => f.frost && f.live);
  for (const q of run.level.ice || []) {
    const i = { ...q, st: 'hang', stT: 0, grow: 1, dy: 0, vy: 0 };
    if (q.k === 'pillar') { i.b = (q.flat ? T.floors : T.blocks).find(b => b.pillar === q.id); i.b.live = false; i.land = i.b.y0; if (!q.flat) { i.h = i.b.y1 - i.b.y0; i.w = i.b.x1 - i.b.x0; } }
    else { for (const f of slabs) f.live = false; const g = T.ground(q.x, q.y - q.l - .2); i.land = i.hard = g ? g.y : q.y - 30; for (const f of slabs) f.live = true; }   // the slab under it goes in the same shiver: it lands below that
    c.ice.push(i);
  }
  c.frost = T.floors.filter(f => f.frost);
  // What lies under each slab: it breaks there, it doesn't sink in.
  for (const f of c.frost) { f.pull = PULL; const g = f.arm ? null : T.floors.filter(q => !q.frost && !q.mv && q.pillar === undefined && q.look !== 'none' && q.x0 < (f.x0 + f.x1) / 2 && q.x1 > (f.x0 + f.x1) / 2 && Math.max(q.y0, q.y1) < f.y0 - .4).sort((a, b) => b.y0 - a.y0)[0]; f.under = g ? f.y0 - T.height(g, (f.x0 + f.x1) / 2) - .4 : 1e9; }
  return c;
}

export function stepChill(run, dt) {
  const c = run.chill || makeChill(run), P = c.period;
  if (!c.hold || c.t > P - TELL) c.t += dt;             // once it has begun it runs its course
  const was = c.tell; c.tell = clamp((c.t - (P - TELL)) / TELL, 0, 1);
  if (c.tell > 0 && !was) run.emit('chillTell', { n: c.n, t: TELL });
  if (c.t >= P) { c.t -= P; c.n++; c.tell = 0; c.from = run.p.x + (c.near || AHEAD); c.shake = SHAKE; run.emit('chillShake', { n: c.n, x: c.from }); }
  if (c.shake > 0) {
    c.shake -= dt; const u = SHAKE - c.shake; c.k = Math.sin(Math.PI * clamp(u / SHAKE, 0, 1)) ** .6;
    c.front = c.shake > 0 ? c.from - SPEED * u : -1e9;    // at the end, whatever it hasn't reached yet goes too
    for (const f of c.frost) if (f.live && f.hit !== c.n && !(c.near && run.p.on === f) && (f.x0 + f.x1) / 2 + f.px >= c.front) { f.hit = c.n; f.live = false; f.gone = REGROW; f.fall = 0; run.emit('frostDrop', { x: (f.x0 + f.x1) / 2 + f.px, y: (f.y0 + f.y1) / 2 + f.py, w: f.x1 - f.x0 }); }
    for (const i of c.ice) if (i.x >= c.front && i.hit !== c.n && i.pipe === undefined) { i.hit = c.n; if (i.st === 'stand') shatter(run, i); if (i.st === 'hang') drop(run, i, i.k === 'pillar' ? .35 : 0); }
    for (const f of run.foes) if (f.on && f.jolt !== false && f.hitN !== c.n && f.x >= c.front) { f.hitN = c.n; f.vy = 6; f.on = null; f.stun = Math.max(f.stun || 0, .5); }
  } else { c.k = 0; c.front = null; if (c.near && c.tell <= 0) c.near = 0; }
  for (const f of c.frost) if (!f.live) {
    if (f.fall > 0 && f.fall < 1.4 && PULL * f.fall * f.fall > f.under - (f.x1 - f.x0) * .42) { f.fall = 1.4; run.emit('frostLand', { x: (f.x0 + f.x1) / 2 + f.px, y: f.y0 - f.under - .4, w: f.x1 - f.x0 }); }   // from 1.4 on nobody draws it
    // Back again as soon as it's time, wherever RIG is, unless he's right in it.
    if (f.gone > 0 && f.gone <= dt * 2 && !(run.p.x > f.x0 + f.px - .5 && run.p.x < f.x1 + f.px + .5 && Math.abs(run.p.y - f.y0 - f.py) < .5)) { f.live = true; f.gone = f.fall = f.wear = 0; run.emit('frostGrow', { x: (f.x0 + f.x1) / 2 + f.px, y: f.y0 + f.py, w: f.x1 - f.x0 }); }
  }
  for (const i of c.ice) stepIce(run, i, dt);
}
export function drop(run, i, wait = 0) { i.st = 'fall'; i.stT = -wait; i.vy = 0; i.dy = 0; if (i.pipe === undefined) run.emit('iceDrop', { x: i.x, y: i.y, big: i.k === 'pillar' }); }   // seven at once would only be noise, and they have their own: iceLand
export function shatter(run, i) { i.b.live = false; i.melt = 0; i.st = 'hang'; i.stT = 0; run.emit('iceBreak', { x: i.x, y: i.land, h: i.h || i.l, w: i.flat ? i.b.x1 - i.b.x0 : i.w, big: i.k === 'pillar', flat: i.flat, pipe: i.pipe }); }

// Where the tip is, how long the thing is.
export const tip = i => (i.k === 'pillar' ? i.y - i.h : i.y - i.l * i.grow) + i.dy;
function stepIce(run, i, dt) {
  const p = run.p; i.stT += dt;
  if (i.st === 'hang') {
    i.grow = Math.min(1, i.grow + dt / 4);
    if (i.k !== 'pillar' && i.grow > .5 && Math.abs(i.x - p.x) < 24) for (const s of run.shots) if (!s.dead && Math.abs(s.x - i.x) < .55 && s.y > tip(i) - .2 && s.y < i.y) { const g = run.T.ground(i.x, tip(i) - .2); i.land = g ? g.y : i.hard; drop(run, i); break; }   // shot down early: whatever's under it now
    return;
  }
  // Fire gets it steaming and thaws the outside, whatever gun the fire is in. The core
  // holds: every pillar in here is the only way up, and nobody should melt their own ladder.
  if (i.st === 'stand' && !i.flat) {
    const b = i.b, took = HARD - (b.hp ?? HARD); b.hp = HARD;
    if (took > 0 && run.gun.key.includes('B')) i.melt = Math.min(SOFT, (i.melt || 0) + took); else i.melt = Math.max(0, (i.melt || 0) - 14 * dt);
  }
  if (i.st !== 'fall' || i.stT < 0) return;
  i.vy = Math.max(i.vy - G * dt, -30); i.dy += i.vy * dt;
  const y = tip(i), h = i.k === 'pillar' ? i.h : i.l * i.grow, hw = (i.k === 'pillar' ? i.w * .5 : .22) + .3;
  if (Math.abs(p.x - i.x) < hw && y < p.y + p.h && y + h > p.y + .3) run.hurt(1, i.x, p.y + 2, 'ice');
  for (const f of run.foes) if (!f.dead && !f.part && f.iced !== i && Math.abs(f.x - i.x) < hw + (f.w || 1) * .4 && y < f.y + (f.h || 1) && y + h > f.y) { f.iced = i; run.strike(f, i.k === 'pillar' ? 140 : 46, 'R', { x: f.x, y: f.y + (f.h || 1), vx: 0, vy: -20, blast: true }); }
  if (y > i.land) return;
  if (i.k === 'pillar') { i.st = 'stand'; i.dy = 0; i.grow = 0; i.b.live = true; if (!i.flat && Math.abs(p.x - i.x) < i.w / 2 + p.hw && p.y < i.land + i.h && p.y + p.h > i.land) p.x = i.x + (i.pipe !== undefined ? -1 : Math.sign(p.x - i.x) || 1) * (i.w / 2 + p.hw + .05); run.shake(i.x, i.land, .5); run.emit('iceLand', { x: i.x, y: i.land, w: i.flat ? i.b.x1 - i.b.x0 : i.w, big: true, pipe: i.pipe, flat: i.flat }); }
  else { i.st = 'hang'; i.grow = 0; i.dy = 0; run.emit('iceLand', { x: i.x, y: i.land, w: .5 }); i.land = i.hard; }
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
    else if (i.hit === c.n && c.shake > 0 || i.idle) continue;
    else at = Math.max(0, (from - i.x) / SPEED) - now + (i.k === 'pillar' ? .35 : 0) + Math.sqrt(2 * Math.max(0, i.y - (i.h || i.l) - y - 1.7) / G);
    if (t > at - .25 && t < at + .4) bad = Math.max(bad, 1);
  }
  return bad;
}
