import { THREE } from './shared.js';
import { damp, lerp, smooth } from '../core/math.js';

// Once, before the last shot: what he was walking toward. On the quiet walk, coming round the corner to
// the ear, the camera draws back, and one looks down through the clouds on the plain, the river, and one
// small walled town at first light. Nobody says anything about it (painting: studio/beast, `below`).
const AWAY = 500, TOWN = [.387, .485], ASPECT = 1.5, HALF = Math.tan(17 * Math.PI / 180);   // how far off it hangs; where the town is in the painting, from the top left; half of what the camera sees, up and down
// How the camera stands at that wall. The painting hangs square to it, and stays where it is while the camera comes round the corner.
const LONG = 4.5, FACE = .96, DIP = -.083, F = new THREE.Vector3(Math.sin(FACE) * Math.cos(DIP), Math.sin(DIP), -Math.cos(FACE) * Math.cos(DIP)), R = new THREE.Vector3(Math.cos(FACE), 0, Math.sin(FACE)), U = new THREE.Vector3().crossVectors(R, F), TURN = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, F.clone().negate()));
export class LastCity {
  constructor(map) {
    this.k = this.open = this.seen = this.met = 0;
    this.g = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: map }, open: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float open;
        void main(){ vec3 q = texture2D(t, v).rgb; float a = open * smoothstep(1., .935, v.y) * smoothstep(1., .84, v.x);   // up there it goes over into the sky that's there anyway
          q = mix(q, vec3(.50, .47, .38), .10 + .16 * smoothstep(.6, 1., v.y)); gl_FragColor = vec4(q * 1.02, a); }`,
    })); this.g.renderOrder = -4.6; this.g.frustumCulled = false; this.g.visible = false;
  }
  // from: where the corner is.
  step(run, view, dt, from) {
    const p = run.p, cam = view.cam, c = cam.c.position, g = this.g, u = g.material.uniforms, wide = view.aspect, walk = run.flags.still && !run.ending && !run.boss, up = p.x > from + 13 && p.y > run.level.ear.y - 3, busy = cam.hold && cam.hold !== this.mine, here = walk && !busy && this.seen < LONG && p.x > from - 5 && p.x < from + 20 && !up;
    // Who runs sees it as well as who strolls, and who falls off gets it back. Up at the ear it's over in any case.
    // busy: the picture that shows the way out (view/bosses/face.js) goes first and lets go before this one begins, however fast he climbs.
    if (up && walk) this.seen = LONG; else if (here && p.y > run.level.ear.y - 14) this.seen += dt; this.k = damp(this.k, here ? 1 : 0, here ? 1.7 : 1.4, dt); this.open = damp(this.open, walk && p.x > from - 9 ? 1 : 0, 3, dt);
    // x, y: where in the picture the town stands. At the lower left the view is free; on an upright picture it is at the lower right, below his skull.
    g.visible = this.open > .01 || this.met++ < 3; if (g.visible) {   // the first three times behind the loading screen, so that it doesn't stop the walk
     
      const up = wide < 1.1, x = up ? .80 : .17, y = up ? .86 : .73, line = .33, h = Math.max((y - line) / TOWN[1], (x + .03) * wide / ASPECT / TOWN[0]), w = h * ASPECT, S = 2 * HALF * AWAY;   // in heights of the picture; line: where the painting's horizon lies
      u.open.value = this.open; g.scale.set(w * S, h * S, 1); g.quaternion.copy(TURN); g.position.copy(c).addScaledVector(F, AWAY).addScaledVector(R, ((x - .5) * wide + (.5 - TOWN[0]) * w) * S).addScaledVector(U, (.5 - line - h * .5) * S);
    }
    if (this.k > .004) { const e = smooth(0, 1, this.k), far = Math.min(62, 36 / Math.min(1, wide / 1.78)), side = Math.min(22, far * wide * .30); cam.hold = this.mine = { view: lerp(run.level.view ?? 17, far, e), x: p.x - side, y: p.y - 3, k: e * .85 }; } else if (this.mine && cam.hold === this.mine) cam.hold = this.mine = null;
  }
}
