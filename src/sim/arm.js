import { lerp, smooth } from '../core/math.js';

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
const NEAR = 55, sit = s => s.o.numb ? 2.5 : -3.8;

// How much of the way each place goes, so that the arm stays in one piece: nothing at the ends, all of it in the middle. A tip hangs free.
export const share = (s, x) => { const u = (x - s.x0) / (s.x1 - s.x0); return u < 0 || u > 1 ? 0 : (s.o.tip ? 1 : smooth(0, .36, u)) * smooth(1, .64, u); };
export const height = (n, s, x) => line(x, n) + (s ? s.up * share(s, x) * (s.up < 0 ? 1 - s.k : s.k) : 0);

// level.arms: [{ x0, x1, n, go: [[x0, x1, up, { numb, tip }]] }]. numb: it doesn't feel you, its hooks are lit, shoot them.
// A negative up hangs below its line until it feels you.
const spans = a => a.go.map(([x0, x1, up, o = {}]) => ({ x0, x1, up, o, n: a.n, st: 'rest', t: 0, k: 0, felt: 0, clicks: 0 }));
// The plates are ordinary floors of the level, so they're there before anything moves (a saved
// spot is looked up then). They only ever go up and down, never along: that's all the terrain asks.
export function layArms(L) {
  L.arms.forEach((a, k) => {
    const go = spans(a), n = Math.round((a.x1 - a.x0) / LINK);
    for (let i = 0; i < n; i++) { const x0 = lerp(a.x0, a.x1, i / n), x1 = lerp(a.x0, a.x1, (i + 1) / n), j = go.findIndex(s => x1 > s.x0 + .01 && x0 < s.x1 - .01), s = go[j]; L.floors.push({ x0, x1, y0: height(a.n, s, x0), y1: height(a.n, s, x1), look: 'none', arm: { k, i, j } }); }
  });
}
export function buildArms(run, L) {
  const all = L.arms.map(spans); L.spans = all.flat(); L.plates = [];
  for (const f of run.T.floors) if (f.arm) { const { k, i, j } = f.arm, q = f.plate = { n: L.arms[k].n, i, x0: f.x0, x1: f.x1, s: all[k][j], f }; L.plates.push(q); }
  L.curl = Array.from({ length: CURL }, (_, i) => run.T.addDriven('floor', { x0: 0, x1: 1, y0: 0, y1: 0, plate: { s: L.spans[0], curl: i } })); layCurl(run, L, true);
  for (const s of L.spans) s.hooks = [.28, .5, .72].map((u, i) => {
    const x = lerp(s.x0, s.x1, u); return run.addFoe('part', x, height(s.n, s, x) + sit(s), { hook: true, over: !!s.o.numb, i, w: 1.4, h: 1.6, hw: .7, hp: ARM.hook, touch: 0, weak: true, ghost: !s.o.numb, points: 30, heat: .02, onDie: (r, f) => r.emit('hookOff', { x: f.x, y: f.y, f }) });
  });
}

// The rolled-up tip goes on where its last plate ends: seventeen more plates, smaller and smaller, up and round. Here is where each one
// ends, for whoever draws them (sway: how much it's moving just now) and for the first CURL of them, which one can stand on: the next is a wall already, and it's behind him. Red carries.
export const CURL = 2;
export function curl(f, sway = () => 0) {
  let x = f.x0, y = f.y0, a = Math.PI + Math.atan2(f.y1 - f.y0, f.x1 - f.x0), l = 2.2; const P = [{ x, y }];
  for (let i = 0; i < 17; i++) { a -= (i < 3 ? .52 : .27 + i * .015) + sway(i); x += Math.cos(a) * l; y += Math.sin(a) * l; P.push({ x, y }); l *= .915; }
  return P;
}
function layCurl(run, L, first) {
  const P = curl(L.plates[0].f), up = first ? [] : loose(run).map(b => [b, over(run, L.curl, b.x)]);
  L.curl.forEach((f, i) => { run.T.place(f, P[i + 1].x, P[i + 1].y, P[i].x, P[i].y); if (first) f.dx = f.dy = 0; });
  for (const [b, y] of up) if (y !== null && b.y >= y - .05) { const z = over(run, L.curl, b.x); if (z !== null) lift(b, z); }
}
const over = (run, list, x) => { const f = list.find(f => f.live && x >= f.x0 && x <= f.x1); return f ? run.T.height(f, x) : null; };

