import { clamp, lerp, smooth, hypot, damp } from '../../core/math.js';
import { bolt, BOLTS } from '../foes/index.js';
import { dropCell } from '../cells.js';

// THE WYRM. A train of armored segments that swims. The head follows a curve in
// hull space (x along the path, y up, d out of the wall); every joint behind it
// passes through exactly where the head has been, so the whole body follows
// through, and can lie behind the ribs, in the play plane and out by the camera
// all at once. Wherever a segment is level and in the plane, its back is a road.
// H is the front end of that track. The neck may leave it to look at somebody (see
// curl): a little at every joint, the way a snake does it, never the head alone.
const DT = 1 / 120;
export const SEGS = 20, LINK = 3.1, BACK = 1.4, JAW = 3.6;
const FLANK = [5, 9, 13], RIDE = [12, 8, 4], HOOK = [3, 7, 11];
// The ride's first seconds aboard: CALM with nothing coming at you, FREE in which
// a fall costs nothing. WEAK: a hook this far gone tears, so the bar never hangs
// on by a thread.
// WARN: how long a rib shakes before it goes. CAMP: how long you can mostly
// keep to one place in the nest before it comes for that place. LIE: how long its back waits for you.
// The skull that opens when it roars (hb-u91y). Off: the lead wants to see the next rider first. true turns it on, display and all.
const OPENS = false;
const WARN = 2.3, CAMP = 5, WEAK = .22, CALM = 3, FREE = 8, TELL = .62, LIE = 3.2, ROAR = .45, NOTICE = 2.15, STUMP = 26, CROWN = 34, SKIN = 100, SOAK = OPENS ? .1 : .16, BARE = .85, GAPE = 3, HP = { flank: 78, ride: 58, nape: 70, hook: 52 };
// NECK, HEAD: the most one joint of the neck bends, and the head on the last of them. BOW: the
// tightest turn it swims. GOB: how fast what it spits over its shoulder falls.
const RAD = Math.PI / 180, NECK = 18 * RAD, HEAD = 58 * RAD, BOW = 4.4, GOB = 20;

export const wyrm = {
  start(run, o) {
    BOLTS.quill ||= quill; BOLTS.gob ||= gob;
    const L = run.level.lair, late = o.phase === 4, again = !late && run.flags.wyrm === 'ride'; // died on its back: straight back to that
    const b = {
      name: 'WYRM', t: 0, L, phase: late ? 'mouth' : 'arrive', late, done: false, view: 5, focus: null, heat: 0, blow: 0,
      J: Array.from({ length: SEGS + 1 }, () => ({ x: 0, y: 0, d: -30 })), H: { x: 0, y: 0, d: -30 }, dir: { x: 1, y: 0, d: 0 }, face: { x: 1, y: 0, d: 0 }, bend: [0, 0, 0, 0], axis: { x: 0, y: 0, d: 1 }, trail: [], s: 0, u: 0, len: 0, route: [], v: 0, sway: .2,
      segs: Array.from({ length: SEGS }, (_, i) => ({ i, broken: false, gone: false, spine: 0, warn: 0, up: 0, open: 0, shut: 0, node: null })),
      jaw: 0, eye: 0, gates: late ? [] : [1, 5, 8].map((i, n) => { const C = track(L), q = C[i], z = C[i + 1], a = C[i - 1], up = (z[1] - a[1]) / (z[0] - a[0]); return { x: q[0], y: q[1], n, hit: false, past: false, X: q[0] + .9, Y: q[1] + .9 * up + BACK + 1.32 }; }), lane: null, mark: null, holes: [], been: [], ridden: 0, floors: [], left: SEGS,
    };
    for (let i = 0; i < SEGS; i++) b.floors.push(run.T.addDriven('floor', { x0: 0, x1: 1, y0: -999, y1: -999, live: false, loose: true, wyrm: i }));
    // What the gun can touch. Nodes first: they're soft, the rest of it rings.
    b.nodes = [];
    const node = (kind, i, hp, r, out) => { const f = run.addFoe('part', 0, 0, { w: r * 2, h: r * 2, hw: r, touch: 0, weak: true, ghost: true, boss: b, kind, seg: i, hp, r, out }); f.hp = f.max = hp; f.shape = (...a) => disc(f.x, f.y + r, r, ...a); f.onDie = () => pop(run, b, f); f.k2 = kind; b.nodes.push(f); b.segs[Math.max(0, i)].node = f; return f; };
    if (!late) { if (!again) for (const i of FLANK) node('flank', i, HP.flank, 1.15, 0); else for (const i of FLANK) b.segs[i].broken = true; for (const i of RIDE) node('ride', i, HP.ride, 1.05, 1.9); node('nape', 0, HP.nape, 1.25, 1.7); }
    for (const i of HOOK) node('hook', i, HP.hook, 1.2, 0);
    b.skull = late ? 0 : CROWN * b.gates.length; b.head = late ? 0 : SKIN; b.max = b.nodes.reduce((a, f) => a + f.max, 0) + b.skull + b.head; b.hp = b.max;   // skull: what its own ribs can do to it on the ride. Like the bulbs on its back, what's left of that goes when the ride is over
    b.maw = run.addFoe('part', 0, 0, { w: 3, h: 3, hw: 1.5, touch: 0, weak: true, ghost: true, boss: b, shape: (...a) => { const m = b.stuck ? skull(b) : mouth(b); return disc(m.x, m.y, b.stuck ? 2.1 : 1.5, ...a); }, onHit: (r, q, n) => gulp(r, b, n) });
    // Armor, a piece per segment, so whatever sticks to it travels with it.
    b.hide = b.segs.map(q => run.addFoe('part', 0, 0, { w: 2, h: 2, hw: 1, touch: 0, armor: true, ghost: true, boss: b, seg: q.i, guard: () => true, shape: (...a) => disc(b.hide[q.i].x, b.hide[q.i].y + 1 + (q.i === 0 && b.open > 0 ? .8 : 0), q.i === 0 ? b.open > 0 ? 1.7 : b.jaw > .4 ? .9 : 1.15 : 1.15, ...a) }));
    // Its head feels a little, always, until the ride is over: whoever burns it sees the bar creep. The less is left
    // of that share the less it feels, so it never stops and never runs out. What really hurts is something else.
    Object.assign(b.hide[0], { hp: 1e6, max: 1e6, soak: SOAK, guard: () => !(b.phase === 'thread' || b.phase === 'heave' || b.phase === 'ride'), onHit: (r, f, n) => { f.hp = f.max; b.scald = Math.min(1, (b.scald || 0) + n * .12);
      if (b.open > 0 && b.plate > 0) { const q = Math.min(n, b.plate); b.plate -= q; b.skull = Math.max(0, b.skull - q); if (b.plate <= .01) shed(r, b); } else b.head = Math.max(0, b.head - n * b.head / SKIN); } });
    seed(b, late ? L.mouth.x0 - 10 : L.nest.x0 - 7, (late ? L.mouth.y : L.nest.y) + (late ? 2 : 6), late ? -27 : -22);
    b.script = play(run, b, late, again);
    b.script.next(); pose(run, b, DT);
    return b;
  },
  step(run, b, dt) {
    b.t += dt; if (b.scald > 0) b.scald = Math.max(0, b.scald - dt * .8); if (b.phase === 'thread' && run.frame % 30 === 0) { b.been.push(run.p.x); if (b.been.length > CAMP * 4) b.been.shift(); }
    if (!b.over && b.script.next().done) b.over = true;
    pose(run, b, dt); contact(run, b, dt);
    b.hp = b.done ? 0 : Math.max(1, b.nodes.reduce((a, f) => a + (f.dead ? 0 : Math.max(0, f.hp)), b.skull + b.head));
  },
};

// ---- the fight --------------------------------------------------------------
const wait = function* (t, fn) { for (let s = 0; s < t; s += DT) { if (fn?.(s / t, s)) return; yield; } };
const alive = (b, kind) => b.nodes.filter(f => f.k2 === kind && !f.dead);
const pace = run => 1 - run.diagnosis * .06;
const drop = (b, kind) => { for (const f of alive(b, kind)) { f.dead = true; b.segs[Math.max(0, f.seg)].node = null; } };

function* play(run, b, late, again) {
  yield;
  if (!late) {
    if (!again) { yield* arrive(run, b); b.phase = 'thread'; yield* thread(run, b); }
    b.phase = 'heave'; yield* heave(run, b);
    b.phase = 'ride'; yield* ride(run, b);
  }
  b.phase = 'mouth'; yield* finale(run, b);
}

// It goes past behind the cage, a long way past, and comes back round the corner.
function* arrive(run, b) {
  const { x0, y } = b.L.nest; b.focus = { x: x0 + 24, y: y + 8, k: .55 }; b.view = 15;
  // Everybody else leaves first. What's near goes up in smoke, what's far is simply gone.
  for (const f of run.foes) if (!f.part && !f.dead) { if (f.k !== 'killer' && Math.abs(f.x - run.p.x) < 26 && Math.abs(f.y - run.p.y) < 15) run.slay(f); else f.dead = f.lost = true; } run.bolts.length = 0; run.director.pending.length = 0;
  run.emit('wyrmFar', { x: x0 + 10, y: y + 8 });
  // Lit from behind by the lungs, so the first thing you see is its shape.
  b.heat = .7; yield* swim(b, [[x0 + 8, y + 9, -19], [x0 + 26, y + 12.5, -17.5], [x0 + 45, y + 10, -16], [x0 + 60, y + 11, -10], [x0 + 63, y + 15, 0]], 19); b.heat = 0;
  run.emit('wyrmRoar', { x: x0 + 46, y: y + 16 }); for (const f of run.foes) if (!f.part && !f.dead) f.dead = f.lost = true; // nobody else stays for this
  run.shake(x0 + 40, y + 14, .5);
  yield* swim(b, [[x0 + 52, y + 19, 5], [x0 + 38, y + 18, 5.5], [x0 + 25, y + 15, 3], [x0 + 12, y + 12.5, 0], [x0 + 1, y + 11, -5], [x0 - 5, y + 9, -14]], 17, () => { b.jaw = smooth(.1, .4, b.u / b.len) * smooth(1, .6, b.u / b.len); });
}

