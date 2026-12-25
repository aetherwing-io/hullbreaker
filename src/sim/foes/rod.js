import { damp } from '../../core/math.js';
import { to } from './index.js';
import { nerve } from '../brain.js';

// Rod: a fat storm fly with the best seat in the house. It puts up its spike, all the steel that
// hangs together with its own gets a blue edge and hums, and the lightning comes. Whoever has his
// feet on that steel gets it too, whoever he is. Arms don't conduct, nor does air. It loves this.
// After the third one it's so full that it bursts. Stand next to it and it makes room for you.
// { grid } says which steel: floors with the same number. { first } seconds till its first.
export const ROD = { rest: 4.6, spike: .5, hum: 1.1, bliss: 1.3, full: 3, burst: 4 };
const SEE = 24;
export const wired = (run, f) => run.T.floors.filter(q => q.grid && q.grid === f.grid && q.live);

export const rod = {
  hp: 30, w: 1.5, h: 2, points: 220, heat: .09, touch: 0, adapts: true,
  init(run, f, o) { f.on = null; f.wait = o.first ?? 2; f.full = 0; f.hot = 0; f.jolt = false; const g = run.T.ground(f.x, f.y + 1); if (g) { f.y = g.y; f.on = g.o; if (!f.grid) f.grid = g.o.grid; } f.home = f.x; f.steel = wired(run, f); to(f, 'sit'); },
  onDie(run, f) { cool(f); run.emit(f.burst ? 'rodBurst' : 'rodDie', { x: f.x, y: f.y + 1, f }); if (f.burst) for (const q of run.foes) if (q !== f && !q.dead && !q.part && Math.hypot(q.x - f.x, q.y - f.y) < ROD.burst) q.stun = Math.max(q.stun || 0, 2); },
  step(run, f, dt) {
    const p = run.p, near = Math.abs(p.x - f.x) < SEE && Math.abs(p.y - f.y) < 16, o = f.on; if (!o?.live) { f.dead = f.lost = true; cool(f); return; }
    // Somebody would like to sit down.
    const beside = p.on === o && Math.abs(p.x - f.home) < 1.9, want = beside ? Math.max(o.x0 + .8, Math.min(o.x1 - .8, f.home + (p.x < f.home ? 1.5 : -1.5))) : f.home; if (beside && !f.polite) run.emit('rodPolite', { x: f.x, y: f.y, f }); f.polite = beside; f.x = damp(f.x, want, 4, dt); f.dir = p.x < f.x ? -1 : 1;
    switch (f.st) {
      case 'sit': if (near && !(f.stun > 0)) f.wait -= dt; if (f.wait < 0) { to(f, 'spike'); run.emit('rodSpike', { x: f.x, y: f.y + 2, f }); } return;
      case 'spike': if (f.stT > ROD.spike) { to(f, 'hum'); run.emit('rodHum', { x: f.x, y: f.y + 2, f }); } return;
      case 'hum': f.hot = Math.min(1, f.stT / ROD.hum); for (const q of f.steel) q.hot = f.hot; if (f.stT > ROD.hum) strike(run, f); return;
      case 'bliss': if (f.stT > ROD.bliss) { if (f.full >= ROD.full) { f.burst = true; run.slay(f); return; } f.wait = ROD.rest - nerve(run); to(f, 'sit'); } return;
    }
  },
};
const cool = f => { for (const q of f.steel || []) q.hot = 0; f.hot = 0; };
function strike(run, f) {
  const p = run.p; cool(f); f.full++; to(f, 'bliss'); run.emit('rodBolt', { x: f.x, y: f.y + 3, f, steel: f.steel }); run.shake(f.x, f.y, .5);
  if (p.on && f.steel.includes(p.on)) run.hurt(1, f.x, p.y, 'bolt');
  for (const q of run.foes) if (q !== f && !q.dead && !q.part && q.k !== 'rod' && f.steel.some(s => s === q.on || s === q.o)) { if (q.hp < 12) run.slay(q, 'A'); else q.stun = Math.max(q.stun || 0, 1.6); }
}
// How bad it is to be at (x, y) t seconds from now, as anybody can see from the blue edge.
export function rodDanger(run, x, y, t) {
  for (const f of run.foes) if (f.k === 'rod' && !f.dead && (f.st === 'hum' || f.st === 'spike')) { const left = (f.st === 'hum' ? ROD.hum : ROD.hum + ROD.spike) - f.stT; if (Math.abs(t - left) < .14) for (const q of f.steel) if (x > q.x0 - .3 && x < q.x1 + .3 && y > q.y0 - .2 && y < q.y0 + 1.15) return .9; }
  return 0;
}
