import { clamp } from '../../core/math.js';
import { to } from './index.js';
import { seen, above } from './settle.js';

// Nobody appears out of nothing. To the titan you're an infection, and it lets out what
// deals with one: a plate in the deck rattles, lifts, and somebody squeezes out from under
// it. What's too big for that, or comes from higher up, falls in over the top edge of the
// picture, with its shadow on the deck ahead of it. A sentry who sleeps,
// a crab with a den and a mast on its post have been there all along (settle.js).
//   bring(run, () => run.addFoe(...))  puts somebody down, with an entrance if anyone could see it appear.
//   greet(run, f)  the same for somebody who's there already, right after addFoe(). Not for flyers and phages.
// Coming in, it can be shot as soon as it shows, and it hurts nobody until it's landed.
// f.lid: it's still under the plate. f.landing: where it's going to stand. f.meek: harmless until then.
export const LID = { wait: .2, out: .32 }, GRIT = .38;   // GRIT: so long before whoever falls in, what they've kicked loose comes down
const WIDE = { mite: 1.3, hound: 2.7, platelet: 1.7, bulwark: 2.4, mast: 2.1 }, HOP = { mite: 6, hound: 5, platelet: 5, bulwark: 0, mast: 0 }, HEAVY = new Set(['bulwark', 'mast']), DEEP = .55;
const PLATED = new Set(['plate', 'girder', 'rib', 'food', 'armor', 'duct', 'flesh']);   // flat (RASH's flesh is planked over), and hollow enough for somebody to be under it. FEVER's ribs aren't: there they fall in

// Flyers and phages come from elsewhere: they start beyond the top edge (or the side, under a roof), before they've made
// up their mind where to go first. addFoe() asks while the director is bringing somebody.
const FLIES = new Set(['ywing', 'phage']);
export function outside(run, k, x, y) {
  if (!FLIES.has(k) || !seen(run, x, y)) return null;
  for (let i = 0; i <= 12; i++) { const X = x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.5, top = above(run, X, y); if (top !== null && X > 1 && X < run.path.length - 1) return [X, top]; }
  for (const s of [Math.sign(x - run.p.x) || 1, Math.sign(run.p.x - x) || -1]) { const X = run.p.x + s * 28.5; if (X > 1 && X < run.path.length - 1 && !run.T.solid(X, y)) return [X, y]; }
  return null;
}
// Whoever spawn() puts down comes in by a door.
export function bring(run, spawn) { const n = run.foes.length; run.atDoor = true; spawn(); run.atDoor = false; for (const f of run.foes.slice(n)) greet(run, f); }

export function greet(run, f) {
  if (f?.k === 'carrier' && f.st === 'doze' && seen(run, f.x, f.y)) { const top = above(run, f.x, f.y); if (top !== null) { f.y = top; f.came = 'in'; } return f; }   // sinks down to where it's going to doze
  if (!f || !WIDE[f.k] || f.asleep || !seen(run, f.x, f.y)) return f;
  const g = run.T.ground(f.x, f.y + .6, .1), high = !g || f.y - g.y > 2;
  const big = HEAVY.has(f.k); return (high || big) && fall(run, f, g) || lift(run, f, g) || !high && !big && fall(run, f, g) || f;
}

// Somebody's standing there already: not into them.
const taken = (run, f, x, y) => run.foes.some(q => q !== f && !q.dead && !q.part && Math.abs((q.landing?.x ?? q.x) - x) < (q.w + f.w) / 2 + .2 && Math.abs((q.landing?.y ?? q.y) - y) < 2.6);

