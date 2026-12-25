import { Level } from './kit.js';
import { handsArena } from './arenas/hands.js';
import { fill } from './chills.foes.js';
import { settle } from '../sim/foes/settle.js';
import { stepChill, chillDanger } from '../sim/chill.js';
import { stepWind, carry } from '../sim/wind.js';
import { clamp } from '../core/math.js';

// CHILLS. The shoulder and the arm, before dawn, above the weather. First the fever,
// now it's cold, and every ten seconds it shivers (sim/chill.js). Snow is floor.
// Clear ice is floor until it shivers. A warm vent never moves. And whatever comes
// down off the overhangs is the way up.
//   forearm   you land on it, and the ground goes up and down with every step
//   armpit    the first shiver, icicles, the first one that stands
//   hollow    frost and vents: two hops, then somewhere warm
//   elbow     walls of ice, the shaft behind them
//   upper arm the big swing, with frost for joints
//   overhang  three pillars
//   crevasse  what falls crosswise is a bridge
//   the sheet it lets go with you on it
//   the dome  the top of the shoulder, and then the hands
const GAIT = 8.5, LOW = .45;                    // the arm is at its lowest when the foot comes down
const SOON = 3.4;   // aboard the sheet: seconds until it goes, warning included
const BLOWS = 4, GUST = 2.4, OPEN = [0, 4, 8];   // when the gust starts after a shiver, how long it lasts, and the faces out in it
const swing = t => -Math.cos((t / GAIT - LOW) * Math.PI * 2);

