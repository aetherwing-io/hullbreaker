import { begin, ending } from './last.js';
import { Level } from './kit.js';
import { clamp, angDiff } from '../core/math.js';

// SEPSIS. Up the inside of the throat, out between the teeth, and over the face
// to the ear. The throat is a shaft seen from inside (every corner is an inside
// corner); the head is climbed from outside, so the camera opens out with it.
//
// Rings: bronze hoops around the throat. When it swallows they slam out of the
// wall one after another, top to bottom. Ledges sit clear of them; the jumps
// between ledges don't. A ring covers RING either side of its height.
export const RING = .95;
const GULP = 8.5, WARN = .55, STEP = .28, SHUT = .5, OPEN = .9;
// Where things are. FLOOR is the voice box; the mouth and the head hang from it.
// AT names faces by number. The boss and the view share all of these.
export const FLOOR = 122.8, AT = { chase: 4, room: 5, mouth: 7, head: 8 };
const LIP = FLOOR + 26, EYE = 23.5, TALL = 39.4;
export const HEAD = { lip: LIP, brow1: LIP + TALL, brow2: LIP + TALL * 2, crown: LIP + TALL * 2 + 26.4, eye1: [25, LIP + EYE], eye2: [23, LIP + TALL + EYE], eye3: [25, LIP + TALL * 2 + 13.5], R: 10.5 };

// Loose ledges give way after that many seconds underfoot. These are only drawn
// apart from the wall so they can come and go; stand on them as long as you like.
const HELD = 1e6;

