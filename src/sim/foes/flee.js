import { clamp, damp, lerp } from '../../core/math.js';
import { move } from '../body.js';

// Who else is running down his back (SHOCK). Nobody in here fights. An act takes the place of
// a creature's own mind (f.flees, see stepFoes): it moves f, and picks from the states its body
// already knows how to draw. Two fields say more: f.gaze { x, y } what it looks at instead of
// RIG, f.up how far its body is turned. None of them blocks the way, and none can hurt. They
// run a good two metres behind his line, so he and his shots pass in front of them (ghost), and
// the gun isn't drawn to them (shy: a truce). The hound alone can be shot, by somebody who means it.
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

// ---- the hound ---------------------------------------------------------------
// It has stopped at the edge. It looks at RIG, it looks at the gap, it looks at RIG. He jumps
// as if it were nothing. So it tries too, a little late, and lands the way it lands. And since
// he seems to know where he's going, it goes after him.
// It has a life of its own to lose. Boots go past it, shots don't, and it takes a good many of
// them. run.flags.hound is 'alive' once it has jumped after him, and 'shot' if it can't any more:
// then it doesn't come back at a checkpoint, and isn't there in the morning either.
const TOUGH = 330;
function body(x0, y0, x1, y1, r) {
  if (x0 === x1 && r === .4) return null;   // his heels (player.js, stomp)
  const f = this, t = clamp(((f.x - x0) * (x1 - x0) + (f.y + .9 - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2 || 1), 0, 1), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
  return Math.abs(x - f.x) < 1.9 + r && Math.abs(y - f.y - .9) < .8 + r ? { x, y } : null;
}
export function hound(run, x, y, o) {
  return cast(run, 'hound', x, y, brink, { edge: 0, back: 8, hw: .8, big: 1.7, d: -1.9, ghost: false, hp: TOUGH, max: TOUGH, shape: body, onDie: r => { r.flags.hound = 'shot'; }, ...o });
}
const LOOKS = [-1, .5, 1, .46, -1, .42, 1, .38];   // which way, how long
export function brink(run, f, dt) {
  const p = run.p; f.cueT += dt; f.ouch = Math.max(0, (f.ouch || 0) - dt); if (f.flash > 0 && !f.ouch) { f.ouch = .8; run.emit('yelp', { x: f.x, y: f.y + .6, f }); }
  // Fallen, or left behind? You think that was it. And then it comes scrambling up out of the dust.
  if (f.cue === 'lost' && !run.level.off) { f.on = null; f.vx = f.vy = 0; f.x = Math.max(p.x - 13, wake(run) + 1); f.y = p.y - 26; if (f.cueT > f.away && p.on && !hushed(run) && next(run, f)) { f.y = next(run, f).y0 - 7; spring(run, f, .3); cue(f, 'heel'); } return; }
  if (f.cue === 'heel' && !run.won && (f.y < p.y - 17 || f.x < wake(run) - 9 || f.x < p.x - 30)) { cue(f, 'lost'); f.away = 1.1; return; }
  if (!f.cue) { f.vx = 0; f.dir = 1; f.gaze = look(f, f.x + 3, f.y - 3); put(f, 'stalk'); drop(run, f, dt); if (f.edge - p.x < 27) cue(f, 'torn'); return; }
  if (f.cue === 'torn') {
    f.vx = 0; drop(run, f, dt); let t = f.cueT, i = 0; while (i < LOOKS.length - 2 && t > LOOKS[i + 1]) { t -= LOOKS[i + 1]; i += 2; }
    const him = LOOKS[i] < 0 && p.x < f.x - .5; f.dir = him ? -1 : 1; f.gaze = him ? null : p.x > f.x ? null : look(f, f.x + 3.4, f.y - 4); put(f, him ? '' : 'stalk');
    if (p.x > f.edge + 1 && p.st !== 'recover') cue(f, 'nerve'); return;
  }
  if (f.cue === 'nerve') { f.dir = 1; f.gaze = null; f.vx = 0; drop(run, f, dt); put(f, 'gather'); if (f.cueT > .34 || !f.on) { spring(run, f, .5); cue(f, 'leap'); } return; }
  if (f.cue === 'leap') {   // and down it comes, on its back
    fly(run, f, dt); if (f.on) { cue(f, 'heap'); f.open = .75; f.stT = 0; f.st = 'skid'; f.vx = 11; run.emit('thud', { x: f.x, y: f.y, f, v: 1.4 }); run.emit('yelp', { x: f.x, y: f.y + .6, f }); } return;
  }
  if (f.cue === 'heap') { f.vx = damp(f.vx, 5, 2.2, dt); drop(run, f, dt); f.st = 'skid'; if (f.stT > f.open) { cue(f, 'heel'); put(f, 'go'); } return; }
  // The end of the tail. This time it's there before him. It stops, it looks at the gap, it looks
  // at him. He jumps, and time runs slow. Well then.
  const L = run.level, e = L.tip.x - 1.7; if (f.cue === 'heel' && L.tip.x - f.x < 12 && (f.on || !adrift(run))) { cue(f, 'verge'); f.stay = 0; }
  if (L.off && f.cue !== 'last' && f.cue !== 'after') { if (f.cue === 'lost') { f.x = p.x - 11; f.vx = 17; } f.stay = f.cue === 'verge' ? .1 : 0; cue(f, 'last'); }
  if (f.cue === 'verge' || f.cue === 'last') {
    f.row = false; f.goal = null; f.vx = f.x < e - .05 ? Math.min(22, 4 + (e - f.x) * 14) : 0; f.x = Math.min(e, f.x + f.vx * dt); const q = track(run, f); if (f.y > q.y + .15) { f.on = null; f.vy = Math.max(f.vy - G * dt, -34); f.y = Math.max(q.y, f.y + f.vy * dt); put(f, 'vault'); return; } f.y = q.y; f.vy = 0; f.on = q.o; if (f.x > e - 1.2) f.stay += dt;
    const gap = f.cue === 'last' ? f.stay < .1 : f.stay % .95 < .5, him = !gap && f.cue === 'verge' && p.x < f.x - .5; f.dir = him ? -1 : 1; f.gaze = gap ? look(f, e + 3, f.y - 5) : null; put(f, f.vx > 6 ? 'go' : him ? '' : f.cue === 'last' && f.stay > .2 ? 'gather' : 'stalk');
    if (f.cue === 'last' && f.stay > .27) { f.on = null; f.vx = 19; f.vy = 15; put(f, 'vault'); run.emit('hop', { x: f.x, y: f.y, f }); cue(f, 'after'); run.flags.hound = 'alive'; } return;
  }
  if (f.cue === 'after') { f.row = f.cueT > .16; f.on = null; f.vx = damp(f.vx, p.vx + (p.x - 5 - f.x) * 2.4, 6, dt); f.vy = damp(f.vy, p.vy + (p.y + 1.8 - f.y) * 2.4, 5, dt); f.x += f.vx * dt; f.y += f.vy * dt; return; }
  heel(run, f, dt);
}
// At his heels: a few metres behind, over everything he goes over. Where somebody else has the
// stage (level.hush) it falls back into the dust for a while.
const hushed = run => { const x = run.p.x; for (const q of run.level.hush || []) if (x > q[0] && x < q[1]) return true; return false; };
function heel(run, f, dt) {
  const p = run.p, hush = hushed(run); f.gaze = null; f.fly = true; f.back = hush ? 19 : p.x > run.level.legs.at(-2).edge - 4 ? -7 : 8;
  if (adrift(run)) { f.row = true; f.on = null; f.goal = null; put(f, 'vault'); f.vx = damp(f.vx, p.vx + (p.x - f.back - f.x) * (f.back < 0 ? 2.6 : 1.4), 5, dt); f.vy = damp(f.vy, ((f.back < 0 ? Math.min(p.y - .6, track(run, f).y + 2) : p.y - .6) - f.y) * 2.2, 5, dt); f.x += f.vx * dt; f.y += f.vy * dt; return; }   // beside him, rowing
  if (!f.on && !f.goal && !hush && !(f.x > wake(run) + 3 && run.T.ground(f.x + f.vx * .2, f.y + .6, 0))) spring(run, f, .4);   // the ground has gone from under it
  f.row = false; put(f, f.on ? 'go' : 'vault'); if (!f.on) { fly(run, f, dt); if (f.on) run.emit('thud', { x: f.x, y: f.y, f, v: .7 }); return; }
  const want = p.x - f.back - f.x, v = hush ? clamp(p.vx + want * 1.6, 5, 19) : f.x - wake(run) < 4 ? 19 : clamp(p.vx + want * 1.6, 0, f.back < 0 ? 25 : 19); f.vx = damp(f.vx, p.st === 'recover' ? 0 : v, 7, dt); if (f.vx > .5) f.dir = 1;
  const e = end(run, f); if (e - f.x < Math.max(.5, f.vx * .05)) { if (!hush && next(run, f)) spring(run, f, .1); else f.vx = 0; }   // hushed: it's looking at a gap again

  drop(run, f, dt);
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

// ---- legs --------------------------------------------------------------------
function drop(run, f, dt) { f.vy = Math.max(f.vy - G * dt, -30); move(run.T, f, dt); if (f.on) { f.vy = 0; f.goal = null; } }
const end = (run, f) => { let o = f.on; if (!o) return f.x; for (let i = 0; i < 9; i++) { const n = run.T.ground(o.x1 + (o.px || 0) + .3, o.y1 + (o.py || 0) + .6, 0)?.o; if (!n || !n.live || n === o || Math.abs(n.y0 - o.y1) > .8) break; o = n; } return o.x1 + (o.px || 0); };
const next = (run, f) => { const x = Math.max(end(run, f) + .5, wake(run) + 7); return run.level.road?.find(o => o.live && o.x0 > x); };
// Off the edge, on to whatever comes next: as far in as `deep`.
function spring(run, f, deep) {
  const o = next(run, f); f.on = null; if (!o) { f.vx = 12; f.vy = 14; f.goal = null; return; }
  const x = o.x0 + 1 + deep, y = run.T.height(o, x), d = x - f.x, t = clamp(d / 14, .5, 1.25); f.goal = { x, y, o }; f.vy = (y - f.y) / t + G * t / 2; f.vx = d / t; put(f, 'vault'); run.emit('hop', { x: f.x, y: f.y, f });
}
function fly(run, f, dt) {
  let g = f.goal; if (g && !g.o.live) { const o = next(run, f); if (o) g = f.goal = { x: o.x0 + 1.1, y: run.T.height(o, o.x0 + 1.1), o }; }   // the one it was aiming at has gone
  if (g) { const t = (f.vy + Math.sqrt(Math.max(1, f.vy ** 2 + 2 * G * (f.y - g.y)))) / G; if (!adrift(run) && t > .04) f.vx = clamp((g.x - f.x) / t, 0, 24); }
  drop(run, f, dt);
}
