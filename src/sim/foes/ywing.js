import { clamp, hypot, angDiff, angTo } from '../../core/math.js';
import { to } from './index.js';
import { askToken, giveToken } from '../director.js';
import { role, turn } from '../brain.js';

// Y-wing: an antibody. A flight of them hangs where your gun isn't pointing,
// comes apart when you swing onto it, rolls off the line of a shot, and sends one
// at a time to grab you. Dash or jump-spin to throw it off.
// f.x, f.y + h/2 is its middle. f.rot is where the claws point.
export const ywing = {
  hp: 13, w: 1.25, h: 1.25, points: 130, heat: .05, touch: 0,
  init(run, f) {
    f.jolt = false; f.light = true; f.rot = Math.PI / 2; f.claw = .35; f.roll = 0; f.lit = 0; f.dodgeT = run.rng.range(.1, .5); f.bob = run.rng.range(0, 6); f.ax = f.ay = 0;
    f.slot = 0; f.vy = -4; f.onHit = (r, q, hurt, at) => { if (q.st !== 'latch') { q.vx += (at.vx || 0) * .06; q.vy += (at.vy || 0) * .06; } };
    to(f, 'form');
  },
  step(run, f, dt) {
    const p = run.p, W = flight(run, dt), D = run.diagnosis, px = p.x, py = p.y + .95, cy = f.y + f.h / 2, dx = px - f.x, dy = py - cy, d = hypot(dx, dy) || 1;
    // It is an antibody: whatever the titan has learned, it wears.
    if (run.adapted !== f.resist && f.stT > .2) { f.resist = run.adapted || undefined; if (f.resist) run.emit('ywingBind', { x: f.x, y: cy, el: f.resist, f }); }
    f.dodgeT -= dt; f.lit = Math.max(0, f.lit - dt);
    let ax = 0, ay = 0, want = Math.PI / 2, claw = .35, turn = 9;

    if (f.st === 'latch') return latched(run, f, dt);
    if (f.stun > 0 || f.st === 'flung') {
      f.vy -= 30 * dt; f.vx *= 1 - 1.2 * dt; f.rot += (f.whirl || 0) * dt; f.claw += (.9 - f.claw) * dt * 6;
      if (f.st !== 'flung') to(f, 'flung');
      const g = run.T.ground(f.x, f.y + .3, .1); if (g && f.y < g.y && f.vy < 0) { f.y = g.y; f.vy *= -.45; f.vx *= .6; }
      if (!(f.stun > 0)) { to(f, 'swoop'); f.whirl = 0; }
      drift(run, f, dt); return;
    }
    if (f.st === 'dodge') {
      // Committed to the roll; too busy to do anything else.
      f.roll += f.way * 26 * dt; f.rot = angTo(f.rot, Math.PI / 2 - f.way * .5, 12 * dt);
      if (f.stT > .19) { f.vx *= .35; f.vy *= .35; f.roll = 0; to(f, 'form'); }
      drift(run, f, dt); return;
    }
    if (f.st === 'form') {
      const s = W.spot(f); let vx = (s.x - f.x) * 3.4, vy = (s.y + Math.sin(f.t * 2.3 + f.bob) * .3 - cy) * 3.4; const v = hypot(vx, vy), cap = W.split > 0 ? 17 : 12.5; if (v > cap) { vx *= cap / v; vy *= cap / v; }
      ax = clamp((vx - f.vx) * 7, -62, 62); ay = clamp((vy - f.vy) * 7, -62, 62);
      // Stay out of each other's way.
      for (const q of W.list) if (q !== f) { const ex = f.x - q.x, ey = f.y - q.y, e = hypot(ex, ey) || .1; if (e < 1.7) { ax += ex / e * (1.7 - e) * 55; ay += ey / e * (1.7 - e) * 55; } }
      want = Math.atan2(ay + 60, ax * 1.15); // the stem is a rocket: it leans where it's pushing
      if (f.dodgeT < 0 && sidestep(run, f, cy)) return;
    } else if (f.st === 'peel') {
      // Tell: rears up and away, claws wide.
      const k = f.stT / f.T; ax = (-dx / d * 7 - f.vx) * 9; ay = (Math.max(1, -dy / d * 7) + 3 - f.vy) * 9;
      want = Math.atan2(dy, dx); claw = 1.05; turn = 13; f.lit = .1;
      if (k >= 1) { const t = d / 20, L = p.on ? { x: px + p.vx * t, y: py } : { x: px + p.vx * t * .8, y: py + clamp(p.vy, -9, 9) * t }; f.dive = Math.atan2(L.y - cy, L.x - f.x); f.rot = f.dive; to(f, 'dive'); run.emit('ywingDive', { x: f.x, y: cy, f }); }
    } else if (f.st === 'dive') {
      const v = Math.min(21 + D * 1.3, 8 + f.stT * 90);
      if (f.stT < .55) f.dive = angTo(f.dive, Math.atan2(dy, dx), (2.1 + D * .3) * dt);
      f.vx = Math.cos(f.dive) * v; f.vy = Math.sin(f.dive) * v; want = f.dive; claw = 1.15; turn = 30; f.lit = .1;
      if (d < .95 + (p.st === 'dash' ? .3 : 0)) {
        if (p.st === 'dash' || p.spin > .12) fling(run, f, p.st === 'dash' ? p.dx : Math.sign(dx) * -.6, .7); // met by a boot
        else if (p.st !== 'down' && p.st !== 'recover' && !(p.grace > 0)) { f.side = Math.sign(f.x - p.x) || 1; giveToken(f); f.token = 1; to(f, 'latch'); f.vx = f.vy = 0; run.emit('ywingLatch', { x: f.x, y: cy, f }); return; }
      }
      // Bait one into the hull and it rings its own bell.
      const w = run.T.ray(f.x, cy, f.x + f.vx * dt * 2, cy + f.vy * dt * 2) || (f.vy < -9 && f.stT > .12 && deck(run, f, dt));
      if (w) { f.stun = 1; f.whirl = 15; f.vx = -f.vx * .3 + (w.nx || 0) * 4; f.vy = Math.max(6, -f.vy * .35); giveToken(f); run.emit('ywingCrash', { x: f.x, y: cy, f }); return; }
      if (f.stT > .5 && dx * Math.cos(f.dive) + dy * Math.sin(f.dive) < -1.5 || f.stT > 1.15) { to(f, 'swoop'); giveToken(f); }
    } else if (f.st === 'swoop') {
      // Overshot. A long climbing turn with its back to you.
      const v = 13; f.dive = angTo(f.dive ?? f.rot, Math.PI / 2 - Math.sign(f.vx || 1) * .3, 3.4 * dt);
      ax = (Math.cos(f.dive) * v - f.vx) * 5; ay = (Math.sin(f.dive) * v - f.vy) * 5; want = Math.atan2(f.vy, f.vx);
      if (f.stT > .85) to(f, 'form');
    }
    f.ax = ax; f.ay = ay; f.vx += ax * dt; f.vy += ay * dt;
    f.rot = angTo(f.rot, want, turn * dt); f.claw += (claw - f.claw) * Math.min(1, dt * 12);
    drift(run, f, dt);
  },
};

