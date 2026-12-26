import { clamp, lerp, smooth, hypot, damp } from '../../core/math.js';
import { dropCell } from '../cells.js';

// THE TENANT. A hermit crab, years in the gut, dressed in what the titan swallowed.
// Three houses, three fights: a ferry it hides under, a streetcar train it stings
// with, a lighthouse it looks through. Between them it is small, soft and terrified.
// What you break off it stays behind and becomes your cover.
//
//   wake  ferry  bare  tram  bare  dark  light  die
//
// One weak spot at a time, always the same: pale flesh with light in it (b.soft).
const DT = 1 / 120;
// Metres, from the rim of the hull. The view builds to these.
export const HULL = { half: 11.5, deck: 3.6, roof: 7.4, cab: 6.2, piv: 1.8 };
export const CAR = { len: 8.6, tall: 3 };
export const TOWER = { foot: 3.1, tall: 10.2 };
// Health, act by act. An act ends the moment its share is gone. Bare, every hit counts
// (as fast as the purse lets it) and what's over comes off the next house.
const P = { ferry: 275, bare: 110, tram: 430, bare2: 70, light: 460 }, HP = P.ferry + P.bare + P.tram + P.bare2 + P.light;
const STEP = HP * .0028, HIC = 12.5, TELL = 1.05, WAVE = 13.5, SHOVE = 18;

export const tenant = {
  start(run, o) {
    const m = o.map, T = run.T, X = q => m.x0 + q, tries = run.flags.lost?.tenant || 0, b = { purse: 0,
      name: 'THE TENANT', hp: HP, max: HP, floor: HP - P.ferry, m, X, Y: m.y, tries, t: 0, phase: 'wake', shell: 'ferry', since: 0, done: false, hitT: -9, care: {},
      view: 5, focus: { x: X(24), y: m.y + 6, k: .3, ky: .6 },
      x: X(20), vx: 0, rim: -HULL.deck, tilt: 0, lit: 0, shiver: 0, moving: 0, peek: 0, glare: 0, peep: null,
      body: { x: X(20), y: m.y, z: -3, dir: 1, roll: 0, hop: 0, cower: 0, look: 0, bell: 0, up: 0 },
      soft: { kind: null, x: 0, y: 0, r: 1.5, k: 0, jolt: 0 }, marks: [], waves: [], covers: [], beams: [],
      claws: [-1, 1].map((side, i) => ({ i, side, x: X(20), y: m.y - 4, z: -2, to: null, grip: .4, mode: 'rest', hz: 8, k: 0 })),
      tail: { n: 0, side: 1, turn: 1, J: [[0, 0], [0, 0], [0, 0]], tip: [0, 0], to: null, hz: 5, mode: 'rest', limp: 0 },
      lean: 0, leanTo: 0, leanHz: 4, lampX: 0, lampY: 0, lamp: 0, dark: 0, crack: 0, bell: { x: X(47.5), y: m.y, on: false, rot: 0, vx: 0 },
      hicT: 9, hicK: 0, onT: 0, drain: 0, clench: 0,
    };
    b.slabs = T.floors.filter(f => f.slab !== undefined && f.x0 >= m.x0).sort((a, c) => a.slab - c.slab).map((f, i) => ({ i, f, v: 0, up: m.y - f.y0, base: f.y0 - m.y, y: f.y0 - m.y }));
    b.gates = Object.fromEntries(T.blocks.filter(q => q.ten).map(q => [q.ten, q]));
    const [old, top] = ['deck', 'roof'].map(k => T.floors.find(f => f.ten === k)); old.live = top.live = false;
    const F = o2 => T.addDriven('floor', { x0: 0, x1: 1, y0: -999, y1: -999, live: false, mv: {}, ten: true, ...o2 });
    b.deck = F(); b.roof = F(); b.back = F(); b.ramps = [F(), F()]; b.tops = [F(), F(), F()];
    b.hull = T.addDriven('block', { x0: 0, x1: 1, y0: -999, y1: -998, live: false });
    const part = o2 => run.addFoe('part', b.x, b.Y - 20, { touch: 0, boss: b, ...o2 });
    b.flesh = part({ heel: 30, w: 3, h: 3, hw: 1.5, weak: true, ghost: true, shape: (...a) => wound(b, ...a), onHit: (r, f, n) => { b.soft.jolt = 1; harm(r, b, n * (b.soft.k2 || 1)); } });
    b.front = part({ w: 4.4, h: 3, hw: 2.2, ghost: true, shape: (...a) => disc(b.body.x + b.body.dir * .9, b.body.y + b.body.hop + 1.7, 1.7, ...a), guard: (r, f, at) => { if (b.bell.on) { r.emit('tenDing', { x: at.x, y: at.y, v: r.rng.range(.4, 1) }); b.bell.ring = 1; return true; } return false; }, onHit: (r, f, n) => harm(r, b, n * .4) });
    b.armor = part({ w: 20, h: 6, hw: 10, ghost: true, guard: () => true, shape: (...a) => shellHit(b, ...a) });
    if (run.p.on === old) run.p.on = b.deck; else if (run.p.on === top) run.p.on = b.roof;
    run.level.hicHold = true; run.tide ||= { y: m.acid, v: 0, max: m.acid };
    pose(run, b, 0); b.script = play(run, b); return b;
  },

  step(run, b, dt) {
    b.t += dt;
    if (!b.over && b.script.next().done) b.over = true;
    pose(run, b, dt); contact(run, b, dt);
    if (b.done && b.m.exit && run.level.exit && run.p.x > b.m.exit && run.p.st !== 'down' && !run.won) run.won = true;
  },

  // What anybody can see coming: marks that fill, a hull hanging over you, a bow
  // coming, spray running along the road, and a light that has found you.
  danger(run, b, x, y, t) {
    let k = 0; const feet = y - .85, Y = b.Y;
    for (const m of b.marks) {
      if (m.kind === 'spot') { if (Math.abs(x - m.x) < m.r + .5 && feet > m.y - 1.2 && feet < m.y + 2.4) { if (t > m.eta - .1 && t < m.eta + .18) return 1; if (t > m.eta - .55 && t < m.eta) k = Math.max(k, .2); } }
      else if (m.kind === 'drop') { if (x > m.x0 - .6 && x < m.x1 + .6 && feet < Y + 4) { if (t > m.eta - .12) return 1; k = Math.max(k, .15 + .35 * clamp((HULL.half - Math.abs(x - (m.x0 + m.x1) / 2)) / HULL.half, 0, 1)); } for (const s of [-1, 1]) if (t > m.eta + .2) k = Math.max(k, spray(s < 0 ? m.x0 : m.x1, s, t - m.eta - .2, x, feet, Y)); }
      else if (m.kind === 'shove') { const u = Math.max(0, t - m.eta), bow = m.x + m.dir * Math.min(m.len, SHOVE * u * Math.min(1, u * 2.4)), at = (bow - x) * m.dir; if (feet < Y + 2.9 && (m.x - x) * m.dir < 1 && (m.x + m.dir * m.len - x) * m.dir > -1.4) { if (u > 0 && at > -1.5 && at < 2) return 1; k = Math.max(k, .15); } }
      else if (m.kind === 'drag') { const u = Math.max(0, t - m.eta), nose = m.x + (m.x1 - m.x) * smooth(0, 1, u / m.time); if (feet < Y + 2.7 && u < m.time && Math.abs(nose - x) < (u > 0 ? 1.8 : 2.4)) k = Math.max(k, u > 0 ? 1 : .4); }
    }
    for (const w of b.waves) k = Math.max(k, spray(w.x, w.dir, t - w.wait, x, feet, Y));
    for (const q of b.beams) if (q.on && b.lamp > .5 && !b.daze && !hidden(b, x, y)) { const a = Math.atan2(y - b.lampY, x - b.lampX), d = Math.abs(a - q.a); if (d < .13) k = Math.max(k, .22); }
    return k;
  },
  // Where a person fights this.
  stand(run, b) {
    const p = run.p, X = b.X, Y = b.Y, s = b.soft, away = x => clamp(x, X(8.5), X(51.5));
    if (b.phase === 'ferry') {
      if (aboard(b, p)) return { x: b.x + (p.x > b.x ? 8 : -8), y: b.deck.y0 };
      const m = b.marks.find(m => m.kind === 'drop'); if (m) { const l = m.x0 - X(7), r = X(53) - m.x1, side = p.x > b.x ? (r > 4 ? 1 : -1) : l > 4 ? -1 : 1; return { x: side > 0 ? m.x1 + Math.min(5, r / 2) : m.x0 - Math.min(5, l / 2), y: Y }; }
      const h = b.marks.find(m => m.kind === 'shove'); if (h) return { x: b.x, y: Math.max(b.deck.y0, b.deck.y1) };
      return s.kind ? { x: away(s.x + (p.x > s.x ? 5 : -5)), y: Y } : { x: away(b.x + (p.x > b.x ? 1 : -1) * 15), y: Y };
    }
    if (b.phase === 'bare') return { x: away(b.body.x + (p.x > b.body.x ? 5 : -5)), y: Y };
    if (b.phase === 'tram') return isle(b, s.kind ? s.x + (p.x > s.x ? 3 : -3) : b.x + (p.x > b.x ? 11 : -11));
    if (b.phase === 'light') {
      const c = b.covers.filter(c => c.live).sort((a, c) => Math.abs(a.c - p.x) - Math.abs(c.c - p.x))[0];
      if (b.daze || !c) return isle(b, b.lampX + (p.x > b.lampX ? 4 : -4));
      const k = (b.lampY - c.y) / (b.lampY - Y - .9), lo = b.lampX + (c.x0 - b.lampX) / k + .7, hi = b.lampX + (c.x1 - b.lampX) / k - .7; return { x: isle(b, clamp(c.c, lo, hi)).x, y: Y };
    }
    return null;
  },
};
const mid = (b, i) => (b.slabs[i].f.x0 + b.slabs[i].f.x1) / 2;
export const slabAt = (b, x) => { for (const s of b.slabs) if (x >= s.f.x0 && x < s.f.x1) return s; return null; };
const spray = (x0, dir, t, x, feet, Y) => { if (t < 0 || feet > Y + 1.25) return 0; const d = (x - x0 - dir * WAVE * t) * dir; return Math.abs(d) < 1 ? 1 : d > 0 && d < 3 ? .3 : 0; };
// Nearest dry place to x once the road has broken.
const isle = (b, x, m = .8) => { let best = null, bs = 1e9; for (const q of b.slabs) if (q.f.live && !q.gone) { const c = clamp(x, q.f.x0 + m, q.f.x1 - m), d = Math.abs(c - x); if (d < bs) { bs = d; best = c; } } return { x: best ?? x, y: b.Y }; };

// ---- the fight ------------------------------------------------------------

