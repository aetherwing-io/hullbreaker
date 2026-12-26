import { approach, clamp, smooth } from '../core/math.js';
import { TUNE } from './player.js';

// How RIG leaves a level, and how he comes into one. Nobody plays these seconds: the
// controls are dead from run.won on, and he goes on his own two feet.
//
// level.exit says how, besides where (x, y), which is all the bots want to know:
//   how: 'past'    on to x = `to`, behind something that stands in front of him (ITCH)
//   how: 'door'    to x, turns his back on you and walks in, `deep` metres (RASH)
//   how: 'lift'    to x, into the lift that waits there, and up (RASH; call it with callLift)
//   how: 'leap'    to `edge`, off it, and the wind takes him (FEVER)
//   how: 'script'  the level moves him, and says run.out.gone = true once nobody sees him
//   nothing        he stops, and when he stands he takes his pose
// level.enter, on a fresh start only, never at a checkpoint: { dx, dy, t } he comes down or up
// to `start` from there, { door: true, dx, t }
// out of a doorway behind it, or { lift: true, t } on the lift.
//
// What it says to the view: run.out.st, run.out.pose, run.stay (where the camera stays),
// p.z (how far back he is, negative is into the wall), p.dim (0 to 1, how dark it is there).
const STILL = { x: 0, y: 0 }, PACE = 6.6, DEEP = 3, IN = 1.15, SOAR = 1.35, AFTER = .7, POSE = 1.5;

