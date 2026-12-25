import { clamp, hypot, angDiff } from '../../core/math.js';
import { to } from './index.js';
import { ahead } from '../brain.js';

// Carrier: too fat to fly well, too scared not to. It hauls a cell up the route,
// always just ahead of you, and stops to pant. Shoot it down or simply grab it.
// Ignore it and it leaves, rudely.
export const carrier = {
  hp: 46, w: 1.9, h: 1.7, points: 500, heat: .16, touch: 0, adapts: false,
  init(run, f, o) {
    const pool = 'RASB'.split('').filter(e => !run.cells.includes(e) && e !== run.adapted);
    f.cell = o.cell || run.rng.pick(pool.length ? pool : ['R', 'A', 'S', 'B']);
    f.jolt = false; f.light = true; f.keep = true; f.wind = 1; f.age = 0; f.alone = 0; f.been = new Set(); f.look = -f.dir; f.fear = 0; f.hx = f.x; f.hy = f.y; f.jink = 0;
    f.onHit = (r, q, hurt, at) => { q.fear = 1; q.vx += clamp((at.vx || 0) * .05, -4, 4); q.vy += 1.5; if (q.st === 'doze') startle(r, q); else if (q.st === 'pant') flee(r, q); q.jink = .35; r.emit('carrierYelp', { x: q.x, y: q.y + .8, f: q }); };
    to(f, 'doze');
  },
  step(run, f, dt) {
    const p = run.p, cy = f.y + f.h / 2, dx = p.x - f.x, dy = p.y + .9 - cy, gap = hypot(dx, dy), alive = p.st !== 'down';
    f.fear = Math.max(0, f.fear - dt * .7); f.jink = Math.max(0, f.jink - dt);
    if (alive && gap < 1.45 && f.st !== 'bolt') { run.emit('carrierCaught', { x: f.x, y: cy, f }); run.slay(f, run.gun.key); return; }
    if (f.st !== 'doze' && f.st !== 'taunt' && f.st !== 'bolt') {
      f.age += dt; f.alone = gap > 15 ? f.alone + dt : 0;
      if (f.age > 26 || f.alone > 4.5) { to(f, 'taunt'); f.look = Math.sign(dx) || 1; run.emit('carrierTaunt', { x: f.x, y: cy, f }); }
    }
    let vx = 0, vy = 0, ease = 5;
    if (f.st === 'doze') {
      vx = (f.hx - f.x) * 2; vy = (f.hy + Math.sin(f.t * 1.6) * .3 - f.y) * 3;
      const e = run.eye(), eyed = Math.abs(angDiff(p.aim, Math.atan2(cy - e.y, f.x - e.x))) < .2 && gap < 15;
      if ((gap < 9 || eyed) && run.sees(f.x, cy, p.x, p.y + 1)) startle(run, f);
      if (p.y > f.y + 14) f.keep = false;
    } else if (f.st === 'startle') {
      vy = f.stT < .16 ? 8 : -1; ease = 16; f.look = Math.sign(dx) || 1;
      if (f.stT > .42) flee(run, f);
    } else if (f.st === 'flee') {
      const g = f.goal, ex = g.x - f.x, ey = g.y - f.y, e = hypot(ex, ey) || 1, rush = gap < 5.2 && f.wind > 0 ? 1 : 0;
      f.wind = clamp(f.wind + (rush ? -.85 : .12) * dt, 0, 1);
      const v = 8.1 + rush * 4.6 + f.fear * 1.5 + run.diagnosis * .35, wob = Math.sin(f.t * 9) * (1.4 + f.jink * 9);
      vx = ex / e * v - ey / e * wob; vy = ey / e * v + ex / e * wob; f.look = Math.abs(ex) > .5 ? Math.sign(ex) : f.look;
      const w = run.T.ray(f.x, cy, f.x + Math.sign(vx) * 1.6, cy); if (w) { vx = 0; vy = 9; } // up and over
      if (e < 1.1 || f.stT > 3.4) { if (gap > 6.2 || f.wind <= .05) { to(f, 'pant'); run.emit('carrierPant', { f }); } else flee(run, f); }
    } else if (f.st === 'pant') {
      // Out of breath, looking back to see if you gave up.
      vy = Math.sin(f.stT * 7) * 1.1 - .35; f.look = Math.sign(dx) || 1; f.wind = Math.min(1, f.wind + dt * .55);
      if ((gap < 5 && f.stT > .38) || (gap < 10 && f.stT > 1.7)) flee(run, f);
    } else if (f.st === 'taunt') {
      f.look = Math.sign(dx) || 1; vx = Math.cos(f.stT * 15) * 2.6 * (f.stT > .35 && f.stT < 1.1 ? 1 : 0); vy = .4; ease = 12;
      if (f.stT > .62 && !f.blew) { f.blew = true; run.emit('raspberry', { x: f.x - f.look * .9, y: cy - .2, dir: -f.look, f }); }
      if (f.stT > 1.45) { to(f, 'bolt'); run.emit('carrierBolt', { x: f.x, y: cy, f }); }
    } else if (f.st === 'bolt') {
      f.look = 1; vx = 7; vy = 30; ease = 3.2; f.touch = 0;
      if (f.stT > 1.3) f.dead = f.lost = true;
    }
    f.vx += (vx - f.vx) * Math.min(1, ease * dt); f.vy += (vy - f.vy) * Math.min(1, ease * dt);
    const s = f.st !== 'bolt' && run.T.solid(f.x + f.vx * dt + Math.sign(f.vx) * .8, cy); if (s) f.vx = -f.vx * .4;
    f.x = clamp(f.x + f.vx * dt, 1.5, run.path.length - 1.5); f.y += f.vy * dt;
  },
};
function startle(run, f) { to(f, 'startle'); f.fear = 1; f.keep = false; run.emit('carrierStartle', { x: f.x, y: f.y + 1, f }); }
// The next stop is wherever RIG has to go anyway. Off the map, any deck that's
// higher, near, away from RIG and not used yet.
function flee(run, f) {
  const p = run.p, T = run.T; let best = null, bs = -Infinity;
  const way = ahead(run, 3, { x: f.x, y: f.y - .5 }).find(q => !f.been.has(q.o) && hypot(q.x - f.x, q.y + 1 - f.y) > 1.5 && hypot(q.x - f.x, q.y - f.y) < 16 && !T.solid(clamp(q.x, q.x0, q.x1), q.y + 1.8));
  if (way) { f.been.add(way.o); f.goal = { x: way.x, y: way.y + .95 }; to(f, 'flee'); return; }
  const go = (o, x, y) => {
    const ex = x - f.x, ey = y - f.y; if (Math.abs(ex) > 15 || ey > 8.5 || ey < -3 || f.been.has(o)) return;
    if (T.solid(x, y + 1)) return;
    let s = Math.min(ey, 5) * .8 + clamp(ex, -6, 10) * .16 - hypot(ex, ey) * .22 + Math.min(9, hypot(x - p.x, y - p.y)) * .3;
    if (ey < .5) s -= 2.5; if (T.ray(f.x, f.y + 1, x, y + 1)) s -= 1.2;
    if (s > bs) { bs = s; best = { o, x, y }; }
  };
  for (const o of T.floors) if (o.live && Math.abs((o.x0 + o.x1) / 2 - f.x) < 24) { const a = o.x0 + o.px + 1, b = o.x1 + o.px - 1, x = a > b ? (a + b) / 2 : clamp(f.x + (p.x < f.x ? 3 : -3), a, b); go(o, x, T.height(o, x) + .95); }
  for (const o of T.blocks) if (o.live && !o.slick && Math.abs((o.x0 + o.x1) / 2 - f.x) < 14) go(o, (o.x0 + o.x1) / 2 + o.px, o.y1 + o.py + .95);
  if (best) { f.been.add(best.o); f.goal = best; } else { f.been.clear(); f.goal = { x: f.x + (f.x > run.path.length - 8 ? -7 : 7), y: f.y + 3 }; f.age += 4; }
  to(f, 'flee');
}
