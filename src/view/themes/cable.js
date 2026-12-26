import { THREE, U, AIR_GLSL, airUniforms } from '../shared.js';
import { THEMES } from '../hull.js';
import { MOODS } from '../sky.js';
import { WARM, RED } from '../mesher.js';
import { surface } from '../materials.js';
import { when } from '../events.js';
import { Arms, Flock, free } from '../arm.js';
import { Rng, lerp, clamp, smooth, damp } from '../../core/math.js';
import { FALL } from '../../sim/bosses/grip.js';
import { line } from '../../sim/arm.js';
import { drawStrikes } from '../foes/rod.js';
import { whirl, fresh, ROUND } from '../whirl.js';

// FIVE. A cable from a storm into space, and round it the arms of something that is climbing it.
// The path runs round it at 26 metres. The cable itself is thinner than that: strands, steel
// rings on spokes, and on both sides of it the storm.
MOODS.cable = { sky: 'sky_tower', near: '#0d2f3b', far: '#2f7683', glow: '#a8602f', key: '#ffcf9c', keyP: 3, hemi: ['#6fb6c2', '#4a3426'], hemiP: 2.1, rim: '#6fd4e0', rain: 0, wet: .7, fog: [24, 205, .9], expo: 1.34, inside: true };
const AMBER = [1, .52, .14], WINDOW = [.8, .44, .15], STEEL = [.78, .95, 1.05];
const V3 = THREE.Vector3, AXIS = -26.38, R = 17, TURN = 24, N = 20;   // the pattern of the cable repeats every TURN metres: so do its rings

// The numbers: as tall as a house, white, and most of the paint is gone. They're on the wires themselves,
// so the shader of the strands knows where the next one is: [angle, height above the middle of what's drawn, which one].
const MARK = { value: new V3(0, 1e6, 9) };
function digits() {
  const c = document.createElement('canvas'), g = c.getContext('2d'), r = new Rng(31); c.width = 1280; c.height = 768; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 330px "Hull Plate", "Arial Black", Impact, sans-serif';
  for (let i = 0; i < 10; i++) { g.save(); g.translate(i % 5 * 256 + 128, Math.floor(i / 5) * 384 + 200); g.scale(Math.min(1, 226 / g.measureText(String(i)).width), 1.06); g.fillText(String(i), 0, 0); g.restore(); }
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2400; i++) { g.globalAlpha = r.range(.15, .9); const h = r.next() ** 3 * 60 + 3; g.fillRect(r.range(0, 1280), r.range(0, 768), r.range(1, 7), h); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
// On the way up he goes past it at 250 metres a second, and everything on this tower comes again every 24 metres: ten times a second light and dark, more than
// some people's eyes and heads can stand (hb-llrs). A real eye wouldn't see it either. So the faster he goes, the more all of it runs together into long upright
// streaks in one calm tone, which depend only on the angle and so stand still; and what sticks out (sink) slides into the wall. The big numbers stay: they're the way to tell how high he is.
const FAST = { value: 0 }, SUNNY = { value: 0 };
function run(s, sink, keep = '0.') {
  s.uniforms.uFast = FAST; s.uniforms.uSunny = SUNNY;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFast; varying vec3 vAt, vAxis;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${sink ? 'transformed.xz *= mix(1., .70, uFast);' : ''} vAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz; vAxis = (modelMatrix * instanceMatrix * vec4(0., transformed.y, 0., 1.)).xyz;`);
  // b: how far beside the axis the line of sight goes past, -1 to 1. So every part has the same tone at the same place, and nothing on the column has an edge of its own.
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFast, uSunny; varying vec3 vAt, vAxis;').replace('#include <opaque_fragment>', `if (uFast > 0.) { vec2 sd = normalize(vAt.xz - cameraPosition.xz), to = vAxis.xz - cameraPosition.xz; float b = clamp((to.x * sd.y - to.y * sd.x) / 17.4, -1., 1.), an = asin(b), fc = sqrt(1. - b * b);
      float ln = .70 + .18 * sin(an * 47. + 2. * sin(an * 15.)) + .14 * sin(an * 118. + sin(an * 37.)) + .10 * sin(an * 263.), br = pow(.5 + .5 * sin(an * 29. + 1.6 * sin(an * 6.)), 9.) * (.7 + .3 * sin(an * 190.)) + .5 * pow(.5 + .5 * sin(an * 71. + 2.), 14.);
      vec3 ev = mix(vec3(.028, .042, .047), vec3(.115, .100, .076), uSunny) * ln + mix(vec3(.28, .235, .14), vec3(.31, .265, .18), uSunny) * br; outgoingLight = mix(outgoingLight, ev * (.05 + 1.05 * fc * fc), uFast * (1. - ${keep})); }
    #include <opaque_fragment>`);
}
// The same material, but it runs together at speed.
function running(H, sink) {
  const own = {}; for (const k of ['plate_dark', 'bronze', 'dark', 'glow', 'lamp']) { const b = H.mats.get(k); if (!b) continue; const deep = sink || k === 'glow' || k === 'lamp', m = b.clone(), key = b.customProgramCacheKey?.bind(b); m.onBeforeCompile = (s, g) => { b.onBeforeCompile(s, g); run(s, deep); }; m.customProgramCacheKey = () => (key ? key() : '') + ' runs' + deep; own[k] = m; } return own;
}
function wireSkin(H) {
  const b = H.mats.get('wire'), m = surface(new THREE.MeshStandardMaterial({ map: b.map, normalMap: b.normalMap, roughnessMap: b.roughnessMap, vertexColors: true, roughness: 1, metalness: 1, normalScale: b.normalScale })), was = m.onBeforeCompile, num = { value: H.number = digits() };
  m.onBeforeCompile = s => { was(s); run(s, false, 'min(1., nk * 1.2)'); s.uniforms.uMark = MARK; s.uniforms.uNum = num;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCol = (instanceMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uMark; uniform sampler2D uNum; varying vec3 vCol; float nk = 0.;').replace('#include <lights_physical_fragment>', `{ vec2 q = vec2((atan(vCol.x, vCol.z) - uMark.x) / 1.02, (vCol.y - uMark.y) / 24.) + .5; if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { float i = floor(uMark.z + .5); vec2 u = vec2((mod(i, 5.) + q.x) / 5., 1. - (floor(i / 5.) + 1. - q.y) / 2.);
        float k = texture2D(uNum, u).a * smoothstep(.12, .5, pk.b) * smoothstep(14.8, 15.8, length(vCol.xz)); nk = k; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .76, .66) * (.55 + .5 * pk.b), k * .95); roughnessFactor = mix(roughnessFactor, .8, k); metalnessFactor *= 1. - k; } }
      #include <lights_physical_fragment>`); };
  m.customProgramCacheKey = () => 'cable wire'; return m;
}
// The strands, one turn of them. They're drawn over and over, and always lie round the camera.
function strands(H, col, count) {
  const m = free(), rc = 14.7, rs = 2.36, W = 10, J = W * 2, I = 8;      // the wires of a strand turn the other way
  for (let s = 0; s < N; s++) {
    const at = i => (s + 2 * i / I) / N * 6.2832, f = (i, j) => at(i) + (j / J - i / I * 4 / W) * 6.2832;
    m.grid('wire', Array.from({ length: I + 1 }, (_, i) => Array.from({ length: J + 1 }, (_, j) => { const r = rs * (j % 2 ? 1.05 : .97), a = at(i), q = f(i, j); return [Math.sin(a) * rc + Math.sin(q) * r, i / I * TURN, Math.cos(a) * rc + Math.cos(q) * r]; })),
      { wrap: true, uv: (i, j) => [(j / J * W + s * 3) / 8, i / I * 3 + s * .37], shade: (i, j) => 1.5 * lerp(.12, 1, smooth(-.05, .75, Math.cos(f(i, j) - at(i)))) });
  }
  m.lathe('dark', [[14, 0], [14, TURN]], 40, { axis: 'y' }); again(H, col, m, count, 0, { ...running(H, false), wire: wireSkin(H) });
}
// One piece of the cable, over and over.
function again(H, col, m, count, y, own = {}) {
  const g = m.build({ get: k => own[k] || H.mats.get(k) }, { cast: false }), M = new THREE.Matrix4(), half = count >> 1;
  for (const q of g.children) { const i = new THREE.InstancedMesh(q.geometry, q.material, count); for (let k = 0; k < count; k++) i.setMatrixAt(k, M.makeTranslation(0, (k - half) * TURN + y, 0)); i.frustumCulled = false; i.receiveShadow = q.receiveShadow; col.add(i); }
}
// Up the side of it runs the shaft of the lift, and somebody still pays for the light. Three of them, so there's one on every side you look from.
const SHAFT = [-1, 3, 7].map(k => k * Math.PI / 6);
function shafts(H, col, count) {
  const m = free(), r = new Rng(23);
  for (const a of SHAFT) { m.at(Math.sin(a) * 17, 0, Math.cos(a) * 17, 0, 1, a); m.box('plate_dark', -1.9, 0, -4, 1.9, TURN, .7, .14, { tint: 1.25 }); for (const s of [-1, 1]) { m.box('bronze', s * 1.9 - .22, 0, -2, s * 1.9 + .22, TURN, .95, .06, { tint: .8 }); }
    for (let y = 1; y < TURN; y += 4) { m.box('plate_dark', -2.2, y - .22, -1, 2.2, y + .22, 1.02, .06, { tint: 1.6 }); for (const s of [-1, 1]) m.bolt(s * 1.5, y, 1.02, .13); }
    for (let k = 0; k < 6; k++) { const y = 1.7 + k * 4, on = r.chance(.8); for (let i = 0; i < 4; i++) if (on) m.lamp(0, y + i * .72, .74, .95, .42, WINDOW, r.range(.4, .95)); m.box('bronze', -.75, y - .45, .6, .75, y - .33, .86, .03); }
    m.tube('plate_dark', [[2.7, 0, .1], [2.7, TURN, .1]], .28, 7, { hue: [1.3, 1.2, 1.1] }); m.tube('bronze', [[-2.6, 0, .1], [-2.6, TURN, .1]], .16, 6); }
  m.at(0, 0, 0); again(H, col, m, count, 0, running(H, false));
}
// The rings. They pass 4 metres behind the road, and as long as they had a level top and an edge people jumped for them (three falls in two
// playtests). So they're eaves: steep, seams running down, no edge at the top. Nobody wants to stand on that.
function rings(H, col, count) {
  const m = free(), prof = [[18, -.4], [21.6, -1.3], [22.4, -1.15], [22.4, -.8], [19.6, 2.55], [18, 2.6]];
  m.lathe('plate_dark', prof, 60, { axis: 'y', shade: () => 1.2 }); m.lathe('bronze', [[22.3, -1.3], [22.62, -1.3], [22.62, -1.08], [22.3, -1.08]], 60, { axis: 'y', tint: .6 });
  for (let i = 0; i < 60; i++) { const a = (i + .5) / 60 * 6.2832, x = Math.sin(a), z = Math.cos(a); m.tube('plate_dark', [[x * 22.46, -.82, z * 22.46], [x * 21, .9, z * 21], [x * 19.6, 2.59, z * 19.6]], .085, 5, { tint: 1.7 }); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; m.at(Math.sin(a) * 22.3, 0, Math.cos(a) * 22.3, 0, 1, a); m.box('dark', -.42, -.72, -1.7, .42, .58, .05, .06); m.poly('plate_dark', [[-.56, .56, .2], [.56, .56, .2], [.56, .86, -1.9], [-.56, .86, -1.9]], { tint: 1.4 }); m.lamp(0, -.06, .07, .42, .8, AMBER, 2.3); } m.at(0, 0, 0);
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832; m.at(0, 0, 0, 0, 1, a); m.box('plate_dark', -.5, -.7, 15, .5, .7, 21, .1, { tint: 1.1 }); } m.at(0, 0, 0);
  again(H, col, m, count, 9, running(H, true));
}

