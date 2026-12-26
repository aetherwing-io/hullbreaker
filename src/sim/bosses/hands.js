import { clamp, lerp, smooth, hypot } from '../../core/math.js';
import { dropCell, spare } from '../cells.js';
import { FINGERS, solve } from './hand.js';

// BOTH HANDS. The titan hugs itself to get warm, and you are on the shoulder it
// hugs. One rule holds the whole fight together: each hand hits whatever you are
// standing on, and that may be the other hand. Their ice hardly notices a gun.
// It cracks when they hit each other; then the knuckles show, and you shoot.
// Hull space as in hand.js: x along the path, y up, d out of the wall. A hand's
// own axes: F to the knuckles, U out of its back, S to the little finger. The two
// are mirror images, so S turns round with the hand it belongs to.
const DT = 1 / 120;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

const HP = 4400, NOTCH = HP / 10, DOWN = [0, -1, -.06], OUT = [0, .1, 1];
const X = (b, x) => b.map.x0 + x;

export const hands = {
  start(run, o) {
    const m = o.map, lost = run.flags.lost?.hands || 0, ease = Math.max(.7, 1 - lost * .1), hp = HP * ease;
    const b = {
      name: 'BOTH HANDS', hp, max: hp, ease, gates: [hp * .66, hp * .33], lost, map: m, t: 0, hitT: -9, since: 0, care: {}, phase: 'arrive', act: '', done: false,
      view: 8, focus: null, dark: 0, strip: null, clap: null, cage: null, cup: null, lift: 0, fed: false, marks: [], n: 0,
    };
    b.h = [-1, 1].map((side, i) => makeHand(run, b, i, side));
    const own = run.T.floors.filter(q => q.loose >= 60 && q.x0 > m.x0 && q.x1 < m.x1); b.shelves = own.filter(q => q.y0 > m.y + 1); b.deck = own.filter(q => q.y0 <= m.y + 1);
    if (run.chill) run.chill.hold = true;
    b.gate = Object.fromEntries(run.T.blocks.filter(q => q.hands).map(q => [q.hands, q]));
    for (const h of b.h) drive(b, h, DT);
    b.script = play(run, b); quiet(run.level);
    return b;
  },
  step(run, b, dt) {
    b.t += dt; for (const L of [b.shelves, b.deck]) for (const o of L) o.wear = o.gives || .001;   // they only come loose at the end: until then nothing creaks
    if (!b.script.over && b.script.next().done) b.script.over = true;
    for (const h of b.h) { h.open = Math.max(0, h.open - dt); h.jolt = Math.max(0, h.jolt - dt * 3); drive(b, h, dt); }
    contact(run, b, dt); spareCell(run, b);
    // Down there it stays dark, also while the results come up: nobody falls out at the bottom.
    if (b.eaten) { const p = run.p, m = b.map.mouth; p.x = m.x; p.y = m.y; p.vx = p.vy = 0; p.st = 'air'; p.on = null; }
  },
  // What anyone could see coming at (x, y), t seconds from now.
  danger(run, b, x, y, t) {
    let k = 0; const Y = b.map.y;
    for (const h of b.h) for (const f of h.f) {
      if (!f.aim || f.soft && f.mode === 'slam' || !(f.warn > .15 || f.mode === 'slam')) continue;
      const dx = Math.abs(x - f.aim[0]); if (dx > 2.6 || y < f.aim[1] - 1 || y > f.aim[1] + 11) continue;
      const when = f.mode === 'slam' ? (1 - f.k) * f.time : f.eta;
      if (t > when - .1 && t < when + .16) return 1;
      if (t < when) k = Math.max(k, 1.6 * (1 - dx / 2.8));
    }
    if (b.strip) { // the low hand along the deck, and the high one over it
      const q = b.strip, s = q.at(Math.max(0, t - q.eta)), tip = q.lo.O0 + q.lo.dir * (s + 27), root = q.lo.O0 + q.lo.dir * (s + 9);
      const ht = q.hi.O0 + q.hi.dir * (s + 28); if (y > Y + 5.9 && y < Y + 14 && (ht - x) * q.hi.dir > -1) k = Math.max(k, .75);
    }
    if (b.cage && y < Y + 11 && Math.abs(x - b.cage.x) > b.cage.g - .7) k = Math.max(k, 1.4);   // bars: there is no way out through them
    if (b.clap && y < Y + 4.7) { const q = b.clap; if (Math.abs(x - q.x) < 13) k = Math.max(k, t > q.eta - .2 && t < q.eta + .1 ? 1.6 : .9 * clamp((Y + 4.7 - y) / 4.7, 0, 1)); }
    return k;
  },
  // Where a person would be: up on something when they clap, on the far hand when the other one is looking for you.
  stand(run, b) {
    const Y = b.map.y, p = run.p;
    if (b.clap) return { x: X(b, 32), y: Y + 4.3 };
    if (b.strip) return { x: X(b, 32), y: Y + 4.3 };
    const q = b.h.flatMap(h => h.f).find(f => f.hunt?.set)?.hunt; if (q) return { x: q.x + (q.x > (b.cage?.x ?? b.map.cx) ? -5 : 5), y: Y };
    if (b.pin) { const f = b.pin.f.filter((q, i) => i < 4).reduce((a, q) => (Math.abs(q.T[0] - p.x) < Math.abs(a.T[0] - p.x) ? q : a)); return { x: f.T[0] - b.pin.side * 1.2, y: Y }; }
    if (b.cage) return { x: b.cage.x + b.cage.near * (b.cage.g - 1.4), y: Y };
    return ['arrive', 'calm', 'cup', 'gone'].includes(b.phase) ? null : { x: X(b, 32), y: Y + 4.3 };
  },
};

// Nothing left but a cell it has antibodies for: that same moment another breaks loose
// from the ice, in plain sight, and comes to RIG. In here there is nothing small to kill for one.
function spareCell(run, b) { const dry = run.stranded && !b.hush && b.hp > 0; if (dry && !b.dry) gift(run, b); b.dry = dry; }
function gift(run, b) {
  const p = run.p; if (run.pickups.some(c => c.seek)) return;
  const x = Math.min(p.x + 3.2, (b.cage ? b.cage.x + b.cage.g : b.map.x0 + 60) - 1.6), y = p.y + 4.2, c = dropCell(run, x, y, '?', { vx: 0, vy: 5, life: 14 });   // to the right: the sign with the dead half comes up on the left
  c.seek = true; c.t = -.5;   // it lies there a moment longer before it comes
  run.gift = run.time + 8; run.emit('handsSpare', { x, y });
}
// Whoever has only one gets a second the first time they hurt each other, and at each new act.
const second = (run, b) => { if (run.cells.length < 2) gift(run, b); };

// Once they close round RIG the gun stays down: nobody shoots through the quietest
// minute of the climb. Everything else RIG can still do.
function quiet(L) {
  if (L.quieted) return; L.quieted = true; const was = L.step;
  L.step = (run, input, dt) => { const i = was?.(run, input, dt) || input; const b = run.boss; if (!b?.hush) return i;
    if (b.eaten) return { x: 0, y: 0, aim: { x: 0, y: -1 } };   // swallowed: no dashing about behind the teeth
    return { ...i, fire: false, purge: false, aim: { x: .5 * (Math.sign(i.x) || run.p.dir), y: -1 } }; };
}

function makeHand(run, b, i, side) {
  const h = {
    i, side, dir: -side, mirror: -side, old: i === 0, O: [b.map.cx + side * 60, b.map.y + 30, 30], V: [0, 0, 0], F: [-side, 0, 0], U: [0, 0, 1], X: [0, 0, 1], G: [side, .3, .2], S: [0, -1, 0],
    to: { O: [b.map.cx + side * 60, b.map.y + 30, 30], F: [-side, 0, 0], U: [0, 0, 1], G: norm([side, .3, .2]) }, hz: 3, turn: 3, roll: 0, lean: 0, curl: .3, tremor: 0, open: 0, ice: 1, jolt: 0, solid: '', floors: [], O0: 0,
  };
  h.f = FINGERS.map((q, j) => ({ ...q, i: j, h, T: [...h.O], V: [0, 0, 0], C: [0, -1, 0], N: [0, 0, 1], to: null, mode: 'free', hz: 6, k: 0, strain: 0, warn: 0, eta: 0, wound: 0, limp: 0, jolt: 0, tuck: 1, short: 1, J: null, eye: [0, 0] }));
  for (const f of h.f) f.knuckle = run.addFoe('part', 0, 0, { w: 3.6, h: 3.6, hw: 1.8, touch: 0, weak: true, ghost: true, boss: b, shape: (...a) => disc(f.eye[0], f.eye[1], f.w * .72, ...a) || disc(f.J[1][0], f.J[1][1], f.w * .66, ...a), onHit: (r, q, n) => { f.jolt = h.jolt = 1; harm(r, b, n * tired(b)); } });
  h.body = run.addFoe('part', 0, 0, { w: 3, h: 3, hw: 1.5, touch: 0, armor: true, dull: true, hidden: true, ghost: true, boss: b, shape: (...a) => (h.O[2] > 8 ? afar(run, h, a) : trace4(h, a)), guard: () => true });   // ice: it only ever clinks
  for (let k = 0; k < 13; k++) h.floors.push(run.T.addDriven('floor', { x0: 0, x1: 1, y0: -999, y1: -999, live: false, mv: {}, hand: true, of: h }));
  return h;
}

// ---- the fight ------------------------------------------------------------