function* play(run, b) {
  const at = run.flags.tenAt | 0;                                        // for pictures: straight to act n
  if (at) skip(run, b, at); else yield* wake(run, b);
  if (at < 2) { yield* ferry(run, b); yield* snap(run, b, b.max - P.ferry - P.bare - 170); }
  if (at < 3) { yield* bare(run, b); yield* train(run, b); }
  if (at < 4) { yield* tram(run, b); yield* snap(run, b, P.light - 90); }
  if (at < 5) { yield* limp(run, b); yield* dark(run, b); }
  if (at < 6) yield* light(run, b);
  yield* die(run, b);
}
function skip(run, b, at) {
  const left = [HP, HP, HP - P.ferry, HP - P.ferry - P.bare, P.bare2 + P.light, P.light, 0][at]; b.gateDown = true; b.lit = 1; b.hp = left; for (const q of b.slabs) { q.base = q.y = 0; if (at > 1) { q.free = true; if (q.i === 3 || q.i === 6) { q.gone = true; q.base = q.y = -9; } } }
  if (at === 1) { b.rim = .35; act(run, b, 'ferry', b.max - P.ferry); } if (at > 1) { b.shell = null; b.body.x = b.X(30); b.body.z = -1.2; }
  if (at === 3) { b.shell = 'tram'; b.up = 1; b.tail.n = 2; b.x = b.X(28); b.view = 8; b.half = left - P.tram / 2; b.tail.tip = [b.x + 4, b.Y + 12]; act(run, b, 'tram', left - P.tram); }
  if (at > 3) { wreck(run, b, 0, 'car'); } if (at > 4) { wreck(run, b, 2, 'car'); wreck(run, b, 1, 'house'); b.x = b.X(30); b.shell = 'light'; b.up = 1; b.back0 = 0; b.body.z = -5; b.dark = 1; b.lamp = 1; b.view = 9; b.beams.push({ s: b.X(30), a: -1.2, on: true, seen: 0, lock: 0, way: null, v: 0 }); b.half = left / 2; act(run, b, 'light', 0); }
}
function* hold(t, fn) { for (let s = 0; s < t; s += DT) { if (fn && fn(s / t, s)) return true; yield; } return false; }
// Something it does with one hand while the rest of it is busy.
const also = g => { let over = false; return () => over || (over = !!g.next().done); };
const down = b => b.hp <= b.floor + .01;
const fresh = b => b.t - b.hitT > 2;                                     // never two hits without a gap
const pace = run => (run.boss?.shell === 'ferry' ? .77 : .68) - run.diagnosis * .05 + (run.p.hp <= 2 ? .16 : 0);   // slower when you're nearly done for
// Nothing big lands less than .8 s after its first sign, however hot the run. (fall: what comes after T)
const fair = (T, fall = 0) => Math.max(T, .81 - fall);
// It learns to aim where you're going: running straight on no longer does it, the mark is there first.
const lead = run => run.p.vx * Math.min(.36, (run.boss?.shell === 'ferry' ? .12 : .24) + run.diagnosis * .05);
// What's left for its next house can't be won in this one: the bar shows that part barred, with a padlock (see hud.js).
const locks = b => { b.lock = b.floor > 1 && b.phase !== 'light' ? b.floor / b.max : 0; b.held = b.lock > 0 && b.hp <= b.floor + 1; };
const act = (run, b, k, floor) => { b.phase = k; b.since = b.t; b.floor = floor; b.purse = 45; locks(b); run.emit('tenPhase', { k }); };
const mark = (b, m) => { m.k = 0; b.marks.push(m); return m; };
const unmark = (b, m) => { const i = b.marks.indexOf(m); if (i >= 0) b.marks.splice(i, 1); };
const bareAt = (b, kind, k2 = 1) => { b.soft.kind = kind; b.soft.k2 = k2; };
const aboard = (b, p) => p.on === b.deck || p.on === b.roof || p.on === b.back;
const say = (run, id) => run.emit('say', { id });

// You walk across a dead ship. Its windows come on.
function* wake(run, b) {
  const p = run.p, first = !b.tries, g = b.gates.left;
  run.emit('tenStir', { x: b.x, y: b.Y });
  yield* hold(first ? 1.45 : .3, k => { b.lit = k; b.shiver = k; });
  run.emit('tenWake', { x: b.x, y: b.Y }); run.shake(b.x, b.Y, .5);
  b.wantGate = true; b.view = 8;
  yield* hold(first ? 2.2 : 1, k => {
    b.shiver = 1 - k; b.rim = lerp(-HULL.deck, 4.6, smooth(0, 1, k)); b.tilt = Math.sin(k * 11) * .035 * (1 - k); b.peek = k;
    if (k > .3) for (const q of b.slabs) q.base = 0; run.shake(b.x, b.Y, .006); if (first && k > .22 && !b.said) { b.said = true; say(run, 'tenant_1'); }
  });
  if (first) {                                                           // somebody looks over the rail to see who's up there
    b.peep = { x: 0, side: p.x > b.x ? -1 : 1, k: 0 }; b.view = -1.5; b.focus.k = .55; b.focus.ky = .3;
    yield* hold(1.9, k => { const q = b.peep; q.k = smooth(0, .22, k) * smooth(1, .86, k); q.x = p.x + q.side * 2.6; b.focus.x = clamp(p.x + q.side * 1.4, b.x - 9, b.x + 9); b.focus.y = p.y + 2; q.blink = k > .5 && k < .56 || k > .62 && k < .67; if (k > .3 && !q.said) { q.said = true; run.emit('tenSqueak', { x: q.x, y: b.deck.y0 + 2, k: 0 }); } });
    b.peep = null; b.view = 8;
  }
  if (aboard(b, p)) yield* heave(run, b, .5);
  act(run, b, 'ferry', b.max - P.ferry);
}

// ---- one: the ferry ---------------------------------------------------------

function* ferry(run, b) {
  let n = 0; const p = run.p;
  yield* settle(run, b, .35, .5);
  while (!down(b)) {
    if (aboard(b, p) && b.t > (b.rideAt || 0)) { yield* ridden(run, b); n = 1; continue; }   // and the next thing is the wall, with or without you
    if (b.hicT < 0) { yield* hiccup(run, b); continue; }
    if (n % 3 === 1 || aboard(b, p)) yield* shove(run, b); else yield* look(run, b, n);
    n++;
  }
}
function* settle(run, b, rim, t, tilt = 0) { const r = b.rim, q = b.tilt; yield* hold(t, k => { b.rim = lerp(r, rim, smooth(0, 1, k)); b.tilt = lerp(q, tilt, smooth(0, 1, k)); }); }
// It shuffles after you with the hull on its back.
const creep = (b, x, v) => { const d = x - b.x; b.vx = Math.abs(d) < .5 ? 0 : clamp(d * 2, -v, v); };
const room = (b, x) => clamp(x, b.X(8.4) + HULL.half, b.X(51.6) - HULL.half);

// From under the hull to open road, the shorter way that isn't a wall.
const way = (b, x) => { const l = b.x - HULL.half - .7, r = b.x + HULL.half + .7, L = l > b.X(8) ? x - l : 99, R = r < b.X(52) ? r - x : 99; return clamp(Math.min(L, R), 0, 13.5); };
// Two eyes in the gap. Up goes the hull; where are you? There you are. Down it comes.
function* look(run, b, n) {
  const p = run.p; b.peek = 1;
  // From under the rim, for whoever stands about at arm's length.
  const near = Math.abs(p.x - b.x) - HULL.half; const up = !!p.on && p.y > b.Y + 4 && !p.on.ten; if (up || n > 0 && near < 8 && near > -1 && p.y < b.Y + 3) yield* reach(run, b, .78 * pace(run), { y: up ? footing(run, b, p) : b.Y }); else yield* hold(n ? .4 : .2);
  if (aboard(b, p)) return;
  run.emit('tenLift', { x: b.x, y: b.Y }); const r = b.rim;
  yield* hold(.8, k => { b.rim = lerp(r, 5, smooth(0, 1, k)); b.tilt = .04 * Math.sin(k * 9); if (k > .45) bareAt(b, 'belly'); creep(b, room(b, p.x), 3); });
  let under = 0, paw = null;   // stand still under there and it feels about for you
  yield* hold(3.1, (k, s) => { if (!paw && s > .35 && n > 0 && p.y < b.Y + 3 && Math.abs(p.x - b.x) < 13) paw = also(reach(run, b, .8 * pace(run), { stay: .35, stop: () => down(b) })); paw?.(); creep(b, room(b, p.x), 4.4); b.tilt = .03 * Math.sin(b.t * 2.6); if (Math.abs(p.x - b.x) < 9 && p.y < b.Y + 4) under += DT; return down(b) || s > 1.5 && under > 1.1 || aboard(b, p); });
  for (const c of b.claws) { c.mode = 'rest'; c.to = null; } b.marks.length = 0; if (down(b)) return; b.vx = 0;
  if (aboard(b, p)) { bareAt(b, null); yield* settle(run, b, .9, .5); return; }
  // It waits as long as you need to run for it, however far under you are.
  const T = Math.max(fair(1.05 * pace(run)), .48 + way(b, p.x) / 9.6), m = mark(b, { kind: 'drop', x0: b.x - HULL.half, x1: b.x + HULL.half, eta: T + .2 });
  run.emit('tenSee', { x: p.x, y: b.Y, t: T }); b.glare = 1;
  if (yield* hold(T, k => { m.k = k; m.eta = T * (1 - k) + .2; b.rim = 5 + .5 * smooth(0, .8, k); b.tilt = Math.sin(b.t * 40) * .006 * k; return down(b); })) { b.glare = 0; return; }
  for (const c of b.claws) { c.mode = 'rest'; c.to = null; } b.marks = [m]; bareAt(b, null); let v = 0; const down0 = b.rim;
  while (b.rim > .35) { v += 190 * DT; b.rim = Math.max(.35, b.rim - v * DT); m.eta = Math.max(0, (b.rim - .35) / 30); b.falling = true; yield; } b.falling = false;
  unmark(b, m); b.glare = 0; void down0; run.emit('tenDrop', { x: b.x, y: b.Y }); run.shake(b.x, b.Y, .9);
  for (const q of b.slabs) if (Math.abs(mid(b, q.i) - b.x) < HULL.half) q.v -= 7;
  // Two waves, once it's angry: jump, and jump.
  for (const dir of [-1, 1]) { b.waves.push({ x: b.x + dir * HULL.half, dir, wait: .22 }); if (n > 0) b.waves.push({ x: b.x + dir * HULL.half, dir, wait: .85 }); run.emit('tenWave', { x: b.x + dir * HULL.half, y: b.Y, dir }); }
  yield* hold(.5, k => { b.rim = .35 + .16 * Math.sin(k * 14) * (1 - k); });
}
// The horn, the bow goes down, and the whole ship comes at you along the road.
function* shove(run, b) {
  const p = run.p; let dir = Math.sign(p.x - b.x) || 1; const wall = d => d > 0 ? b.X(51.6) : b.X(8.4), len = d => Math.abs(wall(d) - b.x) - HULL.half;
  if (len(dir) < 7) { const x = room(b, b.x - dir * 14); yield* hold(1.3, () => { creep(b, x, 12); b.rim = damp(b.rim, .8, 6, DT); return Math.abs(x - b.x) < .6; }); b.vx = 0; dir = Math.sign(p.x - b.x) || dir; if (len(dir) < 7) dir = -dir; }
  yield* hold(1.4, () => p.st !== 'recover' && p.grace < .7);   // not while you're on the line: a ram that can't hurt teaches you to stand still
  const x0 = b.x, T = fair(1.02 * pace(run)), m = mark(b, { kind: 'shove', x: b.x + dir * HULL.half, dir, len: len(dir), eta: T });
  run.emit('tenHorn', { x: b.x, y: b.Y, dir }); b.glare = dir;
  yield* hold(T, k => { m.k = k; m.eta = T * (1 - k); b.x = x0 - dir * 1.6 * smooth(0, .8, k); b.rim = lerp(b.rim, 1.25, .04); b.tilt = lerp(b.tilt, -dir * .09, .05); });
  run.emit('tenShove', { x: b.x, y: b.Y, dir }); const rode = aboard(b, p); let v = 0, done = false; const end = wall(dir) - dir * HULL.half;
  while ((end - b.x) * dir > .02) {
    v = Math.min(SHOVE, v + 42 * DT); b.x += dir * Math.min(v * DT, (end - b.x) * dir); b.moving = 1; m.eta = 0; m.x = b.x + dir * HULL.half; m.len = Math.abs(wall(dir) - m.x);
    run.shake(m.x, b.Y, .01); const d = (p.x - m.x) * dir;
    if (!done && d > -1.6 && d < 1.4 && p.y < b.Y + 3 && !aboard(b, p) && p.st !== 'recover') { done = true; if (swat(run, b, b.x, b.Y)) { p.vx = dir * 13; p.vy = 25; p.hurtT = .2; } }
    if (d < 1.2 && d > -6 && p.y < b.Y + 2.6 && !aboard(b, p) && p.st !== 'recover' && p.st !== 'down') p.x = m.x + dir * 1.2;
    yield;
  }
  unmark(b, m); b.glare = 0; run.stop = .05; run.emit('tenCrash', { x: m.x, y: b.Y + 2, dir }); run.shake(m.x, b.Y + 2, 1);
  if (aboard(b, p)) { p.on = null; p.st = 'air'; p.stT = 0; p.vx = dir * 7; p.vy = 12; p.cutable = false; }
  // Its nose is in the wall and its back end is in the air.
  b.stunDir = dir; b.soft.dir = -dir; const r = b.rim;
  yield* hold(.3, k => { b.tilt = lerp(-dir * .09, -dir * .3, smooth(0, 1, k)); b.rim = lerp(r, 3.6, smooth(0, 1, k)); });
  bareAt(b, 'tail', 1.15); void rode;
  yield* hold(3.9, k => { b.tilt = -dir * (.3 + .012 * Math.sin(b.t * 19)); return down(b); });
  bareAt(b, null); if (!down(b)) yield* settle(run, b, .5, .6);
}
// Turn a beam so that it ends on (x, y), not on the floor behind it.
const point = (b, B, x, y) => { B.s = damp(B.s, b.lampX + (x - b.lampX) * (b.lampY - b.Y) / Math.max(.5, b.lampY - y), 22, DT); };
// A claw from under the rim. o.deck: over the rail instead. o.beam: at night the light
// lies on the spot from the first moment to the blow. What's in the dark is left alone.
function* reach(run, b, T, o = {}) {
  const p = run.p, side = o.side || Math.sign(p.x - b.x) || 1, c = b.claws[side > 0 ? 1 : 0], floor = () => o.deck ? deckAt(b, at) : shade(b, at, p.y)?.y ?? o.y ?? b.Y; let at = p.x;
  const lo = o.deck ? b.x - 10 : b.X(7.8), hi = o.deck ? b.x + 10 : b.X(52.2), m = mark(b, { kind: 'spot', x: at, y: b.Y, r: 1.5, eta: T + .12, deck: !!o.deck });
  run.emit('tenReach', { x: at, y: floor(), side }); c.mode = 'aim'; c.holds = false;
  yield* hold(T, k => { if (k < .66) at = clamp(p.x + lead(run), lo, hi); m.k = k; m.eta = T * (1 - k) + .12; m.x = at; m.y = floor(); c.grip = 0; c.hz = 10; c.to = [at - side * 1.4 * (1 - k), m.y + 5.4 + 1.6 * smooth(.2, .8, k), .4]; if (o.keep) o.keep(k); if (o.beam) { o.beam.on = true; o.beam.lock = k; point(b, o.beam, at, m.y); } return o.stop?.(); });
  if (!o.stop?.()) {
    const fx = c.x, fy = c.y; c.mode = 'slam';
    yield* hold(.12, k => { const q = k * k; m.eta = .12 * (1 - k); c.x = lerp(fx, at, q); c.y = lerp(fy, floor() + .4, q); c.z = lerp(c.z, .2, .2); if (o.keep) o.keep(1); });
    c.x = at; c.y = floor() + .4; c.grip = 1; c.mode = 'stuck'; unmark(b, m); if (o.beam) o.beam.lock = 0; run.emit('tenPinch', { x: at, y: floor(), side }); run.shake(at, floor(), .45);
    if (Math.abs(p.x - at) < 1.75 && Math.abs(p.y - floor()) < 1.9 && p.st !== 'recover') swat(run, b, at, floor());
    const off = at - b.x;
    yield* hold(o.stay ?? .7, () => { if (o.deck) { c.x = b.x + off; c.y = deckAt(b, c.x) + .4; } if (o.keep) o.keep(1); return o.stop?.(); });
  }
  unmark(b, m); if (o.beam) o.beam.lock = 0; c.mode = 'rest'; c.to = null;
}
// The roof over a head at (x, y), if there is one. It holds whatever comes down: always.
const shade = (b, x, y) => b.covers.find(c => c.live && x > c.x0 - .3 && x < c.x1 + .3 && y < c.y - .4);
// It holds one blow. From then on it hangs in splinters, and when the claw lets go, down it goes.
const dent = (run, b, c, x) => { c.dent = 1; c.hits++; c.at = x; c.v = -5; run.emit('tenStuck', { x, y: c.y }); };
const worn = (run, b, c) => { if (c.hits && !(c.sink > 0) && !down(b)) { c.sink = 8; run.emit('tenSink', { x: c.c, y: c.y }); } };
// Whatever sticks in a house goes down with it.
const shed = (run, b) => { for (const s of run.shots) if (s.f === b.flesh || s.f === b.front || s.f === b.armor) s.life = Math.min(s.life, s.t + .1); };
const deckAt = (b, x) => { const f = b.roof.live && x > b.roof.x0 && x < b.roof.x1 && b.high ? b.roof : b.deck, k = clamp((x - f.x0) / (f.x1 - f.x0 || 1), 0, 1); return lerp(f.y0, f.y1, k); };

