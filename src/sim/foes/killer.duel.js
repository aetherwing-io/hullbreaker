import { clamp, hypot, angDiff, angTo, lerp } from '../../core/math.js';
import { to } from './index.js';
import { makePlayer, stepPlayer, eye } from '../player.js';
import { dropCell } from '../cells.js';
import { G, muzzle, reachTo, burnLine, drive, dir, look, quiet } from './killer.js';
import { makeTape, record, at, tick, wear, retell, solidNow, makeCords, stepCords, gagged, DEEP, WALLED } from './killer.echo.js';

// The finished one. It can do one thing, and that's you.
//   AFTER   it comes out of the wall where you came in, and does everything you did, where
//           you did it, a second later: the jump, the dash, the shot. So it goes where you lead it.
//           The more you hurt it, the closer it gets.
//   WITH    it stands across from you and does what you do, as you do it, the wrong way round.
//   BEFORE  it knows you now. It's already where you're going. And those it threw away come too.
// Half of the voice box each: the mirror stands in the middle, where the two cords hang.
// States: wall (in it, or on the way out), after, with, sink, roam, know, zip, there, vent,
//         show (those it kept come out, and nobody can hit anybody), crow (your victory pose, too soon), near, wait (you're standing still, and it has nothing to do), daze, join, crack (a third gone), dying
// share: of its health. least: whatever you throw at it, a part takes that many seconds, and no single blow more than a third of it.
const SHARE = [.28, .34, .38], LEAST = [11, 14.5, 12], SHOW = 2.85, HOP = .42, OUT = [.55, 1.05, 1.55], LAG = 1, CREEP = .36, STUN = .85, GAG_BITE = 70, LINE = [1, 1.75, 2.5];
const KNOW = .42, THERE = [.62, .5], WRONG = .85, ROAM = .42, SORE = 18, HUSH = 3.2, CROW = 1.15, PEEK = 1.5, BORED = 2.7, WIND = .5;
const say = (run, id) => run.emit('say', { id });
const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const half = (run, x) => { const F = run.path.face(x); return { i: F.i, m: (F.x0 + F.x1) / 2 }; };

export function born(run, f) {
  const p = run.p, lost = run.flags.lost?.killer || 0; f.ego = f.base = clamp(lost * .4, 0, .9);   // whoever it has beaten before gets it a little full of itself
  f.tape = makeTape(); record(run, f.tape); f.scars = f.sore = f.mute = 0; f.lag = 0; f.room = Math.min(.3, lost * .1); f.slow = LAG + f.room; f.idle = f.stood = 0; f.cap = f.max * SHARE[0] / 3; f.deep = 1; f.touch = 0; f.ghost = true; f.half = half(run, p.x); f.boast = 0; f.steady = 0; f.ramAt = Infinity; f.crowT = 0;
  wear(f.b, at(f.tape, 0)); f.first = { ...at(f.tape, 0) }; f.home = { x: p.x, y: p.y }; f.g = { st: 'ready', t: .5, n: 0 }; to(f, 'wall'); run.emit('nemesis', { f, mode: 'duel', key: f.key, met: f.mem.met });
  const skip = run.flags.ktAt | 0; if (skip > 1) { f.phase = skip; f.hp = f.max * (1 - SHARE.slice(0, skip - 1).reduce((a, q) => a + q, 0)); f.deep = 0; to(f, 'crack'); f.stT = 1; }   // for pictures: straight to part two or three
}
function duelling(run, f, dt) {
  const b = f.b, p = run.p; record(run, f.tape); f.age += dt; f.poise = Math.max(0, f.poise - 18 * dt); f.crowT -= dt;
  f.stood = p.on && p.st === 'ground' && Math.abs(p.vx) < .6 ? f.stood + dt : 0; f.idle = run.gun.firing ? 0 : Math.min(f.idle + dt, f.stood); { const S = f.max * SHARE[f.phase - 1]; f.cap = Math.min(S / 3, f.cap + S * 2 / 3 / LEAST[f.phase - 1] * dt); } if (f.words && (f.wordT -= dt) <= 0) { say(run, f.words); f.words = null; }
  if (run.hits > f.hits) { f.hits = run.hits; if (f.st === 'after' && f.touch && Math.abs(f.b.x - p.x) < 1.6) f.room = Math.min(.5, f.room + .15);   // caught you up? It gives you a little more room
    f.ego = Math.min(1, f.ego + .22); f.crowT = 1.2; }
  if (p.st === 'down' && f.phase === 3 && b.on && !['crow', 'crack', 'dying', 'zip'].includes(f.st)) { f.boast = 99; f.beam = f.omen = null; b.vx = 0; to(f, 'crow'); }
  f.mute = run.gun.firing || f.phase !== 2 || ['crack', 'join', 'crow', 'there'].includes(f.st) ? 0 : f.mute + dt; if (run.mutate > 0 && (f.st === 'crack' || f.st === 'show')) run.mutate += dt;   // nobody can hurt him now: the double damage waits
  PART[f.st]?.(run, f, dt); b.z = -DEEP * f.deep;
  f.vx = b.vx; f.vy = b.vy; f.x = b.x; f.y = b.y; f.h = b.h; f.dir = b.aimDir;
}
const wall3 = (f, k) => { f.ghost = true; f.touch = 0; f.deep = k; };
function newGun(run, f, key) { if (!G[key] || key === f.key) return; const was = f.key; f.key = key; f.beam = null; f.g = { st: 'ready', t: .35, n: 0 }; run.emit('ktGun', { f, key, was }); }
// Nobody walks through a mirror: it throws you both back, and that's all it does. And the first
// time it walks into you from behind, you get off with the fright. After that you know.
function bump(run, f, glass) {
  const b = f.b, p = run.p; if (f.ghost || p.st === 'dash' || p.st === 'recover' || p.st === 'down' || Math.abs(b.x - p.x) > .95 || Math.abs(b.y - p.y) > 1.35 || p.grace > 0 && !glass) return false;
  shove(p, Math.sign(p.x - (glass ? f.half.m : b.x)) || -p.dir, 10, 7); p.grace = Math.max(p.grace, glass ? 0 : .9);
  run.emit('ktBump', { f, x: (b.x + p.x) / 2, y: p.y + 1, glass }); return true;
}
function shove(p, s, vx, vy) { p.on = null; p.st = 'air'; p.stT = 0; p.vx = s * vx; p.vy = vy; p.hurtT = .14; p.slide = p.flat = 0; p.dive = false; p.crouch = false; p.h = 1.7; }
function crows(run, f) { if (f.crowT > 0 && f.crowT < .75 && f.b.on && run.p.st !== 'down') { f.crowT = 0; f.beam = null; f.g = { st: 'ready', t: .6, n: 0 }; f.boast = CROW + f.ego * .5; f.b.vx = 0; f.aside = Math.sign(f.b.x - run.p.x) || -run.p.dir; to(f, 'crow'); run.emit('ktSalute', { f }); return true; } return false; }

