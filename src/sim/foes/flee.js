import { clamp, damp, lerp } from '../../core/math.js';
import { move } from '../body.js';
import { replay, afar } from './killer.tries.js';

// Who else is running down his back (SHOCK). Nobody in here fights. An act takes the place of
// a creature's own mind (f.flees, see stepFoes): it moves f, and picks from the states its body
// already knows how to draw. Two fields say more: f.gaze { x, y } what it looks at instead of
// RIG, f.up how far its body is turned. None of them blocks the way, and none can hurt. They
// run a good two metres behind his line, so he and his shots pass in front of them (ghost), and
// the gun isn't drawn to them (shy: a truce).
const G = 60, FALL = 1.05;
const put = (f, st) => { if (f.st !== st) { f.st = st; f.stT = 0; } };
const adrift = run => { const L = run.level, s = L.due == null ? -1 : run.time - L.due; return s >= 0 && s < FALL; };   // a leg has just broken: nothing weighs anything
const gone = f => { f.dead = f.lost = true; }, wake = run => run.level.wake ?? -1e9;   // wake: how far it has come apart behind him
export function cast(run, k, x, y, act, o = {}, as) {   // as: what the creature itself wants to know when it's made
  const f = run.addFoe(k, x, y, as); if (!f) return null;
  return Object.assign(f, { flees: act, ghost: true, shy: true, touch: 0, token: 0, up: 0, keep: true, resist: null, guard: undefined, stun: 0, cue: '', cueT: 0, st: '' }, o);
}
const cue = (f, c) => { f.cue = c; f.cueT = 0; };
const look = (f, x, y) => { const g = f.spot ||= { x: 0, y: 0 }; g.x = x; g.y = y; return g; };   // where it's looking

// ---- the bulwark -------------------------------------------------------------
// He has lost his shield and found a spire. It was the most solid thing in sight. He holds on
// to it with everything he has while it topples, and then he hangs under the bridge, still
// holding on, with RIG's boots going by overhead.
export function hug(run, f, dt) {
  const s = f.spire, a = s.a ?? Math.PI / 2, c = Math.cos(a), q = Math.sin(a); f.cueT += dt; f.shield = 0; f.on = null; f.vx = f.vy = 0; f.dir = -1;
  if (s.st === 'off') { const u = run.time - s.off; f.x -= 2 * dt; f.y -= 30 * u * dt; f.up -= .4 * dt; if (u > 2.4) gone(f); return; }   // it goes, and he goes with it
  const out = f.wide + (f.slip || 0); f.x = s.x + c * f.r + q * out; f.y = s.y + q * f.r - c * out; f.up = a - Math.PI / 2;
  put(f, s.st === 'lies' ? 'dangle' : 'hug'); f.fright = damp(f.fright || 0, s.st === 'down' ? 1 : s.st === 'lies' ? .35 : clamp(1.3 - (s.x - run.p.x) / 26, 0, .5), 6, dt);
  if (s.st === 'lies') f.slip = damp(f.slip || 0, .28, 1.6, dt);   // his grip isn't what it was
}

// ---- the bad copy ------------------------------------------------------------
// "I kept the others." One of Killer T's tries, both arms on the same side. It does what RIG did,
// exactly, half a second later. At the first gap that has to be flown he leaps as everything drops. It leaps too, only it doesn't come
// down: it sails over him, very sure of itself, looks round at him once, and there's his foot, the first one that comes up behind the
// ledge. It smacks flat into the ankle and goes down with it. What stays is its print, both arms on one side: one sees it again next time.
const LATE = .6, SAIL = .8;
export function late(run, f, dt) {
  const p = run.p, b = f.b, L = run.level, F = L.foot; f.cueT += dt; if (f.cue === 'sail' || f.cue === 'flat') { sail(run, f, F, dt); return; }
  if (F && f.cue === 'on' && run.time - F.t0 > .5) { cue(f, 'sail'); f.x0 = b.x; f.y0 = b.y; f.deep = 0; sail(run, f, F, dt); return; }
  const heard = replay(run, f, LATE); if (!f.cue) { f.deep = 1; if (heard && L.falls > 0 && L.due === null) cue(f, 'on'); return; }   // the first drop is his alone
  f.deep = Math.max(0, f.deep - dt / .4);
  // It doesn't stay in his back, or he turns round to fight: it runs past him and does everything he does a few metres ahead, half a second late.
  { const R = run.level.road, gap = L.legs[1], h = x => { const o = R.find(o => x >= o.x0 && x <= o.x1); return o ? run.T.height(o, x) : null; }; f.wx = Math.max(f.wx ?? p.x - 3.5, damp(f.wx ?? p.x - 3.5, p.x + 5, 3.2, dt)); const y0 = h(b.x), x = Math.min(f.wx, gap.edge - .5), y1 = h(x);   // never backwards: when the hound carries RIG, it stays on its own way
     if (y1 !== null) { b.y = y1 + (y0 === null ? 0 : Math.max(0, b.y - y0)); b.x = x; f.x = x; f.y = b.y; } }
}
function sail(run, f, F, dt) {
  const p = run.p, t = run.time - F.t0, A = F.at(t), K = F.K, x1 = A.x, y1 = A.y, a1 = A.a, z1 = K.d + 5 * K.k + .4; if (F.n !== 1 || t > 5.8) { gone(f); return; }
  if (f.cue === 'flat') { afar(f, x1 - .3, y1 - 2.6, z1, { size: 1.8, spin: -a1 - .42, look: .2 }, dt); return; }
  const u = Math.min(1, f.cueT / SAIL), x = lerp(f.x0, x1, u), y = lerp(f.y0, y1 - 2.6, u) + 16 * u * (1 - u), back = u > .3 && u < .66;
  afar(f, x, y, z1 * u ** 1.7, { vx: 15, vy: 6 - 12 * u, size: 1 + .8 * u, look: back ? Math.atan2(p.y - y, p.x - x) : .15, spin: 0 }, dt);
  if (u >= 1) { cue(f, 'flat'); run.flags.shockPrint = true; run.emit('ktFlat', { x: x1, y: y1, z: z1, f }); }
}