// You're on it. It slaps at you over the rail, and where the claw sticks in its own
// roof the skylight flies up. Then it has had enough of you up there.
function* ridden(run, b) {
  const p = run.p; let off = 0; const n = b.rides = (b.rides || 0) + 1; b.glare = 0;
  const gone = () => { off = aboard(b, p) || !p.on && p.y > b.Y + 3 ? 0 : off + DT; b.high = p.on === b.roof; creep(b, room(b, b.X(30) + 9 * Math.sin(b.t * .5)), 3.4); b.tilt = .035 * Math.sin(b.t * 2.2); return off > .5 || down(b); };
  yield* settle(run, b, 1.3, .4);
  for (let i = 0; i < (n > 1 ? 1 : 2); i++) {
    if (yield* hold(i ? .5 : .8, gone)) break;
    const c = b.claws[p.x > b.x ? 1 : 0]; yield* reach(run, b, fair(.95 * pace(run), .12), { deck: true, side: c.side, stay: 1.9, stop: gone, keep: () => { if (c.mode === 'stuck' && !b.soft.kind) bareAt(b, 'hatch'); } });
    bareAt(b, null); if (gone()) break;
  }
  b.rideAt = b.t + 8; if (!down(b) && aboard(b, p)) yield* heave(run, b, .75);
  b.vx = 0; b.high = false; if (!down(b)) yield* settle(run, b, .35, .4);
}
// It sinks, then jerks. Off your feet, off the ship.
function* heave(run, b, T) {
  const p = run.p, r = b.rim, t = b.tail; if (b.shell === 'tram') { t.mode = 'rest'; t.to = null; } run.emit('tenBuck', { x: p.x, y: p.y });
  yield* hold(T, k => { b.rim = lerp(r, Math.max(.35, r - 1.6), smooth(0, .8, k)); b.shiver = k; b.vx = 0; });
  b.shiver = 0; run.emit('tenHeave', { x: p.x, y: p.y }); run.shake(p.x, p.y, .5);
  if (aboard(b, p)) { p.on = null; p.st = 'air'; p.stT = 0; p.vy = 21; p.vx = (p.x > b.x ? 1 : -1) * 14; p.cutable = false; p.hurtT = Math.max(p.hurtT, .12); }
  yield* hold(.5, k => { b.rim = lerp(Math.max(.35, r - 1.6), r + 2, Math.sin(k * Math.PI)) ; b.tilt = .1 * Math.sin(k * 9) * (1 - k); }); b.rim = r;
}
// Everything loose jumps, and it is the loosest thing in here.
function* hiccup(run, b) {
  // The first time it says so itself. It wants that thing out as much as you do.
  const first = !b.told; b.told = true; if (first) { say(run, 'tenant_2'); b.up2 = true; yield* hold(2.1, () => { if (b.shell === 'light') wander(run, b, .4); return down(b); }); b.up2 = false; if (down(b)) return; } run.emit('hicTell', { x: run.p.x, y: b.Y }); yield* hold(TELL, k => { b.hicK = k; b.shiver = k * .6; if (b.shell === 'ferry') b.rim = damp(b.rim, .35, 6, DT); else if (b.shell === 'light') wander(run, b, .4); });
  b.hicK = 0; b.shiver = 0; b.hicT = HIC; b.waves.length = 0; hic(run, b);
  if (b.shell === 'ferry') {
    bareAt(b, 'belly', 1.1); let v = 24, s = run.p.x > b.x ? .2 : -.2; b.rim = .4; const lean = () => s = damp(s, run.p.x > b.x ? .2 : -.2, 5, DT);   // open toward you, wherever you are
    yield* hold(.62, k => { v -= 62 * DT; b.rim = Math.max(.35, b.rim + v * DT); b.tilt = lean() * smooth(0, 1, k); });
    const r = b.rim; yield* hold(2.3, k => { b.rim = lerp(b.rim, 3.9, .08); b.tilt = lean() * (1 + .2 * Math.sin(b.t * 13) * (1 - k)); return down(b); }); void r;
    bareAt(b, null); if (!down(b)) yield* settle(run, b, .35, .7);
  } else if (b.shell === 'tram') {
    const q = b.tail; q.limp = 1; bareAt(b, q.n > 1 ? 'elbow' : 'root', 1.1); q.hz = 6; q.to = [b.x + q.side * 13, b.Y + 1.5]; q.mode = 'stuck';
    yield* hold(2.4, () => down(b) || q.n === 2 && b.hp <= b.half); q.mode = 'rest'; q.limp = 0; bareAt(b, null);
  } else if (b.shell === 'light') {
    const s = run.p.x > b.x ? 1 : -1; b.daze = true; b.leanTo = s * 1.42; b.leanHz = 9; bareAt(b, 'lamp', 1.2);
    yield* hold(2.5, () => down(b)); b.daze = false; b.leanTo = 0; b.leanHz = 4; bareAt(b, null);
  }
}
function hic(run, b) {
  const p = run.p; if (run.level.hic) run.level.hic(run, 1); else {
    if (p.on && !p.crouch && p.st === 'ground') { p.vy = 12.5; p.on = null; p.st = 'air'; p.stT = 0; p.cutable = false; p.air = 1; p.airDash = 1; }
    run.emit('hic', { x: p.x, y: p.y, power: 1 }); run.shake(p.x, p.y, .55);
  }
  for (const q of b.slabs) q.v += 9; for (const c of b.covers) c.v = 8; const B = b.bell; if (B.on) return;
  // The bell is loose too: every hiccup throws it an island further in, till it lies in the middle.
  const to = B.rolled === undefined ? undefined : [19.6, 28.2, 32.6].find(x => b.X(x) > B.x + 1); if (to && !(B.hopT > 0)) { B.x0 = B.x; B.x1 = b.X(to); B.hopT = .85; } else B.v = 8;
}

// ---- out of doors -----------------------------------------------------------

