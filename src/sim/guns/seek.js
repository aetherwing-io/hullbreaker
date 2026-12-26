import { shoot, fired } from './index.js';
import { alive, fair, mid, within, seek, targets, capsuleAt, steer, reach, meant } from './kit.js';
import { kick } from './rivet.js';
import { hypot } from '../../core/math.js';

// S   Darts: thrown wide in pairs, they close like pincers and never miss. Light hits.
// SS  Swarm: a volley fans out behind the aim, hangs in the air for a beat, then
//     every missile lights at once and turns in.
export const guns = {
  S: {
    name: 'Darts', els: 'S',
    fire(run, g, dt, hold, m) {
      if (!hold || g.t > 0) return;
      g.t = .33;
      const wide = run.rng.range(.85, 1.15), cap = sighted(run, m), volley = {}, straight = !cap && !seek(run, m.ex, m.ey, m.a, { range: 20, cone: 1.6 }) && meant(run, m);
      // Thrown wide, but not into the wall he's hanging on, and straight at one that's in the way with nobody about.
      for (const side of [1, -1]) shoot(run, m, 'dart', 'S', straight ? Math.atan2(straight.y - m.y, straight.x - m.x) + side * .05 : m.a + side * (reach(run, m.ex, m.ey, m.a + side * wide, 2.6).w ? -.12 : wide), 19, { dmg: 6, life: 1.9, r: .24, aim: m.a, side, cap, volley });
      kick(run, .4);
      fired(run, 'dart', m);
    },
  },
  SS: {
    name: 'Swarm', els: 'SS',
    fire(run, g, dt, hold, m) {
      if (!hold || g.t > 0) return;
      g.t = .96;
      const list = targets(run, m.ex, m.ey, m.a, 26, 5), n = 8, cap = sighted(run, m), volley = {};
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1) * 2 - 1;
        shoot(run, m, 'missile', 'SS', m.a + u * 1.5, 19 + run.rng.range(-3, 3) - Math.abs(u) * 3, {
          dmg: 7.1, life: 2.3, r: .28, aim: m.a, u, light: .44 + Math.abs(u) * .1, foe: list.length ? list[i % list.length] : null, cap: i === 4 ? cap : null, volley, spin: run.rng.range(-1, 1),
        });
      }
      kick(run, 1);
      fired(run, 'swarm', m);
    },
  },
};

// A capsule in the sights with nobody in front of it.
function sighted(run, m) {
  const c = capsuleAt(run, m.ex, m.ey, m.a, 14);
  return c && !seek(run, m.ex, m.ey, m.a, { range: hypot(c.x - m.ex, c.y - m.ey) - 1, cone: .25 }) ? c : null;
}
// Chase s.foe, choosing a new one when it dies. Capsules in the sights count.
function chase(run, s, o) {
  if (s.cap) { if (s.cap.gone || s.cap.wait > 0) s.cap = null; else return Math.atan2(s.cap.y - s.y, s.cap.x - s.x); }
  if (!s.foe || !fair(run, s.foe)) {
    s.look = (s.look || 0) - 1;
    if (s.look < 0) { s.look = 8; s.foe = seek(run, s.x, s.y, Math.atan2(s.vy, s.vx), o); if (!s.foe) s.cap = capsuleAt(run, s.x, s.y, s.aim, 14, .3); }
  }
  return s.foe && fair(run, s.foe) ? Math.atan2(mid(s.foe) - s.y, s.foe.x - s.x) : null;
}

export const shots = {
  dart: {
    step(run, s, dt) {
      if (s.t < .1) return;
      const want = chase(run, s, { range: 20, turn: 3 }), v = Math.min(27, 17 + s.t * 30);
      steer(s, want ?? s.aim, (want === null ? 5 : 8) + s.t * 22, dt, v);
    },
  },
  missile: {
    step(run, s, dt) {
      if (s.t < s.light) {
        const k = Math.exp(-6.5 * dt); s.vx *= k; s.vy = s.vy * k + (s.t > .2 ? Math.sin(s.t * 30 + s.u * 9) * .06 : 0);
        s.hang = s.t > .2; s.face = s.hang ? s.face : Math.atan2(s.vy, s.vx);
        return;
      }
      if (!s.lit) {
        s.lit = true; s.hang = false; s.v = 9;
        if (!s.foe || !fair(run, s.foe)) s.foe = null;
        if (Math.abs(s.u) < .2 && s.u > 0) run.emit('swarmTurn', { x: s.x, y: s.y });
      }
      s.v = Math.min(36, s.v + 85 * dt);
      const want = chase(run, s, { range: 26 });
      // Nobody about: converge on a point well down the aim line.
      const a = want ?? s.aim - s.u * .35 * Math.max(0, 1 - (s.t - s.light) * 2.5);
      steer(s, a, 15 + (s.t - s.light) * 26, dt, s.v); s.face = Math.atan2(s.vy, s.vx);
    },
    hit(run, s, f, h) { run.strike(f, s.dmg, s.els, { ...h, vx: s.vx, vy: s.vy, k: 'missile' }); pop(run, s, f); },
    wall(run, s) { pop(run, s); },
    end(run, s) { pop(run, s); },
  },
};
function pop(run, s, not) {
  s.gone = true;
  for (const f of within(run, s.x, s.y, 1.5)) if (f !== not) run.strike(f, 3.4, s.els, { x: f.x, y: mid(f), vx: (f.x - s.x) * 8, vy: 4, k: 'missile' });
  run.emit('pop', { x: s.x, y: s.y, r: 1.2, els: s.els, k: 'missile' });
}
