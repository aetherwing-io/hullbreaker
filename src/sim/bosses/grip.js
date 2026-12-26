import { clamp, lerp, smooth, damp, approach, hypot } from '../../core/math.js';
import { TUNE } from '../player.js';
import { loose, ride as carry, lift as raise } from '../arm.js';

// FIVE HOOKS, and what comes of it. An arm holds on to a ring over RIG's head. He knows what to
// do: shoot the hooks and the arm lets go and carries him up. It counted six when he climbed on,
// though, and it wants its five back. It throws the arm away, with him on it.
//
// While it falls the arm stands still and the world goes up past it (L.fall.s metres so far).
//   Weightless is normal: a hop goes as high as ever, three times as far.
//   Weight is the event: three clicks, the hooks bite into a ring, and everything that floated
//   comes down. Be on your feet by then.
// Nobody can lose it. Whoever misses is caught by the boot by one of the hooks, which finds out
// he isn't the cable, and puts him back.
const DT = 1 / 120, RAD = Math.PI / 180;
export const THROWN = 99;      // the checkpoint at the crack: whoever comes back there is already falling
export const FALL = { plates: 82, link: 4, flat: 10, slope: .41, g: 13, hop: 10.5, tell: 1.05, bite: 2.6, gaps: [[16, 2], [27, 4], [67, 4]], from: 140, every: 250, marks: 9 };
const HP = 76, AT = [4, 10, 16, 22, 28];

// ---- the rest of the arm ------------------------------------------------------------
// L.ramp.P: the last stretch of road on face 13 and all that comes after it, up to the disc. It's laid
// plate by plate from the one RIG is on (r) to both ends, so it can fling about without flinging him.
export function ramp(run, L) {
  const y = L.grip.y, x0 = L.grip.x0 - 6, P = Array.from({ length: FALL.plates }, (_, i) => ({ i, a: bow(i), to: bow(i), wait: 0, rate: 1, cord: false, f: run.T.addDriven('floor', { x0: x0 + i * 4, x1: x0 + i * 4 + 4, y0: y, y1: y }) }));
  for (const q of P) q.f.plate = q; const R = L.ramp = { P, J: [{ x: x0, y }], r: 0, end: { x: 0, y: 0 }, x0, y }; lay(run, R, true);
  const k = P.findIndex(q => q.a >= WALL), w = R.J[k]; run.T.addBlock({ x0: w.x, x1: w.x + 7, y0: w.y - 1.5, y1: w.y + 70, look: 'none', slick: true });      // gone with all the other blocks at the throw
}
const bump = u => (Math.abs(u) < 1 ? .5 + .5 * Math.cos(Math.PI * u) : 0);
const bow = i => i < FALL.flat ? 0 : Math.min(85, (i - FALL.flat + 1) * 23) * RAD, WALL = .9;      // free of the cable, and straight up out of the picture: a wall, no way on. Steeper than WALL he doesn't get
const top = (R, x) => { for (const { f } of R.P) if (f.live && x >= f.x0 && x <= f.x1) return f.y0 + (f.y1 - f.y0) * (x - f.x0) / (f.x1 - f.x0 || 1); return null; };
function lay(run, R, first) {
  const { P, J } = R, n = P.length, up = first ? [] : loose(run).map(b => [b, top(R, b.x)]);
  if (first) for (let i = 0; i < n; i++) J[i + 1] = { x: 0, y: 0 };
  for (let i = R.r; i < n; i++) { J[i + 1].x = J[i].x + Math.cos(P[i].a) * 4; J[i + 1].y = J[i].y + Math.sin(P[i].a) * 4; }
  for (let i = R.r - 1; i >= 0; i--) { J[i].x = J[i + 1].x - Math.cos(P[i].a) * 4; J[i].y = J[i + 1].y - Math.sin(P[i].a) * 4; }
  for (let i = 0; i < n; i++) { const f = P[i].f, k = R.kick ? R.kick(i) : 0, l = R.kick ? R.kick(i + 1) : 0; run.T.place(f, J[i].x, J[i].y + k, J[i + 1].x, J[i + 1].y + l); if (first) f.dx = f.dy = 0; f.live = !P[i].cord && (R.loose || P[i].a < WALL); }
  if (!first) carry(run);
  for (const [b, y] of up) if (y !== null && b.y >= y - .05) { const z = top(R, b.x); if (z !== null) raise(b, z); }       // no plate ever comes up through him
  R.end.x = J[n].x; R.end.y = J[n].y;
}
// The arm takes on a new shape: every joint on its own, one after the other, from the torn end down. Never a wave.
function shape(R, a, { rate = .9, lag = .009 } = {}) { const n = R.P.length; for (const q of R.P) { q.to = a(q.i); q.wait = (n - q.i) * lag; q.rate = rate; } }
function joints(R, dt) { for (const q of R.P) { if (q.wait > 0) q.wait -= dt; else if (q.a !== q.to) q.a = approach(q.a, q.to, q.rate * dt); } }
const SHAPES = [0, 2.2, 4.1, 5.6].map(k => i => lerp(.1, FALL.slope, smooth(1, 11, i)) + .17 * Math.sin(i / 5 + k) * smooth(12, 16, i));
const RECOIL = i => -.2 + .1 * Math.sin(i / 3), TAUT = i => lerp(.16, FALL.slope + .07, smooth(1, 11, i)), STEEP = i => i < 74 ? FALL.slope + .05 : .62;

