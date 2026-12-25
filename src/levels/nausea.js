import { Level } from './kit.js';
import { tenantArena, ACID } from './arenas/tenant.js';
import { settle, above } from '../sim/foes/settle.js';
import { clamp, smooth } from '../core/math.js';
import { TUNE } from '../sim/player.js';

// NAUSEA. The gut: a drowned cathedral of everything it ever swallowed. Three
// things only this level does. What it swallowed floats, and is your ground. The
// walls squeeze, and the squeeze takes you with it. And it hiccups: everything
// loose jumps, you too, and if you jump on the beat you go twice as high.
// One beat for the whole gut: it heaves every 6.4 s, and on every second heave it swallows.
export const HIC = { every: 6.4, tell: 1.05, toss: 12.5, leap: 31, early: .17, late: .16 };
const LAKE = 187.6, PILLAR = 2.6, REACH = 6.5;
// The way out: a throat above the lake. y: how far above its roof it begins, and where its rings sit. The view builds it from this.
export const THROAT = { y: 4, rings: [9, 18, 27, 36, 45, 54], stay: 31, gone: 47 };
// The way in is another one like it, above the shore. mouth: how high up it lets go of you, and how high above that you come into the picture.
export const GULLET = { mouth: 18, from: 86, v: 24, pull: 14, top: 38 };
function pillar(L, x, y0, y1) {
  const at = Math.max(y0, y1 - REACH), b = (lo, hi, q) => L.blocks.push({ x0: x - PILLAR, x1: x + PILLAR, y0: lo, y1: hi, look: 'none', ...q });
  if (at > y0) b(y0, at, { slick: true }); b(at, y1 - .06, {});   // only the last few metres: nobody climbs past a whole storey out here
  L.floors.push({ x0: x - PILLAR, x1: x + PILLAR, y0: y1, y1, look: 'stone', pillar: true });
}
// Height along a rising floor given as [x0, y0, x1, y1].
export const slope = ([a, y0, b, y1]) => x => y0 + (y1 - y0) * clamp((x - a) / (b - a), 0, 1);

