import { clamp, damp, lerp, smooth } from '../core/math.js';
import { THREE, U } from '../view/shared.js';
import { Strider, GROUND } from '../view/strider.js';
import { calm } from './dom.js';

// The title: RIG on a ledge of one leg, and past him, out in the weather, the rest of what he's
// standing on: a row of legs, a spine, two folded arms, and a skull that hangs down with three
// eyes lit. It is the level itself with nobody at the controls, seen along the hull instead of at
// it. The dark wall is where the name goes. Starting the climb swings us out and round to where play begins.
const FOV = 40, SPOT = 45.6, TOP = 14, BACKWARD = 10.5, OUT = .07, HIGH = 1.3, PITCH = .14, ASIDE = .8;   // where he stands, and the eye behind and beside him
const TALL = 1.1, FAR = 240, SIZE = .00067;   // how far away the titan is painted, and how big: heights of the picture to a pixel of the painting
const ROUND = 15;   // seconds, see meet()
const MIST = [.5, .62, .66], EYE = [2.2, .85, .16], v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();

export class Attract {
  constructor(view) { this.view = view; }
  start(run) {
    this.stop(); this.t = 0; this.k = null; this.p = this.q = null; this.run = run; run.arrival = run.stay = null; const p = run.p,   // here he's been standing for a while
      P = run.path, V = this.view;
    // The corner at the end of the first face, wherever its ledge is today.
    const g = run.T.ground(SPOT, TOP, 0); if (g) { p.x = SPOT; p.y = g.y; p.vx = p.vy = 0; } V.rig.tail.length = 0;
    this.spot = P.at(p.x, p.y, 0, new THREE.Vector3()); const h = P.heading(p.x - 3), a = OUT, c = Math.cos(h), s = Math.sin(h);
    this.f = new THREE.Vector3(c * Math.cos(a) + s * Math.sin(a), 0, -s * Math.cos(a) + c * Math.sin(a)); this.r = new THREE.Vector3(-this.f.z, 0, this.f.x); this.head = Math.atan2(-this.f.x, -this.f.z);
    this.far = new Strider(V.sky.map('titan'), { haze: .3 }); V.scene.add(this.far.g); this.clouds();
    V.cam.free = (...q) => this.fly(...q);
  }
  stop() { if (this.view.cam.free) this.view.cam.free = null; this.clear(); }
  clear() { this.far?.dispose(); this.far = null; const S = this.view.sky; for (const c of this.veil || []) { S.group.remove(c.g); c.g.geometry.dispose(); c.g.material.dispose(); S.cards = S.cards.filter(q => q !== c); } this.veil = null; this.lens(0); }
  // Some of the storm is in front of it. x, y: in the painting; w: how wide; z: how much nearer.
  clouds() {
    const S = this.view.sky, V = [['cloud_4', 60, -715, 1500, .16, .9, .5], ['cloud_1', -330, -650, 900, .22, .8, .45], ['cloud_2', 700, -700, 760, .12, .6, .45], ['cloud_3', 330, 500, 1100, .08, .3, .5], ['cloud_3', -520, 250, 1000, .1, .6, .55]];
    this.veil = V.map(([k, x, y, w, z, op, haze], i) => { const c = S.card(k, 1, .42, 0, 0, 0, { op, haze }); c.at = [x, y, w, z]; c.i = i; c.g.renderOrder = -4 + i * .01; return c; });
  }
  // Somebody pressed CLIMB. RIG doesn't wait for the camera.
  leap() {
    const run = this.run, p = run?.p; if (calm() || !p || !this.far) return;
    p.on = null; p.st = 'air'; p.stT = 0; p.vx = 10; p.vy = 19; run.emit('jump', { x: p.x, y: p.y });
  }
  // Hand over to the play camera without a cut: lightning, and we're on our way.
  dive(sec = 1.25) { if (calm() || !this.p) return this.stop(); this.k = 0; this.sec = sec; this.view.sky.strike = .5; this.from = { p: this.p.clone(), q: this.q.clone(), near: this.near, skew: this.skew, look: this.view.cam.look.clone() }; this.view.cam.free = (...a) => this.land(...a); }

