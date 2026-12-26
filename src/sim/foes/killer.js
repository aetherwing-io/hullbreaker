import { clamp, damp, hypot, angDiff, angTo, lerp } from '../../core/math.js';
import { to, bolt, BOLTS } from './index.js';
import { askToken, giveToken } from '../director.js';
import { makePlayer, stepPlayer, reel, eye } from '../player.js';
import { gunKey } from '../guns/index.js';
import { dropCell } from '../cells.js';
import { route, RIG, role, mind } from '../brain.js';
import { shake, meant } from './cold.js';
import { DEEP } from './killer.echo.js';
import { DUEL, born, late } from './killer.duel.js';
import { TRIES } from './killer.tries.js';
export { duel } from './killer.duel.js';

// Killer T. The titan has never seen you, only felt you walk on it, and it is trying to make
// one of its own. Every time you meet, it's a newer one, closer and still wrong; the last is
// perfect. All of them do what you do, because that's all it knows about you.
//
//   ITCH    mode 'first'   the helmet on back to front, and only one jump           killer.tries.js
//   RASH    mode 'arms'    both on the same side, the gun by the wrong end          killer.tries.js
//   FEVER   mode 'under'   sole to sole with you, on the wrong side of the rib      killer.tries.js
//   CHILLS  mode 'truce'   sits by the vent, exactly as you sit                     below
//   SEPSIS  mode 'duel'    after you, with you, before you                          killer.duel.js
//           mode 'late'    those that came out wrong, in a line behind you          killer.duel.js
//
// The body is RIG's, run by RIG's own code (stepPlayer) or off a recording of him (killer.echo.js).
// Here: the vent, and what it does if you break the peace there. Then it thinks like someone
// playing: several times a second it imagines pressing each thing it could press, runs those
// futures through the real physics, and picks the one it likes. It only knows what a person
// would: shots it has had time to see (.18-.3 s), your aim a beat ago. And it slips up. The
// last part of the duel moves the same way between two guesses.
// opts: mode, arena { x0, y0, x1, y1 } to keep it in, vent.
export const killer = {
  hp: 330, w: .95, h: 1.7, points: 2500, heat: .5, touch: 0, adapts: false,
  init(run, f, o) {
    BOLTS.kt ||= shots; BOLTS.kfire ||= {};
    if (o.mode === 'late') return late(run, f, o); if (TRIES[o.mode]) return TRIES.start(run, f, o);
    const m = f.mem = memory(run); m.met++; f.mode = o.mode || 'truce'; f.box = room(o.arena); f.keep = f.mode === 'duel'; f.key = gunKey(favourites(run).split('')); f.phase = 1;
    f.hp = f.max = (f.mode === 'duel' ? DUEL.hp : 330) * (1 + run.diagnosis * .1);
    f.b = makePlayer(f.x, f.y); f.b.dir = f.dir; f.look = f.dir > 0 ? 0 : Math.PI; f.b.aim = f.look;
    f.env = Object.create(run, { p: { value: f.b }, god: { value: false }, hurt: { value: () => false }, emit: { value: (t, d) => { if (t === 'dash') { f.b.grace = 0; tear(run, f); } run.emit('ktMove', { ...d, move: t, f }); } } });
    f.g = { st: 'ready', t: .8, n: 0 }; f.seen = []; f.act = MOVES[0]; f.actT = 9; f.wary = f.calm = f.poise = f.still = f.miss = f.age = f.vent = f.ego = 0; f.hits = run.hits; f.onHit = struck; f.boot = caught;
    if (f.mode === 'duel') return born(run, f);
    f.home = perch(run, f); f.b.x = f.x = f.home.x; f.y = f.b.y = f.home.y; f.vent = o.vent ?? f.x; f.trust = f.warm = f.alone = 0; f.shy = true; to(f, 'sit');
  },
  step(run, f, dt) {
    if (f.mode === 'late') return DUEL.follow(run, f, dt); if (TRIES[f.mode]) return TRIES.step(run, f, dt); if (f.mode === 'duel') return DUEL.step(run, f, dt);
    const b = f.b, p = run.p; look(run, f); f.age += dt; f.poise = Math.max(0, f.poise - 15 * dt);
    const d = hypot(p.x - b.x, p.y - b.y);
    if (f.st === 'reel') { // back into the wall it came out of
      if (f.stT < .1) b.vx = 0; stepPlayer(f.env, { x: 0, y: 0, aim: dir(f.look) }, dt); f.deep = clamp(f.stT / .5, 0, 1); b.z = -DEEP * f.deep; f.ghost = true;
      if (f.late) run.hush = f.stT < f.late - .8 ? Math.min(run.hush || 0, clamp((19 - Math.abs(run.p.x - f.vent)) / 11, 0, 1)) : (run.hush || 0) * Math.exp(-5 * dt);   // it's gone; the quiet stays a while
      if (f.stT > (f.late || .6)) { if (f.late) run.hush = 0; f.dead = f.lost = true; if (f.mode === 'skirmish') run.emit('nemesisGone', { f }); }
      return sync(f);
    }
    if (f.mode === 'truce') { truce(run, f, dt); return sync(f); }
    // The peace is broken: a man with a gun, and he knows how.
    if (f.st !== 'hold' && p.caught?.f === f) { p.caught = null; p.spin = .3; }   // both hands full: never leave him hanging
    f.wary = Math.max(0, f.wary - dt); f.calm -= dt; let i;
    if (f.st === 'ram') i = ram(run, f); else if (f.st === 'hold') i = hold(run, f, dt);
    else { if (f.age > 45 && f.g.st === 'ready') { withdraw(run, f); return sync(f); } i = drive(run, f, d, dt); gun(run, f, d, dt); i.aim = dir(f.look); }
    if (f.st === 'reel') return sync(f);
    stepPlayer(f.env, i, dt); if (f.box && b.st !== 'recover') b.x = clamp(b.x, f.box[0], f.box[2]);
    if (b.y < Math.min(p.y, f.home.y) - 16 || (run.tide && b.y < run.tide.y)) { b.safe.x = b.x; if (!run.T.ground(b.safe.x, b.safe.y + .2)) { b.safe.x = f.home.x; b.safe.y = f.home.y; } reel(f.env); }
    sync(f);
  },
};
// The nearest place to stand to where it was put, not a long fall below it.
export function perch(run, f) {
  const T = run.T, g = T.ground(f.x, f.y + .3); if (g && f.y - g.y < 2.5) return { x: f.x, y: g.y };
  let best = g ? { x: f.x, y: g.y } : { x: f.x, y: f.y }, bs = g ? (f.y - g.y) * 1.2 : 99;
  for (const o of T.floors) { if (!o.live) continue; const x = clamp(f.x, o.x0 + o.px + 1, o.x1 + o.px - 1), y = T.height(o, x), s = hypot(x - f.x, (y - f.y) * 1.3); if (s < bs && !T.solid(x, y + 1)) { bs = s; best = { x, y }; } }
  return best;
}
const room = a => (!a ? null : Array.isArray(a) ? a : [a.x0, a.y0 ?? -1e9, a.x1, a.y1 ?? 1e9]);
export const dir = a => ({ x: Math.cos(a), y: Math.sin(a) });
function sync(f) { const b = f.b; f.vx = b.vx; f.vy = b.vy; f.x = b.x; f.y = b.y; f.h = b.h; f.dir = b.aimDir; if (f.st !== 'reel') f.ghost = b.st === 'dash' || b.st === 'recover'; }
export const look = (run, f) => { const p = run.p; f.seen.push({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, aim: p.aim, on: !!p.on || p.st !== 'air', st: p.st, fire: !!run.gun.firing }); if (f.seen.length > 40) f.seen.shift(); };