export function nausea() {
  const L = new Level('nausea', { title: 'NAUSEA', theme: 'gut', framed: true, rim: [1.15, .98, .66], gait: 0, bore: true, start: { x: 4, y: 0 }, enter: { dx: 0, dy: GULLET.from, t: 2.4 }, step, tick, push, danger, sunken, pools: [], floats: [], rings: [], plugs: [], trams: [], hicT: HIC.every, hics: 0 });
  let f;
  // Heights are local to a face: 0 is where you come in (Y above the shore). acid: how far below that the surface lies.
  const face = (w, turn, Y, acid, o) => {
    L.pools.push({ y: Y + acid, rest: Y + acid, to: Y + acid, v: 2 });
    const F = L.face(w, turn, { acid: Y + acid, ...o, y0: Y, y1: Y + o.h }), up = {}; for (const k of ['ledge', 'block', 'item', 'point', 'say', 'wave', 'bar', 'rungs', 'prop']) up[k] = F[k].bind(F);
    const box = b => [b[0], b[1] + Y, b[2], b[3] + Y];
    return Object.assign(F, {
      ledge(x0, x1, y0, y1 = y0, q = {}) { if (typeof y1 === 'object') { q = y1; y1 = y0; } up.ledge(x0, x1, y0 + Y, y1 + Y, q); return this; },
      block(x0, y0, x1, y1, q) { up.block(x0, y0 + Y, x1, y1 + Y, q); return this; },
      item(x, y, el, q) { up.item(x, y + Y, el, q); return this; }, point(x, y) { up.point(x, y + Y); return this; }, bar(x0, x1, y, q) { up.bar(x0, x1, y + Y, q); return this; }, prop(k, x, y, q) { up.prop(k, x, y + Y, q); return this; },
      say(b, id, q) { up.say(box(b), id, { ...q, after: Infinity }); return this; }, wave(b, foes, q) { up.wave(box(b), foes.map(([k, x, y, e]) => [k, x, y + Y, e]), q); return this; },
      // Something that floats. base: how far its top stands out of the acid.
      float(x0, x1, base, kind, q = {}) { this.ledge(x0, x1, acid + base, { look: 'none', loose: 99 }); L.floats.push({ n: L.floors.length - 1, i: this.i, kind, base, w: x1 - x0, bob: .16, phase: (x0 * .37 + base) % 1, list: (L.floats.length % 2 ? .13 : -.11) * (1 + (x0 * .7) % .5), ...q }); return this; },
      // A streetcar on its cables: a floor inside and a roof, swinging together.
      tram(x0, x1, y, mv, q = {}) { L.trams.push({ x0: this.X(x0), x1: this.X(x1), y: y + Y, mv, i: this.i, ...q }); return this.ledge(x0 + .5, x1 - .5, y, { look: 'none', mv }).ledge(x0, x1, y + 3.7, { look: 'none', mv }); },
      // The squeeze, upward: a ring of muscle shuts under you and carries you to the top.
      ring(x0, x1, y0, y1, q = {}) { this.ledge(x0, x1, y0, { look: 'none', loose: 99, ring: true }); L.rings.push({ n: L.floors.length - 1, i: this.i, a: y0 + Y, b: y1 + Y, x0: this.X(x0), x1: this.X(x1), v: 7, warn: 1.3, period: 2 * HIC.every, phase: 1.3 / (2 * HIC.every), spit: 19, ...q }); return this; },
      // And sideways: a plug that fills the passage from a to b. Get out of its way or go with it.
      plug(a, b, h, way, q = {}) { const y = slope(way), x0 = this.X(0); L.plugs.push({ i: this.i, a: this.X(a), b: this.X(b), h, floor: x => Y + y(x - x0), w: 2.6, v: 6.2, warn: 1.5, period: 2 * HIC.every, phase: 1.5 / (2 * HIC.every), ...q }); return this; },
    });
  };
  const W = { look: 'hulk' }, P = { look: 'planks' }, S = { look: 'stone' }, wall = { look: 'wall', slick: true };

  // 1. THE SWALLOW. A shore of wreckage, and the first few things that float.
  f = face(68, 60, 0, -2.7, { set: 'shore', h: 10 });
  f.block(-8, -18, 0, 26, wall)
    .ledge(-1, 9.4, 0, P).float(11.6, 17.6, 2.3, 'board').float(20.2, 24.8, 2.2, 'car')
    .ledge(27, 33.4, .6, 1.2, W).ledge(23.6, 27.4, 3.9, W).ledge(16.4, 21, 6.2, W)
    // Open water, and the last bus. It still has its lights on. It goes down at the end you stand on.
    .float(36, 49.6, 2.05, 'bus', { rock: .6, list: .1 }).float(52, 55.6, 1.7, 'board')
    .ledge(57.6, 62.6, 1.4, W).ledge(53, 57, 4.6, W).ledge(58.4, 62.4, 7.4, W).ledge(61.8, 73, 10, P)
    .item(22.4, 1.6, 'A').item(18.6, 8.2, '?', { heal: 1 }).item(45.7, 1.4, '?').point(31.8, 1.1)
    .say([-1, -1, 10, 6], 'nausea_1');

  // Something else is being swallowed. You're out of reach: watch what comes for it.
  f.wave([-1, -1, 12, 6], [['shoal', 13, 0, { pool: [f.X(9.8), f.X(26.6)] }], ['shoal', 15.4, 0, { pool: [f.X(9.8), f.X(26.6)] }], ['shoal', 18.6, 0, { pool: [f.X(9.8), f.X(26.6)] }], ['lodger', 10.6, 9, { skin: 'can', wait: .7, fall: 1 }]])
    .wave([11, -2, 27, 5], [['lodger', 30.6, 1.1, { skin: 'can' }]])   // the first one, alone, with its back to the acid
    .wave([31, -2, 57, 6], [['shoal', 35, 0, { pool: [f.X(33.8), f.X(57.2)] }], ['shoal', 42, 0, { pool: [f.X(33.8), f.X(57.2)] }], ['shoal', 49.4, 0, { pool: [f.X(33.8), f.X(57.2)] }], ['ywing', 50, 11, { wait: 1.6 }], ['ywing', 53, 12.4, { wait: 2 }]])   // open water is the fish's, and over the last bus there are gulls
    .wave([48, -2, 66, 9], [['lodger', 60.6, 1.6, { skin: 'tub' }], ['lodger', 60.4, 7.6, { skin: 'can', wait: .5 }], ['hound', 66, 10.2, { wait: 1.6 }]]);   // and somebody's waiting on the far shore

  // 2. THE STREETCARS. One floats, four hang. A shelf only a hiccup reaches.
  f = face(44, -90, 10, -4.4, { set: 'trams', h: 36 });
  f.point(3.2, 0)
    .float(8, 19.4, 1.1, 'tram', { bob: .14 }).float(8, 19.4, 4.8, 'tramroof', { bob: .14, with: 1 })
    .ledge(3.6, 8.4, 7.9, W)                                                                       // the hiccup shelf
    .tram(22.4, 34, -.4, { x: 2.2, period: 9 })
    .ledge(37.6, 42.4, 5.6, W).ledge(33.4, 37, 8.6, W)
    .tram(18.2, 30, 8.4, { x: -1.8, period: 11, phase: .3 })
    .ledge(11.4, 15.8, 14.2, W).ledge(5, 9.6, 17, W).ledge(11.6, 16, 19.8, W)
    .tram(18.6, 30.4, 17.6, { y: 1.2, period: 7 })
    .ledge(33.6, 38, 23.4, W).ledge(38.6, 43, 26.2, W).ledge(32.4, 36.6, 29, W)
    .tram(16.6, 29, 27.4, { x: 1.6, period: 10, phase: .6 }).ledge(10, 14.4, 30.6, W)
    .ledge(32.8, 50, 35, P)
    .item(7.1, 9.8, '?', { heal: 1 }).item(4.5, 9.7, 'S').item(24, 10.2, 'B').item(12, 32.4, 'R');

  f.wave([-1, -1, 20, 6], [['lodger', 28, -0.2, { skin: 'lamp' }], ['shoal', 21, 0, { pool: [f.X(5), f.X(43)] }], ['shoal', 27, 0, { pool: [f.X(5), f.X(43)] }], ['shoal', 33, 0, { pool: [f.X(5), f.X(43)] }], ['ywing', 30, 19, { wait: 1.8 }], ['ywing', 33, 20.4, { wait: 2.2 }]])   // the passenger: shove it out of the far door
    .wave([28, 4, 44, 14], [['lodger', 21.6, 8.6, { skin: 'lamp' }], ['lodger', 27, 8.6, { skin: 'can' }], ['lodger', 13.6, 14.4, { skin: 'tub', wait: 0.4 }], ['hound', 40.4, 5.8, { wait: .9 }]])   // it comes from behind, once you're on your way to the car
    .wave([4, 13, 20, 24], [['lodger', 22, 17.8, { skin: 'tub' }], ['lodger', 27.4, 17.8, { skin: 'can' }], ['carrier', 28, 22.6, { wait: .5 }], ['phage', 40.6, 26.4, { wait: .8 }]])   // somebody on the far side who can see into the car
    .wave([30, 21, 44, 34], [['lodger', 20, 27.6, { skin: 'lamp' }], ['lodger', 25.6, 27.6, { skin: 'tub' }], ['hound', 34.6, 29.2, { wait: .3 }], ['mast', 41.6, 35.2, { post: 1, wait: .6 }]]);

  // 3. THE GULLET. The walls shut below you and up you go. Lean out of the way of what's stuck in it.
  f = face(30, 90, 45, -6, { set: 'gullet', h: 39 });
  f.point(8, 0)
    .block(1.4, 5, 3.4, 55, wall).block(26.6, -9, 28.6, 38, wall)
    .ledge(3.4, 26.6, 0, { look: 'flesh' })
    .ring(3.4, 26.6, -4, 35.6)
    .ledge(3.4, 7.4, 4.6, W).ledge(21.6, 26.6, 3.2, W).ledge(12.4, 21, 7, W)
    .ledge(3.4, 10.3, 10.4, W).ledge(21.4, 26.6, 11.2, W).ledge(10.6, 17.3, 14, W)   // these reach far enough across to catch whoever misses higher up
    .block(17.4, 16.6, 26.6, 18, { look: 'wreck' }).ledge(3.4, 9.4, 17.6, W)
    .ledge(10.4, 14.6, 21.4, W).block(3.4, 24, 11.8, 25.4, { look: 'wreck' }).ledge(17.6, 22, 23.4, W)
    .ledge(21.8, 26.6, 27.4, W).ledge(13.8, 18.4, 30.2, W).ledge(5, 9.8, 32.6, W)
    .ledge(14, 18.6, 35.4, W).ledge(21.4, 35, 38, P)
    .item(5.4, 12.2, 'A').item(24.4, 20, '?', { heal: 1 }).item(7.4, 27.4, 'R');

  f.wave([3, -1, 27, 6], [['lodger', 16, 0.2, { skin: 'can' }], ['lodger', 24.6, 3.4, { skin: 'lamp', wait: 0.3 }]])   // they ride up with you
    .wave([3, 9, 27, 20], [['lodger', 12.4, 21.6, { skin: 'tub' }], ['lodger', 24, 27.6, { skin: 'can', wait: 0.3 }], ['hound', 13.6, 14.2, { wait: .4 }], ['phage', 15, 27, { wait: .6 }], ['mast', 7.4, 32.8, { post: 1, wait: .8 }]])   // the ring takes you up through its gas or past it
    .wave([3, 21, 27, 34], [['lodger', 16.4, 35.6, { skin: 'lamp' }], ['lodger', 24.6, 38.2, { skin: 'can' }], ['hound', 32, 38.2, { wait: .4 }]]);

  // 4. THE CHURCH. It ate that too. The bell still rings when it hiccups.
  f = face(46, -60, 83, -3.6, { set: 'church', h: 48 });
  f.point(4, 0)
    .ledge(4.8, 11, 0, S).float(13, 18.4, 2.9, 'pew').ledge(20.4, 28, 0, S).float(30, 35, 2.9, 'pew')
    .ledge(37, 43.4, .6, S).ledge(32.6, 36.6, 3.8, S)
    .ledge(12.6, 17, 3.2, S).ledge(3.4, 10.4, 6.2, S)
    .ledge(37.6, 43.6, 7, S).ledge(12.2, 16, 9.4, S)
    .ledge(18.6, 25.8, 12, { look: 'ring', mv: { x: 3, period: 8 } })                              // the chandelier
    .ledge(31.4, 36.2, 10.2, S).ledge(33, 41, 14.6, S)
    .ledge(9.4, 14.6, 15.2, S).ledge(3.4, 7.8, 18.2, S).ledge(27, 31.4, 17.6, S)
    .ledge(9, 13.8, 21.2, S).ledge(15.6, 29, 23.6, S)
    .ledge(32, 37, 26, S).ledge(8.6, 13.4, 26.8, S).ledge(38.6, 43.4, 29, S)
    .ledge(15.4, 19.6, 29.8, S).ledge(31.4, 36, 32, S).ledge(22, 28.4, 32.6, S)
    .ledge(9.6, 14, 33, S).ledge(3.4, 8, 36, S).ledge(9.8, 15, 39, S).ledge(17, 26, 41.4, S)       // the bell hangs over this one
    .ledge(38.4, 43.4, 35, S).ledge(31.6, 36.4, 38, S).ledge(28.6, 33, 44, S)
    .ledge(35.6, 54.7, 47, S)
    .item(24, 1.8, 'B').item(40.6, 8.8, '?', { heal: 1 }).item(5.6, 20, 'S').item(26, 25.4, '?').item(5.4, 37.8, '?', { heal: 1 })
    .point(22, 23.6).point(41, 47)   // and the landing before the passage
    .say([14, 22, 32, 31], 'nausea_3');

  f.wave([-1, -1, 20, 5], [['shoal', 14, 0, { pool: [f.X(11.2), f.X(36.8)] }], ['shoal', 17, 0, { pool: [f.X(11.2), f.X(36.8)] }], ['shoal', 31, 0, { pool: [f.X(11.2), f.X(36.8)] }], ['shoal', 33, 0, { pool: [f.X(11.2), f.X(36.8)] }], ['lodger', 24.6, 0.2, { skin: 'tub' }]])
    .wave([2, 5, 44, 12], [['lodger', 22, 12.2, { skin: 'lamp' }], ['phage', 29.4, 17.8, { wait: .7 }]]).wave([2, 14, 44, 22], [['mast', 34.6, 26.2, { post: 1 }]])
    .wave([2, 25, 44, 33], [['lodger', 24.6, 32.8, { skin: 'lamp' }], ['ywing', 14, 42, { wait: .8 }], ['ywing', 33, 43, { wait: 1.2 }]]).wave([2, 34, 44, 43], [['lodger', 20, 41.6, { skin: 'tub' }], ['bulwark', 44.6, 47.2, { wait: .3 }]]);   // the verger: he holds the only door, and it has an edge
  // Those who live here are few and far apart. The rest come in one at a time (see visitors):
  // three of the titan's own, a long way from home, then a phage.
  L.guests = [['hound', 38, 5, 14], ['hound', 35, 10, 22], ['hound', 11, 24, 34], ['phage', 30, 30, 45]].map(([k, x, a, b]) => ({ k, x: f.X(x), a: 83 + a, b: 83 + b }));

  // 5. THE PASSAGE. It climbs toward a light. When the light goes out, the squeeze is coming
  // down from there: up into a niche. Each is a step higher than the last, and nearer the way out.
  const way = [8.6, 0, 34, 4.2], floor = slope(way);
  f = face(42, 90, 130, -3.4, { set: 'passage', h: 9, ramp: way, niches: [[12.6, 16.2], [20, 23.6], [27.4, 31]] });
  for (let k = 0; k < 5; k++) { const a = 8.6 + k * 5.08, b = a + 5.08; f.ledge(a, b, floor(a), floor(b), { look: 'none' }).block(a, -8, a + 2.54, floor(a) - .06, { look: 'none' }).block(a + 2.54, -8, b, floor(a + 2.54) - .06, { look: 'none' }); }
  { let x = 9.6; for (const [a, b] of [...L.faces[4].niches, [34]]) { f.block(x, floor(a) + 3.05, a, 44, { look: 'flesh', slick: true }); x = b; if (b) { const y = floor((a + b) / 2) + 3.15; f.ledge(a, b - 1.2, y, { look: 'none', loose: 99, fold: true }).block(a, y + 3.5, b, 44, { look: 'flesh', slick: true }); } } }
  f.plug(33, 9.4, 2.95, way).ledge(33.8, 39, 4.2, W).ledge(38, 48, 6, P)
    .item(14.4, 5.8, '?', { heal: 1 }).item(29.2, 8.3, 'A');

  f.wave([3, -1, 16, 9], [['lodger', 18.6, 1.9, { skin: 'can' }], ['lodger', 25.6, 3.1, { skin: 'lamp' }]])   // when the squeeze comes, they come first
    .wave([-11, -1, 30, 10], [['lodger', 29.2, 6.8, { skin: 'can' }]])   // at home before you're round the corner: nobody appears in a niche you're looking at
    .wave([26.6, 0, 38, 12], [['hound', 40.4, 6.3], ['hound', 45, 6.3, { wait: .7 }]]);   // two at the way out, the second a step behind, and they stay there until you've nearly made it

  // 6. THE RISING. It isn't well. Stay on the raft.
  f = face(34, -90, 136, -5.6, { set: 'rising', h: 51 });
  f.point(4.4, 0)
    .block(1.6, 6, 3.4, 66, wall).block(30.6, -14, 32.4, 46.9, wall).block(-1, -26, 3.4, -.5, wall)
    .float(10.6, 23.4, 4.6, 'raft', { bob: .16, heavy: 1 });
  { // Ledges up both sides, too far apart to climb: the raft is the way, they're for whoever wants to come aboard.
    // And three lids of crust across the middle, to shoot through before you're under them.
    for (const [a, b, y] of [[25, 30.6, 8.8], [3.4, 8.6, 11.2], [3.4, 8.2, 16.6], [25.4, 30.6, 21.6], [3.4, 8.4, 27.4], [25.4, 30.6, 31.4], [3.4, 8.4, 38.2]]) f.ledge(a, b, y, W);
    for (const [a, b, y] of [[12.6, 21, 13.4], [9.6, 16.4, 23.2], [16.4, 23.6, 23.2], [11, 17, 33.4], [17, 23, 33.4]]) f.block(a, y, b, y + 1.2, { look: 'crust', hp: 60, lid: true });
  }
  f.ledge(9.8, 14.4, 41, W).ledge(16.4, 21.6, 44.2, W).ledge(23.4, 55.4, 47, P).point(27, 47)   // out, and saved, before the corner; and round it the pier runs on for two seconds
    .item(5.6, 13, '?', { heal: 1 }).item(28, 23.4, 'B').item(28, 33.2, 'S')
    .wave([9, -1, 31, 8], [], { do: run => rise(run) });

  f.wave([9, -1, 31, 8], [['shoal', 9, 0, { pool: [f.X(3.8), f.X(30)] }], ['shoal', 13, 0, { pool: [f.X(3.8), f.X(30)] }], ['shoal', 21, 0, { pool: [f.X(3.8), f.X(30)] }], ['shoal', 26, 0, { pool: [f.X(3.8), f.X(30)] }], ['lodger', 27.6, 9, { skin: 'can', wait: 0.4 }], ['lodger', 5.8, 11.4, { skin: 'tub', wait: 2 }]])   // the raft passes their ledges, and they jump aboard. Something under you is hungry
    .wave([3, 9, 31, 19], [['lodger', 5.6, 16.8, { skin: 'lamp' }], ['lodger', 27.8, 21.8, { skin: 'lamp', wait: 1.2 }], ['phage', 16, 27, { wait: 1.5 }]])
    .wave([3, 19, 31, 30], [['lodger', 13.6, 24.6, { skin: 'tub' }], ['lodger', 5.8, 27.6, { skin: 'lamp', wait: 1 }], ['hound', 27.8, 31.6, { wait: 2.4 }]])   // it jumps aboard as the raft comes by
    .wave([3, 30, 31, 45], [['lodger', 5.8, 38.4, { skin: 'tub' }], ['lodger', 18.6, 44.4, { skin: 'lamp', wait: 0.5 }], ['hound', 28, 47.2, { wait: 1 }], ['ywing', 12, 49, { wait: 1.4 }], ['ywing', 23, 50, { wait: 1.8 }]]);

  // 7. THE LIGHTHOUSE. Nothing attacks here. Something looks.
  f = face(56, 90, 183, -4, { set: 'vista', h: 6 });
  f.ledge(24, 28, 1.6, 2, W).float(30.4, 35, 4.4, 'car').float(38.2, 43.2, 5.8, 'boat')
    .ledge(45, 55.4, 4.6, P)
    .item(11, 3.2, '?').item(26, 3.8, '?').item(50, 6.6, '?', { heal: 3 })
    .say([15, 0, 30, 8], 'nausea_2').point(49, 4.6);

  // Where one sea ends and a higher one begins stands a pillar. It looks like ground, so it
  // is ground: a capstone to stand on, just out of the acid, and a side you can climb.
  { let x = 0; L.faces.forEach((a, i) => { x += a.w; const b = L.faces[i + 1], next = b ? L.pools[i + 1].rest : LAKE - ACID; if (b?.set === 'rising') return; pillar(L, x, L.pools[i].rest - 4, next + .6); }); }

  // Every so often the hiccup shakes one loose somewhere above you.
  L.ambient = { every: 6.5, spawn(run) {
    const p = run.p, i = run.path.face(p.x).i; if (!L.hics || i < 1 || i > 4 || i === 3 && around(run) > 1 || run.foes.filter(f => !f.dead && f.k === 'lodger' && Math.abs(f.y - p.y) < 14).length > 2) return;
    const x = p.x + clamp(p.vx * .5, -4, 4) + run.rng.range(-3, 3), g = run.T.ground(x, p.y + 1.5); if (run.path.bendBetween(p.x, x) || !g || p.y - g.y > 5) return;
    const y = above(run, x, g.y); if (y !== null) run.addFoe('lodger', x, y);
  } };

  // 8. THE LAKE. Somebody lives here. The ground is the Tenant's own: see arenas/tenant.js.
  const Y = LAKE; L.pools.push({ y: Y - ACID, rest: Y - ACID, to: Y - ACID, v: 2 });
  L.map = tenantArena(L, Y, 0, { set: 'lake', acid: Y - ACID, y0: Y, y1: Y + 34 }); L.roof = Y + 34; L.hic = hic; L.exit = { x: L.map.exit, y: Y, how: 'script' }; L.map.exit = 0;   // nobody walks out of here
  L.waves.push({ box: [L.map.x0 - 6, Y - 3, L.map.x0 + 12, Y + 12], foes: [['lodger', L.map.x0 + 3.4, Y + .2, { skin: 'can', shy: 1 }]] });   // it was only looking at the ferry
  return L;
}

