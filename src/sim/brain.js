import { clamp, hypot, angDiff, damp } from '../core/math.js';
import { move } from './body.js';
import { askToken, giveToken } from './director.js';
import { offset } from './terrain.js';

// What the immune system knows, shared by everything that thinks.
//   mind(run)     memory of RIG: which way he looks, camps, runs and dodges
//                 (face, camp seconds, vx, up = metres climbed a second)
//   sense(run,f)  what one enemy can tell right now
//   predict(run,t) where RIG will be, from whichever guess has been right lately
//   route / travel  how to get somewhere on foot, over the real ledges
//   ahead(run)    the ledges RIG will need next on the way up
//   role / turn   who pins, who flanks, who cuts him off, who waits
const NONE = [];

// ---------------------------------------------------------------- the ledges

// Everything you can stand on, cut where something solid stands on it, joined
// by every hop a body with these abilities could make. Kept per ability set and
// rebuilt only when the terrain changes (or now and then, if it moves).
// ab: { jump: highest hop, speed: fastest air speed, run: ground speed, g: gravity,
//       w: half width, h: height, climb: can go up block sides, rungs: can use ladders,
//       through: false for anything too big to drop through a deck }
export const HOUNDISH = { jump: 5, speed: 13, run: 9, g: 46, w: .5, h: 1 };
export const RIG = { jump: 5.6, speed: 10, run: 10.2, g: 60, w: .36, h: 1.7, climb: true, rungs: true, key: 'rig' };

// The map for a set of abilities. When the terrain changes, everyone keeps using
// the last one until the new one is drawn, a slice of work per step (see think).
export function nav(run, ab = RIG) {
  const m = mind(run), key = ab.key || (ab.key = [ab.jump, ab.speed, ab.g, ab.w, ab.h, !!ab.climb, !!ab.rungs, ab.through !== false].join());
  let G = m.graphs.get(key);
  if (!G) { const j = { sig: m.sig, gen: survey(run, ab, null) }; grind(run, j, Infinity); m.graphs.set(key, G = j.G); }
  else if (G.sig !== m.sig && !m.jobs.some(j => j.key === key)) m.jobs.push({ key, sig: m.sig, gen: survey(run, ab, G) });
  return G;
}
// Work is counted, never timed, so the same seed always gives the same game.
// A step's share comes to well under a millisecond.
const SHARE = 700, SLICE = 60;
function think(run, m) {
  let left = SHARE;
  while (left > 0 && m.jobs.length) {
    const j = m.jobs[0];
    if (j.ask) { if (j.ask.off) { m.jobs.shift(); continue; } if (j.sig !== m.sig) { j.sig = m.sig; j.gen = survey(run, RIG, m.graphs.get(RIG.key)); } }   // it changed again: start over
    left = grind(run, j, left);
    if (j.G) { m.jobs.shift(); if (j.ask) j.ask.G = j.G; else m.graphs.set(j.key, j.G); }
  }
}
function grind(run, j, left) {
  // Things that move are planned for at their average place, then met where they are.
  const T = run.T, at = T.movers.map(o => [o, o.px, o.py]); for (const [o] of at) { const q = usual(o); o.px = q[0]; o.py = q[1]; }
  if (j.ask) put(T, j.ask.o);
  while (left > 0) { const q = j.gen.next(); if (q.done) { j.G = q.value; j.G.sig = j.sig; break; } left -= q.value; }
  if (j.ask) take(T, j.ask.o);
  for (const [o, x, y] of at) { o.px = x; o.py = y; }
  return left;
}
// What if there were a block here? Answered over the next few steps: when the
// returned .G is there, roam(run, from, .G) says how far RIG could still get, and
// settle() makes the block real, map and all. Set .off to stop wondering.
export function suppose(run, box) { const m = mind(run), ask = { o: { dx: 0, dy: 0, px: 0, py: 0, live: true, ...box }, G: null }; nav(run, RIG); m.jobs.unshift({ ask, sig: '' }); return ask; }
// False if the terrain has changed since it was worked out: suppose() again.
export function settle(run, ask) {
  const m = mind(run); if (!ask.G || ask.G.sig !== shape(run.T)) return false;
  put(run.T, ask.o); m.sig = ask.G.sig = shape(run.T); m.graphs.set(RIG.key, ask.G); return true;
}
function put(T, o) { o.id = T.blocks.length; T.blocks.push(o); for (let i = Math.floor(o.x0 / T.size); i <= Math.floor(o.x1 / T.size); i++) { if (!T.bb.has(i)) T.bb.set(i, []); T.bb.get(i).push(o); } }
function take(T, o) { T.blocks.pop(); for (let i = Math.floor(o.x0 / T.size); i <= Math.floor(o.x1 / T.size); i++) T.bb.get(i).pop(); }
function usual(o) { if (!o.usual) { let x = 0, y = 0; for (let i = 0; i < 12; i++) { const q = offset(o.mv, i / 12 * (o.mv.period || 1)); x += q[0] / 12; y += q[1] / 12; } o.usual = [x, y]; } return o.usual; }
// Walkers declare their abilities once with know(); warm() then does all the
// thinking about a level up front instead of in the middle of a fight.
const KNOWN = [];
export function know(ab) { KNOWN.push(ab); return ab; }
export function warm(run) { nav(run, RIG); for (const ab of KNOWN) nav(run, ab); }
const top = (T, o, x) => (o.bar ? o.y : o.slab ? o.y1 + o.py : T.height(o, x));

