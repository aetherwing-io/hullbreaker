import { THREE, U, hook, AIR_GLSL, airUniforms } from '../shared.js';
import { THEMES } from '../hull.js';
import { PROPS } from '../props.js';
import { Mesher, WARM, RED, CYAN } from '../mesher.js';
import { Rng, lerp, smooth } from '../../core/math.js';

const FREE = { bends: [], span: () => ({ x: 0, px: 0, pz: 0, c: 1, s: 0 }), mitre: (x, y, d, o) => o.set(x, y, d) };
export const freeMesher = (uvk = 1) => { const m = new Mesher(FREE); m.uvk = uvk; m.at(0, 0, 0); return m; };

const base = THEMES.leg;
THEMES.leg = H => { base(H); farLeg(H); ground(H); };

// The other leg. It plants on the footfall and swings through between them, a
// couple of hundred metres of machine going past in the rain.
export function farLeg(H, o = {}) {
  const g = new THREE.Group(), thigh = new THREE.Group(), shin = new THREE.Group(), foot = new THREE.Group(), r = new Rng(31);
  const plates = (m, R0, R1, y0, y1, n, k = 'plate') => {
    m.lathe('plate_dark', [[R0 * .72, y0], [R0 * .8, lerp(y0, y1, .3)], [R1 * .82, lerp(y0, y1, .8)], [R1 * .66, y1]], 14, { axis: 'y', tint: 1.3 });
    for (let i = 0; i < n; i++) for (let j = 0; j < 7; j++) {
      const a = j / 7 * 6.283 + i * .3, u = (i + .5) / n, y = lerp(y0, y1, u), R = lerp(R0, R1, u), w = R * 1.02, h = Math.abs(y1 - y0) / n * 1.06;
      m.at(Math.cos(a) * R * .8, y, Math.sin(a) * R * .8, 0, 1, Math.PI / 2 - a);
      m.plate(r.chance(.7) ? k : 'shell', [[-w * .42, -h * .5], [w * .42, -h * .5], [w * .5, -h * .36], [w * .5, h * .3], [w * .36, h * .5], [-w * .36, h * .5], [-w * .5, h * .3], [-w * .5, -h * .36]], -2, 1.6, .7, { lift: (x, yy) => (.5 - yy / h) * 2.4 - (x / w) ** 2 * w * .5, strips: 5, side: 'plate_dark', tint: r.range(.85, 1.1), du: r.next() });
      if (r.chance(.5)) for (let q = 0; q < 6; q++) if (r.chance(.7)) m.lamp((q - 3) * 1.4, r.range(-h * .3, h * .3), 3.4, .7, .9, WARM, r.range(2, 5));
    }
    m.at(0, 0, 0);
  };
  const joint = (m, R) => { for (const s of [1, -1]) { m.at(0, 0, 0, 0, 1, s > 0 ? 0 : Math.PI); m.at(0, 0, s * R * .55, 0, 1, s > 0 ? 0 : Math.PI); m.hub('plate', R, { depth: R * .3 }); } m.at(0, 0, 0); };
  let m = freeMesher(.55); plates(m, 17, 26, 8, 120, 6); joint(m, 17); thigh.add(m.build(H.mats, { cast: false }));
  m = freeMesher(.55); plates(m, 10, 16, -96, -8, 6); m.tube('bronze', [[12, -88, 6], [15, -40, 9], [13, -6, 10]], 1.7, 8); m.tube('bronze', [[-12, -88, 6], [-15, -40, 9], [-13, -6, 10]], 1.7, 8); shin.add(m.build(H.mats, { cast: false }));
  m = freeMesher(.55); joint(m, 11);
  for (const [x, z, w, l] of [[0, 14, 9, 30], [-13, 10, 7, 24], [13, 10, 7, 24], [0, -14, 9, 18]]) { m.at(x, -13, z); m.box('plate', -w / 2, -7, -l / 2, w / 2, 5, l / 2, 1.6, { top: 'plate' }); m.box('bone', -w * .4, -7, l / 2 - 2, w * .4, -1, l / 2 + 5, 1.4); }
  foot.add(m.build(H.mats, { cast: false }));
  g.add(thigh); thigh.add(shin); shin.add(foot); foot.position.y = -98;
  const f = H.path.faces[Math.min(1, H.path.faces.length - 1)], c = H.path.at((f.x0 + f.x1) / 2, 0, -31, new THREE.Vector3());
  const at = o.at || [-150, -120], top = o.top ?? 78;
  H.group.add(g);
  H.live.push((run, t, dt) => {
    const b = run.titan, u = b.t / b.gait; // 1 = footfall
    const swing = smooth(.42, .97, u), lift = Math.sin(Math.PI * smooth(.4, 1, u)), stay = 1 - smooth(0, .45, u);
    const reach = lerp(stay - .5, swing - .5, u > .43 ? 1 : 0) * 62;
    g.position.set(c.x + at[0] + reach * .72, top + 66 + lift * 9, c.z + at[1] + reach * .72);
    const h = .8; g.rotation.y = h;
    thigh.rotation.x = -reach * .0062 - lift * .32; shin.rotation.x = lift * .72 + .04; foot.rotation.x = -lift * .38 + reach * .003;
  });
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
// STOP, the way tired people paint it: a stencil, a roller, or a brush.
export function word(text, style = 'stencil', color = '#efe3c8') {
  const key = text + style + color; if (paints[key]) return paints[key];
  const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const g = c.getContext('2d'), r = new Rng(text.length * 7 + style.length);
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (style === 'stencil') { g.font = '900 330px "Hull Heavy", "Arial Black", Impact, sans-serif'; g.save(); g.translate(512, 200); g.scale(Math.min(1, 960 / g.measureText(text).width), 1); g.fillText(text, 0, 0); g.restore(); g.globalCompositeOperation = 'destination-out'; for (let i = 1; i < text.length * 2; i++) g.fillRect(1024 * i / (text.length * 2) - 9 + r.range(-4, 4), 0, 18, 384); }
  else { // brushed letters, stroke by stroke
    const GL = { S: [[[.9, .12], [.5, 0], [.1, .16], [.16, .42], [.8, .56], [.9, .84], [.5, 1], [.08, .86]]], T: [[[0, .05], [1, 0]], [[.5, .02], [.46, 1]]], O: [[[.5, 0], [.08, .3], [.12, .8], [.52, 1], [.92, .7], [.86, .2], [.48, 0]]], P: [[[.12, 1], [.1, 0], [.8, .06], [.92, .34], [.6, .54], [.12, .52]]], U: [[[.06, 0], [.1, .8], [.5, 1], [.9, .78], [.92, 0]]], '<': [[[1.02, .5], [.04, .5]], [[.44, .1], [.02, .5], [.46, .9]]] };
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = color;
    [...text].forEach((ch, i) => { for (const st of GL[ch] || []) for (let k = 0; k < 16; k++) { g.lineWidth = 9; g.globalAlpha = r.range(.4, .95); g.beginPath(); st.forEach(([x, y], n) => { const X = 60 + i * 235 + x * 175 + (k - 8) * 3.2 + r.range(-2, 2), Y = 55 + y * 265 + (k - 8) * 1.4 + r.range(-3, 3); n ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); } });
    g.globalAlpha = 1; for (let i = 0; i < 9; i++) { g.lineWidth = r.range(3, 8); const x = r.range(80, 960), y = r.range(180, 300); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-3, 3), y + r.range(20, 80)); g.stroke(); }
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 700; i++) { g.globalAlpha = r.range(.1, .9); const s = r.next() ** 4 * 34 + 2; g.beginPath(); g.ellipse(r.range(0, 1024), r.range(0, 384), s, s * r.range(.2, 1), r.range(0, 3), 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (paints[key] = t);
}
const plane = (H, tex, w, h, x, y, d, o = {}) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, o.seg || 1, o.seg || 1), hook(new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: .05, roughness: .9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false, ...o.mat })));
  H.path.at(x, y, d, m.position); m.rotation.set(0, H.path.heading(x), 0); m.rotateZ(o.rot || 0); m.receiveShadow = true; H.group.add(m); return m;
};
// Paint on the hull: { k: 'paint', x, y, w, d, style, text, rot }
PROPS.paint = (H, m, q) => {
  const w = q.w || 6; if (q.board !== false) { m.at(q.x, q.y, (q.d ?? -2.6) - .12, q.rot || 0); m.plate(q.on || 'plate_dark', [[-w * .54, -w * .21], [w * .52, -w * .21], [w * .56, -w * .1], [w * .56, w * .2], [-w * .52, w * .2], [-w * .56, w * .1]], -.5, 0, .12, { tint: 1.2 }); m.at(); }
  plane(H, word(q.text || 'STOP', q.style, q.color), w, w * .375, q.x, q.y, (q.d ?? -2.6) + .02, { rot: q.rot });
  if (q.lit) { // work lamps on arms over the top edge: this one is meant for you
    for (const s of [-1, 1]) { m.at(q.x + s * w * .27, q.y + w * .2, q.d ?? -2.6, q.rot || 0); m.tube('bronze', [[0, 0, -.1], [0, .34, .1], [0, .36, .5]], .05, 5); m.box('dark', -.24, .22, .34, .24, .42, .7, .04); m.lamp(0, .32, .71, .36, .12, WARM, 7); m.at(); }
    H.live.push(run => { if (Math.abs(run.p.y - q.y) < 22) for (const s of [-1, 1]) H.view.draw.glow(q.x + s * w * .27, q.y + w * .2 + .2, 1.9, WARM, .3, (q.d ?? -2.6) + .8); });
  }
};
// A cloth banner hung between two lines, moving in the wind.
PROPS.cloth = (H, m, q) => {
  const w = q.w || 7, h = w * .4, c = document.createElement('canvas'); c.width = 1024; c.height = 420; const g = c.getContext('2d'), r = new Rng(Math.floor(q.x * 3) + 1);
  g.fillStyle = q.cloth || '#8d2f1b'; g.beginPath(); g.moveTo(0, 0); g.lineTo(1024, 0); for (let i = 16; i >= 0; i--) g.lineTo(i * 64, 392 - (i % 2) * r.range(6, 40) - (q.torn && i > 9 ? (i - 9) * 26 : 0)); g.fill();
  g.globalAlpha = .25; for (let i = 0; i < 80; i++) { g.fillStyle = r.chance(.5) ? '#000' : '#d8a070'; g.fillRect(r.range(0, 1024), 0, r.range(1, 5), 420); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-atop'; g.drawImage(word(q.text || 'STOP', q.style || 'brush').image, 40, 20, 944, 354);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, side: THREE.DoubleSide, roughness: .95, metalness: 0 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 24, 8), hook(mat)); H.path.at(q.x, q.y, q.d ?? -1.4, mesh.position); mesh.rotation.y = H.path.heading(q.x); mesh.castShadow = true; H.group.add(mesh);
  const P = mesh.geometry.attributes.position, rest = P.array.slice();
  H.live.push((run, time) => {
    if (Math.abs(run.p.y - q.y) > 26) return;
    const gust = 1 + .5 * Math.sin(time * .7 + q.x) + (run.jolt || 0) * 3;
    for (let i = 0; i < P.count; i++) { const x = rest[i * 3], y = rest[i * 3 + 1], k = (h / 2 - y) / h; P.setXYZ(i, x + Math.sin(time * 2 + y) * .05 * k, y - .12 * (1 - (2 * x / w) ** 2), (Math.sin(x * 1.3 - time * 4.2) * .24 + Math.sin(x * 2.9 - time * 6.7) * .09) * k * gust); }
    P.needsUpdate = true; mesh.geometry.computeVertexNormals();
  });
  m.at(q.x, q.y + h / 2, q.d ?? -1.4); m.tube('bronze', [[-w / 2 - 1.6, 1.1, -1], [-w / 2, 0, 0], [0, -.12, 0], [w / 2, 0, 0], [w / 2 + 1.6, 1.1, -1]], .035, 5); m.at();
};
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
  m.poly('painted', [[-3.2, .1, 1.1], [1.4, .1, 1.3], [1.0, 2.7, -.6], [-2.9, 2.5, -.7]], { hue: [.6, .75, .8] }); m.at();
};
