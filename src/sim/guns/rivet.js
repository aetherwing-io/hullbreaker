import { shoot, fired } from './index.js';
import { seek, deck, flinch } from './kit.js';
import { hypot } from '../../core/math.js';

// R   Rivets: the honest gun. Quick, straight, accurate, never the wrong answer.
//     Every fifth is a fat one. They go through a deck and leave a hot hole in it.
// RR  Hammerstorm: spins up while you hold it, then hoses. Slugs go through the
//     first body, and skip off walls and decks toward somebody new.
export const kick = (run, k) => { run.p.recoil = Math.min(1, run.p.recoil + k); };
export const flying = p => !p.on && p.st === 'air';

export const guns = {
  R: {
    name: 'Rivets', els: 'R',
    fire(run, g, dt, hold, m) {
      if (!hold || g.t > 0) return;
      g.t = .105; g.n = (g.n || 0) + 1;
      const big = g.n % 5 === 0, side = big ? 0 : (g.n % 2 ? 1 : -1) * .07, a = m.a + run.rng.range(-.018, .018);
      // The five add up to what five plain ones did.
      shoot(run, { ...m, x: m.x - m.s * side, y: m.y + m.c * side }, 'rivet', 'R', a, 46, { dmg: big ? 5.8 : 3.8, life: .5, r: big ? .3 : .2, big });
      kick(run, big ? 1 : .75);
      fired(run, 'rivet', m, { big });
    },
  },
  RR: {
    name: 'Hammerstorm', els: 'RR',
    fire(run, g, dt, hold, m) {
      const p = run.p;
      g.charge = Math.max(0, Math.min(1, g.charge + (hold ? dt / .8 : -dt / .45)));
      if (hold && !g.was) fired(run, 'spinup', m, { quiet: true });
      g.was = hold;
      if (!hold || g.t > 0 || g.charge < .12) return;
      g.t = Math.max(g.t, -dt) + .15 - .108 * g.charge;
      g.n = (g.n || 0) + 1;
      const side = [-.15, 0, .15][g.n % 3], a = m.a + run.rng.range(-.045, .045) * (.4 + g.charge);
      shoot(run, { ...m, x: m.x - m.s * side, y: m.y + m.c * side }, 'slug', 'RR', a, 46, { dmg: 2.75, life: .66, soft: true, pierce: 1, r: .24, skips: 2, decks: 1, n: g.n });
      kick(run, .4);
      // It pushes. In the air you can lean on it: the stream slows a fall.
      if (flying(p)) { p.vx -= m.c * .4; if (m.s < -.5) p.vy = Math.max(p.vy, -6); }
      fired(run, 'hammerstorm', m, { spin: g.charge });
    },
  },
};

export const shots = {
  rivet: {
    step(run, s, dt) { const k = deck(run, s.px, s.py, s.x + s.vx * dt, s.y + s.vy * dt, 2); if (k && k.o !== s.last) { s.last = k.o; run.emit('dent', { x: k.x, y: k.y, nx: k.nx, ny: k.ny, a: Math.atan2(s.vy, s.vx), big: s.big, through: true }); } },
    hit(run, s, f, h) {
      run.strike(f, s.dmg, s.els, { ...h, vx: s.vx, vy: s.vy, k: s.big ? 'rivetBig' : 'rivet' });
      flinch(run, f, s.vx, s.big ? .2 : .07); s.gone = true;
    },
    wall(run, s, w) { s.gone = true; run.emit('spark', { x: w.x, y: w.y, nx: w.nx, ny: w.ny, els: 'R' }); run.emit('dent', { x: w.x, y: w.y, nx: w.nx, ny: w.ny, a: Math.atan2(s.vy, s.vx), big: s.big }); },
  },
  slug: {
    wall(run, s, w) {
      // It skips toward somebody. With nobody there it's spent: off a deck at once, off a wall after one skip.
      const v = hypot(s.vx, s.vy), d = 2 * (s.vx * w.nx + s.vy * w.ny), vx = s.vx - d * w.nx, vy = s.vy - d * w.ny, f = seek(run, w.x + w.nx * .06, w.y + w.ny * .06, Math.atan2(vy, vx), { range: 11, cone: .8 });
      if (s.skips-- <= (f ? 0 : 1) || !f && w.deck) { s.gone = true; run.emit('spark', { x: w.x, y: w.y, nx: w.nx, ny: w.ny, els: s.els }); return; }
      s.vx = vx; s.vy = vy;
      s.x = w.x + w.nx * .06; s.y = w.y + w.ny * .06; s.t = Math.min(s.t, .2);
      if (f) { const a = Math.atan2(f.y + f.h * .5 - s.y, f.x - s.x); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; }
      run.emit('spark', { x: w.x, y: w.y, nx: w.nx, ny: w.ny, els: s.els, skip: true });
    },
  },
};
