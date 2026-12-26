import { Level, RIM } from './kit.js';
import { handArena } from './arenas/hand.js';

// ITCH. The leg, from the boot to the knee. Six-sided, raining, walking.
// Teaches by placement: run, jump, double jump, climb a wall, climb rungs, swing on
// a pipe, ride a piston. Then mixes them. And his gun, in the first two minutes: two
// halves make a new one (1), shoot a cell to change it (2), throw a half (3).
const HEAP = [[23.9, .72], [24.4, 1], [24.7, .72], [25.1, 1], [25.4, .72], [25.8, 1], [26.2, .72]];   // [x, size]
export function itch() {
  const L = new Level('itch', { title: 'ITCH', theme: 'leg', framed: true, seen: .35, rim: RIM, gait: 8.5, start: { x: 7, y: 0 }, enter: { dx: -2, dy: 17, t: 1.15 },
    // Where no shell may hang: [x0, y0, x1, y1]. The sky behind the camp, the engine before the Hand.
    open: [[2, 5, 20, 18], [271, 125, 287, 146]] });
  let f;

  // 1. THE BOOT. A camp, a banner, and a first look at how far up it goes.
  f = L.face(46, 60);
  f.block(-8, -20, 0, 26, { slick: true })
    .ledge(-1, 15, 0, 0, { look: 'plate' }).ledge(15, 21, 0, 2.6, { look: 'plate' }).ledge(21, 27.5, 2.6, 2.6, { look: 'plate' })
    .ledge(31, 47, 2.6, 2.6, { look: 'plate' })            // first gap, 3.5 wide
    .ledge(18, 23, 5.6).ledge(24.5, 31, 8.4).ledge(33, 37.5, 5.8)
    .block(39, 2.6, 43, 11).ledge(38.6, 47, 11, 11, { look: 'plate' })
    .prop('camp', 5.5, 0).prop('trace', 11.5, 7.5, { of: 'beast', w: 8.1, rot: -.035, hung: 1, lit: 1 }).prop('suit', 35.6, 2.6).prop('rope', 41, 11, { l: 8.4, d: 1.3 })
    .item(16.6, 3.2, 'A', { keep: 1, come: 1 })   // in his way whether he runs (helmet) or jumps the ramp (boots), and after him if he misses it. Blue whatever he shoots at it: NAILBOMB, and later SUNLANCE
    .wave([4, -2, 26, 9], HEAP.map(([x, size]) => ['mite', x, 3, { den: 2, yard: 1.1, size }]))   // and what it's good for, right behind it
    .wave([14, -1, 34, 10], [['bulwark', 33, 2.7, { asleep: 1 }]])   // the sentry: asleep, with its back to you. The dark side is the soft side
    .wave([24, 8, 47, 20], [['iris', 41, 14.6]])
    .say([12, -1, 19, 7], 'sign_1').say([24, 2, 46, 20], 'itch_1', { after: 1 });      // he feels the chalk before he feels RIG

  // 2. THE HEEL CORD. Rungs, then a zigzag with a turret reading your landings.
  f = L.face(36, 60);
  f.ledge(-1, 11, 11, 11, { look: 'plate' }).point(2, 11)
    .lock(5.5, 11, 24, { el: 'A', want: 'B' }).block(5.05, 9.7, 11, 10.98, { slick: true, look: 'duct' }).prop('trace', 3, 17.1, { of: 'gate', w: 3.5, d: -1.7, rot: .03, hung: 1, lit: 1 })   // shoot it until it's the one you want. So high, and closed below, or a double jump gets by. The board no further left or forward: it would hang across the beast on the title
    .wave([-1, 10, 6, 14], [7.9, 8.6, 9.3, 10, 10.6].map(x => ['mite', x, 11.4, { den: 2, yard: .8, wake: 2.2, size: 1 }]))   // in a row, for SUNLANCE: they let him take the flame first
    .rungs(7, 11.6, 10, 20.6).prop('lampsUp', 8.5, 12.3, { to: 20, lock: 0 }).ledge(6, 11, 20.8).ledge(13.5, 19, 17.4)
    .ledge(14, 21, 23.4, 24.6, { look: 'rib' }).ledge(23.5, 29, 21.6).block(30, 17, 33.4, 29).ledge(29.6, 37, 29, 29, { look: 'plate' })
    .ledge(4, 10, 27).ledge(12.5, 18, 29.4).ledge(20, 26.5, 31, 32, { look: 'rib' })
    .prop('rope', 21.5, 31, { l: 12 }).prop('suit', 24.4, 21.6).prop('harpoons', 8.6, 23.9, { l: 1.1 }).prop('lantern', 6.8, 25.6)
    .prop('arrows', 31.6, 32.7)   // the deck goes on round the corner, and from here it looks as if it ended
    .item(8, 23.2, 'S').item(15, 32, '?', { heal: 2 }).item(16.5, 19.2, '?', { heal: 1 })   // under the rib: here you learn to drop
    .wave([4, 11, 14, 22], [['iris', 19, 27.6]])
    .wave([2, 18, 36, 27], [['mast', 23, 31.7, { post: 1 }]])          // the bell tower: it lobs down the zigzag, always at your next ledge
    .wave([22, 27, 36, 36], [['ywing', 30, 38], ['ywing', 34, 40, { wait: .4 }]])
    .say([10, 16, 36, 30], 'itch_2');

  // 3. THE CALF. Long ramps and a pipe over nothing. The first hound.
  f = L.face(40, 60);
  f.ledge(-1, 7, 29, 30, { look: 'plate' }).point(4, 29.6)
    .bar(9, 18, 35.6).ledge(10, 14.5, 31.6).ledge(20, 32, 33, 35.4, { look: 'plate' })
    .ledge(33.2, 37.8, 37.2, 38.2, { look: 'plate' }).ledge(26, 32, 38.8).ledge(17.5, 23.5, 40.8)
    .ledge(8, 15, 42.6, 43.4, { look: 'rib' }).ledge(1.5, 6.5, 39).ledge(3, 8, 46.4).ledge(11, 17, 48).block(19, 45.4, 22.4, 53).ledge(18.6, 27, 53, 53, { look: 'plate' })
    .ledge(28.5, 33.5, 49.8).ledge(34, 41, 53, 54, { look: 'plate' })
    .prop('lantern', 20.7, 44.3, { l: .8 }).prop('lantern', 24.4, 50.7, { l: 1.1 })   // up the block: from light to light
    .prop('arrows', 30.9, 56.6, { more: [[f.X(37), 57.4]] })   // over the small ledge, not along under the deck: whoever did that climbed it all twice
    .item(4, 41, 'B').item(14, 50.2, '?').item(29, 40.4, 'S')   // the last one: for the hole the bomb leaves
    .wave([-1, 28, 19, 42], [24.4, 25.2, 26, 26.8, 27.6, 28.4, 29.2, 30].map(x => ['mite', x, 35.6, { den: 2, yard: 1.4, size: 1 }]))   // eight at once: a bomb clears them at one blow, a gun needs a second and a half and good aim
    .wave([8, 29, 24, 42], [['hound', 29, 39.4]])   // on the ledge above them
    .wave([1, 41, 18, 50], [['iris', 24, 47], ['carrier', 14, 52]])
    .wave([18, 50, 41, 60], [['hound', 36, 56], ['ywing', 24, 60, { wait: .6 }]])
    .say([18, 38, 41, 50], 'itch_3');

  // 4. THE DUCT. Through the armor on your belly, or over the top under fire.
  f = L.face(42, 60);
  f.ledge(-1, 8, 54, 54, { look: 'plate' }).point(4, 54)
    .ledge(8, 36, 54, 54, { look: 'plate' })                                       // duct floor
    .block(9, 55.3, 17, 59.4).block(17, 56.8, 25, 59.4).block(25, 55.3, 32.5, 59.4)  // roof: low, high, low
    .block(16.2, 54, 17.6, 56.8, { look: 'crust', hp: 26 }).block(31.4, 54, 32.5, 55.3, { look: 'crust', hp: 20 })
    .block(36, 50, 39, 66).ledge(33, 36, 58).ledge(4, 8.6, 57.4)
    .ledge(11, 15, 62.8).ledge(18, 24, 64.4).ledge(26.5, 31, 62.4).ledge(35.6, 43, 66, 66, { look: 'plate' })
    .prop('trace', 20.4, 55.3, { of: 'tally', w: 3.2, on: null, d: -2.5 }).prop('suit', 22.6, 54).prop('rope', 34.4, 66, { l: 7, d: .8 })
    .item(21, 55.4, '?').item(21, 67, 'A').item(34.4, 60, '?', { heal: 1 })
    .wave([1, 53, 15, 57], [['bulwark', 22, 54.1, { asleep: 1 }]])   // the strongroom: asleep over the best prize in the duct
    .wave([4, 57, 20, 68], [['iris', 16, 66.4], ['iris', 29, 66.4], ['platelet', 24, 64.6]])
    .wave([28, 52, 42, 70], [['hound', 40, 66.2, { wait: .3 }]]);

  // 5. THE PISTON WELL. Straight up between two walls; the strokes carry you.
  let b = 66;
  f = L.face(30, 60);
  f.ledge(-1, 8, b, b, { look: 'plate' }).point(4, b)
    .block(9, b - 7, 11.4, b + 12).block(21, b - 2, 23.4, b + 28)
    .ledge(11.4, 21, b + .6, b + .6, { look: 'plate' })
    .ledge(12.6, 16, b + 2.4, b + 2.4, { mv: { kind: 'lift', y: 7.6, period: 5 } }).ledge(17, 20, b + 9.4, b + 9.4, { mv: { kind: 'lift', y: 7, period: 5, phase: .5 } })
    .ledge(3, 9, b + 7).ledge(1, 7, b + 13).ledge(9, 14.6, b + 16.6).ledge(16, 21, b + 20).ledge(9, 15, b + 23.4)
    .ledge(20.6, 31, b + 28, b + 28, { look: 'plate' }).ledge(2, 7.4, b + 19.4).ledge(1, 8, b + 26.6)
    .prop('suit', 15.1, b + 14.1, { kind: 'hang' }).prop('rope', 15, b + 28, { l: 14 })
    .item(4, b + 21.6, 'A').item(5, b + 29, '?', { heal: 2 })
    .wave([8, b, 22, b + 8], [['mite', 13, b + 10], ['mite', 19, b + 12, { wait: .3 }]])
    // The cork: a platelet welds the shaft shut above you. Kill it and the roof comes down.
    .wave([1, b - 1, 21.4, b + 13], [['platelet', 10, b + 16.7, { cork: [[f.X(17.6), b + 19.2, f.X(21), b + 19.95], [f.X(14.3), b + 19.2, f.X(17.6), b + 19.95], [f.X(11), b + 19.2, f.X(14.3), b + 19.95]] }]])
    .wave([1, b + 18, 24, b + 28], [['bulwark', 26.8, b + 28.1, { asleep: 1 }], ['hound', 30, b + 28.2]])
    .say([8, b + 8, 24, b + 20], 'itch_4');

  // 6. UNDER THE KNEE. Wide decks and a proper line to break.
  b = 94;
  f = L.face(44, 60);
  f.ledge(-1, 14, b, b, { look: 'plate' }).point(4, b)
    .ledge(16.5, 30, b + 2.6, b + 4, { look: 'plate' }).ledge(6, 12, b + 4.4).ledge(14, 20, b + 7.6).ledge(22.5, 28, b + 9.6)
    .ledge(32.5, 45, b + 6, b + 6, { look: 'plate' }).block(36, b + 6, 39.6, b + 14).ledge(30, 35, b + 13).ledge(35.6, 45, b + 17.6, b + 19, { look: 'plate' })
    .ledge(16, 21.6, b + 13.4).bar(23, 30, b + 19).ledge(8, 14, b + 16.4)
    .prop('bed', 41.15, b + 6).prop('suit', 33.8, b + 6)
    .item(11, b + 18.4, 'B').item(33, b + 15, 'S')
    .wave([8, b - 1, 30, b + 10], [['carrier', 27, b + 5], ['platelet', 29, b + 4.2]])
    .wave([14, b + 6, 44, b + 16], [['phage', 33, b + 22], ['hound', 42, b + 8]])
    .wave([28, b + 14, 44, b + 26], [['bulwark', 38.6, b + 18.2], ['mast', 42, b + 18.6, { post: 1 }]]);

  // 7. THE LOOSE PLATES. Nothing here will hold you for long. Run.
  b = 113;
  f = L.face(48, 60);
  const loose = { loose: .55 };
  f.ledge(-1, 8, b, b, { look: 'plate' }).point(4, b)
    .ledge(10, 14, b + 1.4, b + 1.4, { ...loose, lead: 1 }).ledge(16.5, 20, b + 3.4, b + 3.4, loose).ledge(22.5, 26, b + 2, b + 2, loose).ledge(28.5, 32.5, b + 4.4, b + 4.4, loose)
    .ledge(17, 21, b + 8, b + 8, loose).ledge(23.4, 27, b + 10.4, b + 10.4, loose).ledge(11, 14.6, b + 6.2, b + 6.2, loose)
    .ledge(35, 40, b + 6.6).ledge(29.4, 33.4, b + 12.4, b + 12.4, loose).ledge(36, 40, b + 14.6, b + 14.6, loose).block(42, b + 4, 45, b + 19).ledge(41.6, 49, b + 19, b + 19, { look: 'plate' })
    .ledge(6, 40, b - 9, b - 9, { look: 'plate' }).ledge(7.8, 11.4, b - 5, b - 5, { look: 'plate' }).ledge(1.6, 6, b - 3.2, b - 3.2, { look: 'plate' })   // missed it: climb back, from light to light
    .prop('lantern', 10.6, b - .2, { l: .9 }).prop('lantern', 3.8, b - 1.6, { l: .9 })
    .prop('paint', 31, b - 5, { text: '<UP', w: 6, rot: .03, color: '#f2e6c8', lit: 1 }).prop('rope', 38, b + 14, { l: 7 }).prop('suit', 37, b + 6.6)
    .item(24.6, b + 13, '?').item(24, b - 6.6, '?', { heal: 1 })
    .wave([8, b, 26, b + 10], [['mast', 37.4, b + 6.7, { post: 1 }], ['ywing', 26, b + 14]])
    
    .wave([-1, b - 2, 9.6, b + 8], [['killer', 12.4, b + 1.5, { mode: 'first' }]]);   // the first try at making one of you. It falls, and shows you that these plates don't hold

  // 8. It has noticed.
  handArena(L, b + 19);

  L.ambient = { every: 6.5, spawn(run) {
    const p = run.p, side = run.rng.sign(), x = p.x + side * 19;
    if (run.path.bendBetween(p.x, x)) { run.addFoe(run.rng.chance(.5) ? 'ywing' : 'mite', p.x + side * run.rng.range(3, 8), p.y + 12); return; }
    const g = run.T.ground(x, p.y + 8);
    if (g && run.rng.chance(.65)) for (let i = 0; i <= run.diagnosis; i++) run.addFoe('mite', x + side * i, g.y + .1);
    else run.addFoe('ywing', x, p.y + 6);
  } };
  return L;
}