// ------------------------------------------------------------------- memory

export function memory(run) { return run.flags.nemesis ||= { met: 0, dodges: 0, asked: 0, web: 0 }; }
function favourites(run) {
  const u = run.used || run.immune, l = Object.keys(u).sort((a, b) => u[b] - u[a]);
  if (u[l[0]] <= 0) return run.gun.key; return u[l[1]] > u[l[0]] * .2 ? l[0] + l[1] : l[0] + l[0];
}
const nerve = run => clamp(run.heat / 3.4, 0, 1);

function struck(run, f, hurt, at) {
  if (at.k === 'web') f.mem.web = (f.mem.web || 0) + hurt; f.poise += hurt; f.last = f.lastHit?.els || 'R';
  if (f.mode === 'duel') return DUEL.struck(run, f, hurt, at); if (f.mode === 'truce') return stung(run, f);
  if (f.hp < f.max * .4) { f.hp = Math.max(f.hp, 1); if (f.st !== 'reel') withdraw(run, f, true); } flinch(run, f, at);
}
// Enough at once and it's knocked off its feet, like you are.
function flinch(run, f, at) {
  if (f.poise < 24 || f.age < (f.steady || 0) || f.b.hurtT > 0 || f.st === 'reel') return;
  const b = f.b; f.omen = null; f.poise = 0; f.steady = f.age + 3.2 + f.phase * .5; b.hurtT = .3; b.vx = Math.sign(at.vx || 1) * 8; b.vy = 8; b.on = null; b.st = 'air'; b.stT = 0; giveToken(f); f.g = { st: 'ready', t: .7, n: 0 }; f.beam = null;
  run.emit('ktFlinch', { x: b.x, y: b.y + 1, f });
}
// ------------------------------------------------------------------- the vent

