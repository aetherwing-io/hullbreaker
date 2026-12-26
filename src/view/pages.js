// The menu, once the titan is down: every monster has the whole screen, and its own weather.
// The first page is the morning after (view/ending.js). These two come in over it from the right, like weather: the
// storm BRITTLE hangs in, and a sea at night without a breath of wind, with something standing in it that has no name yet.
// Each page is one rectangle right in front of the lens. Its paintings are put together in the shader, because light
// falls on all of them at once: a flash, the moon. ui/ridge.js says which page he's on (go), sound asks where we are (at).
import { THREE } from './shared.js';
import { tex, there } from './materials.js';
import { clamp, lerp, smooth } from '../core/math.js';

// The ring in the water. As long as it says NOT YET nobody is to guess what draws it, so it has no teeth. They're painted, and come in the day that
// level opens: true here, 'menu/teeth' in PLAN (materials.js), and studio/title/menu/pack.py puts the painting into art/menu.
const TEETH = 30, FANGS = false;

const art = k => tex(`art/menu/${k}.webp`, { repeat: false });
const A = { tower: art('tower'), claw: art('stand'), sea: art('sea'), fin: art('fin'), dock: art('dock'), ...(FANGS && { teeth: art('teeth') }) };   // named here, so that materials.js knows them in time. Nothing is fetched by that
const PACE = 1.25;                       // seconds from one page to the next
const TOWER = [1.5, .74], CLAW = 1.5, FIN = 1, DOCK = 1.5, SEA = [1.5, .4775];   // how wide each painting is for its height; where in it the tower and the horizon are

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
// p: a layer, by how much the screen's measure is stretched for it (xy) and where it begins (zw).
const HEAD = `
  varying vec2 v; uniform float time, k, aspect, still;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
  float fbm(vec2 p){ return noise(p) * .5 + noise(p * 2.03 + 7.) * .27 + noise(p * 4.1 + 3.) * .15 + noise(p * 8.3) * .08; }
  vec4 layer(sampler2D t, vec2 q){ vec2 o = step(vec2(0.), q) * step(q, vec2(1.)); return texture2D(t, clamp(q, 0., 1.)) * o.x * o.y; }
  // How far this page has come in, here: a front that rolls over the picture from the right, ragged like a cloud. edge: where it's just passing.
  float front(out float edge){
    float n = fbm(vec2(v.x * aspect * 1.6 - time * .1, v.y * 1.9 + time * .05)) + .35 * fbm(vec2(v.x * aspect * 5., v.y * 6. - time * .2)), at = mix(1.42, -.5, k), d = v.x - at + (n - .62) * .62 + (v.y - .5) * .1;
    edge = exp(-d * d * 26.) * smoothstep(0., .08, k) * smoothstep(1., .9, k); return smoothstep(-.05, .1, d);
  }`;