// ---- the storm -----------------------------------------------------------------
// Everything out there is a painting, and only light moves in it: a flash has a place, and what
// lies round that place is lit from the inside. speed: how fast it all goes up past us.
const UN = { value: new THREE.Matrix3() }, TURNED = { value: new THREE.Matrix3() };   // back out of the turn the world is in, and into it
// How fast the world is turning. A sky that sweeps past is a blur, and it has to be: sharp clouds racing by one spot are light, dark, light, dark, more often than eyes are allowed to be shown.
const SMEAR = { value: 0 };
const LIT = { value: new THREE.Vector4(0, 0, 0, 1) };   // where the flash is: azimuth, height, strength
function storm(H) {
  const sky = H.view.sky, g = new THREE.Group(), r = new Rng(17), SH = { value: 0 }, HIGH = { value: 0 }; H.group.add(g);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(560, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: sky.map('sky_tower') }, t2: { value: sky.map('sky_dawn') }, lit: LIT, un: UN, down: SH, high: HIGH, flash: U.flash, smear: SMEAR },
    vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: `varying vec3 w; uniform mat3 un; uniform sampler2D t, t2; uniform vec4 lit; uniform float down, high, flash, smear;
      void main(){ vec3 r = un * (w - cameraPosition); float e = r.y / max(length(r.xz), .001), a = atan(r.x, -r.z); vec2 q = vec2(a / 3.14159 + .18, clamp(.47 + e * .66 - down, .004, .996));
        vec3 c = texture2D(t, q, -1. + smear).rgb; float top = smoothstep(.42, .85, e); if (top > 0.) { vec2 z = r.xz / r.y * .3; c = mix(c, texture2D(t, vec2(.62, .56) + mat2(.8, -.6, .6, .8) * z, smear).rgb * mix(.9, .55, smoothstep(1., 5., e)), top); } c = c * c * .55 + c * .62; float da = abs(mod(a - lit.x + 3.14159, 6.28318) - 3.14159), d = length(vec2(da, (e - lit.y) * 1.3));
        c += (c * 2.6 + vec3(.05, .09, .1)) * lit.z * exp(-d * d * 7.); c *= 1. + flash * .25; if (high > 0.) c = mix(c, texture2D(t2, vec2(a / 3.14159 + .1, clamp(.44 + e * .62, .004, .996)), -1.).rgb * 1.1, smoothstep(0., 1., high * 1.5 - .5 + (e + .3) * .6)); gl_FragColor = vec4(c * 1.25, 1.); }` }));
  dome.renderOrder = -10; dome.frustumCulled = false; g.add(dome);
  const FRAG = AIR_GLSL + `varying vec2 v; varying float az; uniform sampler2D t; uniform float op, haze; uniform vec3 tint; uniform vec4 lit;
    void main(){ vec4 c = texture2D(t, v); if (c.a < .01) discard; float l = dot(c.rgb, vec3(.3, .5, .2)); c.rgb = mix(c.rgb * tint, uFogFar * .75, haze);
      float da = abs(mod(az - lit.x + 3.14159, 6.28318) - 3.14159), k = lit.z * exp(-da * da * 9.) * smoothstep(.62, .05, length((v - vec2(.45, .5)) * vec2(1., .9))); c.rgb += mix(vec3(.22, .5, .55), vec3(.75, .95, 1.), l * 1.6) * k * (.25 + 1.5 * l);
      gl_FragColor = vec4(c.rgb, c.a * op); }`;
  const cards = [], put = (R, w, o) => {
    const k = r.pick(['cloud_2', 'cloud_4', 'cloud_2', 'cloud_1']), asp = { cloud_1: .3, cloud_2: .42, cloud_4: .3 }[k], m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * asp), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { t: { value: sky.map(k) }, op: { value: o.op }, haze: { value: o.haze }, tint: { value: new THREE.Color(o.tint) }, lit: LIT, un: UN, ...airUniforms() }, vertexShader: 'uniform mat3 un; varying vec2 v; varying vec3 vWorld; varying float az; void main(){ v = uv; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; vec3 r = un * (w.xyz - cameraPosition); az = atan(r.x, -r.z); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: FRAG }));
    m.renderOrder = -9 + (400 - R) / 500; g.add(m); if (r.chance(.5)) m.scale.x = -1; cards.push({ m, R, a: r.range(0, 6.283), y: r.range(-1, 1), span: R * .42 + 30, drift: r.range(.4, 1.6) * r.sign(), op: o.op, near: !!o.near });
  };
  for (let i = 0; i < 12; i++) put(r.range(240, 340), r.range(170, 260), { op: .95, haze: .34, tint: '#5f97a0' });
  for (let i = 0; i < 11; i++) put(r.range(120, 190), r.range(100, 160), { op: .92, haze: .14, tint: '#3c6d78' });
  for (let i = 0; i < 7; i++) put(r.range(84, 100), r.range(60, 90), { op: .8, haze: 0, tint: '#234750' });
  for (let i = 0; i < 10; i++) put(r.range(24, 40), r.range(34, 60), { op: .27, haze: .1, tint: '#7fb4ba', near: true });   // torn off, and right in front of us. Only while everything falls
  let deep = 0;
  H.live.push((run, t, dt, cam) => {
    sky.dome.visible = false; const p = cam.c.position, v = H.speed; g.position.copy(H.off).negate(); dome.position.set(p.x, cam.y, p.z);
    const up = clamp((-H.off.y - 110) / 230, 0, 1); if (up !== H.high) { H.high = HIGH.value = up; const m = MOODS.cable, D = MOODS.dawn; sky.key.color.set(m.key).lerp(ONE.set(D.key), up); sky.hemi.color.set(m.hemi[0]).lerp(ONE.set('#cfd8c8'), up); sky.hemi.groundColor.set(m.hemi[1]).lerp(ONE.set('#8a6a48'), up); sky.fill.color.set('#8cc8d0').lerp(ONE.set('#ffe0b0'), up); U.rim.value.set(m.rim).lerp(ONE.set(D.rim), up); } SH.value = clamp((cam.y - 70) * -.0011 + H.off.y * .00008, -.2, .3);
    for (const c of cards) { c.a += c.drift * dt / c.R; c.y += v * (1 - .82 * FAST.value) * dt / c.span; if (c.y > 1) { c.y -= 2; if (v > 5) c.a = Math.random() * 6.283; } else if (c.y < -1) c.y += 2;
      const e = c.m; e.visible = !c.near || Math.abs(v) > 8 && FAST.value < .98; if (!e.visible) continue; e.position.set(cam.look.x + Math.cos(c.a) * c.R, cam.y + c.y * c.span, cam.look.z + Math.sin(c.a) * c.R); e.rotation.y = Math.atan2(p.x - e.position.x, p.z - e.position.z); const far = Math.hypot(p.x - e.position.x, p.z - e.position.z); /* thinner and gone before it's right at the lens: a few of those fill the whole screen, one behind the other */ e.material.uniforms.op.value = (c.near ? 1 - FAST.value : 1) * c.op * smooth(c.near ? 6 : 14, c.near ? 20 : 42, far) * smooth(1, .72, Math.abs(c.y)) * (c.near ? clamp((Math.abs(v) - 8) / 20, 0, 1) * clamp((34 - cam.view) / 9, 0, 1) : 1) * (1 - .8 * HIGH.value); e.visible = e.material.uniforms.op.value > .01; }
  });
  // Lightning: every few seconds, somewhere behind it all.
  const bolt = { n: 0, t: 9, P: Array.from({ length: 40 }, () => [new V3(), new V3(), 0]), wait: 3 };
  const strike = H.strike = (cam, big = 1) => {
    if (bolt.t < 1) return;      // never two within a second: a whole sky going light and dark that often can harm people
    const az = Math.PI - cam.head + (Math.random() - .5) * .95, e0 = .05 + Math.random() * .3, p = cam.c.position, R = 260, at = (a, e, out) => out.set(p.x + Math.sin(a) * R, p.y + e * R, p.z - Math.cos(a) * R);
    LIT.value.set(az, e0, big, 0); bolt.t = 0; bolt.n = 0; sky.strike = .5; sky.onBolt?.(); if (Math.random() < .3) return;     // sometimes only the cloud lights up
    const walk = (a, e, n, w) => { let da = (Math.random() - .5) * .03; for (let i = 0; i < n && bolt.n < 40; i++) { const q = bolt.P[bolt.n++]; at(a, e, q[0]); da = da * .5 + (Math.random() - .5) * .045; a += da; e -= .02 + Math.random() * .02; at(a, e, q[1]); q[2] = w; if (w > .6 && Math.random() < .2) walk(a, e, 4 + Math.random() * 4 | 0, w * .45); } };
    walk(az, e0 + .08, 14, 1.1);
  };
  H.live.push((run, t, dt, cam) => {
    bolt.t += dt; bolt.wait -= dt; if (bolt.wait < 0 && !H.high) { bolt.wait = 5 + Math.random() * 7; strike(cam); }
    const s = bolt.t, k = s < .05 ? s / .05 : Math.exp(-(s - .05) * 2.4); LIT.value.z = s < 3 ? k : 0;      /* one stroke that dies away. Twice up and down would be more than the eye should be shown in a second */
    if (s < .3) for (let i = 0; i < bolt.n; i++) { const q = bolt.P[i]; H.view.draw.worldStreak(H.turnAt(ta.copy(q[0])), H.turnAt(tb.copy(q[1])), q[2] * .9, q[2] * .8, BOLT, k, 7); }
  });
}
const ta = new V3(), tb = new V3(), BOLT = [2.2, 3, 3.4], ONE = new THREE.Color();

