import { clamp } from '../core/math.js';

// Everything solid. Three kinds:
//   floor  a line you can stand on and jump up through. May slope.
//   block  a solid box. Its sides can be clung to and climbed.
//   rung   an area of the hull you can climb freely; bar is a pipe to hang from.
// Any of them may move (mv) and any of them may be breakable (hp). Something
// "driven" has no mv of its own: its owner (a boss, a wheel) sets x0..y1 and
// the carry dx, dy each step. See drive().
export class Terrain {
  constructor(level) {
    this.floors = alike(level.floors); this.blocks = alike(level.blocks);
    this.driven = { floors: [], blocks: [] };
    this.rungs = level.rungs || [];
    this.bars = level.bars || [];
    this.movers = [...this.floors, ...this.blocks].filter(o => o.mv);
    this.index();
  }
  index() {
    // Buckets along x keep every query cheap in long levels.
    const size = 8, put = (map, o, x0, x1, r) => {
      for (let i = Math.floor((x0 - r) / size); i <= Math.floor((x1 + r) / size); i++) {
        if (!map.has(i)) map.set(i, []);
        map.get(i).push(o);
      }
    };
    this.fb = new Map(); this.bb = new Map();
    for (const f of this.floors) put(this.fb, f, f.x0, f.x1, f.mv ? reach(f.mv) : 0);
    for (const b of this.blocks) put(this.bb, b, b.x0, b.x1, b.mv ? reach(b.mv) : 0);
    this.size = size;
  }
  addBlock(b) {
    const o = { id: this.blocks.length, dx: 0, dy: 0, px: 0, py: 0, live: true, ...b };
    this.blocks.push(o);
    for (let i = Math.floor(o.x0 / 8); i <= Math.floor(o.x1 / 8); i++) {
      if (!this.bb.has(i)) this.bb.set(i, []);
      this.bb.get(i).push(o);
    }
    return o;
  }
  // A floor or block that its owner moves by hand. Set its corners with place().
  addDriven(kind, o) {
    const list = kind === 'floor' ? this.floors : this.blocks, q = { id: list.length, dx: 0, dy: 0, px: 0, py: 0, live: true, driven: true, look: 'none', ...o };
    list.push(q); this.driven[kind + 's'].push(q); return q;
  }
  // Move a driven floor's ends (or a block's corners); whoever stands on it rides along.
  place(q, x0, y0, x1, y1) { q.dx = (x0 + x1 - q.x0 - q.x1) / 2; q.dy = (y0 + y1 - q.y0 - q.y1) / 2; q.x0 = x0; q.y0 = y0; q.x1 = x1; q.y1 = y1; }
  floorsNear(x) { const a = this.fb.get(Math.floor(x / this.size)) || none, d = this.driven.floors; return d.length ? a.concat(d) : a; }
  blocksNear(x) { const a = this.bb.get(Math.floor(x / this.size)) || none, d = this.driven.blocks; return d.length ? a.concat(d) : a; }
  step(t, dt) {
    for (const o of this.movers) {
      const [nx, ny] = offset(o.mv, t);
      o.dx = nx - o.px; o.dy = ny - o.py; o.px = nx; o.py = ny;
    }
  }
  height(f, x) {
    const a = f.x0 + f.px, b = f.x1 + f.px;
    const k = clamp((x - a) / (b - a), 0, 1);
    return f.y0 + (f.y1 - f.y0) * k + f.py;
  }
  // Highest floor or block top under x, at or below y (with a little tolerance).
  ground(x, y, tol = .05) {
    let best = null, by = -Infinity;
    // The level's own near x, then what somebody moves by hand: two lists rather than a new one for every question.
    const i = Math.floor(x / this.size);
    for (let own = 0, l = this.fb.get(i) || none; own < 2; own++, l = this.driven.floors) for (const f of l) {
      if (!f.live || x < f.x0 + f.px || x > f.x1 + f.px) continue;
      const h = this.height(f, x);
      if (h <= y + tol && h > by) { by = h; best = f; }
    }
    for (let own = 0, l = this.bb.get(i) || none; own < 2; own++, l = this.driven.blocks) for (const b of l) {
      if (!b.live || x < b.x0 + b.px || x > b.x1 + b.px) continue;
      const h = b.y1 + b.py;
      if (h <= y + tol && h > by) { by = h; best = b; }
    }
    return best && { o: best, y: by };
  }
  // Is a point inside something solid?
  solid(x, y) {
    for (let own = 0, l = this.bb.get(Math.floor(x / this.size)) || none; own < 2; own++, l = this.driven.blocks) for (const b of l) {
      if (b.live && x > b.x0 + b.px && x < b.x1 + b.px && y > b.y0 + b.py && y < b.y1 + b.py) return b;
    }
    return null;
  }
  // First block hit by a segment. Returns { o, k, x, y, nx, ny } or null.
  ray(x0, y0, x1, y1) {
    let best = null, bk = 1;
    const dx = x1 - x0, dy = y1 - y0;
    const lo = Math.floor(Math.min(x0, x1) / this.size), hi = Math.floor(Math.max(x0, x1) / this.size);
    for (let i = lo; i <= hi + (this.driven.blocks.length ? 1 : 0); i++) for (const b of (i > hi ? this.driven.blocks : this.bb.get(i)) || none) {
      if (!b.live) continue;
      const ax = b.x0 + b.px, bx = b.x1 + b.px, ay = b.y0 + b.py, by = b.y1 + b.py;
      let t0 = 0, t1 = bk, nx = 0, ny = 0, ok = true;
      if (Math.abs(dx) < 1e-9) { if (x0 <= ax || x0 >= bx) ok = false; }
      else {
        let a = (ax - x0) / dx, c = (bx - x0) / dx, n = -1;
        if (a > c) { [a, c] = [c, a]; n = 1; }
        if (a > t0) { t0 = a; nx = n; ny = 0; }
        t1 = Math.min(t1, c);
      }
      if (ok) {
        if (Math.abs(dy) < 1e-9) { if (y0 <= ay || y0 >= by) ok = false; }
        else {
          let a = (ay - y0) / dy, c = (by - y0) / dy, n = -1;
          if (a > c) { [a, c] = [c, a]; n = 1; }
          if (a > t0) { t0 = a; nx = 0; ny = n; }
          t1 = Math.min(t1, c);
        }
      }
      if (ok && t0 < t1 && t0 < bk) { bk = t0; best = { o: b, k: t0, x: x0 + dx * t0, y: y0 + dy * t0, nx, ny }; }
    }
    return best;
  }
  rungAt(x, y) {
    for (const r of this.rungs) if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) return r;
    return null;
  }
  barAt(x, y, tol) {
    for (const b of this.bars) if (x > b.x0 && x < b.x1 && Math.abs(b.y - y) < tol) return b;
    return null;
  }
}
const none = [];
// Every floor of a level gets the same fields in the same order, also those that only another one needs. These are the most
// asked things in the whole game, and the engine finds a field several times faster where all objects look alike.
const alike = list => { const more = new Set(); for (const o of list) for (const k in o) more.add(k); return list.map((o, id) => { const q = { x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1, px: 0, py: 0, dx: 0, dy: 0, live: true, id }; for (const k of more) if (!(k in q)) q[k] = o[k]; return q; }); };
const reach = mv => Math.max(Math.abs(mv.x || 0), mv.r || 0) + .5;