// Phase 1: in and out between the ribs. Shoot what glows as it goes over.
function* thread(run, b) {
  b.view = 6; const go = passes(run, b);
  while (alive(b, 'flank').length && b.t < 40 || b.doomed) { go.next(); yield; }   // the last lamp goes out, and it drops whatever it was doing. Only a bite it finishes
  calm(b);
}
const calm = b => { b.lane = b.mark = null; b.stare = b.stuck = b.biting = b.off = false; b.jaw = b.glow = 0; };
function* passes(run, b) {
  const { x0, x1, y } = b.L.nest, p = run.p; let n = 0, side = 1, bit = false;
  for (;;) {
    b.focus = { x: (x0 + x1) / 2, y: y + 7.5, k: .5 };
    const q = !bit && settled(b) && mouthful(run, b); bit = !!q; if (q) { yield* bite(run, b, q); continue; }
    const k = n % 4; side = p.x > x0 + 23 ? -1 : 1;
    if (k === 0) yield* breach(run, b, side, n ? 8.6 : 12.8); else if (k === 1) yield* skim(run, b, n % 8 < 4 ? -1 : 1);
    else if (k === 2) yield* breach(run, b, side, 10.4); else yield* spit(run, b);
    n++;
  }
}
// Out from behind, over your head like a whale, and back in. Needles fall off it.
function* breach(run, b, s, h) {
  const { x0, x1, y } = b.L.nest, m = clamp(run.p.x, x0 + 15, x1 - 15), X = k => m + s * k; let shed = 0;
  yield* swim(b, [[X(-24), y + 3, -17], [X(-17), y + 4.6, -9]], 19, null, true);
  run.emit('wyrmBreach', { x: X(-14), y: y + 5 });
  yield* swim(b, [[X(-11), y + h - 1, -1], [X(-5), y + h, 0], [X(4), y + h + .5, 0], [X(12), y + h - .6, 0], [X(18), y + h - 3, -4], [X(23), y + 4, -13]], 13.5, () => {
    shed -= DT; b.jaw = damp(b.jaw, .25, 6, DT);
    if (shed <= 0) { shed = .62 * pace(run); const c = b.segs.filter(q => !q.gone && q.i > 0 && q.i % 2 === 0 && Math.abs(mid(b, q.i).d) < 1.4 && Math.abs(mid(b, q.i).x - run.p.x) < 9), q = c[Math.floor(run.rng.next() * c.length)]; if (q) q.shedT = .5; }
  });
}
// Straight along your ledge. You hear it, you see the dust, then it's there.
function* skim(run, b, s) {
  const { x0, x1, y } = b.L.nest, p = run.p, from = s > 0 ? x0 - 21 : x1 + 21, to = s > 0 ? x1 + 16 : x0 - 16;
  yield* swim(b, [[from - s * 4, y + 9, -15], [from - s * 6, y + 5, -8]], 24, null, true);
  let ly = y; b.lane = { y, s, k: 0, from: s > 0 ? x0 : x1, to: s > 0 ? x1 : x0 }; b.jaw = .5; run.emit('wyrmLane', { x: s > 0 ? x0 : x1, y, s });
  yield* wait(1.05 * pace(run), k => { if (k < .6) ly = p.on && !p.on.wyrm && p.y > y + 3 ? p.y : y; b.lane.y = ly; b.lane.k = k; b.v = 0; });
  run.emit('wyrmCharge', { x: from, y: ly, s });
  yield* swim(b, [[from + s * 6, ly + 1.6, 0], [s > 0 ? x0 : x1, ly + 1.35, 0], [(x0 + x1) / 2, ly + 1.35, 0], [s > 0 ? x1 : x0, ly + 1.5, 0], [to, ly + 4, -3], [to + s * 5, ly + 8, -13]], 25, () => { b.jaw = 1; if ((b.J[0].x - (s > 0 ? x1 : x0)) * s > 0) b.lane = null; });
  b.lane = null; b.jaw = 0;
}
// It stops to look at you. That's rude, and it's a mistake.
function* spit(run, b) {
  const { x0, x1, y } = b.L.nest, p = run.p, s = p.x < x0 + 23 ? 1 : -1, hx = () => clamp(p.x + s * 13, x0 + 5, x1 - 5);
  yield* swim(b, [[hx() + s * 16, y + 9, -13], [hx() + s * 9, y + 10, -4]], 21, null, true);
  const to = s > 0 ? Math.min(hx(), b.H.x - 9) : Math.max(hx(), b.H.x + 9);   // always on the way it's going
  yield* swim(b, [[to + s * 4, y + 9.4, 0], [to, y + 8.4, 0]], 11);
  b.gape = 0; b.stare = true;
  for (let n = 0; n < 3 && b.gape < 70; n++) {
    run.emit('wyrmGape', { x: b.J[0].x, y: b.J[0].y });
    yield* wait(.72 * pace(run), k => { b.v = .5; b.jaw = smooth(0, .6, k); b.glow = k; keep(b, p.x, s, 3.5, -1.4); return b.gape >= 70; }); b.glow = 0;
    if (b.gape >= 70 || (b.H.x - p.x) * s < -1) break;   // he's got round behind it: then it comes round too
    const m = mouth(b), L = run.landing(.4), a = Math.atan2(L.y + .8 - m.y, L.x - m.x), c = 4 + (run.diagnosis > 1);
    for (let i = 0; i < c; i++) { const q = a + (i - (c - 1) / 2) * .19 + (n % 2 ? .09 : 0); bolt(run, 'orb', m.x, m.y, Math.cos(q) * 11.5, Math.sin(q) * 11.5, { r: .3 }); }
    run.emit('wyrmSpit', { x: m.x, y: m.y, a });
    yield* wait(.45, () => { b.v = .5; keep(b, p.x, s, 3.5, -1.4); });
  }
  if (b.gape >= 70) { run.emit('wyrmFlinch', { x: b.J[0].x, y: b.J[0].y }); run.shake(b.J[0].x, b.J[0].y, .4); yield* wait(.7, k => { b.jaw = 1 - k; b.shudder = 1 - k; }); }
  b.stare = false; b.jaw = 0;
  yield* swim(b, [[b.H.x - s * 5, y + 11, -5], [b.H.x - s * 13, y + 9, -15]], 18, null, true);
}

// It has had enough of the rib you're standing on.
function* heave(run, b) {
  const { x0, x1, y } = b.L.nest, p = run.p; b.view = 5; drop(b, 'flank'); b.focus = { x: (x0 + x1) / 2, y: y + 2, k: .4 };
  for (let i = SEGS - 4; i < SEGS; i++) b.segs[i].doom = true;
  run.emit('wyrmFlinch', { x: b.J[0].x, y: b.J[0].y });
  yield* swim(b, [[x0 - 12, y - 3, -14], [x0 - 16, y - 7, -5], [x0 - 8, y - 6.4, 0]], 33, null, true);
  run.emit('wyrmHeave', { x: x0 + 20, y }); let n = 0; const grind = k => { b.crack = k; n -= DT; if (n < 0) { n = .3; run.shake(p.x, p.y, .22 + .2 * k); run.emit('wyrmGrind', { x: b.J[0].x, y }); } };
  yield* swim(b, [[x0 + 6, y - 5.6, 0], [x0 + 22, y - 5.4, 0], [x0 + 40, y - 5.4, 0], [x1 + 11, y - 4.7, 0]], 18, () => grind(.55 * b.u / b.len));
  // A piece falls out of the rib beside you, and in the gap lies its back, quite still. Get
  // on it yourself, or stay where you are until nothing's left to stand on.
  const q = gap(run, b); if (q) { cut(run, b, q); run.emit('ribSnap', { nest: true, x0: q.x0, x1: q.x1, y }); run.shake((q.x0 + q.x1) / 2, y, .7); }
  b.lies = { x0: q ? q.x0 : x0 + 8, x1: q ? q.x1 : x1 - 4, k: 0 }; run.emit('wyrmLie', { x: (b.lies.x0 + b.lies.x1) / 2, y: y - 4 }); let own = false;
  yield* wait(LIE, k => { b.v = 0; b.lies.k = k; grind(.55 + .45 * k); own ||= p.on?.wyrm !== undefined; return own; });
  if (own) { run.emit('wyrmBoard', { x: p.x, y: p.y }); run.heat = Math.min(3.99, run.heat + .1); yield* wait(.3, () => { b.v = 0; }); }
  for (const f of run.T.floors) if (f.live && f.brittle) { f.live = false; run.emit('ribSnap', { rib: f.rib, x: (f.x0 + f.x1) / 2, y: f.y0 }); }
  for (const f of run.T.floors) if (f.nest) f.live = false;
  b.crack = 0; run.emit('ribSnap', { nest: true, x0, x1, y }); run.shake(p.x, p.y, 1); run.stop = Math.max(run.stop, .09);
  if (p.on && !p.on.live) { p.on = null; p.st = 'air'; p.vy = 4; }
}
// Where the rib opens for you: a few steps off, toward the middle, over its back.
function gap(run, b) {
  const { x0 } = b.L.nest, p = run.p, S = spans(run).sort((a, c) => Math.max(a[0] - p.x, p.x - a[1], 0) - Math.max(c[0] - p.x, p.x - c[1], 0))[0]; if (!S || S[1] - S[0] < 9) return null;
  const s = p.x < x0 + 25 ? 1 : -1, c = [p.x + s * 6.4, p.x - s * 6.4].map(x => clamp(x, Math.max(S[0], x0 + 7) + 3.5, Math.min(S[1], x0 + 45) - 3.5)).find(x => Math.abs(x - p.x) > 4.4); if (c === undefined) return null;
  return { rib: run.T.floors.find(f => f.nest).rib, x0: c - 3.5, x1: c + 3.5, y: b.L.nest.y, go: p.x };
}