// Returns what his legs do next, or null when he no longer walks by the rules.
export function leave(run, dt) {
  const p = run.p, E = run.level.exit || {}, T = run.T;
  if (!run.out) {
    const how = p.st === 'down' ? undefined : E.how;
    run.out = { how, st: how === 'script' ? 'script' : how ? 'walk' : 'stop', t: 0, k: 0, at: 0, gone: false, done: false, pose: false, pace: Math.max(PACE, Math.abs(p.vx)), stuck: 0 };
    for (const c of run.pickups) if (!c.cap) c.life = Math.min(c.life || 1e9, c.t + .3);   // what he left lying is no longer anybody's
    run.bolts.length = 0; p.buffer = p.soon = 0; p.warm = undefined; Object.assign(run.gun, { firing: false, charge: 0, armed: false, ball: null, beam: null });
    run.emit('leave', { how, x: p.x, y: p.y });
  }
  const o = run.out; o.t += dt; p.grace = 0;
  if (o.gone) { if (o.how === 'leap') { p.x += p.vx * dt; p.y += p.vy * dt; } if (!o.at) { o.at = o.t; run.emit('left', { how: o.how, x: p.x, y: p.y }); } o.done = o.t - o.at > AFTER; return null; }
  if (o.st === 'script') { if (o.t > (run.boss?.done ? .35 : 2.5)) o.gone = true; return STILL; }   // whoever forgets to say so is only waited for so long
  if (o.st === 'ride') {   // in the lift: he turns round, he stands, and it takes him
    const w = run.lift; o.pose = true; p.y = w.y + w.up; p.vx = p.vy = 0; p.st = 'ground'; p.dir = p.aimDir = 1; if (w.gate >= 1 && w.st === 'here') { w.st = 'go'; run.emit('liftGo', { x: w.x, y: w.y }); } o.gone = w.up > 15; return null;
  }
  if (o.st === 'in') {
    const lift = E.how === 'lift'; o.k = Math.min(1, o.k + dt / (lift ? .62 : IN)); const was = p.z || 0, s = Math.floor(p.stride / .95);
    p.z = -(lift ? CAGE : E.deep || DEEP) * o.k; p.y = E.y + (E.up || 0) * o.k; p.dim = lift ? .12 * o.k : smooth(.35, .95, o.k); p.stride += Math.abs(p.z - was); p.vx = p.vy = 0;
    if (Math.floor(p.stride / .95) !== s) run.emit('step', { x: p.x, y: p.y });
    if (o.k >= 1) { if (lift) { o.st = 'ride'; run.lift.shut = true; } else o.gone = true; } return null;
  }
  if (o.st === 'air') {
    o.k += dt; p.vx = o.vx = approach(o.vx, o.dir * 17, 14 * dt); p.vy = o.vy = approach(o.vy, 13, 46 * dt);
    p.x += p.vx * dt; p.y += p.vy * dt; p.st = 'air'; p.on = null; p.flat = .5; p.stT += dt; o.gone = o.k > SOAR;
    { const u = Math.min(1, o.k / SOAR), e = smooth(0, 1, u); o.eye ||= { ...run.stay }; run.stay = { x: o.eye.x + (p.x - 7 - o.eye.x) * e, y: o.eye.y + (p.y - 4 - o.eye.y) * e }; } return null;   // the picture goes along, a little slower: never an empty plank
  }
  if (o.st === 'walk') {
    const to = E.how === 'past' ? E.to : E.how === 'leap' ? E.edge : E.x, d = to - p.x, dir = Math.sign(d) || 1, grounded = !!p.on;
    run.stay ||= { x: E.how === 'leap' ? to - 3 : E.look ?? E.x, y: E.y };
    o.pace = approach(o.pace, E.how === 'leap' ? TUNE.run : PACE, 14 * dt);
    const there = E.how === 'leap' ? d * dir < .25 || o.dir && dir !== o.dir : Math.abs(d) < .12 || o.dir && dir !== o.dir; if (!o.dir) o.dir = dir;
    if (there && grounded && (E.how === 'past' || E.how === 'leap' || Math.abs(E.y - p.y) < .5)) {
      if (E.how === 'past') { o.gone = true; return null; }
      if (E.how === 'door' || E.how === 'lift') { o.st = 'in'; p.x = to; p.vx = p.vy = 0; p.crouch = false; p.h = 1.7; p.slide = 0; return null; }
      o.st = p.st = 'air'; p.on = null; o.vy = 16; o.vx = o.dir * Math.max(12, Math.abs(p.vx)); run.titan.breath = .5; run.emit('jump', { x: p.x, y: p.y, leap: 'slide' }); return null;
    }
    // Something in the way: he hops over it. And nobody waits for him for ever.
    o.stuck = grounded && Math.abs(p.vx) < .5 ? o.stuck + dt : 0; if (o.t > 7) { o.gone = true; return null; }
    if (p.st !== 'ground' && p.st !== 'air') return STILL;
    // It's a floor above him: up, and up again in the air.
    if (grounded) o.hop = E.how !== 'past' && E.how !== 'leap' && E.y - p.y > .6 ? dt : 0; else if (o.hop) o.hop += dt;
    const x = grounded ? dir : Math.abs(d) > .6 ? dir : 0; return { x, y: 0, jump: o.hop ? o.hop < .27 || o.hop > .33 && o.hop < .6 : o.stuck > .25 && o.stuck < .6 };
  }
  // On his feet, and the last step finished: then the pose, never while he's still sliding.
  if (!o.pose) { o.pose = !!p.on && p.st === 'ground' && Math.abs(p.vx) < .05 && o.t > .12; if (o.t > 4) o.done = true; }
  else { o.k += dt; o.done = o.k > POSE; }
  return STILL;
}
// After his legs have had their say: he walks out, he doesn't sprint.
export function stroll(run) {
  const o = run.out, p = run.p; if (o?.st === 'walk' && p.on) p.vx = clamp(p.vx, -o.pace, o.pace);
}