// ------------------------------------------------------------------ the hiccup
// Everything loose jumps. Called by the clock, or by whoever fights in here.
export function hic(run, power = 1) {
  const L = run.level, p = run.p; L.hicT = HIC.every; L.hics++; L.hicAt = run.time;
  toss(p, power);
  for (const q of L.floats) q.vy += (q.heavy ? 4 : 7) * power;
  for (const f of run.foes) if (!f.part && !f.dead && f.on && f.jolt !== false) { f.vy = 8 * power; f.on = null; f.stun = Math.max(f.stun || 0, .3); }
  for (const c of run.pickups) if (!c.cap && !c.heal) c.vy += 9 * power;
  run.emit('hic', { x: p.x, y: p.y, power }); run.shake(p.x, p.y, .55 * power);
}
// Standing, you're thrown. Jump on the beat and it's a leap. Crouch or hold on to something and nothing happens.
function toss(p, power = 1) {
  p.hicT = 0;
  if (p.st === 'air' && p.cutable && p.stT < HIC.early && p.vy > 9) { p.vy = HIC.leap * Math.sqrt(power); p.cutable = false; p.leapt = true; return; }
  if (!p.on || p.crouch || p.st !== 'ground') return;
  p.vy = HIC.toss * power; p.on = null; p.st = 'air'; p.stT = 0; p.cutable = false; p.coyote = HIC.late; p.air = 1; p.airDash = 1; p.hicT = HIC.late;
}
const late = (p, dt) => { if (!(p.hicT > 0)) return; p.hicT -= dt; if (p.vy > 20 && p.st === 'air' && p.cutable) { p.vy = HIC.leap; p.cutable = false; p.hicT = 0; p.leapt = true; } };
// So a planner (the bot) knows the beat as well as you do.
function push(fake, dt, t) {
  const L = this, p = fake.p; late(p, dt); if (L.hicHold || L.hicAt === undefined) return;
  const due = L.due; if (t >= due && t - dt < due) toss(p);
}