const PART = {
  wall(run, f, dt) {
    const b = f.b, p = run.p; wear(b, f.first);
    if (f.out === undefined) { wall3(f, 1); if (f.stT > .7 && (hypot(p.x - b.x, p.y - b.y) > WALLED || f.stT > 4.5)) { f.out = 0; run.emit('ktBorn', { f, x: b.x, y: b.y }); run.shake(b.x, b.y, .3); } return; }
    f.out += dt; wall3(f, 1 - ease(f.out / .5)); if (f.out < .6) return;
    f.lag = Math.min(3.9, f.age); f.told = undefined; f.deep = 0; to(f, 'after'); run.emit('ktBegin', { f, x: b.x, y: b.y + 1 });
  },
  after(run, f, dt) {
    const T = f.tape, p = run.p; f.slow = LAG + f.room + f.scars * .08 - CREEP * (1 - f.ego * .5) * clamp((f.max - f.hp) / (f.max * SHARE[0]), 0, 1); if (f.lag > f.slow) f.lag = Math.max(f.slow, f.lag - .8 * dt);
    if (f.stood > .5 && hypot(p.x - f.b.x, p.y - f.b.y) < 2.6) { if (f.idle > .5 && f.b.on && Math.abs(p.x - f.b.x) > 1.35) { to(f, 'wait'); f.beam = null; f.touch = 0; } else beside(run, f); return; }   // you've stopped, and it's nearly there
    const s = at(T, f.lag); retell(run, f, T, tick(T, f.lag)); wear(f.b, s); solidNow(f, s); newGun(run, f, s.key); if (!f.knows) { f.touch = 0; if (bump(run, f)) { f.knows = true; f.crowT = 1.2; } } if (crows(run, f)) return; volley(run, f, dt);
  },
  with(run, f, dt) {
    const T = f.tape, s = at(T, 0), h = half(run, s.x); if (h.i !== f.half.i) { f.beam = null; f.g = { st: 'ready', t: .7, n: 0 }; to(f, 'sink'); return; }
    retell(run, f, T, T.n - 1, h.m); wear(f.b, s, h.m); f.b.x = clamp(f.b.x, f.box[0] - 1, f.box[2] + 1); solidNow(f, s); f.touch = 0; bump(run, f, true); newGun(run, f, s.key); volley(run, f, dt);
    // It does what you do. If you don't shoot, it doesn't either, and then you'd both be standing there: so after a while it starts.
    if (f.mute > HUSH && f.g.st === 'ready' && f.b.on) { f.mute = 0; f.b.vx = 0; takeAim(run, f, 99); return; }
    if (f.idle > 2.4 && f.g.st === 'ready') beside(run, f);
  },
  // You're standing still. It doesn't know what to do when you do nothing. It stands as you stand,
  // it looks at you, and then it gives you a shove, so that you do something. No harm meant.
  near(run, f) {
    const b = f.b, j = f.from, s = f.goal, u = ease(f.stT / j.T); f.ghost = true; f.touch = 0; b.x = lerp(j.x, s.x, u); b.y = lerp(j.y, s.y, u) + Math.sin(u * Math.PI) * 1.4; b.st = 'dash'; b.on = null; b.dx = Math.sign(s.x - j.x) || 1; b.dy = 0; b.dir = b.dx;
    if (u >= 1) { b.st = 'air'; b.stT = 0; b.vx = 0; b.vy = -1; if (f.idle > .3) { to(f, 'wait'); f.stT = .4; } else takeAim(run, f, 99); }   // you stand there and shoot? Then so does it: at you, and you see the line
  },
  wait(run, f, dt) {
    const b = f.b, p = run.p, dx = p.x - b.x, way = Math.sign(dx) || b.dir; f.lag = Math.min(3.9, f.lag + dt); f.touch = 0; f.ghost = false;
    if (!f.idle && f.stT < BORED) { next(run, f); return; }
    const lean = f.stT > BORED; f.look = angTo(f.look, f.stT < PEEK ? p.aim : Math.atan2(p.y - b.y, dx), 8 * dt); stepPlayer(f.env, { x: Math.abs(dx) < 1.35 ? -way : 0, y: lean ? -1 : 0, aim: dir(f.look) }, dt); inRoom(f);
    if (lean && !f.wound) { f.wound = true; run.emit('ktWind', { f, x: b.x, y: b.y + 1 }); } if (f.stT < BORED + WIND) return;
    f.wound = false; if (Math.abs(dx) < 3 && Math.abs(p.y - b.y) < 1.6 && p.st !== 'dash' && p.st !== 'recover' && p.st !== 'down') { shove(p, way, 13, 6); run.emit('ktShove', { f, x: (b.x + p.x) / 2, y: p.y + 1, dir: way }); f.boast = CROW; f.aside = 0; to(f, 'crow'); } else next(run, f);
  },
  // You've gone round the corner. It goes into the wall there and comes out here.
  sink(run, f, dt) {
    const T = f.tape, s = at(T, 0), h = half(run, s.x), IN = .2, OUT = .4; retell(run, f, T, T.n - 1, f.half.m);
    if (f.stT < IN) { wear(f.b, s, f.half.m); wall3(f, f.stT / IN); return; }
    if (f.half.i !== h.i) { f.half = h; run.emit('ktBorn', { f, x: 2 * h.m - s.x, y: s.y, quick: true }); }
    wear(f.b, s, h.m); wall3(f, 1 - ease((f.stT - IN) / OUT)); if (f.stT > IN + OUT) { f.deep = 0; to(f, 'with'); }
  },
  // Knocked out of step: on its own feet for once, and no idea what to do with them.
  daze(run, f, dt) { f.lag = Math.min(3.9, f.lag + dt); f.touch = 0; f.ghost = false; stepPlayer(f.env, { x: 0, y: f.stT > .35 ? -1 : 0, aim: dir(f.look) }, dt); inRoom(f); if (f.stT > f.dazed) next(run, f); },
  join(run, f, dt) {
    f.lag = Math.min(3.9, f.lag + dt); const b = f.b, j = f.from, u = ease(f.stT / j.T), s = target(run, f); f.ghost = true; f.touch = 0;
    b.x = lerp(j.x, s.x, u); b.y = lerp(j.y, s.y, u) + Math.sin(u * Math.PI) * Math.min(1.6, Math.abs(s.x - j.x) * .12); b.st = 'dash'; b.on = null; const d = hypot(s.x - j.x, s.y - j.y) || 1; b.dx = (s.x - j.x) / d; b.dy = (s.y - j.y) / d; b.dir = Math.sign(b.dx) || b.dir; b.crouch = false; b.h = 1.7;
    if (f.stT >= j.T) { f.told = undefined; to(f, ['after', 'with', 'roam'][f.phase - 1]); }
  },
  crow(run, f, dt) { f.lag = Math.min(3.9, f.lag + dt); f.touch = 0; f.ghost = false; const nx = f.b.x + (f.aside || 0) * 9 * dt; if (f.stT < .2 && f.aside && Math.abs(f.b.x - run.p.x) < 2 && run.T.ground(nx, f.b.y + .2, 0)?.o === f.b.on) f.b.x = nx;   // a step back: this wants to be seen
    stepPlayer(f.env, { x: 0, y: 0, aim: dir(f.look) }, dt); inRoom(f); f.b.crow = f.b.on ? 1 : 0; if (f.stT > f.boast) { f.b.crow = 0; next(run, f); } },
  crack(run, f, dt) {
    f.lag = Math.min(3.9, f.lag + dt); f.ghost = true; f.touch = 0; stepPlayer(f.env, { x: 0, y: f.stT > .4 && f.stT < 1.35 ? -1 : 0, aim: dir(f.look) }, dt); inRoom(f);
    if (f.stT < 1.75) return; f.half = half(run, run.p.x); f.g = { st: 'ready', t: f.phase === 2 ? 1.5 : .4, n: 0 }; newGun(run, f, run.gun.key);
    if (f.phase === 2) { run.emit('ktWith', { f, x: f.half.m, y: f.b.y }); leap(f, .4); return; }
    const lost = run.flags.lost?.killer || 0, line = LINE.slice(0, lost > 2 ? 1 : lost > 1 ? 2 : 3);   // lost to it twice? Then not all of them come
    const N = line.length, S = stage(run, f), AT = [[2.4], [-2.4, 2.4], [-4.8, -2.4, 2.4]][N - 1]; f.from = { x: f.b.x, y: f.b.y }; f.goal = S; { const p = run.p; if (hypot(p.x - f.b.x, p.y - f.b.y) < 7 && p.st !== 'down' && p.st !== 'recover') { shove(p, S.way, 11, 7); p.grace = Math.max(p.grace, .5); } run.emit('ktMake', { f, x: f.b.x, y: f.b.y + 1 }); }   // the last one out is the one with its head on a stalk, between it and you
    line.forEach((lag, i) => { const q = run.addFoe('killer', clamp(S.x + AT[i] * S.way, f.box[0] + .8, f.box[2] - .8), S.y, { mode: 'late', of: f, lag, v: N - i, n: i }); q.keep = q.duel = true; }); for (const c of run.boss?.cords || []) c.times = N;
    run.emit('ktLine', { f }); say(run, 'kt_8'); f.beam = f.omen = null; for (const b of run.bolts) if (b.k === 'kt' || b.k === 'kfire') b.gone = true; f.crowT = f.aside = 0; to(f, 'show');
  },
  // Those it kept. One after the other they come out of the wall round it, each wrong in its own
  // way, and it stands there in your pose, as proud as anything. Until they're all out nobody can hurt anybody.
  show(run, f, dt) {
    f.lag = Math.min(3.9, f.lag + dt); f.ghost = true; f.touch = 0; const b = f.b, j = f.from, s = f.goal, u = ease(f.stT / HOP);
    if (u < 1) { b.x = lerp(j.x, s.x, u); b.y = lerp(j.y, s.y, u) + Math.sin(u * Math.PI) * 1.6; b.st = 'dash'; b.on = null; b.dx = Math.sign(s.x - j.x) || 1; b.dy = 0; b.dir = b.dx; b.crow = 0; f.landed = false; return; }
    if (!f.landed) { f.landed = true; b.x = s.x; b.y = s.y + .02; b.st = 'air'; b.stT = 0; b.vx = 0; b.vy = -2; b.dir = b.aimDir = s.way; f.look = s.way > 0 ? 0 : Math.PI; }
    stepPlayer(f.env, { x: 0, y: 0, aim: dir(f.look) }, dt); inRoom(f); f.b.crow = f.b.on ? 1 : 0; f.cap = f.max * SHARE[2] / 3;
    if (f.stT > SHOW) { f.b.crow = 0; f.ghost = false; next(run, f); }
  },   // (the camera: see step(), at the end)
  // ---- before
  roam(run, f, dt) {
    const b = f.b, p = run.p, d = hypot(p.x - b.x, p.y - b.y); f.ghost = b.st === 'dash'; f.touch = 0; look(run, f);
    f.look = angTo(f.look, Math.atan2(p.y + 1 - b.y - 1.2, p.x - b.x), 9 * dt); newGun(run, f, run.gun.key); if (crows(run, f)) return;
    const i = drive(run, f, d, dt); i.aim = dir(f.look); stepPlayer(f.env, i, dt); inRoom(f);
    if (f.stT > ROAM && b.on && b.st === 'ground' && !run.p.caught && p.st !== 'recover' && p.st !== 'down') { b.vx = 0; f.guess = 0; to(f, 'know'); run.emit('ktKnow', { f, x: b.x, y: b.y + 1 }); }
  },
  know(run, f, dt) {
    const b = f.b, p = run.p; f.ghost = false; f.touch = 0; f.spot = foresee(run, f); f.look = angTo(f.look, Math.atan2(f.spot.y - b.y, f.spot.x - b.x), 10 * dt); stepPlayer(f.env, { x: 0, y: 0, aim: dir(f.look) }, dt); inRoom(f);
    if (f.stT > KNOW + f.ego * .2 + f.scars * .05) { const s = f.spot, d = hypot(s.x - b.x, s.y - b.y); f.from = { x: b.x, y: b.y, T: clamp(d / 40, .14, .32) }; run.emit('ktMove', { move: 'dash', f, x: b.x, y: b.y + .8, dx: Math.sign(s.x - b.x), dy: 0 }); to(f, 'zip'); }
  },
  zip(run, f) {
    const b = f.b, j = f.from, s = f.spot, u = ease(f.stT / j.T), d = hypot(s.x - j.x, s.y - j.y) || 1; f.ghost = true; f.touch = 0;
    b.x = lerp(j.x, s.x, u); b.y = lerp(j.y, s.y, u) + Math.sin(u * Math.PI) * .8; b.st = 'dash'; b.on = null; b.dx = (s.x - j.x) / d; b.dy = (s.y - j.y) / d; b.dir = Math.sign(b.dx) || 1;
    if (f.stT >= j.T) { b.x = s.x; b.y = s.y + .02; b.st = 'air'; b.stT = 0; b.vx = 0; b.vy = -2; b.safe.x = s.x; b.safe.y = s.y; takeAim(run, f, f.guess); }
  },
  there(run, f, dt) {
    const g = f.g, K = G[f.key], b = f.b, p = run.p; f.ghost = false; f.touch = f.phase === 3 ? 1 : 0; look(run, f);
    if (crows(run, f)) return; stepPlayer(f.env, { x: 0, y: 0, aim: dir(f.look) }, dt); inRoom(f); g.t += dt;
    if (g.st === 'tell') { g.k = clamp(g.t / g.T, 0, 1); g.lock = g.t > g.T - .13; if (!g.lock) f.look = angTo(f.look, Math.atan2(p.y + .85 - b.y - 1.2, p.x - b.x) + f.miss, 7 * dt); if (g.t >= g.T) { g.st = 'fire'; g.t = 0; g.lock = false; const w = Math.sign(angDiff(f.look, Math.atan2(p.y + 1 - b.y - 1.2, p.x + p.vx * .5 - b.x))) || 1; g.a0 = f.look - w * .4; g.a1 = f.look + w * .4; } return; }
    if (K.track) f.look = angTo(f.look, Math.atan2(p.y + .85 - b.y - 1.2, p.x - b.x), K.track * dt);
    if (!spit(run, f, K)) return; f.g = { st: 'ready', t: 1, n: 0 }; f.beam = null;
    if (++f.guess < (f.ego < .35 && f.hp < f.max * SHARE[2] * .7 ? 2 : 1) && b.on) { b.vx = 0; to(f, 'know'); run.emit('ktKnow', { f, x: b.x, y: b.y + 1 }); return; }   // and once more, before it's empty
    f.wrong = run.hits === f.shotAt; f.vent = WRONG + f.ego * .5; run.emit('ktVent', { f, x: b.x, y: b.y + 1.2, T: f.vent }); to(f, 'vent');
  },
  // It was so sure. The barrel hangs, and it looks at its hands.
  vent(run, f, dt) { f.ghost = false; f.touch = 0; f.vent -= dt; if (crows(run, f)) return; stepPlayer(f.env, { x: 0, y: 0, aim: dir(f.look = angTo(f.look, f.b.dir > 0 ? -.9 : Math.PI + .9, 9 * dt)) }, dt); inRoom(f); if (f.vent <= 0) { f.vent = 0; next(run, f); } },
  dying(run, f, dt) { f.touch = 0; f.ghost = true; const b = f.b; if (b.st === 'down' && f.stT > 1.9 && b.on && !f.sat && run.flags.truce === 'kept') {   // the one thing it learned that wasn't fighting
       f.sat = true; b.st = 'ground'; b.stT = 0; b.vx = 0; b.warm = b.x + Math.sign(run.p.x - b.x || 1) * 1.2; run.emit('ktSit', { f, x: b.x, y: b.y }); } if (f.sat) { b.vx = 0; b.stT += dt; } else stepPlayer(f.env, { x: 0, y: 0 }, dt); inRoom(f); if (f.stT > (f.sat ? 4.4 : 3.6)) { f.ghost = false; run.slay(f, f.last || 'R'); } },
};
// Its gun goes up, and stays on you till it's done: a line first, always.
function takeAim(run, f, guess) {
  const p = run.p; f.guess = guess; f.look = Math.atan2(p.y - f.b.y, p.x - f.b.x); f.g = { st: 'tell', t: 0, n: 0, T: Math.max(G[f.key].tell, THERE[f.phase === 3 && f.hp < f.max * .2 ? 1 : 0]) + f.ego * .25 + f.scars * .04, N: shotsOf(f, 1) };
  f.shotAt = run.hits; f.miss = (run.rng.next() + run.rng.next() - 1) * .1 * (1 + f.ego); f.omen = null; to(f, 'there'); run.emit('ktTell', { f, key: f.key, T: f.g.T });
}
const inRoom = f => { if (f.box) f.b.x = clamp(f.b.x, f.box[0], f.box[2]); };
const shotsOf = (f, k) => { const K = G[f.key]; return K.n > 8 ? Math.round(K.n * .7 * k) : K.n; };
// Where it belongs right now, by the rule it's playing.
function target(run, f) { if (f.phase === 1) return at(f.tape, f.lag); const s = at(f.tape, 0); return { x: clamp(2 * f.half.m - s.x, f.box[0], f.box[2]), y: s.y }; }
function leap(f, T) { f.from = { x: f.b.x, y: f.b.y, T }; f.b.crow = 0; to(f, 'join'); }
// Next to you, never on top of you.
function beside(run, f) {
  const p = run.p, b = f.b, w = Math.sign(b.x - p.x) || -p.aimDir || 1, free = q => (run.T.ground(p.x + q * 1.9, p.y + .3, 0)?.y ?? -1e9) > p.y - .6 && p.x + q * 1.9 > f.box[0] && p.x + q * 1.9 < f.box[2], o = free(w) || !free(-w) ? w : -w;
  f.from = { x: b.x, y: b.y, T: clamp(hypot(p.x - b.x, p.y - b.y) / 26, .16, .4) }; f.goal = { x: p.x + o * 1.9, y: p.y }; f.beam = null; f.touch = 0; b.crow = 0; to(f, 'near');
}
function next(run, f) { if (f.phase < 3 && f.idle > .5) { beside(run, f); return; } if (f.phase === 3) { f.actT = 9; f.plan = null; to(f, 'roam'); } else { f.half = half(run, run.p.x); leap(f, .26); } }
// Where you'll be, if you go on like this. Never on top of you: a few steps ahead.
function foresee(run, f) {
  const p = run.p, A = f.box, q = { ...p, held: { ...p.held }, safe: { ...p.safe }, dive: false }, env = Object.create(run, { p: { value: q }, hurt: { value: quiet }, emit: { value: quiet }, god: { value: false }, strike: { value: null } }), ix = Math.abs(p.vx) > 2 ? Math.sign(p.vx) : 0, way = ix || p.aimDir || 1;
  for (let t = 0; t < .75 || t < 1.4 && !q.on; t += 1 / 60) stepPlayer(env, { x: t < .75 ? ix : 0, y: 0 }, 1 / 60);
  let x = clamp(q.x, A[0] + .6, A[2] - .6), y = q.y; if (Math.abs(x - p.x) < 4) { x = p.x + way * 4.6; if (x < A[0] + .6 || x > A[2] - .6) x = p.x - way * 4.6; }
  const g = run.T.ground(x, y + .7) || run.T.ground(x, p.y + 1) || { y: A[1] }; q.x = x; q.y = g.y; q.on ||= g.o; q.st = 'ground'; q.spin = 0; q.crouch = false; q.h = 1.7; f.omen = q; return { x, y: g.y };
}
// Its shots, while it plays you back: only when you fired, and where you fired. Everything it
// needs is on the tape, so the line it draws is true from the first moment.
function volley(run, f, dt) {
  const g = f.g, K = G[f.key], p = run.p, T = f.tape, live = f.phase === 2, tell = Math.max(K.tell, live ? .58 : .42) + (live ? f.scars * .04 : 0); g.t += g.st === 'ready' ? -dt : dt; f.look = f.b.aim;
  if (g.st === 'ready') {
    if (g.t > 0 || p.st === 'down' || p.st === 'recover' || (live && Math.abs(p.x - f.b.x) > 24)) return; if (!(live ? at(T, 0) : at(T, Math.max(0, f.lag - tell))).fire) return;
    f.volley = (f.volley || 0) + 1; f.g = { st: 'tell', t: 0, n: 0, T: tell, N: shotsOf(f, .8), k: 0 }; run.emit('ktTell', { f, key: f.key, T: tell }); return;
  }
  if (g.st === 'tell') { const left = Math.max(0, g.T - g.t); g.k = 1 - left / g.T; g.lock = !live || left < .12; if (!live) f.look = at(T, Math.max(0, f.lag - left)).aim; if (left <= 0) { g.st = 'fire'; g.t = 0; } return; }
  if (spit(run, f, K)) { f.beam = null; f.g = { st: 'ready', t: (live ? 2 : .8) + f.ego * .6, n: 0 }; }
}
// One volley of what it's holding. True once it's over.
function spit(run, f, K) {
  const g = f.g;
  if (K.lance) { const k = clamp(g.t / .95, 0, 1); if (f.st === 'there') f.look = g.a0 + (g.a1 - g.a0) * k * k * (3 - 2 * k); const q = muzzle(f), e = reachTo(run, q.x, q.y, f.look, 17); f.beam = { x0: q.x, y0: q.y, x1: e.x, y1: e.y, wall: e.wall, k }; if (!g.n) { g.n = 1; run.emit('ktFire', { f, key: f.key, x: q.x, y: q.y, a: f.look }); } if (g.t > .05) burnLine(run, q.x, q.y, e.x, e.y, .1, 'lance'); return k >= 1; }
  while (g.n < g.N && g.t >= g.n * K.gap) { K.fire(run, f, f.look, g.n++); if (K.marks) continue; f.b.recoil = Math.min(1, f.b.recoil + .5); const q = muzzle(f); run.emit('ktFire', { f, key: f.key, x: q.x, y: q.y, a: f.look }); }
  return g.n >= g.N && g.t > g.N * K.gap + .1;
}
// On his knees he takes no more than anybody else (cap), or the whole fight would be over there. But what you
// do to him then, he keeps: a crack for each time, and he drags himself after you a little later from then on.
function scar(run, f, hurt) {
  if ((f.sore += hurt) < SORE || f.scars > 2 || f.cut) return; f.cut = true; f.scars++; run.emit('ktScar', { f, x: f.b.x, y: f.b.y + 1, n: f.scars });
  if (!f.asked && f.age > 8 && f.phase < 3) { f.asked = true; f.words = 'kt_13'; f.wordT = Math.max(.1, f.dazed - f.stT); }   // he gets up, and is asked. Not while the first line is still up there
}
function wounded(run, f, hurt, at) {
  if (f.st === 'daze') scar(run, f, hurt); const b = f.b, much = Math.min(hurt, f.cap); f.hp += hurt - much; f.cap -= much; f.poise -= hurt - much;
  const floor = f.max * (1 - SHARE.slice(0, f.phase).reduce((a, q) => a + q, 0)); if (f.st === 'dying') return;
  if (f.phase < 3 && f.hp <= floor) {
    f.hp = floor; f.phase++; f.ego *= .5; f.beam = null; f.cap = f.max * SHARE[f.phase - 1] / 3; f.b.crow = 0; f.crowT = 0; f.dazed = 0; b.vx = Math.sign(at.vx || 1) * 9; b.vy = 9; b.on = null; b.st = 'air'; b.stT = 0; b.crouch = false; b.h = 1.7; b.spin = 0; b.hurtT = .35; f.deep = 0; f.ghost = true; f.g = { st: 'ready', t: 9, n: 0 }; to(f, 'crack'); run.emit('nemesisPhase', { f, phase: f.phase, x: b.x, y: b.y });
    dropCell(run, b.x, b.y + 1.2, '?'); if (run.p.hp < (f.base ? 5 : 4)) dropCell(run, b.x, b.y + 1.2, 'R', { vx: -Math.sign(at.vx || 1) * 4, vy: 11 }).heal = 1 + Math.min(2, (run.p.hp < 3) + (run.flags.lost?.killer || 0)); return;
  }
  if (f.hp <= 0) { f.hp = .01; f.ghost = true; f.beam = null; f.omen = null; b.hurtT = 0; b.crow = 0; b.vx = Math.sign(at.vx || 1) * 7; b.vy = 12; b.on = null; b.st = 'down'; b.stT = 0; b.spin = 0; b.crouch = false; b.h = 1.7; f.g = { st: 'ready', t: 9, n: 0 }; f.words = 'kt_12'; f.wordT = 1.2; to(f, 'dying'); run.emit('nemesisDown', { f, x: b.x, y: b.y }); for (const q of run.foes) if (q.of === f && !q.dead) { q.fade = .5 + q.v * .35; } return; }
  if (f.poise > 34 && f.age > f.steady && ['after', 'with', 'roam', 'know', 'vent', 'crow'].includes(f.st)) daze(run, f, STUN, at);
}
function daze(run, f, T, at) {
  const b = f.b; f.sore = 0; f.cut = false; f.poise = 0; f.steady = f.age + T + 5; f.dazed = T; f.beam = null; b.crow = 0; f.crowT = 0; b.hurtT = .3; b.vx = Math.sign(at?.vx || -b.dir) * 8; b.vy = 8; b.on = null; b.st = 'air'; b.stT = 0; b.spin = 0; b.crouch = false; b.h = 1.7; b.dive = false; f.g = { st: 'ready', t: .4, n: 0 }; to(f, 'daze'); run.emit('ktFlinch', { x: b.x, y: b.y + 1, f });
}

