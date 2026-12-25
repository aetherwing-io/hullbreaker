// How a thing a kilometre high comes down. Nobody plays this, so it is worked out once and
// then only looked up: the picture and the sounds read the same seconds from it.
//
// Three links: the shell, which the legs carry until they break; the spine that rises from it,
// which holds a while longer; the skull on the end of it. Lengths are pixels of the painting
// (view/strider.js), the front gear is the origin, x runs toward the head, y is up.
// A metre is a pixel, more or less, but its g is six times ours: with the real one it takes
// ten seconds, and with a much bigger one it's a toy.
import { ROW, BEHIND, STRUT, NECK, GROUND, ARM } from './shape.js';
import { clamp } from '../core/math.js';

const LIE = -.03;   // how he lies in the end
const G = 60, STEP = 1 / 240, KEEP = 4;
const MASS = [-215, 10], I = 270 ** 2;                                        // where the shell's weight sits, and how it resists being turned
const ROOT = [40, 60], SPINE = [330, 200], TIP = [166, -543];                 // where the spine starts, its weight, and the end of the skull seen from the neck
const FLOOR = [[-690, -128], [-560, -186], [-330, -205], [-150, -192], [-15, -118]];   // what the shell lands on
export const LEGS = [...ROW.map((q, i) => ({ ...q, near: true, i })), ...BEHIND.map((q, i) => ({ ...q, i }))].map(q => ({ ...q, foot: q.x + STRUT[0] * q.g, rest: q.y - q.ground, tall: q.y + STRUT[1] * q.g - q.ground }));
const rot = ([x, y], a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };

// The tallest spires: where they stand on his back, and how high they go. [x, foot, tip]
export const SPIRES = [[-473, 31, 88], [-296, 107, 183], [-111, 201, 285], [-7, 248, 327], [123, 325, 388], [335, 417, 478], [474, 410, 474], [601, 300, 423]];
// breaks: [second, leg], legs counted as in LEGS. gives: the second the spine lets go. snaps: [second, spire].
// rears: he has sat down on his tail already, and one last leg holds the front up. When it goes, he comes over.
export function fall({ breaks, gives, len, snaps = [], rears }) {
  const B = { x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0 }, S = { a: 0, w: 0 }, N = { a: 0, w: 0 }, A = [{ a: 0, w: 0 }, { a: 0, w: 0 }], P = LEGS.map(() => ({ a: 0, w: 0, off: 0, down: 0 })), track = [], hits = [];
  const k = .62, c = .5; let t = -6, skull = 0, n = 0; const shell = [];
  const base = LEGS.map(q => q.rest);
  const at = q => { const [x, y] = rot(q, B.a); return [B.x + x, B.y + y]; };
  const arch = (q, more = 0) => { const [x, y] = rot([q[0] - ROOT[0], q[1] - ROOT[1]], S.a + more); return at([ROOT[0] + x, ROOT[1] + y]); };   // a point of the spine
  for (; t < len; t += STEP) {
    let fx = 0, fy = -G, q = 0; const go = at(MASS);
    const push = (x, y, X, Y) => { fx += X; fy += Y; q += (x - go[0]) * Y - (y - go[1]) * X; };
    for (const [s, i] of breaks) if (!P[i].off && t >= s) { P[i].off = s; P[i].w = (i % 2 ? -.1 : .12) - B.w; hits.push({ t: s, k: 'leg', i, x: LEGS[i].x, y: B.y + LEGS[i].y }); }
    LEGS.forEach((L, i) => {
      const p = P[i]; if (p.off) { if (!p.down) { const h = L.tall; p.w += 1.5 * G / h * Math.sin(p.a || p.w * .1) * STEP * 1.6; p.a += p.w * STEP; if (Math.abs(p.a) > 1.52) { p.a = 1.52 * Math.sign(p.a); p.down = t; hits.push({ t, k: 'pillar', i, x: L.foot + L.tall * .6 * -Math.sign(p.a), y: GROUND }); } } return; }
      const [x, y] = at([L.x, L.y]), v = B.vy + B.w * (x - B.x), h = base[i] - (y - L.ground); push(x, y, -(x - L.x) * .5 - B.vx * .4, Math.max(0, G / LEGS.length + k * h - c * v));
    });
    // The ground takes what comes and gives nothing back.
    let on = 0; for (const f of FLOOR) { const [x, y] = at(f), d = GROUND + 6 - y; if (d > 0) { on++; const v = B.vy + B.w * (x - B.x), u = B.vx - B.w * (y - B.y); push(x, y, -u * 3, Math.max(0, d * 9 - v * 5)); const i = FLOOR.indexOf(f); if (!shell[i]) { shell[i] = t; if ((i === 4 || i === 0) && !rears) hits.push({ t, k: i ? 'nose' : 'tail', x, y: GROUND, v: -v }); } } }
    // The spine: stiff while there's life in it, then only heavy.
    const w = arch(SPINE), hold = t < gives ? 1 : Math.max(0, 1 - (t - gives) / .5), r = Math.hypot(SPINE[0] - ROOT[0], SPINE[1] - ROOT[1]); let sq = hold * (-S.a * 26 - S.w * 7) + (1 - hold) * (-G * (w[0] - at(ROOT)[0]) / (r * r) * 1.35) - S.w * (S.down ? 1.6 : .1);
    // The skull hangs. When its end meets the ground, the ground pushes it out ahead, as far as it must and no further.
    const neck = arch(NECK), tilt = B.a + S.a, h = neck[1] - GROUND - 4, REACH = Math.hypot(...TIP), lean = Math.atan2(TIP[0], -TIP[1]), out = h < REACH ? Math.min(1.62, Math.acos(clamp(h / REACH, -.2, 1)) - lean - tilt) : -9;
    N.w += (S.down ? (1.5 - N.a) * 5 - N.w * 5 : -(G / 330) * 2.4 * Math.sin(tilt + N.a) - N.w * 1.2) * STEP; N.a = clamp(N.a + N.w * STEP, -.5, 1.62);
    if (N.a < out) { if (!skull && t > 0) { skull = t; hits.push({ t, k: 'tip', x: neck[0], y: GROUND }); } N.w = Math.max(N.w, Math.min(1.6, (out - N.a) * 9)); N.a = Math.max(N.a, out - .12); }
    // The spine is down when the neck is: that's the blow.
    const low = GROUND + 130 - neck[1], vn = (neck[1] - (N.q ?? neck[1])) / STEP; N.q = neck[1];
    if (low > 0) { const up = Math.max(0, low * 7 - vn * 3); push(neck[0], neck[1], -B.vx * 2, up * .3 * hold); sq += (1 - hold) * (low * 1.1 - S.w * 16); if (!S.down && t > 0) { S.down = t; hits.push({ t, k: 'skull', x: neck[0] + 120, y: GROUND, v: -vn }); } }
    if (S.down && t > gives) { const k = Math.min(1, (t - gives) / 1.2); sq = sq * (1 - k) + k * (low * .05 - S.w * 6); }   // it stays on the ground, whatever the tail does
    S.w += sq * STEP; S.a = clamp(S.a + S.w * STEP, -1.2, .3);
    // The arms swing, and when the ground comes up they are pushed out in front.
    A.forEach((m, i) => { const [x, y] = arch(ARM[i ? 'far' : 'near']), h = y - GROUND, L = 585, out = h < L ? Math.acos(clamp(h / L, .12, 1)) : 0; m.w += (-(G / 420) * Math.sin(m.a) * 1.5 - m.w * .5 - (B.vx + 0) * .0005) * STEP; m.a += m.w * STEP; if (m.a < out) { m.w = Math.max(m.w, (out - m.a) * 6); m.a = Math.max(m.a, out - .02); if (m.a < out) m.a = out; } });
    B.vx += fx * STEP; B.vy += fy * STEP; if (S.down && !rears) { // The head lies there, and the tail is still up in the air. It comes over slowly, and that's the last blow.
      const late = t - S.down; q = late < .5 ? q * .2 : I * .19; B.w -= late < .5 ? B.w * 4 * STEP : 0;
      if (B.a > LIE && B.w > 0) { if (!S.tail) { S.tail = t; hits.push({ t, k: 'tail', x: -500, y: GROUND, v: B.w * 520 }); } B.a = LIE; B.w *= -.1; }
    }
    const turn = q / I; B.w += turn * STEP; const cx = go[0] - B.x, cy = go[1] - B.y;   // turning about its weight, not about the gear
    B.x += (B.vx - 0) * STEP + (cy * B.w) * STEP; B.y += B.vy * STEP - cx * B.w * STEP; B.a += B.w * STEP; if (on) { const q = 1 - 3 * STEP; B.vx *= q; B.w *= 1 - .7 * STEP; }
    if (rears) { // about the tail, as a tree does: slowly, and then not slowly at all
      const s = Math.max(0, t - rears.at), was = B.a; B.a = Math.max(LIE, rears.from - .021 * s ** 2.55 + (s ? 0 : .004 * Math.sin((t - rears.at) * 1.7))); const f = rot(FLOOR[0], B.a), f0 = rot(FLOOR[0], rears.from);
      B.x = f0[0] - f[0]; B.y = GROUND + 6 - f[1]; B.vx = B.vy = 0; B.w = B.a > LIE ? B.a - was : 0; if (B.a <= LIE && !S.tail) { S.tail = t; hits.push({ t, k: 'nose', x: -20, y: GROUND, v: 260 }); }
    }
    if (t >= 0 && n++ % KEEP === 0) track.push([B.x, B.y, B.a, S.a, N.a, A[0].a, A[1].a, ...P.map(p => p.a)]);
  }
  for (const [s, i] of snaps) hits.push({ t: s, k: 'spire', i });
  hits.sort((a, b) => a.t - b.t); return { track, hits, rate: 1 / STEP / KEEP, len, at: P.map(p => p.off || undefined), snaps };
}
// The pose at a second, into `out`. Before the start and after the end it keeps still.
export function pose(F, t, out) { const u = clamp(t * F.rate, 0, F.track.length - 1.001), i = Math.floor(u), k = u - i, a = F.track[i], b = F.track[i + 1]; for (let j = 0; j < a.length; j++) out[j] = a[j] + (b[j] - a[j]) * k; return out; }
// What happens to him. The front knee; then nothing, for as long as one still hopes; then the one behind it, and after that nobody can count them.
export const FALL = { len: 24, gives: 15.4, breaks: [[3.4, 0], [10.2, 5], [11.5, 1], [12.5, 4], [12.9, 6], [13.3, 2], [13.6, 7], [13.8, 3], [14, 8]], snaps: [[11.7, 2], [12.8, 4], [13.5, 1], [14.3, 5], [15.16, 7], [15.24, 6], [15.7, 3], [18.32, 0]] };
// The same, from where SHOCK leaves off: nine legs are gone, he sits on his tail, and the front one on the far side still holds.
export const LAST = { len: 16, gives: 4.9, rears: { at: 1.5, from: .5 }, breaks: [[-5.6, 4], [-5.5, 8], [-5.4, 3], [-5.2, 7], [-5, 2], [-4.8, 6], [-4.4, 1], [-3.6, 0], [1.5, 5]], snaps: [[3.6, 5], [4.3, 7], [4.9, 6], [5.3, 3], [5.4, 4]] };
