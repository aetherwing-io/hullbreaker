import { Level, RIM } from './kit.js';
import { callLift } from '../sim/leave.js';

// RASH. Inside the knee. In through the torn plate, along a crawlway, up the
// gearworks, out of a flood, past something enormous working, then up the last
// shaft with a Macrophage eating it behind you. Everything in here strokes,
// slams and turns on the walk: G is one step of the titan.
const G = 7.6;
export const MAW = { x0: 3.2, x1: 28.8, y0: 172, valves: [207.6, 238.1], lid: 268, top: 271.5, perch: 274.5 }; // the boss shaft

export function rash() {
  const L = new Level('rash', { title: 'RASH', theme: 'knee', framed: true, seen: .35, rim: RIM, gait: G, start: { x: 5, y: 0 }, enter: { door: true, dx: -1.7, deep: 2.3, t: .85 }, tick, crushers: [], wheels: [] });
  let f;
  const face = (w, turn, o) => Object.assign(L.face(w, turn, o), {
    // A gear with n pedals to stand on. It turns with run.time, so the picture and the pedals agree.
    wheel(x, y, r, n, w, mv) {
      L.wheels.push({ x: this.X(x), y, r, n, mv });
      for (let i = 0; i < n; i++) this.ledge(x - w / 2, x + w / 2, y, y, { look: 'pedal', mv: { kind: 'wheel', r, phase: i / n, ...mv } });
      return this;
    },
    // A hammer: waits, slams to within a duck of the deck, sits, climbs back.
    hammer(x0, x1, stop, travel, phase) {
      this.block(x0, stop + travel, x1, stop + travel + 4.4, { look: 'hammer', slick: true, mv: { kind: 'piston', y: -travel, period: G, phase } });
      L.crushers.push({ b: L.blocks.length - 1 }); return this;
    },
  });

  // 1. THE TEAR. Last of the daylight. The plate is peeled back like a tin lid.
  f = face(36, 90, { set: 'tear', y0: 0, y1: 10 });
  f.block(-8, -18, 0, 22, { slick: true })
    .ledge(-1, 11.5, 0, 0, { look: 'plate' }).ledge(14, 20, 2.4).ledge(8, 13, 5.2).ledge(16, 22.5, 7.2, 8, { look: 'rib' })
    .ledge(21, 34, -1, -1, { look: 'plate' }).ledge(25.5, 42, 9, 9, { look: 'plate' })
    .prop('wayIn', 3.2, 0).prop('suit', 30.6, -1)
    .item(28, 1.2, 'A')
    .wave([15, -2, 26, 12], [['killer', 18, 7.6, { mode: 'arms' }]]);                        // both arms on the same side, out of the wall where you just were

  // 2. THE CRAWLWAY. Duck, climb, drop, climb. A platelet is closing it up.
  f = face(48, -90, { set: 'crawl', y0: 9, y1: 24 });
  f.block(5.6, 1, 18, 9, { look: 'flesh' }).block(3.4, 11.8, 14.6, 20, { look: 'flesh' })      // floor, roof
    .block(2.2, 11.8, 3.4, 44, { look: 'liner', slick: true })                                   // the door frame
    .block(8.4, 10.4, 10.6, 11.8, { look: 'valve' })                                             // duck
    .block(18, 1, 30, 17, { look: 'flesh' }).block(16.6, 20.1, 34, 44, { look: 'flesh' })        // up and over
    .block(3.4, 23.6, 16.6, 44, { look: 'flesh' })                                               // roof of the hidden nook
    .block(30, 1, 44.4, 9.8, { look: 'flesh' }).block(34, 13.6, 41, 44, { look: 'flesh' })       // the drop, the low room
    .block(41, 28, 46.3, 44, { look: 'flesh', slick: true })
    .block(44.4, 1, 46.3, 24, { look: 'flesh' }).ledge(46.2, 56, 24, 24, { look: 'plate' })
    .prop('suit', 5.4, 20).prop('lamp', 13, 11.7).prop('lamp', 24, 20).prop('lamp', 38, 13.5).prop('lamp', 32, 20, { hue: 'red' }).prop('lamp', 9, 23.5)
    // Whoever came this way before you left lights. Some are nearly done.
    .prop('lamp', 6.2, 11.7, { flicker: true }).prop('lamp', 15.7, 23.5).prop('lamp', 19.4, 20).prop('lamp', 28.4, 20, { flicker: true })
    .prop('lamp', 34.9, 13.5, { flicker: true }).prop('chain', 42.4, 28, { l: 8.6, d: -1.4 }).prop('lamp', 42.4, 19.6, { d: -1.4 }).prop('lamp', 45, 27.9, { flicker: true })
    .item(9.4, 21.6, 'S').item(12.6, 21.6, '?', { heal: 2 })
    .item(40, 11.6, 'R').item(42.6, 18.4, '?', { heal: 1 })
    .wave([4, 8, 9, 12], [['mite', 15, 9.2], ['mite', 17, 14, { wait: 1 }]])
    .wave([14, 14, 24, 20], [['platelet', 31.6, 17.6, { wait: .2 }], ['iris', 32, 14.6, { mode: 'orb' }]])
    .wave([22, 16, 34, 21], [['bulwark', 38, 9.9, { asleep: -1 }]])                              // it dozes on its feet and fills the low room: lure it into the pit, go over
    .wave([40, 9, 45, 18], [['mite', 43, 27, { wait: .8 }]])
    .say([5, 8, 20, 18], 'rash_1');

  // 3. THE GEARWORKS. It opens. Ride the wheel, the piston, run the hammers.
  f = face(44, 90, { set: 'gears', y0: 24, y1: 62 });
  f.point(4, 24)
    .ledge(10, 15, 20.4).ledge(17, 23, 18).ledge(25, 43.2, 21)                                                       // a net, for the first try. It ends before the corner: round there is nothing
    .block(42.7, 21, 43, 22.1, { look: 'rail', slick: true })
    .wheel(18, 30, 6.4, 6, 4.2, { period: 18, dir: 1 }).ledge(16.4, 19.6, 30.2, 30.2, { look: 'hubcap' })
    .ledge(27, 35.5, 34.6, 34.6, { look: 'plate' }).point(28.6, 34.6)                                             // halfway: from here it's the piston, not the wheel again
    .block(35.6, 30, 39, 34.4, { look: 'piston', mv: { kind: 'lift', y: 9.8, period: G, phase: .1 } })            // the decks reach right up to it: no slit to fall through
    .ledge(39.1, 42.4, 38.4).ledge(27, 35.5, 44.6, 44.6, { look: 'plate' })
    .ledge(7.5, 27.4, 45.6, 45.6, { look: 'plate' })
    .hammer(20.6, 23.8, 46.5, 5.6, .03).hammer(13.6, 16.8, 46.5, 5.6, .36)
    .wheel(9, 53.2, 5, 6, 3, { period: G / 2, n: 6, dir: -1, at: .1 })
    .ledge(14, 20.6, 59.4).bar(21.6, 30.2, 64.4).ledge(31.4, 49, 62, 62, { look: 'plate' })
    .ledge(23, 28, 55.4)
    .prop('suit', 28.6, 34.6).prop('chain', 24.6, 60, { l: 15, d: -1.6 }).prop('chain', 5.4, 44, { l: 13, d: -2 })
    .item(18, 38.6, 'B').item(41, 40.4, '?', { heal: 1 }).item(25.4, 57.2, 'A')
    .wave([6, 22, 24, 38], [['ywing', 26, 40], ['ywing', 29, 41, { wait: 1.4 }]])
    .wave([24, 32, 36, 40], [['iris', 31, 39.4], ['hound', 33, 35, { wait: 1.2 }]])
    .wave([26, 43, 40, 50], [['platelet', 11, 46, { wait: .2 }]])
    .wave([4, 45, 13.2, 52], [['bulwark', 18.7, 46.4], ['iris', 18.7, 54.6, { wait: 1.6 }]])          // it drops in behind you, between the hammers, with one still to get past
    .wave([12, 58, 30, 68], [['mast', 40, 62.2], ['ywing', 36, 70, { wait: 1 }]]);

  // 4. THE GREAT WHEEL. A proper line to break, then up the side of it.
  f = face(42, -90, { set: 'wheel', y0: 62, y1: 88 });
  L.kick = [f.X(5), f.X(14.5), 62];   // where FLAK's shot straight down is worth knowing: the hint comes here and nowhere else (ui/teach.js)
  f.point(3.4, 62)
    // Pedals come down past the end of the deck, sweep under and lift you to the landing on the far side.
    // Miss, and there's a gantry under the wheel. It costs you the climb back, not armor.
    .ledge(5, 22.2, 62, 62, { look: 'plate' }).ledge(14.6, 20, 65.4).ledge(8.2, 12.8, 69.2)      // and a way up the old side ledges
    .ledge(19, 47.5, 58.8, 58.8, { look: 'plate' })
    .wheel(29.4, 71.4, 8.4, 8, 4.4, { period: 21, dir: 1 }).ledge(27.6, 31.2, 71.6, 71.6, { look: 'hubcap' })
    .ledge(10.6, 17.4, 73.2, 74.2, { look: 'rib' }).ledge(3.2, 8.4, 76.4).block(2, 66, 3.4, 79).ledge(10, 15, 80)
    .ledge(33.4, 40, 80.6).ledge(37.4, 41.4, 83.5).ledge(35.6, 50, 86.4, 86.4, { look: 'plate' })
    .prop('rope', 12.4, 80, { l: 11, d: .5 }).prop('suit', 6.8, 76.4).prop('chain', 21.6, 88, { l: 16, d: -1.4 })
    .item(6.4, 63.4, 'B', { keep: 1 }).item(9.4, 63.4, 'R', { keep: 1 })   // both of them make FLAK, whatever he came with. Its shot straight down is the short way up to the ledge over it, and one straight up clears that first
    .item(5.6, 78.4, '?', { heal: 2 }).item(12.6, 82, 'S').item(29.4, 72.5, 'R').item(38.4, 82.2, '?', { heal: 1 })
    .wave([4, 60, 14, 70], [['platelet', 18, 63], ['mast', 29.4, 71.8, { post: 1 }], ['mite', 28.2, 72, { den: 1, size: 1 }], ['mite', 30.6, 72, { den: 1, size: .72 }], ...[9.8, 11.2].map(x => ['mite', x, 69.4, { den: 2, yard: 1.1, wake: 3, size: 1 }])])
    .wave([14, 60, 30, 74], [['phage', 36, 81, { wait: .4 }], ['hound', 13, 75, { wait: 1.4 }]])
    .wave([18, 70, 40, 82], [['bulwark', 43, 86.8, { asleep: 1 }], ['ywing', 38, 90, { wait: .6 }]])
    .wave([4, 72, 18, 84], [['carrier', 13, 80.4]])
    .say([22, 76, 40, 90], 'rash_2');

  // 5. THE FLOOD, FIRST HALF. Three ways up; one of them only looks good.
  f = face(32, -90, { set: 'shaft', y0: 86, y1: 122 });
  f.point(3, 86.4)
    .block(1.7, 91, 3.4, 128, { look: 'liner', slick: true }).block(28.4, 78, 30.3, 122, { look: 'liner', slick: true })
    .ledge(16.4, 28.4, 85.2).ledge(10.4, 15.6, 88.8).ledge(17.4, 22.4, 91).ledge(23.8, 28.4, 93.2)
    .ledge(4.4, 9, 91.8).ledge(10.4, 15.4, 94.6)
    .block(19.6, 97, 24, 106, { look: 'duct' })
    .ledge(3.8, 8.6, 97.4).ledge(10.6, 15.6, 100).ledge(3.8, 8.6, 102.8).ledge(10.6, 16.4, 105.4)
    .block(3.4, 110.6, 9.8, 115.4, { look: 'flesh' })                                            // the way that only looks good
    .ledge(11.6, 17, 108.6, 108.6, { mv: { x: 3.4, period: G / 2 } })
    .ledge(12, 18.4, 111.6)
    .block(9.8, 113.8, 17, 115.4, { look: 'crust', hp: 55 }).block(17, 113.8, 23.6, 115.4, { look: 'crust', hp: 55 })
    .ledge(24.4, 28.4, 110.4)
    .ledge(10.6, 15.6, 115.4).ledge(17.4, 22, 117.6).ledge(22.6, 27.4, 120).ledge(28.3, 40, 122, 122, { look: 'plate' })
    .prop('lamp', 6.6, 110.5).prop('lamp', 26, 107, { hue: 'cyan' }).prop('chain', 17.4, 124, { l: 18, d: -1.8 })
    .item(6.2, 107.8, 'B').item(13, 102, '?')   // on the way up. It hung over the right-hand shaft, and that one only looks like a way
    .wave([-2, 80, 9, 92], [], { do: run => flood(run, 73.5) })
    .wave([8, 87, 28, 97], [['hound', 13, 95], ['mite', 26, 100, { wait: .6 }]])
    .wave([3, 97, 28, 108], [['iris', 14, 111.8], ['ywing', 24, 112, { wait: .3 }], ['platelet', 25.6, 108, { wait: .2 }]])
    .wave([3, 108, 28, 117], [['iris', 21.6, 122.4, { mode: 'orb' }], ['bulwark', 38.6, 122.4, { asleep: 1 }]]);

  // 6. THE FLOOD, SECOND HALF. The drowned wheel, three pipes, the hatch.
  f = face(32, 90, { set: 'shaft', y0: 122, y1: 165 });
  f.point(3.4, 122)
    .block(1.7, 126.6, 3.4, 170, { look: 'liner', slick: true }).block(28.4, 112, 30.3, 165, { look: 'liner', slick: true })
    .ledge(8.6, 12.6, 124.2).wheel(15.4, 131.6, 6, 6, 3.3, { period: 11, dir: -1 }).ledge(13.8, 17, 131.8, 131.8, { look: 'hubcap' })
    .ledge(21, 25, 126.2).ledge(24.4, 28.4, 129.2)
    .ledge(20.6, 24, 132.4).ledge(24.8, 28.4, 135.4).ledge(3.4, 7.6, 135.4).ledge(20.6, 25, 138.4).ledge(8, 21, 140.8, 140.8, { look: 'plate' })
    .block(8.6, 144.6, 11.8, 156.4, { look: 'duct' }).block(16.6, 144.6, 19.8, 154.4, { look: 'duct' })
    .block(3.4, 154.2, 8.6, 156, { look: 'crust', hp: 80 })                                      // the capped pipe
    .ledge(22.8, 27.6, 143.7).ledge(21, 24.6, 146.6).ledge(24.8, 28.4, 149.6).ledge(20.6, 24, 152.4)
    .ledge(10, 17.4, 159.4, 159.4).ledge(19.6, 25, 162).ledge(3.4, 7.6, 160.4).ledge(28.3, 42, 165, 165, { look: 'plate' })
    .prop('lamp', 6, 154.1, { hue: 'red' }).prop('lamp', 14.2, 143.6, { d: -2.4 }).prop('lamp', 24, 156, { d: -2.4 }).prop('rope', 22.4, 162, { l: 8, d: .4 }).prop('trace', 13.6, 162.5, { of: 'hands', w: 2.4, d: -2.9 })
    .item(5.6, 137.4, 'A').item(5.4, 162.2, '?', { heal: 1 }).item(18.6, 142.6, '?', { heal: 1 })
    .wave([-2, 119, 9, 127], [], { do: run => flood(run, 109) })
    .wave([6, 123, 28, 136], [['ywing', 22, 140, { wait: .5 }], ['iris', 25.6, 134]])
    .wave([3, 137, 28, 144], [['phage', 26, 156], ['mast', 11, 141.2, { post: 1 }], ['hound', 25, 139, { wait: 1.6 }]])
    .wave([3, 143, 28, 156], [['carrier', 22, 154]]);

  // 7. THE BALCONY. Nothing attacks here. Look.
  f = face(38, -90, { set: 'vista', y0: 165, y1: 172 });
  f.point(12.4, 167.4)
    .ledge(10, 19.4, 167.4, 167.4, { look: 'plate' }).ledge(18.6, 30.2, 169.8, 169.8, { look: 'plate' }).ledge(29.4, 46, 172, 172, { look: 'plate' })
    .prop('suit', 35.2, 172, { flip: 0 }).prop('suit', 37, 172).prop('rope', 28.6, 172, { l: 6.6, d: .8 })
    .item(14, 169.4, '?').item(25, 171.8, '?').item(32.4, 174, '?', { heal: 3 })
    .say([18, 168, 28, 174], 'rash_3').point(33, 172);

  // 8. THE THROAT OF IT. Every ledge here is food.
  f = face(32, 0, { set: 'maw', y0: 172, y1: MAW.top });
  const food = (a, b, y, o) => f.ledge(a, b, y, y, { look: 'food', hp: 1, ...o });
  f.block(1.6, 176.6, MAW.x0, 277, { look: 'liner', slick: true }).block(MAW.x1, 160, 30.4, 277, { look: 'liner', slick: true });
  food(8, 28.8, 172, { look: 'lid' }); f.ledge(8, 24, 100, 100, { look: 'none', hp: 1, tongue: true });
  // Rows three metres apart. A few solid pipes run through it all the way up.
  const rows = ['.xx..xx.', 'x..xx..x', '.xx...xx', 'xx..xx..', '..xx..xx', 'x..xx.x.'], w = (MAW.x1 - MAW.x0) / 8;
  for (let r = 0, y = 175.2; y < MAW.lid - 7; r++, y += 3.05) {
    const s = rows[r % rows.length], up = (r * 7 % 5) * .12;
    for (let i = 0; i < 8; i++) if (s[i] === 'x') { let j = i; while (s[j + 1] === 'x') j++; food(MAW.x0 + i * w + .15, MAW.x0 + (j + 1) * w - .15, y + up, r % 10 === 9 ? { tough: true } : {}); i = j; }
  }
  // Two valves shut the shaft. You make a stand under each until it tears it open to get at you.
  MAW.valves.forEach((y, i) => { for (const s of [0, 1]) f.block(s ? 16 : MAW.x0, y, s ? MAW.x1 : 16, y + 1, { look: 'bulkhead', slick: true, hp: 1e9, valve: i, half: s }); });
  f.block(MAW.x0, MAW.lid, MAW.x1, MAW.lid + 1.8, { look: 'hatch', hp: 1e9 })
    // Nothing grabs these. They go all at once, when it comes through them for the last time.
    .ledge(MAW.x0 + 1, 11.4, MAW.lid - 5.4, MAW.lid - 5.4, { look: 'plate', hp: 1, crown: true }).ledge(20.6, MAW.x1 - 1, MAW.lid - 5.4, MAW.lid - 5.4, { look: 'plate', hp: 1, crown: true }).ledge(13, 19, MAW.lid - 3, MAW.lid - 3, { look: 'plate', hp: 1, crown: true })
    .ledge(4, 28, MAW.top, MAW.top, { look: 'plate', hp: 1, crown: true }).ledge(8.4, 23.6, MAW.perch, MAW.perch, { look: 'plate' })
    .item(6, 203, '?', { heal: 2 }).item(26, 213, '?').item(16, 231, '?', { heal: 2 }).item(9, 243, '?').item(24, 248, '?', { heal: 2 })
    .wave([4.5, 171, 29, MAW.lid], [], { boss: 'macrophage', x: f.X(0), door: [f.X(-5), 172], cans: [[24, 189], [13.6, 199.5], [18.4, 199.5], [16, 214], [13.6, 229], [18.4, 229]].map(([x, y]) => [f.X(x), y]) });

  f.prop('lift', 12.4, MAW.perch); L.liftX = f.X(12.4);

  L.ambient = { every: 9.5, spawn(run) {
    if (run.flags.maw === 'dead') return;   // it's over: nobody comes any more
    const p = run.p, side = run.rng.sign(), x = p.x + side * run.rng.range(5, 11), F = run.path.face(p.x);
    if (run.level.faces[F.i].set === 'vista' || run.path.bendBetween(p.x, x) || x < 2) return;
    const g = run.T.ground(x, p.y + 11), firm = g && g.y > p.y - 5 && !run.T.solid(x, g.y + .5);
    // One at a time, and never the same kind twice running.
    const l = ['platelet', 'mite', 'hound', 'phage', 'mast'].filter(k => k !== run.visitor && (firm || k === 'phage') && !(run.tide && k === 'mast'));
    run.addFoe(run.visitor = l.length ? run.rng.pick(l) : 'ywing', x, firm ? g.y + .3 : p.y + 9);
  } };
  return L;
}