// Where they all have room to stand: on the floor, never on a ledge, a few steps from you, on the side with more
// space. way: from it to you. Two and a half metres each, or you see a heap instead of four of them.
function stage(run, f) {
  const p = run.p, F = run.path.face(p.x), lo = Math.max(F.x0, f.box[0]) + 1, hi = Math.min(F.x1, f.box[2]) - 1, side = Math.sign(f.b.x - p.x) || 1, fits = q => q > 0 ? p.x + 11.2 < hi : p.x - 11.2 > lo, q = fits(side) || !fits(-side) ? side : -side;
  let x = p.x + q * 6.2; const m = (F.x0 + F.x1) / 2, near = x - q * 2.4 - m; if (Math.abs(near) < 2.2) x += q * (2.2 - near * q);   // and the cords don't hang in front of the one with the stalk
  x = clamp(x, lo + 4.9, hi - 4.9); return { x, y: run.T.ground(x, f.box[1] + 1)?.y ?? f.box[1], way: -q };
}
// The ones that came out wrong. No gun that works, no idea of their own: they come after you in
// a line, each a little later than the last. v: 1 the helmet, 2 the arms, 3 the wrong way up.
export function late(run, f, o) {
  Object.assign(f, { mode: 'late', of: o.of, lag: 0, slow: o.lag, v: o.v, hp: 55, max: 55, w: .85, points: 300, heat: .15, touch: 0, ghost: true, deep: 1, age: 0, key: 'R', g: { st: 'ready', t: 0 }, look: 0, mem: { scars: [] }, phase: 1, poise: 0, onHit: null, flashy: 0 });
  f.b = makePlayer(f.x, f.y); f.n = o.n; f.off = 0; f.b.on = run.T.ground(f.x, f.y + .3)?.o || null; f.b.st = 'ground'; to(f, 'show');
}
// You've stopped? Then they queue, one behind the other, instead of all standing in one another.
function queue(f, M, p) { if (M.stood <= .25) { f.side = 0; return 0; } return (f.n + 1) * 1.5 * (f.side ||= Math.sign(M.b.x - p.x) || -p.dir); }
function follow(run, f, dt) {
  const b = f.b, p = run.p, M = f.of, T = M.tape; f.age += dt;
  if (f.fade !== undefined && (f.fade -= dt) <= 0) { f.ghost = false; run.slay(f, 'R'); return; }
  if (f.st === 'show') {   // on all fours first, then up, and a look at you
    const t = M.stT - OUT[f.n]; f.ghost = true; f.touch = 0; if (t > 0 && f.out === undefined) { f.out = 0; run.emit('ktBorn', { f, x: b.x, y: b.y }); } f.deep = 1 - ease(t / .45); b.vx = b.vy = 0; b.stT += dt; b.crouch = t < .55; b.h = b.crouch ? 1.05 : 1.7; b.dir = b.aimDir = Math.sign(p.x - b.x) || 1; b.aim = f.look = b.dir > 0 ? 0 : Math.PI;
    if (M.st !== 'show') { f.deep = 0; b.crouch = false; b.h = 1.7; f.from = { x: b.x, y: b.y }; f.lag = f.slow; to(f, 'go'); }
  } else if (f.st === 'go') {   // and off, into the line behind you
    const s = at(T, f.lag), u = ease(f.stT / .45), j = f.from; f.off = queue(f, M, p); f.ghost = true; f.touch = 0; b.x = lerp(j.x, clamp(s.x + f.off, M.box[0], M.box[2]), u); b.y = lerp(j.y, s.y, u) + Math.sin(u * Math.PI) * 1.2; b.st = 'dash'; b.on = null; b.dx = Math.sign(s.x - j.x) || 1; b.dy = 0; b.dir = b.dx; if (u >= 1) { f.told = undefined; to(f, 'after'); }
  } else { if (f.lag > f.slow) f.lag = Math.max(f.slow, f.lag - .8 * dt); const s = at(T, f.lag); retell(run, f, T, tick(T, f.lag)); wear(b, s); solidNow(f, s); f.look = b.aim;
    f.off += clamp(queue(f, M, p) - f.off, -9 * dt, 9 * dt); if (f.off) { const x = clamp(b.x + f.off, M.box[0], M.box[2]), g = run.T.ground(x, b.y + .5); if (g) { b.x = x; if (b.on) { b.y = g.y; b.on = g.o; } } if (Math.abs(f.off) > 1) f.touch = 0; }
    if (M.dead && f.fade === undefined) f.fade = .3; }
  b.z = -DEEP * f.deep; f.vx = b.vx; f.vy = b.vy; f.x = b.x; f.y = b.y; f.h = b.h; f.dir = b.aimDir;
}