// Rain. off: how far it has come down past us, rel: how fast. When we fall faster than it does, it goes up; and once it stands still.
function rain(H) {
  const n = 2300, r = new Rng(4), pos = new Float32Array(n * 6), k = new Float32Array(n * 4), u = { off: { value: 0 }, rel: { value: -26 }, at: { value: new V3() }, turn: TURNED, lit: U.flash, fast: FAST };
  for (let i = 0; i < n; i++) { const x = r.range(-1, 1), y = r.next(), z = r.range(-1, 1), v = r.range(.85, 1.2); pos.set([x, y, z, x, y, z], i * 6); k.set([v, 0, v, 1], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 2));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `attribute vec2 k; uniform float off, rel; uniform vec3 at; uniform mat3 turn; varying float a; void main(){ vec3 b = vec3(48., 60., 24.); vec3 p = position; p.y = fract(p.y + off * k.x / b.y); p = vec3(p.x * b.x, (p.y - .5) * b.y, p.z * b.z - 4.);
      float l = rel * .048, s = max(abs(l), .16) * (l < 0. ? -1. : 1.), slant = .17 * clamp(-rel / 26., -.3, 1.); p.x += -p.y * slant; if (k.y > .5) { p.y -= s; p.x += s * slant; } a = k.y * mix(2.6, 1., smoothstep(.0, .8, abs(l))); gl_Position = projectionMatrix * viewMatrix * vec4(at + turn * p, 1.); }`,
    fragmentShader: 'varying float a; uniform float lit, fast; void main(){ gl_FragColor = vec4(vec3(.5, .74, .8) * (1. + lit * 3.), a * .16 * (1. - .62 * fast)); }' }));
  m.frustumCulled = false; H.group.add(m);
  H.live.push((run, t, dt, cam) => { const to = (H.speed - 26) * (1 - (H.quiet || 0)); u.rel.value = damp(u.rel.value, to, 6, dt); u.off.value = (u.off.value + u.rel.value * dt) % 6000; u.at.value.copy(cam.look); m.visible = !(H.high > .3); });
}

