import { clamp, lerp, smooth, hypot } from '../../core/math.js';
import { dropCell } from '../cells.js';

// THE HAND. A palm on springs with five IK fingers, driven by short scripts.
// Everything is in hull space: x along the path, y up, d out of the wall.
// The hand's own axes: F toward the knuckles, U out of its back, S = F x U,
// toward the little finger. The view draws exactly these joints.
const DT = 1 / 120;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

// Metres. side and fwd place the big knuckle on the palm; len is the three segments.
export const FINGERS = [
  { name: 'index', len: [7.6, 5.4, 4.9], w: 3, side: -5.4, fwd: 12.4 },
  { name: 'middle', len: [8.3, 5.9, 5.1], w: 3.2, side: -1.75, fwd: 13.1 },
  { name: 'ring', len: [7.8, 5.5, 4.9], w: 3, side: 1.9, fwd: 12.6 },
  { name: 'little', len: [6.5, 4.7, 4.3], w: 2.6, side: 5.3, fwd: 11.2 },
  { name: 'thumb', len: [7.6, 6.6, 5.4], w: 3.5, side: -6.2, fwd: 3.4 },
];
// Health: four knuckles, whatever you land during the rake, then the valve in
// thirds. A finger tears itself free after FLINCH damage, so a big gun shortens
// the fight without skipping it.
const KNUCKLE = 140, RAKE = 260, VALVE = 600, FLINCH = 85;

export const hand = {
  start(run, o) {
    const m = o.map, A = m.faces[0], cx = A.x0 + 22, tries = run.flags.hand || 0;
    run.flags.hand = tries + 1;
    // It gets a little easier each time you lose, and it skips the entrance.
    const ease = Math.max(.7, 1 - tries * .1), K = KNUCKLE * ease, W = VALVE * ease, HP = K * 4 + RAKE + W;
    const b = {
      name: 'THE HAND', hp: HP, max: HP, K, W, gates: [W * .66, W * .33], tries, hitT: -9, care: {}, open: 0, t: 0, map: m, phase: 'arrive', done: false, view: 6, focus: { x: cx, y: A.y + 7, k: .25 },
      O: [cx + 50, A.y + 14, 24], V: [0, 0, 0], F: [0, -1, -.05], U: [0, 0, 1], G: [0, .97, .25], S: [-1, 0, 0], X: [0, 0, 1],
      to: { O: [cx + 6, A.y + 58, 34], F: [0, -1, -.05], U: [0, 0, 1], G: [0, .97, .25] }, hz: 2.4, turn: 3, roll: 0, curl: .3, spread: 1,
      dark: 0, strain: 0, tremor: 0, buck: 0, thrown: 0, valve: 0, venting: 0, front: null, ry: A.y, aboard: false, rolled: 0, floors: [], n: 0,
    };
    b.f = FINGERS.map((q, i) => ({ ...q, i, T: [cx, A.y + 44, 28], V: [0, 0, 0], C: [0, -1, 0], N: [0, 0, 1], to: null, mode: 'free', hz: 6, k: 0, strain: 0, warn: 0, eta: 0, wound: 0, hp: K, J: null, limp: 0, jolt: 0, tuck: 1, short: 1, slid: 1, mid: 1, took: 0 }));
    // What the gun can touch: a knuckle and a body for each finger, and the valve.
    for (const f of b.f) f.knuckle = run.addFoe('part', 0, 0, { w: 3.6, h: 3.6, hw: 1.8, touch: 0, weak: true, ghost: true, boss: b, shape: (...a) => disc(f.J[1][0], f.J[1][1], f.w * .62, ...a), onHit: (r, q, n) => hitKnuckle(r, b, f, n) });
    b.wheel = run.addFoe('part', 0, 0, { w: 4.4, h: 4.4, hw: 2.2, touch: 0, weak: true, ghost: true, boss: b, shape: (...a) => disc(b.Y[0], b.Y[1], 2.2, ...a), onHit: (r, q, n) => { harm(r, b, n * 1.1 * tired(b)); b.jolt = 1; } });
    // Its palm is armour: a spark and a ricochet, no harm, and nothing that finds its own way goes looking for it.
    b.palm = run.addFoe('part', 0, 0, { w: 12, h: 12, hw: 6, touch: 0, armor: true, dull: true, hidden: true, ghost: true, boss: b, guard: () => true, shape: (...a) => slab(b, ...a) });
    for (const f of b.f) f.body = run.addFoe('part', 0, 0, { w: 3, h: 3, hw: 1.5, touch: 0, armor: true, ghost: true, boss: b, shape: (...a) => limb(f, ...a), onHit: (r, q, n) => { const k = n * .1; if (b.phase === 'scratch' && !f.wound) f.hp -= k; harm(r, b, k); } });
    // Three ramps a finger, and the ridge from the big knuckle to the forearm.
    for (let i = 0; i < 15; i++) b.floors.push(run.T.addDriven('floor', { x0: 0, x1: 1, y0: -999, y1: -999, live: false, mv: {}, hand: true, finger: i < 12 ? i / 3 | 0 : -1, seg: i < 12 ? i % 3 : i - 12 }));
    b.gate = Object.fromEntries(run.T.blocks.filter(q => q.hand).map(q => [q.hand, q]));
    drive(b, DT);
    b.script = play(run, b);
    return b;
  },

  step(run, b, dt) {
    b.t += dt;
    if (b.goal) { const f = b.focus, g = b.goal, k = Math.min(1, dt * 2.1); f.x += (g.x - f.x) * k; f.y += (g.y - f.y) * k; f.k += (g.k - f.k) * k; f.ky = (f.ky ?? f.k) + ((g.ky ?? g.k) - (f.ky ?? f.k)) * k; }
    if (!b.done || !b.script.over) { if (b.script.next().done) b.script.over = true; }
    drive(b, dt);
    contact(run, b, dt); if (b.thrown && (run.p.on || run.p.st !== 'air')) b.thrown = 0;
    if (b.done && run.p.x > b.map.exit && run.p.st !== 'down' && !run.won) run.won = true;
    if (run.out?.gone && b.script.over) shut(run, b, dt);
  },

  // For the bot: a shadow on the deck and how long it has left, and the claw line.
  danger(run, b, x, y, t) {
    let k = 0;
    for (const f of b.f) {
      if (b.phase === 'rake' || !f.aim || f.soft || !(f.warn > .15 || f.mode === 'slam')) continue;
      if (Math.abs(x - f.aim[0]) > 2.5 || y < f.aim[1] - 1 || y > f.aim[1] + 12) continue;
      const when = f.mode === 'slam' ? (1 - f.k) * f.time : f.eta;
      if (t > when - .1 && t < when + .16) return 1;
      if (t > when - .5 && t < when) k = Math.max(k, .15);
    }
    // The lit strip in a corner: a claw lands at the gate end and drags across it.
    if (b.strip) { const q = b.strip, lo = Math.min(q.x0, q.x1) - 1.9, hi = Math.max(q.x0, q.x1) + 1.9;
      if (x > lo && x < hi && y < q.y + 2.4) for (const e of [-.08, 0, .08]) { const c = claw(q, t - q.eta + e); if (c !== null && Math.abs(c - x) < 1.9) return 1; }
      if (x > lo && x < hi && y < q.y + 6 && t < q.eta + SWEEP) k = Math.max(k, 3.4 * clamp((x - q.x1) / (q.x0 - q.x1), 0, 1)); }   // steeper toward the wall, the way the lights run
    // Lifted claws are about to come down again: that lands on whoever is behind the line.
    if (b.leap && t > b.leap.t - .05 && x < b.leap.x + 1.5) return 1;
    if (b.front !== null && b.raking) { const edge = b.front + (b.raking === 1 ? b.v * t : 0) + 1.5; if (x < edge) return 1; if (x < edge + 2.5) k = Math.max(k, .3); }
    return k;
  },
  // Where a person fights: out on the floor, a few metres from the knuckle that's
  // showing. (Left alone the bot heads for the exit and stands at the gate.)
  stand(run, b) {
    if (b.phase !== 'scratch') return null; const A = b.map.faces[0], f = b.f.find(f => f.strain > .9);
    if (f) { const x = f.J[1][0]; b.spot = clamp(x + (x > A.x0 + 23 ? -6 : 6), A.x0 + 9, A.x0 + 37); } return { x: b.spot || A.x0 + 23, y: A.y };
  },
};

// ---- the fight ------------------------------------------------------------