// A house breaks. Nobody moves.
function* snap(run, b, floor) {
  const p = run.p, was = b.shell, x = b.x; shed(run, b); b.marks.length = b.waves.length = 0; b.vx = 0; b.glare = 0; b.peek = 0; bareAt(b, null); for (const c of b.claws) { c.mode = 'rest'; c.to = null; } b.tail.mode = 'rest'; b.tail.limp = 0;
  run.stop = .12; run.slow = .35; run.emit('tenSnap', { x, y: b.Y + 4, shell: was }); run.shake(x, b.Y + 3, 1); b.broke = { shell: was, t: 0, x, rim: b.rim, tilt: b.tilt }; b.shell = null; b.hicT = Math.max(b.hicT, 5);
  if (aboard(b, p) || b.ramps.includes(p.on)) { p.on = null; p.st = 'air'; p.stT = 0; p.vy = 14; }
  p.grace = Math.max(p.grace, .8);
  dropCell(run, x, b.Y + 5, '?', { vx: (p.x > x ? 1 : -1) * 5, vy: 13 });
  const q = b.body; q.x = x; q.y = b.Y; q.z = -1.2; q.dir = p.x > x ? 1 : -1; q.cower = 0; q.roll = 0;
  yield* hold(.35, (k, s) => { b.broke.t = s; }); run.slow = 1; const t0 = .35;
  q.look = 0; let said = false; act(run, b, 'bare', floor); bareAt(b, 'rump');
  yield* hold(was === 'ferry' ? 1.25 : 1, (k, s) => { b.broke.t = t0 + s; q.look = k < .35 ? -1 : k < .6 ? 1 : 0; q.cower = smooth(.55, .8, k); if (k > .62 && !said) { said = true; run.emit('tenSqueak', { x: q.x, y: q.y + 2, k: was === 'ferry' ? 0 : 1 }); } });
}
const HOP = 13.5, FALL = 42;
// Run for it: over the holes, straight past you if need be.
function* flee(run, b, x, v, fn) {
  const q = b.body; b.moving = 1; q.vy = 0;
  for (let s = 0; s < 6; s += DT) {
    const d = Math.sign(x - q.x); if (Math.abs(x - q.x) < v * DT * 1.5) break;
    q.dir = d; q.x += d * v * DT; const ahead = b.slabs.some(o => o.gone && q.x + d * .9 > o.f.x0 - .2 && q.x + d * .9 < o.f.x1 + .2);
    if (q.hop <= 0 && q.vy <= 0 && ahead) { q.vy = HOP; q.hop = .01; run.emit('tenHop', { x: q.x, y: q.y }); }
    if (q.hop > 0) { q.vy -= FALL * DT; q.hop = Math.max(0, q.hop + q.vy * DT); if (q.hop === 0) { q.vy = 0; run.emit('tenLand', { x: q.x, y: q.y }); } }
    if (fn?.(s)) break; yield;
  }
  b.moving = 0; q.hop = 0; q.vy = 0;
}
// No house. It runs, it finds a church bell, it puts it on. It does not fit.
function* bare(run, b) {
  const q = b.body, B = b.bell, p = run.p; if (b.phase !== 'bare') act(run, b, 'bare', b.max - P.ferry - P.bare - 170); bareAt(b, 'rump');
  run.emit('tenScurry', { x: q.x, y: q.y }); q.cower = 0; yield* flee(run, b, B.x - 2.2, 12.5);
  q.dir = 1; run.emit('tenBell', { x: B.x, y: B.y }); B.on = true; const x = B.x, y = B.y;
  yield* hold(.75, k => { const u = smooth(0, .5, k); q.bell = u; q.shake = k > .5 ? Math.sin(k * 60) : 0; B.x = lerp(x, q.x + q.dir * 1.2, u); B.y = lerp(y, b.Y, u) + Math.sin(u * Math.PI) * 3.4; });
  q.shake = 0; q.bell = 1; run.emit('tenSqueak', { x: q.x, y: q.y + 2, k: 2 }); yield* hold(.3);
  // It can't see a thing. The wall can't see it either.
  run.emit('tenScurry', { x: q.x, y: q.y, blind: true }); yield* flee(run, b, b.X(10.4), 14.5);
  run.emit('tenGong', { x: q.x - 1.6, y: b.Y + 2 }); run.shake(q.x, b.Y, .8); run.stop = .06; B.on = false; B.ring = 1; const gx = q.x; B.rolled = 0;
  bareAt(b, 'rump', 1.35); run.emit('tenKick', { x: q.x, y: q.y });
  yield* hold(2.7, k => { const u = smooth(0, .16, k); q.roll = Math.PI * u; q.x = gx + 3.4 * u; q.bell = 1 - u; q.hop = Math.sin(u * Math.PI) * 1.6; B.x = lerp(gx - 1.2, b.X(8.6), u); B.y = b.Y + Math.sin(u * Math.PI) * 1.2; B.rot = -.5 * u; });
  yield* hold(.4, k => { q.roll = Math.PI * (1 - smooth(0, 1, k)); q.hop = Math.sin(k * Math.PI) * 1.3; }); q.roll = q.hop = 0;
  // Something long and yellow is sticking out of the acid.
  run.emit('tenScurry', { x: q.x, y: q.y }); void p; const hole = mid(b, 3); yield* flee(run, b, hole - 2.6, 13);
}
// Over the back edge of the road, into the acid. Then the road starts to shake.
function* dive(run, b, x) { const q = b.body, x0 = q.x, z = q.z; q.dir = Math.sign(x - x0) || 1; bareAt(b, null); yield* hold(.55, k => { q.x = lerp(x0, x, k); q.z = lerp(z, -7, smooth(0, .8, k)); q.hop = 3.4 * Math.sin(k * Math.PI * .8) - 6 * smooth(.6, 1, k); }); q.gone = true; run.emit('tenSplash', { x, y: b.m.acid }); }
// Up it comes, and two pieces of the road with it: from here on you're on islands.
function* split(run, b) {
  const p = run.p, holes = [3, 6]; run.emit('tenRumble', { x: mid(b, 3), y: b.Y }); const M = holes.map(i => mark(b, { kind: 'burst', x: mid(b, i), y: b.Y, r: 1.8, eta: 1 }));
  yield* hold(.95, k => { for (const m of M) { m.k = k; m.eta = 1 - k; } for (const i of holes) b.slabs[i].v += Math.sin(b.t * 60 + i) * 1.6 * k; run.shake(mid(b, 3), b.Y, .01); }); M.forEach(m => unmark(b, m));
  for (const s of b.slabs) if (holes.includes(s.i)) { s.gone = true; s.base = -9; } else { s.free = true; s.v += 3; } run.emit('tenRoad', { x: mid(b, 3), y: b.Y, holes: holes.map(i => mid(b, i)) });
  // Standing on one of them? Up you go. That one costs nothing.
  if (b.slabs.some(s => s.gone && p.x > s.f.x0 - .5 && p.x < s.f.x1 + .5) && p.y < b.Y + 3 && p.st !== 'recover' && p.st !== 'down') { p.grace = Math.max(p.grace, 1.3); p.on = null; p.st = 'air'; p.stT = 0; p.vy = 24; p.vx = p.x > b.X(30) ? 6 : -6; p.air = 1; p.airDash = 1; p.cutable = false; }
}

// ---- two: the streetcars ------------------------------------------------------

function* train(run, b) {
  const q = b.body, t = b.tail, hole = mid(b, 3); yield* dive(run, b, hole); yield* split(run, b);
  shed(run, b); b.shell = 'tram'; b.x = hole; q.gone = false; q.hop = 0; q.y = b.Y; q.z = -2.2; t.n = 2; t.side = t.turn = run.p.x > hole ? 1 : -1; b.up = 0; b.view = 8;
  run.emit('tenDon', { x: hole, y: b.m.acid, shell: 'tram' }); run.shake(hole, b.Y, .7); t.tip = [hole, b.Y - 6]; t.to = null; t.hz = 3.4;
  for (const s of b.slabs) s.v += Math.abs(mid(b, s.i) - hole) < 9 ? 6 : 2;
  yield* hold(1.15, k => { b.up = smooth(0, .8, k); });
  b.up = 1; run.emit('tenDing2', { x: t.tip[0], y: t.tip[1], n: 0 }); yield* hold(.35);
  b.half = Math.min(b.hp, b.max - P.ferry - P.bare) - (Math.min(b.hp, b.max - P.ferry - P.bare) - (b.max - P.ferry - P.bare - P.tram)) * .5;
  act(run, b, 'tram', b.max - P.ferry - P.bare - P.tram);
}
function* tram(run, b) {
  const t = b.tail; let n = 0;
  while (!down(b)) {
    if (t.n === 2 && b.hp <= b.half) { yield* uncouple(run, b); continue; }
    if (run.p.on === b.back && b.onT > .8) { yield* heave(run, b, .6); continue; }
    if (b.hicT < 0) { yield* hiccup(run, b); continue; }
    if (t.n === 2 && n % 2 === 1) yield* drag(run, b); else yield* sting(run, b);
    n++;
  }
}
// How far from its middle the lamp can stab, and how far off it likes to stand.
const span = b => b.tail.n > 1 ? 12.6 : 7.4;
// Ding. Ding. Ding. The headlamp settles on you, and the car comes down on it. Down to
// its last car it stabs twice before it sticks; a roof always stops it at once.
function* sting(run, b, twice) {
  const p = run.p, t = b.tail; t.mode = 'aim'; t.hz = 5.5;
  if (twice) yield* hold(.1); else yield* hold(1.9, (k, s) => { near(run, b, 2.2); return s > .3 && Math.abs(p.x - b.x) < span(b) - .4; });   // out of reach? It comes after you
  let hit = yield* stab(run, b, fair((twice ? .8 : 1.06) * pace(run), .15));
  if (!hit.C && !twice && !down(b) && (t.n === 1 || p.hp > 2 && run.rng.chance(.4))) { t.mode = 'aim'; t.hz = 9; run.emit('tenFree', { x: hit.x, y: hit.y }); hit = yield* stab(run, b, fair(.8 * pace(run), .15)); }
  const { x, y, C } = hit; yield* hold(.2); bareAt(b, t.n > 1 ? 'elbow' : 'root', 1);
  const again = !twice && !C && run.rng.chance(t.n === 1 ? .5 : p.hp > 2 ? .45 : 0);
  yield* hold(again ? 1.4 : C ? 3 : 2.5, () => down(b) || t.n > 1 && b.hp <= b.half);
  bareAt(b, null); if (b.ramps.includes(p.on)) { p.on = null; p.st = 'air'; p.stT = 0; p.vy = 14; }
  t.mode = 'rest'; t.to = null; t.aim = null; run.emit('tenFree', { x, y }); if (C) worn(run, b, C);
  if (again && !down(b) && (t.n === 1 || b.hp > b.half)) yield* sting(run, b, true);
  else if (!down(b) && !(t.n > 1 && b.hp <= b.half)) { const face = b.x + t.side * 4.6; if (Math.abs(p.x - face) < 5 && p.y < b.Y + 3.4 && !shade(b, p.x, p.y)) yield* reach(run, b, .9 * pace(run), { side: Math.sign(p.x - face) || 1, stay: .35, stop: () => down(b) }); else yield* hold(.2); }
}
function* stab(run, b, T) {
  const p = run.p, t = b.tail; let x = p.x, y = b.Y, n = 0, C = null; const m = mark(b, { kind: 'spot', x, y, r: 1.7, eta: T + .15 });
  yield* hold(T, k => {
    if (n < 3 && k > [0, .36, .64][n]) { n++; run.emit('tenDing2', { x: t.tip[0], y: t.tip[1], n }); }
    if (k < .68) { x = dry(b, clamp(p.x + lead(run), b.x - span(b), b.x + span(b))); t.side = x > b.x ? 1 : -1; near(run, b, k < .5 ? 1 : .3); C = shade(b, x, p.y); y = C ? C.y : ledge(run, b, p); } else if (!t.lock) { t.lock = true; b.vx = 0; run.emit('tenLock', { x, y }); }
    m.x = x; m.y = y; m.k = k; m.eta = T * (1 - k) + .15; t.aim = [x, y]; t.to = [lerp(b.x, x, .72) + t.side * 1.5, b.Y + (t.n > 1 ? 11.5 : 10) + 1.6 * smooth(.4, 1, k)];
  });
  t.lock = false; t.mode = 'slam'; const fx = t.tip[0], fy = t.tip[1], ty = y + .5;
  yield* hold(.15, k => { const u = k * k; t.tip[0] = lerp(fx, x, u); t.tip[1] = lerp(fy, ty, u); m.eta = .15 * (1 - k); });
  t.tip[0] = x; t.tip[1] = ty; t.mode = 'stuck'; unmark(b, m); run.emit('tenSting', { x, y }); run.shake(x, y, .8); run.stop = .03;
  for (const s of b.slabs) if (x > s.f.x0 - .5 && x < s.f.x1 + .5) s.v -= 6;
  if (Math.abs(p.x - x) < 1.95 && Math.abs(p.y - y) < 2.2 && p.st !== 'recover') swat(run, b, x, y);
  if (C) dent(run, b, C, x); return { x, y, C };
}
const footing = (run, b, p) => { const g = run.T.ground(p.x, p.y + .4); return g ? Math.max(b.Y, g.y) : b.Y; };
const ledge = (run, b, p) => { const g = run.T.ground(p.x, p.y + .4); return g && !g.o.ten && g.y > b.Y + .5 ? g.y : b.Y; };
// The body keeps you inside the tail's reach, and keeps out of yours.
function near(run, b, k = 1) { const d = run.p.x - b.x, R = span(b) * .84, s = Math.sign(d) || 1; creep(b, clamp(run.p.x - s * R, b.X(12), b.X(48)), (b.tail.n > 1 ? 5 : 7) * k); }
const dry = (b, x) => isle(b, x).x;
// The last car laid on the road at the wall, and hauled in, with everything in front of it.
function* drag(run, b) {
  const p = run.p, t = b.tail; yield* hold(1.2, () => { near(run, b, 2.2); return Math.abs(p.x - b.x) < 11.6; }); b.vx = 0;   // as far as the car reaches, and no corner behind it
  const s = t.side = p.x > b.x ? 1 : -1, x0 = clamp(b.x + s * 13.2, b.X(7.8), b.X(52.6)), x1 = b.x + s * 5, T = fair(1.15 * pace(run)), D = .95; b.vx = 0;
  if (Math.abs(x0 - x1) < 6) { yield* sting(run, b); return; }
  const m = mark(b, { kind: 'drag', x: x0, x1, dir: -s, eta: T, time: D }); run.emit('tenDing2', { x: t.tip[0], y: t.tip[1], n: 1 }); t.mode = 'aim'; t.hz = 6; t.aim = null;
  yield* hold(T, k => { m.k = k; m.eta = T * (1 - k); t.to = [x0, b.Y + 1.1 + 5 * (1 - smooth(.1, .6, k))]; if (k > .5 && !m.rung) { m.rung = true; run.emit('tenDing2', { x: t.tip[0], y: t.tip[1], n: 2 }); } });
  run.emit('tenDrag', { x: x0, y: b.Y, dir: -s }); t.mode = 'stuck'; let hit = false;
  yield* hold(D, k => {
    m.eta = -k * D; const x = lerp(x0, x1, smooth(0, 1, k)); t.tip[0] = x; t.tip[1] = b.Y + 1.1; run.shake(x, b.Y, .012);
    if (!hit && Math.abs(p.x - x) < 1.6 && p.y < b.Y + 2.4 && !b.ramps.includes(p.on) && p.st !== 'recover') { hit = true; if (swat(run, b, x + s * 2, b.Y)) { p.vx = -s * 9; p.vy = 19; } }
  });
  unmark(b, m); bareAt(b, 'elbow'); yield* hold(1.9, () => down(b) || b.hp <= b.half); bareAt(b, null); t.mode = 'rest'; t.to = null; yield* hold(.25);
}
// The coupling goes. The last car stays where it lands.
function* uncouple(run, b) {
  const t = b.tail, J = t.J; run.emit('tenCouple', { x: J[1][0], y: J[1][1] }); run.shake(J[1][0], J[1][1], .8); run.stop = .08; run.score += 2000; bareAt(b, null);
  wreck(run, b, t.tip[0] > b.x ? 2 : 0, 'car', J[1], J[2]); t.n = 1; b.one = 0; t.mode = 'rest'; t.to = null; b.vx = 0;
  yield* hold(1.15, k => { t.limp = 1 - k; b.shiver = (1 - k) * .7; }); t.limp = 0; b.shiver = 0;
}
// Something it wore, lying on an island: a roof to stand on and to stand under.
const SPOT = [13.2, 30, 46.8];
function wreck(run, b, i, look, A, B) {
  if (b.covers.some(c => c.i === i)) i = [0, 2, 1].find(i => !b.covers.some(c => c.i === i)) ?? i; const x = b.X(SPOT[i]), w = look === 'car' ? 4 : 3.4;
  const c = { i, c: x, x0: x - w, x1: x + w, y: b.Y + 3.05, look, live: false, t: 0, hits: 0, v: 0, off: 0, dent: 0, from: A ? [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, Math.atan2(B[1] - A[1], B[0] - A[0])] : null, top: b.tops[i] }; b.covers.push(c); return c;
}