// Fly, and slide along anything solid.
function drift(run, f, dt) {
  const T = run.T, h = f.h / 2, w = T.ray(f.x, f.y + h, f.x + f.vx * dt + Math.sign(f.vx) * .5, f.y + h + f.vy * dt + Math.sign(f.vy) * .5);
  if (w) { if (w.nx) f.vx = Math.abs(f.vx) * .3 * w.nx; if (w.ny) f.vy = Math.abs(f.vy) * .3 * w.ny; }
  f.x += f.vx * dt; f.y += f.vy * dt;
  const s = T.solid(f.x, f.y + h); if (s) { const a = s.x0 + s.px, b = s.x1 + s.px; f.x += Math.sign(f.x - (a + b) / 2) * 9 * dt; f.y += 5 * dt; }
}
function deck(run, f, dt) { const y = f.y + .2, g = run.T.ground(f.x, y, .05); return g && y + f.vy * dt * 2 < g.y && run.p.y > g.y - .5 ? { nx: 0, ny: 1 } : null; }

function sidestep(run, f, cy) {
  for (const s of run.shots) {
    if (s.gone || s.harmless || s.t < .035) continue; // nobody dodges what hasn't left the barrel
    const v = hypot(s.vx, s.vy); if (v < 4) continue;
    const ux = s.vx / v, uy = s.vy / v, rx = f.x - s.x, ry = cy - s.y, along = rx * ux + ry * uy; if (along < 0 || along / v > .3) continue;
    const miss = rx * -uy + ry * ux; if (Math.abs(miss) > .85 + s.r) continue;
    let way = Math.sign(miss) || run.rng.sign();
    if (run.T.solid(f.x - uy * way * 1.8, cy + ux * way * 1.8)) way = -way;
    f.vx = -uy * way * 15; f.vy = ux * way * 15; f.way = Math.sign(f.vx) || way; f.dodgeT = .75 - run.diagnosis * .1 + run.rng.range(0, .25); to(f, 'dodge');
    run.emit('ywingDodge', { x: f.x, y: cy, f }); return true;
  }
  return false;
}
function fling(run, f, vx, power = 1) {
  giveToken(f); f.stun = 1.15; f.whirl = (vx < 0 ? 1 : -1) * 19; f.vx = vx * 13 * power || run.rng.sign() * 6; f.vy = 8; to(f, 'flung');
  run.emit('ywingFling', { x: f.x, y: f.y + f.h / 2, f });
}
// Two claws in the backpack and a rocket pulling the other way.
function latched(run, f, dt) {
  const p = run.p; f.claw += (.05 - f.claw) * Math.min(1, dt * 30); f.lit = .1;
  if (p.st === 'dash' || p.spin > .1) { fling(run, f, p.st === 'dash' ? -p.dx : f.side); f.hp -= 4; if (f.hp <= 0) run.slay(f, 'R'); return; }
  if (p.st === 'down' || p.st === 'recover') { giveToken(f); to(f, 'swoop'); return; }
  const jx = Math.sin(f.t * 31) * .05, k = 13 * dt;
  f.x = p.x + f.side * .52 + jx; f.y = p.y + 1.15 - f.h / 2 + Math.sin(f.t * 23) * .04; f.vx = f.vy = 0;
  f.rot = angTo(f.rot, Math.atan2(-.12, -f.side), 25 * dt);
  p.vx -= p.vx * Math.min(.5, k); if (p.st === 'cling' || p.st === 'rungs') p.vy -= p.vy * Math.min(.5, k);
  else if (p.st === 'air') { p.vx += f.side * 16 * dt; p.vy -= 15 * dt; }
  if (f.stT > 1.7 - run.diagnosis * .12) { run.hurt(1, f.x, f.y, 'ywing'); fling(run, f, f.side, .6); f.stun = .5; }
}