function* play(run, b) {
  yield* arrive(run, b);
  b.phase = 'scratch'; b.since = b.t; yield* scratch(run, b);
  b.phase = 'rake'; yield* rake(run, b);
  b.phase = 'pinch'; b.since = b.t; yield* pinch(run, b);
  b.phase = 'die'; yield* die(run, b);
}
// Do fn(k from 0 to 1, seconds) every step for t seconds. fn returns true to stop early.
function* hold(t, fn) { for (let s = 0; s < t; s += DT) { if (fn && fn(s / t, s)) return true; yield; } return false; }
// How far ahead of you it aims, in seconds. At first, just keep running.
const lead = run => Math.min(.2, .06 + run.diagnosis * .07);
// Slower when you're nearly done for, and for a moment after a blow in the first act.
const sore = (b, t) => b.phase === 'scratch' && b.t - b.hitT < t;
// Four plates or more, and you've had your first taste: no more allowances in a corner.
const hot = (run, b) => run.p.hp >= 4 && b.hitT > 0;
const pace = run => 1 - run.diagnosis * .05 + (run.p.hp <= 2 ? .25 : sore(run.boss, 5) ? .2 : 0);
const place = (b, O, F, U, G, hz = 3, turn = 3) => { b.to.O = O; if (F) b.to.F = norm(F); if (U) b.to.U = norm(U); if (G) b.to.G = norm(G); b.hz = hz; b.turn = turn; };
const DOWN = [0, -1, -.06], OUT = [0, .12, 1], UP = [.04, .97, .22];
// Fingers only bend toward the palm. So a hand that comes down on RIG turns its back the way its fingers
// bow: l is the side the palm is on, seen from the claws. x and y are where the big knuckle of f goes.
const TILT = .16, YAW = .62;
function over(b, f, x, y, l, hz, turn = 5) { const F = norm([-TILT * l, -1, -.02]), U = norm([-YAW * l, .1 + TILT * YAW, .8]), S = cross(F, U), O = add([x, y, 0], F, -f.fwd); place(b, [O[0] - S[0] * f.side, O[1] - S[1] * f.side, 3], F, U, UP, hz, turn); }

// The light goes, the gate drops, and four fingertips feel for you.
function* arrive(run, b) {
  const A = b.map.faces[0], p = run.p, y = A.y, g = b.gate.left;
  run.emit('handNear', { x: p.x, y: y + 10 }); b.curl = .3; b.turn = 9; let past = false;
  const sweep = u => { b.O = [lerp(A.x0 + 64, A.x0 - 72, u), y + 12 + 5 * u, 22]; b.V = [-60, 4, 0]; place(b, [...b.O], [-.97, -.22, -.1], [0, .1, 1], [.94, .3, .15], 3, 9); };
  sweep(0); b.F = b.to.F; b.X = b.to.U; b.G = b.to.G;
  // First it goes by outside, between you and the sky, close enough to feel.
  if (!b.tries) yield* hold(2.3, k => {
    sweep(k * (.62 + .38 * k)); b.dark = smooth(0, .3, k) * (1 - .6 * smooth(.7, 1, k)); run.shake(p.x, p.y, .015);
    if (!past && b.O[0] < p.x + 16) { past = true; run.emit('handPass', { x: p.x, y: p.y }); run.shake(p.x, p.y, .55); if (p.on) p.vx -= 7; for (const f of run.foes) if (!f.part && !f.dead) { if (f.k === 'killer') f.dead = f.lost = true; else run.slay(f); } }
    return k > .65;   // out of sight: don't leave you looking at a wall
  });
  // Then it comes down from above, right behind the gate.
  b.O = [A.x0 + 25, y + 47, 17]; b.V = [0, -34, 0]; b.F = norm(DOWN); b.X = norm(OUT); b.G = norm(UP); b.curl = .15; b.f.forEach(f => { f.T = [b.O[0] - f.side * 1.4, y + 27, 19]; f.V = [0, -34, 0]; });
  b.view = 10; place(b, [A.x0 + 24, y + 27, 7], DOWN, OUT, UP, 3.2);
  yield* hold(.24, k => { g.dy = -8.6 * k * k - g.py; g.py += g.dy; }); g.dy = 0; g.py = -8.6;
  if (p.x < g.x1 + .6) p.x = g.x1 + .7;
  run.emit('handGate', { x: (g.x0 + g.x1) / 2, y }); run.shake(g.x1, y, .5);
  yield* hold(b.tries ? .5 : .85, k => { b.dark = Math.max(.35, b.dark, smooth(0, .4, k) * .7 * (1 - k * .5)); });
  const c = clamp(p.x + 1, A.x0 + 15, A.x0 + 33);
  place(b, [c + 1, y + 26, 5], DOWN, OUT, UP, 3);
  for (const i of [3, 2, 1, 0]) { press(b, b.f[i], c + [9, 3.6, -3.4, -9.4][i], y, { soft: true, time: .16 }); yield* hold(.17); }
  if (!b.tries) { yield* hold(.35); run.emit('say', { id: 'hand_1' }); yield* hold(.55); }
  b.f.forEach(f => free(f));
}

// Phase 1. It drums on the ledges looking for you. A finger that lands sticks.
function* scratch(run, b) {
  const A = b.map.faces[0], p = run.p, left = () => b.f.slice(0, 4).filter(f => !f.wound);
  b.view = 10; b.poise = true; let n = 0;
  while (left().length && p.x < b.gate.right.x1 + 2) {
    const pool = left(), corner = p.x > b.gate.right.x0 - 5 || p.x < b.gate.left.x1 + 5, last = (pool.length < 4 || corner && n > 1 && p.hp > 3) && n % 4 !== 3, spare = b.f.slice(0, 4).filter(f => f !== pool[n % pool.length] && f.mode === 'free');
    if (b.camp > (hot(run, b) ? CAMP2 : CAMP) && fresh(b)) { yield* hook(run, b, A, pool); continue; }
    if (n % 3 === 2 && !(b.camp > CAMP2 && hot(run, b))) yield* roll(run, b, A);   // a roll spares the corners
    else yield* tap(run, b, A, pool[n % pool.length], n ? 1 : 1.4, last ? spare.find(f => f.wound) || spare[0] : null);
    n++;
  }
}
// It draws itself up first, out of your way, claw hanging over the mark. Then all of it comes down.
const rise = k => 6 * smooth(0, .35, k), fall = b => { b.V[1] -= 34; };
function steer(b, A, f, x, lean, up = 0) { over(b, f, clamp(x + lean * (f.len[0] + f.len[1]) * .84 + f.side, A.x0 + 6, A.x1 - 5) - f.side - 1.2 * lean, A.y + 26.5 + (f.i === 3 ? -1.5 : 0) - f.fwd + up, lean, 7); }
function* tap(run, b, A, f, slow, second) {
  const p = run.p, hurt = b.f.filter(q => q.wound).length, T = (1 - .09 * hurt) * pace(run) * slow; let x = p.x, lean = 1;
  // Backed against a gate? The first time it lands short and boxes you in, with its
  // knuckle in your face and its back for a ladder. So it does if you're hurting.
  // Otherwise a corner is no safer than anywhere else, and the hook comes on top.
  const L = b.gate.left.x1, G = b.gate.right.x0, side = p.x > G - 5 ? 1 : p.x < L + 5 ? -1 : 0, box = !b.boxed || p.hp <= 3 || sore(b, hot(run, b) ? 1 : 8) ? side : 0; if (box) b.boxed = true;
  run.emit('handTell', { x: p.x, y: A.y, f: f.i }); f.eta = T + .12;
  yield* hold(T, k => {
    if (k < .64) { x = box ? (box > 0 ? G - 5.4 : L + 5.4) : clamp(p.x + p.vx * lead(run), A.x0 + 6.4, A.x1 - 5.2); lean = x < A.x0 + 23 ? 1 : -1; }
    steer(b, A, f, x, lean, rise(k)); f.warn = k; f.aim = [x, A.y, 0]; f.hz = 9;
    f.to = [x + lean * 2.4, A.y + 9.5 + 3.5 * smooth(.3, .8, k), 3.6]; f.Ct = [-.2 * lean, -.95, -.2]; f.Nt = [-.7 * lean, .4, .5];
  });
  press(b, f, x, A.y, { lean }); steer(b, A, f, x, lean); b.hz = 9; fall(b);
  const f2 = second || null; let done2 = false;
  yield* hold(3.2, (k, s) => {
    if ((f.wound || f.took >= FLINCH) && f.mode === 'stuck' && s > .3) return true;
    if (!f2 && s > 1.2 && b.camp > CAMP2 && hot(run, b) && fresh(b)) return true;   // still in that corner? Out it comes, for the hook
    // Angrier: a hurt finger flails at you while you work on this one, and in a
    // corner any finger will. Not when you're nearly done for.
    if (f2 && s > .75 && !done2 && p.hp > 2 && fresh(b)) { if (!f2.warn) run.emit('handTell', { x: p.x, y: A.y, f: f2.i }); const u = Math.min(1, (f2.warn || 0) + DT); if (u < .6) x = clamp(p.x + p.vx * lead(run), A.x0 + 6.4, A.x1 - (box || p.hp <= 3 ? 7 : 5.2)); f2.warn = u; f2.eta = (1 - u) + .13; f2.aim = [x, A.y, 0]; f2.hz = 9; f2.to = [x, A.y + 11, 4.5]; f2.Ct = [0, -.95, -.25]; f2.Nt = [0, .3, .9]; if (u >= 1) { done2 = true; press(b, f2, x, A.y, { lean: Math.sign(b.O[0] - f2.side - x) || 1, time: .13 }); } }
    return s > (box && b.lesson ? 1.5 : 2.4 - .15 * hurt) + (f.rider ? .9 : 0);
  });
  if (f.rider) { p.vy = 17; p.on = null; p.st = 'air'; p.stT = 0; p.air = 1; run.emit('handFlick', { x: p.x, y: p.y }); }
  free(f); if (f2) free(f2);
  yield* hold(.22);
}
// Make a corner your home and a finger comes for you there: its claw screeches
// down the gate behind you, lands, and rakes the whole corner clean. The strip it
// will cross lights up first. Run out ahead of it, or jump the claw; then it's
// stuck in the deck with its knuckle showing.
const CAMP = 3.2, CAMP2 = 1.7, SWEEP = .62, REACH = 10.4;
const claw = (q, s) => s < 0 || s > SWEEP ? null : lerp(q.x0, q.x1, smooth(0, 1, s / SWEEP * .5 + .5 * (s / SWEEP) ** 2));
function* hook(run, b, A, pool) {
  const p = run.p, side = p.x > A.x0 + 23 ? 1 : -1, G = side > 0 ? b.gate.right.x0 : b.gate.left.x1, T = 1.2 * pace(run);
  const f = pool.reduce((a, q) => (q.side * side < a.side * side ? q : a)), q = b.strip = { x0: G - side * 1.2, x1: G - side * REACH, y: A.y, side, k: 0, eta: T + .12, on: 0 };
  b.camp = 0; run.emit('handScrape', { x: G, y: A.y, side, f: f.i, t: T }); f.eta = q.eta;
  const above = (x, up = 0) => over(b, f, clamp(x - side * 8 + f.side, A.x0 + 6, A.x1 - 5) - f.side + 1.5 * side, A.y + 25.5 - f.fwd + up, -side, up ? 7 : 9);
  yield* hold(T, k => {
    above(q.x0, rise(k)); q.k = f.warn = k; q.eta = Math.max(0, q.eta - DT); f.hz = 11; f.aim = null;
    f.to = [q.x0 + side * .5, A.y + 13.5 - 5.5 * smooth(.15, .95, k), .5 + .6 * (1 - k)]; f.Ct = [.2 * side, -.97, -.1]; f.Nt = [.7 * side, .4, .5];
  });
  press(b, f, q.x0, A.y, { C: [.1 * side, -.99, -.05], line: [.3 * side, -.95, -.05], N: [.7 * side, .5, .4], time: .12 }); fall(b);
  yield* hold(.13, () => { above(q.x0); q.eta = Math.max(0, q.eta - DT); });
  run.emit('handSweep', { x: q.x0, y: A.y, side, f: f.i }); q.eta = 0; q.on = 1; let hit = f.done;
  yield* hold(SWEEP, (k, s) => {
    q.eta = -s; const x = claw(q, s) ?? q.x1; f.aim[0] = x; above(x + side * 2); run.shake(x, A.y, .012);
    if (!hit && Math.abs(p.x - x) < 1.5 && p.y < A.y + 1.9 && !p.on?.hand) { hit = true; swat(run, b, x + side, A.y); }
  });
  b.strip = null; if (hit) { b.camp = b.lesson ? 1 : -4; b.lesson = true; }   // the first time, you get a while to act on it
  yield* hold(2.6, (k, s) => (f.wound || f.took >= FLINCH) && s > .3 || s > (hot(run, b) && b.camp > 1 ? 1.1 : 1.9) + (f.rider ? .7 : 0));
  if (f.rider) { p.vy = 17; p.on = null; p.st = 'air'; p.stT = 0; p.air = 1; run.emit('handFlick', { x: p.x, y: p.y }); }
  free(f); yield* hold(.2);
}
// Little finger to index, or back again. Stand in a gap or jump the beat.
function* roll(run, b, A) {
  const p = run.p, dir = p.x < A.x0 + 23 ? -1 : 1, F = b.f.slice(0, 4), order = dir > 0 ? [3, 2, 1, 0] : [0, 1, 2, 3], T = 1.05 * pace(run); let c = p.x;
  run.emit('handRoll', { x: p.x, y: A.y }); order.forEach((i, n) => { b.f[i].eta = T + .12 + n * .19; });
  // A roll always leaves a pocket at each gate: against the wall is a safe place to wait it out.
  const at = i => c + [8.2, 2.8, -2.6, -8][i] + 1.5 * dir;
  yield* hold(T, k => {
    if (k < .6) c = clamp(p.x + p.vx * lead(run), A.x0 + 17, A.x1 - 17.4);
    over(b, { fwd: 12.4, side: 0 }, c + 5 * dir, A.y + 13.6 + rise(k), dir, 7);
    for (const f of F) { const x = at(f.i), w = Math.sin(k * 14 - order.indexOf(f.i) * 1.1); f.warn = k; f.aim = [x, A.y, 0]; f.hz = 9; f.to = [x, A.y + 9.5 + w * 1.4 + 2 * k, 4]; f.Ct = [0, -.93, -.3]; f.Nt = [0, .4, .9]; }
  });
  over(b, { fwd: 12.4, side: 0 }, c + 5 * dir, A.y + 13.6, dir, 9); fall(b);
  for (const i of order) { press(b, b.f[i], at(i), A.y, { lean: Math.sign(b.O[0] - b.f[i].side - at(i)) || 1, time: .12 }); yield* hold(.19); }
  yield* hold(2.3, (k, s) => s > 1.75 || F.every(f => f.wound || f.took >= FLINCH));
  F.forEach(free); yield* hold(.3);
}