// ------------------------------------------------------------------ what floats
// A float is a spring on the acid. It sinks a little under you and tips to your side.
export function kick(run, q, vy) { q.vy += vy; }
function bob(run, L, dt) {
  // Before a hiccup everything sinks, as if it held its breath.
  const T = run.T, p = run.p, t = run.time, sink = L.hicHold || L.out ? 0 : .5 * smooth(HIC.tell, .1, L.hicT);
  for (const q of L.floats) {
    const f = q.f, on = p.on === f; if (q.off) { f.live = false; continue; }
    const base = q.with ? L.floats[L.floats.indexOf(q) - q.with].y + q.lift : L.pools[q.i].y + q.base + Math.sin((t / 3.4 + q.phase) * 6.283) * q.bob - (on ? q.heavy ? .12 : .3 : 0) - (q.heavy ? sink * .6 : sink);
    if (on && !q.on) q.vy -= Math.min(4, 1.2 + Math.abs(p.fell || 0) * .1) * (q.heavy ? .3 : 1); q.on = on;
    if (q.with) { q.dy = base - q.y; q.y = base; q.tip = L.floats[L.floats.indexOf(q) - q.with].tip; }
    else {
      const e = base - q.y, a = Math.max(-62, Math.min(60, e * (e < 0 ? 60 : 30))) - q.vy * (e < -.4 ? .2 : 3.4); q.vy += a * dt; q.dy = q.vy * dt; q.y += q.dy;
      const m = (f.x0 + f.x1) / 2, side = on ? clamp((p.x - m) / (q.w / 2), -1, 1) : 0, want = (q.heavy ? .3 : 1) * q.list - side * (q.rock ?? (q.heavy ? .1 : .26)) + .05 * Math.sin((t / 4.7 + q.phase) * 6.283); q.tv = (q.tv || 0) + ((want - q.tip) * (q.rock ? 9 : 22) - (q.tv || 0) * (q.rock ? 2.6 : 4)) * dt; q.tip += q.tv * dt;
    }
    const h = T.height(f, p.x); f.y0 = q.y - q.tip; f.y1 = q.y + q.tip; const h2 = T.height(f, p.x); f.dy = on ? h2 - h : q.dy;
    // Coming up under his boots it takes him along; it never passes through him.
    if (!on && p.on !== f && p.drop !== f && h2 > h && p.x > f.x0 && p.x < f.x1 && p.y >= h - .02 && p.y < h2 && p.vy <= q.vy && ['air', 'ground'].includes(p.st)) { p.y = h2 + .002; p.vy = Math.min(p.vy, 0); }
  }
}