function* play(run, b) {
  yield* arrive(run, b);
  b.phase = 'rub'; b.since = b.t; while (b.hp > b.gates[0]) yield* rub(run, b);
  yield* notice(run, b);
  second(run, b); b.phase = 'catch'; b.since = b.t; for (let n = 0; b.hp > b.gates[1]; n++) { if (n % 2 === 0) yield* clap(run, b); else yield* pin(run, b, run.p.x > b.map.cx ? 1 : 0); }
  second(run, b); b.phase = 'cage'; b.since = b.t; yield* cage(run, b);
  b.phase = 'calm'; yield* calm(run, b);
}
function* hold(t, fn) { for (let s = 0; s < t; s += DT) { if (fn && fn(s / t, s)) return true; yield; } return false; }
// How far ahead of a runner it aims, in seconds. From act 2 on, running straight on isn't enough.
const lead = run => run.boss.hp <= run.boss.gates[0] ? .3 : Math.min(.18, .06 + run.diagnosis * .05);
// They lose patience every time they hurt each other. Never with someone who's nearly done for.
const pace = (run, b) => 1 - run.diagnosis * .04 + (run.p.hp <= 2 ? .25 : (b.t - b.hitT < 4 ? .12 : 0) - Math.min(.26, .035 * (b.crashes || 0)));
// From act 2 on they are quicker, but nothing big ever comes with less than .8 s of warning.
const warned = (run, b, t) => Math.max(.8, t * pace(run, b));
const place = (h, O, F, U, G, hz = 3, turn = 4) => { h.to.O = O; if (F) h.to.F = norm(F); if (U) h.to.U = norm(U); if (G) h.to.G = norm(G); h.hz = hz; h.turn = turn; };
const look = (b, x, y, k = .7) => { b.focus = { x, y, k, ky: k }; };
// While something glows, look between RIG and the nearest of it, never past them into the sky.
const gaze = (run, b) => { const p = run.p; let q = null, d = 1e9; for (const h of b.h) if (h.open > 0) for (const f of h.f.slice(0, 4)) { const e = hypot(f.J[1][0] - p.x, f.J[1][1] - p.y); if (e < d) { d = e; q = f.J[1]; } } look(b, q ? p.x + clamp(q[0] - p.x, -20, 20) * .5 : p.x, b.map.y + 8.4, q ? .85 : .5); };
const other = (b, h) => b.h[1 - h.i];

// It shivers when I say so. In a level without weather, only the ground does.
const shiver = run => { const c = run.chill; if (c && !(c.shake > 0) && !(c.tell > 0)) c.t = c.period - 1.699; else if (!c) run.emit('handsShiver', { x: run.p.x, y: run.p.y }); };

// A hunting finger. Its mark follows you, then stops: that is when to step off.
const SET = .5, DASH = .25;   // before that nobody can have seen it
// And a dash always counts: it settles on where you were when you left.
// In acts 2 and 3 it follows you a little longer. From there on you still have .45 s and more.
const SETL = run => run.boss.hp <= run.boss.gates[0] ? .55 : SET;
const loose = (run, f, k) => !f.set && k < SETL(run) && !(k > DASH && run.p.st === 'dash');
function hunt(run, b, f, k, x, y, prey = null) { const set = f.set || k >= SETL(run) || k > DASH && run.p.st === 'dash'; f.hunt = { x, y, set }; if (set && !f.set) { f.set = true; run.emit('handsSet', { x, y, f: f.i, prey: !!prey }); } b.prey = prey; }

// Poses. Each is set again every step, so a pose can travel.
const flat = (h, x, y, hz = 7, tilt = 0, d = 2.4) => { place(h, [x, y, d], [h.dir, tilt, 0], [0, 1, .16], [-h.dir * .95, .26, .16], hz, 7); };
function lay(h, curl = 0, wave = 0) { for (const f of h.f) { if (f.mode !== 'free') continue; f.hz = 14; if (f.i === 4) { f.to = h.at(13, -1.4, -14); f.Ct = f.Nt = null; continue; } const w = Math.sin(wave + f.i * .9) * .5; f.to = h.at(f.fwd + 15.4 - curl * 6, -1.5 - curl * 4 + w, f.side * 1.25); f.Ct = norm(add(h.F, h.U, -.12 - curl)); f.Nt = h.U; } }
const wall = (h, x, y, hz = 5, tuck = 0) => { place(h, [x, y, 1.6], [h.dir * .98, -.12, 0], [0, .46, .89], [-h.dir * .92, .34, .2], hz, 6); for (const f of h.f) { if (f.mode !== 'free') continue; f.hz = 13; if (f.i === 4) { f.to = h.at(15, -2.5, -10.5); f.Ct = f.Nt = null; continue; } if (hz > 20) f.hz = 40; f.to = h.at(f.fwd + 14.6 - tuck * 5, -2.4 - tuck * 3, f.side * 1.06); f.Ct = norm(add(h.F, h.U, -.55 - tuck)); f.Nt = h.U; } };
// Fingers bend toward the palm and nowhere else, so a hand that reaches down turns its back outward, the way they bow.
const BACK = h => [h.side * .72, .14, .72];
const rise = k => 6 * smooth(0, .35, k), up = H => (H.hit ? 0 : rise(H.f.warn || 0));   // it draws itself up, claw over the mark, and then all of it comes down
const claw = (h, x, y, hz = 5) => place(h, [x - h.side * 3, y + 25.4, 2.4], [h.side * .2, -1, .06], BACK(h), [-h.dir * .42, .9, .22], hz, 5);
const away = (h, b, hz = 3) => { place(h, [b.map.cx + h.side * 58, b.map.y + 13, 9], [h.dir, -.1, 0], OUT, [-h.dir * .93, .3, .25], hz, 4); h.f.forEach(f => free(f)); h.curl = .35; h.solid = ''; };

// It comes from outside, both arms across the lens like a hug, and settles down on
// either side of you. For now you are nothing but the place where it is cold.
function* arrive(run, b) {
  const p = run.p, Y = b.map.y, cx = b.map.cx, g = b.gate.left, [L, R] = b.h; b.dark = 0;
  run.emit('handsNear', { x: p.x, y: Y + 8 });
  if (g) { yield* hold(.24, k => { g.dy = -g.drop * k * k - g.py; g.py += g.dy; }); g.dy = 0; g.py = -g.drop; if (p.x < g.x1 + .6) p.x = g.x1 + .7; run.emit('handGate', { x: (g.x0 + g.x1) / 2, y: Y }); run.shake(g.x1, Y, .4); }
  if (!b.lost) {
    // The shiver first. Against the sky, eight fingers come up from behind the wall and take hold of its edge. Then they're gone.
    shiver(run); const top = Y + 14.6, peek = (h, u, grip, tap) => { const x = cx + h.side * 13.5; place(h, [x, top - lerp(34, 14, u), -18.5], [0, 1, .1], [0, .1, -1], [h.side * .15, -.98, -.1], 14, 14);
      for (const f of h.f) { const i = f.i === 4 ? 0 : f.i, s = clamp(grip * 1.9 - (h.side > 0 ? i : 3 - i) * .16, 0, 1), fx = x + (f.i === 4 ? -h.side * 7.5 : f.side * 1.25 * -h.side); f.hz = 22; f.to = [fx, top + lerp(-14, 7, u) - 9 * s + 1.7 * Math.max(0, Math.sin(tap - i * .75)) * (f.i < 4), lerp(-16.5, -10.2, s)]; f.Ct = norm([0, lerp(.5, -.95, s), lerp(.6, .3, s)]); f.Nt = norm([0, 1, -.4 * (1 - s)]); } };
    let on = 0; for (const h of b.h) { h.O = [cx + h.side * 13.5, top - 34, -18.5]; h.V = [0, 0, 0]; h.F = [0, 1, 0]; h.X = [0, 0, -1]; h.f.forEach(f => { f.T = [h.O[0], top - 14, -17]; f.V = [0, 0, 0]; }); }
    yield* hold(2.7, (k, s) => { run.shake(p.x, Y, .006 + .02 * k); b.dark = .5 * k; const u = smooth(.06, .32, k) - smooth(.9, 1, k), g = smooth(.24, .45, k) * (1 - smooth(.87, .95, k)), tap = clamp((k - .52) / .28, 0, 1) * 5.4 * Math.PI / 2; for (const h of b.h) peek(h, u, g, tap);
      if (!on && k > .4) { on = 1; for (const h of b.h) run.emit('handsPeek', { x: cx + h.side * 13.5, y: top }); run.shake(p.x, p.y, .3); } });
    run.emit('handsHug', { x: cx, y: Y + 9 });
    for (const h of b.h) { h.O = [cx + h.side * 38, Y + 27, 30]; h.V = [0, 0, 0]; h.F = norm([h.dir, -.35, -.2]); h.X = [0, .2, 1]; h.G = norm([-h.dir, .45, .3]); h.curl = .15; h.f.forEach(f => { free(f); f.T = add(h.O, h.F, 24); f.V = [0, 0, 0]; }); }
    yield* hold(2.3, (k, s) => { const u = s < .8 ? smooth(0, 1, s / 1.45) : lerp(smooth(0, 1, .8 / 1.45), 1, 1 - (1 - (s - .8) / 1.5) ** 2); b.dark = .5 + .4 * Math.sin(k * Math.PI);
      for (const h of b.h) place(h, [cx + h.side * lerp(38, h.i ? -2 : 3, u), Y + lerp(27, 11 + h.i * 5, u), lerp(30, 19 - h.i * 4, u)], [h.dir, -.2, -.1], [0, .1, 1], [-h.dir * .94, .28, .2], 5, 5);
      run.shake(p.x, p.y, .01); });
    // Drawing back, they catch each other by mistake. So the first thing you learn is what hurts them, and where.
    const O = b.h.map(h => [...h.O]);
    yield* hold(.55, k => { const u = smooth(0, 1, k) ** 1.5; for (const h of b.h) place(h, [lerp(O[h.i][0], cx + h.side * 21, u), lerp(O[h.i][1], Y + 12.5, u), lerp(O[h.i][2], 15, u)], [h.dir, -.12, -.1], [0, .1, 1], [-h.dir * .94, .28, .2], 9, 6); look(b, lerp(p.x, cx, .4), Y + 7, .8); });
    knock(run, b, L, R, cx, Y + 12, 0); run.emit('handsCatch', { x: cx, y: Y + 12 }); for (const h of b.h) { h.V = [h.side * 9, 5, 3]; h.open = 2; } const Q = b.h.map(h => [...h.O]);
    yield* hold(2, (k, s) => { for (const h of b.h) { h.tremor = .4 + Math.exp(-s * 2); place(h, [Q[h.i][0] + h.side * 2.5 * (1 - Math.exp(-s * 3)), Q[h.i][1] - 2.5 * smooth(.1, .8, k), 15], [h.dir, -.2, -.1], [0, .1, 1], [-h.dir * .94, .28, .2], 5, 5); } gaze(run, b); });
    for (const h of b.h) h.open = h.tremor = 0; b.focus = null;
  }
  // Down they come, one on each side, as gently as something that size can.
  yield* hold(b.lost ? .9 : 1.35, k => { b.dark = lerp(b.dark, .3, .02); for (const h of b.h) { flat(h, cx + h.side * 41, Y + lerp(9, 2.6, smooth(.2, 1, k)), 3.4); lay(h, .25 * (1 - k)); } });
  for (const h of b.h) run.emit('handTouch', { x: cx + h.side * 24, y: Y, f: 1 }); run.shake(cx, Y, .5);
  if (!b.lost) run.emit('say', { id: 'both_1' });
  yield* hold(b.lost ? .5 : 1, (k, s) => { for (const h of b.h) { flat(h, cx + h.side * 41 + Math.sin(s * 40 + h.i) * .1, Y + 2.6, 4); lay(h, .1); h.tremor = 1; } });
  for (const h of b.h) h.tremor = 0;
}