// ---- the hound ---------------------------------------------------------------
// It has stopped at the edge. It looks at RIG, it looks at the gap, it looks at RIG. He jumps
// as if it were nothing. So it tries too, a little late, and lands the way it lands. And since
// he seems to know where he's going, it goes after him.
// Boots go past it and so do shots, but it ducks from them and looks round at him. Nobody can
// kill it. run.flags.hound is 'alive' once it has jumped after him at the end: then it's there in
// the morning.
function body(x0, y0, x1, y1, r) {
  if (x0 === x1 && r === .4) return null;   // his heels (player.js, stomp)
  const f = this, t = clamp(((f.x - x0) * (x1 - x0) + (f.y + .9 - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2 || 1), 0, 1), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
  return Math.abs(x - f.x) < 1.9 + r && Math.abs(y - f.y - .9) < .8 + r ? { x, y } : null;
}
export function hound(run, x, y, o) {
  return cast(run, 'hound', x, y, brink, { edge: 0, back: 8, hw: .8, big: 1.7, d: -1.9, friend: true, shape: body, ...o });   // friend: on his side, and drawn that way (view/foes/hound.js)
}
// He's been caught, or hangs on a wall, or has fallen. Out of the dust it comes, takes him by the scarf, carries him over to the next roof
// and puts him on his feet: nobody who has been fetched like that shoots at it again. Before the first gap it can't fly it runs on ahead
// (home) and stands there, and that one it doesn't dare.
export function fetch(run, edge, y) {
  const p = run.p; let f = run.foes.find(q => q.friend && !q.dead); const fresh = !f; if (!f && p.x < edge - 6) f = hound(run, p.x - 11, p.y + 3, { edge }); if (!f || ['board', 'ride', 'last', 'after'].includes(f.cue)) return;
  f.then = p.x < f.edge - 6 ? 'home' : 'heel'; const near = !fresh && Math.abs(f.x - p.x) < 16 && f.cue !== 'lost'; f.cx = near ? f.x : p.x - 10; f.cy = near ? f.y : p.y - 5; f.d = near ? f.d : -5;   // up out of the hole behind him, through the dust
  f.fly = true; f.goal = null; cue(f, 'carry'); run.emit('fetch', { x: p.x, y: p.y + 1.4, f, from: near ? null : { x: f.cx, y: f.cy } });
}
function carry(run, f, dt) {
  const p = run.p, L = run.level, u = Math.min(1, f.cueT / .24), was = f.x, wy = f.y; f.on = null; f.row = false; f.gaze = null; f.glad = true; f.dir = 1; put(f, 'vault');
  f.x = lerp(f.cx, p.x - 2.6, u); f.y = lerp(f.cy, p.y - .3 + clamp(-p.vy * .035, 0, .7), u) + 3 * u * (1 - u);   // his pack between its teeth
  f.vx = clamp((f.x - was) / dt, -30, 30); f.vy = clamp((f.y - wy) / dt, -26, 26); f.d = damp(f.d, -.4, 14, dt);
  if (!L.fling && p.st !== 'recover' || f.cueT > 2.5) { cue(f, f.then); f.vx = 17; f.vy = 10; f.rise = 0; run.emit('hop', { x: f.x, y: f.y, f }); }
}
// One of his shots goes by it. They don't touch it, but it doesn't know that: it ducks, and looks round at him, hurt.
const grazed = (run, f) => run.shots.some(s => !s.gone && Math.abs(s.x - f.x) < 1.6 && Math.abs(s.y - f.y - .9) < 1.1);
const LOOKS = [-1, .5, 1, .46, -1, .42, 1, .38];   // which way, how long
export function brink(run, f, dt) {
  const p = run.p; f.cueT += dt; f.ouch = Math.max(0, (f.ouch || 0) - dt); f.wary = Math.max(0, (f.wary || 0) - dt);
  if (!f.wary && f.x > p.x && grazed(run, f)) { f.wary = 6; f.ouch = .7; f.heard = (f.heard || 0) + 1; if (f.heard < 4) run.emit('yelp', { x: f.x, y: f.y + .6, f }); }   // after the third time it only ducks
  const S = run.level.slab; if (S?.st === 'go' && S.t > .5 && (f.cue === 'heel' || f.cue === 'lost')) { if (f.cue === 'lost' || Math.abs(f.x - S.x) > 30) { f.x = S.x - S.w / 2 - 9; f.y = p.y - 7; } cue(f, 'board'); f.x0 = f.x - S.x; f.y0 = f.y; f.goal = null; f.fly = true; }
  if (f.cue === 'board' || f.cue === 'ride') { ride(run, f, S, dt); return; }
  if (f.cue === 'carry') { carry(run, f, dt); return; }
  if (f.cue === 'home') { f.d = damp(f.d, -3, 6, dt); f.fly = true; f.glad = true; pass(run, f, clamp((f.edge - 2.1 - f.x) * 3, 0, 24), dt); put(f, f.on ? 'go' : 'vault'); if (f.x > f.edge - 2.4) { f.on = null; f.vx = f.vy = 0; f.fly = false; cue(f, ''); } return; }
  // Fallen after all, or RIG starts from a checkpoint? Then it has run on, out of the picture: there it stands on the road ahead of him, and looks round.
  if (f.cue === 'lost' && !run.level.off) { f.on = null; f.vx = f.vy = 0; f.x = p.x - 40; f.y = p.y - 60; const h = (run.level.hush || []).find(q => p.x > q[0] - 1 && p.x < q[1]), x = Math.max(p.x + 34, h ? h[1] + 2 : 0), o = f.cueT > f.away && run.level.road?.find(o => o.live && !o.torn && o.x1 > x + 2 && o.x0 < p.x + FAR);
    if (o) { f.x = Math.max(o.x0 + 1.2, Math.min(x, o.x1 - 1)); f.y = run.T.height(o, f.x); f.on = o; f.goal = null; f.dir = -1; cue(f, 'heel'); } return; }
  if (f.cue === 'heel' && !run.won && (!f.on && f.y < track(run, f).y - 10 || f.x < wake(run) - 9 || f.x < p.x - 30)) { cue(f, 'lost'); f.away = 1.1; return; }
  if (!f.cue) { f.vx = 0; f.dir = 1; f.gaze = look(f, f.x + 3, f.y - 3); put(f, 'stalk'); drop(run, f, dt); if (f.edge - p.x < 27) cue(f, 'torn'); return; }
  if (f.cue === 'torn') {
    f.vx = 0; drop(run, f, dt); let t = f.cueT, i = 0; while (i < LOOKS.length - 2 && t > LOOKS[i + 1]) { t -= LOOKS[i + 1]; i += 2; }
    const him = LOOKS[i] < 0 && p.x < f.x - .5; f.glad = him; f.dir = him ? -1 : 1; f.gaze = him ? null : p.x > f.x ? null : look(f, f.x + 3.4, f.y - 4); put(f, him ? '' : 'stalk');
    if (p.x > f.edge + 1 && p.st !== 'recover') cue(f, 'nerve'); return;
  }
  if (f.cue === 'nerve') { f.dir = 1; f.gaze = null; f.vx = 0; drop(run, f, dt); put(f, 'gather'); if (f.cueT > .34 || !f.on) { spring(run, f, .5); cue(f, 'leap'); } return; }
  if (f.cue === 'leap') {   // and down it comes, on its back
    fly(run, f, dt); if (f.on) { cue(f, 'heap'); f.open = .75; f.stT = 0; f.st = 'skid'; f.vx = 11; run.emit('thud', { x: f.x, y: f.y, f, v: 1.4 }); run.emit('yelp', { x: f.x, y: f.y + .6, f }); } return;
  }
  if (f.cue === 'heap') { f.vx = damp(f.vx, 5, 2.2, dt); drop(run, f, dt); f.st = 'skid'; if (f.stT > f.open) { cue(f, 'heel'); put(f, 'go'); } return; }
  // The end of the tail. This time it's there before him, and leaves him the edge. It looks at the
  // gap, it looks at him. He jumps, and time runs slow. Well then.
  const L = run.level, e = L.tip.x - 5.4; if (f.cue === 'heel' && L.tip.x - f.x < 15 && (f.on || !adrift(run))) { cue(f, 'verge'); f.stay = 0; }
  if (L.off && f.cue !== 'last' && f.cue !== 'after') { if (f.cue === 'lost') { f.x = p.x - 11; f.vx = 17; } f.stay = f.cue === 'verge' ? .1 : 0; cue(f, 'last'); run.flags.hound = 'alive'; }   // wherever it is by now: it goes after him, and it's there in the morning
  if (f.cue === 'verge' || f.cue === 'last' || f.cue === 'after') f.d = damp(f.d, Math.abs(p.x - f.x) < 5 ? -4 : -1.8, 7, dt);   // out of the dust: this has to be seen. But he runs past in front
 
  if (f.cue === 'verge' || f.cue === 'last') {
    // Wherever he stops, it sits half a length away, on the side with more room: out at the edge if he hangs back, behind him if he's there himself.
    const at0 = p.x - L.tip.x; if (at0 > -4.3) f.behind = true; else if (at0 < -5) f.behind = false; const room = f.cue !== 'verge' ? Math.max(f.x, e) : f.behind ? L.tip.x + clamp(at0 - 4.8, -7.6, -5.4) : L.tip.x + clamp(at0 + 4.8, -5.4, -1.9);
    f.row = false; f.goal = null; f.vx = f.x < room - .05 ? Math.min(22, 4 + (room - f.x) * 14) : f.x > room + .05 && f.on ? -9 : 0; f.x = f.vx < 0 ? Math.max(room, f.x + f.vx * dt) : Math.min(room > f.x ? room : f.x, f.x + f.vx * dt); const q = track(run, f); if (f.y > q.y + .15) { if (f.cue === 'last' && f.cueT > .55) { f.on = null; cue(f, 'after'); return; } f.on = null; f.vy = Math.max(f.vy - G * dt, -34); f.y = Math.max(q.y, f.y + f.vy * dt); put(f, 'vault'); return; } f.y = q.y; f.vy = 0; f.on = q.o; if (f.x > e - 2.6 || f.cue === 'last' && f.cueT > .3) f.stay += dt;
    const gap = f.cue === 'last' ? f.stay < .1 : f.stay % .95 < .5, him = !gap && f.cue === 'verge' && p.x < f.x - .5; f.dir = him ? -1 : 1; f.gaze = gap ? look(f, e + 4, f.y - 4) : null; put(f, f.vx > 6 ? 'go' : him ? '' : f.cue === 'last' && f.stay > .2 ? 'gather' : 'stalk');
    if (f.cue === 'last' && f.stay > .27) { f.on = null; f.vx = 19; f.vy = 9; put(f, 'vault'); run.emit('hop', { x: f.x, y: f.y, f }); cue(f, 'after'); } return;
  }
  if (f.cue === 'after') {   // beside him, a little behind and above, rowing for all it's worth
    const u = Math.min(1, f.cueT / .5), vx = (p.x - (f.hx ?? p.x)) / dt, vy = (p.y - (f.hy ?? p.y)) / dt; f.hx = p.x; f.hy = p.y;   // how he really moves: the level carries him here
    f.row = f.cueT > .12; f.on = null; f.vx = damp(f.vx, vx + (p.x - 4.6 - f.x) * 6, 3 + 9 * u, dt); f.vy = damp(f.vy, vy + (p.y + .7 + .5 * Math.sin(f.cueT * 6) - f.y) * 5, 7 + 13 * u, dt); f.x += f.vx * dt; f.y += f.vy * dt; return;
  }
  heel(run, f, dt);
}
// The plate that goes down the shell with RIG on it: it jumps on over his head, and there it stands
// at the very front, nose in the wind and mouth open. What's coming gets to it first: it jumps, it
// ducks, and whoever watches it knows what to do. If he comes to the front himself, it makes room,
// over his head, to the other end.
function ride(run, f, S, dt) {
  if (S.st !== 'go') { f.ride = f.row = false; f.on = null; f.goal = null; f.vx = 20; f.vy = 20; cue(f, 'heel'); return; }
  const end = S.w / 2 - 2.8, r = run.p.x - S.x; f.side ||= 1; if (f.cue === 'ride' && !(f.hop > 0) && Math.abs(r - f.side * end) < 3 && Math.abs(r + f.side * end) > Math.abs(r - f.side * end) + 1.6) { f.side = -f.side; f.hop = f.long = .62; f.high = 26; }
  const seat = f.side * end, jolt = S.x - (f.sx ?? S.x) - S.v * dt; f.sx = S.x; f.dir = 1; f.vx = S.v; f.vy = 0;
  if (f.cue === 'board') { const u = Math.min(1, f.cueT / .8), x = f.x0 + (seat - f.x0) * u; f.x = S.x + x; f.on = null; f.y = lerp(f.y0, run.T.height(S.F, f.x), u) + 25 * u * (1 - u); f.vy = 20 - 40 * u; put(f, 'vault'); if (u >= 1) { cue(f, 'ride'); f.off = seat; f.hop = 0; run.emit('thud', { x: f.x, y: f.y, f, v: .7 }); } return; }
  if (Math.abs(jolt) > 1) { f.off -= jolt; f.hop = f.long = .5; f.high = 11; }   // the back half has gone from under it
  f.off = damp(f.off, seat + (f.ouch ? 1.1 : 0), 7, dt); f.x = S.x + f.off; let low = false;
  for (const q of S.marks) { const d = q.x - f.x; if (q.k === 'wire' ? d < S.v * .5 && d > -2.5 : false) low = true; if (q.k === 'fin' && d > 0 && d < S.v * .24 && !(f.hop > 0)) { f.hop = f.long = .5; f.high = 15; } }
  f.d = damp(f.d, low ? -4.6 : Math.abs(run.p.x - f.x) < 4 ? -3.5 : -1.9, low ? 11 : 6, dt);   // it ducks past the hanging tower on the far side
  f.hop = Math.max(0, f.hop - dt); const u = f.hop / (f.long || .5), up = adrift(run); f.rise = damp(f.rise || 0, up ? 2.2 : 0, up ? 4 : 10, dt); f.row = f.rise > .4; f.ride = !f.row && !f.hop;
  f.y = run.T.height(S.F, f.x) + f.rise + (f.high || 11) * u * (1 - u); f.on = f.ride ? S.F : null; if (f.ouch && f.on && !low) { f.dir = -1; low = true; f.gaze = null; } else f.gaze = low ? look(f, f.x + 5, f.y - 1) : look(f, f.x + 6, f.y + 4.2 + Math.sin(run.time * 2.1)); put(f, f.on ? low ? 'lurk' : 'ride' : 'vault');
}
// Ahead of him: over everything he'll have to go over, a little sooner. It looks round, and where there's no going on
// without him it waits. Where somebody else has the stage (level.hush) it runs on, out of the picture, and is standing on the far side when he comes.
const hushed = run => { const x = run.p.x; for (const q of run.level.hush || []) if (x > q[0] && x < q[1]) return true; return false; };
const LEAD = 6.5;
function heel(run, f, dt) {
  const p = run.p, L = run.level, x = p.x, hush = (L.hush || []).reduce((m, q) => x > q[0] - 1 && x < q[1] ? Math.max(m, q[1] + 9 - x) : m, 0), lead = Math.max(LEAD, hush), d = f.x - x; f.fly = true; f.glad = true; f.gaze = null;
  f.d = damp(f.d, Math.abs(d) < 7 ? -4.2 : -3, 9, dt);   // he's the one to be seen: never on top of him
  if (adrift(run) && !hush) { f.dir = 1; f.row = true; f.on = null; f.goal = null; put(f, 'vault'); f.vx = damp(f.vx, p.vx + (x + 5 - f.x) * 2.6, 5, dt); f.vy = damp(f.vy, (Math.max(p.y - .6, track(run, f).y + 1.4) - f.y) * 2.2, 5, dt); f.x += f.vx * dt; f.y += f.vy * dt; return; }   // beside him, rowing
  if (!f.on && !f.goal && !(f.x > wake(run) + 3 && run.T.ground(f.x + f.vx * .2, f.y + .6, 0))) spring(run, f, .4);   // the ground has gone from under it
  f.row = false; if (!f.on) { put(f, 'vault'); fly(run, f, dt); if (f.on) run.emit('thud', { x: f.x, y: f.y, f, v: .7 }); return; }
  if (f.ouch) { f.vx = damp(f.vx, 0, 9, dt); f.dir = -1; put(f, 'lurk'); if (end(run, f) - f.x > 1) { drop(run, f, dt); return; } f.ouch = 0; }
  const e = end(run, f), o = next(run, f), gap = o ? o.x0 - e : 99, brim = e - f.x < Math.max(.6, f.vx * .05), stop = gap > 45 || !hush && gap > 8.5;   // a wide one: not without him
  const v = f.x - wake(run) < 5 ? 21 : d > lead + 2.5 ? 0 : clamp(p.vx + (lead - d) * 2, 0, hush ? 30 : 25); f.vx = damp(f.vx, p.st === 'recover' && d > 0 ? 0 : v, 7, dt);
  if (brim) { if (stop && d < 3 && L.due === null && gap < FAR) { spring(run, f, .5); return; } if (stop) f.vx = 0;   // he's here: off it goes, or he'd have to run through it
     else if (d < lead + 1 || hush) spring(run, f, .5); else f.vx = 0; }
  if (f.vx > 1) f.dir = 1; else if (d > 1.5) f.dir = -1; put(f, f.vx > 1 ? 'go' : ''); drop(run, f, dt);
}

// ---- the road, for those who only pass along it --------------------------------
// Where somebody is who runs over everything the way it lies: on a plate, or in a hop over a gap.
const at = { y: 0, up: 0, air: false, o: null };
function track(run, f) {
  const R = run.level.road; let i = f.ri || 0; while (i < R.length - 1 && R[i + 1].x0 <= f.x) i++; while (i > 0 && R[i].x0 > f.x) i--; f.ri = i;
  const a = R[i], b = R[i + 1]; at.air = false; at.o = a;
  if (f.x <= a.x1 || !b) { at.y = run.T.height(a, f.x); at.up = Math.atan2(a.y1 - a.y0, a.x1 - a.x0); return at; }
  const w = b.x0 - a.x1, u = (f.x - a.x1) / w, h = w < .8 ? 0 : (.7 + w * .15) * (f.spry || 1); at.air = h > 0; at.y = lerp(a.y1, b.y0, u) + 4 * h * u * (1 - u); at.up = Math.atan2(b.y0 - a.y1 + 4 * h * (1 - 2 * u), w) * .6; return at;
}
// Along the road at v. Returns whether it has just come down.
function pass(run, f, v, dt) {
  const was = f.y, air = f.on === null; f.vx = damp(f.vx, v, 5, dt); f.x += f.vx * dt; const q = track(run, f);
  f.rise = damp(f.rise || 0, adrift(run) ? 2.6 : 0, adrift(run) ? 3 : 9, dt); f.y = q.y + f.rise; f.vy = clamp((f.y - was) / dt, -20, 20); f.up = damp(f.up, q.air || f.rise > .3 ? 0 : q.up, 14, dt); f.row = f.rise > .3; f.on = q.air || f.row ? null : q.o; f.dir = 1; return air && f.on;
}

// ---- the mites -----------------------------------------------------------------
// They come out of the dust behind him, overtake him left and right and are gone. Not one of
// them looks at him. The last one is the smallest, and it has noticed that it's the last.
export function stream(run, f, dt) {
  const p = run.p; f.cueT += dt; if (f.cueT < f.wait) { f.x = Math.max(wake(run) + .4, p.x - 21); f.y = p.y - 30; f.on = null; f.vx = p.vx + 6; return; }
  pass(run, f, Math.max(p.vx, 12) + f.fast, dt); put(f, f.on ? '' : 'drop'); if (f.x > p.x + 32) gone(f);
}

// ---- the lodger ----------------------------------------------------------------
// It has pulled in its head and rolls past in its can. Beside him it puts its eyes out for a
// moment, sees who that is, and pulls them in again.
export function can(run, f, dt) {
  const p = run.p; f.cueT += dt; f.shy = true;
  if (!f.cue) { f.x = Math.max(wake(run) + .4, p.x - 21); f.y = p.y - 30; f.on = null; f.vx = p.vx + 8; cue(f, 'roll'); }
  const near = f.x > p.x + 1.6; if (f.cue === 'roll' && near) cue(f, 'peek'); else if (f.cue === 'peek' && f.cueT > 1.15) { cue(f, 'off'); run.emit('thud', { x: f.x, y: f.y, f, v: .5 }); }
  const peek = f.cue === 'peek'; if (pass(run, f, peek ? clamp(p.vx + (p.x + 3.2 - f.x) * 3, 6, 24) : Math.max(p.vx, 11) + (f.cue === 'off' ? 11 : 7), dt)) run.emit('thud', { x: f.x, y: f.y, f, v: .6 });
  put(f, peek ? 'peek' : 'shut'); f.roll = peek ? 0 : (f.roll || 0) - f.vx / .75 * dt; if (f.x > p.x + 34) gone(f);
}

// ---- the mast ------------------------------------------------------------------
// It has been standing here all by itself with a full throat, and now this. It holds it, it
// holds it, and then everything goes at once, and it goes the other way, like a balloon.
export function nerves(run, f, dt) {
  const p = run.p; f.cueT += dt; if (f.x < p.x - 34) { gone(f); return; }
  if (!f.cue) { const q = run.T.ground(f.x, f.y + 1, 0); if (q) { f.y = q.y; f.on = q.o; } else f.on = null; f.dir = -1; f.swell = damp(f.swell, .55, 2, dt); put(f, 'set'); f.cool = 9; if (f.x - p.x < 21) { cue(f, 'hold'); f.n = 0; f.due = 1.15; } return; }
  if (f.cue === 'hold') { put(f, 'swell'); f.swell = Math.min(1.15, f.swell + dt * .7); if (f.cueT > f.due || f.x - p.x < 5) { cue(f, 'go'); f.on = null; f.way = 1.15; f.vx = 14; f.vy = 17; f.n = 1; f.puff = 0; run.emit('lob', { x: f.x, y: f.y + 3, a: 2.4 }); run.emit('nerves', { f, x: f.x, y: f.y + 3 }); } return; }
  if (f.cue === 'go') {   // feet first, twice round, and always a bit ahead of him
    const u = f.cueT / 2.1, k = 1 - u * u; f.way += (4.2 + 3.4 * Math.sin(f.cueT * 7)) * k * dt; f.swell = Math.max(0, 1.1 * (1 - u)); put(f, 'set'); const v = 15 * k;
    f.vx = damp(f.vx, Math.max(p.vx, 9) + 1 + Math.cos(f.way) * v, 10, dt); f.vy = damp(f.vy, Math.sin(f.way) * v + (p.y + 5 - f.y) * 1.3, 10, dt); f.x += f.vx * dt; f.y += f.vy * dt;
    const to = f.way - 1.5 * Math.PI; f.up += Math.atan2(Math.sin(to - f.up), Math.cos(to - f.up)) * Math.min(1, 14 * dt); f.row = true;
    if ((f.puff -= dt) < 0) { f.puff = .045; run.emit('puff', { x: f.x - Math.sin(f.up) * 3.3, y: f.y + Math.cos(f.up) * 3.3, vx: -Math.cos(f.way) * 9, vy: -Math.sin(f.way) * 9, k }); }
    if (u >= 1) { cue(f, 'drop'); f.vy = 0; } return;
  }
  if (f.cue === 'drop') { f.vy = Math.max(f.vy - 40 * dt, -26); f.vx = damp(f.vx, 6, 2, dt); f.x += f.vx * dt; f.y += f.vy * dt; f.up = damp(f.up, 0, 6, dt); const q = run.T.ground(f.x, f.y + 1, .3); if (q && f.y <= q.y + .1 && f.vy < 0) { f.y = q.y; f.on = q.o; f.vx = 0; f.row = false; cue(f, 'empty'); f.puff = .7; run.emit('thud', { x: f.x, y: f.y, f, v: .8 }); } else if (f.y < p.y - 26) gone(f); return; }
  // Empty. It would like to do it again, but there's nothing left.
  if (f.on && !f.on.live) { cue(f, 'drop'); f.on = null; return; }
  put(f, 'swell'); f.due = 1; f.swell = .1 + .12 * Math.max(0, Math.sin(f.cueT * 5)); if ((f.puff -= dt) < 0) { f.puff = .9; f.n = (f.n || 0) + 1; run.emit('puff', { x: f.x, y: f.y + 3.4, vx: -2, vy: 3, k: .25 }); }
}

// ---- the washing ---------------------------------------------------------------
// Two harpoons somebody left up here, a rope between them, and on the rope Y-wings. They can
// fly. They've forgotten. The rope is a chain of points; the wings hang on to it with both
// claws and stream in the wind like shirts, and when nothing weighs anything they stand up.
const N = 15;
export const washing = { hp: 1e9, w: .1, h: .1, points: 0, heat: 0, touch: 0, adapts: false, init(run, f) { f.ghost = f.shy = f.keep = f.fly = true; f.jolt = false; }, step() {} };
export function line(run, f, dt) {
  const p = run.p; f.cueT += dt; f.fly = true; let X = f.X;
  if (!X) { X = f.X = new Float32Array(N); f.Y = new Float32Array(N); f.U = new Float32Array(N); f.V = new Float32Array(N); for (let i = 0; i < N; i++) { const u = i / (N - 1); X[i] = f.U[i] = lerp(f.a.x, f.b.x, u); f.Y[i] = f.V[i] = lerp(f.a.y, f.b.y, u) + f.tall - 4 * f.sag * u * (1 - u); } f.rest = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) * 1.045 / (N - 1); }
  const Y = f.Y, U = f.U, V = f.V, free = adrift(run), g = free ? 9 : -15, h = dt * dt;
  for (let i = 0; i < 2; i++) { const q = i ? f.b : f.a; if (q.o.live !== false) continue; q.t = (q.t || 0) + dt; q.y -= 26 * q.t * dt; q.lean = (q.lean || 0) + 1.1 * dt; }   // the plate goes, and the harpoon with it
  for (let i = 0; i < N; i++) { const wind = -13 - 9 * Math.sin(run.time * 5.2 + i * .55), x = X[i], y = Y[i]; X[i] += (x - U[i]) * .992 + wind * h; Y[i] += (y - V[i]) * .992 + (g + 7 * Math.sin(run.time * 7.7 - i * .8)) * h; U[i] = x; V[i] = y; }
  for (let n = 0; n < 8; n++) {
    if (!f.a.t) { X[0] = f.a.x; Y[0] = f.a.y + f.tall; } if (!(f.b.t > .5)) { X[N - 1] = f.b.x; Y[N - 1] = f.b.y + f.tall; }
    for (let i = 1; i < N; i++) { const dx = X[i] - X[i - 1], dy = Y[i] - Y[i - 1], d = Math.sqrt(dx * dx + dy * dy) || 1, k = (d - f.rest) / d * .5; X[i - 1] += dx * k; Y[i - 1] += dy * k; X[i] -= dx * k; Y[i] -= dy * k; }
  }
  f.x = X[N >> 1]; f.y = Y[N >> 1]; if (Math.max(X[0], X[N - 1]) < p.x - 32 || f.y < p.y - 40) gone(f);
}
export function peg(run, f, dt) {
  const L = f.rope, i = f.node; f.cueT += dt; f.fly = true; if (L.dead) { gone(f); return; } if (!L.X) return;
  const t = run.time, free = adrift(run), s = f.swing ||= { a: 3.6, v: 0 }, to = free ? 1.75 : 3.42 + .16 * Math.sin(t * 1.7 + i);   // which way it streams: back, a little down; or straight up
  s.v += ((to - s.a) * 60 - s.v * 5 + 34 * Math.sin(t * 13 + i * 1.9)) * dt; s.a += s.v * dt;
  const x = f.x, y = f.y; f.x = L.X[i] + Math.cos(s.a) * 1.5; f.y = L.Y[i] + Math.sin(s.a) * 1.5 - f.h / 2; if (f.cueT > dt * 1.5) { f.vx = (f.x - x) / dt; f.vy = (f.y - y) / dt; }
  f.rot = s.a + Math.PI; f.claw = .1; put(f, 'cling');
}
// One of them lets go, just as he comes by. It drops, over and over, and then it remembers what it
// is. It hangs there for a moment with its claws wide open. And then it's off.
export function slip(run, f, dt) {
  const p = run.p; if (!f.cue) { peg(run, f, dt); if (!f.dead && p.x > f.x - 2.5) { cue(f, 'off'); f.whirl = 7; f.vx = p.vx * .75; f.vy = 3; } return; }
  f.cueT += dt; f.fly = true; const free = adrift(run);
  if (f.cue === 'off') { put(f, 'flung'); f.vy = Math.max(f.vy - (free ? 4 : 46) * dt, -24); f.vx = damp(f.vx, p.vx * .85, 2, dt); f.rot += f.whirl * dt; f.claw = damp(f.claw, .9, 6, dt); if (!free && f.vy < -13) cue(f, 'oh'); }
  else if (f.cue === 'oh') { put(f, 'form'); f.vx = damp(f.vx, p.vx + (p.x + 4 - f.x) * 1.2, 5, dt); f.vy = damp(f.vy, (p.y + 1.5 - f.y) * 1.4, 7, dt); f.rot += Math.atan2(Math.sin(Math.PI / 2 - f.rot), Math.cos(Math.PI / 2 - f.rot)) * Math.min(1, 9 * dt); f.claw = 1; f.ay = 30; if (f.cueT > .5) { cue(f, 'up'); run.emit('ywingDive', { x: f.x, y: f.y + f.h / 2, f }); } }
  else { f.vx = damp(f.vx, p.vx + 15, 3, dt); f.vy = damp(f.vy, 22, 3, dt); const to = Math.atan2(f.vy, f.vx - p.vx * .6); f.rot += Math.atan2(Math.sin(to - f.rot), Math.cos(to - f.rot)) * Math.min(1, 10 * dt); f.claw = .05; f.ay = 90; if (f.y > p.y + 20 || f.x > p.x + 34) { gone(f); return; } }
  f.x += f.vx * dt; f.y += f.vy * dt;
}

