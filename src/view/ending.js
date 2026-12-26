// The ending. The player shoots, once, into the ear; everything after that is what it does.
// From outside: light in every seam, two eyes go, and along the whole of him his fire goes out.
// From far away: a knee, a long breath, and then a mountain range comes down in front of the last
// city. In the dust: the last eye. And the next morning.
//
// The clock is run.ending.t (levels/last.js), how he falls is worked out in sim/fall.js, and the
// far shots are paintings: with depth where the camera travels past them, in pieces where he moves.
import { THREE, U } from './shared.js';
import { tex } from './materials.js';
import { Draw, GLOW, BEAM } from './draw.js';
import { Falling } from './fall.js';
import { AT, ALL, REST, LATE } from '../levels/last.js';
import { FINALE } from '../core/finale.js';
import { Pages } from './pages.js';
import { muzzle } from '../sim/guns/index.js';
import { lerp, clamp, damp, smooth, Rng } from '../core/math.js';

const H = 84, W = H * 4013 / 2675, BIG = W / 1536;   // the standing painting in the world, and one of its pixels
const GOLD = [1, .78, .5], HOT = [1.5, 1.15, .7], rnd = (a, b) => a + (b - a) * Math.random(), ease = k => k * k * (3 - 2 * k), dip = (t, a, w) => Math.max(0, 1 - Math.abs(t - a) / w);
const art = k => tex(`art/ending/${k}.webp`, { repeat: false });
const SOIL = '#c2a06c', DAY = '#eef0ea';   // the dust he raised, and the light before the morning
// The first birds: when, from where, to where (in views, from the middle), and how big they begin.
const FLOCK = [[0, -.34, -.3, .16, .2, .085], [.22, -.47, -.2, .1, .23, .062], [.4, -.2, -.42, .2, .175, .1], [.75, -.55, -.33, .06, .19, .07], [1.0, -.36, -.5, .13, .15, .08]];
const DAWN = new Set(['morning', 'claw', 'far', 'hound']);
let A = null; // paintings, loaded with everything else so nothing pops in at the end
export const load = () => (A ||= { stand: art('stand'), plain: art('plain'), storm: art('storm'), gaze: art('gaze'), morning: art('morning'), claw: art('claw'), far: art('far'), fall: art('fall'), skull: art('skull'), dust_a: art('dust_a'), dust_b: art('dust_b'), hound: art('hound') });
load();

