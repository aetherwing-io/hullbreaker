import { to } from './index.js';

// Rider: lives between two plates, where the arm bends and the gap opens. All it wants is the door
// shut. It comes out, takes hold of both rims and pulls, and whoever stands there has his ankles in it.
// If the arm straightens while it's out, the door shuts by itself. { shy }: it only shuts the door.
export const RIDER = { gap: .55, out: 1.15, shut: .16, rest: 2.4, reach: 2.5 };
const NEAR = 7.5;

export const rider = {
  hp: 16, w: 1.3, h: 1.3, points: 150, heat: .06, touch: 0, adapts: true,
  init(run, f, o) { const L = run.level, P = (o.fall ? L.ramp?.P : L.plates) || run.T.floors.map(f => ({ f })); /* no arm here: any floor will do (view/foes/meet.js) */ f.q = o.plate || P.reduce((a, q) => (Math.abs(q.f.x0 - f.x) < Math.abs(a.f.x0 - f.x) ? q : a)); f.ghost = true; f.jolt = false; f.fly = true; f.rest = .2; f.k = 'rider'; seat(f); to(f, 'in'); },
  onDie(run, f) { run.emit('riderDie', { x: f.x, y: f.y, f, crunch: f.crunch }); },
  step(run, f, dt) {
    const p = run.p, s = f.q.s; seat(f); f.ghost = f.st === 'in' || f.st === 'gap'; f.rest -= dt;
    if (!f.q.f.live && !run.level.fall) { f.dead = f.lost = true; return; }
    if (s && f.st === 'out' && f.was !== s.st && (s.st === 'up' || s.st === 'rest')) { f.crunch = true; run.slay(f); return; } if (s) f.was = s.st;
    const dx = Math.abs(p.x - f.x), dy = Math.abs(p.y - f.y);
    switch (f.st) {
      case 'in': if (f.rest < 0 && dx < NEAR && dy < 5 && p.st !== 'recover') { to(f, 'gap'); run.emit('riderGap', { x: f.x, y: f.y, f }); } return;
      case 'gap': if (f.stT > RIDER.gap) { to(f, 'out'); run.emit('riderOut', { x: f.x, y: f.y, f }); } return;
      case 'out': if (f.stun > 0) f.stT -= dt; if (f.stT > RIDER.out) { to(f, 'shut'); run.emit('riderShut', { x: f.x, y: f.y, f }); if (!f.shy && p.on?.plate && dx < RIDER.reach && dy < 1.2) run.hurt(1, f.x, p.y, 'rider'); } return;
      case 'shut': if (f.stT > RIDER.shut) { f.rest = RIDER.rest; to(f, 'in'); } return;
    }
  },
};
function seat(f) { const q = f.q.f; f.x = q.x0; f.y = q.y0 - .1; }
export function riderDanger(run, x, y, t) { for (const f of run.foes) if (f.k === 'rider' && !f.dead && !f.shy && (f.st === 'out' || f.st === 'gap')) { const left = (f.st === 'out' ? RIDER.out : RIDER.out + RIDER.gap) - f.stT; if (Math.abs(t - left) < .12 && Math.abs(x - f.x) < RIDER.reach + .2 && y > f.y && y < f.y + 1.3) return .9; } return 0; }
