import { clamp, damp, hypot } from '../../core/math.js';
import { to } from './index.js';
import { move } from '../body.js';
import { sense, role, nerve, stay, travel, route, ahead, wayOut, nav, footing, RIG, mind, know, roam, suppose, settle } from '../brain.js';

// Platelet: the welder. Never fights. It runs on ahead and welds crust over the
// way you were going to go, patches its friends, and refits dead irises. It
// can't stand being aimed at. Kill it and everything it welded falls apart.
// { cork: [[x0, y0, x1, y1], ...] } has a job: it welds those shut one after another,
// thick, and stays by them. The welds hold until they're shot through or it dies.
const SPRY = know({ jump: 7, speed: 13.5, run: 8.6, g: 46, w: .4, h: 1.2 });

export const platelet = {
  hp: 20, w: 1.4, h: 2.5, points: 260, heat: .12, touch: 0,
  init(run, f, o) { const { x, y } = f; f.hw = SPRY.w; f.job = null; f.think = 0; f.fear = 0; f.made = 0; f.arm = 0; f.on = null; f.calm = 0; if (o.cork) { f.cork = o.cork.map(q => ({ x0: q[0], y0: q[1], x1: q[2], y1: q[3], shape: 'lid' })); f.home = { x, y }; } to(f, o.st || 'drop'); },
  // The lesson: shoot this one first.
  onDie(run, f) { let k = 0; for (const b of run.T.blocks) if (b.live && b.crust === f.id) { run.crack(b, 1e9); k++; } if (k) run.emit('unseal', { x: f.x, y: f.y, k }); },
  onHit(run, f) { f.fear = Math.max(f.fear, 1.1); },
  step(run, f, dt) {
    const p = run.p, T = run.T, s = sense(run, f), n = nerve(run);
    f.think -= dt; f.fear -= dt; f.calm -= dt; f.arm = damp(f.arm, f.st === 'weld' ? 1 : 0, 12, dt);
    if (f.y < run.kill - 8) { f.dead = f.lost = true; return; }
    if (f.stun > 0) { f.vx = damp(f.vx, 0, 10, dt); fall(T, f, dt); return; }
    for (const b of T.blocks) if (b.crust === f.id && b.live && run.time > b.until) run.crack(b, 1e9);   // old welds crumble
    if (f.st === 'drop') { fall(T, f, dt); if (f.on) { run.emit('tap', { x: f.x, y: f.y, f }); to(f, 'go'); } return; }

    // Nerves. A gun pointed this way is enough.
    if (f.st !== 'panic' && f.calm < 0 && (f.fear > 0 || s.d < 15 && s.aimed && (s.shot && s.aimT > (f.st === 'weld' ? .22 : .08) || f.st !== 'weld' && s.aimT > .4 + n * .2 && s.d < 9))) {
      f.goal = f.home ? { x: f.home.x + (f.x > f.home.x ? -2.2 : 2.2), y: f.home.y } : bolt(run, f, s); f.job = null; f.fear = 0; f.zig = 0; run.emit('squeal', { x: f.x, y: f.y + 1, f }); to(f, 'panic');
    }
    if (f.st === 'panic') {
      const r = go(run, f, f.goal, dt, 1.45); f.zig += dt;
      if (f.on && f.zig > .28 && s.aimed && r === 'go' && Math.abs(f.vx) > 3) { f.zig = 0; f.vy = 11; f.on = null; f.nav.hold = f.vx; f.nav.hop = null; }   // jinks
      if (f.on && (r === 'there' || f.stT > 1.7)) { f.calm = 1.2 - n * .3; f.think = 0; to(f, 'go'); }
      return;
    }

    if (f.think <= 0 && f.on) { f.think = .45; if (!f.job || !still(run, f, f.job)) { f.job = pick(run, f, s); if (f.st === 'weld') to(f, 'go'); } }
    const j = f.job;
    if (f.st === 'go') {
      const at = j ? stand(run, f, j) : idle(run, f), r = go(run, f, at, dt, 1);
      if (j && f.on && Math.abs(f.x - at.x) < .8 && Math.abs(f.y - at.y) < 1.4) { if (r === 'there' || Math.abs(f.vx) < 2) { f.dir = Math.sign(j.x - f.x) || f.dir; to(f, 'weld'); run.emit('weld', { x: j.x, y: j.y, f, k: j.k }); } }
      else if (r === 'there' && !j) f.dir = Math.sign(s.dx) || 1;   // watches you come
      return;
    }
    if (f.st === 'weld') {
      f.vx = damp(f.vx, 0, 14, dt); stay(T, f, dt);
      if (!j || !f.on) { to(f, 'go'); return; }
      f.dir = Math.sign(j.x - f.x) || f.dir; f.tip = { x: j.x, y: j.y };
      if (j.k === 'mend') {
        const q = j.f; j.x = q.x; j.y = q.y + q.h * .5; f.tip = { x: j.x, y: j.y };
        if (hypot(q.x - f.x, q.y - f.y) > 4) { to(f, 'go'); return; }
        q.hp = Math.min(q.max, q.hp + (13 + n * 9) * dt); if (q.shield !== undefined && q.shield > 0) q.shield = Math.min(q.full, q.shield + 9 * dt); q.mend = .15;
        if (q.hp >= q.max && !(q.shield < q.full)) { f.job = null; f.think = 0; to(f, 'go'); }
      } else if (j.k === 'socket') {
        if (f.stT > 2 - n * .7) { run.sockets = run.sockets.filter(q => q !== j.at); run.addFoe('iris', j.at.x, j.at.y); run.emit('refit', { x: j.x, y: j.y }); f.job = null; to(f, 'go'); }
      } else {
        // While the torch runs it thinks: with this in the way, could he still get anywhere?
        j.ask ||= suppose(run, crust(run, f, j.box, j.cork)); j.t = Math.min(1, f.stT / (j.cork ? .95 : (f.made ? .8 : .6) - n * .25));
        if (j.t >= 1 && (j.ask.G || f.stT > 3)) { if (!lay(run, f, j)) return; f.job = null; f.think = .1; to(f, 'go'); }
      }
    }
  },
};
function fall(T, f, dt) { f.vy = Math.max(f.vy - SPRY.g * dt, -28); move(T, f, dt); if (f.on) f.vy = 0; }
function go(run, f, at, dt, k) {
  const r = travel(run, f, at || f, dt, { ab: SPRY, speed: SPRY.run * k + nerve(run) * 2, prep: .09, accel: 60, stop: .35 });
  if (Math.abs(f.vx) > .5) f.dir = Math.sign(f.vx); if (r === 'land') run.emit('tap', { x: f.x, y: f.y, f });
  return r;
}
// Somewhere that isn't here: away from him and preferably off his line of fire, uphill for choice.
function bolt(run, f, s) {
  const G = nav(run, SPRY), p = run.p, dir = -Math.sign(s.dx) || 1; let best = null, bs = -Infinity;
  for (const q of G.S) {
    if (q.o.bar || q.x1 < f.x - 13 || q.x0 > f.x + 13 || Math.abs(q.lo - f.y) > 9) continue;
    const x = clamp(f.x + dir * 7, q.x0 + .4, q.x1 - .4), y = q.lo, v = hypot(x - p.x, y - p.y) - hypot(x - f.x, y - f.y) * .7 + (y > p.y ? 2 : 0) + (run.sees(x, y + .8, p.x, p.y + 1.2) ? 0 : 4);
    if (v > bs) { const r = route(run, f, { x, y, on: q.o }, SPRY); if (r && !r.partial && r.cost < 2.5) { bs = v; best = { x, y, on: q.o }; } }
  }
  return best || { x: f.x + dir * 8, y: f.y };
}
function idle(run, f) { if (f.home) return f.home; const A = ahead(run, 3), a = A[2] || A[1] || A[0]; return a ? { x: clamp(a.x, a.x0 + .4, a.x1 - .4), y: a.y, on: a.o } : { x: f.x, y: f.y }; }