// There's one warm place up here and it got there first. It won't start anything: it's
// as cold as you are. You see it first: its back to you, the gun on the ground. Come up
// without shooting and it moves over. Keep still and you sit down too (p.warm). Sit out
// a shiver beside it, ten seconds or so, and it gets up, salutes, and goes. Sit down on
// its side and it moves over again. One stray shot it will forgive: it's on
// its feet with the gun up, and waits to see if there's another.
//   run.flags.truce: 'kept' or 'broken'. The duel in the throat goes by it.
// f.shy: nothing should shoot at this by itself (see the touch controls' auto-fire).
//   states: sit, look (at you), shift (over), share (the fire), warned (up, aiming, waiting), rise, honor2
//   (the drawing of RIG goes by share, rise and honor2, and by the look: view/rig.js)
const SEAT = 2.7, HEAR = 9.5, EDGE = 6.6, STILL = 1.5, LETGO = .9, SIT = 9.5, QUIET = 4, OVER = 3;   // LETGO: how long you have to take your finger off
function truce(run, f, dt) {
  const b = f.b, p = run.p, dx = p.x - b.x, d = hypot(dx, p.y - b.y), S = shake(run), armed = !!run.gun.firing || run.gun.charge > .1, near = Math.abs(p.x - f.vent) < EDGE && Math.abs(p.y - b.y) < 2 && !!p.on, eyes = Math.atan2(p.y + 1 - b.y - .8, dx), i = { x: 0, y: -1 }; let look = b.x > f.vent + .3 ? Math.PI + .5 : b.x < f.vent - .3 ? -.5 : dx > 0 ? -.5 : Math.PI + .5;
  const at = meant(run, b.x, b.y + .8);
  f.trust = armed ? 0 : d < 9.5 ? f.trust + dt : Math.max(0, f.trust - dt); f.hold = Math.max(0, (f.hold || 0) - dt);
  if (f.told && f.st !== 'warned' && armed && at) f.anew = true;   // shooting again, not something of yours that was still in the air
  if (S.k > .5 && near && (f.st === 'share')) f.shook = true; f.calmT = S.k < .05 ? (f.calmT || 0) + dt : 0;
  // Keep still beside the fire and you sit down as well, until you do anything at all.
  const busy = !p.on || p.st !== 'ground' || p.crouch || Math.abs(p.vx) > .3 || armed || p.hurtT > 0; f.idle = busy ? 0 : (f.idle || 0) + dt;
  const mine = Math.abs(p.x - f.vent) > .4 && Math.sign(p.x - f.vent) === f.way;   // you're on its side
  p.warm = near && !mine && f.idle > STILL && ['share', 'rise', 'honor2'].includes(f.st) ? f.vent : null;
  // The storm stays outside, and so does the band: it's quiet before you're close enough to shoot.
  f.hush = damp(f.hush || 0, f.st === 'warned' ? 0 : clamp((19 - d) / 11, 0, 1), 1.6, dt); run.hush = Math.max(f.hush, 0); run.gaze = f;   // and the camera looks where you should (camera.js)
  switch (f.st) {
    case 'sit': if (d < HEAR && run.sees(b.x, b.y + 1, p.x, p.y + 1)) { to(f, 'look'); run.emit('ktNotice', { f, x: b.x, y: b.y + 1 }); } break;
    case 'look': look = eyes; if (d > 14) to(f, 'sit'); else if (f.trust > 1.2 && d < 8.5) { f.way = -Math.sign(p.x - f.vent) || 1; to(f, 'shift'); run.emit('ktShift', { f, x: b.x, y: b.y }); } break;
    case 'shift': { const gx = f.vent + f.way * SEAT, e = gx - b.x; i.y = 0; b.vx = damp(b.vx, clamp(e * 3, -2.4, 2.4), 9, dt); look = f.way > 0 ? -.3 : Math.PI + .3; if (Math.abs(e) < .12 || f.stT > 3.6) { b.vx = 0; to(f, 'share'); } break; }
    case 'share':
      if (d < 9 && (Math.sin(f.t * .9) > .8 || f.shook && f.calmT > .6 && f.calmT < 2.3)) look = eyes;   // now and then it has a look at you; and always after a shiver, because so do you (view/rig.js)
      if (near) { f.warm += dt; f.alone = 0; } else f.alone += dt; if (Number.isFinite(p.warm)) f.sat = (f.sat || 0) + dt;
      if (near && mine && f.idle > .7 && (f.moves || 0) < OVER) { f.moves = (f.moves || 0) + 1; f.way = -f.way; to(f, 'shift'); run.emit('ktShift', { f, x: b.x, y: b.y }); break; }
      if (f.warm > 2.2 && !run.flags.asked) { run.flags.asked = true; run.emit('truceAsk', { x: f.vent, y: b.y }); run.emit('say', { id: 'chills_3' }); }
      if (S.k < .05 && (f.shook && (f.sat > SIT || f.warm > SIT + 5) && S.soon > 2 && f.calmT > 1.1 || f.alone > 5 && f.warm > 1 || f.alone > 14)) to(f, 'rise');   // or you'd rather stand over there. Fine.
      break;
    case 'warned': i.y = 0; look = eyes; if (armed && at && f.stT > LETGO) f.again = true; if (armed) f.stT = Math.min(f.stT, LETGO + .3); if (f.stT > 2) { f.hurtSum = 0; f.trust = 0; to(f, 'look'); } break;
    case 'rise': i.y = 0; look = eyes; if (f.stT > .7) { to(f, 'honor2'); run.emit('ktHonor', { f, x: b.x, y: b.y + 1.6 }); } break;
    case 'honor2': i.y = 0; look = eyes; if (f.stT > 1.15) { run.flags.truce = 'kept'; p.warm = null; f.mode = 'watch'; f.late = QUIET + .95; leave(run, f); run.emit('truceKept', { x: b.x, y: b.y }); } break;
  }
  // You went by. That's all right too.
  if (Math.abs(p.x - f.vent) > 20 && f.st !== 'warned' && f.t > 4 && (f.seenHim ||= false)) { run.flags.truce = 'kept'; run.hush = 0; p.warm = null; f.dead = f.lost = true; }
  if (d < 12) f.seenHim = true;
  f.look = angTo(f.look, look, 6 * dt); if (f.st === 'reel') return;
  i.aim = dir(f.look); const vx = b.vx, x = b.x; stepPlayer(f.env, i, dt); f.hands = i; if (f.st === 'shift') { b.vx = vx; b.x = x + vx * dt; }   // at its own pace, not at a stop
}
function stung(run, f) {
  f.hp = f.max; if (f.st === 'warned' ? f.again : f.told && f.anew) {
    run.flags.truce = 'broken'; run.hush = 0; run.p.warm = null; f.shy = f.ghost = false; f.mode = 'skirmish'; f.hurtSum = 0; f.g = { st: 'ready', t: .6, n: 0 }; to(f, 'fight'); run.emit('truceBroken', { f, x: f.b.x, y: f.b.y + 1 }); return;
  }
  // Whatever it was, once is once, and there's no second time. But only what you fire after
  // it's up counts, not what was still in the air or burning. It pulls out what's sticking in it, too.
  if (f.st !== 'warned' && !f.told) { run.p.warm = null; f.b.vx = 0; f.again = f.anew = false; f.told = true; to(f, 'warned'); for (const q of mineNails(run, f)) { q.f = null; q.o = null; q.hull = true; q.t = q.life; } run.emit('ktWarned', { f, x: f.b.x, y: f.b.y + 1.2 }); }
}

// One question at a time: not while its last answer is still on the way.
const busy = run => run.bolts.some(q => !q.gone && (q.k === 'kt' && (q.nail !== undefined || q.saw || q.home && q.t < 1.6)));

// Nails keep biting whoever they're in, and wires whoever crosses them. Once
// that has cost it enough it knows both, and keeps knowing: 0 to 1.
const wise = f => clamp(((f.mem.web || 0) - 25) / 75, 0, 1);
const mineNails = (run, f) => run.shots.filter(s => s.k === 'nail' && s.f === f && !s.gone);
// A dash is quick enough to leave them behind, hanging where it stood.
function tear(run, f) {
  const l = mineNails(run, f); if (l.length < 2) return;
  for (const s of l) { s.f = null; s.o = null; s.hull = true; }
  run.emit('spark', { x: f.b.x, y: f.b.y + .9, nx: -Math.sign(f.b.vx) || 0, ny: 0, els: 'A' });
  run.emit('ktTear', { x: f.b.x, y: f.b.y + .9, f, nails: l.map(s => [s.x, s.y]) });
}
function leave(run, f) { giveToken(f); f.beam = null; f.b.on = null; f.b.hurtT = 0; f.ghost = true; f.b.vy = 0; to(f, 'reel'); run.emit('ktReel', { x: f.b.x, y: f.b.y, f }); }
// Beaten for now.
function withdraw(run, f, hurt) { if (hurt) prize(run, f); leave(run, f); }
export function prize(run, f) { f.mem.beaten = (f.mem.beaten || 0) + 1; run.score += 1500 * (1 + run.diagnosis); run.heat = Math.min(3.99, run.heat + .35); run.emit('nemesisHurt', { f, x: f.x, y: f.y }); dropCell(run, f.x, f.y + 1.2, '?'); }

// ------------------------------------------------------------------- moving

// Everything a thumb can do. T seconds, and what's held at time t.
const m = (n, T, f, c = 0) => ({ n, T, f, c });
const MOVES = [
  m('hold', .3, () => ({ x: 0 })), m('duck', .4, () => ({ x: 0, y: -1 }), .3), m('drop', .45, t => ({ x: 0, y: -1, jump: t > .03 && t < .1 }), .2),
  m('rise', .95, t => ({ x: 0, jump: t < .3 || (t > .36 && t < .7) }), .35), m('ladder', .5, () => ({ x: 0, y: 1 }), .1),
  ...[-1, 1].flatMap(x => [
    m('step', .13, () => ({ x }), .05), m('run', .36, () => ({ x })), m('hop', .5, t => ({ x, jump: t < .1 }), .15), m('leap', .7, t => ({ x, jump: t < .34 }), .15),
    m('double', 1, t => ({ x, jump: t < .3 || (t > .37 && t < .72) }), .25), m('dash', .26, t => ({ x, dash: t < .05 }), .5),
    m('updash', .6, t => ({ x, y: t > .16 ? 1 : 0, jump: t < .17, dash: t > .2 && t < .26 }), .6), m('climb', .6, () => ({ x, y: 1 }), .1), m('kick', .5, t => ({ x: t < .03 ? 0 : -x, jump: t < .3 }), .3),
  ]),
];

