import { Level } from './kit.js';
import { tenantArena, ACID } from './arenas/tenant.js';
import { clamp, smooth } from '../core/math.js';

// NAUSEA. The gut: a drowned cathedral of everything it ever swallowed. Three
// things only this level does. What it swallowed floats, and is your ground. The
// walls squeeze, and the squeeze takes you with it. And it hiccups: everything
// loose jumps, you too, and if you jump on the beat you go twice as high.
export const HIC = { every: 6.4, tell: 1.05, toss: 12.5, leap: 31, early: .17, late: .16 };
export function nausea() {
  const L = new Level('nausea', { title: 'NAUSEA', theme: 'gut', gait: 0, start: { x: 4, y: 0 }, step, tick, push, pools: [], floats: [], rings: [], plugs: [], trams: [], hicT: HIC.every, hics: 0 });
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
      say(b, id, q) { up.say(box(b), id, q); return this; }, wave(b, foes, q) { up.wave(box(b), foes.map(([k, x, y, e]) => [k, x, y + Y, e]), q); return this; },
      // Something that floats. base: how far its top stands out of the acid.
      float(x0, x1, base, kind, q = {}) { this.ledge(x0, x1, acid + base, { look: 'none', loose: 99 }); L.floats.push({ n: L.floors.length - 1, i: this.i, kind, base, w: x1 - x0, bob: .16, phase: (x0 * .37 + base) % 1, list: (L.floats.length % 2 ? .13 : -.11) * (1 + (x0 * .7) % .5), ...q }); return this; },
      // A streetcar on its cables: a floor inside and a roof, swinging together.
      tram(x0, x1, y, mv, q = {}) { L.trams.push({ x0: this.X(x0), x1: this.X(x1), y: y + Y, mv, i: this.i, ...q }); return this.ledge(x0 + .5, x1 - .5, y, { look: 'none', mv }).ledge(x0, x1, y + 3.7, { look: 'none', mv }); },
      // The squeeze, upward: a ring of muscle shuts under you and carries you to the top.
      ring(x0, x1, y0, y1, q = {}) { this.ledge(x0, x1, y0, { look: 'none', loose: 99, ring: true }); L.rings.push({ n: L.floors.length - 1, i: this.i, a: y0 + Y, b: y1 + Y, x0: this.X(x0), x1: this.X(x1), v: 7, warn: 1.3, period: 8.4, phase: 0, spit: 19, ...q }); return this; },
      // And sideways: a plug that fills the passage from a to b. Get out of its way or go with it.
      plug(a, b, y0, y1, q = {}) { L.plugs.push({ i: this.i, a: this.X(a), b: this.X(b), y0: y0 + Y, y1: y1 + Y, w: 2.6, v: 8.6, warn: 1.4, period: 8.2, phase: 0, ...q }); return this; },
    });
  };
  const W = { look: 'hulk' }, P = { look: 'planks' }, S = { look: 'stone' }, wall = { look: 'wall', slick: true };

  // 1. THE SWALLOW. A shore of wreckage, and the first few things that float.
  f = face(68, 60, 0, -2.7, { set: 'shore', h: 10 });
  f.block(-8, -18, 0, 26, wall)
    .ledge(-1, 9.4, 0, P).float(11.6, 17.6, 2.3, 'board').float(20.2, 24.8, 2.2, 'car')
    .ledge(27, 33.4, .6, 1.2, W).ledge(23.6, 27.4, 3.9, W).ledge(16.4, 21, 6.2, W)
    // Open water: three low floats and nothing else.
    .float(36.2, 40.8, 1.7, 'board').float(43.4, 48, 1.6, 'boat').float(50.6, 55.2, 1.7, 'board')
    .ledge(57.6, 62.6, 1.4, W).ledge(53, 57, 4.6, W).ledge(58.4, 62.4, 7.4, W).ledge(61.8, 73, 10, P)
    .item(22.4, 1.6, 'A').item(18.6, 8.2, '?', { heal: 1 }).item(45.7, 1.4, '?')
    .say([-1, -1, 10, 6], 'nausea_1');

  // Something else is being swallowed. You're out of reach: watch what comes for it.
  f.wave([-1, -1, 12, 6], [['shoal', 13, 0, { pool: [f.X(9.8), f.X(47)] }], ['shoal', 15.4, 0, { pool: [f.X(9.8), f.X(47)] }], ['shoal', 18.6, 0, { pool: [f.X(9.8), f.X(47)] }], ['lodger', 10.6, 9, { skin: 'can', wait: 0.9 }]])
    .wave([11, -2, 27, 5], [['lodger', 30.6, 1.1, { skin: 'can' }]])   // the first one, alone, with its back to the acid
    .wave([27, -1, 48, 7], [['lodger', 38, 5.4, { skin: 'bell' }], ['lodger', 44, 7.8, { skin: 'can', wait: 0.5 }], ['shoal', 41, 0, { pool: [f.X(33.6), f.X(47.4)] }], ['shoal', 46, 0, { pool: [f.X(33.6), f.X(47.4)] }]]);   // open acid, low floats, and nothing to throw them unless you keep one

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
    .item(6, 9.8, '?', { heal: 2 }).item(4.6, 9.7, 'S').item(24, 10.2, 'B').item(7, 18.8, '?', { heal: 1 }).item(12, 32.4, 'R');

  f.wave([-1, -1, 20, 6], [['lodger', 28, -0.2, { skin: 'lamp' }], ['shoal', 21, 0, { pool: [f.X(5), f.X(43)] }], ['shoal', 27, 0, { pool: [f.X(5), f.X(43)] }], ['shoal', 33, 0, { pool: [f.X(5), f.X(43)] }]])   // the passenger: shove it out of the far door
    .wave([28, 4, 44, 14], [['lodger', 21.6, 8.6, { skin: 'lamp' }], ['lodger', 27, 8.6, { skin: 'can' }], ['lodger', 13.6, 14.4, { skin: 'bell', wait: 0.4 }]])
    .wave([4, 13, 20, 24], [['lodger', 22, 17.8, { skin: 'bell' }], ['lodger', 27.4, 17.8, { skin: 'can' }], ['carrier', 28, 22.6, { wait: .5 }]])
    .wave([30, 21, 44, 34], [['lodger', 20, 27.6, { skin: 'lamp' }], ['lodger', 25.6, 27.6, { skin: 'bell' }], ['hound', 34.6, 29.2, { wait: .3 }]]);

  // 3. THE GULLET. The walls shut below you and up you go. Lean out of the way of what's stuck in it.
  f = face(30, 90, 45, -6, { set: 'gullet', h: 39 });
  f.point(8, 0)
    .block(1.4, 5, 3.4, 55, wall).block(26.6, -9, 28.6, 38, wall)
    .ledge(3.4, 26.6, 0, { look: 'flesh' })
    .ring(3.4, 26.6, -4, 35.6)
    .ledge(3.4, 7.4, 4.6, W).ledge(21.6, 26.6, 3.2, W).ledge(12.4, 17, 7, W)
    .ledge(3.4, 8, 10.4, W).ledge(21.4, 26.6, 11.2, W).ledge(10.6, 15.4, 14, W)
    .block(17.4, 16.6, 26.6, 18, { look: 'wreck' }).ledge(3.4, 7.6, 17.6, W)
    .ledge(10.4, 14.6, 21.4, W).block(3.4, 24, 11.8, 25.4, { look: 'wreck' }).ledge(17.6, 22, 23.4, W)
    .ledge(21.8, 26.6, 27.4, W).ledge(13.8, 18.4, 30.2, W).ledge(5, 9.8, 32.6, W)
    .ledge(14, 18.6, 35.4, W).ledge(21.4, 35, 38, P)
    .item(5.4, 12.2, 'A').item(24.4, 20, '?', { heal: 1 }).item(7.4, 27.4, 'R');

  f.wave([3, -1, 27, 6], [['lodger', 16, 0.2, { skin: 'can' }], ['lodger', 24.6, 3.4, { skin: 'lamp', wait: 0.3 }]])   // they ride up with you
    .wave([3, 9, 27, 20], [['lodger', 12.4, 21.6, { skin: 'bell' }], ['lodger', 24, 27.6, { skin: 'can', wait: 0.3 }], ['phage', 15, 27, { wait: .6 }]])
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
    .ledge(35.6, 53, 47, S)
    .item(24, 1.8, 'B').item(40.6, 8.8, '?', { heal: 2 }).item(5.6, 20, 'S').item(11, 28.6, '?', { heal: 1 }).item(5.4, 37.8, '?', { heal: 2 })
    .point(22, 23.6)
    .say([14, 22, 32, 31], 'nausea_3');

  f.wave([-1, -1, 20, 5], [['shoal', 14, 0, { pool: [f.X(11.2), f.X(36.8)] }], ['shoal', 17, 0, { pool: [f.X(11.2), f.X(36.8)] }], ['shoal', 31, 0, { pool: [f.X(11.2), f.X(36.8)] }], ['shoal', 33, 0, { pool: [f.X(11.2), f.X(36.8)] }], ['lodger', 24.6, 0.2, { skin: 'bell' }]])
    .wave([2, 5, 44, 12], [['hound', 39.6, 7.2], ['hound', 36, 14.8, { wait: .8 }], ['lodger', 22, 12.2, { skin: 'lamp' }]])   // two of the titan's own, a long way from home
    .wave([2, 14, 44, 22], [['lodger', 20, 23.8, { skin: 'bell' }], ['lodger', 25.4, 23.8, { skin: 'lamp' }], ['mast', 34.6, 26.2, { post: 1, wait: .4 }]])
    .wave([2, 25, 44, 33], [['lodger', 24.6, 32.8, { skin: 'can' }], ['lodger', 33.6, 32.2, { skin: 'bell' }], ['carrier', 40, 33, { wait: .5 }]])
    .wave([2, 34, 44, 43], [['lodger', 20, 41.6, { skin: 'bell' }], ['lodger', 34, 38.2, { skin: 'can' }], ['phage', 30, 48, { wait: .5 }], ['hound', 41, 47.2, { wait: .9 }]]);

  // 5. THE PASSAGE. The squeeze comes the other way here. Between two of them, run; when one comes, up into a fold.
  f = face(58, 90, 130, -10, { set: 'passage', h: 9 });
  f.point(6.4, 0).block(8.6, -8, 51.4, 0, { look: 'flesh' });
  { let x = 9.6; for (const [a, b] of [[13, 16.6], [23, 26.6], [33, 36.6], [43, 46.6], [51.4]]) { f.block(x, 3.6, a, 44, { look: 'flesh', slick: true }); x = b; if (b) f.ledge(a, b, 4.2, { look: 'none', loose: 99, fold: true }).block(a, 8, b, 44, { look: 'flesh', slick: true }); } }
  f.plug(50.6, 9.2, 0, 3.6).ledge(52.6, 56, 2.8, W).ledge(53.4, 64, 6, P)
    .item(14.8, 6, '?', { heal: 1 }).item(44.8, 6, 'A');

  f.wave([4, -1, 20, 6], [['lodger', 17.6, 0.2, { skin: 'can' }], ['lodger', 24.8, 4.4, { skin: 'bell' }], ['lodger', 28, 0.2, { skin: 'lamp' }]])   // when the squeeze comes, they come first
    .wave([26, -1, 40, 7], [['lodger', 44.8, 4.4, { skin: 'lamp' }], ['lodger', 38, 0.2, { skin: 'can' }], ['hound', 53.6, 3, { wait: .6 }]]);   // and somebody already lives in the next fold

  // 6. THE RISING. It isn't well. Stay on the raft.
  f = face(34, -90, 136, -5.6, { set: 'rising', h: 51 });
  f.point(4.4, 0)
    .block(1.6, 6, 3.4, 66, wall).block(30.6, -14, 32.4, 50, wall).block(-1, -26, 3.4, -.5, wall)
    .float(10.6, 23.4, 4.6, 'raft', { bob: .16, heavy: 1 });
  { // Ledges up both sides, and three lids of crust across the middle to shoot through before you're under them.
    const l = [[25.6, 30.6, 3.6], [3.4, 8, 5.6], [25, 30.6, 8.8], [3.4, 8.6, 11.2], [24.4, 30.6, 14.2], [3.4, 8.2, 16.6], [25, 30.6, 19.6], [3.4, 9, 22], [25, 30.6, 25], [3.4, 8.4, 27.4], [24.6, 30.6, 30.4], [3.4, 8.6, 32.8], [25, 30.6, 35.8], [3.4, 8.4, 38.2], [24.4, 29.6, 41.2]];
    for (const [a, b, y] of l) f.ledge(a, b, y, W);
    for (const [a, b, y] of [[12.6, 21, 13.4], [9.6, 16.4, 23.2], [16.4, 23.6, 23.2], [11, 17, 33.4], [17, 23, 33.4]]) f.block(a, y, b, y + 1.2, { look: 'crust', hp: 60 });
  }
  f.ledge(16, 20, 7, W).ledge(9.8, 14.4, 41, W).ledge(16.4, 21.6, 44.2, W).ledge(23.4, 40, 47, P)
    .item(5.6, 13, '?', { heal: 1 }).item(28, 21.4, 'B').item(5.6, 29.2, '?', { heal: 1 }).item(28, 37.6, 'S')
    .wave([9, -1, 31, 8], [], { do: run => rise(run) });

  f.wave([9, -1, 31, 8], [['shoal', 9, 0, { pool: [f.X(3.8), f.X(30)] }], ['shoal', 13, 0, { pool: [f.X(3.8), f.X(30)] }], ['shoal', 21, 0, { pool: [f.X(3.8), f.X(30)] }], ['shoal', 26, 0, { pool: [f.X(3.8), f.X(30)] }], ['lodger', 27.6, 9, { skin: 'can', wait: 0.4 }], ['lodger', 5.8, 11.4, { skin: 'bell', wait: 2 }]])   // the raft passes their ledges, and they jump aboard. Something under you is hungry
    .wave([3, 9, 31, 19], [['lodger', 5.6, 16.8, { skin: 'lamp' }], ['lodger', 27.8, 19.8, { skin: 'can', wait: 1.2 }], ['phage', 16, 27, { wait: 1.5 }]])
    .wave([3, 19, 31, 30], [['lodger', 27.6, 25.2, { skin: 'bell' }], ['lodger', 5.8, 27.6, { skin: 'can', wait: 1 }], ['lodger', 27.4, 30.6, { skin: 'lamp', wait: 2.4 }]])
    .wave([3, 30, 31, 45], [['lodger', 5.8, 38.4, { skin: 'bell' }], ['lodger', 18.6, 44.4, { skin: 'can', wait: 0.5 }], ['hound', 28, 47.2, { wait: 1 }]]);

  // 7. THE LIGHTHOUSE. Nothing attacks here. Something looks.
  f = face(56, 90, 183, -4, { set: 'vista', h: 6 });
  f.point(9, 1.2)
    .ledge(8, 14, 1.2, W).float(16.4, 21.8, 4.4, 'board').ledge(24, 28, 1.6, 2, W).float(30.4, 35, 4.4, 'car').float(37.6, 42.6, 5.2, 'boat')
    .ledge(45, 55.4, 4.6, P)
    .item(11, 3.2, '?').item(26, 3.8, '?').item(50, 6.6, '?', { heal: 3 })
    .say([15, 0, 30, 8], 'nausea_2').point(49, 4.6);

  // Every so often the hiccup shakes one loose somewhere above you.
  L.ambient = { every: 6.5, spawn(run) {
    const p = run.p, i = run.path.face(p.x).i; if (i > 5 || run.foes.filter(f => !f.dead && f.k === 'lodger' && Math.abs(f.y - p.y) < 14).length > 2) return;
    const x = p.x + clamp(p.vx * .5, -4, 4) + run.rng.range(-3, 3), g = run.T.ground(x, p.y + 1.5); if (run.path.bendBetween(p.x, x) || !g || p.y - g.y > 5) return;
    let y = p.y + 11; for (let h = 2; h < 11; h += 1) if (run.T.solid(x, p.y + h)) { y = p.y + h - 2; break; } if (y - p.y > 5) run.addFoe('lodger', x, y);
  } };

  // 8. THE LAKE. Somebody lives here. The ground is the Tenant's own: see arenas/tenant.js.
  const Y = 187.6; L.pools.push({ y: Y - ACID, rest: Y - ACID, to: Y - ACID, v: 2 });
  L.map = tenantArena(L, Y, 0, { set: 'lake', acid: Y - ACID, y0: Y, y1: Y + 34 }); L.roof = Y + 34; L.hic = hic;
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
      const m = (f.x0 + f.x1) / 2, side = on ? clamp((p.x - m) / (q.w / 2), -1, 1) : 0, want = (q.heavy ? .3 : 1) * q.list - side * (q.heavy ? .1 : .26) + .05 * Math.sin((t / 4.7 + q.phase) * 6.283); q.tv = (q.tv || 0) + ((want - q.tip) * 22 - (q.tv || 0) * 4) * dt; q.tip += q.tv * dt;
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
    if (p.x > q.x0 && p.x < q.x1 && p.st !== 'recover' && p.st !== 'down' && p.y >= old - .3 && p.y <= y + .02 && p.on !== f) { p.y = y + .005; if (p.vy < q.v) { p.on = f; p.vy = 0; if (p.st !== 'dash') p.st = 'ground'; p.air = 1; p.airDash = 1; } }
    // Something in the way scrapes you off.
    if (p.on === f && T.solid(p.x, p.y + p.h + .12)) { p.drop = f; p.on = null; p.st = 'air'; p.vy = -4; }
    for (const e of run.foes) if (!e.part && !e.dead && e.on && e.on !== f && e.x > q.x0 && e.x < q.x1 && e.y >= old - .2 && e.y <= y + .02) { e.y = y + .01; e.vy = 9; e.on = null; e.stun = Math.max(e.stun || 0, .4); }
  }
}
function plugs(run, L) {
  const T = run.T, p = run.p;
  for (const q of L.plugs) {
    const o = q.o, s = squeeze(q, run.time);
    if (s && !s.go && q.told !== s.n) { q.told = s.n; run.emit('squeezeTell', { x: q.a, y: (q.y0 + q.y1) / 2, i: q.i, side: true }); }
    if (!s?.go) { if (o.live) { o.live = false; run.emit('squeezeEnd', { x: q.b, y: (q.y0 + q.y1) / 2, i: q.i, side: true }); } continue; }
    if (!o.live) { o.live = true; run.emit('squeeze', { x: q.a, y: (q.y0 + q.y1) / 2, i: q.i, side: true }); }
    const x = s.at; T.place(o, x - q.w / 2, q.y0, x + q.w / 2, q.y1); o.dx = 0;
    if (p.on === o) p.on = null;
    for (const e of run.foes) if (!e.part && !e.dead && e.k !== 'iris' && e.x > o.x0 - e.w * .5 && e.x < o.x1 + e.w * .5 && e.y < o.y1 - .3 && e.y + e.h > o.y0) { e.x = x + Math.sign(q.b - q.a) * (q.w / 2 + e.w * .5); e.stun = Math.max(e.stun || 0, .25); }
  }
}

