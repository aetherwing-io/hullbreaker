import { Level } from './kit.js';
import { W, RISE, line, height, layArms, buildArms, stepArms } from '../sim/arm.js';
import { ramp, stepFall, throwArm, driftPush, THROWN } from '../sim/bosses/grip.js';
import { rodDanger, riderDanger } from '../sim/foes/armlodgers.js';
import { stepFirst, firstDanger } from '../sim/hump.js';
import { stepHoops, hoopDanger } from '../sim/hoop.js';

// FIVE. BRITTLE's first level: the arm in the lift shaft, twice round the cable, five hooks, and
// down again with the arm it throws away. (day/bestiary/five.md has the whole idea.)
// Thirteen lies straight above seven, and seven straight above one, so whoever falls from the top
// falls past everything he has climbed.
export const GRIP = 360;
export function five() {
  const L = new Level('five', { title: 'FIVE', theme: 'cable', gait: 0, start: { x: 1.5, y: 0 }, adapts: false, arms: [], view: 18, step, push, stand, danger });
  let f;
  // arm: a road on coil n. go: the pieces of it that let go, see sim/arm.js.
  const arm = (x0, x1, n, go = []) => L.arms.push({ x0, x1, n, go });
  const mark = (x, n) => f.point(x, line(f.X(x), n) + .1);      // a checkpoint on an arm
  const steel = (x0, x1, y, o) => f.ledge(x0, x1, y, y, { look: 'plate', steel: true, ...o });

  // 1. THE DOORS. The lift stops because the tip of an arm lies across the shaft.
  f = L.face(W, 60); f.block(-9, -12, -1, 24, { slick: true }).block(-1, -3, 14, 0, { look: 'armor' }); steel(5, 10, 4.4); f.ledge(-.6, 3.6, 4.32, 4.32, { look: 'none' });      // the roof of the lift he came in
  f.item(7.4, 6.4, 'A').wave([6, -1, 16, 6], [['mite', 24, 5], ['mite', 27, 6, { wait: .4 }]]);
  arm(10, 90, 0, [[10, 34, -RISE + 1.2, { tip: true }], [60, 90, RISE]]);

  // 2. THE FIRST BEND. Fast, on a road that takes you up and round.
  f = L.face(W, 60); steel(9, 15, 15.6); steel(17.5, 24, 19.4); mark(3, 0).item(20.6, 21, 'S')
    .wave([1, 8, 20, 22], [['mite', 15, 14.4], ['mite', 18, 15], ['ywing', 24, 24, { wait: .7 }], ['rider', 11, 14, { shy: true }]]);

  // 3. UP. The first piece that takes you to the next coil, and there's no other way: this has to be learned, or the end means nothing.
  f = L.face(W, 60); steel(13.6, 22, 31, { grid: 3 }); L.ups = [{ x: 75, to: { x: 78, y: 31 } }]; steel(25, 30, 34.8, { grid: 3 }); f.item(18.4, 32.9, '?', { heal: 1 })      // on the way: nobody has to earn it
    .wave([0, 14, 18, 27], [['mite', 16, 31.3, { den: 2 }], ['mite', 18, 31.3, { den: 2 }], ['mite', 20, 31.3, { den: 2 }], ['rod', 27.6, 34.8, { first: 1.1 }]]);

  // 4. THE BALCONIES. Bare steel, and who sits on it.
  f = L.face(W, 60); steel(2.6, 8, 38.4); arm(96, 122, 1); arm(146, 180, 1, [[150, 178, RISE, { numb: true }]]); steel(11, 17, 46.6, { grid: 4 }); steel(20, 26, 49.6, { grid: 4 }); mark(9, 1)
    .item(23, 51.4, 'B').wave([1, 34, 20, 48], [['ywing', 18, 52], ['rod', 24.6, 49.6], ['phage', 26, 53]]);

  // 5. SCRAPS. The arm goes in behind the cable for a stretch. A deck with no railing and nothing under it.
  f = L.face(W, 60); steel(7, 20, 50.4); f.item(13, 53.6, '?').wave([1, 44, 18, 56], [['scrap', 11, 50.5], ['scrap', 17, 50.5, { dir: 1 }], ['hound', 29, 54, { wait: .8, every: 4 }]]);

  // 6. ASK FOR IT. This piece doesn't feel you. Its hooks are lit, and again that's the only way.
  f = L.face(W, 60); mark(1, 1); steel(1, 7, 66.6); steel(12.6, 21, 67); L.ups.push({ x: 164, to: { x: 167, y: 67 } }); steel(23.6, 29, 71.2); f.item(4, 68.6, 'R')
    .wave([14, 62, 30, 74], [['ywing', 20, 74]]);       // nobody until you're up: here you learn something. And from the last ledge it's one jump on to the road

  // (The road begins exactly three plates before 186: sim/hump.js counts them from there.)
  // 7. ONCE ROUND. Straight below, very small: the lift. And a road that has lain still until now (sim/hump.js); the others only come after that.
  f = L.face(W, 60); arm(186 - 96 / 11, 218, 2); arm(228, 300, 2, [[241, 266, RISE, { numb: true }], [270, 300, RISE]]); mark(8, 2).item(18.2, 86.5, '?', { heal: 2 }); steel(17, 23, 84.6)
    .wave([18, 76, 38, 92], [['mite', 33, 84.2], ['mite', 35, 84.6], ['ywing', 22, 91, { wait: .5 }]], { hump: true });
  // 8. THE HOLE. Lightning has been here: three plates are gone.
  f = L.face(W, 60); f.wave([-9, 80, 28, 96], [['mite', 29.5, 90], ['mite', 33, 90.8], ['rider', 24, 87.4]], { hump: true });      // after the hump, there before he jumps, and not where he lands

  // 9. THE DOORMAN. He's standing on a piece whose hooks you can see.
  f = L.face(W, 60); steel(1, 6, 96.4); steel(10, 17, 100.6); f.item(21.5, 102, 'S'); mark(-2, 2)      // the orb hangs clear of the mast cell: orb, label, gas and he himself on one spot was a heap nobody could read
   
    .wave([-6, 84, 20, 104], [['bulwark', 18, 92.8], ['mast', 13, 101, { post: 1 }]]);
  // 10. UP AGAIN, or round by the steel.
  f = L.face(W, 60); f.rungs(3.7, 97.6, 6.5, 107.6); steel(1, 7.6, 108.2, { grid: 10 }); steel(13, 21.4, 109.2, { grid: 11 }); steel(24, 29, 114.2, { grid: 11 }); mark(1, 2)
    .item(4, 110, 'A').wave([1, 92, 24, 104], [['ywing', 18, 110], ['rod', 2.4, 108.2, { first: 3 }], ['rod', 27.4, 114.2, { first: 1.6 }], ['rider', 24, 100]]);

  // 11. THE TEA PLACE. Out of the wind. Nobody.
  f = L.face(W, 60); arm(300, 354, 3, [[326, 350, RISE]]); steel(11, 23, 125.6); mark(9, 3).item(15, 127.4, '?', { heal: 3 }).item(19, 127.4, 'B');
  // 12. EVERYTHING.
  f = L.face(W, 60); steel(3, 13, 137.4, { grid: 12 }); f.item(8, 139.4, '?').wave([0, 120, 20, 142], [['hound', 26, 131, { every: 4 }], ['rod', 11.4, 137.4, { first: 2.4 }], ['scrap', 20, 130], ['ywing', 14, 142, { wait: .8 }]]);

  // 13. FIVE HOOKS. Straight above 7 and 1. The road here is the first stretch of the arm it will throw away; the rest of that goes up to the disc.
  const y = line(GRIP, 3); f = L.face(400, 0); L.grip = { x0: GRIP, x1: GRIP + 32, y }; steel(5.2, 8.8, y + 5.4); steel(23.2, 26.8, y + 5.4);
  f.point(3, y).wave([3, y - 2, 32, y + 12], [], { boss: 'grip' });
  L.exit = { x: GRIP + 16, y, how: 'script' };
  f.ledge(-6, 34, y, y, { look: 'none', stub: true });      // only until the arm itself is there (see step): a saved spot needs a floor
  layArms(L);
  return L;
}

