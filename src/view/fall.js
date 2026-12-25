import { THREE, U } from './shared.js';
import { PIECE, quad } from './strider.js';
import { STRUT, TALL, EYES, NECK, ARM, GROUND } from '../sim/shape.js';
import { LEGS, SPIRES, pose } from '../sim/fall.js';
import { clamp, smooth } from '../core/math.js';

// The titan coming down, seen from far away. The same pieces as when he walks (strider.js), but
// where each of them is comes from sim/fall.js, so any second can be shown at once.
const ROOT = [40, 60], WIDE = 14;
const JOINTS = `
  vec2 turn(vec2 p, vec2 o, float a){ float c = cos(a), s = sin(a); vec2 q = p - o; return o + vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
  // The neck first, then the spine with the neck on it.
  vec2 body(vec2 p){ p = turn(p, vec2(${NECK[0]}., ${NECK[1]}.), neck * smoothstep(${NECK[0] - 90}., ${NECK[0] + 100}., p.x)); return turn(p, vec2(${ROOT[0]}., ${ROOT[1]}.), spine * smoothstep(-60., 200., p.x)); }`;
const WRIST = { near: ['smoothstep(-215., -330., p.y)', 'vec2(150., -262.)'], far: ['smoothstep(-205., -320., p.y)', 'vec2(160., -250.)'] };

