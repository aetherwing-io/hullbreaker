import { Level } from './kit.js';
import { startGulp, stepGulp, spot, GULP } from '../sim/gulp.js';
import { damp, smooth } from '../core/math.js';
import { louse, sitOn, leave, hopWith } from '../sim/foes/louse.js';
import { FOES } from '../sim/registry.js';
FOES.louse = louse;      // here and not in foes/index.js: nobody else has lice (core/hidden.js)

// BITE, the grey room: a fish as tall as a tower, tail first in a mouth, and RIG on it. Boxes, no paint. One question
// decides whether there'll ever be a level: does somebody who's never heard of it understand the gulp before the second one?
export function bite() {
  const L = new Level('bite', { title: 'BITE', theme: 'bite', gait: 0, start: { x: 30.6, y: 13 }, adapts: false, view: 27, step, stand, spines: [], shelves: [], up: true, crown: 66, front: false });
  const X = x => 38 + (x - 38) * .74, f = L.face(96, 0), shelf = (y, a, b) => { const x0 = X(a), x1 = X(b); f.ledge(x0, x1, y, y, { look: 'none', shelf: true }); L.shelves.push(L.floors.at(-1)); }, spine = (x, y, dir, l, o = {}) => { const s = { x: X(x), y, dir, l, n: o.long ? 8 : 1, each: 0, rise: 0, ...o }; L.spines.push(s); return s; };
  L.rope = 15.1; L.boat = { x: 30.6, y: 12 }; const davit = spine(16.5, 26.6, 1, 9, { long: true, rise: .6 }); L.boatAt = () => { const q = spot(davit, .955); return [q.x, q.y - L.rope]; };     // the boat he came in hangs on this one
  // He starts at the left, and the first shelf is right beside the boat, at the same height: people run right. (It used to be the other way round, and the impatient ones
  // ran into the sea.) What hangs above him is either within reach, 5.8 at most, or plainly not: a double jump gets his feet 6.5 up
  // and his head 8.2, and whatever his head touches looks near. The high spine can be reached without the lice's weight too: somebody shoots them, and then stands there.
  shelf(12, 33, 49); shelf(17.4, 32, 46);      // a good jump gets him there. With a gulp it's easy, and in the first two the teeth don't reach him
  spine(33, 22.4, -1, 9); spine(49, 22.6, 1, 9); spine(43, 27.2, -1, 8);
  shelf(32.7, 20, 34); shelf(38, 38, 54);
  L.high = spine(22, 42, 1, 19, { long: true, rise: 1.6, each: .9 });
  shelf(47.6, 18, 28); spine(29, 48.7, 1, 9); spine(47, 54.4, -1, 8); spine(30, 60.3, 1, 6);
  shelf(60.4, 38, 52); shelf(66, 30, 50); L.last = spine(50, 66.3, 1, 32, { long: true, rise: 9, each: 1 });
  f.point(37, 17.5).point(28, 47.7).point(39, 66.1);
  f.wave([16, 46, 30, 54], [['mite', 28, 49.5], ['ywing', 40, 56, { wait: .8 }]]).wave([36, 60, 54, 66], [['mite', 46, 62.5]]);
  L.exit = { x: 80, y: 72, how: 'script' };
  return L;
}
// Who leaves when. They pass behind him, up the hide, with everything they own; three of them stop at the high spine.
// The first three wait on the broad shelf and show him how it's done: x, and with which gulp.
const FIRST = [[40.2, 1], [36.8, 1], [43.5, 2]], LATER = [[13, 46, 8], [14.5, 48.5, 7], [27, 26, 20], [28.2, 28, 18], [29.4, 25, 19], [46, 47, 40]];
const seat = i => .97 - i * .045;
function step(run, input, dt) {
  const L = this; if (!L.boat.f) L.boat.f = run.T.addDriven('floor', { x0: 0, x1: 1, y0: -99, y1: -99, look: 'none' });
  const B = L.boat; if (!B.free) { const t = L.boatAt?.() || [45.4, 4]; B.x = t[0]; B.y = t[1]; } run.T.place(B.f, B.x - 3.3, B.y, B.x + 3.3, B.y);      // as wide as it's drawn
  return turn(run, L, input, dt);
}
function turn(run, L, input, dt) {
  L.say ||= id => run.emit('say', { id });
  if (!L.jaw) { startGulp(run, L); L.t = 0; L.lice = []; L.told = 0; L.fresh = run.checkpoint.i < 0; if (!L.fresh) L.t = 60; }
  // What the picture shows (view/themes/grey.js moves it): before every gulp it sits lower and wider, so that he has room to slide down in it.
  const G = L.jaw, gulps = G.last || G.st !== 'quiet' || G.t < .6 && G.n, first = L.fresh && (!G.n || G.n === 1 && !(L.look?.t > .4));
  L.low = first ? G.n === 1 && G.st !== 'quiet' ? 11.6 : 8.4 : gulps ? 6 : 0; L.view = first || L.look && L.look.t < 5.2 ? 31 : gulps ? 28 : 25;
  L.t += dt; const p = run.p, J = L.jaw, H = L.high;
  // Whoever is up already when it swallows for the first time is to see it all the same: from further off, down to the teeth.
  if (L.fresh && p.y > 14.5 && (!J?.n || J.n === 1 && J.st !== 'quiet')) { L.view = 36; L.low = Math.min(18, Math.max(8.4, p.y + 2.5 - ((J?.y ?? -3.4) + 11))); }
  // And where its middle is (view/themes/bite_end.js): at the start he stands at the left, and sea, gauge and moon are in it; when it asks its question its own head is.
  L.mid = first || L.look && L.look.t < 5.2 && p.y < 24 ? 45 : J.last && !L.sink && (L.here > 0 || J.asked) && J.y < L.crown + 1 ? 54 : null; if (L.mid === 54) L.view = 33;
  const crowd = (x, y, path) => { const f = run.addFoe('louse', x, y, { path }); L.lice.push(f); return f; }, crown = [[31, 60], [43, 64.5], [46.7, 66.3]];
  FIRST.forEach(([x, turn], i) => { if (L.fresh && !L.shown) { const f = crowd(x, 12, [[27 + i * .7, 31], [25.4 + i * .5, 42.5]]); hopWith(f, turn, 17.4); f.next = (r, f) => { if (p.y > 30 && p.y < 43 || f.wait > 40) { f.next = null; f.wait = 0; L.out = (L.out || 0); if (r.time > (L.turn || 0)) { L.turn = r.time + .7; sitOn(f, H, .97 - L.out++ * .062); f.speed = 7.5;      // under way before he's below it, or he finds it up there out of reach
        } else f.next = again; } else f.wait = (f.wait || 0) + dt; }; const again = f.next; } });
  L.shown = true;
  // It looks round, once: down its own side, at what has hold of it. Not at him.
  // From the third shelf on he'd look over the end of its neck, and see its real eye up there too: for him it doesn't come, or it goes at once (4.2 to 5.8: on its way up, themes/bite.js).
  const high = p.y > 28 && L.stood?.y > 30;
  if (L.fresh && !L.look && J.n === 1 && J.st === 'quiet' && run.time - J.bit > .5) { L.look = { t: high ? 9 : 0 }; if (!high) run.emit('fishLook', { x: 61, y: 25 }); }
  if (L.look) { const K = L.look; K.t += dt; if (high && K.t < 4.2) K.t = K.t < 1.5 ? 4.2 + 1.6 * (1 - K.t / 1.5) : 4.2; }
  LATER.forEach(([t, x, y]) => { if (L.t - dt < t && L.t >= t) crowd(x, Math.max(y, J.y + 1.5), [[x < 35 ? 26 : 49, Math.max(y, J.y) + 14], ...crown]); });
  if (run.checkpoint.i >= 2 && !L.lice.length) for (let i = 0; i < (run.flags.off ?? 9); i++) crowd(28 + i * 2, 62, [[46.7, 66.3]]);
  // He's on the high spine: they get off, one after the other, and each time it lifts him a bit. (With them still on it he hung too low for everything above.)
  L.aboard = p.on?.plate === H ? (L.aboard || 0) + dt : L.aboard || 0; if ((L.aboard > .8 || p.y > 47 && p.on) && run.time > (L.off || 0)) { const f = L.lice.find(f => f.sp === H && !f.dead); if (f) { L.off = run.time + .35; f.next = null; leave(f, crown); } }
  // The last spine. Everybody who's left goes out on it, as soon as he's on it or beside it.
  if (!J.last && p.y > 65.5 && p.on && !J.in) { J.last = true;  J.wait = J.st === 'quiet' ? J.t + .4 : J.wait;      // one gulp, up to under its crown; if one is under way it ends first, and the next takes the rest (gulp.js)
     run.hush = .001;
     // Whoever climbs fast is up before them. Then they've hurried: whoever hasn't set off yet, or is still far below, comes up the last bit now, out of the picture.
     for (const [t, x] of LATER) if (t > L.t) crowd(x, 58, crown); L.t = 1e4; L.lice.filter(f => !f.dead && f.sp !== L.last && f.y < 57).forEach((f, i) => { if (f.sp) leave(f, crown); f.next = null; f.sp = null; f.st = 'wall'; f.vy = undefined; f.path = [[46.7, 66.3]]; f.i = 0; f.x = 37 + (i % 5) * 1.9; f.y = 59 + (i % 3) * 1.6; f.speed = 9; }); }
  if (J.last) { run.director.pending.length = 0; for (const f of run.foes) if (f.k !== 'louse' && !f.dead) f.dead = f.lost = true; }      // nobody else, from here on, not even whoever was already on his way
  // The last spine. Whoever comes up the hide goes out on it at once and waits there. When he comes, they're there already.
  for (const f of L.lice) if (!f.dead && f.st === 'wall' && f.x > 46 && f.y > 65.5 && f.i >= f.path.length && run.time > (L.turn || 0)) { L.turn = run.time + (J.last ? .35 : .5); if (J.last) f.speed = 9; sitOn(f, L.last, seat(L.end = (L.end ?? -1) + 1)); }
  if (J.last) out(run, L, dt);
  // Until the first bite is over nothing tells him what to press: D would lead him straight off his boat.
  if (L.fresh && !run.hush && (!J.n || J.n === 1 && J.st !== 'quiet')) run.hush = L.hushed = .001; else if (L.hushed && J.n && J.st === 'quiet' && !J.last) { run.hush = 0; L.hushed = 0; }
  if (L.jaw) run.flags.off = L.lice.filter(f => !f.dead).length;
  stepGulp(run, L, dt);
  // Round the end of the rim and down behind the closed teeth, while it's drawing breath for the next one: that's in, too. Or he fell till the line pulled him out, for a block.
  if (J.asked && J.in && J.st === 'draw' && L.lid.live && !L.sink) { J.st = 'quiet'; J.t = 9; }
  if (J.last && J.in && J.st === 'quiet' && L.lid.live && !L.sink) { if (!J.asked) ask(run, L); J.done = true;      // off the edge before it could ask: then it asks after him
    for (const f of run.T.floors) if (f.shelf) f.live = false; L.spines.forEach(s => { s.gone = true; }); L.sink = { t: 0, x: p.x, y: p.y, to: Math.min(76, Math.max(40, p.x)) }; run.taken = true; Object.assign(L.boat, { free: true, x: L.sink.to, y: J.y - 25 }); L.lice.forEach(f => { f.shy = true; }); run.emit('sink', { left: run.flags.off }); }
  if (L.sink) return sink(run, L, dt);
}
// Out on the last spine. They sit in their row and look at the moon. When he comes they move up by one, and there's a seat. When he's there it asks
// its question, and then it's time.
function out(run, L, dt) {
  const p = run.p, J = L.jaw, row = L.lice.filter(f => !f.dead && f.sp === L.last && f.sat), near = row.reduce((m, f) => Math.min(m, f.x), 1e9);      // f.sat: it has its seat
  if (!L.room && p.on && row.length && p.x > near - 9) { L.room = true; row.forEach(f => { f.stare = .5; f.to = Math.min(1, f.to + .045); f.st = 'walk'; }); }
  if (J.asked || J.st !== 'quiet' || J.y < L.crown - 6) return; L.here = p.x > L.last.x + 8 || p.on === L.lid ? (L.here || 0) + dt : L.here || 0; L.late = (L.late || 0) + dt;
  if (L.here > (L.lice.filter(f => !f.dead && f.sp === L.last).length >= Math.min(3, L.lice.filter(f => !f.dead).length) ? .3 : 1.5) || L.late > 6) ask(run, L);      // as soon as the mouth has stopped and there's somebody out there to ask. Nobody has to have sat down for it: he stood at the tip for six seconds and thought he'd missed something
}
const ask = (run, L) => { const J = L.jaw; J.asked = true; J.wait = J.t + 1.6; run.emit('fishAsk', { x: 44, y: 64 }); L.say?.('bite_3'); };
// Inside. Everything goes down slowly in there, and it's quiet. His boat is there, the lamp still on; and whoever is left comes and sits with him.
function sink(run, L, dt) {
  const S = L.sink, p = run.p, B = L.boat; S.t += dt; const home = S.t > 1 && p.on === B.f; if (!home) { p.vy = Math.max(p.vy, -5.2); p.x = damp(p.x, B.x - .25, 1.4, dt); } else S.sat = (S.sat || 0) + dt;
  const near = smooth(0, 3.4, S.sat || 0); L.view = 25 - 10 * near; L.low = 6 - 5 * near;      // and once he sits the picture comes to them
  let i = 0; for (const f of L.lice) { if (f.dead) continue; const k = i++; if (!f.drift) { f.drift = true; f.sp = null; f.st = 'drift'; f.ghost = true; f.go = false; } const row = f.row = k > 3 ? 1 : 0, j = row ? k - 4 : k, x = B.x + (row ? (j - 2) * 1.4 : (j % 2 ? 1 : -1) * (1.5 + (j >> 1) * 1.4)), y = B.y + row * 1.05;      // two rows: four beside him, the others on the bench behind; nobody in front of him, and everybody's face to be seen (one of them is 1.4 long)
    f.dir = Math.sign(B.x - f.x) || 1; f.a = null; f.x = damp(f.x, x, 1.1 - k * .05, dt); f.y = f.y > y + .05 ? Math.max(y, f.y - (6.4 - k * .3) * dt) : damp(f.y, y, 5, dt);
    if (!f.home && Math.abs(f.y - y) < .08) { f.home = true; run.emit('louseLand', { x: f.x, y: f.y, f }); } }
  // Then it gets dark, only the lamp stays on, alone, for two seconds (view/themes/bite_end.js). Without that, half the players took the end for a crash.
  S.dark = smooth(3.6, 5.2, S.sat || 0); if (S.sat > 6 && !run.won) run.won = true; if (run.won && run.out) { run.out.done = run.out.t > 1.2; run.out.t = Math.min(run.out.t, 1.4); }
  return { x: 0, y: 0 };
}
// For the bots: on up.
function stand(run) { const p = run.p, s = this.shelves.find(s => s.y0 > p.y + 1.5); return s ? { x: (s.x0 + s.x1) / 2, y: s.y0 } : { x: 70, y: 73 }; }
