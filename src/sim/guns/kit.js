import { clamp, hypot, angDiff } from '../../core/math.js';
import { pokeCell, settled } from '../cells.js';
import { stop, clear } from './round.js';
import { hits, spawn } from './index.js';

// What the guns share: finding things, touching things, burning things, and
// crawling along surfaces.
export const alive = f => !f.dead && !f.ghost;
export const mid = f => f.y + f.h * .5;
// May a shot that picks its own target pick this one? Never somebody hidden: you'd be told
// where they are. Somebody shy (a truce, a closed block; `true`, a platelet keeps something
// else there) only while RIG is pointing at them himself.
export function fair(run, f) {
  if (!alive(f) || f.hidden === true) return false; if (f.shy !== true) return true;
  const p = run.p, dx = f.x - p.x, dy = mid(f) - p.y - 1.2;
  return Math.abs(angDiff(p.aim, Math.atan2(dy, dx))) < .12 + Math.min(.4, Math.max(f.w, f.h) * .5 / (hypot(dx, dy) || 1));
}
// Would it feel a shot just now? Not armour, not a part nobody listens to, not an eye that's shut.
// (A soft spot's guard only answers; it never does anything, so it may be asked.)
export const feels = (run, f) => !f.armor && !(f.part && !f.weak && !f.onHit) && !(f.weak && f.guard?.(run, f, { x: f.x, y: mid(f), vx: 0, vy: 0 }, 'S', 0)) && !(f.k === 'iris' && f.open < .5);
export const touches = (f, x, y, r) => alive(f) && hits(f, x, y, x, y, r);
export const within = (run, x, y, r) => run.foes.filter(f => touches(f, x, y, r) && !run.path.bendBetween(x, f.x));
export const light = f => !f.part && !f.keep && !f.heavy && f.w * f.h < 2.2;

// Continuous weapons strike on ticks. True once every `every` seconds per enemy
// and per key, however many flames or saws are touching it.
export function due(run, f, key, every) {
  const t = (f.tick ||= {}), n = Math.round(every * 120);
  if (run.frame < (t[key] ?? 0)) return false;
  t[key] = run.frame + n;
  return true;
}
// Damage that comes many times a second. The enemy glints instead of going solid
// white, so you can still see what it's doing.
export function nip(run, f, dmg, els, at) { const n = run.strike(f, dmg, els, at); f.flash = Math.min(f.flash, .025); return n; }
// A small enemy is knocked half a step by a solid hit. Only things with their
// feet on something stagger, and not again at once: it's a flinch, not a stunlock.
export function flinch(run, f, dir, push) {
  if (!light(f)) return;
  shove(run, f, Math.sign(dir) * push);
  if (f.on && due(run, f, 'flinch', .32)) f.stun = Math.max(f.stun || 0, .07);
}
export function ignite(f, secs, dps) {
  if (f.proof || f.armor && !f.soak && !f.onHit) return;   // what takes no harm doesn't burn: flames look like damage
  if (!(f.burn > 0)) f.burnDps = 0;
  f.burn = Math.max(f.burn || 0, secs); f.burnDps = Math.max(f.burnDps, dps);
}
export function stepBurns(run, dt) {
  for (const f of run.foes) {
    if (!(f.burn > 0)) continue; if (!alive(f)) { f.burn = 0; continue; }   // out of reach it goes out, or it would hang in the air where he was
    f.burn -= dt;
    if (due(run, f, 'burn', .25)) nip(run, f, f.burnDps * .25, 'B', { x: f.x, y: mid(f), vx: 0, vy: 3, k: 'burn' });
  }
}
// Push something small, without pushing it into a wall or round a corner.
// Whoever carries the shield that stands between x0 and s, or nobody.
export function behind(run, s, x0) {
  for (const f of run.foes) {
    const x = alive(f) ? f.shieldAt?.() : null; if (x == null || s.y < f.y - .1 || s.y > f.y + f.h + .1) continue;
    if ((x0 - x) * f.dir > -.25 && (s.x - x) * f.dir < s.r * .45) return f;
  }
  return null;
}
export function shove(run, f, dx, dy = 0) {
  if (!light(f)) return;
  const x = f.x + dx;
  if (!run.T.solid(x + Math.sign(dx) * f.w * .5, mid(f)) && !run.path.bendBetween(f.x, x)) f.x = x;
  if (dy && !f.on) f.vy += dy;
}