// The coolant comes up behind you, in heaves, four to each step the titan takes, and holds still between them.
// Where the next heave will end glows on the wall as soon as the last one is over (line): so one sees how high, and when.
// It hunts you, not the clock: far with every heave while you're well clear, a little once it's at your heels.
// Each time it gets you it drains back, further every time, and for a while it only throws you (spare).
const HEAVE = G / 4, SWELL = .8, KEEP = 7.5, REST = 1.6, SPARE = 3.2;
function flood(run, y) {
  if (run.tide) return; const p = run.p, to = p.y - 3.4;
  run.tide = { y, v: 0, max: 163.2, surge: 0, step: run.titan.step, got: 0, ebb: 0, line: to, t: HEAVE - 1.1, go: 0, spare: 0, high: y, show: 2, from: p.y, stood: p.y };
  run.emit('flood', { y }); run.shake(p.x, p.y, .9);
  // It comes up once before you have to be out of its way. A crab doesn't make it, and you see what it does to one.
  const F = run.path.face(p.x), f = run.addFoe('mite', F.x0 + (p.y > 100 ? 18.6 : 9.3), p.y + 10, { size: 1 });
  if (f) { f.keep = true; f.touch = 0; f.ghost = true; f.flees = (r, q, dt) => { q.on = null; q.vx = 0; q.vy = Math.max(q.vy - 30 * dt, -15); q.y += q.vy * dt; }; }
}
// How far a heave goes: a little at your heels, more the further behind it is, and never so little that you're rid of it (KEEP).
function reach(gap) { let g = gap; for (let i = 0; i < 10; i++) { const u = Math.min(1, Math.max(0, (g - 4) / 8)); g -= (.57 + u * 3.4 + Math.max(0, g - 12) * .5) * HEAVE / 10; } return Math.max(gap - g, gap - KEEP); }