// Boots from above. The first pair is a surprise. After that it knows them: it's out from
// under if there's time, and if there isn't it takes the boot and throws you off. No harm
// done, but your legs are spent. While it's down, or its gun is cooling, it can do neither.
const BOOTS = 14;   // seconds until it could be surprised again
const helpless = f => f.b.hurtT > 0 || f.vent > 0 || !['fight', 'ram'].includes(f.st);
const knows = f => f.booted !== undefined && f.age - f.booted < BOOTS;
function caught(run, f) {
  const p = run.p, b = f.b; if (f.mode !== 'skirmish') return false;
  const known = knows(f) && !helpless(f); if (!helpless(f)) f.booted = f.age; if (!known) return false;
  const A = f.box, x = A && p.x > A[2] - 6 ? -1 : A && p.x < A[0] + 6 ? 1 : Math.sign(p.x - b.x) || b.aimDir || 1;
  giveToken(f); f.plan = null; f.beam = null; f.g = { st: 'ready', t: .9, n: 0 }; f.grip = { hp: f.hp, x, soft: run.flags.truce === 'kept' };
  p.air = 0; p.airDash = 0; p.on = null; p.st = 'air'; p.stT = 0; p.caught = { x: p.x, y: b.y + 1.8, f }; to(f, 'hold');
  run.emit('ktCatch', { f, x: b.x, y: b.y + b.h, dir: x }); return true;
}
// By one boot, head down, at arm's length. It has a look at you, and then it has had enough.
// Shoot it and it lets go sooner. Since the vent it puts you down instead.
const NOD = .5;
function hold(run, f, dt) {
  if (run.p.st === 'down' || run.p.st === 'recover') run.p.caught = null;   // dead, or on his line: not his any more
  const p = run.p, b = f.b, g = f.grip, x = g.x, T = f.stT, k = Math.min(1, T / .12), c = p.caught; f.look = angTo(f.look, x > 0 ? -.95 : Math.PI + .95, 14 * dt);
  const free = b.hurtT > 0 || g.hp - f.hp > 14, end = g.soft ? .85 : .5;
  if (c && !free && T < end) {
    c.x += (b.x + x * .7 - c.x) * k; c.y = b.y + 1.76 - (g.soft ? .12 * clamp((T - .5) / .3, 0, 1) : 0); p.x = c.x; p.y = c.y - 1.63; p.vx = p.vy = 0; p.grace = Math.max(p.grace, .1); return { x: 0, y: 0, aim: dir(f.look) };
  }
  // Put down, it stands there a moment longer and nods (the drawing does that).
  if (g.done !== undefined && !free) { if (T < g.done + NOD) return { x: 0, y: 0, aim: dir(f.look) }; }
  else if (c && g.soft && !free) { g.done = T; p.caught = null; p.vx = 0; p.vy = 0; p.dir = -x; p.grace = Math.max(p.grace, .5); f.calm = 1; run.emit('ktSetDown', { f, x: c.x, y: c.y }); return { x: 0, y: 0, aim: dir(f.look) }; }
  p.caught = null; to(f, 'fight'); f.actT = 9;
  if (!c) return { x: 0, y: 0, aim: dir(f.look) };
  if (free) { p.vx = x * 7; p.vy = 7; p.spin = .3; p.grace = Math.max(p.grace, .3); run.emit('ktFree', { f, x: c.x, y: c.y }); }
  else { p.vx = x * 15; p.vy = 9; p.hurtT = .16; p.grace = Math.max(p.grace, .3); run.emit('ktThrow', { f, x: c.x, y: c.y, dir: x }); }
  return { x: 0, y: 0, aim: dir(f.look) };
}
function under(run, f) {
  const p = run.p, b = f.b, dx = b.x - p.x; if (!p.dive || p.diveT < lerp(.1, .06, nerve(run)) || !knows(f) || helpless(f) || !b.on || b.dashWait > 0 || Math.abs(dx) > 1.6 || p.y < b.y + b.h) return;
  const A = f.box; let x = Math.sign(dx) || -b.dir || 1; if (A && (x > 0 ? A[2] - b.x : b.x - A[0]) < 4.5) x = -x;
  f.booted = f.age; f.plan = null; f.act = { n: 'dash', T: .26, f: t => ({ x, dash: t < .05 }), c: 0 }; f.actT = 0; f.dodging = true; run.emit('ktDodge', { f });
}