// Where it goes with you on its back: up and round, in long swells.
function track(L) {
  const X0 = L.nest.x1 + 14, Y0 = L.nest.y - 4.6, X1 = L.mouth.x0 + 2, Y1 = L.mouth.y + .3, C = [];
  for (let x = X0 + 11, i = 0; x < X1 - 4; x += 11, i++) { const u = (x - X0) / (X1 - X0); C.push([x, lerp(Y0, Y1, u) + Math.sin(i * 1.15) * 1.7 * Math.sin(Math.PI * u), 0]); }
  return C;
}
// Phase 2: the ride. Tail to head, uphill, while the body goes round the body.
function* ride(run, b) {
  const { x1, y } = b.L.nest, M = b.L.mouth, p = run.p, C = track(b.L), X1 = M.x0 + 2, Y1 = M.y + .3;
  C.push([X1, Y1 + .2, 0], [M.x0 + 14, M.y + .7, 0], [M.x0 + 30, M.y + .7, 0], [M.x0 + 44, M.y + 1.6, 0], [M.x0 + 54, M.y + 5, -5], [M.x0 + 50, M.y + 12, -16], [M.x0 + 30, M.y + 14, -21], [M.x0 + 6, M.y + 12, -21], [M.x0 - 16, M.y + 9, -20]);
  route(b, C); b.view = 4; b.focus = null; b.riding = true; b.lies = null; b.aboard = false; b.stare = false; run.flags.wyrm = 'ride';
  b.rode = 0; let wave = CALM, gap = CALM + 1.6, spat = CALM + .4, n = 0, called = false, off = 0;
  const seat = () => { let k = 12, bd = 99; for (let i = 1; i < b.left; i++) { const e = Math.abs((b.J[i].tx + b.J[i + 1].tx) / 2 - p.x); if (e < bd) { bd = e; k = i; } } return k; };
  while (b.u < b.len) {
    // Three of the body's own ribs are in the way. It roars them apart, and early: whoever stands
    // on its head is right behind its teeth, and has to see what's left hanging there in time.
    const closing = Math.max(4, (run.ride?.v ?? b.v) + clamp(p.vx, 0, 9) * .6), next = b.gates.find(g => !g.past && p.x < g.X + 1), eta = next && b.rode ? (next.X - p.x) / closing : 9;
    for (const g of b.gates) {
      const ram = Math.max(b.J[0].x, b.J[1].x, b.J[2].x) > g.x - 2.2;
      if (!g.hit && !g.roar && (ram || g === next && eta < NOTICE || b.J[0].x > g.x - 2.2 - b.v * ROAR)) { g.roar = ROAR; const m = mouth(b); run.emit('wyrmBellow', { x: m.x, y: m.y, tx: g.x, ty: g.y }); }
      if (!g.hit && (ram || (g.roar -= DT) <= 0)) { g.hit = true; g.roar = 0; run.emit('wyrmGate', { x: g.x, y: g.y, n: g.n }); run.shake(p.x, p.y, .75); run.stop = Math.max(run.stop, .05); b.heat = 1; hang(run, b, g); if (OPENS) { b.open = GAPE; b.plate = CROWN; const m = skull(b); run.emit('wyrmBare', { x: m.x, y: m.y + 1 }); } }
      if (g.drop) fall(run, b, g);
    }
    const bellow = b.gates.some(g => g.roar > 0);
    if (b.open > 0 && (b.open -= DT) <= 0) { b.open = 0; const m = skull(b); run.emit('wyrmShut', { x: m.x, y: m.y + 1 }); }
    b.heat = damp(b.heat, .25, 1.2, DT);
    const k = seat(), on = p.on?.wyrm !== undefined; if (on) { b.aboard = true; off = 0; } else off += DT;
    if (b.aboard || b.rode) b.rode += DT;
    const near = k < 5, home = p.x > M.x0 + 9 && p.x < M.x0 + 42 && p.y > M.y - 4;
    b.v = damp(b.v, home ? 7 : near && !alive(b, 'nape').length ? 7.4 : 5.7, 2, DT); b.u += b.v * DT; advance(b);
    { const a = b.J[Math.max(0, k - 1)], c = b.J[k + 1], z = b.J[b.left]; run.ride = { v: b.v * Math.abs(a.x - c.x) / (hypot(a.x - c.x, a.y - c.y) || 1), k: (a.y - c.y) / ((a.x - c.x) || 1), x0: z.x - 5, x1: b.H.x + 1, y0: z.y - 4 }; } // see wind.js
    if (home || (p.on && p.on.wyrm === undefined && p.x > M.x0)) break;
    // What it leaves hanging there is as low as your belt: duck, or shoot it off, and it drops on
    // its skull. One thing at a time: nothing else is started that would arrive with it.
    const rib = next?.hit ? next : null;
    b.low = rib && eta < 2.4 ? { x: rib.X, y: rib.Y, k: clamp(1.5 - eta / 1.9, 0, 1), n: rib.n, hp: rib.f && !rib.f.dead ? rib.f.hp / rib.f.max : 0 } : null;
    if (eta < 2.8) wave = Math.max(wave, eta + .6); if (eta < 1.2) { spat = Math.max(spat, eta + .3); gap = Math.max(gap, eta + .3); }
    if (rib && Math.abs(p.x - rib.X) < .7 && p.st !== 'recover' && p.st !== 'down' && p.y + p.h > rib.Y + .05 && p.y < rib.Y + 9) stump(run, b, rib);
    else if (rib && p.x > rib.X + .7) { rib.past = true; rib.f.dead = true; if (on) { run.score += 250 * (1 + run.diagnosis); run.emit('wyrmUnder', { x: p.x, y: p.y + 1 }); } }
    if (b.shove) { if (p.x > b.J[b.left].x + 5) p.x += b.shove * DT; b.shove = Math.abs(b.shove) < .3 ? 0 : b.shove * Math.exp(-5 * DT); }
    // Spines: a ripple running back down the body toward you.
    if (!b.rode) { yield; continue; } // nothing starts until you've landed on it
    // The bulb on its neck is the last word: after that it only runs.
    const beaten = !alive(b, 'nape').length;
    // Once there's nothing left on its neck to shoot, that's its last way to be rid of you, and it keeps at it.
    wave -= DT; if (wave < 0 && b.aboard) { const [back, next] = beaten ? SHAKE[n % SHAKE.length] : [false, 4.3]; wave = next * pace(run); n++; ripple(run, b, k, back); }
    // Plates: a segment opens like a gill, and there's nothing under it.
    gap -= DT; if (gap < 0 && b.aboard) { gap = 3.9 * pace(run); const i = k - 2 - (n % 2); if (i > 1 && !b.segs[i].node && !b.segs[i].wait) { b.segs[i].shut = .55; run.emit('wyrmGill', { x: mid(b, i).x, y: mid(b, i).y }); } }
    // It minds you more the closer you get to its head: it rears up as far as the piece
    // you're on lets it, spits over its shoulder, and comes down again. That's your turn.
    const rate = (near ? 2 : 2.1) * pace(run), risen = near && !beaten && k > 2; b.stare = risen && !bellow && (spat < 1 || spat > rate - .3); b.free = k - 1; const nape = b.nodes.find(f => f.k2 === 'nape'); nape.ghost = k > 5; nape.charge = b.bend[0] / HEAD; nape.out = 1.7 + .45 * nape.charge;   // rearing pushes the bulb out toward you: there it is
    spat -= DT; const live = alive(b, 'ride').map(f => f.seg).filter(i => i < k && k - i < 6)[0];
    if (risen && spat < .8) wave = Math.max(wave, .6);   // one thing at a time
    b.jaw = damp(b.jaw, bellow || risen && spat < .7 ? 1 : 0, bellow ? 16 : 9, DT); b.glow = bellow ? 1 : risen ? clamp(1 - spat / .8, 0, 1) : 0; b.nod = damp(b.nod || 0, 0, 3.5, DT);
    for (const f of alive(b, 'ride')) f.charge = f.seg === live ? clamp(1 - spat / .7, 0, 1) : 0;
    if (spat < 0 && b.aboard) {
      spat = rate;
      if (near) { if (risen) { const m = mouth(b); for (const e of [-2.4, 0]) lob(run, b, m, p.x + p.vx * .25 + e, p.y + .5); run.emit('wyrmSpit', { x: m.x, y: m.y, a: Math.atan2(b.face.y, b.face.x) }); } }
      else if (live !== undefined) { const q = { x: mid(b, live).x, y: mid(b, live).y + 2.2 }, a = Math.atan2(p.y + .9 - q.y, p.x + p.vx * .25 - q.x); bolt(run, 'orb', q.x, q.y, Math.cos(a) * 10.5 + run.ride.v, Math.sin(a) * 10.5); /* it's moving too */ run.emit('wyrmSpit', { x: q.x, y: q.y, a }); }
    }
    if (!called && b.u > 46) { called = true; for (const e of [0, .3]) run.director.pending.push({ t: e, k: 'ywing', x: p.x + 13 + e * 6, y: p.y + 9 }); }
    if (off > 2.4) b.aboard = false;
    yield;
  }
  run.ride = null; b.free = undefined; drop(b, 'ride'); drop(b, 'nape'); for (const q of b.segs) { q.wait = q.up = q.warn = 0; q.open = q.shut = 0; }
  // It rolls, and that's the end of the ride.
  b.heat = 0; b.skull = b.head = b.nod = b.scald = b.open = b.plate = 0; for (const g of b.gates) { g.hit = g.past = true; g.roar = 0; g.drop = null; if (g.f) g.f.dead = true; }
  run.emit('wyrmRoll', { x: p.x, y: p.y }); b.riding = false; b.low = null; b.shove = 0; b.stare = false; b.jaw = 0; b.smooth = true; if (p.on?.wyrm !== undefined) { p.on = null; p.st = 'air'; p.vy = 11; }
}

