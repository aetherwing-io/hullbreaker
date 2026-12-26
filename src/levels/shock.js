import { Level } from './kit.js';
import { people } from './shock.foes.js';
import { begin as fallen, ending } from './last.js';
import { clamp } from '../core/math.js';

// SHOCK. He's been shot through the ear, and a mountain range is falling with RIG on its
// head. The hind legs go first, so the way out is down: over the crown, down the neck, along
// the spine between the spires, over the ribs, across the shell to the tail, and off it.
//
// What only this level does:
//   The drop    a leg breaks. A second before, you hear it and see it. Then the whole world falls and nothing
//               weighs anything: leap now and you fly. Then the blow. Every wide gap has its own leg, and it
//               breaks when you get there.
//   The front   behind you his back comes apart, plate by plate. It keeps its distance to you.
//   The spires  come down across the holes just before you need them.
//   The breath  his last one. It comes up between the ribs and carries you from one to the next, upward for once.
//   The plate   of the shell that lets go with you on it, all the way down.
//   The jump    off the tip of the tail. That one is yours. Who doesn't, is thrown.
// Whoever is quick gets away from it, and that opens things: a tower jams halfway and is a ramp, the breath carries
// further. Whoever dawdles is caught: thrown on for nothing the first time, for armor after that. Nobody dies here
// twice: whoever did is spared from then on, and even somebody who does nothing at all arrives.
export const LEG = { tell: 1.15, fall: 1.05, lift: 3.4, leap: 9.5, fly: 17, again: 1.5, legs: 8, off: .85 };
// The plate. at: metres along its way. A fin stands in it (jump), a cable hangs across it (duck).
export const SLAB = { w: 15, short: 9.6, fin: .75, wire: 1.3 };
const SPEED = [[0, 12.5], [34, 17], [96, 20], [165, 23], [232, 27], [400, 27]], WAY = [[0, 0], [30, -10], [62, -21.5], [92, -28.5], [120, -37], [150, -51], [180, -62], [206, -68.5], [226, -70.6], [240, -69.6]];
const HURRY = 3.4;      // how much faster than his legs a steep road makes him, at most
// How fast the front comes, by how far behind him it is. It has a pace of its own, a little less than a good run: what
// you gain on it you keep, for a while. Only right behind you it holds back a little, and it never loses you altogether.
const PACE = 12.8, chase = g => g > 34 ? 20 : g > 5 ? PACE + (g - 5) * .1 : Math.max(7, PACE - (5 - g) * 1.5);
const WALL = { crown: 14, neck: 14, spine: 14, shell: 7, tail: 5.5 };   // how far down the end of a plate is solid