// Phase 2. Claws in, and it drags. Run. When it snags, turn and shoot.
function* rake(run, b) {
  const [A, B, C, D] = b.map.faces, p = run.p, G = b.gate.right;
  b.poise = false; run.emit('handPhase', { n: 2 }); b.f.forEach(f => { free(f); f.hz = 6; });
  // Recoil, then backhand the gate open on the way past.
  place(b, [clamp(p.x, A.x0 + 12, A.x1 - 12), A.y + 31, 13], DOWN, OUT, UP, 5); b.curl = 1; b.tremor = 1;
  yield* hold(.75); run.emit('say', { id: 'hand_2' }); b.tremor = 0;
  place(b, [A.x1 - 9, A.y + 19, 5], [.55, -.8, -.1], OUT, [-.35, .9, .25], 6, 6);
  yield* hold(.62);
  smash(run, G); run.shake(G.x0, A.y + 4, .8); b.V = [-22, 6, 10];
  yield* hold(.25);
  b.curl = .12; b.view = 10;
  b.front = clamp(p.x - 17, A.x0 - 1, A.x0 + 22); b.ry = p.y; b.raking = 0; b.v = 0;
  yield* hold(1.05, k => { grip(b, smooth(.55, 1, k) - 1, 5); watch(b, p); b.f.forEach(f => f.warn = k); });
  b.raking = 1; run.emit('handHook', { x: b.front, y: b.ry }); run.shake(b.front, p.y, .6); b.f.forEach(f => f.warn = 0);
  const snags = [B.x0 + 9.6, C.x0 + 9.6], leaps = [B.x0 + 22, C.x0 + 20, D.x0 + 6], end = D.x0 + 20;
  // Quicker than the claws? The chase ends when you set foot on the last deck.
  b.home = D.x0 + 23;
  while (b.front < end && p.x < b.home) {
    if (snags.length && b.front >= snags[0]) { snags.shift(); yield* snag(run, b); }
    if (leaps.length && b.front >= leaps[0]) { leaps.shift(); if (!(b.slow > 0)) yield* leap(run, b); }
    const gap = p.x - b.front, want = b.slow > 0 ? 2.5 : clamp(10 + (gap - 7.6) * .7, 5.6, gap > 16 ? 24 : 17);   // never lets you out of its sight
    b.slow = Math.max(0, (b.slow || 0) - DT); b.v += clamp(want - b.v, -40 * DT, 13 * DT);
    b.front += b.v * DT; grip(b, 0, 9); watch(b, p);
    yield;
  }
  b.raking = 0; b.v = 0;
}
// It lifts its claws and comes down again right at your heels.
function* leap(run, b) {
  const p = run.p, x = b.front; b.raking = 0; let to = x; run.emit('handLunge', { x: p.x, y: p.y });
  yield* hold(.55, k => { b.f.forEach((f, i) => { if (i < 4) f.warn = k; }); if (k < .7) to = clamp(p.x + p.vx * .1 - 3.4, x + 3, x + 13); b.leap = { x: to, t: .55 * (1 - k) }; b.front = lerp(x, to, smooth(.2, 1, k)); grip(b, -Math.sin(k * Math.PI) * .8, 12); watch(b, p); });
  b.leap = null; b.f.forEach(f => f.warn = 0); b.raking = 1; b.v = 3; run.emit('handHook', { x: b.front, y: b.ry }); run.shake(b.front, p.y, .75);
}
function* snag(run, b) {
  const goal = (b.got || 0) + 125, p = run.p;
  b.v = 0; b.raking = 2; run.emit('handSnag', { x: b.front, y: b.ry }); run.shake(b.front, b.ry, .7);
  const won = yield* hold(3.1, k => { b.tug = k; for (let i = 0; i < 4; i++) b.f[i].strain = 1; grip(b, 0, 9); watch(b, p); return b.got >= goal && k > .15 || p.x > b.home || p.x - b.front > 24 && k > .3; });
  for (let i = 0; i < 4; i++) b.f[i].strain = 0;
  if (won && b.got >= goal) { // It lets go to shake the pain out. You get a head start.
    run.emit('handYelp', { x: b.front, y: b.ry }); run.shake(b.front, b.ry, .8); b.V = [-14, 5, 16]; b.raking = 0;
    yield* hold(1, k => { grip(b, -Math.sin(k * Math.PI), 7); watch(b, p); });
    run.emit('handHook', { x: b.front, y: b.ry });
  } else run.emit('handFree', { x: b.front, y: b.ry });
  b.raking = 1; b.tug = 0;
}
// Keep both of them in frame: claws on the left, RIG and the way out on the right.
const watch = (b, p) => { b.focus = { x: Math.max(b.front + 5.5, p.x - 14), y: b.ry + 2.5, k: .85, ky: .3 }; };
// Claws in the wall at the front line, palm trailing. lift: -1 clear of the hull.
function grip(b, lift, hz) {
  const x = b.front, y = b.ry + 1.5, up = -lift, n = b.t * 31, tug = b.tug ? Math.sin(b.t * 50) * .25 * b.tug : 0;
  place(b, [x - 20.5 - up * 5 + tug * 3, y + 2.6 + up * 3, 5.6 + up * 7], [.985, -.1, -.14], [.05, .16, 1], [-.86, .3, .42], 7, 6);
  const T = [[-1.4, 8], [0, 3], [-.9, -2], [-3, -6.8], [-8, 12.4]];
  b.f.forEach((f, i) => {
    f.hz = hz + 6; f.to = [x + T[i][0] + up * 2 + Math.sin(n + i * 2) * .12 * (b.raking || 0) + tug, y + T[i][1], -1.7 + up * 9];
    f.Ct = i === 4 ? [.7, -.35, -.7] : [.5, -.06, -.86]; f.Nt = i === 4 ? [.1, .7, .8] : [0, .12, 1];
  });
}