// It has found something to hold on to: itself. Plates LOOP[0] to LOOP[1] hang in half a ring, as far as a joint
// bends, and its other end comes over from behind and closes it (F.ring, for whoever draws). In here he weighs least of all: one
// leap from rim to rim, straight through the middle.
const LOOP = [46, 59], RIM = .98, CURVE = 2 * RIM / (LOOP[1] - LOOP[0] - 1), RING = i => i < LOOP[0] ? lerp(FALL.slope, .12, smooth(28, 43, i)) : i < LOOP[1] ? -RIM + (i - LOOP[0]) * CURVE : lerp(RIM, FALL.slope, smooth(LOOP[1], LOOP[1] + 5, i));
function ring(R, F) { const m = (LOOP[0] + LOOP[1]) >> 1, a = R.J[m], r = 4 / CURVE, t = R.P[m].a - CURVE / 2; F.ring = { x: a.x - Math.sin(t) * r, y: a.y + Math.cos(t) * r, r, rim: RIM, k: F.loop, ...rest(R, F) }; }
// When it lets go of itself the upper half doesn't vanish: it hangs on the road where the ring leaves it (x1, y1, going a1) and stretches, open 0 to 1.
const UNROLL = 1.4, rest = (R, F) => { const q = R.J[LOOP[1] - 1], w = R.J[LOOP[1]]; return { x1: (q.x + w.x) / 2, y1: (q.y + w.y) / 2, a1: R.P[LOOP[1] - 1].a, open: (F.open || 0) / UNROLL }; };