// The shaking at the end of the ride: from behind or from the front, and how long until the next.
const SHAKE = [[true, 2.5], [false, 2.5], [true, 1.9], [true, 2.9]];
// Spines, one piece after the other. They start at least three pieces away from you, whichever
// end that takes, so you always see them coming.
function ripple(run, b, k, back) {
  const last = b.left - 1; if (back ? last - k < 3 : k - 1 < 3) back = !back;
  const from = back ? Math.min(last, k + 6) : Math.max(1, k - 7), to = back ? Math.max(1, k - 2) : Math.min(last, k + 3), s = back ? -1 : 1;
  for (let i = from, j = 0; (to - i) * s >= 0; i += s, j++) if (b.segs[i].node?.k2 !== 'ride' && b.segs[i].open <= 0) b.segs[i].wait = TELL + j * .15;   // the hooks sleep under the skin: their pieces bristle like the rest
  run.emit('wyrmRipple', { x: mid(b, from).x, y: mid(b, from).y });
}
// The end of a broken rib. Generous: he's moving, it's moving, and it hangs where everybody shoots.
function hang(run, b, g) {
  g.f = run.addFoe('part', g.X, g.Y - .15, { w: 2.4, h: 2, hw: 1.2, touch: 0, weak: true, boss: b, kind: 'stump', hp: STUMP, points: 150, shape: (...a) => disc(g.X, g.Y + .85, 1.45, ...a), onDie: () => { g.past = g.off = true; b.low = null; g.drop = { hang: 9, u: 0, x: g.X, y: g.Y }; run.emit('wyrmCrack', { x: g.X, y: g.Y + 1 }); } });
}
// Shot off: it dangles until the skull is nearly under it, and drops. Skull gone by already? Then its back will do.
function fall(run, b, g) {
  const q = g.drop, m = skull(b), late = m.x > g.X + 1; let tx = m.x, ty = m.y + 1; q.hang = late ? 0 : Math.max(0, (g.X - m.x) / b.v - .32); if (q.hang > 0 && !q.u) return;
  if (late && !q.u || q.back) { q.back = true; let i = 0; while (i < b.left - 1 && b.J[i + 1].x > g.X) i++; tx = g.X; ty = lerp(b.J[i].y, b.J[i + 1].y, .5) + BACK; }
  q.u = Math.min(1, q.u + DT / .32); q.x = lerp(g.X, tx, q.u * q.u); q.y = lerp(g.Y, ty, q.u * q.u) + 1.6 * q.u * (1 - q.u); if (q.u < 1) return;
  // Its own rib knocks a plate off, shut or open. If fire had that one already, the head pays.
  g.drop = null; if (!OPENS) b.skull = Math.max(0, b.skull - CROWN); else if (b.plate > 0) { b.skull = Math.max(0, b.skull - b.plate); b.plate = 0; shed(run, b); } else b.head = Math.max(0, b.head - 14); b.nod = 1; b.shudder = 1; b.v *= .5; run.stop = Math.max(run.stop, .08); run.shake(q.x, q.y, .6); run.score += 250 * (1 + run.diagnosis);
  run.emit('wyrmCrown', { x: q.x, y: q.y, left: b.gates.filter(o => !o.off).length });
}
// A plate of its skull, burnt through or knocked off by its own rib. It doesn't grow back.
function shed(run, b) { const m = skull(b); b.bald = Math.min(3, (b.bald || 0) + 1); b.shudder = 1; run.score += 250 * (1 + run.diagnosis); run.shake(m.x, m.y, .4); run.emit('wyrmPlate', { x: m.x, y: m.y + 1.4, n: b.bald }); }
// Neither. It costs a few steps and your dignity, no armor. And no spikes where it throws you.
function stump(run, b, g) {
  for (const q of b.segs) q.wait = q.warn = 0; if (g.f) g.f.dead = true;
  const p = run.p; g.past = g.off = true; p.on = null; p.st = 'air'; p.stT = 0; p.vy = 6.5; p.slide = 0; p.cutable = false; p.hurtT = .24; b.shove = -7; b.low = null; b.bumped = b.t;
  run.shake(p.x, p.y, .5); run.emit('wyrmStump', { x: g.X, y: g.Y });
}

// Phase 3: the mouth of a lung. It lunges; the titan breathes in, and everything
// that isn't holding on goes down the hole; then it comes up through the half of
// the rib you're on. It has three hooks, and it keeps them shut: one opens for each thing
// it does, and tearing one out is what makes it do the next. So the best gun in the world
// still sees all of it. The shot that takes the last one ends it there and then.
function* finale(run, b) {
  const M = b.L.mouth, p = run.p; b.focus = { x: M.x0 + 26, y: M.y + 7, k: .32 }; b.view = 5; drop(b, 'flank'); drop(b, 'ride'); drop(b, 'nape');
  for (let i = SEGS - 4; i < SEGS; i++) b.segs[i].gone = true; b.left = SEGS - 4;
  if (p.x > M.x0 + 3) mark(run, M); else p.safe = { x: M.x0 + 12, y: M.y + .5 };
  run.arenaKill = M.y - 10; let n = 0;
  b.off = true; yield* swim(b, [[M.x0 + 8, M.y + 12, -20], [M.x0 + 24, M.y + 11, -17]], 27, () => { if (p.on && p.x > M.x0 + 3 && !b.marked) { b.marked = true; mark(run, M); } }, true); b.off = false;
  if (!b.marked) mark(run, M);
  const H = b.nodes.filter(f => f.k2 === 'hook'), O = [H[1], H[2], H[0]]; for (const f of H) f.shut = true;
  const open = i => { const f = O[i]; f.shut = false; run.emit('wyrmOpen', { x: f.x, y: f.y + f.r, d: f.d }); };
  const fight = (function* () {
    open(0); { const g = lunge(run, b); let r = null; while (!O[0].dead) { r = g.next(); if (r.done) break; yield; } if (!r?.done) { calm(b); run.emit('wyrmFlinch', { x: b.J[0].x, y: b.J[0].y }); yield* swim(b, [[b.H.x - 7, M.y + 9, -8], [b.H.x - 13, M.y + 10, -15]], 26, null, true); } }
    open(1); yield* half(run, b); open(2); for (;;) { yield* inhale(run, b, n++); yield* lunge(run, b); }
  })();
  while (alive(b, 'hook').length) { fight.next(); for (const f of alive(b, 'hook')) if (f.hp < f.max * WEAK) run.slay(f); if (alive(b, 'hook').length) yield; }
  yield* swallowed(run, b);
}
// It dives, and the rib under you starts to go, from x0 to x1. Be somewhere else.
function* under(run, b, q, v, snap) {
  const p = run.p, y = q.y, x = clamp(p.x, q.x0 + Math.min(5, (q.x1 - q.x0) / 2), q.x1 - Math.min(5, (q.x1 - q.x0) / 2)); let n = 0;
  const g = run.T.ground(x + .6, y + 8, 0), up = g && g.y > y + 2.5 ? g.y : null;   // a ledge over that spot won't stop it, so that's marked too
  b.doomed = { k: 0, done: false, ...q }; run.emit('wyrmHeave', { x, y });
  const tell = () => { b.doomed.k = Math.min(1, b.doomed.k + DT / WARN); n -= DT; if (n < 0) { n = .26; run.shake(x, y, .15 + .3 * b.doomed.k); run.emit('wyrmGrind', { x, y }); } b.mark = { x, y, k: b.doomed.k, up, rise: true }; };
  yield* swim(b, [[x - 9, y + 4, -15], [x - 5, y - 9, -12], [x, y - 9, -3], [x, y - 8, 0]], 27, tell);
  while (b.doomed.k < 1) { b.v = 0; b.jaw = .6; b.shudder = .4; tell(); yield; }
  yield* swim(b, [[x, y - 3, 0], [x + 1, y + 6, 0], [x + 4, y + 13, -5], [x + 2, y + 14, -16]], v, () => {
    b.jaw = 1; if (b.doomed.done || b.J[0].y < y - 2) return; b.doomed.done = true; b.mark = null; snap();
    run.emit('ribSnap', { rib: q.rib, x0: q.x0, x1: q.x1, x, y }); run.shake(x, y, .9); run.stop = Math.max(run.stop, .06);
    if (p.on?.rib === q.rib && p.x > q.x0 - .3 && p.x < q.x1 + .3) { p.on = null; p.st = 'air'; p.vy = 5; }
  });
  b.jaw = 0; b.doomed = b.mark = null;
}
// The last phase: half of what you're standing on.
function* half(run, b) {
  const M = b.L.mouth, left = run.p.x < M.x0 + M.seam, rib = run.T.floors.find(f => f.half === (left ? 1 : 2)).rib, x0 = M.x0 + (left ? 5 : M.seam), x1 = M.x0 + (left ? M.seam : 47), go = M.x0 + (left ? (M.seam + 45) / 2 : (5 + M.seam) / 2);
  b.focus = { x: M.x0 + 26, y: M.y + 4, k: .32 };
  yield* under(run, b, { rib, x0, x1, y: M.y, go }, 25, () => { for (const f of run.T.floors) if (f.rib === rib) f.live = false; b.broke = { x0, x1, go }; });
}
const settled = b => { const q = [...b.been].sort((a, c) => a - c), m = q[q.length >> 1]; return q.length >= CAMP * 4 && q.filter(x => Math.abs(x - m) < 4.5).length > q.length * .8; };
// The nest: settle in one place and that's where it comes up. The rib loses a
// mouthful, never the last of it.
const spans = run => { const out = []; for (const f of run.T.floors.filter(f => f.nest && f.live).sort((a, c) => a.x0 - c.x0)) { const z = out.at(-1); if (z && f.x0 - z[1] < .1) z[1] = f.x1; else out.push([f.x0, f.x1]); } return out; };
function mouthful(run, b) {
  const p = run.p, all = spans(run), at = q => Math.max(q[0] - p.x, p.x - q[1], 0), S = [...all].sort((a, c) => at(a) - at(c))[0]; if (!S || p.y > b.L.nest.y + 9) return null;
  const c = clamp(p.x, S[0] + 3.5, S[1] - 3.5); let x0 = c - 3.5, x1 = c + 3.5; if (x0 - S[0] < 5) x0 = S[0]; if (S[1] - x1 < 5) x1 = S[1];
  const left = all.flatMap(q => (q === S ? [[S[0], x0], [x1, S[1]]] : [q])).filter(q => q[1] - q[0] > 4.5); if (!left.length) return null;
  const go = left.map(q => clamp(p.x, q[0] + 2, q[1] - 2)).sort((a, c) => Math.abs(a - p.x) - Math.abs(c - p.x))[0];
  return { rib: run.T.floors.find(f => f.nest).rib, x0, x1, y: b.L.nest.y, go };
}
function* bite(run, b, q) { yield* under(run, b, q, 19, () => cut(run, b, q)); }
function cut(run, b, q) {
  b.holes.push({ x0: q.x0, x1: q.x1, go: q.go, t: b.t }); const T = run.T;
  for (const f of [...T.floors]) if (f.nest && f.live && f.x1 > q.x0 && f.x0 < q.x1) {
    const ya = T.height(f, q.x0), yz = T.height(f, q.x1), keepL = f.x0 < q.x0, keepR = f.x1 > q.x1;
    if (keepL && keepR) T.addDriven('floor', { x0: q.x1, y0: yz, x1: f.x1, y1: f.y1, rib: f.rib, nest: true });
    if (keepL) { f.x1 = q.x0; f.y1 = ya; } else if (keepR) { f.x0 = q.x1; f.y0 = yz; } else f.live = false;
  }
}
function mark(run, M) { const i = run.level.points.length - 1; run.checkpoint = { x: M.x0 + 12, y: M.y + .4, i }; for (const q of run.director.points) q.done = true; run.heal(2); run.emit('checkpoint', { x: run.p.x, y: run.p.y, i }); }