// Phase 3. Thumb and finger. Get on, get up the wrist, break the valve.
function* pinch(run, b) {
  const D = b.map.faces[3];
  run.emit('handClang', { x: b.front, y: b.ry }); run.shake(b.front, b.ry, .8);
  // Whatever it hadn't torn up yet comes away as it kicks off. There's no going back.
  for (const o of run.T.floors) if (o.live && o.hp && o.x1 < D.x0 + 21.5) tear(run, b, o, 1);
  if (run.p.safe.x < D.x0 + 22) { run.p.safe.x = D.x0 + 30; run.p.safe.y = D.y; }
  b.front = null; b.tug = 0; b.f.forEach(free); yield* vault(run, b, D);
  while (b.hp > 0) {
    yield* grab(run, b, D);
    if (b.aboard && b.hp > 0) yield* ride(run, b, D);
    else if (gate(b)) yield* flip(run, b, (dy = 0, dd = 0) => place(b, [D.x0 + 26, D.y + 21 + dy, 6 + dd], [.99, -.1, 0], [.02, .12, 1], [-.965, .2, .16], 4));
  }
}
// The deck is bolted down here, so it stops chasing: it swings out over your head
// and gets to the door before you do. For a moment its claws are stuck in it.
function* vault(run, b, D) {
  const p = run.p, K = b.gate.knee, O = [...b.O], Y = [17.5, 13.6, 9.6, 5.9], four = b.f.slice(0, 4); b.curl = .15; b.view = 14;
  run.emit('handVault', { x: p.x, y: p.y });
  const at = (u, up) => { place(b, [lerp(O[0], D.x0 + 36.5, u), lerp(O[1], D.y + 14.5, u) + 9 * up, lerp(O[2], 4.5, u) + 7 * up], [.97, .3 * up - .12 * u, 0], OUT, [-.93, .3, .2], 10, 7); b.focus = { x: lerp(p.x, D.x0 + 60, .45), y: D.y + 7.5, k: .8, ky: .8 }; };
  yield* hold(.9, k => {
    at(smooth(0, .92, k), Math.sin(Math.min(1, k * 1.05) * Math.PI)); b.dark = .35 + .35 * Math.sin(k * Math.PI);
    if (k > .35) for (const f of four) { f.hz = 9; f.to = [Math.min(K.x0 - 1.5, b.O[0] + 27), D.y + Y[f.i] + 3, 3.5]; f.Ct = [.93, -.3, -.2]; f.Nt = [.1, .7, .7]; }
  });
  for (const f of four) press(b, f, K.x0 - .1, D.y + Y[f.i], { soft: true, time: .1, C: [.93, -.35, -.05], N: [.15, .75, .65] });
  yield* hold(.11, () => at(1, 0));
  run.emit('handPounce', { x: K.x0, y: D.y + 11 }); run.shake(K.x0, D.y + 9, 1); run.stop = .05; b.V[0] += 9;
  // Shoot it while it's stuck. It drags its claws down the door to get at you.
  yield* hold(1.1, (k, s) => { at(1, 0); const sink = 2.6 * smooth(.35, 1, k); for (const f of four) { f.strain = 1; f.aim[1] = D.y + Y[f.i] - sink; } return s > .5 && p.x > K.x0 - 9; });
  four.forEach(free); b.view = 9;
}
// Every roll makes it quicker, and after the first the thumb comes down twice.
const sharp = b => 1 - .12 * b.rolled;
const fresh = b => b.t - b.hitT > 2.4;   // never two hits without a gap
function* grab(run, b, D) {
  const p = run.p, I = b.f[0], Th = b.f[4], T = 1.05 * pace(run) * sharp(b), T2 = .78 * pace(run) * sharp(b); const far = (b.grabs = (b.grabs || 0) + 1) > 1 && p.hp > 2 ? 62.2 : 60.8;   // the first time, or badly hurt, the door is safe
  let x = p.x, y = D.y, again = b.rolled > 0, u = 0, x2 = 0, y2 = 0, from = 0;
  b.aboard = false; b.curl = .1; b.valve = 0;
  run.emit('handReach', { x: p.x, y: p.y });
  const aim = () => { x = clamp(p.x + p.vx * .12, D.x0 + 23.5, D.x0 + far); const g = run.T.ground(p.x, p.y + .4); if (g && !g.o.hand && g.y >= D.y - .1) y = g.y; };
  const pose = (o, thumb) => {
    place(b, [x - 21 + o * -5, y + 5.2 + o * 3, 1.2 + o * 4], [.97, -.22, 0], [.03, .2, 1], [-.93, .3, .2], 5);
    b.focus = { x: x - 8, y: y + 6, k: .55 };
    I.hz = 9; I.to = [Math.min(x + 5, D.x0 + 63.6), y - .5 + o * 3, .1 + o * 4]; I.Ct = [.96, -.26, -.06]; I.Nt = [.2, 1, .2]; I.short = .82; I.mid = .52;   // its middle bone slid in: a ramp, not an arch, and the ring stays close to you
    Th.hz = 9; Th.to = [x + .6, y + thumb, .3]; Th.Ct = [.42, -.9, 0]; Th.Nt = [.3, .9, .1];
    for (const [i, dx, dy] of [[1, -3.8, -4.8], [2, -4.8, -8.3], [3, -8.2, -11.2]]) { const f = b.f[i]; f.hz = 7; f.to = [x + dx, y + dy, 2.6 + o * 4]; f.Ct = [.5, .25, -.83]; f.Nt = [.2, -.1, 1]; }
  };
  yield* hold(.55, k => { aim(); pose(1 - k, 11); });
  run.emit('handTell', { x, y, f: 4 }); Th.eta = T + .13;
  yield* hold(T, k => { if (k < .66) aim(); pose(0, 9.5 + 2.5 * smooth(.4, .9, k)); Th.warn = k; Th.aim = [x, y + 1.6, 0]; });
  press(b, Th, x, y + 1.7, { lean: -1, time: .13, C: [.42, -.9, 0], N: [.3, .9, .1] });
  I.mode = 'stuck'; I.aim = [...I.T]; b.valve = 1; let on = 0, idle = false;
  // It hauls at its own pinch for three seconds, longer if you're on your way up.
  yield* hold(7, (k, s) => {
    on = p.on?.hand ? on + DT : Math.max(0, on - DT * 3);
    const up = p.on?.hand && (p.on.finger < 0 || p.on.seg < 2);   // past the claw: he's climbing
    // Standing there shooting instead of climbing? After the first time, the thumb comes back for you,
    // unless you're already hurt.
    if (!again && !u && s > 2.6 && !up && b.grabs > 1 && p.hp > 3) again = idle = true;
    if (again && s > .45 && (u || fresh(b))) {
      if (!u) run.emit('handTell', { x: p.x, y: p.y, f: 4 });
      u = Math.min(1, u + DT / T2); if (u < .62) { x2 = clamp(p.x + p.vx * .1, x - 7.5, x + 5.5); y2 = p.on?.hand ? run.T.height(p.on, x2) : y + 1.7; }
      Th.mode = 'free'; Th.hz = 11; Th.warn = u; Th.eta = (1 - u) * T2 + .13; Th.aim = [x2, y2, 0]; Th.to = [x2 + .6, y2 + 7.5 + 2 * u, .3]; Th.Ct = [.3, -.95, 0]; Th.Nt = [.3, .9, .1];
      if (u >= 1) { again = false; from = s; press(b, Th, x2, y2, { time: .13, C: [.3, -.95, 0], N: [.3, .9, .1] }); }
    } else if (s > .45 && !u) again = false;
    I.strain = 1; Th.strain = Th.mode === 'stuck' ? 1 : 0;
    return (up && s > .4) || (!again && s - from > (idle ? 1.6 : 3) && (idle || on <= 0)) || b.hp <= 0 || (gate(b) && !p.on?.hand && (s > 1.2 || p.hp <= 3));   // shot well from below: there's still time to get on, if you're in shape for it
  });
  b.aboard = !!p.on?.hand || on > .1; free(Th); if (b.aboard) runway(b); else { free(I); b.valve = 0; }
}
// Index finger held out straight, so there's always room to run.
function runway(b) { const I = b.f[0]; I.mode = 'free'; I.short = I.mid = 1; I.strain = 0; I.hz = 9; I.Ct = null; I.to = b.at(I.fwd + 16.4, .4, I.side + 1.6); I.Ct = norm(add(add([0, 0, 0], b.F, 1), b.S, .22)); I.Nt = norm(add(b.U, b.S, -1.4)); }
// Every third of the valve it loses its temper and rolls clean over.
const gate = b => b.rolled < 2 && b.hp <= b.gates[b.rolled];
const thrown = (b, p) => { b.thrown = b.t; p.spin = .84; };
function* flip(run, b, home) {
  const p = run.p; b.rolled++;
  run.emit('handRollTell', { x: b.O[0], y: b.O[1], n: b.rolled });
  yield* hold(1.05 * sharp(b), k => { home(-1.2 * k); b.tremor = k; b.lean = Math.sin(k * 15) * .16 * k; b.buck = k; }); b.buck = 0;
  run.emit('handFlip', { x: b.O[0], y: b.O[1] }); b.tremor = b.lean = 0;
  // Whoever stands on the edge goes over with it, toward you, for a moment. Then it lets go of him.
  const TIP = .16, OVER = .7, lx = p.on?.hand ? (p.x - b.at(0, 0, -7)[0]) / b.F[0] : null, dy = lx === null ? 0 : p.y - b.at(lx, 0, -7)[1];
  yield* hold(TIP, k => { home(); b.roll = OVER * k * k; if (lx === null || p.st === 'down') return; const e = b.at(lx, 0, -7); p.x = e[0]; p.y = e[1] + dy; p.vx = p.vy = 0; p.on = null; p.st = 'air'; b.carry = e[2]; });
  if (lx !== null && p.st !== 'down') { p.vy = 15; p.vx = 8; p.stT = 0; thrown(b, p); run.emit('handKick', { x: p.x, y: p.y }); run.shake(p.x, p.y, .4); } b.carry = 0;
  yield* hold(.74, k => { home(0, 6 * Math.sin(k * Math.PI)); b.roll = lerp(OVER, Math.PI * 2, 1 - (1 - k) ** 1.35); });
  b.roll = 0; run.shake(b.O[0], b.O[1], .4);
}
function* stab(run, b, home, T, stay, gone, over) {
  const p = run.p, Th = b.f[4]; let x = p.x;
  const top = x => { const o = b.floors.find(q => q.live && q.finger < 0 && x >= q.x0 && x <= q.x1); return o ? run.T.height(o, x) : b.O[1] + 7; };
  free(Th); run.emit('handTell', { x: p.x, y: p.y, f: 4 }); Th.eta = T + .13;
  yield* hold(T, k => { home(); if (k < .66) x = clamp(p.x, b.O[0] - 9, b.O[0] + 11); const t = top(x); Th.warn = k; Th.hz = 9; Th.aim = [x, t, 0]; Th.to = [x + .5, t + 7 + 3 * k, .4]; Th.Ct = [-.1, -1, 0]; Th.Nt = [.6, .8, 0]; return gone() && k > .5; });
  if (b.hp <= 0) return free(Th);
  press(b, Th, x, top(x) - .3, { time: .13, lean: 0, C: [-.1, -1, 0], N: [.6, .8, 0], self: true }); const dx = x - b.O[0], dy = top(x) - .3 - b.O[1];
  yield* hold(stay, () => { home(); Th.aim[0] = b.O[0] + dx; Th.aim[1] = b.O[1] + dy; return over(); });
  free(Th);
}
function* ride(run, b, D) {
  const p = run.p; let y = D.y + 17, n = b.rides = (b.rides || 0) + 1, off = 0;
  const home = (dy = 0, dd = 0) => { runway(b); const Th = b.f[4]; if (Th.mode === 'free' && !Th.warn) { Th.to = b.at(6, -6.5, -15); Th.Ct = Th.Nt = null; } place(b, [D.x0 + 30 + Math.sin(b.t * .8) * 2, y + dy + Math.sin(b.t * 1.7) * .5, .6 + dd], [.99, -.1, 0], [.02, .12, 1], [-.965, .2, .16], 2.2, 2); };
  run.emit('handRide', { x: p.x, y: p.y }); b.view = 11; b.curl = .55; b.valve = 1; b.f.forEach(f => { f.hz = 5; });
  const gone = () => { off = p.on?.hand ? 0 : off + DT; b.focus = { x: b.O[0] + 4, y: b.O[1] + 5, k: .5, ky: .55 }; return off > 1.35 || b.hp <= 0; };
  const over = () => gone() || gate(b);
  let moves = b.rolled ? 1 : 0;   // once it's angry it goes straight for you
  while (true) {
    const cut = yield* hold((moves ? 1.35 : 1.9) * sharp(b), () => { home(); return over(); });
    if (cut && !gate(b)) break;
    if (gate(b)) { yield* flip(run, b, home); off = 0; }
    else if (moves % 2 === 0) {
      // Buck: it sinks, then jerks, and nearly always that throws you off: the back comes up
      // faster than you do. (buck, thrown: notes for the picture. They change nothing here.)
      run.emit('handBuck', { x: p.x, y: p.y });
      yield* hold(.6 * sharp(b), k => { home(-2.4 * k); b.tremor = k * .7; b.buck = k; });
      b.tremor = b.buck = 0; b.V[1] += 34; run.shake(p.x, p.y, .45); run.emit('handHeave', { x: p.x, y: p.y });
      if (p.on?.hand) { p.vy = 21; p.vx = clamp(p.vx + run.rng.sign() * 5, -9, 9); p.on = null; p.st = 'air'; p.stT = 0; p.cutable = false; thrown(b, p); }
    } else {
      // Its own thumb comes down on its own back. Later, twice.
      yield* stab(run, b, home, .9 * pace(run) * sharp(b), b.rolled ? .3 : 1.15, gone, over);
      if (b.rolled && b.hp > 0 && !gate(b) && off < .8 && fresh(b)) yield* stab(run, b, home, .72 * pace(run) * sharp(b), 1.15, gone, over);
    }
    moves++;
  }
  b.aboard = false; b.lean = 0; b.roll = 0; b.tremor = 0; b.focus = null; b.view = 9; b.f.forEach(free);
}

