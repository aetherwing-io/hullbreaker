import { shoot, spawn, fired, hits } from './index.js';
import { alive, fair, feels, mid, touches, within, due, nip, ignite, shove, seek, capsuleAt, reach, near, poke, swat, steer, latch, crawl, deck, wayOf, brittle, meant } from './kit.js';
import { kick, flying } from './rivet.js';
import { clear } from './round.js';
import { plant, floorUnder } from './burn.js';
import { clamp, hypot, angDiff } from '../../core/math.js';

// RA  Nailbomb: threes of nails that stick in anything. Current jumps nail to nail, in the
//     air too: a volley is a live net on its way.
// RS  Ripsaw: saws that fly at what you aim at, bite, and spring on to the next. With nobody
//     in sight they run along whatever they land on, edges and all, until there is.
// RB  Flak: one enormous bang. It throws you the other way.
// AS  Thunderclap: hold it and it marks whoever you sweep over. Let go, and one bolt goes
//     through all of them. Never let go, and it claps by itself.
// AB  Sunlance: a hose of plasma that trails behind your aim and grows as you hold.
// SB  Fireflies: embers that circle you, then dive. Each splits to a second enemy
//     and leaves ground that burns and creeps.
export const guns = {
  RA: {
    name: 'Nailbomb', els: 'RA',
    fire(run, g, dt, hold, m) {
      if (!hold || g.t > 0) return;
      g.t = .5;
      for (let i = -1; i <= 1; i++) shoot(run, m, 'nail', 'RA', m.a + i * .095, 40 - Math.abs(i) * 3, { dmg: 4.4, life: 3, r: .2, decks: 1 });
      const all = run.shots.filter(s => s.k === 'nail' && s.stuck && !s.gone);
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
      const foe = seek(run, m.ex, m.ey, m.a, { range: 19, cone: SAW.lean, turn: 30 });
      const w = foe ? null : meant(run, m, 'RS');
      shoot(run, m, 'saw', 'RS', w ? Math.atan2(w.y - m.y, w.x - m.x) : m.a, SAW.v, { life: 3.2, r: .5, still: true, harmless: true, foe, cut: w?.o, bit: new Map(), left: SAW.bites, air: 0, ran: 0, look: 0, slow: 0 });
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
      // Through decks, like rivets: or every shot at something below him goes off at his own feet.
      for (let i = 0; i < 9; i++) shoot(run, m, 'flak', 'RB', m.a + (i / 8 - .5) * .42 + run.rng.range(-.04, .04), 34 + run.rng.range(-7, 5), { dmg: 4, life: .44 + run.rng.range(0, .14), r: .26 });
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
    name: 'Thunderclap', els: 'AS',
    fire(run, g, dt, hold, m) {
      const M = g.marks ||= [];
      for (let i = M.length - 1; i >= 0; i--) if (!stands(run, m, M[i], dt)) M.splice(i, 1);
      g.look = (g.look || 0) - dt;
      if (hold && g.t <= 0) {
        g.on = (g.on || 0) + dt; g.idle = (g.idle || 0) + dt;
        if (g.look <= 0 && M.length < CLAP.full) {
          const q = choose(run, m, M); g.look = q ? CLAP.every : .025;
          if (q) { M.push(q); g.idle = 0; run.emit('mark', { x: q.x, y: q.y, n: M.length, f: q.f }); }
        }
      }
      g.charge = M.length / CLAP.full;
      // It goes when he lets go; by itself when it's full, or has marked all there is.
      // With nobody about it's a plain bolt.
      if (M.length ? !g.down || hold && (M.length === CLAP.full || g.idle > .16) : g.on > 0 && (!g.down || g.on > .2)) clap(run, g, m, M);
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
        const wall = !seek(run, m.ex, m.ey, m.a, { range: 19 }) && meant(run, m, 'SB'), free = !g.down || mine.length > 3 || wall || run.foes.some(f => touches(f, m.ex, m.ey, 5.2)), s = free && mine.find(q => q.t > .14 && !run.T.solid(q.x, q.y));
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
// What it was in is gone, or has shaken it off. A nail holds on to something or it falls.
function letGo(s) { s.stuck = s.still = false; s.free = s.harmless = s.loose = true; s.o = s.f = null; s.t = 0; s.life = .9; s.vx = -Math.cos(s.a) * 2.5; s.vy = 4; }
function web(run, dt) {
  const W = (run.web ||= { links: [], t: 0 }), nails = [];
  W.frame = run.frame;
  for (const s of run.shots) if (s.k === 'nail' && !s.loose && !s.gone) nails.push(s);
  W.t -= dt;
  if (W.t <= 0 || W.n !== nails.length) {
    // Each nail reaches for its two nearest neighbours, stuck or still flying.
    W.t = .1; W.n = nails.length;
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
      // A net that sweeps over you is gone the next moment, so it has to count.
      nip(run, f, (at.a.stuck && at.b.stuck ? 3 : 4.5) + Math.min(3, n), 'A', { x: q.x, y: q.y, vx: 0, vy: 4, k: 'web' });
      run.emit('web', { x: q.x, y: q.y, n });
    }
    let own = 0; for (const s of nails) if (s.f === f) own++;
    if (own && !f.dead && due(run, f, 'nails', .36)) nip(run, f, own * 2.1, 'RA', { x: f.x, y: mid(f), vx: 0, vy: 4, k: 'web' });
  }
}

// ---- Ripsaw
// lean: how far off his aim it still turns to somebody. A thumb on a stick is out by 10 or 15
// degrees, eight ways by up to 22; among several it's who he points at, not who is nearest.
const SAW = { v: 34, run: 15, lean: .42, each: 6, bites: 11, hurt: 3.4 };
const fresh = (s, f) => (s.bit.get(f) || 0) < SAW.each;
// Whoever it goes for next: the nearest it can see and hasn't finished with.
function prey(run, s, range, cone = 9) {
  let best = null, bs = Infinity; const a = Math.atan2(s.vy, s.vx);
  for (const f of run.foes) {
    if (!fair(run, f) || !fresh(s, f) || !feels(run, f)) continue;
    const y = mid(f), d = hypot(f.x - s.x, y - s.y), off = cone < 4 ? Math.abs(angDiff(a, Math.atan2(y - s.y, f.x - s.x))) : 0; if (d > range || off > cone) continue;
    const q = d + off * 30 + (f.weak ? -5 : f.part ? 12 : 0); if (q < bs && clear(run, s.x, s.y, f)) { bs = q; best = f; }
  }
  return best;
}
// Off a surface or out of a body, straight at somebody.
function spring(run, s, f) {
  const a = Math.atan2(mid(f) - s.y, f.x - s.x); s.f = s.o = null; s.crawl = s.free = false; s.foe = f; s.air = s.ran = s.slow = 0;
  s.vx = Math.cos(a) * SAW.v; s.vy = Math.sin(a) * SAW.v; if ((s.hops = (s.hops || 0) + 1) < 8) s.t = Math.min(s.t, s.life - 1); run.emit('sawSpring', { x: s.x, y: s.y, a });
}
// Teeth in: it goes where they go, and works its way through.
function grind(run, s, dt) {
  const f = s.f; s.slow = .07;
  if (alive(f)) {
    const k = Math.min(1, dt * 5); s.dx -= s.dx * k; s.dy -= s.dy * k; s.x = f.x + s.dx; s.y = mid(f) + s.dy;
    if ((s.next -= dt) > 0) return;
    s.next += .07; s.bit.set(f, (s.bit.get(f) || 0) + 1); s.left--;
    const got = nip(run, f, SAW.hurt, 'RS', { x: (s.x + f.x) / 2, y: (s.y + mid(f)) / 2, vx: s.hx * 12, vy: s.hy * 12 + 4, k: 'saw' });
    if (got) { shove(run, f, Math.sign(s.hx) * .05); if (alive(f) && fresh(s, f) && s.left > 0) return; }
    else {
      // A shield, or a shut eye. Up and over, and at it again from the other side; twice, no more.
      s.f = null; s.free = false; s.skip = f; s.skipT = .26; s.foe = null; s.air = 0; s.slow = 0; s.vx = (Math.sign(s.hx) || 1) * 15; s.vy = 17; s.look = .2;
      // A shell that's shut has no other side: one dull clank, and off to somebody else.
      if (!f.shieldAt && !f.part) { s.bit.set(f, SAW.each); run.emit('sawClank', { x: s.x, y: s.y, vx: s.hx, f }); return; }
      if ((s.tries = (s.tries || 0) + 1) > 1) s.bit.set(f, SAW.each); return;
    }
  }
  s.f = null; s.free = false; s.slow = 0; if (s.left <= 0 || run.T.solid(s.x, s.y)) { s.gone = true; run.emit('spark', { x: s.x, y: s.y, nx: 0, ny: 1, els: 'RS' }); return; }
  const q = prey(run, s, 13); if (q) return spring(run, s, q);
  // Nobody left. Out at the far side, and down to find something to run on.
  s.foe = null; s.air = 1; s.vx = s.hx * 19; s.vy = s.hy * 12 + 7;
}

// ---- Thunderclap
const CLAP = { full: 8, every: .075, range: 18, cone: .36 };
// What each mark does. A bolt that goes through several of them hits every one harder.
const bite = (n, bodies = 1) => (4.5 + .15 * n) * (1 + .22 * (bodies - 1));
// As many marks as it takes, and no more: the rest go to the others.
const enough = (run, f) => (f.part || f.duel ? CLAP.full : Math.ceil(f.hp / (bite(4) * (f.resist && 'AS'.includes(f.resist) ? .55 : 1) * (run.mutate > 0 ? 2 : 1))));
function choose(run, m, M) {
  let best = null, bs = Infinity;
  for (const f of run.foes) {
    if (!fair(run, f) || !feels(run, f)) continue;
    const y = mid(f), d = hypot(f.x - m.ex, y - m.ey); if (d > CLAP.range) continue;
    const off = Math.max(0, Math.abs(angDiff(m.a, Math.atan2(y - m.ey, f.x - m.ex))) - Math.atan(Math.max(f.w, f.h) * .5 / (d || 1))); if (off > CLAP.cone) continue;
    let n = 0; for (const q of M) if (q.f === f) n++;
    const s = off * 14 + d * .2 + n * 1.6 + (f.weak ? -6 : f.part ? 6 : 0);
    if (s < bs && n < enough(run, f) && clear(run, m.ex, m.ey, f)) { bs = s; best = f; }
  }
  if (best) return { f: best, x: best.x, y: mid(best), lost: 0 };
  if (M.some(q => !q.w)) return null;
  const c = !M.length && capsuleAt(run, m.ex, m.ey, m.a, 14); if (c) return { c, x: c.x, y: c.y, lost: 0 };
  const w = meant(run, m, 'AS'); return w && (!M.length || M[0].w.o === w.o) ? { w, x: w.x, y: w.y, lost: 0 } : null;
}
// A mark goes with whoever wears it, and lasts while RIG can see them, or could a moment ago.
function stands(run, m, q, dt) {
  if (q.f) { if (!alive(q.f) || !feels(run, q.f)) return false; q.x = q.f.x; q.y = mid(q.f); } else if (q.c) { if (q.c.gone || q.c.wait > 0) return false; q.x = q.c.x; q.y = q.c.y; } else if (!q.w.o.live) return false;
  q.lost = q.w || (q.f ? clear(run, m.ex, m.ey, q.f) : run.sees(m.ex, m.ey, q.x, q.y)) ? 0 : q.lost + dt; return q.lost < .35;
}
// One bolt, from the gun to the nearest, from there to the next.
function clap(run, g, m, M) {
  const n = M.length, P = [{ x: m.x, y: m.y }], left = []; let kills = 0, bend = null;
  g.marks = []; g.on = g.idle = g.charge = 0; g.t = .1 + .02 * n;   // short after a small one: every tap counts
  for (const q of M) { const o = left.find(p => (p.f || p.c || p.w.o) === (q.f || q.c || q.w.o)); if (o) o.n++; else left.push({ ...q, n: 1 }); }
  const hurt = bite(n, left.length);
  for (let at = P[0]; left.length; ) {
    let k = 0, bd = Infinity; left.forEach((q, i) => { const d = hypot(q.x - at.x, q.y - at.y); if (d < bd) { bd = d; k = i; } });
    const q = left.splice(k, 1)[0]; if (!q.w && !run.sees(at.x, at.y, q.x, q.y) && !run.sees(m.ex, m.ey, q.x, q.y) && !(q.f && clear(run, m.ex, m.ey, q.f))) continue;
    swat(run, 'AS', at.x, at.y, q.x, q.y, .4, 10); P.push({ x: q.x, y: q.y, n: q.n });
    if (q.f) { run.strike(q.f, hurt * q.n, 'AS', { x: q.x, y: q.y, vx: (q.x - at.x) * 4, vy: (q.y - at.y) * 4, k: 'clap' }); q.f.flash = Math.min(q.f.flash, .04); if (q.f.dead) kills++; }
    else if (q.c) poke(run, q.x, q.y, q.x, q.y); else run.crack(q.w.o, hurt * q.n);
    // It clears the air round whoever it hits.
    for (const b of run.bolts) if (!b.gone && !b.stay && !b.through && hypot(b.x - q.x, b.y - q.y) < 2.2) { b.gone = true; run.emit('fizz', { x: b.x, y: b.y, b }); }
    at = q;
  }
  if (P.length < 2) {
    // Nobody marked: along the barrel, into whatever is there.
    const end = reach(run, m.ex, m.ey, m.a, CLAP.range); let f = null, h = null, bd = Infinity;
    for (const o of run.foes) if (alive(o)) { const q = hits(o, m.ex, m.ey, end.x, end.y, .3); if (q) { const d = hypot(q.x - m.ex, q.y - m.ey); if (d < bd) { bd = d; f = o; h = q; } } }
    const to = h || end; P.push({ x: to.x, y: to.y, n: 1 }); swat(run, 'AS', m.x, m.y, to.x, to.y, .4, 10);
    if (f) run.strike(f, 9, 'AS', { ...h, vx: m.c * 20, vy: m.s * 20, k: 'clap' });
    else { poke(run, m.x, m.y, to.x, to.y); if (end.w) { if (end.w.o?.hp) run.crack(end.w.o, 9); run.emit('spark', { x: end.x, y: end.y, nx: end.w.nx, ny: end.w.ny, els: 'AS' }); } else bend = end.bend; }
  }
  if (kills > 2) run.stop = Math.max(run.stop, .04);
  if (n > 2) run.shake(m.x, m.y, .06 + .02 * n);
  kick(run, .5 + .06 * n);
  spawn(run, 'clap', 'AS', m.x, m.y, 0, 0, { mx: m.x, my: m.y, still: true, free: true, harmless: true, life: .2 + .03 * n, pts: P, n, c: n / CLAP.full, a: m.a, bend });
  fired(run, 'thunderclap', m, { n, charge: n / CLAP.full });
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
      if (s.loose) { s.vy -= 40 * dt; return; }
      if (run.web?.frame !== run.frame) web(run, dt);
      // Straight as far as you'd aim, and then it's a thrown nail: it comes down on something.
      if (!s.stuck) { if (s.t > .24) s.vx *= 1 - 1.1 * dt; s.vy -= (s.t > .24 ? 46 : 9) * dt; return; }
      if (s.o ? !s.o.live : !s.f) return letGo(s);
      if (s.o) { s.x += s.o.dx; s.y += s.o.dy; }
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
  },

  saw: {
    step(run, s, dt) {
      if (s.f) return grind(run, s, dt);
      s.slow = Math.max(0, s.slow - dt); s.skipT = (s.skipT || 0) - dt;
      const see = (s.look -= dt) <= 0; if (see) s.look = .05;
      if (s.o) {
        // Running along something, looking for somebody to jump at.
        const k = s.slow > 0 ? .1 : 1, q = see && prey(run, s, 10); if (q) spring(run, s, q);
        else if (!crawl(run, s, SAW.run * k * dt, .26)) { s.o = null; s.crawl = s.free = false; s.vx = s.tx * SAW.run; s.vy = s.ty * SAW.run; }
        if ((s.ran += dt) > 1.6) s.t = Math.max(s.t, s.life - .15);
        if (s.x < -.4 || s.x > run.path.length + .4) s.gone = true;
      }
      if (!s.o) {
        if (s.foe && (!fair(run, s.foe) || !fresh(s, s.foe))) s.foe = null;
        if (!s.foe && see) s.foe = prey(run, s, s.air > .5 ? 10 : 15, s.air > .5 ? 9 : SAW.lean);
        // It leans toward whoever it's after. With nobody ahead it drops, and runs on whatever it lands on.
        s.air += dt; if (s.foe) steer(s, Math.atan2(mid(s.foe) - s.y, s.foe.x - s.x), 6 + s.air * 20, dt, SAW.v); else if (s.air > .5 || s.skipT > 0) s.vy -= 48 * dt;
        s.decks = s.foe ? 0 : 2; s.x += s.vx * dt; s.y += s.vy * dt;
      }
      // A wall that can break, it saws into before it runs on.
      if (s.o && (s.o === s.cut && s.o.live && s.o.hp > 0 || brittle(run, s.o))) { const n = s.bit.get(s.o) || 0; if (n < 6) { s.slow = .07; if (run.frame % 9 === 0) { s.bit.set(s.o, n + 1); run.crack(s.o, 4.5); run.emit('spark', { x: s.cx, y: s.cy, nx: s.nx, ny: s.ny, els: 'RS', saw: true }); } } }
      for (const f of run.foes) {
        if (f === s.skip && s.skipT > 0 || !fresh(s, f) || !touches(f, s.x, s.y, s.r) || f.shy === true && !fair(run, f)) continue;
        // On its way to a soft spot it doesn't stop for the armour beside it.
        if (s.foe?.weak && f !== s.foe && f.part && !f.weak) continue;
        const vx = s.o ? s.tx : s.vx, vy = s.o ? s.ty : s.vy, v = hypot(vx, vy) || 1;
        s.f = f; s.o = s.foe = null; s.crawl = false; s.free = true; s.dx = s.x - f.x; s.dy = s.y - mid(f); s.hx = vx / v; s.hy = vy / v; s.next = 0; break;
      }
      if (!s.poked && poke(run, s.px, s.py, s.x, s.y, .3)) s.poked = true;
      swat(run, 'RS', s.px, s.py, s.x, s.y, .4, 4.5);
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
    step(run, s, dt) {
      const k = Math.exp(-1.6 * dt); s.vx *= k; s.vy *= k;
      // It goes off when it's close, as flak does: whoever it's about to miss, it bursts beside.
      let bd = NIGH; for (const f of run.foes) { if (!alive(f) || f.hidden === true) continue; const d = hypot(Math.max(0, Math.abs(f.x - s.x) - f.w * .5), Math.max(0, Math.abs(mid(f) - s.y) - f.h * .5)); if (d < bd) bd = d; }
      if (s.nigh !== undefined && bd > s.nigh + .01) return crump(run, s); s.nigh = bd < NIGH ? bd : undefined;
    },
    hit(run, s, f, h) { run.strike(f, s.dmg, s.els, { ...h, vx: s.vx, vy: s.vy, k: 'flak' }); shove(run, f, Math.sign(s.vx) * .12, 1); s.not = f; crump(run, s); },
    wall(run, s) { crump(run, s); },
    end(run, s) { crump(run, s); },
  },

  clap: {},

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
      if (s.wall && !(s.wall.o.live && s.wall.o.hp > 0)) s.wall = null;
      if (s.wall) {
        const w = s.wall, dx = w.x - s.x, dy = w.y - s.y, d = hypot(dx, dy), v = Math.min(29, 14 + s.t * 60); s.free = true;
        if (d < v * dt + .2) { s.x = w.x; s.y = w.y; run.crack(w.o, s.dmg); shots.firefly.wall(run, s, w); return; }
        steer(s, Math.atan2(dy, dx), 16 + s.t * 120, dt, v); return;
      }
      s.free = false; s.decks = s.foe || s.cap ? 0 : 1;
      if (s.cap && s.cap.wait > 0) s.cap = null;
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
      let next = null, bd = 7; for (const q of run.foes) if (q !== f && fair(run, q)) { const d = hypot(q.x - h.x, mid(q) - h.y); if (d < bd && clear(run, h.x, h.y, q)) { bd = d; next = q; } }
      if (next) { const a = Math.atan2(mid(next) - h.y, next.x - h.x) + run.rng.sign() * 1.1; spawn(run, 'firefly', 'SB', h.x, h.y, Math.cos(a) * 15, Math.sin(a) * 15, { life: 1.3, r: .22, dmg: 3.4, half: true, foe: next, aim: a, seed: run.rng.next(), seen: new Set([f]) }); }
      run.emit('pop', { x: h.x, y: h.y, r: .8, els: 'SB', k: 'firefly' });
    },
    wall(run, s, w) { s.gone = true; if (w.ny > .5 && w.o) plant(run, w.x, w.y, w.o, 'SB', 3.4); run.emit('pop', { x: w.x, y: w.y, r: .8, els: 'SB', k: 'firefly' }); },
  },
};
const NIGH = 1.1;   // so close, and going away again: it bursts
function crump(run, s) {
  s.gone = true;
  for (const f of within(run, s.x, s.y, 2.1)) if (f !== s.not) { run.strike(f, 3.6, 'B', { x: f.x, y: mid(f), vx: (f.x - s.x) * 9, vy: 6, k: 'flak' }); shove(run, f, Math.sign(f.x - s.x) * .1, 1); }
  run.emit('pop', { x: s.x, y: s.y, r: 1.7, els: 'RB', k: 'flak' });
}