export function sepsis() {
  const L = new Level('sepsis', { title: 'SEPSIS', theme: 'throat', framed: true, seen: .35, gait: 8.5, start: { x: 5, y: 0 }, enter: { dx: 0, dy: -13, t: .9 }, rings: [], vents: [], view: 17.5, ambient: { every: 6.5, spawn: trickle } });
  const plate = { look: 'plate' }, rib = { look: 'rib' };
  let f;
  const ring = (...ys) => ys.forEach(y => L.rings.push({ x0: f.x0, x1: f.x0 + f.w, y, at: -9, k: 0 }));
  // A grille that blows straight up and carries RIG with it, and a jet that burns.
  const lift = (x0, x1, y0, y1, period, phase) => L.vents.push({ k: 'lift', x0: f.X(x0), x1: f.X(x1), y0, y1, period, phase, on: 1.1 });
  const burn = (x0, x1, y, dir, period, phase) => L.vents.push({ k: 'burn', x0: f.X(x0), x1: f.X(x1), y0: y - .55, y1: y + .55, dir, period, phase, on: 1.2 });

  // 1. The gullet. One idea at a time: climb two, wait, cross.
  f = L.face(38, -60);
  ring(7.6, 15.4, 23.1);
  f.block(-6, -16, 0, 14, { slick: true }).ledge(-1, 13, 0, 0, plate).ledge(16, 25, 1.4, 1.4, rib).ledge(28, 39, 1.4, 1.4, plate)
    .ledge(30, 36, 4.6).ledge(18, 25, 4.6).ledge(6, 13, 3.4)
    .ledge(22, 29, 9.2, 9.2, plate).ledge(10, 17, 9.4).ledge(1, 7, 9.2).ledge(33, 39, 9.2)
    .ledge(3, 10, 12.4).ledge(14, 20, 12.6).ledge(27, 33, 12.4)
    .ledge(6, 14, 17, 17, plate).ledge(18, 25, 16.8).ledge(29, 35, 17)
    .ledge(1, 6, 20.2).ledge(12, 18, 20.4).ledge(23, 31, 20.2)
    .ledge(33, 40, 24.6, 24.6, plate).ledge(26, 31, 24.8).ledge(9, 15, 24.6).ledge(18, 23, 25)
    .item(3.4, 12, 'A').item(12, 27.4, '?').point(21.5, 16.8)
    .wave([10, -2, 40, 8], [['mite', 23, 10], ['mite', 27, 10, { wait: .25 }], ['iris', 21, 6.4]])
    .wave([0, 8.6, 40, 14], [['hound', 24, 17.2], ['iris', 24, 13.4, { mode: 'beam' }], ['platelet', 11, 17.2]])
    .wave([0, 16.4, 40, 26], [['phage', 34, 21.5], ['ywing', 24, 30, { wait: .4 }], ['ywing', 21, 31, { wait: .6 }], ['ywing', 27, 31, { wait: .6 }]]);

  // 2. The fire in its throat. Grilles throw you up through the rings; jets sweep the long way round.
  f = L.face(38, -60);
  ring(30.8, 38.6, 46.4);
  f.ledge(-1, 10, 24.6, 24.6, plate).ledge(14, 21, 25.6, 25.6, rib).ledge(25, 33, 26.4, 26.4, plate)
    .ledge(4, 10, 27.8).ledge(13, 18, 28.4).ledge(34.6, 39, 28)
    .ledge(16, 23, 32.4).ledge(5, 12, 32.4, 32.4, plate).ledge(33, 39, 32.4)
    .ledge(24.6, 31.5, 35.6, 35.6, plate).ledge(9, 15, 35.6).ledge(0, 4.5, 35.4)
    .ledge(3, 11, 40.2, 40.2, plate).ledge(15, 21, 40.2).ledge(33, 38, 40.2)
    .ledge(22, 29, 43.4).ledge(9, 14, 43.4).ledge(1, 6, 43.6)
    .ledge(30, 39, 48, 48, plate).ledge(17, 25, 48).ledge(7, 13, 48)
    .item(2.4, 38, 'S').item(35.6, 43, 'B').point(4, 24.6)
    .wave([8, 24, 40, 30], [['hound', 28, 26.6], ['ywing', 24, 34], ['ywing', 28, 35, { wait: .2 }]])
    .wave([0, 31.8, 40, 37], [['mast', 27, 35.8, { post: 1 }], ['bulwark', 29.8, 35.8], ['iris', 20, 36.6], ['phage', 36, 39, { wait: .5 }]])   // the fuse: burst its throat and the wall beside it goes too
    .wave([0, 39.6, 40, 50], [['bulwark', 34.6, 48.1, { asleep: 1 }], ['carrier', 18, 48.4, { wait: .5 }], ['hound', 23, 48.2]]);
  lift(26.5, 31.5, 26.4, 35, 5.2, .1); lift(24.6, 28, 35.6, 43, 5.2, .55);
  burn(0, 13, 33.3, 1, 4.4, .2); burn(13, 38, 41.1, -1, 4.8, .6);

  // 3. The chimney. Two walls close enough to kick between, and the rings close across the gap.
  f = L.face(38, -60);
  ring(54.2, 62, 69.8);
  f.ledge(-1, 8, 48, 48, plate).ledge(14, 19.4, 49.4).ledge(26, 34, 49, 49, plate)
    .block(9.4, 51.2, 12.4, 67.6).block(20.4, 50.6, 23.4, 66.6)
    .ledge(2, 7.6, 51.4).ledge(14.4, 18.4, 55.9).ledge(0, 6, 55.9).ledge(28, 36, 55.8, 55.8, plate).ledge(24, 27.4, 52.4)
    .ledge(24.6, 30, 59.2).ledge(3, 9, 59.2).ledge(12.4, 15, 60)
    .ledge(28, 35, 63.6).ledge(1, 6, 63.8).ledge(17.4, 20.4, 63.8)
    .ledge(25, 30.6, 66.8).ledge(4, 9, 67.2).ledge(13.6, 19, 67)
    .ledge(3, 10, 71.4).ledge(14, 22, 71.6, 71.6, plate).ledge(25.4, 31, 71.2).ledge(31.4, 39, 71.4, 71.4, plate)
    .item(16.4, 58.4, 'A').item(3, 66, null, { heal: 1 }).item(36, 58, '?').point(4, 48)
    .wave([8, 47.6, 40, 54], [['phage', 19.8, 60], ['phage', 27, 60, { wait: .4 }], ['iris', 31, 53], ['platelet', 32, 56]])
    .wave([0, 55, 40, 61], [['ywing', 26, 70], ['ywing', 23, 71, { wait: .2 }], ['ywing', 29, 71, { wait: .2 }], ['hound', 33, 56.4], ['hound', 30, 56.4, { wait: .4 }]])
    .wave([0, 62.6, 40, 70], [['mast', 35.4, 71.5, { post: 1 }], ['mite', 33, 71.6, { den: 1, size: 1 }], ['mite', 37.4, 71.6, { den: 1, size: 1 }], ['carrier', 28, 71.6, { wait: .4 }]]);
  burn(23.6, 38, 60.9, -1, 4.6, .3);

  // 4. Everything at once. A ladder up through two rings, or the walls either side of it.
  f = L.face(38, -60);
  ring(77.6, 85.4, 93.2);
  f.ledge(-1, 9, 71.4, 71.4, plate).ledge(12, 26, 72.2, 72.2, plate).ledge(29, 36, 72, 72, rib)
    .ledge(6, 12, 74.6).ledge(28, 33, 75)
    .rungs(17.5, 73.9, 20.5, 83.8).bar(22, 29, 81)
    .ledge(3, 10, 79.2, 79.2, plate).ledge(12, 16.4, 79.2).ledge(30, 39, 79.2, 79.2, plate)
    .ledge(15, 23, 82.6, 82.6, rib).ledge(25, 31, 82.4).ledge(4, 9, 82.4)
    .block(33.4, 81, 36, 90.2).ledge(6, 14, 87, 87, plate).ledge(17, 24, 87).ledge(27, 33.6, 87)
    .ledge(1, 6, 90.2).ledge(12, 18, 90.2).ledge(25, 31, 90.4)
    .ledge(4, 12, 94.8, 94.8, plate).ledge(15, 22, 95).ledge(25, 31, 94.8)
    .ledge(30, 39, 98, 99.4, plate)
    .item(34.6, 94, '?').item(8, 97.8, 'R').item(20, 98.8, null, { heal: 2 }).point(4, 71.4)
    .wave([0, 71, 40, 77.4], [['bulwark', 19, 72.4], ['platelet', 24.4, 72.4], ['hound', 33, 72.2, { wait: .3 }]])   // the smith: it mends the shield as fast as you chip it. Take the smith first
    .wave([0, 78.4, 40, 84.4], [['ywing', 14, 91.4], ['ywing', 11, 92.4, { wait: .2 }], ['ywing', 17, 92.4, { wait: .2 }], ['iris', 12, 84, { mode: 'beam' }]])
    .wave([0, 86.2, 40, 96.4], [['mast', 8, 95.2], ['bulwark', 29, 95.2], ['hound', 18, 95.4], ['carrier', 20, 95.4, { wait: 1.6 }]]);
  lift(12.6, 16, 72.2, 78.4, 5.6, .3); burn(3, 24, 87.9, 1, 5, .5);

  // 5. The gag reflex. It has felt you. The bile comes up, the rings go the other way, and so do you.
  f = L.face(38, -60);
  const g0 = FLOOR - 23.4;
  ring(g0 + 6.2, g0 + 14, g0 + 21.8);
  f.ledge(-1, 10, g0, g0, plate).ledge(13, 21, g0 + .6, g0 + .6, rib).ledge(24.6, 39.3, g0 + .4, g0 + .4, plate)
    .ledge(28, 35, g0 + 3.4).ledge(16, 23, g0 + 3.6).ledge(5, 11, g0 + 3.3)
    .ledge(30, 39, g0 + 7.8, g0 + 7.8, plate).ledge(19, 27, g0 + 7.8, g0 + 7.8, plate).ledge(8, 15, g0 + 8)
    .ledge(24, 30, g0 + 11).ledge(12, 18, g0 + 11).ledge(1, 6, g0 + 11.2)
    .ledge(3, 11, g0 + 15.6, g0 + 15.6, plate).ledge(15, 24, g0 + 15.6, g0 + 15.6, plate).ledge(28.4, 36, g0 + 15.4)
    .ledge(9, 15, g0 + 18.8).ledge(20, 27, g0 + 19).ledge(32, 38, g0 + 18.8)
    .ledge(27, 39.5, FLOOR, FLOOR, plate).ledge(15, 23, g0 + 23.2)
    .item(4, g0 + 13, 'B').item(34, g0 + 10, 'S').point(3.4, g0).point(36, FLOOR)
    .wave([-1, g0 - 1, 40, g0 + 12], [['iris', 21, g0 + 5.4], ['hound', 24, g0 + 8], ['hound', 33, g0 + 8, { wait: .3 }], ['phage', 28, g0 + 13, { wait: .4 }], ['ywing', 20, g0 + 16, { wait: .5 }], ['ywing', 17, g0 + 17, { wait: .7 }], ['ywing', 23, g0 + 17, { wait: .7 }]])
    .wave([0, g0 + 10, 40, g0 + 22], [['iris', 26, g0 + 17, { mode: 'orb' }], ['hound', 18, g0 + 15.8], ['hound', 22, g0 + 15.8, { wait: .3 }], ['carrier', 9, g0 + 15.8, { wait: .3 }], ['phage', 34, g0 + 24, { wait: .3 }]]);
  lift(1, 7, g0, g0 + 8.6, 4, .55); lift(20, 26, g0 + 7.8, g0 + 16.4, 4, .15); lift(16, 22, g0 + 15.6, g0 + 23.6, 4, .4);
  // The far wall. Without it a jump too far went out under the room above, over nothing, and you
  // drowned. Low down it only stops you (it isn't a way round the chase); near the top it's a way up.
  f.block(39.2, g0 - 14, 41.2, FLOOR - 9.4, { slick: true }).block(39.2, FLOOR - 9.4, 41.2, FLOOR - 1.2);
  L.chase = { x0: f.X(0), x1: f.X(38), y0: g0 };

  // 6. The voice box. One room, folded round a corner, the same both ways.
  f = L.face(29, -60);
  const room = (g, m) => { // m mirrors the second half
    const w = g.w, X = (a, b) => (m ? [w - b, w - a] : [a, b]), l = (a, b, y, o) => g.ledge(...X(a, b), y, y, o);
    g.ledge(0, w, FLOOR, FLOOR, plate); for (const q of [4.4, w - 10.4]) l(q, q + 6, FLOOR + 3.4); l(10.8, w - 10.8, FLOOR + 6.6); for (const q of [4.4, w - 10.2]) l(q, q + 5.8, FLOOR + 9.8); l(11, w - 11, FLOOR + 12.8);   // each half the same both ways round its middle: Killer T mirrors you there
    const [a, b] = X(0, 2.2); g.block(a, m ? FLOOR : FLOOR + 3.6, b, FLOOR + (m ? 21.2 : 14));   // on the far side the wall goes all the way: behind it there's only a pit, and the way on is up
  };
  room(f, false);
  L.arena = { x0: f.X(2.9), y0: FLOOR, y1: FLOOR + 20, in: f.X(0) };
  f = L.face(29, 60);
  room(f, true);
  L.arena.x1 = f.X(26.1); L.arena.mid = f.x0; L.arena.out = f.X(27);
  f.wave([-24, FLOOR - .02, 24, FLOOR + 36], [], { do: r => duel(r) });   // only once he is in: from below, the doors would shut with him outside. And as high as the doors, or he climbs over it
  // A short climb with nobody in it.
  const after = { gate: 'duel', loose: HELD };
  f.ledge(20, 26.4, FLOOR + 16.2, FLOOR + 16.2, after).ledge(12, 18, FLOOR + 18.4, FLOOR + 18.4, after).ledge(21, 30.5, FLOOR + 21.8, FLOOR + 22, { ...plate, ...after });

  // 7. The mouth. Along the inside of its teeth, toward the light. Something is stuck in every crack: nobody drops out of sight between them.
  // Each lies less than half a metre under the lower tooth beside it, so he walks out again, and doesn't run on the spot.
  const jam = { look: 'jam' };
  f = L.face(36, 75);
  f.ledge(-1, 9, FLOOR + 22, FLOOR + 22, plate)
    .block(10, FLOOR + 14, 14.4, FLOOR + 23.6, { look: 'tooth' }).block(15.4, FLOOR + 14, 19.8, FLOOR + 24.4, { look: 'tooth' }).block(20.8, FLOOR + 14, 25.2, FLOOR + 25, { look: 'tooth' })
    .block(9, FLOOR + 21, 10, FLOOR + 22, jam).block(14.4, FLOOR + 22.2, 15.4, FLOOR + 23.2, jam).block(19.8, FLOOR + 23, 20.8, FLOOR + 24, jam).block(25.2, FLOOR + 23.6, 26, FLOOR + 24.6, jam)
    .ledge(26, 38, FLOOR + 26, FLOOR + 26, plate).point(3, FLOOR + 22).item(6, FLOOR + 23.4, null, { heal: 5, after: 'quiet' }).item(40.6, FLOOR + 28.2, '?')
    .wave([5, FLOOR + 21, 33, FLOOR + 36], [['hound', 30, FLOOR + 26.2], ['hound', 34, FLOOR + 26.2, { wait: .3 }], ['phage', 22, FLOOR + 33, { wait: .3 }], ['ywing', 26, FLOOR + 35, { wait: .3 }], ['ywing', 23, FLOOR + 36, { wait: .5 }], ['ywing', 29, FLOOR + 36, { wait: .5 }]], { before: L.points.length })   // what's left of them, in the light. Not again once you've reached the Face
    .wave([34, FLOOR + 24, 40, FLOOR + 60], [], { do: r => { r.director.pending.length = 0; for (const q of r.foes) if (!q.dead && !q.part) { q.points = 1; q.heat = .001; r.slay(q); } } })   // and nobody follows you out to it, or counts for much
    .say([12, FLOOR + 21, 38, FLOOR + 36], 'sepsis_3');

  // 8. The chin and the first eye. Two ladders of scaffolding, the eye between them.
  f = L.face(46, 60);
  L.head = [f.x0];
  const lip = HEAD.lip, tooth = { look: 'none' };
  f.ledge(-2, 14.6, lip, lip, plate).ledge(29.4, 47, lip, lip, plate);
  for (let i = 0; i < 3; i++) f.block(15.6 + i * 4.4, lip - 12, 19 + i * 4.4, lip + 1.2 + (i % 2) * .6, { look: 'tooth' });
  // They aren't a hiding place: the jaw closes on whoever stands there as well.
  for (const [a, b, y] of [[14.6, 15.6, .2], [19, 20, 1], [23.4, 24.4, 1], [27.8, 29.4, .2]]) f.block(a, lip + y - 1, b, lip + y, jam);
  f.block(14.8, lip + 8.6, 29.2, lip + 11, { look: 'lip', slick: true })
    .ledge(3, 9, lip + 3.4).ledge(8.6, 14, lip + 7).ledge(35, 41, lip + 3.4).ledge(30, 35.4, lip + 7)
    .ledge(0, 14.8, lip + 11, lip + 11, plate).ledge(29.2, 46, lip + 11, lip + 11, plate);
  column(f, 0, 1, lip); column(f, 46, -1, lip); perch(f, HEAD.eye1);
  brow(L, f, 'gate1', HEAD.brow1, 38, 43.6);
  f.ledge(43, 48, HEAD.brow1, HEAD.brow1, plate)
    .point(2.4, lip).item(43, lip + 1.8, '?').item(3, lip + 21.6, 'B').item(43.4, lip + 21.6, 'A').item(5, lip + 34.2, null, { heal: 1 });
  f.wave([-1, lip - 2, 49, lip + 34], [], { do: r => r.boss || r.startBoss('face', { stage: 1 }) });

  // 9. Round the bridge of the nose: the other one.
  f = L.face(46, 60);
  L.head.push(f.x0);
  const b1 = HEAD.brow1;
  f.ledge(-2, 12, b1, b1, plate).ledge(15, 30, b1 + .8, b1 + .8, plate).ledge(33, 47, b1, b1, plate)
    .ledge(10.5, 15.5, b1 + 4).ledge(30, 35, b1 + 4).block(18.6, b1 + 5.6, 27.4, b1 + 7.2, { look: 'lip', slick: true })
    .ledge(0, 12.4, b1 + 11, b1 + 11, plate).ledge(33.6, 46, b1 + 11, b1 + 11, plate).ledge(12.5, 17, b1 + 7.6).ledge(29, 33.4, b1 + 7.6);
  // No ladders here, and nothing leads up to the eye but its own tears: where one has landed, steam rises. One landing on each side, level with it, and that gives way.
  for (const [x, d] of [[-2, 1], [44, -1]]) { const X = (a, b) => d > 0 ? [x + a, x + b] : [x - b, x - a], [p, q] = X(11.9, 13.3), [v, w] = X(4, 10.4); f.block(p, b1 + 11, q, b1 + 15.3, { look: 'cheek' }).ledge(v, w, b1 + 22.6, b1 + 22.6, { loose: 4, perch: true }); }
  brow(L, f, 'gate2', HEAD.brow2, 38, 43.6);
  f.ledge(43, 48, HEAD.brow2, HEAD.brow2, plate)
    .point(4, b1).item(40, b1 + 1.8, '?').item(23, b1 + 9.2, null, { heal: 2 }).item(3.6, b1 + 24.4, 'S').item(38.4, b1 + 24.4, 'R');
  // The outer edge of the left ledges sticks out past the corner. Climbing there wakes it as well.
  for (const q of [[.5, b1 - .5, 47, b1 + 34], [-40, b1 + 6, .5, b1 + 34]]) f.wave(q, [], { do: r => r.boss || r.flags.still || r.startBoss('face', { stage: 2 }) });

  // 10. The temple. One eye left, and a hand to hide it behind. You fight at its
  // lower lid; when it's over the way up goes past it, close, with it looking at you.
  f = L.face(46, 50);
  L.head.push(f.x0);
  const b2 = HEAD.brow2, last = { ...plate, gate: 'gate3', loose: HELD }, inner = { ...last, ...rib };
  f.ledge(-2, 47, b2, b2, plate).ledge(33, 48, HEAD.crown, HEAD.crown, last)
    .point(4, b2).item(23, b2 + 2.6, '?').item(5, b2 + 24.2, null, { heal: 1 }).item(42, b2 + 7.4, '?');
  column(f, 0, 1, b2 - 10, 10, { loose: HELD, soft: -1 }); column(f, 46, -1, b2 - 10, 10, { loose: HELD, soft: 1 });
  f.wave([.5, b2 - .5, 47, b2 + 24], [], { do: r => r.boss || r.flags.still || r.startBoss('face', { stage: 3 }) });

  // 11. The ear. None of its ledges are out while the Face lives: there's nothing here to leap to.
  f = L.face(34, 0);
  L.head.push(f.x0);
  const c = HEAD.crown;
  f.ledge(-2, 8, c, c, last).ledge(10.5, 16, c + 2.4, c + 2.4, inner).ledge(6, 12, c + 5.4, c + 5.4, inner).ledge(14.5, 30, c + 8, c + 8, last).block(30, c + 7.4, 31, c + 40, { look: 'none', slick: true })
    .point(3, c).say([19, c + 7, 40, c + 30], 'ear_1');
  L.ear = { x: f.X(26.5), y: c + 8 }; L.earAt = [f.X(26), c + 13.5];

  // The big beats save themselves; you can't leap past these by accident.
  const mark = (x, y) => L.points.findIndex(q => Math.abs(q.x - x) < .1 && Math.abs(q.y - y) < .1), F0 = i => L.faces.slice(0, i).reduce((a, q) => a + q.w, 0);
  L.marks = { gag: mark(F0(AT.chase) + 3.4, g0), duel: mark(F0(AT.chase) + 36, FLOOR), mouth: mark(F0(AT.mouth) + 3, FLOOR + 22), 1: mark(L.head[0] + 2.4, lip), 2: mark(L.head[1] + 4, b1), 3: mark(L.head[2] + 4, b2) };
  L.save = (run, k) => {
    const i = L.marks[k], q = run.director.points[i]; if (!q || q.done) return;
    const had = run.checkpoint.i >= i; for (const o of run.director.points) if (o.i <= i) o.done = true;
    run.checkpoint = { x: q.x, y: q.y, i }; run.heal(2); if (!had) run.emit('checkpoint', { x: run.p.x, y: run.p.y, i });   // going past it may have saved it already: say it once
  };
  const m = machinery(L);
  L.step = (run, input, dt) => m(run, input, dt);
  // The same promise the bosses make: only what a player can already see coming.
  L.danger = (run, x, y, t) => {
    const at = run.time + t;
    for (const r of L.rings) { const u = at - r.at; if (r.at - run.time < 1.2 && u > -.14 && u < SHUT && x > r.x0 && x < r.x1 && y + 1.7 > r.y - RING - .1 && y < r.y + RING + .1) return 1; }
    for (const v of L.vents) if (v.k === 'burn' && v.st && x > v.x0 - .3 && x < v.x1 + .3 && y + 1.7 > v.y0 && y < v.y1) { const u = v.t + t; if (u > -.12 && u < v.on) return 1; }
    return 0;
  };
  L.exit = { x: L.ear.x + 1, y: L.ear.y };
  // A pillar that ends under a deck, with less than a man's height between: he'd get in there and stand stuck in the deck. Closed, and not to be seen.
  for (const b of L.blocks.filter(b => b.x1 - b.x0 < 3 && !b.mv && !b.hp && b.look !== 'rail')) { const over = L.floors.filter(f => !f.mv && !f.loose && Math.abs(f.y0 - f.y1) < .5 && f.x0 < b.x1 && f.x1 > b.x0 && f.y0 > b.y1 + .3 && f.y0 < b.y1 + 1.75); if (over.length && Math.min(...over.map(f => f.x0)) <= b.x0 && Math.max(...over.map(f => f.x1)) >= b.x1) L.blocks.push({ x0: b.x0, x1: b.x1, y0: b.y1, y1: Math.min(...over.map(f => Math.min(f.y0, f.y1))) - .02, look: 'none', slick: b.slick }); }
  return L;
}

