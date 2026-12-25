import { THREE, AIR_GLSL, airUniforms } from './shared.js';
import { lerp, clamp, smooth, damp } from '../core/math.js';
import { GROUND, ARM, STRUT, TALL, EYES, NECK, ROW, BEHIND } from '../sim/shape.js';
export { GROUND };

// The titan from far away: a painting cut into the pieces that move (studio/title/pack.py, after
// the body in studio/beast). A rising spine that bends over, a skull hanging from it, two folded
// arms, and pillars for legs that step one after the other, each up, forward and down, the way a
// crab does. The title shows all of it, ITCH only legs, out in the rain.
// Lengths are pixels of the painting. The front gear is the origin, y is up.
const W = 1264, H = 1200;
// A piece: where on the sheet, its size, and where its joint is, in from its left and top. bend: into how many strips.
export const PIECE = {
  trunk: { at: [4, 4, 1257, 653], w: 1479, h: 768, x: 711, y: 485, bend: 32 },
  near: { at: [4, 664, 287, 530], w: 338, h: 624, x: 84, y: 44, rows: 10 },
  far: { at: [304, 664, 299, 530], w: 352, h: 623, x: 88, y: 38, rows: 10 },
  pillar: { at: [616, 664, 638, 258], w: 460, h: 1140, x: 237, y: 25, turned: true },
  gear: { at: [616, 930, 266, 268], w: 429, h: 432, x: 144, y: 144 },
};
const SWING = .34;   // the part of a stride a foot is off the ground

export function quad(q) {
  const g = new THREE.PlaneGeometry(1, 1, q.bend || 1, q.rows || 1), p = g.attributes.position, uv = g.attributes.uv, [x, y, w, h] = q.at;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) + .5, b = .5 - p.getY(i);   // from the left, from the top
    p.setXY(i, a * q.w - q.x, q.y - b * q.h);
    q.turned ? uv.setXY(i, (x + b * w) / W, 1 - (y + (1 - a) * h) / H) : uv.setXY(i, (x + a * w) / W, 1 - (y + b * h) / H);
  }
  return g;
}
// What turns within a piece, by u (radians): the neck and what hangs from it; the hand at its wrist.
const BEND = { trunk: `float k = smoothstep(${NECK[0] - 70}., ${NECK[0] + 90}., p.x); vec2 o = vec2(${NECK[0]}., ${NECK[1]}.);`, near: 'float k = smoothstep(-215., -330., p.y); vec2 o = vec2(150., -262.);', far: 'float k = smoothstep(-205., -320., p.y); vec2 o = vec2(160., -250.);' };