// Draws the map. A generator: it yields the work done since the last yield.
function* survey(run, ab, old) {
  let w = 0;
  const T = run.T, S = [], at = new Map(), snap = new Map(), news = [];
  for (const o of [...T.floors, ...T.blocks]) { snap.set(o, o.live); if (old && (old.snap.get(o) ?? false) !== o.live) news.push([o.x0 + o.px - 2, Math.min(o.y0, o.y1) - 2 - ab.h, o.x1 + o.px + 2, Math.max(o.y0, o.y1) + 3]); }
  const add = (o, x0, x1) => {
    if (x1 - x0 < .5) return;
    const s = { i: S.length, o, x0, x1, links: [], floor: !o.slab && !o.bar, y0: 0, y1: 0 };
    s.y0 = top(T, o, x0); s.y1 = top(T, o, x1); s.lo = Math.min(s.y0, s.y1); s.hi = Math.max(s.y0, s.y1);
    S.push(s); if (!at.has(o)) at.set(o, []); at.get(o).push(s);
  };
  const cut = (o, x0, x1) => {
    let parts = [[x0, x1]];
    for (const b of T.blocks) {
      if (!b.live || b === o || b.x0 + b.px > x1 || b.x1 + b.px < x0) continue;
      const a = b.x0 + b.px - ab.w, c = b.x1 + b.px + ab.w, h = top(T, o, clamp((a + c) / 2, x0, x1));
      if (b.y0 + b.py > h + ab.h || b.y1 + b.py < h + .45) continue;
      parts = parts.flatMap(([l, r]) => (c < l || a > r ? [[l, r]] : [[l, a], [c, r]].filter(q => q[1] > q[0])));
    }
    for (const [l, r] of parts) add(o, l, r);
  };
  for (const f of T.floors) if (f.live && !f.driven) { cut(f, f.x0 + f.px, f.x1 + f.px); yield 6; }
  for (const b of T.blocks) if (b.live && !b.driven) { b.slab = true; if (b.y1 < 1e3) cut(b, b.x0 + b.px, b.x1 + b.px); yield 6; }
  if (ab.rungs) for (const b of T.bars) add({ bar: true, x0: b.x0, x1: b.x1, y: b.y - 1.95 }, b.x0, b.x1);
  const link = (a, b, l) => { l.a = a; l.b = b; a.links.push(l); };
  const Y = (s, x) => top(T, s.o, clamp(x, s.x0, s.x1));
  const air = Math.sqrt(8 * ab.jump / ab.g), far = ab.speed * (air + .3) + 1;

  // Would a leap from (x, y) to (tx, ty) actually get there?
  const flies = (a, b, x, tx) => {
    const y = Y(a, x), ty = Y(b, tx);
    for (const lift of [.55, 1.5, ab.jump]) {
      w += 14;
      const s = arc(tx - x, ty - y, ab, lift); if (!s) continue;
      let ok = true, px = x, py = y;
      for (let i = 1; i <= 16 && ok; i++) {
        const t = s.t * i / 16, nx = x + s.vx * t, ny = y + s.vy * t - ab.g * t * t / 2;
        if (i < 16 && (T.solid(nx, ny + .12) || T.solid(nx, ny + ab.h))) ok = false;
        if (ok && ny < py && i < 16) for (const q of [nx, nx - Math.sign(s.vx) * ab.w * .62]) { const g = T.ground(q, py, 0); if (g && g.y > ny && g.o !== b.o && g.y > ty - .3) ok = false; }
        px = nx; py = ny;
      }
      if (ok) { s.lift = lift; return s; }
    }
    return null;
  };
  // Patching an older graph? Keep every hop that nothing new could have touched.
  const same = new Map(), back = new Map();
  if (old) for (const s of S) { const q = (old.at.get(s.o) || NONE).find(q => q.x0 === s.x0 && q.x1 === s.x1); if (q) { same.set(s, q); back.set(q, s); } }
  const touched = (a, b) => { const x0 = Math.min(a.x0, b.x0), x1 = Math.max(a.x1, b.x1), y0 = Math.min(a.lo, b.lo) - 1, y1 = Math.max(a.hi, b.hi) + ab.jump + ab.h; return news.some(q => q[0] < x1 && q[2] > x0 && q[1] < y1 && q[3] > y0); };
  yield 20;
  const keep = (a, q) => { w += q.links.length * .3 + 1; for (const l of q.links) { const b = back.get(l.b); if (b && l.kind !== 'climb' && l.kind !== 'rungs' && !touched(a, b)) link(a, b, { ...l }); } };
  for (const [a, q] of same) { keep(a, q); if (w > SLICE) { yield w; w = 0; } }
  const warmTo = s => !same.has(s) || news.some(q => q[0] - far < s.x1 && q[2] + far > s.x0 && q[1] - 26 < s.hi && q[3] + ab.jump + 26 > s.lo);
  const hot = new Set(old ? S.filter(warmTo) : S), hots = [...hot]; yield 30;
  // The loops do their work in plain functions; only the handing out of slices is a generator's job.
  for (const a of S) { const list = hot.has(a) ? S : hots; for (let i = 0; i < list.length; i += 40) { pairs(a, list, i, Math.min(list.length, i + 40)); if (w > SLICE) { yield w; w = 0; } } }
  function pairs(a, list, i0, i1) { w += (i1 - i0) * .12; for (let i = i0; i < i1; i++) { const b = list[i];
    if (a === b) continue;
    const gap = Math.max(b.x0 - a.x1, a.x0 - b.x1);
    if (gap > far || b.lo - a.hi > ab.jump || a.lo - b.hi > 26) continue;
    if (old && same.has(a) && same.has(b) && !touched(a, b)) continue;
    const l = Math.max(a.x0, b.x0), r = Math.min(a.x1, b.x1), lap = r - l;
    // Step across where they touch.
    if (gap < .7) {
      const c = lap > 0 ? [l, r, (l + r) / 2] : [b.x0 >= a.x1 ? a.x1 : a.x0];
      const w = c.find(x => Math.abs(Y(a, x) - Y(b, x)) < .45);
      if (w !== undefined) {
        const flush = lap > 0 && Math.abs(Y(a, l) - Y(b, l)) < .2 && Math.abs(Y(a, r) - Y(b, r)) < .2;
        link(a, b, flush ? { kind: 'walk', x0: l, x1: r, t: .02 } : { kind: 'walk', x0: w, x1: w, tx: w, side: Math.sign((b.x0 + b.x1) / 2 - w) || 1, t: .02 }); continue;
      }
    }
    const mid = lap > 0 ? (l + r) / 2 : 0, dy = lap > 0 ? Y(b, mid) - Y(a, mid) : 0;
    if (lap > .9 && b.floor && dy > .3 && dy <= ab.jump) {
      // Straight up through it, from the widest stretch that's clear.
      const xs = [l + .4, l + lap * .33, l + lap * .66, r - .4].filter(x => { const q = Y(b, x) - Y(a, x); return q > .2 && q <= ab.jump && flies(a, b, x, x); });
      if (xs.length) { const x0 = Math.min(...xs), x1 = Math.max(...xs), s = flies(a, b, xs[0], xs[0]); link(a, b, { kind: 'jump', x0, x1, t: s.t, lift: s.lift }); continue; }
    }
    if (lap > .6 && a.floor && dy < -.3 && ab.through !== false) {
      // Straight down through our own floor.
      const xs = [l + .3, mid, r - .3].filter(x => { const g = T.ground(x, Y(a, x) - .2, 0); return g && g.o === b.o && !S.some(q => q !== a && x > q.x0 - ab.w && x < q.x1 + ab.w && Math.abs(Y(q, x) - Y(a, x)) < .3); });
      if (xs.length) link(a, b, { kind: 'drop', through: true, x0: Math.min(...xs), x1: Math.max(...xs), t: Math.sqrt(-2 * dy / ab.g) + .1 });
    }
    // Off either end of a, onto the nearest part of b.
    for (const side of [-1, 1]) {
      const e = side > 0 ? a.x1 : a.x0, near = side > 0 ? b.x0 : b.x1, other = side > 0 ? b.x1 : b.x0;
      if ((other - e) * side < .4) { // b lies back under or over us: only from beside it
        if (lap > 0 && b.o.slab && (near - (side > 0 ? a.x0 : a.x1)) * side > .3 && Y(b, near) > a.lo) jumpSide(a, b, side, near);
        continue;
      }
      const inside = (near - e) * side < 0, land = inside ? e + side * Math.min(1.4, (other - e) * side * .5) : near + side * Math.min(.9, (b.x1 - b.x0) * .4);
      const x = e - side * .25;
      const down = Y(a, x) - Y(b, land);
      if (inside && down > .3) { const g = T.ground(e + side * .5, Y(a, e) - .1, 0); if (g && g.o === b.o && !T.solid(e + side * .4, Y(a, e) + .5)) { link(a, b, { kind: 'drop', x0: e, x1: e, tx: e + side * .7, side, t: Math.sqrt(2 * down / ab.g) + .1 }); continue; } }
      const s = flies(a, b, x, land); if (s) { link(a, b, { kind: 'jump', x0: x, x1: x, tx: land, t: s.t, lift: s.lift }); continue; }
      if (b.o.slab && lap > 0) jumpSide(a, b, side, near);
    }
  } }
  function jumpSide(a, b, side, near) {
    const x = near - side * (ab.w + .5); if (x < a.x0 || x > a.x1) return;
    const s = flies(a, b, x, near + side * .6); if (s) link(a, b, { kind: 'jump', x0: x, x1: x, tx: near + side * .6, t: s.t, lift: s.lift });
  }
  const climbs = b => {
    if (!b.live || (ab.rungs && b.slick) || b.y1 - b.y0 < .9) return; w += 14;
    const tops = at.get(b) || NONE;
    for (const side of [-1, 1]) {
      const x = side > 0 ? b.x0 + b.px : b.x1 + b.px, up = tops.find(s => Math.abs((side > 0 ? s.x0 : s.x1) - x) < 1.2); if (!up) continue;
      for (const a of S) {
        const y = Y(a, x - side * .3);
        if (a === up || x - side * .5 < a.x0 - 1.6 || x - side * .5 > a.x1 + 1.6 || y > up.hi - .3 || y < b.y0 + b.py - ab.jump * .7) continue;
        if (T.ray(x - side * .4, y + .5, x - side * .4, up.hi)) continue;
        link(a, up, { kind: 'climb', wall: b, side, x0: clamp(x - side * (ab.w + .1), a.x0, a.x1), x1: clamp(x - side * (ab.w + .1), a.x0, a.x1), tx: x + side * .6, t: (up.hi - y) / 7 + .3 });
      }
    }
  };
  if (ab.climb) for (const b of T.blocks) { climbs(b); if (w > SLICE) { yield w; w = 0; } }
  const ladder = q => { w += 10; const by = S.filter(s => s.x1 >= q.x0 && s.x0 <= q.x1); for (const a of by) for (const b of by) {
    if (a === b || a.lo > q.y1 || a.hi < q.y0 - 3 || b.lo < a.hi + 1 || b.hi > q.y1 + 3) continue;
    const l = Math.max(a.x0, q.x0), r = Math.min(a.x1, q.x1);
    link(a, b, { kind: 'rungs', x0: l, x1: r, tx: clamp((l + r) / 2, b.x0 + .3, b.x1 - .3), t: (b.lo - a.hi) / 6.8 + .3 });
  } };
  if (ab.rungs) for (const q of T.rungs) { ladder(q); if (w > SLICE) { yield w; w = 0; } }
  const G = { S, at, ab, T, snap }; yield w;
  if (ab === RIG) G.way = yield* plan(run, G);
  return G;
}