// Act 1. Rubbing itself warm. One palm along the deck, the other over it, and a gap
// between them just high enough for you. Ride the low one and the high one stops:
// there is something under it. It feels, it strikes, and it strikes its own twin.
const RUN = 39;
function* rub(run, b) {
  const p = run.p, Y = b.map.y, cx = b.map.cx, k0 = b.n++, lo = b.h[k0 % 2], hi = other(b, lo), first = k0 === 0, T = (first ? 1.5 : .95) * pace(run, b), S = first ? 3.9 : 2.8;
  b.view = 13; lo.O0 = cx + lo.side * 47.5; hi.O0 = cx + hi.side * 47.5; for (const h of b.h) h.f.forEach(f => free(f));
  const go = s => RUN * smooth(0, 1, clamp(s / S, 0, 1)), q = { lo, hi, eta: T + .45, at: go, k: 0, on: false };
  const pose = (s, up = 0) => { const d = go(s); flat(lo, lo.O0 + lo.dir * d, Y + 2.5, 9); lay(lo, 0, s * 9); flat(hi, hi.O0 + hi.dir * d, Y + 10.3 + up, 9, 0, 1.6); lay(hi, .12, -s * 9); };
  if (k0 && k0 % 2 === 0) shiver(run); yield* hold(.45, () => { pose(0); q.eta -= DT; });
  b.strip = q; run.emit('handsRubTell', { x: lo.O0, y: Y, dir: lo.dir, t: T });
  yield* hold(T, k => { pose(0, .5 * Math.sin(k * 20) * k); q.k = k; q.eta = T * (1 - k); lo.solid = 'flat'; look(b, lerp(p.x, cx, .5), Y + 7); });
  q.eta = 0; q.on = true; run.emit('handsRub', { x: cx, y: Y, t: S });
  let hot = 0, caught = false;
  for (let s = 0; s < S; s += DT) {
    q.at = t => go(s + t); q.s = s; pose(s); look(b, p.x, Y + 8.4, .5); run.shake(p.x, Y, .006);
    shove(run, b, lo); if (press2(run, b, hi, Y + 7.6) && !q.took) { q.took = true; rob(run, hi); }
    const on = p.on?.of === lo || p.on && p.y > Y + 3 && p.y < Y + 7 && (p.x - (lo.O[0] + lo.dir * 26)) * lo.dir < 0, under = (p.x - (hi.O[0] + hi.dir * 21)) * hi.dir < 0 && (p.x - hi.O[0]) * hi.dir > -2;
    hot = on && under ? hot + DT : 0; if (hot > .12) { caught = true; break; }
    yield;
  }
  b.strip = null;
  if (caught) yield* feel(run, b, lo, hi);
  else {
    // Nobody there. Then they rub each other, and that isn't gentle either.
    const x = (lo.O[0] + hi.O[0]) / 2 + (lo.dir * 26 + hi.dir * 26) / 2; run.emit('handsSpent', { x: cx, y: Y });
    yield* hold(.4, k => { flat(lo, lo.O[0], Y + 2.5, 5); lay(lo); flat(hi, hi.O[0], Y + 11.4 - 3.6 * smooth(.45, 1, k), 14); lay(hi, .1); });
    knock(run, b, lo, hi, x, Y + 6, 0); lo.open = hi.open = 2;
    yield* hold(1.7, k => { flat(lo, lo.O[0], Y + 2.5, 5); lay(lo); flat(hi, hi.O[0], Y + 13, 4); lay(hi, .2); gaze(run, b); return b.hp <= floorOf(b) + .02; });
  }
  lo.solid = ''; hi.solid = ''; lo.open = hi.open = 0; b.focus = null;
  yield* hold(.75, () => { for (const h of b.h) { flat(h, cx + h.side * 48, Y + (h === lo ? 4 : 10), 4.4); lay(h, .3); } });
}
// It has stopped on top of you. A finger lifts, and comes down where you stand. The
// third time it has had enough: three fingers, one after the other, all along its twin.
function* feel(run, b, lo, hi) {
  const p = run.p, Y = b.map.y, ox = lo.O[0], hx = hi.O[0], many = b.n >= 3 ? [1, 2, 0] : [1]; let x = p.x, y = Y + 5;
  const span = () => { const s = segs(lo), a = s.map(q => [q[0][0], q[1][0]]).flat(); return [Math.min(...a) + 2, Math.max(...a) - 1]; };
  for (let n = 0; n < many.length; n++) {
    const f = hi.f[many[n]], last = n === many.length - 1, T = (n ? .78 : 1) * pace(run, b); run.emit('handTell', { x: p.x, y: Y + 5, f: f.i }); f.eta = T + .12;
    yield* hold(T, k => {
      flat(lo, ox + Math.sin(b.t * 33) * .06, Y + 2.5, 7); lay(lo); flat(hi, x - hi.dir * 21.5, Y + 14.6, 6, -.08); lay(hi, .3); look(b, x, Y + 8, .6);
      if (loose(run, f, k)) { const [a, c] = span(); x = clamp(p.x + p.vx * lead(run), a, c); y = topAt(lo, x) ?? y; }
      hunt(run, b, f, k, x, y); f.warn = k; f.aim = [x, y, 0]; f.hz = 10; f.to = [x - hi.dir * 1.6, y + 6.4 + 2.6 * smooth(.3, .8, k), 1]; f.Ct = [hi.dir * .3, -.93, -.1]; f.Nt = [-hi.dir * .3, .9, .2];
    });
    press(f, x, y, { C: [hi.dir * .3, -.94, -.05], N: [-hi.dir * .4, .85, .2], on: lo });
    yield* hold(.14);
    if (last) break;
    // It hurts, and it doesn't stop.
    knock(run, b, lo, hi, x, y, n);
    yield* hold(.12, () => { flat(lo, ox, Y + 2.5, 7); lay(lo); }); free(f);
  }
  yield* stunned(run, b, lo, hi, x, y);
}
function knock(run, b, hit, by, x, y, n) { harm(run, b, NOTCH * .5 * b.ease); hit.jolt = by.jolt = 1; hit.ice = Math.max(0, hit.ice - .08); hit.V[1] -= 4; b.prey = null; run.stop = .04; run.score += 400; run.shake(x, y, .6); run.emit('handsKnock', { x, y, h: hit.i, by: by.i, n }); }
const closest = (h, x) => h.f.slice(0, 4).reduce((a, q) => (Math.abs(q.T[0] - x) < Math.abs(a.T[0] - x) ? q : a));
// Hand on hand. The ice flies off, both of them let go of everything, and it hurts.
function* stunned(run, b, hit, by, x, y, t = 2.6) {
  b.prey = null; const p = run.p, sag = [[0, 0], [0, 0]];
  crash(run, b, hit, by, x, y); const O = [hit.O[0], hit.O[1]], Q = [by.O[0], by.O[1]]; let limp = false;
  yield* hold(t, (k, s) => { const j = Math.exp(-s * 2.2);
    // It gives way, down and towards you, until its nearest ring is close enough for any gun.
    if (!limp && s > .12) { limp = true; for (const h of [hit, by]) if (h.F[1] < -.6) h.f.forEach(f => { if (f.mode !== 'free') free(f); f.hz = 9; }); }
    for (const h of [hit, by]) { const g = sag[h.i], f = h.f.slice(0, 4).reduce((a, q) => (hypot(q.eye[0] - p.x, q.eye[1] - p.y - 1) < hypot(a.eye[0] - p.x, a.eye[1] - p.y - 1) ? q : a)), dx = p.x - f.eye[0], dy = p.y + 4.2 - f.eye[1]; if (s > .12) { g[0] = clamp(g[0] + clamp(dx - Math.sign(dx) * 5.6, -9, 9) * (Math.abs(dx) > 5.6) * DT * 2.4, -8, 8); g[1] = clamp(g[1] + clamp(dy, -9, 0) * DT * 2.2, -7, 0); } }
    hit.to.O = [O[0] - hit.dir * 1.4 * j + sag[hit.i][0], O[1] - .3 * j + sag[hit.i][1], hit.to.O[2]]; by.to.O = [Q[0] - by.dir * 2 * j + sag[by.i][0], Q[1] + 1.4 * smooth(0, .3, k) + sag[by.i][1], by.to.O[2]]; hit.tremor = by.tremor = .5 + j; gaze(run, b); return b.hp <= floorOf(b) + .02; });
  hit.tremor = by.tremor = 0; for (const h of [hit, by]) { h.open = 0; h.f.forEach(f => free(f)); }
}
function crash(run, b, hit, by, x, y) {
  hit.open = by.open = 9; hit.ice = Math.max(0, hit.ice - .2); by.ice = Math.max(0, by.ice - .1); hit.jolt = by.jolt = 1; hit.V[1] -= 9; by.V[1] += 12;
  harm(run, b, NOTCH * b.ease); b.crashes = (b.crashes || 0) + 1; if (b.crashes === 1) second(run, b); run.stop = .06; run.score += 800; run.shake(x, y, .9); run.emit('handsCrash', { x, y, h: hit.i, by: by.i, n: b.crashes });
}

