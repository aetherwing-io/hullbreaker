// The ending. For eleven seconds RIG is still in the level and nothing happens,
// which is the point. Then the camera lets go: back through cloud, down the whole
// length of the body past every STOP anyone ever hung on it, and out far enough
// to see it sit down. The far shots are paintings with depth: a relief mesh for
// the body, so the camera can really travel past it.
//
// The clock is run.ending.t and the words are sim events (levels/sepsis.js BEATS).
import { THREE, U } from './shared.js';
import { tex } from './materials.js';
import { Draw, GLOW } from './draw.js';
import { banner } from './themes/throat.js';
import { lerp, clamp, damp, smooth } from '../core/math.js';
import { Rng } from '../core/math.js';

const CLOUD = 13.7, WIDE = 38, SIT = 42, DOWN = 48.4, BROW = 57, TITLE = 66.5;
const GOLD = [1, .78, .5], rnd = (a, b) => a + (b - a) * Math.random(), ease = k => k * k * (3 - 2 * k);
const art = k => tex(`art/ending/${k}.webp`, { repeat: false });
let A = null; // paintings, loaded with everything else so nothing pops in at the end
export const load = () => (A ||= { stand: art('stand'), sit: art('sit'), vista: art('vista'), brow: art('brow'), rig: art('rig_sit') });
load();

const PAINT = `
  uniform sampler2D t; uniform float op, gain, sun, haze, mist, mistY, heart, time, blink, sat; uniform vec3 air, tint; varying vec2 v; varying vec3 w;
  void main(){ vec2 a = v;
    // A slow blink: the skin above the eye slides down over it.
    if (blink > 0.) { vec2 e = (v - vec2(.513, .2)) / vec2(.118, .062); float in_ = smoothstep(1., .82, length(e)), edge = 1. - 2. * blink; if (e.y > edge) a.y += in_ * .085; }
    vec4 c = texture2D(t, a); if (c.a < .01) discard; vec3 q = c.rgb / max(c.a, .35) * c.a;
    float l = dot(q, vec3(.3, .59, .11));
    q = mix(vec3(l), q, sat) * tint; q *= gain * mix(vec3(.66, .77, .88), vec3(1.07, 1., .93), sun);
    q += heart * q * vec3(2.4, .9, .2) * smoothstep(.12, .0, length((v - vec2(.52, .7)) * vec2(1., 1.3))) * (.5 + .5 * sin(time * 1.7));
    float k = clamp(haze + mist * smoothstep(mistY, 0., w.y), 0., 1.);
    gl_FragColor = vec4(mix(q, air * c.a, k), c.a) * op; }`;

