import { clamp, damp, lerp, smooth } from '../core/math.js';
import { calm } from './dom.js';

// The title camera. The game is already running: RIG stands on the leg in the
// rain, and we hang off in the weather and drift up it. Lightning hides the cut
// back down. Starting the climb flies us in to where play begins.
const RISE = 62;
export class Attract {
  constructor(view) { this.view = view; this.a = { p: null, q: null }; }
  start(run) { this.t = 0; this.k = null; this.x = run.p.x; this.y = run.p.y; this.view.cam.free = (...a) => this.fly(...a); }
  stop() { if (this.view.cam.free) this.view.cam.free = null; }
  // Hand over to the play camera without a cut.
  dive(sec = 1.05) { if (calm() || !this.p) return this.stop(); this.k = 0; this.sec = sec; this.from = { p: this.p.clone(), q: this.q.clone(), near: this.near }; this.view.cam.free = (...a) => this.land(...a); }

  fly(cam, run, dt, aspect) {
    this.t += dt;
    if (this.t > RISE) { this.t = 0; this.view.sky.strike = .5; }
    const t = this.t, u = t / RISE, P = run.path, c = cam.c, narrow = clamp((1.9 - aspect) / .7, 0, 1);
    // Pull up slowly; swing a little; breathe with the walk.
    const y = this.y + 5.5 + 26 * u * u * (3 - 2 * u), yaw = .52 - .34 * u + Math.sin(t * .11) * .05, pitch = -.2 + .16 * u, d = 50 + 10 * u;
    P.at(this.x + 7, y, 0, cam.look);
    cam.head = P.faceHeading(0) + yaw; cam.face = 0; cam.turn = null;
    const s = Math.sin(cam.head), k = Math.cos(cam.head), b = run.titan, sway = b.walk ? Math.sin(b.t / b.gait * Math.PI * 2) * .006 : 0;
    cam.trauma = Math.max(0, cam.trauma - dt * 1.5); const q = cam.trauma ** 2 * .35, n = f => Math.sin(t * 38 * f) * q;
    // The leg keeps to the right so the name has the sky.
    const H = 2 * d * Math.tan(17 * Math.PI / 180), side = H * aspect * lerp(.235, .19, narrow);
    const lx = cam.look.x - k * side + n(1.1), lz = cam.look.z + s * side, ly = cam.look.y + n(.9);
    c.position.set(lx + s * Math.cos(pitch) * d, ly + Math.sin(pitch) * d, lz + k * Math.cos(pitch) * d);
    c.up.set(sway * k, 1, -sway * s); c.lookAt(lx, ly, lz);
    c.aspect = aspect; c.fov = 34; c.near = this.near = 3; c.far = 900; c.updateProjectionMatrix(); c.updateMatrixWorld(); cam.dist = d;
    this.p ||= c.position.clone(); this.q ||= c.quaternion.clone(); this.p.copy(c.position); this.q.copy(c.quaternion);
  }
  land(cam, run, dt, aspect) {
    this.k += dt / this.sec;
    const free = cam.free; cam.free = null; cam.update(run, dt, aspect);
    if (this.k >= 1) return;
    cam.free = free;
    const u = this.k, e = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, c = cam.c;
    c.position.lerpVectors(this.from.p, c.position, e); c.quaternion.slerpQuaternions(this.from.q, c.quaternion, smooth(0, 1, e)); c.near = lerp(this.from.near, c.near, e ** 3);
    c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