// ---- five hooks ---------------------------------------------------------------------
// Shut round the ring a hook is a fist, and shots glance off it. It has to open to do anything at all:
//   it takes a new hold (REGRIP): opens, feels along the ring, shuts again, and the jerk runs through the plates;
//   it reaches for him (REACH): comes down where he stands, and lies there a moment, holding nothing.
// What he has burnt stays burnt. A hook that dies open can't jerk and can't grab. The fewer there are, the more often
// they have to change hands, and the last one can't let go at all: it holds everything, and opens slowly by itself.
// Burn one badly and it flinches: shut at once, whatever it was doing. So a big gun needs two goes at it as well.
const FLINCH = .6;
export const REGRIP = { tell: .8, open: 2, shut: .22, way: 2.6 }, REACH = { tell: 1, down: .14, stay: 1.7, back: .5, r: 1.35 };
const REST = left => (left > 3 ? .85 : left > 1 ? .55 : 1.5);
// It has carried all of this up here, and him. After TIRED[0] seconds it begins to show, after TIRED[1] it can hardly hold on: it has to
// change hands all the time, takes longer about it, hasn't the strength to snatch one away, and leaves its tail where it is.
const TIRED = [38, 50], tired = b => smooth(TIRED[0], TIRED[1], b.t);
export const grip = {
  start(run) {
    const L = run.level, G = L.grip, b = { name: 'FIVE HOOKS', t: 0, phase: 'hold', L, view: 3.5, focus: { x: G.x0 + 16, y: G.y + 5, k: .45 }, done: false, ripples: [], tip: null, reach: null, last: null }, shut = (r, f) => !f.weak;
    b.hooks = G.big = AT.map((x, i) => run.addFoe('part', G.x0 + x, G.y + HANG, { hook: true, big: true, i, x0: G.x0 + x, st: 'hold', open: 0, w: 1.8, h: 2.6, hw: .9, hp: HP, touch: 0, weak: false, guard: shut, points: 200, boss: b, onHit: (r, f, n) => { f.took += n; if (f.st !== 'last' && f.took > f.max * FLINCH && tired(b) < .5) f.flinch = true; }, took: 0, flinch: false, onDie: (r, f) => { r.emit('hookOff', { x: f.x, y: f.y, f }); r.shake(f.x, f.y, .4); } }));
    for (const f of run.foes) if (!f.part && !f.dead && f.x < G.x0 - 2) f.dead = f.lost = true;      // whoever was still running after him
    b.max = b.hp = b.hooks.reduce((a, h) => a + h.max, 0); run.arenaKill = G.y - 13; b.script = play(run, b); return b;
  },
  step(run, b, dt) {
    b.t += dt; b.hp = Math.max(0, b.hooks.reduce((a, h) => a + (h.dead ? 0 : Math.max(0, h.hp)), 0));
    if (!b.done && b.script.next().done) b.done = true;
    if (run.boss !== b) return;
    const up = run.p.on?.steel; b.perch = up ? (b.perch || 0) + dt : 0;
    for (const h of b.hooks) { h.weak = !h.dead && h.open > .5; h.sag = approach(h.sag || 0, h.dead ? .8 : h.st === 'open' ? .4 : 0, dt * 5); } lay(run, b.L.ramp); feel(run, b, dt);
  },
  stand(run, b) { const G = b.L.grip, p = run.p, up = b.hooks.filter(h => !h.dead), h = up.find(h => h.weak) || up.sort((a, c) => Math.abs(a.x - p.x) - Math.abs(c.x - p.x))[0]; return h ? { x: clamp(h.x + (h.x < G.x0 + 16 ? 5 : -5), G.x0 + 2, G.x1 - 2), y: G.y } : { x: G.x0 + 14, y: G.y }; },
  // What anybody can see: a ripple on its way, a mark that fills.
  danger(run, b, x, y, t) {
    const G = b.L.grip; let d = 0;
    for (const q of b.ripples) if (y < G.y + 2.6) { const c = b.L.ramp.x0 + (q.at + q.dir * RIPPLE.v * Math.max(0, t - q.left)) * 4; if (t >= q.left - .05 && Math.abs(c - x) < 2.4) d = .9; }
    for (const m of [b.tip, b.reach]) if (m && m.st === 'mark' && Math.abs(m.x - x) < 2.3 && y < (m.high ? m.y : G.y) + 4 && t > m.left - .15 && t < m.left + .35) d = 1;
    return d;
  },
};
const HANG = 3.4, wait = function* (t, fn) { for (let s = 0; s < t; s += DT) { if (fn?.(s / t, s)) return; yield; } };
const left = b => b.hooks.filter(h => !h.dead).length;
// v: plates a second. TELL: how long the edges glow, how long the mark fills.
const RIPPLE = { v: 3.6, wide: 1.15, high: 1.6, tell: .65 }, TIP = { tell: 1.05, stay: .9, r: 1.5 }, PERCH = 2.6;      // so long on one of the little ledges, and the tail comes for him there
function* play(run, b) {
  const R = b.L.ramp; run.emit('gripOn', { x: b.focus.x, y: b.focus.y });
  R.kick = i => { let y = 0; for (const h of b.hooks) if (h.sag) y -= h.sag * bump((i - (h.x0 - R.x0) / 4) / 2.2); for (const q of b.ripples) if (!q.left) y += RIPPLE.high * smooth(FALL.flat + 1.2, FALL.flat - .5, q.at) * bump((i - q.at) / RIPPLE.wide); return y; };
  const fight = turns(run, b);
  while (left(b)) { fight.next(); for (const q of b.ripples) q.go.next(); b.ripples = b.ripples.filter(q => !q.done); yield; }
  // Nothing. You wait to be carried up. It has counted, and it has decided.
  b.phase = 'still'; b.ripples = []; b.tip = b.reach = null; run.emit('gripStill', {}); for (const f of run.foes) if (!f.part && !f.dead) f.dead = f.lost = true; run.bolts.length = 0;
  yield* wait(.8); b.L.say('five_7'); yield* wait(1.55);      // "Five.", and then half a second of nothing at all
  for (let t = 0; !run.p.on && t < .8; t += DT) yield;
  b.L.grip.big.forEach(h => { h.hold = null; }); if (run.p.caught) run.p.caught = null;
  throwArm(run, b.L); run.boss = null;
}
// Who does what next. The one nearest to him, but never the same one twice.
function* turns(run, b) {
  const G = b.L.grip, pick = () => { const all = b.hooks.filter(h => !h.dead), rest = all.filter(h => h !== b.last); return b.last = (rest.length ? rest : all).sort((a, c) => Math.abs(a.x - run.p.x) - Math.abs(c.x - run.p.x))[0]; };
  yield* wait(1.6);
  for (let n = 0; left(b); n++) {
    const k = left(b);
    if (k === 1) { const h = b.hooks.find(h => !h.dead); if (h.st !== 'last') { h.st = 'last'; run.emit('hookLast', { x: h.x, y: h.y, f: h }); } yield* wait(.8, u => { h.open = Math.max(h.open, u); }); h.open = 1; yield* tip(run, b); }
    else if (b.hooks.some(h => h.come || h.hold)) { yield; n--; continue; }
    else if (b.perch > PERCH && b.t > (b.tipT || 0) + 5 || k <= 3 && n % 3 === 2 && tired(b) < .5) yield* tip(run, b);
    else if (n % 3 === (k > 3 ? 2 : 0)) yield* reach(run, b, pick());
    else yield* regrip(run, b, pick());
    yield* wait((REST(left(b)) - run.diagnosis * .1) * (1 - .85 * tired(b)));
  }
}
// It lets go, feels along the ring, green and wide open, and takes hold again. That jerk is the ripple; the edges glow while it's still open.
function* regrip(run, b, h) {
  const G = b.L.grip, R = b.L.ramp, from = h.x, room = x => Math.min(...b.hooks.map(o => (o === h ? 99 : Math.abs(o.x - x)))), side = run.p.x > h.x ? 1 : -1,
    to = [side, -side, 0].map(d => clamp(h.x0 + d * REGRIP.way, G.x0 + 2.5, G.x1 - 2.5)).find(x => room(x) > 3 && Math.abs(x - from) > .5) ?? h.x0,      // towards him, where no other hand has hold already
    q = Math.round((h.x0 - R.x0) / 4 - .5);
  h.st = 'tell'; h.took = 0; h.flinch = false; run.emit('hookTell', { x: h.x, y: h.y, f: h }); yield* wait(REGRIP.tell, u => { h.open = u; return h.dead; }); if (h.dead) return;
  h.st = 'open'; run.emit('hookOpen', { x: h.x, y: h.y, f: h }); let told = false; const jerk = () => { told = true; for (const dir of [-1, 1]) b.ripples.push(ripple(run, b, q, dir)); };
  const stay = REGRIP.open + 1.3 * tired(b); yield* wait(stay, (u, s) => { h.open = 1; h.x = lerp(from, to, smooth(.1, .8, u)); h.y = G.y + HANG - .5 * Math.sin(Math.PI * u); if (!told && s > stay - RIPPLE.tell) jerk(); return h.dead || h.flinch; });
  if (h.dead) { b.ripples = b.ripples.filter(r => !r.left || r.from !== q); return; }      // shot in time: no jerk
  if (!told) jerk(); h.st = 'hold'; run.emit('hookShut', { x: h.x, y: h.y, f: h, flinch: h.flinch }); const x = h.x, y = h.y; yield* wait(REGRIP.shut, u => { h.open = .5 * (1 - u); h.x = lerp(x, to, u); h.y = lerp(y, G.y + HANG, u); }); h.open = 0; h.x = to; h.y = G.y + HANG;
}
// It has felt him, and comes down for him. The mark follows him for half its time, then it stays.
function* reach(run, b, h) {
  const p = run.p, G = b.L.grip, home = { x: h.x, y: G.y + HANG }, m = b.reach = { h, x: clamp(run.landing(.5).x, G.x0 + 2, G.x1 - 2), y: G.y, st: 'mark', left: REACH.tell, k: 0 }, done = () => { b.reach = null; };
  h.st = 'reach'; h.took = 0; h.flinch = false; run.emit('reachTell', { x: m.x, y: m.y, f: h });
  yield* wait(REACH.tell, (u, s) => { m.k = u; m.left = REACH.tell - s; h.open = Math.min(1, u * 2.4); if (u < .5) m.x = clamp(damp(m.x, run.landing(.4).x, 6, DT), G.x0 + 2, G.x1 - 2); h.x = lerp(home.x, m.x, .55 * smooth(0, .8, u)); h.y = home.y + 1.1 * smooth(0, .8, u); return h.dead || h.flinch && u > .5; }); if (h.dead) return done();
  m.st = 'down'; m.left = 0; const a = { x: h.x, y: h.y }; yield* wait(REACH.down, u => { h.x = lerp(a.x, m.x, u); h.y = lerp(a.y, G.y + .5, u * u); });
  h.x = m.x; h.y = G.y + .5; run.emit('reachDown', { x: m.x, y: m.y, f: h }); run.shake(m.x, m.y, .5); if (!h.dead && Math.abs(p.x - m.x) < REACH.r + p.hw && p.y < G.y + 2.6 && run.hurt(1, m.x, p.y, 'reach')) { p.vy = 14; }
  m.st = 'stay'; yield* wait(REACH.stay, u => { m.k = u; return h.dead || h.flinch; }); if (h.dead) return done();
  m.st = 'up'; run.emit('reachUp', { x: h.x, y: h.y, f: h }); yield* wait(REACH.back, u => { m.k = u; h.open = .5 * (1 - u); h.x = lerp(m.x, home.x, smooth(0, 1, u)); h.y = lerp(G.y + .5, home.y, smooth(0, 1, u)); return h.dead; }); if (!h.dead) { h.x = home.x; h.y = home.y; h.open = 0; h.st = 'hold'; } done();
}
// The plates kick up one after the other, away from the hook that has just taken hold. Jump it.
function ripple(run, b, from, dir) { const q = { from, dir, at: from, left: RIPPLE.tell, hit: false, done: false }; q.go = roll(run, b, q); run.emit('rippleTell', { x: b.L.ramp.x0 + from * 4, y: b.L.ramp.y, dir }); return q; }
function* roll(run, b, q) {
  const p = run.p, R = b.L.ramp, { dir } = q;
  yield* wait(RIPPLE.tell, (k, s) => { q.left = Math.max(DT, RIPPLE.tell - s); }); q.left = 0; run.emit('ripple', { x: R.x0 + q.at * 4, y: R.y, dir });
  while (dir > 0 ? q.at < FALL.flat + 1.2 : q.at > -2.2) {
    q.at += dir * RIPPLE.v * DT; const at = R.x0 + q.at * 4;
    if (!b.ripples.some(r => r.hit && r.from === q.from) && p.on?.plate && Math.abs(p.x - at) < 1.1) { q.hit = true; if (run.hurt(1, at - dir * 2, p.y, 'ripple')) { b.flung = b.t; p.on = null; p.st = 'air'; p.stT = 0; p.coyote = 0; p.y += .05; p.vy = 17; p.vx = dir * 5; p.spin = .42; } }
    yield;
  }
  q.done = true;
}
// The rolled-up end of the arm comes down where he stands. It breaks a bit off itself every time.
function* tip(run, b) {
  const p = run.p, G = b.L.grip, m = b.tip = { x: clamp(run.landing(.5).x, G.x0 + 2, G.x1 - 2), y: G.y, high: false, st: 'mark', left: TIP.tell, k: 0 }; b.tipT = b.t; run.emit('tipTell', { x: m.x, y: m.y });
  yield* wait(TIP.tell, (k, s) => { m.k = k; m.left = TIP.tell - s; if (k < .55) { m.x = clamp(damp(m.x, run.landing(.4).x, 5, DT), G.x0 + 2, G.x1 - 2); m.high = !!p.on?.steel; m.y = m.high ? p.on.y0 : G.y; } });
  m.st = 'down'; m.left = 0; run.emit('tipDown', { x: m.x, y: m.y }); run.shake(m.x, m.y, .7); if (Math.abs(p.x - m.x) < TIP.r + p.hw && p.y < m.y + 3.2) run.hurt(1, m.x, p.y, 'tip');
  if (run.foes.filter(f => f.k === 'scrap' && !f.dead).length < 2) run.addFoe('scrap', m.x, G.y + 1, { gen: 1, vx: (m.x < G.x0 + 16 ? 1 : -1) * 5, vy: 9 }); yield* wait(TIP.stay, k => { m.k = k; }); m.st = 'up'; run.emit('tipUp', { x: m.x, y: m.y }); yield* wait(.4, k => { m.k = k; }); b.tip = null;
}
// A hook that's been shot loose hangs about with nothing to hold. When a hump throws him into the air, the nearest one catches him, finds
// out who it is, and sets him down on the road. That's what it'll do later, all the way down.
const SAVE = { after: .16, till: .9, far: 6.5, up: .4, down: [.5, 1.25], every: 6 };
function feel(run, b, dt) {
  const p = run.p, G = b.L.grip, t = b.t - (b.flung ?? -9); for (const h of b.hooks) if (h.dead) { h.idle = (h.idle || 0) + dt; h.off = Math.max(0, (h.off ?? 0) - dt); }
  const h = b.hooks.find(h => h.hold);
  if (h) { const H = h.hold; H.t += dt; p.grace = Math.max(p.grace, .15);      // nobody touches him while it has him
    H.down = smooth(...SAVE.down, H.t); const u = smooth(0, SAVE.up, H.t); p.caught = { x: H.x, y: lerp(H.y + .7 * u, G.y + 1.85, H.down) };
    const jump = H.t > .2 && !!p.press?.jump;      // he wants to jump: it opens, and off he goes
    if (jump || H.t > SAVE.down[1] + .1 || p.hp < H.hp || b.phase !== 'hold') { p.caught = null; h.hold = null; h.off = SAVE.every; p.vx = p.vy = 0; p.air = p.airDash = 1; if (jump) p.buffer = TUNE.buffer; run.emit('hookBoot', { x: p.x, y: p.y, done: true }); } return; }
  for (const h of b.hooks) if (h.come && (t > SAVE.till || p.on || b.phase !== 'hold')) h.come = null;
  if (b.phase !== 'hold' || t > SAVE.till || p.st !== 'air' || p.caught) return;
  const q = b.hooks.find(h => h.come) || b.hooks.filter(h => h.dead && !h.off && Math.abs(h.x0 - p.x) < SAVE.far).sort((a, c) => Math.abs(a.x0 - p.x) - Math.abs(c.x0 - p.x))[0]; if (!q) return;
  const C = q.come ||= { t: 0, k: 0, x: p.x, y: p.y + 1.7 }; C.t += dt; C.k = Math.min(1, C.t / .35); C.x = p.x; C.y = p.y + 1.7;      // on its way: seen, before it has him
  if (C.k >= 1) { q.come = null; q.hold = { t: 0, x: p.x, y: p.y + 1.7, hp: p.hp }; b.flung = -9; run.emit('hookBoot', { x: p.x, y: p.y }); }
}