// Built and drawn once behind the loading screen, so the quietest moment in the game doesn't hitch.
let READY = null;
export function prepare(view, run) {
  if (READY) return;
  READY = new Ending(view, run); const S = READY.S, c = READY.c, r = view.r, was = r.getRenderTarget(), t = new THREE.WebGLRenderTarget(8, 8), seen = [];
  S.traverse(o => { seen.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); c.position.set(0, 40, 200); c.lookAt(0, 40, 0); c.updateMatrixWorld();
  r.setRenderTarget(t); r.render(S, c); r.setRenderTarget(was); t.dispose(); for (const [o, a, b] of seen) { o.visible = a; o.frustumCulled = b; }
}

export class Ending {
  constructor(view, run) {
    if (READY) return READY;
    this.v = view; this.run = run; this.shot = ''; this.trauma = 0; this.t0 = 0; const r = this.r = new Rng(12);
    const S = this.S = new THREE.Scene(); this.c = new THREE.PerspectiveCamera(34, 16 / 9, .5, 2000); this.draw = new Draw(S);
    S.add(this.key = new THREE.DirectionalLight('#ffdca6', 3.2), this.hemi = new THREE.HemisphereLight('#a9ccd4', '#6a4628', 1.5)); this.key.position.set(-60, 40, 50);
    this.air = new THREE.Color('#d8b98a'); this.puffs = []; this.motes = Array.from({ length: 90 }, () => [r.range(-1, 1), r.range(-1, 1), r.range(.2, 1), r.range(0, 6)]);

    // The world: one painting, always at the horizon.
    this.vista = this.plane(A.vista, 1536 / 1024, 1); this.vista.renderOrder = -10; this.vista.material.depthTest = false; S.add(this.vista);
    this.clouds = Array.from({ length: 13 }, (_, i) => { const m = this.plane(view.sky.map('cloud_' + (1 + i % 4)), 2.6, 1); m.userData = { x: r.range(-1, 1), y: r.range(-.2, 1), z: r.range(0, 1), s: r.range(.7, 1.6) }; m.renderOrder = -8; S.add(m); return m; });

    // Dust, when it comes, is painted too: banks of it that roll out along the ground.
    this.banks = Array.from({ length: 34 }, (_, i) => { const m = this.plane(view.sky.map('cloud_' + [1, 2, 4][i % 3]), 2.7, 1), a = (i + .5) / 34 * 2 - 1; m.visible = false; m.material.uniforms.gain.value = 1.75; m.material.uniforms.sat.value = 0; m.material.uniforms.tint.value.set(1.12, .8, .5); m.userData = { a: a + r.range(-.05, .05), z: 3 + (i * 7 % 34) / 34 * 24, s: r.range(17, 34) * (1 - Math.abs(a) * .3), d: r.range(0, .28), up: r.range(.6, 1.25), f: r.chance(.5) ? -1 : 1 }; m.renderOrder = 16 + i * .01; S.add(m); return m; });

    // The body, a hundred units tall: ten metres to the unit.
    this.body = new THREE.Group(); S.add(this.body);
    const W = 2675 / 4013 * 100, g = new THREE.PlaneGeometry(W, 100, 90, 130); g.translate(0, 50, 0);
    const P = g.attributes.position, uv = g.attributes.uv; this.W = W;
    for (let i = 0; i < P.count; i++) P.setZ(i, relief(uv.getX(i), 1 - uv.getY(i)));
    this.stand = new THREE.Mesh(g, this.paint(A.stand, { fold: true })); this.body.add(this.stand);
    this.sit = this.plane(A.sit, 1, 74); this.sit.geometry.translate(0, 37 - 7.6, 0); this.sit.visible = false; this.body.add(this.sit);
    this.hang(r);

    // The last shot: its brow, and somebody sitting on it.
    this.brow = this.plane(A.brow, 1.5, 100); this.rig = this.plane(A.rig, 700 / 454, 1); this.brow.renderOrder = 2; this.rig.renderOrder = 3; S.add(this.brow, this.rig); this.brow.visible = this.rig.visible = false;

    this.veil = document.createElement('div'); this.veil.style.cssText = 'position:fixed;inset:0;background:#efdcbb;opacity:0;pointer-events:none'; view.r.domElement.after(this.veil);
    view.r.compile(S, this.c); for (const k in A) view.r.initTexture(A[k]);
  }
  paint(t, o = {}) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { t: { value: t }, op: { value: 1 }, gain: { value: .66 }, sun: { value: .3 }, haze: { value: 0 }, mist: { value: 0 }, mistY: { value: 30 }, heart: { value: 0 }, blink: { value: 0 }, sat: { value: .86 }, time: U.time, air: { value: this.air }, tint: { value: new THREE.Vector3(1, 1, 1) }, sink: { value: 0 }, off: { value: new THREE.Vector4(0, 0, 1, 1) } },
      vertexShader: `varying vec2 v; varying vec3 w; uniform float sink, time; uniform vec4 off;
        void main(){ v = uv * off.zw + off.xy; vec3 p = position;
          ${o.fold ? `// Sitting: the hips go down, the knees go out, and everything above follows.
          float hip = 46., k = clamp(p.y / hip, 0., 1.), up = step(hip, p.y); p.y -= sink * k; p.x += sink * .16 * sin(3.1416 * k) * sign(p.x) * (1. - up) + sink * .22 * smoothstep(30., 100., position.y); p.z += sink * .3 * sin(3.1416 * k);
          p.y += .12 * sin(time * .9) * smoothstep(46., 80., position.y);` : ''}
          vec4 q = modelMatrix * vec4(p, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`,
      fragmentShader: PAINT,
    });
    return m;
  }
  plane(t, aspect, h) { return new THREE.Mesh(new THREE.PlaneGeometry(h * aspect, h), this.paint(t)); }

  // Nobody ever got as high as you did. The further down you look, the more of
  // them there are, and the older they get.
  hang(r) {
    this.flags = [];
    const at = (u, v, kind, h, rot = 0) => { const b = banner(kind, h); b.position.set((u - .5) * this.W, (1 - v) * 100, relief(u, v) + .9); b.rotation.z = rot; this.body.add(b); this.flags.push(b); };
    at(.72, .235, 'tall', 4.4); at(.46, .3, 'wide', 1.7, -.12); at(.3, .335, 'tall', 3.6, .03); at(.86, .37, 'tall', 4.2); at(.55, .415, 'wide', 2, .05); at(.2, .45, 'wide', 2.1, .1);
    const spots = [[.36, .5], [.62, .5], [.83, .52], [.17, .55], [.4, .55], [.66, .56], [.86, .6], [.33, .6], [.62, .64]];
    for (const [u, v] of spots) at(u + r.range(-.02, .02), v, r.chance(.5) ? 'tall' : 'wide', r.chance(.5) ? r.range(2.4, 3.6) : r.range(1.5, 2.2), r.range(-.1, .1));
    for (let i = 0; i < 46; i++) { const L = i % 2, u = L ? r.range(.6, .82) : r.range(.19, .43), v = r.range(.69, .945), wide = r.chance(.55); at(u, v, wide ? 'wide' : r.chance(.75) ? 'tall' : 'paint', wide ? r.range(1.2, 2.5) : r.range(2, 3.8), r.range(-.16, .16)); }
  }

  frame(run, dt, skip) {
    const t = run.ending.t, v = this.v;
    if (t < CLOUD) { this.still(run, t, dt); return false; }
    if (this.shot === '') { this.shot = 'far'; v.hull.group.visible = false; }
    const D = this.draw, c = this.c, u = v.post.final.uniforms, sun = smooth(14, 50, t);
    c.aspect = v.aspect; this.dt = dt; D.path = run.path;
    U.fogDepth.value.set(400, 900, 0, 0); U.uFlash; this.air.set('#c9bda2').lerp(tmpc.set('#f0c98e'), sun);
    for (const m of [this.vista, this.stand, this.sit, this.brow, this.rig, ...this.clouds]) m.material.uniforms.sun.value = sun;
    this.key.intensity = 1.6 + 2.4 * sun; this.trauma = Math.max(0, this.trauma - dt * .55);
    if (t < BROW) this.far(t, dt, sun); else if (t < TITLE) this.close(t, dt); else this.title(t, dt);
    this.smoke(dt);
    const s = this.trauma ** 2, k = U.time.value * 34; c.position.x += Math.sin(k) * s * this.jolt; c.position.y += Math.sin(k * 1.31 + 2) * s * this.jolt; c.updateMatrixWorld();
    // Cuts are dips, not wipes: through cloud, then through light.
    const dip = (a, w) => Math.max(0, 1 - Math.abs(t - a) / w), veil = Math.max(1 - smooth(CLOUD, CLOUD + 1.7, t), ease(dip(BROW, .8)), ease(dip(TITLE, .7)));
    this.veil.style.opacity = veil.toFixed(3);
    u.time.value = v.t; u.kick.value = 0; u.hurt.value = 0; u.fever.value = 0; u.fade.value = 1; u.expo.value = 1.25; U.fever.value = 0;
    D.flush(); if (!skip) v.post.render(this.S, c);
    return true;
  }

  // 0 - 13.7: the level itself, and silence, and then letting go. The camera backs
  // off only as far as the ear is still an ear: whole, this place is a wall, and
  // the first time you see the head it has to be a face. Cloud covers the change.
  still(run, t, dt) {
    const v = this.v, cam = v.cam, p = run.p, L = run.level, out = smooth(10.8, CLOUD, t) ** 1.4;
    cam.hold = { view: lerp(lerp(17.5, 12.5, smooth(0, 9, t)), 23, out), x: lerp(p.x + 1.5, L.earAt[0] - 4, smooth(10, 13.4, t)), y: lerp(p.y + 2.4, L.earAt[1] + .5, smooth(10.5, 13.6, t)), k: smooth(0, 2, t) };
    cam.view = cam.hold.view;
    if (t > 10.6) for (let i = 0; i < 3; i++) { const k = rnd(.2, 1), x = clamp(p.x + rnd(-40, 34), 1, run.path.length - 1); v.fx.puff(v.fx.at(x, p.y + rnd(-26, 24), rnd(3, 20) * k), v.fx.dir(x, 5, 1.5, 0), [.95, .85, .7], 2.6, rnd(3, 7), 1.2, .12 + .2 * out); }
    if (t > 10.6 && v.post.front) { this.front = v.post.front; v.post.front = null; }
    this.veil.style.opacity = smooth(12.1, CLOUD - .35, t).toFixed(3);
  }

  // The path of the camera: [t, x, y, z, look x, look y]. Head, ribs, hands, feet, all of it.
  far(t, dt, sun) {
    const D = this.draw;
    const K = [[CLOUD, -9, 84.2, 23, -7.4, 83], [16.2, -12.6, 87.4, 27, -10.6, 84.6], [18.8, -8, 83, 30, -6, 80], [22.5, 2, 68, 36, 1, 66], [27, -7, 44, 38, -3, 43], [31, 2, 20, 36, 0, 19], [34, 1, 15, 52, 0, 17], [WIDE + 1, -20, 31, 176, -16, 42], [SIT + 1, -21, 30, 184, -17, 41], [DOWN, -21, 27, 180, -16, 35], [DOWN + 9, -20, 25, 160, -13, 33]];
    const q = spline(K, t), sit = t < SIT ? 0 : ease(clamp((t - SIT) / (DOWN - SIT), 0, 1)) ** 1.25;
    this.jolt = 5; this.c.position.set(q[0], q[1], q[2]); this.c.lookAt(q[3], q[4], 0);
    const high = 1 - smooth(20, WIDE - 1, t);
    this.sky(t, high, 0);
    const far = smooth(WIDE - 5, WIDE + 1, t), m = this.stand.material.uniforms; this.body.position.x = 6; this.body.visible = true; this.brow.visible = this.rig.visible = false;
    m.sink.value = 27 * sit; m.haze.value = .1 - .02 * far; m.mist.value = .5 - .08 * far; m.mistY.value = lerp(15, 17, far); m.heart.value = .8 * (1 - far * .4);
    this.roll(t, sit); const cross = smooth(DOWN + .75, DOWN + 1.35, t); m.op.value = 1 - cross; this.stand.visible = cross < 1;
    this.sit.visible = cross > 0; const s = this.sit.material.uniforms; s.op.value = Math.min(1, cross * 1.6); s.haze.value = .07; s.mist.value = .4; s.mistY.value = 12; this.sit.position.set(5, .25 * Math.sin(U.time.value * .8), 2);
    for (const b of this.flags) { b.visible = sit < .02; }
    if (sit > 0) this.trauma = Math.max(this.trauma, .16 + .12 * sit);
    // Ground mist where its feet are, and motes in the light.
    if (Math.random() < .5) this.puff(rnd(-34, 46), rnd(0, 5), rnd(4, 16), rnd(1, 2.4), rnd(-.1, .3), 0, rnd(4, 9), 5, .1);
    // The dust. It starts at the knees and then it is everything.
    if (t > SIT + .8 && t < DOWN) for (let i = 0; i < 2 + sit * 4; i++) this.puff(6 + rnd(-30, 30), rnd(0, 6), rnd(2, 14), rnd(-7, 7), rnd(1, 4 + 5 * sit), 0, rnd(4, 9), 4, .22 + .3 * sit);
    if (t >= DOWN && !this.hit) { this.hit = true; this.trauma = 1; for (let i = 0; i < 120; i++) { const a = rnd(-1, 1); this.puff(8 + a * 30, rnd(0, 14), rnd(10, 30), a * rnd(14, 34), rnd(6, 26) * (1 - Math.abs(a) * .6), rnd(0, 14), rnd(7, 15), rnd(3, 6), rnd(.3, .55)); } }
    if (t > DOWN && t < DOWN + 5) for (let i = 0; i < 2; i++) { const a = rnd(-1, 1); this.puff(8 + a * 60, rnd(0, 5), rnd(4, 30), a * 16, rnd(.5, 3), rnd(0, 7), rnd(7, 13), 6, .3); }
    if (t < 24) { tv.set(-6.6 + 6 - .4, 82.6, relief(.39, .174) + 1.2); D.world(GLOW, tv, .5, [.5, 1.6, 2], .5 + .3 * Math.sin(t * 5)); D.world(GLOW, tv, .16, [2, 2, 1.8], 1); }
    this.glint(t, sun, high);
  }
  // Banks of dust. They lift with the knees, then the ground hits them.
  roll(t, sit) {
    const k = t - DOWN;
    for (const m of this.banks) {
      const e = m.userData, u = m.material.uniforms; m.visible = sit > .02 && k < 9; if (!m.visible) continue;
      const h = Math.max(0, k - e.d), b = 1 - Math.exp(-h * 1.5), rise = k < 0 ? sit * .5 : .5 + (1.75 * e.up) * (1 - Math.exp(-h * 5)) * Math.exp(-Math.max(0, h - .7) * .62);
      const s2 = e.s * (.55 + .5 * sit + .75 * b); m.scale.set(s2 * e.f, s2 * (.8 + .75 * Math.min(1.6, rise)), 1);
      m.position.set(7 + e.a * (24 + 46 * b) , -3 + rise * 15 * (1 - Math.abs(e.a) * .45) + .6 * Math.sin(t * .8 + e.d * 40), e.z + b * 10);
      u.sun.value = 1; u.haze.value = .16; u.mist.value = .12; u.mistY.value = 6; u.op.value = Math.min(1, sit * 1.4) * (1 - smooth(2.6 + e.d * 9, 6.4 + e.d * 6, k)) * .96;
    }
  }
  // Two of them, sitting.
  close(t, dt) {
    const k = ease(clamp((t - BROW) / (TITLE + 1 - BROW), 0, 1)), b = .35 * Math.sin(U.time.value * .8); this.jolt = 0;
    this.body.visible = false; this.brow.visible = this.rig.visible = true;
    for (const q of this.banks) q.visible = false; const B = this.brow.material.uniforms, w = clamp(1 - Math.abs(t - BROW - 5.6) / .55, 0, 1); B.blink.value = ease(w) * .98;
    this.brow.position.set(4, 38 + b, 0); B.mist.value = .5; B.mistY.value = 4; B.haze.value = .02; B.gain.value = .7;
    // Pixel (934, 474) of the painting is the seat.
    const X = 4 + (930 / 1024 * 100 - 75), Y = 88 + b - 482 / 1024 * 100; this.rig.scale.setScalar(5.2); this.rig.position.set(X - .3, Y - .15, .1); this.rig.material.uniforms.gain.value = .6; this.rig.material.uniforms.haze.value = .04;
    const z = lerp(132, 78, k); this.c.position.set(lerp(-1, X - 5, k), lerp(42, Y + 1.5, k), z); this.c.lookAt(this.c.position.x, this.c.position.y, 0);
    this.sky(t, .3, 1);
    if (Math.random() < .3) this.puff(rnd(-80, 60), rnd(-14, 2), rnd(3, 14), rnd(1, 3), .3, 0, rnd(8, 15), 6, .12);
    this.glint(t, 1, 0);
  }
  title(t) {
    const k = ease(clamp((t - TITLE) / 12, 0, 1)); this.jolt = 0; this.body.visible = true; this.brow.visible = this.rig.visible = false; this.stand.visible = false; for (const b of this.flags) b.visible = false; for (const q of this.banks) q.visible = false;
    this.sit.visible = true; const s = this.sit.material.uniforms; s.op.value = 1; s.haze.value = .06; s.mist.value = .36; s.mistY.value = 11; this.body.position.x = 6; this.sit.position.set(5, .25 * Math.sin(U.time.value * .8), 2);
    this.c.position.set(-29, 25, lerp(166, 190, k)); this.c.lookAt(-26, lerp(33, 37, k), 0); this.sky(t, 0, 0);
    if (Math.random() < .3) this.puff(rnd(-60, 60), rnd(0, 3), rnd(6, 24), rnd(.6, 2), .1, 0, rnd(6, 12), 6, .1);
    this.glint(t, 1, 0);
  }
  // high: 1 is above the weather with only sky behind; 0 has the horizon where the painting puts it.
  sky(t, high, brow) {
    const c = this.c, d = 900, h = 2 * d * Math.tan(c.fov * Math.PI / 360), w = h * c.aspect, a = 1.5, z = Math.max(w / a, h) * 1.02, m = this.vista;
    c.updateMatrixWorld(); m.position.copy(c.position); m.quaternion.copy(c.quaternion); m.translateZ(-d); m.scale.setScalar(z); m.translateY(brow ? -h * .2 : -h * (.02 + high * .78)); m.material.uniforms.gain.value = .68;
    this.up ||= (() => { const g = this.plane(A.vista, 1.5, 1), q = g.geometry.attributes.uv; for (let i = 0; i < q.count; i++) q.setY(i, .985 + .012 * q.getY(i)); g.renderOrder = -11; g.material.depthTest = false; this.S.add(g); return g; })();
    const g = this.up; g.position.copy(m.position); g.quaternion.copy(m.quaternion); g.scale.setScalar(z); g.translateY(z * .995); g.material.uniforms.sun.value = m.material.uniforms.sun.value; g.material.uniforms.gain.value = .68; g.material.uniforms.haze.value = m.material.uniforms.haze.value = .16 * high;
    const T = U.time.value;
    this.clouds.forEach((q, i) => { // far banks, sinking past as you come down through them
      const e = q.userData, L = e.z * .7 + .5, x = ((e.x + T * .0035 * L + 5) % 2) - 1, big = 1 + e.z * 1.1, lay = (i % 5) / 4;
      q.position.copy(c.position); q.quaternion.copy(c.quaternion); q.translateZ(-d); q.scale.setScalar(h * .19 * e.s * big); q.translateZ(20 + e.z * 60);
      q.position.addScaledVector(rx.set(1, 0, 0).applyQuaternion(c.quaternion), x * w * .66).addScaledVector(rx.set(0, 1, 0).applyQuaternion(c.quaternion), brow ? h * (.22 + e.y * .1) : h * (-.52 + lay * .34 + (1 - high) * (1.15 + e.z * .5)));
      q.material.uniforms.op.value = brow ? .35 : .35 + .55 * high; q.material.uniforms.gain.value = 1.7; q.material.uniforms.haze.value = .42; q.material.uniforms.sun.value = 1;
    });
  }
  puff(x, y, z, vx, vy, vz, s, life, a) { if (this.puffs.length < 900) this.puffs.push({ x, y, z, vx, vy, vz, s, life: life * rnd(.7, 1.2), t: 0, a, r: rnd(0, 6), k: Math.random() }); }
  smoke(dt) {
    let n = 0; const D = this.draw, c = this.air;
    for (const p of this.puffs) { p.t += dt; if (p.t > p.life) continue; this.puffs[n++] = p; const f = Math.exp(-dt * .75); p.vx *= f; p.vy *= f; p.vz *= f; p.x += p.vx * dt; p.y += (p.vy - .25) * dt; p.z += p.vz * dt; const u = p.t / p.life, l = .5 + .32 * clamp(p.y / 30, 0, 1); D.worldSmoke(p, p.s * (.6 + 1.5 * Math.sqrt(u)), [c.r * l * 1.2, c.g * l * .96, c.b * l * .78], p.a * (1 - u) ** 1.2 * Math.min(1, p.t * 3), p.r + u * .5, p.k); }
    this.puffs.length = n;
  }
  glint(t, sun, high) {
    const c = this.c, D = this.draw, h = c.position.z * .3, T = U.time.value;
    for (const [x, y, z, a] of this.motes) { const X = ((x + T * .006 * z + 3) % 2) - 1, Y = ((y + T * .004 * z + 3) % 2) - 1; tv.set(c.position.x + X * h * 1.9, c.position.y + Y * h * 1.1, c.position.z * (1 - z * .6)); D.world(GLOW, tv, h * .006 * (1 + z), GOLD, (.25 + .25 * Math.sin(T * 1.4 + a)) * sun); }
  }
  dispose() { READY = null; this.veil.remove(); this.v.hull && (this.v.hull.group.visible = true); this.v.cam.hold = null; if (this.front) this.v.post.front = this.front; this.S.traverse(o => o.geometry?.dispose()); }
}