// ------------------------------------------------------------------ the acid
// One surface to a face. to: where it's headed, v: how fast.
function acid(run, L, dt) {
  const p = run.p, i = run.path.face(p.x).i;
  L.pools.forEach((q, k) => { if (q.y !== q.to) { const d = q.to - q.y, s = q.v * dt; q.y = Math.abs(d) < s ? q.to : q.y + Math.sign(d) * s; } });
  const a = L.pools[i].y; (run.tide ||= { y: a, v: 0, surge: 0 }).y = a; run.tide.v = 0; run.tide.max = a;   // the engine burns and throws you, and the bot keeps clear
  for (const f of run.foes) if (!f.part && !f.dead && f.y < L.pools[run.path.face(f.x).i].y - .5 && !f.fly && f.vy < 0) { f.dead = f.lost = true; run.emit('acidEat', { x: f.x, y: L.pools[run.path.face(f.x).i].y, k: f.k }); }
  for (const c of run.pickups) if (!c.cap && !c.heal) { const y = L.pools[run.path.face(c.x).i].y + .5; if (c.y < y) { c.y = y; c.vy = Math.max(c.vy, 2.5); } }
}
// The stomach fills. Quick while you're well above it, never faster than a raft can be ridden.
function rise(run) { const q = run.level.pools[5]; if (q.up) return; q.up = true; q.to = q.rest + 41.6; q.v = 1.9; run.emit('flood', { y: q.y }); run.shake(run.p.x, run.p.y, .7); }