// ------------------------------------------------------------------ the squeeze
// Where a squeeze is at time t: null while it rests, u (0 to 1) while it gathers, at once it goes.
export function squeeze(q, t) {
  const len = Math.abs(q.b - q.a), s = ((t / q.period + q.phase) % 1 + 1) % 1 * q.period, n = Math.floor(t / q.period + q.phase);
  if (s < q.warn) return { n, u: s / q.warn, at: q.a };
  const d = (s - q.warn) * q.v; return d < len ? { n, u: 1, go: true, at: q.a + Math.sign(q.b - q.a) * d } : null;
}
function rings(run, L) {
  const p = run.p, T = run.T;
  for (const q of L.rings) {
    const f = q.f, s = squeeze(q, run.time), y = s?.go ? s.at : q.a, was = f.y0;
    if (s && !s.go && q.told !== s.n) { q.told = s.n; run.emit('squeezeTell', { x: (q.x0 + q.x1) / 2, y: q.a, i: q.i }); }
    if (!s?.go) { if (f.live) { f.live = false; f.dy = 0; if (p.on === f) { p.on = null; p.st = 'air'; p.stT = 0; p.vy = q.spit; p.cutable = false; p.air = 1; p.airDash = 1; } run.emit('squeezeEnd', { x: (q.x0 + q.x1) / 2, y: was, i: q.i }); } f.y0 = f.y1 = q.a; continue; }
    if (!f.live) { f.live = true; f.y0 = f.y1 = q.a; run.emit('squeeze', { x: (q.x0 + q.x1) / 2, y: q.a, i: q.i }); }
    f.dy = y - f.y0; const old = f.y0; f.y0 = f.y1 = y;
    // It shuts under your feet, whatever you were standing on.
    if (!(run.time < q.past) && p.x > q.x0 && p.x < q.x1 && p.st !== 'recover' && p.st !== 'down' && p.y >= old - .3 && p.y <= y + .02 && p.on !== f) { p.y = y + .005; if (p.vy < q.v) { p.on = f; p.vy = 0; if (p.st !== 'dash') p.st = 'ground'; p.air = 1; p.airDash = 1; } }
    // Something in the way scrapes you off, whole width of you, and the ring goes on without you: it must not pick you up again and press you into it.
    if (p.on === f && [-p.hw, 0, p.hw].some(d => T.solid(p.x + d, p.y + p.h + .12))) { p.drop = f; p.on = null; p.st = 'air'; p.vy = -4; q.past = run.time + .5; }
    for (const e of run.foes) if (!e.part && !e.dead && e.on && e.on !== f && e.x > q.x0 && e.x < q.x1 && e.y >= old - .2 && e.y <= y + .02) { e.y = y + .01; e.vy = 9; e.on = null; e.stun = Math.max(e.stun || 0, .4); }
  }
}
// What anybody can see coming (for the bot): the plug, from the moment it starts to gather.
function danger(run, x, y, t) {
  for (const q of this.plugs) { if (x < q.b - 3 || x > q.a + 3 || !squeeze(q, run.time)) continue; const f = q.floor(x); if (y < f - 1 || y > f + q.h + .5) continue; const s = squeeze(q, run.time + t); if (s?.go && Math.abs(x - s.at) < q.w / 2 + .9) return .7; }
  return 0;
}
// Lies in the acid of another storey: from up here nobody should see it hang in the sea (view/shots.js asks).
function sunken(run, c) { const i = run.path.face(run.p.x).i, j = run.path.face(c.x).i; return j !== i && c.y < this.pools[i].y - .3; }
// It isn't in the terrain: it takes hold of whoever is in the way and brings them along.
function plugs(run, L) {
  const T = run.T, p = run.p;
  for (const q of L.plugs) {
    const s = squeeze(q, run.time), mouth = { x: q.a, y: q.floor(q.a) + q.h / 2, i: q.i, side: true };
    if (s && !s.go && q.told !== s.n) { q.told = s.n; run.emit('squeezeTell', mouth); }
    const o = q.o ||= { x0: 0, x1: 0, live: false }; o.live = !!s?.go; if (o.live) { o.x0 = s.at - q.w / 2; o.x1 = s.at + q.w / 2; q.y0 = q.floor(s.at); q.y1 = q.y0 + q.h; }   // the sound follows this
    if (!s?.go) { if (q.on) { q.on = false; run.emit('squeezeEnd', { ...mouth, x: q.b, y: q.floor(q.b) + 1 }); } continue; }
    if (!q.on) { q.on = true; run.emit('squeeze', mouth); }
    const x = s.at, f = q.floor(x), dir = Math.sign(q.b - q.a), hit = (o, w) => Math.abs(o.x - x) < q.w / 2 + w && o.y < f + q.h - .5 && o.y + o.h > f + .1;
    if (hit(p, p.hw) && p.st !== 'recover' && p.st !== 'down') { const nx = x + dir * (q.w / 2 + p.hw), y = q.floor(nx); p.x = nx; if (T.solid(nx, p.y + p.h) || p.y < y) { p.y = y + .01; p.vy = 0; } if (p.vx * dir < 0) p.vx = 0; if (p.st === 'dash') { p.st = 'air'; p.stT = 0; } p.shoved = run.time; }
    for (const e of run.foes) if (!e.part && !e.dead && e.k !== 'iris' && hit(e, e.w * .5)) { e.x = x + dir * (q.w / 2 + e.w * .5); e.y = Math.max(e.y, q.floor(e.x)); e.stun = Math.max(e.stun || 0, .25); }
  }
}

