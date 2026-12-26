import { THREE, U, AIR_GLSL, airUniforms } from './shared.js';
import { tex } from './materials.js';
import { Rng } from '../core/math.js';

export const MOODS = {
  leg: { sky: 'sky_storm', near: '#0c2630', far: '#2b6872', glow: '#a8602f', key: '#ffc58a', keyP: 3.1, hemi: ['#6fb6c2', '#5a3a26'], hemiP: 2.5, rim: '#5cc3d0', rain: 1, wet: .7, fog: [26, 130, .88], expo: 1.34 },
  knee: { sky: 'sky_storm', near: '#120f12', far: '#3a2a20', glow: '#c8551c', key: '#ffb066', keyP: 2.4, hemi: ['#6b7f86', '#3a1c0c'], hemiP: 1.8, rim: '#e08a4a', rain: 0, wet: .35, fog: [26, 90, .92], expo: 1.5, inside: true },
  ribs: { sky: 'sky_above', near: '#0d1c33', far: '#335a86', glow: '#8f7bd0', key: '#dfe9ff', keyP: 3, hemi: ['#5f86c0', '#1a1420'], hemiP: 1.2, rim: '#8fc0ff', rain: 0, wet: .2, fog: [30, 170, .85], expo: 1.25 },
  throat: { sky: 'sky_fever', near: '#1c070c', far: '#6b1f1c', glow: '#ff6a2a', key: '#ff9a5c', keyP: 2.8, hemi: ['#a04a44', '#300a08'], hemiP: 1, rim: '#ff6f4a', rain: 0, wet: .5, fog: [24, 110, .92], expo: 1.25 },
  dawn: { sky: 'sky_dawn', near: '#2b4a58', far: '#e0b27a', glow: '#ffd48a', key: '#ffe2ae', keyP: 3.6, hemi: ['#9fc4cf', '#5a3b22'], hemiP: 1.3, rim: '#ffe0a8', rain: 0, wet: .2, fog: [36, 260, .8], expo: 1.25 },
};