// Win. The valve goes, then the knuckles, then the whole knee.
function* die(run, b) {
  const D = b.map.faces[3], K = b.gate.knee, p = run.p, F = b.f;
  b.valve = 2; b.focus = { x: b.O[0] + 4, y: b.O[1] + 1, k: .45 }; b.goal = null; b.view = 11; b.aboard = false;
  b.wheel.ghost = true; for (const f of F) { free(f); f.knuckle.ghost = f.body.ghost = true; f.hz = 7; }
  run.stop = .14; run.slow = .3; run.emit('handValve', { x: b.Y[0], y: b.Y[1] }); run.shake(p.x, p.y, 1);
  run.bolts.length = 0;
  const G = [-.93, .32, .25];
  place(b, [Math.min(b.O[0], D.x0 + 32), Math.max(b.O[1], D.y + 12), 4], [.98, .1, 0], OUT, G, 3);
  let next = .5, i = 0; const order = [3, 0, 4, 1, 2];
  yield* hold(2.3, (k, s) => {
    p.grace = Math.max(p.grace, .3); if (s > .25) run.slow = 1;
    b.curl = .5 + .5 * Math.sin(s * 17) * (1 - k * .4); b.tremor = 1; b.safeRide = s < .9;
    if (s > next && i < 5) { const f = F[order[i++]]; next += .36; f.wound = 2; f.limp = 1; b.V[0] += run.rng.range(-9, 9); b.V[1] += run.rng.range(-4, 10); run.emit('handBurst', { x: f.J[1][0], y: f.J[1][1], f: f.i }); run.shake(f.J[1][0], f.J[1][1], .5); }
  });
  run.emit('say', { id: 'hand_3' });
  // The arm is dead weight now. The hand grabs the nearest thing: its own knee.
  const kx = K.x0 + 3, top = D.y + 11, reach = [-6.4, -2.2, 2, 6, -9.5], held = [true, true, true, true, true]; b.tremor = .3; b.poise = false; b.valve = 3;
  const grip = (d, sink = 0) => F.forEach((f, i) => { if (!held[i]) return; f.hz = 13; f.to = [kx + reach[i], top + [0, 1.4, 1.2, -.6, -3][i] - sink, d]; f.Ct = [0, .3, -.95]; f.Nt = [0, .35, .95]; });
  const far = () => clamp((kx - 14 - p.x) * .32, 0, 9); b.goal = { x: Math.min(kx - 2, (p.x + kx + 4) / 2), y: D.y + 6, k: 1, ky: .75 }; b.view = 15 + far() * .5;   // wherever he stands, he and the hand are both in it
  yield* hold(.6, k => { place(b, [kx - 15 + 5 * k, top - 13 - 3 * k, 12 - 3 * k], [.55 - .3 * k, .85, -.12], OUT, [-.6, -.75, .3], 6, 7); grip(8 * (1 - k) + .9); });
  run.emit('handClutch', { x: kx, y: top }); run.shake(kx, top, .9); b.tremor = 0;
  // It swings there by its fingertips.
  let sag = 0, swing = 0, tilt = 0; const from = b.t;
  const hang = () => { const u = b.t - from; swing = Math.sin(u * 2.1) * 2.6 * Math.exp(-u * .28); b.tug += (tilt - b.tug) * DT * 5; place(b, [kx - 1 + swing, top - 21.5 - sag, 7.5], [.06 - swing * .035, 1, -.1], OUT, [-.12 - swing * .02, -.97, .2], 3.4, 4); grip(.9 + b.tug * 1.2, sag * .12); };
  yield* hold(1.05, hang);
  // One by one they let go.
  for (const i of [4, 3, 2, 1]) {
    held[i] = false; const f = F[i]; free(f); f.limp = 1.6; f.hz = 4; sag += .8; tilt += .17; b.V[1] -= 5; b.V[0] += i % 2 ? 3 : -3;
    run.emit('handLetGo', { x: kx + reach[i], y: top, f: i, left: held.filter(Boolean).length }); run.shake(kx, top, .22);
    yield* hold(i === 1 ? .7 : .42, hang);
  }
  // The last one drags, and takes the plate with it.
  yield* hold(.85, (k, s) => { hang(); F[0].to[1] -= 4 * k * k; sag += DT * 2.6; tilt = .68 + .32 * k; b.slip = k; run.shake(kx, top, .008 + k * .012); });
  held[0] = false; free(F[0]); F[0].limp = 1.6; b.slip = 0;
  K.live = false; b.tug = 0; b.torn = b.t; run.emit('handTorn', { x: K.x0 + 1, y: top - 3, o: K }); run.shake(kx, top, 1); run.stop = .1;
  // The long fall: out past the edge of the leg, down, and into the cloud.
  const O = [...b.O]; b.view = 17 + far(); b.goal = { x: D.x0 + 82, y: D.y - 2, k: 1, ky: 1 }; b.curl = .75;
  yield* hold(4, (k, s) => {
    const out = smooth(0, 1.4, s), away = Math.max(0, s - .75);
    b.O = [O[0] + 31 * out + 7 * s, O[1] + 8 * s - 5.4 * s * s, O[2] + 4 * out - 19 * away * away]; b.V = [0, 0, 0];
    place(b, [...b.O], [.3 - .5 * k, 1 - 1.1 * k, .3 * k], [.2 * k, .1, 1], [-.35 + .5 * k, -.8 + 1.1 * k, .5 * (1 - k)], 3, 1.1); b.roll = -.9 * k * k;
    if (s > 3 && !b.sunk) { b.sunk = b.t; run.emit('handCloud', { x: b.O[0], y: b.O[1], d: b.O[2] }); }
  });
  // Then nothing, for a second. Rain.
  b.phase = 'gone'; b.view = 8; b.goal = { x: D.x0 + 66, y: D.y + 5, k: .5 }; run.emit('handHush', { x: kx, y: D.y });
  yield* hold(1.15);
  // And the lights come on inside.
  const door = b.gate.door; run.emit('handOpen', { x: door.x0, y: D.y + 6 }); b.view = 3;
  yield* hold(1.3, k => { b.open = k; const y = 14.4 * smooth(.25, 1, k); door.dy = y - door.py; door.py = y; if (k > .6) b.done = true; });
  door.dy = 0; b.focus = b.goal = null; b.view = 1;
}