export function drive(run, f, d, dt) {
  const b = f.b, p = run.p, N = nerve(run); role(run, f); under(run, f);
  // Too far to be a fight? Stop sniping and come and get you.
  f.adrift = d > 11.5 ? (f.adrift || 0) + dt : d < 9 ? 0 : f.adrift;
  // Toe to toe, or tucked into a corner where nobody can shoot: a shoulder, with warning.
  f.hug = d < 2.7 ? (f.hug || 0) + dt : Math.max(0, (f.hug || 0) - dt * 2);
  if (f.hug > 1.1 && f.age > (f.ramAt || 0) && f.g.st === 'ready' && b.hurtT <= 0 && b.dashWait <= 0 && p.st !== 'down' && !(p.grace > .3) && !busy(run) && askToken(run, f)) { f.hug = 0; f.ramAt = f.age + 4; f.plan = null; to(f, 'ram'); run.emit('ktRam', { f, x: b.x, y: b.y + 1 }); }
  f.actT += dt; f.still = Math.abs(b.vx) < 1 && b.on ? f.still + dt : 0;
  // Notice, then react. The gap between the two is where you can beat it.
  if (f.calm <= 0 && !f.alarm && danger(run, f)) f.alarm = clamp(lerp(.3, .18, N) + run.rng.range(-.03, .05), .17, .32) + f.ego * .14;
  if (f.alarm) { f.alarm -= dt; if (f.alarm <= 0) { f.alarm = 0; f.calm = .6 - N * .2; if (!run.rng.chance(.12 - N * .06 + f.ego * .35)) { f.wary = .55; f.plan = null; f.actT = 9; run.emit('ktDodge', { f }); } } }
  // Its gun has to cool. That's your turn.
  if (f.vent > 0) { f.vent -= dt; f.plan = null; f.actT = 9; return { x: 0, y: 0 }; }
  const rooted = f.g.st !== 'ready' && G[f.key]?.root && f.g.st !== 'wait';
  if (rooted && !f.wary) { f.plan = null; if (f.actT > f.act.T) return { x: 0, y: 0 }; }
  else if (f.actT >= f.act.T * (f.wary && !f.dodging ? .3 : 1)) ponder(run, f);
  return { x: 0, y: 0, ...(f.actT < f.act.T ? f.act.f(f.actT) : {}) };
}
function ram(run, f) {
  const p = run.p, b = f.b, dx = p.x - b.x, dy = p.y - b.y, T = .42 - nerve(run) * .06;
  if (f.stT < T) { f.look = angTo(f.look, Math.atan2(dy, dx), .12); return { x: 0, y: 0 }; }
  if (b.st === 'dash' && Math.abs(dx) < .95 && Math.abs(dy) < 1.5 && p.st !== 'dash' && run.hurt(1, b.x - Math.sign(b.dx || 1), b.y, 'killer')) f.ramAt = f.age + 8; // once makes the point; the rest is guns
  if (f.stT > T + .34) { giveToken(f); f.actT = 9; to(f, 'fight'); }
  return { x: Math.sign(dx) || b.dir, y: dy > 1.2 ? 1 : 0, dash: f.stT < T + .05 };
}
function danger(run, f) {
  const b = f.b, y = b.y + b.h * .5, e = run.eye();
  for (const s of run.shots) {
    if (s.gone || s.harmless) continue; const v = hypot(s.vx, s.vy); if (v < 3) { if (hypot(s.x - b.x, s.y - y) < 2.4) return true; continue; }
    const rx = b.x - s.x, ry = y - s.y, k = (rx * s.vx + ry * s.vy) / v; if (k > 0 && k / v < .7 && Math.abs(rx * s.vy - ry * s.vx) / v < 1 + s.r) return true;
  }
  const off = Math.abs(angDiff(run.p.aim, Math.atan2(y - e.y, b.x - e.x))), d = hypot(b.x - e.x, y - e.y);
  return d < 20 && off < Math.atan2(.9, d) && (run.gun.firing || run.gun.charge > .2) && run.sees(e.x, e.y, b.x, y);
}

// Run a few imagined futures a step, so the thinking costs about the same every frame.
function ponder(run, f) {
  const P = f.plan ||= { i: 0, list: [], ...outlook(run, f) };
  for (let n = 0; n < 4 && P.i < MOVES.length; n++) { const a = MOVES[P.i++], j = imagine(run, f, a, P); if (j < 90) P.list.push([j, a]); }
  if (P.i < MOVES.length) return;
  const l = P.list.sort((a, b) => a[0] - b[0]); f.plan = null;
  let k = 0; if (run.rng.chance(.17 - nerve(run) * .09 + f.ego * .35)) k = Math.min(l.length - 1, run.rng.int(1, 3)); // a slip
  f.act = l[k]?.[1] || MOVES[0]; f.actT = 0; f.dodging = f.wary > 0;
}
// What it believes about you, a reaction time ago, and what it wants.
function past(run, f) { return f.seen[Math.max(0, f.seen.length - 1 - Math.round(lerp(.27, .17, nerve(run)) * 120))]; }
function outlook(run, f) {
  const s = past(run, f), b = f.b, N = nerve(run), e = { x: s.x, y: s.y + 1.2 }, far = G[f.key]?.want || 7.5;
  const o = { s, px: s.x + clamp(s.vx, -10, 10) * .45, py: s.y, e, want: far, line: f.wary > 0 && s.fire ? s.aim : null, shots: f.wary > 0 ? run.shots.filter(q => !q.gone && !q.harmless && hypot(q.x - b.x, q.y - b.y) < 16).slice(0, 14) : [], goal: null, wise: wise(f), nails: 0, wires: [] };
  if (o.wise > 0) { o.nails = mineNails(run, f).length; o.wires = (run.web?.links || []).filter(l => !l.a.gone && !l.b.gone && l.a.f !== f && l.b.f !== f && run.time - l.born > .25 && hypot(l.a.x - b.x, l.a.y - b.y) < 12); }
  if (f.adrift > 1.2 || Math.abs(s.y - b.y) > 7 || Math.abs(s.x - b.x) > 14 || !run.sees(b.x, b.y + 1, s.x, s.y + 1)) { // lost you: go where you're going
    const r = route(run, b, { x: s.x, y: s.y + .1 }, RIG); if (r && !r.last && r.kind !== 'walk') o.goal = hypot(r.x - b.x, r.y - b.y) > 2.6 ? { x: r.x, y: r.y } : { x: r.tx, y: r.ty }; else o.goal = { x: s.x, y: s.y };
  }
  return o;
}
export const quiet = () => false;
const apart = (x, y, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, u = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return hypot(x - a.x - dx * u, y - a.y - dy * u); };
function imagine(run, f, a, P) {
  const b = f.b, q = { ...b, held: { ...b.held }, safe: { ...b.safe } }, env = Object.create(run, { p: { value: q }, hurt: { value: quiet }, emit: { value: quiet }, god: { value: false } }), H = Math.max(.72, a.T + .12), h = 1 / 60;
  if (a.n === 'climb' && b.st !== 'cling' && !run.T.ray(b.x, b.y + .9, b.x + a.f(0).x * 5, b.y + .9)) return 99;
  if (a.n === 'kick' && b.st !== 'cling') return 99; if (a.n === 'ladder' && b.st !== 'rungs' && !run.T.rungAt(b.x, b.y + 1)) return 99;
  let J = a.c + run.rng.range(0, .5), air = 0, fled = false;
  for (let t = 0, n = 0; t < H; t += h, n++) {
    const i = t < a.T ? a.f(t) : { x: 0 }; stepPlayer(env, { x: 0, y: 0, ...i }, h); q.grace = 0;
    if (q.st === 'recover') return 98;
    if (n % 3) continue;
    const y = q.y + q.h * .5; if (!q.on) air++;
    if (q.st === 'dash') { fled = true; continue; }
    for (const l of P.wires) if (apart(q.x, y, l.a, l.b) < 1) J += .3 * P.wise;
    for (const s of P.shots) { const e = hypot(s.x + s.vx * t - q.x, s.y + s.vy * t - y); if (e < 1.15) J += (1.3 - e) * 1.5; }
    if (P.line !== null) { const dx = q.x - P.e.x, dy = y - P.e.y, c = Math.cos(P.line), s = Math.sin(P.line); if (dx * c + dy * s > 0) { const o = Math.abs(dy * c - dx * s); if (o < 1.1) J += (1.25 - o) * .42; } }
  }
  if (P.nails > 1 && !fled) J += P.wise * Math.min(5, P.nails) * .3;
  const T = run.T, dx = q.x - P.px, dy = q.y - P.py, d = hypot(dx, dy), B = f.box;
  J += air * .036;
  if (!q.on && q.st === 'air') { const g = T.ground(q.x, q.y + .1); if (!g || g.y < Math.min(P.py, b.y) - 9) return 60 + J; J += .3; }
  if (B && (q.x < B[0] + 1 || q.x > B[2] - 1)) J += 3; if (q.x < 1.5 || q.x > run.path.length - 1.5) J += 5;
  if (P.goal) return J + hypot(q.x - P.goal.x, (q.y - P.goal.y) * 1.2) * .6;
  J += (d > P.want ? (d - P.want) * .4 : (P.want - d) * .26) + (d < 3.2 ? (3.2 - d) * 1.2 : 0) - clamp(dy, -4, 3) * .2 + Math.max(0, dy - 4.5) * .8 + Math.max(0, Math.abs(dx) - 11) * .6; // a duel is held in sight
  if (!run.sees(q.x, q.y + 1.1, P.px, P.py + 1)) J += 1.8;
  if (Math.abs(q.vx) < 1 && q.on) J += .15 + Math.min(1.2, Math.max(0, f.still)) * .9; // nobody good stands still
  return J;
}