export class Sky {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.maps = {};
    this.dome = new THREE.Mesh(new THREE.CylinderGeometry(520, 520, 620, 48, 1, true), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { t: { value: null }, glow: U.fogGlow, far: U.fogFar, flash: U.flash, power: { value: 1.15 }, fever: U.fever },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec3 glow, far; uniform float flash, power, fever;
        void main(){ vec3 c = texture2D(t, vec2(1. - v.x, v.y) * vec2(2., 1.)).rgb; c = mix(far * .3, c, smoothstep(.12, .34, v.y)); c = mix(c, c * vec3(1.5, .6, .5), fever * .5);
        c *= power * (1. + flash * .9 * smoothstep(.2, .6, v.y)); gl_FragColor = vec4(c, 1.); }`,
    }));
    this.dome.renderOrder = -10; this.dome.frustumCulled = false; this.group.add(this.dome);
    // Its bottom, in the colour of its lower edge: from below the first deck you look past that edge.
    const flat = new THREE.CircleGeometry(520, 48).rotateX(Math.PI / 2), under = new THREE.Mesh(flat, this.dome.material); flat.attributes.uv.array.fill(0); under.position.y = -310; under.renderOrder = -10; under.frustumCulled = false; this.dome.add(under);

    this.key = new THREE.DirectionalLight('#fff', 3); this.key.castShadow = true;
    const s = this.key.shadow; s.mapSize.set(3072, 3072); s.bias = -.0006; s.normalBias = .035; s.radius = 3; s.intensity = .84;
    Object.assign(s.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 110 });
    this.hemi = new THREE.HemisphereLight('#fff', '#000', 1);
    this.fill = new THREE.DirectionalLight('#7fd6e4', .9);
    scene.add(this.key, this.key.target, this.hemi, this.fill, this.fill.target);

    const n = 1500, r = new Rng(4), pos = new Float32Array(n * 6), k = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const x = r.range(-1, 1), y = r.next(), z = r.range(-1, 1), v = r.range(.8, 1.25); pos.set([x, y, z, x, y, z], i * 6); k.set([v, 0, v, 1], i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 2));
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: U.time, at: { value: new THREE.Vector3() }, gust: { value: 0 }, power: { value: 1 }, flash: U.flash },
      vertexShader: `attribute vec2 k; uniform float time, gust; uniform vec3 at; varying float a;
        void main(){ vec3 b = vec3(46., 34., 26.); vec3 p = position; p.y = fract(p.y - time * k.x * 1.5 - floor(at.y / b.y) * 0.); p = vec3(p.x * b.x, (p.y - .5) * b.y, p.z * b.z);
        float slant = .16 + gust * .4; p.x += -p.y * slant; if (k.y > .5) { p.y += 1.5; p.x -= 1.5 * slant; } a = k.y; gl_Position = projectionMatrix * viewMatrix * vec4(at + p, 1.); }`,
      fragmentShader: 'varying float a; uniform float power, flash; void main(){ gl_FragColor = vec4(vec3(.45, .7, .78) * (1. + flash * 3.), a * .17 * power); }',
    }));
    this.rain.frustumCulled = false; this.group.add(this.rain);
    this.cards = [];
    this.bolt = 4;
  }
  // Until it has loaded, a sky is a plain colour and a cloud is nothing at all.
  map(k) { return (this.maps[k] ||= tex(`art/sky/${k}.webp`, { fall: k.startsWith('sky') ? '#14120f' : 'rgba(0,0,0,0)' })); }

  set(theme, path, level) {
    const m = this.m = MOODS[theme] || MOODS.leg;
    this.dome.material.uniforms.t.value = this.map(m.sky);
    U.fogNear.value.set(m.near); U.fogFar.value.set(m.far); U.fogGlow.value.set(m.glow); U.rim.value.set(m.rim); U.wet.value = m.wet;
    U.fogDepth.value.set(...m.fog, 0);
    this.key.color.set(m.key); this.key.intensity = m.keyP; this.hemi.color.set(m.hemi[0]); this.hemi.groundColor.set(m.hemi[1]); this.hemi.intensity = m.hemiP;
    this.rain.visible = !!m.rain;
    for (const { g } of this.cards) { this.group.remove(g); g.geometry.dispose(); g.material.dispose(); } this.cards = [];
    if (!m.inside) this.scenery(path, level);
  }
  card(k, w, h, x, y, z, o = {}) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: this.map(k) }, op: { value: o.op ?? 1 }, tint: { value: new THREE.Color(o.tint || '#ffffff') }, ...airUniforms(), haze: { value: o.haze ?? .5 } },
      vertexShader: 'varying vec2 v; varying vec3 vWorld; void main(){ v = uv; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: AIR_GLSL + 'varying vec2 v; uniform sampler2D t; uniform float op, haze; uniform vec3 tint; void main(){ vec4 c = texture2D(t, v); if (c.a < .01) discard; c.rgb *= tint; c.rgb = mix(c.rgb, uFogFar, haze) + uFlash * .25 * c.a; gl_FragColor = vec4(c.rgb, c.a * op); }',
    }));
    g.position.set(x, y, z); g.renderOrder = -5; this.group.add(g);
    const c = { g, ...o, x, y, z }; this.cards.push(c); return c;
  }
  scenery(path, level) {
    // Clouds ring the limb at several distances; the far leg stands beyond them.
    const r = new Rng(9), lo = Math.min(...level.floors.map(f => f.y0)), hi = Math.max(...level.floors.map(f => f.y1));
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * 6.283 + r.range(-.1, .1), R = r.range(120, 330), w = r.range(90, 190);
      this.card('cloud_' + (1 + i % 4), w, w * .42, Math.cos(a) * R, r.range(lo - 40, hi + 40), Math.sin(a) * R, { op: r.range(.35, .8), haze: r.range(.15, .5), drift: r.range(-1.2, 1.2), a, R, face: true });
    }
  }
  update(run, cam, dt) {
    const p = cam.look, m = this.m;
    this.dome.position.set(cam.c.position.x, 120 + p.y * .75, cam.c.position.z);
    // The sun hangs over your left shoulder on every face, so ledges always
    // throw their shadow down and back onto the hull.
    const h = cam.head - .62, d = 52;
    this.key.position.set(p.x + Math.sin(h) * d * .8, p.y + d * .78, p.z + Math.cos(h) * d * .8);
    this.key.target.position.copy(p); this.key.target.updateMatrixWorld();
    const f = cam.head + 2.2; this.fill.position.set(p.x + Math.sin(f) * 40, p.y - 6, p.z + Math.cos(f) * 40); this.fill.target.position.copy(p); this.fill.target.updateMatrixWorld();
    for (const c of this.cards) if (c.face) { c.a += c.drift * dt / c.R; c.g.position.set(p.x + Math.cos(c.a) * c.R, c.y, p.z + Math.sin(c.a) * c.R); c.g.lookAt(cam.c.position.x, c.y, cam.c.position.z); }
    if (m.rain) {
      this.rain.material.uniforms.at.value.copy(p); this.rain.rotation.set(0, 0, 0);
      this.bolt -= dt;
      if (this.bolt < 0) { this.bolt = 9 + Math.random() * 14; this.strike = .5; this.onBolt?.(); }
    }
    // One stroke that dies away, not two: nothing large may go light and dark more than three times a second.
    if (this.strike > 0) { this.strike -= dt; const s = this.strike; U.flash.value = s > .45 ? Math.max(0, .5 - s) / .05 : s > 0 ? Math.exp((s - .45) * 6) : 0; } else U.flash.value = 0;
    this.key.intensity = m.keyP + U.flash.value * .9;
  }
}
