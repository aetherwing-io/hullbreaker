import { clamp } from '../core/math.js';
import { dropCell } from './cells.js';

// Hands out the level's authored encounters as RIG reaches them, adds pressure
// to match the diagnosis, and rations attacks so a crowd stays fair to fight.
export function makeDirector(run) {
  const L = run.level;
  const d = {
    waves: L.waves.map(w => ({ ...w, done: false })),
    points: L.points.map((q, i) => ({ ...q, i, done: i <= run.checkpoint.i })),
    lines: (L.lines || []).map(q => ({ ...q, done: q.y !== undefined && q.y < run.p.y - 4 })),
    items: L.items.map(q => ({ ...q, done: false })),
    tokens: 0, ambient: 4, pending: [],
  };
  if (run.checkpoint.i >= 0) for (const w of d.waves) if ((!w.boss && (w.box ? w.box[3] : w.y) < run.p.y - 1) || w.before <= run.checkpoint.i) w.done = true;
  return d;
}
const inside = (b, p) => p.x >= b[0] && p.y >= b[1] && p.x <= b[2] && p.y <= b[3];

export function stepDirector(run, dt) {
  const d = run.director, p = run.p;
  for (const w of d.waves) {
    if (w.done || !inside(w.box, p) || (w.heat && run.heat < w.heat)) continue;
    w.done = true;
    if (w.boss) { run.startBoss(w.boss, w); continue; }
    if (w.do) w.do(run);
    for (const [k, x, y, o] of w.foes || []) d.pending.push({ t: o?.wait || 0, k, x, y, o });
  }
  for (const q of d.pending) { q.t -= dt; if (q.t <= 0) { q.gone = true; run.addFoe(q.k, q.x, q.y, q.o); } }
  if (d.pending.length) d.pending = d.pending.filter(q => !q.gone);
  for (const q of d.items) if (!q.done && Math.abs(q.x - p.x) < 26 && Math.abs(q.y - p.y) < 20) {
    q.done = true;
    const c = dropCell(run, q.x, q.y, q.el || '?', { cap: true });
    if (q.heal) c.heal = q.heal;
  }
  for (const q of d.points) if (!q.done && Math.abs(q.x - p.x) < 2.2 && Math.abs(q.y - p.y) < 2.5 && p.on) {
    q.done = true;
    run.checkpoint = { x: q.x, y: q.y, i: q.i }; run.heal(2);
    run.emit('checkpoint', { x: q.x, y: q.y, i: q.i });
  }
  for (const q of d.lines) if (!q.done && (q.box ? inside(q.box, p) : p.y >= q.y) && !(q.after > run.kills)) { q.done = true; run.emit('say', { id: q.id }); }
  if (run.level.ambient && !run.boss && !run.over && !run.foes.some(f => f.k === 'killer' && !f.dead)) {   // Killer T gets the stage to itself
    d.ambient -= dt * (1 + run.heat * .55);
    if (d.ambient <= 0) {
      d.ambient = run.level.ambient.every || 7;
      const cap = 3 + run.diagnosis * 2;
      if (run.foes.filter(f => !f.dead && f.k !== 'iris').length < cap) run.level.ambient.spawn(run);
    }
  }
}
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
