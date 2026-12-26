import { hypot } from '../../core/math.js';
import { eye } from '../player.js';
import { spare, pokeCell } from '../cells.js';
import { carries } from './round.js';
import * as rivet from './rivet.js';
import * as arc from './arc.js';
import * as seek from './seek.js';
import * as burn from './burn.js';
import * as fused from './fused.js';
import { deck, stepBurns, alive } from './kit.js';

// A gun is { name, els, fire(run, g, dt, hold, muzzle) }, called every step.
// Keys are one or two of R A S B in that order: 'R', 'A', 'RR', 'RA', 'SB'...
// The state in run.gun is new each time the cells change. Everyone may read:
//   firing  the trigger is held and the gun is able to work
//   down    the trigger is held, even mid-dash or while staggered, when nothing
//           fires but a charge, or whoever is marked, shouldn't be thrown away
//   charge  0..1: barrel spin, charge, beam growth, flame pressure, how many are marked
// A shot kind is { step?, hit?, wall?, end? }. Shot flags: pierce (how many more
// enemies it goes through), still (moves itself), free (ignores walls and corners),
// harmless, nopoke (leaves capsules alone), decks (1: stops on floors from above,
// 2: from below too).
export const GUNS = { ...rivet.guns, ...arc.guns, ...seek.guns, ...burn.guns, ...fused.guns };
export const SHOTS = { ...rivet.shots, ...arc.shots, ...seek.shots, ...burn.shots, ...fused.shots };

const ORDER = 'RASB';
export const gunKey = cells => [...cells].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join('');
export const gunSpec = key => GUNS[key] || GUNS[key[0]] || GUNS.R;

// The end of the barrel, pulled in if it would poke into a wall or round a corner.
export const REACH = 1.58;   // shoulder to the painted end of the rifle
export function muzzle(run, a = run.p.aim) {
  const p = run.p, e = eye(p), c = Math.cos(a), s = Math.sin(a), m = { x: e.x + c * REACH, y: e.y + s * REACH, ex: e.x, ey: e.y, a, c, s };
  const b = run.path.bendBetween(e.x, m.x), w = run.T.ray(e.x, e.y, m.x, m.y);
  if (b) { const k = (b.x - e.x) / (m.x - e.x); m.x = b.x - Math.sign(c) * .03; m.y = e.y + s * REACH * k; }
  if (w && w.k > 0) { m.x = w.x + w.nx * .04; m.y = w.y + w.ny * .04; }
  // Something right in front of him: fire into it, not from behind it.
  let k = 1; const dx = m.x - e.x, dy = m.y - e.y;
  for (const f of run.foes) {
    if (f.dead || f.ghost || Math.abs(f.x - e.x) > f.w * .5 + REACH || f.y > e.y + REACH || f.y + f.h < e.y - REACH) continue;
    let k0 = 0, k1 = k; for (const [o, d, lo, hi] of [[e.x, dx, f.x - f.w * .5, f.x + f.w * .5], [e.y, dy, f.y, f.y + f.h]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) k0 = 2; } else { const q = (lo - o) / d, r = (hi - o) / d; k0 = Math.max(k0, Math.min(q, r)); k1 = Math.min(k1, Math.max(q, r)); } }
    if (k0 < k1) k = Math.max(0, k0 - .06);
  }
  if (k < 1) { m.x = e.x + dx * k; m.y = e.y + dy * k; }
  return m;
}

export function stepGun(run, i, dt) {
  const g = run.gun, spec = gunSpec(g.key), p = run.p;
  g.t -= dt;
  const hold = !!i.fire && p.st !== 'dash' && p.hurtT <= 0;
  g.down = !!i.fire; g.firing = hold;
  spec.fire(run, g, dt, hold, muzzle(run));
  if (p.press.purge) purge(run);
}

// Throw the older cell as a bomb.
function purge(run) {
  if (run.cells.length < 2) { run.emit('dry', {}); return; }
  const el = spare(run), m = muzzle(run);
  run.shots.push(shot('purge', el, m.ex, m.ey, m.c * 24 + run.p.vx * .4, m.s * 24 + 5, { r: .5, dmg: 0, life: .62, el }));
  run.emit('purge', { x: m.x, y: m.y, el });
  run.p.grace = Math.max(run.p.grace, .25);
  run.regun();
}

export function shot(k, els, x, y, vx, vy, o = {}) {
  return { k, els, x, y, vx, vy, px: x, py: y, r: .16, dmg: 1, life: .8, t: 0, pierce: 0, ...o };
}
export function spawn(run, ...a) { const s = shot(...a); run.shots.push(s); return s; }
// Leave the muzzle at angle a. The first step is swept from the shoulder, so
// something hugging RIG, or a wall he's pressed against, is still hit.
export function shoot(run, m, k, els, a, v, o) {
  const s = spawn(run, k, els, m.x, m.y, Math.cos(a) * v, Math.sin(a) * v, o);
  s.ox = m.ex; s.oy = m.ey; s.mx = m.x; s.my = m.y;   // mx, my: where it left the gun, for the view
  return s;
}
export const fired = (run, k, m, o) => run.emit('fire', { k, x: m.x, y: m.y, a: m.a, ...o });

