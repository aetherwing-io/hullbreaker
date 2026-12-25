import { shoot, spawn, fired, hits } from './index.js';
import { alive, fair, mid, touches, within, due, nip, ignite, shove, seek, capsuleAt, reach, near, poke, swat, steer, latch, crawl, deck, wayOf, brittle, obstacle } from './kit.js';
import { kick, flying } from './rivet.js';
import { plant, floorUnder } from './burn.js';
import { clamp, hypot, angDiff } from '../../core/math.js';

// RA  Nailbomb: threes of nails that stick in anything. Current jumps nail to nail.
// RS  Ripsaw: saws that bite, then run along whatever they land on, edges and all.
// RB  Flak: one enormous bang. It throws you the other way.
// AS  Wisp: a ball of lightning on a live leash. Aim swings it. Let go: boom.
// AB  Sunlance: a hose of plasma that trails behind your aim and grows as you hold.
// SB  Fireflies: embers that circle you, then dive. Each splits to a second enemy
//     and leaves ground that burns and creeps.
export const guns = {
  RA: {
    name: 'Nailbomb', els: 'RA',
    fire(run, g, dt, hold, m) {
      if (!hold || g.t > 0) return;
      g.t = .5;
      for (let i = -1; i <= 1; i++) shoot(run, m, 'nail', 'RA', m.a + i * .095, 40 - Math.abs(i) * 3, { dmg: 4.4, life: .31 + i * .02, r: .2, decks: 1 });
      const all = run.shots.filter(s => s.k === 'nail' && !s.gone);
      for (let i = 0; i < all.length - 15; i++) all[i].t = Math.max(all[i].t, all[i].life - .1);
      kick(run, .9);
      if (flying(run.p)) run.p.vx -= m.c * 1.6;
      fired(run, 'nailbomb', m);
    },
  },
  RS: {
    name: 'Ripsaw', els: 'RS',
    fire(run, g, dt, hold, m) {
      if (!hold || g.t > 0) return;
      g.t = .47;
      shoot(run, m, 'saw', 'RS', m.a, 25, { life: 3.4, r: .5, decks: 2, harmless: true, id: g.n = (g.n || 0) + 1, bit: new Map(), slow: 0 });
      const all = run.shots.filter(s => s.k === 'saw' && !s.gone);
      for (let i = 0; i < all.length - 6; i++) all[i].t = Math.max(all[i].t, all[i].life - .15);
      kick(run, .8);
      fired(run, 'ripsaw', m);
    },
  },
  RB: {
    name: 'Flak', els: 'RB',
    fire(run, g, dt, hold, m) {
      const p = run.p;
      if (!hold || g.t > 0) return;
      g.t = .62;
      for (let i = 0; i < 9; i++) shoot(run, m, 'flak', 'RB', m.a + (i / 8 - .5) * .5 + run.rng.range(-.04, .04), 34 + run.rng.range(-7, 5), { dmg: 4, life: .16 + run.rng.range(0, .07), r: .26, decks: 1 });
      p.recoil = 1;
      // The kick is a move. Down is a jump, forward is a hop back.
      if (p.on || flying(p)) {
        if (m.s < -.4) { const up = -m.s * 18.5; if (p.vy < up) { p.vy = up; p.on = null; p.coyote = 0; p.cutable = false; if (p.st === 'ground') { p.st = 'air'; p.stT = 0; } } }
        if (p.on) p.vx -= m.c * 9; else if (Math.abs(m.c) > .3) { p.vx = clamp(p.vx - m.c * 13, -19, 19); p.lock = Math.max(p.lock, .1); }
      }
      run.shake(m.x, m.y, .22);
      fired(run, 'flak', m);
    },
  },
  AS: {
    name: 'Wisp', els: 'AS',
    fire(run, g, dt, hold, m) {
      if (g.ball?.gone) { g.ball = null; g.t = .42; }
      g.charge = g.ball ? Math.min(1, g.ball.t / 1.7) : 0;
      if (g.ball) { if (!g.down) detonate(run, g.ball); return; }
      if (!hold || g.t > 0) return;
      g.ball = shoot(run, m, 'wisp', 'AS', m.a, 9, { life: 1e9, r: .4, still: true, harmless: true, free: true, g, dist: 1.6, arcs: [], arcT: 0, home: false, ax: m.x, ay: m.y, idle: 0, blind: 0, need: 0, vx: m.c * 9, vy: m.s * 9 });
      kick(run, .6);
      fired(run, 'wisp', m);
    },
  },
  AB: {
    name: 'Sunlance', els: 'AB',
    fire(run, g, dt, hold, m) {
      if (!hold) {
        g.charge = Math.max(0, g.charge - dt / .35);
        if (g.beam) { g.beam.out = true; g.beam = null; }
        return;
      }
      if (!g.beam || g.beam.gone) {
        g.beam = spawn(run, 'sunlance', 'AB', m.x, m.y, 0, 0, { life: 1e9, still: true, free: true, harmless: true, pts: [], fade: 1, end: null });
        g.a = m.a; g.w = 0; g.past = [];
        fired(run, 'sunlance', m);
      }
      g.charge = Math.min(1, g.charge + dt / 1.5);
      // The beam is heavy: it swings after the aim, and its far end after that.
      g.w += (angDiff(g.a, m.a) * 230 - g.w * 21) * dt; g.w = clamp(g.w, -11, 11); g.a += g.w * dt;
      g.past.unshift(g.a); if (g.past.length > 60) g.past.pop();
      sweep(run, g, g.beam, m);
      run.p.recoil = Math.max(run.p.recoil, .2 + .25 * g.charge);
    },
  },
  SB: {
    name: 'Fireflies', els: 'SB',
    fire(run, g, dt, hold, m) {
      g.turn = (g.turn || 0) + dt;
      const mine = run.shots.filter(s => s.k === 'firefly' && s.ring && !s.gone);
      g.charge = mine.length / 10;
      // They go for anyone who comes close, and all go when you let go.
      g.go = (g.go || 0) - dt;
      if (mine.length && g.go <= 0) {
        // Three stay home as a guard, unless something's in RIG's face, he lets go, or there's only a wall to burn down.
        const wall = !seek(run, m.ex, m.ey, m.a, { range: 19 }) && obstacle(run, m, 14, 'SB'), free = !g.down || mine.length > 3 || wall || run.foes.some(f => touches(f, m.ex, m.ey, 5.2)), s = free && mine.find(q => q.t > .14 && !run.T.solid(q.x, q.y));
        if (s) {
          const cap = run.time - (g.capAt ?? -9) > .5 ? capsuleAt(run, m.ex, m.ey, m.a, 14) : null, f = cap ? null : seek(run, m.ex, m.ey, m.a, { range: g.down && mine.length < 7 ? 11 : 19, turn: 4 }), w = cap || f ? null : wall;
          if (cap) g.capAt = run.time;
          if (f || cap || w || !g.down) { s.ring = false; s.foe = f; s.cap = cap; s.wall = w; s.aim = m.a + (f ? 0 : run.rng.range(-.22, .22)); s.t = 0; s.life = 2.2; s.nopoke = !cap; g.go = g.down && !w ? .11 : .05; run.emit('dive', { x: s.x, y: s.y }); }
        }
      }
      if (!hold || g.t > 0 || mine.length >= 10) return;
      // The first press lights four at once, so there's a ring straight away.
      const n = run.time - (g.lit ?? -9) > .5 ? 4 : 1;
      g.t = Math.max(g.t, -dt) + .12 * (n > 1 ? 2 : 1); g.lit = run.time;
      for (let i = 0; i < n; i++) { g.n = (g.n || 0) + 1; shoot(run, m, 'firefly', 'SB', m.a, 12, { life: 30, r: .26, dmg: 5.2, ring: true, slot: g.n * 2.4 - (n > 1 ? i * .83 : 0), g, seed: run.rng.next() }); }
      kick(run, .2);
      fired(run, 'firefly', m);
    },
  },
};

