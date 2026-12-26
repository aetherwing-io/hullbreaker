import './bite.js';
import { THREE } from '../shared.js';
import { THEMES } from '../hull.js';
import { damp } from '../../core/math.js';

// Two things the rules want from the picture of THE MEAL (themes/bite.js paints it).
// Where its middle is, when that's not him (level.mid): at the start he stands at the left, with the sea, the gauge and the moon in the picture, and when
// the fish asks its question its head is in it. But he never gets closer to the edge than EDGE metres.
const EDGE = 9;
// The end. Everything goes dark (level.sink.dark, 0 to 1), and the lamp of his boat stays on. One sheet over the whole
// picture: black, with the light of the lamp in it, and exactly where the lamp hangs in themes/bite.js.
const LAMP = [3, 2.2], painted = THEMES.bite;
THEMES.bite = H => {
  painted(H);
  const u = { dark: { value: 0 }, at: { value: new THREE.Vector2() }, m: { value: 1 }, wide: { value: 1 }, glow: { value: 1 } }, p = new THREE.Vector3(), q = new THREE.Vector3();
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, premultipliedAlpha: true, depthFunc: THREE.AlwaysDepth, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 s; void main(){ s = position.xy; gl_Position = vec4(position.xy, -.98, 1.); }',
    // d: metres from the lamp
    fragmentShader: `varying vec2 s; uniform vec2 at; uniform float dark, m, wide, glow; void main(){ vec2 v = (s - at) * vec2(wide, 1.) / m; float d = length(v); vec3 c = vec3(1., .86, .6) * 2.2 * exp(-d * d * 22.) + vec3(1., .56, .2) * (.55 * exp(-d * d * 1.3) + .12 * exp(-d * d * .16)); gl_FragColor = vec4(c * glow * dark, dark); }` }));
  sheet.frustumCulled = false; sheet.renderOrder = 1000; sheet.visible = false; H.group.add(sheet);
  let side = null, was = null;      // after dying the picture stays, but the level is a new one (H.run.level, never H.level)
  H.live.push((run, t, dt, cam) => {
    const L = H.run.level, half = cam.c.position.distanceTo(cam.look) * Math.tan(cam.c.fov * Math.PI / 360) * cam.c.aspect, x0 = cam.look.x, mid = L.mid == null ? x0 : Math.max(run.p.x - half + EDGE, Math.min(run.p.x + half - EDGE, L.mid));
    if (L !== was) { was = L; side = null; } side = side === null ? mid - x0 : damp(side, mid - x0, L.mid === 54 ? 2.2 : 1.3, dt); cam.c.position.x += side; cam.look.x += side; cam.c.updateMatrixWorld();
  });
  H.live.push((run, t, dt, cam) => {
    const S = H.run.level.sink, B = H.run.level.boat; sheet.visible = S?.dark > .002; if (!sheet.visible) return;
    const w = .06 * Math.sin(t * 1.3), x = B.x + LAMP[0] * Math.cos(w) - LAMP[1] * Math.sin(w), y = B.y + LAMP[1] * Math.cos(w) + LAMP[0] * Math.sin(w), c = cam.c;
    p.set(x, y, -.25).project(c); q.set(x, y + 1, -.25).project(c); u.at.value.set(p.x, p.y); u.m.value = Math.max(.001, q.y - p.y); u.wide.value = c.aspect; u.dark.value = S.dark; sheet.material.depthWrite = S.dark > .97;      // from then on it's the foremost thing there is, or the shading would still draw the boat into the dark
     u.glow.value = 1 + .05 * Math.sin(t * 7) + .03 * Math.sin(t * 12.7);
  });
};
THEMES.bite.walk = painted.walk;