// They draw back. They have understood that you are not an itch.
function* notice(run, b) {
  const p = run.p, Y = b.map.y; run.emit('handsNotice', { x: p.x, y: p.y }); for (const h of b.h) away(h, b, 4);
  yield* hold(.7);
  // Both come back and lean in, fingers spread, one on each side. A good look.
  run.emit('say', { id: 'both_2' });
  yield* hold(1.25, (k, s) => { look(b, p.x, Y + 6, .6); for (const h of b.h) { place(h, [p.x + h.side * 27, Y + 12 + Math.sin(s * 3 + h.i * 2), 6], [h.dir * .9, -.42, 0], [0, .4, .9], [-h.dir * .85, .45, .25], 4, 4); h.curl = .15 + .15 * Math.sin(s * 7 + h.i); } });
}

// Between two closing hands: it counts when the fingertip you can see has reached you.
function caught(b, x, p, k) {
  if (p.y > b.map.y + 3.8 || p.st === 'down') return false; const h = b.h[p.x > x ? 1 : 0], tip = Math.min(...h.f.slice(0, 4).map(f => (f.T[0] - x) * h.side)), d = Math.abs(p.x - x);
  return d < tip + 6 && (d > tip - .7 || k > .97 && tip < 2.5);
}
// Act 2. Clap: a wall from either side, and the way out is up. They always hit each other.
function* clap(run, b) {
  const p = run.p, Y = b.map.y, T = b.claps ? warned(run, b, 1) : 1.5, q = { x: p.x, k: 0, eta: T + .5 + .3 }; b.claps = 1; let hit = false; b.view = 11; for (const h of b.h) h.f.forEach(f => free(f));
  const pose = (g, tuck, hz) => { for (const h of b.h) wall(h, q.x + h.side * (25.8 + g), Y + 3.6, hz, tuck); };
  yield* hold(.5, () => { q.x = clamp(p.x, X(b, 15), X(b, 49)); pose(12, 0, 5); q.eta -= DT; });
  b.clap = q; run.emit('handsClapTell', { x: q.x, y: Y, t: T });
  yield* hold(T, k => { if (k < .6) q.x = clamp(p.x + p.vx * lead(run), X(b, 15), X(b, 49)); q.k = k; q.eta = T * (1 - k) + .3; pose(12 + 2.5 * smooth(.6, 1, k), 0, 7); look(b, q.x, Y + 8.4, .6); });
  run.emit('handsClapGo', { x: q.x, y: Y });
  yield* hold(.3, k => { q.eta = .3 * (1 - k); const g = 14.5 * (1 - k * k); for (const h of b.h) { wall(h, q.x + h.side * (25.8 + g), Y + 3.6, 26, 0); }
    if (!hit && caught(b, q.x, p, k)) { hit = true; bump(run, b, q.x, p.y, 'clap'); p.vy = 23; p.vx = 0; p.on = null; } });
  b.clap = null; for (const h of b.h) { h.O = [q.x + h.side * 25.8, Y + 3.6, 1.6]; h.V = [0, 0, 0]; h.solid = 'side'; drive(b, h, 0); wall(h, h.O[0], h.O[1], 26); for (const f of h.f) if (f.i < 4) { f.T = [...f.to]; f.V = [0, 0, 0]; } }
  // Whoever was in the air rides up on their knuckles.
  if (!hit) { const y = Math.max(topAt(b.h[0], p.x) ?? -1e9, topAt(b.h[1], p.x) ?? -1e9); if (p.y < y) { p.y = y + .05; p.vy = Math.max(p.vy, 9); p.on = null; p.st = 'air'; } }
  run.emit('handsClap', { x: q.x, y: Y + 4, hit });
  yield* stunned(run, b, b.h[b.n++ % 2], b.h[b.n % 2], q.x, Y + 5, hit ? 1.6 : 2.7); yield* answer(run, b, b.h[b.n % 2]);
  for (const h of b.h) h.solid = ''; if (b.hp > b.gates[1]) yield* hold(.45, () => { pose(16, 0, 5); });
}

// One hand holds the ground down while the other looks for you with a fingertip.
// One or two fingers after RIG. The first goes for him. The second, when there is one, comes down
// beside it, on the side away from the other hand: running from both is hard, and the short way
// out is always the rule, over to the hand they'd hit. Gives back the finger that hit a hand.
function* hunting(run, b, L, mark, pose, each) {
  // Whoever has just got out of one beam has this long before the next one so much as shows.
  while (b.t - (b.near ?? -9) < BREATH && b.hp > 0) { each(0); yield; }
  let struck = null, left = L.length; for (const H of L) { H.f.eta = H.t + .13; } run.emit('handTell', { x: run.p.x, y: b.map.y, f: L[0].f.i });
  for (let s = 0; left && !struck && b.hp > 0; s += DT) {
    each(s); let prey = null;
    for (const H of L) {
      const f = H.f, k = s / H.t; if (H.done) continue;
      if (k < 1) { if (H.x === undefined || (H.side ? !L[0].f.set && !L[0].hit : loose(run, f, k))) mark(H, L[0]); hunt(run, b, f, k, H.x, H.y, H.bar); if (H.bar) prey ||= H.bar; f.warn = k; f.hz = 11; pose(H, k); }
      else if (!H.hit) { H.hit = s; if (Math.abs(run.p.x - H.x) < 4.5) b.near = b.t; press(f, H.x, H.py ?? H.y, { ...H.press, on: H.on }); }
      else if (s > H.hit + .13) { H.done = true; left--; if (H.on) struck = H; }
    }
    b.prey = prey; if (!struck) yield;
  }
  // One of them has hit a hand: the other lets go that same moment. What you've earned is safe.
  if (struck) for (const H of L) if (H !== struck) free(H.f);
  return struck;
}
// The opening is over, and the hand that did it pays you back at once: index, then middle finger,
// while the other hand pulls up out of the way.
function* answer(run, b, by) {
  if (b.hp <= floorOf(b) + .02) return; const p = run.p, Y = b.map.y, O = other(b, by); for (const h of b.h) { h.solid = ''; h.f.forEach(q => free(q)); }
  for (let n = 0; n < 2; n++) { const f = by.f[n], H = { f, t: warned(run, b, .95), press: { C: [by.dir * .28, -.95, -.05], N: [by.side * .7, .6, .3] } };
  yield* hunting(run, b, [H], H => { H.x = clamp(p.x + p.vx * lead(run), X(b, 4), X(b, 60)); const g = run.T.ground(H.x, p.y + .5); H.y = g ? g.y : Y; H.on = H.bar = null; },
    (H, k) => { f.aim = [H.x, H.y, 0]; f.to = [H.x + by.side * 2.2, H.y + 8 + 3 * smooth(.3, .8, k), 2.8]; f.Ct = [by.dir * .3, -.93, -.2]; f.Nt = [by.side * .6, .5, .6]; },
    () => { const x = H.x ?? p.x; place(by, [x + by.side * 7, (H.y ?? Y) + 25.5 + up(H), 5.4], [by.dir * .3, -.95, -.05], BACK(by), [-by.dir * .55, .8, .25], H.hit ? 11 : 7); by.curl = .85; wall(O, x + O.side * 38, Y + 9, 5); look(b, x, Y + 8.4, .6); });
  b.prey = null; yield* hold(.12); free(f); }
}
const BREATH = .6, BESIDE = 3.1;   // how far the second finger lands from the first
function* pin(run, b, i) {
  const p = run.p, Y = b.map.y, A = b.h[i], B = other(b, A), cA = clamp(p.x + A.side * 3, X(b, 14), X(b, 50)), T = 1.1 * pace(run, b), spot = f => cA - f.side * 1.8 * A.dir; b.view = 11;
  for (const h of b.h) h.f.forEach(f => free(f)); A.solid = B.solid = ''; run.emit('handsPin', { x: cA, y: Y, h: i });
  A.f.slice(0, 4).forEach((f, n) => { f.eta = T + .12 + n * .07; });
  yield* hold(T, k => { claw(A, cA, Y + rise(k)); for (const f of A.f.slice(0, 4)) { f.warn = k; f.aim = [spot(f), Y, 0]; f.hz = 9; f.to = [spot(f), Y + 9.5 + 2 * k, 3.6]; f.Ct = [0, -.93, -.3]; f.Nt = [0, .4, .9]; } place(B, [p.x + B.side * 15, Y + 27, 9], [B.dir * .4, -.9, 0], BACK(B), [-B.dir * .6, .76, .25], 4); B.curl = .8; look(b, lerp(p.x, cA, .4), Y + 8.4, .6); });
  claw(A, cA, Y, 7); for (const f of A.f.slice(0, 4)) { press(f, spot(f), Y, { C: [f.side * .03, -.98, -.05], N: [-.7 * A.dir, .62, .3] }); yield* hold(.07); }
  A.solid = 'claw'; b.pin = A; yield* hold(.25);
  let done = false;
  for (let n = 0; n < 5 && !done && b.hp > b.gates[1]; n++) {
    // One finger first, so you see how it goes. Then two, and two again before they get stuck.
    const t = n ? warned(run, b, .88) : 1, out = Math.sign(p.x - cA) || B.side, L = [{ f: B.f[0], t }]; if (n) L.push({ f: B.f[1], t: t + .03, side: out });   // two of them are one wide blow: out of one must never be into the other
    for (const H of L) H.press = { C: [B.dir * .28, -.95, -.05], N: [B.side * .7, .6, .3] };
    const xs = () => A.f.slice(0, 4).map(q => q.T[0]);
    const struck = yield* hunting(run, b, L, (H, first) => {
      const x = H.side ? clamp(first.x + H.side * BESIDE, X(b, 3), X(b, 61)) : clamp(p.x + p.vx * lead(run), X(b, 6), X(b, 58)), g = run.T.ground(x, p.y + .5), q = xs(), top = g?.o.of === A ? topAt(A, x) : null;
      // Over the hand is on the hand, between two fingers too, and on a shelf that runs through it.
      H.x = x; H.y = g ? g.y : Y; H.on = top !== null || x > Math.min(...q) - 2.4 && x < Math.max(...q) + 2.4 ? A : null; H.bar = H.on ? closest(A, x) : null; if (top !== null) H.y = top; else if (H.on) { H.x = H.bar.T[0]; H.y = Y + 1.4; }
    }, (H, k) => { const f = H.f; f.aim = [H.x, H.y, 0]; f.to = [H.x + B.side * 2.2, H.y + 8 + 3 * smooth(.3, .8, k), 2.8]; f.Ct = [B.dir * .3, -.93, -.2]; f.Nt = [B.side * .6, .5, .6]; },
    () => { claw(A, cA, Y); const H = L[0], x = H.x ?? p.x, y = H.y ?? Y; place(B, [x + B.side * 7, y + 25.5 + up(H), 5.4], [B.dir * .3, -.95, -.05], BACK(B), [-B.dir * .55, .8, .25], H.hit ? 11 : 7); B.curl = .85; look(b, lerp(x, cA, .35), Y + 8.4, .6); });
    b.prey = null; if (struck) { b.pin = null; A.solid = ''; yield* stunned(run, b, A, B, struck.x, struck.y); yield* answer(run, b, B); done = true; }
    else if (n % 2) { yield* hold(.12); for (const H of L) free(H.f); }
    else { for (const H of L) H.f.strain = 1; yield* hold(n ? n < 3 ? .8 : 1.3 : .4, () => { claw(A, cA, Y); return b.hp <= b.gates[1]; }); for (const H of L) free(H.f); }
  }
  b.pin = null; A.solid = ''; for (const h of b.h) h.f.forEach(f => free(f));
  if (b.hp > b.gates[1]) yield* hold(.45, () => { for (const h of b.h) wall(h, clamp(p.x, X(b, 15), X(b, 49)) + h.side * 40, Y + 3.6, 5); });
}