// ------------------------------------------------------------- a plate in the deck
function lift(run, f, g) {
  const at = g && place(run, f, g); if (!at) return null;
  f.lid = { t: 0, ...at, side: Math.sign(at.x - run.p.x) || 1 }; f.landing = { x: at.x, y: at.y }; f.meek = f.ghost = true; f.x = at.x; f.y = at.y - DEEP; f.vx = f.vy = 0; f.dir = -f.lid.side;
  f.came = 'lid'; run.emit('lid', { x: at.x, y: at.y, w: at.w, a: at.a, side: f.lid.side, f }); return f;
}
// As near as can be to where it was meant to be: on the same deck, all of the plate on it, and not under RIG's boots.
function place(run, f, g) {
  const T = run.T, p = run.p, o = g.o, w = WIDE[f.k] * Math.min(1.2, Math.max(.85, f.size || 1)), hw = w / 2 + .12; if (o.mv || o.hp || o.loose || o.driven || !PLATED.has(o.look)) return null;
  const block = T.blocks.includes(o), top = x => (block ? o.y1 : T.height(o, x)), away = Math.sign(f.x - p.x) || 1;
  for (let i = 0; i <= 16; i++) {
    const x = f.x + (i % 2 ? away : -away) * Math.ceil(i / 2) * .5, y = top(x); if (x - hw < o.x0 || x + hw > o.x1) continue;
    if (Math.abs(x - p.x) < w / 2 + 1.4 && Math.abs(y - p.y) < 3.5) continue;
    if ([-1, 0, 1].some(s => { const q = T.ground(x + s * hw, y + .5, .05); return !q || q.o !== o || T.solid(x + s * hw, y + .6); })) continue;   // something stands on it
    if (taken(run, f, x, y)) continue;
    if (run.foes.some(q => q.lid && Math.abs(q.lid.y - y) < 1 && Math.abs(q.lid.x - x) < (q.lid.w + w) / 2 + .1)) continue;   // another plate's open there
    return { x, y, w, a: Math.atan2(top(x + hw) - top(x - hw), hw * 2), o };
  }
  return null;
}
// Up there, out of the picture, until the grit has a head start.
export function hangBack(f, dt) { f.grit -= dt; f.vx = f.vy = 0; f.stT = 0; }
// Under the plate, then up through the hole, then a hop, and from there on it's itself.
export function comeOut(run, f, dt) {
  const L = f.lid; L.t += dt; const k = clamp((L.t - LID.wait) / LID.out, 0, 1);
  if (L.t >= LID.wait && f.ghost) { f.ghost = false; run.emit('lidOpen', { x: L.x, y: L.y, w: L.w, f }); }
  f.vx = f.vy = 0; f.x = L.x; f.y = L.y - (1 - k) * DEEP; f.stT = 0;
  if (k < 1 && L.o.live) return;
  f.lid = null; f.ghost = false; f.y = L.y + .05; f.vy = HOP[f.k]; to(f, 'drop');
}

// ------------------------------------------------------ over the top edge, shadow first
// Onto the deck it was meant for, a few steps to the side if something hangs over it there. Failing that, onto whatever hangs over it.
function fall(run, f, g) {
  const T = run.T, p = run.p; let best = null, last = null;
  for (let i = 0; i <= 16 && !best; i++) {
    const x = f.x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .5, top = above(run, x, g ? g.y : f.y - 4); if (top === null) continue;
    const q = T.ground(x, top, 0); if (!q || top < q.y + .3 || Math.abs(x - p.x) < 1.6 && q.y < p.y + 3 || taken(run, f, x, q.y)) continue;   // never on his head, and not into somebody else
    if (g && q.o === g.o) best = { x, y: q.y, top, o: q.o }; else if (!last && Math.abs(q.y - f.y) < 14) last = { x, y: q.y, top, o: q.o };
  }
  best ||= last;
  if (!best && !g) { const top = above(run, f.x, f.y); if (top === null || top <= f.y) return null; f.meek = true; f.y = f.sky = top; f.vx = f.vy = 0; f.came = 'fall'; return f; }   // nothing under it at all: then it falls through the whole picture, and not from the middle
  if (!best) return null;
  f.landing = { x: best.x, y: best.y, o: best.o, up: best.y - (best.o.py || 0) };   // up: without how far that deck has moved
  f.meek = true; f.grit = GRIT; f.x = best.x; f.y = f.sky = best.top; f.vx = f.vy = 0; f.came = 'fall'; run.emit('dropIn', { x: best.x, y: best.y, from: best.top, on: f.landing, f }); return f;
}
export function landed(run, f) {
  if (f.lid || f.st === 'drop') return; if (f.sky && f.k === 'mite') run.emit('tap', { x: f.x, y: f.y, f });
  f.meek = false; f.landing = null; f.sky = 0;
}