// ---- the throw ----------------------------------------------------------------------
export function throwArm(run, L) {
  const p = run.p, R = L.ramp, T = run.T, F = L.fall = { t: 0, s: 0, v: 0, st: 'loose', tight: 0, held: null, x0: R.x0, r: 0, P: R.P, end: R.end, stage: 'throw', far: 0, caught: 0, slams: 0, cab: null, loop: 0, g: FALL.g, hop: FALL.hop, ring: null };
  for (const w of run.director?.waves || []) w.done = true; run.boss = null;      // whoever comes back at the crack isn't met by the five hooks again
  for (const f of T.floors) if (!f.plate || !R.P.includes(f.plate)) f.live = false; for (const b of T.blocks) b.live = false; T.rungs = []; T.bars = [];       // all that goes up with the cable
  for (const [a, n] of FALL.gaps) for (let i = 0; i < n; i++) R.P[a + i].cord = true;
  R.r = seat(R, p); R.loose = true; R.kick = i => 2.6 * bump((i - F.kink) / 2.4); F.kink = 44; shape(R, RECOIL, { rate: 1.5, lag: .003 }); run.arenaKill = -1e9; run.checkpoint = { x: p.x, y: L.grip.y + .1, i: THROWN };
  for (const f of run.foes) if (!f.dead) f.dead = f.lost = true; for (const c of run.pickups) if (c.cap || c.heal) c.gone = true;       // what hung in the shaft goes up with it
  run.stop = Math.max(run.stop, .12); run.emit('thrown', { x: p.x, y: p.y, far: R.end }); run.shake(p.x, p.y, 1); L.view = 22; F.script = ride(run, L, F);
}
// The jerk runs down the arm to him, and off he goes.
function* flung(run, L, F) {
  const p = run.p, R = L.ramp; while (F.kink > F.r + .5) { F.kink -= 150 * DT; yield; }
  if (p.st !== 'recover' && p.st !== 'down') { p.on = null; p.st = 'air'; p.stT = 0; p.vy = FALL.hop; p.vx = clamp(p.vx, -4, 4); p.spin = .42; p.coyote = 0; p.cutable = false; p.air = p.airDash = 1; } run.emit('flung', { x: p.x, y: p.y }); run.shake(p.x, p.y, .8);
  while (F.kink > -4) { F.kink -= 150 * DT; yield; } R.kick = null; yield* wait(.3); shape(R, SHAPES[0], { rate: 1.5, lag: .006 });
}
const seat = (R, p) => { let k = 0; for (const q of R.P) if (q.f.x0 <= p.x) k = q.i; return k; };