export class Falling {
  // scale: units of the world to a pixel of the painting. He looks to the left, so the group is turned round.
  // broken: his skull after SHOCK, exactly over the whole one (studio/beast/skull.py).
  constructor(sheet, broken, scale, air) {
    const g = this.g = new THREE.Group(); g.scale.set(-scale, scale, 1); this.scale = scale; this.p = []; let n = 0;
    this.u = { t: { value: sheet }, broken: { value: broken }, hurt: { value: 0 }, air: { value: air }, sun: { value: .6 }, gain: { value: .66 }, haze: { value: .03 }, mist: { value: .04 }, mistY: { value: 4 }, eyes: { value: new THREE.Vector3(1, 1, 1) }, fire: { value: 0 }, lamps: { value: 1 }, gone: { value: SPIRES.map(() => 0) }, neck: { value: 0 }, spine: { value: 0 } };
    const add = (k, thick = 0, part) => {
      const bend = { value: 0 }, wrist = WRIST[k], m = new THREE.Mesh(quad(part || PIECE[k]), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { ...this.u, thick: { value: thick }, bend },
        vertexShader: `varying vec2 v, at; varying vec3 w; uniform float neck, spine, bend; ${JOINTS}
          void main(){ v = uv; vec3 p = position; at = p.xy; ${k === 'trunk' ? 'p.xy = body(p.xy);' : wrist ? `p.xy = turn(p.xy, ${wrist[1]}, bend * ${wrist[0]});` : ''}
            vec4 q = modelMatrix * vec4(p, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`,
        fragmentShader: `varying vec2 v, at; varying vec3 w; uniform sampler2D t, broken; uniform vec3 air, eyes; uniform float hurt, sun, gain, haze, thick, mist, mistY, fire, lamps, gone[${SPIRES.length}];
          void main(){ vec4 c = texture2D(t, v); ${k === 'trunk' ? '{ vec2 h = vec2((v.x * 2528. - 1858.) / 664., 1. - ((1. - v.y) * 2400. - 8.) / 1306.); vec4 b = texture2D(broken, h); if (hurt > .5 && h.x > 0. && h.x < 1. && h.y > 0. && h.y < 1.) c = b; }' : ''} if (c.a < .02) discard; vec3 q = c.rgb;
            ${k === 'trunk' ? SPIRES.map(([x, a, b], i) => `if (gone[${i}] > .5 && abs(at.x - (${x}.)) < ${WIDE}. && at.y > ${a}. && at.y < ${b + 6}.) discard;`).join(' ') : ''}
            float warm = smoothstep(.2, .6, q.r - q.b), lit = warm * smoothstep(.45, .85, q.r);
            ${k === 'trunk' ? `// The lungs. Without their fire they're slag.
            { vec2 a = vec2(-20., 95.), d = vec2(440., 215.), e = at - a; float in_ = smoothstep(105., 60., length(e - d * clamp(dot(e, d) / dot(d, d), 0., 1.))) * warm; q = mix(q, mix(q * vec3(.16, .13, .15), q * vec3(1.9, 1.25, .8), fire), in_); lit *= 1. - in_; }
            ${EYES.map(([x, y], i) => `{ float r = length(at - vec2(${x}., ${y}.)), e = smoothstep(25., 21., r); q = mix(q, mix(vec3(.05, .05, .055) + .1 * q, vec3(1.5, .95, .42) * (1. - r / 60.), eyes[${i}]), e * max(1. - hurt, step(.01, eyes[${i}]))); }`).join(' ')}` : ''}
            q = mix(q, q * vec3(.3, .32, .4), lit * (1. - lamps));
            float l = dot(q, vec3(.3, .59, .11)); q = mix(vec3(l), q, .86) * gain * mix(vec3(.66, .77, .88), vec3(1.07, 1., .93), sun);
            // What stands behind lies in his own shadow: darker and bluer, not paler. And what's near the ground is heavy, not misty.
            q = mix(q, q * vec3(.36, .44, .52) + vec3(.007, .011, .014), clamp(thick * 4., 0., 1.)) * mix(.62, 1., smoothstep(-5., 7., w.y)); float f = clamp(haze + mist * smoothstep(mistY, 0., w.y), 0., 1.); gl_FragColor = vec4(mix(q, air * .8, f), c.a); }`,
      })); m.renderOrder = 4 + n++ * .01; m.frustumCulled = false; m.bend = bend; g.add(m); return m;
    };
    const leg = (L, i) => ({ L, i, pillar: add('pillar', L.near ? 0 : .15), gear: add('gear', L.near ? 0 : .15), s: Math.hypot(...STRUT) * L.g });
    const order = [...LEGS.map((L, i) => i)].filter(i => !LEGS[i].near); this.legs = []; for (const i of order) this.legs[i] = leg(LEGS[i], i);
    this.far = add('far', .16); this.near = add('near'); this.trunk = add('trunk');
    for (const i of [4, 3, 2, 1, 0]) this.legs[i] = leg(LEGS[i], i);
    // A spire that has snapped off is a piece of the trunk's picture by itself, turning about its foot.
    const T = PIECE.trunk, kx = T.at[2] / T.w, ky = T.at[3] / T.h;
    this.spires = SPIRES.map(([x, a, b]) => { const h = b + 6 - a; return add('spire', 0, { at: [T.at[0] + (x - WIDE + T.x) * kx, T.at[1] + (T.y - b - 6) * ky, 2 * WIDE * kx, h * ky], w: 2 * WIDE, h, x: WIDE, y: h }); });
  }
  // A point of the shell, and one of the spine, as they are now, in the painting's own measure.
  shell(x, y) { const [X, Y, a] = this.p, c = Math.cos(a), s = Math.sin(a); return [X + x * c - y * s, Y + x * s + y * c]; }
  arch(x, y) { const a = this.p[3], c = Math.cos(a), s = Math.sin(a), u = x - ROOT[0], v = y - ROOT[1]; return this.shell(ROOT[0] + u * c - v * s, ROOT[1] + u * s + v * c); }
  eye(i) { const [x, y] = EYES[i], a = this.p[4], c = Math.cos(a), s = Math.sin(a), u = x - NECK[0], v = y - NECK[1]; return this.arch(NECK[0] + u * c - v * s, NECK[1] + u * s + v * c); }
  // Any point of the trunk in pose p, bent the way the picture is. [x, y, how far it has turned]
  bent(p, x, y) {
    const turn = (x, y, ox, oy, a) => { const c = Math.cos(a), s = Math.sin(a); return [ox + (x - ox) * c - (y - oy) * s, oy + (x - ox) * s + (y - oy) * c]; }, n = p[4] * smooth(NECK[0] - 90, NECK[0] + 100, x), [X, Y] = turn(x, y, ...NECK, n), b = p[3] * smooth(-60, 200, X), [U, V] = turn(X, Y, ...ROOT, b), [P, Q] = turn(U, V, 0, 0, p[2]);
    return [P + p[0], Q + p[1], n + b + p[2]];
  }
  world(x, y, z, out) { return out.set(this.g.position.x - x * this.scale, this.g.position.y + y * this.scale, z); }
  // F: what sim/fall.js worked out. t: seconds since the picture opened.
  step(F, t) {
    if (this.F !== F) { // where each spire is when it snaps, and how fast that was going
      this.F = F; const q = [], r = []; this.fly = F.snaps.map(([at, i]) => { const [x, y] = SPIRES[i], a = this.bent(pose(F, at, q), x, y), b = this.bent(pose(F, at - .12, r), x, y); return { at, i, p: a, v: [(a[0] - b[0]) / .12, (a[1] - b[1]) / .12, (a[2] - b[2]) / .12] }; });
    }
    const p = pose(F, t, this.p), u = this.u; u.spine.value = p[3]; u.neck.value = p[4];
    for (let i = 0; i < SPIRES.length; i++) { u.gone.value[i] = 0; this.spires[i].visible = false; }
    for (const { at, i, p: a, v } of this.fly) if (t > at) { const s = t - at, m = this.spires[i], y = a[1] + (v[1] * .6 + 26) * s - 33 * s * s; u.gone.value[i] = 1; m.visible = y > GROUND; m.position.set(a[0] + (v[0] * .6 + (i % 2 ? 24 : 40)) * s, y, 0); m.rotation.z = a[2] + (v[2] * .5 - (i % 2 ? .5 : .9)) * s; }
    this.trunk.position.set(p[0], p[1], 0); this.trunk.rotation.z = p[2];
    for (const [m, k, a, late] of [[this.near, 'near', p[5], 0], [this.far, 'far', p[6], 1.1]]) { const [x, y] = this.arch(...ARM[k]); m.position.set(x, y, 0); m.rotation.z = a + .02 * Math.sin(t * .5 - late); m.bend.value = -a * .25 + .04 * Math.sin(t * .5 - 1 - late); }
    this.legs.forEach((q, i) => {
      const L = q.L, a = p[7 + i], b = F.at[i], gone = b !== undefined && t > b, [gx, gy] = this.shell(L.x, L.y), P = q.pillar, G = q.gear, sx = STRUT[0] * L.g, sy = STRUT[1] * L.g;
      if (!gone) { // it stands: two links from the gear to the foot, and the knee gives as he sinks
        const dx = L.foot - gx, dy = L.ground - gy, h = L.tall, d = clamp(Math.hypot(dx, dy), Math.abs(h - q.s) + 1, h + q.s - .5), A = Math.atan2(dy, dx) + Math.acos(clamp((q.s * q.s + d * d - h * h) / (2 * q.s * d), -1, 1)), jx = gx + Math.cos(A) * q.s, jy = gy + Math.sin(A) * q.s;
        G.rotation.z = A - Math.atan2(STRUT[1], STRUT[0]); P.position.set(jx, jy, 0); P.rotation.z = Math.atan2(L.ground - jy, L.foot - jx) + Math.PI / 2;
      } else { // the pillar turns about its foot and goes over; what's left of the knee hangs from the body and swings out
        const s = t - b, hang = Math.exp(-s * .8) * Math.cos(s * 3.1); G.rotation.z = p[2] * .4 + (i % 2 ? .75 : -.7) * (1 - hang) - .12 * Math.sin(s * 9) * Math.exp(-s * 2);
        P.position.set(L.foot - Math.sin(a) * L.tall, L.ground + Math.cos(a) * L.tall, 0); P.rotation.z = a;
      }
      G.position.set(gx, gy, 0); G.scale.set(L.g, L.g, 1); P.scale.set(L.w, L.tall / TALL, 1);
    });
  }
}