// ---- three: the lighthouse ------------------------------------------------------

// Smaller every time. It looks at you, at the lighthouse, at you.
function* limp(run, b) {
  const q = b.body, p = run.p; if (b.phase !== 'bare') act(run, b, 'bare', P.light - 90); bareAt(b, 'rump');
  wreck(run, b, b.covers.some(c => c.i === 2) ? 0 : 2, 'car', [b.x - 3, b.Y + 6], [b.x + 3, b.Y + 9]);
  run.emit('tenScurry', { x: q.x, y: q.y, hurt: true }); const far = p.x > b.X(30) ? 18 : 41; yield* flee(run, b, b.X(far), 11);
  q.look = p.x > q.x ? 1 : -1; q.dir = q.look; run.emit('tenSqueak', { x: q.x, y: q.y + 2, k: 1 }); yield* hold(1, k => { q.cower = 1; q.look = k < .4 ? q.dir : k < .75 ? 2 : q.dir; });
  // Out of the picture, to the only thing in here with a door.
  q.cower = 0; run.emit('tenScurry', { x: q.x, y: q.y, back: true }); const x = q.x; b.moving = 1; bareAt(b, null);
  yield* hold(1.25, k => { q.z = lerp(-1.2, -14.5, k); q.x = lerp(x, b.X(30), smooth(0, 1, k)); q.dir = b.X(30) > x ? 1 : -1; q.hop = Math.abs(Math.sin(k * 14)) * .5; });
  b.moving = 0; q.hop = 0; q.gone = true;
}
// Every light goes out. Then one comes on.
function* dark(run, b) {
  const q = b.body, p = run.p; run.emit('tenDark', { x: b.X(30), y: b.Y + 8 }); b.phase = 'dark'; b.x = b.X(30); b.back0 = 1; b.up = 0; wreck(run, b, 1, 'house', [b.X(30), b.Y - 8], [b.X(31), b.Y - 8]);
  yield* hold(1.1, k => { b.dark = smooth(0, .5, k); });
  b.shell = 'light'; b.lamp = .2; b.beams.push({ s: b.X(30), a: -1.2, on: true, seen: 0, lock: 0, way: null, v: 0 }); const B = b.beams[0]; b.daze = true;
  // It lights up a wreck first, so you see what stands between you and it: then you.
  run.emit('tenLamp', { x: b.X(30), y: b.Y + 14 }); let n = 0; const C = b.covers.filter(c => c.i !== 1).sort((a, c) => Math.abs(a.c - p.x) - Math.abs(c.c - p.x))[0], on = c => b.lampX + (c.c - b.lampX) * (b.lampY - b.Y) / (b.lampY - c.y);
  yield* hold(2, k => { b.lamp = k < .22 ? (Math.floor(k * 54) % 3 ? .1 : .7) : 1; const u = C ? on(C) : p.x; B.s = lerp(lerp(b.X(30), u, smooth(.2, .42, k)), p.x, smooth(.66, .88, k)); if (k > .88 && !n) { n = 1; run.emit('tenFog', { x: b.lampX, y: b.lampY, first: true }); } });
  q.gone = false; q.x = b.x; run.emit('tenDon', { x: b.x, y: b.Y, shell: 'light' });
  const x0 = b.x, x1 = post(run, b);
  yield* hold(1.5, k => { b.up = smooth(0, 1, k); b.x = q.x = lerp(x0, x1, smooth(.15, 1, k)); b.back0 = 1 - smooth(.1, 1, k); q.z = -5 - 9.5 * b.back0; b.lean = .1 * Math.sin(k * 8) * (1 - k); B.s = damp(B.s, p.x, 3, DT); if (k > .1) run.shake(b.x, b.Y, .008); });
  b.daze = false; b.view = 9; b.hicT = 11; act(run, b, 'light', 0); b.half = b.hp * .5;
}
// Is (x, y) in the shade of something? Which?
function hidden(b, x, y) { for (const c of b.covers) if (c.live && y < c.y) { const k = (b.lampY - c.y) / (b.lampY - y), q = b.lampX + (x - b.lampX) * k; if (q > c.x0 - .15 && q < c.x1 + .15) return c; } return null; }
const inBeam = (b, B, x, y) => Math.abs(Math.atan2(y - b.lampY, x - b.lampX) - B.a) < .125;
// It stands between the wrecks, on your side of the lake, and stalks across when you do.
const POST = 7.7, post = (run, b) => { const d = run.p.x - b.X(30); if (!b.post || Math.abs(d) > 3) b.post = d < 0 ? -1 : 1; return b.X(30) + b.post * POST; };
function wander(run, b, k = 1) { const x = post(run, b) + .9 * Math.sin(b.t * .8); creep(b, x, (Math.abs(x - b.x) > 3 ? 7 : 2.2) * k); b.leanTo = clamp(-b.vx * .02, -.13, .13) + .08 * Math.sin(b.t * .9); }