export function hits(f, x0, y0, x1, y1, r) {
  if (f.shape) return f.shape(x0, y0, x1, y1, r);
  // Swept circle against the enemy's box, sampled finely enough for our speeds.
  const n = Math.max(1, Math.ceil(hypot(x1 - x0, y1 - y0) / .4));
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
    const dx = Math.max(Math.abs(x - f.x) - f.w * .5, 0), dy = Math.max(Math.abs(y - (f.y + f.h * .5)) - f.h * .5, 0);
    if (dx * dx + dy * dy < r * r) return { x, y };
  }
  return null;
}

const FINDS = new Set(['dart', 'missile', 'firefly']);
export function stepShots(run, dt) {
  const list = run.shots, down = run.p.st === 'down' || run.p.st === 'recover';
  if (down) { run.gun.firing = run.gun.down = run.gun.armed = false; run.gun.charge = 0; if (run.gun.marks) run.gun.marks.length = 0; }
  stepBurns(run, dt);
  for (let n = 0; n < list.length; n++) {
    const s = list[n], K = SHOTS[s.k] || {};
    s.t += dt; s.px = s.ox ?? s.x; s.py = s.oy ?? s.y; s.ox = s.oy = undefined;
    if (K.step && K.step(run, s, dt) === false) continue;
    if (s.gone) continue;
    if (!s.still) { s.x += s.vx * dt; s.y += s.vy * dt; }
    if (!s.free) {
      // Nothing curves round a corner. Off an outside edge it flies straight on;
      // into an inside corner it hits the wall.
      const b = run.path.bendBetween(s.px, s.x);
      if (b && !s.crawl && !carries(run, b, s.vx, s.y, s.vy / Math.max(1, Math.abs(s.vx)), FINDS.has(s.k))) {
        if (b.a > 0) { s.gone = true; run.emit(K.stray || 'stray', { s, bend: b }); continue; }
        s.x = b.x - Math.sign(s.vx) * .02;
        if (K.wall) K.wall(run, s, { x: s.x, y: s.y, nx: -Math.sign(s.vx), ny: 0 });
        else { s.gone = true; run.emit('spark', { x: s.x, y: s.y, nx: -Math.sign(s.vx), ny: 0, els: s.els }); }
        if (s.gone) continue;
      }
      const w = run.T.ray(s.px, s.py, s.x, s.y) || (s.decks && deck(run, s.px, s.py, s.x, s.y, s.decks));
      if (w) {
        if (w.o.hp && !w.deck) run.crack(w.o, s.dmg);
        s.x = w.x; s.y = w.y;
        if (K.wall) K.wall(run, s, w); else { s.gone = true; run.emit('spark', { x: w.x, y: w.y, nx: w.nx, ny: w.ny, els: s.els }); }
        if (s.gone) continue;
      }
    }
    if (!s.harmless) {
      for (const f of run.foes) {
        if (!alive(f) || (s.seen && s.seen.has(f))) continue;
        const h = hits(f, s.px, s.py, s.x, s.y, s.r);
        if (!h) continue;
        if (K.hit) K.hit(run, s, f, h);
        else {
          run.strike(f, s.dmg, s.els, { x: h.x, y: h.y, vx: s.vx, vy: s.vy, k: s.k });
          if (s.soft) f.flash = Math.min(f.flash, .025);
          if (s.pierce-- > 0) (s.seen ||= new Set()).add(f); else s.gone = true;
        }
        if (s.gone) break;
      }
      // One pull is one step: a volley shares its touch.
      if (!s.gone && !s.nopoke && !s.volley?.poked && pokeCell(run, s)) { if (s.volley) s.volley.poked = true; if (!s.pierce) s.gone = true; }
    }
    if (s.t > s.life && !s.gone) { s.gone = true; if (K.end) K.end(run, s); }
  }
  if (list.some(s => s.gone)) run.shots = list.filter(s => !s.gone);
}

SHOTS.mark = { hit() {} };
SHOTS.purge = {
  step(run, s, dt) { s.vy -= 34 * dt; },
  wall(run, s) { burst(run, s); },
  hit(run, s) { burst(run, s); },
  end(run, s) { burst(run, s); },
};
function burst(run, s) {
  if (s.gone && s.done) return;
  s.gone = s.done = true;
  run.bolts.forEach(b => { if (hypot(b.x - s.x, b.y - s.y) < 11) b.gone = true; });
  run.burst(s.x, s.y, 8.5, 42, s.els, { purge: true, size: 'purge' });
  run.stop = .06;
}