export function stepArms(run, L, dt) {
  const p = run.p, was = L.spans.map(s => s.k), click = (s, t) => { while (s.clicks < 3 && t >= s.clicks * ARM.tell / 3) { const h = s.hooks[s.clicks]; run.emit('clicks', { x: h.x, y: h.y, s, n: s.clicks++, down: s.st === 'up' }); } };
  for (const s of L.spans) {
    if (Math.abs((s.x0 + s.x1) / 2 - p.x) > NEAR) continue; s.t += dt;
    const on = p.on?.plate?.s === s, u = (p.x - s.x0) / (s.x1 - s.x0), to = st => { s.st = st; s.t = 0; }, x = (s.x0 + s.x1) / 2, y = height(s.n, s, x);
    const go = () => { to('swing'); run.emit('swing', { s, on, x, y }); if (s.o.numb) shakeOff(run, s); };
    if (s.st === 'rest') {
      s.felt = on && u > (s.o.tip ? -.6 : .22) && u < .78 ? s.felt + dt : 0; s.clicks = 0;
      if (s.hooks.every(h => h.dead)) go(); else if (!s.o.numb && s.felt > ARM.feel) to('click');
    } else if (s.st === 'click') {
      click(s, s.t); if (s.t > ARM.tell) go();
    } else if (s.st === 'swing') { s.k = smooth(0, 1, Math.min(1, s.t / ARM.swing)); if (s.t >= ARM.swing) { to('up'); s.clicks = 0; run.emit('bite', { s, x, y }); run.shake(x, y, .3); } }
    else if (s.st === 'up') { if (s.o.numb || s.o.tip) s.t = 0; click(s, s.t - ARM.hold + ARM.tell); if (s.t > ARM.hold) to('sink'); }      // three clicks before it goes down again, too
    else if (s.st === 'sink') { s.k = 1 - smooth(0, 1, Math.min(1, s.t / ARM.sink)); if (s.t >= ARM.sink) to('rest'); }
  }
  L.spans.forEach((s, i) => { if (s.k !== was[i]) take(run, s, was[i], L.plates); });
  for (const q of L.plates) if (q.s && Math.abs(q.x0 - p.x) < NEAR) run.T.place(q.f, q.x0, height(q.n, q.s, q.x0), q.x1, height(q.n, q.s, q.x1));
  if (Math.abs(L.plates[0].x0 - p.x) < NEAR) layCurl(run, L);
  ride(run);
  for (const s of L.spans) if (Math.abs(s.x0 - p.x) < NEAR + 30) for (const h of s.hooks) h.y = height(s.n, s, h.x) + sit(s);
}
// Red carries, always. A piece that moves takes RIG along, and everybody else, also when it comes up under his boots while he's in the air: it never passes
// through him. And the spot he'd be put back on after a fall moves with it, or he'd be put back into thin air.
// Measured on the plates: they're straight, and lie up to half a metre under the curve.
function take(run, s, was, plates) {
  const at = (x, k) => { const q = plates.find(q => q.s === s && x >= q.x0 && x <= q.x1), now = s.k; s.k = k; const y = q ? lerp(height(s.n, s, q.x0), height(s.n, s, q.x1), (x - q.x0) / (q.x1 - q.x0)) : height(s.n, s, x); s.k = now; return y; }, on = x => x > s.x0 && x < s.x1, p = run.p, q = p.safe;
  if (on(q.x)) { const a = at(q.x, was); if (Math.abs(q.y - a) < 1.6) q.y += at(q.x, s.k) - a; }
  for (const b of loose(run)) if (on(b.x) && b.y >= at(b.x, was) - .05) lift(b, at(b.x, s.k));
}
// Whoever is in the air just now, and can be carried. And up he goes, if the road has come up past his feet.
export const loose = run => [run.p, ...run.foes].filter(b => !b.on && !b.caught && (b === run.p ? b.st !== 'recover' && b.st !== 'down' && b.st !== 'rungs' : !b.dead && !b.part && !b.fly));
// Whoever stands on a plate goes where the plate goes under HIS feet. The terrain moves him by its middle
// (sim/body.js, next step), and one that tips as it moves would leave him inside it, and he'd fall through.
export const ride = run => { for (const b of [run.p, ...run.foes]) { const f = b.on; if (f?.plate && f.live && (f.dx || f.dy)) b.y = run.T.height(f, b.x + f.dx) - f.dy; } };
export const lift = (b, y) => { if (b.y < y) { b.y = y + .002; b.vy = Math.min(b.vy, 0); } };
// Whoever else stands on it when somebody makes it go.
function shakeOff(run, s) {
  for (const f of run.foes) if (!f.part && !f.dead && f.on?.plate?.s === s && f.jolt !== false) { f.on = null; f.vy = 17; f.vx = (f.x < (s.x0 + s.x1) / 2 ? -1 : 1) * 7; f.stun = 1.2; }
}