// The stretch of ground at or under a point.
export function footing(G, x, y, on) {
  let best = null, bd = Infinity;
  if (on) for (const s of G.at.get(on) || NONE) { const d = Math.max(s.x0 - x, x - s.x1, 0); if (d < bd) { bd = d; best = s; } }
  if (best && bd < 1.5) return best;
  best = null; bd = Infinity;
  for (const s of G.S) {
    const off = Math.max(s.x0 - x, x - s.x1, 0), h = y - top(G.T, s.o, clamp(x, s.x0, s.x1));
    const d = off * 3 + (h < -.4 ? -h * 6 : h);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// Ledges can lie flush on each other, so standing somewhere can mean several.
function stands(G, x, y, on) {
  const a = footing(G, x, y, on), out = a ? [a] : [];
  if (a) for (const s of G.S) if (s !== a && x > s.x0 - .05 && x < s.x1 + .05 && Math.abs(top(G.T, s.o, x) - top(G.T, a.o, clamp(x, a.x0, a.x1))) < .15) out.push(s);
  return out;
}

// Cheapest way from here to every other stretch.
function flood(G, from, x, ab) {
  const best = new Map(from.map(s => [s, { c: 0, x, via: null }])), open = [...from];
  while (open.length) {
    let k = 0; for (let i = 1; i < open.length; i++) if (best.get(open[i]).c < best.get(open[k]).c) k = i;
    const s = open.splice(k, 1)[0], q = best.get(s); if (q.done) continue; q.done = true;
    for (const l of s.links) {
      const tx = clamp(q.x, l.x0, l.x1), c = q.c + Math.abs(tx - q.x) / (ab.run || 7) + l.t + (l.kind === 'walk' ? 0 : .22), n = best.get(l.b);
      if (n && n.c <= c) continue;
      best.set(l.b, { c, x: l.tx ?? tx, via: l, from: s, at: tx }); open.push(l.b);
    }
  }
  return best;
}

// The next thing to do to get from one point to another:
// { kind: 'walk' | 'jump' | 'drop' | 'climb', x, y, tx, ty, o, cost, hops, partial }
// Go to x; then, unless it's a walk, get to (tx, ty) by jumpTo or by dropping.
// partial means there's no way: this leads to the nearest place there is.
export function route(run, from, to, ab = HOUNDISH) {
  const G = nav(run, ab), A = stands(G, from.x, from.y, from.on), a = A[0], z = footing(G, to.x, to.y, to.on);
  if (!a || !z) return null;
  const goal = clamp(to.x, z.x0, z.x1), here = s => ({ kind: 'walk', x: goal, y: top(G.T, s.o, goal), tx: goal, ty: top(G.T, s.o, goal), o: s.o, cost: Math.abs(goal - from.x) / (ab.run || 7), hops: 0, last: true });
  if (A.includes(z)) return here(z);
  const F = flood(G, A, from.x, ab);
  let end = z, partial = false;
  if (!F.has(z)) {
    partial = true; let bd = Infinity;
    for (const [s] of F) { const x = clamp(to.x, s.x0, s.x1), d = hypot(x - to.x, (top(G.T, s.o, x) - to.y) * 1.3); if (d < bd) { bd = d; end = s; } }
    if (A.includes(end)) { const x = clamp(to.x, a.x0 + .4, a.x1 - .4), y = top(G.T, a.o, x); return { kind: 'walk', x, y, tx: x, ty: y, o: a.o, cost: Math.abs(x - from.x) / (ab.run || 7), hops: 0, last: true, partial }; }
  }
  let s = end, hops = 0; const cost = F.get(end).c;
  while (!A.includes(F.get(s).from)) { s = F.get(s).from; hops++; }
  const q = F.get(s), l = q.via, x = q.at, tx = l.tx ?? x;
  return { kind: l.kind, x, y: top(G.T, q.from.o, clamp(x, q.from.x0, q.from.x1)), tx, ty: top(G.T, s.o, clamp(tx, s.x0, s.x1)), o: s.o, through: l.through, lift: l.lift, side: l.side, wall: l.wall, cost, hops: hops + 1, partial };
}

// Ballistics. arc() is the raw solve; jumpTo() is "get me from f to there".
function arc(dx, dy, ab, lift = .55) {
  const g = ab.g || 46, cap = ab.jump || 6;
  let h = Math.max(dy, 0) + lift; if (h > cap + .4) h = cap + .4; if (h < dy + .1) return null;
  for (let i = 0; i < 8; i++) {
    const vy = Math.sqrt(2 * g * h), t = vy / g + Math.sqrt(2 * (h - dy) / g), vx = dx / t;
    if (Math.abs(vx) <= (ab.speed || 13)) return { vx, vy, t };
    if (h >= cap + .4) return null;
    h = Math.min(cap + .4, h * 1.35 + .2);
  }
  return null;
}
// { vx, vy, t } to land on (x, y) under gravity g. Flat and quick if it can be;
// higher if it must. o: { speed, jump, lift }. Null if out of reach.
export const jumpTo = (f, x, y, g = 46, o = {}) => arc(x - f.x, y - f.y, { g, jump: o.jump ?? 9, speed: o.speed ?? 15 }, o.lift ?? .55);

// Walk, hop and drop toward a goal using move(). Call it every step while f is
// travelling; it owns f.vx, f.vy and f.on. Returns 'go', 'prep' (crouched before
// a hop), 'air', 'land' (just did) or 'there'. o: { ab, speed, stop, prep, accel }
export function travel(run, f, to, dt, o) {
  const T = run.T, ab = o.ab, n = f.nav ||= { wait: 0, prep: 0 }, v = o.speed || ab.run;
  if (!f.on) {
    f.vy = Math.max(f.vy - ab.g * dt, -28);
    if (n.hold !== undefined) f.vx = n.fall === undefined ? n.hold : clamp((n.fall - f.x) * 6, -v * .7, v * .7);
    move(T, f, dt);
    if (f.on) { n.hold = n.fall = undefined; n.hop = null; n.wait = 0; f.vy = 0; f.vx *= .5; return 'land'; }
    return 'air';
  }
  n.wait -= dt;
  if (!n.hop || n.wait <= 0 || (n.hop.last && Math.abs(to.x - n.gx) > .6)) { if (!n.prep) { n.hop = route(run, f, to, ab); n.wait = .3 + (f.id % 7) * .02; n.gx = to.x; } }
  const h = n.hop; f.vy = 0;
  const go = (x, stop = .12) => {
    const d = x - f.x, want = Math.abs(d) < stop ? 0 : Math.sign(d) * Math.min(v, Math.abs(d) * 7 + .4), a = (o.accel || 40) * dt;
    f.vx += clamp(want - f.vx, -a, a); stay(T, f, dt); return Math.abs(d) < stop;
  };
  if (!h) { go(f.x); return 'there'; }
  if (h.last) return go(h.tx, o.stop || .2) ? 'there' : 'go';
  if (h.kind === 'walk') { go(h.tx + (h.side || 0) * (f.hw * .55 + .4), .05); if (f.on === h.o || Math.abs(f.x - h.tx) < .3) n.wait = Math.min(n.wait, .02); return 'go'; }
  if (h.kind === 'drop' && !h.through) { f.vx += clamp(h.side * v - f.vx, -60 * dt, 60 * dt); move(T, f, dt); if (!f.on) { n.hold = f.vx; n.fall = h.tx; } return 'go'; }
  if (Math.abs(f.x - h.x) > .3 && !n.prep) { go(h.x, .1); return 'go'; }
  if (h.kind === 'drop') { f.drop = f.on; f.on = null; f.vy = -3; n.hold = 0; n.fall = h.tx; return 'air'; }
  // A hop: gather, then go.
  n.prep += dt; f.vx = damp(f.vx, 0, 18, dt); stay(T, f, dt);
  if (n.prep < (o.prep ?? .16)) return 'prep';
  n.prep = 0;
  const ty = h.o.bar ? h.ty : T.height && (h.o.slab ? h.o.y1 + h.o.py : T.height(h.o, h.tx));
  // The same hop again? It didn't work last time: go higher.
  const id = h.x.toFixed(1) + h.tx.toFixed(1); n.again = n.id === id ? (n.again || 0) + 1 : 0; n.id = id; if (n.again > 4) n.again = 0;
  const s = h.kind === 'climb' ? null : arc(h.tx - f.x, ty - f.y, ab, h.lift + n.again * .8) || arc(h.tx - f.x, ty - f.y, { ...ab, speed: ab.speed * 1.2, jump: ab.jump + .6 }, h.lift);
  if (!s) { n.hop = null; n.wait = .4; return 'go'; }
  f.vx = n.hold = s.vx; f.vy = s.vy; f.on = null; f.y += .02;
  if (Math.abs(s.vx) > .5) f.dir = Math.sign(s.vx);
  run.emit('hop', { x: f.x, y: f.y, f });
  return 'air';
}

// Walk without going over the edge. Returns false if the edge stopped it.
export function stay(T, f, dt) {
  const s = Math.sign(f.vx), o = f.on, x = f.x + f.vx * dt + s * .12, out = s && o && (s > 0 ? x > o.x1 + o.px : x < o.x0 + o.px);
  const g = out && T.ground(x, f.y + .55, 0), held = out && (!g || f.y - g.y > .7);
  if (held) f.vx = 0;
  f.vy = o ? 0 : Math.max(f.vy - 46 * dt, -28); move(T, f, dt);          // nothing underfoot? then fall, whatever you were doing
  return !held;
}

// ----------------------------------------------------------------- RIG's way

// The ledges RIG needs next, nearest first: [{ x, y, x0, x1, o, kind, fx, fy }].
// (fx, fy) is where he'd leave the one before. Cut him off here, or weld it shut.
export function ahead(run, n = 3, from = run.p) {
  const G = nav(run, RIG), W = G.way, out = [];
  let s = footing(G, from.x, from.y, from.on), x = from.x;
  while (s && out.length < n) {
    const l = W.get(s)?.next; if (!l) break;
    const fx = clamp(x, l.x0, l.x1); x = l.tx ?? fx; const fy = top(G.T, s.o, clamp(fx, s.x0, s.x1)); s = l.b;
    if (l.kind === 'walk' && Math.abs(s.x1 - s.x0) < 3) continue;
    out.push({ x: clamp(x, s.x0, s.x1), y: top(G.T, s.o, clamp(x, s.x0, s.x1)), x0: s.x0, x1: s.x1, o: s.o, kind: l.kind, fx, fy });
  }
  return out;
}
// How far every stretch is from the way out, walking backwards from it.
function* plan(run, G) {
  let w = 0;
  const L = run.level, q = L.goal || L.exit || L.points.at(-1) || G.S.reduce((a, s) => (s.hi > a.y ? { x: s.x1, y: s.hi } : a), { x: 0, y: -1e9 });
  const end = footing(G, q.x, q.y + .2), into = new Map(), D = new Map(), open = []; if (!end) return D;
  for (const s of G.S) for (const l of s.links) { if (!into.has(l.b)) into.set(l.b, []); into.get(l.b).push(l); }
  const spread = function* (s) {
    open.push(s);
    while (open.length) {
      if ((w += .6 + open.length * .1) > SLICE) { yield w; w = 0; }
      let k = 0; for (let i = 1; i < open.length; i++) if (D.get(open[i]).c < D.get(open[k]).c) k = i;
      const s = open.splice(k, 1)[0], d = D.get(s); if (d.done) continue; d.done = true; ease(s, d);
    }
  };
  function ease(s, d) {
      for (const l of into.get(s) || NONE) {
        const wide = Math.abs((l.tx ?? (l.x0 + l.x1) / 2) - (d.next ? (d.next.x0 + d.next.x1) / 2 : l.tx ?? l.x0)) / 10, c = d.c + l.t + .2 + Math.min(1.5, wide), n = D.get(l.a);
        if (!n || n.c > c) { D.set(l.a, { c, next: l }); open.push(l.a); }
      }
  }
  D.set(end, { c: 0 }); yield* spread(end);
  // Some gaps are crossed on something that moves, or thrown by the wind. Bridge
  // what's left by the shortest leap of faith, so there's always a way on.
  const lost = new Map(), hopeful = (a, b) => 4 + Math.max(0, b.x0 - a.x1, a.x0 - b.x1) * .5 + Math.max(0, b.lo - a.hi) * .5 + Math.max(0, a.lo - b.hi) * .15;
  for (const a of G.S) if (!D.has(a)) { if ((w += D.size * .05) > SLICE) { yield w; w = 0; } let c = Infinity, to = null; for (const b of D.keys()) { const h = hopeful(a, b); if (h < c) { c = h; to = b; } } lost.set(a, { c, to }); }
  while (lost.size) {
    let a = null, h0 = null; for (const [q, h] of lost) if (!h0 || h.c < h0.c) { a = q; h0 = h; }
    const b = h0.to, x = clamp((b.x0 + b.x1) / 2, a.x0, a.x1), had = new Set(D.keys()), base = D.get(b).c;
    D.set(a, { c: base + h0.c, next: { kind: 'far', a, b, x0: x, x1: x, tx: clamp(x, b.x0, b.x1), t: h0.c } }); yield* spread(a);
    for (const q of D.keys()) if (!had.has(q)) { if ((w += lost.size * .06) > SLICE) { yield w; w = 0; } lost.delete(q); for (const [o, h] of lost) { const c = hopeful(o, q); if (c < h.c) { h.c = c; h.to = q; } } }
  }
  return D;
}
// Seconds of climbing left from a point, or Infinity if there's no way without breaking something.
export function wayOut(run, from = run.p) { const G = nav(run, RIG); return G.way.get(footing(G, from.x, from.y, from.on))?.c ?? Infinity; }

const shape = T => { let live = 0; for (const o of T.floors) if (o.live) live++; for (const o of T.blocks) if (o.live) live++; return T.blocks.length + '.' + live; };
// How many ledges RIG can get to from a point on his own legs, breaking nothing.
export function roam(run, from = run.p, G = nav(run, RIG)) {
  const s = footing(G, from.x, from.y, from.on); if (!s) return 0;
  const seen = new Set([s]), open = [s]; while (open.length) for (const l of open.pop().links) if (!seen.has(l.b)) { seen.add(l.b); open.push(l.b); }
  let n = 0; for (const q of seen) if (!q.o.crust) n++; return n;
}

// ------------------------------------------------------------------ RIG's mind

export function mind(run) {
  let m = run.mind;
  if (!m) m = run.mind = { frame: -1, t: run.time, graphs: new Map(), jobs: [], sig: '', face: run.p.dir, camp: 0, cx: run.p.x, cy: run.p.y, vx: 0, up: 0, land: null, dodge: { x: 0, up: 0, n: 0 }, watch: [], bets: [], off: { stay: 1.5, run: 1.5, up: 2.5 }, betT: 0, squad: [], squadT: 0, pinT: -9 };
  if (m.frame === run.frame) return m;
  const dt = Math.min(.1, run.time - m.t), p = run.p, T = run.T; m.frame = run.frame; m.t = run.time; m.land = null; m.guess = null;
  m.sig = shape(T); think(run, m);
  if (dt <= 0) return m;
  m.face = damp(m.face, p.aimDir, 4, dt); m.vx = damp(m.vx, p.vx, 5, dt); if (p.on || p.st !== 'air') m.stand = p.y; m.base = damp(m.base ?? p.y, m.stand ?? p.y, .5, dt); m.up = ((m.stand ?? p.y) - m.base) * .5;
  if (hypot(p.x - m.cx, p.y - m.cy) > 2.6) { m.cx = p.x; m.cy = p.y; m.camp = 0; } else m.camp += dt;
  // How did he get out of the way last time?
  for (const w of m.watch) if ((w.t -= dt) <= 0) {
    const d = m.dodge, k = d.n < 3 ? .5 : .3, x = clamp((p.x - w.x) * w.dir - w.go * w.dir, -5, 5);
    d.x += (x - d.x) * k; d.up += ((!p.on || p.y > w.y + 1 ? 1 : 0) - d.up) * k; d.n++; w.done = true;
  }
  if (m.watch.length) m.watch = m.watch.filter(w => !w.done);
  // Three standing bets on where he'll be in a second. Trust whichever keeps winning.
  for (const b of m.bets) if (run.time >= b.t) { m.off[b.k] = damp(m.off[b.k], Math.min(9, hypot(p.x - b.x, (p.y - b.y) * 1.2)), 2.2, .4); b.done = true; }
  if (m.bets.some(b => b.done)) m.bets = m.bets.filter(b => !b.done);
  if ((m.betT -= dt) <= 0) { m.betT = .4; const g = guesses(run, 1); for (const k in g) m.bets.push({ k, t: run.time + 1, ...g[k] }); }
  return m;
}
const landing = (run, m) => (m.land ||= run.landing());

function guesses(run, t) {
  const p = run.p, L = landing(run, mind(run)), m = run.mind, G = nav(run, RIG), s = footing(G, L.x, L.y);
  const left = Math.max(0, t - L.t), stay = { x: L.x, y: L.y };
  // Straight on, at the lean and the climb he's been keeping up.
  const v = clamp(p.vx * .5 + m.vx * .5, -10.2, 10.2), free = m.up > .7 || !s, rise = m.up * left, gx = L.x + v * left * .95, x = free ? gx : clamp(gx, s.x0 - 1, s.x1 + 1);
  const g = run.T.ground(x, L.y + rise + 2), go = { x, y: g && g.y > L.y - 6 ? g.y : L.y + rise };
  // Along the route: run to where the next hop starts, make it, and so on.
  let at = stay, u = left, pace = clamp(hypot(m.vx, m.up * 1.2) * 1.15, 4, 11);
  for (const n of ahead(run, 5, { x: L.x, y: L.y })) {
    const w = Math.abs(n.fx - at.x) / pace; if (u < w) { at = { x: at.x + Math.sign(n.fx - at.x) * pace * u, y: n.fy }; break; }
    u -= w; const j = Math.max(.15, hypot(n.x - n.fx, n.y - n.fy) / (pace * 1.05)); if (u < j * .45) { at = { x: n.fx, y: n.fy }; break; } u = Math.max(0, u - j); at = { x: n.x, y: n.y }; if (u <= 0) break;
  }
  return { stay, run: go, up: at };
}
// Where RIG will be t seconds from now: { x, y, sure 0..1, k }. Learned, not known.
export function predict(run, t = 1) {
  const m = mind(run), L = landing(run, m);
  if (L.t && t <= L.t + .15) return { x: L.x, y: L.y, sure: .9, k: 'land' };
  const g = guesses(run, t);
  let k = 'stay'; for (const q of ['run', 'up']) if (m.off[q] < m.off[k]) k = q;
  if (m.camp > 1.8) k = 'stay'; else if (m.up > 3.2) k = 'up';
  return { ...g[k], sure: clamp(1.2 - m.off[k] / 5, .1, 1), k };
}
// Call as an attack commits. The mind watches which way RIG jumps out of it...
export function note(run, f) { const p = run.p; mind(run).watch.push({ t: .42, x: p.x, y: p.y, dir: Math.sign(p.x - f.x) || 1, go: clamp(p.vx * .42, -4, 4) }); }
// ...so the next one can lead him: extra metres along dir, and whether he tends to jump.
export function lead(run, dir) { const m = mind(run), d = m.dodge, k = Math.min(1, d.n / 3) * (.45 + run.diagnosis * .18); return { x: d.x * dir * k, up: d.up > .55, n: d.n }; }

// What one enemy can tell. Good for this step only.
//   dx, dy, d     from its middle to RIG's        sees   clear line, not round a corner
//   aimed, aimT   he's pointing at us, how long    shot   ...and firing
//   behind        we're on the side he isn't facing    open  that side, -1 or 1
//   land          where he'll come down (x, y, t)      air   he can't change much right now
//   busy          charging a shot, or just got hurt    above metres he is above our feet
export function sense(run, f) {
  const s = f.sn ||= { aimT: 0, seenT: 0, at: -1, t: run.time };
  if (s.at === run.frame) return s;
  const m = mind(run), p = run.p, dt = Math.min(.1, run.time - s.t); s.at = run.frame; s.t = run.time;
  const x = f.x, y = f.y + f.h * .5, py = p.y + p.h * .5;
  s.dx = p.x - x; s.dy = py - y; s.d = hypot(s.dx, s.dy); s.above = p.y - f.y;
  s.sees = s.d < 28 && run.sees(x, y, p.x, py + .2);
  const off = Math.abs(angDiff(p.aim, Math.atan2(y - py - .3, x - p.x)));
  s.aimed = s.sees && off < .14 + Math.atan(Math.max(f.w, f.h) * .5 / Math.max(1, s.d));
  s.aimT = s.aimed ? s.aimT + dt : Math.max(0, s.aimT - dt * 3);
  s.seenT = s.sees ? s.seenT + dt : 0;
  s.shot = s.aimed && !!run.gun.firing;
  s.open = m.face > 0 ? -1 : 1; s.behind = Math.sign(-s.dx || 1) === s.open;
  s.land = landing(run, m); s.air = !p.on && p.st === 'air';
  s.busy = (run.gun.charge || 0) > .25 || p.hurtT > 0; s.safe = p.grace > .15;
  return s;
}
// How sharp the immune system is right now, 0..1. Tightens timing everywhere.
export const nerve = run => clamp(run.heat / 3.4, 0, 1);

// ------------------------------------------------------------------- the squad

// What each kind is good for, best first. Kinds not listed just wait.
export const LIKES = {
  bulwark: { pin: 4 }, mast: { pin: 2.4, wait: 1 }, phage: { pin: 3, cut: 1 }, hound: { flank: 3, cut: 2.5, pin: .4 },
  ywing: { flank: 2.6, cut: 1.5, pin: .6 }, mite: { flank: 1.4, pin: 1 }, killer: { flank: 2, pin: 1.5, cut: 1 }, carrier: {}, platelet: {},
};
// Ask every step (or often): { job, side, x, y }. job is one of
//   pin    hold his attention from the side he's facing
//   flank  get round to the side he isn't
//   cut    be waiting on the next ledge up
//   wait   stay out of it, behind cover if there is any
// side is which side of RIG to be on; (x, y) is a sensible place to stand.
export function role(run, f) {
  const m = mind(run), q = f.squad ||= { job: 'wait', since: -9, side: Math.sign(f.x - run.p.x) || 1, bored: 0 };
  q.last = run.time;
  if (!m.squad.includes(f)) m.squad.push(f);
  if (run.time - m.squadT > .25) { m.squadT = run.time; sortOut(run, m); }
  return q;
}
function sortOut(run, m) {
  const p = run.p, open = m.face > 0 ? -1 : 1, t = run.time, crew = m.squad = m.squad.filter(f => !f.dead && t - f.squad.last < .6), next = ahead(run, 2), D = run.diagnosis;
  const near = crew.filter(f => hypot(f.x - p.x, f.y - p.y) < 34), left = new Set(near);
  const climbing = m.up > 1.3;
  const cut = next[1] || next[0], slots = { pin: 1, flank: Math.max(1, Math.min(1 + (D > 1), near.length - 1)), cut: cut && (near.length > 2 || climbing) ? 1 : 0 };
  const post = { pin: { side: -open, x: p.x - open * 6.5, y: p.y }, flank: { side: open, x: p.x + open * 5, y: p.y }, cut: cut && { side: Math.sign(cut.x - p.x) || 1, x: cut.x, y: cut.y } };
  for (const job of climbing ? ['cut', 'pin', 'flank'] : ['pin', 'flank', 'cut']) for (let n = 0; n < slots[job]; n++) {
    let best = null, bs = -Infinity; const at = post[job];
    for (const f of left) {
      const like = (LIKES[f.k] || {})[job]; if (!like || like < 1 && near.length < 2) continue;
      const s = like - hypot(f.x - at.x, (f.y - at.y) * 1.4) * .12 + (f.squad.job === job ? 1.1 : 0) - (Math.sign(f.x - p.x) !== at.side && job !== 'cut' ? .3 : 0);
      if (s > bs) { bs = s; best = f; }
    }
    if (!best) break;
    left.delete(best); set(best, job, at, t);
  }
  m.pinned = near.some(f => f.squad.job === 'pin' && !left.has(f));
  for (const f of left) { const c = cover(run, f); set(f, 'wait', c || { side: Math.sign(f.x - p.x) || 1, x: p.x + (Math.sign(f.x - p.x) || 1) * (9 + f.id % 3 * 1.6), y: p.y }, t); }
}
function set(f, job, at, t) { const q = f.squad; if (q.job !== job) { q.job = job; q.since = t; } q.side = at.side; q.x = at.x; q.y = at.y; }

// May I attack now? Takes a token if so (give it back with done()). The pin goes
// when it likes. A flanker waits for RIG to be looking at the pin, up to a point.
export function turn(run, f, cost = 1) {
  const m = mind(run), q = f.squad, s = sense(run, f), t = run.time;
  if (f.token) return true;
  if (q) {
    if (q.asked === undefined || t - q.asked > .5) q.bored = t;
    q.asked = t;
    const patience = 2.4 - nerve(run) * 1.6;
    if (q.job === 'wait' && t - q.bored < patience * 1.6) return false;
    if (q.job === 'flank' && m.pinned && s.aimed && !s.busy && t - m.pinT > .9 && t - q.bored < patience) return false;
  }
  if (!askToken(run, f, cost)) return false;
  if (q?.job === 'pin') m.pinT = t;
  if (q) q.asked = undefined;
  return true;
}
export const done = giveToken;

// A spot in the lee of the nearest shield, or null.
export function cover(run, f, r = 22) {
  let best = null, bd = r, k = 0;
  for (const q of run.foes) if (!q.dead && q !== f && q.shield > 0) { const d = hypot(q.x - f.x, (q.y - f.y) * 2); if (d < bd) { bd = d; best = q; } }
  if (!best) return null;
  for (const q of run.foes) if (!q.dead && q.lee === best && q.id < f.id) k++;
  f.lee = best;
  return { x: best.x - best.dir * (best.w * .5 + 1 + k * 1.1), y: best.y, side: Math.sign(best.x - run.p.x) || 1, dir: best.dir, f: best };
}
