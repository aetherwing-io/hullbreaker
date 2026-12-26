import { clamp, hypot, angDiff, angTo } from '../../core/math.js';
import { to, bolt, BOLTS } from './index.js';
import { askToken, giveToken, spot } from '../director.js';
import { framed } from './frame.js';

// Iris: a turret socketed into the hull. Shut, it's armor. It has to open to
// attack, and that's when it can be hurt. Neighbours take turns.
//   mode 'fan'   three orbs at where you're going (default)
//   mode 'beam'  rehearses a sweep with a thin line, then does exactly that
//   mode 'orb'   a slow ball that follows you until you shoot it
const TELL = { fan: .55, beam: 1.05, orb: .7 }, HOT = { fan: 1.3, beam: 1.5, orb: 1 }, SHOWN = .7;
export const iris = {
  onDie(run, f) { (run.sockets ||= []).push({ x: f.x, y: f.y }); (run.flags.fell ||= {})[spot(f.x, f.y)] = 1; },   // an empty socket a platelet can refit
  hp: 34, w: 1.5, h: 1.5, points: 250, heat: .08, touch: 0, adapts: true,
  init(run, f, o) {
    BOLTS.tracker ||= tracker;
    f.mode = o.mode || 'fan'; f.open = 0; f.keep = true; f.jolt = false; f.wait = run.rng.range(.2, 1); f.last = -run.rng.next(); to(f, 'shut'); f.aim = -Math.PI / 2; f.near = false;
    f.guard = (r, q) => q.open < .5;
  },
  step(run, f, dt) {
    const p = run.p, D = run.diagnosis, cx = f.x, cy = f.y + .75;
    f.near = Math.abs(p.x - cx) < 16 && Math.abs(p.y - cy) < 12 && p.st !== 'down' && run.sees(cx, cy, p.x, p.y + 1);
    // In the picture isn't enough: you'll have stood there a moment with it in front of you.
    // Whoever never stands is never shot at that way (it took three volleys in four), so a level
    // can say seen: that many seconds in the picture, standing or not.
    const shown = framed(run, cx, cy); f.shown = !run.level.framed ? 9 : !shown ? 0 : (f.shown || 0) + (p.on || run.level.seen ? dt : 0);
    const want = f.st === 'open' || f.st === 'fire';
    f.open += ((want ? 1 : 0) - f.open) * Math.min(1, dt * 12);
    if (f.st === 'shut') {
      if (f.near && f.stT > .9 + f.wait && f.shown > (run.level.seen ?? SHOWN) && turn(run, f) && askToken(run, f)) {
        to(f, 'open'); f.last = run.time; f.aim = lead(run, f, .4); f.n = 0;
        if (f.mode === 'beam') { // cut off the way it's going, then drag back through it
          const way = Math.sign(angDiff(f.aim, lead(run, f, .9))) || run.rng.sign(), half = .62 + D * .05;
          f.a0 = f.aim + way * half; f.a1 = f.aim - way * half; f.aim = f.a0;
        }
        run.emit('irisOpen', { f });
      }
      return;
    }
    if (f.st === 'open') {
      const T = TELL[f.mode] - D * .04;
      if (f.mode === 'beam') { const k = clamp((f.stT - .12) / (T - .38), 0, 1); f.aim = k < 1 ? f.a0 + (f.a1 - f.a0) * k : angTo(f.aim, f.a0, 14 * dt); }
      else f.aim = angTo(f.aim, lead(run, f, .45), 9 * dt);
      if (f.stT > T) { to(f, 'fire'); f.n = 0; if (f.mode === 'beam') run.emit('irisBeam', { f }); }
      return;
    }
    const c = Math.cos(f.aim), s = Math.sin(f.aim);
    if (f.mode === 'beam') {
      const T = 1.12 - D * .08, k = clamp(f.stT / T, 0, 1); f.hot = f.stT < T; f.aim = f.a0 + (f.a1 - f.a0) * k * k * (3 - 2 * k);
      const e = f.end = reach(run, cx, cy, f.aim, 21);
      if (f.hot && f.stT > .04) {
        const ex = e.x - cx, ey = e.y - cy, q = clamp(((p.x - cx) * ex + (p.y + p.h * .5 - cy) * ey) / (ex * ex + ey * ey || 1), 0, 1), x = cx + ex * q, y = cy + ey * q;
        if (Math.abs(x - p.x) < p.hw + .1 && Math.abs(y - p.y - p.h * .5) < p.h * .5 + .08) run.hurt(1, cx, cy, 'beam');
      }
    } else if (f.mode === 'orb') {
      if (f.n < 1 + (D > 1) && f.stT > f.n * .3) { const a = f.aim + (f.n ? .5 : 0) * (f.n % 2 ? 1 : -1); bolt(run, 'tracker', cx + c, cy + s, Math.cos(a) * 7, Math.sin(a) * 7, { r: .4, life: 6 }); run.emit('irisShot', { x: cx, y: cy, a, f }); f.n++; }
    } else if (f.stT > f.n * .16 && f.n < 3 + (D > 1)) {
      const a = f.aim + (f.n - 1) * .17;
      bolt(run, 'orb', cx + c * .8, cy + s * .8, Math.cos(a) * 9.5, Math.sin(a) * 9.5); run.emit('irisShot', { x: cx, y: cy, a, f }); f.n++;
    }
    if (f.stT > HOT[f.mode]) { to(f, 'shut'); giveToken(f); f.hot = false; f.wait = run.rng.range(.3, 1.2) - D * .1; }
  },
};
// Beams reach further, so their neighbours are further off.
// Its turn if no neighbour is open and none that can see you has waited longer.
function turn(run, f) {
  for (const q of run.foes) if (q !== f && q.k === 'iris' && !q.dead && hypot(q.x - f.x, q.y - f.y) < (f.mode === 'beam' && q.mode === 'beam' ? 30 : 17)) {
    if (q.st !== 'shut' || run.time - q.last < .9) return false;
    if (q.near && q.last < f.last && f.stT < 4) return false;
  }
  return true;
}
function lead(run, f, t) { const L = run.landing(t); return Math.atan2(L.y + .9 - f.y - .75, L.x - f.x); }
function reach(run, x, y, a, len) {
  let ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
  const b = run.path.bendBetween(x, ex); if (b) { ey = y + (ey - y) * (b.x - x) / (ex - x); ex = b.x; }
  const w = run.T.ray(x, y, ex, ey); return w ? { x: w.x, y: w.y, wall: true } : { x: ex, y: ey };
}
const tracker = {
  step(run, b, dt) {
    const p = run.p, v = Math.min(4.4 + b.t * .5, 6.6 + run.diagnosis * .3), a = angTo(Math.atan2(b.vy, b.vx), Math.atan2(p.y + .9 - b.y, p.x - b.x), 1.9 * dt);
    b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v;
    for (const s of run.shots) if (!s.gone && !s.harmless && hypot(s.x - b.x, s.y - b.y) < b.r + s.r + .42) { b.gone = true; if (!(s.pierce > 0)) s.gone = true; run.score += 25; run.emit('orbPop', { x: b.x, y: b.y }); return false; }
  },
  wall(run, b) { b.gone = true; run.emit('orbPop', { x: b.x, y: b.y }); },
  end(run, b) { run.emit('orbPop', { x: b.x, y: b.y }); },
};