// ------------------------------------------------------------------ the acid
// One surface to a face. to: where it's headed, v: how fast.
function acid(run, L, dt) {
  const p = run.p, i = run.path.face(p.x).i;
  L.pools.forEach((q, k) => { if (q.y !== q.to) { const d = q.to - q.y, s = q.v * dt; q.y = Math.abs(d) < s ? q.to : q.y + Math.sign(d) * s; } });
  const a = L.pools[i].y; (run.tide ||= { y: a, v: 0, surge: 0 }).y = a; run.tide.v = 0; run.tide.max = a;   // the engine burns and throws you, and the bot keeps clear
  // Whoever falls in is gone, and so is whoever sits still while it climbs over them. The fish live here.
  for (const f of run.foes) if (!f.part && !f.dead && f.y < L.pools[run.path.face(f.x).i].y - .5 && (!f.fly && f.vy < 0 || f.k === 'phage' && L.pools[run.path.face(f.x).i].y > f.y + 1)) { f.dead = f.lost = true; run.emit('acidEat', { x: f.x, y: L.pools[run.path.face(f.x).i].y, k: f.k }); }
  for (const c of run.pickups) if (!c.cap && !c.heal) { const y = L.pools[run.path.face(c.x).i].y + .5; if (c.y < y) { c.y = y; c.vy = Math.max(c.vy, 2.5); if (c.loose) c.seek = true; } }   // a cell you lost doesn't lie about in there behind the furniture: it spits that back as well
}
// It can't stand the taste of you. It spits you on to the nearest firm thing, leaning the way
// you're steering, never straight up over the hole you fell in. Half a second, then you fly yourself.
function spit(run, L) {
  const p = run.p, a = run.tide; if (!a || p.st !== 'air' || p.y !== a.y || p.vy < 20) return;
  p.cutable = false;   // a throw is no jump: letting go of the button must not cut it short, or he falls straight back in
  for (const c of run.pickups) if (c.loose && c.t < .05) c.seek = true;   // it spits out your cell as well: that comes after you, wherever you land. The burn is price enough
  // While it rises, a ledge about to go under is no place to be put: only what floats, or stands well clear.
  const G = TUNE.gravity, T = run.T, pool = L.pools[run.path.face(p.x).i], clear = pool.y < pool.to - .5 ? 4 : .15, find = () => { let best = null, cost = 1e9;
    for (const f of T.floors) { if (!f.live || f.ring || f.x1 < p.x - 13 || f.x0 > p.x + 13) continue; const m = Math.min(.8, (f.x1 - f.x0) / 2), x = clamp(p.x, f.x0 + m, f.x1 - m), y = T.height(f, x), dy = y - a.y, dx = x - p.x;
      if (dy < (f.loose ? .15 : clear) || dy > 11 || T.solid(x, y + .9) || T.solid(p.x + dx * .5, Math.max(y, a.y + 3) + .9)) continue;
      const c = Math.abs(dx) + (L.lean && Math.abs(dx) > .5 ? dx * L.lean > 0 ? -3 : 9 : 0) + (dy > 3.5 ? 1.5 : 0) + Math.max(0, dy - 4.7) * 2; if (c < cost) { cost = c; best = { x, y }; } }
    return best; };
  // Out of reach of an ordinary throw it throws harder. And if there's nothing at all, back to where he last stood.
  const best = find() || { x: p.safe.x, y: p.safe.y }, dy = best.y - a.y; if (Math.abs(best.x - p.x) > 16 || dy > 12) return;
  if (dy > 4.7) p.vy = Math.max(p.vy, Math.sqrt(2 * G * (dy + 1.2)));
  L.spit = { x: best.x, end: run.time + (p.vy + Math.sqrt(Math.max(0, p.vy ** 2 - 2 * G * (best.y - a.y)))) / G, free: run.time + .5 };
}
function flung(run, L, input) {
  const p = run.p, s = L.spit; L.lean = Math.sign(input.x || 0); if (!s) return;
  if (p.on || p.st !== 'air' || run.time > s.end || (L.lean && run.time > s.free)) { L.spit = null; return; }
  p.vx = clamp((s.x - p.x) / Math.max(.05, s.end - run.time), -15, 15);
}
// The stomach fills. Quick while you're well above it, never faster than a raft can be ridden.
function rise(run) { const q = run.level.pools[5]; if (q.up) return; q.up = true; q.to = q.rest + 41.6; q.v = 1.6; run.emit('flood', { y: q.y }); run.shake(run.p.x, run.p.y, .7); }