function* lunge(run, b) {
  const M = b.L.mouth, p = run.p, s = p.x < M.x0 + 25 ? 1 : -1; let tx = p.x;
  const at = () => clamp(p.x + s * 10, M.x0 + 7, M.x0 + 45);
  yield* swim(b, [[at() + s * 9, M.y + 10, -15]], 24, null, true); const hx = at();
  yield* swim(b, [[hx + s * 3, M.y + 9.6, -5], [hx, M.y + 8.2, -.4]], 24, null, true);
  b.stare = true; b.gape = 0; run.emit('wyrmGape', { x: hx, y: M.y + 8 });
  yield* wait(.7 * pace(run), k => { b.v = .4; b.jaw = smooth(0, .5, k); b.glow = k; if (k < .72) tx = clamp(run.landing(.3).x, M.x0 + 7, M.x0 + 44); keep(b, tx, s, 5, -7); b.mark = { x: tx, y: M.y, k, up: null, rise: false }; });
  run.emit('wyrmStrike', { x: tx, y: M.y }); b.glow = 0; b.stare = false; const y = run.T.ground(tx, M.y + 2, 0)?.y ?? M.y;
  yield* swim(b, [[(b.H.x + tx) / 2, M.y + 5.4, 0], [tx - s * .6, y + 1.5, 0]], 38, () => { b.biting = true; }); b.biting = false; b.mark = null;
  run.emit('wyrmBite', { x: tx, y }); run.shake(tx, y, .6); b.stuck = true; run.emit('wyrmNow', skull(b));
  yield* wait(2.1, k => { b.v = 0; b.jaw = .45 + .12 * Math.sin(k * 80); b.shudder = .35; return b.gape > 90; }); b.stuck = false; b.jaw = 0;
  // Out the way it came in, and on over your head: nothing with a neck this long turns on the spot.
  // Low enough that everything hanging from it comes past you; its teeth have had their turn.
  b.off = true; yield* wait(.5, (k, t) => { pull(b, 22 * DT); return t > .13 && b.dir.y > -.75; });
  yield* swim(b, [[b.H.x - s * 6, M.y + 5.2, -.4], [b.H.x - s * 13, M.y + 7, -1.6], [b.H.x - s * 21, M.y + 11.5, -14]], 18, null, true); b.off = false;
}

function* inhale(run, b, n) {
  const M = b.L.mouth, p = run.p, H = { x: M.x0 + M.hx, y: M.y + M.hy };
  if (!n) run.emit('say', { id: 'fever_4' }); run.emit('wyrmAnchor', { x: H.x, y: H.y }); b.view = 4.5; b.focus = { x: M.x0 + 27, y: M.y + 6, k: .4 };
  // Out of the pipe it comes along the small ribs, at the height of your face: the same two
  // lines as along the nest, a full second of them, and not before that second is up.
  let told = 0; const tell = () => { told += DT; if (b.lane) b.lane.k = Math.min(1, told / 1.05); };
  b.lane = { y: M.y + 6.75, s: -1, k: 0, from: H.x, to: M.x0 }; run.emit('wyrmLane', { x: H.x, y: M.y + 6.75, s: -1 });
  yield* swim(b, [[H.x + 8, H.y + 2, -19], [H.x + 3, H.y, -11], [H.x + 1, H.y + .4, -6]], 27, tell);
  while (told < 1.05 * pace(run)) { b.v = 0; b.jaw = .5; tell(); yield; }
  run.emit('wyrmCharge', { x: H.x, y: M.y + 6.75, s: -1 });
  yield* swim(b, [[H.x - 3, H.y + .8, -2], [H.x - 9, H.y + 1.6, 0], [M.x0 + 28, M.y + 8.2, 0], [M.x0 + 18, M.y + 8.8, 0], [M.x0 + 8, M.y + 7.4, 0], [M.x0 + 1.5, M.y + 8.4, 0]], 24, () => { tell(); b.jaw = .5; });
  b.lane = null;
  const z = { x0: M.x0 - 24, x1: H.x + 4, y0: M.y - 14, y1: M.y + 32, v: [11.5, 0], k: 0, soft: .1, kind: 'gust' }; run.gusts = [z]; b.hold = 1; run.emit('wyrmInhale', { x: H.x, y: H.y });
  if (n > 0) for (const f of alive(b, 'hook')) f.hp = Math.min(f.hp, f.max * (.9 - n * .2));
  let grit = .5;
  yield* wait(5.4, (k, s) => {
    b.v = 0; z.k = smooth(0, .12, k) * smooth(1, .94, k); run.titan.breath = .02 + .4 * k; b.blow = -z.k; b.shudder = .25 + .5 * z.k; b.jaw = .7;
    for (const f of alive(b, 'hook')) if (n > 1 || f.hp > f.max * (WEAK + .06)) f.hp -= (3 + n * 3) * z.k * DT; // the wind is on your side
    grit -= DT; if (grit < 0) { grit = (n ? 1.3 : 2.3) * pace(run); const low = run.rng.chance(.6); bolt(run, 'shard', M.x0 - 5, M.y + (low ? 1 : run.rng.range(3, 6)), 14.5, 0, { r: .42, life: 4.2, through: true, spin: run.rng.range(-8, 8) }); }
    if (p.st !== 'recover' && p.st !== 'down' && p.x > H.x - 2.4 && p.y > M.y - 3) { run.hurt(1, p.x + 1, p.y, 'lung'); p.vx = -17; p.vy = 15; p.wx = 0; p.on = null; if (p.st !== 'down') p.st = 'air'; run.emit('wyrmCough', { x: H.x, y: H.y, small: true }); }
  });
  run.gusts = []; b.hold = 0; b.blow = 0; b.jaw = 0; run.titan.breath = .5; run.emit('wyrmSlip', { x: H.x, y: H.y });
  yield* swim(b, [[M.x0 - 6, M.y + 9, -4], [M.x0 - 10, M.y + 10, -14], [M.x0 + 4, M.y + 12, -19]], 24);
}

// Tail first, one segment at a time, from wherever it was and whatever it was
// doing: the way down is drawn from the hole to its tail and on along its body.
function* swallowed(run, b) {
  const M = b.L.mouth, H = { x: M.x0 + M.hx, y: M.y + M.hy }, z = b.hold ? run.gusts?.[0] : null, J = b.J, e = J[b.left], T = [], put = (x, y, d, s) => T.push({ x, y, d, s }); let v = 6, s = 8;
  b.done = true; b.phase = 'swallowed'; b.hold = 0; b.stuck = b.biting = b.stare = false; b.mark = b.doomed = b.lane = null; b.glow = 0; run.bolts = []; run.stop = .12; run.emit('wyrmTorn', { x: J[4].x, y: J[4].y });
  b.focus = { x: H.x - 9, y: H.y, k: .55 }; b.view = 3; for (const f of run.foes) if (!f.part && !f.dead) run.slay(f);
  for (const f of [b.maw, ...b.hide]) f.dead = true;
  put(H.x + 8, H.y, 0, 0); put(H.x, H.y, 0, 8); { const mx = H.x - Math.min(16, Math.abs(H.x - e.x) * .6), n = 24; for (let i = 1; i <= n; i++) { const k = i / n, a = (1 - k) ** 2, c = 2 * k * (1 - k), g = k * k, o = T.at(-1), x = a * H.x + c * mx + g * e.x, y = a * H.y + c * H.y + g * e.y, d = c * 0 + g * e.d; s += hypot(x - o.x, y - o.y, d - o.d); put(x, y, d, s); } }
  for (let i = b.left - 1; i >= 0; i--) { s += LINK; put(J[i].x, J[i].y, J[i].d, s); } b.trail = T; b.s = s; b.drag = true;
  while (b.left > 0) {
    v = Math.min(52, v + 40 * DT); b.s -= v * DT; b.jaw = 1; b.shudder = .8; if (z) z.k = .55; run.titan.breath = .3;
    for (let i = b.left - 1; i >= 0 && b.s - i * LINK < 8; i--) { b.segs[i].gone = true; b.left = i; b.heat = Math.min(1.6, b.heat + .12); run.emit('wyrmCrunch', { x: H.x, y: H.y, i }); run.shake(H.x, H.y, .28); }
    yield;
  }
  run.gusts = []; b.blow = 0; yield* wait(.85, k => { run.titan.breath = .44; b.heat = 1.6 - k * .9; });
  run.titan.breath = .5; run.emit('wyrmCough', { x: H.x, y: H.y }); run.shake(H.x - 6, H.y, 1); run.heat = Math.min(3.99, run.heat + .4); run.score += 5000 * (1 + run.diagnosis);
  run.gusts = [{ x0: M.x0 - 10, x1: H.x + 3, y0: M.y - 6, y1: M.y + 22, v: [-13, 5], k: 1, kind: 'gust', soft: .1 }]; b.heat = 1.8;
  yield* wait(.9, k => { run.gusts[0].k = 1 - k; b.heat = 1.8 * (1 - k); });
  run.gusts = []; yield* wait(.3); run.emit('say', { id: 'fever_5' }); b.focus = null; b.view = 0;
  const B = b.broke, wide = [Math.min(M.x0 + M.lift[0], B ? B.x0 - 2 : 1e9), M.x0 + 57]; // out through the hole, wherever there is one, and as far as he gets by holding right all the way up
  run.gusts = [{ x0: wide[0], x1: wide[1], y0: M.y - 9, y1: M.y + 25, v: [0, 23], k: 1, kind: 'shaft' }]; b.way = true; run.flags.wyrm = 'dead'; run.emit('bossDead', { k: 'wyrm' }); for (const k of [9, 16]) dropCell(run, M.x0 + 29, M.y + k, '?', { cap: true }).heal = 2; run.emit('wyrmWay', { x: M.x0 + M.lift[0] + 2.5, y: M.y + 2 });
  yield* wait(2.4); run.arenaKill = undefined; run.boss = null;
}

