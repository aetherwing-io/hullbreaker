import { clamp } from '../core/math.js';
import { dropCell } from './cells.js';
import { bring } from './foes/enter.js';

// Hands out the level's authored encounters as RIG reaches them, adds pressure
// to match the diagnosis, and rations attacks so a crowd stays fair to fight.
export function makeDirector(run) {
  const L = run.level;
  const d = {
    waves: L.waves.map(w => ({ ...w, done: false })),
    points: L.points.map((q, i) => ({ ...q, i, done: i <= run.checkpoint.i, x0: q.x, y0: q.y, face: run.path.face(q.x).i })),
    lines: (L.lines || []).map(q => ({ ...q, done: q.y !== undefined && q.y < run.p.y - 4 })),
    items: L.items.map(q => ({ ...q, done: false })),
    tokens: 0, ambient: 4, pending: [],
  };
  if (run.checkpoint.i >= 0) for (const w of d.waves) if ((!w.boss && (w.box ? w.box[3] : w.y) < run.p.y - 1) || w.before <= run.checkpoint.i) w.done = true;
  return d;
}
// A hatch that has fallen off the wall has fallen: dying doesn't put it back. Everything else can walk in again.
export const spot = (x, y) => x.toFixed(1) + ' ' + y.toFixed(1);
const inside = (b, p) => p.x >= b[0] && p.y >= b[1] && p.x <= b[2] && p.y <= b[3];

export function stepDirector(run, dt) {
  const d = run.director, p = run.p;
  for (const w of d.waves) {
    if (w.done || !inside(w.box, p) || (w.heat && run.heat < w.heat)) continue;
    w.done = true;
    if (w.boss) { run.startBoss(w.boss, w); continue; }
    if (w.do) w.do(run);
    for (const [k, x, y, o] of w.foes || []) if (k !== 'iris' || !run.flags.fell?.[spot(x, y)]) d.pending.push({ t: o?.wait || 0, k, x, y, o });
  }
  for (const q of d.pending) { q.t -= dt; if (q.t <= 0) { q.gone = true; bring(run, () => run.addFoe(q.k, q.x, q.y, q.o)); } }
  if (d.pending.length) d.pending = d.pending.filter(q => !q.gone);
  for (const q of d.items) if (!q.done && Math.abs(q.x - p.x) < 26 && Math.abs(q.y - p.y) < 20 && (!q.after || run.flags[q.after] && !run.duel)) {   // after: not in plain sight behind a door that's still shut
    q.done = true;
    const c = dropCell(run, q.x, q.y, q.el || '?', { cap: true });
    if (q.heal) c.heal = q.heal; if (q.keep) c.keep = true; if (q.come) c.come = true;   // shots go through it: it's still the same one when he gets there
  }
  checkpoints(run, d, p);
  for (const q of d.lines) if (!q.done && (q.box ? inside(q.box, p) : p.y >= q.y) && !(q.after > run.kills)) { q.done = true; run.emit('say', { id: q.id }); }
  if (run.level.ambient && !run.boss && !run.over && !run.foes.some(f => f.k === 'killer' && !f.dead)) {   // Killer T gets the stage to itself
    d.ambient -= dt * (1 + run.heat * .55);
    if (d.ambient <= 0) {
      d.ambient = run.level.ambient.every || 7;
      const cap = 3 + run.diagnosis * 2;
      if (run.foes.filter(f => !f.dead && f.k !== 'iris').length < cap) bring(run, () => run.level.ambient.spawn(run));
    }
  }
}
// Stand anywhere on a checkpoint's floor and you've reached it. It mends you, once. And it's yours just
// the same as soon as you've gone by it, on foot or through the air, and stand on something no lower:
// losing one because you jumped isn't difficulty, it's bad luck. Going by is what counts, not being further
// along x: where the way doubles back you stand beyond a checkpoint long before you've been there.
function checkpoints(run, d, p) {
  const have = (q, x, y) => {
    const hurt = p.hp, first = !q.done; q.done = true; if (first) run.heal(2);
    if (q.i > run.checkpoint.i) { run.checkpoint = { x, y, i: q.i }; d.kept = run.time; run.emit('checkpoint', { x, y, i: q.i }); }
    else { if (q.i === run.checkpoint.i) run.checkpoint = { x, y, i: q.i }; if (p.hp > hurt && !(run.time - d.kept < 1)) run.emit('heal', { x: p.x, y: p.y + 1 }); }
  };
  for (const q of d.points) {
    const side = p.x > q.x0; if (q.side !== undefined && side !== q.side && p.y > q.y0 - 2.5) q.by = !q.by; q.side = side;
    if (q.floor === undefined) underfoot(run, d, q);
    if (!q.done && p.on && (Math.abs(q.x - p.x) < 2.2 && Math.abs(q.y - p.y) < 2.5 || stands(q, p.x, p.y, .35) && calm(run, d, q))) have(q, q.x, q.y);
  }
  if (!p.on || run.over) return;
  const here = run.path.face(p.x).i;
  for (let i = d.points.length - 1; i > run.checkpoint.i; i--) { const q = d.points[i]; if (p.y > q.y0 - 2.5 && (q.by || here > q.face)) { have(q, q.x0, q.y0); break; } }
}
// The floor a checkpoint stands on, and the fights that were put there. One that moves or breaks doesn't count.
function underfoot(run, d, q) {
  const T = run.T, g = T.ground(q.x0, q.y0 + .6, .1), o = g && Math.abs(g.y - q.y0) < 1 ? g.o : null; q.floor = o && !o.mv && !o.hp && !o.loose ? o : null;
  q.top = o && T.blocks.includes(o) ? () => o.y1 : x => T.height(o, x);
  q.waits = q.floor ? d.waves.filter(w => (w.foes || []).some(([, x, y]) => stands(q, x, y))) : [];
}
// By where, not by what: floors lie on blocks and over each other, and nobody sees which one of them he's on.
const stands = (q, x, y, near) => { if (!q.floor || x < q.floor.x0 || x > q.floor.x1) return false; const h = y - q.top(x); return near ? Math.abs(h) < near : h > -1.5 && h < 4.5; };
// Where somebody's waiting for you on that floor, it has to be over first: a checkpoint isn't there to skip its own fight.
const calm = (run, d, q) => !q.waits.length || q.waits.every(w => w.done) && !d.pending.some(e => stands(q, e.x, e.y)) && !run.foes.some(f => !f.dead && (f.landing ? stands(q, f.landing.x, f.landing.y, .35) : f.on && stands(q, f.x, f.y, .35)));
// At most N enemies may be mid-attack. The rest reposition and wait their turn.
export function askToken(run, f, cost = 1) {
  const d = run.director, max = 2 + run.diagnosis;
  let used = 0;
  for (const q of run.foes) if (!q.dead && q.token) used += q.token;
  if (used + cost > max) return false;
  f.token = cost;
  return true;
}
export const giveToken = f => { f.token = 0; };