// ------------------------------------------------------------------ shooting

export const muzzle = f => { const e = eye(f.b), c = Math.cos(f.look), s = Math.sin(f.look); return { x: e.x + c * 1.25, y: e.y + s * 1.25, ex: e.x, ey: e.y }; };
function shoot(run, f, a, v, o = {}) { const q = muzzle(f); return bolt(run, 'kt', q.x, q.y, Math.cos(a) * v, Math.sin(a) * v, { r: .17, life: 1.4, el: f.key, sh: 'rivet', ...o }); }
// Enemy copies of your guns: slower, so you can read them, and telegraphed.
// tell, shots n, gap between, aim v, want = range it likes, root = stands still.
const MARK = .85;
export const G = {
  R: { tell: .38, n: 5, gap: .1, v: 24, fire: (r, f, a) => shoot(r, f, a + r.rng.range(-.03, .03), 24) },
  A: { tell: .42, n: 2, gap: .24, v: 34, fire: (r, f, a) => shoot(r, f, a, 34, { r: .2, sh: 'bolt' }) },
  S: { tell: .42, n: 3, gap: .12, v: 13, fire: (r, f, a, i) => shoot(r, f, a + (i - 1) * .4, 12.5, { home: 1.5, life: 1.8, sh: 'dart' }) },
  B: { tell: .4, n: 10, gap: .055, v: 13, want: 5, track: 1.2, fire: (r, f, a) => shoot(r, f, a + r.rng.range(-.13, .13), 13, { r: .3, life: .45, sh: 'flame' }) },
  RR: { tell: .62, n: 13, gap: .075, v: 21, want: 9, track: .6, fire: (r, f, a) => shoot(r, f, a + r.rng.range(-.06, .06), 21, { skips: 1 }) },
  RA: { tell: .48, n: 5, gap: .07, v: 14, fire: (r, f, a, i) => { const p = r.landing(.5), q = muzzle(f), t = .52, x = p.x + (i - 2) * 2.2; shoot(r, f, a, 0, { vx: clamp((x - q.x) / t, -24, 24), vy: clamp((p.y - q.y) / t + 11 * t, -8, 20), grav: 22, nail: f.volley, wait: f.mode === 'duel' ? .55 : .75, harmless: true, life: 3, r: .16, sh: 'nail' }); } },
  RS: { tell: .52, n: 2, gap: .34, v: 13, fire: (r, f, a, i) => shoot(r, f, a - (i ? .25 : 0), 15, { saw: true, grav: 34, r: .34, life: 3.2, sh: 'saw', skips: 3 }) },
  RB: { tell: .46, n: 1, gap: .1, v: 20, want: 5, fire: (r, f, a) => { for (let i = 0; i < 7; i++) shoot(r, f, a + (i - 3) * .1, 20 - Math.abs(i - 3), { life: .5, sh: 'flak' }); f.b.vx -= Math.cos(a) * 11; f.b.vy = Math.max(f.b.vy, 8 - Math.sin(a) * 9); f.b.on = null; } },
  AA: { tell: .95, n: 1, gap: .1, v: 200, want: 11, root: true, hold: .3, fire: rail },
  // Three marks round where you'll be. They fill, and then one bolt runs through all three.
  AS: { tell: .45, n: 3, gap: .1, v: 200, want: 10, marks: true, fire: (r, f, a, i) => { const q = r.landing(.5), m = muzzle(f), T = MARK - i * .1; if (!i) f.road = [{ x: m.x, y: m.y }]; const b = shoot(r, f, a, 0, { still: true, through: true, harmless: true, stay: true, life: T + .3, r: .3, sh: 'mark', mark: true, T, last: i === 2, road: f.road }); b.x = q.x + (i - 1) * 3.1; b.y = q.y + .9; f.road.push({ x: b.x, y: b.y, n: 2 }); r.emit('ktMark', { f, x: b.x, y: b.y, i }); } },
  AB: { tell: .85, n: 1, gap: .95, v: 200, want: 8, root: true, hold: .2, lance: true, fire() {} },
  SS: { tell: .55, n: 8, gap: .06, v: 11, want: 9, fire: (r, f, a, i) => shoot(r, f, a + (i - 3.5) * .36, 9, { home: 2.3, rush: 10, life: 2.5, soft: true, sh: 'missile' }) },
  SB: { tell: .5, n: 5, gap: .09, v: 10, fire: (r, f, a, i) => shoot(r, f, a + (i - 2) * .3, 9.5, { home: 1.1, grav: 6, life: 2.3, burn: true, r: .2, sh: 'ember' }) },
  BB: { tell: .55, n: 15, gap: .055, v: 15, want: 4.6, track: 1.3, fire: (r, f, a) => shoot(r, f, a + r.rng.range(-.1, .1), 16, { r: .4, life: .46, sh: 'flame', push: 5 }) },
};
export const TELLS = Object.fromEntries(Object.entries(G).filter(q => q[1]).map(([k, q]) => [k, q.tell]));