// One side of an eye: four landings up, each with a plate to hide behind.
// dir 1 is the left-hand column.
// soft marks the two landings its hand can push down.
function column(f, x, dir, y, foot = 11, soft) {
  const X = (a, b) => (dir > 0 ? [x + a, x + b] : [x - b, x - a]);
  const l = (a, b, h, o) => { const [p, q] = X(a, b); f.ledge(p, q, y + h, y + h, o); };
  const plate = (a, b, h0, h1) => { const [p, q] = X(a, b); f.block(p, y + h0, q, y + h1, { look: 'cheek' }); };
  plate(11.9, 13.3, foot, 15.3); l(2.4, 10.4, 15.6, soft);
  l(4.4, 11.6, 19.8, soft); plate(11.7, 13, 19.8, 24);
  l(1.4, 8, 24); l(5, 12, 28.2); plate(12.05, 13.3, 25.4, 31.8); l(2.4, 11, 32.4);
}
// For short guns: a foothold by the top clamp, close to it and out in the open.
const perch = (f, [x, y]) => f.ledge(x + 3.8, x + 6.8, y + 9.2, y + 9.2, { look: 'rib' });
// The brow is the ceiling of the fight, and wraps far enough round both corners that no leap clears its ends. One stretch of it lifts when the eye gives up.
function brow(L, f, id, y, x0, x1) {
  f.block(-14, y - 2.8, x0, y, { look: 'brow', slick: true }).block(x0, y - 2.8, x1, y, { look: 'brow', slick: true, loose: HELD, gate: id }).block(x1, y - 2.8, f.w + 12, y, { look: 'brow', slick: true })
    .ledge(x0 + .1, x1 - .1, y - 3.4, y - 3.4, { gate: id, loose: HELD })
    .block(x0 - 3.3, y, x0 - 3, y + 1.1, { look: 'rail', slick: true }); // nothing that way: on is right, round the corner
}