// The raft goes through a lid whether you've shot it open or not. Be on it, not under it.
function lids(run, L) {
  const p = run.p, q = L.pools[5]; if (!q.up) return; const raft = L.floats.find(f => f.kind === 'raft'); if (!raft) return;
  for (const b of run.T.lids ||= run.T.blocks.filter(o => o.lid)) { if (!b.live || b.x1 < raft.f.x0 || b.x0 > raft.f.x1) continue;
    const under = p.on === raft.f && p.x > b.x0 - .3 && p.x < b.x1 + .3 && p.y + 1.72 > b.y0;
    if (under) { run.hurt(1, p.x, p.y + 2, 'crush'); if (p.st !== 'down') { p.y = Math.min(p.y, b.y0 - 1.75); p.vy = 0; } }
    if (under || raft.y > b.y0 - .1) run.crack(b, 999); }
}

// How many are after you right now, in the picture or just outside it. Fish don't count, they stay in the acid.
function around(run) { let n = 0; for (const f of run.foes) if (!f.dead && !f.part && f.k !== 'shoal' && Math.abs(f.x - run.p.x) < 16 && Math.abs(f.y - run.p.y) < 12) n++; return n; }
// The church has room for a crowd, and that's the trouble with it. Whoever's next waits until
// there's at most one round you, and a while after the last one. Never two of a kind. Climb past, and they've missed you.
function visitors(run, L, dt) {
  const p = run.p, q = L.guests[0]; if ((L.guestT = (L.guestT || 0) - dt) > 0 || !q || run.over || p.y < q.a || run.path.face(p.x).i !== 3) return;
  if (p.y > q.b) { L.guests.shift(); return; }
  const y = around(run) < 2 && !run.foes.some(f => !f.dead && f.k === q.k) ? above(run, q.x) : null; L.guestT = y === null ? .3 : 3.5; if (y === null) return;
  run.addFoe(q.k, q.x, y); L.guests.shift();
}

// Gulls. The only ones down here who don't need a floor: two at a time, over open water, wherever
// you hang about in the air. (Not the director's trickle: it counts the fish, and never comes to it.)
const SKY = [1, 3, 5];
function gulls(run, L, dt) {
  const p = run.p, F = run.path.face(p.x); if ((L.gullT = (L.gullT ?? 7) - dt * (1 + run.heat * .35)) > 0 || run.boss || run.over || run.won) return; L.gullT = 1;
  if (!SKY.includes(F.i) || F.i === 5 && !L.pools[5].up || around(run) > 2 || run.foes.some(f => !f.dead && f.k === 'ywing' && Math.abs(f.y - p.y) < 25)) return;
  L.gullT = 9; for (const s of [-1, 1]) run.addFoe('ywing', clamp(p.x + s * 5, F.x0 + 2, F.x1 - 2), p.y + 13 + s);
}

// Swallowed. Two seconds of red gullet going by, ring after ring, before it lets go of you above the acid. He
// doesn't fall faster and faster, so the clock of his arrival (sim/leave.js) is set to where he is. Once you've
// seen it, a new start begins at its mouth.
function swallow(run, L, dt) {
  const a = run.arrival, G = GULLET, H = a.E.dy; if (L.sunk === undefined) { L.sunk = run.flags.sunk ? G.mouth + 5 : H; L.sink = run.flags.sunk ? G.top : G.v; run.flags.sunk = true; L.gulps = THROAT.rings.map(y => G.mouth + y).filter(y => y < L.sunk).reverse(); }
  L.sink = Math.min(G.top, L.sink + G.pull * dt); L.sunk = Math.max(0, L.sunk - L.sink * dt); a.t = a.T * Math.sqrt(1 - L.sunk / H) - dt + (L.sunk ? 0 : 1e-3);
  while (L.gulps.length && L.sunk < L.gulps[0] + 5) { const y = L.gulps.shift(); run.emit('squeeze', { x: a.s.x, y: a.s.y + y }); run.shake(a.s.x, a.s.y + L.sunk, .22); }
  run.stay = { x: a.s.x, y: a.s.y + (L.sunk > G.mouth + 3 ? L.sunk - 10 : 0) };
}