export function chills() {
  const L = new Level('chills', { rim: [.72, .95, 1.2], title: 'CHILLS', theme: 'ice', bore: true, gait: GAIT, start: { x: 5, y: 5.4 }, chill: { wait: -4.6, hold: true }, ice: [], arms: [], air: [], views: [], view: 18 });
  // The same face, everything in it d metres higher: a place keeps its own heights.
  const lift = (f, d) => { const g = Object.create(f); g.up = d; for (const k of ['ledge', 'block', 'rungs', 'bar', 'point', 'item', 'prop', 'wave', 'say']) g[k] = (...a) => { const box = b => [b[0], b[1] + d, b[2], b[3] + d]; if (k === 'ledge') f.ledge(a[0], a[1], a[2] + d, (a[3] ?? a[2]) + d, a[4]); else if (k === 'block' || k === 'rungs') f[k](a[0], a[1] + d, a[2], a[3] + d, a[4]); else if (k === 'bar') f.bar(a[0], a[1], a[2] + d, a[3]); else if (k === 'point') f.point(a[0], a[1] + d); else if (k === 'item') f.item(a[0], a[1] + d, a[2], a[3]); else if (k === 'prop') f.prop(a[0], a[1], a[2] + d, a[3]); else if (k === 'say') f.say(box(a[0]), a[1], a[2]); else f.wave(box(a[0]), a[1].map(([n, x, y, o]) => [n, x, y + d, o]), a[2]); return g; }; return g; };
  const snow = (f, x0, x1, y0, y1 = y0) => { const n = Math.max(1, Math.round((x1 - x0) / 10)), at = (a, b, k) => a + (b - a) * k / n; for (let i = 0; i < n; i++) f.ledge(at(x0, x1, i), at(x0, x1, i + 1), at(y0, y1, i), at(y0, y1, i + 1), { look: 'snow' }); };   // in short pieces: bots lose heart on a long one
  const warm = (f, x0, x1, y) => f.ledge(x0, x1, y, y, { look: 'warm', warm: 1 });
  const frost = (f, ...a) => { for (const [x0, x1, y] of a) f.ledge(x0, x1, y, y, { look: 'frost', frost: 1, loose: 99 }); };
  const rock = (f, x0, y0, x1, y1) => f.block(x0, y0, x1, y1, { slick: true });
  const spikes = (f, y, l, ...xs) => xs.forEach((x, i) => L.ice.push({ k: 'spike', x: f.X(x), y: y + (f.up || 0), l: l * (1 + .3 * Math.sin(x * 7)) }));
  const pillar = (f, x, w, y, h, root) => { const id = L.ice.length; f.block(x - w / 2, y, x + w / 2, y + h, { look: 'pillar', pillar: id, loose: 99 }); L.ice.push({ k: 'pillar', id, x: f.X(x), y: root + (f.up || 0) }); };
  const bridge = (f, x0, x1, y, root) => { const id = L.ice.length; f.ledge(x0, x1, y, y, { look: 'none', pillar: id, loose: 99 }); L.ice.push({ k: 'pillar', flat: 1, id, x: f.X((x0 + x1) / 2), y: root + (f.up || 0), w: 2.4, h: 11.5 }); };
  const curtain = (f, x0, y0, x1, y1, hp = 70) => f.block(x0, y0, x1, y1, { look: 'iceWall', ice: 1, hp, whole: hp, slick: true });
  const view = (f, x0, y0, x1, y1, v) => L.views.push({ box: [f.X(x0), y0 + (f.up || 0), f.X(x1), y1 + (f.up || 0)], v });
  let f;

  // 0. The forearm. You're on it before you know what it is, and it swings. Where its
  // plates have gone the bone underneath runs up to the next one: just keep running, and
  // nobody falls off the first ten seconds.
  f = L.face(80, 60);
  arm(L, f, 74, .085, [[-.6, -2.4], [13, 0], [22, 2], [31, 4], [36.6, 5.4]], [[36.6, 5.4], [38.2, 4.5], [41.6, 6.5]], [[41.6, 6.5], [50, 8.6], [57, 10.3]], [[57, 10.3], [58.6, 9.4], [62, 11.5]], [[62, 11.5], [69, 13], [74, 14]], [[27, 7.4], [33, 8.6]], [[46, 12], [52, 13.4]]);
  snow(f, 74.1, 81, 14); f.point(78, 14); view(f, -8, -30, 76, 60, 22); f.say([42, -20, 74, 40], 'chills_2');

  // 1. The armpit. Out of the wind. Let it shiver once with nobody about.
  f = lift(L.face(58, 60), 14);
  snow(f, -1, 13, 0); snow(f, 13, 19, 0, 1.6); snow(f, 19, 35, 1.6); snow(f, 35, 37, 1.6, .5); snow(f, 37, 39, .5, 1.6); snow(f, 39, 59, 1.6);
  spikes(f, 10.5, 1.5, 22, 23.6, 25.4, 27, 28.8, 30.4);
  f.item(9, 2.6, 'A');
  pillar(f, 45.5, 2.4, 1.6, 8, 21); rock(f, 50, 1.6, 59, 14); snow(f, 50, 59, 14);

  // 2. The hollow. Ice between two walls, a vent every second hop.
  f = lift(L.face(56, 60), 14);
  snow(f, -1, 48.2, 14); rock(f, 48, 14, 57, 40); snow(f, 48, 57, 40);
  warm(f, 38, 44, 17.2); frost(f, [30, 35, 20.2], [22, 28.8, 23.4]); warm(f, 12, 19, 26.4); frost(f, [4.4, 9.4, 29.4], [12, 17, 32.6]);
  warm(f, 20, 26, 35.4); frost(f, [28.6, 33.4, 37.6], [36, 41, 39]); snow(f, 41.1, 43, 39, 40); snow(f, 43, 48, 40);
  spikes(f, 28.4, 1.3, 31.4, 33.4); f.point(4, 14).point(16, 26.4).item(23, 38, 'S');

  // 3. The elbow. Frozen shut. Shoot through, or bring fire.
  f = lift(L.face(54, 60), 4);
  snow(f, -1, 34, 50); f.point(4, 50).item(8, 52.6, 'B');   // fire, right in front of a wall of ice
  rock(f, 11, 55, 30, 60); curtain(f, 13, 50, 14.8, 55); curtain(f, 26, 50, 27.8, 55, 90);
  snow(f, 34, 46, 50); rock(f, 46, 50, 55, 78); snow(f, 46, 55, 78);
  pillar(f, 41, 2.4, 50, 8, 72); snow(f, 28, 36.6, 61.6); warm(f, 19, 25, 64.6); frost(f, [11, 16, 67.6], [3.6, 8.6, 70.6]);
  warm(f, 10.6, 16, 73.6); frost(f, [19, 24, 75.4], [27, 32, 77]); warm(f, 35, 46.1, 78); f.point(22, 64.6).item(13.3, 76.2, null, { heal: 1 });

  // 4. The upper arm. The big one. What you see is what carries: where the armor is
  // whole there's something to stand on, and where only ice hangs the arm is torn open
  // and you see the sky through it.
  f = lift(L.face(86, 60), 4);
  snow(f, -1, 8, 78); f.point(4, 78);
  arm(L, f, 78, .11, [[9.6, 72.7], [13.4, 74], [23, 77.4]], [[28, 79, 1], [33.4, 81, 1]], [[33.4, 81], [42, 84]], [[47.4, 86, 1], [52.6, 87.8, 1]], [[52.6, 87.8], [62, 91]], [[62, 91], [63.6, 90.1], [67, 92.8]], [[67, 92.8], [78, 96]], [[36, 85.8], [41, 87.6]], [[55, 92.6], [60, 94.4]]);
  L.arms.at(-1).holes = [[23.1, 33.3], [42.1, 52.5]].map(h => h.map(x => f.X(x)));
  f.item(83.4, 98.6, 'A');
  snow(f, 78.05, 87, 96); view(f, 2, 50, 80, 120, 23);

  // 5. The overhang. What hangs there comes down in order.
  f = lift(L.face(56, 60), 4);
  snow(f, -1, 18.4, 96); f.point(4, 96); pillar(f, 14.6, 2.4, 96, 7.8, 118);
  snow(f, 20, 45, 107.6); spikes(f, 117, 1.6, 27, 29, 31, 33); pillar(f, 41, 2.4, 107.6, 7.8, 130);
  snow(f, 17.6, 38.8, 119.4); f.point(24, 119.4).item(34, 110.2, 'R').item(51.5, 136, null, { heal: 1 }); pillar(f, 25.6, 2.4, 119.4, 7.4, 142); frost(f, [31, 36, 129.4], [39, 44, 131.6]); warm(f, 46, 57, 133.4);
  rock(f, 47, 96, 57, 133.4); view(f, 44, 128, 57, 152, 25);

  // 6. The crevasse. Too wide for any leap. One good shiver is enough for both bridges.
  f = lift(L.face(64, 60), 4);
  snow(f, -1, 14, 133.4); f.point(5, 133.4); rock(f, 2, 108, 14, 133.2); bridge(f, 14, 32, 133.4, 149); snow(f, 32, 47, 133.4); rock(f, 32, 108, 46, 133.2); rock(f, 47, 133.2, 65, 159.55);
  warm(f, 40.6, 46.4, 136.6); frost(f, [33.4, 38, 139.8]); warm(f, 40.6, 46.4, 143); frost(f, [33.4, 38, 146.2]); snow(f, 40.6, 46.4, 149); snow(f, 32, 38, 149.4);
  bridge(f, 14, 32, 149.4, 167); snow(f, 4, 14, 149.4); f.point(9, 149.4).item(43.5, 145.6, 'S'); warm(f, 5, 10.4, 152.6); frost(f, [9, 14, 155.4]); warm(f, 15.6, 20.4, 157.2); frost(f, [24.8, 29.6, 158.6]); snow(f, 32.6, 47, 160); f.point(35, 160);
  view(f, -1, 128, 33, 146, 25); view(f, 1, 147.5, 44, 171, 24);
  // Out of the weather: one warm vent under a roof, and room for two.
  warm(f, 47, 60, 160); snow(f, 60, 65, 160); rock(f, 45, 172, 62, 177); snow(f, 48.5, 53, 163.9); snow(f, 55.4, 59.6, 163.9); snow(f, 51.4, 56.8, 167.4);
  L.vent = { x: f.X(53.5), y: 164, x0: f.X(47), x1: f.X(60) }; L.shelter = { x0: f.X(46), x1: f.X(61), y0: 163, y1: 176 }; f.prop('vent', 53.5, 160);

  // 7. The sheet. Stand on it, and soon enough it goes: down the old rail, off the end
  // of it where it's broken, down on the next piece, and into a stump on the deck.
  // Whoever places things there: L.sheet.deck is where that deck begins, L.sheet.drop
  // how far down it is.
  const Y = 164, DROP = 27, DECK = 138, LEAP = [71, 91];
  f = L.face(166, 0);
  snow(f, -1, 10.95, Y); f.point(4, Y);
  const air = Array.from({ length: 10 }, (_, i) => { const d = (i + .5) * 2; return [LEAP[0] + d, -12 + .2 * d - .0215 * d * d]; });
  const way = [...curve([[17.5, 0], [26, -1.8], [38, -6], [50, -10.4], [60, -12.8], [66, -13], [71, -12]]), ...air, ...curve([[91, -16.6], [97, -19.4], [106, -21.8], [118, -24.2], [130, -26.1], [138, -26.6], [146, -26.6]])];
  L.sheet = { x0: f.X(11), w: 13, y: Y, deck: DECK, drop: DROP, leap: LEAP.map(x => f.X(x)), pts: way.map(([x, y]) => [f.X(x), Y + y]) };
  const ride = () => ({ look: 'none', sheet: 1, mv: { x: 134, y: 0, period: Infinity, phase: .5 } });   // moved by slide(); x: how far it ever gets, or the engine loses sight of it
  f.ledge(11, 24, Y, Y, ride()).block(11, Y, 11.5, Y + 1.1, { ...ride(), slick: true }).block(23.5, Y, 24, Y + 1.1, { ...ride(), slick: true });   // a ridge at each end: you can jump it, not run off it
  snow(f, DECK, 167, Y - DROP); rock(f, 153.4, Y - DROP, 155.2, Y - DROP + 1.4); f.item(163, Y - DROP + 2.6, null, { heal: 1 }); view(f, 8, Y - DROP - 16, DECK + 14, Y + 16, 25);

  // 8. The dome. The top of the shoulder. Nothing over you but sky.
  const Z = Y - DROP;
  f = L.face(64, 0);
  snow(f, -1, 14, Z); f.point(6, Z); snow(f, 14, 26, Z, Z + 3.4); warm(f, 26, 32, Z + 3.4); frost(f, [34.6, 39.6, Z + 5.4]); snow(f, 42, 50, Z + 7.4, Z + 9.4); snow(f, 50, 65, Z + 9.4, Z + 10); f.item(52.5, Z + 12.2, 'A').item(57.5, Z + 12.4, 'B');   // a pair before the hands
  view(f, -8, Z - 16, 66, Z + 34, 21); L.dome = f.X(15);

  // 9. The hug (arenas/hands.js). It ends in the mouth.
  const map = handsArena(L, Z + 10, { deck: 'snow', ledge: 'snow', gate: 'armor', wall: 'armor' }); L.exit = { x: map.cx, y: Z + 10 };

  // Who lives here is in chills.foes.js. Nobody on the opening arm: the first ten seconds
  // belong to the titan alone.
  fill(L);
  // On the sheet you're alone with the sky, and nobody waits where it comes sliding in.
  { const x7 = L.sheet.x0 - 11, visit = L.ambient?.spawn; L.waves = L.waves.filter(w => w.boss || w.do || !(w.box[0] > x7 + 20 && w.box[0] < x7 + DECK - 25)); if (L.adrift) L.adrift = L.adrift.filter(q => !(q[1] > x7 + 20 && q[1] < x7 + DECK)); if (visit) L.ambient.spawn = run => { if (run.p.x < x7 || run.p.x > x7 + DECK + 18) visit(run); }; }

  // Out in the open the gust carries you a little (see gust()).
  for (const i of OPEN) { const x0 = L.faces.slice(0, i).reduce((a, q) => a + q.w, 0); L.air.push({ x0, x1: x0 + L.faces[i].w, y0: -1e3, y1: 1e3, v: [4.5, 0], k: 0 }); }

  // --- Machinery ---
  const now = { level: L, T: null, p: null, titan: { wind: 0 }, gusts: null, ride: null };
  // The first shiver waits until you're nearly at the first pillar's place, so that it
  // always comes down in front of you.
  // Nothing is too high once there are heads to bounce on, so the hug has a lid, until it lifts you itself.
  const lid = run => { const p = run.p, b = run.boss; if (b?.k === 'hands' && !['calm', 'cup', 'gone'].includes(b.phase) && p.st !== 'recover' && p.y > map.y + 29) { p.y = map.y + 29; p.vy = Math.min(p.vy, 0); } };
  const pit = L.faces[0].w + 30; L.step = (run, input, dt) => { lid(run); const c = run.chill, x = run.p.x; if (c && c.first === undefined && x > pit) { c.first = c.hold = false; if (x < pit + 8) c.t = c.period - 1.9; }
    if (x > L.dome && x < L.dome + 35 && !run.flags.asked) { run.flags.asked = true; run.emit('say', { id: 'chills_3' }); }   // once: the truce at the vent may have asked already
    settle(run); passed(run); tilt(run); anchor(run); slide(run, dt); stepChill(run, dt); if (run.chill.tell > 0 && !run.chill.n && !run.cold && run.checkpoint.i < 1) { run.cold = true; run.emit('say', { id: 'chills_1' }); } gust(run, L); stepWind(run, dt); L.view = zone(L, run.p) * (1 - .3 * (run.hush || 0)); now.ride = run.ride; now.t = run.time; now.sheet = run.sheet; };
  L.tick = run => melt(run);
  // For whoever plans ahead: where the sheet will be, and the ride it gives you.
  L.push = (run, dt, time) => {
    const s = now.sheet; if (s?.st === 'slide') { const u = glide(L.sheet, Math.min(L.sheet.pts.at(-1)[0], s.x + s.v * (time - now.t))); for (const f of [s.f, ...s.B]) { const x = f.px - f.dx, y = f.py - f.dy; f.dx = u[0] - x; f.dy = u[1] - y; f.px = u[0]; f.py = u[1]; } }
    now.p = run.p; now.T = run.T; carry(now, dt);
  };
  L.danger = chillDanger;
  return L;
}