// Everything in the throat that moves.
function machinery(L) {
  let gulp = 3, ready = false;
  return (run, input, dt) => {
    const p = run.p, T = run.T;
    if (!ready) {
      ready = true;
      for (const o of T.floors) if (o.gate) o.live = false;
      T.loose = T.floors.filter(o => o.loose < HELD || o.soft); // held ones don't creak or sag: they aren't about to go
      // Flags outlive a death. These belong to one try: the bile rises again, and the clock at the ear starts over.
      run.flags.gag = run.flags.asked = false; run.flags.atEar = 0;
      if (run.checkpoint.i < 0 && p.y < FLOOR) run.flags.quiet = run.flags.still = run.flags.out = run.flags.throat = false;
      if (p.y > FLOOR + 21) run.flags.quiet = true;
      if (run.flags.quiet) open(run);
      if (p.x > L.head[3] + 2) run.flags.still = true;
      if (run.flags.still) for (const o of T.floors) if (o.gate === 'gate3') o.live = true;
    }
    if (run.ending) return ending(run, dt);
    // On the head there's a floor in plain sight under every ledge, so a long drop to it is
    // only a drop. The fall line hangs below that floor, not below wherever RIG last stood.
    const at = L.head.findLastIndex(x => p.x >= x);
    run.arenaKill = at >= 0 && at < 3 ? [HEAD.lip, HEAD.brow1, HEAD.brow2][at] - 12 : undefined;
    // Nothing is too high once there are heads to bounce on, so the duel and the first two eyes have a lid.
    const B = run.boss, lid = run.duel ? FLOOR + 33 : B?.k === 'face' && !B.opened && B.stage < 3 ? [HEAD.brow1, HEAD.brow2][B.stage - 1] - 4.5 : Infinity;
    if (p.y > lid && p.st !== 'recover') { p.y = lid; p.vy = Math.min(p.vy, 0); }
    // Held ledges never count as firm ground, but these stay once they're out: a slip at the ear isn't the whole temple again.
    if (p.on?.gate === 'gate3') { p.safe.x = Math.min(p.on.x1 - 1, Math.max(p.on.x0 + 1, p.x)); p.safe.y = p.on.y0; }
    const inside = p.y < FLOOR - .5 && !run.flags.quiet && !run.boss, C = L.chase, bile = run.tide;
    // The swallow.
    gulp -= dt;
    if (gulp <= 0 && inside) {
      gulp = bile ? 5.4 : GULP;
      run.emit('swallow', { x: p.x, y: p.y, up: !!bile });
      const go = L.rings.filter(r => Math.abs(r.y - p.y) < 24).sort((a, b) => (b.y - a.y) * (bile ? -1 : 1)), hs = [...new Set(go.map(r => r.y))];
      for (const r of go) { r.n = hs.indexOf(r.y); r.at = run.time + 1.2 + r.n * STEP; r.told = 0; }
    }
    for (const r of L.rings) {
      const u = run.time - r.at;
      if (u > SHUT + OPEN || u < -WARN) { r.k = 0; r.warn = 0; continue; }
      r.warn = u < 0 ? 1 + u / WARN : 0;
      r.k = u < 0 ? -.12 * r.warn : u < .07 ? u / .07 : u < SHUT ? 1 : 1 - (u - SHUT) / OPEN;
      const mine = p.x > r.x0 && p.x < r.x1;
      if (r.n === 0 && u > 0 && !run.flags.throat) { run.flags.throat = true; if (p.y < 30) run.emit('say', { id: 'sepsis_1' }); }
      if (r.told < 1 && mine) { r.told = 1; run.emit('ringWarn', { x: p.x, y: r.y, n: r.n }); }
      if (r.told < 2 && u >= .05) { r.told = 2; if (mine) { run.emit('ringShut', { x: p.x, y: r.y, n: r.n }); run.shake(p.x, r.y, .3); } crush(run, r); }
      if (r.told < 3 && u >= SHUT) { r.told = 3; if (mine) run.emit('ringOpen', { x: p.x, y: r.y }); }
      if (u >= .03 && u < SHUT && mine && p.y + p.h > r.y - RING && p.y < r.y + RING) {
        const up = p.y + p.h * .5 > r.y;
        if (run.hurt(1, p.x - p.dir, r.y, 'ring') || !(p.grace > 0)) { p.vy = up ? 15 : -9; p.vx *= .4; }
      }
    }
    // The gag: what it can't swallow it brings back up.
    if (!bile && !run.flags.gag && p.x > C.x0 + 9 && p.x < C.x1 && p.y > C.y0 - 2 && p.y < FLOOR - 4) { run.flags.gag = true; L.save(run, 'gag'); run.tide = { y: C.y0 - 13, v: 1.9, max: FLOOR - 2.2 }; gulp = 1.2; run.emit('gag', { x: p.x, y: C.y0 - 13 }); run.shake(p.x, p.y, .6); }
    if (bile && p.x > C.x1 + 1.5 && p.y > FLOOR - .3) { run.tide = null; run.emit('gagEnd', { x: p.x, y: bile.y }); }
    // Grilles and jets.
    for (const v of L.vents) {
      const u = ((run.time / v.period + v.phase) % 1) * v.period, was = v.st, t = u - (v.period - v.on);
      v.st = t >= 0 ? 'on' : t > -.8 ? 'warn' : ''; v.t = t;
      const by = Math.abs(p.y - v.y0) < 16 && p.x > v.x0 - 24 && p.x < v.x1 + 24;
      if (v.st !== was && by) { if (v.st === 'warn') run.emit('ventWarn', { x: (v.x0 + v.x1) / 2, y: v.y0, v }); if (v.st === 'on') run.emit('vent', { x: (v.x0 + v.x1) / 2, y: v.y0, v }); }
      if (v.st !== 'on' || p.st === 'recover' || p.st === 'down') continue;
      if (v.k === 'lift') {
        if (p.x > v.x0 && p.x < v.x1 && p.y > v.y0 - .3 && p.y < v.y1 && p.st !== 'dash') { p.vy = Math.max(p.vy, 23); p.on = null; if (p.st === 'ground') p.st = 'air'; p.air = 1; p.airDash = 1; p.cutable = false; }
      } else {
        const k = clamp(t / .12, 0, 1), a = v.dir > 0 ? v.x0 : v.x1 - (v.x1 - v.x0) * k, b = v.dir > 0 ? v.x0 + (v.x1 - v.x0) * k : v.x1;
        if (p.x > a && p.x < b && p.y + p.h > v.y0 + .15 && p.y < v.y1 - .1) run.hurt(1, p.x - v.dir, p.y, 'burn');
      }
    }
    if (run.duel) after(run, L, dt);
    if (!run.flags.out && p.x > L.head[0] - 5 && p.y > FLOOR + 21) { run.flags.out = true; run.emit('jawOut', { x: p.x, y: p.y }); }
    if (run.flags.still) return hush(run, L, input, dt);
  };
}
// Between the set pieces something is always on its way down to you.
function trickle(run) {
  const p = run.p, F = run.path.face(p.x);
  if (p.y > FLOOR - 1 || run.flags.quiet || run.time < 6) return;
  const x = clamp(p.x + run.rng.sign() * run.rng.range(5, 9), F.x0 + 2.5, F.x1 - 2.5), k = run.rng.chance(.5) ? 'phage' : 'hound';
  run.addFoe(k, x, p.y + 11); if (run.diagnosis > 1) run.addFoe('ywing', clamp(x + run.rng.sign() * 1.6, F.x0 + 2, F.x1 - 2), p.y + 12);
}
function crush(run, r) {
  for (const f of run.foes) if (!f.dead && !f.part && f.k !== 'killer' && f.x > r.x0 && f.x < r.x1 && f.y + f.h > r.y - RING && f.y < r.y + RING) run.strike(f, 70, 'R', { x: f.x, y: r.y, vx: 0, vy: -10 });
}

