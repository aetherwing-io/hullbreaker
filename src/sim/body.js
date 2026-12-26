import { clamp } from '../core/math.js';

// Move an upright box (x centre, y feet, hw half width, h height) through the
// terrain. Sets b.on (what it stands on), b.wall (-1, 0, 1), b.wallO, b.roof.
// Shared by RIG and by every enemy that walks.
export function move(T, b, dt, o = {}) {
  const was = b.on;
  b.wall = 0; b.wallO = null; b.roof = null;
  if (was && was.live) { b.x += was.dx; b.y += was.dy; }

  // A moving block may have come to us. Step out the short way.
  for (let own = 0, l = T.bb.get(Math.floor(b.x / T.size)) || none; own < 2; own++, l = T.driven.blocks) for (const q of l) {
    if (!q.live || !(q.mv || q.driven)) continue;
    const ax = q.x0 + q.px - b.hw, bx = q.x1 + q.px + b.hw, ay = q.y0 + q.py - b.h, by = q.y1 + q.py;
    if (b.x > ax && b.x < bx && b.y > ay && b.y < by) {
      const l = b.x - ax, r = bx - b.x, u = by - b.y, d = b.y - ay, m = Math.min(l, r, u, d);
      if (m === u) { b.y = by; b.on = q; } else if (m === l) b.x = ax; else if (m === r) b.x = bx;
      else if (q.dy < 0) b.crush = q;              // only a block on its way down crushes
      else if (!(q.dy > 0)) b.x = l < r ? ax : bx;  // one that has stopped pushes aside, and a rising one is leaving
    }
  }

  // Sideways.
  const dx = b.vx * dt;
  const x0 = b.x; let nx = b.x + dx;
  if (dx) {
    for (const q of near(T, b.x, nx, b.hw)) {
      if (!q.live) continue;
      const ax = q.x0 + q.px, bx = q.x1 + q.px, ay = q.y0 + q.py, by = q.y1 + q.py;
      if (b.y + .04 >= by || b.y + b.h - .04 <= ay) continue;
      if (was && by - b.y < .5 && !T.solid(b.x + Math.sign(dx) * b.hw, by + b.h * .5)) {
        if (nx + b.hw > ax && nx - b.hw < bx) { b.y = by + .001; continue; }
      }
      if (dx > 0 && b.x + b.hw <= ax + .02 && nx + b.hw > ax) { nx = ax - b.hw; b.wall = 1; b.wallO = q; }
      if (dx < 0 && b.x - b.hw >= bx - .02 && nx - b.hw < bx) { nx = bx + b.hw; b.wall = -1; b.wallO = q; }
    }
  }
  b.x = nx;

  // Up and down.
  const dy = b.vy * dt, py = b.y;
  let ny = py + dy;
  b.on = null;
  if (b.vy <= 0) {
    let top = -Infinity, hit = null;
    const slack = was ? .34 + Math.abs(dx) * 1.2 : .06 + Math.abs(dx) * 1.1;
    for (let own = 0, l = T.fb.get(Math.floor(b.x / T.size)) || none; own < 2; own++, l = T.driven.floors) for (const f of l) {
      if (!f.live || f === b.drop) continue;
      const a = f.x0 + f.px - b.hw * .55, c = f.x1 + f.px + b.hw * .55;
      if (b.x < a || b.x > c) continue;
      const h = T.height(f, b.x);
      const reach = was === f ? .4 : slack;
      // Whoever is standing stays down when the next piece begins a hand lower: over the crest of a ramp nobody hops.
      if (py + reach >= h && ny <= h + (was === f ? .4 : was ? .24 : 0) && h > top) { top = h; hit = f; }
    }
    for (const q of near(T, b.x, b.x, b.hw)) {
      if (!q.live) continue;
      if (b.x + b.hw * .8 < q.x0 + q.px || b.x - b.hw * .8 > q.x1 + q.px) continue;
      const h = q.y1 + q.py;
      if (py + .3 >= h && ny <= h + (was === q ? .1 : 0) && h > top) { top = h; hit = q; }
    }
    if (hit && !(o.fly)) { ny = top; b.on = hit; }
  } else {
    // On his way up, and still a floor can overtake his boots: a steep road he's flung against, a lift that
    // rises faster than he does. Whoever was above it before this step isn't below it after. Only RIG, and only on
    // the level's own floors: what a boss moves (the Hand's fingers, steep as walls) would snatch him out of a jump.
    // BRITTLE's plates are a road, even when it bucks.
    if (o.rig) for (let own = 0, l = T.fb.get(Math.floor(b.x / T.size)) || none; own < 2; own++, l = T.driven.floors) for (const f of l) {
      if (own && !f.plate || !f.live || f === b.drop || b.x < f.x0 + f.px || b.x > f.x1 + f.px) continue;
      const h = T.height(f, b.x); if (ny < h && py >= T.height(f, x0 + (f.dx || 0)) - (f.dy || 0) - .02) { ny = h; b.on = f; }
    }
    for (const q of near(T, b.x, b.x, b.hw)) {
      if (!q.live) continue;
      if (b.x + b.hw * .9 < q.x0 + q.px || b.x - b.hw * .9 > q.x1 + q.px) continue;
      const lo = q.y0 + q.py;
      if (py + b.h <= lo + .05 && ny + b.h > lo) { ny = lo - b.h; b.vy = Math.min(b.vy, 0); b.roof = q; }
    }
  }
  b.y = ny;
  if (b.drop && (!b.drop.live || b.y < T.height(b.drop, clamp(b.x, b.drop.x0, b.drop.x1)) - .5)) b.drop = null;
  return b;
}

// The blocks near a stretch, each once. Mostly that's one bucket as it stands: nothing to build. Don't change what you get.
function near(T, x0, x1, r) {
  const lo = Math.floor((Math.min(x0, x1) - r - .1) / T.size), hi = Math.floor((Math.max(x0, x1) + r + .1) / T.size), d = T.driven.blocks;
  if (lo === hi && !d.length) return T.bb.get(lo) || none;
  const out = []; for (let i = lo; i <= hi; i++) { const l = T.bb.get(i); if (l) for (const q of l) if (lo === hi || !out.includes(q)) out.push(q); }
  for (const q of d) out.push(q); return out;
}
const none = [];