// ---- what people built on it -------------------------------------------------------
// Steel is gunmetal and brass, so that rust always means arm. The white edge is the same.
function deck(H, m, f) {
  const wide = f.x1 - f.x0, xs = H.cuts(f.x0, f.x1, 2.4), y = f.y0, F = 1.05, B = -3, r = new Rng(Math.floor(f.x0 * 7 + y * 13));
  for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1];
    m.poly('deck', [[a, y, F - .1], [b, y, F - .1], [b, y, B], [a, y, B]], { shade: [1.7, 1.7, .7, .7], hue: STEEL }); H.lip(m, a, b, y, F);
    m.poly('plate_dark', [[a, y - .52, F - .1], [b, y - .52, F - .1], [b, y - .07, F], [a, y - .07, F]], { tint: 2.3, hue: [1, 1.02, 1.05] }); m.poly('bronze', [[a, y - .62, F - .02], [b, y - .62, F - .02], [b, y - .5, F + .03], [a, y - .5, F + .03]], { tint: 1.5 });
    m.poly('plate_dark', [[a, y - .62, B], [b, y - .62, B], [b, y - .62, F - .02], [a, y - .62, F - .02]], { shade: [.4, .4, 1, 1] }); }
  for (const [x, s] of [[f.x0, -1], [f.x1, 1]]) { const q = [[x, y - .62, B], [x, y - .62, F], [x, y, F - .1], [x, y, B]]; m.poly('plate_dark', s < 0 ? q : q.reverse(), { tint: 1.5 }); }
  const n = Math.max(2, Math.round(wide / 2.6)); for (let i = 0; i < n; i++) { const x = lerp(f.x0 + .5, f.x1 - .5, i / (n - 1)); if (H.nearBend(x, .5)) continue; m.at(x, y, 0);
    m.tube('plate_dark', [[0, -.5, .6], [0, -1.5, -1.4], [0, -3.6, -4.6], [0, -4.2, -8.4]], .13, 6, { hue: [1.3, 1.35, 1.4] }); m.box('plate_dark', -.12, -.95, -8, .12, -.6, .7, .04, { tint: 1.5 }); for (const u of [-.3, .3]) m.bolt(u, -.3, F - .06, .055);
    if (i && i < n - 1 || n < 3 && !i) { m.box('dark', -.24, -.86, .3, .24, -.62, .8, .04); m.poly('glow', [[-.17, -.87, .36], [.17, -.87, .36], [.17, -.87, .74], [-.17, -.87, .74]], { hue: AMBER.map(c => c * 3) }); m.lamp(0, -.74, .81, .3, .12, AMBER, 2); H.lights.push([x, y - 1, .5]); } m.at(); }
  for (let i = 0; i < xs.length; i++) { m.at(xs[i], y, B + .25); m.tube('bronze', [[0, 0, 0], [0, 1.08, 0]], .04, 5); m.at(); } for (const h of [.56, 1.08]) m.tube('bronze', xs.map(x => [x, y + h, B + .25]), .035, 5);
}
// The rails the hooks hold on to: one under a piece of arm where it lies, one where it goes. And the big one on top.
function rail(H, m, x0, x1, y, r = .24, d = -.6) {
  const xs = H.cuts(x0, x1, 2.2); m.tube('plate_dark', xs.map(x => [x, y(x), d]), r, 9, { hue: [1.7, 1.75, 1.8] });
  for (let i = 0; i < xs.length; i++) { const x = xs[i]; if (H.nearBend(x, .3)) continue; m.at(x, y(x), d); m.lathe('bronze', [[r, -.2], [r * 1.45, -.15], [r * 1.45, .15], [r, .2]], 10, { axis: 'x', tint: 1.3 }); if (i % 3 === 1) m.tube('plate_dark', [[0, 0, -.1], [0, .1, -3], [0, .1, -8.6]], r * .7, 6, { hue: [1.1, 1.15, 1.2] }); m.at(); }
  for (const x of [x0, x1]) { m.at(x, y(x), d); m.lathe('bronze', [[0, -.24], [r * 1.5, -.2], [r * 1.5, .2], [0, .24]], 10, { axis: 'x', tint: 1.3 }); m.at(); }
}
// Something for one hand: a short grip on two struts, well behind the line he runs on. A long pipe there, left empty, looks like a road.
export const GRIPS = -2.05;
function grip(H, m, x, y) {
  const l = .82, r = .24; m.at(x, y(x), GRIPS); m.tube('plate_dark', [[-l, 0, 0], [0, 0, 0], [l, 0, 0]], r, 9, { hue: [1.7, 1.75, 1.8] });
  for (const s of [-1, 1]) { m.at(x + s * l, y(x), GRIPS); m.lathe('bronze', [[0, -.16], [r * 1.5, -.13], [r * 1.5, .13], [0, .16]], 10, { axis: 'x', tint: 1.1 }); m.tube('plate_dark', [[0, 0, -.1], [0, .18, -3], [0, .7, -8]], r * .75, 6, { hue: [1.1, 1.15, 1.2] }); } m.at();
}
function rails(H) {
  const L = H.level;
  for (const a of L.arms) for (const [x0, x1, up, o = {}] of a.go) { const m = H.batch(), u = lerp(x0, x1, .28) - 1, v = lerp(x0, x1, .72) + 1, at = d => x => line(x, a.n) + d - 3.95; if (o.numb) rail(H, m, u - .6, v + .6, at(8.2), .3, -3.15); else for (const k of [.28, .5, .72]) { const x = lerp(x0, x1, k); if (!o.tip) grip(H, m, x, at(0)); grip(H, m, x, at(Math.max(0, up))); } H.add(m); }
  // Over the last road: the ring they hang on, all five of them.
  const G = L.grip, m = H.batch(), y = G.y + 6.3, x0 = G.x0 - 1, x1 = G.x1 + 1; m.tube('plate_dark', H.cuts(x0, x1, 3).map(x => [x, y, -1.1]), .4, 10, { hue: [1.7, 1.75, 1.8] });
  m.box('plate_dark', x0 - 2, y - .95, -4.6, x1 + 2, y + 2, -1.9, .2, { tint: 1.7 }); for (const v of [-1.03, 2]) m.box('bronze', x0 - 2, y + v, -4.4, x1 + 2, y + v + .2, -1.7, .05, { tint: 1.1 });
  for (let x = x0, i = 0; x <= x1 + .1; x += 3, i++) { m.at(x, y, 0); m.box('plate_dark', -.22, -.3, -2.4, .22, 1.2, -.8, .06, { tint: 1.8 }); m.lathe('bronze', [[.4, -.22], [.55, -.17], [.55, .17], [.4, .22]].map(([a, b]) => [a, b]), 10, { axis: 'x' }); m.at(x, y, -1.1); m.lathe('bronze', [[.4, -.25], [.56, -.19], [.56, .19], [.4, .25]], 12, { axis: 'x', tint: 1.2 }); m.at(x + 1.5, y + 1.3, -1.9); m.bolt(-.6, 0, 0, .12); m.bolt(.6, 0, 0, .12); if (i % 2) { m.box('dark', -.4, -.26, 0, .4, .26, .1, .05); m.lamp(0, 0, .11, .62, .34, AMBER, 2.4); H.lights.push([x + 1.5, y + .6, -.8]); } m.at(); }
  for (const x of [x0 + 2, x1 - 2]) { m.at(x, y, 0); m.box('plate_dark', -.6, .6, -12, .6, 1.8, -4, .1, { tint: 1.2 }); m.at(); }
  H.add(m);
}
// The lift he came in, and leaves in. Brass, old, one lantern. It stands at the bottom until the end of the arm has got hold of it.
function cabin(H) {
  const g = new THREE.Group(), c = free(1.3), W = 2, T = 3.9, B = -2.7, F = .75;
  c.box('plate_dark', -W, -.5, B, W, -.02, F + .1, .12, { tint: 1.7 }); c.poly('deck', [[-W, 0, F], [W, 0, F], [W, 0, B], [-W, 0, B]], { shade: [1.6, 1.6, .9, .9], hue: STEEL }); c.poly('trim_long', [[-W, -.09, F + .12], [W, -.09, F + .12], [W, .01, F], [-W, .01, F]], { uv: [[0, .93], [.33, .93], [.33, 1], [0, 1]], tint: 2.6 });
  c.poly('painted', [[-W + .1, 0, B + .1], [W - .1, 0, B + .1], [W - .1, T, B + .1], [-W + .1, T, B + .1]], { hue: [1.5, 1, .62], shade: [.5, .5, 1.5, 1.5] }); for (let i = 0; i < 4; i++) { const x = -1.35 + i * .9; c.plate('bronze', [[x - .36, .3], [x + .36, .3], [x + .36, 1.5], [x - .36, 1.5]], B + .1, B + .2, .06, { tint: 1.1 }); c.plate('bronze', [[x - .36, 1.7], [x + .36, 1.7], [x + .36, 3.3], [x - .36, 3.3]], B + .1, B + .2, .06, { tint: 1.3 }); }
  for (const s of [-1, 1]) { const x = s * (W - .14); c.box('bronze', x - .16, 0, F - .34, x + .16, T, F + .08, .06, { tint: 1.35 }); c.box('plate_dark', x - .1, 0, B, x + .1, T, B + .3, .04, { tint: 1.5 }); for (const y of [1.1, 2.5]) c.tube('bronze', [[x, y, B + .2], [x, y, F - .2]], .05, 5); for (let k = 0; k < 5; k++) c.bolt(x, .35 + k * .8, F + .08, .06); c.at(x, T - .5, F); c.plate('bronze', s < 0 ? [[0, 0], [.7, .5], [0, .5]] : [[0, 0], [0, .5], [-.7, .5]], -.1, .06, .04, { tint: 1.3 }); c.at(0, 0, 0); }
  c.box('plate_dark', -W - .12, T, B, W + .12, T + .42, F + .18, .16, { tint: 1.7 }); c.box('bronze', -W - .18, T - .06, F - .1, W + .18, T + .08, F + .24, .04, { tint: 1.4 }); c.box('plate_dark', -1.2, T + .4, B + .4, 1.2, T + .75, .2, .12, { tint: 1.5 }); c.tube('bronze', [[-.5, T + .7, 0], [-.42, T + 1.15, 0], [0, T + 1.32, 0], [.42, T + 1.15, 0], [.5, T + .7, 0]], .11, 8);
  c.box('bronze', -.07, T - .34, -.3, .07, T, -.16, .02); g.add(c.build(H.mats));
  const l = free(1); l.lathe('bronze', [[.24, -.42], [.27, -.32], [.18, -.28]], 10, { axis: 'y', tint: 1.3 }); l.lathe('bronze', [[.19, .16], [.28, .2], [.12, .36], [.04, .4]], 10, { axis: 'y', tint: 1.3 }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .5; l.tube('bronze', [[Math.cos(a) * .22, -.3, Math.sin(a) * .22], [Math.cos(a) * .22, .18, Math.sin(a) * .22]], .02, 4); } const lamp = new THREE.Group(); lamp.add(l.build(H.mats));
  const w = free(1); w.lathe('glow', [[.14, -.28], [.18, -.06], [.14, .16]], 10, { axis: 'y', hue: AMBER.map(q => q * 3.4) }); const lit = w.build(H.mats, { cast: false }); lamp.add(lit); lamp.position.set(0, T - .72, -.23); g.add(lamp); g.traverse(o => { o.frustumCulled = false; }); H.view.scene.add(g); H.loose.push(g);
  const S = { sw: 0, v: 0, on: 0, dip: 0 }; H.dip = () => { S.dip = .5; };
  return (run, t, dt) => { const F = run.level.fall, k = F?.cab, D = H.view.draw, off = H.off; let x = HOME.x, y = HOME.y, rz = 0;
    if (k) { x = k.x; y = k.y; const to = F.stage === 'up' ? 0 : F.st === 'bite' ? -.02 : -.07 + .05 * Math.sin(t * 1.4); S.v += ((to - S.sw) * 30 - S.v * 4) * dt; S.sw += S.v * dt; rz = S.sw + .022 * (H.lean || 0); S.on = Math.min(1, S.on + dt * 5); } else { S.on = S.sw = S.v = 0; }
    H.lift = g.position; H.path.at(x, y, 0, g.position); g.rotation.set(0, H.path.heading(x), rz, 'YXZ'); if (!k) { g.position.add(off); if (H.turned) { H.turnAt(g.position); g.quaternion.premultiply(H.q); } } g.visible = Math.abs(g.position.y - H.view.cam.y) < 60; lamp.rotation.z = k ? -rz * 3 + .1 * Math.sin(t * 2.3) + .22 * (H.lean || 0) : 0; S.dip = Math.max(0, S.dip - dt); lit.visible = S.on > .1 && !((S.on < 1 || S.dip > 0) && Math.sin(t * 90) > .2);
    if (S.on && g.visible) { D.glow(x, y + 3, 3.4, [1.6, .82, .28], .34 * S.on, -.4); D.glow(x, y + 1.4, 4.2, [1.4, .66, .2], .12 * S.on, -1.8); } };
}
const HOME = { x: 1.5, y: 0 };