// The duel. Seal the room, let it walk out, and leave them alone together.
function duel(run) {
  const A = run.level.arena;
  if (run.duel || run.flags.quiet) return;
  const [a, b] = [run.T.addBlock({ x0: A.in - 1.6, y0: FLOOR - 1, x1: A.in + 2.2, y1: FLOOR + 36, look: 'valve', slick: true }), run.T.addBlock({ x0: A.out - .2, y0: FLOOR - 1, x1: A.out + 3.4, y1: FLOOR + 36, look: 'valve', slick: true })];
  const under = run.T.addBlock({ x0: A.in, y0: FLOOR - 1, x1: A.out, y1: FLOOR, look: 'none', slick: true }); // no dropping out of it either, and not afterwards: there's nothing down there
  run.startBoss('killer', { at: [A.x1 - 4, FLOOR], arena: A }); const f = run.boss.f; f.keep = f.duel = true;
  // Nobody follows you in, and losing here never costs you the climb.
  run.director.pending.length = 0; for (const q of run.foes) if (q !== f && !q.dead && !q.part) run.slay(q);
  run.level.save(run, 'duel'); run.duel = { f, t: 0, doors: [a, b, under] };
  run.emit('duel', { f }); run.emit('say', { id: 'sepsis_2' });
}
function after(run, L, dt) {
  const d = run.duel; d.t += dt;
  // Once it's down nothing of its can still get you: it has lost, and you're watching it fall.
  if (d.f.st === 'dying') for (const b of run.bolts) b.gone = true;
  if (d.f && !d.f.dead) return;
  if (!d.end) { d.end = run.time; run.flags.quiet = true; run.emit('quiet', {}); for (const b of run.bolts) b.gone = true; for (const f of run.foes) if (f !== d.f && !f.part) run.slay(f); }
  if (run.time - d.end > 1.6) { d.doors[0].live = d.doors[1].live = false; open(run); L.save(run, 'mouth'); run.emit('valve', { x: d.doors[1].x0, y: FLOOR + 18 }); run.duel = null; }
}

