import { THREE } from './shared.js';
import { GLOW, RING, STAR, DOT } from './draw.js';
import { SIZE } from './materials.js';

export const HUE = { R: [2.6, 1.25, .42], A: [.5, 2, 2.7], S: [1.7, .6, 2.8], B: [3, 1.05, .16], foe: [1.1, 2.4, .25], white: [2.4, 2.3, 2.1], blood: [2.6, .5, .1], pink: [2.8, .4, 1.7] };
const R = (a, b) => a + (b - a) * Math.random();

// Particles, debris, flashes. Lives in world space, so it stays put when the
// camera swings. Purely decorative: nothing here is read by the game.
export class Fx {
  constructor(scene, draw, mats) {
    this.draw = draw; this.scene = scene; this.p = []; this.rings = []; this.ghosts = []; this.lights = [];
    for (let i = 0; i < 6; i++) { const l = new THREE.PointLight('#fff', 0, 16, 1.6); l.t = 0; scene.add(l); this.lights.push(l); }
    const g = new THREE.BoxGeometry(1, .7, .25), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    this.chunk = new THREE.InstancedMesh(g, mats.get('plate'), 160); this.chunk.castShadow = true; this.chunk.frustumCulled = false; scene.add(this.chunk);
    this.bits = []; this.m = new THREE.Matrix4(); this.path = null;
  }
  clear() { this.p.length = this.rings.length = this.ghosts.length = this.bits.length = 0; this.lights.forEach(l => { l.intensity = 0; l.t = 0; }); }
  at(x, y, d = 0) { return this.path.at(x, y, d, new THREE.Vector3()); }
  // Hull-space direction to world.
  dir(x, vx, vy, vd = 0) { const q = this.path.span(x); return new THREE.Vector3(vx * q.c + vd * q.s, vy, -vx * q.s + vd * q.c); }
  spark(pos, vel, c, life = .35, w = .05, g = 26, drag = 1.5) { if (this.p.length < 2600) this.p.push({ k: 0, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, c, t: 0, life: life * R(.6, 1.2), w, g, drag }); }
  puff(pos, vel, c, life = .8, w = .6, grow = 1.6, a = .5) { if (this.p.length < 2600) this.p.push({ k: 1, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, c, t: 0, life: life * R(.7, 1.25), w: w * R(.7, 1.2), grow, a, rot: R(0, 6), seed: Math.random(), g: -1.5, drag: 2.4 }); }
  ember(pos, vel, c, life = .9, w = .1) { this.p.push({ k: 2, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, c, t: 0, life: life * R(.6, 1.3), w, g: -2, drag: 1.2 }); }
  ring(pos, r0, r1, c, life = .35, a = 1) { this.rings.push({ p: pos, r0, r1, c, t: 0, life, a }); }
  flash(pos, size, c, life = .07, star = true) { this.rings.push({ p: pos, r0: size, r1: size * .6, c, t: 0, life, a: 1, k: star ? STAR : GLOW, rot: R(0, 3) }); }
  light(pos, c, power, range = 14, life = .12) {
    let l = this.lights[0]; for (const q of this.lights) if (q.intensity * q.t < l.intensity * l.t || q.t <= 0) { l = q; if (q.t <= 0) break; }
    const m = Math.max(...c); l.color.setRGB(c[0] / m, c[1] / m, c[2] / m); l.position.copy(pos); l.peak = power; l.distance = range; l.t = l.life = life; l.intensity = power; l.own = null; return l;
  }
  // The light of a gun that fires fast. Its first shot flashes. While more follow it stays on, level, and goes out after the last:
  // going out each time, it made whatever pale thing he stood in front of flicker ten times a second (tools/strobe.mjs).
  glow(who, pos, c, power, range, now) {
    const gap = now - who.at, on = gap > 0 && gap < .34; who.at = now; if (!on || who.l?.own !== who) { who.l = this.light(pos, c, power, range, .24); who.l.own = who; }
    if (on) { const l = who.l, m = Math.max(...c); l.color.setRGB(c[0] / m, c[1] / m, c[2] / m); l.position.copy(pos); l.peak = l.intensity = power * .45; l.life = .16; l.t = .16 + gap * 1.5; }
  }
  burst(x, y, n, c, speed, o = {}) { const p = this.at(x, y, o.d ?? .3); for (let i = 0; i < n; i++) { const a = o.a !== undefined ? o.a + R(-1, 1) * (o.arc ?? .6) : R(0, 6.283), s = speed * R(.25, 1); this.spark(p, this.dir(x, Math.cos(a) * s, Math.sin(a) * s, R(-.4, .7) * s), c, o.life ?? .35, o.w ?? .05, o.g ?? 26); } }
  smoke(x, y, n, c, speed, o = {}) { for (let i = 0; i < n; i++) { const a = R(0, 6.283), s = speed * R(.2, 1), r = o.r || 0; this.puff(this.at(x + Math.cos(a) * r * Math.random(), y + Math.sin(a) * r * Math.random(), o.d ?? R(-.8, .8)), this.dir(x, Math.cos(a) * s + (o.vx || 0), Math.sin(a) * s + (o.vy || 0), R(-1, 1) * s * .6), c, o.life ?? .9, o.w ?? .7, o.grow ?? 1.8, o.op ?? .5); } }
  chunks(x, y, n, speed, size = .3) { for (let i = 0; i < n; i++) { const a = R(0, 6.283), s = speed * R(.3, 1), p = this.at(x, y, R(-.3, .6)), v = this.dir(x, Math.cos(a) * s, Math.abs(Math.sin(a)) * s + 3, R(-.3, 1) * s); this.bits.push({ p, v, r: new THREE.Euler(R(0, 6), R(0, 6), R(0, 6)), w: [R(-12, 12), R(-12, 12)], s: size * R(.4, 1.2), t: 0, life: R(.9, 1.7) }); } if (this.bits.length > 160) this.bits.splice(0, this.bits.length - 160); }
  // One of them, falling straight down onto a floor. floor(): how high that is by now.
  crumb(x, y, floor, s, d = .3) { const v0 = R(4, 7), t = (Math.sqrt(v0 * v0 + 60 * Math.max(0, y - floor())) - v0) / 30; this.bits.push({ p: this.at(x, y, d), v: this.dir(x, 0, -v0), r: new THREE.Euler(R(0, 6), R(0, 6), R(0, 6)), w: [R(-12, 12), R(-12, 12)], s, t: 0, life: t + .3, floor }); }
  boom(x, y, r, c, o = {}) {
    const p = this.at(x, y, .4), big = r > 4;
    this.flash(p, r * 1.35, c, .08); this.rings.push({ p, r0: r * .6, r1: r * .85, c, t: 0, life: .13, a: .5, k: GLOW });
    this.ring(p, r * .2, r * 1.25, c, .3 + r * .02); this.light(p, c, 34 + r * 20, 9 + r * 2.6, .2 + r * .02);
    this.burst(x, y, Math.round(10 + r * 7), c, 9 + r * 3.4, { life: .45, w: .055 });
    for (let i = 0; i < 5 + r * 3; i++) this.ember(this.at(x + R(-r, r) * .4, y + R(-r, r) * .4, R(-.5, .8)), this.dir(x, R(-4, 4), R(0, 7), R(-2, 2)), c, 1, .07);
    this.smoke(x, y, Math.round(4 + r * 2.4), [.13, .12, .12], 2 + r, { w: .5 + r * .22, r: r * .4, life: 1, op: .6 });
    if (o.chunks !== 0) this.chunks(x, y, Math.min(26, o.chunks ?? Math.round(r * 2.4)), 6 + r * 2, .16 + r * .03);
  }
  // A shot that left the surface at an outside corner keeps going, straight.
  stray(s, x) { const q = this.path.span(s.vx > 0 ? s.px : s.px), p = this.path.at(s.px, s.py, 0, new THREE.Vector3()), e = s.vx > 0 ? -.001 : .001; const h = this.path.span(s.px + e); this.ghosts.push({ p, v: new THREE.Vector3(s.vx * h.c, s.vy, -s.vx * h.s), t: 0, c: HUE[s.els[0]] || HUE.R }); }

