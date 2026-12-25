import { THREE, U, AIR_GLSL, airUniforms } from '../shared.js';
import { lerp, smooth } from '../../core/math.js';
import { WALL, WALL_GLSL, wallUniforms } from './vault.js';

// The acid. One body of it for the whole cave, from the stomach's wall to the lens: it has no front
// edge anywhere, so nothing about it can be taken for a floor or a cloth. You look down into it:
// what's sunk in it goes amber, then dark, and the light lies on top.
export const SEA = { y: { value: -1e5 }, gulp: { value: 0 }, lamp: { value: new THREE.Vector4(0, 0, 0, 0) } };
const NOISE = `float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
  vec3 nd(vec2 p){ vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f), g = 6. * f * (1. - f); float a = h1(i), b = h1(i + vec2(1., 0.)), c = h1(i + vec2(0., 1.)), d = h1(i + vec2(1., 1.)), k = a - b - c + d; return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, g * (vec2(b - a, c - a) + k * u.yx)); }`;
// The swell, and which way it leans.
const WAVE = `vec3 swell(vec2 q){ float a = q.x * .31 + uTime * .9, b = q.y * .47 - uTime * 1.2 + q.x * .22, c = q.x * .9 + q.y * 1.17 - uTime * 1.9, k = 1. - clamp(gulp, 0., 1.) * .8;
  return vec3(sin(a) * .13 + sin(b) * .1 + sin(c) * .04, cos(a) * .0403 + cos(b) * .022 + cos(c) * .036, cos(b) * .047 + cos(c) * .0468) * k; }`;
// Light coming back out of it, seen through so many metres of depth: sulphur at the top, bottle-dark below.
const MURK = `vec3 murk(float dep){ return mix(vec3(.040, .030, .012), vec3(.020, .016, .010), clamp(dep * .1, 0., 1.)) + vec3(.34, .155, .012) * exp(-dep * .5); }`;

// What the acid does to whatever stands in it: a ragged tide-mark of black, still smoking along its upper edge.
const GNAW = `float gH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gH(i), gH(i + vec2(1., 0.)), f.x), mix(gH(i + vec2(0., 1.)), gH(i + vec2(1., 1.)), f.x), f.y); }
  vec3 gnaw(vec3 c, vec3 w, float up, float t){ vec2 q = vec2(w.x + w.z * .8, w.y); float n = gN(q * vec2(1.7, .9)) * .55 + gN(q * 5.1 + vec2(0., t * .05)) * .3 + gN(q * 13.) * .15, line = .12 + 1.5 * n * n, d = line - up, glow = exp(-abs(d) * mix(46., 21., step(0., d))) * (.75 + .25 * sin(t * 3.1 + n * 40.));
    float hole = smoothstep(.0, .10, d); c = mix(c, c * vec3(.13, .10, .07) + vec3(.13, .060, .004) * exp(-up * 6.), hole); return c + vec3(1.35, .66, .07) * glow * smoothstep(1.5, 1.1, up); }`;