// ---- body ------------------------------------------------------------------------
function seed(b, x, y, d) { // a straight run-up behind the head
  b.trail = []; b.s = 0; for (let k = 90; k >= 0; k -= .5) b.trail.push({ x: x - k, y: y - Math.sin(k * .12) * 1.5, d, s: 90 - k }); b.s = 90;
  Object.assign(b.H, { x, y, d });
}
// Lay a smooth curve through the points, starting from wherever the head is now.
function route(b, pts, loose) {
  const h = b.H, e = b.dir, P = [[h.x - e.x * 5, h.y - e.y * 5, h.d - e.d * 5], [h.x, h.y, h.d], ...pts], z = P.at(-1), y = P.at(-2); P.push([z[0] * 2 - y[0], z[1] * 2 - y[1], z[2] * 2 - y[2]]);
  const R = [{ x: h.x, y: h.y, d: h.d, s: 0 }]; let s = 0;
  for (let i = 1; i < P.length - 2; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]], g = (a, c) => Math.max(.4, Math.sqrt(hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]))), t1 = g(p0, p1), t2 = t1 + g(p1, p2), t3 = t2 + g(p2, p3), n = Math.max(3, Math.ceil(hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]) / .5));
    for (let k = 1; k <= n; k++) {
      const t = t1 + (t2 - t1) * k / n, q = [0, 1, 2].map(j => { const a1 = (t1 - t) / t1 * p0[j] + t / t1 * p1[j], a2 = (t2 - t) / (t2 - t1) * p1[j] + (t - t1) / (t2 - t1) * p2[j], a3 = (t3 - t) / (t3 - t2) * p2[j] + (t - t2) / (t3 - t2) * p3[j], b1 = (t2 - t) / t2 * a1 + t / t2 * a2, b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3; return (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2; });
      const l = R.at(-1); s += hypot(q[0] - l.x, q[1] - l.y, q[2] - l.d); R.push({ x: q[0], y: q[1], d: q[2], s });
    }
  }
  b.route = loose && folds(R, e) ? bow(b, R) : R; b.u = 0; b.len = b.route.at(-1).s; b.ri = 0;
}
// Would the body have to fold to follow this? Then it swims the nearest thing to it that it
// can: always toward a place a little further along, never turning tighter than a bow.
const folds = (R, e) => { for (let i = -6; i + 12 < R.length; i++) { const m = R[i + 6], a = R[i], c = R[i + 12], u = a ? [m.x - a.x, m.y - a.y, m.d - a.d] : [e.x, e.y, e.d], v = [c.x - m.x, c.y - m.y, c.d - m.d]; if (u[0] * v[0] + u[1] * v[1] + u[2] * v[2] < .5 * hypot(...u) * hypot(...v)) return true; } return false; };
function bow(b, R) {
  const z = R.at(-1), q = { ...b.H }, e = [b.dir.x, b.dir.y, b.dir.d], out = [{ ...q, s: 0 }], step = .5, most = step / BOW; let i = 0, s = 0;
  while (s < z.s + 40) {
    while (i < R.length - 1 && (R[i].s < s * .5 || hypot(R[i].x - q.x, R[i].y - q.y, R[i].d - q.d) < 5)) i++;
    const w = [R[i].x - q.x, R[i].y - q.y, R[i].d - q.d], l = hypot(...w); if (i === R.length - 1 && l < 1.2) break; for (let j = 0; j < 3; j++) w[j] /= l || 1;
    let c = clamp(e[0] * w[0] + e[1] * w[1] + e[2] * w[2], -1, 1); if (c < -.98) { w[2] -= .4; const n = hypot(...w); for (let j = 0; j < 3; j++) w[j] /= n; c = e[0] * w[0] + e[1] * w[1] + e[2] * w[2]; }   // straight back: round by way of the far side
    const a = Math.acos(clamp(c, -1, 1)), t = Math.min(a, most), k = Math.sin(a); if (a > 1e-3) for (let j = 0, A = Math.sin(a - t) / k, B = Math.sin(t) / k; j < 3; j++) e[j] = e[j] * A + w[j] * B;
    const n = hypot(...e); q.x += e[0] / n * step; q.y += e[1] / n * step; q.d += e[2] / n * step; s += step; out.push({ x: q.x, y: q.y, d: q.d, s });
    if (i === R.length - 1 && l < BOW && a > 1.5) break;   // near enough, and past it
  }
  return out;
}
// Backwards, the way it came: the whole body slides back along its own track.
function pull(b, m) {
  const T = b.trail, s = b.s - m; while (T.length > 20 && T.at(-2).s >= s) T.pop();
  const z = T.at(-1), y = T.at(-2), k = clamp((s - y.s) / Math.max(1e-6, z.s - y.s), 0, 1); z.x = lerp(y.x, z.x, k); z.y = lerp(y.y, z.y, k); z.d = lerp(y.d, z.d, k); z.s = b.s = s;
  const l = hypot(z.x - y.x, z.y - y.y, z.d - y.d); if (l > 1e-6) { b.dir.x = (z.x - y.x) / l; b.dir.y = (z.y - y.y) / l; b.dir.d = (z.d - y.d) / l; } Object.assign(b.H, { x: z.x, y: z.y, d: z.d });
}
// Somebody comes running in under its chin: it draws back and keeps them in front of it.
const keep = (b, x, s, gap, deep) => { if ((b.H.x - x) * s < gap && b.H.d > deep) pull(b, 11 * DT); };
function advance(b) {
  const R = b.route; while (b.ri < R.length - 2 && R[b.ri + 1].s < b.u) b.ri++;
  const a = R[b.ri], c = R[Math.min(R.length - 1, b.ri + 1)], k = clamp((b.u - a.s) / Math.max(1e-6, c.s - a.s), 0, 1), h = b.H, x = lerp(a.x, c.x, k), y = lerp(a.y, c.y, k), d = lerp(a.d, c.d, k), m = hypot(x - h.x, y - h.y, d - h.d);
  if (m > 1e-6) { b.dir.x = (x - h.x) / m; b.dir.y = (y - h.y) / m; b.dir.d = (d - h.d) / m; b.s += m; h.x = x; h.y = y; h.d = d; b.trail.push({ x, y, d, s: b.s }); if (b.trail.length > 1800) b.trail.splice(0, 700); }
}
// loose: it only has to get there. Whatever strikes, or runs along your ledge, keeps its line.
function* swim(b, pts, v, each, loose) { route(b, pts, loose); while (b.u < b.len - .01) { b.v = damp(b.v, v, 5, DT); b.u = Math.min(b.len, b.u + b.v * DT); advance(b); each?.(); yield; } }

const mid = (b, i) => { const a = b.J[i], c = b.J[i + 1]; return { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, d: (a.d + c.d) / 2 }; };
// Its teeth in the bone, all of its head is there for the taking.
export const skull = b => { const h = b.J[0], n = b.J[1]; return { x: lerp(h.x, n.x, .12), y: lerp(h.y, n.y, .12) + .3 }; };
export const mouth = b => { const h = b.J[0], f = b.face, l = hypot(f.x, f.y) || 1; return { x: h.x + f.x / l * JAW * .55, y: h.y + f.y / l * JAW * .55 }; };

