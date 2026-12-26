import { THREE, U, hook, AIR_GLSL, airUniforms } from '../shared.js';
import { THEMES } from '../hull.js';
import { PROPS } from '../props.js';
import { Mesher, WARM, RED, CYAN } from '../mesher.js';
import { MOODS } from '../sky.js';
import { Strider } from '../strider.js';
import { Rng, lerp, smooth } from '../../core/math.js';

const FREE = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) };
export const freeMesher = (uvk = 1) => { const m = new Mesher(FREE); m.uvk = uvk; m.at(0, 0, 0); return m; };

Object.assign(MOODS.leg, { near: '#12394a', far: '#2c6f80', fog: [25, 112, .88] });   // more air between the near and the far: every step back is a step bluer
const base = THEMES.leg;
THEMES.leg = H => { base(H); cords(H); fire(H); farLeg(H); ground(H); };

// The cords that pull the foot: as thick as a house is wide, steep, in the dark between the
// shells and the engine. Long quiet lines, where the plates are all corners.
function cords(H) {
  const r = new Rng(71);
  for (const f of H.path.faces) {
    const near = H.level.floors.filter(q => q.x1 > f.x0 && q.x0 < f.x1), lo = Math.min(...near.map(q => q.y0)) - 26, hi = Math.max(...near.map(q => q.y1)) + 30, w = f.x1 - f.x0, n = Math.max(2, Math.round(w / 15));
    for (let i = 0; i < n; i++) {
      const m = H.batch(), x = f.x0 + w * (i + .5 + r.range(-.2, .2)) / n, lean = r.range(3, 7) * (i % 2 ? 1 : -1), R = r.range(.75, 1.25), d = -10.5 - (i % 2) * 2.4, N = 18, at = k => { const u = k / N; return [Math.max(f.x0 + 3, Math.min(f.x1 - 3, x + lean * Math.sin((u - .5) * 5))), lerp(lo, hi, u), d]; };
      for (const [a, b, q] of [[-.62, 0, .8], [.5, .35, 1], [.1, -.5, .7]]) { const pts = Array.from({ length: N + 1 }, (_, k) => { const p = at(k), t = k * .5; return [p[0] + (a * Math.cos(t) - b * Math.sin(t)) * R, p[1], p[2] + (a * Math.sin(t) + b * Math.cos(t)) * R]; }); if (f.i < 9) pts.unshift([pts[0][0], lo - 30, pts[0][2]]); m.tube('plate_dark', pts, R * q, 9, { hue: [.62, .8, .95] }); }
      for (let k = 2; k < N; k += 3) { const p = at(k), e = at(k + 1), a = Math.atan2(e[1] - p[1], e[0] - p[0]) - Math.PI / 2; m.at(p[0], p[1], p[2], a); m.lathe('bronze', [[R * 1.5, -.7], [R * 1.75, -.55], [R * 1.75, .55], [R * 1.5, .7]], 16, { axis: 'y', tint: .8 }); m.at(); }
      H.add(m, { cast: false }).userData.soft = true;
    }
  }
}
// What drives it: between the drums of the engine the fire shows, and it flares as the foot comes down.
function fire(H) {
  const { path, lo, hi } = H, f = path.faces[Math.min(1, path.faces.length - 1)], c = path.at((f.x0 + f.x1) / 2, 0, -31, new THREE.Vector3()), beat = { value: 0 }, P = [], A = [], I = [], hP = [], hA = [], hI = [];
  for (let y = lo - 20; y < hi + 40; y += 14) {
    const b = P.length / 3, S = 24; for (let i = 0; i <= S; i++) for (const e of [0, 1]) { const a = i / S * 6.283; P.push(Math.cos(a) * 6.5, y + 11.2 + e * 2.9, Math.sin(a) * 6.5); A.push(i / S * 26, e); } for (let i = 0; i < S; i++) { const k = b + i * 2; I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    const h = hP.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { hP.push(0, y + 12.6, 0); hA.push(u, v); } hI.push(h, h + 1, h + 2, h, h + 2, h + 3);
  }
  const mesh = (p, a, i, o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(a, 2)); g.setIndex(i); const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTm: U.time, beat }, ...o })); m.position.set(c.x, 0, c.z); m.frustumCulled = false; H.group.add(m); return m; };
  mesh(P, A, I, { side: THREE.DoubleSide, vertexShader: 'attribute vec2 q; varying vec2 v; void main(){ v = q; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 v; uniform float uTm, beat; void main(){ float bar = smoothstep(.5, .3, abs(fract(v.x) - .5)), h = .75 + .25 * sin(v.x * 2.1 + uTm * 1.3) * sin(v.x * .7 - uTm * .8); vec3 c = mix(vec3(.5, .1, .02), vec3(1.5, .72, .2), h * (1. - abs(v.y - .45))) * (.75 + .9 * beat); gl_FragColor = vec4(mix(vec3(.03, .02, .02), c, bar), 1.); }' });
  // Its light in the rain. Whatever stands in front of it is a shape.
  mesh(hP, hA, hI, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec2 q; varying vec2 v; void main(){ v = q; vec4 p = modelViewMatrix * vec4(position, 1.); p.xy += q * vec2(17., 9.5); p.z += 9.5; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec2 v; uniform float beat; void main(){ float r = max(0., 1. - length(v)); gl_FragColor = vec4(vec3(.66, .25, .05) * r * r * (.62 + .6 * beat), 1.); }' }).renderOrder = 1;
  H.live.push(run => { const b = run.titan, t = b.t % b.gait; beat.value = Math.exp(-t * 1.7) * smooth(0, .12, t); });
}

// Its other legs, out in the rain: pillars like the one you're on, paler the further away. Each
// is lifted, carried past and put down in its turn, and goes up into the cloud. Painted, so always turned to us (view/strider.js).
const LEG = { x: 0, y: 1375, g: 1.16, w: 1, ground: 0, haze: 0 };
export function farLeg(H) {
  const row = [[-196, -318, .165, .68, 0], [-166, -430, .125, .79, .4], [214, -330, .15, .72, .2], [306, -400, .11, .82, .7]].map(([x, z, size, haze, late], i) => {
    const S = new Strider(H.view.sky.map('titan'), { legs: [{ ...LEG, late }], haze, size, order: -6 - i * .1 }); S.g.position.set(x, -50, z); S.u.mist.value.set(-54, 46); S.u.sky.value.set(70, 90); H.group.add(S.g); return S;
  });
  H.live.push((run, t, dt, cam) => { const c = cam.c.position; for (const S of row) { const g = S.g; g.rotation.y = Math.atan2(c.x - g.position.x, c.z - g.position.z); if (g.visible = !cam.free) S.step(run.titan, dt); } });
}

// Far below: forest, a river holding the last of the light, and the lamps of
// everyone who hasn't left yet.
export function ground(H, y0 = -46) {
  const geo = new THREE.PlaneGeometry(1500, 1500, 60, 60), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * .021) * 7 + Math.sin(y * .017 + x * .008) * 9); }
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...airUniforms() }, vertexShader: 'varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: AIR_GLSL + `
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
      float fb(vec2 p){ return ns(p) * .5 + ns(p * 2.1 + 7.) * .27 + ns(p * 4.3 + 3.) * .15 + ns(p * 9.1) * .08; }
      void main(){ vec2 q = vWorld.xz; float d = length(vWorld - cameraPosition), f = fb(q * .03), t = fb(q * .22 + 9.);
        vec3 c = mix(vec3(.008, .026, .03), vec3(.03, .075, .07), f * t * 1.9);
        c += vec3(.03, .06, .055) * smoothstep(.62, .75, t) * f;
        float r = abs(q.y * .012 + sin(q.x * .011) * 1.6 + sin(q.x * .031) * .45 + ns(q * .05) * .25); float w = smoothstep(.17, .1, r);
        c = mix(c, uFogGlow * (.55 + .3 * ns(q * vec2(.05, .7) + uTime * .2)), w * .8); c += uFogGlow * .12 * smoothstep(.34, .17, r);
        for (int i = 0; i < 2; i++) { vec2 s = q * (i == 0 ? .16 : .34), g = floor(s); float k = h(g + 3.1 * float(i)), town = smoothstep(.5, .72, fb(g * (i == 0 ? .16 : .07) + 20.)); vec2 o = vec2(h(g + 1.7), h(g + 9.2)) * .6 + .2; float a = smoothstep(.16, .02, length(fract(s) - o)); c += vec3(1., .6, .25) * a * step(1. - town * .75, k) * 1.7 * smoothstep(620., 120., d); }
        float k = 1. - exp(-d * .0034), a = smoothstep(560., 230., d - (cameraPosition.y - vWorld.y) * .5); vec3 hz = mix(uFogNear * .8, uFogFar * .62 + uFogGlow * .1, smoothstep(90., 620., d)); gl_FragColor = vec4(mix(c, hz, k * .92) * (1. + uFlash * .5), a); }`, transparent: true, depthWrite: false }));
  m.position.y = y0; m.renderOrder = -8; H.group.add(m); return m;
}

// --- Human traces -----------------------------------------------------------
const paints = {};
// The way up, brushed on by somebody who knew it: UP with an arrow, once, where you'd go the wrong way. There is no other writing on the hull.
const GLYPH = { P: [[[.12, 1], [.1, 0], [.8, .06], [.92, .34], [.6, .54], [.12, .52]]], U: [[[.06, 0], [.1, .8], [.5, 1], [.9, .78], [.92, 0]]], '<': [[[1.02, .5], [.04, .5]], [[.44, .1], [.02, .5], [.46, .9]]] };
export function word(text, color = '#efe3c8') {
  const key = text + color; if (paints[key]) return paints[key];
  const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const g = c.getContext('2d'), r = new Rng(text.length * 7 + 5);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = color;
  [...text].forEach((ch, i) => { for (const st of GLYPH[ch] || []) for (let k = 0; k < 16; k++) { g.lineWidth = 9; g.globalAlpha = r.range(.4, .95); g.beginPath(); st.forEach(([x, y], n) => { const X = 60 + i * 235 + x * 175 + (k - 8) * 3.2 + r.range(-2, 2), Y = 55 + y * 265 + (k - 8) * 1.4 + r.range(-3, 3); n ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); } });
  g.globalAlpha = 1; for (let i = 0; i < 9; i++) { g.lineWidth = r.range(3, 8); const x = r.range(80, 960), y = r.range(180, 300); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-3, 3), y + r.range(20, 80)); g.stroke(); }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 700; i++) { g.globalAlpha = r.range(.1, .9); const s = r.next() ** 4 * 34 + 2; g.beginPath(); g.ellipse(r.range(0, 1024), r.range(0, 384), s, s * r.range(.2, 1), r.range(0, 3), 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (paints[key] = t);
}
const plane = (H, tex, w, h, x, y, d, o = {}) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, o.seg || 1, o.seg || 1), hook(new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: .05, roughness: .9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false, ...o.mat })));
  H.path.at(x, y, d, m.position); m.rotation.set(0, H.path.heading(x), 0); m.rotateZ(o.rot || 0); m.receiveShadow = true; H.group.add(m); return m;
};
// The way up, on a scrap of plate: { k: 'paint', x, y, w, d, text: '<UP', color, rot, lit }
PROPS.paint = (H, m, q) => {
  const w = q.w || 6; if (q.board !== false) { m.at(q.x, q.y, (q.d ?? -2.6) - .12, q.rot || 0); m.plate(q.on || 'plate_dark', [[-w * .54, -w * .21], [w * .52, -w * .21], [w * .56, -w * .1], [w * .56, w * .2], [-w * .52, w * .2], [-w * .56, w * .1]], -.5, 0, .12, { tint: 1.2 }); m.at(); }
  plane(H, word(q.text, q.color), w, w * .375, q.x, q.y, (q.d ?? -2.6) + .02, { rot: q.rot });
  if (q.lit) lamped(H, m, q, w * .27, w * .2);
};
// Work lamps on arms over the top edge: this one is meant for you.
function lamped(H, m, q, dx, top) {
  const d = q.d ?? -2.6, c = Math.cos(q.rot || 0), n = Math.sin(q.rot || 0), at = s => [q.x + s * dx * c - top * n, q.y + s * dx * n + top * c];
  for (const s of [-1, 1]) { m.at(...at(s), d, q.rot || 0); m.tube('bronze', [[0, 0, -.1], [0, .34, .1], [0, .36, .5]], .05, 5); m.box('dark', -.24, .22, .34, .24, .42, .7, .04); m.lamp(0, .32, .71, .36, .12, WARM, 7); m.at(); }
  H.live.push(run => { if (Math.abs(run.p.y - q.y) < 22) for (const s of [-1, 1]) { const [x, y] = at(s); H.view.draw.glow(x, y + .2, 1.9, WARM, .3, d + .8); } });
}
// What they left without a word: { k: 'trace', x, y, of: 'beast' | 'hands' | 'tally' | 'gate', w, d, rot }.
// One picture holds the first three, the gate has a small one of its own (only ITCH needs it); each hangs on its own scrap of plate. hung: on two ropes. lit: with lamps on it.
const TRACE = { gate: [0, 0, 384, 320], beast: [0, 0, 512, 384], hands: [512, 0, 256, 512], tally: [768, 0, 256, 512] };
const CHALK = '#e8dcc2';
function chalked(w, h, seed, dust, draw) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), r = new Rng(seed), chalk = CHALK; c.width = w * 2; c.height = h * 2; g.scale(2, 2); g.lineCap = g.lineJoin = 'round';
  const line = (pts, w = 7, hue = chalk) => { g.strokeStyle = hue; for (let k = 0; k < 7; k++) { g.lineWidth = w * r.range(.25, .5); g.globalAlpha = r.range(.35, .9); const a = r.range(-.4, .4) * w, b = r.range(-.4, .4) * w; g.beginPath(); pts.forEach(([x, y], i) => { const X = x + a + r.range(-1, 1), Y = y + b + r.range(-1, 1); if (!i) g.moveTo(X, Y); else if (i < pts.length - 1) g.quadraticCurveTo(X, Y, (X + pts[i + 1][0]) / 2, (Y + pts[i + 1][1]) / 2); else g.lineTo(X, Y); }); g.stroke(); } };
  draw(line, g, r);
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < dust; i++) { g.globalAlpha = r.range(.1, .8); g.beginPath(); g.arc(r.range(0, w), r.range(0, h), r.next() ** 3 * 6 + .6, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// The same hand, before the first gate: a little man shoots the ring in it, and up it goes. Which sign it wants stands on the gate itself.
const gateway = () => chalked(384, 320, 71, 260, line => {
  line([[66, 142], [46, 126], [58, 102], [82, 104], [88, 128], [66, 142]], 15); line([[68, 144], [70, 180], [64, 220]], 18); line([[64, 220], [48, 256], [32, 292]], 17); line([[64, 220], [86, 256], [96, 292]], 17);
  line([[70, 168], [98, 184], [124, 176]], 15); line([[96, 178], [160, 176]], 22);   // both hands on it
  for (const x of [178, 210]) line([[x, 176], [x + 18, 175]], 15, '#e8803c');
  const X = [256, 344]; for (const x of X) line([[x, 294], [x + 2, 200], [x, 104]], 20); for (const y of [118, 252, 280]) line([[X[0], y], [X[1], y + 2]], 14);
  line(Array.from({ length: 13 }, (_, i) => [300 + Math.cos(i * .5236) * 33, 184 + Math.sin(i * .5236) * 33]), 18);
  line([[300, 88], [301, 54], [300, 18]], 24, '#e8803c'); line([[268, 50], [284, 32], [300, 16]], 22, '#e8803c'); line([[332, 50], [316, 32], [300, 16]], 22, '#e8803c');
});
const traces = () => chalked(1024, 512, 53, 1500, (line, g, r) => {
  const chalk = CHALK;
  // The beast from the side, by somebody who meant to kill it: the way up in dots, and a cross where he wanted to get to.
  line([[112, 124], [146, 66], [212, 56], [286, 106], [348, 146]], 12); line([[142, 146], [190, 120], [248, 160], [300, 208]], 9);
  line([[286, 162], [346, 136], [420, 164], [486, 232]], 12); line([[486, 232], [400, 254], [298, 214]], 10);
  for (const [x, y] of [[178, 62], [208, 62], [238, 78], [266, 98]]) line([[x, y], [x - 18, y + 46], [x + 4, y + 84]], 7);
  for (const [x, y] of [[150, 60], [176, 50], [204, 50], [234, 66], [266, 88], [350, 132], [388, 144], [424, 166]]) line([[x, y], [x + 3, y - 22]], 5);
  line([[128, 108], [88, 164], [66, 252], [78, 318]], 11); line([[144, 146], [116, 206], [100, 262], [84, 318]], 10); for (const x of [72, 80, 89, 97]) line([[x, 276], [x + 2, 306]], 5);
  for (const [x, y] of [[106, 172], [96, 208], [90, 244]]) line([[x - 6, y], [x, y - 7], [x + 7, y], [x, y + 7], [x - 6, y]], 5);
  for (const [x, y] of [[204, 128], [248, 164]]) { line([[x, y], [x - 6, y + 58], [x - 46, y + 100]], 10); for (const [a, b] of [[-30, 34], [-10, 40], [14, 32]]) line([[x - 46, y + 100], [x - 52 + a, y + 122], [x - 44 + a * .7, y + 100 + b * 1.7]], 6); }
  for (const x of [312, 350, 388, 426, 462]) { const y = 232 + (x - 312) * .1; line([[x - 9, y], [x, y - 10], [x + 9, y], [x, y + 10], [x - 9, y]], 7); line([[x, y + 10], [x - 5, y + 50], [x - 2, 354]], 11); line([[x - 13, 357], [x + 11, 356]], 8); }
  for (const [x, y] of [[296, 338], [298, 308], [297, 278], [300, 248], [288, 200], [262, 164], [232, 126], [200, 96], [166, 88], [138, 104]]) line([[x, y], [x + 4, y - 7]], 12, '#e8803c'); line([[92, 122], [122, 154]], 11, '#e8803c'); line([[122, 120], [94, 156]], 11, '#e8803c');
  line([[258, 358], [264, 344], [270, 358]], 5); line([[264, 344], [264, 330]], 5); line([[254, 334], [264, 334], [274, 326]], 5); line([[260, 324], [268, 324], [264, 329]], 6); line([[262, 344], [284, 308]], 4);
  // Hands: two, then one higher up that slid.
  const hand = (x, y, s, a, flip, slid) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s * flip, s); const dab = (x, y, w, h, t = 0) => { for (let i = 0; i < 5; i++) { g.globalAlpha = r.range(.3, .55); g.beginPath(); g.ellipse(x + r.range(-1.5, 1.5), y + r.range(-1.5, 1.5), w * r.range(.9, 1.04), h * r.range(.9, 1.04), t, 0, 7); g.fill(); } }; g.fillStyle = chalk;
    dab(0, 0, 25, 27); dab(4, 17, 19, 14); for (const [u, v, l, t] of [[-20, -45, 20, -.18], [-6, -54, 23, -.05], [9, -51, 21, .08], [23, -40, 17, .24]]) { dab(u, v, 6.6, l, t); dab(u * 1.06, v - l * .8, 7.4, 8, t); } dab(-34, -8, 7.5, 19, -.85);
    if (slid) for (let i = 0; i < 26; i++) { const u = r.range(-26, 26); g.globalAlpha = r.range(.05, .3); g.fillRect(u, 8, r.range(1, 4), slid * r.range(.3, 1)); } g.restore(); };
  hand(576, 420, .92, -.12, 1); hand(694, 392, .95, .16, -1); hand(626, 176, 1, .05, 1, 118);
  // Days. The last row isn't finished.
  for (let j = 0; j < 7; j++) for (let k = 0; k < (j === 6 ? 1 : 2); k++) { const x = 792 + k * 114, y = 34 + j * 66, n = j === 6 ? 3 : 4; for (let i = 0; i < n; i++) line([[x + i * 19 + r.range(-3, 3), y + r.range(-4, 4)], [x + i * 19 + r.range(-4, 4), y + 42 + r.range(-4, 6)]], 6); if (n === 4) line([[x - 13, y + 36 + r.range(-4, 4)], [x + 76, y + 6 + r.range(-4, 4)]], 6); }
});
PROPS.trace = (H, m, q) => {
  const [u, v, a, b] = TRACE[q.of], w = q.w || 3, h = w * b / a, d = q.d ?? -2.7, r = new Rng(Math.floor(q.x * 7)), j = () => r.range(-.06, .06) * w, own = q.of === 'gate', tex = own ? H.gateway ||= gateway() : H.traces ||= traces();
  m.at(q.x, q.y, d, q.rot || 0); m.plate('plate_dark', [[-w * .5 + j(), -h * .54], [w * .48, -h * .52 + j()], [w * .55, -h * .4], [w * .54 + j(), h * .42], [w * .42, h * .54], [-w * .5, h * .52 + j()], [-w * .56, h * .38]], -.4, 0, .1, { tint: 1.15 }); for (const [x, y] of [[-.44, -.47], [.42, -.46], [.45, .41], [-.45, .44]]) m.bolt(x * w, y * h, 0, .08); m.at();
  const o = plane(H, tex, w * .96, h * .96, q.x, q.y, d + .02, { rot: q.rot }), U = o.geometry.attributes.uv; if (!own) for (let i = 0; i < 4; i++) U.setXY(i, (u + U.getX(i) * a) / 1024, 1 - (v + (1 - U.getY(i)) * b) / 512);
  if (q.lit) lamped(H, m, { ...q, d }, w * .3, h * .52);
  if (q.hung) { const c = Math.cos(q.rot || 0), n = Math.sin(q.rot || 0); for (const s of [-1, 1]) { const x = q.x + s * w * .46 * c - h * .47 * n, y = q.y + s * w * .46 * n + h * .47 * c; m.tube('bronze', [[x, y, d + .06], [x + s * .1, y + .9, d], [x + s * .12, y + 2, d - .2]], .045, 5, { tint: 1.3 }); H.feet.push({ x: x + s * .12, y: y + 2, d: d - .2, up: 1, r: .045, of: q }); } }
};
// Hunters were here: harpoons driven into the hull, a line still on the first. { k: 'harpoons', x, y, n, l }
PROPS.harpoons = (H, m, q) => {
  const r = new Rng(Math.floor(q.x * 5)), d = q.d ?? -2.9; m.at(q.x, q.y, d, .04); m.plate('plate_dark', [[-1.7, -1.5], [1.5, -1.6], [1.8, -1], [1.7, 1.3], [1.2, 1.6], [-1.6, 1.5], [-1.8, .9]], -.5, 0, .12, { tint: 1.15 }); m.at();
  for (let i = 0; i < (q.n || 3); i++) { // one volley, from far below: the heads are in, the shafts all hang the way they came
    const x = q.x - .5 + i * .95 + r.range(-.1, .1), y = q.y + .5 + [.35, -.45, .1][i % 3], l = r.range(2.1, 2.7), a = -2.3 + r.range(-.09, .09), at = u => [x + Math.cos(a) * l * u, y + Math.sin(a) * l * u - .05 * Math.sin(u * 3), d + .15 + l * .42 * u], tail = at(1), pale = { hue: [1.9, 1.75, 1.5] };
    m.at(); m.tube('bronze', [0, .33, .66, 1].map(at), .06, 6, pale); m.at(x, y, d); m.lathe('plate_dark', [[.3, -.05], [.22, .12], [.1, .2]], 7, { tint: 1.9 }); for (const u of [.12, .9]) { m.at(...at(u), a); m.lathe('plate_dark', [[.075, -.16], [.11, -.12], [.11, .12], [.075, .16]], 7, { axis: 'x', tint: 1.8 }); }
    m.at(...tail, a); m.tube('bronze', Array.from({ length: 9 }, (_, k) => [.12 + Math.cos(k * .785) * .12, Math.sin(k * .785) * .12, 0]), .03, 5, pale); m.at();
    if (i === 1) { const L = q.l || 2.4; m.tube('bronze', Array.from({ length: 11 }, (_, k) => [tail[0] - .08 + Math.sin(k * .7) * .07, tail[1] - .1 - L * k / 10, tail[2]]), .032, 5, { hue: [1.7, 1.4, 1] }); }   // its line still hangs on it
  }
};
// Somebody slept here: a roll, a blanket thrown back, a tin, a lantern that's still going.
PROPS.bed = (H, m, q) => {
  const d = q.d ?? -1.3; m.at(q.x, q.y, d);
  m.grid('painted', [0, 1, 2, 3, 4, 5].map(j => Array.from({ length: 9 }, (_, i) => { const u = i / 8, k = j / 5; return [-1.25 + u * 2.3, .07 + .2 * Math.sin(k * 3.14) * (1 - .3 * Math.sin(u * 9)) + (u > .72 ? .16 * Math.sin((u - .72) * 9) : 0), .52 - k * 1.05]; })), { hue: [1.25, 1.5, 1.5] });
  m.lathe('painted', [[.05, -.5], [.2, -.52], [.23, -.4], [.21, 0], [.23, .4], [.2, .52], [.05, .5]], 12, { hue: [.95, .86, .66] }); m.at(q.x - 1.36, q.y + .22, d, 0, 1, 1.45); m.lathe('painted', [[.05, -.5], [.2, -.52], [.23, -.4], [.21, 0], [.23, .4], [.2, .52], [.05, .5]], 12, { hue: [1, .9, .7] });
  m.at(q.x + 1.55, q.y, d + .35); m.lathe('bronze', [[0, .02], [.13, .02], [.14, .26], [.11, .26], [.1, .06]], 10, { axis: 'y', tint: 1.1 }); m.at();
  lantern(H, m, q.x + 2, q.y + .42, d - .1);
};
// { k: 'lantern', x, y, l }: hung on l metres of rope.
PROPS.lantern = (H, m, q) => { const d = q.d ?? -1.2, l = q.l || 1; m.at(); m.tube('bronze', [[q.x, q.y + .3, d], [q.x + .02, q.y + .3 + l * .5, d], [q.x, q.y + .3 + l, d]], .03, 5, { tint: 1.3 }); H.feet.push({ x: q.x, y: q.y + .3 + l, d, up: 1, r: .03, of: q }); lantern(H, m, q.x, q.y, d); };
function lantern(H, m, x, y, d) {
  m.at(x, y, d); m.lathe('bronze', [[.17, -.4], [.19, -.3], [.12, -.26]], 10, { axis: 'y', tint: 1.3 }); m.lathe('glow', [[.1, -.27], [.13, -.08], [.1, .1]], 8, { axis: 'y', hue: WARM.map(c => c * 2.4) }); m.lathe('bronze', [[.13, .1], [.2, .14], [.08, .25], [.03, .27]], 10, { axis: 'y', tint: 1.3 });
  for (const s of [-1, 1]) m.tube('bronze', [[s * .15, -.3, .02], [s * .19, -.06, .02], [s * .13, .13, .02]], .016, 4, { tint: 1.4 }); m.at();
  H.live.push((run, t) => { if (Math.abs(run.p.y - y) < 18 && Math.abs(run.p.x - x) < 30) H.view.draw.glow(x, y - .06, 1.7, WARM, .2 + .02 * Math.sin(t * 7 + x), d + .3); });
}
// Someone who came before. They get newer the higher you climb: divers in brass
// on the leg, and at the Macrophage's door the last one before RIG, still holding
// the paint roller. Past that there's nobody. { k: 'suit', x, y, kind, flip, d }
const WHO = { itch: ['sit', 'side', 'sit', 'hang', 'side', 'kneel'], rash: ['side', 'kneel', 'sit', 'kneel', 'painter', 'helmet'] };
PROPS.suit = (H, m, q) => {
  const n = (H.suits ||= []).push(q) - 1, S = H.view.suitSheet, kind = q.kind || (WHO[H.level.id] || ['sit', 'side', 'kneel'])[n % 6], f = S?.frames?.[kind]; if (!f) return;
  const px = S.ppu, W = S.width, V = S.height, flip = (q.flip ?? n % 2) ? -1 : 1, d = q.d ?? (kind === 'kneel' ? -2.7 : kind === 'hang' ? -1 : -1.05);
  const mat = H.suitMat ||= hook(new THREE.MeshStandardMaterial({ map: S.map, normalMap: S.normal, alphaTest: .4, roughness: .9, metalness: 0, emissive: '#ffffff', emissiveMap: S.map, emissiveIntensity: .1, side: THREE.DoubleSide }));
  const body = f => { // the anchor sits at the origin
    const g = new THREE.PlaneGeometry(f.w / px, f.h / px), uv = g.attributes.uv, u0 = f.x / W, u1 = (f.x + f.w) / W, v1 = 1 - f.y / V, v0 = 1 - (f.y + f.h) / V; g.translate((f.w / 2 - f.ax) / px, (f.ay - f.h / 2) / px, 0);
    uv.set([u0, v1, u1, v1, u0, v0, u1, v0]); if (flip < 0) { const P = g.attributes.position; for (let i = 0; i < 4; i++) P.setX(i, -P.getX(i)); g.setIndex([0, 1, 2, 2, 1, 3]); }
    const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; return o;
  };
  const o = new THREE.Group(), a = body(f); o.add(a); H.path.at(q.x, f.hangs ? q.y : q.y + f.foot / px - .03, d, o.position); o.rotation.set(0, H.path.heading(q.x), 0); H.group.add(o);
  if (f.hangs) { // on the end of a rope, turning a little at the end of each sway
    const b = body(S.frames.hang_1); b.visible = false; o.add(b);
    H.live.push((run, t) => { if (Math.abs(run.p.y - q.y) > 26) return; const s = Math.sin(t * .8 + q.x), v = Math.cos(t * .8 + q.x); o.rotation.z = s * .07 + (run.jolt || 0) * .2; if (Math.abs(v) < .06) { const back = Math.sin(t * .4 + q.x) > 0; a.visible = !back; b.visible = back; } });
  }
  if (kind === 'helmet') { m.at(q.x, q.y, d); m.lamp(flip * f.lx / px, (f.foot - f.ly) / px, .06, .07, .06, WARM, 3.2); m.at(); }
};
PROPS.rope = (H, m, q) => { const n = 12, l = q.l || 12; H.feet.push({ x: q.x, y: q.y, d: q.d ?? -1, up: 1, r: .04, of: q }); m.tube('bronze', Array.from({ length: n + 1 }, (_, i) => [q.x + Math.sin(i * .5) * .12, q.y - l * i / n, (q.d ?? -1) + Math.sin(i * .9) * .08]), .04, 5, { tint: 1.4 }); for (let i = 1; i < n; i += 2) { m.at(q.x + Math.sin(i * .5) * .12, q.y - l * i / n, q.d ?? -1); m.lathe('bronze', [[.09, -.05], [.09, .05]], 6, { axis: 'y' }); m.at(); } };
// The camp at the bottom: crates, a lamp on a pole, a tarp, a kettle.
PROPS.camp = (H, m, q) => {
  m.at(q.x, q.y, -2.4); for (const [x, y, s, z] of [[-1.6, 0, 1.1, 0], [-.4, 0, .8, .2], [-1.4, 1.1, .7, -.1], [2.2, 0, .9, -.2]]) m.box('painted', x - s / 2, y, z - s / 2, x + s / 2, y + s * .8, z + s / 2, .06, { tint: .9 });
  m.tube('bronze', [[3.4, 0, .4], [3.4, 3.1, .4], [3.0, 3.4, .5]], .05, 6); m.lamp(2.95, 3.25, .52, .3, .22, WARM, 9); m.box('plate_dark', 2.75, 3.3, .3, 3.15, 3.5, .6, .04);
  // A tarp over a line, pegged out in front: it hangs in folds and lets you see what's under it.
  const U = 14, V = 6, tarp = Array.from({ length: V + 1 }, (_, j) => Array.from({ length: U + 1 }, (_, i) => { const u = i / U, v = j / V, sag = .34 * Math.sin(u * 3.14); return [-3.5 + 4.1 * u + (v - .5) * (u - .5) * .5, .12 + (2.55 - sag) * v + .2 * v * u - .3 * Math.sin(v * 3.14) * (1 - .5 * Math.sin(u * 3.14)), 1.5 - 2.1 * v ** .8 + .09 * Math.sin(u * 19 + v * 2) * (1.15 - v)]; }));
  m.uvk = .22; m.grid('painted', tarp, { du: .55, dv: .3, hue: [.52, .66, .66], shade: (j, i) => .72 + .3 * Math.sin(i / U * 19 + j / V * 2) + .35 * j / V }); m.uvk = 1;
  m.tube('bronze', [[-3.5, 0, -.6], [-3.5, 2.86, -.6]], .05, 6); m.tube('bronze', [[.68, 0, -.6], [.68, 3.02, -.6]], .05, 6); m.tube('bronze', tarp[V].map(([x, y, d]) => [x, y + .03, d]), .03, 5, { tint: 1.4 });
  for (const [x, y] of [[-3.5, 2.8], [.68, 2.96]]) m.tube('bronze', [[x, y, -.6], [x + Math.sign(x + 1) * .9, .04, .5]], .02, 4, { tint: 1.4 }); m.at();
};
