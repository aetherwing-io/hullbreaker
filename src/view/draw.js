import { THREE, AIR_GLSL, airUniforms } from './shared.js';

// Immediate-mode light. Anything that glows, streaks or smokes is pushed here
// each frame in hull space (x, y, depth): shots, beams, sparks, tells, rings.
// Shapes: 0 streak, 1 glow, 2 ring, 3 star, 4 orb, 5 smoke, 6 hard dot, 7 beam, 8 dark disc,
// 10 to 14 the signs of the cells: nut, bolt, arrow, flame, and a plus for armor.
export const STREAK = 0, GLOW = 1, RING = 2, STAR = 3, ORB = 4, SMOKE = 5, DOT = 6, BEAM = 7, DISC = 8, SIGN = { R: 10, A: 11, S: 12, B: 13, heal: 14 };
const MAX = 6000;

// Something big stands between you and RIG's plane (a hand, mostly). What must be seen all the same comes nearer along
// your line of sight: same place in the picture, same size, only in front. Not right beside him: there the hand opens anyway.
// And never as far as the camera's near cut, worked out for each point: past it, it would be gone.
export const LIFT = { by: 0, near: 0, eye: new THREE.Vector3(), way: new THREE.Vector3(), him: new THREE.Vector3() };
export function forward(by, cam, him) { LIFT.by = by; if (!by) return; LIFT.near = cam.near + .6; LIFT.eye.copy(cam.position); cam.getWorldDirection(LIFT.way); LIFT.him.copy(him); }
export function lift(x, y, z, all = false) {
  if (!LIFT.by) return 1; const e = LIFT.eye, h = LIFT.him, w = LIFT.way, dx = x - e.x, dy = y - e.y, dz = z - e.z, by = Math.min(LIFT.by, dx * w.x + dy * w.y + dz * w.z - LIFT.near); if (by <= 0) return 1;
  const k = all ? 1 : Math.min(1, Math.max(0, (Math.hypot(x - h.x, y - h.y, z - h.z) - 1) / 1.2)); return k ? 1 - by * k / Math.hypot(dx, dy, dz) : 1;
}