// ---- the disc ----------------------------------------------------------------------
// Far up, on our side of the cable: five jaws, shut, and the arms that go out from them. You see it
// once from below, before you take a step, and once from close by. By then it has one arm fewer.
const DISC = 335;
function disc(H, C) {
  // t: all of it, as you see it from far below. near: its middle again, painted for the one time you come past, with the arm that's gone torn off.
  const u = { t: { value: H.view.sky.map('brittle') }, near: { value: H.view.sky.map('brittle_near') }, haze: { value: .3 }, four: { value: 0 }, lift: { value: new V3() }, ...airUniforms() }, W = 230, inv = new THREE.Matrix4(), q = new V3(), m = new THREE.Mesh(new THREE.PlaneGeometry(W, W / 1.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: AIR_GLSL + `varying vec2 v; uniform sampler2D t, near; uniform float haze, four; uniform vec3 lift; void main(){ vec4 c = texture2D(t, v), d = c; vec2 q = (v - vec2(.497, .53)) * vec2(1.5, 1.);
      if (four > .5) { if (v.x > .55 && v.y < .24 || v.x > .67 && v.y < .432) c.a = 0.; vec2 n = (v - vec2(.28906, .21875)) / vec2(.41667, .625), e = min(n, 1. - n); d = texture2D(near, n); c = mix(c, d, smoothstep(.004, .03, min(e.x, e.y))); } if (c.a < .02) discard;
      float r = length(q), hot = smoothstep(.5, .85, c.r - c.b) * smoothstep(.62, .95, c.r) * smoothstep(.3, .08, r), beat = .8 + .35 * sin(uTime * 1.7); c.rgb = c.rgb * c.rgb * 1.1; if (four > .5) { c.g += .2 * max(0., c.r - c.g); c.rgb *= mix(vec3(.4, .48, .55), vec3(1.), hot) * (1.12 - 1.1 * r); } c.rgb = mix(c.rgb, uFogFar * .5, haze * smoothstep(.0, .3, r)) + vec3(2.4, .95, .2) * hot * beat + vec3(.1, .2, .22) * uFlash;
      if (lift.z > 0.) { vec2 k = (v - lift.xy) * vec2(230., 153.3), g = max(abs(k - vec2(.8, -.7)) - vec2(1.9, 2.1), 0.); float lamp = lift.z * exp(-length(k - vec2(0., 1.2)) * .24); c.rgb = c.rgb * (1. - .8 * lift.z * exp(-length(g) * .55)) * (1. + vec3(1.5, .85, .3) * lamp) + vec3(.050, .024, .006) * lamp; }      // the lift passes close in front of it: its shadow lies on the star, and its lamp too
      gl_FragColor = vec4(c.rgb, c.a); }` }));
  m.renderOrder = 2; H.group.add(m); m.frustumCulled = false; return (run, up) => { const by = run.level.fall ? 1 : 0; u.four.value = by; u.haze.value = up > 0 ? .42 : .1; m.visible = up > 0 || H.off.y < 0;
    m.position.set(C.x - 2 * by, DISC, C.z + (by ? 25.5 : 24)); m.rotation.x = by ? .1 : .95; const c = by && H.lift && run.level.fall.stage === 'up'; if (c) { m.updateWorldMatrix(true, false); q.copy(H.lift).applyMatrix4(inv.copy(m.matrixWorld).invert()); u.lift.value.set(q.x / W + .5, (q.y + 2.1) / (W / 1.5) + .5, 1); } else u.lift.value.z = 0; };      // from below it leans over you; from the lift you see it as it sits on the cable
}
// The first two seconds: up along the cable to what's holding on to it. Whoever sets off at once gets his picture back at once.
function lookUp(H, C) {
  const cam = H.view.cam, eye = new V3(), at = new V3(); let t = 0;
  const fly = (c, run, dt, aspect) => {
    c.free = null; c.update(run, dt, aspect); if (t < .7 && t + dt >= .7) H.strike(c, 1.3); t += dt * (Math.abs(run.p.vx) > 1 || run.p.st === 'air' && t > .5 ? 2.4 : 1); const k = H.up = 1 - smooth(1.5, 3.1, t); if (t >= 3.1) return; c.free = fly;
    const p = c.c, w = k * k * (3 - 2 * k); H.path.at(3, 1.5, 19, eye); at.set(C.x + 1, DISC - 60 + t * 6, C.z + 24); p.position.lerp(eye, w); at.lerp(c.look, 1 - w); if (w < 1) { eye.copy(c.look); eye.y += 26 * w; at.lerp(eye, (1 - w) * .5); } p.up.set(0, 1, 0); p.lookAt(at); p.fov = 34 + 16 * w; p.near = 1; p.updateProjectionMatrix(); p.updateMatrixWorld();
  };
  cam.free = fly;
}