// As a boss: { boss: 'killer', arena: { x0, y0, x1, y1 }, cells?, then? }. then(run) runs once it's down.
export const duel = {
  start(run, o) {
    const p = run.p, f = run.addFoe('killer', p.x, p.y, { mode: 'duel', cells: o.cells, arena: o.arena }), A = o.arena, F = run.path.faces;
    const cords = makeCords(F.filter(q => q.x0 < A.x1 && q.x1 > A.x0).map(q => (q.x0 + q.x1) / 2));
    return { f, cords, hp: f.hp, max: f.max, name: 'You', phase: 1, view: 1.5, focus: { x: p.x, y: p.y + 1, k: 0 }, pair: null, still: false, quiet: true, then: o.then, end: 0 };
  },
  step(run, b, dt) {
    const f = b.f; b.quiet = f.st === 'wall'; b.pair = f.dead || f.st === 'show' || f.st === 'wall' && f.out === undefined ? null : f; b.hp = f.dead ? 0 : Math.max(f.hp, .02 * (f.st !== 'dying')); b.phase = f.phase;   // while they come out, the view brings the camera in (never boss.still: that takes the controls away)
    b.focus.x = f.x; b.focus.y = f.y + 1; b.focus.k = f.dead ? 0 : f.st === 'dying' ? .5 : f.st === 'wall' ? 0 : .3;
    if (f.dead || f.st === 'dying') for (const c of b.cords) { c.st = 'slack'; c.t = 0; }
    else { const L = b.bodies ||= []; L.length = 0; for (const q of run.foes) if (q.k === 'killer') L.push(q); stepCords(run, b.cords, dt, L, (q, c) => bitten(run, q, c), f.phase === 1 ? clamp(f.lag - .1, .5, 2.6) : 0, f.phase === 1 ? f.st === 'after' : f.phase === 3 && run.foes.some(q => q.of === f && !q.dead && q.st === 'after')); }
    // While they come out the picture belongs to them, wherever you are: nothing can happen to you. Before they leap it's back with you.
    // run.stay: only the camera reads it. b.row: it's ours to take away again.
    if (f.st === 'show' && f.stT > .2 && f.stT < SHOW - .7 && run.path.face(run.p.x) === run.path.face(f.goal.x)) run.stay = b.row ||= { x: f.goal.x - f.goal.way * 1.2, y: f.goal.y }; else if (b.row && run.stay === b.row) run.stay = null;
    if (f.dead && (b.end += dt) > 1.4) { run.boss = null; b.then?.(run); }
  },
  // What anyone can see coming: whoever walks in your footsteps, the line it has drawn, the
  // beam, the cords about to clap. On the tape or in the mirror there's no guessing.
  danger(run, b, x, y, t) {
    const f = b.f, g = f.g, K = G[f.key] || G.R; let k = gagged(b.cords, x, t); if (k >= 1) return 1; if (f.dead || f.st === 'dying') return 0;
    const touch = (q, lag) => { const s = at(q.tape || f.tape, Math.max(0, lag - t)); return s.st !== 'dash' && Math.abs(s.x - x) < .95 && Math.abs(s.y + .85 - y) < 1.5; };
    if (f.st === 'after' && f.lag - t > .06 && touch(f, f.lag)) return 1;
    if (f.st === 'with' && Math.abs(2 * f.half.m - 2 * x) < 1.1 && Math.abs(run.p.y + .85 - y) < 1.7) k = Math.max(k, .3);
    for (const q of run.foes) if (q.of === f && !q.dead && q.st === 'after' && q.lag - t > .06 && touch(f, q.lag)) return 1;
    for (const q of run.bolts) if (q.mark && t > q.T - q.t - .15 && t < q.T - q.t + .1 && hypot(x - q.x, y - q.y) < 1.8) return 1;
    for (const q of run.bolts) if (q.stuck && q.nail !== undefined && t > q.wait - .05 - q.t && t < q.wait + .55 - q.t) for (const n of run.bolts) if (n !== q && n.stuck && n.nail === q.nail && n.x > q.x && n.x - q.x < 7 && x > q.x - .5 && x < n.x + .5 && Math.abs(y - (q.y + (n.y - q.y) * (x - q.x) / (n.x - q.x || 1)) - .3) < 1.15) return 1;
    if (!['after', 'with', 'there'].includes(f.st) || g.st === 'ready') return k;
    const e = eye(f.b), left = g.st === 'tell' ? Math.max(0, g.T - g.t) : 0, m = f.st === 'after' && left ? at(f.tape, Math.max(0, f.lag - left)) : f.b, ex = m.x, ey = m === f.b ? e.y : m.y + 1.2;
    const dx = x - ex, dy = y - ey, d = hypot(dx, dy), c = Math.cos(f.look), s = Math.sin(f.look), off = dx * c + dy * s < 0 ? 99 : Math.abs(dy * c - dx * s);
    if (K.lance) return off < 1 && d < 17 && t > left - .05 && t < left + .95 - (g.st === 'fire' ? g.t : 0) ? 1 : k;
    const when = left + d / K.v, long = g.N * K.gap + .12, reach = K.want < 6 ? 9 : 24, wide = f.key === 'RB' ? .75 + d * .3 : f.key === 'SS' || f.key === 'S' ? 1.2 + d * .12 : .95;
    if (d < reach && t > when - .12 && t < when + long && off < wide) k = Math.max(k, g.lock || g.st === 'fire' ? 1 : .6);
    return k;
  },
  // Where a sensible player is. AFTER: never where he was, so round and round. WITH: a few steps
  // from the mirror. BEFORE: mid range, on its level or near it.
  stand(run, b) {
    const f = b.f, p = run.p, F = run.path.face(p.x), A = f.box; if (f.dead || f.st === 'dying') return null; const lo = Math.max(F.x0, A[0]), hi = Math.min(F.x1, A[2]), Y = A[1];
    if (f.phase === 2) { const m = f.half.m, w = (G[run.gun.key]?.want || 8) < 6 ? 2.2 : 5.5; return { x: m + (p.x < m ? -w : w), y: p.y < Y + 3 ? Y : p.y < Y + 6 ? Y + 3.4 : Y + 6.6 }; }
    if (f.phase === 1 || run.foes.some(q => q.of === f && !q.dead)) {
      const L = [[hi - 3, 0], [hi - 6.5, 3.4], [(lo + hi) / 2, 6.6], [lo + 6.5, 3.4], [lo + 3, 0], [(lo + hi) / 2, 0]]; b.lap ??= 0; const q = L[b.lap]; if (hypot(p.x - q[0], p.y - Y - q[1]) < 2.4) b.lap = (b.lap + 1) % L.length; return { x: L[b.lap][0], y: Y + L[b.lap][1] };
    }
    let best = null, bs = -1e9; const T = run.T;
    for (const o of T.floors) { if (!o.live || o.x1 + o.px < f.x - 13 || o.x0 + o.px > f.x + 13) continue; for (const s of [-7.5, 7.5]) { const x = clamp(f.x + s, o.x0 + o.px + .8, o.x1 + o.px - .8), y = T.height(o, x), d = hypot(x - f.x, y - f.y); if (d < 4.5 || Math.abs(y - f.y) > 6 || x < A[0] || x > A[2] || y < Y - 1 || !run.sees(x, y + 1.2, f.x, f.y + 1)) continue; const v = -Math.abs(d - 7.5) - hypot(x - p.x, y - p.y) * .55; if (v > bs) { bs = v; best = { x, y }; } } }
    return best;
  },
};
function bitten(run, q, c) {
  const at = { x: c.x, y: q.y + 1, vx: (Math.sign(q.x - c.x) || 1) * 10, vy: 8, k: 'gag' };
  if (q.of) { run.slay(q, 'R'); return; }
  run.strike(q, GAG_BITE, '', at); if (!q.dead && ['after', 'with', 'roam', 'know', 'vent', 'there'].includes(q.st)) daze(run, q, 1.7, at);
}


export const rejoin = (run, f, dt) => PART.join(run, f, dt);
// What killer.js needs of it.
export const DUEL = { hp: 760, step: duelling, follow, struck: wounded };