// ---- the fall -----------------------------------------------------------------------
// A stage goes on when he has come as far as its plate, or after its time.
function* until(F, plate, secs, fn) { for (let t = 0; F.r < plate && t < secs; t += DT) { fn?.(t); yield; } }
function* clicks(run, F) { F.st = 'tell'; for (let n = 0; n < 3; n++) { run.emit('clicks', { x: run.p.x, y: run.p.y, n }); yield* wait(FALL.tell / 3); } }
function* bite(run, L, F, secs, told) {
  if (!told) yield* clicks(run, F); const p = run.p; F.st = 'bite'; F.bites = (F.bites || 0) + 1; shape(L.ramp, TAUT, { rate: 2.6, lag: .002 }); run.emit('bite', { fall: true, x: p.x, y: p.y, n: F.bites }); run.shake(p.x, p.y, 1); run.stop = Math.max(run.stop, .08);
  if (p.st === 'air' && !p.caught) { p.vy = -26; p.vx *= .4; p.dive = false; F.slam = true; }       // in the air: down he goes, and it takes him a moment (see slam)
  if (secs) { yield* wait(secs); loosen(run, L, F); }
}
// What floated near him comes down with everything else: somebody small, ahead of him.
// Nobody sits where he comes down after a hole: he can't see that far from the near side. Whoever is there makes room while he's still over there.
const landing = (P, i) => [1, 2, 3].some(k => P[i - k]?.cord);
function clear(F, run, dt) { for (const f of run.foes) { const q = f.on?.plate; if (f.dead || f.part || f.fly || f.home || !q || F.P[q.i] !== q || !landing(F.P, q.i) || !F.P.slice(F.r, q.i).some(c => c.cord)) continue; f.x += 11 * dt; f.vx = Math.max(f.vx || 0, 0); } }
function drop(run, F, n) { for (let i = 0; i < n; i++) { let at = Math.min(F.P.length - 1, F.r + 5 + i * 2); while (at < F.P.length - 1 && (F.P[at].cord || landing(F.P, at))) at++; const q = F.P[at]; if (!q.cord) run.addFoe('mite', q.f.x0 + 2, q.f.y0 + 7 + i, { st: 'drop' }); } }
function loosen(run, L, F) {
  const p = run.p; F.st = 'loose'; F.turn = ((F.turn || 0) + 1) % SHAPES.length; shape(L.ramp, SHAPES[F.turn], { rate: 1.1, lag: .008 }); run.emit('torn', { x: p.x, y: p.y }); run.shake(p.x, p.y, .5);
  if (p.on) { p.on = null; p.st = 'air'; p.stT = 0; p.vy = 3.4; p.coyote = .3; p.air = p.airDash = 1; }
}
// It waits for him. Dawdle, though, and it bites again.
function* patient(run, L, F, plate) { while (F.r < plate) { yield* until(F, plate, 8); if (F.r < plate) yield* bite(run, L, F, FALL.bite); } }
function* ride(run, L, F) {
  const go = s => { F.stage = s; run.emit('fallStage', { stage: s }); };
  // Three minutes of climbing in three seconds. The last thing to go by is the lift, and the far end of the arm has it.
  yield* flung(run, L, F); while (F.s < 128) yield; go('ding'); F.cab = cabin(run, L); run.emit('ding', { x: F.end.x, y: F.end.y });
  yield* until(F, 18, 4);
  go('one'); yield* clicks(run, F); drop(run, F, 2); yield* bite(run, L, F, FALL.bite, true); yield* until(F, 31, 7);
  go('two'); yield* bite(run, L, F, FALL.bite); yield* patient(run, L, F, 38);
  // It has found something to hold on to. Itself.
  go('loop'); run.top = Infinity; run.hush = .001;      // from here on nothing pays, and no hint says what to do (ui/teach.js goes by run.hush)
  for (const f of run.foes) if (!f.part && !f.dead) f.dead = f.lost = true; shape(L.ramp, RING, { rate: 1.5, lag: .002 }); L.view = 44; F.g = 3.4; F.hop = 7.6;
  yield* until(F, LOOP[1] + 2, 2.5, t => { F.loop = smooth(.2, 1.3, t); });      // with the three clicks: three and a half seconds in all. It's over before he has had enough of it
  go('spring'); L.view = 22; yield* clicks(run, F); F.loop = 0; F.open = DT; F.g = FALL.g; F.hop = FALL.hop; loosen(run, L, F); { const p = run.p; if (p.st === 'air') { p.vx = Math.max(p.vx, 17); p.vy = FALL.hop; p.flat = .7; p.spin = .42; p.on = null; } run.shake(p.x, p.y, .5); } run.emit('spring', { x: run.p.x, y: run.p.y });
  // The last one only comes when he's over the last hole.
  yield* patient(run, L, F, 72);
  go('three'); yield* bite(run, L, F, 0); F.last = true; shape(L.ramp, STEEP, { rate: .5, lag: .001 });
  while (F.stage !== 'up') yield;
}
// Where the numbers should be by now: they wait for him, and they never run out.
const mark = (F, r) => FALL.from + (FALL.marks - 1) * FALL.every * clamp((r - 12) / (FALL.plates - 16), 0, 1);