function pose(run, b, dt) {
  const T = b.trail; let n = T.length - 1;
  if (b.drag) { while (n > 1 && T[n].s > b.s) n--; } else Object.assign(b.J[0], b.H);
  for (let i = b.drag ? 0 : 1; i <= SEGS; i++) {
    const s = b.s - i * LINK; while (n > 0 && T[n].s > s) n--;
    const a = T[n], c = T[Math.min(T.length - 1, n + 1)], k = clamp((s - a.s) / Math.max(1e-6, c.s - a.s), 0, 1), j = b.J[i], w = b.sway * Math.min(1, i / 3) + (b.shudder || 0) * .12, q = Math.sin(b.t * (b.shudder ? 31 : 2.3) - i * .75) * w;
    j.x = lerp(a.x, c.x, k); j.y = lerp(a.y, c.y, k) + (b.riding ? q * .5 : q); j.d = lerp(a.d, c.d, k);
  }
  b.shudder = Math.max(0, (b.shudder || 0) - dt * 2); curl(run, b, dt);
  if (b.stare) b.eye = damp(b.eye, 1, 6, dt); else b.eye = damp(b.eye, 0, 4, dt);
  for (const q of b.segs) {
    const f = b.floors[q.i];
    if (q.doom && !q.gone && (mid(b, q.i).d < -6 || b.phase === 'ride')) { q.gone = true; b.left = Math.min(b.left, q.i); run.emit('wyrmTail', { x: mid(b, q.i).x, y: mid(b, q.i).y, d: mid(b, q.i).d, i: q.i }); }
    // spines: told, raised, lowered
    if (q.wait > 0) { q.wait -= dt; q.warn = clamp(1 - q.wait / TELL, 0, 1); if (q.wait <= 0) { q.up = .42; q.warn = 0; run.emit('wyrmSpine', { x: mid(b, q.i).x, y: mid(b, q.i).y }); } }
    if (q.up > 0) q.up -= dt;
    const alert = q.node?.k2 === 'ride' && !q.node.dead && b.riding && b.rode > CALM && !(q.calm > 0);
    if (q.calm > 0) q.calm -= dt; q.spine = damp(q.spine, q.up > 0 || alert ? 1 : 0, q.up > 0 ? 40 : 12, dt);
    if (q.shut > 0) { q.shut -= dt; if (q.shut <= 0) q.hole = 1.9; } if (q.hole > 0) q.hole -= dt; q.open = damp(q.open, q.hole > 0 ? 1 : 0, 14, dt);
    if (q.shedT > 0) { q.shedT -= dt; if (q.shedT <= 0) { const m = mid(b, q.i); bolt(run, 'quill', m.x, m.y - 1.4, 0, -9, { r: .24, life: 3 }); run.emit('wyrmShed', { x: m.x, y: m.y - 1.4 }); } }
    // the road along its back
    const a = b.J[q.i], c = b.J[q.i + 1], w = Math.abs(a.x - c.x), l = a.x < c.x ? a : c, r = a.x < c.x ? c : a, was = f.live, lift = BACK + (q.i === 0 ? .25 : 0);
    f.live = !q.gone && !b.smooth && !b.drag && w > LINK * (b.riding ? .36 : .55) && Math.abs(a.d) < 1.35 && Math.abs(c.d) < 1.35 && !(q.hole > 0) && !b.done;
    const nose = q.i === 0 && b.riding && a.x > c.x ? 2.6 : 0, rise = nose * clamp((a.y - c.y) / w, -.5, .5); // its snout is part of the road
    f.rear = q.rear > .02; if (f.live) { run.T.place(f, l.x, l.y + lift, r.x + nose, r.y + lift + rise - (nose && .3)); if (!was) f.dx = f.dy = 0; }
  }
  for (const f of b.nodes) {
    if (f.dead) continue; const nape = f.k2 === 'nape', i = nape ? 1 : f.seg, a = b.J[i], c = b.J[i + 1], m = nape ? a : mid(b, i), l = hypot(a.x - c.x, a.y - c.y) || 1, s = b.riding || a.x > c.x ? 1 : -1;   // the bulb on its neck sits behind the first joint, where the head can't cover it
    f.x = m.x - (a.y - c.y) / l * s * f.out; f.y = m.y + (a.x - c.x) * s / l * f.out - f.r; f.d = m.d;
    if (f.k2 === 'flank') f.ghost = Math.abs(m.d) > 2.2 || b.phase !== 'thread' && b.phase !== 'arrive'; else if (f.k2 === 'ride') f.ghost = !b.riding && (b.phase !== 'heave' || Math.abs(m.d) > 2.2); else if (f.k2 === 'hook') { if (b.phase === 'mouth' && (b.late || Math.abs(m.d) > 4)) f.bare = true; }   // it unfolds them where nobody sees it, behind the ribs
    if (f.k2 === 'hook') f.ghost = !!f.shut || !f.bare || b.phase !== 'mouth' || b.segs[i].gone || Math.abs(m.d) > 2.2;
  }
  const h = mouth(b); b.maw.x = h.x; b.maw.y = h.y - 1.5; if (b.stuck) { const m = skull(b); b.maw.x = m.x; b.maw.y = m.y - 1.5; } b.maw.ghost = !((b.stuck || b.jaw > .4) && Math.abs(b.J[0].d) < 2) || b.riding || b.hold > 0;
  for (const q of b.segs) { const f = b.hide[q.i], m = mid(b, q.i); f.x = m.x; f.y = m.y - 1; const n = q.i === 1 && !q.node ? b.segs[0].node : q.node; f.ghost = b.done || q.gone || Math.abs(m.d) > 1.7 || !!(n && !n.ghost) && !(q.i === 0 && b.open > 0); }
  if (OPENS) { const f = b.hide[0], on = b.open > 0; f.weak = on; f.armor = f.proof = !on; f.soak = on ? BARE : SOAK; if (!on) f.burn = 0; }   // the skull: open or shut
}

// Looking at somebody. b.face is where the head points, and mouth, eyes and picture all go
// by it. The head turns HEAD at most from its neck; what's left the neck does, NECK at most
// a joint. Riding, it rears: up and back, and only the pieces ahead of the one you stand on.
const turn = (v, a, t) => { const c = Math.cos(t), s = Math.sin(t), k = (v.x * a.x + v.y * a.y + v.d * a.d) * (1 - c), x = v.x * c + (a.y * v.d - a.d * v.y) * s + a.x * k, y = v.y * c + (a.d * v.x - a.x * v.d) * s + a.y * k; v.d = v.d * c + (a.x * v.y - a.y * v.x) * s + a.d * k; v.x = x; v.y = y; return v; };
const V = Array.from({ length: 4 }, () => ({ x: 0, y: 0, d: 0 }));
function curl(run, b, dt) {
  const J = b.J, B = b.bend, A = b.axis, p = run.p, look = b.stare && !b.stuck && !b.done; for (const j of J) j.tx = j.x;   // tx: where it would be without
  for (let i = 0; i < 4; i++) { const a = J[i], c = J[i + 1], v = V[i]; v.x = a.x - c.x; v.y = a.y - c.y; v.d = a.d - c.d; }
  const l = hypot(V[0].x, V[0].y, V[0].d) || 1, f = b.face; f.x = V[0].x / l; f.y = V[0].y / l; f.d = V[0].d / l;
  let head = 0, neck = 0, n = 3;
  if (look && b.riding) { A.x = A.y = 0; A.d = 1; n = clamp(b.free, 0, 3); neck = NECK; head = n ? HEAD : HEAD * .3; }   // right on its neck it can't get at you, and the road to its nose is open
  else if (look) {
    const x = p.x - J[0].x, y = p.y + 1 - J[0].y, d = -J[0].d, m = hypot(x, y, d) || 1, ax = (f.y * d - f.d * y) / m, ay = (f.d * x - f.x * d) / m, ad = (f.x * y - f.y * x) / m, s = hypot(ax, ay, ad);
    if (s > .02) { const k = B[0] + B[1] < .03 ? 1 : 1 - Math.exp(-9 * dt), q = hypot(A.x += (ax / s - A.x) * k, A.y += (ay / s - A.y) * k, A.d += (ad / s - A.d) * k) || 1; A.x /= q; A.y /= q; A.d /= q; }
    const need = Math.atan2(s, (f.x * x + f.y * y + f.d * d) / m); head = Math.min(HEAD, need * .9); neck = clamp((need - HEAD) / 3, 0, NECK * .6);
  }
  const r = b.biting ? 14 : 7; B[0] = damp(B[0], head, r, dt); for (let i = 1; i < 4; i++) B[i] = damp(B[i], i <= n ? neck : 0, r, dt);
  let t = 0; for (let i = 2; i >= 0; i--) { t += B[i + 1]; b.segs[i].rear = b.riding ? t : 0; if (t > 1e-4) { const v = turn(V[i], A, t); J[i].x = J[i + 1].x + v.x; J[i].y = J[i + 1].y + v.y; J[i].d = J[i + 1].d + v.d; } }
  b.tilt = t + B[0]; if (b.tilt > 1e-4) turn(f, A, b.tilt);
}