// How far each part of the painting stands out from the page.
const LUMPS = [[.3, .19, .1, .08, 9], [.62, .16, .17, .08, 7], [.52, .27, .16, .1, 6], [.2, .3, .12, .1, 3], [.86, .5, .12, .16, 5], [.13, .55, .1, .17, 5], [.83, .68, .1, .08, 8], [.17, .69, .1, .08, 8], [.35, .6, .08, .06, 7], [.62, .61, .09, .06, 7], [.3, .84, .14, .1, 5], [.68, .83, .15, .1, 6], [.26, .95, .18, .05, 10], [.72, .95, .19, .05, 11], [.5, .45, .1, .06, -3]];
function relief(u, v) { let z = 0; for (const [a, b, p, q, h] of LUMPS) z += h * Math.exp(-(((u - a) / p) ** 2) - ((v - b) / q) ** 2); return z; }
function spline(K, t) { // Catmull-Rom through the keys, eased only by where the keys are
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(K.length - 1, i + 2)], h = c[0] - b[0], k = clamp((t - b[0]) / h, 0, 1), k2 = k * k, k3 = k2 * k, out = [];
  for (let n = 1; n < b.length; n++) { const m0 = i ? (c[n] - a[n]) / (c[0] - a[0]) * h : 0, m1 = i < K.length - 2 ? (d[n] - b[n]) / (d[0] - b[0]) * h : 0; out.push((2 * k3 - 3 * k2 + 1) * b[n] + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * c[n] + (k3 - k2) * m1); }
  return out;
}
const tmpc = new THREE.Color(), tv = new THREE.Vector3(), rx = new THREE.Vector3();
