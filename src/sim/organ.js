import { TELL, drop, shatter } from './chill.js';

// The organ. A well with no way up, until he shivers: then a row of icicles comes down
// side by side, each a step taller than the one before, and stands. The next shiver breaks
// them, one after the other, from the lowest up. Whoever is on them runs.
//   level.organ = { x0, x1, y, top }: the well. Its pipes are pillars in level.ice with
//   { pipe: 0, 1, 2 .. }, lowest first, all to the right of a place where nothing falls.
// While RIG is in the well the shiver's clock goes by this. Two rules, no more: one shiver
// builds, the next one takes it away. That one starts once he's on his way (or after WAIT), and
// stays about two pipes behind him, whoever he is: whoever runs gets there, and nobody strolls.
// Down on the floor again he needn't wait for the rest, and every time it has to be built
// again it goes a little slower: nobody stays stuck here.
export const WAIT = 4.5, STEP = 3.4, ROW = .17, FALLS = 30;
const after = ahead => (ahead >= 3 ? .36 : ahead === 2 ? .56 : .82);   // seconds until the next one goes
export function stepOrgan(run, dt) {
  const O = run.level.organ, c = run.chill, p = run.p; if (!O || !c) return;
  const o = run.organ ||= { st: 'none', t: 0, n: c.n, ice: c.ice.filter(i => i.pipe !== undefined).sort((a, b) => a.pipe - b.pipe) }, I = o.ice, N = I.length;
  const here = p.x > O.x0 && p.x < O.x1 && p.y > O.y - 1 && p.y < O.top - .5, first = c.n !== o.n && c.shake > 0; o.n = c.n; o.t += dt;
  if (o.st === 'none') {
    for (const i of I) i.idle = !here;
    if (!here) return;
    c.hold = false; if (!(c.tell > 0) && !(c.shake > 0)) c.t = Math.max(c.t, c.period - TELL);
    if (first) { o.st = 'build'; for (const i of I) drop(run, i, .25 + (N - 1 - i.pipe) * ROW); }   // from the wall towards him
  } else if (o.st === 'build') {
    if (I.every(i => i.st === 'stand')) { o.st = 'stand'; o.built = (o.built || 0) + 1; c.t = Math.max(0, c.period - TELL - WAIT - 1.5 * (o.built - 1)); c.shake = Math.min(c.shake, dt); run.emit('organ', { x: I[0].x, y: O.y, st: 'stand' }); }
  } else if (o.st === 'stand') {
    if (first) { o.st = 'break'; o.t = 0; o.k = 0; o.next = 0; run.emit('organ', { x: I[0].x, y: O.y, st: 'break' }); }
    else if (here && p.y > O.y + STEP * .8 && !(c.tell > 0)) c.t = Math.max(c.t, c.period - TELL);
  } else {
    const on = here ? Math.floor((p.y - O.y) / STEP + .25) - 1 : N, down = o.k > 0 && p.on && on < 0;
    if (o.k < N && o.t >= o.next) { shatter(run, I[o.k++]); o.t = 0; o.next = down ? .12 : after(on - o.k) * (1 + .35 * Math.min(5, o.built - 1)); }
    if (o.k >= N && o.t > .3) o.st = 'none';
  }
}
