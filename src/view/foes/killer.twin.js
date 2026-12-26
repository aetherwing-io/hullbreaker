import { THREE } from '../shared.js';
import { RigView, sheet } from '../rig.js';
import { damp } from '../../core/math.js';

// Somebody made out of RIG, by something that has only ever felt him walk. RIG's own drawing
// code moves it, and its sheet is RIG's, frame for frame, painted again as bone and tendon
// (studio/killer). So the finished one is him, pose for pose.
const S = await sheet('copy');
// The slit in the helmet lights itself. scar: how cracked he is, 0 to 3; the light in him comes through there.
const CRACK = `
uniform float uScar;
vec2 ktH(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float ktCrack(vec2 p) {
  vec2 n = floor(p), f = fract(p), near = vec2(0.); float d = 8., e = 8.;
  for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 g = vec2(float(i), float(j)), r = g + ktH(n + g) - f; float q = dot(r, r); if (q < d) { d = q; near = r; } }
  for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 g = vec2(float(i), float(j)), r = g + ktH(n + g) - f, w = r - near; if (dot(w, w) > 1e-5) e = min(e, dot(.5 * (near + r), normalize(w))); }
  return e;
}
`;
function slit(m, scar) {
  const was = m.onBeforeCompile; m.onBeforeCompile = (q, r) => { was(q, r); q.uniforms.uScar = scar; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\n' + CRACK).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n vec3 ktGlow = vec3(0.);\n { float k = smoothstep(.12, .3, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)); totalEmissiveRadiance += vec3(.5, 1.5, .08) * k * 2.2;\n if (uScar > .02) { vec2 p = vMapUv * vec2(SIZE); float w = smoothstep(0., .12, min(uScar, 1.) * .16 + uScar * .13 - (.5 + .5 * sin(p.x * 5.1 + 1.3) * sin(p.y * 4.3 + .7))); if (w > .01) { float e = ktCrack(p * 2.3); diffuseColor.rgb *= 1. - .85 * w * (1. - smoothstep(.07, .13, e)); ktGlow = vec3(.45, 1.45, .1) * w * (1. - smoothstep(.02, .075, e)); } } }'.replace('SIZE', `${(S.width / S.ppu).toFixed(3)}, ${(S.height / S.ppu).toFixed(3)}`))
    .replace('outgoingLight = mix(outgoingLight, uTintUp.rgb', 'outgoingLight += ktGlow; outgoingLight = mix(outgoingLight, uTintUp.rgb'); };   // after RIG's own exposure, which would even it out
  m.customProgramCacheKey = () => 'twin'; m.needsUpdate = true;
}
const GUNS = { R: 'rivet', RR: 'hammerstorm', RA: 'nailbomb', RB: 'flak', SB: 'firefly', BS: 'firefly', A: 'bolt', AA: 'railsplitter', S: 'dart', SS: 'swarm', RS: 'ripsaw', AS: 'swarm' }, GREEN = [.62, 2.1, .25];
const WHOLE = new Set(['hurt', 'down', 'die_0', 'die_1', 'victory', 'warm', 'mantle_0', 'mantle_1']);   // painted in one piece
const EDGE = new THREE.Color('#a8d84a'), CALM = new THREE.Color('#5b5a4a'), RAG = [.78, .56, .44], WOOD = [.2, .03, .03];