// ---- Nailbomb
function stick(s) { s.stuck = s.still = s.free = s.harmless = true; s.t = 0; s.life = 7; s.a = Math.atan2(s.vy, s.vx); }
function web(run, dt) {
  const W = (run.web ||= { links: [], t: 0 }), nails = [];
  W.frame = run.frame;
  for (const s of run.shots) if (s.k === 'nail' && s.stuck && !s.gone) nails.push(s);
  W.t -= dt;
  if (W.t <= 0) {
    // Each nail reaches for its two nearest neighbours.
    W.t = .1;
    const old = W.links; W.links = [];
    for (let i = 0; i < nails.length; i++) {
      const a = nails[i], c = [];
      for (const b of nails) if (b !== a && !(a.f && a.f === b.f)) { const d = hypot(a.x - b.x, a.y - b.y); if (d < 5.4 && d > .2) c.push({ b, d }); }
      c.sort((p, q) => p.d - q.d);
      for (const { b } of c.slice(0, 2)) if (!W.links.some(l => l.a === b && l.b === a || l.a === a && l.b === b) && run.sees(a.x, a.y, b.x, b.y)) W.links.push(old.find(l => l.a === a && l.b === b || l.a === b && l.b === a) || { a, b, hot: .25, born: run.time });
    }
  }
  for (const l of W.links) l.hot = Math.max(0, l.hot - dt);
  for (const f of run.foes) {
    if (!alive(f)) continue;
    // Tripwires: cross one and it bites. More wires, more bite.
    let n = 0, at = null;
    for (const l of W.links) {
      if (l.a.gone || l.b.gone || !(l.a.f === f || l.b.f === f || hits(f, l.a.x, l.a.y, l.b.x, l.b.y, .22))) continue;
      n++; at ||= l;
    }
    if (n && due(run, f, 'web', .36)) {
      for (const l of W.links) if (l === at || l.a.f === f || l.b.f === f) l.hot = .2;
      const q = near(f.x, mid(f), at.a.x, at.a.y, at.b.x, at.b.y);
      nip(run, f, 3 + Math.min(3, n), 'A', { x: q.x, y: q.y, vx: 0, vy: 4, k: 'web' });
      run.emit('web', { x: q.x, y: q.y, n });
    }
    let own = 0; for (const s of nails) if (s.f === f) own++;
    if (own && !f.dead && due(run, f, 'nails', .36)) nip(run, f, own * 2.1, 'RA', { x: f.x, y: mid(f), vx: 0, vy: 4, k: 'web' });
  }
}