// A limb that swings on its joint. px: the joint (local x), A: how far it swings each
// way, in radians. Runs of points at rest; a third number means that joint is ice.
function arm(L, f, px, A, ...runs) {
  const up = f.up || 0; runs = runs.map(R => R.map(([x, y, i]) => [x, y + up, i]));
  const a = { x: f.X(px), A, y: runs.flat().reduce((m, q) => Math.max(m, q[1]), 0), x0: f.X(Math.min(...runs.flat().map(q => q[0]))) }; L.arms.push(a);
  for (const R of runs) for (let i = 1; i < R.length; i++) {
    const [ax, ay, ice] = R[i - 1], [bx, by] = R[i], n = Math.max(1, Math.round((bx - ax) / 5));
    for (let k = 0; k < n; k++) {
      const x0 = ax + (bx - ax) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, y0 = ay + (by - ay) * k / n, y1 = ay + (by - ay) * (k + 1) / n, r0 = (px - x0) * A, r1 = (px - x1) * A, r = (r0 + r1) / 2;
      L.floors.push({ x0: f.X(x0), x1: f.X(x1), y0: y0 - r, y1: y1 - r, look: ice ? 'frost' : 'arm', arm: L.arms.length, rest: [y0, y1], amp: [r0, r1, r], mv: { x: 0, y: 2 * r, period: GAIT, phase: -LOW }, ...(ice && { frost: 1, loose: 99 }) });
    }
  }
}
// The engine moves each piece up and down; this gives it its slope.
function tilt(run) {
  const s = swing(run.time); for (const f of run.arm ||= run.T.floors.filter(q => q.arm)) { f.y0 = f.rest[0] - f.amp[2] + (f.amp[0] - f.amp[2]) * s; f.y1 = f.rest[1] - f.amp[2] + (f.amp[1] - f.amp[2]) * s; }
}
// Solid footing on the arm counts: the line brings you back to it, wherever it is by then.
function anchor(run) {
  const p = run.p, o = p.on; if (o && !o.arm && p.safeT > 0) run.held = null;
  else if (o?.arm && !o.frost && p.hurtT <= 0) run.held = { f: o, x: clamp(p.x, o.x0 + .8, o.x1 - .8) };
  if (run.held) { p.safe.x = run.held.x; p.safe.y = run.T.height(run.held.f, run.held.x); }
}

