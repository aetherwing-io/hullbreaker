import { clamp, damp, hypot } from '../../core/math.js';
import { to } from './index.js';
import { move } from '../body.js';
import { sense, predict, lead, note, role, turn, done, travel, ahead, jumpTo, nerve, stay, mind, know } from '../brain.js';

// Hound: long, low, six legs. Circles just outside your aim, lunges once to see
// what you do about it, then goes for where you'll come down. A miss leaves it
// sprawled. Climb away and it doesn't follow: it goes to where you're headed.
export const LEAPER = know({ jump: 7.4, speed: 16, run: 9.5, g: 46, w: .8, h: 1 });
const G = LEAPER.g;

export const hound = {
  hp: 54, w: 2.3, h: 1.1, points: 180, heat: .09, touch: 1,
  init(run, f, o) { f.hw = LEAPER.w; f.cool = run.rng.range(.1, .5); f.fakes = 0; f.sore = 0; f.every = o.every || 0; f.ate = -99; f.on = null; f.look = 0; to(f, o.st || 'drop'); },
  onHit(run, f, hurt) {
    if (f.st === 'skid') f.hp -= hurt * .8;                       // belly up: everything counts double
    f.sore += hurt;
    if ((f.st === 'wind' || f.st === 'fake') && f.sore > f.max * .42) { f.vx = -f.dir * 6; done(f); f.cool = 1; to(f, 'flinch'); run.emit('yelp', { x: f.x, y: f.y + .6, f }); }
  },
  step(run, f, dt) {
    const p = run.p, T = run.T, s = sense(run, f), q = role(run, f), n = nerve(run);
    f.cool -= dt; f.sore = Math.max(0, f.sore - dt * 14);
    f.touch = f.st === 'pounce' || f.st === 'fake' || f.st === 'go' && !f.on ? 1 : 0;   // bumping into it is safe; its attacks aren't
    if (f.y < run.kill - 8) { f.dead = f.lost = true; return; }
    if (f.stun > 0) { f.vx = damp(f.vx, 0, 8, dt); fall(T, f, dt); return; }
    const face = () => { if (Math.abs(s.dx) > .4) f.dir = Math.sign(s.dx); };

    switch (f.st) {
      case 'drop': fall(T, f, dt); if (f.on) { f.vx = 0; run.emit('thud', { x: f.x, y: f.y, f, v: 1 }); to(f, 'go'); } return;

      case 'go': {
        const goal = where(run, f, s, q), was = f.on;
        const r = travel(run, f, goal, dt, { ab: LEAPER, speed: LEAPER.run + n * 2 + (goal.lurk ? 3 : 0), prep: goal.lurk ? .09 : .18 - n * .07, accel: 60, stop: .35 });
        if (r === 'land') { run.emit('thud', { x: f.x, y: f.y, f, v: .7 }); face(); }
        else if (r === 'go' && Math.abs(f.vx) > 1) f.dir = Math.sign(f.vx);
        else if (r === 'prep') f.dir = Math.sign((f.nav.hop?.tx ?? p.x) - f.x) || f.dir;
        if (!f.on || r === 'prep') return;
        // He's in the air and coming down close by: never mind the plan.
        if (f.cool < .3 && passing(f, s) && may(run, f)) { face(); f.quick = f.ambush = true; to(f, 'wind'); return; }
        // Shot at within reach: the straight way through is at him.
        if (s.shot && s.d < 10 && level(s) && f.cool < .6 && may(run, f)) { face(); f.dared = f.t; f.quick = true; to(f, 'wind'); return; }
        // Under fire on open deck: come on in bounds, not in a straight line.
        if (s.shot && s.aimT > .16 && Math.abs(s.above) < 2 && s.d > 7 && (f.vault ?? -9) < f.t - .5) { const x = f.x + Math.sign(s.dx) * Math.min(6.5, s.d - 3), g = T.ground(x, f.y + 1); if (g && Math.abs(g.y - f.y) < 1.2) { f.vault = f.t; f.over = { x, y: g.y, low: true }; to(f, 'gather'); return; } }
        if (goal.lurk ? r === 'there' : near(run, f, s)) { face(); to(f, goal.lurk ? 'lurk' : 'stalk'); }
        return;
      }

      // Ahead of you, flat on the deck, waiting for you to land.
      case 'lurk': {
        f.vx = damp(f.vx, 0, 12, dt); stay(T, f, dt); face();
        const L = s.land, soon = passing(f, s) || Math.abs(L.y - f.y) < 1.6 && Math.abs(L.x - f.x) < 9.5 && s.sees;
        if (soon && f.cool < .3 && may(run, f)) { f.ambush = true; to(f, 'wind'); }
        else if (near(run, f, s)) to(f, 'stalk');
        else if (f.stT > 1 && (p.y > f.y + 5 || p.y < f.y - 9 || Math.abs(s.dx) > 20)) to(f, 'go');
        return;
      }

      // Pace at the edge of reach, on the side he isn't watching.
      case 'stalk': {
        face();
        const side = q.job === 'flank' || q.job === 'cut' ? s.open : -Math.sign(s.dx) || 1, R = 5.6 + (s.aimed ? 1.6 : 0) + Math.sin(f.t * 1.7 + f.id) * .7;
        const wrong = side !== -(Math.sign(s.dx) || 1), want = clamp(p.x + (wrong ? -Math.sign(s.dx) : side) * R - f.x, -3, 3);
        f.vx = damp(f.vx, clamp(want * 3, -7 - n * 2, 7 + n * 2), 9, dt);
        const free = stay(T, f, dt);
        if (!f.on) { to(f, 'drop'); return; }
        if (!near(run, f, s) && f.stT > .5) { to(f, 'go'); return; }
        // Come too close? It bites.
        if (Math.abs(s.dx) < 2.7 && Math.abs(s.above) < 1.2 && f.cool < .5 && may(run, f)) { f.quick = true; to(f, 'wind'); return; }
        // Shot at: through the fire one time, over his head the next.
        if (s.shot && s.aimT > .06 && !(f.dared > (f.vault ?? 0)) && f.cool < .7 && Math.abs(s.dx) < 10 && level(s) && may(run, f)) { f.dared = f.t; f.quick = true; to(f, 'wind'); return; }
        // Stared at, or stuck in front: go over his head.
        if (f.stT > .18 && (wrong && (f.vault ?? -9) < f.t - 2.6 || s.shot && s.aimT > .24 - n * .1 && (f.vault ?? -9) < f.t - 1.3)) {
          const x = p.x + Math.sign(s.dx) * 5.2, g = T.ground(x, p.y + 2.2);
          if (g && Math.abs(g.y - p.y) < 1.5 && Math.abs(s.dx) < 8 && !T.ray(f.x, f.y + 4.6, x, f.y + 4.6)) { f.vault = f.t; f.over = { x, y: g.y }; to(f, 'gather'); return; }
          if (s.shot && !free) f.cool = Math.min(f.cool, .1);   // cornered: attack instead
        }
        // Not under fire? Then take the trouble to be behind him first.
        if (f.cool < 0 && (s.behind || s.shot || f.stT > .9) && Math.abs(s.dx) < 9.5 && level(s) && s.sees && may(run, f)) to(f, f.fakes < 1 && f.hp > f.max * .6 && Math.abs(p.vx) < 6 || run.rng.chance(.25 * (1 - n)) ? 'fake' : 'wind');
        return;
      }

      case 'gather': f.vx = damp(f.vx, 0, 16, dt); stay(T, f, dt);
        if (f.stT > (f.over.low ? .12 : .22 - n * .08)) {
          const v = jumpTo(f, f.over.x, f.over.y, G, f.over.low ? { speed: 17, jump: 5, lift: 1.5 } : { speed: 17, jump: 6.4, lift: 4.6 });
          if (v) { f.vx = v.vx; f.vy = v.vy; f.on = null; f.y += .02; f.dir = Math.sign(v.vx) || f.dir; to(f, 'vault'); run.emit('hop', { x: f.x, y: f.y, f }); } else to(f, 'stalk');
        }
        return;
      case 'vault': fall(T, f, dt); if (f.on) { f.vx *= .3; f.cool = Math.min(f.cool, .16 - n * .1); f.fakes++; face(); run.emit('thud', { x: f.x, y: f.y, f, v: .7 }); to(f, f.over.low ? 'go' : 'stalk'); } return;

      // The lie: drops its shoulder, snaps forward, pulls up short, and watches.
      case 'fake': {
        const T0 = .3 - n * .06; f.due = T0; face();
        f.vx = f.stT < T0 ? damp(f.vx, 0, 16, dt) : f.stT < T0 + .13 ? f.dir * 13 : damp(f.vx, -f.dir * 3, 14, dt);
        stay(T, f, dt);
        if (f.stT - dt < T0 && f.stT >= T0) { run.emit('feint', { x: f.x, y: f.y, f }); f.tell = { air: !p.on, x: p.x }; }
        if (f.stT > T0 + .06 && !f.bit && f.tell && (!p.on && !f.tell.air || p.st === 'dash')) f.bit = true;
        if (f.stT > T0 + .36) { const bit = f.bit; f.bit = false; f.tell = null; f.fakes++; if (bit) { f.quick = true; to(f, 'wind'); } else if (n > .3) to(f, 'wind'); else { f.cool = .45; done(f); to(f, 'stalk'); } }
        return;
      }

      case 'wind': {
        const T0 = f.quick ? .26 - n * .06 : .5 - n * .16, d = lead(run, Math.sign(s.dx) || 1); f.due = T0; face();
        f.vx = damp(f.vx, -f.dir * .8, 14, dt); stay(T, f, dt);
        if (f.stT < T0) return;
        // He usually jumps? Then hold it, and let him.
        if (d.up && !f.quick && !s.air && f.stT < T0 + .2 + n * .22) return;
        pounce(run, f, s, d);
        return;
      }

      case 'pounce': {
        const hits = run.hits;
        fall(T, f, dt);
        if (f.wall) { f.vx = -f.wall * 2; f.vy = Math.min(f.vy, 2); f.slam = true; }
        if (hypot(s.dx, s.dy) < 1.7 && p.hurtT > 0 && !f.fed) { f.fed = true; f.ate = run.time; f.vx *= -.45; f.vy = Math.max(f.vy, 8); }
        if (f.on) {
          done(f); f.fakes = f.fed ? 0 : f.fakes;
          run.emit('skid', { x: f.x, y: f.y, f, dir: Math.sign(f.vx) }); f.open = f.fed ? .35 : (f.slam ? 1.35 : 1.05) - n * .25; f.fed = f.slam = false; to(f, 'skid');
        }
        return;
      }
      // Missed. Claws out, belly up, sliding.
      case 'skid': {
        f.vx -= clamp(f.vx, -24 * dt, 24 * dt); stay(T, f, dt);
        if (!f.on) { f.vx = 0; to(f, 'drop'); return; }
        if (f.stT > f.open) { f.cool = 1.1 - n * .6; f.quick = f.ambush = false; if (f.fakes > 2) f.fakes = 0; to(f, 'go'); face(); }
        return;
      }
      case 'flinch': f.vx = damp(f.vx, 0, 7, dt); stay(T, f, dt); if (!f.on) to(f, 'drop'); else if (f.stT > .45) to(f, 'stalk'); return;
    }
  },
};