// ---- Wisp
function detonate(run, s) {
  if (s.gone) return;
  const c = Math.min(1, s.t / 1.7);
  s.gone = true;
  run.burst(s.x, s.y, 2.6 + 1.6 * c, 12 + 26 * c, 'AS', { k: 'wisp' });
}

// Out on the leash: chase the point the aim puts it at, sliding along whatever's in the way.
function swing(run, s, ex, ey, dt) {
  const p = run.p;
  const tx = ex + Math.cos(p.aim) * s.dist, ty = ey + Math.sin(p.aim) * s.dist, dx = tx - s.x, dy = ty - s.y, d = hypot(dx, dy) || 1, v = Math.min(19, d * 7);
  s.vx += (dx / d * v - s.vx) * Math.min(1, 9 * dt); s.vy += (dy / d * v - s.vy) * Math.min(1, 9 * dt);
  const a = Math.atan2(s.vy, s.vx), step = hypot(s.vx, s.vy) * dt, q = reach(run, s.x, s.y, a, step + .35);
  if (q.w || q.bend) { s.dist = Math.min(s.dist, hypot(s.x - ex, s.y - ey) + .5); if (q.w?.ny) { s.x += s.vx * dt; s.vy = 0; } else { s.vx = 0; s.y += s.vy * dt; } } else { s.x += s.vx * dt; s.y += s.vy * dt; }
}
// Away from RIG and doing nothing for .8 s (it hasn't moved a metre, or there's
// nobody it can see), it comes home, through walls if need be, and sets out again.
// Whoever holds the trigger always has a gun. It turns round sooner if somebody's
// close to RIG and there's nobody further on, the way he's aiming.
const TIRED = .8;
function homing(run, s, ex, ey, dt) {
  const dx = ex - s.x, dy = ey - s.y, d = hypot(dx, dy);
  if (!s.home) {
    if (hypot(s.x - s.ax, s.y - s.ay) > 1) { s.ax = s.x; s.ay = s.y; s.idle = 0; } else s.idle += dt;
    if (d < 3) s.idle = s.blind = s.need = 0;
    if (s.idle < TIRED && s.blind < TIRED && s.need < .3) return false;
    s.home = true; run.emit('wispHome', { x: s.x, y: s.y });
  }
  // Not all the way in: it would wash over him.
  if (d < 2.2) { s.home = false; s.idle = s.blind = s.need = 0; s.dist = 2.2; s.ax = s.x; s.ay = s.y; s.vx = Math.cos(run.p.aim) * 9; s.vy = Math.sin(run.p.aim) * 9; return false; }
  s.vx = dx / d * 34; s.vy = dy / d * 34; s.x += s.vx * dt; s.y += s.vy * dt;
  return true;
}
// The nearest breakable thing the ball can reach, and where.
function wallNear(run, s, R) {
  let best = null, bd = R;
  for (const o of run.T.blocks) if (brittle(run, o)) {
    const x = clamp(s.x, o.x0 + o.px, o.x1 + o.px), y = clamp(s.y, o.y0 + o.py, o.y1 + o.py), d = hypot(x - s.x, y - s.y); if (d >= bd) continue;
    const h = d > .05 && run.T.ray(s.x, s.y, x + (x - s.x) / d * .1, y + (y - s.y) / d * .1); if (!h || h.o === o) { bd = d; best = { x, y, o }; }
  }
  return best;
}
const needed = (run, s, ex, ey) => !!seek(run, ex, ey, run.p.aim, { range: 6.5 }) && !seek(run, s.x, s.y, run.p.aim, { range: 16, cone: .5 });
// Anybody, or a capsule RIG is aiming at, that it could still get to.
function looksAt(run, s) {
  for (const f of run.foes) if (fair(run, f) && hypot(f.x - s.x, mid(f) - s.y) < 14 && run.sees(s.x, s.y, f.x, mid(f))) return true;
  return !!capsuleAt(run, run.p.x, run.p.y + 1.2, run.p.aim, 14, .2);
}

