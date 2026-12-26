import { spawn, fired, hits } from './index.js';
import { alive, fair, mid, reach, poke, swat, capsuleAt } from './kit.js';
import { kick, flying } from './rivet.js';
import { clear } from './round.js';
import { hypot, angDiff } from '../../core/math.js';

// A   Bolt: instant. Snaps to what you nearly aimed at and jumps to one neighbour.
// AA  Railsplitter: hold to charge, let go for a lance the length of the screen
//     that goes through everyone. A tap is a quick needle of light, and whoever
//     never lets go gets the full lance a beat after it's ready.
const RANGE = 14;

export const guns = {
  A: {
    name: 'Bolt', els: 'A',
    fire(run, g, dt, hold, m) {
      if (!hold || g.t > 0) return;
      g.t = .27;
      const end = reach(run, m.ex, m.ey, m.a, RANGE), pts = [{ x: m.x, y: m.y }];
      // A capsule in the sights is what you meant, unless someone's in front of it.
      let got = pick(run, m, end), cap = capsuleAt(run, m.ex, m.ey, m.a, RANGE);
      if (cap && got) { if (hypot(got.at.x - m.ex, got.at.y - m.ey) < hypot(cap.x - m.ex, cap.y - m.ey) - 1) cap = null; else got = null; }
      if (got) {
        pts.push(got.at);
        run.strike(got.f, 10, 'A', { ...got.at, vx: m.c * 20, vy: m.s * 20, k: 'bolt' });
        const next = neighbour(run, got.f, got.at);
        if (next) { const q = { x: next.x, y: mid(next) }; pts.push(q); run.strike(next, 6, 'A', { ...q, vx: (q.x - got.at.x) * 4, vy: (q.y - got.at.y) * 4, k: 'bolt' }); }
      } else if (cap) { pts.push({ x: cap.x, y: cap.y }); poke(run, cap.x, cap.y, cap.x, cap.y); } else {
        pts.push({ x: end.x, y: end.y });
        poke(run, m.x, m.y, end.x, end.y);
        if (end.w) { if (end.w.o?.hp) run.crack(end.w.o, 10); run.emit('spark', { x: end.x, y: end.y, nx: end.w.nx, ny: end.w.ny, els: 'A' }); }
      }
      for (let i = 1; i < pts.length; i++) swat(run, 'A', pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, .3, 10);
      spawn(run, 'bolt', 'A', m.x, m.y, 0, 0, { mx: m.x, my: m.y, still: true, free: true, harmless: true, life: .15, pts, bend: !got && !cap && end.bend, a: m.a });
      kick(run, .6);
      fired(run, 'bolt', m);
    },
  },
  AA: {
    name: 'Railsplitter', els: 'AA',
    fire(run, g, dt, hold, m) {
      const p = run.p;
      if (g.down && g.t <= 0) {
        const was = g.charge;
        g.charge = Math.min(1, g.charge + dt / .95); g.armed = true;
        if (!was) fired(run, 'railcharge', m, { quiet: true });
        if (was < 1 && g.charge === 1) run.emit('charged', { x: m.x, y: m.y });
        g.full = g.charge === 1 ? (g.full || 0) + dt : 0;
      }
      // A dash or a stagger holds the charge. It goes off after.
      if (g.down && !(g.full > .25) || !g.armed || p.st === 'dash' || p.hurtT > 0) return;
      const c = g.charge; g.charge = g.full = 0; g.armed = false; g.t = .15;
      lance(run, m, c);
      p.recoil = 1;
      if (c > .4) {
        if (flying(p)) { p.vx -= m.c * 11 * c; p.vy -= m.s * 10 * c; } else if (p.on) p.vx -= m.c * 8 * c;
        run.shake(m.x, m.y, .1 + .35 * c * c);
      }
      fired(run, 'railsplitter', m, { charge: c });
    },
  },
};

// What a snap shot hits: whatever is on the line, else whoever is nearly on it.
function pick(run, m, end) {
  let best = null, bs = Infinity;
  for (const f of run.foes) {
    if (!alive(f)) continue;
    const h = hits(f, m.ex, m.ey, end.x, end.y, .28), x = f.x, y = mid(f), d = hypot(x - m.ex, y - m.ey);
    if (h) { const s = hypot(h.x - m.ex, h.y - m.ey); if (s < bs) { bs = s; best = { f, at: h }; } continue; }
    const off = Math.abs(angDiff(m.a, Math.atan2(y - m.ey, x - m.ex)));
    if (d > RANGE || off > .24 || !fair(run, f) || !clear(run, m.ex, m.ey, f)) continue;
    const s = d + off * 30 + 2;
    if (s < bs) { bs = s; best = { f, at: { x, y } }; }
  }
  return best;
}
function neighbour(run, from, at) {
  let best = null, bd = 6;
  for (const f of run.foes) if (f !== from && fair(run, f)) { const d = hypot(f.x - at.x, mid(f) - at.y); if (d < bd && clear(run, at.x, at.y, f)) { bd = d; best = f; } }
  return best;
}
function lance(run, m, c) {
  const dmg = 7 + 24 * c + 44 * c * c, r = .16 + .5 * c, full = c >= .98;
  let end;
  for (let n = 0; n < 5; n++) { end = reach(run, m.ex, m.ey, m.a, 46); const o = end.w?.o; if (!o?.hp) break; run.crack(o, dmg); if (o.live) break; }
  let n = 0;
  for (const f of run.foes) {
    if (!alive(f)) continue;
    const h = hits(f, m.ex, m.ey, end.x, end.y, r);
    if (h) { n++; run.strike(f, dmg, 'AA', { ...h, vx: m.c * 40, vy: m.s * 40, k: 'rail', rail: full }); }
  }
  swat(run, 'AA', m.x, m.y, end.x, end.y, r, dmg);
  if (c > .5) for (const b of run.bolts) if (!b.stay && !b.through && hits({ x: b.x, y: b.y - .2, w: .4, h: .4 }, m.ex, m.ey, end.x, end.y, r)) b.gone = true;
  poke(run, m.x, m.y, end.x, end.y, r);
  if (full && n) run.stop = Math.max(run.stop, .05);
  if (end.w) run.emit('spark', { x: end.x, y: end.y, nx: end.w.nx, ny: end.w.ny, els: 'AA', big: c });
  spawn(run, 'lance', 'AA', m.x, m.y, 0, 0, { mx: m.x, my: m.y, still: true, free: true, harmless: true, life: .14 + .34 * c, ex: end.x, ey: end.y, c, a: m.a, bend: end.bend, d: end.d });
}

export const shots = { bolt: {}, lance: {} };