  // The picture is slid sideways, not turned: so whatever its shape, the wall ends where the name does.
  lens(x) { const c = this.view.cam.c; c.filmOffset = this.skew = x; }
  frame(aspect) {
    if (aspect < TALL) return .36;   // there the name goes across the top, see style.css
    const rem = clamp(Math.min(innerWidth * .01, innerHeight * .0178), 9.5, 44), name = innerHeight > 500 ? Math.min(.48 * innerWidth, .88 * innerHeight) : Math.min(.46 * innerWidth, innerHeight);
    return clamp((2 * rem + .034 * innerWidth + name) / innerWidth, .2, .62);
  }
  fly(cam, run, dt, aspect) {
    this.t += dt; const t = this.t, c = cam.c, p = run.p, V = this.view, b = run.titan, near = Math.exp(-t * .55), tan = Math.tan(FOV * Math.PI / 360);
    cam.trauma = Math.max(0, cam.trauma - dt * 1.5); cam.roll = damp(cam.roll, 0, 7, dt);
    const q = cam.trauma ** 2 * .16, n = f => Math.sin(t * 38 * f) * q, tall = 1 / Math.min(1, aspect / 1.45);   // on a narrow picture he's smaller, or there would be nothing but him
    // Never quite still: a drift, the walk, and at first a step closer.
    const d = (BACKWARD + .16 * Math.sin(t * .17)) * tall * (1 + .22 * near), sway = b.walk ? Math.sin(b.t / b.gait * Math.PI * 2) * .006 : 0, side = ASIDE + .16 * Math.sin(t * .23) + n(1.1), high = HIGH + .09 * Math.sin(t * .31) + n(.9) - .3 * near;
    c.position.copy(this.spot).addScaledVector(this.f, -d).addScaledVector(this.r, -side); c.position.y += high;
    v0.copy(c.position).addScaledVector(this.f, 10); v0.y += 10 * Math.tan(PITCH); c.up.set(-sway * this.r.x, 1, -sway * this.r.z); c.lookAt(v0);
    cam.look.copy(this.spot); cam.look.y += 1; cam.head = this.head; cam.face = 0; cam.turn = null;
    // Where the wall ends (a metre beside him) belongs just past the name.
    const E = this.frame(aspect) + .008, wall = .5 + (side - 1) / (2 * tan * d * aspect);
    c.aspect = aspect; c.fov = FOV; c.near = this.near = .4; c.far = 900; this.lens((wall - E) * c.getFilmWidth()); c.updateProjectionMatrix(); c.updateMatrixWorld(); cam.dist = d; U.camY.value = cam.look.y; U.fogDepth.value.x = d + 2;
    this.place(run, dt, aspect, E, tan);
    // The last of the day, low over the clouds, on his ledge and the edge of the wall. The sun of the level is behind the hull from here.
    const l = V.fx.lights[0]; l.position.copy(this.spot).addScaledVector(this.f, 5).addScaledVector(this.r, 9); l.position.y += 3.4; l.color.setRGB(1, .56, .24); l.distance = 34; l.peak = 150; l.t = l.life = 1; l.intensity = l.peak;
    this.meet(run, t);
    // The wind has his scarf.
    const T = V.rig.tail; for (let i = 1; i < T.length; i++) { T[i].x -= (.5 + .35 * Math.sin(t * 1.3 + i * .4)) * dt * i * .22; T[i].y += (.9 + .5 * Math.sin(t * 2.1 - i * .7)) * dt * i * .2; }
    this.p ||= c.position.clone(); this.q ||= c.quaternion.clone(); this.p.copy(c.position); this.q.copy(c.quaternion);
  }
  // Two who'll meet again. He looks up at it, and now and then the gun comes up as well; and after a
  // while, slowly, it looks at him. Nobody shoots.
  meet(run, t) {
    const p = run.p, S = this.far, V = this.view, c = t % ROUND, up = smooth(3.8, 4.7, c) - smooth(7.7, 8.8, c); if (p.st !== 'ground') return;
    S.gaze = c > 5.1 && c < 10.4 ? 1 : 0; V.rig.calmT = c > 1.6 && c < 3.6 || c > 9.2 && c < 11 ? 4 : 1;   // 4: he looks up, see view/rig.js
    if (up <= 0) return; S.at(...S.eye(1), v0).project(V.cam.c); const q = V.shoulder(run), to = Math.atan2(q.y - (.5 - v0.y * .5) * V.h, (v0.x * .5 + .5) * V.w - q.x);
    p.aim = up * (clamp(to, .2, 1.2) + .012 * Math.sin(t * 1.7) + .008 * Math.sin(t * 2.9));
  }
  // The skull hangs at the right edge of the picture, the tail always ends behind the wall.
  place(run, dt, aspect, E, tan) {
    const S = this.far, tall = aspect < TALL, k = tall ? .00042 : SIZE, H = 2 * FAR * tan, m = k * H, low = tall ? .72 : .64;
    const x0 = Math.min(aspect - .03 - 760 * k, E * aspect + 640 * k), y0 = 1 - low - GROUND * k;   // the front gear, in heights of the picture, from its left and its foot
    const at = (x, y, z, out) => out.copy(this.spot).addScaledVector(this.f, FAR * z - BACKWARD).addScaledVector(this.r, (x - .5 * aspect + (this.skew / this.view.cam.c.getFilmWidth()) * aspect) * H * z - ASIDE).setY(this.spot.y + HIGH + (FAR * z) * Math.tan(PITCH) + (y - .5) * H * z);
    at(x0, y0, 1, S.g.position); S.g.scale.setScalar(m); S.g.rotation.y = this.head; S.g.updateMatrixWorld();
    S.u.mist.value.set(S.g.position.y + (GROUND - 26) * m, 90 * m); S.step(run.titan, dt); S.g.updateMatrixWorld();
    for (const c of this.veil) { const [x, y, w, z] = c.at, u = 1 - z, slip = Math.sin(this.t * .05 + c.i * 2) * 60 + this.t * (c.i % 2 ? 1.2 : -1.2); at(x0 + (x + slip) * k, y0 + y * k, u, c.g.position); c.g.scale.set(w * m * u, w * m * u, 1); c.g.rotation.y = this.head; }
    for (const L of S.landed) if (!L.behind) this.splash(L, m);
    // Three eyes, awake in there somewhere.
    for (let i = 0; i < 3; i++) { const w = S.u.eyes.value.getComponent(i); if (w < .1) continue; S.at(...S.eye(i), v0); this.view.draw.world(1, v0, 40 * m, EYE, .16 * w); this.view.draw.world(1, v0, 170 * m, EYE, .09 * w); }
  }
  // A foot comes down in the mist, and the mist gets out of the way.
  splash(L, m) {
    const F = this.view.fx, S = this.far, s = L.w / .385, n = Math.round(18 * s); for (let i = 0; i < n; i++) { const a = i / (n - 1) * 2 - 1; S.at(L.rest + (44 + a * 95) * s, L.ground + 14 + Math.random() * 14, v0); v0.addScaledVector(this.f, -4 - Math.random() * 6); v1.copy(this.r).multiplyScalar((a * 120 + (Math.random() - .5) * 30) * m * s).setY((60 + Math.random() * 90) * (1 - Math.abs(a) * .5) * m * s); F.puff(v0, v1, MIST, 2.8, 30 * m * s, 2.2, .34); }
  }

  // Away from the hull and round to the front of it: we turn to look back at the leg as it
  // gets smaller, run along it to where the climb begins, and come in again.
  land(cam, run, dt, aspect) {
    this.k += dt / this.sec; if (this.far) this.clear();
    const free = cam.free; cam.free = null; cam.update(run, dt, aspect);
    const c = cam.c, F = this.from; if (this.k >= 1) { this.lens(0); return; }
    cam.free = free;
    const u = this.k, e = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, out = smooth(0, .7, u);
    q0.copy(c.quaternion); v0.lerpVectors(F.p, c.position, e).addScaledVector(this.r, 16 * Math.sin(Math.PI * out)); c.position.copy(v0);
    v1.lerpVectors(this.spot, cam.look, smooth(.15, .85, u)); c.up.set(0, 1, 0); c.lookAt(v1); q1.copy(c.quaternion);
    c.quaternion.copy(F.q).slerp(q1, smooth(0, .42, u)).slerp(q0, smooth(.55, 1, u)); c.near = lerp(F.near, c.near, e ** 3);
    c.fov = lerp(FOV, c.fov, e); this.lens(F.skew * (1 - smooth(0, .5, u))); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
