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

// Labels (a hint, a gun's name, CHECKPOINT) are small and can move. None of them lies on RIG,
// on a shot that's here now or in a third of a second, or on somebody or something about to strike.
const SHOT = [0, .15, .3], BLOW = [.1, .4], STAY = 1, HOME = 3, CLEAR = .25, OFF = 1000;
export function busy(run, at, box) {
  const p = run.p, o = at(p.x, p.y), m = Math.max(4, Math.abs(at(p.x, p.y + 1).y - o.y));
  const on = (x, y, w, h) => { const X = o.x + (x - p.x) * m, Y = o.y - (y - p.y) * m; w = (w + .2) * m; h = (h + .2) * m; return X + w > box.left && X - w < box.right && Y + h > box.top && Y - h < box.bottom; };
  let n = on(p.x, p.y + .9, .5, .9) ? 4 : 0;
  for (const b of run.bolts) for (const t of SHOT) if (on(b.x + b.vx * t, b.y + b.vy * t, b.r || .3, b.r || .3)) { n += 2; break; }
  for (const f of run.foes) if (!f.dead && !f.ghost && !f.part && f.st !== 'latch' && on(f.x, f.y + (f.h || 1) / 2, (f.w || 1) / 2, (f.h || 1) / 2)) n++;
  if (run.boss) for (const u of [.1, .5, .9]) { const x = p.x + (box.left + (box.right - box.left) * u - o.x) / m, y = p.y + (o.y - (box.top + box.bottom) / 2) / m; if (BLOW.some(t => run.peril(x, y, t) > .3)) n += 2; }
  return n;
}
// Where a label hangs: on its own side, on the other, or on either one a storey up. It moves when something
// comes, but not for every shot, and goes home when it's quiet. With nowhere to go it fades (dim) until that has passed.
export class Berth {
  constructor() { this.i = 0; this.t = this.free = this.home = 0; this.dim = false; }
  // area(i): its box there, in pixels. i & 1: the other side, i & 2: up. fresh: it has only just come up.
  settle(run, dt, at, area, fresh) {
    const cost = i => { const b = area(i); return busy(run, at, b) + (b.left < 0 || b.right > innerWidth || b.top < innerHeight * .04 || b.bottom > innerHeight ? OFF : 0); };
    this.t += dt; let c = fresh ? 1e9 : cost(this.i);
    if (c > 0 && (fresh || this.t > STAY || c >= OFF)) {   // cut off by the edge: at once. The picture moves on, and KICKS YOU UP lost its end
      for (let i = 0; i < 4; i++) { const n = i === this.i && !fresh ? c : cost(i); if (n < c) { c = n; this.i = i; this.t = 0; } } if (fresh) this.dim = c % OFF > 0; }
    this.home = this.i && !cost(0) ? this.home + dt : 0; if (this.home > HOME) { this.i = 0; this.t = this.home = c = 0; }   // not at the first gap between two shots
    c %= OFF; this.free = c > 0 ? 0 : this.free + dt; if (c > 0) this.dim = true; else if (this.free > CLEAR) this.dim = false;
  }
}