export function shock() {
  const L = new Level('shock', { title: 'SHOCK', theme: 'back', gait: 0, start: { x: 5, y: 0 }, view: 21, adapts: false, reveal: false, hurry: true, rim: [.5, .4, .26], step, push, tick, danger, legs: [], spires: [], parts: [], front: false, wake: null });
  let x = 0, y = 0, cut = 0;
  // The road is laid piece by piece from where the last one ended. Everything on it is in plates of a few metres, so it can come apart.
  const part = name => { if (L.parts.length) L.parts.at(-1).x1 = x; L.parts.push({ name, x0: x, x1: x, y }); };
  const bend = turn => { L.faces.push({ w: x - cut, turn }); cut = x; };
  const road = (len, fall = 0, o = {}) => { const n = Math.max(1, Math.round(len / (o.size || 5))); for (let i = 0; i < n; i++) L.floors.push({ x0: x + len * i / n, x1: x + len * (i + 1) / n, y0: y - fall * i / n, y1: y - fall * (i + 1) / n, look: 'plate', road: true, first: i === 0, last: i === n - 1, ...o }); x += len; y -= fall; };
  const gap = (w, fall = 0) => { x += w; y -= fall; };
  const leg = (w, fall = 0, o = {}) => { L.legs.push({ edge: x, to: x + w, y, ...o }); gap(w, fall); };
  // A spire at the brink. It falls forward, and then it's a bridge.
  const spire = (w, fall = 0, o = {}) => { const l = Math.hypot(w + 2.6, fall); L.spires.push({ x: x - 1.2, y, l, to: -Math.atan2(fall, w + 2.6), a: Math.PI / 2, st: 'up', t: 0, ...o }); gap(w, fall); };
  const point = (dx = 0) => { const X = x + dx, f = L.floors.find(q => q.road && X > q.x0 && X < q.x1); L.points.push({ x: X, y: f ? f.y0 + (f.y1 - f.y0) * (X - f.x0) / (f.x1 - f.x0) + .05 : y }); };   // behind the cursor: on the road that's already there
  const foe = (at, ...foes) => L.waves.push({ box: [x + at, y - 60, x + at + 60, y + 60], foes: foes.map(([k, dx, dy, o]) => [k, x + dx, y + dy, o]) });
  const item = (dx, dy, el, o) => L.items.push({ x: x + dx, y: y + dy, el, ...o });

  // 1. THE CROWN. The first leg breaks before there's anything to jump: you only learn what it does.
  part('crown'); L.floors.push({ x0: -14, x1: 0, y0: .6, y1: 0, look: 'plate', road: true, first: true });
  L.legs.push({ at: 1.1, edge: -1, to: -1, y: 0 });
  road(42, 3); gap(4.6, .8); road(22, 3);
  leg(10, 2.4); road(27, 5.4); bend(-24);

  // 2. THE NECK. Steep, and in steps.
  part('neck'); point(3); road(24, 8.4); gap(6, 2.6); road(15, 5); gap(6.4, 2.6); road(24, 8.4);
  spire(12.5, 3); road(19, 5); leg(15, 4.4); road(20, 6); bend(26);

  // 3. THE SPINE. Between the spires, and past everything anybody ever hung there.
  part('spine'); point(3); road(16, 3);
  for (const [w, g, d] of [[7, 3.4, .4], [6.4, 3.6, 1.6], [7, 4, -.6], [6.4, 4, 2]]) { road(w, .8, { size: 8, sinks: .55 }); gap(g, d); }
  road(14, 3); spire(16, 3.4, { ramp: .3 }); road(27, 5);
  leg(17, 4.6); road(21, 5); bend(-22); road(8, 1.6); spire(15, 2.4, { ramp: .3 }); road(18, 4); leg(18, 4.6); road(13, 2.4);

  // 4. THE RIBS. Two of them down, and then he breathes out, for the last time: up, from rib to rib, and each breaks as you leave it.
  part('ribs'); point(3); road(9, 1.4); const rib = { size: 9, look: 'rib' };
  for (const d of [.6, 1.4]) { gap(5.6, d); road(6.4, .7, { ...rib, sinks: .7 }); }
  L.breath = { x0: x - 9, holes: [], at: null }; for (let i = 0; i < 5; i++) { L.breath.holes.push([x, x + 10.4, y + 3.1]); gap(10.4, -3.1); road(6.4, .2, { ...rib, sinks: i < 4 ? .6 : 0, stub: i === 4 }); } L.breath.x1 = x; L.breath.holes.push([x, x + 9, y - 14, true]); gap(9, 14);

  // 5. THE SHELL. No gaps here: one plate of it lets go with you on it, and that's how you get down.
  part('shell'); road(9, 3); bend(24); road(19, 6.4); point(-21.5);
  { const S = L.slab = { x0: x, y0: y, w: SLAB.w, x: x + SLAB.w / 2, m: -.34, pts: way(x + SLAB.w / 2, y - .34 * SLAB.w / 2), marks: [[60, 'fin'], [90, 'wire'], [170, 'fin'], [200, 'wire']].map(([d, k]) => ({ k, x: x + SLAB.w / 2 + d, done: 0 })) }, e = S.pts.at(-1);
    S.rim = e[0]; S.end = e[0] + 35; for (const q of S.marks) q.y = track(S, q.x) + (q.k === 'fin' ? SLAB.fin : SLAB.wire);
    L.legs.push({ edge: S.x + 118, to: S.x + 118, y: 0, ride: true }, { edge: S.rim - 1, to: S.end, y: e[1], ride: true });
    x = S.end + 5; y = e[1] - 9; }

  // 6. THE TAIL. One more leg. Then only the tip of him, whipping, and the ground.
  part('tail'); road(8, 1.6); bend(-20); road(12, 2.4); point(-13); leg(18.5, 4.6); road(34, 6, { whip: true });
  L.tip = { x, y }; L.exit = { x: x - .6, y, how: 'script' }; x += 90; bend(0); L.parts.at(-1).x1 = x;
  L.length = x;
  return people(L);
}

