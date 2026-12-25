import { lerp, smooth, clamp } from '../core/math.js';

// The arms of BRITTLE. Two of them are wound round a cable with six sides of W metres, like the
// two threads of a screw: there's a coil every PITCH metres, and each climbs SLOPE.
//   The arm takes you round: line(x, n) is where the road lies on coil n.
//   Letting go takes you up: a piece that lets go rises above that line and takes hold there.
// Three clicks always mean the same thing: what you stand on is about to change.
export const W = 30, SLOPE = .2, PITCH = 18, LINK = 3, RISE = 8, TOP = 354;
export const line = (x, n = 0) => 5 + SLOPE * Math.min(x, TOP) + PITCH * n;
// feel: how long till it notices you. tell: the three clicks. swing, hold, sink: up, how long it stays, back again.
export const ARM = { feel: .12, tell: 1.05, swing: .9, hold: 3.4, sink: 1.6, hook: 13 };
// Hooks that feel you hold a rail under the road. The numb ones, the ones to shoot, hold one over it, in
// everybody's reach: like the five at the end.
const NEAR = 55, sit = s => s.o.numb ? 2.5 : -2.2;

// How much of the way each place goes, so that the arm stays in one piece: nothing at the ends, all of it in the middle. A tip hangs free.
export const share = (s, x) => { const u = (x - s.x0) / (s.x1 - s.x0); return u < 0 || u > 1 ? 0 : (s.o.tip ? 1 : smooth(0, .36, u)) * smooth(1, .64, u); };
export const height = (n, s, x) => line(x, n) + (s ? s.up * share(s, x) * (s.up < 0 ? 1 - s.k : s.k) : 0);

// level.arms: [{ x0, x1, n, go: [[x0, x1, up, { numb, tip }]] }]. numb: it doesn't feel you, its hooks are lit, shoot them.
// A negative up hangs below its line until it feels you.
export function buildArms(run, L) {
  L.plates = []; L.spans = [];
  for (const a of L.arms) {
    const go = a.go.map(([x0, x1, up, o = {}]) => ({ x0, x1, up, o, n: a.n, st: 'rest', t: 0, k: 0, felt: 0, clicks: 0 })), n = Math.round((a.x1 - a.x0) / LINK); L.spans.push(...go);
    for (let i = 0; i < n; i++) {
      const x0 = lerp(a.x0, a.x1, i / n), x1 = lerp(a.x0, a.x1, (i + 1) / n), s = go.find(s => x1 > s.x0 + .01 && x0 < s.x1 - .01), q = { n: a.n, i, x0, x1, s };
      q.f = run.T.addDriven('floor', { x0, x1, y0: height(q.n, s, x0), y1: height(q.n, s, x1), plate: q }); L.plates.push(q);
    }
  }
  for (const s of L.spans) s.hooks = [.28, .5, .72].map((u, i) => {
    const x = lerp(s.x0, s.x1, u); return run.addFoe('part', x, height(s.n, s, x) + sit(s), { hook: true, over: !!s.o.numb, i, w: 1.4, h: 1.6, hw: .7, hp: ARM.hook, touch: 0, weak: true, ghost: !s.o.numb, points: 30, heat: .02, onDie: (r, f) => r.emit('hookOff', { x: f.x, y: f.y, f }) });
  });
}

export function stepArms(run, L, dt) {
  const p = run.p;
  for (const s of L.spans) {
    if (Math.abs((s.x0 + s.x1) / 2 - p.x) > NEAR) continue; s.t += dt;
    const on = p.on?.plate?.s === s, u = (p.x - s.x0) / (s.x1 - s.x0), to = st => { s.st = st; s.t = 0; }, x = (s.x0 + s.x1) / 2, y = height(s.n, s, x);
    const go = () => { to('swing'); run.emit('swing', { s, on, x, y }); if (s.o.numb) shakeOff(run, s); };
    if (s.st === 'rest') {
      s.felt = on && u > (s.o.tip ? 0 : .22) && u < .78 ? s.felt + dt : 0; s.clicks = 0;
      if (s.hooks.every(h => h.dead)) go(); else if (!s.o.numb && s.felt > ARM.feel) to('click');
    } else if (s.st === 'click') {
      while (s.clicks < 3 && s.t >= s.clicks * ARM.tell / 3) { const h = s.hooks[s.clicks]; run.emit('clicks', { x: h.x, y: h.y, s, n: s.clicks++ }); }
      if (s.t > ARM.tell) go();
    } else if (s.st === 'swing') { s.k = smooth(0, 1, Math.min(1, s.t / ARM.swing)); if (s.t >= ARM.swing) { to('up'); run.emit('bite', { s, x, y }); run.shake(x, y, .3); } }
    else if (s.st === 'up') { if (s.o.numb || s.o.tip) s.t = 0; if (s.t > ARM.hold) to('sink'); }
    else if (s.st === 'sink') { s.k = 1 - smooth(0, 1, Math.min(1, s.t / ARM.sink)); if (s.t >= ARM.sink) to('rest'); }
  }
  for (const q of L.plates) if (q.s && Math.abs(q.x0 - p.x) < NEAR) run.T.place(q.f, q.x0, height(q.n, q.s, q.x0), q.x1, height(q.n, q.s, q.x1));
  for (const s of L.spans) if (Math.abs(s.x0 - p.x) < NEAR + 30) for (const h of s.hooks) h.y = height(s.n, s, h.x) + sit(s);
}
// Whoever else stands on it when somebody makes it go.
function shakeOff(run, s) {
  for (const f of run.foes) if (!f.part && !f.dead && f.on?.plate?.s === s && f.jolt !== false) { f.on = null; f.vy = 17; f.vx = (f.x < (s.x0 + s.x1) / 2 ? -1 : 1) * 7; f.stun = 1.2; }
}