// Movers are pure functions of time. kind: sine (default), or piston, which
// waits, slams across, waits, and returns slowly; lift, which eases between two
// stops; and wheel, which rides a circle of radius r (author it at the hub).
export function offset(mv, t) {
  if (mv.kind === 'wheel') { // n: ratchets round n notches a turn, one per period, resting between
    const v = t / mv.period + (mv.at || 0), n = Math.floor(v);
    const a = ((mv.phase || 0) + (mv.n ? (n + s(Math.min(1, (v - n) / (mv.move || .3)))) / mv.n : v) * (mv.dir || 1)) * Math.PI * 2;
    return [Math.cos(a) * mv.r, Math.sin(a) * mv.r];
  }
  const u = ((t / mv.period + (mv.phase || 0)) % 1 + 1) % 1;
  let k;
  if (mv.kind === 'piston') k = u < .4 ? 0 : u < .48 ? ((u - .4) / .08) ** 2 : u < .7 ? 1 : 1 - (u - .7) / .3;
  else if (mv.kind === 'lift') k = u < .1 ? 0 : u < .45 ? s((u - .1) / .35) : u < .6 ? 1 : u < .95 ? 1 - s((u - .6) / .35) : 0;
  else k = .5 - .5 * Math.cos(u * Math.PI * 2);
  return [(mv.x || 0) * k, (mv.y || 0) * k];
}
const s = k => k * k * (3 - 2 * k);