const open = run => { for (const o of run.T.floors) if (o.gate === 'duel') o.live = true; };

// After "All right." Nothing hunts you. He asks what you want, and he waits. There's one
// answer, and nobody gives it for you: the shot, once you're at the ear and he has asked.
function hush(run, L, input, dt) {
  const p = run.p, e = L.ear, here = p.x > e.x - 7.5 && p.y > e.y - .2 && p.on;   // where he asks, not where the ledge ends
  if (here && !run.flags.atEar) { run.flags.atEar = run.time; run.emit('atEar', { x: p.x, y: p.y }); }
  if (!run.flags.atEar) return;
  if (p.x > e.x - 7.5 && p.y > e.y - .2 && run.time - run.flags.atEar > 2.6 && p.press?.fire) L.answered = true;   // a shot in mid-leap is an answer too
  if (L.answered && here) { begin(run); return; }
  // Nobody tells him what the answer is. After seven seconds of standing there RIG lifts the gun a little toward the spiral, by himself. The shot stays the player's.
  const raw = input.aim ? Math.atan2(input.aim.y, input.aim.x) : p.dir > 0 ? 0 : Math.PI, calm = here && !input.x && !input.y && !input.jump && !input.fire && !input.dash && Math.abs(angDiff(L.aimed ?? raw, raw)) < .02;
  L.aimed = raw; L.waits = calm ? (L.waits || 0) + dt : 0; L.lift = clamp((L.lift || 0) + (L.waits > 7 ? dt / 1.6 : -dt / .3), 0, 1);
  if (!L.lift) return;
  const a = raw + angDiff(raw, Math.atan2(L.earAt[1] - p.y - 1.3, L.earAt[0] - p.x)) * .55 * L.lift * L.lift * (3 - 2 * L.lift);
  return { ...input, aim: { x: Math.cos(a), y: Math.sin(a) } };
}