// ---- Sunlance
const N = 16;
function sweep(run, g, s, m) {
  const c = g.charge, len = 8 + 9 * c, P = s.pts, y0 = m.y, x0 = m.x;
  s.w = .12 + .3 * c; s.c = c; s.x = s.mx = x0; s.y = s.my = y0; s.a = g.a; s.bend = null; s.end = null;
  P.length = 0; P.push({ x: m.ex + (x0 - m.ex) * .9, y: m.ey + (y0 - m.ey) * .9 });
  for (let i = 1; i <= N; i++) {
    const d = len * i / N, a = g.past[Math.min(g.past.length - 1, Math.floor(d / 62 * 120))], q = P[i - 1];
    const x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d, r = reach(run, q.x, q.y, Math.atan2(y - q.y, x - q.x), hypot(x - q.x, y - q.y));
    P.push({ x: r.x, y: r.y });
    if (r.w || r.bend) { s.end = r.w; s.bend = r.bend; break; }
    // It goes through a deck, and leaves the deck burning.
    const k = deck(run, q.x, q.y, x, y);
    if (k) { s.on = k; if (run.frame % 6 === 0) run.emit('scorch', { x: k.x, y: k.y, nx: k.nx, ny: k.ny }); if (run.frame % 30 === 0) plant(run, k.x, k.y, k.o, 'AB', 1.6); }
  }
  if (s.end) {
    const w = s.end;
    if (run.frame % 6 === 0) run.emit('scorch', { x: w.x, y: w.y, nx: w.nx, ny: w.ny });
    if (w.o?.hp && run.frame % 12 === 0) run.crack(w.o, 6);
    if (w.o && w.ny > .5 && run.frame % 30 === 0) plant(run, w.x, w.y, w.o, 'AB', 1.6);
  }
  for (const f of run.foes) {
    if (!alive(f)) continue;
    for (let i = 1; i < P.length; i++) {
      const h = hits(f, P[i - 1].x, P[i - 1].y, P[i].x, P[i].y, s.w + .08);
      if (!h) continue;
      if (due(run, f, 'sun', .1)) { nip(run, f, 2.9 + 2.9 * c, 'AB', { ...h, vx: P[i].x - P[i - 1].x, vy: P[i].y - P[i - 1].y, k: 'sun' }); ignite(f, 1.5, 6); }
      break;
    }
  }
  if (run.bolts.length) for (let i = 1; i < P.length; i++) swat(run, 'AB', P[i - 1].x, P[i - 1].y, P[i].x, P[i].y, s.w, 4);
  for (let i = 1; i < P.length; i += 2) if (poke(run, P[i - 1].x, P[i - 1].y, P[Math.min(i + 1, P.length - 1)].x, P[Math.min(i + 1, P.length - 1)].y, s.w)) break;
}