// Everything the hull draws in here, a second time: the same surfaces, but below the waterline
// they drown. They belong to the level, so nothing outside it changes.
let wet = null;
export function drown(mats) {
  if (mats.dry) return mats; if (wet?.dry === mats) return wet; const made = {};
  const line = 'gl_FragColor.rgb = air(gl_FragColor.rgb, vWorld, length(vWorld - cameraPosition));';
  return wet = { dry: mats, get(k) {
    const src = mats.get(k); return made[src.uuid] ||= (() => { const m = src.clone(), key = src.customProgramCacheKey(), lamp = src.isMeshBasicMaterial;
      m.onBeforeCompile = s => { src.onBeforeCompile(s); s.uniforms.uSea = SEA.y;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSea, uTm;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float wy = (modelMatrix * vec4(transformed, 1.)).y, b = clamp((uSea - wy) * .5, 0., 1.); transformed.x += b * (.1 * sin(wy * 1.9 + uTm * 1.5) + .07 * sin(wy * 4.3 - uTm * 2.3)); }'); s.uniforms.uTm = U.time;
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uSea, uTm; ${MURK} ${GNAW}`).replace(line, `
          { float dep = uSea - vWorld.y; if (dep > 0.) { float way = dep / max(.14, normalize(cameraPosition - vWorld).y), k = exp(-way * ${lamp ? '.075' : '.082'}); gl_FragColor.rgb = mix(murk(dep), gl_FragColor.rgb * ${lamp ? 'vec3(.8, .52, .2)' : 'vec3(1.1, .9, .5) + murk(1.) * .09'}, k); }
            else { gl_FragColor.rgb *= 1. + vec3(.80, .42, .09) * exp(dep * .085); if (dep > -1.5) gl_FragColor.rgb = gnaw(gl_FragColor.rgb, vWorld, -dep, uTm); } }   /* the acid shines on it from below */
          ${line}`); };   // a hand of wet above it
      m.customProgramCacheKey = () => key + 'sea'; m.userData = { ...src.userData }; return m; })();
  } };
}

// A flat patch of the world that travels with the camera: even squares near by, so the swell
// doesn't swim, then ever wider ones out to the horizon.
const CELL = .9;
function sheet() {
  const X = []; for (let i = 0; i <= 38; i++) X.push(i * CELL); for (let s = CELL * 1.35; X.at(-1) < 640; s *= 1.35) X.push(X.at(-1) + s);
  const L = [...X.slice(1).reverse().map(v => -v), ...X], n = L.length, P = new Float32Array(n * n * 3), I = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { P.set([L[i], 0, L[j]], (j * n + i) * 3); if (i && j) { const k = j * n + i; I.push(k - n - 1, k - 1, k - n, k - n, k - 1, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); return g;
}
// It leaves no depth behind: at so flat an angle the contact shadows would draw stripes on it, and spray would be cut off at the waterline.
const top = o => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...airUniforms(), gulp: SEA.gulp, lamp: SEA.lamp, lo: { value: -1 }, hi: { value: 1e6 }, bed: { value: 0 }, near: { value: 1 }, brim: { value: new THREE.Vector4(0, 0, 0, -1) }, side: { value: new THREE.Vector4() }, solid: { value: 0 }, ...wallUniforms, ...o },
  vertexShader: `uniform float uTime, gulp; varying vec3 vWorld; varying vec3 vS; varying float vZ; ${WAVE} void main(){ vec4 w = modelMatrix * vec4(position, 1.); vS = swell(w.xz); w.y += vS.x * (1. - smoothstep(26., 34., max(abs(position.x), abs(position.z)))); vWorld = w.xyz; vec4 e = viewMatrix * w; vZ = -e.z; gl_Position = projectionMatrix * e; }`,
  fragmentShader: AIR_GLSL + NOISE + MURK + WALL_GLSL + `varying vec3 vS; varying float vZ; uniform float lo, hi, solid, gulp, bed, near; uniform vec4 brim, side, lamp;
    // Gas: a cell to a bubble. It swells, shows a bright rim, bursts and leaves a ring.
    float gas(vec2 p, float rate, float many){ vec2 id = floor(p), f = fract(p) - .5; float h = h1(id + 4.), ph = fract(uTime * rate * (.6 + .8 * h) + h * 9.), r = length(f - (vec2(h1(id + 3.1), h1(id + 9.7)) - .5) * .5), up = smoothstep(0., .5, ph), R = ph < .55 ? .05 + .15 * up : .2 + .3 * (ph - .55);
      return step(1. - many, h1(id + 17.)) * (ph < .55 ? smoothstep(.05, .0, abs(r - R)) * .9 + smoothstep(.06, .0, length(f - vec2(-.05, .06)) ) * .5 * up : smoothstep(.03, .0, abs(r - R)) * (1. - (ph - .55) / .45) * .8); }
    void main(){ vec2 mid = vWorld.xz - vec2(${WALL.x.toFixed(1)}, ${WALL.z.toFixed(1)}); float edge = ${WALL.R.toFixed(1)} - length(mid);
      if (edge < 0. || vZ < lo || vZ >= hi || dot(vWorld.xz, brim.xy) > brim.z || dot(vWorld.xz, brim.xy) < brim.w || dot(vWorld.xz, side.xy) > side.z) discard;
      vec2 q = vWorld.xz; vec3 V = cameraPosition - vWorld; float dist = length(V), t = uTime, rel = dist - uFogDepth.x + 33., by = exp(-max(0., rel - 24.) / 42.); V /= dist;   // rel: as if the camera stood where it usually does
      vec3 a = nd(q * .38 + t * vec2(.16, -.10)), b = nd(q * 1.15 + 7. - t * vec2(.2, .28)), c = nd(q * 3.3 + t * vec2(.42, -.5));
      vec2 s = vS.yz * 1.5 + (a.yz * .09 + b.yz * .15) * mix(.42, 1., by) + c.yz * .1 * by; s = mix(s, nd(q * .055 + t * .03).yz * .045 + a.yz * .022, smoothstep(70., 190., rel));   // far out only the long ones: the short ones would shimmer
      vec3 N = normalize(vec3(-s.x, 1., -s.y)), R = reflect(-V, N); float nv = max(dot(N, V), .015), F = .03 + .97 * pow(1. - nv, 5.); R.y = abs(R.y);
      // What lies on it is the wall across from you, upside down.
      vec3 hit = wallHit(vWorld, normalize(R)), sky = wallLight(hit) * mix(1.15, .9, by) + uFogGlow * .42 * exp(-max(0., hit.y - vWorld.y) / 26.) + vec3(.6, .9, 1.6) * uFlare.w * smoothstep(26., 0., length((hit - uFlare.xyz) * vec3(1., .45, 1.)));
      vec3 L = lamp.xyz - vWorld; float far = length(L); L /= far; sky += vec3(2.6, 1.9, .85) * lamp.w * pow(max(dot(R, L), 0.), 150.) * .8;
      // It works: gas comes up through it, more in some places than in others, and scum lies on it in torn threads.
      float fizz = 0., scum = 0.; if (by > .12) { float boil = smoothstep(.45, .8, ns(q * .16 + t * .03) * .7 + a.x * .3); fizz = (gas(q * .75, .28, .20 + .3 * boil) + gas(q * 1.9 + 5.3, .5, .15 + .75 * boil) * .8 + gas(q * 4.3, .9, .75 * boil) * .7 * smoothstep(.35, .7, by)) * by;
        float warp = ns(q * .22 + t * .02) * 3.2, th = abs(ns(vec2(q.x * .24 + warp, q.y * .55 - warp * .4) + t * vec2(.03, .0)) * 2. - 1.); scum = (smoothstep(.11, .0, th) * smoothstep(.38, .7, a.x) + .5 * boil * smoothstep(.5, .9, b.x)) * (.3 + .7 * c.x) * by; }
      float veil = max(solid, .16 + .84 * smoothstep(34., 78., rel)), thin = smoothstep(.02, .24, vS.x + (a.x - .5) * .3);
      vec3 own = mix(murk(5.), murk(.7), thin) + vec3(.25, .125, .006) * thin * by * .4; own += vec3(.20, .098, .010) * smoothstep(.35, .85, ns(q * .075 + t * .025)) * (.5 + .5 * thin); own = mix(own, mix(vec3(.17, .075, .010), vec3(.56, .275, .042), smoothstep(.25, .8, ns(q * vec2(.05, .11) + t * .02))) * (.62 + .75 * smoothstep(70., 260., rel)), smoothstep(34., 105., rel));   // it's the lamp in here: brightest far out, where you see least of its depth
      float al = 1. - (1. - F) * (1. - veil * (.55 + .45 * thin)); al = max(al, solid); vec3 col = mix(own, sky, clamp(F / max(al, .001), 0., 1.));
      float w = clamp(fizz * .75 + scum * .45, 0., 1.); col = mix(col, mix(vec3(.60, .32, .03), vec3(1.0, .62, .17), fizz), w); al = max(al, w); col = mix(col, vec3(.74, .46, .06), .55 * smoothstep(7., 0., edge)); col = mix(col, air(col, vWorld, dist), mix(1., .4, smoothstep(60., 160., rel)));
      // Close to the lens the bottom itself is cut away. Then this draws it too: the same colour, where the same look would meet it.
      float k = (cameraPosition.y - bed) / max(.01, cameraPosition.y - vWorld.y); if (hi < 1e5 && vZ * k < hi) { vec3 B = cameraPosition + (vWorld - cameraPosition) * k; col = mix(air(murk(13.), B, dist * k), col, al); al = 1.; }
      gl_FragColor = vec4(col, al * near * (1. - solid * smoothstep(70., 170., dist))); }` });

// The stomach is built in steps, and each step holds a sea. What you see of the next one from down here
// is the wall of its basin: flesh in folds as thick as towers, from the corner to the edge of the picture,
// and over its rim, where that hangs lowest, the acid comes down. Nothing ends in the air.
const FACE = -4.6;
const notch = l => smooth(.22, .62, Math.sin(l * .31 - .45) * .6 + Math.sin(l * .13 + 1.2) * .5);   // 0: rim, 1: it runs over
function brink(S) { // from far back on the left, forward to the corner, and off to the right
  const X = S.w + .5, P = [[X + 30, -150], [X + 13, -64], [X + 4.4, -24], [X + 1.4, -11], [X + 1.2, FACE - 2.2], [X + 2, FACE - .7], [X + 3.6, FACE], [X + 7, FACE], [X + 90, FACE - 5]], Q = []; let run = 0;
  for (let k = 1; k < P.length; k++) { const [a, b] = P[k - 1], [c, d] = P[k], l = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(l / (k < 3 ? 3.2 : k < 5 ? 1.3 : .95))); for (let q = k > 1 ? 1 : 0; q <= n; q++) Q.push([lerp(a, c, q / n), lerp(b, d, q / n), 0, 0, run + l * q / n]); run += l; }
  Q.forEach((q, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); q[2] = -(b[1] - a[1]) / l; q[3] = (b[0] - a[0]) / l; }); const l0 = Q.find(q => q[1] >= FACE - .01)[4]; for (const q of Q) q[4] -= l0; return Q;   // measured from the corner
}
// y0: the sea it stands in, y1: the one it holds. Without `wet` it's just wall, as far up as you can see.
function basin(H, S, y0, y1, wet, mat) {
  const Q = brink(S), h = y1 - y0 + 7, V = [0]; while (V.at(-1) < h) V.push(V.at(-1) + (V.at(-1) < 6 ? .7 : 1.7)); const m = S.mesh(.8), W = [];
  const fold = (l, v) => { const u = l * .44 + .7 * Math.sin(v * .11 + l * .05), k = Math.abs(Math.sin(u)) ** .62; return [1.9 * (k - .55) + .3 * Math.sin(l * 1.9 + v * .23) + .22 * Math.sin(v * .52 + l * .3) + Math.min(2.4, v * .05), k]; };
  const rim = wet ? [[-4.2, -2.4], [-2.6, -.3], [-1.5, .75], [-.5, 1], [.35, .55]] : [], rows = [], T = [];
  for (const [o, y] of rim) { rows.push(Q.map(q => { const f = fold(q[4], 0)[0], k = notch(q[4]), o2 = o + f; return [q[0] + q[2] * o2, y1 + y * (1 - k) - .22 * k + (k < 1 ? .12 * Math.sin(q[4] * 1.3) * (1 - k) : 0), q[1] + q[3] * o2]; })); T.push(Q.map(q => (.7 + .7 * fold(q[4], 0)[1]) * (y > .5 ? 1.5 : 1))); }
  for (const v of V) { rows.push(Q.map(q => { const o = fold(q[4], v)[0] + (wet ? .7 * (1 - Math.exp(-v)) : 0); return [q[0] + q[2] * o, y1 - v - (wet ? .25 : 0), q[1] + q[3] * o]; })); T.push(Q.map(q => (.28 + .95 * fold(q[4], v)[1]) * lerp(1.45, .85, Math.min(1, v / 34)))); }
  rows.reverse(); T.reverse(); const g0 = [[rows, T]]; const all = [];
  for (const [R, K] of g0) m.grid('gut', R, { hue: [1.22, .94, .66], shade: (a, c) => K[a][c], uv: (a, c, f) => [Q[c][4] / 11, f[1] / 11] });
  const g = m.build(H.mats, { cast: false }); H.group.add(g); all.push(g);
  if (wet) { // the falls, a hand in front of it, and only where the rim lets them
    const F = [0, .06, .2, .45, .8, 1.3, 2.1, 3.4, 5.2, 8, 12, 18, 26, 36, 46, 56].filter(v => v < y1 - y0).concat(y1 - y0 + .5), P = [], C = [], I = [], a3 = new THREE.Vector3(), n = Q.length;
    F.forEach((v, r) => Q.forEach((q, c) => { const o = v < .5 ? lerp(-.6, .55, v / .45) + fold(q[4], 0)[0] : Math.max(fold(q[4], v)[0], fold(q[4], v * .5)[0] * .7) + 1.05 + v * .012; S.P.mitre(q[0] + q[2] * o, y1 - Math.max(0, v - .1), q[1] + q[3] * o, a3); P.push(a3.x, a3.y, a3.z); C.push(q[4] + S.i * 31, v, notch(q[4]));
      if (r && c && notch(q[4]) + notch(Q[c - 1][4]) > .02) { const k = r * n + c; I.push(k - n - 1, k - 1, k - n, k - n, k - 1, k); } }));
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('loc', new THREE.Float32BufferAttribute(C, 3)); b.setIndex(I); const f = new THREE.Mesh(b, mat); f.frustumCulled = false; f.renderOrder = 12; H.group.add(f); all.push(f); }
  return all;
}
export function sea(H) {
  const geo = sheet(), cell = v => Math.round(v / CELL) * CELL, cut = { value: 0 }, mk = (o, order = 11) => { const g = new THREE.Mesh(geo, top(o)); g.frustumCulled = false; g.renderOrder = order; return g; };
  // The camera cuts away whatever comes too close to it, and a sea that ended there would end in a
  // ruled line. Its last few metres are drawn in the pass that has no such limit, from exactly there.
  const near = { value: 1 }, foot = { value: 0 }, main = mk({ lo: cut, near }), wash = mk({ hi: cut, bed: foot, near }), brim = { value: new THREE.Vector4() }, side = { value: new THREE.Vector4() }, high = mk({ lo: cut, brim, side, solid: { value: 1 } }, 11.5); high.material.depthWrite = true;
  // Its bottom: too deep to see, so it's only the dark that everything else sinks into.
  const bed = new THREE.Mesh(new THREE.CircleGeometry(200, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...airUniforms(), near }, vertexShader: 'varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: AIR_GLSL + NOISE + MURK + 'uniform float near; void main(){ gl_FragColor = vec4(air(murk(13.), vWorld, length(vWorld - cameraPosition)), near); }' }));
  bed.frustumCulled = false; bed.renderOrder = 9; H.group.add(bed, main, high); high.visible = false;
  // The next sea lies higher, and what you see of it from down here is what comes over its brim:
  // it bends, falls, tears into strands and goes into this one in a line of spray.
  const falls = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...airUniforms(), gulp: SEA.gulp, sea: SEA.y }, vertexShader: `uniform float uTime, gulp; attribute vec3 loc; varying vec3 vWorld, vL; ${WAVE} void main(){ vL = loc; vec4 w = modelMatrix * vec4(position, 1.); w.y += swell(w.xz).x * exp(-loc.y * 1.5); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: AIR_GLSL + NOISE + `varying vec3 vL; uniform float sea;
      void main(){ float x = vL.x, y = vL.y, t = uTime, v = sqrt(y * 1.6 + .4), end = max(0., vWorld.y - sea);
        float broad = (ns(vec2(x * .45, 2.)) * .6 + ns(vec2(x * 1.3, 5.)) * .4) * .55 + .5 * smoothstep(.15, .8, vL.z), a = ns(vec2(x * 1.9, v * 1.9 - t * 1.7)), b = ns(vec2(x * 6.5, v * 2.1 - t * 2.4)), c = ns(vec2(x * 15., v * 2.6 - t * 3.4));
        float body = smoothstep(.1 + .42 * smoothstep(.5, 9., y), .72, broad * .75 + a * .38 + .22 * exp(-y * .7)), thread = smoothstep(.62, .95, b * .6 + c * .5);
        vec3 col = mix(vec3(.10, .045, .004), vec3(.42, .20, .018), a * .7 + b * .3) * mix(1.3, .5, smoothstep(0., 12., y)); col += vec3(.95, .54, .15) * thread * (.2 + .6 * exp(-y * .14));
        float spray = exp(-end * .9) * (.6 + .7 * ns(vec2(x * 1.7, end * 1.2 + t * 1.3))); col = mix(col, vec3(.62, .40, .15), clamp(spray, 0., .8));
        float al = (clamp(body * .9 + thread * .5, 0., .95) + spray * .8) * smoothstep(.02, .35, vL.z); al *= smoothstep(-.02, .25, y + .2) * step(sea - .1, vWorld.y); if (al < .015) discard; gl_FragColor = vec4(air(col, vWorld, length(vWorld - cameraPosition)), min(al, .97)); }` });
  H.basins = H.stages.map((S, i) => { const L = H.level.faces, n = L[i + 1]; if (!n || S.set === 'gullet' && 0) return null; const wet = n.set !== 'gullet'; return basin(H, S, H.level.pools[i].rest, wet ? n.acid : n.y0 + 42, wet, falls); });
  const at = new THREE.Vector3();
  return { move(run, cam, i, show) {
    const L = run.level, y = L.pools[i].y - .5 * SEA.gulp.value, x = cell(cam.look.x), z = cell(cam.look.z); SEA.y.value = wallUniforms.uWall.value.x = y; for (const g of [main, wash]) g.position.set(x, y, z); bed.position.set(cam.look.x, y - 13, cam.look.z); cut.value = cam.c.near + .02; foot.value = y - 13; 
    if (!wash.parent) H.front?.add(wash);
    // The next one up: a sheet behind that rim. Only ever the next, and only from this side of the corner.
    H.basins.forEach((l, k) => { if (l) for (const m of l) m.visible = show || k === i; }); const n = H.basins[i] && H.basins[i].length > 1 ? H.stages[i] : null; high.visible = show || !!n;
    if (n) { high.position.set(x, L.pools[i + 1].y - .02, z); n.world(0, 0, 0).toArray(tmp); const s = Math.sin(n.th), c = Math.cos(n.th), X = n.w + .5; brim.value.set(s, c, tmp[0] * s + tmp[2] * c + FACE - .9, -1e6);
      // its left bank runs back at a slant: the line through (X + 1.6, -10) and (X + 30, -150)
      const ux = -140, ud = -28.4, l = Math.hypot(ux, ud), nx = ux / l, nd = -ud / l * -1; const wx = nx * c + nd * s, wz = -nx * s + nd * c, px = tmp[0] + (X + 2.4) * c - 10 * s, pz = tmp[2] - (X + 2.4) * s - 10 * c; side.value.set(wx, wz, wx * px + wz * pz, 0); }
  } };
}
const tmp = [0, 0, 0];

// Where it touches something: a soft bright skirt on the surface, with rings running outwards.
// list: [stage, x, d, half width, half depth]; two equal halves mean round.
export const lather = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...airUniforms(), gulp: SEA.gulp }, vertexShader: `uniform float gulp, uTime; attribute vec4 loc; varying vec4 vL; varying vec3 vWorld; ${WAVE} void main(){ vL = loc; vec4 w = modelMatrix * vec4(position, 1.); w.y += swell(w.xz).x + .045; vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: AIR_GLSL + NOISE + `varying vec4 vL;
    float froth(vec2 p, float rate){ float m = 1., e = 0.; vec2 i = floor(p), f = fract(p); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); float h = h1(i + o), ph = fract(uTime * rate * (.5 + h) + h * 7.); vec2 c = o + .5 + .36 * vec2(sin(h * 40.), cos(h * 57.)) - f; float r = length(c), R = .52 * smoothstep(0., .8, ph) * (1. - step(.9, ph)); if (r < R) { float u = r / R; e = max(e, .25 + .75 * u * u * u); } } return e; }
    void main(){ float n = ns(vWorld.xz * 2.4 + vec2(uTime * .25, uTime * .1)), big = step(4., vL.w), rr = abs(vL.z - vL.w) < .01 ? vL.z : min(mix(.55, 1.7, big), min(vL.z, vL.w)), d = length(max(abs(vL.xy) - vL.zw + rr, 0.)) - rr + (ns(vWorld.xz * .9 + 7.) - .5) * mix(.5, 1.1, big) + big * (ns(vWorld.xz * .33 + 3.) - .28) * 1.8, q = max(d, 0.);
      float f = max(froth(vWorld.xz * 3.1, .55), .8 * froth(vWorld.xz * 6.7 + 3., .9)), reach = smoothstep(1.15, .0, d + (n - .5) * 1.3) * smoothstep(-.7, -.05, d), a = reach * (.30 + .70 * f);
      a += .22 * smoothstep(.62, 1., sin(q * 6.5 - uTime * 2. + n * 1.6)) * exp(-q * 1.3) * smoothstep(1.7, 1.1, q); float hot = smoothstep(.5, .0, d) * smoothstep(-.6, -.05, d);
      vec3 c = mix(vec3(.34, .165, .010), vec3(1.12, .69, .20), f * f) + vec3(.60, .30, .02) * hot * (.6 + .4 * n); if (a < .02) discard; gl_FragColor = vec4(air(c, vWorld, length(vWorld - cameraPosition)), min(1., a)); }` });
export function skirt(H, list, mat) {
  const P = [], C = [], I = [], a = new THREE.Vector3(); for (const [S, x, d, hw, hd] of list) { const b = P.length / 3, nx = Math.max(4, Math.ceil(hw * 1.4)), ny = Math.max(4, Math.ceil(hd * 1.6)); for (let r = 0; r <= ny; r++) for (let c = 0; c <= nx; c++) { const u = lerp(-hw - 1.8, hw + 1.8, c / nx), v = lerp(hd + 1.8, -hd - 1.8, r / ny); S.P.mitre(x + u, 0, d + v, a); P.push(a.x, a.y, a.z); C.push(u, v, hw, hd); if (r && c) { const k = b + r * (nx + 1) + c; I.push(k - nx - 2, k - 1, k - nx - 1, k - nx - 1, k - 1, k); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('loc', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 13; return m;
}

// It steams, and it spits. One mesh to a stage, everything about it worked out on the graphics card.
// list: [stage x, d, half width]: things it's working on. between them it only smokes a little.
export function fumes(H, S, list, o = {}) {
  const r = S.r, P = [], C = [], I = [], a = new THREE.Vector3(), put = (x, d, kind, size) => { S.P.mitre(x, 0, d, a); const b = P.length / 3, z = r.next(); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(a.x, a.y, a.z); C.push(u, v, z, kind + size); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  for (const [x, d, w] of list) { for (let i = 0; i < 1.5 + w * .8; i++) put(x + r.range(-w, w), d + r.range(-1, 1.6), 0, r.range(.45, .95)); for (let i = 0; i < 3 + w * 2.2; i++) put(x + r.range(-w - .3, w + .3), d + r.range(-.4, .6) + (d > -4 ? 1.4 : .8), 1, r.range(.2, .9)); }
  for (let i = 0; i < (o.open ?? 16); i++) put(r.range(-8, S.w + 8), -r.range(6, 46), 0, r.range(.6, .99));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('loc', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, FUME ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...airUniforms(), sea: SEA.y, gulp: SEA.gulp }, vertexShader: `attribute vec4 loc; uniform float uTime, sea, gulp; varying vec4 q; varying vec3 vWorld;
      void main(){ float kind = floor(loc.w), s = fract(loc.w), z = loc.z; vec3 w = vec3(position.x, sea, position.z); float ph, k; vec2 c = loc.xy;
        if (kind < .5) { float T = 5. + 4. * z; ph = fract(uTime / T + z * 13.); k = s * mix(.7, 3.3, sqrt(ph)); w.y += .1 + ph * (2. + 6. * s) + k * .6; w.xz += vec2(.9, .3) * (sin(uTime * .3 + z * 30.) * .6 + ph * 1.6); q.w = s * smoothstep(0., .14, ph) * pow(1. - ph, 1.4); }
        else { float T = .55 + .5 * s, at = uTime / (T * (2.2 + 2. * z)) + z * 17.; ph = fract(at) * (2.2 + 2. * z); float n = floor(at), j = fract(sin(n * 12.9 + z * 78.) * 43758.5); float tt = ph * T, v = 2.4 + 3.6 * j * (1. + max(0., gulp)); w.y += v * tt - 9. * tt * tt; w.xz += (vec2(j, fract(j * 7.)) - .5) * (1.2 + 1.6 * tt); k = .035 + .05 * s; q.w = step(ph, 1.) * step(sea - .05, w.y); }
        q.xy = c; q.z = z * 40. + kind * 100.; vWorld = w; vec4 e = viewMatrix * vec4(w, 1.); e.xy += c * k; gl_Position = projectionMatrix * e; }`,
    fragmentShader: AIR_GLSL + NOISE + `varying vec4 q; void main(){ float r = length(q.xy); if (r > 1. || q.w < .01) discard; if (q.z > 99.) { gl_FragColor = vec4(air(mix(vec3(1.15, .84, .26), vec3(.7, .42, .03), r), vWorld, length(vWorld - cameraPosition)), q.w * smoothstep(1., .6, r)); return; }
      vec2 p = q.xy * 1.5 + q.z; float t = uTime, n = ns(p + vec2(0., -t * .35)) * .6 + ns(p * 2.4 + vec2(t * .15, -t * .6)) * .4, a = smoothstep(.25, .85, n + .45 * (1. - r)) * (1. - r * r) * q.w; gl_FragColor = vec4(air(mix(vec3(.50, .31, .08), vec3(.92, .64, .25), n), vWorld, length(vWorld - cameraPosition)), a * .60); }` }));
  m.frustumCulled = false; m.renderOrder = 14; H.group.add(m); return m;
}
let FUME = null;

// A wall that acid runs down holds nobody. So you can see it run, all the way: a skin of it, always moving.
export function running(H, S, list) {
  const P = [], C = [], I = [], a = new THREE.Vector3(); for (const [x0, x1, y0, y1, at, calm = 0] of list) { const nx = Math.max(2, Math.ceil((x1 - x0) / .45)), V = Math.max(2, Math.ceil((y1 - y0) / 1.2)), b = P.length / 3;
    for (let r = 0; r <= V; r++) for (let c = 0; c <= nx; c++) { const u = c / nx, x = lerp(x0, x1, u), y = lerp(y1, y0, r / V), [px, pd] = at(x, y); S.P.mitre(px, y, pd, a); P.push(a.x, a.y, a.z); C.push(x, y1 - y, Math.min(u, 1 - u) * (x1 - x0) + calm, y - y0); if (r && c) { const k = b + r * (nx + 1) + c; I.push(k - nx - 2, k - 1, k - nx - 1, k - nx - 1, k - 1, k); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('loc', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, SLICK ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...airUniforms() }, vertexShader: 'attribute vec4 loc; varying vec4 q; varying vec3 vWorld; void main(){ q = loc; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; w.xyz += normalize(cameraPosition - w.xyz) * .4; gl_Position = projectionMatrix * viewMatrix * w; }',   /* a little nearer: the folds under it are finer than it is and came through in black chips */
    fragmentShader: AIR_GLSL + NOISE + `varying vec4 q; void main(){ float x = q.x * 1.0 + .25 * sin(q.y * .5 + q.x), y = q.y, t = uTime, edge = smoothstep(1.5, .15, q.z);
      float lane = ns(vec2(x * 1.7, y * .10)), run = ns(vec2(x * 3.6, y * .55 - t * 1.5)), thin = ns(vec2(x * 11., y * .8 - t * 2.4)), bead = ns(vec2(x * 7., y * 1.7 - t * 3.3));
      float body = smoothstep(.62 - .34 * edge, .95 - .2 * edge, lane * .55 + run * .5), line = smoothstep(.66, .9, thin * .62 + lane * .42) * (.35 + .65 * bead);
      vec3 c = mix(vec3(.15, .066, .004), vec3(.60, .28, .025), body) + vec3(1.1, .64, .17) * line; float a = clamp(body * .72 + line * .8, 0., .92) * smoothstep(0., 1.8, y - 3.4 * ns(vec2(x * 1.5, 7.3))) * smoothstep(-.1, .5, q.w) * (.35 + .65 * edge); if (a < .02) discard;
      gl_FragColor = vec4(air(c, vWorld, length(vWorld - cameraPosition)), a); }` }));
  m.frustumCulled = false; m.renderOrder = 10; H.group.add(m); return m;
}
let SLICK = null;
