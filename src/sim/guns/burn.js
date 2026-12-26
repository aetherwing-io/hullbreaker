import { shoot, spawn, fired } from './index.js';
import { touches, due, nip, ignite, shove, latch, crawl, poke, swat, behind } from './kit.js';
import { flying } from './rivet.js';
import { hypot } from '../../core/math.js';

// B   Torch: a hot tongue that grows while you hold it, from six metres to nine. Whatever it
//     licks stays lit. It curls round edges, and pointed down it burns through a deck.
// BB  Furnace: a river of fire. It rolls along decks, climbs walls, shoves small
//     things back and leaves the ground burning.
export const guns = {
  B: {
    name: 'Torch', els: 'B',
    fire(run, g, dt, hold, m) {
      if (hold && !g.was) fired(run, 'torch', m);
      g.was = hold; g.charge = Math.max(0, Math.min(1, g.charge + (hold ? dt / .12 : -dt / .1))); g.long = Math.max(0, Math.min(1, (g.long || 0) + (hold ? dt / .9 : -dt / .5)));
      if (!hold || g.t > 0) return;
      g.t = Math.max(g.t, -dt) + .042;
      const l = g.long;
      puff(run, m, m.a + run.rng.range(-.14, .14) * (1 - .3 * l), 18 + 7.5 * l + run.rng.range(-2, 2), { els: 'B', r0: .2, r1: .72 + .08 * l, drag: 3.4 - .6 * l, life: .6 + .12 * l, tick: .1, dmg: 3.1, burn: [2.6, 8] });
      run.p.recoil = Math.max(run.p.recoil, .25);
    },
  },
  BB: {
    name: 'Furnace', els: 'BB',
    fire(run, g, dt, hold, m) {
      const p = run.p;
      if (hold && !g.was) fired(run, 'furnace', m);
      g.was = hold; g.charge = Math.max(0, Math.min(1, g.charge + (hold ? dt / .5 : -dt / .2)));
      if (!hold || g.t > 0) return;
      g.t = Math.max(g.t, -dt) + .034;
      const k = .55 + .45 * g.charge;
      puff(run, m, m.a + run.rng.range(-.1, .1), (21 + run.rng.range(-3, 3)) * k, { els: 'BB', big: true, r0: .3, r1: 1.3 * k, drag: 1.9, life: .74, tick: .1, dmg: 5, burn: [3, 9] });
      p.recoil = Math.max(p.recoil, .4);
      // Point it down and it holds you up, briefly.
      if (flying(p)) { p.vx -= m.c * 22 * dt * 6 * .4; if (m.s < -.5) p.vy = Math.max(p.vy, -4.5); }
    },
  },
};
function puff(run, m, a, v, o) {
  const s = shoot(run, m, 'flame', o.els, a, v, { ...o, r: o.r0, decks: 1, harmless: true, seed: run.rng.next(), lean: Math.cos(a) });
  // It goes with RIG, falls included, or it would be left hanging in the air above him.
  s.vx += run.p.vx * .55; s.ride = run.p.vy < 0 ? run.p.vy * .85 : 0; s.vy += s.ride || run.p.vy * .4;
  return s;
}

// A shield is a wall somebody carries. Fire that meets it spreads up and down its face and is
// gone: nothing behind it burns. The shield gets it all.
function shatter(run, s, f) {
  const v = s.o ? s.v : hypot(s.vx, s.vy), up = s.o || s.seed < .7 ? 1 : -1;
  s.on = f; s.o = null; s.crawl = s.free = s.still = false; s.ride = 0; s.r1 = Math.min(s.r1, .7); s.r = Math.min(s.r, s.r1); s.life = Math.min(s.life, s.t + .16 + .1 * s.seed);
  s.x = f.x + f.dir * (1.05 + s.r * .45); s.vx = f.vx + f.dir * (1 + 3 * s.seed); s.vy = up * v * (.3 + .35 * (s.seed * 7 % 1)); lap(run, s);
}
// The quarter more is for the burning, which doesn't take on steel.
function lap(run, s) {
  const f = s.on, x = f.dead ? null : f.shieldAt?.();
  if (x != null && due(run, f, s.els, s.tick)) nip(run, f, s.dmg * 1.25, s.els, { x, y: s.y, vx: -f.dir * 14, vy: 2, k: 'flame' });
}

function shade(run) {
  const g = run.gun;
  if (!(run.frame - g.shadeAt < 12)) { g.shadeAt = run.frame; g.shaded = 0; }
  return Math.max(.4, 1 - .2 * g.shaded++);
}