// He's in. The slab comes down behind him, and the lights go with it.
function shut(run, b, dt) {
  const q = b.gate.door; if (q.py <= 0) return;
  b.fall = (b.fall || 0) + 75 * dt; const y = Math.max(0, q.py - b.fall * dt); q.dy = y - q.py; q.py = y; b.open = Math.min(b.open, .1 + y / 9);
  if (!y) { q.dy = 0; b.open = 0; run.emit('wayShut', { x: (q.x0 + q.x1) / 2, y: b.map.faces[3].y }); run.shake(q.x0, b.map.faces[3].y, .8); }
}

// ---- fingers --------------------------------------------------------------

function free(f) { f.eta = 0; f.soft = false; f.short = f.mid = 1; f.mode = 'free'; f.to = null; f.warn = 0; f.strain = 0; f.hz = 6; f.Ct = f.Nt = null; f.rider = false; }
function press(b, f, x, y, o = {}) {
  const l = o.lean ?? 1;
  f.took = 0; f.mode = 'slam'; f.from = [...f.T]; f.aim = [x, y, 0]; f.k = 0; f.time = o.time ?? .12; f.soft = !!o.soft; f.self = !!o.self; f.warn = 1; f.done = false;
  // It hits along this line, straight into its mark, however the finger bows beside it.
  f.line = norm(o.line || o.C || [-.5 * l, -.84, -.08]); f.Ct = o.C || norm([-.2 * l, -.97, -.08]); f.Nt = o.N || norm([-.8 * l, .5, .3]);
}
const spring = (p, v, to, w, z, dt, k = 1) => { for (let i = 0; i < 3; i++) { v[i] += (w * w * (to[i] - p[i]) - 2 * z * w * v[i]) * dt; p[i] += v[i] * dt * k; } };
const turnTo = (a, to, r, dt) => norm(mix(a, to, 1 - Math.exp(-r * dt)));

function drive(b, dt) {
  spring(b.O, b.V, b.to.O, b.hz, .72, dt);
  if (b.tremor) for (let i = 0; i < 3; i++) b.O[i] += Math.sin(b.t * (47 + i * 13)) * .05 * b.tremor;
  b.F = turnTo(b.F, b.to.F, b.turn, dt); b.X = turnTo(b.X, b.to.U, b.turn, dt); b.G = turnTo(b.G, b.to.G, b.turn * .8, dt);
  const F = b.F; let U = norm(add(b.X, F, -dot(b.X, F)));
  const a = b.roll + (b.lean || 0);
  if (a) { const S = cross(F, U), c = Math.cos(a), s = Math.sin(a); U = [U[0] * c + S[0] * s, U[1] * c + S[1] * s, U[2] * c + S[2] * s]; }
  b.U = U; b.S = cross(F, U);
  const at = (x, y, z) => add(add(add(b.O, F, x), U, y), b.S, z);
  b.at = at;
  // The valve stands on the cuff, on the thumb side, where the forearm starts.
  b.R = [at(12.6, 0, -6.9), at(1, 0, -7.4), add(at(0, 0, -6.4), b.G, 14)];
  b.Y = add(add(at(-1, .4, -6), b.G, 6), b.S, -3.4);
  for (const f of b.f) {
    f.B = at(f.fwd, f.i === 4 ? -2.6 : 0, f.side);
    f.jolt = Math.max(0, f.jolt - dt * 3); f.eta = Math.max(0, f.eta - dt); f.tuck += ((f.cocked && f.mode === 'free' ? .76 : f.short) - f.tuck) * Math.min(1, dt * 6); f.slid += (f.mid - f.slid) * Math.min(1, dt * 6);
    // Left alone, a finger flexes with the hand.
    const c = clamp(b.curl + Math.sin(b.t * 2.1 + f.i * 1.3) * .07 + f.limp * .35, 0, 1), th = f.i === 4, wave = Math.sin(b.t * 5.2 - f.i * .9);
    if (f.mode === 'free') {
      const loose = !f.to, cocked = f.cocked = loose && b.poise && !th;
      const to = f.to || (cocked ? at(f.fwd + 4 + (f.wound ? 2.5 : 0), -3.4 + wave * .8, f.side * 1.05) : th ? at(lerp(12, 9, c), lerp(-1, -6.5, c), lerp(-17.5, -3, c)) : at(f.fwd + lerp(15, 3, c), lerp(1, -8, c) - (1 - c) * 4, f.side * lerp(1.7, .9, c)));
      f.want = to; spring(f.T, f.V, to, f.hz, loose ? .6 : .85, dt);
      const L = f.Ct || (cocked ? norm(add(add([0, 0, 0], F, -.5), U, -.9)) : th ? norm(add(add([0, 0, 0], F, lerp(.75, .3, c)), add([0, 0, 0], b.S, lerp(-.6, .7, c)))) : norm(add(add([0, 0, 0], F, lerp(.75, -.6, c)), U, lerp(-.6, -.8, c))));
      f.C = turnTo(f.C, L, 12, dt); f.N = turnTo(f.N, f.Nt || (th ? norm(add(U, b.S, -.8)) : U), 12, dt);
    } else if (f.mode === 'slam') {
      f.k = Math.min(1, f.k + dt / f.time); f.T = mix(f.from, f.aim, f.k ** 2.2); f.V = [0, 0, 0];
      f.C = turnTo(f.C, f.Ct, 30, dt); f.N = turnTo(f.N, f.Nt, 24, dt);
      if (f.k >= 1) { f.mode = 'stuck'; f.landed = true; b.V[1] -= f.soft ? 2 : 7; b.V[2] -= 2; }
    } else { // stuck: hauling at it
      const j = f.soft ? 0 : .06 + f.jolt * .2; f.T = [f.aim[0] + Math.sin(b.t * 61 + f.i) * j, f.aim[1] + Math.sin(b.t * 53) * j * .4, f.aim[2]];
      f.C = turnTo(f.C, f.Ct || f.C, 14, dt); f.N = turnTo(f.N, f.Nt || f.N, 14, dt);
    }
    solve(f, b);
  }
}
// A finger is three hinges in a row. They all bend the same way, toward the palm, each a bit less
// than the one before, never past straight and never sideways. So a pose says where the claw goes;
// N (where the back of the finger faces) and C (where the claw points) are wishes, granted as far as a
// finger can. h: the hand it sits on, with its axes F, U and S. Its own three numbers are along those.
const THUMB = norm([.5, .72, .56]), TWIST = .4, BEND = [.08, 1.9], NEXT = [.12, .85], BACK = -.85;
const span = (a, c, e, t, r) => Math.sqrt(a * a + c * c + e * e + 2 * a * c * Math.cos(t) + 2 * c * e * Math.cos(r * t) + 2 * a * e * Math.cos(t + r * t));
// How far the middle joint bends so that knuckle and claw are l apart.
function fold(a, c, e, l, r) {
  const L = a + c + e; let t = Math.sqrt(Math.max(0, (L * L - l * l) / (a * c + c * e * r * r + a * e * (1 + r) ** 2)));
  for (let i = 0; i < 4; i++) { t = clamp(t, BEND[0], 2.6); const s = span(a, c, e, t, r); t += (s * s - l * l) / (2 * (a * c * Math.sin(t) + c * e * r * Math.sin(r * t) + a * e * (1 + r) * Math.sin(t + r * t)) + 1e-6); }
  return clamp(t, BEND[0], BEND[1]);
}
const lean = (a, c, e, t, r) => Math.atan2(c * Math.sin(t) + e * Math.sin(t + r * t), a + c * Math.cos(t) + e * Math.cos(t + r * t));
export function solve(f, h) {
  let [a, c, e] = f.len; a *= f.tuck; c *= f.tuck * (f.slid ?? 1); const into = v => [dot(v, h.F), dot(v, h.U), dot(v, h.S)], out = v => add(add(add([0, 0, 0], h.F, v[0]), h.U, v[1]), h.S, v[2]);
  const d = into(sub(f.T, f.B)), l0 = Math.sqrt(dot(d, d)) || .01; let n = [d[0] / l0, d[1] / l0, d[2] / l0], l = l0;
  // The way its back faces when it reaches in this direction, turned a little toward N.
  let q = cross(f.i === 4 ? THUMB : [0, 0, 1], n), N = into(f.N); N = add(N, n, -dot(N, n)); const w = Math.sqrt(dot(q, q)); q = w > .3 ? norm(q) : norm(add(q, N, 1 - w / .3));
  const k = TWIST * dot(cross(q, N), n) / (Math.sqrt(dot(N, N)) || 1); q = norm(add(q, cross(n, q), Math.tan(k)));
  const C = into(f.C), want = Math.atan2(-dot(C, q), dot(C, n)); let r = .6, t = BEND[0], u = 0; f.stretch = 1;
  if (l > span(a, c, e, BEND[0], r) * .985) {
    // Far away the sleeves slide out, as they always have, and far enough to keep an arch in it: the claw comes down steeply.
    let k = 1, lo = BEND[0], hi = .8; for (let i = 0; i < 9; i++) {
      t = (lo + hi) / 2; const x = a + c * Math.cos(t), y = c * Math.sin(t), X = e * Math.cos(t + r * t), Y = e * Math.sin(t + r * t), A = x * x + y * y, B = x * X + y * Y; k = Math.max(1, (-B + Math.sqrt(Math.max(0, B * B - A * (e * e - l * l)))) / A);
      u = lean(a * k, c * k, e, t, r); if (t + r * t - u < want) lo = t; else hi = t;
    }
    f.stretch = k; a *= k; c *= k; if (k === 1) t = fold(a, c, e, l, r); u = lean(a, c, e, t, r);
  } else {
    // Close by, the last joint has to help as much as it takes to get there at all.
    let least = NEXT[0]; while (least < NEXT[1] && span(a, c, e, BEND[1], least) > l) least += .08;
    const g = [least, NEXT[1]].map(r => { const t = fold(a, c, e, l, r); return t + r * t - lean(a, c, e, t, r); });
    r = lerp(least, NEXT[1], clamp((want - g[0]) / (g[1] - g[0] || 1), 0, 1)); t = fold(a, c, e, l, r); u = lean(a, c, e, t, r);
  }
  const way = x => add([n[0] * Math.cos(x), n[1] * Math.cos(x), n[2] * Math.cos(x)], q, Math.sin(x)); let s = [way(u), way(u - t), way(u - t - r * t)];
  // A knuckle doesn't fold over the back of the hand. (Not when it strikes: then the claw is where its mark is, and the palm sees to the rest.)
  if (f.i < 4 && f.mode === 'free') { const m = Math.atan2(-s[0][1], s[0][0]); if (m < BACK) { const x = m - BACK, X = Math.cos(x), Y = Math.sin(x), turn = v => [v[0] * X - v[1] * Y, v[0] * Y + v[1] * X, v[2]]; s = s.map(turn); q = turn(q); n = turn(n); } }
  const P = add(f.B, out(s[0]), a), D = add(P, out(s[1]), c); f.J = [f.B, P, D, add(D, out(s[2]), e)]; f.pole = out(q); f.axis = norm(cross(out(n), f.pole));
}