const STORM = `${HEAD}
  uniform sampler2D sky, tower, claw, cloud; uniform vec4 pSky, pTower, pClaw; uniform vec4 lit; uniform vec4 cape; uniform vec2 name; uniform vec4 line;
  float l2(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
  float rain(vec2 p, float many, float fast, float thin){ p.x += p.y * .16; p *= vec2(many, 2.2); float c = floor(p.x), h = hash(vec2(c, 3.)); p.y += time * fast * (.8 + .4 * h) + h * 17.; float r = floor(p.y), on = step(.55, hash(vec2(c, r))), y = fract(p.y), x = abs(fract(p.x) - .5); return on * smoothstep(0., .5, y) * smoothstep(1., .82, y) * smoothstep(thin, 0., x); }
  void main(){
    float edge, m = front(edge); if (m < .004) discard;
    vec2 at = v; float flash = lit.z;
    // The storm the level hangs in. A flash has a place, and what lies round it is lit from inside.
    vec2 q = at * pSky.xy + pSky.zw + vec2(time * .0011, 0.); vec3 c = texture2D(sky, q).rgb; c = c * c * .5 + c * .42;
    vec2 e = (at - lit.xy) * vec2(aspect, 1.3); float near = exp(-dot(e, e) * 5.); c += (c * 3. + vec3(.05, .09, .1)) * flash * near; c *= .62 + flash * .5;
    // Rags of cloud, slow, behind it.
    vec4 far = texture2D(cloud, vec2(at.x * .55 - time * .004 + .2, clamp((at.y - .04) * 1.7, 0., 1.))); c = mix(c, far.rgb * vec3(.2, .34, .37) * (.8 + 2.2 * flash * near), far.a * .55);
    // BRITTLE. What's fast to the tower holds still; the further out, the more it sways. Nothing in here is ever in a hurry.
    vec2 b = at * pTower.xy + pTower.zw; float out_ = smoothstep(.05, .42, abs(b.x - ${TOWER[1].toFixed(2)})) * still; b += vec2(.010 * sin(time * .43 + b.y * 3.), .020 * sin(time * .37 + b.x * 4.2)) * out_;
    vec4 t = layer(tower, b); float l = dot(t.rgb, vec3(.3, .59, .11)), warm = smoothstep(.25, .6, t.r - t.b) * smoothstep(.45, .8, l); vec3 body = t.rgb * vec3(.62, .66, .68) + t.rgb * vec3(.7, 1.05, 1.15) * flash * (.5 + 1.4 * near) + t.rgb * vec3(1.5, .85, .35) * warm * (.75 + .45 * sin(time * 1.1));
    float foot = smoothstep(.10, .34, at.y + .05 * sin(at.x * 9.) + .06 * noise(vec2(at.x * 7. - time * .05, 2.))); body *= 1. - .5 * smoothstep(name.x, name.x - .16, at.x) * smoothstep(.40, .56, at.y); c = mix(c, body, t.a * foot);
    c += rain(vec2(at.x * aspect, at.y), 58., 3.4, .10) * vec3(.10, .15, .16) * (.55 + 3.2 * flash);
    // The sentence under the name runs out over the arm. Behind it, and only there, it's darker. line: where it ends, its middle, how high, how much.
    { float e = (at.y - line.y) / line.z; c *= 1. - line.w * exp(-e * e) * (1. - smoothstep(line.x, line.x + .08, at.x)); }
    // Cloud between it and us, low down.
    vec4 mid = texture2D(cloud, vec2(at.x * .8 + time * .009, clamp(at.y * 2.3 + .05, 0., 1.))); c = mix(c, mid.rgb * vec3(.16, .29, .32) * (1. + 2. * flash * near), mid.a * .8 * smoothstep(.46, .1, at.y));
    // The claw, and he's on his feet. cape: where his scarf begins and ends, how far up and down it may beat.
    vec2 a = at * pClaw.xy + pClaw.zw; float s = clamp((a.x - cape.x) / max(cape.y - cape.x, .001), 0., 1.), in_ = step(cape.x, a.x) * step(a.x, cape.y + .05) * smoothstep(cape.w * 2.6, cape.w * 1.2, abs(a.y - cape.z)); a.y += in_ * still * cape.w * s * (.42 * sin(s * 7. - time * 9.) + .2 * sin(s * 13. - time * 14.));
    vec4 f = layer(claw, a); float top = f.a * (1. - layer(claw, a + vec2(0., .012)).a); vec3 fore = mix(vec3(l2(f.rgb)), f.rgb, .82) * vec3(.50, .60, .64) + f.rgb * vec3(.7, 1., 1.1) * flash * .9 + top * (1. - .8 * in_) * vec3(.35, .55, .58) * (.10 + flash);
    float cloth = smoothstep(.12, .3, f.r - f.g - .5 * f.b); fore += top * (1. - cloth) * (1. - in_) * step(.965, hash(floor(vec2(at.x * aspect, at.y) * 260.) + floor(time * 14.))) * vec3(.5, .7, .72); c = mix(c, fore, f.a);
    c += rain(vec2(at.x * aspect, at.y) + 3.1, 20., 4.6, .045) * vec3(.09, .13, .14) * (.45 + 2.6 * flash);
    c = mix(c, vec3(.10, .17, .19) * (1. + 1.5 * flash), edge * .8);
    gl_FragColor = vec4(c * m, m);
  }`;

