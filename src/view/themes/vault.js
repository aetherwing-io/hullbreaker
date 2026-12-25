import { THREE, U } from '../shared.js';
import { damp } from '../../core/math.js';

// NAUSEA is a closed place. All the way round, three hundred metres off, stands the wall of the
// stomach: folds as thick as towers, their feet in the acid, leaning in to a vault overhead. It
// doesn't travel with the camera, so it moves behind everything as a wall does, and it breathes.
// The light in here is the acid. It glows from below, so the wall is gold at its foot, where the folds
// hang into the glow like curtains over footlights, and wine-dark overhead. Now and then, far off, a
// bubble of gas goes up: a blue-white blossom, and for half a second you see the whole of the cave.
export const WALL = { x: 120, z: -80, R: 300, tall: 322, foot: .485, n: 3 };   // foot: how high up the painting the acid meets the wall. n: how often it goes round
const f = v => v.toFixed(4);
// The wall as anybody may ask for it (the acid does, for what it mirrors): p is a place on it.
// uWall: the height of the waterline, and how far it's drawn in by its breath.
export const WALL_GLSL = `uniform sampler2D tWall; uniform vec2 uWall;
  vec2 wallUv(vec3 p){ vec2 d = p.xz - vec2(${f(WALL.x)}, ${f(WALL.z)}); float a = atan(d.y, d.x) * ${f(WALL.n / 6.283185)}, b = fract(a + .5) - .5; a = fract(a); a = fwidth(a) <= fwidth(b) + 1e-6 ? a : b;
    float h = (p.y - uWall.x) / ${f(WALL.tall)}; h *= 1. - .035 * uWall.y * smoothstep(0., .4, h); return vec2(a + .0022 * uWall.y * sin(a * 75.4) * smoothstep(-.02, .2, h), clamp(h + ${f(WALL.foot)}, .004, .996)); }
  vec3 wallHit(vec3 p, vec3 r){ vec2 o = p.xz - vec2(${f(WALL.x)}, ${f(WALL.z)}); float a = max(dot(r.xz, r.xz), .002), b = dot(o, r.xz); return p + r * (sqrt(max(0., b * b + a * (${f(WALL.R * WALL.R)} - dot(o, o)))) - b) / a; }
  uniform vec4 uFlare;   /* where the gas went up, and how bright it still is */
  vec3 wallLight(vec3 q){ vec2 uv = wallUv(q); vec3 W = vec3(.42, .5, .08), p = texture2D(tWall, uv).rgb; float h = max(q.y - uWall.x, 0.), l = dot(p, W), far = dot(texture2D(tWall, uv, 5.).rgb, W), fold = min(2.2, l / (far + .05));
    float g = exp(-h / 44.), hi = fold * (.30 + .34 * fold); vec3 tone = g > .52 ? mix(vec3(.215, .092, .026), vec3(.56, .290, .046), smoothstep(.52, .97, g)) : mix(vec3(.078, .012, .014), vec3(.215, .092, .026), smoothstep(.10, .52, g)), c = tone * hi;   /* the shape of the folds, in our light: gold, umber, wine. Never orange, or it burns */
    c = mix(tone * (l / max(far, .02)) * .62, c, .7) + vec3(.46, .235, .040) * exp(-h / 13.) * (.4 + .2 * fold);
    float d = length((q - uFlare.xyz) / vec3(1., .8, 1.)); return c + vec3(.17, .30, .60) * hi * uFlare.w * 1.9 / (1. + d * d / 9000.); }`;
export const wallUniforms = { tWall: { value: null }, uWall: { value: new THREE.Vector2() }, uFlare: { value: new THREE.Vector4() } };   // the acid sets the waterline (sea.js)

