import { Level } from './kit.js';
import { W, RISE, line, height, buildArms, stepArms } from '../sim/arm.js';
import { ramp, stepFall, throwArm, driftPush, THROWN } from '../sim/bosses/grip.js';

// FIVE. BRITTLE's first level: the arm in the lift shaft, twice round the cable, five hooks, and
// down again with the arm it throws away. (day/bestiary/five.md has the whole idea.)
// Thirteen lies straight above seven, and seven straight above one, so whoever falls from the top
// falls past everything he has climbed.
export const GRIP = 360;
export function five() {
  const L = new Level('five', { title: 'FIVE', theme: 'cable', gait: 0, start: { x: 4, y: 0 }, adapts: false, arms: [], view: 18, step, push, stand });
  let f;
  // arm: a road on coil n. go: the pieces of it that let go, see sim/arm.js.
  const arm = (x0, x1, n, go = []) => L.arms.push({ x0, x1, n, go });
  const mark = (x, n) => f.point(x, line(f.X(x), n) + .1);      // a checkpoint on an arm
  const steel = (x0, x1, y, o) => f.ledge(x0, x1, y, y, { look: 'plate', steel: true, ...o });

  // 1. THE DOORS. The lift stops because the tip of an arm lies across the shaft.
  f = L.face(W, 60); f.block(-9, -12, -1, 24, { slick: true }).block(-1, -3, 14, 0, { look: 'armor' }); steel(5, 10, 4.4);
  f.item(7.4, 6.4, 'A').wave([6, -1, 16, 6], [['mite', 24, 5], ['mite', 27, 6, { wait: .4 }]]);
  arm(14, 90, 0, [[14, 34, -RISE + 1.2, { tip: true }], [60, 90, RISE]]);

  // 2. THE FIRST BEND. Fast, on a road that takes you up and round.
  f = L.face(W, 60); steel(9, 15, 15.6); steel(17.5, 24, 19.4); mark(3, 0).item(20.6, 21, 'S')
    .wave([1, 8, 20, 22], [['mite', 15, 14.4], ['mite', 18, 15], ['ywing', 24, 24, { wait: .7 }]]);

  // 3. UP. The first piece that takes you to the next coil, and there's no other way: this has to be learned, or the end means nothing.
  f = L.face(W, 60); steel(1, 8, 30); steel(13.6, 22, 31); L.ups = [{ x: 75, to: { x: 78, y: 31 } }]; steel(25, 30, 34.8); f.item(4, 32, '?', { heal: 1 })
    .wave([0, 14, 18, 27], [['mite', 17, 31.6], ['mite', 20, 31.6], ['mast', 28, 35, { post: 1 }]]);

  // 4. THE BALCONIES. Bare steel, and who sits on it.
  f = L.face(W, 60); steel(2.6, 8, 38.4); arm(96, 180, 1, [[150, 178, RISE, { numb: true }]]); steel(11, 17, 46.6); steel(20, 26, 49.6); mark(9, 1)
    .item(23, 51.4, 'B').wave([1, 34, 20, 48], [['ywing', 18, 52], ['iris', 25, 53], ['phage', 26, 50]]);

  // 5. SCRAPS. A deck with no railing.
  f = L.face(W, 60); steel(6, 20, 51.6); f.item(13, 53.6, '?').wave([1, 44, 18, 56], [['mite', 12, 52], ['mite', 15, 52], ['mite', 19, 52], ['hound', 27, 53]]);

  // 6. ASK FOR IT. This piece doesn't feel you. Its hooks are lit, and again that's the only way.
  f = L.face(W, 60); mark(1, 1); steel(1, 7, 66.6); steel(12.6, 21, 67); L.ups.push({ x: 164, to: { x: 167, y: 67 } }); steel(23.6, 29, 71.2); f.item(4, 68.6, 'R')
    .wave([14, 62, 30, 74], [['ywing', 20, 74], ['ywing', 27, 76, { wait: .5 }]]);       // nobody until you're up: here you learn something

  // 7. ONCE ROUND. Straight below, very small: the lift.
  f = L.face(W, 60); steel(0, 4.6, 74.6); arm(186, 218, 2); arm(228, 300, 2, [[241, 266, RISE, { numb: true }], [270, 300, RISE]]); mark(8, 2).item(20, 83, '?', { heal: 2 }); steel(17, 23, 84.6)
    .wave([5, 74, 26, 90], [['bulwark', 24, 82], ['ywing', 14, 90, { wait: .5 }]]);
  // 8. THE HOLE. Lightning has been here: three plates are gone.
  f = L.face(W, 60); f.wave([1, 80, 28, 96], [['hound', 26, 89], ['mite', 20, 87], ['mite', 22, 87]]);

  // 9. THE DOORMAN. He's standing on a piece whose hooks you can see.
  f = L.face(W, 60); steel(1, 6, 96.4); steel(10, 17, 100.6); f.item(13.4, 102.4, 'S'); mark(-2, 2)
    .wave([-6, 84, 20, 104], [['bulwark', 18, 92.8], ['mast', 13, 101, { post: 1 }]]);
  // 10. UP AGAIN, or round by the steel.
  f = L.face(W, 60); f.rungs(4.2, 98.4, 6, 107.6); steel(1, 7.6, 108.2); steel(13, 21.4, 109.2); steel(24.6, 30, 113); mark(1, 2)
    .item(4, 110, 'A').wave([1, 92, 24, 104], [['ywing', 18, 110], ['iris', 23, 107], ['mite', 17, 110], ['mite', 19, 110]]);

  // 11. THE TEA PLACE. Out of the wind. Nobody.
  f = L.face(W, 60); steel(1, 6.4, 116.6); arm(306, 354, 3, [[326, 350, RISE]]); steel(11, 23, 125.6); mark(9, 3).item(15, 127.4, '?', { heal: 3 }).item(19, 127.4, 'B');
  // 12. EVERYTHING.
  f = L.face(W, 60); steel(3, 13, 137.4); f.item(8, 139.4, '?').wave([0, 120, 20, 142], [['hound', 26, 131], ['mast', 8, 137.6, { post: 1 }], ['ywing', 14, 142, { wait: .8 }]]);

  // 13. FIVE HOOKS. Straight above 7 and 1. The road here is the first stretch of the arm it will throw away; the rest of that goes up to the disc.
  const y = line(GRIP, 3); f = L.face(400, 0); L.grip = { x0: GRIP, x1: GRIP + 32, y }; steel(3, 8.6, y + 5.4); steel(23.4, 29, y + 5.4);
  f.point(3, y).wave([3, y - 2, 32, y + 12], [], { boss: 'grip' });
  L.exit = { x: GRIP + 16, y, how: 'script' };
  return L;
}

