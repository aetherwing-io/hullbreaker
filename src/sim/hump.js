import { clamp, damp } from '../core/math.js';
import { line, loose, lift } from './arm.js';

// The first hump. FIVE, third time round, long before the five hooks: a road that has lain still until now. A bulwark comes
// down it, shield up, a serious opponent. It has eyes only for RIG. So it doesn't see what's coming up behind it, teeth first,
// nor why two mites overtake it in such a hurry. It looks round at the very last moment. Then all three go overboard, and then it's his
// turn: he has seen what a hump does before it ever costs him anything, this one only throws him. In the arena they're the
// same, faster, and they hurt (roll in bosses/grip.js).
export const FIRST = { n: 2, x0: 186, x1: 218, from: 187.5, v: 10, high: 1.6, wide: 3.7, tell: 1.15, cast: [['bulwark', 205.5, {}, 1.7, 19, -4.2], ['mite', 209, { size: 1.3 }, 5.2, 21, 8], ['mite', 212, { size: 1.55 }, 4.6, 23, -7]], view: 21 };      // who, where, what as, how fast, how high it goes, how it turns
const G = 40, bump = u => (Math.abs(u) < 1 ? .5 + .5 * Math.cos(Math.PI * u) : 0);

const top = (T, H, x) => { const q = H.plates[clamp(Math.floor((x - H.x0) / 3), 0, H.plates.length - 1)]; return T.height(q.f, x); };

// What they do here instead of thinking. f.d: how far in front of the road (the view draws it there).
function extra(run, f, dt) {
  const H = run.level.first, e = f.act, big = f.k === 'bulwark', go = st => { if (f.st !== st) { f.st = st; f.stT = 0; } };
  if (e.off) { f.vy -= G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.d += (big ? 4.6 : 6) * dt; f.up += e.spin * dt; f.on = null; if (f.y < line(f.x, H.n) - 17) f.dead = f.lost = true; return; }
  if (H.st === 'done') { f.flees = null; f.touch = 1; f.d = undefined; if (!big) { f.o = f.on = null; go('drop'); } else go('march'); return; }      // whoever is left over is a mite, or a bulwark, like any other
  if (H.st !== 'wait') e.t += dt; const near = H.st === 'run' && H.at - f.x < 6;
  if (big) {      // on its way to him. Round it comes when the road under it begins to rise
    const v = near ? 0 : H.st === 'wait' ? 0 : -e.v; f.vx = damp(f.vx, v, 8, dt); f.touch = 0; f.on = H.plates[0].f; f.up = 0;
    if (!near) { f.dir = -1; go('march'); } else { go('turn'); f.swing = clamp(f.stT / .34, 0, 1); if (f.swing > .5) f.dir = 1; }
  } else { f.scare = H.st === 'wait' ? 0 : 1; if (H.st === 'run') { f.dir = -1; f.vx = damp(f.vx, -e.v, 9, dt); } else f.dir = 1; go('part'); f.up = 0; f.e = 0; }      // these two have heard it
  f.x += f.vx * dt; f.y = top(run.T, H, f.x) + (!big && H.st === 'tell' ? Math.abs(Math.sin(e.t * 9)) * .3 : 0); f.ax = f.x; f.ay = f.y;
  if (H.st === 'run' && Math.abs(f.x - H.at) < 1.3 || f.x < H.x0 + .6) { e.off = true; f.on = null; if (!big) go('drop'); f.vx = big ? -2.6 : -3.4; f.vy = e.high; run.emit(big ? 'slam' : 'hop', { x: f.x, y: f.y, f, v: .7 }); if (big) run.shake(f.x, f.y, .35); }
}

export function stepFirst(run, L, dt) {
  const p = run.p, H = L.first ||= { st: 'off', at: FIRST.x1, dir: -1, left: FIRST.tell, hit: false, plates: null, ...FIRST };
  if (H.st === 'done') return; const here = Math.abs(p.y - line(p.x, H.n)) < 7;
  if (H.st === 'off') {
    if (p.x < H.x0 - 14 || p.x > H.x1 || !here) return; if (run.time < .3 && p.x > H.x0 - 1) { H.st = 'done'; return; }      // whoever starts here again has seen it
    H.plates = L.plates.filter(q => q.n === H.n && q.x0 > H.x0 - .1 && q.x1 < H.x1 + .1); H.st = 'wait'; for (const w of run.director?.waves || []) if (w.hump) w.done = true;      // whoever comes after this has to wait for it
    H.cast.forEach(([k, x, o, v, high, spin]) => { const f = run.addFoe(k, x, line(x, H.n), o); if (f) Object.assign(f, { flees: extra, touch: 0, token: 0, d: .1, dir: k === 'mite' ? 1 : -1, vx: 0, act: { t: 0, v, high, spin, off: false } }); }); return;
  }
  if (H.st === 'wait') { if (!(p.on?.plate?.n === H.n && p.x > H.from)) return; H.st = 'tell'; L.view = H.view; run.emit('rippleTell', { x: H.x1, y: line(H.x1, H.n), dir: -1 }); return; }
  if (H.st === 'tell') { H.left = Math.max(0, H.left - dt); if (!H.left) { H.st = 'run'; run.emit('ripple', { x: H.x1, y: line(H.x1, H.n), dir: -1 }); } }
  else H.at -= H.v * dt;
  // The plates: up as it comes, down behind it. It dies out at the torn ends, or they'd stand in the air.
  const high = H.high * (H.st === 'tell' ? .55 * (1 - H.left / H.tell) : 1), up = x => high * bump((x - H.at) / H.wide) * clamp((x - H.x0) / 3 + .35, 0, 1), T = run.T, was = loose(run).filter(b => !b.act?.off && b.x > H.x0 && b.x < H.x1).map(b => [b, T.ground(b.x, b.y + .06, 2.4)]);
  for (const q of H.plates) T.place(q.f, q.x0, line(q.x0, H.n) + up(q.x0), q.x1, line(q.x1, H.n) + up(q.x1));
  for (const b of [p, ...run.foes]) { const f = b.on; if (f?.plate && H.plates.includes(f.plate) && (f.dx || f.dy)) b.y = T.height(f, b.x + f.dx) - f.dy; }
  for (const [b, g] of was) if (g && H.plates.includes(g.o?.plate)) lift(b, T.height(g.o, b.x));
  if (H.st === 'run' && !H.hit && p.on?.plate && H.plates.includes(p.on.plate) && Math.abs(p.x - H.at) < 1.1) { H.hit = true; p.on = null; p.st = 'air'; p.stT = 0; p.coyote = 0; p.y += .05; p.vy = 16; p.vx = -4; p.spin = .42; p.air = p.airDash = 1; run.emit('flung', { x: p.x, y: p.y }); run.shake(p.x, p.y, .35); }
  if (H.at < H.x0 - H.wide) { for (let i = 0; i < 2; i++) for (const q of H.plates) T.place(q.f, q.x0, line(q.x0, H.n), q.x1, line(q.x1, H.n)); H.st = 'done'; L.view = 18; for (const w of run.director?.waves || []) if (w.hump) w.done = false; }
}
// For whoever looks ahead: jump it.
export function firstDanger(run, x, y, t) { const H = run.level.first; if (!H || H.st !== 'run' && H.st !== 'tell' || y > line(x, H.n) + 2.6 || y < line(x, H.n) - 2) return 0; const at = H.at - H.v * Math.max(0, t - (H.st === 'tell' ? H.left : 0)); return Math.abs(at - x) < 1.9 ? .9 : 0; }