  update(dt) {
    const D = this.draw, v = tv, q = tq;
    let n = 0;
    for (const p of this.p) {
      p.t += dt; if (p.t > p.life) continue; this.p[n++] = p;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.t / p.life;
      if (p.k === 0) { const s = .028; v.set(p.x, p.y, p.z); q.set(p.x - p.vx * s, p.y - p.vy * s, p.z - p.vz * s); D.worldStreak(q, v, p.w * .3, p.w * (1 - u * .6), p.c, 1 - u * u); }
      else if (p.k === 1) D.worldSmoke(p, p.w * (1 + p.grow * Math.sqrt(u)), p.c, p.a * (1 - u) ** 1.3 * Math.min(1, p.t * 14), p.rot + u * .8, p.seed);
      else D.world(GLOW, p, p.w * (1 - u * .5) * 2.2, p.c, (1 - u) * (.6 + .4 * Math.sin(p.t * 40 + p.x * 9)));
    }
    this.p.length = n;
    this.rings = this.rings.filter(r => { r.t += dt; const u = r.t / r.life; if (u >= 1) return false; const e = 1 - (1 - u) ** 2.4; D.world(r.k ?? RING, r.p, r.r0 + (r.r1 - r.r0) * e, r.c, r.a * (1 - u), r.rot || 0, u); return true; });
    this.ghosts = this.ghosts.filter(g => { g.t += dt; if (g.t > .5) return false; g.p.addScaledVector(g.v, dt); q.copy(g.p).addScaledVector(g.v, -.03); D.worldStreak(q, g.p, .04, .12, g.c, 1 - g.t * 2); return true; });
    for (const l of this.lights) if (l.t > 0) { l.t -= dt; l.intensity = l.peak * Math.min(1, Math.max(0, l.t / l.life)) ** 1.5; }
    let c = 0;
    this.bits = this.bits.filter(b => { b.t += dt; if (b.t > b.life || b.floor && b.p.y < b.floor()) return false; b.v.y -= 30 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w[0] * dt; b.r.z += b.w[1] * dt; const s = b.s * Math.min(1, (b.life - b.t) * 5); this.m.makeRotationFromEuler(b.r).scale(tv.set(s, s, s)).setPosition(b.p); this.chunk.setMatrixAt(c++, this.m); return true; });
    this.chunk.count = c; this.chunk.instanceMatrix.needsUpdate = true;
  }
}
const tv = new THREE.Vector3(), tq = new THREE.Vector3();