function step(run, input, dt) {
  const L = this;
  if (!L.plates) { buildArms(run, L); ramp(run, L); run.T.floors.find(f => f.stub).live = false; if (run.checkpoint.i === THROWN) throwArm(run, L); }
  count(run, L);
  // The tea place. Somebody stops there and looks up at the lamp: it swings. That's all, and it's enough.
  if (!L.fall && run.p.on && run.p.y > 125 && run.p.x > 310 && run.p.x < 324) { const q = L.tea ||= { t: -9 }, look = input.y > 0 && Math.abs(run.p.vx) < .5; if (look && !q.look && run.time > q.t + 1.2) { q.t = run.time; run.emit('teaLamp', { x: 317, y: 125.6 }); } q.look = look; }
  const own = L.fall ? stepFall(run, L, input, dt) : stepArms(run, L, dt); if (!L.fall) stepFirst(run, L, dt); else stepHoops(run, L, dt);
  return own || firm(run.p, input);
}
// Red carries, also when he presses down and jump, which takes him through every other floor. There's nothing under it: he jumps.
const firm = (p, i) => (p.on?.plate && i.y < 0 && !(p.slide > 0) && (i.jump || p.buffer > 0) ? { ...i, y: 0 } : i);
// It counts what is holding on to the cable, and he makes six. It says so once, when he's up; "Five." before it
// throws the arm away, and "One." at the very end (sim/bosses/grip.js). Everything else its hands say.
function count(run, L) {
  L.say ||= id => run.emit('say', { id });
}
function push(fake, dt, t) { driftPush(this, fake, dt, t); }
// What anybody can see coming: a blue edge on the steel, a door about to shut.
function danger(run, x, y, t) { return Math.max(rodDanger(run, x, y, t), riderDanger(run, x, y, t), firstDanger(run, x, y, t), hoopDanger(run, x, y, t)); }
// For the bots, once somebody asks a level too: on up the arm, some way ahead of him.
function stand(run) {
  const F = this.fall, p = run.p;
  if (!this.spans) return null;
  if (!F) { const q = this.ups.find(q => p.x > q.x - 45 && p.x < q.x + 16 && p.y < q.to.y - 1), s = q && this.spans.find(s => q.x > s.x0 && q.x < s.x1); if (!s || p.x < s.x0 - 12) return null; if (s.k > .7) return q.to;
    const h = s.o.numb && s.hooks.find(h => !h.dead), x = h ? h.x - 2 : q.x; return { x, y: height(s.n, s, x) }; }
  if (F.stage === 'up') return null;
  if (F.cab && F.r > 80) return { x: F.cab.x, y: F.cab.y }; let k = Math.min(F.P.length - 1, F.r + 7); while (F.P[k].cord) k++; const f = F.P[k].f; return { x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 }; }