function tick(run, dt) {
  const L = run.level, p = run.p, T = run.T, q = run.tide;
  if (!L.began) { L.began = true; run.flags.day = false; run.flags.maw = null; }   // flags outlive a death; this fight starts over
  if (q) {
    if (q.step !== run.titan.step) { q.step = run.titan.step; q.surge = 1; run.emit('surge', { x: p.x, y: q.y }); }
    q.surge = Math.max(0, q.surge - dt / 1.1); q.spare = Math.max(0, q.spare - dt); if (p.on) q.stood = p.y; q.high = Math.max(q.high, q.y);
    if (p.y === q.y && p.st === 'air' && q.ebb <= 0) { q.got++; q.ebb = 1; q.go = 0; q.line = null; if (!q.spare) q.spare = SPARE; run.emit('ebb', { x: p.x, y: q.y }); }   // it has just thrown you
    q.v = 0;
    if (q.ebb > 0) { q.ebb -= dt; q.v = p.y - q.y > 18 ? 0 : -6 - 2 * Math.min(4, q.got); if (q.ebb <= 0) q.t = -REST; }
    else {
      q.t += dt; if (q.t >= 0 && q.go <= 0 && q.line === null && q.y < q.max) { q.line = Math.min(q.max, q.y + (q.show > 0 && p.y < q.from + 2 ? .4 : reach(Math.max(q.stood, p.y - 1) - q.y))); q.show--; }
      if (q.t >= HEAVE - SWELL && q.go <= 0 && q.line !== null) { q.go = SWELL; run.emit('heave', { x: p.x, y: q.y, to: q.line }); }
      if (q.go > 0) { q.v = Math.max(0, q.line - q.y) / Math.max(dt, q.go); q.go -= dt; if (q.go <= 0) { q.line = null; q.t = 0; } }
    }
  }
  // Once it's dead there's nothing left to climb down there. Fall, and the line brings you back, no charge.
  if (L.hold && p.y < L.hold.y - 9 && p.st !== 'recover' && p.st !== 'down') { p.safe = { ...L.hold }; p.from = { x: p.x, y: p.y }; Object.assign(p, { st: 'recover', stT: 0, vx: 0, vy: 0, on: null, hurtT: 0 }); run.emit('reel', { x: p.x, y: p.y }); }
  // Out of the top, with the hatch shut on it. The old lift comes down for him. What the thing
  // dropped is his to take first: he has left once he stands at the lift, or after a while by himself.
  if (run.flags.maw === 'dead' && !run.won) {
    const x = L.liftX, w = run.lift; L.over = (L.over || 0) + dt; if (L.over > .8) { run.far = L.puffed ? 0 : 21; callLift(run, x, MAW.perch); L.exit = { x, y: MAW.perch, how: 'lift' }; }
    if (run.flags.arms === 'left' && !L.puffed && L.over > .5) { L.puffed = true; run.addFoe('killer', x + 11.6, MAW.perch, { mode: 'puffed', y: MAW.perch - 1.7, to: x }); }   // whom you left behind in the first room. It's late
    L.waits = w?.st === 'here' && w.t > w.T + .8 && p.on && Math.abs(p.x - x) < 1.1 && Math.abs(p.y - MAW.perch) < .4 ? (L.waits || 0) + dt : 0;
    if (L.waits > .3 || w?.st === 'here' && L.over > 9 && p.on && p.y > MAW.lid + 1) run.won = true;
  }
  // Hammers. Everything under one gets flattened, theirs or ours.
  for (const c of L.crushers) {
    const o = T.blocks[c.b], v = o.dy / dt, was = c.v || 0; c.v = v;
    const u = ((run.time / o.mv.period + o.mv.phase) % 1 + 1) % 1, warn = u > .4 - .85 / o.mv.period && u < .4;
    if (warn && !c.warn) run.emit('hammerTell', { b: o, x: (o.x0 + o.x1) / 2, y: o.y0 }); c.warn = warn;
    if (was < -4 && v > -1) { run.emit('hammerSlam', { x: (o.x0 + o.x1) / 2, y: o.y0 + o.py, w: o.x1 - o.x0 }); run.shake((o.x0 + o.x1) / 2, o.y0 + o.py, .35); }
    if (v < -5) for (const f of run.foes) if (!f.dead && !f.part && f.x > o.x0 - f.w * .3 && f.x < o.x1 + f.w * .3 && f.y + f.h > o.y0 + o.py && f.y < o.y1 + o.py) run.strike(f, 400, 'R', { x: f.x, y: f.y + f.h, vx: 0, vy: v * 2, rail: true });
  }
}