function aimAt(run, f, rate, dt, t = .1) {
  const s = past(run, f), e = eye(f.b), g = G[f.key], d = hypot(s.x - e.x, s.y + .9 - e.y), k = Math.min(1.1, d / g.v + t + .1);
  let x = s.x + clamp(s.vx, -11, 11) * k * .85, y = s.y;
  if (!s.on) { const L = run.landing(k + .15); x = L.x; y = L.y; f.punish = L.t; } else f.punish = 0;
  f.look = angTo(f.look, Math.atan2(y + .85 - e.y, x - e.x) + f.miss, rate * dt);
}
function gun(run, f, d, dt) {
  const g = f.g, K = G[f.key], p = run.p, b = f.b, N = nerve(run), fast = 1 - N * .16; g.t += g.st === 'ready' ? -dt : dt;
  if (g.st === 'ready') {
    aimAt(run, f, 7, dt); const s = past(run, f);
    if (g.t > 0 || b.hurtT > 0 || p.st === 'down' || p.st === 'recover' || p.grace > .7 || s.st === 'dash') return;
    if (d > 17 || !run.sees(b.x, b.y + 1.2, p.x, p.y + 1) || !askToken(run, f)) { g.t = .12; return; }
    f.miss = (run.rng.next() + run.rng.next() - 1) * (.21 - N * .07) ; f.volley = (f.volley || 0) + 1; g.dash = 0; f.mem.asked++; if (f.squad.job === 'pin') mind(run).pinT = run.time;
    // It has noticed how you dash. So sometimes it gives you one to dash from, and
    // keeps the rest for where the dash ends.
    g.bait = run.rng.chance(clamp((f.mem.dodges / Math.max(4, f.mem.asked)) * .7 + .06 + N * .1, 0, .6)); g.st = 'tell'; g.T = K.tell * fast; g.N = K.n; g.t = 0; g.n = 0; run.emit('ktTell', { f, key: f.key, T: K.tell * fast });
    return;
  }
  if (p.st === 'dash' && !g.dash) { g.dash = 1; f.mem.dodges++; }
  if (g.st === 'tell') {
    const T = g.T, hold = K.hold || .1; g.k = clamp(g.t / T, 0, 1); g.lock = g.t > T - hold;
    if (!g.lock) aimAt(run, f, 9, dt, Math.max(.06, T - g.t));
    if (g.t >= T) {
      if (g.bait) { g.st = 'wait'; g.t = 0; g.dash = p.st === 'dash' ? 1 : 0; g.lock = false; run.emit('ktFeint', { f }); if (K.n > 1 && !K.lance) { K.fire(run, f, f.look, 0); const q = muzzle(f); run.emit('ktFire', { f, key: f.key, x: q.x, y: q.y, a: f.look }); } }
      else begin(run, f);
    }
  } else if (g.st === 'wait') { // gun up, not firing: go on, dash
    aimAt(run, f, 12, dt, .05); g.k = .5 + .5 * Math.sin(g.t * 30) * .3;
    if (g.dash && p.st !== 'dash' && g.t > .1) { f.miss *= .3; run.emit('ktPunish', { f }); begin(run, f); }
    else if (g.t > .5) begin(run, f);
  } else if (g.st === 'fire') {
    if (K.track) aimAt(run, f, K.track, dt, .05);
    if (K.lance) return lance(run, f, g, dt);
    while (g.n < g.N && g.t >= g.n * K.gap) { K.fire(run, f, f.look, g.n++); if (g.st !== 'fire') return; b.recoil = Math.min(1, b.recoil + .5); const q = muzzle(f); run.emit('ktFire', { f, key: f.key, x: q.x, y: q.y, a: f.look }); }
    if (g.n >= g.N && g.t > g.N * K.gap + .12) rest(run, f);
  }
}
const sweep = (run, f) => Math.sign(angDiff(f.look, Math.atan2(run.p.y + 1 - f.b.y - 1.2, run.p.x + run.p.vx * .5 - f.b.x)));   // the way the beam will swing
function begin(run, f) { const g = f.g, w = sweep(run, f) || run.rng.sign(); g.st = 'fire'; g.t = 0; g.n = 0; g.lock = false; g.a0 = f.look - w * .5; g.a1 = f.look + w * .45; }
function rest(run, f) { giveToken(f); f.beam = null; f.g = { st: 'ready', t: run.rng.range(1.2, 2.2) * (1 - nerve(run) * .28) * 1.15, n: 0 }; }

export function reachTo(run, x, y, a, len) {
  let ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
  const b = run.path.bendBetween(x, ex); if (b) { ey = y + (ey - y) * (b.x - x) / (ex - x); ex = b.x; }
  const w = run.T.ray(x, y, ex, ey); return w ? { x: w.x, y: w.y, wall: true } : { x: ex, y: ey };
}
export function burnLine(run, x0, y0, x1, y1, r, why) {
  const p = run.p, ex = x1 - x0, ey = y1 - y0, k = clamp(((p.x - x0) * ex + (p.y + p.h * .5 - y0) * ey) / (ex * ex + ey * ey || 1), 0, 1), x = x0 + ex * k, y = y0 + ey * k;
  return Math.abs(x - p.x) < p.hw + r && Math.abs(y - p.y - p.h * .5) < p.h * .46 + r && run.hurt(1, x0, y0, why);
}
function rail(run, f, a) { const q = muzzle(f), e = reachTo(run, q.x, q.y, a, 30); burnLine(run, q.x, q.y, e.x, e.y, .12, 'rail'); run.emit('ktRail', { x0: q.x, y0: q.y, x1: e.x, y1: e.y, a }); f.b.vx -= Math.cos(a) * 6; }
function lance(run, f, g) {
  const T = .95, k = clamp(g.t / T, 0, 1); f.look = g.a0 + (g.a1 - g.a0) * k * k * (3 - 2 * k); const q = muzzle(f), e = reachTo(run, q.x, q.y, f.look, 17);
  f.beam = { x0: q.x, y0: q.y, x1: e.x, y1: e.y, wall: e.wall, k }; if (!g.n) { g.n = 1; run.emit('ktFire', { f, key: f.key, x: q.x, y: q.y, a: f.look }); }
  if (g.t > .05) burnLine(run, q.x, q.y, e.x, e.y, .1, 'lance');
  if (k >= 1) rest(run, f);
}