// ------------------------------------------------------------------ the drop
// What a falling world does to somebody on it. Also for a planner, on a copy of him.
function float(p, dt, s, ride) {
  if (p.st === 'recover' || p.st === 'down' || p.st === 'dash' || p.dive) return;
  if (ride) { p.dropO = ride; p.dropT = Math.max(p.dropT, .1); }   // the plate he has just floated off isn't a ledge to grab
  if (p.on) { p.on = null; p.st = 'air'; p.stT = 0; p.vy = LEG.lift; p.air = 1; p.airDash = 1; p.coyote = .34; p.cutable = false; p.slide = 0; p.crouch = false; p.h = 1.7; }
  if (p.st !== 'air') return;
  const dir = Math.sign(p.vx) || p.dir;
  if (ride) { if (p.vy > 14) p.flying = true; }
  else if (p.vy > 14 || s <= dt * 1.5 && p.vy > 6) { p.vx = dir * Math.max(Math.abs(p.vx), Math.abs(p.vx) > 5 ? LEG.fly : 0); p.flying = true; }   // he leapt on it, or a moment before
  p.vy = Math.min(p.vy, LEG.leap) + (p.vy > 0 ? 60 : 67.2) * dt;
  p.vy += (1.2 - p.vy) * Math.min(1, (p.vy < 1.2 ? 7 : 1.7) * dt);
  if (!ride && p.flying && Math.abs(p.vx) > 11.3) p.flat = Math.max(p.flat, .25), p.vx += dir * 6 * dt;   // and nothing slows him
}
// A steep road is quick.
function downhill(p, dt) {
  const f = p.on; if (!f || !f.road && !f.bridge || p.st !== 'ground' || p.slide > 0) return;
  const k = (f.y1 - f.y0) / (f.x1 - f.x0) * Math.sign(p.vx), want = 10.2 + clamp(-k * 11, 0, HURRY); if (k < -.04 && Math.abs(p.vx) > 9.4 && Math.abs(p.vx) < want) p.vx = Math.sign(p.vx) * Math.min(want, Math.abs(p.vx) + 26 * dt);
}
// So a planner (the bot) knows all of it as well as you do.
function push(fake, dt, t) {
  const L = this, p = fake.p, s = t - L.due, S = L.slab, on = S?.st === 'go'; downhill(p, dt); if (L.breath?.at != null && t > L.breath.at) lift(L, p, dt); if (L.due !== null && s >= 0 && s < LEG.fall) float(p, dt, s, on && S.F);
  if (on) { const x = S.x + S.v * (t - S.now), f = S.F; f.px = x - S.x; f.py = track(S, x) - track(S, S.x); f.dx = S.v * dt; f.dy = f.py - (track(S, x - f.dx) - track(S, S.x)); if (p.on !== f) p.x += f.dx; const h = S.w / 2 - .9; p.x = clamp(p.x, x - h, x + h); }
}

function legs(run, L, dt) {
  const p = run.p, t = run.time, q = L.legs[L.n];
  if (L.due === null && q && !run.over && p.st !== 'recover' && t > L.rest) {
    const d = q.edge - p.x, v = clamp(p.vx, 8, 18);
    if (q.at ? t > q.at : q.ride ? L.slab.st === 'go' && L.slab.x > q.edge - L.slab.v * LEG.tell : d < v * LEG.tell + .4) { L.due = t + LEG.tell; L.leg = q; L.stage = 0; run.emit('legTell', { x: p.x, y: p.y, n: L.n, q }); }
  }
  if (L.due === null) return;
  const s = t - L.due;
  if (s >= 0 && L.stage === 0) { L.stage = 1; L.falls++; L.fell = t; run.emit('legFall', { x: p.x, y: p.y, n: L.n }); for (const f of run.foes) if (!f.dead && !f.part) { f.on = null; f.vy = 5 + run.rng.range(0, 4); f.stun = Math.max(f.stun || 0, 1.4); } for (const c of run.pickups) if (!c.cap) c.vy = 8; }
  if (s >= 0 && s < LEG.fall) { float(p, dt, s, L.slab.st === 'go' && L.slab.F); if (p.flying) { p.flying = false; if (!L.flew) { L.flew = true; run.emit('legLeap', { x: p.x, y: p.y }); } } for (const f of run.foes) if (!f.dead && !f.part && !f.on && !f.fly) f.vy = Math.max(f.vy + 50 * dt, -1); }
  if (s >= LEG.fall) {
    L.due = null; L.stage = 0; L.flew = false; run.emit('legBlow', { x: p.x, y: p.y, n: L.n, q: L.leg }); run.shake(p.x, p.y, 1); if (L.n === 2 && !run.flags.shockLeg) { run.flags.shockLeg = true; run.emit('say', { id: 'shock_1' }); }
    const past = L.leg === q && (q.at || q.ride || p.x > q.edge - .5); if (past) L.n++; L.rest = t + (past ? .15 : LEG.again);      // missed it? Then something else gives, and soon
  }
}