// ---- the tea place ---------------------------------------------------------------
// Out of the wind, half way up: three folding chairs, a kettle, five cups. Whoever they belong to is out.
// When the arm goes they come along. As long as nothing weighs anything they turn in the air beside
// him; when the hooks bite they come down, all of them, and in good order.
const TEA = { x: 317, y: 125.6 };
function tea(H) {
  const make = (fn, k = 1) => { const m = free(k); fn(m); const g = m.build(H.mats); g.scale.setScalar(1.5); H.view.scene.add(g); H.loose.push(g); return g; }, WOOD = [2.1, 1.3, .72];
  const chair = m => { for (const s of [-1, 1]) { m.tube('bronze', [[-.3, 0, s * .24], [.24, .98, s * .24]], .036, 6, { hue: [1.3, 1.2, 1] }); m.tube('bronze', [[.3, 0, s * .2], [-.24, .5, s * .2]], .036, 6, { hue: [1.3, 1.2, 1] }); } for (let i = 0; i < 4; i++) m.box('painted', -.26 + i * .13, .47, -.25, -.16 + i * .13, .51, .25, .01, { hue: WOOD, tint: 1.6 }); for (let i = 0; i < 2; i++) m.box('painted', .13 + i * .06, .7 + i * .15, -.25, .17 + i * .06, .82 + i * .15, .26, .01, { hue: WOOD, tint: 1.6 }); };
  const kettle = m => { m.lathe('bronze', [[.02, 0], [.17, 0], [.22, .06], [.21, .18], [.13, .27], [.07, .3], [.05, .32], [.02, .35]], 16, { axis: 'y', tint: 1.7 }); m.tube('bronze', [[.17, .1, 0], [.3, .18, 0], [.33, .27, 0]], u => lerp(.045, .022, u), 7); m.tube('plate_dark', [[-.13, .26, 0], [-.12, .42, 0], [.1, .43, 0], [.12, .27, 0]], .018, 5); };
  const cup = m => { m.lathe('bone_plain', [[.02, 0], [.06, 0], [.07, .02], [.092, .15]], 12, { axis: 'y', hue: [1.7, 1.62, 1.45] }); m.lathe('dark', [[.085, .12], [.02, .12]], 12, { axis: 'y', hue: [1.5, .8, .4] }); m.tube('bone_plain', [[.08, .12, 0], [.14, .1, 0], [.13, .05, 0], [.075, .04, 0]], .013, 5, { hue: [1.7, 1.62, 1.45] }); };
  const lamp = m => { m.tube('bronze', [[0, 0, 0], [.02, 1.5, 0], [.22, 1.72, 0], [.4, 1.6, 0]], .03, 6, { hue: [1.4, 1.3, 1.1] }); m.lathe('bronze', [[.02, 0], [.22, 0], [.2, .06], [.04, .1]], 10, { axis: 'y', tint: 1.4 }); m.at(.4, 1.36, 0); m.lathe('glow', [[.07, -.12], [.1, 0], [.07, .12]], 8, { axis: 'y', hue: AMBER.map(c => c * 3) }); m.lathe('bronze', [[.08, .12], [.15, .15], [.05, .24]], 8, { axis: 'y', tint: 1.4 }); m.at(0, 0, 0); };
  const crate = m => { m.box('painted', -.62, 0, -.4, .62, .62, .4, .03, { hue: WOOD, tint: 1.3 }); for (const y of [.12, .5]) m.box('bronze', -.64, y - .04, -.42, .64, y + .04, .43, .01); };
  const list = [[crate, 0, 0, 0], [lamp, -2.6, 0, 0], [chair, -1.7, 0, 0], [chair, 1.75, 0, Math.PI], [chair, 3.3, 0, Math.PI - .25], [kettle, -.1, .62, 0], ...[0, 1, 2, 3, 4].map(i => [cup, i < 2 ? -.52 + i * .2 : .16 + (i - 2) * .19, .62, i])].map(([fn, dx, dy, ry], i) => ({ g: make(fn), dx: dx * 1.45, dy: dy * 1.45, ry, i, x: 0, y: 0, vx: 0, vy: 0, a: 0, w: 0, d: 0, down: false }));
  let was = null, poked = -99;
  return (run, t, dt) => { const F = run.level.fall, p = run.p, off = H.off, floor = x => { let y = -1e9; for (const q of F.P) if (!q.cord && x >= q.f.x0 && x <= q.f.x1) y = q.f.y0 + (q.f.y1 - q.f.y0) * (x - q.f.x0) / (q.f.x1 - q.f.x0); return y; };
    if (!F) { was = null; for (const q of list) { H.path.at(TEA.x + q.dx, TEA.y + q.dy, -1.55, q.g.position); q.g.rotation.set(0, H.path.heading(TEA.x) + q.ry, 0); q.g.visible = Math.abs(H.view.cam.y - TEA.y) < 26; }
      if (H.poke) { H.poke = false; poked = t; } const s = t - poked, a = s < 5 ? .13 * Math.exp(-.9 * s) * Math.sin(4.6 * s) : 0; list[1].g.rotation.z = a; if (s < .8) { const c = list[8].g, z = Math.exp(-5 * s) * Math.sin(70 * s); c.rotation.z = .16 * z; c.position.y += .05 * Math.abs(z); }      // he has asked politely: the lamp swings, a cup rattles
      if (list[0].g.visible) { H.view.draw.glow(TEA.x - 3.2 - 2.4 * a, TEA.y + 2, 2.8, [1.5, .8, .3], .3, -1.4); H.view.draw.glow(TEA.x - .1, TEA.y + 1.3, 3.6, [1.4, .7, .26], .12, -1); } return; }
    if (was !== F) { was = F; list.forEach((q, i) => { q.x = p.x + 3 + i * 2.3 % 13; q.y = p.y + 2.2 + (i * 3.7 % 5.4); q.vx = (i % 3 - 1) * .5; q.vy = -.3 + (i % 4) * .25; q.w = (i % 2 ? 1 : -1) * (.5 + i * .13 % .9); q.d = -.4 - i * .77 % 1.5; }); }
    const heavy = F.st === 'bite', gone = F.stage === 'up' || F.r > 56; for (const q of list) { if (!q.i) { q.g.visible = false; continue; } q.g.visible = !gone; if (gone) continue; const y = floor(q.x);
      if (heavy) { if (!q.down) { q.vy -= 62 * dt; q.vx *= 1 - Math.min(1, dt * 5); q.x += q.vx * dt; q.y += q.vy * dt; if (q.y < y) { q.y = y; if (q.vy < -6) { q.vy *= -.22; q.w *= .4; H.view.fx.burst(q.x, y + .1, 3, SPARK, 5, { life: .25 }); } else { q.vy = 0; q.down = true; } } q.a += q.w * dt * 3; } else { q.y = y; q.a += (Math.round(q.a / 6.2832) * 6.2832 - q.a) * Math.min(1, dt * 14); } }
      else { if (q.down) { q.down = false; q.vy = 2.4 + q.i % 3; q.w = (q.i % 2 ? 1 : -1) * (.5 + q.i * .13 % .9); } const to = p.x + (q.i * 3.1 % 12) - .5; q.vx += ((to - q.x) * 2.2 - (q.vx - p.vx * .9) * 2.4) * dt; q.vy += ((p.y + 2.6 + q.i * 1.9 % 4.6 + .6 * Math.sin(t * .7 + q.i * 2) - q.y) * .5 - q.vy * .9) * dt; if (q.y < y + .6) q.vy += 9 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.w * dt; }
      H.path.at(q.x, q.y, q.d, q.g.position); q.g.rotation.set(heavy ? 0 : q.a * .4, q.ry + (heavy ? 0 : q.a * .3), q.a); } };
}

// ---- what happens --------------------------------------------------------------------
const mine = run => run.level.theme === 'cable', SPARK = [2.8, 1.5, .5], HOT = [3, 1.9, .9];
const fan = (fx, x, y, n, a, sp = 13) => { fx.burst(x, y, n, SPARK, sp, { a, arc: .5, life: .6, w: .05, d: .1 }); fx.flash(fx.at(x, y, .2), 1.4, HOT, .07); };
when('clicks', (v, e, run, fx, cam) => { if (!mine(run)) return; const F = run.level.fall; if (!F) { fan(fx, e.x, e.y - .1, 22, -1.2); fan(fx, e.x, e.y - .1, 12, -2); cam.shake(.16); return; } cam.shake(.22); for (const q of F.P) if (q.i % 5 === 2 && !q.cord && Math.abs(q.f.x0 - run.p.x) < 24) fan(fx, (q.f.x0 + q.f.x1) / 2, q.f.y0 - 3.4, 8, -1.57); });
when('bite', (v, e, run, fx, cam) => { if (!mine(run)) return; if (e.s) for (const h of e.s.hooks) { if (h.over) continue; fan(fx, h.x, h.y - .2, 26, 0); fan(fx, h.x, h.y - .2, 26, Math.PI); fx.light(fx.at(h.x, h.y + .6, .8), HOT, 50, 12, .2); } else if (e.fall) for (const q of run.level.fall.P) if (q.i % 5 === 2 && !q.cord && Math.abs(q.f.x0 - run.p.x) < 30) { const x = (q.f.x0 + q.f.x1) / 2, y = q.f.y0 - 3; fan(fx, x, y, 34, 1.9, 22); fan(fx, x, y, 34, 1.2, 22); fx.light(fx.at(x, y, 1), HOT, 90, 18, .3); } });
when('hookOff', (v, e, run, fx, cam) => { if (!mine(run)) return; if (e.let === 'go') { fx.smoke(e.x, e.y - .3, 5, [.42, .39, .34], 2, { w: .3, op: .4, life: .7 }); return; }      // nobody shot it
  const y = e.y + (e.f?.h || 1.6) / 2; fx.burst(e.x, y, 26, [.9, 2.4, .3], 10, { life: .5 }); fan(fx, e.x, y - .4, 24, -1.57); fx.ring(fx.at(e.x, y, .4), .3, 2.6, [.9, 2.2, .3], .3); });
