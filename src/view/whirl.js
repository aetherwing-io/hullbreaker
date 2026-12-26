import { clamp, damp, lerp, smooth } from '../core/math.js';
import { FALL } from '../sim/bosses/grip.js';

// FIVE's fall: how far the world has turned round the arm. Nothing in here draws (themes/cable.js does), so it can be
// tested against a run: node, a tape of the bot, and the angle at every gap.
//   Free: it turns, never faster than 40 degrees a second, and always the same way round.
//   A far end to reach: nearly upright from eight metres before the edge until he's over. It sees that coming, and swings back
//   in good time, in half a second or so: slowly there, quickly home.
//   Three clicks: a third of what's left each, clack, clack, clack, and it's upright when the hooks bite.
export const ROUND = Math.PI * 2, FAST = 40 * Math.PI / 180, HOME = 120 * Math.PI / 180, NEAR = 8, TILT = 12 * Math.PI / 180;
// How fast, and how far at most, stage by stage.
const STAGE = { throw: [.5, 1.1], ding: [FAST, 1.6], one: [FAST, ROUND], two: [FAST, 2.4], loop: [FAST, 2.4], spring: [FAST, ROUND], three: [FAST, ROUND] };

const RIM = 46;   // where the ring begins (LOOP in sim/bosses/grip.js). From there to the other rim everything hangs still
export const fresh = () => ({ a: 0, w: 0, from: 0, t: 0, st: '', back: false, to: 0, d: 0 });
// Metres to the next torn edge: 0 while he's over a gap or hanging on a hand, a lot when there's none left.
// Ahead of him, and behind him as well as soon as he's on his way back (vx).
export function edge(F, x, vx = 0) {
  const P = F.P; if (F.held || P[F.r].cord) return 0; if (F.stage === 'loop') return F.r < RIM ? Math.max(0, P[RIM].f.x0 - x) : 0;
  let d = 999; for (let i = F.r + 1; i < P.length; i++) if (P[i].cord) { d = Math.max(0, P[i].f.x0 - x); break; }
  return vx < -1 ? Math.min(d, behind(F, x)) : d;
}
// And to the last one, behind him.
export function behind(F, x) { const P = F.P; for (let i = Math.min(F.r, P.length) - 1; i >= 0; i--) if (P[i].cord) return Math.max(0, x - P[i].f.x1); return 999; }
// Which upright is nearest. If it's nearly as near the way it's going anyway, that one.
function upright(a, w) { const n = Math.round(a / ROUND) * ROUND, on = w > 0 ? Math.ceil(a / ROUND) * ROUND : w < 0 ? Math.floor(a / ROUND) * ROUND : n; return Math.abs(on - a) < Math.abs(n - a) * 1.25 ? on : n; }

export function whirl(W, F, p, dt, calm) {
  if (F.st !== W.st) { W.st = F.st; W.t = 0; W.from = W.a; W.to = upright(W.a, W.w); W.back = false; } W.t += dt;
  if (F.stage === 'up' || F.st === 'bite') { const n = Math.round(W.a / ROUND) * ROUND; W.a = Math.abs(W.a - n) < .002 ? 0 : damp(W.a - n, 0, 14, dt); W.w = 0; return; }
  if (F.st === 'tell') { const u = clamp(W.t / FALL.tell, 0, .999) * 3, n = Math.floor(u); W.a = lerp(W.from, W.to, (n + smooth(0, .7, u - n)) / 3); W.w = 0; return; }
  const [v, most] = STAGE[F.stage] || STAGE.one, d = edge(F, p.x, p.vx), secs = Math.max(0, d - NEAR) / Math.max(7, Math.abs(p.vx || 0)), home = Math.max(0, behind(F, p.x) - 2) / 12,   // a dash back over the hole he has just crossed
    room = TILT + HOME * .8 * Math.min(Math.max(0, secs - .25), home);
  const off = Math.abs(W.a - upright(W.a, W.w));
  if (W.back && (d > W.d + 10 || d > NEAR + 14 && off <= TILT)) W.back = false;                            // over, or he has turned round
  if (!W.back && off > TILT && off >= room - .02) { W.back = true; W.to = upright(W.a, W.w); } W.d = W.back ? Math.min(W.d, d) : d;
  if (W.back) { const left = W.a - W.to, far = Math.abs(left), over = far - TILT * .8, hurry = d <= NEAR; W.w = damp(W.w, over <= 0 ? 0 : -Math.sign(left) * Math.min(hurry ? 3.4 : HOME, Math.max(.12, over * (hurry ? 9 : 7))), 14, dt); }
  else { const end = calm ? .1 : most, left = clamp((end - Math.abs(W.a)) / .7, 0, 1), k = clamp((room - off) / .3, 0, 1); W.w = damp(W.w, F.t < .7 ? 0 : v * left * k, 3.2, dt); }
  W.a += W.w * dt;
}