function step(run, input, dt) {
  const L = this, p = run.p, T = run.T;
  if (!L.began) { // flags outlive a death; this fight starts over
    L.began = true; run.flags.tenant = null; L.lake = L.pools[7]; L.hicAt = 0; L.due = run.time + HIC.every;
    for (const q of L.floats) { q.f = T.floors[q.n]; q.y = q.f.y0; q.vy = q.tip = 0; } L.floats.forEach((q, k) => { if (q.with) q.lift = q.base - L.floats[k - q.with].base; });
    for (const q of L.rings) { q.f = T.floors[q.n]; q.f.live = false; } for (const q of L.plugs) q.o = T.addDriven('block', { x0: q.a, y0: q.y0, x1: q.a + q.w, y1: q.y1, slick: true, live: false });
  }
  p.fell = p.vy;
  // The beat.
  if (!L.hicHold && !L.out) { const was = L.hicT; L.hicT -= dt; if (was > HIC.tell && L.hicT <= HIC.tell) run.emit('hicTell', { x: p.x, y: p.y }); if (L.hicT <= 0) hic(run); }
  L.due = run.time + L.hicT; late(p, dt);
  if (p.leapt) { p.leapt = false; run.emit('hicLeap', { x: p.x, y: p.y }); }
  acid(run, L, dt); bob(run, L, dt); rings(run, L); plugs(run, L);
  if (L.out) { // one enormous hiccup, and it's rid of you
    L.out += dt; if (L.out > .9) { p.on = null; p.st = 'air'; p.vy = 44; p.vx = clamp(L.map.x0 + 30 - p.x, -6, 6); p.grace = 1; } if (p.y > L.roof - 1) run.won = true; return { x: 0, y: 0 };
  }
}
function tick(run) {
  const L = this;
  if (run.flags.tenant === 'dead' && !L.out && run.p.st !== 'down' && run.p.st !== 'recover') { L.out = 1e-4; run.boss = null; run.emit('hicTell', { x: run.p.x, y: run.p.y, big: true }); }
}