export const shots = {
  nail: {
    step(run, s, dt) {
      if (!s.stuck) { s.vy -= 9 * dt; return; }
      if (run.web?.frame !== run.frame) web(run, dt);
      if (s.o) { if (!s.o.live) { s.gone = true; return; } s.x += s.o.dx; s.y += s.o.dy; }
      if (s.f) {
        s.x = s.f.x + s.dx; s.y = mid(s.f) + s.dy;
        // Whoever it was in has died. The nail goes off.
        if (s.f.dead) { const f = s.f; s.gone = true; if (!f.lost) { run.emit('pop', { x: s.x, y: s.y, r: .9, els: 'RA', k: 'nail' }); for (const q of within(run, s.x, s.y, 1.9)) if (due(run, q, 'nailpop', .05)) run.strike(q, 3, 'A', { x: q.x, y: mid(q), vx: (q.x - s.x) * 5, vy: 4, k: 'web' }); } }
      }
    },
    wall(run, s, w) { s.x = w.x + w.nx * .05; s.y = w.y + w.ny * .05; s.o = w.o; stick(s); run.emit('stick', { x: s.x, y: s.y, nx: w.nx, ny: w.ny }); },
    hit(run, s, f, h) {
      run.strike(f, s.dmg, s.els, { ...h, vx: s.vx, vy: s.vy, k: 'nail' });
      let n = 0; for (const q of run.shots) if (q.k === 'nail' && q.f === f && !q.gone) n++;
      // Full up. The rest go through to whoever's behind.
      if (f.dead || n >= 6) { (s.seen ||= new Set()).add(f); s.dmg *= .8; return; }
      const v = hypot(s.vx, s.vy); s.x = h.x + s.vx / v * .3; s.y = h.y + s.vy / v * .3; s.f = f; s.dx = s.x - f.x; s.dy = s.y - mid(f); stick(s);
    },
    // Nothing in the way: it goes into the hull behind, so a web can hang anywhere.
    end(run, s) { if (s.stuck) return; s.gone = false; s.hull = true; stick(s); run.emit('stick', { x: s.x, y: s.y, nx: 0, ny: 0, hull: true }); },
  },

  saw: {
    step(run, s, dt) {
      s.slow = Math.max(0, s.slow - dt);
      const k = s.slow > 0 ? .1 : 1;
      if (s.o) { if (!crawl(run, s, 13 * k * dt, .26)) { s.o = null; s.crawl = s.free = s.still = false; s.vx = s.tx * 13; s.vy = s.ty * 13; } if (s.x < -.4 || s.x > run.path.length + .4) s.gone = true; }
      else { s.still = true; s.vy -= 26 * k * dt; s.x += s.vx * k * dt; s.y += s.vy * k * dt; }
      // A wall that can break, it saws into before it runs on.
      if (s.o && brittle(run, s.o)) { const n = s.bit.get(s.o) || 0; if (n < 6) { s.slow = .07; if (run.frame % 9 === 0) { s.bit.set(s.o, n + 1); run.crack(s.o, 4.5); run.emit('spark', { x: s.cx, y: s.cy, nx: s.nx, ny: s.ny, els: 'RS', saw: true }); } } }
      for (const f of run.foes) {
        if (!touches(f, s.x, s.y, s.r)) continue;
        const n = s.bit.get(f) || 0;
        if (n >= 6) continue;
        s.slow = .07;
        if (due(run, f, 'saw' + s.id % 8, .08)) { s.bit.set(f, n + 1); nip(run, f, 4.5, 'RS', { x: (s.x + f.x) / 2, y: (s.y + mid(f)) / 2, vx: s.tx !== undefined && s.o ? s.tx * 12 : s.vx, vy: 6, k: 'saw' }); shove(run, f, (s.o ? s.tx : Math.sign(s.vx)) * .05); }
      }
      if (!s.gone) { if (!s.poked && poke(run, s.px, s.py, s.x, s.y, .3)) s.poked = true; swat(run, 'RS', s.px, s.py, s.x, s.y, .4, 4.5); }
    },
    wall(run, s, w) {
      if (!w.o) { s.gone = true; run.emit('spark', { x: s.x, y: s.y, nx: w.nx, ny: w.ny, els: s.els }); return; }
      const v = hypot(s.vx, s.vy), along = s.vx * w.ny - s.vy * w.nx;
      let way = wayOf(w, s.vx, s.vy);
      // Head on: take the side somebody's on.
      if (Math.abs(along) < v * .35) { const f = seek(run, w.x + w.nx * .5, w.y + w.ny * .5, run.p.aim, { range: 12 }); if (f) way = Math.sign((f.x - w.x) * w.ny - (mid(f) - w.y) * w.nx) || way; else if (w.nx) way = w.nx < 0 ? 1 : -1; }
      latch(s, w, way); crawl(run, s, 0, .26);
      run.emit('spark', { x: w.x, y: w.y, nx: w.nx, ny: w.ny, els: s.els, saw: true });
    },
  },

  flak: {
    step(run, s, dt) { const k = Math.exp(-2.2 * dt); s.vx *= k; s.vy *= k; },
    hit(run, s, f, h) { run.strike(f, s.dmg, s.els, { ...h, vx: s.vx, vy: s.vy, k: 'flak' }); shove(run, f, Math.sign(s.vx) * .12, 1); s.not = f; crump(run, s); },
    wall(run, s) { crump(run, s); },
    end(run, s) { crump(run, s); },
  },

  wisp: {
    step(run, s, dt) {
      const p = run.p, g = s.g, c = Math.min(1, s.t / 1.7), R = 3 + 1.5 * c;
      if (run.gun !== g || p.st === 'down' || p.st === 'recover') { detonate(run, s); return false; }
      const ex = p.x, ey = p.y + 1.2, near1 = run.foes.some(f => touches(f, s.x, s.y, 1.5));
      // Out along the leash, but it lingers over anything it's eating.
      if (!near1) s.dist = Math.min(13.5, s.dist + 9 * dt);
      if (!homing(run, s, ex, ey, dt)) swing(run, s, ex, ey, dt);
      s.r = .34 + .3 * c; s.reach = R; s.c = c;
      s.arcT -= dt;
      if (s.arcT <= 0) {
        s.arcT += .16; s.arcs.length = 0;
        const list = run.foes.filter(f => fair(run, f) && touches(f, s.x, s.y, R) && run.sees(s.x, s.y, f.x, mid(f))).sort((a, b) => hypot(a.x - s.x, mid(a) - s.y) - hypot(b.x - s.x, mid(b) - s.y)).slice(0, 2 + Math.round(3 * c));
        list.forEach((f, i) => { s.arcs.push({ x: f.x, y: mid(f), f }); nip(run, f, (i ? 4 : 5.4) + (i ? 2.4 : 4.4) * c, 'AS', { x: f.x, y: mid(f), vx: (f.x - s.x) * 3, vy: (mid(f) - s.y) * 3, k: 'wisp' }); });
        // Nobody left over to bite? Then whatever is in the way and can break.
        if (list.length < 2) { const w = wallNear(run, s, R); if (w) { s.arcs.push(w); run.crack(w.o, 5.4 + 4.4 * c); s.idle = s.blind = 0; } }
        // It eats shots too.
        for (const b of run.bolts) if (!b.gone && !b.stay && hypot(b.x - s.x, b.y - s.y) < R) { b.gone = true; s.arcs.push({ x: b.x, y: b.y }); run.emit('fizz', { x: b.x, y: b.y, b }); break; }
        if (list.length) s.idle = s.blind = s.need = 0; else if (s.arcs.some(q => q.o)) s.need = needed(run, s, ex, ey) ? s.need + .16 : 0; else { s.blind = looksAt(run, s) ? 0 : s.blind + .16; s.need = needed(run, s, ex, ey) ? s.need + .16 : 0; }
        if (s.arcs.length) run.emit('zap', { x: s.x, y: s.y, n: s.arcs.length });
      }
      if (!s.home) poke(run, s.x, s.y, s.x, s.y, s.r);
      // The leash is live as well: it guards the ground the ball has left behind.
      swat(run, 'AS', ex, ey, s.x, s.y, .3, 3);
    },
  },

  sunlance: {
    step(run, s, dt) {
      if (run.gun.beam !== s || run.p.st === 'down' || run.p.st === 'recover') { s.out = true; }
      if (s.out) { s.fade -= dt / .16; if (s.fade <= 0) s.gone = true; }
    },
  },

  firefly: {
    step(run, s, dt) {
      const p = run.p;
      if (s.ring) {
        if (run.gun !== s.g) { s.ring = false; s.aim = p.aim; s.t = 0; s.life = 2; return; }
        // Loose orbit: each one leans on its own ellipse, so it reads as a swarm.
        const g = s.g, a = g.turn * 5.2 + s.slot, r = 1.75 + Math.sin(g.turn * 3 + s.seed * 9) * .3, tx = p.x + Math.cos(a) * r, ty = p.y + 1.15 + Math.sin(a) * r * (.5 + .12 * s.seed);
        const k = Math.min(1, dt * (6 + s.t * 30)); s.vx = (tx - s.x) * k / dt; s.vy = (ty - s.y) * k / dt; s.free = true;
        return;
      }
      // At a wall that can burn: straight to the spot in the sights, however narrow the passage.
      if (s.wall && !brittle(run, s.wall.o, 'SB')) s.wall = null;
      if (s.wall) {
        const w = s.wall, dx = w.x - s.x, dy = w.y - s.y, d = hypot(dx, dy), v = Math.min(29, 14 + s.t * 60); s.free = true;
        if (d < v * dt + .2) { s.x = w.x; s.y = w.y; run.crack(w.o, s.dmg); shots.firefly.wall(run, s, w); return; }
        steer(s, Math.atan2(dy, dx), 16 + s.t * 120, dt, v); return;
      }
      s.free = false; s.decks = s.foe || s.cap ? 0 : 1;
      if (s.cap && s.cap.swap > 0) s.cap = null;
      if (s.foe && !fair(run, s.foe)) s.foe = seek(run, s.x, s.y, Math.atan2(s.vy, s.vx), { range: 12 });
      const q = s.cap ? { x: s.cap.x, y: s.cap.y } : s.foe ? { x: s.foe.x, y: mid(s.foe) } : null, v = Math.min(29, 12 + s.t * 42);
      if (q) steer(s, Math.atan2(q.y - s.y, q.x - s.x) + Math.sin(s.t * 14 + s.seed * 6) * .5 * Math.max(0, .5 - s.t), 9 + s.t * 30, dt, v);
      else if (s.t < .28) steer(s, s.aim + .25, 14, dt, v);
      else { s.vx *= 1 - 1.2 * dt; s.vy -= 58 * dt; }
    },
    hit(run, s, f, h) {
      run.strike(f, s.dmg, s.els, { ...h, vx: s.vx, vy: s.vy, k: 'firefly' }); ignite(f, 2.2, 10); s.gone = true;
      if (s.half) { run.emit('pop', { x: h.x, y: h.y, r: .5, els: 'SB', k: 'firefly', half: true }); return; }
      const g = floorUnder(run, h.x, h.y, 3.4); if (g) plant(run, h.x, g.y, g.o, 'SB', 4).creep = true;
      // Half of it goes on to somebody else.
      let next = null, bd = 7; for (const q of run.foes) if (q !== f && fair(run, q)) { const d = hypot(q.x - h.x, mid(q) - h.y); if (d < bd && run.sees(h.x, h.y, q.x, mid(q))) { bd = d; next = q; } }
      if (next) { const a = Math.atan2(mid(next) - h.y, next.x - h.x) + run.rng.sign() * 1.1; spawn(run, 'firefly', 'SB', h.x, h.y, Math.cos(a) * 15, Math.sin(a) * 15, { life: 1.3, r: .22, dmg: 3.4, half: true, foe: next, aim: a, seed: run.rng.next(), seen: new Set([f]) }); }
      run.emit('pop', { x: h.x, y: h.y, r: .8, els: 'SB', k: 'firefly' });
    },
    wall(run, s, w) { s.gone = true; if (w.ny > .5 && w.o) plant(run, w.x, w.y, w.o, 'SB', 3.4); run.emit('pop', { x: w.x, y: w.y, r: .8, els: 'SB', k: 'firefly' }); },
  },
};
function crump(run, s) {
  s.gone = true;
  for (const f of within(run, s.x, s.y, 1.5)) if (f !== s.not) { run.strike(f, 3.1, 'B', { x: f.x, y: mid(f), vx: (f.x - s.x) * 9, vy: 6, k: 'flak' }); shove(run, f, Math.sign(f.x - s.x) * .1, 1); }
  run.emit('pop', { x: s.x, y: s.y, r: 1.35, els: 'RB', k: 'flak' });
}