// ------------------------------------------------------------------ the front
const firm = (L, x) => L.road.find(f => f.live && !f.wear && f.x0 > x);
// Once, he may die of this. After that the last armor stays on.
function spare(run) { if (run.p.hp < 2 && run.flags.shockOnce) run.p.hp = 2; }
function collapse(run, L, dt) {
  const p = run.p, T = run.T;
  if (L.wake === null) { if (!L.falls || L.due !== null) return; L.wake = Math.min(p.x - 13, L.from - 9); L.fv = 6; run.emit('frontGo', { x: L.wake }); }
  const g = p.x - L.wake, q = L.legs[L.n], S = L.slab, wait = q && !q.at && !q.ride && q.edge - p.x < 9 && p.on, held = p.st === 'recover' || L.fling;
  const want = S.st === 'go' ? Math.max(2, S.v + (S.x - S.w / 2 - L.wake - 5) * 1.6) : held ? 1.5 : L.breath.out && !L.breath.done && !p.on ? Math.min(chase(g), Math.max(2, p.vx * .8)) : wait ? Math.min(3, g * .4) : chase(g);
  L.lead = clamp((g - 7) / 13, 0, 1); if (L.lead > (L.ahead ? .12 : .25) !== !!L.ahead && S.st !== 'go') { L.ahead = !L.ahead; run.emit(L.ahead ? 'leadOn' : 'leadOff', { x: p.x, y: p.y }); }
  L.fv += clamp(want - L.fv, -60 * dt, 24 * dt); L.wake = L.off ? L.wake + 14 * dt : Math.min(L.wake + L.fv * dt, Math.max(L.wake, (S.st === 'rest' ? S.x0 : L.tip.x) - 8));   // the plate waits for you, and so does the very end of him
  for (; L.gone < L.road.length - 1 && L.road[L.gone].x1 < L.wake; L.gone++) { const f = L.road[L.gone]; if (!f.live) continue; f.live = false; f.off = run.time; if (p.on === f) p.on = null; run.emit('peel', { f, x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 }); }
  for (const s of L.spires) if (s.f?.live && s.f.x1 - 3 < L.wake) { s.f.live = false; s.st = 'off'; s.off = run.time; if (p.on === s.f) p.on = null; }
  // It has caught up: it throws him on, over whatever comes next.
  if (g < .9 && p.st !== 'recover' && p.st !== 'down' && !L.fling && !L.off && S.st !== 'go') {
    if (!run.flags.shockCaught) { run.flags.shockCaught = true; run.shake(p.x, p.y, .7); p.grace = Math.max(p.grace, .8); } else { spare(run); run.hurt(1, L.wake, p.y, 'collapse'); }
    run.emit('caught', { x: p.x, y: p.y }); if (p.hp > 0) toss(run, L); }
}
function toss(run, L) {
  const p = run.p, f = firm(L, Math.max(p.x, L.wake) + 7); if (!f) return;
  const x = f.x0 + 1.8, y = f.y0, vy = 23, h = p.y - y, t = (vy + Math.sqrt(Math.max(1, vy * vy + 2 * 62 * h))) / 62; p.on = null; p.st = 'air'; p.stT = 0; p.vy = vy; p.hurtT = 0; p.spin = .42; L.fling = { x, end: run.time + t };
}
function sinks(run, L, dt) {   // a plate on its last bolt: it lets go under you, and doesn't come back
  const p = run.p; for (const f of L.weak) { if (!f.live) continue; if (p.on === f && !f.wear) { f.wear = dt; run.emit('creak', { x: (f.x0 + f.x1) / 2, y: f.y0 }); } else if (f.wear) f.wear += dt; if (f.wear > f.sinks) { f.live = false; f.off = run.time; if (p.on === f) p.on = null; run.emit('peel', { f, x: (f.x0 + f.x1) / 2, y: f.y0, soft: true }); } }
}

// ------------------------------------------------------------------ the spires
const FELL = 1.2;
function spires(run, L, dt) {
  const p = run.p;
  for (const s of L.spires) {
    if (s.st === 'up' && s.x - p.x < clamp(p.vx, 8, 18) * (FELL + .1) && p.x < s.x + 6) { s.st = 'down'; s.kick = !!s.ramp && L.ahead; if (s.kick) s.to = s.ramp; run.emit('spireGo', { x: s.x, y: s.y, l: s.l, kick: s.kick }); }
    if (s.st === 'down') {
      s.t += dt; const k = Math.min(1, s.t / FELL), a = Math.PI / 2 + (s.to - Math.PI / 2) * k ** 2.6; s.w = (a - s.a) / dt; s.a = a; lay(run, s);
      if (k >= 1) { s.st = 'lies'; s.w = 0; run.emit('spireHit', { x: s.x + s.l, y: s.y + Math.sin(s.to) * s.l, l: s.l }); run.shake(s.x + s.l * .7, s.y, .7); }
    }
  }
}
// Off the end of a tower that has jammed halfway: that's a ramp.
function ramps(run, L) { const p = run.p; for (const s of L.spires) if (s.kick && s.st === 'lies' && p.on === s.f && p.x > s.f.x1 - 1.1 && p.vx > 4) { s.kick = false; p.on = null; p.st = 'air'; p.stT = 0; p.vy = 16; p.vx = Math.max(p.vx, 19); p.flat = .5; p.slide = 0; p.air = p.airDash = 1; p.cutable = false; p.spin = .42; run.emit('ramp', { x: p.x, y: p.y }); run.score += 500 * (1 + run.diagnosis); } }
function lay(run, s) { const f = s.f, on = s.a < .5; f.live = on; if (on) run.T.place(f, s.x, s.y, s.x + Math.cos(s.a) * s.l, s.y + Math.sin(s.a) * s.l); f.dx = 0; if (!on) f.dy = 0; }