// body: the standing painting, whose eyes, lungs and seams are lit from here.
const paint = body => `
  uniform sampler2D t; uniform float op, gain, sun, haze, mist, mistY, sat; uniform vec3 air, tint, coil; uniform vec2 low; uniform float foot; varying vec2 v; varying vec3 w;
  ${body ? `uniform vec3 eyes; uniform float fire, wave, flash, lamps;
  // The lungs: along the spine, between the ribs.
  float along(vec2 p, out float k){ vec2 a = vec2(.27, .83), d = vec2(.29, -.25), q = p - a; k = clamp(dot(q, d) / dot(d, d), 0., 1.); return smoothstep(.09, .02, length((q - d * k) * vec2(1., .7))); }` : ''}
  // coil: something winds itself tighter round the line x, at the height y, by z. low: between which heights it comes out of the haze. foot: how ragged that edge is.
  void main(){ vec2 at = vec2(coil.x + (v.x - coil.x) / (1. - coil.z * exp(-pow((v.y - coil.y) * 4.5, 2.))), v.y); vec4 c = texture2D(t, at) * smoothstep(low.x, low.y, v.y + foot * (sin(v.x * 19. + w.z) + .6 * sin(v.x * 47. + w.z * 2.3))); if (c.a < .01) discard; vec3 q = c.rgb / max(c.a, .35) * c.a; float add = 0.;
    ${body ? `float warm = smoothstep(.2, .55, q.r - q.b), k, in_ = along(v, k) * warm, dark = 1. - smoothstep(.0, .055, dot(q, vec3(.3, .59, .11)));
    vec3 lungs = mix(q * vec3(.17, .14, .16), q * vec3(2., 1.3, .85), fire); vec3 o = mix(q * mix(1., .34, (1. - lamps) * warm * smoothstep(.4, .8, q.r)), lungs, in_);
    vec3 E[3]; E[0] = vec3(.0725, .670, eyes.x); E[1] = vec3(.0652, .584, eyes.y); E[2] = vec3(.0652, .505, eyes.z);
    for (int i = 0; i < 3; i++) { float r = length((v - E[i].xy) * vec2(1., .6667)); o = mix(o, mix(vec3(.05, .05, .055) + .12 * q, q * (.35 + 1.1 * E[i].z) + vec3(1., .6, .25) * max(0., E[i].z - 1.) , min(1., E[i].z)), smoothstep(.0205, .0185, r)); }
    // The shot: it runs from the ear through all of him, and comes out wherever there's a seam.
    float far = length((v - vec2(.118, .785)) * vec2(1.5, 1.)), here = smoothstep(wave, wave - .3, far) * flash; q = o; add = dark * here * c.a;` : ''}
    float l = dot(q, vec3(.3, .59, .11)); q = mix(vec3(l), q, sat) * tint; q *= gain * mix(vec3(.66, .77, .88), vec3(1.07, 1., .93), sun);
    float f = clamp(haze + mist * smoothstep(mistY, 0., w.y), 0., 1.);
    gl_FragColor = vec4(mix(q, air * c.a, f) + mix(vec3(1.5, .34, .05), vec3(3., 2.1, 1.1), min(1., add)) * add, c.a) * op; }`;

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
    this.v = view; this.shot = ''; this.trauma = 0; this.jolt = 0; const r = this.r = new Rng(12);
    const S = this.S = new THREE.Scene(); this.c = new THREE.PerspectiveCamera(34, 16 / 9, .5, 2000); this.draw = new Draw(S);
    this.air = new THREE.Color('#d8b98a'); this.puffs = []; this.bits = []; this.motes = Array.from({ length: 90 }, () => [r.range(-1, 1), r.range(-1, 1), r.range(.2, 1), r.range(0, 6)]);
    const back = (t, a, n) => { const m = this.plane(t, a, 1); m.renderOrder = n; m.material.depthTest = false; m.visible = false; S.add(m); return m; };

    // The plain, and him in front of it.
    this.plain = back(A.plain, 1.5, -10);
    this.clouds = Array.from({ length: 13 }, (_, i) => { const m = back(view.sky.map('cloud_' + (1 + i % 4)), 2.6, -8); m.userData = { x: r.range(-1, 1), y: r.range(-.2, 1), z: r.range(0, 1), s: r.range(.7, 1.6) }; return m; });
    this.up = back(A.plain, 1.5, -11); { const q = this.up.geometry.attributes.uv; for (let i = 0; i < q.count; i++) q.setY(i, .985 + .012 * q.getY(i)); }
    const g = new THREE.PlaneGeometry(W, H, 150, 100); g.translate(0, H / 2, 0); const P = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < P.count; i++) P.setZ(i, relief(uv.getX(i), 1 - uv.getY(i)));
    this.stand = new THREE.Mesh(g, this.paint(A.stand, true)); this.stand.position.x = 10; this.stand.visible = false; S.add(this.stand);
    this.fall = new Falling(A.fall, A.skull, BIG, this.air); this.fall.g.position.set(13.1, H * (1 - .4736), 0); this.fall.g.visible = false; S.add(this.fall.g);
    // Dust, painted, in two kinds. skirt: what the blow drives out along the ground, all round him.
    // banks: what goes up after it, out of the middle.
    const dust = (low, order) => { const m = this.plane(low ? A.dust_a : A.dust_b, low ? 1280 / 240 : 900 / 697, 1), u = m.material.uniforms; m.visible = false; m.material.depthTest = false; m.renderOrder = order; u.sat.value = .9; u.haze.value = .06; u.sun.value = 1; u.low.value.set(.01, low ? .3 : .17); u.foot.value = low ? .05 : .03; S.add(m); return m; };   // no ruler-straight edge where it lies on the ground
    // Most of the skirt runs toward the city, and the first six get as far as its wall.
    this.skirt = Array.from({ length: 34 }, (_, i) => { const tail = i > 20, a = (tail ? lerp(-1.3, 2.2, (i - 20.5) / 13) : lerp(1.2, 4.6, (i + .5) / 21)) + r.range(-.08, .08), back = Math.sin(a) > .1, m = dust(true, i < 6 ? 16.5 - i * .01 : back ? 3.5 - Math.sin(a) + i * .01 : 17 + i * .01); m.userData = { tail, a, wall: i < 6 && [-108 + i * 9, -268 + (i % 3) * 26], s: r.range(11, 17), d: r.range(0, .25), f: r.chance(.5) ? -1 : 1, v: r.range(.72, 1.04) }; return m; });
    this.banks = Array.from({ length: 18 }, (_, i) => { const a = (i + .5) / 18 * 2 - 1, m = dust(false, 16 + i * .01); m.userData = { a: a + r.range(-.05, .05), z: 2 + (i * 7 % 18) / 18 * 16, s: r.range(17, 28), d: r.range(0, .6), up: r.range(.6, 1.2), f: r.chance(.5) ? -1 : 1 }; return m; });

    // In the dust, and the morning after. Flat pictures in layers.
    this.gaze = back(A.gaze, 1.5, -10); this.morning = back(A.morning, 1.5, -10); this.other = back(A.far, 683 / 907, -9); this.claw = back(A.claw, 1.5, 4); this.hound = back(A.hound, 950 / 432, 5);
    // What comes between two pictures. It was a flat colour once, for two seconds, and whoever saw it thought the game had hung.
    // curtain: that colour, but in the picture. billows: painted dust, close by, that drifts past in front of it. Both ride on the camera.
    this.soil = new THREE.Color(); this.near = new THREE.Group(); this.c.add(this.near); S.add(this.c);
    this.curtain = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { c: { value: new THREE.Color() }, op: { value: 0 } }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 c; uniform float op; void main(){ gl_FragColor = vec4(c, op); }' }));
    this.curtain.visible = false; this.near.add(this.curtain);
    this.billows = Array.from({ length: 8 }, (_, i) => { const m = this.plane(A.dust_b, 900 / 697, 1), u = m.material.uniforms, far = i / 7; m.material.depthTest = false; m.visible = false; u.sat.value = .85; u.sun.value = 1; u.tint.value.set(1.1, .91, .74); u.air.value = this.soil; m.userData = { x: (i * .618) % 1, y: lerp(.3, -.42, (i * 5 % 8) / 7) + r.range(-.05, .05), s: lerp(.95, 1.9, far), v: lerp(.05, .15, far) * r.range(.85, 1.15), f: i % 2 ? 1 : -1, w: r.range(0, 6) }; this.near.add(m); return m; });
    this.layers = [this.curtain, ...this.billows, this.plain, this.up, ...this.clouds, this.stand, this.fall.g, this.gaze, this.morning, this.other, this.claw, this.hound];

    this.veil = document.createElement('div'); this.veil.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none'; view.r.domElement.after(this.veil);
    view.r.compile(S, this.c); for (const k in A) if (run.ending || !run.dawn || DAWN.has(k)) view.r.initTexture(A[k]);
  }
  paint(t, body) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { t: { value: t }, op: { value: 1 }, gain: { value: .66 }, sun: { value: .3 }, haze: { value: 0 }, mist: { value: 0 }, mistY: { value: 30 }, sat: { value: .86 }, air: { value: this.air }, tint: { value: new THREE.Vector3(1, 1, 1) }, coil: { value: new THREE.Vector3() }, low: { value: new THREE.Vector2(-2, -1) }, foot: { value: 0 }, ...(body && { eyes: { value: new THREE.Vector3(1, 1, 1) }, fire: { value: 1 }, wave: { value: 0 }, flash: { value: 0 }, lamps: { value: 1 } }) },
      vertexShader: 'varying vec2 v; varying vec3 w; void main(){ v = uv; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: paint(body),
    });
  }
  plane(t, aspect, h) { return new THREE.Mesh(new THREE.PlaneGeometry(h * aspect, h), this.paint(t)); }

  frame(run, dt, skip) {
    const v = this.v, t = this.t = run.ending ? run.ending.t : (this.t || AT.done) + dt; this.K = run.ending?.rest ? REST : ALL;   // run.dawn: only the morning, behind the title
    if (t < AT.out) { this.ear(run, t, dt); return false; }
    if (v.post.front) { this.front = v.post.front; v.post.front = null; }   // what the level had in front of everything
    if (!this.shot) { this.shot = 'out'; v.hull.group.visible = false; this.bumps = 0; }
    const D = this.draw, c = this.c, u = v.post.final.uniforms;
    if (c.aspect !== v.aspect) { c.aspect = v.aspect; c.updateProjectionMatrix(); } D.path = run.path;
    U.fogDepth.value.set(400, 900, 0, 0); this.trauma = Math.max(0, this.trauma - dt * .55);
    for (const o of this.layers) o.visible = false; for (const o of this.banks) o.visible = false; for (const o of this.skirt) o.visible = false;
    if (t < AT.wide) this.body(t, dt); else if (t < AT.eye) this.wide(t, dt); else if (t < AT.morning) this.last(t, dt); else this.after(t, dt, run.flags.hound === 'alive', run.dawn);
    this.between(t); this.smoke(dt); this.shards(dt);
    const s = this.trauma ** 2, k = U.time.value * 34; c.position.x += Math.sin(k) * s * this.jolt; c.position.y += Math.sin(k * 1.31 + 2) * s * this.jolt; c.updateMatrixWorld();
    // White after the shot, dust before the eye, light before the morning. From the knee to the plain it's a cut.
    this.cover('#fff8ea', 1 - smooth(AT.out, AT.out + 1.5, t));
    u.time.value = v.t; u.kick.value = 0; u.hurt.value = 0; u.fever.value = 0; u.fade.value = 1; u.expo.value = 1.25; U.fever.value = 0;
    D.flush(); if (!skip) v.post.render(this.S, c);
    return true;
  }
  // The dust reaches whoever is watching: first the billows, from the side he fell on, then all of it, and then it thins. The first
  // thing in it is his eye (last()). And in the light before the morning the first thing is a few birds, then the claw (after()).
  between(t) {
    const a = smooth(AT.eye - 3, AT.eye - .3, t), b = smooth(AT.eye + .1, AT.eye + 3.6, t), light = t < AT.morning ? ease(smooth(AT.morning - 2.2, AT.morning - .25, t)) : 0, still = t < AT.eye; this.pale = light;
    this.h = 2 * 100 * Math.tan(this.c.fov * Math.PI / 360); this.w = this.h * this.c.aspect;
    const dust = ease(smooth(AT.eye - 2, AT.eye - .25, t)) * (1 - ease(smooth(AT.eye + .05, AT.eye + 2.3, t))), k = Math.max(dust, light), q = this.curtain; q.visible = k > .002; q.renderOrder = still ? 30 : 12;
    if (q.visible) { q.position.z = -100; q.scale.set(this.w * 1.1, this.h * 1.1, 1); q.material.uniforms.op.value = k; q.material.uniforms.c.value.set(light > 0 ? DAY : SOIL); if (light > 0 && dust <= 0) this.air.set(SOIL).lerp(q.material.uniforms.c.value, light); }
    if (a <= 0 || b >= 1) return;
    this.soil.set('#a9824f').lerp(tint.set('#b2946a'), a); const from = 1 - ease(smooth(AT.eye - 3, AT.eye - 1.1, t));   // it comes over him from the right
    for (const [i, m] of this.billows.entries()) {
      const e = m.userData, u = m.material.uniforms, s = e.s * (1 + .05 * (t - AT.eye + 3)), wide = s * 900 / 697 * this.h, span = this.w + wide, x = ((e.x - e.v * (t - AT.eye) + 9) % 1 - .5) * span + from * (this.w * 1.25 + wide * .3) * (1 + e.v * 3);
      m.visible = true; m.renderOrder = (still ? 30.1 : 12.1) + i * .01; m.scale.set(s * this.h * e.f, s * this.h, 1); m.position.set(x, (e.y + .015 * Math.sin(t * .7 + e.w)) * this.h, -100);
      u.gain.value = lerp(.27, .55, a); u.haze.value = lerp(.08, .34, a); u.op.value = Math.min(1, a * 5) * (1 - ease(smooth(i * .03, .62 + i * .035, b))) * .9;
    }
  }
  // They fly out of the light, away from whoever is watching, toward where he lies.
  birds(t) {
    const s = t - AT.morning + 1.35; if (s < 0 || s > 7) return; const M = this.draw.mix, ink = [.16, .19, .21];
    for (const [i, [d, x0, y0, x1, y1, big]] of FLOCK.entries()) {
      const u = (s - d) / 5; if (u < 0 || u > 1) continue; const go = 1 - (1 - u) ** 2.2, x = lerp(x0, x1, go) * this.w, y = (lerp(y0, y1, go) + .02 * Math.sin(u * 7 + i)) * this.h, k = big * lerp(1, .13, go) * this.h, f = Math.sin(t * (7.5 + i * .6) + i * 1.9) * (1 - .5 * smooth(.35, .6, (u * 3 + i * .3) % 1)), al = .95 * smooth(0, .1, u) * (1 - smooth(.82, 1, u));
      for (const z of [-1, 1]) { const wx = x + z * .5 * k, wy = y + (.16 + .34 * f) * k, tx = x + z * (1.02 - .12 * Math.abs(f)) * k, ty = y + (.05 + .72 * f) * k; M.push(x, y, -98, wx, wy, -98, ...ink, al, .17 * k, .15 * k, BEAM, 1); M.push(wx, wy, -98, tx, ty, -98, ...ink, al, .15 * k, .03 * k, BEAM, 1); }
      M.push(x - .16 * k, y - .05 * k, -98, x + .24 * k, y + .05 * k, -98, ...ink, al, .15 * k, .1 * k, BEAM, 1);
    }
  }
  cover(colour, k) { if (this.hue !== colour) this.veil.style.background = this.hue = colour; this.veil.style.opacity = k.toFixed(3); }
  look(m, k, x) { m.material.uniforms[k].value = x; }

  // The ear, the level itself. All the light there is runs into the muzzle, and then all of it goes in.
  ear(run, t, dt) {
    const v = this.v, cam = v.cam, p = run.p, [ex, ey] = run.level.earAt, D = v.draw, { x: mx, y: my } = muzzle(run), on = smooth(AT.shot, AT.shot + .04, t), k = smooth(0, AT.shot, t);
    cam.hold = { view: lerp(17.5, 12.5, smooth(0, AT.shot, t)) + 3 * smooth(AT.hit, AT.white, t), x: lerp(p.x, ex, .45), y: lerp(p.y + 2, ey, .5), k: 1 };
    if (!on) for (let i = 0; i < 9; i++) { const a = i * 2.4 + t * 3, r = (1 - ((t * 2.6 + i * .37) % 1)) * 5; D.streak(mx + Math.cos(a) * r, my + Math.sin(a) * r, mx + Math.cos(a) * r * .6, my + Math.sin(a) * r * .6, .02, .07, HOT, k, .3); }
    const flash = on * Math.exp(-(t - AT.shot) * 7); D.glow(mx, my, .4 + 1.5 * k * (1 - on) + flash * 3.4, HOT, .5 * k * (1 - on) + flash, .4);
    if (on) {
      const q = run.path.at(mx, my, .4, pa), e = run.path.at(ex, ey, -9, pb), fat = 1 + .16 * Math.sin(t * 90), g = smooth(AT.hit, AT.white, t), u = (t - AT.shot) / (AT.hit - AT.shot);
      // The only shot in the game that counts, so one sees it all the way: it leaves the muzzle, whatever gun that is, and gets smaller as it goes in.
      if (u < 1) {
        const s = lerp(1.2, .55, u), fly = lerp(u, u * u, .3), way = (f, out) => run.path.at(lerp(mx, ex, f), lerp(my, ey, f), lerp(.8, -9, f * f * f), out), a = way(fly, pc), b = way(Math.max(0, fly - .5), pd);   // in front of the coil first, and only then into it
        D.worldStreak(b, a, .06 * s, .95 * s * fat, HOT, 1.5); D.worldStreak(b, a, .03, .4 * s, [3, 2.9, 2.6], 1.6); D.world(GLOW, a, 6.5 * s, HOT, .5); D.world(GLOW, a, 2.6 * s * fat, HOT, 1.4); D.world(GLOW, a, 1.15 * s, [3, 2.9, 2.6], 1.8);
        for (let i = 0; i < 7; i++) { const w = fly - .1 - i * .07, r = .15 + i * .07; if (w > 0) { way(w, pd); pd.x += Math.sin(i * 2.4 + t * 9) * r; pd.y += Math.cos(i * 2.4 + t * 9) * r; D.world(GLOW, pd, .34 * s, HOT, .9 - i * .11); } }
      } else D.world(GLOW, e, 6 + 26 * g, HOT, .6 + 1.1 * g);
      if (u >= 1) for (let i = 0; i < 12; i++) { const a = i * .5236 + t * .7, r = 4 + 22 * g; D.worldStreak(e, pc.set(e.x, e.y, e.z).addScaledVector(run.path.at(ex + Math.cos(a), ey + Math.sin(a), -9, pd).sub(e), r), .4, 2.5, HOT, .4 * g); }
      if (this.fired === undefined) { this.fired = 1; cam.trauma = .5; cam.kick = 1; } if (u >= 1) { if (this.fired === 1) { this.fired = 2; cam.trauma = 1; cam.kick = 1; } cam.trauma = Math.max(cam.trauma, .55); }
    }
    this.cover('#fff8ea', smooth(AT.hit + .12, AT.white, t)); this.front ||= v.post.front; if (t > AT.white) v.post.front = null;
  }

  // From outside, close by. [t, x, y, z, look x, look y]: the skull, over the bend, along the ribs, and one knee.
  body(t, dt) {
    const K = [[AT.out, -35, 58, 40, -33, 57], [AT.dark[0], -36, 56, 46, -33, 55.5], [AT.ride, -32, 58, 47, -29, 57], [lerp(AT.ride, AT.knee, .32), -14, 63, 40, -11, 62], [lerp(AT.ride, AT.knee, .66), 5, 54, 35, 8, 52], [AT.knee, 12.5, 43.5, 28, 12.8, 43], [AT.wide, 12.6, 42.6, 24.5, 12.8, 42.2]]; if (FINALE) K.length = 3;   // there the camera comes to rest before the cut: the picture stands still while SHOCK is being built
    const q = spline(K, t), m = this.stand.material.uniforms, D = this.draw, a = t - AT.out; this.jolt = 1.2; this.c.position.set(q[0], q[1], q[2]); this.c.lookAt(q[3], q[4], 0); this.air.set('#cbbd9f');
    this.sky(t, 1 - .35 * smooth(lerp(AT.ride, AT.knee, .36), AT.knee, t), .35); this.stand.visible = true; m.sun.value = .35; m.haze.value = .05; m.mist.value = .5; m.mistY.value = 15;
    const flare = Math.exp(-Math.max(0, a - .6) * 1.8), end = AT.beats.at(-1), beat = AT.beats.reduce((s, b, i) => s + (t > b ? Math.exp(-(t - b) * 1.7) * Math.min(1, (t - b) * 14) * (1 - i * .4) : 0), 0), spent = smooth(AT.dark[0], end, t);
    m.flash.value = flare * 1.5 * (.86 + .14 * Math.sin(t * 47)); m.wave.value = .5 + 2.2 * smooth(0, 1.6, a); m.fire.value = clamp(.5 * (1 - spent) + beat * .8 + flare, 0, 1.6) * (t > end ? smooth(0, 1, 1 - (t - end) / 2) : 1); m.lamps.value = 1 - .9 * smooth(AT.ride, AT.knee, t);
    // They flare up once, all three. Then the lowest goes, and the one above it. The last one stays, small.
    const out = i => { const d = AT.dark[i], s = t - d; return s < 0 ? 1 : Math.max(0, 1 - s * 2.4) * (Math.sin(s * 60) > -.2 ? 1 : .2); }; m.eyes.value.set(lerp(.42 + .05 * Math.sin(t * 2.3), 2.4, flare), out(1) * lerp(.8, 2.4, flare), (FINALE ? 1 : out(0)) * lerp(.8, 2.4, flare));
    if (flare > .02) { const o = this.spot(.118, .215, tv); for (let i = 0; i < 16; i++) { const h = i * 2.399 + a * .06, l = (34 + 22 * Math.sin(i * 7.1)) * (.5 + .5 * smooth(0, 1, a)), x = Math.cos(h), y = Math.sin(h); D.worldStreak(pa.set(o.x + x * 2, o.y + y * 2 - 4, 9), pb.set(o.x + x * l, o.y + y * l - 4, 6), .3, 5 + 3 * Math.sin(i * 3.3), HOT, flare * .16); } for (let i = 0; i < 3; i++) D.world(GLOW, this.spot([.0725, .0652, .0652][i], [.33, .416, .495][i], tv), 9, HOT, flare * .5); }
    // The knee. A rivet, and another one.
    for (const [w, x, y] of [[AT.knee + .4, .515, .43], [AT.knee + 1.2, .54, .455]]) { const s = t - w; if (s > 0 && s < 1.2) { this.spot(x, y, tv); tv.x += s * 5 * (x > .53 ? 1 : -1); tv.y += s * 4 - s * s * 14; tv.z += 2 + s * 2; D.world(GLOW, tv, .35, HOT, 1 - s / 1.2); } }
    this.glint(t, .6, 1);
  }
  spot(u, v, out) { return out.set(10 + (u - .5) * W, (1 - v) * H, relief(u, v) + .5); }

  // From far away. Nothing happens. Then a knee; and you hear it a second later.
  wide(t, dt) {
    if (this.shot !== 'wide') { this.shot = 'wide'; this.puffs.length = 0; }
    const K = this.K, DOWN = K.F, f = t - K.wide, F = this.fall, u = F.u, D = this.draw, c = this.c, going = smooth(K.dust - 1.5, K.blow, t); this.jolt = 5; this.air.set('#e2c08d');
    const up = K === REST ? 1 - smooth(K.wide + 1.2, K.wide + 4.6, t) : 0;   // reared up he's higher than he ever stood
    c.position.set(lerp(-20, -24, going), lerp(31, 27, going) + 6 * up, (181 - .22 * (t - AT.wide) - 8 * going) * Math.max(1, 1.7 / c.aspect)); c.lookAt(lerp(-17, -21, going), lerp(33, 25, going) + 24 * up, 0);
    this.sky(t, 0, .9); F.g.visible = true; F.g.position.x = K === REST ? 24 : 13.1; F.step(DOWN, f);
    const low = K === REST ? 2 : 0, spark = .5 + .06 * Math.sin(t * 2.3);   // after SHOCK his crown is off, and it's the lowest eye that still looks
    u.hurt.value = low ? 1 : 0; u.fire.value = 0; u.lamps.value = .12 * (1 - smooth(6, 12, f)); u.eyes.value.set(low ? 0 : spark, 0, low ? spark : 0); u.sun.value = low ? .7 : .85; u.gain.value = low ? .54 : .66;
    for (; this.bumps < DOWN.hits.length && DOWN.hits[this.bumps].t < f; this.bumps++) this.hit(DOWN.hits[this.bumps]);
    // What the ground does to a camera that stands on it.
    for (const h of DOWN.hits) { const s = f - h.t - LATE; if (s > 0 && s < .1) this.trauma = Math.max(this.trauma, { leg: .22, pillar: .26, skull: .9, nose: .75, tail: 1 }[h.k] || 0); }
    this.roll(t); if (t > K.head && t < AT.wall && Math.random() < .5) { const a = rnd(-1, 1); this.puff(8 + a * 62, rnd(-2, 1), rnd(4, 30), a * 9, rnd(.3, 1.6), rnd(0, 5), rnd(4, 7), 4, .13); }
    if (Math.random() < .25) this.puff(rnd(-34, 60), rnd(0, 3), rnd(4, 16), rnd(.6, 2), .1, 0, rnd(4, 9), 5, .07); this.glint(t, 1, 0);
    const e = F.eye(low); if (t < K.head) D.world(GLOW, F.world(e[0], e[1], 1, tv), 2.6, [1, .6, .25], .35);
  }
  // Something breaks or lands. h: from sim/fall.js, in the painting's own measure.
  hit(h) {
    const F = this.fall, at = (x, y) => F.world(x, y, 2, tv), dust = (n, x, w, v, s, a) => { for (let i = 0; i < n; i++) this.puff(x + rnd(-w, w), 1.5 + rnd(0, 3), rnd(2, 14), rnd(-v, v), rnd(1, v * .8), rnd(0, 3), rnd(s * .6, s), rnd(3, 5), a); };
    if (h.k === 'leg') { const p = F.shell(h.x, h.y - F.p[1] - 90), o = at(p[0], p[1]); for (let i = 0; i < 26; i++) { const a = rnd(0, 6.3), v = rnd(3, 13); this.puff(o.x, o.y, 4, Math.cos(a) * v, Math.sin(a) * v + 2, rnd(-1, 4), rnd(.7, 2.2), rnd(.8, 1.8), .5); } for (let i = 0; i < 22; i++) { const a = rnd(0, 6.3), v = rnd(4, 17); this.bits.push({ x: o.x + rnd(-1, 1), y: o.y + rnd(-1, 1), vx: Math.cos(a) * v, vy: Math.sin(a) * v + 4, s: rnd(.15, .8), a, w: rnd(-5, 5) }); } this.flash = [o.x, o.y, .16]; }
    else if (h.k === 'pillar') dust(16, at(h.x, 0).x, 12, 5, 7, .34); else if (h.k === 'skull') dust(9, at(h.x, 0).x, 22, 14, 7, .2); else if (h.k === 'nose') dust(6, at(h.x, 0).x, 22, 12, 7, .2); else if (h.k === 'tail') dust(12, at(h.x, 0).x, 30, 20, 9, .24);
  }
  // The dust. The blow drives it out along the ground, fast, then slower and slower, to the city; and at the wall it stops.
  // Only then does it go up, over all of him, as high as he was.
  roll(t) {
    const { head, tail, blow, dust } = this.K, low = this.K === REST; if (this.lit !== low) { this.lit = low; for (const m of [...this.skirt, ...this.banks]) { const q = m.material.uniforms; q.gain.value = low ? .27 : .40; q.tint.value.set(...(low ? [1.12, .90, .72] : [1.06, .94, .80])); } }   // the storm lights the dust less than the evening does
    // It never comes to rest: the wind goes on pushing it, and it wears thin, until one sees his ribs in it again. Then the rest of it is here (between()).
    const on = Math.max(0, t - blow - 1.1), creep = on * on / (on + 1.5), thin = smooth(blow + 2.4, AT.eye - 1.9, t);
    const legs = smooth(dust, Math.max(dust + 2, Math.min(head, tail)), t);
    for (const [i, m] of this.skirt.entries()) {
      const e = m.userData, h = t - (e.tail ? tail : head) - e.d, more = Math.max(0, t - blow - .2 - e.d), early = e.tail ? .3 * legs : 0; m.visible = (h > 0 || early > .02) && (i < 6 || i % 2 === 0); if (!m.visible) continue;
      const g = Math.max(early, h > 0 ? .3 * early + .72 * (1 - Math.exp(-h * .95)) + .28 * (1 - Math.exp(-more * .7)) : 0) * e.v, c = Math.cos(e.a), s = Math.sin(e.a);   // how far out it is: 1 is at the wall
      const x = (e.tail ? 46 : -30) + c * (c < 0 ? (e.tail ? 50 : 54) : (e.tail ? 90 : 60)) * g, z = -s * (s > 0 ? 195 : 20) * g, grown = .45 + .75 * g, k = e.s * grown * (1 + .25 * Math.min(1, more * .4)) * (1 - z * .0045), lift = k * (.55 + .5 * Math.exp(-Math.max(0, h) * .8));   // bigger the further back, or one wouldn't see it
      if (e.wall && this.K !== REST) { const q = Math.min(1, g / .97), w = e.s * (.6 + 1.1 * q); m.scale.set(w * .62, w * .62, 1); m.position.set(lerp(-36, e.wall[0], q), 1 + w * .26, lerp(4, e.wall[1], q)); } else { const long = .62 + .5 * ((i * 7 % 11) / 10), tall = lift * (.7 + .7 * ((i * 5 % 9) / 8)); m.scale.set((c < 0 ? long : -long) * k, tall, 1); m.position.set(x - Math.sign(c) * k * 1.2 - creep * (1 + 2.5 * ((i * 5 % 9) / 8)), tall * .33 + .15 * Math.sin(t * .6 + e.a * 5), z); }   // its head runs ahead, the rest trails behind
      if (i < 6) m.renderOrder = (m.position.z < -12 ? 3.4 : 16.5) - i * .01;   // once they're past him they're behind him
      m.material.uniforms.op.value = Math.min(1, Math.max(early * 4, h * 5)) * (1 - .55 * smooth(AT.wall, AT.eye + 1, t)) * .94;
    }
    for (const [i, m] of this.banks.entries()) {
      const e = m.userData, left = e.a < -.05, h = t - (left ? head : tail) - .55 - e.d, more = Math.max(0, t - blow - 1 - e.d); m.visible = h > 0; if (!m.visible) continue;
      const b = 1 - Math.exp(-h * .5), c = 1 - Math.exp(-more * .55), rise = e.up * ((left ? .62 : .95) * (1 - Math.exp(-h * 1.5)) * Math.exp(-Math.max(0, h - 1.6) * .16) + (left ? 1.05 : .75) * (1 - Math.exp(-more * 1.1)) * Math.exp(-Math.max(0, more - 2.2) * .22));
      const k = e.s * (.55 + .5 * b + .4 * c), q = left ? (e.a + .52) / .48 : (e.a - .47) / .53, x = left ? -20 + q * (24 + 10 * c) : 46 + q * (32 + 14 * c); const high = k * (.55 + .85 * Math.min(1.6, rise)) * (.78 + .44 * ((i * 5 % 7) / 6)); m.scale.set((1.35 + .75 * ((i * 3 % 5) / 4)) * k * (low ? -1 : 1), high, 1);   // the light comes from the sun's side, so none of them is turned round
      const own = (i * 7 % 18) / 17; m.scale.x *= 1 + .03 * creep * own + .02 * Math.sin(t * .8 + i) * Math.min(1, on); m.scale.y *= 1 + (.09 * creep * (own - .25) + .04 * Math.sin(t * 1.3 + i * 2)) * Math.min(1, on);
      m.position.set(x - creep * lerp(1.2, 6.5, own), .34 * m.scale.y + .3 * Math.sin(t * .5 + e.d * 40), e.z); m.material.uniforms.op.value = Math.min(1, h * 1.8) * .95 * (1 - thin * (i % 3 ? .82 : .4));
    }
  }

  // Flat pictures: the camera stands at the origin and looks along -z. h: how high the view is there.
  flat() { const c = this.c; this.jolt = 0; c.position.set(0, 0, 0); c.quaternion.identity(); c.updateMatrixWorld(); this.h = 2 * 100 * Math.tan(c.fov * Math.PI / 360); this.w = this.h * c.aspect; }
  // The point (u, v) of a picture goes to (x, y) of the view, both from the top left. size: how high it is, in views.
  put(m, aspect, u, v, x, y, size) { const k = size * this.h; m.visible = true; m.scale.setScalar(k); m.position.set((x - .5) * this.w + (.5 - u) * k * aspect, (.5 - y) * this.h + (v - .5) * k, -100); }

  // In the dust. He's lying there, one eye is still looking, and somebody stands in front of it.
  last(t, dt) {
    this.flat(); const k = (t - AT.eye) / (AT.morning - AT.eye), D = this.draw, fit = Math.max(1.06, this.w / this.h / 1.5 * 1.03) * lerp(1, 1.09, ease(k)), m = this.gaze.material.uniforms, s = t - AT.last;
    this.put(this.gaze, 1.5, .5, .95, .5, 1, fit); m.gain.value = .74; m.sun.value = .55; m.sat.value = .92;   // RIG's feet stay in the picture, however wide it is
    const seen = ease(smooth(AT.eye + .05, AT.eye + 1.5, t)), on = seen * (s < 0 ? .72 + .1 * Math.sin(t * 1.9) + .05 * Math.sin(t * 7.3) : Math.max(0, 1 - s / 2.6) ** 1.6 * .75), X = (u, v) => tv.set(this.gaze.position.x + (u - .5) * 1.5 * fit * this.h, this.gaze.position.y + (.5 - v) * fit * this.h, -99);
    const [u, v, r] = GAZE, R = r * fit * this.h; D.world(GLOW, X(u, v), R * 1.05, [1.5, .72, .2], on); D.world(GLOW, X(u, v), R * .5, [2.2, 1.5, .7], on); D.world(GLOW, X(u, v), R * 4.2, [1, .55, .2], on * .34);
    this.birds(t); for (let i = 0; i < 2; i++) if (Math.random() < .4 && t < AT.morning - 2) this.puffs.length < 60 && this.puff(rnd(-.6, .6) * this.w, rnd(-.5, .1) * this.h, -98, rnd(-1.2, -.2), rnd(0, .5), 0, rnd(9, 20), rnd(5, 9), .1);
    if (!this.pale) this.air.set('#b2946a'); this.dots(t, .8 * (1 - this.pale));
  }

  // The next morning.
  // menu: it's the title now, and the other monsters' pages come in over it (view/pages.js). view.page says which one he's on.
  after(t, dt, hound, menu) {
    this.flat(); const s = t - AT.morning, p = 1 - Math.exp(-s * .09), fit = Math.max(1.09, this.w / this.h / 1.5 * 1.05), tall = smooth(1.15, .8, this.w / this.h); if (this.shot !== 'after') { this.shot = 'after'; this.puffs.length = 0; }
    const m = this.morning.material.uniforms, x = .5 + .01 * p; this.put(this.morning, 1.5, .5, .46, x, .5, fit); m.gain.value = .74; m.sun.value = .7; m.sat.value = .92;
    // Out of the light, one thing after the other: the claw with him on it, then the land.
    const mist = 1 - ease(smooth(-.15, 1.8, s)), land = 1 - ease(smooth(.5, 3.1, s)); m.haze.value = land; this.birds(t);
    // Where the sky ends: a third down the painting. Whatever is out there stands on that line.
    const sea = .5 + (.335 - .46) * fit, o = this.other.material.uniforms; this.air.set(DAY).lerp(tint.set('#d9dedb'), smooth(.5, 3.5, s)); this.put(this.other, 683 / 907, .47, 1, .7 + .01 * p, sea - .02, .6); o.tint.value.set(.29, .36, .41); o.haze.value = .04; o.gain.value = 1; o.sat.value = 1; o.op.value = .9 * smooth(1.6, 4.5, s) * (1 - tall * smooth(AT.title - .8, AT.title + .2, t));   // never under the name, which is all across an upright picture
     o.low.value.set(-.04, .34);   // its foot is behind the ridge
    // Every ten seconds it pulls itself a little tighter round its line, from the bottom up. That's all it does.
    const c = (s - 5) % 10 / 4; o.coil.value.set(.47, -.1 + 1.1 * c, s > 5 && c < 1 ? .1 * Math.sin(Math.PI * c) : 0);
    const q = this.claw.material.uniforms; const edge = 1.015 + .05 * p + .25 * tall;
    if (menu) { const P = this.pages; if (P) P.go(this.v.page || 0); else (this.pages = new Pages(this, this.v)).go(this.v.page || 0, true); this.pages.frame(dt, [1, 1, edge, 1.03, .86], this.v.cam.still); this.v.pageAt = this.pages.p; if (this.pages.over) { this.morning.visible = this.other.visible = false; return; } } else if (this.pages) { this.pages.dispose(); this.pages = null; }
    this.put(this.claw, 1.5, 1, 1, edge, 1.03, .86); q.gain.value = .74; q.sun.value = .75; q.sat.value = .95; q.haze.value = mist;
    if (hound) { // the one that ran with him in SHOCK: asleep behind his back, the end of his scarf across its shoulders (studio/beast/hound.py). A breath every four seconds, and the light on its tail goes with it
      const b = .5 - .5 * Math.cos(t * 1.5), z = this.hound, u = z.material.uniforms; this.put(z, 950 / 432, .5, 1, edge - .3435 * this.h / this.w, .6974, .1209); const k = z.scale.x, x = z.position.x, y = z.position.y;
      z.position.y += .009 * k * b; z.scale.y = k * (1 + .018 * b); u.gain.value = .74; u.sun.value = .75; u.sat.value = .95; u.haze.value = mist; this.draw.world(GLOW, tv.set((x - .5353 * k) * .97, (y - .2337 * k) * .97, -97), 1.1, [.5, 1.3, .3], (.14 + .3 * b) * (1 - mist));
    }
    for (let i = 0; i < 9; i++) { const a = t * .22 + i * .8, bx = lerp(-.02, .3, (Math.sin(i * 3.7) + 1) / 2) * this.w + 6 * Math.cos(a), by = (.17 + .1 * Math.sin(i * 5.1)) * this.h + 2 * Math.sin(a * 1.7), f = .5 + .5 * Math.sin(t * (5 + i % 3) + i * 2); for (const z of [-1, 1]) this.draw.mix.push(bx, by, -98, bx + z * .62, by + .1 + .34 * f, -98, .1, .12, .14, .9 * (1 - land), .1, .04, BEAM, 1); }
    this.dots(t, .35 * (1 - land));
  }
  dots(t, k) { for (const [x, y, z, a] of this.motes) { const X = ((x + t * .008 * z + 3) % 2) - 1, Y = ((y + t * .005 * z + 3) % 2) - 1; this.draw.world(GLOW, tv.set(X * this.w * .55, Y * this.h * .55, -97), .16 * (1 + z), GOLD, (.2 + .2 * Math.sin(t * 1.4 + a)) * k); } }

  // high: 1 is above the weather with only sky behind; 0 has the horizon where the painting puts it.
  sky(t, high, sun) {
    const c = this.c, d = 900, h = 2 * d * Math.tan(c.fov * Math.PI / 360), w = h * c.aspect, a = 1.5, z = Math.max(w / a * 1.02, h * 1.06), m = this.plain, g = this.up, storm = this.K === REST; m.visible = true; g.visible = !storm; m.material.uniforms.t.value = storm ? A.storm : A.plain;
    c.updateMatrixWorld(); m.position.copy(c.position); m.quaternion.copy(c.quaternion); m.translateZ(-d); m.scale.setScalar(z); m.translateY(-h * (.02 + high * .78));
    g.position.copy(m.position); g.quaternion.copy(m.quaternion); g.scale.setScalar(z); g.translateY(z * .995); for (const q of [m, g]) { const u = q.material.uniforms; u.sun.value = sun; u.gain.value = .68; u.haze.value = .16 * high; }
    const T = U.time.value;
    if (!storm) this.clouds.forEach((q, i) => { // far banks, sinking past as you come down through them
      const e = q.userData, L = e.z * .7 + .5, x = ((e.x + T * .0035 * L + 5) % 2) - 1, big = 1 + e.z * 1.1, lay = (i % 5) / 4;
      q.visible = true; q.position.copy(c.position); q.quaternion.copy(c.quaternion); q.translateZ(-d); q.scale.setScalar(h * .19 * e.s * big); q.translateZ(20 + e.z * 60);
      q.position.addScaledVector(rx.set(1, 0, 0).applyQuaternion(c.quaternion), x * w * .66).addScaledVector(rx.set(0, 1, 0).applyQuaternion(c.quaternion), h * (-.52 + lay * .34 + (1 - high) * (1.15 + e.z * .5)));
      q.material.uniforms.op.value = .35 + .55 * high; q.material.uniforms.gain.value = 1.7; q.material.uniforms.haze.value = .42; q.material.uniforms.sun.value = 1;
    });
  }
  puff(x, y, z, vx, vy, vz, s, life, a) { if (this.puffs.length < 900) this.puffs.push({ x, y, z, vx, vy, vz, s, life: life * rnd(.7, 1.2), t: 0, a, r: rnd(0, 6), k: Math.random() }); }
  smoke(dt) {
    let n = 0; const D = this.draw, c = this.air, q = this.shot === 'wide' ? [.62, .46, .33] : [1.2, .96, .78];   // out there it's soil
    for (const p of this.puffs) { p.t += dt; if (p.t > p.life) continue; this.puffs[n++] = p; const f = Math.exp(-dt * .75); p.vx *= f; p.vy *= f; p.vz *= f; p.x += p.vx * dt; p.y += (p.vy - .25) * dt; p.z += p.vz * dt; const u = p.t / p.life, l = .5 + .32 * clamp(p.y / 30, 0, 1); D.worldSmoke(p, p.s * (.6 + 1.5 * Math.sqrt(u)), [c.r * l * q[0], c.g * l * q[1], c.b * l * q[2]], p.a * (1 - (this.pale || 0)) * (1 - u) ** 1.2 * Math.min(1, p.t * 3), p.r + u * .5, p.k); }
    this.puffs.length = n;
  }
  // What flies off: plates as big as houses, so they take their time.
  shards(dt) {
    let n = 0; const M = this.draw.mix, q = this.flash;
    for (const b of this.bits) { b.vy -= 4.9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; if (b.y < 0) continue; this.bits[n++] = b; const c = Math.cos(b.a) * b.s, s = Math.sin(b.a) * b.s; M.push(b.x - c, b.y - s, 5, b.x + c, b.y + s, 5, .2, .13, .09, 1, b.s * .9, b.s * .6, BEAM, 1); }
    this.bits.length = n; if (q && (q[2] -= dt) > 0) this.draw.world(GLOW, tv.set(q[0], q[1], 6), 9, HOT, q[2] * 7);
  }
  glint(t, sun, high) {
    const c = this.c, D = this.draw, h = c.position.z * .3, T = U.time.value;
    for (const [x, y, z, a] of this.motes) { const X = ((x + T * .006 * z + 3) % 2) - 1, Y = ((y + T * .004 * z + 3) % 2) - 1; tv.set(c.position.x + X * h * 1.9, c.position.y + Y * h * 1.1, c.position.z * (1 - z * .6)); D.world(GLOW, tv, h * .006 * (1 + z), GOLD, (.25 + .25 * Math.sin(T * 1.4 + a)) * sun); }
  }
  dispose() { READY = null; this.pages?.dispose(); this.pages = null; this.veil.remove(); this.v.hull && (this.v.hull.group.visible = true); this.v.cam.hold = null; if (this.front) this.v.post.front = this.front; this.S.traverse(o => o.geometry?.dispose()); }
}
const GAZE = [.632, .426, .165];   // the last eye in its picture: where, and how big