// ---- touching things ------------------------------------------------------

function contact(run, b, dt) {
  const p = run.p, A = b.map.faces[0];
  for (const f of b.f) {
    const [B, P, D, T] = f.J, live = b.phase !== 'die' && b.phase !== 'gone';
    f.knuckle.x = P[0]; f.knuckle.y = P[1] - 1.8; f.body.x = (P[0] + D[0]) / 2; f.body.y = (P[1] + D[1]) / 2 - 1.5;
    if (f.mode === 'stuck' && b.phase === 'scratch' && !f.soft) f.strain = f.wound && b.f.some(q => !q.wound && q.mode === 'stuck') ? .4 : 1;
    f.knuckle.ghost = !live || !(f.strain > .9); f.body.ghost = !live || f.strain > 0 || f.cocked && f.mode === 'free' || Math.abs(D[2]) > 7 || b.phase === 'arrive';
    // On the way down it hits whatever is under it.
    if (f.mode === 'slam' && !f.soft && !f.done && f.k > .3) {
      const px = p.x, py = p.y + .9;
      if (near(px, py, add(f.T, f.line, -f.len[2]), f.T) < 1.5) { f.done = true; swat(run, b, T[0], T[1]); }
    }
    if (f.landed) {
      f.landed = false; f.warn = 0;
      run.emit(f.soft ? 'handTouch' : 'handSlam', { x: f.aim[0], y: f.aim[1], f: f.i, self: f.self });
      run.shake(f.aim[0], f.aim[1], f.soft ? .14 : .62);
      if (!f.soft && !f.done && p.on && Math.abs(p.x - f.aim[0]) < 1.95 && Math.abs(p.y - f.aim[1]) < 2) swat(run, b, f.aim[0], f.aim[1]);
      if (!f.soft && b.phase === 'scratch') for (const o of run.T.floors) if (o.live && o.hp && o.y0 > A.y + 1 && f.aim[0] > o.x0 - .6 && f.aim[0] < o.x1 + .6 && o.y0 < A.y + 9 && (p.on === o || Math.abs(p.y - o.y0) < 2.6)) tear(run, b, o, 0);
    }
  }
  b.wheel.x = b.Y[0]; b.wheel.y = b.Y[1] - 2.2; b.wheel.ghost = !(b.valve === 1 && b.roll === 0 && (b.phase === 'pinch'));
  // Not while the valve is open: from below you shoot at that through the hand. Not in the chase: there the fingers are in front.
  b.palm.x = b.O[0] + b.F[0] * 6; b.palm.y = b.O[1] + b.F[1] * 6 - 6; b.palm.ghost = b.phase !== 'scratch' && b.phase !== 'pinch' || b.valve > 0 || b.roll !== 0 || Math.abs(b.O[2]) > 10;
  b.jolt = Math.max(0, (b.jolt || 0) - dt * 4);
  footing(run, b); tend(run, b);
  // A finger can carry RIG sideways; never through a gate.
  if (b.phase === 'scratch' || b.phase === 'arrive' && b.gate.left.py < -8) p.x = clamp(p.x, b.gate.left.x1 + p.hw, b.gate.right.live ? b.gate.right.x0 - p.hw : Infinity);
  if (b.gate.knee.live) p.x = Math.min(p.x, b.gate.knee.x0 - p.hw); else if (!b.done) p.x = Math.min(p.x, b.gate.door.x0 - p.hw);
  if (b.phase === 'scratch') b.camp = p.x > b.gate.right.x0 - 6 || p.x < b.gate.left.x1 + 6 ? (b.camp || 0) + dt : Math.max(0, (b.camp || 0) - dt * 1.5);
  // The big decks are bolted down: ducking and jumping never drops you through one mid-fight.
  const o = p.drop; if (o && !o.hand && o.y0 === o.y1 && (b.phase === 'scratch' && o.y0 === A.y || b.phase === 'pinch' && o.y0 === b.map.faces[3].y) && p.y > o.y0 - .5) { p.drop = null; if (!p.on && p.vy <= 0) { p.on = o; p.y = o.y0; p.vy = 0; } }
  if (b.front !== null) sweep(run, b, dt);
  else if (b.phase === 'pinch' || b.phase === 'die' || b.phase === 'gone') run.arenaKill = b.map.faces[3].y - 11;
  // It's over. A missed step now costs nothing.
  if ((b.phase === 'die' || b.phase === 'gone') && p.y < b.map.faces[3].y - 7 && p.st !== 'recover' && p.st !== 'down') { p.from = { x: p.x, y: p.y }; p.st = 'recover'; p.stT = 0; p.vx = p.vy = 0; p.on = null; run.emit('reel', { x: p.x, y: p.y }); }
}
// A hit always throws you toward open floor, never into the corner you were stuck in.
function swat(run, b, x, y) {
  const p = run.p; if (!run.hurt(1, x, y, 'hand') || p.st === 'down') return;
  b.hitT = b.t; const A = b.map.faces[0], D = b.map.faces[3];
  const [lo, hi] = b.phase === 'scratch' ? [A.x0 + 4, A.x1 - 4] : [D.x0 + 22, D.x0 + 64];
  if (hi - p.x < 9) { p.vx = -17; p.vy = 14; p.hurtT = .34; } else if (p.x - lo < 7) { p.vx = 17; p.vy = 14; p.hurtT = .34; }
}
const near = (x, y, A, B) => { const dx = B[0] - A[0], dy = B[1] - A[1], k = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return hypot(x - A[0] - dx * k, y - A[1] - dy * k); };
// Points along a shot, start to end, against a circle or a finger.
function trace(x0, y0, x1, y1, fn) { const n = Math.max(1, Math.ceil(hypot(x1 - x0, y1 - y0) / .7)); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n); if (fn(x, y)) return { x, y }; } return null; }
const disc = (cx, cy, R, x0, y0, x1, y1, r) => trace(x0, y0, x1, y1, (x, y) => hypot(x - cx, y - cy) < R + r);
// The palm as you see it, flat in the picture: from the wrist to the roots of the fingers, as broad as it's turned.
const slab = (b, x0, y0, x1, y1, r) => { const [fx, fy] = b.F, l = hypot(fx, fy); if (l < .3) return false; const ux = fx / l, uy = fy / l, R = Math.abs(b.S[0] * uy - b.S[1] * ux) * 6 + Math.abs(b.U[0] * uy - b.U[1] * ux) * 2.2 + r; return trace(x0, y0, x1, y1, (x, y) => { const dx = x - b.O[0], dy = y - b.O[1], q = dx * ux + dy * uy; return q > -.5 && q < 11 * l && Math.abs(dx * uy - dy * ux) < R; }); };
const limb = (f, x0, y0, x1, y1, r) => trace(x0, y0, x1, y1, (x, y) => { const R = f.w * .46 + r, J = f.J; return near(x, y, J[2], J[3]) < R * .75 || near(x, y, J[1], J[2]) < R || near(x, y, J[0], J[1]) < R; });