function fall(T, f, dt) { f.vy = Math.max(f.vy - G * dt, -28); const vx = f.vx; move(T, f, dt); if (f.on) f.vy = 0; else f.vx = vx; }
// Close enough to start something: level with him, or looking down on him.
const near = (run, f, s) => { if (Math.abs(s.dx) > 9.2 || !s.sees) return false; const d = (run.T.ground(run.p.x, run.p.y + .3)?.y ?? run.p.y) - f.y; return d < 3 && d > -6.5; };
// { every }: so long after a bite before it goes for him again.
const may = (run, f) => run.time - f.ate >= f.every && turn(run, f);
const level = s => s.above < 3.4 && s.above > -6.5;

// Where to be. Level with him: beside him. Below him: never mind him, get in front.
function where(run, f, s, q) {
  const p = run.p, m = mind(run);
  if (s.above > 4.5 || q.job === 'cut' || s.above > 2 && m.up > 1.3) {
    if (f.spot && run.time - f.spotT < 1.1) return f.spot;
    const A = ahead(run, 4), mine = i => run.foes.some(o => o !== f && !o.dead && o.k === 'hound' && o.spot === A[i]?.o);
    let a = A[1] || A[0]; if (mine(1) && A[2]) a = A[2];
    if (a) { // the far end of that ledge from where he'll arrive
      const w = a.x1 - a.x0, x = a.x - a.x0 > w / 2 ? Math.max(a.x0 + .9, a.x - 6) : Math.min(a.x1 - .9, a.x + 6);
      f.spotT = run.time; f.spot = { x, y: a.y, on: a.o, lurk: true }; return f.spot;
    }
  }
  f.spot = null;
  const side = q.job === 'pin' ? -s.open : s.open, x = p.x + side * 6, L = s.land;
  return { x, y: Math.max(L.y, p.y - 1) };
}

