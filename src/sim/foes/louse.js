import { approach, clamp } from '../../core/math.js';
import { to } from './index.js';
import { spot } from '../gulp.js';

// Louse: the fish's own, and it's leaving. Harmless, busy, carries what it owns on its back.
// On the hide it's behind everything, and no shot meets it (ghost). It can only be hit where it steps out on a spine, and there
// it weighs something. shy: nothing that aims by itself takes it, and no hint speaks near it. Whoever shoots it means it.
export const louse = {
  hp: 4, w: 1.15, h: .85, points: 0, heat: 0, touch: 0, adapts: false,
  init(run, f, o) { f.shy = true; f.ghost = true; f.keep = true; f.fly = true; f.jolt = false; f.path = o.path || []; f.i = 0; f.sp = null; f.u = 0; f.speed = 4.6 + (f.id % 3) * .35; to(f, 'wall'); },
  // Not a kill: no points, no chain, no number on the screen. It's gone, and the spine comes up a little.
  onHit(run, f) { if (f.hp > 0 || f.dead) return; f.dead = true; if (f.sp && f.sat) f.sp.load = Math.max(0, f.sp.load - 1); f.sat = false; run.emit('louseDie', { x: f.x, y: f.y, f }); for (const q of run.foes) if (q.k === 'louse' && !q.dead && Math.hypot(q.x - f.x, q.y - f.y) < 26) q.stare = 1.5; },
  step(run, f, dt) {
    const L = run.level;
    // One of them has been shot. The others stop what they're doing and look at him. That's all.
    if (f.stare > 0) { f.stare -= dt; f.go = false; f.dir = Math.sign(run.p.x - f.x) || f.dir; if (f.st === 'wall' || f.st === 'walk') return; }
    if (f.st === 'wall') { // along its way up the hide
      f.ghost = true; const q = f.path[f.i]; if (!q) { if (f.next) f.next(run, f); return; }
      const dx = q[0] - f.x, dy = q[1] - f.y, d = Math.hypot(dx, dy); if (d < .15) { f.i++; return; } const v = Math.min(f.speed * dt * (q[2] || 1), d); f.x += dx / d * v; f.y += dy / d * v; f.dir = Math.sign(dx) || f.dir; f.a = Math.atan2(dy, dx); f.go = true; return;
    }
    // On the first broad shelf: it crouches when the mouth draws breath, and hops when it swallows. A small hop, and it comes down a whole length higher up.
    if (f.st === 'hop') {
      const J = L.jaw; f.a = null; f.ghost = false; f.low = J.st === 'draw' || J.st === 'open'; if (f.vy === null && J.st === 'slide' && J.n >= f.turn) { f.vy = 12; f.go = true; run.emit('louseHop', { x: f.x, y: f.y, f }); }
      if (f.vy !== null) { f.y += (J.v + f.vy) * dt; f.vy -= 26 * dt; f.low = false; if (f.vy < 0 && f.y <= f.up && f.y > f.up - 1.5) { f.y = f.up; f.go = false; f.i = 0; to(f, 'wall'); } } return;
    }
    if (f.st === 'drift' || !f.sp) return;      // off its spine: the level moves it
    const s = f.sp, at = spot(s, clamp(f.u, 0, 1)); f.x = at.x; f.y = at.y; f.ghost = f.u < .06; f.a = null;
    if (f.st === 'walk') { f.go = true; f.dir = s.dir * Math.sign(f.to - f.u || 1); f.u = approach(f.u, f.to, f.speed * .8 * dt / s.l); if (Math.abs(f.u - f.to) < 1e-4) { if (f.to < .01) { f.sp = null; f.i = 0; to(f, 'wall'); } else { if (!f.sat) { f.sat = true; s.load++; run.emit('louseSit', { x: f.x, y: f.y, f }); } f.go = false; f.dir = s.dir; to(f, 'sit'); } } }
  },
};
// Out on that spine, to its seat there (0 at the root, 1 at the tip).
export function sitOn(f, s, seat) { f.sp = s; f.u = 0; f.to = seat; to(f, 'walk'); }
// Waits on a shelf and hops with gulp number turn, up to the height up.
export function hopWith(f, turn, up) { f.turn = turn; f.up = up; f.vy = null; to(f, 'hop'); }
export function leave(f, path) { if (f.sat) { f.sat = false; f.sp.load--; } f.to = 0; f.path = path; to(f, 'walk'); }
