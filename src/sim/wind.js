import { clamp, damp } from '../core/math.js';

// Moving air, for levels that want you carried rather than pushed. A zone is
// { x0, y0, x1, y1, out: [vx, vy], in: [vx, vy] }: how fast the air moves there at
// the height of an out-breath and of an in-breath (leave either out), or
// { v: [vx, vy], k } for air that ignores the breath. Levels list zones in
// level.air; bosses push and remove them in run.gusts.
// Across, you ride it like a moving floor, so a leap with the wind is always the
// same length and your own control is untouched. Up, it lifts. Walls, rungs,
// bars and a crouch are shelter.
export function airAt(run, x, y, out = { x: 0, y: 0 }) {
  out.x = out.y = 0;
  const w = run.titan.wind;
  for (const list of [run.level.air, run.gusts]) if (list) for (const z of list) {
    if (x < z.x0 || x > z.x1 || y < z.y0 || y > z.y1) continue;
    const v = z.v || (w > 0 ? z.out : z.in); if (!v) continue;
    const soft = z.soft ?? 1.2;
    const k = (z.v ? z.k ?? 1 : Math.abs(w)) * clamp(Math.min(x - z.x0, z.x1 - x) / soft, 0, 1) * clamp(Math.min(y - z.y0 + soft, z.y1 - y) / soft, 0, 1);
    out.x += v[0] * k; out.y += v[1] * k;
  }
  return out;
}
const air = { x: 0, y: 0 };

// Just RIG's part: moves run.p with the air and touches nothing else, so a planner
// can call it on a copy (see level.push).
export function carry(run, dt) {
  const p = run.p, T = run.T, a = airAt(run, p.x, p.y + .9, air), ax = a.x, ay = a.y;
  const held = p.st === 'cling' || p.st === 'rungs' || p.st === 'hang' || p.st === 'recover' || p.st === 'down';
  let want = held || p.crouch ? 0 : p.on ? ax * .3 : ax;
  // On foot it leans on you, but never walks you off the edge you're standing on.
  if (p.on && want && Math.abs(p.vx) < 1 && !T.ground(p.x + Math.sign(want) * .7, p.y + .3, 0)) want = 0;
  p.wx = p.on || held ? damp(p.wx || 0, want, 14, dt) : damp(p.wx || 0, want, Math.abs(want) > Math.abs(p.wx || 0) ? 7 : 1.5, dt);
  const d = p.wx * dt, s = Math.sign(d) * p.hw;
  if (Math.abs(d) > 1e-5 && !T.ray(p.x, p.y + .3, p.x + d + s, p.y + .3) && !T.ray(p.x, p.y + p.h - .2, p.x + d + s, p.y + p.h - .2)) p.x += d; else p.wx = 0;
  // Over the back of something that's moving (run.ride), you keep its speed: jump
  // straight up and it's still under you when you come down.
  const R = run.ride; if (R && !p.on && (p.st === 'air' || p.st === 'dash') && p.x > R.x0 && p.x < R.x1 && p.y > R.y0) p.x += R.v * dt;
  if (p.st === 'air' && ay > 0) {
    // Lift beats gravity (60) until you match the air, less a little slip.
    const up = clamp((ay - p.vy) * 10, 0, 130);
    p.vy += up * dt;
    if (up > 45) { p.air = 1; p.airDash = 1; p.cutable = false; }
  } else if (p.st === 'air' && ay < 0) p.vy += ay * 2.2 * dt;
  return ax || ay ? { x: ax, y: ay } : null;
}
export function stepWind(run, dt) {
  run.air = carry(run, dt);
  // Anything loose goes with it.
  for (const c of run.pickups) if (!c.cap && !c.heal) { airAt(run, c.x, c.y, air); c.vx += air.x * 2.2 * dt; c.vy += air.y * 2.5 * dt; }
  for (const f of run.foes) if (!f.dead && !f.on && (f.k === 'mite' || f.light)) { airAt(run, f.x, f.y, air); f.x += air.x * .6 * dt; f.y += Math.max(0, air.y) * .3 * dt; }
  for (const b of run.bolts) if (b.k === 'gas') { airAt(run, b.x, b.y, air); b.x += air.x * .7 * dt; b.y += air.y * .5 * dt; }
}
// The wind at any point k of the breath, -1 in to +1 out (the clock in titan.js).
export const windAt = k => { const s = (a, c) => Math.sin(Math.PI * clamp((k - a) / (c - a), 0, 1)); return s(.5, .92) - s(0, .42); };

// How full the lungs are, 0..1, from the breath clock (see titan.js).
export const fill = k => (k < .42 ? .5 - .5 * Math.cos(Math.PI * k / .42) : k < .5 ? 1 : k < .92 ? .5 + .5 * Math.cos(Math.PI * (k - .5) / .42) : 0);