// Act 3. Laced over you like a cage. The bars walk in, and the thumbs come looking.
// Stand by a bar and the other hand's thumb breaks it for you.
const GAP = [15, 11.4, 8, 5.4];
function* cage(run, b) {
  const p = run.p, Y = b.map.y; let c = clamp(p.x, X(b, 25), X(b, 39)), step = 0, first = true; b.view = 12;
  for (const h of b.h) { h.f.forEach(f => free(f)); h.solid = ''; }
  while (b.hp > 0) {
    // Down come the bars, outermost first.
    const bar = (h, f, g) => c + h.side * (g + [0, 3.7, 7.4, 10.7][f.i]), over = (g, up = 0, hz = 5) => { for (const h of b.h) claw(h, c + h.side * (g + 6.6), Y + up, hz); }, T = first ? 1.3 * pace(run, b) : warned(run, b, 1), g0 = GAP[step];
    run.emit('handsCage', { x: c, y: Y, g: g0, t: T }); for (const h of b.h) for (const f of h.f.slice(0, 4)) f.eta = T + .12 + (3 - f.i) * .09;
    yield* hold(T, k => { over(g0, rise(k)); look(b, c, Y + 8.4, .8); for (const h of b.h) for (const f of h.f.slice(0, 4)) { f.warn = k; f.aim = [bar(h, f, g0), Y, 0]; f.hz = 9; f.to = [bar(h, f, g0), Y + 9.5 + 2 * k, 3.4]; f.Ct = [0, -.94, -.25]; f.Nt = [0, .4, .9]; } });
    over(g0, 0, 7);
    for (const i of [3, 2, 1, 0]) { for (const h of b.h) press(h.f[i], bar(h, h.f[i], g0), Y, { C: [0, -.99, -.06], N: [h.side * .6, .66, .35] }); yield* hold(.09); }
    yield* hold(.1); first = false; const q = b.cage = { x: c, g: g0, near: 1, step }; for (const h of b.h) h.solid = 'claw';
    if (p.x < c - g0 + .8 || p.x > c + g0 - .8) p.x = clamp(p.x, c - g0 + .8, c + g0 - .8);
    let broke = false;
    while (!broke && b.hp > 0) {
      // A thumb. It comes from the hand farther from you, so it lands on the nearer one. The
      // first time it's alone. After that the other thumb comes with it.
      const near = p.x > c ? b.h[1] : b.h[0], far = other(b, near), t = b.thumbs ? warned(run, b, .96) : 1.3, L = [{ f: far.f[4], prey: near, t }]; if (b.thumbs) L.push({ f: near.f[4], prey: far, t: t + .03, side: -near.side }); q.near = near.side; b.thumbs = (b.thumbs || 0) + 1;
      for (const H of L) H.press = { C: [H.prey.side * .2, -.97, -.05], N: [-H.prey.side * .6, .7, .3] };
      const struck = yield* hunting(run, b, L, (H, first) => {
        const P = H.prey, bar = P.f[0]; H.x = clamp(H.side ? first.x + H.side * BESIDE : p.x + p.vx * lead(run), c - q.g + .4, c + q.g - .4); H.y = Y;
        H.on = Math.abs(bar.T[0] - H.x) < 2.7 || !H.side && p.on?.of === P ? P : null; H.bar = H.on ? bar : null; if (H.on) H.x = bar.T[0] - P.side * .9; H.py = Y + (H.on ? 1.2 : 0);
      }, (H, k) => { const f = H.f, S = H.prey.side; f.aim = [H.x, H.py, 0]; f.to = [H.x - S * 1.8, Y + 9 + 1.6 * smooth(.1, .45, k) + 3 * smooth(SET, SET + .25, k), 2.6]; f.Ct = [S * .2, -.95, -.15]; f.Nt = [-S * .5, .7, .5]; },
      () => { over(q.g); look(b, c, Y + 8.4, .8); });
      b.prey = null; if (struck) { b.cage = null; for (const h of b.h) h.solid = ''; const P = struck.prey; yield* stunned(run, b, P, other(b, P), struck.x, Y + 2, 2.8); yield* answer(run, b, other(b, P)); step = Math.max(0, step - 1); broke = true; }
      else if (L.length > 1 && !q.again) { q.again = true; yield* hold(.12, () => over(q.g)); for (const H of L) free(H.f); }
      else { // It missed, so the whole cage walks in.
        q.again = false;
        for (const H of L) H.f.strain = 1; yield* hold(.8, () => over(q.g)); for (const H of L) free(H.f); if (b.hp <= 0) break;
        if (step < 3) { step++; const g1 = GAP[step], a = q.g; run.emit('handsShut', { x: c, y: Y, g: g1 });
          yield* hold(.7, k => { q.g = lerp(a, g1, smooth(.15, .9, k)); over(q.g); for (const h of b.h) for (const f of h.f.slice(0, 4)) { const x = bar(h, f, q.g); f.aim = [x, Y + 1.1 * Math.sin(clamp(k * 1.5 - (3 - f.i) * .12, 0, 1) * Math.PI), 0]; } });
        } else { // As small as it gets: they clench. Up and out, or be squeezed.
          b.cage = null; yield* clench(run, b, c); step = 0; broke = true;
        }
      }
    }
    b.cage = null; if (b.hp > 0) { c = clamp(p.x, X(b, 24), X(b, 40)); for (const h of b.h) { h.solid = ''; h.f.forEach(f => free(f)); } yield* hold(.6, () => { over(17); look(b, c, Y + 8.4, .6); }); }
  }
}
function* clench(run, b, c) {
  const p = run.p, Y = b.map.y, T = 1.45 * pace(run, b), q = b.clap = { x: c, k: 0, eta: T + .2 }; let hit = false; run.emit('handsClapTell', { x: c, y: Y, t: T }); for (const h of b.h) h.solid = '';
  yield* hold(T, k => { q.k = k; q.eta = T * (1 - k) + .2; for (const h of b.h) { claw(h, c + h.side * (12 + 2 * k), Y, 5); h.tremor = k; } });
  yield* hold(.2, k => { q.eta = .2 * (1 - k); for (const h of b.h) for (const f of h.f.slice(0, 4)) f.aim = [c + h.side * (lerp(5.4, .8, k) + [0, 3.2, 6.4, 9.2][f.i]), Y + 1.6 * k, 0]; if (!hit && caught(b, c, p, k)) { hit = true; bump(run, b, c, p.y, 'clench'); p.vy = 23; p.on = null; } });
  b.clap = null; run.emit('handsClap', { x: c, y: Y + 4, hit }); yield* stunned(run, b, b.h[0], b.h[1], c, Y + 4, 2.8);
}