// Seekers go for a boss's open wound first and its armor last.
const lure = f => (f.weak ? -5 : f.part || f.k === 'part' ? 12 : 0);
// The enemy a seeker at (x, y) heading `a` would choose. Prefers what's ahead.
export function seek(run, x, y, a, o = {}) {
  const range = o.range ?? 22, cone = o.cone ?? 9, turn = o.turn ?? 5;
  let best = null, bs = Infinity;
  for (const f of run.foes) {
    if (!fair(run, f) || f.k === 'pickup') continue;
    const fy = mid(f), d = hypot(f.x - x, fy - y);
    if (d > range) continue;
    const off = Math.abs(angDiff(a, Math.atan2(fy - y, f.x - x)));
    if (off > cone) continue;
    const s = d + off * turn + lure(f);
    if (s < bs && clear(run, x, y, f, fy)) { bs = s; best = f; }
  }
  return best;
}
// Everything a volley could go for, nearest to the aim first.
export function targets(run, x, y, a, range, n) {
  const list = [];
  for (const f of run.foes) if (fair(run, f)) {
    const fy = mid(f), d = hypot(f.x - x, fy - y);
    if (d < range && clear(run, x, y, f, fy)) list.push({ f, s: d + Math.abs(angDiff(a, Math.atan2(fy - y, f.x - x))) * 6 + lure(f) });
  }
  return list.sort((p, q) => p.s - q.s).slice(0, n).map(q => q.f);
}
// A capsule square in the sights, so guns that steer themselves can still be
// told to change it.
export function capsuleAt(run, x, y, a, range, cone = .13) {
  for (const c of run.pickups) if (c.cap && !c.heal && !(c.wait > 0) && !settled(run, c) && hypot(c.x - x, c.y - y) < range && Math.abs(angDiff(a, Math.atan2(c.y - y, c.x - x))) < cone + .5 / hypot(c.x - x, c.y - y) && run.sees(x, y, c.x, c.y)) return c;
  return null;
}
// Straight line out to len, stopped by blocks and by corners.
// { x, y, d, w: wall hit or null, bend: outside corner it flew off or null }
export function reach(run, x, y, a, len) {
  const c = Math.cos(a), s = Math.sin(a);
  let l = len, w = null, bend = null;
  const b = stop(run, x, x + c * len, y, s / Math.max(.05, Math.abs(c)));
  if (b) { l = Math.max(0, Math.abs((b.x - x) / c) - .02); if (b.a > 0) bend = b; }
  let x1 = x + c * l, y1 = y + s * l;
  if (b && !bend) w = { o: null, x: x1, y: y1, nx: -Math.sign(c), ny: 0 };
  const h = run.T.ray(x, y, x1, y1);
  if (h) { w = h; bend = null; x1 = h.x; y1 = h.y; l = hypot(x1 - x, y1 - y); }
  return { x: x1, y: y1, d: l, w, bend };
}
// Something in the sights that can be broken: where the aim meets it, or null. Seekers,
// saws and the thunderclap have to be told, or they'd leave a wall standing for ever.
// Only where a level says { bore: true }: ITCH, RASH, FEVER and SEPSIS are tuned to guns
// that leave walls to him, and got harder when these didn't. What he plainly means goes everywhere (meant, below).
// Things with { melts: true } give way to fire alone, however much hp they have; whoever
// built them counts what the fire takes.
export const brittle = (run, o, els = '') => !!o && o.live && o.hp > 0 && (o.hp < 1e6 ? !!run.level.bore : !!o.melts && els.includes('B'));
export function obstacle(run, m, len, els) { const w = reach(run, m.ex, m.ey, m.a, len).w; return w && brittle(run, w.o, els) ? w : null; }
// Right in front of him (6 m), in his sights and nobody to shoot at: then he means the thing itself, in any level.
// Ask only once it's clear nobody's there.
export function meant(run, m, els) {
  const w = obstacle(run, m, 14, els) || reach(run, m.ex, m.ey, m.a, 6).w;
  return w?.o ? w.o.live && w.o.hp > 0 ? w : beside(run, w.x, w.y) : null;
}
// He hits something solid, and a hand beside it is a thing that gives way: that's the one he means.
export function beside(run, x, y) {
  let best = null, bd = .8;
  for (const o of run.T.blocks) if (o.live && o.hp > 0 && o.hp < 1e6) {
    const X = clamp(x, o.x0 + o.px, o.x1 + o.px), Y = clamp(y, o.y0 + o.py, o.y1 + o.py), d = hypot(X - x, Y - y);
    if (d < bd) { bd = d; best = { o, x: X, y: Y, nx: 0, ny: 0 }; }
  }
  return best;
}
export const near = (px, py, x0, y0, x1, y1) => {
  const dx = x1 - x0, dy = y1 - y0, k = clamp(((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return { x: x0 + dx * k, y: y0 + dy * k, k, d: hypot(px - x0 - dx * k, py - y0 - dy * k) };
};
// Beams and bolts change a capsule they cross.
export function poke(run, x0, y0, x1, y1, r = .2) {
  for (const c of run.pickups) if (c.cap) { const q = near(c.x, c.y, x0, y0, x1, y1); if (q.d < .75 + r && pokeCell(run, { x: q.x, y: q.y, r })) return true; }
  return false;
}
// Enemy orbs, spores and loose shields look for our shots by position. Flames,
// saws and beams do their own hitting and aren't in that list, so where one
// crosses something of theirs it leaves a mark there for a single step.
export function swat(run, els, x0, y0, x1, y1, r, dmg = 4) {
  for (const b of run.bolts) {
    if (b.gone) continue;
    const q = near(b.x, b.y, x0, y0, x1, y1);
    if (q.d < b.r + r + .4 && due(run, b, 'swat', .1)) spawn(run, 'mark', els, q.x, q.y, (x1 - x0) || .01, y1 - y0, { r, dmg, pierce: 1e9, still: true, free: true, nopoke: true, life: 1.5 / 120 });
  }
}
export function steer(s, want, rate, dt, v) {
  const a = Math.atan2(s.vy, s.vx), d = angDiff(a, want), k = rate * dt, b = a + clamp(d, -k, k);
  s.vx = Math.cos(b) * v; s.vy = Math.sin(b) * v;
}

// ---- Surfaces. Floors are lines you can jump through, but they're drawn thick,
// so a crawler treats both floors and blocks as slabs with four sides:
// 0 top, 1 right, 2 bottom, 3 left. way 1 is clockwise (right along a top).
const THICK = { plate: 1.25, rib: .62 };
const isFloor = (T, o) => T.floors[o.id] === o;
const topY = (T, o, x) => (isFloor(T, o) ? T.height(o, x) : o.y1 + o.py);
const lowY = (T, o, x) => (isFloor(T, o) ? T.height(o, x) - (THICK[o.look] ?? .6) : o.y0 + o.py);

// Crossing a floor. from: 1 only its top stops you, 2 both faces do.
export function deck(run, x0, y0, x1, y1, faces = 1) {
  const T = run.T;
  let best = null;
  for (const f of T.floorsNear(x1)) {
    if (!f.live || x1 < f.x0 + f.px || x1 > f.x1 + f.px) continue;
    const h0 = T.height(f, x0), h1 = T.height(f, x1);
    if (y0 >= h0 - .02 && y1 < h1) { if (!best || h1 > best.y) best = { o: f, x: x1, y: h1, nx: 0, ny: 1, deck: true }; }
    else if (faces > 1) { const l = THICK[f.look] ?? .6; if (y0 <= h0 - l + .02 && y1 > h1 - l && !best) best = { o: f, x: x1, y: h1 - l, nx: 0, ny: -1, deck: true }; }
  }
  if (best) { const f = best.o, m = Math.atan2(f.y1 - f.y0, f.x1 - f.x0); best.nx = -Math.sin(m) * best.ny; best.ny *= Math.cos(m); }
  return best;
}
// Take hold of a surface where a ray or deck() met it.
export function latch(s, w, way) {
  s.o = w.o; s.side = Math.abs(w.ny) > .5 ? (w.ny > 0 ? 0 : 2) : w.nx > 0 ? 1 : 3;
  s.cx = w.x; s.cy = w.y; s.way = way; s.crawl = s.free = s.still = true;
}
// Which way round a surface keeps the direction you came in with.
export const wayOf = (w, vx, vy) => Math.sign(vx * w.ny - vy * w.nx) || 1;

// Move a latched shot `d` along its surface. With wrap it goes round edges;
// without, it returns false when the surface ends. Sets nx, ny, and tx, ty.
export function crawl(run, s, d, off, wrap = true) {
  const T = run.T;
  for (let n = 0; n < 5 && d > 1e-4; n++) {
    const o = s.o;
    if (!o.live) return false;
    if (!n) { s.cx += o.dx; s.cy += o.dy; }
    const x0 = o.x0 + o.px, x1 = o.x1 + o.px;
    if (s.side === 0 || s.side === 2) {
      const dir = s.side === 0 ? s.way : -s.way, end = dir > 0 ? x1 : x0, room = Math.max(0, (end - s.cx) * dir), go = Math.min(d, room);
      const y = s.side === 0 ? topY : lowY, sy = s.side === 0 ? 1 : -1, nx = s.cx + dir * go, b = T.ray(s.cx, s.cy + sy * .12, nx + dir * .02, y(T, o, nx) + sy * .12);
      if (b && b.o !== o && b.nx) { d -= Math.abs(b.x - s.cx) + .01; s.o = b.o; s.side = b.nx > 0 ? 1 : 3; s.cx = b.x; s.cy = b.y; continue; }
      s.cx = nx; s.cy = y(T, o, nx); d -= go;
      if (go >= room - 1e-6) {
        const next = joins(T, o, end, s.cy, dir, y);
        if (next) { s.o = next; s.cy = y(T, next, s.cx); d -= .001; continue; }
        if (!wrap) return false;
        s.side = dir > 0 ? 1 : 3; s.cx = end; d -= .001;
      }
    } else {
      const dir = s.side === 1 ? -s.way : s.way, sx = s.side === 1 ? 1 : -1, wx = s.side === 1 ? x1 : x0, end = dir > 0 ? topY(T, o, wx) : lowY(T, o, wx);
      s.cx = wx;
      const room = Math.max(0, (end - s.cy) * dir), go = Math.min(d, room), ny = s.cy + dir * go, b = T.ray(wx + sx * .12, s.cy, wx + sx * .12, ny + dir * .02);
      if (b && b.o !== o && b.ny) { s.o = b.o; s.side = b.ny > 0 ? 0 : 2; s.cx = b.x; s.cy = b.y; d -= .01; continue; }
      const f = room > .02 && deck(run, wx + sx * .12, s.cy, wx + sx * .12, ny, 2);
      if (f && f.o !== o && s.t - (s.swapT ?? -1) > .05) { s.o = f.o; s.side = f.ny > 0 ? 0 : 2; s.cx = f.x; s.cy = f.y; s.swapT = s.t; d -= .01; continue; }
      s.cy = ny; d -= go;
      if (go >= room - 1e-6) { if (!wrap) return false; s.side = dir > 0 ? 0 : 2; s.cy = end; d -= .001; }
    }
  }
  const flat = s.side === 0 || s.side === 2, m = flat && isFloor(T, s.o) ? Math.atan2(s.o.y1 - s.o.y0, s.o.x1 - s.o.x0) : 0, q = s.side === 0 ? 1 : -1;
  if (flat) { s.nx = -Math.sin(m) * q; s.ny = Math.cos(m) * q; } else { s.nx = s.side === 1 ? 1 : -1; s.ny = 0; }
  s.tx = s.ny * s.way; s.ty = -s.nx * s.way;
  s.x = s.cx + s.nx * off; s.y = s.cy + s.ny * off;
  return true;
}
// Ramps and decks laid end to end are one surface.
function joins(T, o, x, y, dir, at) {
  const q = x + dir * .1;
  for (const list of [T.floorsNear(q), T.blocksNear(q)]) for (const f of list) if (f !== o && f.live && q >= f.x0 + f.px && q <= f.x1 + f.px && Math.abs(at(T, f, x) - y) < .4) return f;
  return null;
}