// A sheet of ice as big as a barge. It holds until it shivers with you on it.
function slide(run, dt) {
  const S = run.level.sheet, p = run.p, s = run.sheet ||= { f: run.T.floors.find(q => q.sheet), B: run.T.blocks.filter(q => q.sheet), m: 0, st: 'rest', t: 0, v: 0, x: S.pts[0][0], n: -1, up: 0, aboard: 0 }, f = s.f, P = S.pts, end = P.at(-1)[0];
  s.t += dt; run.ride = null;
  if (s.st === 'rest') { s.x = P[0][0]; s.up = 0; s.held = false;
    // Once you're aboard, the next shiver doesn't keep you waiting.
    const c = run.chill; s.aboard = p.on === f ? s.aboard + dt : 0; if (s.aboard > .3 && c && !c.hold && !(c.shake > 0) && c.t < c.period - SOON) c.t = c.period - SOON;
    if (run.chill?.shake > 0 && run.chill.n !== s.n && p.on === f) { s.n = run.chill.n; s.st = 'slide'; s.t = 0; s.v = 0; run.emit('sheetGo', { x: s.x, y: S.y }); } }
  else if (s.st === 'slide') {
    s.v = Math.min(s.up > 1 ? 21 : 17, s.v + 8 * dt); s.x = Math.min(end, s.x + s.v * dt);
    // Off the end of the rail. It drops away under you, and for a moment you both fly.
    if (!s.up && s.x >= S.leap[0]) { s.up = 1; run.emit('sheetLeap', { x: s.x, y: P.at(-1)[1] }); if (p.on === f) { p.on = null; p.st = 'air'; p.vy = 17; } }
    // Whichever way you jump, you come down on it. There's nowhere else to go.
    if (p.on === f) s.held = true; else if (p.st === 'recover' || p.st === 'down' || p.on && !s.B.includes(p.on)) s.held = false;
    if (s.held) p.x = clamp(p.x, s.x - S.w / 2 + 1.4, s.x + S.w / 2 - 1.4);
    if (s.up === 1 && s.x >= S.leap[1]) { s.up = 2; run.emit('sheetSlam', { x: s.x, y: glide(S, s.x)[1] + S.y }); }
    // And into the stump: it stays there, you don't.
    if (s.x >= end) { s.st = 'gone'; s.t = 0; f.live = false; run.stop = Math.max(run.stop, .11); run.emit('sheetEnd', { x: s.x, y: P.at(-1)[1] }); s.threw = p.on === f || p.st === 'air' && Math.abs(p.x - s.x) < S.w && p.y < P.at(-1)[1] + 6; if (s.threw) { p.on = null; p.st = 'air'; p.vy = 22; p.grace = Math.max(p.grace, 1); } }
  } else if (s.t > 3 && p.x < S.x0) { s.st = 'rest'; f.live = true; s.x = P[0][0]; }
  const at = x => glide(S, x)[1], h = S.w / 2, y = at(s.x) + S.y, tip = s.st === 'slide' ? clamp((at(s.x + 5) - at(s.x - 5)) / 10, -.5, .5) : 0, m = s.m = s.st === 'slide' ? s.m + clamp(tip - s.m, -.55 * dt, .55 * dt) : 0;   // it tips slowly, or you'd fall through the end that comes up
  f.mv.x = s.x - P[0][0]; f.mv.y = y - S.y; f.y0 = S.y - m * h; f.y1 = S.y + m * h;
  for (const b of s.B) { const e = (b.x0 + b.x1) / 2 < S.x0 + h ? f.y0 : f.y1; b.mv.x = f.mv.x; b.mv.y = f.mv.y; b.y0 = e - .3; b.y1 = e + 1.1; b.live = f.live; }
  // The way down is longer than a fall is allowed to be: the line goes down with you.
  if (s.st === 'slide') s.low = run.arenaKill = y - 14; else if (s.low && (p.on && p.on !== f && p.safe.y - 14 < p.y || p.st === 'recover')) { s.low = 0; run.arenaKill = undefined; }
  if (s.st === 'gone' && s.threw && s.t < 1) { if (p.on || p.st !== 'air' && p.st !== 'dash') s.threw = false; else run.ride = { v: 19 * (1 - s.t / 1.2), x0: s.x - 20, x1: s.x + 40, y0: y - 9 }; }
  // Nobody reads during a flight: no hints on the picture from getting on to coming down
  // (ui/teach.js goes by run.hush; this little of it changes nothing else).
  if (s.st === 'slide' || s.st === 'rest' && p.on === f || s.st === 'gone' && s.threw) { s.quiet = true; run.hush = Math.max(run.hush || 0, .001); } else if (s.quiet) { s.quiet = false; run.hush = 0; }
  if (s.st === 'slide') run.ride = { v: s.v, x0: s.x - h - 3, x1: s.x + h + 40, y0: y - 9 };   // leap off the front and you fly
}
// A smooth line through a few points, in short pieces.
function curve(P, step = 1.5) {
  const out = []; for (let i = 0; i < P.length - 1; i++) {
    const [ax, ay] = P[i], [bx, by] = P[i + 1], w = bx - ax, m = j => { const q = P[Math.max(0, j - 1)], z = P[Math.min(P.length - 1, j + 1)]; return (z[1] - q[1]) / (z[0] - q[0]); }, m0 = m(i), m1 = m(i + 1), n = Math.ceil(w / step);
    for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([ax + w * t, (2 * t3 - 3 * t2 + 1) * ay + (t3 - 2 * t2 + t) * w * m0 + (3 * t2 - 2 * t3) * by + (t3 - t2) * w * m1]); }
  } return out;
}
// How far the sheet has come, across and down, when its middle is at x.
function glide(S, x) {
  const P = S.pts; let i = 1; while (i < P.length - 1 && P[i][0] < x) i++;
  const [ax, ay] = P[i - 1], [bx, by] = P[i], k = clamp((x - ax) / (bx - ax), 0, 1); return [x - P[0][0], ay + (by - ay) * k - S.y];
}
// The wind keeps the shiver's clock, so there's one beat to learn: it shivers, it's
// calm, it blows, it's calm, it's about to shiver. run.gust: v how hard it blows and
// which way (-1..1 along x), soon the seconds until it does. Kites fly by it.
function gust(run, L) {
  // On the opening arm the shiver's clock stands still, and the wind goes by the run's
  // own. Later, a clock that's held (by the boss) means calm.
  const c = run.chill, early = c.first === undefined, t = early ? run.time % c.period : c.t, u = (t - BLOWS) / GUST, k = c.hold && !early ? 0 : u > 0 && u < 1 ? Math.min(1, Math.min(u, 1 - u) * 5) : 0, i = run.path.face(run.p.x).i, g = run.gust ||= { v: 0, soon: 9, dir: 1 };
  g.open = OPEN.includes(i); g.v = g.dir * k * (g.open ? 1 : .35); g.soon = t < BLOWS ? BLOWS - t : u < 1 ? 0 : c.period + BLOWS - t; for (const z of L.air) z.k = k;
}
// Fire goes through ice five times as fast.
function melt(run) {
  // Every shiver cracks the walls near you by a third: whatever gun you carry, nobody
  // stands in front of one for good. (Not every gun can hurt a wall.)
  const c = run.chill, quake = c?.shake > 0 && c.walls !== c.n; if (quake) c.walls = c.n;
  for (const b of run.walls ||= run.T.blocks.filter(q => q.ice)) if (b.live) {
    if (b.hp < (b.was ?? b.hp) && run.gun.key.includes('B')) run.crack(b, (b.was - b.hp) * 4);
    if (quake && b.live && Math.abs((b.x0 + b.x1) / 2 - run.p.x) < 16 && Math.abs(b.y0 - run.p.y) < 8) run.crack(b, b.whole / 3 + .1);
    b.was = b.hp;
  }
}
// Nobody should lose a checkpoint for being quick (as in FEVER).
function passed(run) {
  const p = run.p; if (!p.on || p.on.mv || p.on.hp || p.on.loose || p.on.driven || p.safeT < .12) return;
  for (const q of run.director.points) if (q.i < run.checkpoint.i) q.done = true; else if (!q.done && p.x > q.x + 2 && p.x < q.x + 40 && p.y > q.y - 2.4) { q.x = p.safe.x; q.y = p.safe.y; }
}
function zone(L, p) { for (const v of L.views) { const b = v.box; if (p.x > b[0] && p.x < b[2] && p.y > b[1] && p.y < b[3]) return v.v; } return 18; }