// ------------------------------------------------------------------
function begin(run, L) {
  const T = run.T, p = run.p; L.began = true; L.from = p.x; L.n = 0; L.due = null; L.stage = 0; L.rest = 0; L.falls = 0; L.gone = 0; L.fling = null; run.flags.quiet = true; run.flags.still = false;   // no remarks: he's busy. And from here on things hurt again
  L.road = T.floors.filter(f => f.road).sort((a, b) => a.x0 - b.x0); L.weak = L.road.filter(f => f.sinks);
  for (const s of L.spires) { s.f = T.addDriven('floor', { x0: s.x, y0: s.y, x1: s.x + s.l, y1: s.y, bridge: true }); s.f.live = false; if (s.x < p.x) { s.a = s.to; s.st = 'lies'; lay(run, s); s.f.dy = 0; } }   // it has been lying there: without the 0 it would go on carrying down whoever steps on it
  const S = L.slab; S.F = T.addDriven('floor', { x0: S.x0, y0: S.y0, x1: S.x0 + S.w, y1: S.y0 + S.m * S.w, slab: true }); S.st = p.x > S.x0 + 20 ? 'gone' : 'rest'; S.F.live = S.st === 'rest'; Object.assign(S, { v: 0, up: 0, upV: 0, dip: 0, dipV: 0, r: null, now: 0, t: 0 }); L.breath.at = p.x > L.breath.x1 - 5 ? -99 : null; L.breath.done = L.breath.at !== null;
  L.walls = L.road.filter((f, i) => i && f.x0 - L.road[i - 1].x1 > 2).flatMap(f => { const deep = WALL[L.parts.find(q => f.x0 >= q.x0 - .1 && f.x0 < q.x1 - .1)?.name]; if (!deep) return []; const y1 = Math.min(f.y0, f.y0 + (f.y1 - f.y0) * .7 / (f.x1 - f.x0)) - .04, b = T.addDriven('block', { x0: f.x0 + .02, x1: f.x0 + .7, y0: f.y0 - deep, y1 }); b.of = f; return [b]; });
  if (run.flags.shockRun) run.flags.shockOnce = true; run.flags.shockRun = true; L.lead = 0; L.ahead = false;
  L.lash = L.road.filter(f => f.whip); for (const f of L.lash) { f.b0 = f.y0; f.b1 = f.y1; } L.crack = 0;
  if (p.x > 12) { while (L.legs[L.n] && (L.legs[L.n].at || L.legs[L.n].edge < p.x)) L.n++; L.falls = L.n; L.wake = p.x - 16; L.fv = 0; L.rest = run.time + .6; L.road.forEach(f => { if (f.x1 < L.wake) f.live = false; }); }
}
// Where the road is, roughly, below or above x.
export function line(L, x) { const S = L.slab; if (S && x > S.x0 && x < S.end + 5) return track(S, x); const R = L.road || L.floors; let a = R[0]; for (const f of R) { if (f.x0 > x) return a.x1 >= x ? a.y0 + (a.y1 - a.y0) * clamp((x - a.x0) / (a.x1 - a.x0), 0, 1) : a.y1 + (f.y0 - a.y1) * (x - a.x1) / (f.x0 - a.x1); a = f; } return a.y1; }