function step(run, input, dt) {
  const L = this;
  // The arms only come now, after RIG: whoever starts at a checkpoint on one is put on top of it.
  if (!L.plates) { buildArms(run, L); ramp(run, L); const p = run.p, g = run.T.ground(p.x, p.y + 1.2); if (g && g.y > p.y - .3) p.y = p.safe.y = g.y + .02; if (run.checkpoint.i === THROWN) throwArm(run, L); }
  if (L.fall) return stepFall(run, L, input, dt);
  stepArms(run, L, dt);
}
function push(fake, dt, t) { driftPush(this, fake, dt, t); }
// For the bots, once somebody asks a level too: on up the arm, some way ahead of him.
function stand(run) {
  const F = this.fall, p = run.p;
  if (!this.spans) return null;
  if (!F) { const q = this.ups.find(q => p.x > q.x - 45 && p.x < q.x + 16 && p.y < q.to.y - 1), s = q && this.spans.find(s => q.x > s.x0 && q.x < s.x1); return !s || p.x < s.x0 - 12 ? null : s.k > .7 ? q.to : { x: q.x, y: height(s.n, s, q.x) }; }
  if (F.stage === 'up') return null;
  if (F.cab && F.r > 80) return { x: F.cab.x, y: F.cab.y }; let k = Math.min(F.P.length - 1, F.r + 7); while (F.P[k].cord) k++; const f = F.P[k].f; return { x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 }; }