export function stepFall(run, L, input, dt) {
  const F = L.fall, R = L.ramp, p = run.p; F.t += dt; F.script.next();
  if (F.stage === 'up') return rise(run, L, F, dt);
  R.r = F.r = seat(R, p); joints(R, dt); lay(run, R); F.far = Math.max(F.far, F.r);
  const v = F.st === 'bite' ? 0 : F.t < 3.4 ? 60 : clamp(48 + (mark(F, F.r) + 60 - F.s) * .35, 14, 85); F.v = F.st === 'bite' ? damp(F.v, F.last ? 5 : 0, F.last ? 1.6 : 16, dt) : approach(F.v, v, (F.t < 3.4 ? 26 : 34) * dt); F.s += F.v * dt; F.tight = approach(F.tight, F.st === 'bite' ? 1 : 0, dt * 4);
  if (F.st !== 'bite') { drift(p, dt, F); for (const f of run.foes) if (!f.dead && !f.part && !f.on && !f.fly) f.vy = Math.max(f.vy + 48 * dt, -4); for (const c of run.pickups) if (!c.cap) c.vy += 40 * dt; }
  if (F.open) F.open = F.open + dt < UNROLL ? F.open + dt : 0; if (F.loop || F.open) ring(R, F); else F.ring = null;
  if (p.hp < 2 && p.st !== 'down') p.hp = 2;
  clear(F, run, dt); slam(run, F); stump(run, F, R, input); hang(run, F, R, input, dt); lift(run, L, F, dt); L.exit.x = F.cab ? F.cab.x : F.end.x; L.exit.y = F.end.y;
}
// Nothing weighs much: the hop he knows, about as high, three times as long.
function drift(p, dt, F) { if (p.st !== 'air' || p.dive || p.caught) return; p.vy = Math.min(p.vy, F.hop) + ((p.vy > 0 ? TUNE.gravity : TUNE.gravity * 1.12) - F.g) * dt; }
export function driftPush(L, fake, dt) { const F = L.fall; if (F && F.st !== 'bite') drift(fake.p, dt, F); }
// Not on his feet when the hooks bit: flat on the plates, and up again. It costs him the second he'd have run in, nothing else.
function slam(run, F) { const p = run.p; if (!F.slam) return; if (F.st !== 'bite' || p.st === 'recover' || p.caught) F.slam = false; else if (p.on) { F.slam = false; F.slams++; p.vx = 0; p.hurtT = .55; p.grace = Math.max(p.grace, .7); run.emit('armSlam', { x: p.x, y: p.y }); run.shake(p.x, p.y, .5); } else p.vy = Math.min(p.vy, -26); }
// One of its hooks has him by the boot, finds out he isn't the cable, and puts him back: two steps from the edge,
// so that he can run up to it. The second time he misses the same hole it carries him across. A jump he asked
// for in there comes as soon as it opens. It's slower about it every time.
const CATCH = [1.25, 1.6, 2];
const holeEnd = (P, i) => { while (i < P.length && P[i].cord) i++; return i; };
// Where the next piece begins it's as solid as it looks. Nearly up: he gets a knee on it and is up. Lower: it stops him, and down he slides.
const STUMP = { deep: 2.3, knee: 2.1 };      // as far as his arms reach
function stump(run, F, R, input) {
  const p = run.p, P = R.P; if (p.st !== 'air' && p.st !== 'dash' || p.caught) return;
  for (let i = Math.max(1, F.r - 1); i < Math.min(P.length, F.r + 5); i++) { if (P[i].cord || !P[i - 1].cord) continue;
    const f = P[i].f, low = f.y0 - p.y; if (low < .05 || low > STUMP.deep + p.h || p.x + p.hw < f.x0 || p.x > f.x0 + 1.3) continue;
    p.x = f.x0 - p.hw; if (low < STUMP.knee && (input?.x > 0 || p.vx > 2)) { if (p.st === 'dash') p.st = 'air'; p.vy = Math.max(p.vy, Math.sqrt(2 * F.g * low) + 4); } else p.vx = Math.min(p.vx, 0); return; }
}
function hang(run, F, R, input, dt) {
  const p = run.p, P = R.P, y = P[F.r].f.y0;
  if (!F.held && p.st === 'air' && p.y < y - 6.5) {
    let k = F.r; while (k > 0 && (P[k].cord || P[k].f.x1 > p.x + 1)) k--; let hole = k; while (hole < P.length && !P[hole].cord) hole++;
    const at = hole < P.length && hole - k < 5, again = at && F.missed === hole, mid = at ? (P[hole].f.x0 + P[Math.min(P.length - 1, holeEnd(P, hole))].f.x0) / 2 : null; F.missed = at && !again ? hole : null;
    if (again) { k = hole; while (P[k].cord) k++; k++; } else if (at) k = Math.max(0, Math.min(k, hole - 3));
    F.held = { t: 0, for: again ? CATCH[2] : CATCH[Math.min(F.caught, CATCH.length - 1)], x: p.x, y: p.y + 1.7, k, mid, over: again, jump: 0 }; F.caught++; run.emit('hookBoot', { x: p.x, y: p.y, over: again });
  }
  const h = F.held; if (!h) return; h.t += dt; const k = smooth(.3 + .5 * (h.for - CATCH[0]), h.for - .15, h.t), f = P[h.k].f; if (input?.jump && !h.down) h.jump = h.t; h.down = !!input?.jump;
  const tx = (f.x0 + f.x1) / 2, ty = (f.y0 + f.y1) / 2 + 2.7;
  // Up through the hole he fell into, then across: never through the body.
  if (h.mid !== null) { const u = smooth(.05, .6, k), top = Math.max(ty, P[F.r].f.y0 + 2.7) + 1.2; p.caught = { x: lerp(lerp(h.x, h.mid, smooth(0, .3, k)), tx, smooth(.5, 1, k)), y: lerp(lerp(h.y, top, u), ty, smooth(.75, 1, k)) }; }
  else p.caught = { x: lerp(h.x, tx, k), y: lerp(h.y, ty, k) }; h.at = p.caught;
  if (h.t > h.for) { p.caught = null; p.vx = p.vy = 0; p.air = p.airDash = 1; F.held = null; if (h.jump > .35) { p.buffer = TUNE.buffer; p.coyote = .1; } }
}

