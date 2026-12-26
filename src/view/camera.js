import { THREE, U } from './shared.js';
import { clamp, damp, lerp, smooth, angDiff } from '../core/math.js';

const FOV = 34;
// Two mechanical catches: wind back, slam to half, hold, slam home. The body
// never moves; the camera is what swings around it.
const T1 = .05, T2 = .2, T3 = .33, T4 = .47, T5 = .66;
const back = t => { const u = clamp(t, 0, 1) - 1; return 1 + u * u * (2.3 * u + 1.3); };
export function ratchet(t) {
  if (t < T1) return -.03 * smooth(0, T1, t);
  if (t < T2) return -.03 + .53 * back((t - T1) / (T2 - T1));
  if (t < T3) return .5;
  if (t < T4) return .5 + .5 * back((t - T3) / (T4 - T3));
  return 1;
}

const PEEK = .24;   // how much of the turn you see beforehand
const CALM = 2.5;

// Does anything go on behind this corner, at his height? Not if a wall stands right there, and not if there's no floor he could
// step, jump or drop to. Then the picture stays: a turn is a promise. (Really round it, by 1.4 m, it turns all the same.)
function goesOn(run, x, way) {
  const p = run.p, T = run.T; if (Math.abs(p.x - x) > 11.5) return false;
  for (let d = 0; d < 2.4; d += .15) if (T.solid(x + way * d, p.y + .4) && T.solid(x + way * d, p.y + .9)) return false;   // a railing is an end too
  for (let d = 2.8; d < 10; d += 1.2) { const g = T.ground(x + way * d, p.y + 6.5, 0); if (g && g.y > p.y - 15) return true; }
  return false;
}

export class Camera {
  constructor(path) {
    this.path = path;
    this.c = new THREE.PerspectiveCamera(FOV, 16 / 9, 1, 900);
    this.x = 0; this.y = 0; this.floor = 0; this.lead = 1; this.view = 17; this.face = 0; this.turn = null; this.calm = 0; this.calmX = 0;
    this.head = 0; this.peek = 0; this.shakes = []; this.trauma = 0; this.roll = 0; this.kick = 0; this.sway = 0;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.events = []; this.hold = null; this.cut = 7;
  }
  snap(run) {
    const p = run.stay || run.p; this.path = run.path; this.x = p.x; this.y = p.y; this.floor = p.y; this.turn = null; this.calm = 0;
    this.face = this.faceAt(p.x); this.head = this.path.faceHeading(this.face); this.peek = 0; this.view = this.want(run); this.update(run, 0, 1);
  }
  faceAt(x) { let i = 0; for (const c of this.path.corners) if (x > c.x) i = c.i + 1; return i; }
  // Start a level from way out, so the size of the thing lands first.
  reveal() { this.wide = 1; }
  want(run) { return Math.max(this.hold?.view ?? run.level.view ?? 17, run.far || 0); }   // run.far: at least this much, or what he's to see is outside the picture

  // A duel is a picture of two people. How big it has to be, and its middle.
  // run.gaze: somebody worth seeing before you get to them, no fight (the vent in CHILLS).
  duo(run, aspect) {
    const g = run.gaze; if (g && !run.boss && g.shy && !g.dead && this.faceAt(g.x) === this.face) {
      const p = run.p, d = Math.abs(g.x - p.x), k = smooth(26, 18, d); return k > 0 && Math.abs(g.y - p.y) < 9 ? { view: Math.max(this.want(run), Math.min(24, (d + 7) / aspect) * k), x: p.x + (g.x - p.x) * .5 * k, soft: true } : null;
    }
    const b = run.boss, f = b?.pair, p = run.p; if (!f || this.faceAt(f.x) !== this.face) return null;
    const need = Math.max((Math.abs(f.x - p.x) + 8) / aspect, Math.abs(f.y - p.y) + 8.5);
    return { view: clamp(need, b.still ? 10.5 : 15, 27), x: (f.x + p.x) / 2, y: (f.y + p.y) / 2 };
  }