const NIGHT = `${HEAD}
  uniform sampler2D sea, fin, dock; uniform vec4 pSea, pFin, pDock, ring; uniform float line, open_; uniform vec4 poke;
  ${FANGS ? `uniform sampler2D teeth;
  // One fang of the ring: a: where on the ring, q: this point of the water.
  vec4 fang(float n, vec2 q, float a, float lod){
    vec2 o = ring.xy + vec2(cos(a), sin(a) * ring.w) * ring.z * open_; float deep = .5 - .5 * sin(a), size = mix(.75, 1.9, deep) * ring.z * .20 * (.85 + .3 * hash(vec2(n, 9.))), h = hash(vec2(n, 5.)); vec2 p = (q - o) / vec2(size * .5, size) + vec2(.5, .46 - .07 * sin(time * .5 + n * 1.7)); if (n == poke.w && poke.z < 9.) p.y -= .30 * smoothstep(0., .25, poke.z) * exp(-max(0., poke.z - .5) * 1.1);
    if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) return vec4(0.); float cell = floor(h * 6.); vec4 c = textureLod(teeth, vec2((cell + clamp(p.x, .04, .96)) / 6., p.y), lod); float under = smoothstep(.50, .42, p.y); return vec4(c.rgb * mix(vec3(1.), vec3(.30, .52, .56), under), c.a * mix(1., .62 * smoothstep(-.1, .45, p.y), under) * mix(.55, 1., deep));
  }` : ''}
  void main(){
    float edge, m = front(edge); if (m < .004) discard;
    vec2 at = v; float d = max(0., line - at.y), wet = step(at.y, line);
    // The water. The further off, the finer.
    float row = 1. / (d + .012), w1 = noise(vec2(at.x * aspect * (6. + row * .5), row * 3.4 - time * .5)), w2 = noise(vec2(at.x * aspect * 14. + 5., row * 7. + time * .8)); vec2 wave = vec2((w1 - .5) * .05 + (w2 - .5) * .03, (w2 - .5) * .02) * smoothstep(0., .3, d) * wet;
    vec2 w = (at + wave) * pSea.xy + pSea.zw; w.x = abs(mod(w.x + 1., 2.) - 1.); vec3 c = textureGrad(sea, w, dFdx(at) * pSea.xy, dFdy(at) * pSea.xy).rgb; c *= mix(1., .75 + .7 * w1, wet * .8);
    // What stands out there, and stands on its head in the water. It breathes, no more than that.
    vec2 b = at; b.y -= .004 * sin(time * .55) * still; vec4 f = layer(fin, b * pFin.xy + pFin.zw); f *= step(line - .001, at.y); c = mix(c, f.rgb * vec3(.72, .74, .78), f.a);
    vec2 r = vec2(at.x + wave.x * 1.6, line + d * 1.12 + wave.y); vec4 g = layer(fin, r * pFin.xy + pFin.zw) * wet; c = mix(c, g.rgb * vec3(.24, .24, .25) + c * .25, g.a * .72 * smoothstep(.42, .0, d));
    c += vec3(.42, .55, .58) * wet * layer(fin, vec2(at.x, line + .01) * pFin.xy + pFin.zw).a * smoothstep(.012, 0., d) * w2 * w2 * .55;
    // The ring. It goes round, slowly; and every so often it draws itself a little closer.
    if (wet > .5) { vec2 q = vec2(at.x * aspect, at.y) + wave * vec2(.05, .16) * smoothstep(.0, .3, d), o = (q - ring.xy) / (ring.z * open_); ${FANGS ? `float turn = time * .035 * still, unit = 6.28318 / ${TEETH}., lod = 1.5;
      if (abs(o.x) < 1.12) { float ac = acos(clamp(o.x, -1., 1.)); vec4 s = vec4(0.); for (int j = 0; j < 2; j++) { float a = j == 0 ? ac : -ac; float n0 = floor((a - turn) / unit + .5); for (int i = -1; i <= 1; i++) { float n = n0 + float(i), aa = n * unit + turn; vec4 z = fang(mod(n + ${TEETH * 4}., ${TEETH}.), q, aa, lod); s = z.a > .004 ? vec4(mix(s.rgb, z.rgb, z.a), max(s.a, z.a)) : s; } } c = mix(c, s.rgb * vec3(.40, .50, .53), s.a * .92); }` : ''}
      float rim = abs(length(vec2(o.x, o.y / ring.w)) - 1.); c += vec3(.16, .23, .25) * smoothstep(.10, 0., rim) * (.3 + .7 * w2) * .4; }
    // He has asked, and it isn't time yet: one fang comes up a little, and a ripple runs from it. That's all the answer there is.
    if (poke.z < 5. && wet > .5) { vec2 q = (vec2(at.x * aspect, at.y) - poke.xy) * vec2(1., 1. / .24); float r = length(q), age = poke.z; for (int i = 0; i < 3; i++) { float a = age - float(i) * .32; if (a > 0.) c += vec3(.30, .38, .38) * exp(-pow((r - a * .17) * (46. - 7. * a), 2.)) * exp(-a * 1.3) * (.6 + .4 * w2); } }
    // A breath of haze on the horizon.
    c = mix(c, vec3(.13, .17, .17), .24 * exp(-pow((at.y - line - .015) * 16., 2.)) * (.45 + fbm(vec2(at.x * aspect * 1.4 - time * .012, at.y * 7.))));
    vec4 k_ = layer(dock, at * pDock.xy + pDock.zw); c = mix(c, k_.rgb * vec3(.8, .85, .88), k_.a);
    c = mix(c, vec3(.035, .075, .09), edge * .85);
    gl_FragColor = vec4(c * m, m);
  }`;

