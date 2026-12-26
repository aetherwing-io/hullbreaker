import { hypot } from '../../core/math.js';
import { gated } from '../lock.js';
import { fair, mid } from './kit.js';

// Round a corner. The world is a wall folded round a body, and a shot is straight, so at an outside corner it leaves the
// wall for good. But the picture folds with it: somebody a few metres past the corner stands in plain sight on the same
// deck, and shots went straight through them. People bring one rule with them, and it holds here: what he sees and aims
// at, he can hit. So a shot carries round the corner if there's somebody past it, in its line, whom RIG sees.
// They don't shoot back round it: nothing of theirs asks here.
const PAST = 10;   // metres from RIG. Further off they're small and turned away, and nobody expects it

// Whoever RIG sees past an outside corner just now. Once a step is enough.
export function around(run) {
  if (run.roundAt === run.frame) return run.round;
  const p = run.p, x = p.x, y = p.y + (p.crouch ? .7 : 1.2), B = run.path.bends, L = []; run.roundAt = run.frame; run.round = L;
  if (!B.some(b => b.a > 0 && Math.abs(b.x - x) < PAST)) return L;
  for (const f of run.foes) {
    if (Math.abs(f.x - x) > PAST || !fair(run, f) || !run.path.bendBetween(x, f.x) || run.T.ray(x, y, f.x, mid(f))) continue;
    if (B.every(b => b.a > 0 || (b.x - x) * (b.x - f.x) >= 0)) L.push(f);
  }
  return L;
}
// Does a shot that comes to bend b at height y carry on along the wall? dir: which way, rise: how much it climbs a metre.
// finds: it looks for its own target (darts are thrown wide first), so its line says nothing.
export const carries = (run, b, dir, y, rise = 0, finds = false) => b.a > 0 && (gated(run, b, dir, y) || around(run).some(f => {
  const d = Math.abs(f.x - b.x); return (f.x - b.x) * dir > 0 && (finds || Math.abs(y + rise * d - mid(f)) < f.h * .5 + 1.2 + d * .25);
}));
// The first bend on the way from x to x1 that stops it, or null.
export function stop(run, x, x1, y, rise = 0) {
  for (let b = run.path.bendBetween(x, x1), at = x; b; b = run.path.bendBetween(at, x1)) {
    if (!carries(run, b, x1 - x, y + rise * Math.abs(b.x - x), rise)) return b;
    at = b.x + (x1 > x ? 1e-6 : -1e-6);
  }
  return null;
}
// Can something at (x, y) go for f? In a clear line, or RIG sees f past a corner and nothing solid is between.
export const clear = (run, x, y, f, fy = mid(f)) => run.sees(x, y, f.x, fy) || around(run).includes(f) && hypot(f.x - x, fy - y) < PAST + 4 && !run.T.ray(x, y, f.x, fy);