  update(run, dt, aspect) {
    if (this.free) return this.free(this, run, dt, aspect);   // title and ending fly it themselves
    const p = run.p, P = this.path;
    // Carried round several corners at once (a boss, a respawn): hurry, or just cut.
    const real = this.faceAt(p.x), late = Math.abs(real - this.face);
    if (late > 1 && (late > 3 || Math.abs(p.x - this.x) > 45)) { this.turn = null; this.calm = 0; this.face = real; this.head = P.faceHeading(real); this.x = p.x; this.y = this.floor = p.y; }
    // Corners: commit when RIG does, a little early at speed.
    if (!this.turn) {
      const next = P.corners.find(c => c.i === this.face), prev = P.corners.find(c => c.i === this.face - 1);
      // Just turned at this corner? Then a step or two back, fast or slow, is no reason to
      // swing the world round again: for CALM seconds it takes a real way back across it.
      this.calm = Math.max(0, this.calm - dt); const fast = clamp(Math.abs(p.vx) * .16, 0, 1.9), keep = run.boss?.fightWall, lead = (c, on, dir) => keep !== undefined ? (Math.sign(keep - this.face) === dir ? 1.9 : -1.4) : this.calm > 0 && c.x === this.calmX || !goesOn(run, c.x, c === next ? 1 : -1) ? -1.4 : on ? fast : -.4;
      // A boss that names the wall it's on (fightWall) keeps the picture there: away from it only when he's really round the corner, back to it at once.
      let way = 0;
      if (next && p.x > next.x - lead(next, p.vx > 1, 1)) way = 1;
      else if (prev && p.x < prev.x + lead(prev, p.vx < -1, -1)) way = -1;
      if (way) {
        const from = this.head, to = P.faceHeading(this.face + way);
        const soft = !!run.boss?.riding; this.turn = { t: 0, from, to, way, x: (way > 0 ? next : prev).x, soft }; if (!soft) this.events.push({ type: 'turnWind', x: this.turn.x, y: p.y });   // carried round, not run round: no catches, one long swing
      } else {
        // Coming up to a corner, lean and look round it: nobody should have to jump to find out what's there.
        const c = this.lead > 0 ? next : prev, d = c ? Math.abs(c.x - p.x) : 99, home = P.faceHeading(this.face);
        const k = c && !run.boss && goesOn(run, c.x, this.lead > 0 ? 1 : -1) ? PEEK * smooth(11, 3, d) * Math.min(1, Math.abs(this.lead)) : 0;
        this.peek = damp(this.peek, k ? angDiff(home, P.faceHeading(this.face + (this.lead > 0 ? 1 : -1))) * k : 0, 2.6, dt); this.head = home + this.peek;
      }
    }
    if (this.turn) {
      const q = this.turn, was = q.t; q.t += dt * (late > 1 ? 1 + late : 1) * (q.soft ? .4 : 1);
      const k = q.soft ? smooth(0, T5, q.t) : ratchet(q.t); this.head = q.from + angDiff(q.from, q.to) * k;
      const hit = (t, n) => { if (was < t && q.t >= t) { this.events.push({ type: 'turnClank', n, x: q.x, y: p.y }); this.trauma = Math.max(this.trauma, .34 + n * .14); this.roll += q.way * (.011 + n * .006); this.kick = Math.max(this.kick, .5); } };
      if (!q.soft) { hit(T2 - .035, 0); hit(T4 - .035, 1); }
      if (q.t >= T5) { this.face += q.way; this.head = q.to; this.turn = null; this.peek = 0; this.calm = CALM; this.calmX = q.x; }
    }

    const speed = Math.abs(p.vx);
    if (speed > 2 || p.st === 'cling') this.lead = damp(this.lead, p.st === 'cling' ? p.dir * .3 : p.dir, 3, dt);
    const duo = this.duo(run, aspect), want = duo ? duo.view : (this.want(run) + (run.boss?.view || 0)) * (run.boss && !run.boss.snug ? clamp(1 + .9 * (1.6 - aspect), 1, 1.15) : 1);   // a fight shows a little more on a picture narrower than 16:10
    this.view = damp(this.view, want, duo && !duo.soft ? (run.boss.still ? 5 : want > this.view ? 4 : .9) : 2.2, dt);   // out at once, back in slowly
    this.wide = this.wide > .002 ? this.wide * Math.exp(-dt * (this.wide > .8 ? 1.1 : 2.6)) : 0;
    const H = this.view * (1 + this.wide * 1.5), W = H * aspect;
    // Vertical: settle on what RIG stands on, lead upward when climbing.
    const grounded = p.on || p.st === 'cling' || p.st === 'rungs' || p.st === 'hang';
    if (grounded || p.y < this.floor - 1) this.floor = damp(this.floor, p.y, p.y < this.floor ? 9 : 6.5, dt);
    else if (p.y > this.floor + H * .2) this.floor = damp(this.floor, p.y - H * .2, 7, dt);
    const climb = p.st === 'cling' || p.st === 'rungs' ? clamp(p.vy * .35, -2, 2.6) : 0;
    let ty = this.floor + H * (.17 + this.wide * .1) + climb, tx = p.x + this.lead * W * .1 * Math.min(1, W / 24);
    if (this.hold) { const h = this.hold; if (h.x !== undefined) tx = lerp(tx, h.x, h.k ?? .6); if (h.y !== undefined) ty = lerp(ty, h.y, h.k ?? .6); }
    if (duo?.soft) tx = duo.x; else if (duo) { tx = duo.x; ty = duo.y - H * .02; }   // a little high in the picture: the words go underneath
    else if (run.boss?.focus) { const f = run.boss.focus; tx = lerp(tx, f.x, f.k ?? .35); ty = lerp(ty, f.y, f.ky ?? f.k ?? .35); }
    const eye = run.stay; if (eye) { tx = eye.x; ty = eye.y + H * .17; }   // he comes or goes by himself: the picture stays with the place (sim/leave.js)
    const B = run.level.bound; if (B && !duo && !eye && !run.boss) tx = B.x1 - B.x0 < W ? (B.x0 + B.x1) / 2 : clamp(tx, B.x0 + W / 2, B.x1 - W / 2);   // how far there's anything to see
    const side = duo ? .43 : .36; if (!eye) tx = clamp(tx, p.x - W * side, p.x + W * side); if (!eye) ty = clamp(ty, p.y - H * .3, p.y + H * .36);
    this.x = damp(this.x, tx, 6.5, dt); this.y = damp(this.y, ty, 7.5, dt);
    if (!eye) this.y = clamp(this.y, p.y - H * .38, p.y + H * .42);

    this.trauma = Math.max(0, this.trauma - dt * 1.5); this.roll = damp(this.roll, 0, 7, dt); this.kick = damp(this.kick, 0, 6, dt);
    // The whole body rolls as it walks.
    const b = run.titan, g = b.walk ? Math.sin((b.t / b.gait) * Math.PI * 2) : 0;
    this.sway = damp(this.sway, g * .011, 2, dt);
    const s = this.trauma ** 2 * (this.still ? .15 : 1), lean = this.still ? 0 : this.roll + this.sway, t = U.time.value * 38,   // still: Options, CAMERA: CALM (view.calm)
      n = (a, c) => Math.sin(t * a + c) * .6 + Math.sin(t * a * 1.93 + c * 2.1) * .4;
    const sx = n(.93, 1) * s * .55, sy = n(1.13, 4) * s * .6;

    // If anything above ever goes bad, start clean instead of showing nothing.
    if (![this.x, this.y, this.head, H, this.roll, this.sway, this.trauma, this.kick].every(Number.isFinite)) { console.warn('camera reset'); this.trauma = this.roll = this.sway = this.kick = this.wide = 0; this.lead = 1; this.turn = null; this.x = p.x; this.y = this.floor = p.y; this.view = 17; this.face = this.faceAt(p.x); this.head = P.faceHeading(this.face); return dt ? this.update(run, 0, aspect) : undefined; }
    const D = H / 2 / Math.tan(FOV * Math.PI / 360), pitch = .085, sH = Math.sin(this.head), cH = Math.cos(this.head);
    P.at(clamp(this.x, -8, P.length + 8), this.y, 0, this.look);
    if (this.turn || true) { // orbit about RIG's own point so he never slides during a turn
      const rx = P.at(p.x, 0, 0, tmp), off = this.x - p.x;
      this.look.set(rx.x + off * cH, this.y, rx.z - off * sH);
    }
    this.look.x += sx * cH; this.look.z -= sx * sH; this.look.y += sy;
    const c = this.c;
    c.position.set(this.look.x + sH * Math.cos(pitch) * D, this.look.y + Math.sin(pitch) * D, this.look.z + cH * Math.cos(pitch) * D);
    c.up.set(Math.sin(lean + n(.7, 9) * s * .02) * cH, 1, -Math.sin(lean) * sH);
    c.lookAt(this.look);
    c.aspect = aspect; c.fov = FOV + (this.still ? 0 : this.kick * 1.2); c.near = Math.max(1, D - this.cut); c.far = 700;
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.dist = D; U.camY.value = this.look.y; U.fogDepth.value.x = D + 2;
  }
  shake(power, d = 0) {
    const k = power * clamp(1 - d / 34, 0, 1);
    if (!Number.isFinite(k)) { console.warn('shake without a place or a power', power, d); return; }   // one NaN here would blank the screen for good
    this.trauma = Math.min(1, this.trauma + k);
  }
}
const tmp = new THREE.Vector3();