// What they do with something small and warm. Side by side, palms up, thumbs outside; the claws stand up behind
// RIG and curl in over him. pitch: how far the fingers point up; roll: how far the outer edges are raised; flex: how
// far each joint bends, in degrees, and fan how much of that each finger does, index to little; in: 1 they curl in
// toward each other, 0 they stand straight up. thumb: where its tip is, on the hand.
const FLAT = { pitch: .06, roll: .24, flex: [2, 5, 4], fan: [1, 1, 1, 1], in: 0, thumb: [13, -1.5, -13.5] };
const HOLD = { pitch: .44, roll: .42, flex: [36, 32, 30], fan: [1.08, 1, .96, .86], in: .3, thumb: [13.5, -8, -9.5] };
const REST = { pitch: .16, roll: .4, flex: [-8, 12, 16], fan: [1.2, 1, .8, .6], in: .5, thumb: [13.5, -5, -12] };
const DIP = { pitch: .2, roll: .5, flex: [-7, 14, 18], fan: [1.2, 1, .8, .6], in: .6, thumb: [13.5, -6.5, -11] }, FLING = { pitch: .3, roll: .16, flex: [-14, 4, 6], fan: [1, 1, 1, 1], in: 0, thumb: [12.5, -2, -14] };
const blend = (a, b, k) => ({ pitch: lerp(a.pitch, b.pitch, k), roll: lerp(a.roll, b.roll, k), in: lerp(a.in, b.in, k), flex: mix(a.flex, b.flex, k), thumb: mix(a.thumb, b.thumb, k), fan: a.fan.map((q, i) => lerp(q, b.fan[i], k)) });
// A palm is narrower at the wrist: turned out by SPLAY, the two edges meet all the way. HOLLOW: how far from the wrist RIG
// stands; OUTER: how far toward you they carry him, clear of wall and tusks; UNDER: where they rest, below the opening.
const SPLAY = .12, HOLLOW = 8.2, EDGE = r => 6.7 - 2 * Math.sin(r), SKIN = 2.4, OUTER = 8.5, NEAR = 6, UNDER = -8.6;
function bowl(b, q, at, reach) {
  const c = Math.cos(q.pitch), s = Math.sin(q.pitch), C = Math.cos(q.roll), R = Math.sin(q.roll);
  for (const h of b.h) {
    const U = [h.side * R, -C * c, -C * s], F0 = [0, s, -c], S0 = [-h.side * C, -R * c, -R * s], F = norm(add(F0, S0, -SPLAY)), S = norm(add(S0, F0, SPLAY)); h.F = h.to.F = F; h.X = h.to.U = U; h.to.G = norm([h.side * .82, -.42, .4]); if (!h.cupped) { h.cupped = true; h.G = [...h.to.G]; } h.turn = 4;
    h.O = add(add(add([at.x, at.y, at.d], F, -reach), S, -EDGE(q.roll)), U, SKIN); h.to.O = [...h.O]; h.V = [0, 0, 0]; const on = v => add(add(add(h.O, F, v[0]), U, v[1]), S, v[2]);
    for (const f of h.f) {
      if (f.mode !== 'free') free(f); f.limp = 0; f.hz = 30; if (f.i === 4) { f.to = on(q.thumb); f.Ct = f.Nt = null; f.T = [...f.to]; f.V = [0, 0, 0]; continue; }
      const live = Math.sin(b.t * 1.1 + f.i * .8 + h.i) * 1.6; let a = 0, x = f.fwd, y = 0; for (let n = 0; n < 3; n++) { a += (q.flex[n] * q.fan[f.i] + (n ? live : 0)) * Math.PI / 180; x += Math.cos(a) * f.len[n]; y -= Math.sin(a) * f.len[n]; }
      f.to = on([x, y, f.side * 1.04 + y * Math.tan(q.roll) * (1 - q.in)]); f.T = [...f.to]; f.V = [0, 0, 0]; f.Nt = [...U]; f.Ct = f.C = norm(add(add([0, 0, 0], F, Math.cos(a)), U, -Math.sin(a)));
    }
  }
}

// The end. They stop. They are cold, and they are tired, and you are warm.
export { calm as ending };
function* calm(run, b) {
  const p = run.p, Y = b.map.y, cx = b.map.cx, [L, R] = b.h; b.strip = b.clap = b.cage = b.pin = b.prey = null; run.bolts.length = 0;
  for (const h of b.h) { h.solid = ''; h.open = 0; h.f.forEach(f => { free(f); f.limp = 1; f.knuckle.ghost = true; }); h.body.ghost = true; h.V[1] += 10; }
  // The blow. Everything stands still. Then both of them fly up, every finger stiff and spread, and it roars.
  run.stop = .3; run.slow = .3; run.emit('handsBroken', { x: p.x, y: Y + 8 }); run.shake(p.x, p.y, 1); const px = () => clamp(p.x, X(b, 24), X(b, 40)); let roar = false; b.view = 13;
  yield* hold(1.7, (k, s) => { if (s > .12) run.slow = 1; const u = smooth(0, .3, k); for (const h of b.h) { place(h, [px() + h.side * lerp(14, 21, u), Y + lerp(25, 31, u), 5], [h.side * .3 * u, -1, .12 * u], OUT, [h.side * .5, .85, .15], 9, 7); h.curl = .05 + .05 * Math.sin(s * 37 + h.i); h.tremor = 6 * smooth(.15, .35, k) * (1 - k * .5); } look(b, p.x, Y + 11, .6);
    if (!roar && k > .22) { roar = true; run.emit('handsRoar', { x: p.x, y: Y + 14, t: 1.3 }); } if (roar) run.shake(p.x, p.y, .05 * (1 - k)); });
  // And it goes out of them: they drop, past the edge, out of sight. Then nothing, for a breath. He's alone up there.
  yield* hold(.95, k => { for (const h of b.h) { place(h, [px() + h.side * lerp(21, 34, k), Y + 31 - 62 * k * k, 5 + 9 * k], [h.side * .2, -1, .1], null, null, 9, 5); h.curl = .1 + .7 * k; h.tremor = 2 * (1 - k); } look(b, p.x, Y + lerp(11, 7, k), .6); });
  run.emit('handsHush', { x: p.x, y: Y }); for (const h of b.h) h.tremor = 0; for (const f of run.foes) if (f.boss === b) f.burn = 0;   // nothing burns in the quietest minute
  yield* hold(.7, () => look(b, p.x, Y + 7, .6));
  // And then, very slowly, they come. Nothing you do can hurt them now, or you.
  b.phase = 'cup'; b.hush = b.t; run.shots.length = 0; Object.assign(run.gun, { charge: 0, armed: false, ball: null, beam: null }); const Q = b.cup = { x: clamp(p.x, X(b, 15), X(b, 49)), y: Y, d: 0, k: 0, g: 9, slope: .2 };
  for (const h of b.h) { h.mirror = h.side; h.tremor = 0; h.curl = .3; }
  // They open below him, in front of the deck. He sees what's coming, and wherever he runs, they're under him.
  const OPEN = { pitch: .62, roll: .42, flex: [42, 16, 8], fan: [1.05, 1, .98, .94], in: .1, thumb: [13.5, -4, -12] }, base = Q.y = Y - 8.5, at = { x: Q.x, y: 0, d: 0 }, drop = o => { o.live = false; o.gone = 1e9; if (p.on === o) p.on = null; };
  yield* hold(2.5, k => { const u = smooth(0, .92, k); at.y = lerp(Y - 40, base, u); at.d = lerp(15, 11.5, u); if (k < .55) { Q.x += (clamp(p.x, X(b, 15), X(b, 49)) - Q.x) * Math.min(1, DT * 6); at.x = Q.x; } bowl(b, OPEN, at, HOLLOW); Q.g = lerp(40, .3, smooth(.3, .92, k) ** .5); Q.k = u; if (k > .5) run.taken = true; look(b, Q.x, lerp(Y + 6, Y - 1, u), lerp(.6, 1, u)); b.view = lerp(11, 14, u); });
  // One breath. The deck groans under him. Then it isn't there any more, and he falls, and they have him.
  const under = b.deck.filter(o => o.x1 > Q.x - 12 && o.x0 < Q.x + 12).sort((a, c) => Math.abs(a.x0 + a.x1 - 2 * Q.x) - Math.abs(c.x0 + c.x1 - 2 * Q.x)); run.emit('handsGroan', { x: Q.x, y: Y });
  yield* hold(.6, k => { for (const o of under) o.gives = 40 + 50 * k; bowl(b, OPEN, at, HOLLOW); look(b, Q.x, Y - 1, 1); });
  under.unshift(...b.shelves.filter(o => o.live && o.y0 < p.y + .5 && o.x1 > Q.x - 3 && o.x0 < Q.x + 3)); const tiles = under.length;   // a shelf he's on goes too, first of all
  p.on = null; p.st = 'air'; p.stT = 0; p.vx = p.vy = 0; Q.on = true; run.emit('handsGive', { x: Q.x, y: Y, x0: under[0].x0, x1: under[0].x1 });
  for (let t = 0; t < 2 && !p.on?.hand; t += DT) { while (under.length && (t >= .03 * (tiles - under.length) || under[0].x0 < p.x + 1.5 && under[0].x1 > p.x - 1.5)) drop(under.shift()); const u = smooth(0, .5, t); Q.d = OUTER * smooth(.08, .46, t); p.x += (Q.x - p.x) * Math.min(1, DT * 14); at.d = lerp(11.5, OUTER, u); bowl(b, OPEN, at, HOLLOW); look(b, Q.x, lerp(Y - 1, base + 6, u), 1); b.view = lerp(14, 9, u); yield; }
  Q.d = OUTER; run.emit('handsCup', { x: Q.x, y: Q.y }); run.shake(Q.x, Q.y, .55); under.forEach(drop);
  // They give under his weight, come back up, and close. What still hangs over him comes down, shaken loose.
  const loose = b.shelves.filter(o => o.live).sort((a, c) => a.y0 - c.y0), hung = loose.length;
  yield* hold(2.1, (k, s) => {
    Q.y = base - 1.9 * Math.exp(-3.4 * s) * Math.sin(Math.min(Math.PI * 3, 7.5 * s)) + 2 * smooth(.45, 1, k); bowl(b, blend(OPEN, HOLD, smooth(.12, .8, k)), Q, HOLLOW); look(b, Q.x, Q.y + 6, 1); b.view = lerp(9, 7, k);
    if (loose.length && k > .06 + .07 * (hung - loose.length)) { const o = loose.shift(); drop(o); for (const c of run.pickups) if (c.x > o.x0 - 1 && c.x < o.x1 + 1 && c.y > o.y0 && c.y < o.y0 + 4) c.gone = true; run.emit('handsBrush', { x0: o.x0, x1: o.x1, y: o.y0 }); }
  });
  // Up, past the collar, past the jaw.
  const top = b.map.mouth, y0 = Q.y, x0 = Q.x; run.emit('handsLift', { x: Q.x, y: Q.y, t: 7 });
  yield* hold(7, k => { const u = smooth(0, 1, k), open = smooth(.72, 1, k); Q.y = lerp(y0, top.y + UNDER, u); Q.x = lerp(x0, top.x, smooth(.15, .95, k)); Q.d = lerp(OUTER, NEAR, open); b.lift = u; bowl(b, blend(HOLD, REST, open), Q, HOLLOW); b.view = lerp(7, 31, smooth(.05, 1, k)); look(b, Q.x, Q.y + lerp(6, 12.3, smooth(.45, 1, k)), 1); });   // the whole eye, and RIG just above the words
  run.emit('say', { id: 'both_3' });
  yield* hold(3.2, k => { const u = smooth(.8, 1, k); bowl(b, REST, Q, HOLLOW); b.view = lerp(31, 17, u); look(b, Q.x, Q.y + lerp(12.3, 6.5, u), 1); });   // the line is 2.6 s long, and nothing moves before the next one is heard
  // "Down you go." They sink a little, and toss him up, like a nut.
  run.emit('say', { id: 'both_4' }); b.fed = true; run.emit('handsOpen', { x: Q.x, y: Q.y }); const rest = Q.y, eye = [Q.x, Q.y + 6.5];
  yield* hold(1.24, k => { const u = smooth(.15, .95, k); Q.y = rest - 2.6 * u; bowl(b, blend(REST, DIP, u), Q, HOLLOW); look(b, eye[0], eye[1], 1); });
  const low = Q.y; yield* hold(.16, k => { Q.y = lerp(low, rest + 1, k * k); bowl(b, blend(DIP, FLING, k * k), Q, HOLLOW); look(b, eye[0], eye[1], 1); });
  Q.on = false; b.phase = 'gone'; run.emit('handsDrop', { x: p.x, y: p.y }); p.on = null; p.st = 'air'; p.stT = 0; p.vx = 0; p.spin = .84; const d0 = Q.d, from = Q.y;
  p.vy = Math.sqrt(120 * (top.y + 3.2 - p.y));
  // He goes up over the low teeth and in. The bite and the light going out are the last thing there is to see.
  for (let t = 0; !b.eaten || b.t - b.eaten < 1.9; t += DT) {
    if (!b.eaten) { p.x += (top.x - p.x) * DT * 6; if (p.vy < 0 && p.y < top.y + 1.6) { b.eaten = b.t; run.won = true; run.emit('handsSwallow', { x: p.x, y: p.y }); } }
    Q.d = d0 * (1 - smooth(0, .4, t)); const k = smooth(.25, 2, t); Q.y = from - 34 * k; bowl(b, FLING, { x: Q.x, y: Q.y, d: d0 + 6 * k }, HOLLOW); for (const h of b.h) { h.O[0] += h.side * 14 * k; h.to.O = [...h.O]; }
    b.view = lerp(17, 1, smooth(.5, 2, t)); look(b, top.x, lerp(eye[1], top.y + 4.6, smooth(.3, 1.6, t)), 1); yield;
  }
  b.done = true; if (run.out) run.out.gone = true;
}

