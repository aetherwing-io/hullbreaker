import { clamp, hypot, angDiff } from '../../core/math.js';

// The weather as the cold ones feel it. A level that has weather keeps it in
// run.gust and run.shiver; anywhere else it blows and shakes on a clock of its own,
// so the creatures of CHILLS can be met, and tested, in any level.
//   breeze(run) -> { v: -1..1 along x now, soon: s until the next gust (0 while it blows), dir: which way it goes, open: you're out in it }
//   shake(run)  -> { k: 0..1 now, soon: s until the next }
// One beat for all of it, ten seconds long and the shiver's own (sim/chill.js): it
// shivers, it's calm, it blows, it's calm, it's about to shiver.
// Is RIG pointing at (x, y), something about r across? (The guns that look for
// targets themselves ask the same: guns/kit.js, fair().)
export const meant = (run, x, y, r = 1) => { const p = run.p, dx = x - p.x, dy = y - p.y - 1.2; return Math.abs(angDiff(p.aim, Math.atan2(dy, dx))) < .14 + Math.atan2(r, hypot(dx, dy)); };
const BEAT = 10, FROM = 4, BLOW = 2.4, SHAKE = 1.5;
const bell = u => Math.min(1, Math.min(u, 1 - u) * 5);
const beat = run => (run.chill ? ((run.chill.t % BEAT) + BEAT) % BEAT : run.time % BEAT);
export function breeze(run) {
  const g = run.gust; if (g) return { v: g.v, soon: g.soon ?? (Math.abs(g.v) > .3 ? 0 : 9), dir: Math.sign(g.dir ?? g.v) || 1, open: g.open !== false };
  const t = beat(run), u = (t - FROM) / BLOW; return { v: u > 0 && u < 1 ? bell(u) : 0, soon: t < FROM ? FROM - t : u < 1 ? 0 : BEAT + FROM - t, dir: 1, open: true };
}
export function shake(run) {
  const c = run.chill, t = beat(run); if (c) return { k: clamp(c.k || 0, 0, 1), soon: Math.max(0, (c.period || BEAT) - c.t) };
  return { k: run.level.id === 'chills' && t < SHAKE ? bell(t / SHAKE) : 0, soon: BEAT - t };
}