export class Strider {
  // body: all of it, or legs alone: [{ x, y, g, w, ground, late, haze }]. haze: how much air lies before it. size: metres to a pixel.
  // u.mist: the height where a foot is gone in the mist, and how much further up it's clear. u.sky: where it goes up into the cloud, and how gently.
  constructor(sheet, { legs, haze = .3, size = .2, order = -4.5, tint = [.6, .68, .74] } = {}) {
    const g = this.g = new THREE.Group(), body = !legs; g.scale.setScalar(size); this.sag = this.sagV = 0; this.hip = { x: 0, y: 0 }; this.landed = []; this.t = 0;
    this.u = { t: { value: sheet }, mist: { value: new THREE.Vector2(-1e5, 1) }, sky: { value: new THREE.Vector2(1e5, 1) }, lamps: { value: 1 }, tint: { value: new THREE.Vector3(...tint) }, eyes: { value: new THREE.Vector3(1, 1, 1) }, look: { value: new THREE.Vector2() } }; this.gaze = this.seen = 0; let n = 0;
    const add = (k, thick = 0) => {
      const bend = { value: 0 }, m = new THREE.Mesh(quad(PIECE[k]), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { ...this.u, haze: { value: haze + thick }, bend, ...airUniforms() },
        vertexShader: `varying vec2 v, at; varying vec3 vWorld; uniform float bend; void main(){ v = uv; vec3 p = position; at = p.xy;
          ${BEND[k] ? `{ ${BEND[k]} float c = cos(bend * k), s = sin(bend * k); vec2 q = p.xy - o; p.xy = o + vec2(q.x * c - q.y * s, q.x * s + q.y * c); }` : ''}
          vec4 w = modelMatrix * vec4(p, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: AIR_GLSL + `varying vec2 v, at; uniform sampler2D t; uniform float haze, lamps; uniform vec2 mist, sky; uniform vec3 tint, eyes; uniform vec2 look;
          void main(){ vec4 c = texture2D(t, v); if (c.a < .01) discard;
            // What burns and what's lit shows through the haze. Of legs alone, in ITCH, only the windows in their tower: a sunlit ivory plate that shines looks near, and like an edge to stand on.
            ${k === 'trunk' ? EYES.map(([x, y], i) => `{ vec2 q = at - vec2(${x}., ${y}.); float e = smoothstep(23., 20., length(q)), hot = smoothstep(12., 5., length(q - look)); c.rgb = mix(c.rgb, (vec3(.34, .12, .012) + vec3(1., .78, .36) * hot) * (.05 + .95 * eyes[${i}]), e); }`).join(' ') : ''}
            float lamp = smoothstep(.28, .6, c.r - c.b * .8) * smoothstep(.4, .85, c.r)${body ? '' : k === 'pillar' ? ' * step(at.x, -40.) * smoothstep(.6, .78, c.g / c.r)' : ' * 0.'}, low = smoothstep(mist.x + mist.y, mist.x, vWorld.y), k = clamp(haze + low, 0., 1.);
            vec3 air = mix(uFogNear * .8, uFogFar, .62), q = mix(c.rgb * tint, air, k) + c.rgb * lamp * lamps * (1. - k * .7) + uFlash * vec3(.02, .035, .045);
            gl_FragColor = vec4(q, c.a * (1. - smoothstep(.35, 1., low)) * (1. - smoothstep(sky.x, sky.x + sky.y, vWorld.y))); }`,
      })); m.renderOrder = order + n++ * .01; m.frustumCulled = false; m.bend = bend; g.add(m); return m;
    };
    const leg = q => { const L = { ...q, pillar: add('pillar', q.haze), gear: add('gear', q.haze), s: Math.hypot(...STRUT) * q.g, h: q.y + STRUT[1] * q.g - q.ground, u: null }; L.rest = q.x + STRUT[0] * q.g; L.tall = L.h / TALL; return L; };
    this.legs = (body ? BEHIND : []).map(leg); if (body) { this.arms = { far: add('far', .1), near: add('near') }; this.trunk = add('trunk'); }
    this.legs.push(...(legs || [...ROW].reverse()).map(leg));
  }
  // Two links from the gear to the foot: the strut turns with its gear, the pillar stands on the foot.
  stand(L, fx, fy) {
    const gx = L.x + this.hip.x, gy = L.y + this.hip.y, dx = fx - gx, dy = fy - gy, d = clamp(Math.hypot(dx, dy), Math.abs(L.h - L.s) + 1, L.h + L.s - .5), a = Math.atan2(dy, dx) + Math.acos(clamp((L.s * L.s + d * d - L.h * L.h) / (2 * L.s * d), -1, 1));
    const jx = gx + Math.cos(a) * L.s, jy = gy + Math.sin(a) * L.s, P = L.pillar, G = L.gear;
    G.position.set(gx, gy, 0); G.rotation.z = a - Math.atan2(STRUT[1], STRUT[0]); G.scale.set(L.g, L.g, 1);
    P.position.set(jx, jy, 0); P.rotation.z = Math.atan2(fy - jy, fx - jx) + Math.PI / 2; P.scale.set(L.w, L.tall, 1);
  }
  // gaze, 0 to 1: how much it is looking at whoever stands on the ledge down there. It takes its time.
  // b is run.titan: its clock says when the front foot comes down, the others follow from it. We ride along, so a foot
  // that stands drifts back, until it's picked up, carried forward, and dropped. this.landed: who came down in this frame.
  step(b, dt) {
    const h = Math.min(dt, 1 / 20), all = b.walk ? b.t / b.gait : 0; this.t += dt; this.landed.length = 0;
    for (const L of this.legs) { const u = (all + L.late) % 1; if (b.walk && L.u !== null && u < L.u - .5) { this.landed.push(L); this.sagV -= 120 * L.w * (L.behind ? .3 : 1); } L.u = u; }
    // A mountain settles: the blow goes up the leg, the back gives, and it takes a while to be still.
    this.sagV += (-this.sag * 15 - this.sagV * 2.6) * h; this.sag += this.sagV * h;
    this.hip.x = 5 * Math.sin(this.t * .55); this.hip.y = this.sag + 4 * Math.sin(this.t * .8);
    for (const L of this.legs) {
      const w = b.walk ? clamp((L.u - 1 + SWING) / SWING, 0, 1) : 0, s = L.tall / .385, far = b.walk ? w > 0 ? lerp(-1, 1, smooth(.08, .8, w)) : lerp(1, -1, L.u / (1 - SWING)) : 0;
      this.stand(L, L.rest + far * 44 * s, L.ground + 74 * s * smooth(0, .42, w) * (1 - clamp((w - .72) / .28, 0, 1) ** 2.4));
    }
    this.u.lamps.value = .95 + .2 * Math.sin(this.t * 1.1);   // its breath, in what burns between the ribs
    if (!this.trunk) return;
    this.seen = damp(this.seen, this.gaze, 1.15, h); this.u.look.value.set(lerp(6, -8, this.seen), lerp(-1, -7, this.seen));   // the eyes go first, the skull follows
    // It sways like a crane: the back a little, the neck more and later, the arms last of all.
    const t = this.t, T = this.trunk, A = this.arms, tilt = .008 * Math.sin(t * .55 - .6) + this.sag * .0004; T.position.set(this.hip.x, this.hip.y, 0); T.rotation.z = tilt; T.bend.value = .05 * Math.sin(t * .42 - 1.4) * (1 - .8 * this.seen) - .115 * this.seen - this.sag * .0022;
    for (const k in A) { const [x, y] = ARM[k], late = k === 'far' ? 1.1 : 0; A[k].position.set(this.hip.x + x - y * tilt, this.hip.y + y + x * tilt, 0); A[k].rotation.z = .045 * Math.sin(t * .5 - 2 - late) - this.sag * .0012; A[k].bend.value = .11 * Math.sin(t * .5 - 2.9 - late) - this.sag * .003; }
    for (let i = 0; i < 3; i++) { const c = (t + 7.4 - i * .11) % 10.5; this.u.eyes.value.setComponent(i, 1 - Math.sin(Math.PI * clamp(c / .42, 0, 1)) ** .7); }   // it blinks from the top down
  }
  // Where eye i is now, in the painting.
  eye(i) {
    const T = this.trunk, a = T.bend.value, dx = EYES[i][0] - NECK[0], dy = EYES[i][1] - NECK[1], x = NECK[0] + dx * Math.cos(a) - dy * Math.sin(a), y = NECK[1] + dx * Math.sin(a) + dy * Math.cos(a), r = T.rotation.z;
    return [T.position.x + x * Math.cos(r) - y * Math.sin(r), T.position.y + x * Math.sin(r) + y * Math.cos(r)];
  }
  // The place of a point of the painting, in the world.
  at(x, y, out) { return this.g.localToWorld(out.set(x, y, 0)); }
  dispose() { this.g.removeFromParent(); for (const m of [...this.g.children]) { m.geometry.dispose(); m.material.dispose(); } }
}