export class Twin extends RigView {
  // draw: the immediate light. Whatever RIG's code draws in his cyan comes out green.
  // v: which of the bad ones, 1 the helmet, 2 the arms (their legs are right: it has felt those).
  constructor(scene, draw, v) {
    const green = c => (c[2] > c[0] * 1.3 ? [c[1] * .4, c[1], c[1] * .1] : c), D = Object.create(draw);
    D.sprite = (k, x, y, s, c, ...o) => draw.sprite(k, x, y, s, green(c), ...o); D.streak = (a, b, c, d, w0, w1, h, ...o) => draw.streak(a, b, c, d, w0, w1, green(h), ...o);
    super(scene, S, D);
    const cut = this.scar = { value: 0 }, legs = { value: 0 }; for (const s of [this.lo, this.hi, this.rifle]) { const q = s === this.hi ? cut : s === this.lo ? legs : { value: 0 }; slit(s.mat, q); slit(s.over.material, q); }
    { const show = this.lo.show.bind(this.lo); this.lo.show = (n, ...r) => { legs.value = WHOLE.has(n) ? cut.value : 0; return show(n, ...r); }; }   // on legs alone it would jump about from painting to painting
    const torso = 'copy_' + v; if (S.frames[torso]) { const show = this.hi.show.bind(this.hi); this.hi.show = (n, flip, a, ...r) => show(torso, flip, a * .35, ...r); }   // one torso for everything: it can't aim
    { const show = this.hi.show.bind(this.hi), P = this.hi.geo.attributes.position; this.hi.show = (n, flip, a, ...r) => { const f = show(n, flip, a - this.sag * .5, ...r); if (f && this.sag > .002) for (let i = 0; i < 4; i++) P.setY(i, P.getY(i) - this.sag); return f; }; }   // the limp goes into the painting itself, so the outline goes with it
    this.lie = null; this.quiet = this.sag = 0;
    scene.traverse(q => { if (q.geometry) q.geometry.userData.own = true; });   // cut for this one alone, so they go when he goes (see FoesView.drop)
  }
  // The run as he sees it: himself in RIG's place, and nobody else in it.
  // b: his body. o: { crow, bow, firing, looks, like, holds, calm, white, deep 0..1 in the wall, skin [r, g, b] of that wall, over: upside down about that height }
  act(run, b, cam, dt, o = {}) {
    if (!this.lie || Object.getPrototypeOf(this.lie) !== run) { this.lie = Object.create(run); const own = (k, value) => Object.defineProperty(this.lie, k, { value, writable: true }); own('p', b); own('gun', { firing: false }); own('foes', []); own('out', null); own('ending', null); own('boss', null); own('over', null); own('mutate', 0); own('arrival', null); }
    const L = this.lie, k = o.deep || 0; L.p = b; L.gun.firing = !!o.firing; L.out = o.crow ? { pose: true } : null; L.ending = o.bow ? { t: 2 } : null; b.grace = 0;
    this.like = o.like; if (o.looks) this.lookT = .1; this.holds = o.holds;
    this.scar.value = damp(this.scar.value, o.scars || 0, 9, dt);
    { const w = o.scars && b.on && Math.abs(b.vx) > 1.5 ? Math.max(0, Math.sin(b.x * Math.PI * 2 / (S.run_stride_m || 3))) : 0; this.sag = damp(this.sag, w * (.05 + .055 * (o.scars || 0)), 45, dt); }   // one leg doesn't carry him any more
    const moved = dt > 0 || !this.p; if (moved) this.update(L, cam, dt);   // what's turned over or turned further below must only be done after this: in the pause he'd jump about
    this.quiet = damp(this.quiet, o.calm ? 1 : 0, 5, dt);
    for (const s of [this.lo, this.hi, this.rifle]) { if (s.ghost) s.ghost.visible = s.thru.visible = false; s.edgeMat.color.copy(EDGE).lerp(CALM, this.quiet); s.edgeMat.opacity = .9 * (1 - k); }
    const w = o.skin || WOOD; for (const s of [this.lo, this.hi]) o.white > .03 ? s.tint(1.3, 1.35, 1, .5) : k > .02 ? s.tint(w[0], w[1], w[2], Math.min(1, k * 1.15)) : s.tint(0, 0, 0, 0);
    const [ink, rag] = this.ribbons; ink.material.color.setRGB(.05, .02, .02); rag.material.color.setRGB(...RAG).multiplyScalar(1 - k); rag.material.emissive.setRGB(...RAG); rag.material.emissiveIntensity = .2 * (1 - k);
    for (const m of this.ribbons) m.visible = k < .5; this.shade.visible = k < .1; this.shade.material.uniforms.k.value = .5;
    this.star.tint(...GREEN, 1); for (const j of this.jets) j.tint(...GREEN, 1);
    this.g.visible = k < .97; if (k >= .97) for (const m of this.ribbons) m.visible = false;
    this.g.scale.y = 1; for (const m of this.ribbons) { m.scale.y = 1; m.position.y = -this.sag; }
    const big = o.size || 1; this.g.scale.x = big; this.g.scale.y = big; if (o.turn && moved) this.g.rotation.z += o.turn; if (big > 1.05 || o.turn) for (const m of this.ribbons) m.visible = false;   // far off (afar): the scarf is drawn in the world's own metres and wouldn't grow with him
    if (o.over !== undefined) { this.g.scale.y = -big; if (moved) { this.g.position.y = 2 * o.over - this.g.position.y; this.g.rotation.z *= -1; } for (const m of this.ribbons) { m.scale.y = -1; m.position.y = 2 * o.over; } }
  }
  // At the vent he sits exactly as you sit, finger for finger.
  vent(run, p, dt) { const is = super.vent(run, p, dt); if (is && this.like?.satT > 0 && this.like.seat.startsWith('warm')) { this.seat = this.like.seat; this.rubs = this.like.rubs; } return is; }
  // Only an outline: somebody who isn't there yet. k: how sure it is.
  omen(run, q, cam, dt, k) {
    this.act(run, q, cam, dt); this.shade.visible = false; for (const m of this.ribbons) m.visible = false;
    for (const s of [this.lo, this.hi]) { s.mesh.visible = false; s.edgeMat.color.setRGB(.3, .85, .12); s.edgeMat.opacity = k * .8; } this.star.mesh.visible = false; for (const j of this.jets) j.mesh.visible = false;
  }
  hears(e) { this.on(e.move ? { ...e, type: e.move } : e); }
  shoots(e) { this.on({ type: 'fire', k: GUNS[e.key] || 'rivet', x: e.x, y: e.y, a: e.a }); }
  // He comes apart in the pieces he was painted in: each a corner of the picture, thrown.
  shatter(v, f) {
    const h = f.lastHit || {}, floor = v.run.T.ground(f.x, f.y + .5, .3);
    for (const s of [this.lo, this.hi]) {
      if (!s.mesh.visible) continue; s.mesh.updateMatrixWorld(true); const P = s.geo.attributes.position, U = s.geo.attributes.uv, N = 3, mat = s.mat, c = i => [P.getX(i), P.getY(i), U.getX(i), U.getY(i)], [a, b, d, e] = [c(0), c(1), c(2), c(3)], mix = (u, w) => a.map((q, i) => (q * (1 - u) + b[i] * u) * (1 - w) + (e[i] * (1 - u) + d[i] * u) * w);
      s.tint(0, 0, 0, 0);
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const q = [mix(i / N, j / N), mix((i + 1) / N, j / N), mix((i + 1) / N, (j + 1) / N), mix(i / N, (j + 1) / N)], x = (q[0][0] + q[2][0]) / 2, y = (q[0][1] + q[2][1]) / 2, g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap(o => [o[0] - x, o[1] - y, 0]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.flatMap(o => [o[2], o[3]]), 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
        const m = new THREE.Mesh(g, mat); m.position.set(x, y, 0).applyMatrix4(s.mesh.matrixWorld); m.quaternion.setFromRotationMatrix(s.mesh.matrixWorld); m.frustumCulled = false; v.scene.add(m);
        const r = Math.atan2(y + .1, x || .1), sp = 3 + Math.random() * 5; v.wrecks.list.push({ o: m, v: v.fx.dir(f.x, Math.cos(r) * sp + (h.vx || 0) * .12, Math.sin(r) * sp * .7 + 5 + (h.vy || 0) * .08, 1 + Math.random() * 3), w: new THREE.Vector3((Math.random() - .5) * 5, (Math.random() - .5) * 5, (Math.random() - .5) * 16), t: 0, life: 1.1 + Math.random() * .8, s: 1, floor: floor ? floor.y + .1 : -Infinity });
      }
    }
  }
}