function* light(run, b) {
  while (!down(b)) {
    if (b.beams.length < 2 && b.hp <= b.half) { yield* crack(run, b); continue; }
    if (b.hicT < 0) { yield* hiccup(run, b); continue; }
    const B = yield* search(run, b); if (down(b)) break;
    yield* blow(run, b, B);
  }
}
// The light goes looking. What it finds, it has.
function* search(run, b) {
  const p = run.p; b.daze = false; bareAt(b, null); let found = null, paw = null, close = 0, lit = null, blind = .4; for (const B of b.beams) { B.on = true; B.lock = 0; B.seen = 0; B.way = null; }
  yield* hold(2.3, (k, s) => {
    wander(run, b); const V = b.crack ? 10.5 : 9.2;
    // Stay close and it turns one light down at its own feet, and a claw follows it.
    close = Math.abs(p.x - b.x) < 6 && !shade(b, p.x, p.y) ? close + DT : Math.max(0, close - DT); if (!paw && close > 1.1 && s < 1.5) { lit = b.beams.reduce((A, B) => Math.abs(B.s - p.x) < Math.abs(A.s - p.x) ? B : A); paw = also(reach(run, b, .85 * pace(run), { y: footing(run, b, p), stay: .45, beam: lit, stop: () => down(b) })); } if (lit && paw()) { lit.way = null; lit = null; blind = s + .5; }
    b.beams.forEach((B, i) => {
      if (B === lit) return;
      if (B.way === null || Math.abs(B.s - B.way) < .4) { const near = clamp(p.x + run.rng.range(-1, 1) * lerp(11, 5, k), b.X(8), b.X(52)); B.way = i ? clamp(b.X(60) - near, b.X(8), b.X(52)) : near; }
      B.v = damp(B.v, clamp((B.way - B.s) * 3, -V, V), 5, DT); B.s += B.v * DT;
      const see = !lit && s > blind && p.st !== 'recover' && inBeam(b, B, p.x, p.y + .9) && !hidden(b, p.x, p.y + .9); B.seen = clamp(B.seen + (see ? DT / .3 : -DT * 2), 0, 1); if (B.seen >= 1) found = B;
    });
    return found || down(b) || !lit && b.hicT < 0 && s > 1 || b.beams.length < 2 && b.hp <= b.half;
  });
  if (lit) lit.lock = 0; for (const c of b.claws) { c.mode = 'rest'; c.to = null; } b.marks.length = 0;
  return found;
}
// Found: the horn, the light goes orange and stays on you, and a claw comes down
// it. In the shade it hits the shade. No idea where you are? It tries a wreck.
function* blow(run, b, B) {
  const p = run.p, guess = !B; let both = false; if (b.hicT < 0 && guess || b.beams.length < 2 && b.hp <= b.half) return;
  let c = null; if (guess) { B = b.beams[0]; c = hidden(b, p.x, p.y + .9) || b.covers.filter(c => c.live).sort((a, q) => Math.abs(a.c - p.x) - Math.abs(q.c - p.x))[0]; if (!c) return; }
  const T = fair((guess ? 1.15 : 1) * pace(run), .14); let x = p.x, y = b.Y; run.emit('tenFog', { x: b.lampX, y: b.lampY, guess });
  const m = mark(b, { kind: 'spot', x, y, r: 1.8, eta: T + .14, light: true }), arm = b.claws[x > b.x ? 1 : 0]; arm.mode = 'aim'; b.vx = 0;
  yield* hold(T, k => {
    B.lock = k; const h = hidden(b, p.x, p.y + .9);
    if (k < .72) { if (h) c = h; else if (!guess) { const g = run.T.ground(p.x, p.y + .4); c = g && b.tops.includes(g.o) ? b.covers.find(q => q.top === g.o) : null; } const want = c ? clamp(p.x, c.x0 + 1.2, c.x1 - 1.2) : clamp(p.x + lead(run), b.X(8), b.X(52)); x += clamp(want - x, -10.5 * DT, 10.5 * DT); if (c && x < c.x0 || c && x > c.x1) x = want; y = c ? c.y : footing(run, b, p); }
    point(b, B, x, y);
    m.x = x; m.y = y; m.k = k; m.eta = T * (1 - k) + .14; arm.grip = 0; arm.hz = 8; arm.to = [lerp(b.x, x, .8), Math.max(y + 7, b.Y + 9), c ? -3.2 : .3]; b.leanTo = .16 * Math.sign(x - b.x);
    for (const q of b.beams) if (q !== B) { q.on = k < .15; } return down(b);
  });
  if (!down(b)) {
    const fx = arm.x, fy = arm.y; arm.mode = 'slam'; yield* hold(.14, k => { const u = k * k; arm.x = lerp(fx, x, u); arm.y = lerp(fy, y + .4, u); m.eta = .14 * (1 - k); });
    arm.x = x; arm.y = y + .4; arm.grip = 1; arm.mode = 'stuck'; unmark(b, m); B.lock = 0; run.emit('tenClaw', { x, y, wreck: !!c }); run.shake(x, y, .85);
    if (Math.abs(p.x - x) < 1.95 && Math.abs(p.y - y) < 2.1 && p.st !== 'recover') swat(run, b, x, y);
    // Cracked, it's furious: where the first one finds only road the other follows. Then it's stuck with both.
    if (!c && b.crack && p.hp > 1 && !shade(b, p.x, p.y)) { both = true; yield* reach(run, b, fair(.8 * pace(run), .12), { side: -arm.side, y: footing(run, b, p), stay: 0, beam: B, stop: () => down(b) }); }
    b.daze = true;
    if (c) { // stuck in the roof over your head. The whole tower comes down to have a look.
      dent(run, b, c, x); b.leanTo = Math.sign(c.c - b.x || p.x - b.x || 1) * 1.24; b.leanHz = 5; if (c.i === 1) b.leanTo = (p.x > b.x ? 1 : -1) * 1.24; bareAt(b, 'lamp', 1.3);
      yield* hold(3.3, () => { B.s = damp(B.s, clamp(p.x, c.x0, c.x1), 2, DT); return down(b); });   // what you've earned is yours: nothing strikes while the lamp is down
      worn(run, b, c);
    } else { b.leanTo = .85 * Math.sign(x - b.x); bareAt(b, 'lamp', 1); yield* hold(2.2, () => down(b)); }
  }
  unmark(b, m); B.lock = 0; b.daze = false; b.leanTo = 0; b.leanHz = 4; bareAt(b, null); arm.mode = 'rest'; arm.to = null; if (down(b)) return; run.emit('tenFree', { x, y }); yield* hold(.35, () => { wander(run, b); });
  // One hand was stuck. Up again, it remembers the other.
  if (!both && !shade(b, p.x, p.y) && Math.abs(p.x - b.x) < 17 && (b.crack || run.rng.chance(.6))) yield* reach(run, b, fair(.95 * pace(run), .12), { side: -arm.side, y: footing(run, b, p), stay: .35, beam: B, stop: () => down(b) });
}
function* crack(run, b) {
  b.crack = 1; run.emit('tenCrack', { x: b.lampX, y: b.lampY }); run.shake(b.lampX, b.lampY, .8); run.stop = .08; b.daze = true; b.leanTo = -.35; b.vx = 0;
  yield* hold(.9, k => { b.lamp = Math.sin(k * 50) > 0 ? 1.2 : .25; }); b.lamp = 1; b.daze = false; b.leanTo = 0;
  b.beams.push({ s: b.X(60) - (b.beams[0].s - b.m.x0) + 0, a: -1.4, on: true, seen: 0, lock: 0, way: null, v: 0 });
}

// ---- nothing left to hide in --------------------------------------------------

function* die(run, b) {
  const p = run.p, q = b.body, B = b.bell; b.phase = 'die'; shed(run, b); b.marks.length = 0; bareAt(b, null); b.vx = 0; b.hicK = 0; for (const c of b.claws) { c.mode = 'rest'; c.to = null; } for (const f of run.foes) if (!f.part && !f.dead) run.slay(f); run.bolts.length = 0;
  run.stop = .16; run.slow = .3; run.emit('tenOut', { x: b.lampX, y: b.lampY }); run.shake(p.x, p.y, 1); b.lamp = 0; b.beams.length = 0; for (const c of b.covers) { if (!(c.sink > 0)) run.emit('tenSink', { x: c.c, y: c.y }); c.sink = 90; } b.broke = { shell: 'light', t: 0, x: b.x, lean: b.lean, side: b.lean < 0 ? -1 : 1 };
  yield* hold(.3, (k, s) => { b.broke.t = s; }); run.slow = 1; b.shell = null; q.gone = false; q.x = b.x; q.dir = p.x > b.x ? 1 : -1; b.view = 6;
  yield* hold(1.3, (k, s) => { b.broke.t = .3 + s; b.dark = 1 - .55 * smooth(.3, 1, k); q.z = lerp(-5, -.8, smooth(0, .5, k)); q.cower = .4; });
  // It looks at you. It hasn't got anything on.
  b.focus = { x: q.x, y: b.Y + 3, k: .6, ky: .6 }; q.dir = p.x > q.x ? 1 : -1; run.emit('tenSqueak', { x: q.x, y: q.y + 2, k: 3 }); yield* hold(1.05, (k, s) => { b.broke.t = 1.6 + s; q.cower = .4 + .6 * k; q.dir = p.x > q.x ? 1 : -1; });
  // There is one thing left, wherever it rolled.
  run.emit('tenScurry', { x: q.x, y: q.y, hurt: true }); q.cower = .7; b.focus.k = .85; if (B.hopT > 0) { B.hopT = 0; B.x = B.x1; B.rot = -.5; } const d = Math.sign(B.x - q.x) || 1; B.y = b.Y;
  yield* flee(run, b, B.x - d * .5, 12.5, () => { b.focus.x = q.x; b.view = clamp(3 + (Math.abs(q.x - p.x) - 14) * .42, 3, 13); }); b.moving = 0; q.hop = 0; q.cower = 1; q.dir = p.x > q.x ? 1 : -1;
  run.emit('tenHide', { x: q.x, y: q.y }); q.look = 0; b.view = clamp(Math.abs(p.x - q.x) * .3 - 4, -2.5, 6); yield* hold(.8, k => { q.under = smooth(0, 1, k); B.rot = damp(B.rot, 0, 5, DT); B.y = b.Y + 3.4 * Math.sin(smooth(0, 1, k) * Math.PI) * (1 - .1 * k); B.x = lerp(B.x, q.x, .06); }); B.y = b.Y; q.under = 1; b.hid = true;
  yield* hold(1.35, k => { q.blink = k > .4 && k < .46 || k > .7 && k < .75; });
  // Then the gut does it. Not you.
  run.emit('tenSwallow', { x: B.x, y: b.Y }); run.emit('squeeze', { x: B.x, y: b.Y - 3, boss: true }); const lake = run.level.lake, a = run.tide?.max ?? b.m.acid; q.blink = false;
  yield* hold(2.1, k => { b.clench = smooth(0, .4, k); b.drain = smooth(.05, .9, k); if (lake) { lake.to = b.m.acid - 6 * b.drain; lake.v = 9; } else if (run.tide) run.tide.y = run.tide.max = a - 6 * b.drain; run.shake(p.x, p.y, .012 + .02 * k); B.rot = .25 * Math.sin(k * 24) * k; B.y = b.Y - 11 * smooth(.42, 1, k) ** 1.6; q.sunk = b.Y - B.y; if (k > .42) for (const s of b.slabs) if (B.x > s.f.x0 && B.x < s.f.x1 && !(p.x > s.f.x0 - .4 && p.x < s.f.x1 + .4)) { s.gone = true; s.base = -11; } });
  q.gone = true; yield* hold(.55, k => { b.clench = 1 - k; }); b.clench = 0; run.emit('tenToll', { x: B.x, y: b.Y - 9 });
  yield* hold(.9); b.focus = null; b.view = 6; say(run, 'tenant_3'); yield* hold(4.3);   // it takes a moment to think of the rest
  say(run, 'tenant_4'); run.emit('tenGone', { x: B.x, y: b.Y }); run.score += 5000 * (1 + run.diagnosis); b.dark = 0;
  yield* hold(1.5); b.gateUp = true; b.done = true; run.flags.tenant = 'dead'; run.emit('bossDead', { k: 'tenant' }); run.heal(5);
}

// ---- how it hangs together ----------------------------------------------------