// How a shot turns after you and falls. One place, because the line he draws beforehand flies by it too.
function bend(b, p, dt) {
  if (b.home && b.t > .12) { const v = hypot(b.vx, b.vy) + (b.rush || 0) * dt, a = angTo(Math.atan2(b.vy, b.vx), Math.atan2(p.y + .9 - b.y, p.x - b.x), b.home * dt); b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; }
  if (b.grav) b.vy = Math.max(b.vy - b.grav * dt, -26);
}
// What he's about to fire, for the guns that don't shoot straight: the gun itself fires, into a run that isn't
// there, and those shots fly `sec` ahead as if you stayed where you are. ways[i] is one shot: x, y, x, y ...
// It changes nothing in the game and draws no dice. How many there are, or 0: this one shoots straight.
const BENT = new Set(['S', 'SS', 'SB', 'RA', 'RS', 'AS', 'AB']), EVEN = { range: (a, b) => (a + b) / 2, next: () => .5, sign: () => 1, chance: () => false }, OWN = v => ({ value: v, writable: true });
export function foresee(run, f, ways, sec = .75) {
  if (!BENT.has(f.key)) return 0; const K = G[f.key], T = run.T, q = muzzle(f), way = i => { const w = ways[i] ||= []; w.length = 0; w.push(q.x, q.y); return w; };
  if (K.lance) { if (f.mode === 'duel' && f.phase < 3) return 0; const s = sweep(run, f) || 1, A = f.st === 'there' ? [.4, .4] : [.5, .45];   // while he copies you, his beam stays on your line
    for (const [i, a] of [f.look - s * A[0], f.look + s * A[1]].entries()) { const e = reachTo(run, q.x, q.y, a, 17); way(i).push(e.x, e.y); } return 2; }
  const shot = [], r = Object.create(run, { bolts: OWN(shot), emit: OWN(() => {}), rng: OWN(EVEN) }), him = Object.create(f, { b: OWN(Object.create(f.b)), road: OWN(null) }); for (let i = 0; i < (f.g.N || K.n); i++) K.fire(r, him, f.look, i);
  if (K.marks) { const w = way(0); for (const b of shot) w.push(b.x, b.y); return 1; }
  const dt = 1 / 60, n = Math.round(sec / dt);
  for (const [i, b] of shot.entries()) {
    const w = way(i); for (let k = 1; k <= n; k++) {
      const x = b.x, y = b.y; b.t += dt; bend(b, run.p, dt); b.x += b.vx * dt; b.y += b.vy * dt; const g = b.grav && b.vy < 0 && T.ground(x, y, .05), hit = g && b.y <= g.y ? { x: b.x, y: g.y } : T.ray(x, y, b.x, b.y);
      if (hit) { w.push(hit.x, hit.y); break; } if (k % 5 === 0) w.push(b.x, b.y);
    }
  }
  return shot.length;
}
const shots = {
  step(run, b, dt) {
    const p = run.p;
    if (b.mark) { if (b.t >= b.T && !b.hit) { b.hit = true; if (hypot(p.x - b.x, p.y + .9 - b.y) < 1.35) run.hurt(1, b.x, b.y, 'kt'); if (b.last) run.emit('ktClap', { x: b.x, y: b.y, road: b.road }); } return; }
    if (b.held > 0) { b.held -= dt; b.vx = b.vy = 0; if (b.held <= 0) { const a = Math.atan2(p.y + .9 - b.y, p.x - b.x); b.vx = Math.cos(a) * 16; b.vy = Math.sin(a) * 16; b.grav = 0; b.roll = false; b.life = Math.min(b.life, b.t + 1.1); run.emit('spark', { x: b.x, y: b.y, nx: 0, ny: 1, els: 'R' }); } return; }
    if (b.roll && !b.leapt && !run.T.ground(b.x + Math.sign(b.vx) * .6, b.y, .4)) { b.leapt = true; b.held = .35; b.vx = b.vy = 0; return; }   // at the edge it stops, glows, and jumps at you
    if (b.stuck) { // nails: a beat after they bite, arcs run from each to the next
      if (b.t > b.wait && b.t < b.wait + .5) { const n = run.bolts.find(q => q !== b && q.stuck && q.nail === b.nail && q.x > b.x && hypot(q.x - b.x, q.y - b.y) < 7 && !run.bolts.some(z => z.stuck && z.nail === b.nail && z.x > b.x && z.x < q.x)); b.arc = n || null; if (n) burnLine(run, b.x, b.y + .3, n.x, n.y + .3, .1, 'nail'); }
      else b.arc = null; if (b.t > b.wait + .6) { b.gone = true; } return;
    }
    bend(b, p, dt);
    if (b.push && hypot(b.x - p.x, b.y - p.y - .9) < 1 && p.st !== 'dash') p.vx += Math.sign(b.vx) * b.push * dt * 9;
    if (b.soft) for (const s of run.shots) if (!s.gone && !s.harmless && hypot(s.x - b.x, s.y - b.y) < b.r + s.r + .35) { b.gone = true; if (!(s.pierce > 0)) s.gone = true; run.emit('orbPop', { x: b.x, y: b.y }); return false; }
    if (b.grav && b.vy < 0) { // decks stop anything that falls
      const g = run.T.ground(b.x, b.y, .05), y = b.y + b.vy * dt - (b.saw ? b.r : 0);
      if (g && y <= g.y) { if (b.saw) { b.y = g.y + b.r; b.vy = 0; b.vx = (Math.sign(b.vx) || Math.sign(p.x - b.x)) * 11.5; b.roll = true; if (run.frame % 6 === 0) run.emit('spark', { x: b.x, y: g.y + .05, nx: -Math.sign(b.vx), ny: .6, els: 'R' }); } else return shots.wall(run, b, { x: b.x, y: g.y, nx: 0, ny: 1 }), false; }
    }
  },
  wall(run, b, w) {
    if (b.nail !== undefined) { b.x = w.x + w.nx * .05; b.y = w.y + w.ny * .05; b.stuck = b.still = b.through = true; b.harmless = true; b.na = Math.atan2(w.ny, w.nx); b.vx = b.vy = 0; b.t = 0; b.life = 9; run.emit('spark', { x: w.x, y: w.y, nx: w.nx, ny: w.ny, els: 'A' }); return; }
    if (b.skips > 0) { b.skips--; if (w.nx) b.vx *= -1; else b.vy = -b.vy * (b.saw ? .3 : 1); b.x = w.x + w.nx * (b.saw ? b.r + .03 : .06); b.y = w.y + w.ny * .06; run.emit('spark', { x: w.x, y: w.y, nx: w.nx, ny: w.ny, els: 'R' }); return; }
    b.gone = true; if (b.sh !== 'flame') run.emit('fizz', { x: w.x, y: w.y, b });
    if (b.burn && w.ny > 0) bolt(run, 'kfire', w.x, w.y + .35, 0, 0, { still: true, through: true, stay: true, r: .42, life: 1.5 });
  },
};
