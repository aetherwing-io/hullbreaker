import { THREE } from './shared.js';

// HDR scene, soft bloom, filmic curve, grade. One small chain, no dependencies.
// When frames come late we draw into a smaller part of the same buffers: K is that part. So
// going down or up again costs nothing; new buffers would freeze the picture for a third of
// a second, just when it's tight. Nothing may be read beyond K: there lies an old frame.
const K = { value: new THREE.Vector2(1, 1) };
const VERT = 'varying vec2 v; uniform vec2 K; void main(){ v = uv * K; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'uniform vec2 K;\n' + frag, uniforms: { ...uniforms, K }, depthTest: false, depthWrite: false });

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const t = () => ({ value: null });
    this.down = pass(`varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 s(vec2 o){ vec3 c = texture2D(t, min(v + o * px, K - .5 * px)).rgb; if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.72, 1.7, l) * 1. / (1. + l * .12); } return c; }
      void main(){ vec3 a = s(vec2(0.)) * .25; a += (s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.))) * .125; a += (s(vec2(-2.,0.)) + s(vec2(2.,0.)) + s(vec2(0.,2.)) + s(vec2(0.,-2.))) * .0625; gl_FragColor = vec4(min(a, vec3(24.)), 1.); }`,
      { t: t(), px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = pass(`varying vec2 v; uniform sampler2D t, b; uniform vec2 px; uniform float k;
      void main(){ vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float w = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); c += texture2D(t, min(v + vec2(x, y) * px, K - .5 * px)).rgb * w; } gl_FragColor = vec4(texture2D(b, min(v, K - .25 * px)).rgb + c / 16. * k, 1.); }`,
      { t: t(), b: t(), px: { value: new THREE.Vector2() }, k: { value: 1 } });
    // Ambient occlusion from depth, at half size: darkens creases and grounds
    // everything that touches something. Normals come from the depth itself.
    this.ao = pass(`varying vec2 v; uniform sampler2D d; uniform vec2 px; uniform vec4 pr; uniform vec2 nf; uniform float time;
      float lin(vec2 u){ float z = texture2D(d, min(u, K - .5 * px)).r * 2. - 1.; return 2. * nf.x * nf.y / (nf.y + nf.x - z * (nf.y - nf.x)); }
      vec3 pos(vec2 u){ float z = lin(u); return vec3((u / K * 2. - 1.) * pr.xy * z, -z); }
      float h(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){ vec3 p = pos(v); float far = 1. - smoothstep(nf.x + 16., nf.x + 30., -p.z); if (far <= 0.) { gl_FragColor = vec4(1.); return; }
        vec3 dx1 = pos(v + vec2(px.x, 0.)) - p, dx2 = p - pos(v - vec2(px.x, 0.)), dy1 = pos(v + vec2(0., px.y)) - p, dy2 = p - pos(v - vec2(0., px.y));
        vec3 n = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
        float a = h(gl_FragCoord.xy) * 6.2832, occ = 0.;
        for (int i = 0; i < 14; i++) { float f = (float(i) + .5) / 14., r = mix(.08, 1., f * f) * 1.55, g = a + float(i) * 2.399963; vec2 o = vec2(cos(g), sin(g)) * r / (-p.z * pr.xy) * .5 * K;
          vec3 q = pos(v + o) - p; float l = length(q); occ += max(0., dot(q / max(l, 1e-4), n) - .06) * (1. - smoothstep(.5, 2.6, l)); }
        gl_FragColor = vec4(vec3(clamp(1. - occ / 14. * 2.3 * far, 0., 1.)), 1.); }`,
      { d: t(), px: { value: new THREE.Vector2() }, pr: { value: new THREE.Vector4() }, nf: { value: new THREE.Vector2() }, time: { value: 0 } });
    this.aoBlur = pass(`varying vec2 v; uniform sampler2D t, d; uniform vec2 dir, nf, px; float lin(vec2 u){ float z = texture2D(d, u).r * 2. - 1.; return 2. * nf.x * nf.y / (nf.y + nf.x - z * (nf.y - nf.x)); }
      void main(){ float z = lin(v), s = texture2D(t, v).r * 2., w = 2.; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 u = min(v + dir * float(i), K - .5 * px); float k = (1. - abs(float(i)) * .2) * step(abs(lin(u) - z), .5); s += texture2D(t, u).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.); }`,
      { t: t(), d: t(), dir: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() } });
    this.final = pass(`varying vec2 v; uniform sampler2D t, b, ao; uniform vec2 res; uniform float time, bloom, expo, kick, fever, hurt, fade, sat, aoK; uniform vec3 lift, gain;
      vec3 film(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      float n(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 at = v / K, q = at - .5, top = K - .5 / res; float r2 = dot(q * vec2(1., res.y / res.x) * 1.25, q);
        vec2 ca = q * (.0012 + kick * .012) * (.4 + r2 * 4.) * K;
        vec3 c = vec3(texture2D(t, min(v + ca, top)).r, texture2D(t, min(v, top)).g, texture2D(t, min(v - ca, top)).b);
        { float o = texture2D(ao, v).r, lum = dot(c, vec3(.3, .59, .11)); c *= mix(vec3(1.), vec3(o * .92, o * .97, o) + .03, aoK * (1. - smoothstep(.5, 1.4, lum))); }
        c += texture2D(b, v).rgb * bloom;
        c *= expo * (1. - r2 * .85);
        c = film(c);
        float l = dot(c, vec3(.3, .59, .11));
        c = mix(vec3(l), c, sat);
        c = pow(max(c * gain + lift * (1. - c), 0.), vec3(1. / 1.04));
        c = mix(c, c * vec3(1.12, .9, .82) + vec3(.03, 0., 0.), fever * .6);
        c = mix(c, vec3(.85, .06, .02) * (l + .15), hurt * smoothstep(.02, .3, r2) * .9);
        c += (n(at * res + fract(time) * 91.) - .5) * .011;
        gl_FragColor = vec4(c * fade, 1.);
        gl_FragColor = linearToOutputTexel(gl_FragColor);
      }`, { t: t(), b: t(), ao: t(), aoK: { value: .95 }, res: { value: new THREE.Vector2() }, time: { value: 0 }, bloom: { value: .55 }, expo: { value: 1.25 }, kick: { value: 0 }, fever: { value: 0 }, hurt: { value: 0 }, fade: { value: 1 }, sat: { value: 1.06 }, lift: { value: new THREE.Vector3(.004, .012, .018) }, gain: { value: new THREE.Vector3(1.02, 1, .97) } });
    this.final.fragmentShader = this.final.fragmentShader.replace('gl_FragColor = linearToOutputTexel(gl_FragColor);', 'gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(1. / 2.2));');
  }
  size(w, h, samples = 4) {
    this.w = w; this.h = h;
    this.main?.dispose(); this.mips?.forEach(m => m.dispose()); this.aoA?.dispose(); this.aoB?.dispose();
    const o = { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, generateMipmaps: false };
    this.main = new THREE.WebGLRenderTarget(w, h, { ...o, samples });
    this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const a = { type: THREE.UnsignedByteType, format: THREE.RedFormat, depthBuffer: false, generateMipmaps: false };
    this.aoA = new THREE.WebGLRenderTarget(w >> 1, h >> 1, a); this.aoB = new THREE.WebGLRenderTarget(w >> 1, h >> 1, a);
    this.mips = [];
    for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && b > 6; i++, a >>= 1, b >>= 1) {
      this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false }), new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false }));
    }
    this.final.uniforms.res.value.set(w, h); this.part(this.k);
  }
  // Use only this part of the buffers, 0 to 1.
  part(k = 1) {
    this.k = k; const w = Math.round(this.w * k), h = Math.round(this.h * k); K.value.set(w / this.w, h / this.h);
    for (const t of [this.main, this.aoA, this.aoB, ...this.mips]) { const a = Math.ceil(t.width * K.value.x), b = Math.ceil(t.height * K.value.y); t.viewport.set(0, 0, a, b); t.scissor.set(0, 0, a, b); t.scissorTest = k < 1; }
  }
  blit(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera) {
    const r = this.r, n = this.mips.length / 2;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    if (this.useAo !== false) {
      const A = this.ao.uniforms, B = this.aoBlur.uniforms, th = Math.tan(camera.fov * Math.PI / 360);
      A.d.value = B.d.value = this.main.depthTexture; A.px.value.set(1 / this.w, 1 / this.h); B.px.value.copy(A.px.value); A.pr.value.set(th * camera.aspect, th, 0, 0); A.nf.value.set(camera.near, camera.far); B.nf.value.set(camera.near, camera.far);
      this.blit(this.ao, this.aoA); B.t.value = this.aoA.texture; B.dir.value.set(2 / this.w, 0); this.blit(this.aoBlur, this.aoB); B.t.value = this.aoB.texture; B.dir.value.set(0, 2 / this.h); this.blit(this.aoBlur, this.aoA);
    }
    this.final.uniforms.ao.value = this.aoA.texture;
    if (this.front?.children.length) { // things right in front of the lens, over everything
      const n0 = camera.near; camera.near = 1; camera.updateProjectionMatrix(); r.setRenderTarget(this.main); r.autoClear = false; r.clearDepth(); r.render(this.front, camera); r.autoClear = true; camera.near = n0; camera.updateProjectionMatrix();
    }
    let src = this.main;
    for (let i = 0; i < n; i++) {
      const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1;
      this.blit(this.down, this.mips[i * 2]); src = this.mips[i * 2];
    }
    for (let i = n - 2; i >= 0; i--) {
      const u = this.up.uniforms; u.t.value = src.texture; u.b.value = this.mips[i * 2].texture; u.px.value.set(1 / src.width, 1 / src.height); u.k.value = .82;
      this.blit(this.up, this.mips[i * 2 + 1]); src = this.mips[i * 2 + 1];
    }
    const f = this.final.uniforms; f.t.value = this.main.texture; f.b.value = src.texture;
    this.blit(this.final, null);
  }
}