// ---- legs --------------------------------------------------------------------
function drop(run, f, dt) { f.vy = Math.max(f.vy - G * dt, -30); move(run.T, f, dt); if (f.on) { f.vy = 0; f.goal = null; } }
const end = (run, f) => { let o = f.on; if (!o) return f.x; for (let i = 0; i < 9; i++) { const n = run.T.ground(o.x1 + (o.px || 0) + .3, o.y1 + (o.py || 0) + .6, 0)?.o; if (!n || !n.live || n === o || Math.abs(n.y0 - o.y1) > .8) break; o = n; } return o.x1 + (o.px || 0); };
const next = (run, f) => { const x = Math.max(end(run, f) + .5, wake(run) + 7); return run.level.road?.find(o => o.live && o.x0 > x); };
// Off the edge, on to whatever comes next: as far in as `deep`. Nobody leaps further than FAR, him or it: over that something carries them.
const FAR = 60;
function spring(run, f, deep) {
  const o = next(run, f); f.on = null; if (!o || o.x0 - f.x > FAR) { f.vx = 12; f.vy = 14; f.goal = null; return; }
  const x = o.x0 + 1 + deep, y = run.T.height(o, x), d = x - f.x, t = d > 18 ? d / 22 : clamp(d / 14, .5, 1.25); f.goal = { x, y, o }; f.dir = d < 0 ? -1 : 1; f.vy = (y - f.y) / t + G * t / 2; f.vx = d / t; put(f, 'vault'); run.emit('hop', { x: f.x, y: f.y, f });
}
function fly(run, f, dt) {
  let g = f.goal; if (g && !g.o.live) { const o = next(run, f); if (o) g = f.goal = { x: o.x0 + 1.1, y: run.T.height(o, o.x0 + 1.1), o }; }   // the one it was aiming at has gone
  if (g) { const t = (f.vy + Math.sqrt(Math.max(1, f.vy ** 2 + 2 * G * (f.y - g.y)))) / G; if (!adrift(run) && t > .04) f.vx = clamp((g.x - f.x) / t, 0, 24); }
  drop(run, f, dt);
}