when('swing', (v, e, run, fx, cam) => { if (!mine(run)) return; for (const h of e.s?.hooks || []) fx.smoke(h.x, h.y + (h.over ? -.8 : .8), 4, [.3, .34, .34], 2, { w: .4, op: .35, life: .6 }); });
when('thrown', (v, e, run, fx, cam) => { if (!mine(run)) return; const q = run.level.ramp.P[0].f; fx.boom(q.x0, q.y0 - 1, 5, [3, 1.1, .3]); fx.burst(q.x0, q.y0 - 1, 90, SPARK, 26, { a: 2.6, arc: 1.2, life: 1.1 }); fx.light(fx.at(e.x, e.y + 3, 2), [1, .5, .2], 160, 40, .5); v.hull.strike?.(cam, 1.6); });
when('torn', (v, e, run, fx, cam) => { if (!mine(run)) return; for (const q of run.level.fall?.P || []) if (q.i % 5 === 2 && !q.cord && Math.abs(q.f.x0 - run.p.x) < 26) fan(fx, (q.f.x0 + q.f.x1) / 2, q.f.y0 - 3, 20, 1.57, 18); });
when('armSlam', (v, e, run, fx) => { if (!mine(run)) return; for (const s of [-1, 1]) fx.smoke(e.x + s * .4, e.y, 5, [.34, .36, .36], 2, { vx: s * 5, w: .4, op: .45, life: .5 }); });
when('tipDown', (v, e, run, fx, cam) => { if (!mine(run)) return; for (const s of [-1, 1]) { fx.smoke(e.x + s * 1.4, e.y + .1, 9, [.36, .33, .3], 3, { vx: s * 7, w: .6, op: .5, life: .8 }); fan(fx, e.x + s * 1.2, e.y + .2, 22, s > 0 ? .5 : 2.6, 16); } fx.ring(fx.at(e.x, e.y + .2, 1), .5, 5, [2.4, 1.2, .4], .3, .7); fx.chunks(e.x, e.y + .6, 8, 9, .22); });
// The five: rust trickles while a finger works itself loose, and when the fist shuts again the ring rings with it.
when('hookTell', (v, e, run, fx) => { if (!mine(run)) return; fx.burst(e.x, e.y + 2, 9, [.9, .34, .1], 3, { a: -Math.PI / 2, arc: .5, life: .7, g: 16 }); fx.smoke(e.x, e.y + 1.8, 2, [.4, .34, .28], 1, { w: .25, op: .3, life: .6 }); });
when('hookShut', (v, e, run, fx, cam) => { if (!mine(run)) return; const y = e.y + 2.6; for (const a of [0, Math.PI]) fan(fx, e.x, y, 16, a); cam.shake(.2); if (e.flinch) for (const s of [-1, 1]) fx.smoke(e.x + s * .4, y - .4, 5, [.5, .5, .48], 3, { vx: s * 3, w: .3, op: .5, life: .6 }); });
when('reachDown', (v, e, run, fx, cam) => { if (!mine(run)) return; for (const s of [-1, 1]) { fx.smoke(e.x + s * 1.1, e.y + .1, 6, [.36, .33, .3], 3, { vx: s * 6, w: .5, op: .5, life: .7 }); fan(fx, e.x + s, e.y + .2, 14, s > 0 ? .5 : 2.6, 12); } fx.chunks(e.x, e.y + .4, 5, 7, .16); cam.shake(.3); });
when('ripple', (v, e, run, fx, cam) => { if (!mine(run)) return; fx.smoke(e.x, e.y, 8, [.36, .33, .3], 3, { w: .5, op: .5, life: .7 }); cam.shake(.25); });
// Far ahead the arm goes through a ring of the tower (sim/hoop.js). What's left of it comes loose when he's on his feet again.
when('hoopHit', (v, e, run, fx, cam) => { if (!mine(run)) return; fx.flash(fx.at(e.x - 2, e.y + 4, 1), 9, [1.5, .8, .3], .22); fx.burst(e.x - 3, e.y + 3, 60, SPARK, 26, { a: 2.6, arc: 2.4, life: .9, g: 18 }); fx.smoke(e.x - 3, e.y + 3, 16, [.4, .38, .36], 7, { w: 2.4, op: .55, life: 1.3 }); fx.light(fx.at(e.x - 3, e.y + 4, 2), HOT, 160, 34, .35); cam.shake(.6); });
when('hoopGo', (v, e, run, fx, cam) => { if (!mine(run)) return; fx.smoke(e.x, e.y + 1, 6, [.36, .34, .32], 4, { w: 1.4, op: .5, life: .7 }); fx.burst(e.x, e.y + 1.2, 24, SPARK, 14, { a: .5, arc: 1, life: .5 }); cam.shake(.2); });
when('flung', (v, e, run, fx, cam) => { if (!mine(run)) return; fx.smoke(e.x, e.y, 9, [.36, .36, .36], 4, { w: .4, op: .5, life: .6 }); fx.burst(e.x, e.y, 26, SPARK, 15, { a: Math.PI / 2, arc: 1, life: .5 }); });
when('hookBoot', (v, e, run, fx) => { if (!mine(run) || e.done) return; fan(fx, e.x, e.y + 1.8, 16, -1.57); });
when('ding', (v, e, run, fx) => { if (!mine(run)) return; fx.light(fx.at(e.x, e.y + 3, .6), [1, .62, .26], 120, 26, .8); fan(fx, e.x + 2, e.y + 5, 40, 1.57, 16); });
when('teaLamp', (v, e, run) => { if (mine(run) && v.hull) v.hull.poke = true; });
// A shut fist takes no harm: cold sparks, and it grips tighter (arm.js, great).
when('ping', (v, e, run, fx) => { if (!mine(run) || !e.f?.big || !v.hull) return; const N = v.hull.noes ||= [0, 0, 0, 0, 0], i = e.f.i; if (N[i] < .55) { const s = Math.sign(run.p.x - e.x) || 1; fx.burst(e.x, e.y, 9, [1.5, 1.8, 2.2], 13, { a: Math.PI / 2 - s * .9, arc: .9, life: .28, w: .05, g: 24 }); fx.flash(fx.at(e.x, e.y, .4), .7, [1.6, 1.9, 2.3], .06); } N[i] = 1; });
when('handSign', (v, e, run, fx) => { if (!mine(run)) return; v.hull.dip?.(); fx.smoke(e.x, e.y - .2, 2, [.4, .37, .32], 1, { w: .2, op: .3, life: .6 }); });      // a finger moves, and the lamp notices
when('liftGo', (v, e, run, fx) => { if (!mine(run)) return; for (const s of [-1, 1]) { fx.smoke(e.x + s * 1.6, e.y - .2, 10, [.3, .34, .36], 2, { vy: -8, w: .7, op: .5, life: .8 }); fan(fx, e.x + s * 2, e.y + 3.6, 40, -1.57, 24); } });

// So much light in one picture: lightning, the storm, his own shots. So here he always stands clear of all of it, and the line round him is brighter.
function stand(H, k) { const R = H.view.rig; if (!R || (R.lineK || 1) === k) return; for (const q of [R.lo, R.hi, R.rifle]) if (q?.edgeMat) q.edgeMat.color.multiplyScalar(k / (R.lineK || 1)); R.lineK = k; }

// Free. Before the lift goes there's time to look down after it: the picture opens, and he stands at the top of it.
const DOWN = { view: 31, y: 0, k: .75 };
// And once more on the way up, where the star sits. s: how far the lift still has to go.
function see(H, F) { const c = H.view.cam, up = F && F.stage === 'up', on = up && !F.cab.gone, star = up && F.cab.gone && F.s < 130 && F.s > -215; if (on || star) { DOWN.view = star ? 36 : 31; DOWN.y = F.cab.y + (star ? 4 : -9); c.hold = DOWN; } else if (c.hold === DOWN) c.hold = null; }