// The line along the top of a finger, from the big knuckle to the claw.
const THICK = [.52, .56, .5, .06];
function ridge(f) {
  const J = f.J, side = J[0][0] > J[3][0] ? 1 : -1, n = [0, 1, 2].map(i => { const x = J[i][0] - J[i + 1][0], y = J[i][1] - J[i + 1][1], l = hypot(x, y) || 1; return [-y / l * side, x / l * side]; });
  return J.map((q, i) => { const a = n[Math.max(0, i - 1)], c = n[Math.min(2, i)], x = a[0] + c[0], y = a[1] + c[1], l = hypot(x, y) || 1; return [q[0] + x / l * f.w * THICK[i], q[1] + y / l * f.w * THICK[i]]; });
}
function footing(run, b) {
  const p = run.p; let rider = null;
  for (const f of b.f) if (f.i < 4) f.top = ridge(f);
  for (const o of b.floors) {
    let P, Q, ok;
    if (o.finger >= 0) {
      const f = b.f[o.finger], J = f.J; P = f.top[o.seg]; Q = f.top[o.seg + 1];
      ok = b.phase === 'scratch' ? f.mode === 'stuck' && !f.soft : b.phase === 'pinch' && o.finger === 0 && !b.roll;
      ok = ok && Math.abs(J[o.seg][2] + J[o.seg + 1][2]) < 13;
    } else {
      P = b.R[o.seg]; Q = b.R[o.seg + 1];
      ok = P && Q && (b.phase === 'pinch' && (b.roll === 0 || b.roll > 5.9) || b.safeRide && b.phase === 'die');
    }
    if (!ok) { o.live = false; o.dx = o.dy = 0; continue; }
    if (P[0] > Q[0]) { const t = P; P = Q; Q = t; }
    const deck = (b.phase === 'scratch' ? b.map.faces[0].y : b.map.faces[3].y) + .02, x0 = P[0], y0 = Math.max(deck, P[1]), x1 = Q[0], y1 = Math.max(deck, Q[1]), dx = x1 - x0, dy = y1 - y0;
    if (dx < .3 || Math.abs(dy / dx) > 6) { o.live = false; continue; }
    if (o.live) { const k = clamp((p.x - o.x0) / (o.x1 - o.x0), 0, 1); o.dx = lerp(x0 - o.x0, x1 - o.x1, k); o.dy = lerp(y0 - o.y0, y1 - o.y1, k); } else o.dx = o.dy = 0;
    o.x0 = x0; o.x1 = x1; o.y0 = y0; o.y1 = y1; o.live = true;
    if (p.on === o) {
      rider = o; const s = (y1 - y0) / (x1 - x0), max = 11.5 / Math.sqrt(1 + s * s);
      if (p.vx * s > 0 && Math.abs(p.vx) > max && p.st === 'ground') p.vx = Math.sign(p.vx) * max;
    }
  }
  for (const f of b.f) f.rider = !!rider && rider.finger === f.i;
}

// The claw line: takes the floor out from behind you and shoves you on.
function sweep(run, b, dt) {
  const p = run.p, x = b.front;
  b.ry += (clamp(p.y, b.ry - 12, b.ry + 12) + 1 - b.ry) * Math.min(1, dt * 2.2);
  if (b.raking) for (const o of run.T.floors) if (o.live && o.hp && o.x1 < x - .4) tear(run, b, o, 1);
  if (p.st !== 'recover' && p.st !== 'down' && b.raking && p.x < x + 1) {
    if (b.raking === 1 && run.hurt(1, x - 3, p.y, 'hand')) { b.slow = 1.2; b.hitT = b.t; run.emit('handSwat', { x: p.x, y: p.y }); if (p.st !== 'down') { p.vx = 17; p.vy = 13; p.hurtT = .18; } }
    p.x = Math.max(p.x, x + 1); if (p.vx < b.v) p.vx = b.v + 3;
  }
  // Nowhere behind you is safe any more, so the line always reels you forward.
  if (p.on && !p.on.hand && p.x > x + 7 && p.hurtT <= 0) { p.safe.x = p.x; p.safe.y = p.y; }
  if (p.safe.x < x + 8) { const q = b.map.safe.find(s => s[0] > x + 9); if (q) { p.safe.x = q[0]; p.safe.y = q[1]; } }
  run.arenaKill = p.safe.y - 9;
}
function tear(run, b, o, how) { o.live = false; if (run.p.on === o) run.p.on = null; run.emit('handTear', { o, x: (o.x0 + o.x1) / 2, y: (o.y0 + o.y1) / 2, how }); run.shake(o.x1, o.y1, .16); }
function smash(run, g) { g.live = false; run.emit('break', { b: g, x: (g.x0 + g.x1) / 2, y: g.y0 + 4 }); run.emit('handTear', { o: g, x: (g.x0 + g.x1) / 2, y: g.y0 + 8, how: 2 }); }

// An act that drags on wears the thing out, so a poor shot still gets through.
const tired = b => 1 + clamp((b.t - (b.since || 0) - 30) / 30, 0, 1.5);
function harm(run, b, n) {
  b.got = (b.got || 0) + n;
  // In the chase every hit counts. What belongs to the last act goes slower and slower, so that the act is still there when you arrive.
  if (b.phase === 'rake') { const over = Math.min(n, Math.max(0, b.hp - b.W)), low = b.gates[0] + 1; b.hp -= over; b.hp -= Math.max(0, b.hp - low) * (1 - Math.exp((over - n) / (b.W - low))); return; }
  const floor = b.phase === 'scratch' || b.phase === 'arrive' ? b.W + RAKE : b.rolled < 2 ? b.gates[b.rolled] - .01 : 0;
  b.hp = Math.max(Math.min(b.hp, floor), b.hp - n);
}
// Down to your last plates? Once a phase, something useful shakes loose nearby.
function tend(run, b) {
  const p = run.p; if (p.hp > 2 || b.care[b.phase] || !p.on || !['scratch', 'rake', 'pinch'].includes(b.phase) || b.t - b.hitT < .5) return;
  b.care[b.phase] = true; const A = b.map.faces[0], D = b.map.faces[3];
  mend(run, b.phase === 'rake' ? p.x + 11 : b.phase === 'scratch' ? clamp(p.x + (p.x > A.x0 + 23 ? -6 : 6), A.x0 + 7, A.x1 - 8) : clamp(p.x + 4, D.x0 + 24, D.x0 + 60));
}
function mend(run, x) { const g = run.T.ground(x, run.p.y + 2), c = dropCell(run, x, (g ? g.y : run.p.y) + 1.3, 'R', { cap: true }); c.heal = 1; }
function hitKnuckle(run, b, f, n) {
  if (f.rider) n *= 1.6;   // your weight is on the joint
  n *= tired(b);
  f.jolt = 1;
  if (b.phase !== 'scratch') return harm(run, b, n);
  if (f.wound) return;
  if (run.p.hp <= 2) n *= 1.5;
  f.hp -= n; f.took += n; harm(run, b, n);
  const P = f.J[1];
  if (f.hp <= 0) { f.wound = 1; f.strain = 0; b.V[1] += 14; b.V[2] += 8; run.emit('handPop', { x: P[0], y: P[1], f: f.i, left: b.f.slice(0, 4).filter(q => !q.wound).length }); run.shake(P[0], P[1], .7); run.stop = .06; run.score += 1500; }
  else if (f.took >= FLINCH && f.took - n < FLINCH) { b.V[1] += 9; b.V[2] += 5; run.emit('handFlinch', { x: P[0], y: P[1], f: f.i }); run.shake(P[0], P[1], .3); }
}