const rot = (b, lx, ly) => { const c = Math.cos(b.tilt), s = Math.sin(b.tilt), h = ly - HULL.piv; return [b.x + lx * c - h * s, b.Y + b.rim + HULL.piv + lx * s + h * c]; };
// Put a driven floor under two points and carry whoever stands on it.
function lay(run, o, on, P, Q) {
  if (!on) { o.live = false; o.dx = o.dy = 0; return; }
  if (P[0] > Q[0]) { const t = P; P = Q; Q = t; }
  if (o.live) { const k = clamp((run.p.x - o.x0) / (o.x1 - o.x0 || 1), 0, 1); o.dx = lerp(P[0] - o.x0, Q[0] - o.x1, k); o.dy = lerp(P[1] - o.y0, Q[1] - o.y1, k); } else o.dx = o.dy = 0;
  o.x0 = P[0]; o.y0 = P[1]; o.x1 = Q[0]; o.y1 = Q[1]; o.live = true;
}
function pose(run, b, dt) {
  const p = run.p, q = b.body, T = run.T, s = b.soft, Y = b.Y;
  b.purse = Math.min(45, b.purse + 21 * dt); if (run.mutate > 0 && !b.soft.kind && (b.quiet || !b.shell || b.up < 1)) run.mutate += dt;
  if (b.phase === 'die' || !b.shell && !b.soft.kind) for (const f of [b.flesh, b.front, b.armor]) f.burn = 0;
  b.quiet = b.phase === 'wake' || b.phase === 'dark' || b.phase === 'die' && !b.done;   // no hints, no banners: look
  if (['ferry', 'tram', 'light'].includes(b.phase)) b.hicT -= dt;
  if (b.phase !== 'die') { if (b.vx) b.x += b.vx * dt; b.moving = damp(b.moving, Math.min(1, Math.abs(b.vx) / 4 + (b.phase === 'bare' ? b.moving : 0)), 8, dt); }
  if (b.shell && b.shell !== 'tram' || b.shell === 'tram') q.x = b.x;
  // The road: springs once it's broken, stone before. (wear: never quite none, or loosen in titan.js has it creak 120 times a second under your boots.)
  for (const o of b.slabs) {
    const on = p.on === o.f, base = o.base + (o.free ? .09 * Math.sin(b.t * 1.7 + o.i * 1.1) - (on ? .16 : 0) : 0) - (b.hicK || 0) * .35, k = o.free ? 60 : 150; o.v += ((base - o.y) * k - o.v * (o.free ? 7 : 16)) * dt; const was = o.y;
    if (o.gone) { o.v = Math.max(o.v, -9); } o.y += o.v * dt; o.f.dx = 0; o.f.px = 0; o.f.dy = o.y - was; o.f.py = o.y + o.up; o.f.wear = 1e-6; o.f.live = o.y > -.9; if (!o.f.live && on) { p.on = null; }
  }
  const g = b.gates.left, r = b.gates.right; gate(g, b.gateDown ? -14 : 0, b.gateDown ? 60 : 9, dt); if (b.gateDown && !g.shut && g.py < -13.9) { g.shut = true; run.emit('tenGate', { x: g.x0, y: Y }); run.shake(g.x0, Y, .4); } gate(r, b.gateUp ? 9 : 0, 7, dt);
  // Hull.
  const f = b.shell === 'ferry', hx = 11.2, tr = b.shell === 'tram', up = tr ? b.up : 1;
  lay(run, b.deck, f, rot(b, -hx, HULL.deck), rot(b, hx, HULL.deck)); lay(run, b.roof, f, rot(b, -HULL.cab, HULL.roof), rot(b, HULL.cab, HULL.roof));
  const h = b.hull, solid = f && Math.abs(b.tilt) < .06 && b.rim > -1; T.place(h, b.x - hx, Y + b.rim, b.x + hx, Y + b.rim + HULL.deck - .45); if (!h.live) h.dx = h.dy = 0; h.live = solid;
  // Its own car, and the two on its tail.
  const cy = Y + 2.3 - 8 * (1 - up) + .1 * Math.sin(b.t * 2); lay(run, b.back, tr && up > .9, [b.x - 4.2, cy + CAR.tall], [b.x + 4.2, cy + CAR.tall]); b.carY = cy; if (tr) train2(run, b, cy, dt); else for (const o of b.ramps) o.live = false;
  // What it left behind.
  for (const c of b.covers) {
    c.t += dt; if (c.sink > 0) { c.sink -= dt; if (c.sink <= 0) { c.hits = 0; c.dent = 0; c.v = 6; } }
    const want = b.phase === 'die' ? -17 : c.sink > 0 ? -6 : c.t < .9 ? 0 : .06 * Math.sin(b.t * 1.5 + c.i * 2) + (p.on === c.top ? -.14 : 0) - (c.hits ? .32 : 0); c.v += ((want - c.off) * 40 - c.v * 6) * dt; if (c.sink > 0) c.v = Math.max(c.v, b.phase === 'die' ? -9 : -5); c.off += c.v * dt; c.dent = damp(c.dent, 0, .5, dt);
    c.y = Y + 3.05 + c.off + (c.jig || 0); c.live = c.t > .9 && c.off > -1.2; lay(run, c.top, c.live, [c.x0, c.y], [c.x1, c.y]);
  }
  { const B = b.bell; if (B.hopT > 0 && b.phase !== 'die') { B.hopT -= dt; const u = 1 - Math.max(0, B.hopT) / .85; B.x = lerp(B.x0, B.x1, u); B.y = Y + 4.6 * Math.sin(u * Math.PI); B.rot = -.5 - 6.283 * u; if (B.hopT <= 0) { B.y = Y; B.rot = -.5; B.ring = 1; run.emit('tenClonk', { x: B.x, y: Y }); } } }
  // Lighthouse.
  b.lean = damp(b.lean, b.leanTo, b.leanHz, dt); b.lampX = b.x + Math.sin(b.lean) * TOWER.tall; b.lampY = Y + TOWER.foot - 5 * (1 - (b.shell === 'light' ? Math.max(b.up, b.back0 || 0) : 1)) + Math.cos(b.lean) * TOWER.tall;
  for (const B of b.beams) B.a = Math.atan2(Y - b.lampY, B.s - b.lampX);
  // Claws go where they're sent, or hang about near the mouth.
  for (const c of b.claws) {
    if (c.mode === 'slam' || c.mode === 'stuck') continue; const w = b.t * 1.3 + c.i * 2, high = b.shell === 'ferry' ? smooth(1.4, 3.6, b.rim) : 0, my = b.shell === 'ferry' ? Y + b.rim - .6 - 1.5 * high : Y + (b.shell === 'light' ? 3.6 : 1.7), out = b.shell === 'ferry' ? 3.6 + 2.2 * high : b.shell === 'light' ? 6 : 3.2;
    const to = c.to || [q.x + c.side * out + Math.sin(w) * .4, Math.max(Y + .7, my + Math.sin(w * 1.3) * .35 + (b.shell === 'light' ? 1.4 : 0)), b.shell === 'light' ? -2 : -1]; const k = 1 - Math.exp(-c.hz * dt); c.x += (to[0] - c.x) * k; c.y += (to[1] - c.y) * k; c.z += (to[2] - c.z) * k; if (!c.to) c.grip = .45 + .3 * Math.sin(w * .7);
  }
  // The soft part.
  s.jolt = Math.max(0, s.jolt - dt * 4); s.k = damp(s.k, s.kind ? 1 : 0, 9, dt); const J = b.tail.J; let at = null;
  if (s.kind === 'belly') { at = rot(b, 0, -1.3); s.r = 1.6; } else if (s.kind === 'tail') { at = rot(b, s.dir * 8.2, -1); s.r = 1.7; } else if (s.kind === 'hatch') { at = rot(b, 0, HULL.roof + .75); s.r = 1.35; }
  else if (s.kind === 'elbow') { at = bulge(J[2], J[1], .4); s.r = 1.55; } else if (s.kind === 'root') { at = bulge(J[0], J[1], .3); s.r = 1.55; } else if (s.kind === 'lamp') { at = [b.lampX, b.lampY]; s.r = 1.55; }
  else if (s.kind === 'rump') { const c = Math.cos(q.roll); at = [q.x - q.dir * 2.8, q.y + q.hop + (c < 0 ? 1.35 : 1.9)]; s.r = 1.6; }
  if (at) { s.x = at[0]; s.y = at[1]; } const e = b.flesh; e.x = s.x; e.y = s.y - 1.5; e.ghost = !s.kind;
  b.front.x = q.x + q.dir * .9; b.front.y = q.y + q.hop + .2; b.front.ghost = !(b.phase === 'bare' && !q.gone && q.z > -4 && !b.shell); b.armor.ghost = !b.shell || b.phase === 'die' || b.phase === 'dark'; b.armor.hidden = !!s.kind;   // while there's a wound, whatever finds its own way goes for that, not for the middle of the house
  b.armor.x = b.x; b.armor.y = b.shell === 'ferry' ? Y + b.rim : cy;
}
// A point on the roof of a car, k of the way along.
const bulge = (A, B, k) => { let x = B[0] - A[0], y = B[1] - A[1]; const l = hypot(x, y) || 1, s = x >= 0 ? 1 : -1, n = CAR.tall * .5 * s; return [A[0] + x * k - y / l * n, A[1] + y * k + x / l * n]; };
function gate(g, to, v, dt) { const o = g.py; g.py += clamp(to - g.py, -v * dt, v * dt); g.dy = g.py - o; }
// Two bones of streetcar. The elbow is always up.
function train2(run, b, cy, dt) {
  const t = b.tail, L = CAR.len, J = t.J; t.turn = damp(t.turn, t.side, 4, dt); if (t.n === 1) b.one = damp(b.one || 0, 1, 3, dt); J[0][0] = b.x - t.turn * lerp(3.4, -.9, b.one || 0); J[0][1] = cy + CAR.tall + .9;
  if (t.mode === 'rest' || t.mode === 'aim') { const w = b.t * 1.2, to = t.to || (t.n > 1 ? [b.x + t.turn * 5 + Math.sin(w) * .8, b.Y + 13 + Math.sin(w * 1.4) * .5] : [b.x + t.turn * 1.5 + Math.sin(w) * .7, b.Y + 13.6]), k = 1 - Math.exp(-t.hz * dt); t.tip[0] += (to[0] - t.tip[0]) * k; t.tip[1] += (to[1] - t.tip[1]) * k; }
  else if (t.limp) { t.tip[0] = damp(t.tip[0], t.to ? t.to[0] : t.tip[0], 5, dt); t.tip[1] = damp(t.tip[1], b.Y + 1.2, 6, dt); }
  let dx = t.tip[0] - J[0][0], dy = t.tip[1] - J[0][1], d = hypot(dx, dy) || .01; const max = L * t.n - .05; if (d > max) { dx *= max / d; dy *= max / d; d = max; if (t.mode === 'rest' || t.mode === 'aim') { t.tip[0] = J[0][0] + dx; t.tip[1] = J[0][1] + dy; } }
  if (t.n > 1) { const h = Math.sqrt(Math.max(0, L * L - d * d / 4)), nx = -dy / d, ny = dx / d, s = ny >= 0 ? 1 : -1; J[1][0] = J[0][0] + dx / 2 + nx * h * s; J[1][1] = J[0][1] + dy / 2 + ny * h * s; J[2][0] = J[0][0] + dx; J[2][1] = J[0][1] + dy; }
  else { J[1][0] = J[0][0] + dx / d * L; J[1][1] = J[0][1] + dy / d * L; J[2][0] = J[1][0]; J[2][1] = J[1][1]; }
  for (let i = 0; i < 2; i++) {
    const A = J[i], B = J[i + 1], on = t.mode === 'stuck' && i < t.n; let x = B[0] - A[0], y = B[1] - A[1]; const l = hypot(x, y) || 1, s = x >= 0 ? 1 : -1, nx = -y / l * s * CAR.tall * .5, ny = x / l * s * CAR.tall * .5;
    lay(run, b.ramps[i], on && Math.abs(y / (x || .01)) < 6, [A[0] + nx, Math.max(b.Y + .02, A[1] + ny)], [B[0] + nx, Math.max(b.Y + .02, B[1] + ny)]);
  }
}

// ---- touching things ------------------------------------------------------

