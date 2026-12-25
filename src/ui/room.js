// How much would words in this box cover? Asked once per place, as a line begins.
// box is in pixels; at(x, y) turns a point in the level into pixels.
// The weights were tuned on replayed fights. The boss's next blow tells most; RIG
// weighs heavily because words that begin on top of him are the ones people notice.
const AIR = .5, SOON = [.3, .7, 1.1, 1.5];
export const TOO_MUCH = 2.9, EMPTIER = 1.9;

export function covers(run, at, box) {
  const p = run.p, o = at(p.x, p.y), m = Math.max(4, Math.abs(at(p.x, p.y + 1).y - o.y));   // pixels to a metre
  const on = (x, y, w, h) => { const q = at(x, y); w = (w + AIR) * m; h = (h + AIR) * m; return q.x + w > box.left && q.x - w < box.right && q.y + h > box.top && q.y - h < box.bottom; };
  let n = on(p.x, p.y + .85, .5, .85) ? 5 : 0;
  for (const e of run.foes) if (!e.dead && !e.ghost && !e.part && e.k !== 'part' && on(e.x, e.y + (e.h || 1) / 2, (e.w || 1) / 2, (e.h || 1) / 2)) n += 2;
  for (const b of run.bolts) if (on(b.x, b.y, .3, .3)) n += .5;
  if (run.boss) for (const u of [.1, .3, .5, .7, .9]) for (const v of [.2, .8]) {
    const x = p.x + (box.left + (box.right - box.left) * u - o.x) / m, y = p.y + (o.y - box.top - (box.bottom - box.top) * v) / m;
    n += .6 * Math.max(...SOON.map(t => run.peril(x, y, t) || 0));
  }
  return n;
}