// ---- the lift -----------------------------------------------------------------------
// It hangs at the far end of the arm, in the last of its hands. The counterweight, somewhere far above, would like to come down.
//   Shoot the hand, and it lets go. Wait, and it moves a finger, twice, and then it lets go of him by itself.
// Nothing says so, neither pays, and the run remembers which it was: run.flags.let, 'shot' or 'go'.
// signs, go: how long he has stood there. Hurting it sets that back. fall: how long he sees the arm go down before the lift goes up.
export const LET = { signs: [1.6, 3.4], touch: [5.4, 6.1, 6.8], go: 7.5, back: 2, fall: 2.8 };
function cabin(run, L) {
  const c = { x: 0, y: 0, f: run.T.addDriven('floor', { x0: 0, x1: 1, y0: -999, y1: -999, cab: true }), wall: run.T.addDriven('block', { x0: 0, x1: 1, y0: -999, y1: -998, slick: true }), up: 0, v: 0, t: 0, wait: 0, sign: 0, touch: 0, touched: false, let: null }, off = (r, f) => { f.dead = true; c.let ||= 'shot'; r.emit('hookOff', { x: f.x, y: f.y, f, let: c.let }); };
  c.hook = run.addFoe('part', 0, 0, { hook: true, cab: true, w: 1.6, h: 1.8, hw: .8, hp: 40, touch: 0, weak: true, ghost: true, points: 0, heat: 0, onHit: (r, f) => { c.wait = Math.min(c.wait, LET.back); if (f.hp <= 0) off(r, f); } });      // not a kill: no points, no chain
  c.off = off; return c;
}
function lift(run, L, F, dt) {
  const c = F.cab, p = run.p; if (!c) return; const a = F.end; c.x = a.x + 2; c.y = a.y - .1; run.T.place(c.f, c.x - 2, c.y, c.x + 1.9, c.y); run.T.place(c.wall, c.x + 1.5, c.y - 3, c.x + 4.5, c.y + 40);      // it has a back wall: nobody runs through it any more
  if (!c.hook.dead) {
    const h = c.hook, on = p.on === c.f; h.x = c.x; h.y = c.y + 4.4; h.ghost = !on; if (on) c.wait += dt;
    const n = LET.signs.filter(t => c.wait > t).length; if (n > c.sign) run.emit('handSign', { x: h.x, y: h.y, n }); c.sign = n;
    // He hasn't hurt it at all. Before it lets go, one finger comes down and touches the floor beside him: a small touch, and back again.
    // c.calm, 0 to 1: how sure of him it is by now. Its eye goes by that; whoever shoots it starts again from below.
    const T = LET.touch, w = c.wait; c.calm = clamp(w / LET.go, 0, 1); c.touch = h.hp >= h.max ? smooth(T[0], T[1], w) * smooth(T[2] + .5, T[2], w) : 0; if (c.touch > .97 && !c.touched) { c.touched = true; c.at = clamp(p.x + (p.x > c.x ? -1 : 1) * .95, c.x - 1.6, c.x + 1.3); run.emit('handTouch', { x: c.at, y: c.y }); } if (!c.touched) c.at = clamp(p.x + (p.x > c.x ? -1 : 1) * .95, c.x - 1.6, c.x + 1.3);
    if (on && c.wait > LET.go) { c.let = 'go'; c.off(run, h); }
  }
  if (c.hook.dead) { F.stage = 'up'; F.st = 'loose'; c.t = 0; run.taken = true; run.flags.let = c.let; for (const q of F.P) q.f.live = false; for (const f of run.foes) if (!f.dead) f.dead = f.lost = true; run.emit('liftOff', { x: c.x, y: c.y, let: c.let }); }
}
// The arm falls away under him (F.P stays as it was, whoever draws lets it fall by F.cab.t). Then up, past
// everything, slowly past the disc, and out of the storm.
const UP = { v: 430, a: 260, brake: 400, slow: 70, disc: [20, -170], stop: -640, rest: 2.6, alone: .8 };
function rise(run, L, F, dt) {
  const c = F.cab; c.t += dt;
  if (c.t < LET.fall) F.v = damp(F.v, 0, 3, dt);
  else { if (!c.gone) { c.gone = true; run.emit('liftGo', { x: c.x, y: c.y }); run.shake(c.x, c.y, 1); } F.v = approach(F.v, -UP.v, UP.a * dt); if (F.s > UP.disc[1]) F.v = Math.max(F.v, -Math.sqrt(UP.slow ** 2 + 2 * UP.brake * Math.max(0, F.s - UP.disc[0]))); else F.v = Math.max(F.v, -Math.sqrt(2 * UP.brake * Math.max(0, F.s - UP.stop))); }      // and comes to rest above the clouds
  F.s += F.v * dt; run.T.place(c.f, c.x - 2, c.y, c.x + 1.9, c.y); if (F.s < -60 && !F.passed) { F.passed = true; L.say('five_10'); }
  // c.top: how long it has been standing there. If he let the last hand go by itself, somebody comes up to him, and that takes a moment longer.
  if (F.s < UP.stop + 1.5) { if (!c.top) run.emit('liftTop', { x: c.x, y: c.y, let: c.let }); c.top = (c.top || 0) + dt; F.v = damp(F.v, 0, 8, dt); }
  if (c.top > (c.let === 'go' ? UP.rest : UP.alone) && !run.won) { run.won = true; run.taken = false; }
  if (run.won && run.out) { run.out.done = run.out.t > 2.2; run.out.t = Math.min(run.out.t, 2.4); }      // done, but never gone: he stands in the lift till the picture does
  return { x: 0, y: 0 };
}