// How far each part of the painting stands out from the page: rounded limbs between two points of it, [u, v, u, v, how thick, how far out].
const LIMBS = [[.09, .26, .07, .66, 6, 8], [.13, .2, .25, .15, 6, 6], [.25, .16, .54, .38, 9, 7], [.64, .45, .9, .57, 9, 7], [.305, .33, .32, .42, 4, 3], [.32, .42, .19, .58, 4, 4], [.17, .62, .17, .86, 6, 5], [.395, .37, .415, .48, 4, 8], [.41, .48, .3, .62, 4.5, 9], [.275, .66, .29, .88, 6, 10],
  [.525, .465, .528, .465, 5, 11], [.64, .515, .643, .515, 4.5, 11], [.735, .55, .738, .55, 4.5, 11], [.825, .585, .828, .585, 4, 11], [.918, .63, .921, .63, 4, 10], [.47, .58, .47, .93, 5, 9], [.602, .64, .602, .93, 4, 9], [.695, .67, .695, .93, 4, 9], [.795, .7, .795, .93, 3.5, 9], [.893, .73, .893, .93, 3.5, 8]].map(([a, b, c, d, r, h]) => [a * W, b * H, (c - a) * W, (d - b) * H, r, h]);
function relief(u, v) {
  let z = 0; const x = u * W, y = v * H;
  for (const [a, b, c, d, r, h] of LIMBS) { const k = clamp(((x - a) * c + (y - b) * d) / (c * c + d * d), 0, 1); z += (h * Math.exp(-((x - a - c * k) ** 2 + (y - b - d * k) ** 2) / (r * r))) ** 4; }
  return z ** .25;
}
function spline(K, t) { // Catmull-Rom through the keys, eased only by where the keys are
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(K.length - 1, i + 2)], h = c[0] - b[0], k = clamp((t - b[0]) / h, 0, 1), k2 = k * k, k3 = k2 * k, out = [];
  for (let n = 1; n < b.length; n++) { const m0 = i ? (c[n] - a[n]) / (c[0] - a[0]) * h : 0, m1 = i < K.length - 2 ? (d[n] - b[n]) / (d[0] - b[0]) * h : 0; out.push((2 * k3 - 3 * k2 + 1) * b[n] + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * c[n] + (k3 - k2) * m1); }
  return out;
}
const tint = new THREE.Color(), tv = new THREE.Vector3(), rx = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), pd = new THREE.Vector3();