// ------------------------------------------------------------------ the breath
// Between the ribs it comes up and takes whoever is in the air along, as far as the next one, and no further.
function lift(L, p, dt) {
  if (p.st !== 'air' || p.dive) return; const q = L.breath.holes.find(h => p.x > h[0] - .2 && p.x < h[1] + .2); if (!q) return; if (q[3]) { if (p.vy < -15) p.vy = -15; return; }   // and behind the last one it lets him down gently
  const more = L.breath.more || 0, k = clamp((q[2] + 4.4 + 4.6 * more - p.y) / 4, 0, 1); if (more && p.vx > 6) p.vx = Math.max(p.vx, 11.5 + 5 * more), p.flat = Math.max(p.flat, .2); if (!k) return; p.vy += (p.vy > 0 ? 60 : 67.2) * Math.min(1, k * 1.6) * dt; p.vy += ((12 + 5 * more) * k - p.vy) * Math.min(1, 6 * dt); p.air = 1; p.airDash = 1;
}
// The lungs are round and golden and look as if they'd hold. So they do, a little: they throw him back up.
function soft(run, L) { const p = run.p, B = L.breath; if (p.st !== 'air' || p.vy > 0 || p.x < B.x0 - 8 || p.x > B.x1 - 7) return; if (p.y > line(L, p.x) - 3.3) return; p.vy = 23; p.air = p.airDash = 1; p.dive = false; p.cutable = false; run.emit('lungBounce', { x: p.x, y: p.y }); }
function breath(run, L, dt) {
  const B = L.breath, p = run.p, t = run.time; if (B.done) return;
  if (B.at === null) { if (p.x > B.holes[0][0] - 14) { B.at = t + 1.2; run.emit('breathTell', { x: B.holes[0][0], y: B.holes[0][2] }); } return; }
  if (t < B.at) return; if (!B.out) { B.out = true; B.more = L.ahead ? Math.max(.4, L.lead) : 0; run.emit('breathOut', { x: p.x, y: p.y }); run.shake(p.x, p.y, .5); } lift(L, p, dt);
  if (!B.said && t > B.at + 1.1) { B.said = true; run.emit('say', { id: 'shock_falling' }); }
  if (p.x > B.x1 + 9) { B.done = true; run.emit('breathEnd', { x: p.x, y: p.y }); }
}