// One mind per run, shared by every wing in it.
const minds = new WeakMap();
function flight(run, dt) {
  let W = minds.get(run); if (!W) minds.set(run, W = { frame: -1, list: [], at: 1.9, x: 0, y: 0, split: 0, seen: 0, next: 1.6, think: 0, spot(f) { return spot(this, f); } });
  if (W.frame === run.frame) return W;
  const fresh = run.frame - W.frame > 60; W.frame = run.frame;
  const p = run.p, D = run.diagnosis, e = run.eye(); W.p = p; W.aim = p.aim; W.e = e;
  W.list = run.foes.filter(f => f.k === 'ywing' && !f.dead);
  for (const f of W.list) role(run, f);
  const free = W.list.filter(f => f.st === 'form' || f.st === 'dodge');
  free.sort((a, b) => a.id - b.id).forEach((f, i) => { f.slot = i; });
  if (fresh && W.list.length) { let sx = 0, sy = 0; for (const f of W.list) { sx += f.x; sy += f.y; } W.at = Math.atan2(sy / W.list.length - p.y - 1, sx / W.list.length - p.x); }

  // Where to hang: above you, in the open, and nowhere near where you're pointing.
  W.think -= dt;
  if (W.think <= 0) {
    W.think = .22; let best = W.at, bs = -Infinity;
    for (let a = .3; a < 2.9; a += .2) {
      const x = p.x + Math.cos(a) * 7.4, y = p.y + 1 + Math.sin(a) * 5.8;
      let s = Math.min(1.1, Math.abs(angDiff(p.aim, a))) * 3 - Math.abs(angDiff(W.at, a)) * .5 + Math.sin(a) * .7;
      if (run.T.solid(x, y) || !run.sees(p.x, p.y + 1, x, y)) s -= 4;
      if (x < 1 || x > run.path.length - 1) s -= 6;
      if (s > bs) { bs = s; best = a; }
    }
    W.goal = best;
  }
  W.at = angTo(W.at, W.goal ?? W.at, 1.7 * dt);
  const R = 7.4 - Math.sin(run.time * .7) * .6; W.x = p.x + Math.cos(W.at) * R; W.y = p.y + 1.2 + Math.sin(W.at) * R * .8;

  // Swing onto the flight and it comes apart, half to each side of your barrel.
  const eyed = free.some(f => { const x = f.x - e.x, y = f.y + f.h / 2 - e.y; return Math.abs(angDiff(p.aim, Math.atan2(y, x))) < Math.atan2(1, hypot(x, y)); });
  W.seen = eyed ? W.seen + dt : Math.max(0, W.seen - dt * 2); W.split = Math.max(0, W.split - dt);
  if (W.seen > .2 && W.split <= 0 && free.length) {
    W.split = 1.3; W.seen = 0;
    free.map(f => [f, angDiff(p.aim, Math.atan2(f.y + f.h / 2 - e.y, f.x - e.x))]).sort((a, b) => a[1] - b[1]).forEach(([f], i, l) => { f.half = l.length === 1 ? run.rng.sign() : i < l.length / 2 ? -1 : 1; f.rank = l.length === 1 ? 0 : i < l.length / 2 ? Math.floor(l.length / 2 - .5) - i : i - Math.ceil(l.length / 2); });
    run.emit('ywingSplit', { x: W.x, y: W.y });
  }

  // One goes in: whichever is furthest from your sights. If somebody else has you
  // pinned, that's the moment.
  if (D >= 1 && W.list.length && W.next > 0 && run.foes.some(f => f.k !== 'ywing' && f.token && f.squad?.job === 'pin')) W.next -= dt * 1.5;
  W.next -= dt;
  const busy = W.list.filter(f => f.token).length;
  if (W.next <= 0 && free.length && busy < (D >= 2 ? 2 : 1) && p.st !== 'down' && p.st !== 'recover' && !(p.grace > .6)) {
    let f = null, fs = 0;
    for (const q of free) { if (q.st !== 'form' || q.t < .8) continue; const x = q.x - p.x, y = q.y - p.y, a = Math.abs(angDiff(p.aim, Math.atan2(y, x))); if (hypot(x, y) < 11 && a > fs && run.sees(q.x, q.y + .5, p.x, p.y + 1)) { fs = a; f = q; } }
    if (f && (f.squad.job === 'wait' ? askToken(run, f) : turn(run, f))) { to(f, 'peel'); f.T = .52 - D * .04; W.next = 2.1 - D * .35 + run.rng.range(0, .7); run.emit('ywingPeel', { x: f.x, y: f.y + .5, f }); }
    else W.next = .3;
  }
  return W;
}
function spot(W, f) {
  if (W.split > 0 && f.half) {
    const a = W.aim + f.half * (.75 + (f.rank || 0) * .34), r = 6.6 + (f.rank || 0) * .5;
    return { x: W.e.x + Math.cos(a) * r, y: Math.max(W.e.y - .4, W.e.y + Math.sin(a) * r) };
  }
  // A vee, point toward RIG.
  const c = Math.cos(W.at), s = Math.sin(W.at), row = Math.ceil(f.slot / 2), side = f.slot % 2 ? 1 : -1;
  return { x: W.x + c * row * 1.2 - s * row * side * 1.75, y: W.y + s * row * 1.2 + c * row * side * 1.75 };
}
