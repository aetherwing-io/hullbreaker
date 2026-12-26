import { THREE } from './shared.js';
import { damp, lerp, smooth } from '../core/math.js';

// Once, before the last shot: what he was walking toward. On the quiet walk, coming round the corner to
// the ear, the camera draws back, the sea of cloud opens far below, and there lies the last city at first
// light, with its smoke. Nobody says anything about it. The same picture as in SHOCK (sky/last_city).
const AWAY = 500, WIDE = 156, TALL = 70, AZ = .575, DOWN = -.232;   // how far off, how big the opening is, and in which direction: round, and below the level. On a slimmer picture the camera goes further back; an upright one has no room for it
export class LastCity {
  constructor(map) {
    this.k = this.open = 0; this.done = false;
    this.g = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, TALL), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: map }, open: { value: 0 }, time: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float open, time;
        void main(){ vec2 p = (v - .5) * 2.; float n = sin(p.x * 7. + time * .05) * sin(p.y * 5. + 1.) * .5 + sin(p.x * 15. - p.y * 9. + 2.) * .28 + sin(p.x * 31. + p.y * 23.) * .12;
          float d = length(p * vec2(1., 1.1)) + .24 * n, a = smoothstep(open, open - .55, d); vec2 at = (v - vec2(.25, .34)) / vec2(.50, ${(.50 * WIDE / TALL * 222 / 1024).toFixed(4)}); vec4 K = texture2D(t, clamp(at, .003, .997)) * step(abs(at.x - .5), .497) * step(abs(at.y - .5), .497);
          if (a < .004) discard; vec3 land = mix(vec3(.050, .105, .078), vec3(.21, .215, .135), smoothstep(.2, .8, v.y)) * (1. + .12 * n);   // the plain in the first light, brighter toward the sun
          vec3 q = mix(land, K.rgb * vec3(1., .9, .78), K.a); q = mix(q, vec3(.46, .42, .31), .07 + .22 * smoothstep(.5, 1., v.y)); q += vec3(.50, .32, .14) * a * (1. - a) * .7;   // much air before it, and gold along the edge of the cloud
          gl_FragColor = vec4(q, a); }`,
    })); this.g.renderOrder = -4.6; this.g.frustumCulled = false; this.g.visible = false;
  }
  // from: where the corner is.
  step(run, view, dt, from) {
    const p = run.p, cam = view.cam, c = cam.c.position, slim = Math.min(1, view.aspect / 1.78), az = lerp(.93, AZ, slim), room = slim > .7, g = this.g, walk = run.flags.still && !run.ending && !run.boss, here = walk && !this.done && p.x > from - 2 && p.x < from + 12;
    if (walk && p.x >= from + 12) this.done = true; this.k = damp(this.k, here ? 1 : 0, here ? 1.6 : 2.2, dt); this.open = damp(this.open, walk && p.x > from - 6 ? 1 : 0, 1.1, dt);
    g.visible = room && this.open > .01; if (g.visible) { const u = g.material.uniforms; u.open.value = this.open * .98; u.time.value = view.t; g.position.set(c.x + Math.sin(az) * AWAY, c.y + DOWN * AWAY, c.z - Math.cos(az) * AWAY); g.scale.setScalar(slim); g.quaternion.copy(cam.c.quaternion); }
    if (this.k > .004) { const e = smooth(0, 1, this.k); cam.hold = this.mine = { view: lerp(run.level.view ?? 17, room ? 29 / slim : 29, e), x: p.x - 13 * (room ? 1 : slim), y: p.y - 2, k: e * .85 }; } else if (this.mine && cam.hold === this.mine) cam.hold = this.mine = null;
  }
}