function contact(run, b, dt) {
  const p = run.p, Y = b.Y, X = b.X, q = b.body, up = p.st !== 'recover' && p.st !== 'down'; b.onT = aboard(b, p) ? b.onT + dt : 0;
  // The spray runs along the joints of the road.
  if (b.waves.length) { for (const w of b.waves) { if (w.wait > 0) { w.wait -= dt; continue; } const was = slabAt(b, w.x); w.x += w.dir * WAVE * dt; const s = slabAt(b, w.x); if (s && s !== was) s.v += 3.4; if (up && Math.abs(p.x - w.x) < .8 && p.y < Y + 1.05 && !w.hit) { w.hit = true; if (swat(run, b, w.x - w.dir, Y)) { p.vy = 15; p.vx = w.dir * 7; } } w.gone = w.x < X(7) || w.x > X(53); } if (b.waves.some(w => w.gone)) b.waves = b.waves.filter(w => !w.gone); }
  if (!up) return;
  // Gates.
  if (b.wantGate && !b.gateDown) { b.late = (b.late || 0) + dt; if (p.x > b.gates.left.x1 + .8) b.gateDown = true; else if (b.late > 1.4 && up) { p.from = { x: p.x, y: p.y }; p.safe = { x: X(9.4), y: Math.max(Y, p.y) }; p.st = 'recover'; p.stT = 0; p.vx = p.vy = 0; p.on = null; run.emit('reel', { x: p.x, y: p.y }); b.late = 0; } }
  if (b.gates.left.shut || b.gateDown && p.x > b.gates.left.x1) p.x = Math.max(p.x, b.gates.left.x1 + p.hw); if (b.gates.right.py < 3) p.x = Math.min(p.x, b.gates.right.x0 - p.hw);
  // A hull that isn't level isn't a wall. Out the short way, or up onto it.
  if (b.shell === 'ferry' && Math.abs(b.tilt) >= .06 && !aboard(b, p)) { const c = Math.cos(b.tilt), s = Math.sin(b.tilt), dx = p.x - b.x, dy = p.y + .85 - (Y + b.rim + HULL.piv), lx = dx * c + dy * s, ly = -dx * s + dy * c + HULL.piv; if (Math.abs(lx) < 11.4 && ly > .2 && ly < 3.4) { if (ly > 2.2 && p.vy <= 0) { p.y = deckAt(b, p.x) + .02; p.vy = 0; } else if (p.y < Y + 3) p.x += Math.sign(lx) * 15 * dt; } }
  if (b.shell === 'ferry' && b.hull.live && b.rim < (b.rimWas ?? 9) - 1e-4) squash(run, b); b.rimWas = b.rim;
  // Bare, it doesn't hurt, but it's as wide as it looks: it shoulders you aside, and never into the acid.
  if (!b.shell && !q.gone && q.z > -3 && q.roll < .5 && b.phase === 'bare' && p.y < q.y + q.hop + 2.6 && p.y + 1.7 > q.y + q.hop) {
    const c = q.x + q.dir * .5, W = 2.7; if (Math.abs(p.x - c) < W) {
      let s = Math.sign(p.x - c) || q.dir; if (Math.abs(isle(b, c + s * (W + 1.2), .4).x - c - s * (W + 1.2)) > .1) s = -s;
      if (p.on && !(b.bumpT > b.t)) { b.bumpT = b.t + .45; p.vy = b.moving ? 11 : 8; p.on = null; p.st = 'air'; p.stT = 0; p.cutable = false; run.emit('tenBump', { x: p.x, y: p.y + .8, dir: s }); }
      p.vx = s * Math.max(9, Math.abs(p.vx) * .6); p.x += s * 5 * dt;
    }
  }
  if (b.focus && b.phase !== 'die' && b.phase !== 'wake') { const far = b.soft.kind === 'tail'; b.focus.x = lerp(far ? b.soft.x : b.shell ? b.x : q.x, p.x, .5); if (b.shell === 'ferry') b.view = far ? 10 : 8; b.focus.y = Y + (b.shell === 'light' ? 6.4 : b.shell === 'tram' ? 6 : 4.8); b.focus.k = far ? .8 : .5; b.focus.ky = b.shell ? .75 : .45; if (!b.shell && b.phase === 'bare') b.view = clamp(4 + (Math.abs(q.x - p.x) - 14) * .42, 4, 13); }
  // The acid throws you up. Toward the nearest dry place: one mistake, one plate.
  if (p.vy > 23 && p.y < Y - 1.2 && p.st === 'air') { b.toss = isle(b, p.x, 1.4).x; b.tossT = .9; }
  if (b.tossT > 0) { b.tossT -= dt; const d = b.toss - p.x; if (p.on || p.st !== 'air' || Math.abs(d) < .3) b.tossT = 0; else p.vx = clamp(d * 4, -10, 10); }
  // Whatever happens, the line sets you down on dry road.
  p.safe = isle(b, clamp(p.x, X(8), X(52))); if (b.slabs[5].y < -1) p.safe = { x: X(3), y: Y };
  // It's over: a missed step costs nothing, not even time.
  if (b.phase === 'die' && p.y < Y - 2.8) { p.from = { x: p.x, y: p.y }; p.st = 'recover'; p.stT = 0; p.vx = p.vy = 0; p.on = null; run.emit('reel', { x: p.x, y: p.y }); }
  perched(run, b, dt); tend(run, b);
}
// Up on the wagon it lost, no stab gets at you. So it takes hold of the thing, shakes it
// for a second, and tips you off: onto the road, and it costs nothing. Next time sooner.
const GRIP = .95;
function perched(run, b, dt) {
  const p = run.p, c = b.phase === 'tram' && b.covers.find(c => c.live && p.x > c.x0 - .4 && p.x < c.x1 + .4 && p.y > c.y - .4 && p.y < c.y + 10 && p.on !== b.back);   // the car that stabs through it makes no difference
  const patience = Math.max(1.3, 2.5 - .6 * (b.shrugs || 0)), gone = !c || b.tossT > 0;
  // Hopped off in time? It lets go, and the next warning is a whole one again.
  for (const q of b.covers) if (q.shrug && (gone || q !== c)) { q.shrug = q.jig = 0; free(q); b.perch = Math.min(b.perch, patience); }
  if (gone) { b.perch = Math.max(0, (b.perch || 0) - dt * 1.5); return; }
  b.perch = (b.perch || 0) + dt; const k = (b.perch - patience) / GRIP; if (k <= 0) return;
  if (!c.shrug) { run.emit('tenBuck', { x: c.c, y: c.y, wagon: true }); const s = Math.sign(c.c - b.x) || 1, w = b.claws[s > 0 ? 1 : 0]; c.edge = c.c + s * (c.x1 - c.x0) * .42; if (w.mode === 'rest') { c.paw = w; w.mode = 'aim'; w.holds = true; } }
  c.shrug = Math.min(1, k); c.jig = (.03 + .09 * c.shrug) * Math.sin(b.t * 44); run.shake(c.c, c.y, .006 * c.shrug);
  if (c.paw?.holds) { c.paw.to = [c.edge, c.y + .35 + .6 * c.shrug + c.jig, .7]; c.paw.hz = 13; c.paw.grip = smooth(.1, .5, c.shrug); }
  if (k < 1) return;
  const [L, R] = [c.x0 - 1.2, c.x1 + 1.2].map(x => isle(b, x, .5).x); b.toss = p.x - L < R - p.x ? L : R; b.tossT = .9; b.perch = 0; b.shrugs = (b.shrugs || 0) + 1; c.shrug = c.jig = 0; c.v = 7; free(c);
  p.on = null; p.st = 'air'; p.stT = 0; p.vy = 20; p.vx = Math.sign(b.toss - p.x) * 10; p.cutable = false; p.hurtT = Math.max(p.hurtT, .12); run.emit('tenHeave', { x: p.x, y: p.y, wagon: true }); run.shake(p.x, p.y, .4);
}
const free = c => { const w = c.paw; if (w?.holds) { w.holds = false; w.mode = 'rest'; w.to = null; } c.paw = null; };
// Under the hull when it comes down.
function squash(run, b) {
  const p = run.p, d = p.x - b.x; if (aboard(b, p) || p.st === 'recover' || p.st === 'down' || Math.abs(d) > HULL.half + .1 || p.y + p.h < b.Y + b.rim - .4 || p.y > b.Y + b.rim + 1.6) return;
  if (b.falling) { run.hurt(1, b.x, b.Y + 3, 'tenant'); if (p.st === 'down') return; b.hitT = b.t; }
  const L = b.x - HULL.half - 2.4, R = b.x + HULL.half + 2.4, okL = L > b.X(7.4), okR = R < b.X(52.6), x = okR && (d >= 0 || !okL) ? R : L; p.from = { x: p.x, y: p.y }; p.safe = { x: clamp(x, b.X(7.6), b.X(52.4)), y: b.Y }; p.st = 'recover'; p.stT = 0; p.vx = p.vy = 0; p.on = null; p.hurtT = 0; p.grace = 1.2; run.emit('reel', { x: p.x, y: p.y });
}
// A hit throws you toward open road.
function swat(run, b, x, y) {
  const p = run.p; if (!run.hurt(1, x, y, 'tenant') || p.st === 'down') return false; b.hitT = b.t;
  if (b.X(52) - p.x < 7) { p.vx = -14; p.vy = 14; } else if (p.x - b.X(8) < 7) { p.vx = 14; p.vy = 14; } return true;
}
function harm(run, b, n) {
  if (run.over || b.phase === 'die' || b.phase === 'wake' || b.phase === 'dark') return;
  const late = 1 + clamp((b.t - b.since - 18) / 18, 0, 2); if (run.p.hp <= 2) n *= 1.15; n *= late;
  if (b.phase === 'bare') { n = Math.min(n, b.purse); b.purse -= n; }
  // The bar flashes for a step you can see, not for a trickle. So small hits are saved up into steps.
  b.due = (b.due || 0) + n; if (b.due < STEP && b.hp - b.due > b.floor) return;
  b.hp = Math.max(b.floor, b.hp - b.due); b.due = 0; if (b.phase === 'light' && b.hp <= .01) b.hp = 0; locks(b);
}
// Down to your last plates? Once an act, something useful floats up.
function tend(run, b) {
  const p = run.p; if (b.hp < (b.hpWas ?? 1e9)) { b.hpWas = b.hp; b.dry = b.t; }
  if (run.cells.length < 2 && b.t - (b.dry || 0) > 9 && p.on && ['ferry', 'tram', 'light'].includes(b.phase)) { b.dry = b.t; dropCell(run, isle(b, p.x + (p.x > b.X(30) ? -4 : 4)).x, b.Y + 1.4, '?', { vy: 9 }); }
  if (p.hp > 2 || b.care[b.phase] || !p.on || !['ferry', 'tram', 'light'].includes(b.phase) || b.t - b.hitT < .5) return; b.care[b.phase] = true;
  const x = isle(b, p.x + (p.x > b.X(30) ? -6 : 6)).x, c = dropCell(run, x, b.Y + 1.4, 'R', { cap: true }); c.heal = 1;
}
const steps = (x0, y0, x1, y1) => Math.max(1, Math.ceil(hypot(x1 - x0, y1 - y0) / .7));
function disc(cx, cy, R, x0, y0, x1, y1, r) { const n = steps(x0, y0, x1, y1); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n); if (hypot(x - cx, y - cy) < R + r) return { x, y }; } return null; }
// The ring. What rolls along the road or burns on it gets the belly hanging over it too.
function wound(b, x0, y0, x1, y1, r) {
  const s = b.soft, low = s.kind === 'belly' && x0 === x1 && y0 === y1 && y0 < s.y; return disc(s.x, low ? Math.max(b.Y + .5, Math.min(s.y, y0)) : s.y, s.r, x0, y0, x1, y1, r);
}
// Its house, as far as bullets are concerned: a tilted box, a car, two more. With its nose
// in the wall there's a way through between the legs. And whatever is on course for the ring gets
// there, from any side, straight below too: the ring is drawn in front of the house, so it is.
function shellHit(b, x0, y0, x1, y1, r) {
  const n = steps(x0, y0, x1, y1), J = b.tail.J, s = b.soft;
  if (s.kind) { const vx = x1 - x0, vy = y1 - y0, l = hypot(vx, vy), dx = s.x - x0, dy = s.y - y0; if (l > 1e-4) { const on = (dx * vx + dy * vy) / l, off = Math.abs(dx * vy - dy * vx) / l; if (on > 0 && off < Math.max(s.r + .5, on * (s.kind === 'tail' ? 2.4 : s.kind === 'belly' ? .3 : .12))) return null; } }
  for (let i = 0; i <= n; i++) {
    const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n); if (s.kind && hypot(x - s.x, y - s.y) < s.r + .5) continue;
    if (b.shell === 'ferry') { const c = Math.cos(b.tilt), q = Math.sin(b.tilt), dx = x - b.x, dy = y - (b.Y + b.rim + HULL.piv), lx = dx * c + dy * q, ly = -dx * q + dy * c + HULL.piv; if (ly > -r && (Math.abs(lx) < HULL.half && ly < HULL.deck - .3 || s.kind !== 'hatch' && Math.abs(lx) < HULL.cab - .5 && ly < HULL.roof - .3)) return { x, y }; }
    else if (b.shell === 'tram') { if (hypot(x - b.x - b.tail.turn * 4.6, y - b.carY - .6) < 1.3) return { x, y }; if (s.kind) continue; if (Math.abs(x - b.x) < 4.2 && y > b.carY && y < b.carY + CAR.tall) return { x, y }; for (let k = 0; k < b.tail.n; k++) if (seg(x, y, J[k], J[k + 1]) < CAR.tall * .42) return { x, y }; }
    else if (b.shell === 'light') { const A = [b.x, b.Y + TOWER.foot], B = [lerp(A[0], b.lampX, .82), lerp(A[1], b.lampY, .82)]; if (hypot(x - b.x, y - b.Y - 2.2) < 2.1 || seg(x, y, A, B) < 1.5 || !s.kind && hypot(x - b.lampX, y - b.lampY) < 1.5) return { x, y }; }
  }
  return null;
}
const seg = (x, y, A, B) => { const dx = B[0] - A[0], dy = B[1] - A[1], k = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return hypot(x - A[0] - dx * k, y - A[1] - dy * k); };