class Batch {
  constructor(add) {
    this.light = add; const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.a = at('A', 3); this.b = at('B', 3); this.c = at('C', 4); this.s = at('S', 4);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.CustomBlending : THREE.NormalBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: airUniforms(),
      vertexShader: `attribute vec3 A, B; attribute vec4 C, S; varying vec2 v; varying vec4 c; varying vec2 k; varying vec3 vWorld;
        void main(){ v = position.xy; c = C; k = S.zw; vec4 a = viewMatrix * vec4(A, 1.), b = viewMatrix * vec4(B, 1.); vec3 p; float sh = S.z;
          if (sh < .5 || (sh > 6.5 && sh < 7.5)) { vec2 d = b.xy - a.xy; float l = length(d); d = l < 1e-4 ? vec2(1., 0.) : d / l; vec2 n = vec2(-d.y, d.x); float e = position.x * .5 + .5; float w = mix(S.x, S.y, e);
            p = mix(a.xyz, b.xyz, e) + vec3(n * position.y * w + d * position.x * (sh > 6.5 ? 0. : w), 0.); }
          else { float t = S.y, cs = cos(t), sn = sin(t); vec2 q = mat2(cs, sn, -sn, cs) * position.xy; p = a.xyz + vec3(q * S.x, 0.); }
          vWorld = A; gl_Position = projectionMatrix * vec4(p, 1.); }`,
      fragmentShader: AIR_GLSL + `varying vec2 v; varying vec4 c; varying vec2 k;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
        void main(){ float s = k.x, r = length(v), a = 0.; vec3 col = c.rgb;
          if (s < .5) { float x = abs(v.y); a = pow(max(0., 1. - x), 2.4) * smoothstep(-1., .2, v.x) * (1. - smoothstep(.86, 1., v.x)); col = mix(col, vec3(1.) * max(col.r, max(col.g, col.b)), pow(max(0., 1. - x * 2.2), 2.) * .85 * (1. - k.y)); }
          else if (s < 1.5) { a = pow(max(0., 1. - r), 2.6); }
          else if (s < 2.5) { float w = .06 + .24 * (1. - k.y); a = (1. - smoothstep(0., w, abs(r - .84))) * c.a; }
          else if (s < 3.5) { float n = abs(v.x * v.y) * 26. + r * 1.4; a = pow(max(0., 1. - r), 1.3) * (1. / (1. + n * n * .8)) * 1.8 + pow(max(0., 1. - r * 1.6), 3.); col = mix(col, vec3(max(col.r, max(col.g, col.b))), pow(max(0., 1. - r * 2.4), 1.5)); }
          else if (s < 4.5) { float core = 1. - smoothstep(.3, .5, r), rim = 1. - smoothstep(0., .16, abs(r - .5)); a = core * .9 + rim * 1.5 + pow(max(0., 1. - r), 3.) * .7; col = mix(col, vec3(max(col.r, max(col.g, col.b))) * 1.1, core * .8); }
          else if (s < 5.5) { float n = ns(v * 2.2 + k.y * 17.) * .6 + ns(v * 5. - k.y * 9.) * .4; a = 1. - smoothstep(.25, 1., r + (n - .5) * .9); col *= .55 + n * .7; }
          else if (s < 6.5) { a = 1. - smoothstep(.7, 1., r); }
          else if (s > 7.5 && s < 8.5) { a = 1. - smoothstep(.95, 1., r); }
          else if (s > 9.5) { float d;
            if (s < 10.5) { vec2 q = abs(v); d = max(max(q.x * .866 + q.y * .5, q.y) - .86, .34 - r); }
            else if (s < 11.5) { float up = step(0., v.y), x = v.x - (v.y * .34 + (up > .5 ? -.2 : .2)); d = abs(x) - .46 * (1. - abs(v.y) * .96); }
            else if (s < 12.5) { d = max(max(-v.x - .62, abs(v.y) * .8 + v.x * .62 - .5), -(max(-v.x - .62, abs(v.y) * 1.6 + v.x * .9 + .5))); }
            else if (s < 13.5) { float w = v.y > -.3 ? .56 * pow(max(0., 1. - (v.y + .3) / 1.24), .62) : sqrt(max(0., .3136 - (v.y + .3) * (v.y + .3))); d = max(abs(v.x - .1 * v.y) - w, .15 - length((v + vec2(0., .42)) * vec2(1.25, 1.))); }
            else { vec2 q = abs(v); d = min(max(q.x - .28, q.y - .84), max(q.x - .84, q.y - .28)); }
            a = 1. - smoothstep(-.05, .05, d); }
          else { float x = abs(v.y); a = pow(max(0., 1. - x), 1.8); col = mix(col, vec3(max(col.r, max(col.g, col.b))) * 1.2, (1. - smoothstep(.12, .5, x)) * (1. - k.y)); }
          ${add ? 'gl_FragColor = vec4(col * a * c.a, 0.);' : 'float al = a * c.a; if (al < .004) discard; gl_FragColor = vec4(air(col, vWorld, length(vWorld - cameraPosition)), al);'} }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 20 : 15; this.n = 0;
  }
  push(ax, ay, az, bx, by, bz, r, g, b, a, w0, w1, shape, k) {
    if (this.n >= MAX) return; const i = this.n++, i3 = i * 3, i4 = i * 4;
    if (LIFT.by && (this.light || !LIFT.light)) {
      const e = LIFT.eye, long = shape === STREAK || shape === BEAM, far = long && Math.hypot(bx - ax, by - ay, bz - az) > 2.5, m = lift(ax, ay, az, far), q = long ? lift(bx, by, bz, far) : m;
      ax = e.x + (ax - e.x) * m; ay = e.y + (ay - e.y) * m; az = e.z + (az - e.z) * m; bx = e.x + (bx - e.x) * q; by = e.y + (by - e.y) * q; bz = e.z + (bz - e.z) * q; w0 *= m; if (long) w1 *= q;
    }
    const A = this.a.array, B = this.b.array, C = this.c.array, S = this.s.array;
    A[i3] = ax; A[i3 + 1] = ay; A[i3 + 2] = az; B[i3] = bx; B[i3 + 1] = by; B[i3 + 2] = bz; C[i4] = r; C[i4 + 1] = g; C[i4 + 2] = b; C[i4 + 3] = a; S[i4] = w0; S[i4 + 1] = w1; S[i4 + 2] = shape; S[i4 + 3] = k;
  }
  flush() {
    this.geo.instanceCount = this.n;
    for (const q of [this.a, this.b, this.c, this.s]) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * q.itemSize); q.needsUpdate = true; }
    this.mesh.visible = this.n > 0; this.n = 0;
  }
}
const p0 = {}, p1 = {};
export class Draw {
  constructor(scene) { this.add = new Batch(true); this.mix = new Batch(false); scene.add(this.add.mesh, this.mix.mesh); this.path = null; }
  // rgb may exceed 1; that's what blooms.
  streak(x0, y0, x1, y1, w0, w1, c, a = 1, d = 0, pure = 0) { const p = this.path.at(x0, y0, d, p0), q = this.path.at(x1, y1, d, p1); this.add.push(p.x, p.y, p.z, q.x, q.y, q.z, c[0], c[1], c[2], a, w0, w1, STREAK, pure); }
  // pure: 0 burns white at the core, 1 keeps its colour all the way through.
  beam(x0, y0, x1, y1, w, c, a = 1, d = 0, pure = 0) { const p = this.path.at(x0, y0, d, p0), q = this.path.at(x1, y1, d, p1); this.add.push(p.x, p.y, p.z, q.x, q.y, q.z, c[0], c[1], c[2], a, w, w, BEAM, pure); }
  sprite(shape, x, y, size, c, a = 1, d = 0, rot = 0, k = 0) { const p = this.path.at(x, y, d, p0); (shape === SMOKE || shape === DISC ? this.mix : this.add).push(p.x, p.y, p.z, p.x, p.y, p.z, c[0], c[1], c[2], a, size, rot, shape, k); }
  glow(x, y, size, c, a = 1, d = 0) { this.sprite(GLOW, x, y, size, c, a, d); }
  // Same, but from world positions.
  world(shape, p, size, c, a = 1, rot = 0, k = 0) { (shape === SMOKE ? this.mix : this.add).push(p.x, p.y, p.z, p.x, p.y, p.z, c[0], c[1], c[2], a, size, rot, shape, k); }
  worldStreak(p, q, w0, w1, c, a = 1, shape = STREAK) { this.add.push(p.x, p.y, p.z, q.x, q.y, q.z, c[0], c[1], c[2], a, w0, w1, shape, 0); }
  worldSmoke(p, size, c, a, rot, k) { this.mix.push(p.x, p.y, p.z, p.x, p.y, p.z, c[0], c[1], c[2], a, size, rot, SMOKE, k); }
  flush() { this.mix.flush(); this.add.flush(); }
}