const passing = (f, s) => s.air && s.sees && s.land.t > .1 && Math.abs(s.land.x - f.x) < 9.5 && s.land.y - f.y < 4.8 && s.land.y - f.y > -6;

function pounce(run, f, s, d) {
  const p = run.p, n = nerve(run), dir = Math.sign(s.dx) || f.dir;
  const t = clamp(Math.abs(s.dx) / 17, .3, .58);
  let x, y;
  if (s.air || f.ambush && s.land.t) { x = s.land.x; y = s.land.y; }          // he's committed; meet him there
  else { const a = predict(run, t); x = a.x + d.x * (d.n > 1 ? 1 : 0); y = a.y; if (Math.abs(y - p.y) > 2.5 || y > f.y + 5) { x = p.x + p.vx * t; y = p.y; } }
  x = f.x + clamp(x - f.x, -10.5, 10.5); if (Math.abs(x - f.x) < 2.4) x = f.x + dir * 2.4;
  if (!run.T.ground(x, y + 1)) for (const k of [.8, .6, .4]) { const q = f.x + (x - f.x) * k; if (run.T.ground(q, y + 1)?.y > y - 2) { x = q; break; } }
  const v = jumpTo(f, x, y + .2, G, { speed: 17 + n * 3, jump: 6, lift: .7 }) || { vx: dir * 13, vy: 11 };
  f.vx = v.vx; f.vy = v.vy; f.on = null; f.y += .03; f.dir = Math.sign(v.vx) || dir; f.quick = false; f.mark = { x, y };
  note(run, f); run.emit('pounce', { x: f.x, y: f.y + .5, f }); to(f, 'pounce');
}
