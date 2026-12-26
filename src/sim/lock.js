import { dropCell, NEXT } from './cells.js';

// A gate across the way, and its lock is a floating cell. Shoot it and it changes, like any other;
// when it shows what stands over it the gate goes up, and the cell stays there for him.
// It's the one place where he has to know that. So it counts any hit on the whole gate, from every
// gun, and after a while with him standing there it gives up and opens by itself.
//   level: f.lock(x, y0, y1, { el: 'A', want: 'B' })   it takes the steps from el to want
const NEAR = 13, PATIENCE = 25, CLICK = .7, SEEN = .3, UP = .5, LIFT = 11;

export function makeLocks(run) {
  return (run.level.locks || []).map((o, i) => {
    const q = { ...o, i, id: run.level.id + i, t: 0, wait: 0, open: 0, c: null, b: run.T.blocks.find(b => b.lock === i), hit: () => turn(run, q) };
    if (run.flags.unlocked?.[q.id]) { q.open = 9; q.el = q.want; q.b.live = false; }   // dying doesn't shut it again
    return q;
  });
}
export function stepLocks(run, dt) {
  const p = run.p;
  for (const q of run.locks) {
    if (!q.c) {
      if (Math.abs(q.x - p.x) > 26 || Math.abs(q.y - p.y) > 20) continue;
      q.c = dropCell(run, q.x, q.y, q.el, { cap: true }); q.open ? free(run, q) : q.c.lock = q;
    }
    if (q.open >= 9) continue;
    if (!q.open) {
      q.wait = Math.max(0, q.wait - dt);
      if (Math.abs(q.x - p.x) < NEAR && Math.abs(q.y - p.y) < 5 && p.st !== 'down' && (q.t += dt) > PATIENCE) { q.c.el = q.want; q.c.swap = .42; unlock(run, q, false); }
      continue;
    }
    q.open += dt; const u = Math.min(1, Math.max(0, (q.open - SEEN) / UP)), y = LIFT * u * u; q.b.dy = y - q.b.py; q.b.py = y;
    if (y > 2.2 && q.c.lock) free(run, q);
    if (u === 1) { q.b.live = false; q.open = 9; run.emit('lockUp', { x: q.x, y: q.y1 }); }
  }
}
// A shut gate just past a corner: from the corner his shots reach it (guns/round.js). b: the bend, dir: which way, y: how high.
export const gated = (run, b, dir, y) => run.locks.some(q => !q.open && (q.x - b.x) * dir > 0 && Math.abs(q.x - b.x) < 8 && y > q.y0 - 1 && y < q.y1);
function turn(run, q) {
  if (q.open || q.wait > 0 || !q.c) return;
  // Whoever has opened one before doesn't have to do it step by step again.
  q.wait = CLICK; q.c.el = run.knowsLock ? q.want : NEXT[q.c.el]; q.c.swap = .42; q.b.flash = .1; q.t = Math.min(q.t, PATIENCE - 8);
  run.emit('cycle', { x: q.x, y: q.y, el: q.c.el, lock: true });
  if (q.c.el === q.want) unlock(run, q, true);
}
function unlock(run, q, shot) {
  q.open = .001; (run.flags.unlocked ||= {})[q.id] = 1; run.emit('lockOpen', { x: q.x, y: q.y, el: q.want, shot });
}
// Nobody's lock any more: it's what he wanted, and it stays that. Only once the gate is off the ground
// and just before he fits under it: earlier, he has his new gun already and never sees what opened it.
// The first one in his life he gets by walking on, with a full gun too. He has shot at it until it was
// that; he'd run past and never know. From then on he takes it like any other, or leaves it.
function free(run, q) { q.c.lock = null; q.c.keep = q.c.come = true; q.c.gift = !run.knowsLock; }