// ------------------------------------------------------------------ the plate
// Its way down, as a smooth line.
function way(x0, y0) {
  const P = WAY, out = [], m = j => { const q = P[Math.max(0, j - 1)], z = P[Math.min(P.length - 1, j + 1)]; return (z[1] - q[1]) / (z[0] - q[0]); };
  for (let i = 0; i < P.length - 1; i++) { const [ax, ay] = P[i], [bx, by] = P[i + 1], w = bx - ax, n = Math.ceil(w / 2); for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([x0 + ax + w * t, y0 + (2 * t3 - 3 * t2 + 1) * ay + (t3 - 2 * t2 + t) * w * m(i) + (3 * t2 - 2 * t3) * by + (t3 - t2) * w * m(i + 1)]); } } return out;
}
// How high it is with its middle at x: along the shell, and past the rim through the air.
export function track(S, x) {
  const P = S.pts, a = P[0], z = P.at(-1); if (x <= a[0]) return a[1] + (x - a[0]) * -.34; if (x >= z[0]) { const d = x - z[0]; return z[1] + .06 * d - .0085 * d * d; }
  let lo = 0, hi = P.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; P[m][0] <= x ? lo = m : hi = m; } const [ax, ay] = P[lo], [bx, by] = P[hi]; return ay + (by - ay) * (x - ax) / (bx - ax);
}
const pace = d => { let i = 1; while (i < SPEED.length - 1 && SPEED[i][0] < d) i++; const [a, u] = SPEED[i - 1], [b, v] = SPEED[i]; return u + (v - u) * clamp((d - a) / (b - a), 0, 1); };
function slab(run, L, dt) {
  const S = L.slab, p = run.p, T = run.T, f = S.F, x0 = S.pts[0][0]; S.now = run.time; if (S.st === 'gone') return;
  if (S.st === 'rest') { // as soon as he's well over it, with both feet or in the air: it has him, and he keeps the speed he came with
    if (p.x < S.x0 + 3.5 || p.st === 'recover') return; S.st = 'go'; S.t = 0; S.v = clamp(p.vx, 9, 17); p.vx -= S.v; S.dipV = -4; S.r = null; run.emit('slabGo', { x: S.x, y: track(S, S.x) }); run.shake(p.x, p.y, .6); }
  S.t += dt; S.v += clamp(pace(S.x - x0) - S.v, -8 * dt, 7 * dt); const step = S.v * dt; S.x += step; const h = () => S.w / 2, fall = L.due !== null && run.time >= L.due;
  if (!S.over && S.x > S.rim) { S.over = true; run.emit('slabRim', { x: S.x, y: track(S, S.x) }); }
  // Nothing weighs anything: the plate comes off the shell, and he comes off the plate. Then the blow puts everything back.
  if (fall && !S.over) { S.up += (1.5 - S.up) * Math.min(1, 3 * dt); S.upV = 0; } else if (S.up > 0) { S.upV -= 60 * dt; S.up += S.upV * dt; if (S.up <= 0) { S.up = S.upV = 0; S.dipV -= 7; run.emit('slabSlam', { x: S.x, y: track(S, S.x) }); run.shake(p.x, p.y, .5); } }
  const on = p.on === f; if (on && !S.on) S.dipV -= 4.5; S.on = on; S.dipV -= (220 * S.dip + 13 * S.dipV) * dt; S.dip += S.dipV * dt;
  const lean = clamp((track(S, S.x + 5) - track(S, S.x - 5)) / 10, -.6, .5); S.m += clamp(lean - S.m, -.9 * dt, .9 * dt); const y = track(S, S.x) + S.up + S.dip; T.place(f, S.x - h(), y - S.m * h(), S.x + h(), y + S.m * h()); f.dx = step;
  if (!on && ['air', 'dash'].includes(p.st)) p.x += step; p.safe.x = S.x; p.safe.y = y;
  marks(run, L, S);
  if (S.x >= S.end) { S.st = 'gone'; f.live = false; f.off = run.time; run.stop = Math.max(run.stop, .1); run.emit('slabEnd', { x: S.x, y }); run.shake(p.x, p.y, 1); p.y = Math.max(p.y, y + .2); toss(run, L); p.grace = Math.max(p.grace, 1); }
}
// What stands in its way: a torn fin to jump over, a cable to duck under. Being caught costs a tumble and no armor.
function marks(run, L, S) {
  const p = run.p, was = S.px ?? p.x; S.px = p.x;
  for (const q of S.marks) { if (q.done > 2) continue;
    if (!q.done && S.x > q.x - S.v * 1.25) { q.done = 1; run.emit('slabTell', { x: q.x, y: q.y, k: q.k }); }
    if (q.k === 'fin') { if (q.done === 1 && S.x + S.w / 2 > q.x) { q.done = 2; S.dipV += 3.5; run.emit('slabCut', { x: q.x, y: q.y }); }
      if (q.done === 2 && was < q.x && p.x >= q.x) { q.done = 3; if (p.st !== 'recover' && p.y < q.y - .12) trip(run, S, 13, 0, q); else over(run, q); }
      if (q.done === 3 && !q.split && q === S.marks[2]) { q.split = true; const d = (S.w - SLAB.short) / 2; run.emit('slabBreak', { x: S.x - S.w / 2 + d, y: track(S, S.x - 5), w: d * 2 }); S.w = SLAB.short; S.x += d; if (S.r !== null) S.r -= d; S.dipV += 5; } }
    else if (q.done === 1 && p.x > q.x - .9) { if (p.y + p.h > q.y + .05 && p.y < q.y + 4) { q.done = 3; trip(run, S, 7, -11, q); } else if (p.x > q.x + .8) { q.done = 3; over(run, q); } } }
}
function trip(run, S, up, back, q) { const p = run.p; p.on = null; p.st = 'air'; p.stT = 0; p.vy = up; p.slide = 0; p.cutable = false; if (back) p.hurtT = .24; else p.spin = .42; S.shove = back; run.shake(p.x, p.y, .4); run.emit('slabTrip', { x: p.x, y: p.y + 1, k: q.k }); }
function over(run, q) { run.score += 250 * (1 + run.diagnosis); run.heat = Math.min(3.99, run.heat + .1); run.emit('slabClear', { x: run.p.x, y: run.p.y + 1, k: q.k }); }
// After his own step: he can walk about on it, a little less the faster it goes, and its ends are soft.
function grip(run, L, dt) {
  const S = L.slab, p = run.p; if (S.st !== 'go') return; const c = S.x, r = p.x - c, was = S.r ?? r, e = S.w / 2 - 1.2, soft = 1 - Math.exp(-9 * dt), free = p.st === 'dash' ? 99 : 0; let q = clamp(r, was - (free || 7) * dt, was + (free || Math.min(4.5, 1 + S.t * 7)) * dt);
  if (q > was) q = Math.min(q, was + Math.max(0, e - was) * soft * 2); else q = Math.max(q, was + Math.min(0, -e - was) * soft * 2); if (was > e) q = Math.min(q, was + (e - was) * soft); if (was < -e) q = Math.max(q, was + (-e - was) * soft);
  if (S.shove) { q = Math.max(-e, q + S.shove * dt); S.shove = Math.abs(S.shove) < .2 ? 0 : S.shove * Math.exp(-5 * dt); } p.x = c + q; S.r = q; const top = run.T.height(S.F, p.x);
  if (p.on === S.F) p.y = top; else if (p.y < top - .25 && p.vy <= 0 && p.st !== 'recover' && p.st !== 'down') { p.y = top; p.on = S.F; p.st = 'ground'; p.vy = 0; p.air = p.airDash = 1; p.dive = false; run.emit('landHard', { x: p.x, y: p.y, v: 20 }); }   // there's nothing under it he could want
  else if (p.y > top + 9 && p.vy > 0) p.vy = 0;
}
// Down means duck, whichever way he leans, and a jump is a jump: nobody drops through it.
const steer = (S, i) => S.st !== 'go' || !(i.y < -.4) ? i : i.jump ? { ...i, y: 0 } : { ...i, x: 0 };