export class Pages {
  constructor(ending, view) {
    this.e = ending; this.v = view; this.p = 0; this.want = 0; this.t = 0; this.bolt = 2.4; this.since = 9;
    const one = { value: 1 }, T = this.time = { value: 0 }, R = this.aspect = { value: 1.6 }, S = this.still = one, v4 = () => ({ value: new THREE.Vector4() }), sheet = (frag, uniforms, order) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: VERT, fragmentShader: frag, uniforms: { time: T, aspect: R, still: S, k: { value: 0 }, ...uniforms } })); m.renderOrder = order; m.frustumCulled = false; m.visible = false; ending.S.add(m); return m; };
    const sky = view.sky.map('sky_tower'), cloud = view.sky.map('cloud_2');
    this.storm = sheet(STORM, { sky: { value: sky }, cloud: { value: cloud }, tower: { value: A.tower }, claw: { value: A.claw }, pSky: v4(), pTower: v4(), pClaw: v4(), lit: v4(), cape: { value: new THREE.Vector4(.612, .84, .596, .036) }, name: { value: new THREE.Vector2(.5, 0) }, line: { value: this.line = new THREE.Vector4(0, 0, 1, 0) } }, 50);
    this.night = sheet(NIGHT, { sea: { value: A.sea }, fin: { value: A.fin }, dock: { value: A.dock }, ...(FANGS && { teeth: { value: A.teeth } }), pSea: v4(), pFin: v4(), pDock: v4(), ring: v4(), line: { value: .5 }, open_: { value: 1 }, poke: { value: new THREE.Vector4(0, 0, 99, -1) } }, 51);
    this.ready(2);   // fetch them now, not when he turns
  }
  // He wants page n: 0 the morning, 1 the storm, 2 the night. now: without the way there.
  // Nothing comes in before its paintings are there: then the weather is a little late, that's all.
  go(n, now) { this.want = n; if (now && this.ready(n)) this.p = n; }
  ready(n) { const on = m => Object.values(m.material.uniforms).filter(u => u.value?.isTexture && !there(u.value)).length === 0; return n <= 0 || on(this.storm) && (n <= 1 || on(this.night)); }
  // The fang nearest to him, in front.
  poke() { const P = this.night.material.uniforms.poke.value, unit = 2 * Math.PI / TEETH, turn = this.t % 3600 * .035 * this.still.value, n = Math.round((-Math.PI * .60 - turn) / unit); P.w = ((n % TEETH) + TEETH) % TEETH; P.z = 0; this.fang = n; }
  // The point (u, v) of a painting goes to (x, y) of the screen, both from the top left; size: how high it is, in screens. What the shader needs for that.
  put(out, wide, u, v, x, y, size) { const a = this.aspect.value, sx = a / (size * wide), sy = 1 / size; out.set(sx, sy, u - x * sx, 1 - v - (1 - y) * sy); }
  frame(dt, claw, calm) {
    this.t += dt; this.time.value = this.t % 3600; this.still.value = calm ? .25 : 1; const a = this.aspect.value = this.v.aspect, tall = smooth(1.15, .8, a), S = this.storm.material.uniforms, N = this.night.material.uniforms;
    const to = this.want > this.p && !this.ready(Math.min(this.want, Math.floor(this.p) + 1)) ? this.p : this.want, d = to - this.p; this.p = calm && Math.abs(d) > .02 ? this.p + d * Math.min(1, dt * 7) : Math.abs(d) < dt / PACE ? to : this.p + Math.sign(d) * dt / PACE;
    const k1 = clamp(this.p, 0, 1), k2 = clamp(this.p - 1, 0, 1); this.storm.visible = k1 > 0 && k2 < 1; this.night.visible = k2 > 0; S.k.value = k1 >= 1 ? 1 : lerp(k1, k1 * k1 * (3 - 2 * k1), .7); N.k.value = k2 >= 1 ? 1 : lerp(k2, k2 * k2 * (3 - 2 * k2), .7);
    if (this.storm.visible) {
      const L = this.v.sentence; if (L) this.line.set(L.x, L.y, L.h, .72);
      // Lightning: every few seconds, somewhere behind it all. It strikes once and dies away: a whole screen that flickers can make people ill. calm: only a glow. onFlash: for the thunder, with where it was, 0 left to 1 right.
      this.bolt -= dt; this.since += dt; if (this.bolt < 0) { this.bolt = 3.5 + Math.random() * 6; this.since = 0; S.lit.value.set(lerp(.34, .95, Math.random()), lerp(.45, .92, Math.random()), 0, 0); this.v.onFlash?.(S.lit.value.x); }
      const s = this.since; S.lit.value.z = calm ? .4 * Math.max(0, Math.sin(Math.min(1, s / 1.6) * Math.PI)) : s < .05 ? s / .05 : Math.exp(-(s - .05) * 2.4) * (s < 3 ? 1 : 0);
      const h = Math.max(1, a / 2 * 1.05); this.put(S.pSky.value, 2, .60, .5, lerp(.62, .5, tall), .5, h);
      this.put(S.pTower.value, TOWER[0], TOWER[1], lerp(0, .32, tall), lerp(.805, .70, tall), lerp(-.03, .44, tall), lerp(Math.max(.93, a / 1.5 * .62), .60, tall)); S.name.value.x = lerp(Math.min(.56, .98 / a), .1, tall); this.put(S.pClaw.value, CLAW, ...claw);
    }
    if (this.night.visible) {
      const h = clamp(a / 1.5 * 1.02, 1.02, 1.16), x = lerp(.62, .5, tall), y = .52; this.put(N.pSea.value, SEA[0], .612, SEA[1], x, y, h); N.line.value = 1 - y;
      const big = lerp(.42, .34, tall); this.put(N.pFin.value, FIN, .5, 1, lerp(.74, .60, tall), y + .004, big); this.put(N.pDock.value, DOCK, 1, 1, lerp(1.02, 1.34, tall), 1.02, lerp(.62, .5, tall));
      N.ring.value.set(lerp(.70, .55, tall) * a, 1 - lerp(.655, .64, tall), Math.min(.52, a * lerp(.27, .43, tall)), .17); N.open_.value = 1 - .10 * smooth(.35, 1, Math.sin(this.t * .42));
      const P = N.poke.value, r = N.ring.value; if (P.z < 9) { const q = this.fang * 2 * Math.PI / TEETH + this.time.value * .035 * this.still.value; P.z += dt; P.x = r.x + Math.cos(q) * r.z * N.open_.value; P.y = r.y + Math.sin(q) * r.w * r.z * N.open_.value; }
    }
  }
  // Is the morning still to be seen behind them?
  get over() { return this.p >= 1; }
  dispose() { for (const m of [this.storm, this.night]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
