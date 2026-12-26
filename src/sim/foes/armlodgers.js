// The Rod and the Rider: their times, and what anybody can see coming from them. This file imports nothing, so a
// level can ask it without waking the whole list of foes (they and the list import each other).
export const ROD = { rest: 4.6, spike: .5, hum: 1.1, bliss: 1.3, full: 3, burst: 4 };
export const RIDER = { gap: .55, out: 1.15, shut: .16, rest: 2.4, reach: 2.5 };

export function rodDanger(run, x, y, t) {
  for (const f of run.foes) if (f.k === 'rod' && !f.dead && (f.st === 'hum' || f.st === 'spike')) { const left = (f.st === 'hum' ? ROD.hum : ROD.hum + ROD.spike) - f.stT; if (Math.abs(t - left) < .14) for (const q of f.steel) if (x > q.x0 - .3 && x < q.x1 + .3 && y > q.y0 - .2 && y < q.y0 + 1.15) return .9; }
  return 0;
}
export function riderDanger(run, x, y, t) { for (const f of run.foes) if (f.k === 'rider' && !f.dead && !f.shy && (f.st === 'out' || f.st === 'gap')) { const left = (f.st === 'out' ? RIDER.out : RIDER.out + RIDER.gap) - f.stT; if (Math.abs(t - left) < .12 && Math.abs(x - f.x) < RIDER.reach + .2 && y > f.y && y < f.y + 1.3) return .9; } return 0; }