// ---- the lift --------------------------------------------------------------
// It comes down on its cable, stands a little behind the play plane, and waits. run.lift:
// up is how far above (or below) its stop it hangs, gate 0 open to 1 shut.
const CAGE = 1.75;
export function callLift(run, x, y) { if (run.lift) return; run.emit('liftCome', { x, y: y + 8 }); run.lift = { x, y, up: 26, v: 0, st: 'come', from: 26, t: 0, T: 1.05, gate: 0, shut: false }; }
export function stepLift(run, dt) {
  const w = run.lift; w.t += dt; w.gate = approach(w.gate, w.shut ? 1 : 0, dt / .2); if (w.gate === 1 && !w.told) { w.told = true; run.emit('liftGate', { x: w.x, y: w.y }); }
  if (w.st === 'come') { const k = Math.min(1, w.t / w.T); w.up = w.from * (1 - k) ** 1.7; if (k >= 1) { w.st = 'here'; w.up = 0; run.emit('liftHere', { x: w.x, y: w.y, soft: w.from < 0 }); run.shake(w.x, w.y, w.from < 0 ? .3 : .5); } }
  else if (w.st === 'go') { w.v = approach(w.v, w.from < 0 ? -20 : 24, 34 * dt); w.up += w.v * dt; if (Math.abs(w.up) > 40) run.lift = null; }
}

export function arriving(run) {
  const E = run.level.enter; if (!E) return null;
  const p = run.p, s = { x: p.x, y: p.y, dir: Math.sign(-(E.dx || 0)) || 1 }; run.stay = { x: s.x, y: s.y };
  const a = { E, s, t: 0, T: E.t || .9 }; if (E.lift) run.lift = { x: s.x, y: s.y, up: -13, v: 0, st: 'come', from: -13, t: 0, T: a.T * .6, gate: 0, shut: false };
  place(run, a, 0); return a;
}
function place(run, a, dt) {
  const p = run.p, { E, s, T } = a, u = Math.min(1, a.t / T), left = 1 - u; p.dir = p.aimDir = s.dir; p.aim = s.dir > 0 ? 0 : Math.PI;
  p.x = s.x + (E.dx || 0) * left; p.stT += dt;
  if (E.lift) { const w = run.lift, k = clamp((u - .62) / .38, 0, 1); p.vx = p.vy = 0; p.st = 'ground'; p.z = -CAGE * (1 - k); p.y = s.y + (w ? w.up : 0); if (k > 0 && k < 1) { p.stride += 3.4 * dt; p.vx = 2; } if (k > .8 && w?.st === 'here') w.st = 'go'; return; }
  if (E.door) { p.vx = -(E.dx || 0) / T || s.dir * 3; p.vy = 0; p.st = 'ground'; p.z = -(E.deep || DEEP) * left; p.dim = smooth(.15, .85, left); p.stride += Math.hypot((E.dx || 0) / T, (E.deep || DEEP) / T) * dt; p.y = s.y; return; }
  // Down he falls faster and faster. Up he's thrown, goes a little too far, and comes down on it.
  const G = TUNE.gravity, dy = E.dy || 0, v0 = dy > 0 ? 0 : (G * T * T / 2 - dy) / T, g = dy > 0 ? 2 * dy / (T * T) : G, t = a.t;
  p.vx = -(E.dx || 0) / T; p.y = s.y + dy + v0 * t - g * t * t / 2; p.vy = v0 - g * t; p.st = 'air'; p.on = null;
  p.spin = E.spin !== false && T - t > .2 ? .42 * (1 - t * 2.6 % 1) + 1e-3 : 0;
}
export function arrive(run, dt) {
  const a = run.arrival, p = run.p; a.t += dt; place(run, a, dt); if (a.t < a.T) return;
  p.x = a.s.x; p.y = a.s.y + .02; p.z = p.dim = 0; p.spin = 0; p.safe = { x: a.s.x, y: a.s.y }; run.arrival = run.stay = null;
  if (a.E.door || a.E.lift) { p.st = 'ground'; p.vx = a.s.dir * 3; } else { p.st = 'air'; p.vy = (a.E.dy || 0) > 0 ? -25 : -14; p.vx = 0; }
}