// ---- fingers --------------------------------------------------------------

function free(f) { f.eta = 0; f.hunt = null; f.set = false; f.soft = false; f.on = null; f.mode = 'free'; f.to = null; f.warn = 0; f.strain = 0; f.hz = 6; f.Ct = f.Nt = null; }
function press(f, x, y, o = {}) { f.hunt = null; f.set = false; f.mode = 'slam'; f.from = [...f.T]; f.aim = [x, y, 0]; f.k = 0; f.time = o.time ?? .12; f.soft = !!o.soft; f.on = o.on || null; f.warn = 1; f.done = false; f.Ct = norm(o.C || [0, -1, -.06]); f.Nt = norm(o.N || [0, .5, .8]); }
const spring = (p, v, to, w, z, dt) => { for (let i = 0; i < 3; i++) { v[i] += (w * w * (to[i] - p[i]) - 2 * z * w * v[i]) * dt; p[i] += v[i] * dt; } };
const turnTo = (a, to, r, dt) => norm(mix(a, to, 1 - Math.exp(-r * dt)));

function drive(b, h, dt) {
  spring(h.O, h.V, h.to.O, h.hz, .8, dt);
  if (h.tremor) for (let i = 0; i < 3; i++) h.O[i] += Math.sin(b.t * (43 + i * 11 + h.i * 5)) * .045 * h.tremor;
  h.F = turnTo(h.F, h.to.F, h.turn, dt); h.X = turnTo(h.X, h.to.U, h.turn, dt); h.G = turnTo(h.G, h.to.G, h.turn * .8, dt);
  const F = h.F; let U = add(h.X, F, -dot(h.X, F)); U = dot(U, U) < 1e-4 ? h.U : norm(U);
  h.U = U; const S = cross(F, U); h.S = [S[0] * h.mirror, S[1] * h.mirror, S[2] * h.mirror];
  const at = h.at = (x, y, z) => add(add(add(h.O, F, x), U, y), h.S, z);
  for (const f of h.f) {
    f.B = at(f.fwd, f.i === 4 ? -2.6 : 0, f.side);
    f.jolt = Math.max(0, f.jolt - dt * 3); f.eta = Math.max(0, f.eta - dt); f.tuck += (f.short - f.tuck) * Math.min(1, dt * 6);
    const c = clamp(h.curl + Math.sin(b.t * 2.1 + f.i * 1.3 + h.i * 2) * .07 + f.limp * .3, 0, 1), th = f.i === 4;
    if (f.mode === 'free') {
      const loose = !f.to, to = f.to || (th ? at(lerp(12, 9, c), lerp(-1, -6.5, c), lerp(-17.5, -3, c)) : at(f.fwd + lerp(15, 3, c), lerp(1, -8, c) - (1 - c) * 4, f.side * lerp(1.7, .9, c)));
      spring(f.T, f.V, to, f.hz, loose ? .6 : .85, dt);
      const L = f.Ct || (th ? norm(add(add([0, 0, 0], F, lerp(.75, .3, c)), h.S, lerp(-.6, .7, c))) : norm(add(add([0, 0, 0], F, lerp(.75, -.6, c)), U, lerp(-.6, -.8, c))));
      f.C = turnTo(f.C, L, 12, dt); f.N = turnTo(f.N, f.Nt || (th ? norm(add(U, h.S, -.8)) : U), 12, dt);
    } else if (f.mode === 'slam') {
      f.k = Math.min(1, f.k + dt / f.time); f.T = mix(f.from, f.aim, f.k ** 2.2); f.V = [0, 0, 0]; f.C = turnTo(f.C, f.Ct, 30, dt); f.N = turnTo(f.N, f.Nt, 24, dt);
      if (f.k >= 1) { f.mode = 'stuck'; f.landed = true; h.V[1] -= f.soft ? 1 : 5; }
    } else { const j = .05 + f.jolt * .2 + h.tremor * .05; f.T = [f.aim[0] + Math.sin(b.t * 61 + f.i) * j, f.aim[1] + Math.sin(b.t * 53) * j * .4, f.aim[2]]; f.C = turnTo(f.C, f.Ct || f.C, 14, dt); f.N = turnTo(f.N, f.Nt || f.N, 14, dt); }
    solve(f, h);
  }
}

// ---- touching things ------------------------------------------------------

// The line along the top of a finger, claw to big knuckle.
const THICK = [.52, .56, .5, .06];
function ridge(f) {
  const J = f.J, side = J[0][0] > J[3][0] ? 1 : -1, n = [0, 1, 2].map(i => { const x = J[i][0] - J[i + 1][0], y = J[i][1] - J[i + 1][1], l = hypot(x, y) || 1; return [-y / l * side, x / l * side]; });
  return J.map((q, i) => { const a = n[Math.max(0, i - 1)], c = n[Math.min(2, i)], x = a[0] + c[0], y = a[1] + c[1], l = hypot(x, y) || 1; return [q[0] + x / l * f.w * THICK[i], q[1] + y / l * f.w * THICK[i]]; });
}
// What you can stand on, as pairs of points: the back of a flat hand, the thumb
// side of a raised one, or every finger that is planted.
function segs(h) {
  const out = [], run = P => { for (let i = 0; i < P.length - 1; i++) out.push([P[i], P[i + 1]]); };
  if (h.solid === 'flat') { const r = ridge(h.f[1]).reverse(); run([...r, h.at(12.4, 2.75, 0), h.at(1, 3, 0), add(h.at(0, 2.7, 0), h.G, 15)]); }
  else if (h.solid === 'side') { const r = ridge(h.f[0]).reverse(); run([...r, h.at(12.6, 0, -6.9), h.at(1, 0, -7.4), add(h.at(0, 0, -6.4), h.G, 14)]); }
  else if (h.solid === 'claw') for (const f of h.f.slice(0, 4)) if (f.mode === 'stuck') run(ridge(f));
  return out;
}
function topAt(h, x) { let y = null; for (const [P, Q] of segs(h)) { const a = P[0] < Q[0] ? P : Q, c = a === P ? Q : P; if (x >= a[0] && x <= c[0]) { const v = lerp(a[1], c[1], (x - a[0]) / (c[0] - a[0] || 1)); if (y === null || v > y) y = v; } } return y; }