function step(run, input, dt) {
  const L = this, p = run.p, T = run.T; if (run.arrival) swallow(run, L, dt);
  if (!L.began) { // flags outlive a death; this fight starts over
    L.began = true; run.flags.tenant = null; L.lake = L.pools[7]; L.hicAt = 0; L.due = run.time + HIC.every;
    for (const q of L.floats) { q.f = T.floors[q.n]; q.y = q.f.y0; q.vy = q.tip = 0; } L.floats.forEach((q, k) => { if (q.with) q.lift = q.base - L.floats[k - q.with].base; });
    for (const q of L.rings) { q.f = T.floors[q.n]; q.f.live = false; }
  }
  // On a second try nobody sits right beside you.
  if (!run.director.homes && run.checkpoint.i >= 0) for (const w of run.director.waves) if (w.foes) w.foes = w.foes.filter(q => q[0] !== 'lodger' || Math.abs(q[1] - p.x) > 7 || Math.abs(q[2] - p.y) > 3);
  settle(run); visitors(run, L, dt); gulls(run, L, dt); p.fell = p.vy;
  // The line that reels you in after fifteen metres of falling isn't needed where there's a floor to land on.
  if (!run.boss) { let low; if (p.y < p.safe.y - 8) { const g = T.ground(p.x, p.y, .5); if (g && g.y > L.pools[run.path.face(p.x).i].y) low = g.y - 2; } run.arenaKill = low; }
  // Down out of the mouth, all the way, on to what's left of a pier. Everything near by feels it.
  if (!L.landed && !run.arrival) { if (run.checkpoint.i >= 0 || run.time > 4) L.landed = true; else if (p.on) { L.landed = true; run.emit('plunge', { x: p.x, y: L.pools[0].y }); run.shake(p.x, p.y, .6); for (const q of L.floats) if (q.i === 0 && q.f.x0 < p.x + 26) q.vy -= 3.4; } }
  // The beat.
  if (!L.hicHold && !L.out) { const was = L.hicT; L.hicT -= dt; if (was > HIC.tell && L.hicT <= HIC.tell) run.emit('hicTell', { x: p.x, y: p.y }); if (L.hicT <= 0) { const over = L.hicT; hic(run); L.hicT += over; } }
  L.due = run.time + L.hicT; late(p, dt); flung(run, L, input);
  if (p.leapt) { p.leapt = false; run.emit('hicLeap', { x: p.x, y: p.y }); }
  // Nothing is too high once there are heads to bounce on. The way out opens when the Tenant is dead.
  if (run.boss?.k === 'tenant' && run.flags.tenant !== 'dead' && !L.out && p.st !== 'recover' && p.y > L.roof - 6) { p.y = L.roof - 6; p.vy = Math.min(p.vy, 0); }
  acid(run, L, dt); bob(run, L, dt); lids(run, L); rings(run, L); plugs(run, L);
  if (L.out) { // one enormous hiccup, and it's rid of you: up through the roof, head over heels, and into its throat, where every ring opens just in time
    L.out += dt; run.top = Math.max(run.top, p.y + 3);   // being thrown is no climb: it earns nothing, and it doesn't change what you are
    if (L.out > .9 && !run.out?.gone) { const up = p.y - L.roof - THROAT.y, x = L.map.x0 + 30; p.on = null; p.st = 'air'; p.grace = 1; p.vy = 42; p.vx = clamp((x - p.x) * 3, -16, 16); if (p.spin <= 0) p.spin = .42;
      for (const y of THROAT.rings) if (up > y - 5 && !(L.rung >= y)) { L.rung = y; run.emit('squeeze', { x, y: L.roof + THROAT.y + y }); run.shake(x, p.y, .22); }
      if (up > 0) run.won = true; if (up > THROAT.stay) run.stay ||= { x, y: L.roof + THROAT.y + THROAT.stay }; if (up > THROAT.gone && run.out) run.out.gone = true; }
    return { x: 0, y: 0 };
  }
}
// The titan waits until you can listen: feet on something, nobody going for you. It asks
// for less as it waits, and after three seconds it says it anyway. And once you've heard a line, it's said:
// dying doesn't make it say it again.
function speak(run, L, dt) {
  const p = run.p, heard = run.flags.nausea ||= {};
  if (L.saying) { L.saying.t += dt; if (run.over) L.saying = null; else if (L.saying.t > 3) { heard[L.saying.id] = true; L.saying = null; } }
  if (run.over || L.saying) return;
  const calm = p.on && p.hurtT <= 0 && !run.foes.some(f => !f.dead && f.token && Math.abs(f.x - p.x) < 15 && Math.abs(f.y - p.y) < 10) && !run.bolts.some(b => Math.abs(b.x - p.x) < 8 && Math.abs(b.y - p.y) < 6);
  for (const q of L.lines) { if (q.said || heard[q.id]) continue; const b = q.box; if (q.wait === undefined) { if (p.x < b[0] || p.x > b[2] || p.y < b[1] || p.y > b[3]) continue; q.wait = q.still = 0; }
    q.wait += dt; q.still = calm ? q.still + dt : 0; if (q.still > .25 || q.wait > 1 && calm || q.wait > 2 && p.on || q.wait > 3) { q.said = true; L.saying = { id: q.id, t: 0 }; run.emit('say', { id: q.id }); return; } }
}
function tick(run, dt) {
  const L = this; spit(run, L); speak(run, L, dt);
  if (run.flags.tenant === 'dead' && !L.out && run.p.st !== 'down' && run.p.st !== 'recover') { L.out = 1e-4; run.boss = null; run.emit('hicTell', { x: run.p.x, y: run.p.y, big: true }); }
}