// A fall that costs nothing: the line has him before the drop does.
function spare(run) {
  const p = run.p; if (run.out || run.arenaKill === undefined || p.y > run.arenaKill + 4 || p.st === 'recover' || p.st === 'down') return;
  p.from = { x: p.x, y: p.y }; p.st = 'recover'; p.stT = 0; p.vx = p.vy = 0; p.on = null; p.hurtT = 0; run.emit('reel', { x: p.x, y: p.y });
}
function contact(run, b, dt) {
  const p = run.p, on = p.on?.wyrm, h = b.J[0];
  // Nobody gets put back over a hole.
  if (b.phase === 'thread' && b.t - (b.holes.at(-1)?.t ?? -9) < 1.6) spare(run); // the bite was the price
  if (b.phase === 'thread' && p.st !== 'recover') for (const h of b.holes) if (p.safe.x > h.x0 - .8 && p.safe.x < h.x1 + .8 && p.safe.y < b.L.nest.y + 3) p.safe = { x: h.go, y: b.L.nest.y + .4 };
  if (b.broke && p.st !== 'recover' && p.safe.x > b.broke.x0 - 2 && p.safe.x < b.broke.x1 + 1) p.safe = { x: b.broke.go, y: b.L.mouth.y + .4 };
  if (b.done) return spare(run); // you've won: nothing costs you now
  // Its face hurts, when it's coming at you.
  if (Math.abs(h.d) < 1.6 && !b.stuck && !b.off && !b.hold && !(b.riding) && p.st !== 'recover') { const m = mouth(b); if (hypot(p.x - m.x, p.y + .85 - m.y) < 1.75 || hypot(p.x - h.x, p.y + .85 - h.y) < (on !== undefined ? .2 : 1.7)) run.hurt(1, m.x, m.y, 'wyrm'); }
  // Spines.
  for (const q of b.segs) if (!q.gone && q.spine > .6 && b.floors[q.i].live) { const f = b.floors[q.i]; if (p.x > f.x0 + .25 && p.x < f.x1 - .25) { const y = run.T.height(f, p.x); if (p.y > y - .4 && p.y < y + 1) run.hurt(1, p.x + (b.J[q.i].x > b.J[q.i + 1].x ? 1 : -1), p.y, 'spine'); } }
  // It breaks what it goes through.
  if (Math.abs(h.d) < 1.8 && (b.phase === 'thread' || b.phase === 'heave')) for (const f of run.T.floors) if (f.brittle && f.live && h.x > f.x0 - 1.2 && h.x < f.x1 + 1.2 && Math.abs(run.T.height(f, h.x) - .7 - h.y) < 2.3) { for (const g of run.T.floors) if (g.rib === f.rib) g.live = false; run.emit('ribSnap', { rib: f.rib, x: h.x, y: h.y }); run.shake(h.x, h.y, .5); }
  // Reared up in front of you, its neck is something you run into, not a gap.
  if (b.riding && p.st !== 'recover' && p.st !== 'down') for (let i = 2; i >= 0; i--) if (b.segs[i].rear > .6 && !b.floors[i].live) { const q = b.J[i + 1], e = q.x - .3; if (p.x > e && p.x < e + 5 && p.y > q.y - 3 && p.y < q.y + 9) { p.x = e; p.vx = Math.min(p.vx, 0); } break; }
  // Aboard too early: it shrugs you off, back toward the middle.
  if (on !== undefined) {
    b.ridden += dt; const { x0, x1 } = b.L.nest;
    if (!b.riding && b.phase !== 'heave' && (b.ridden > .55 || p.x < x0 + 3 || p.x > x1 - 3)) { p.on = null; p.st = 'air'; p.vy = 21; p.vx = Math.sign((b.phase === 'mouth' ? b.L.mouth.x0 + 25 : x0 + 23) - p.x) * 13; p.lock = .3; p.air = 1; p.airDash = 1; b.ridden = -.4; run.emit('wyrmBuck', { x: p.x, y: p.y }); }
    // Run as hard as you like, you stop at the end of its nose. You can still jump.
    if (b.riding && on === 0) { const e = b.floors[0].x1 - .5; if (p.x > e) { p.x = e; p.vx = Math.min(p.vx, 0); } }
  } else b.ridden = Math.max(0, b.ridden - dt * 2);
  // While riding, the line reels you back to the nearest plate, not to a rib that's gone.
  // Its own bulbs only bristle once you've had a moment to see them.
  if (b.riding && (p.st === 'recover' || on === undefined && p.grace > .4)) for (const q of b.segs) if (q.node?.k2 === 'ride' && Math.abs(mid(b, q.i).x - p.x) < 5) q.calm = Math.max(q.calm || 0, .8);
  if (b.phase === 'heave') { run.arenaKill = b.L.nest.y - 9; spare(run); }   // it asked you to jump: missing costs you nothing
  if (b.riding || b.phase === 'heave') {
    let best = null, bd = 1e9; for (const f of b.floors) if (f.live && !(b.segs[f.wyrm].spine > .3) && f.wyrm > 1 && !(b.riding && f.wyrm > b.left - 4)) { const x = (f.x0 + f.x1) / 2, e = Math.abs(x - p.x); if (e < bd) { bd = e; best = f; } }
    if (best && b.riding) { p.safe.x = (best.x0 + best.x1) / 2; p.safe.y = Math.max(best.y0, best.y1); run.arenaKill = p.safe.y - 11; }
    // Fall off while you're still finding your feet and it only costs the moment.
    if (b.riding && (b.rode < FREE || b.t - (b.bumped ?? -9) < 2)) spare(run);
  } else if (b.phase === 'thread' || b.phase === 'arrive') run.arenaKill = b.L.nest.y - 9;
}

// A quill it sheds: falls point down and breaks on the first thing it meets.
const quill = { step(run, b, dt) { b.vy = Math.max(b.vy - 20 * dt, -19); const g = run.T.ground(b.x, b.y + .1, 0); if (g && b.y + b.vy * dt < g.y + .2 && b.t > .1) { b.gone = true; run.emit('fizz', { x: b.x, y: g.y + .1, b }); return false; } } };

// What it spits over its shoulder: up the way its head points, and down where he was going.
// It keeps the body's speed, so on its back it's an ordinary throw.
const gob = { step(run, b, dt) { b.vy -= GOB * dt; const g = run.T.ground(b.x, b.y + .1, 0); if (g && b.vy < 0 && b.y + b.vy * dt < g.y + .15) { b.gone = true; run.emit('fizz', { x: b.x, y: g.y + .1, b }); return false; } } };
function lob(run, b, m, x, y) {
  const a = clamp(Math.atan2(b.face.y, b.face.x), 95 * RAD, 160 * RAD), dx = Math.min(x - m.x, -.6), dy = y - m.y, c = Math.cos(a), v = Math.min(19, Math.sqrt(GOB * dx * dx / (2 * c * c * Math.max(.6, dx * Math.tan(a) - dy))));
  bolt(run, 'gob', m.x, m.y, c * v + run.ride.v, Math.sin(a) * v, { r: .3 });
}

// What a player can already see coming, for the bot (see CODE.md).
// Not in here: the broken ribs. It can't duck, and knowing about them it would run off the tail.
function danger(run, b, x, y, t) {
  if (b.done) return 0; let k = 0; const h = b.J[0], P = pace(run);
  if (b.riding) {
    for (const q of run.bolts) if (q.k === 'gob' && Math.abs(q.x + q.vx * t - x) < .95 && Math.abs(q.y + q.vy * t - GOB / 2 * t * t - y) < 1.2) k = 1;
    for (const q of b.segs) {
      const f = b.floors[q.i]; if (q.gone || x < Math.min(f.x0, f.x1) + f.px - .5 || x > Math.max(f.x0, f.x1) + f.px + .5) continue; const up = y - .85 - run.T.height(f, x);
      if (up < -1.5 || up > 1.25) continue;
      if (q.spine > .25 && (q.up > t || (q.node?.k2 === 'ride' && !q.node.dead))) k = 1;
      if (q.wait > 0 && t > q.wait - .06 && t < q.wait + .5) k = 1;
      if ((q.shut > 0 && t > q.shut && up < .4) || q.hole > t + .1) k = Math.max(k, .7);
    }
    return k;
  }
  // Its head, going the way it's going.
  const hx = h.x + b.dir.x * b.v * t, hy = h.y + b.dir.y * b.v * t, hd = h.d + b.dir.d * b.v * t;
  if (!b.stuck && !b.off && !b.hold && Math.abs(hd) < 2.2 && b.v > 3) { const e = hypot(x - hx, y - hy); if (e < 2.9) k = 1; else if (e < 4.2) k = .35; }
  if (b.lane && b.lane.k > 0) { const L = b.lane, go = b.lane.k < 1 ? (1 - L.k) * 1.05 * P : 0, a = L.from - L.s * 21 + L.s * 25 * (t - go); if (y > L.y - .6 && y < L.y + 3.5) { if (L.k < 1 ? t > go && Math.abs(x - a) < 3.2 : Math.abs(x - hx) < 3.2) k = 1; else k = Math.max(k, .12 * L.k); } }
  if (b.mark && !b.stuck) { const go = (1 - b.mark.k) * .7 * P; if (Math.abs(x - b.mark.x) < 2.9 && y < b.mark.y + 4) k = Math.max(k, t > go - .1 && t < go + .5 ? 1 : .3); }
  if (b.doomed && x > b.doomed.x0 - .5 && x < b.doomed.x1 + .5 && y < b.doomed.y + 3.4 && !b.doomed.done) k = Math.max(k, t > (1 - b.doomed.k) * WARN ? 1 : .45);
  for (const q of b.segs) if (q.shedT > 0) { const m = mid(b, q.i); if (Math.abs(x - m.x) < 1 && y < m.y && t > q.shedT) k = Math.max(k, .5); }
  if (b.hold) { const M = b.L.mouth, e = M.x0 + M.hx - 2.4 - x; if (e < 9) k = Math.max(k, e < 1.5 ? 1 : .5 * (1 - e / 9)); }
  return k;
}
wyrm.danger = danger;
// Keep to the rib, and once half of it goes, to the other half. Nothing for the
// ride: a post that moves with the body only makes people hop after it.
wyrm.stand = (run, b) => {
  const M = b.L.mouth, N = b.L.nest, gone = b.doomed || b.broke; if (b.done || b.riding) return null;
  if (b.phase === 'mouth') return gone ? { x: gone.go, y: M.y } : null;
  if (b.doomed) return { x: b.doomed.go, y: N.y }; const q = spans(run).sort((a, c) => Math.max(a[0] - run.p.x, run.p.x - a[1], 0) - Math.max(c[0] - run.p.x, run.p.x - c[1], 0))[0];
  return q ? { x: (q[0] + q[1]) / 2, y: N.y } : null;
};

// ---- damage -----------------------------------------------------------------------
function pop(run, b, f) {
  const q = b.segs[Math.max(0, f.seg)]; q.node = null; q.broken = true; b.shudder = 1; run.stop = Math.max(run.stop, .08);
  if (f.k2 === 'flank') dropCell(run, f.x, f.y, '?', { vx: Math.sign(run.p.x - f.x) * 3, life: 12 }); else if (f.k2 === 'ride' && run.p.hp < 5) { run.heal(1); run.emit('heal', { x: run.p.x, y: run.p.y + 1 }); }
  run.emit('wyrmPop', { x: f.x, y: f.y + f.r, d: f.d, kind: f.k2, left: alive(b, f.k2).length }); run.shake(f.x, f.y, .6);
}
// Shots down its throat count against whatever's still glowing.
function gulp(run, b, n) { b.gape = (b.gape || 0) + n; b.shudder = Math.max(b.shudder || 0, .3); const kind = b.phase === 'mouth' ? 'hook' : 'flank', q = alive(b, kind).filter(f => !f.shut).sort((a, c) => a.hp - c.hp).at(-1); if (q && q.hp > 16) q.hp = Math.max(16, q.hp - n * .55); }

function disc(cx, cy, R, x0, y0, x1, y1, r) {
  const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy, k = l > 1e-9 ? clamp(((cx - x0) * dx + (cy - y0) * dy) / l, 0, 1) : 0, x = x0 + dx * k, y = y0 + dy * k;
  return hypot(x - cx, y - cy) < R + (r || 0) ? { x, y } : null;
}