// ------------------------------------------------------------------ the tail
// With nothing left to stand on, it whips: the further out, the more.
function lash(run, L, dt) {
  if (L.falls < LEG.legs) return; const T = run.T, a = L.lash[0].x0, w = L.tip.x - a; L.crack = Math.min(1, L.crack + dt / 1.2);
  const at = x => { const u = (x - a) / w; return 2.1 * u * u * L.crack * Math.sin(run.time * 3.4 - u * 2.6); }; for (const f of L.lash) if (f.live) T.place(f, f.x0, f.b0 + at(f.x0), f.x1, f.b1 + at(f.x1)); L.tip.y = L.lash.at(-1).b1 + at(L.tip.x);
}
// The last button in the game is jump, and there's time for it: everything slows down as he gets to the end. Who runs
// off it can still press it. Who doesn't at all, or stands about, is thrown by the tail as it cracks.
function last(run, L, input, dt) {
  const p = run.p, end = L.tip.x, press = input.jump && !p.held.jump, near = p.x > end - 9; if (L.off) {
    L.off += dt; p.on = null; p.st = 'air'; p.stT += dt; p.grace = 0; p.flat = L.own ? .5 : 0; p.vx = 15; p.vy -= 11 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (L.off > LEG.off) { run.slow = 1; fallen(run, true); run.ending.since = run.time; } return { x: 0, y: 0 }; }
  if (L.n < L.legs.length || p.x < end - 40) return input;
  L.wait = (L.wait || 0) + dt; if (!L.told && p.x > end - 26) { L.told = true; run.emit('tipTell', { x: end, y: L.tip.y }); }
  run.slow = p.x > end - 6 ? .42 : 1; if (press && p.x > end - 14) L.own = true; if (p.on && p.x < end - 14) L.own = false;
  const gone = p.x > end + .3 && !p.on;
  if (near && press && (p.on || p.coyote > 0 || gone) || gone && L.own || gone && p.y < L.tip.y - 2.6 || L.wait > 5.5) {
    L.off = dt; run.taken = true; run.slow = .3; const own = !!L.own && !p.on; p.on = null; p.st = 'air'; p.vy = own ? Math.max(p.vy, 15) : 23; p.vx = 15; p.x = Math.max(p.x, end - 9); if (!own) p.spin = .42; run.emit('lastLeap', { x: p.x, y: p.y, own }); return { x: 0, y: 0 }; }
  return input;
}

function step(run, input, dt) {
  const L = this, p = run.p, S = L.slab; if (run.ending) return ending(run, dt); if (!L.began) begin(run, L);
  for (const b of L.walls) b.live = b.of.live && !L.fling;
  downhill(p, dt); legs(run, L, dt); ramps(run, L); soft(run, L); breath(run, L, dt); slab(run, L, dt); collapse(run, L, dt); sinks(run, L, dt); spires(run, L, dt); lash(run, L, dt);
  // Whoever misses is set down on the far side, never where it's coming apart. And it's never the end.
  run.arenaKill = L.off || S.st === 'go' ? -1e9 : line(L, p.x) - 13;
  if (S.st !== 'go' && (p.st === 'air' || p.st === 'recover')) { const f = p.st === 'air' && firm(L, Math.max(p.x - .5, (L.wake ?? -99) + 8)); if (f) { p.safe.x = f.x0 + 1.8; p.safe.y = run.T.height(f, p.safe.x); } if (p.y < run.arenaKill + 1.5) spare(run); }
  if (L.fling) { if (p.on || p.st !== 'air' || run.time > L.fling.end) L.fling = null; else p.vx = clamp((L.fling.x - p.x) / Math.max(.05, L.fling.end - run.time), -20, 24); }
  return last(run, L, steer(S, input), dt);
}
function danger(run, x, y, t) {
  const L = this, S = L.slab; if (S?.st === 'go') { for (const q of S.marks) if (q.done && q.done < 3 && Math.abs(x - q.x) < .9) { if (q.k === 'fin' ? y - .85 < q.y : y + .85 > q.y && y - .85 < q.y + 4) return .7; } return 0; }
  if (L.told && !L.off && x > L.tip.x - 9 && x < L.tip.x + .5 && y < line(L, L.tip.x) + 3.4) return .7;   // it's about to crack: off it, by the one way there is
  return L.wake !== null && x < L.wake + L.fv * t + 2 ? .8 : 0;
}
function tick(run, dt) { if (!run.ending) grip(run, this, dt); }