// ---- the world goes round ------------------------------------------------------------
// Nothing in the arm turns, he has to run on it. Everything else does. How far, and when not: view/whirl.js.
const axis = new V3(), back = new THREE.Matrix4(), M4 = new THREE.Matrix4();
function turnWorld(H, cam, a) {
  if (H.turned = Math.abs(a) > 1e-4) { axis.copy(cam.c.position).sub(cam.look).normalize(); H.q.setFromAxisAngle(axis, a); H.spin.makeTranslation(cam.look.x, cam.look.y, cam.look.z).multiply(M4.makeRotationFromQuaternion(H.q)).multiply(back.makeTranslation(-cam.look.x, -cam.look.y, -cam.look.z)); } else { H.q.identity(); H.spin.identity(); }
  TURNED.value.setFromMatrix4(H.spin); UN.value.copy(TURNED.value).transpose();
}
// Fast enough, and a lamp is a line. What an open shutter would see of the windows and of the lamps on the rings.
const p0 = new V3(), p1 = new V3(), GOLD = [1.5, .8, .28];
function rush(H, C, cam) {
  const v = Math.abs(H.speed), k = clamp((v - 14) / 60, 0, 1) * (1 - (H.quiet || 0)); if (k < .02) return; const D = H.view.draw, off = H.off, y0 = cam.y - off.y, len = Math.min(14, v * .05), span = H.turned ? 75 : 40, f = FAST.value;      // f: the streaks join up into one still line
  const line = (a, r, y, w, l, c) => { const x = C.x + Math.sin(a) * r + off.x, z = C.z + Math.cos(a) * r + off.z; D.worldStreak(H.turnAt(p0.set(x, y + off.y - l / 2, z)), H.turnAt(p1.set(x, y + off.y + l / 2, z)), w, w, GOLD, c); };
  for (const a of SHAFT) { if (Math.cos(a) < -.3) continue; for (let y = Math.floor((y0 - span - 8 * f) / 4) * 4 + 3; y < y0 + span + 8 * f; y += 4) line(a, lerp(17.9, 18.5, f), y, .34, lerp(2.4 + len, 16, f), lerp(.2, .09, f) * k); }
  for (let y = Math.floor((y0 - span - 40 * f) / TURN) * TURN + 9; y < y0 + span + 40 * f; y += TURN) for (let i = 0; i < 8; i++) { const a = i / 8 * ROUND; if (Math.cos(a) > -.1) line(a, lerp(22.7, 17.9, f), y, .3, lerp(1.4 + len * 1.3, 72, f), lerp(.6, .10, f) * k); }
}

const TOPMARK = 150, FAR = new THREE.Color(MOODS.cable.far), NEAR = new THREE.Color(MOODS.cable.near), HAZE = new THREE.Color('#453f33'), DEEP = new THREE.Color('#123c49'), SUN = new THREE.Color('#d9a867');
THEMES.cable = H => {
  const { path } = H, C = path.at(15, 0, AXIS, new V3()), off = H.off = new V3(), col = new THREE.Group(); H.group.add(col);
  H.speed = 0; H.loose = []; strands(H, col, 15); shafts(H, col, 13); rings(H, col, 15); rails(H); const real = H.group.children.filter(g => g !== col), lift = cabin(H), star = disc(H, C), table = tea(H);
  if (!H.run.time && H.run.checkpoint?.i === -1 && !new URLSearchParams(location.search).has('at')) lookUp(H, C); const fill = H.view.sky.fill; fill.intensity = .55; fill.color.set('#8cc8d0');
  const arms = new Arms(H, off); H.leave = () => { stand(H, 1); see(H, null); for (const g of [arms.f.g, ...H.loose]) g.traverse(o => o.geometry?.dispose()); H.number.dispose(); };   // these stand in the scene itself, so nobody else clears them away
  const W = { x: 0, y: 0, z: 0, by: 0, st: '', F: null }, SPIN = fresh();
  // The turn: about the line you look along, through the middle of the picture. spin does it to a matrix, turnAt to a point.
  H.spin = new THREE.Matrix4(); H.q = new THREE.Quaternion(); H.turned = false; H.turnAt = v => (H.turned ? v.applyMatrix4(H.spin) : v); const still = matchMedia('(prefers-reduced-motion: reduce)');      // view.calm: the game's own option; not set, the system decides
  // The world and the arm. While it falls the arm stands still, and everything else goes up: the
  // cable, what's built on it, the clouds. It also comes along sideways, or he'd have run past it in no time.
  H.live.push((run, t, dt, cam) => {
    const F = run.level.fall, was = off.y;
    if (F) { const at = path.at(cam.x, 0, 0, tmp), tight = F.st === 'bite', ax = at.x + 9 - C.x, az = F.stage === 'up' ? -12 : tight ? 2.2 : -30; if (W.F !== F) { W.F = F; W.x = W.y = W.by = W.z = 0; H.stop = undefined; W.st = ''; Object.assign(SPIN, fresh()); }
      if (F.st !== W.st) { W.st = F.st; if (F.st === 'tell') { const left = F.s + F.v * FALL.tell + F.v / 16 + W.y + 9 - (cam.y - 4); W.by = W.y - (left - Math.round(left / TURN) * TURN); H.stop = F.s + F.v * FALL.tell + F.v / 16 + W.by; } } W.y = damp(W.y, W.by, 3.4, dt); /* a ring comes by just when the hooks want one */
      W.x = damp(W.x, ax, lerp(.3, 1, smooth(0, 3, F.t)), dt); W.z = damp(W.z, az, tight ? 3 : .8, dt); off.set(W.x, F.s + W.y, W.z); if (tight && H.stop !== undefined) H.stop = damp(H.stop, off.y, F.v < 2 ? 14 : 5, dt); whirl(SPIN, F, run.p, dt, H.view.calm ?? still.matches); }
    else { off.set(0, 0, 0); W.F = null; SPIN.a = 0; }
    { const w = dt > 0 ? Math.min(6, Math.abs(SPIN.a - (W.a ?? SPIN.a)) / dt) : 0; W.a = SPIN.a; SMEAR.value = damp(SMEAR.value, clamp((w - .35) * 3.2, 0, 6), 14, dt); } turnWorld(H, cam, SPIN.a); H.quiet = damp(H.quiet || 0, F && F.stage === 'loop' ? 1 : 0, 3, dt);
    H.speed = dt > 0 && F ? clamp((off.y - was) / dt, -450, 120) : 0; FAST.value = damp(FAST.value, F && F.stage === 'up' ? smooth(64, 112, Math.abs(H.speed)) : 0, 8, dt); SUNNY.value = H.high || 0;
    H.group.position.copy(off); if (H.turned) H.turnAt(H.group.position); H.group.quaternion.copy(H.q); H.front.position.copy(H.group.position); H.front.quaternion.copy(H.q); col.position.set(C.x, Math.floor((cam.y - off.y + 130 * (H.up || 0)) / TURN) * TURN, C.z);
    // Number k from the top hangs 140 + 250 k metres down (sim/bosses/grip.js), and is a 9, an 8, a 7 ...
    const k = clamp(Math.round((F ? F.s - FALL.from : -1e3) / FALL.every), 0, 8); MARK.value.set(.2, F ? TOPMARK - FALL.from - k * FALL.every - col.position.y : 1e6, 9 - k);
    const show = off.y < 240; if (show !== H.shown) { H.shown = show; for (const g of real) g.visible = show; }     // what he climbed is out of sight by now
    { const near = F && F.stage === 'up' && F.cab.gone && F.s < 130 && F.s > -215 ? 1 : 0; H.clear = damp(H.clear || 0, near, 1.6, dt); }      // past the star the air is clear, or the lift would hang before it like glass
    U.fogDepth.value.y = 205 + 330 * (H.up || 0) + 420 * (H.clear || 0); U.fogFar.value.copy(FAR).lerp(DEEP, H.up || 0).lerp(SUN, H.high || 0); U.fogNear.value.copy(NEAR).lerp(HAZE, H.high || 0);
    arms.update(run, t, dt, cam); lift(run, t, dt); star(run, H.up || 0); drawStrikes(H.view, dt); table(run, t, dt); if (F) rush(H, C, cam); { const far = F && F.stage !== 'up' ? clamp((cam.view - 26) / 16, 0, 1) : 0, p = run.p; stand(H, 1.7 + 1.3 * far); if (far) H.view.draw.glow(p.x, p.y + 1, 2.8, [.45, .85, .95], .26 * far, -.4); } see(H, F); H.view.rig.clearT = Math.max(H.view.rig.clearT || 0, .2);
  });
  storm(H); rain(H);   // after the world has moved, or they'd lag a frame behind it
};
const tmp = new V3();
THEMES.cable.walk = function (m, f) { deck(this, m, f); };
THEMES.cable.block = function (m, b) { this.block(m, { ...b, look: 'duct' }); };