// ----------------------------------------------------------------- the jobs
const crusts = (run, f) => run.T.blocks.filter(b => b.live && b.crust);
function pick(run, f, s) {
  const p = run.p, n = nerve(run); let best = null, bs = 0;
  if (f.cork?.length) { const box = f.cork[0], x = (box.x0 + box.x1) / 2, y = (box.y0 + box.y1) / 2; return { k: 'seal', cork: true, box, x, y, stand: f.home, standT: Infinity }; }
  if (f.home) return null;
  const offer = (v, j) => { if (v > bs) { bs = v; best = j; } }, busy = j => run.foes.some(q => q !== f && q.k === 'platelet' && !q.dead && q.job && hypot(q.job.x - j.x, q.job.y - j.y) < 2);
  for (const q of run.foes) if (!q.dead && q !== f && !q.part && !['platelet', 'pod', 'mite', 'carrier'].includes(q.k) && q.on !== undefined && (q.hp < q.max * .72 || q.shield > 0 && q.shield < q.full * .6)) {
    const d = hypot(q.x - f.x, q.y - f.y); if (d < 15 && hypot(q.x - p.x, q.y - p.y) > 3.5) offer(2.2 + (1 - q.hp / q.max) * 2 - d * .12, { k: 'mend', f: q, x: q.x, y: q.y + q.h * .5 });
  }
  for (const q of run.sockets || []) { const d = hypot(q.x - f.x, q.y - f.y), e = hypot(q.x - p.x, q.y - p.y); if (d < 18 && e > 7 && e < 24 && q.y > p.y - 4) { const j = { k: 'socket', at: q, x: q.x, y: q.y + .75 }; if (!busy(j) && foot(run, f, j)) offer(2.4 - d * .08, j); } }
  if (crusts(run, f).length < 2 + run.diagnosis) ahead(run, 3).forEach((a, i) => {
    const box = plug(run, a); if (!box) return;
    const x = (box.x0 + box.x1) / 2, y = (box.y0 + box.y1) / 2, j = { k: 'seal', box, x, y, a }, dp = hypot(x - p.x, y - p.y);
    if (dp < 4 || dp > 22 || f.shy && f.shy.t > run.time && hypot(f.shy.x - x, f.shy.y - y) < 3 || busy(j) || !fits(run, box) || !leaves(run, box)) return;
    if (foot(run, f, j)) offer(3 - i * .5 - (dp < 6 ? .6 : 0) - hypot(x - f.x, y - f.y) * (f.made ? .05 : .12), j);
  });
  return best;
}
const still = (run, f, j) => (j.cork ? f.cork.includes(j.box) : j.k === 'mend' ? !j.f.dead && j.f.hp < j.f.max * .98 : j.k === 'socket' ? run.sockets.includes(j.at) : fits(run, j.box, 1.2));
// Where to stand to reach a job: on something, within an arm's length or so, not under his nose.
function foot(run, f, j) {
  if (j.stand && j.standT > run.time) return j.stand;
  const T = run.T, p = run.p; let best = null, bs = Infinity;
  for (const dx of [-1.8, 1.8, -2.8, 2.8, -.9, .9, -4, 4, 0]) for (const h of [.2, 3, 6]) {
    const x = j.x + dx, g = T.ground(x, j.y + h, 0); if (!g || Math.abs(g.y - j.y) > 5.2 || T.solid(x, g.y + .7)) continue;
    if (j.box && x > j.box.x0 - .5 && x < j.box.x1 + .5 && g.y > j.box.y0 - 1.3 && g.y < j.box.y1 + .1) continue;
    const c = Math.abs(dx) * .3 + Math.abs(g.y - j.y) * .3 + (g.y < j.y - 2 ? .8 : 0) + Math.max(0, 5 - hypot(x - p.x, g.y - p.y)) + hypot(x - f.x, g.y - f.y) * .06;
    if (c < bs) { bs = c; best = { x, y: g.y, on: g.o }; }
  }
  if (best) { const r = route(run, f, best, SPRY); if (!r || r.partial) best = null; }
  j.stand = best; j.standT = run.time + .5; return best;
}
function stand(run, f, j) { if (j.k === 'mend') return { x: j.f.x - (j.f.dir || 1) * 1.7, y: j.f.y }; return foot(run, f, j) || { x: f.x, y: f.y }; }