// A patch of burning deck.
export function plant(run, x, y, o, els = 'B', life = 2.8) {
  let n = 0, old = null;
  for (const s of run.shots) if (s.k === 'fire' && !s.gone) { if (Math.abs(s.x - x) < .85 && Math.abs(s.y - y) < .8) { s.t = Math.min(s.t, .3); return s; } n++; old ||= s; }
  if (n > 17) old.gone = true;
  return spawn(run, 'fire', els, x, y, 0, 0, { still: true, free: true, harmless: true, life, o, r: els === 'SB' ? 1.05 : .7, seed: run.rng.next() });
}
export function floorUnder(run, x, y, drop) { const g = run.T.ground(x, y, .3); return g && y - g.y < drop ? g : null; }

export const shots = {
  flame: {
    stray: 'strayFlame',
    step(run, s, dt) {
      const k = Math.exp(-s.drag * dt), u = s.t / s.life;
      s.r = s.r0 + (s.r1 - s.r0) * Math.pow(u, .6);
      if (s.o) {
        s.v *= k;
        if (!crawl(run, s, s.v * dt, s.r * .45, !s.big)) { s.o = null; s.crawl = s.free = s.still = false; s.vx = s.tx * s.v; s.vy = s.ty * s.v + 2; }
      } else { const w = s.ride * (1 - u * .5); s.vx *= k; s.vy = w + (s.vy - w) * k + (s.big ? 7 : 5) * u * dt; }
      if (s.on) return lap(run, s);
      if (s.t > s.life * .85) return;
      const w = behind(run, s, s.t < .02 ? run.p.x : s.px); if (w) return shatter(run, s, w);
      for (const f of run.foes) {
        if (!touches(f, s.x, s.y, s.r * .8) || !due(run, f, s.els, s.tick)) continue;
        // In a crowd the first bodies take the brunt and shade the ones behind.
        const c = Math.cos(run.p.aim), v = s.o ? s.tx : c, hot = s.big ? shade(run) : 1;
        nip(run, f, s.dmg * hot, s.els, { x: s.x + (f.x - s.x) * .7, y: s.y + (f.y + f.h * .5 - s.y) * .7, vx: v * 14, vy: 2, k: 'flame' });
        ignite(f, ...s.burn);
        if (s.big) shove(run, f, v * .5, 1.2);
      }
      poke(run, s.px, s.py, s.x, s.y, s.r * .3); swat(run, s.els, s.px, s.py, s.x, s.y, s.r * .5, s.dmg);
    },
    // Fire doesn't stop at a surface. It spreads along it, and likes to climb.
    wall(run, s, w) {
      if (!w.o) { s.gone = true; return; }
      const v = hypot(s.vx, s.vy), along = s.vx * w.ny - s.vy * w.nx;
      // Steeply down on a deck the torch goes through it, or whoever is below him would be out of reach.
      if (w.deck && !s.big && Math.abs(along) < v * .8) { s.decks = 0; if (run.frame % 3 === 0) run.emit('scorch', { x: w.x, y: w.y, nx: w.nx, ny: w.ny }); return; }
      const up = w.nx < 0 ? 1 : -1, way = Math.abs(along) > v * .3 ? Math.sign(along) : Math.abs(w.ny) > .5 ? run.rng.sign() : run.rng.chance(.85) ? up : -up;
      latch(s, w, way); s.v = Math.max(Math.abs(along), v * .62);
      if (s.big && w.ny > .5 && s.t > .12) plant(run, w.x, w.y, w.o, 'BB');
      crawl(run, s, 0, s.r * .45, false);
    },
  },
  fire: {
    step(run, s) {
      const o = s.o;
      if (o) { if (!o.live) { s.gone = true; return; } s.x += o.dx; s.y += o.dy; }
      if (s.t > s.life - .3) return;
      // A firefly's fire creeps along the deck, one step each way.
      if (s.creep && s.t > .7) { s.creep = false; for (const d of [-1.35, 1.35]) { const g = run.path.bendBetween(s.x, s.x + d) ? null : floorUnder(run, s.x + d, s.y + .5, 1.2); if (g) plant(run, s.x + d, g.y, g.o, 'SB', 3.4); } }
      for (const f of run.foes) if (touches(f, s.x, s.y + .35, s.r) && due(run, f, 'fire', .25)) {
        nip(run, f, 2.6, s.els, { x: f.x, y: s.y + .4, vx: 0, vy: 5, k: 'fire' });
        ignite(f, 1.2, 8);
      }
    },
  },
};