export function vault(H) {
  wallUniforms.tWall.value = H.view.sky.map('sky_gut');
  const uni = { ...wallUniforms, uTime: U.time, uFogNear: U.fogNear, uFogFar: U.fogFar, uFogGlow: U.fogGlow, sick: { value: 0 }, open: { value: 1 } };
  const g = new THREE.Mesh(new THREE.CylinderGeometry(WALL.R, WALL.R, 700, 72, 1, true), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: uni,
    vertexShader: 'varying vec3 q; void main(){ vec4 w = modelMatrix * vec4(position, 1.); q = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 q; uniform float uTime, sick, open; uniform vec3 uFogNear, uFogFar, uFogGlow; ${WALL_GLSL}
      float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
      void main(){ vec2 uv = wallUv(q); float h = q.y - uWall.x, t = uTime; vec3 c = wallLight(q);
        // Fumes lie along its foot, full of the acid's light. Below the waterline it goes down into the dark.
        float mist = ns(vec2(uv.x * 34. + t * .02, h * .045 - t * .03)) * .6 + ns(vec2(uv.x * 90. - t * .03, h * .11 - t * .06)) * .4, low = exp(-max(h, 0.) / 24.);
        c = mix(c, uFogGlow * .74, low * (.34 + .50 * mist)); c = mix(c, uFogNear, .20 * smoothstep(90., 190., h) + .62 * smoothstep(-8., -150., h));
        // The gas: a stalk, a blossom, and it's out.
        if (uFlare.w > .003) { vec2 e = vec2(length(q.xz - uFlare.xz), q.y - uFlare.y); float grow = 1.25 - .45 * uFlare.w, n = ns(e * .16 + vec2(t * 3., -t * 7.)) * .5 + ns(e * .4 - vec2(0., t * 11.)) * .25, bud = length(e / vec2(12. * grow, 21. * grow)) + n - .30, stalk = e.x / (2. + 1.5 * n) + smoothstep(-6., 0., e.y);
          c += (vec3(.55, .95, 1.9) * smoothstep(1., .15, bud) + vec3(1.6, 1.7, 1.7) * smoothstep(.55, .0, bud) + vec3(.4, .7, 1.5) * smoothstep(1., .2, stalk) + vec3(.10, .17, .34) * exp(-length(e) / 34.)) * uFlare.w; }
        c *= mix(.30, 1., open); gl_FragColor = vec4(c * (1. - sick * .5), 1.); }` }));
  g.position.set(WALL.x, 0, WALL.z); g.renderOrder = -9; g.frustumCulled = false; H.group.add(g);
  // It breathes in for as long as a heave takes to gather, and out when it comes.
  let breath = 0; H.live.push((run, t, dt, cam) => { const L = run.level, set = L.faces[run.path.face(run.p.x).i].set; g.position.y = cam.look.y; breath = damp(breath, .55 * Math.sin(t * .98) + 1.5 * (H.gulp || 0), 5, dt); wallUniforms.uWall.value.y = breath;
    uni.sick.value = damp(uni.sick.value, Math.max(H.gulp || 0, 1.5 * (H.view.gloom || 0)), 8, dt); uni.open.value = damp(uni.open.value, set === 'gullet' || set === 'passage' ? .45 : 1, 2, dt); });
  // A flare every so often, somewhere in the picture, never while somebody needs the dark.
  const F = wallUniforms.uFlare.value; let next = 5, at = -9; F.w = 0; H.live.push((run, t, dt, cam) => { if (dt <= 0) return; const L = run.level, set = L.faces[run.path.face(run.p.x).i].set, shut = set === 'gullet' || set === 'passage' || run.arrival || H.view.gloom > .05 || cam.turn;
    if ((next -= dt) < 0) { next = shut ? 1.5 : 9 + 9 * Math.random(); if (!shut) { at = t; const a = cam.head + (Math.random() - .5) * .75, c = cam.c.position, dx = -Math.sin(a), dz = -Math.cos(a), ox = c.x - WALL.x, oz = c.z - WALL.z, b = ox * dx + oz * dz, s = Math.sqrt(b * b + WALL.R ** 2 - ox * ox - oz * oz) - b; F.set(c.x + dx * s, wallUniforms.uWall.value.x + 26 + 16 * Math.random(), c.z + dz * s, 0); } }
    const u = t - at; F.w = u < 0 || u > 1.4 ? 0 : Math.min(1, u / .07) * Math.exp(-Math.max(0, u - .12) * 4.4); H.flare = F.w; if (F.w > 0) U.flash.value = Math.max(U.flash.value, F.w * .9); });
  return g;
}