// The rings hang up to nine metres nearer the camera than RIG does, so on the screen they are
// somewhere else than in the air. What counts is where you see them, because that is where you aim.
const EYE = 49;
function seen(run, b, f) {
  const p = run.p, F = b.focus, [x, y, d] = f.J[1], cx = F ? lerp(p.x, F.x, F.k) : p.x, cy = F ? lerp(p.y, F.y, F.ky) : p.y, k = d / (EYE - d);
  f.eye[0] = x + (x - cx) * k; f.eye[1] = y + (y - cy) * k;
}
// A finger is as thick as it looks: a claw at the tip, a post at the joint.
// It hits where it was announced: straight down the shaft of light, however the finger bows beside it.
const pokes = (x, y, A, B) => { const dx = B[0] - A[0], dy = B[1] - A[1], u = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return hypot(x - A[0] - dx * u, y - A[1] - dy * u) < lerp(1.2, .7, u); };   // a little narrower than the light: who only brushes it gets away
function contact(run, b, dt) {
  const p = run.p, Y = b.map.y, live = !['calm', 'cup', 'gone'].includes(b.phase);
  for (const h of b.h) {
    h.body.x = h.O[0] + h.F[0] * 14; h.body.y = h.O[1] + h.F[1] * 14 - 1.5; h.body.ghost = !live || h.open > 0 || Math.abs(h.O[2]) > 8 && !(b.phase === 'arrive' && h.O[2] > 8 && h.O[2] < 28);
    for (const f of h.f) {
      const T = f.J[3], open = h.open > 0 && f.i < 4 || f.strain > .9; seen(run, b, f); f.knuckle.x = f.eye[0]; f.knuckle.y = f.eye[1] - 1.8; f.knuckle.ghost = !live || !open; f.lit = open;
      if (f.mode === 'slam' && !f.soft && !f.done && f.k > .3 && pokes(p.x, p.y + .9, add(f.T, f.Ct, -f.len[2]), f.T)) { f.done = true; bump(run, b, T[0], T[1]); }
      if (f.landed) {
        f.landed = false; f.warn = 0; run.emit('handSlam', { x: f.aim[0], y: f.aim[1], f: f.i, self: !!f.on }); run.shake(f.aim[0], f.aim[1], .5);
        if (!f.done && p.on && Math.abs(p.x - f.aim[0]) < 1.5 && Math.abs(p.y - f.aim[1]) < 2) bump(run, b, f.aim[0], f.aim[1]);
      }
    }
  }
  footing(run, b); if (live) tend(run, b);
  const l = b.gate.left, r = b.gate.right; let lo = l && l.py < -2 ? l.x1 + p.hw : -Infinity, hi = r ? r.x0 - p.hw : Infinity;
  // Inside the cage the bars are bars, until you're over the knuckles.
  if (b.cage && p.y < Y + 11) { lo = Math.max(lo, b.cage.x - b.cage.g + 1); hi = Math.min(hi, b.cage.x + b.cage.g - 1); }
  if (b.cup) { lo = Math.max(lo, b.cup.x - b.cup.g); hi = Math.min(hi, b.cup.x + b.cup.g); if (b.cup.on && p.y < b.cup.y) { p.y = b.cup.y + .03; p.vy = Math.max(0, p.vy); } if (b.cup.on && p.y > b.cup.y + 6) p.vy = Math.min(p.vy, 0); }
  if (p.st !== 'down') { if (p.x < lo) { p.x = lo; p.vx = Math.max(0, p.vx); } if (p.x > hi) { p.x = hi; p.vx = Math.min(0, p.vx); } }
  // Nobody drops through this deck in a fight.
  const o = p.drop; if (o && !o.hand && o.y0 === o.y1 && o.y0 === Y && p.y > Y - .5) { p.drop = null; if (!p.on && p.vy <= 0) { p.on = o; p.y = Y; p.vy = 0; } }
  if (b.phase === 'cup' || b.phase === 'gone') { p.safe.x = p.x; p.safe.y = p.y; run.arenaKill = -1e9; }
}
function footing(run, b) {
  const p = run.p, Y = b.cup ? -Infinity : b.map.y + .02;   // the bowl may carry him below the deck
  for (const h of b.h) {
    const S = segs(h);
    if (b.cup?.on && h.i === 0) { const q = b.cup, up = q.y + .02 + 9 * q.slope; S.length = 0; S.push([[q.x - 9, up], [q.x, q.y + .02]], [[q.x, q.y + .02], [q.x + 9, up]]); }
    h.floors.forEach((o, i) => {
      const s = S[i]; if (!s) { o.live = false; o.dx = o.dy = 0; return; }
      const [P, Q] = s[0][0] < s[1][0] ? s : [s[1], s[0]], x0 = P[0], y0 = Math.max(Y, P[1]), x1 = Q[0], y1 = Math.max(Y, Q[1]);
      if (x1 - x0 < .3 || Math.abs((y1 - y0) / (x1 - x0)) > 6) { o.live = false; o.dx = o.dy = 0; return; }
      if (o.live) { const k = clamp((p.x - o.x0) / (o.x1 - o.x0), 0, 1); o.dx = lerp(x0 - o.x0, x1 - o.x1, k); o.dy = lerp(y0 - o.y0, y1 - o.y1, k); } else o.dx = o.dy = 0;
      o.x0 = x0; o.x1 = x1; o.y0 = y0; o.y1 = y1; o.live = true;
    });
  }
}
// While it is only rubbing itself warm, palms don't hurt. The low one picks you up
// and carries you; the high one is a ceiling. What hurts is the finger that comes to see.
function shove(run, b, h) {
  const p = run.p, y = topAt(h, p.x); if (y === null || p.on?.of === h || p.st === 'down') return;
  if (p.y < y - .9 && y - b.map.y > 1.7 && p.y < b.map.y + 3.4) { p.y = y + .05; p.vx = h.dir * 8; p.vy = 5; p.on = null; p.st = 'air'; run.emit('handsUp', { x: p.x, y: p.y }); }
}
function press2(run, b, h, bottom) {
  const p = run.p, tip = h.f[1].T[0], x = p.x; if (p.st === 'down' || (tip - x) * h.dir < -.5 || (x - h.O[0]) * h.dir < -12) return false;
  if (p.y + p.h > bottom && p.y < h.O[1] + 1.5 && p.vy > -4) { p.vy = -4; p.on = p.on?.hand ? p.on : null; if (p.y + p.h > bottom + .6 && !p.on) p.y -= .12; return true; }
  return false;
}
// It doesn't hurt him. It strips the older cell off his gun and sweeps it along the deck: his to fetch. Never the last one, and never past a wall.
function rob(run, h) {
  const p = run.p, b = run.boss; if (run.cells.length < 2) return; const el = spare(run); run.regun();
  const x = clamp(p.x + h.dir * 1.2, X(b, 6), X(b, 58)), to = clamp(x + h.dir * 10, X(b, 6), X(b, 58)); dropCell(run, x, p.y + 1.2, el, { vx: (to - x) * 1.5, vy: 6, loose: true, life: 14 }); run.emit('handsRob', { x: p.x, y: p.y + 1.2, el, dir: h.dir }); run.shake(p.x, p.y, .3);
}
function bump(run, b, x, y, by = 'slam') { if (run.hurt(1, x, y, 'hand')) { b.hitT = b.t; b.by = by; run.emit('handSwat', { x: run.p.x, y: run.p.y }); } }
const near = (x, y, A, B) => { const dx = B[0] - A[0], dy = B[1] - A[1], k = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return hypot(x - A[0] - dx * k, y - A[1] - dy * k); };
function trace(x0, y0, x1, y1, fn) { const n = Math.max(1, Math.ceil(hypot(x1 - x0, y1 - y0) / .7)); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n); if (fn(x, y)) return { x, y }; } return null; }
const disc = (cx, cy, R, x0, y0, x1, y1, r) => trace(x0, y0, x1, y1, (x, y) => hypot(x - cx, y - cy) < R + r);
const trace4 = (h, [x0, y0, x1, y1, r]) => trace(x0, y0, x1, y1, (x, y) => { for (const f of h.f) { const R = f.w * .46 + r, J = f.J; if (Math.abs(J[1][2]) < 7 && (near(x, y, J[2], J[3]) < R * .75 || near(x, y, J[1], J[2]) < R || near(x, y, J[0], J[1]) < R)) return true; } return near(x, y, h.O, h.at(12, 0, 0)) < 2.4 + r; });

// ---- wear and tear --------------------------------------------------------

// No gun is so good that it skips the third round. (n: rounds begun)
// Arriving, they hang far in front of RIG. There they stop a shot where you see them, not where they are: hand, fingers and arm.
const spot = (run, P) => { const p = run.p, F = run.boss.focus, cx = F ? lerp(p.x, F.x, F.k) : p.x, cy = F ? lerp(p.y, F.y, F.ky) : p.y, k = P[2] / (EYE - P[2]); return [P[0] + (P[0] - cx) * k, P[1] + (P[1] - cy) * k]; };
function afar(run, h, [x0, y0, x1, y1, r]) {
  const z = EYE / (EYE - h.O[2]), O = spot(run, h.O), E = spot(run, h.at(12, 0, 0)), A = spot(run, add(h.O, h.G, 14)), J = h.f.slice(0, 4).map(f => f.J.slice(0, 3).map(P => spot(run, P)));
  return trace(x0, y0, x1, y1, (x, y) => near(x, y, O, E) < 4.5 * z + r || near(x, y, O, A) < 4 * z + r || J.some(([a, c, e], i) => near(x, y, a, c) < h.f[i].w * .46 * z + r || near(x, y, c, e) < h.f[i].w * .46 * z + r));
}
const floorOf = b => (b.phase === 'arrive' || b.phase === 'rub' ? b.gates[0] + (b.n < 3 ? b.max * .04 : 0) : b.phase === 'catch' ? b.gates[1] : 0);
const tired = b => 1 + clamp((b.t - b.since - 28) / 28, 0, 1.6);
function harm(run, b, n) { b.hp = Math.max(Math.min(b.hp, floorOf(b)), b.hp - n); }
function tend(run, b) {
  const p = run.p; if (p.hp > 2 || b.care[b.phase] || !p.on || !['rub', 'catch', 'cage'].includes(b.phase) || b.t - b.hitT < .5) return;
  b.care[b.phase] = true; const x = clamp(p.x + (p.x > b.map.cx ? -5 : 5), X(b, 7), X(b, 57)), c = dropCell(run, x, b.map.y + 1.3, 'R', { cap: true }); c.heal = 1;
}