// What shape of crust stops this hop? A lid for a jump up through a ledge, a
// stub wall for a landing or a walk, an overhang for a climb. Ladders can't be welded.
function plug(run, a) {
  const T = run.T, side = Math.sign(a.x - a.fx) || 1;
  if (a.o.mv || ['rungs', 'drop', 'far'].includes(a.kind)) return null;
  if (a.kind === 'climb') { const q = a.o, x = side > 0 ? q.x0 + q.px : q.x1 + q.px, y = q.y1 + q.py; return rect(x - side * 1.35, x + side * .9, y - .35, y + .85, 'cap'); }
  if (a.kind === 'walk') { const y = a.y; return rect(a.x + side * .6, a.x + side * 1.9, y, y + 2.5, 'wall'); }
  const h = x => (T.floors[a.o.id] === a.o ? T.height(a.o, x) : a.o.y1 + a.o.py);
  if (Math.abs(a.x - a.fx) < 1.6 && T.floors[a.o.id] === a.o) { const w = Math.min(4.4, a.x1 - a.x0) / 2, x = clamp(a.fx, a.x0 + w, a.x1 - w); return rect(x - w, x + w, Math.min(h(x - w), h(x + w)) - .95, Math.max(h(x - w), h(x + w)) + .3, 'lid'); }
  const e = side > 0 ? a.x0 : a.x1; return rect(e - side * .1, e + side * 1.2, h(e) - .3, h(e) + 2.5, 'wall');
}
const rect = (a, b, y0, y1, shape) => ({ x0: Math.min(a, b), x1: Math.max(a, b), y0, y1, shape });
// Never on top of anyone, never through another block, never across a corner.
function fits(run, b, pad = 1.4) {
  const p = run.p, L = run.landing(.6); if (run.path.bendBetween(b.x0 - .4, b.x1 + .4)) return false;
  for (const q of [p, L]) if (q.x > b.x0 - pad && q.x < b.x1 + pad && q.y > b.y0 - 1.7 - pad * .5 && q.y < b.y1 + pad * .4) return false;
  for (const o of run.T.blocks) if (o.live && o.x1 + o.px > b.x0 + .15 && o.x0 + o.px < b.x1 - .15 && o.y1 + o.py > b.y0 + .4 && o.y0 + o.py < b.y1 - .1 && (o.crust || b.shape !== 'cap')) return false;
  return !run.foes.some(f => !f.dead && f.k !== 'platelet' && f.k !== 'mite' && f.x + f.w / 2 > b.x0 && f.x - f.w / 2 < b.x1 && f.y + f.h > b.y0 && f.y < b.y1 - .4);
}
// Would he still have somewhere to go without breaking anything? If not, don't.
function leaves(run, b) {
  const G = nav(run, RIG), L = run.landing(), s = footing(G, L.x, L.y); if (!s) return false;
  let out = 0; for (const l of s.links) {
    if (l.kind === 'walk') continue;
    const tx = l.tx ?? (l.x0 + l.x1) / 2, y = (l.b.lo + l.b.hi) / 2, span = l.tx === undefined ? [l.x0, l.x1] : [tx, tx];
    if (span[1] > b.x0 - .5 && span[0] < b.x1 + .5 && y > b.y0 - 1 && y < b.y1 + .6 && !(span[0] < b.x0 - 1 || span[1] > b.x1 + 1)) continue;
    out++;
  }
  return out > 0;
}
function crust(run, f, box, thick) { const hp = thick ? 240 : 20 + nerve(run) * 14; return { ...box, hp, max: hp, look: 'none', crust: f.id }; }   // 'none': view/foes/platelet.js draws it
// Set it, if there's still room and it doesn't pen him in. False means: keep welding, it needs another look.
function lay(run, f, j) {
  const a = j.ask, L = run.landing(); j.ask = null;
  if (!a.G || !fits(run, j.box, j.cork ? .5 : 1.4)) { a.off = true; if (j.cork) return false; return true; }
  const was = roam(run, L), now = roam(run, L, a.G);
  if (now < 2 || now < Math.min(was, 6)) { f.shy = { x: j.x, y: j.y, t: run.time + 8 }; if (j.cork) f.cork.shift(); return true; }
  if (!settle(run, a)) return false;
  if (j.cork) f.cork.shift();
  const b = a.o, old = crusts(run, f).filter(q => q !== b); if (!j.cork && old.length > 2 + run.diagnosis) run.crack(old[0], 1e9);
  b.born = run.time; b.until = j.cork ? Infinity : run.time + 24;
  f.made++; run.emit('seal', { b, x: j.x, y: j.y, f }); return true;
}
