import { THREE, hook } from '../shared.js';
import { BOSS_VIEWS } from './all.js';
import { PROPS } from '../props.js';
import { when } from '../events.js';
import { mesher } from '../foes/parts.js';
import { WARM, ACID } from '../mesher.js';
import { FINGERS } from '../../sim/bosses/hand.js';
import { HOLE, palm, forearm, phalanx, pierce, drum, shield, wheels, Piston, Cable, WRIST } from './hand.js';
import { clamp, lerp, damp, smooth, Rng } from '../../core/math.js';
import { GLOW, RING, STAR } from '../draw.js';

// BOTH HANDS, drawn. One set of armor, hung twice: the second hand is the first in a
// mirror. Rime grows on whatever faces the sky and flies off when they hit each other.
const SNOW = [.62, .7, .8], ICE = [.7, .95, 1.25], AMBER = [2.6, 1.1, .18], HOT = [3, 1.2, .3], PI = Math.PI;
const R = (a, b) => a + (b - a) * Math.random();

const RIME = { uPalmIce: { value: 1 } };
function rimed(m) {
  const c = pierce(m, true), was = c.onBeforeCompile, key = c.customProgramCacheKey();
  c.onBeforeCompile = (s, r) => {
    was(s, r); Object.assign(s.uniforms, RIME);
    s.fragmentShader = s.fragmentShader.replace('uCold * min(.62,', 'uCold * (.72 - .5 * clamp(inverseTransformDirection(normal, viewMatrix).y * 1.4, 0., 1.)) * min(.6,').replace('void main() {', `uniform float uPalmIce;
      float rh(vec3 p){ return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
      float rn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(rh(i), rh(i + vec3(1,0,0)), f.x), mix(rh(i + vec3(0,1,0)), rh(i + vec3(1,1,0)), f.x), f.y), mix(mix(rh(i + vec3(0,0,1)), rh(i + vec3(1,0,1)), f.x), mix(rh(i + vec3(0,1,1)), rh(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main() {`).replace('#include <lights_physical_fragment>', `
        { vec3 wn = inverseTransformDirection(normal, viewMatrix); float q = rn(vWorld * 1.7) * .6 + rn(vWorld * 5.3) * .4, k = smoothstep(.86 - .3 * uPalmIce, 1.12 - .3 * uPalmIce, clamp(wn.y, 0., 1.) * .72 + q * .5) * uPalmIce;
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1., 1.45, step(.01, uRime)), vec3(.5, .58, .68) * (.7 + .45 * q), k * .88); roughnessFactor = mix(roughnessFactor, .62, k); metalnessFactor *= 1. - k; }
        #include <lights_physical_fragment>`);
  };
  c.customProgramCacheKey = () => key + 'rime';
  return c;
}
const frosted = mats => mats.frosted ||= (made => ({ get: k => made[k] ||= mats.get(k).isMeshStandardMaterial ? rimed(mats.get(k)) : pierce(mats.get(k), false) }))({});

const MARK = { vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k; void main(){ float r = length(v), a = smoothstep(1., mix(.1, .75, k), r) * (.35 + .5 * k), e = smoothstep(.1, 0., abs(r - .86)) * k * k; gl_FragColor = vec4(vec3(1.5, .55, .08) * e, max(a, e)); if (gl_FragColor.a < .01) discard; }' };

// The way down for a finger that is hunting: as wide as the finger is, lights running down it, and one flash when it has made up its mind.
const BEAM = { vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 v; uniform float k, set, t, since;
  void main(){ float x = abs(v.x * 2. - 1.), rim = smoothstep(.72, .94, x) * smoothstep(1., .96, x), run = smoothstep(.55, 1., fract(v.y * 5. + t * 3. - x * .35)), snap = exp(-pow((v.y - 1. + since * 6.) * 5., 2.)) * set;
    float a = k * (mix(.16 + .42 * run, .4, set) * (1. - .4 * x) + rim * mix(.6, .95, set)) + snap * .9; gl_FragColor = vec4(mix(vec3(1., .42, .07), vec3(1.6, 1.1, .6), snap) * a, a); }` };

class Pair {
  constructor(mats) {
    const M = frosted(mats), r = new Rng(77), G = this.g = new THREE.Group(), glow = () => pierce(hook(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })), false);
    const made = m => { const g = m.build(M); g.traverse(o => { if (o.isMesh) o.castShadow = o.material === M.get('plate') || o.material === M.get('plate_dark'); }); return g; };   // rigid parts, so what's out of the picture is skipped
    const P = made(palm(r, false)), A = made(forearm(r)), seg = FINGERS.map((q, i) => [0, 1, 2].map(s => made(phalanx(i, s, r))));
    const kn = FINGERS.map(q => {
      const w = q.w / 2 * .96, k = mesher(1.2), c = mesher(1.2), g = mesher(1), pat = mesher(1.2);
      drum(k, 'plate_dark', w * 1.16, w * .74, { tint: 1.5 }); drum(k, 'plate_dark', w * .98, w * .98, { tint: 1.7 }); wheels(k, 0, 0, w * 1.02, w * 1.08, { depth: .2 });
      shield(c, 'plate', w * 1.46, w * .86, PI * .12, PI * .78, .34, { n: 7 });
      for (let n = 0; n < 6; n++) { const a = PI * .14 + n / 5 * PI * .66, C = Math.cos(a), Q = Math.sin(a), e = (h, z) => [C * w * 1.19 - Q * h, Q * w * 1.19 + C * h, z]; g.poly('glow', [e(-.12, -w * .58), e(.12, -w * .58), e(.12, w * .58), e(-.12, w * .58)], { hue: [1, 1, 1] }); }
      for (const s of [1, -1]) { g.at(0, 0, s * w * 1.2, 0, 1, s > 0 ? 0 : PI); g.lathe('glow', [[w * .8, .02], [w * .72, .05]], 28, { hue: [1, 1, 1] }); }
      // Where you broke it the last time: straps of raw plate, bolted across the joint.
      for (const a of [PI * .22, PI * .45, PI * .68]) { const C = Math.cos(a) * w * 1.56, Q = Math.sin(a) * w * 1.56; pat.at(C, Q, 0, a - PI / 2, 1, 0, -PI / 2); pat.plate('bronze', [[-.42, -w * 1.02], [.42, -w * 1.02], [.5, 0], [.42, w * 1.02], [-.42, w * 1.02], [-.5, 0]], -.05, .16, .06, { tint: .62 }); for (const z of [-.74, .74]) pat.bolt(0, w * z, .16, .15); }
      return { k: made(k), c: made(c), g: made(g), p: made(pat) };
    });
    this.h = [0, 1].map(n => {
      const use = g => { const c = g.clone(); c.matrixAutoUpdate = false; G.add(c); return c; };
      return {
        palm: use(P), arm: use(A), t: 0,
        f: FINGERS.map((q, i) => { const mat = glow(), o = { seg: seg[i].map(use), k: use(kn[i].k), cap: use(kn[i].c), glow: use(kn[i].g), pat: n === 0 && i < 4 ? use(kn[i].p) : null, mat, lift: 0 }; o.glow.traverse(m => { if (m.isMesh) m.material = mat; }); o.p = new Piston(M, .27 * q.w / 3, 2.3); G.add(o.p.g); return o; }),
        wp: [[1.5, 2.2, -3.4], [1.5, 2.2, 3.4], [1, -1.7, -3], [1, -1.7, 3]].map(a => { const p = new Piston(M, .42, 3.4); G.add(p.g); return { p, a }; }),
        wc: [0, 1, 2, 3].map(i => { const c = new Cable(M.get(i % 2 ? 'plate_dark' : 'bronze'), i % 2 ? .22 : .17), z = (i / 3 - .5) * 8; G.add(c.g); return { c, a: [-.4, i % 2 ? 1.3 : -1.2, z], b: [WRIST + .4, i % 2 ? 2 : -2, -z * 1.05], sag: .4 + (i % 3) * .4 }; }),
        sh: FINGERS.map(() => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 } }, ...MARK })); s.renderOrder = 4; s.visible = false; G.add(s); return s; }),
      };
    });
    this.beams = [0, 1].map(() => {
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3).setUsage(THREE.DynamicDrawUsage)); bg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2)); bg.setIndex([0, 2, 1, 1, 2, 3]);
      const m = new THREE.Mesh(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, set: { value: 0 }, t: { value: 0 }, since: { value: 0 } }, ...BEAM })); m.frustumCulled = false; m.renderOrder = 3; m.visible = false; G.add(m); return m;
    });
    this.rings = [0, 1, 2, 3].map(() => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 } }, ...MARK })); s.renderOrder = 4; s.visible = false; G.add(s); return s; });
    G.visible = false;
  }
}

BOSS_VIEWS.hands = {
  make(view, run, b) {
    const H = view.hull, M = H.pair ||= new Pair(view.mats), P = run.path, D0 = view.draw; if (!M.g.parent) H.group.add(M.g);
    const cut = view.cam.cut, hemi = view.sky.hemi.intensity; let dark = 0, t = 0, rime = 1, hole = 4.4, sets = new Map(); const shelves = run.T.floors.filter(o => !o.hand && o.y0 > b.map.y + 1 && o.x0 > b.map.x0 && o.x1 < b.map.x1 && o.y0 < b.map.y + 20);
    const head = (x, d) => { const w = clamp(Math.abs(d) * .55, .01, 11); let th = 0; for (const q of P.bends) th += q.a * smooth(q.x - w, q.x + w, x); return th; };
    const at = (x, y, d, out) => { P.at(x, y, 0, out); const th = head(x, d); out.x += Math.sin(th) * d; out.z += Math.cos(th) * d; return out; };
    const turn = (v, th, out) => out.set(v[0] * Math.cos(th) + v[2] * Math.sin(th), v[1], -v[0] * Math.sin(th) + v[2] * Math.cos(th));
    const V3 = () => new THREE.Vector3(), O = V3(), F = V3(), U = V3(), S = V3(), G = V3(), J = [V3(), V3(), V3(), V3()], pole = V3(), a = V3(), c = V3(), X = V3(), Y = V3(), Z = V3(), q3 = V3(), q4 = V3();
    const frame = (g, p, x, y, z, sx = 1) => { g.matrix.makeBasis(x, y, z).setPosition(p); if (sx !== 1) g.matrix.scale(q3.set(sx, 1, 1)); g.matrixWorldNeedsUpdate = true; };
    const loc = (g, x, y, z, out) => out.set(x, y, z).applyMatrix4(g.matrix);

    const over = [D0.add.mesh.material, D0.mix.mesh.material]; over[0].depthTest = false;   // shots, sparks and warnings are never lost behind a hand
    const V = {
      b, M, pair: true,
      update(run, b, dt) {
        t += dt; const fx = view.fx, D = view.draw, p = run.p; let lit = 0; view.cam.cut = Math.max(7, view.cam.dist - 7);
        M.g.visible = b.phase !== 'arrive' || b.h[0].O[2] < 40;
        dark = damp(dark, b.dark, 5, dt); view.sky.key.intensity *= 1 - .55 * dark; view.sky.hemi.intensity = hemi * (1 - .35 * dark);
        rime = damp(rime, clamp((b.h[0].ice + b.h[1].ice) / 2, .42, 1), 2, dt); RIME.uPalmIce.value = rime;
        this.hunts = 0; for (const m of M.beams) m.visible = !M.warm; for (const r of M.rings) r.visible = !M.warm; M.warm = true;   // drawn once, unlit, before the level starts: a new shader costs a tenth of a second
        P.at(p.x, p.y + .9, 0, HOLE.uRig.value); hole = damp(hole, b.hp > 0 ? 4.4 : .02, b.hp > 0 ? 8 : 1.6, dt); HOLE.uHole.value = hole;   // whatever stands in front of RIG opens up around RIG. Not once they're holding RIG: then they are whole again
        for (const h of b.h) this.one(run, b, h, M.h[h.i], dt, fx, D);
        if (H.throat) { H.throat.material.uniforms.t.value = t; H.throat.material.uniforms.shut.value = b.eaten ? smooth(.5, 1.9, b.t - b.eaten) : 0; }
        view.rig.g.visible = !b.eaten; for (const m of view.rig.ribbons) m.visible = !b.eaten; view.rig.g.scale.setScalar(b.phase === 'gone' && !b.eaten ? clamp(.55 + (run.p.y - b.map.mouth.y) * .1, .55, 1) : 1); if (b.phase === 'cup' && b.lift > .5) D.glow(b.map.mouth.x, b.map.mouth.y + 5, 16, [1.4, .4, .12], .1 * (b.lift - .5) * (1 + .2 * Math.sin(t * 1.3)), 1);
        if (b.strip) this.sweep(b, b.strip, D, fx); if (b.clap) this.jaws(b, b.clap, D, fx); if (b.cage) this.bars(b, b.cage, D);
      },
      one(run, b, h, m, dt, fx, D) {
        const th = head(h.O[0], h.O[2]); at(h.O[0], h.O[1], h.O[2], O); turn(h.F, th, F); turn(h.U, th, U); turn(h.S, th, S); turn(h.G, th, G);
        frame(m.palm, O, F, U, S);
        Y.copy(U).addScaledVector(G, -U.dot(G)).normalize(); Z.crossVectors(G, Y).multiplyScalar(h.dir); frame(m.arm, O, G, Y, Z);
        const rel = (v, out) => { turn([v[0] - h.O[0], v[1] - h.O[1], v[2] - h.O[2]], th, out); return out.add(O); };
        for (const w of m.wp) w.p.set(loc(m.palm, ...w.a, a), loc(m.arm, 7.4, w.a[1] * 1.55, -w.a[2] * 1.1, c));
        X.copy(F).negate(); for (const w of m.wc) w.c.set(loc(m.palm, ...w.a, a), X, loc(m.arm, ...w.b, c), G, w.sag);
        h.f.forEach((f, i) => {
          const o = m.f[i], sh = m.sh[i]; rel(f.J[0], J[0]); for (let k = 1; k < 4; k++) at(f.J[k][0], f.J[k][1], f.J[k][2], J[k]);
          turn(f.pole, head(f.J[1][0], f.J[1][2]), pole);
          for (let s = 0; s < 3; s++) { X.subVectors(J[s + 1], J[s]); const l = X.length(); X.divideScalar(l); Z.crossVectors(X, pole); if (Z.lengthSq() < 1e-4) Z.copy(S); Z.normalize(); Y.crossVectors(Z, X); frame(o.seg[s], J[s], X, Y, Z, l / f.len[s]); }
          X.subVectors(J[2], J[0]).normalize(); Z.crossVectors(X, pole).normalize(); Y.crossVectors(Z, X);
          o.lift = damp(o.lift, f.lit ? .8 : f.warn * .25, 12, dt); frame(o.k, J[1], X, Y, Z); frame(o.glow, J[1], X, Y, Z); if (o.pat) { o.pat.visible = !f.lit; frame(o.pat, J[1], X, Y, Z); }
          frame(o.cap, a.copy(J[1]).addScaledVector(Y, o.lift * .8).addScaledVector(X, -o.lift * .9), X, Y, Z);
          const pulse = .5 + .5 * Math.sin(t * 16 + i), k = f.lit ? 1.5 + pulse * .8 + f.jolt * 2.6 : f.warn > 0 ? f.warn * (1 + pulse) : .07;
          f.lit ? o.mat.color.setRGB(ACID[0] * k, ACID[1] * k, ACID[2] * k) : o.mat.color.setRGB(k * 1.3, k * .55, k * .1);
          if (f.lit && f.jolt > .02) { c.copy(view.cam.c.position).sub(J[1]).normalize().multiplyScalar(3).add(J[1]); const s = (t * 7 + i) % 1; D.world(STAR, c, .9 + .5 * f.jolt, [1.3, 1.9, .8], .45 * f.jolt * (.6 + .4 * pulse)); D.world(RING, c, 1.5 + 1.1 * s, [.7, 1.4, .3], .5 * f.jolt * (1 - s)); }
          if (f.lit) { D.world(GLOW, J[1], 1.7, [.6, 1.5, .14], .1 + f.jolt * .22); if (lit(o)) fx.light(q4.copy(J[1]).addScaledVector(U, 2.4).clone(), ACID, 9 + f.jolt * 16, 7.5, .2); if (Math.random() < .3) fx.spark(J[1].clone(), new THREE.Vector3(R(-7, 7), R(1, 9), R(-7, 7)), [1.2, 2.2, .3], .4, .05); }
          o.p.set(loc(o.seg[0], f.len[0] * .3, -f.w * .4, 0, a), loc(o.seg[1], f.len[1] * .3, -f.w * .4, 0, c));
          if (f === b.prey) { // what is about to be hit, from the first moment: the whole finger lit, and rings closing on the joint
            const q = .55 + .45 * pulse, H2 = b.h[1 - h.i].f.find(g => g.hunt), w = H2 ? H2.warn : 1; o.mat.color.setRGB(AMBER[0] * 2.2 * q, AMBER[1] * 2.2 * q, AMBER[2] * 2.2 * q); for (let n = 0; n < 7; n++) { const u = n / 6 * 2, k = Math.min(1, u | 0); D.world(GLOW, a.lerpVectors(J[1 + k], J[2 + k], u - k), 1.8, AMBER, .3 * q); }
            c.copy(view.cam.c.position).sub(J[1]).normalize().multiplyScalar(3).add(J[1]); D.world(GLOW, c, 3, AMBER, .25 + .25 * q);
            for (let n = 0; n < 2; n++) { const u = (t * 1.6 + n * .5) % 1; D.world(RING, c, lerp(3.7, 1.7, u), H2?.hunt.set ? HOT : AMBER, (.2 + .3 * w) * Math.sin(u * PI)); }
          }
          sh.visible = f.warn > .02 && !!f.aim && f.mode !== 'stuck';
          if (f.hunt) this.shaft(f, J[3], sh, D, fx, pulse);
          else if (sh.visible) {
            const y = f.aim[1] + .08; P.at(f.aim[0], y, -.6, sh.position); sh.rotation.set(-PI / 2, 0, P.heading(f.aim[0])); const z = 7.4 - 2.8 * f.warn; sh.scale.set(z, z * .8, 1); sh.material.uniforms.k.value = f.warn;
            for (let n = -2; n <= 2; n++) D.glow(f.aim[0] + n * .95, y - .3, .5, AMBER, Math.min(1, f.warn * 1.6) * (.4 + .4 * pulse), 2.9);
            if (Math.random() < .5) { const x = f.aim[0] + R(-1.8, 1.8); fx.smoke(x, y + R(4, 9), 1, SNOW, .5, { vy: -6, w: .3, op: .4, life: .9 }); }
          }
        });
        // Breath of cold, and snow shaken loose.
        if (h.tremor > .2 && Math.random() < h.tremor * .5) fx.smoke(h.O[0] + h.F[0] * R(0, 26), h.O[1] + R(1, 4), 1, SNOW, 1.2, { vy: -5, w: .35, op: .4, life: 1.2, d: h.O[2] });
      },
      // It is looking for you: a wide mark, and a shaft of light from the claw to the place.
      shaft(f, T, sh, D, fx, pulse) {
        const q = f.hunt, up = q.y > b.map.y + 1.5, w = Math.min(1, f.warn * 1.7), hot = q.set ? 1 : .55, z = q.set ? 6.4 : 10 - 2.4 * f.warn; P.at(q.x, q.y + .1, .1, sh.position); sh.rotation.set(-PI / 2, 0, P.heading(q.x)); sh.scale.set(z, z * .8, 1); sh.material.uniforms.k.value = q.set ? 1 : .35 + .5 * w;
        for (let n = -3; n <= 3; n++) D.glow(q.x + n * (q.set ? .8 : 1.15), q.y - .3, q.set ? .8 : .6, AMBER, w * hot * (.55 + .45 * pulse), up ? 8 : 2.9);
        if (q.set) { if (!sets.has(f)) sets.set(f, t); } else sets.delete(f); const setAt = sets.get(f) ?? t, nth = Math.min(1, this.hunts++);
        // As wide as what is coming, all the way down: hanging above the mark is no better than standing on it.
        const B = M.beams[nth], A = B.geometry.attributes.position, U = B.material.uniforms, d = up ? 5 : -.35, half = 1.75; B.visible = true;
        P.at(q.x, q.y, 0, c); const hx = Math.cos(P.heading(q.x)), hz = -Math.sin(P.heading(q.x));
        A.setXYZ(0, T.x - hx * .9, T.y, T.z - hz * .9); A.setXYZ(1, T.x + hx * .9, T.y, T.z + hz * .9); at(q.x - half, q.y, d, a); A.setXYZ(2, a.x, a.y, a.z); at(q.x + half, q.y, d, a); A.setXYZ(3, a.x, a.y, a.z); A.needsUpdate = true;
        U.k.value = w * (q.set ? .85 + .15 * pulse : .8); U.set.value = q.set ? 1 : 0; U.t.value = t; U.since.value = q.set ? t - setAt : 0;
        let n = 0; const top = f.J[3][1]; for (const o of shelves) if (n < 2 && o.y0 > q.y + 1 && o.y0 < top - .5 && o.x0 < q.x + 1.2 && o.x1 > q.x - 1.2) { const r = M.rings[nth * 2 + n++]; r.visible = true; P.at(q.x, o.y0 + .1, .1, r.position); r.rotation.set(-PI / 2, 0, P.heading(q.x)); r.scale.set(q.set ? 4.6 : 6, q.set ? 3.4 : 4, 1); r.material.uniforms.k.value = q.set ? 1 : .35 + .5 * w; for (let i = -1; i <= 1; i++) D.glow(q.x + i * 1.1, o.y0 - .3, .6, AMBER, w * hot * (.55 + .45 * pulse), 2.9); }
        // And the claw itself gets hot.
        D.world(GLOW, T, q.set ? 3.4 + .6 * pulse : 1.6 + w, q.set ? HOT : AMBER, w * (q.set ? .75 : .3)); if (q.set) D.world(STAR, T, 4.5 * Math.max(0, 1 - (t - setAt) * 4), HOT, .8);
      },
      // Orange is only for the one that hurts: the high palm, along its whole underside and ahead of
      // it. The low one is no danger, so it gets a cold pale edge, like any ledge you can step on.
      sweep(b, q, D, fx) {
        const Y = b.map.y, k = q.on ? 1 : q.k, lo = q.lo, hi = q.hi, tip = hi.f[1].T[0], h0 = hi.O[1] - 2.9;
        for (let i = 0; i < 12; i++) { const w = Math.max(0, Math.sin(t * 12 + i * .8)); D.glow(tip - hi.dir * i * 2.1, h0, .6 + .35 * w, AMBER, k * (.45 + .55 * w), 5); }
        for (let i = 1; i <= 7; i++) { const x = tip + hi.dir * i * 2.1; if (x < b.map.x0 + 5 || x > b.map.x0 + 60) break; const w = Math.max(0, Math.sin(t * 12 - i * .8)); D.glow(x, h0, .45 + .3 * w, AMBER, k * w * (.8 - i * .09), 2.5); }
        const J = lo.f[1].J; for (let n = 0; n < 3; n++) for (let u = 0; u < 1; u += .25) { const A = J[n], B = J[n + 1]; D.glow(lerp(A[0], B[0], u), lerp(A[1], B[1], u) + 1.7 - n * .4, .6, ICE, k * (.65 + .2 * Math.sin(t * 5 - n * 2 - u * 2)), 5.4); }
        for (let i = 0; i < 8; i++) D.glow(lo.O[0] + lo.dir * i * 1.7, lo.O[1] + 3, .6, ICE, k * .6, 5.4);
        if (q.on) for (const h of [lo, hi]) { const T = h.f[1].J[3], y = h === lo ? Y + .2 : T[1] - .4; for (let i = 0; i < 2; i++) fx.spark(fx.at(T[0], y, R(0, 3)), fx.dir(T[0], h.dir * R(2, 14), R(1, 8), R(-1, 6)), ICE, .5, .05); if (Math.random() < .6) fx.smoke(T[0], y + .3, 1, SNOW, 3, { vx: h.dir * 7, w: .5, op: .3, life: .8, d: R(0, 4) }); }
      },
      // Where the two will meet, and how soon.
      jaws(b, q, D, fx) {
        const Y = b.map.y, g = 13 * (1 - q.k * .85), pulse = .5 + .5 * Math.sin(t * 18);
        for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const x = q.x + s * (g + i * 1.3); D.glow(x, Y - .35, .6, AMBER, q.k * (.9 - i * .13) * (.6 + .4 * pulse), 2.6); D.glow(q.x + s * g, Y + 1 + i * 1.5, .5, AMBER, q.k * .4 * (.5 + .5 * pulse), 2.6); }
        D.glow(q.x, Y - .35, 1 + q.k, AMBER, q.k * (.5 + .5 * pulse), 2.7);
      },
      bars(b, q, D) { for (const s of [-1, 1]) D.glow(q.x + s * q.g, b.map.y + .3, 1.4, ICE, .16, 1); },
      dispose() { over[0].depthTest = true; M.g.visible = false; view.rig.g.visible = true; for (const m of view.rig.ribbons) m.visible = true; view.rig.g.scale.setScalar(1); view.cam.cut = cut; view.sky.hemi.intensity = hemi; RIME.uPalmIce.value = 1; },
    };
    const lit = o => { if (t - (o.lt || 0) < .16) return false; o.lt = t; return Math.random() < .5; };
    return V;
  },
};

// The way in. A jaw the size of a street, standing open.
PROPS.jaw = (H, m, q) => {
  if (!H.pair) { H.pair = new Pair(H.mats); H.group.add(H.pair.g); }   // built with the level, so the fight starts without a hitch
  const at = (x, y, d, ...a) => m.at(q.x + x, q.y + y, d, ...a), r = new Rng(9);
  at(0, 0, 0); m.poly('dark', [[-15, -4, -2.6], [15, -4, -2.6], [15, 15, -2.6], [-15, 15, -2.6]], { tint: .4 });
  // Down there it is dark, ribbed, and warm.
  const T = H.throat = new THREE.Mesh(new THREE.PlaneGeometry(30, 19), new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, shut: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float t, shut; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ vec2 p = v * vec2(1.5, 1.) + vec2(0., .16); float a = atan(p.y, p.x), r = length(p) + .03 * sin(a * 5. + 1.) + .02 * n(vec2(a * 4., t * .3)), z = .42 / (r + .05), rib = smoothstep(.35, 1., sin(z * 7. - t * .5 + n(vec2(a * 3., z)) * .9) * .5 + .5);
        float deep = exp(-r * 2.7), breath = .82 + .18 * sin(t * 1.3); vec3 c = mix(vec3(.02, .012, .012), vec3(.36, .06, .03), deep * breath) * (.35 + .85 * rib); c += vec3(1.5, .34, .08) * pow(max(0., 1. - r * 2.3), 2.2) * breath; c *= .75 + .5 * n(vec2(a * 9., z * 5.));
        c *= 1. - shut * smoothstep(1.3 - 1.4 * shut, .1, 1. - r * .7); gl_FragColor = vec4(c * smoothstep(1.02, .86, max(abs(v.x), abs(v.y))), 1.); }`,
  })); H.path.at(q.x, q.y + 5.5, -2.5, T.position); T.rotation.y = H.path.heading(q.x); H.group.add(T);
  // Chin: three laps of plate, bowed out toward you.
  const L = (x, y) => .1 - x * x * .012;
  for (let k = 0; k < 3; k++) { at(0, -5 - k * 4.6, -.6 - k * .5); m.plate(k === 1 ? 'painted' : 'plate', [[-17 + k * 2, -2.6], [17 - k * 2, -2.6], [18 - k * 2, 0], [17 - k * 2, 2.6], [-17 + k * 2, 2.6], [-18 + k * 2, 0]], -.6, .4, .3, { lift: L, strips: 12, tint: 1.1 }); for (let i = 0; i < 9; i++) if (r.chance(.8)) m.lamp((i - 4) * 3.1, .4, .5 - ((i - 4) * 3.1) ** 2 * .012, .3, .5, WARM, r.range(1.5, 3)); }
  at(0, -1.6, -1); m.plate('bronze', [[-16.5, -1], [16.5, -1], [16, .8], [-16, .8]], -.4, 1.2, .3, { lift: L, strips: 12, tint: 1.3 });
  // Teeth, worn and not all there.
  for (const s of [-1, 1]) for (let i = -5; i <= 5; i++) { if (s > 0 ? i === 3 : i === -2) continue; const x = i * 2.75, w = 1.12 - Math.abs(i) * .03, h = (s > 0 ? 3.5 : 2.6) - Math.abs(i) * .12 + r.range(-.25, .25); at(x, s > 0 ? 13.4 : -.9, .4 - x * x * .012, 0); m.plate('shell', s > 0 ? [[-w, .6], [w, .6], [w * .9, -h], [-w * .8, -h]].reverse() : [[-w, -.6], [w, -.6], [w * .85, h], [-w * .9, h]], -1, .5, .3, { tint: 1.25 }); }
  // Upper lip, and the hinges on both sides.
  at(0, 15.8, -.6); m.plate('plate', [[-17, -1.8], [17, -1.8], [16, 2.8], [-16, 2.8]], -.6, .8, .3, { lift: L, strips: 12, tint: 1.1 }); at(0, 20.4, -.9); m.plate('painted', [[-14, -1.8], [14, -1.8], [12, 3], [-12, 3]], -.6, .5, .3, { lift: L, strips: 10 });
  for (const s of [-1, 1]) { at(s * 18.4, 5, -.6); m.hub('bronze', 4.2); m.box('plate_dark', -2.6, -11, -2.6, 2.6, 13, .4, .3, { tint: 1.3 }); m.tube('bronze', [[s * -1, -9, 1.6], [s * .6, 0, 2.6], [s * -1, 10, 1.6]], .7, 9, { tint: 1.5 }); }
  m.at();
};

// ---- what they do to the world --------------------------------------------

when('handsSpare', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, .3), .3, 2.6, ICE, .5); fx.burst(e.x, e.y, 18, ICE, 11, { life: .6 }); for (let i = 0; i < 5; i++) fx.smoke(e.x + R(-.6, .6), e.y + R(-.6, .6), 1, SNOW, 1.4, { vy: -2, w: .5, op: .5, life: .6 }); });
when('handsPeek', (v, e, run, fx) => { for (let i = 0; i < 14; i++) fx.smoke(e.x + R(-7, 7), e.y + R(-1.5, .5), 1, SNOW, 2, { vy: R(-7, -2), w: .7, op: .6, life: R(.8, 1.5), d: -9.6 }); });
when('handsHug', (v, e, run, fx) => { for (let i = 0; i < 150; i++) fx.spark(fx.at(e.x + R(-34, 34), e.y + R(-8, 18), R(-2, 12)), fx.dir(e.x, R(-16, 16), R(-8, 4), R(-6, 2)), [.5, .6, .75], R(1, 2), R(.04, .1), 5, .8); });
when('handsRub', (v, e, run, fx, cam) => { cam.kick = Math.max(cam.kick, .3); });
when('handsCrash', (v, e, run, fx, cam) => {
  fx.flash(fx.at(e.x, e.y + .5, 2.5), 3.4, [.45, .6, .8], .08); fx.light(fx.at(e.x, e.y + 2, 3), ICE, 110, 24, .22); fx.ring(fx.at(e.x, e.y, 2.5), 1, 12, [.8, 1.2, 1.7], .45);
  for (let i = 0; i < 70; i++) { const an = R(0, 6.283), s = R(6, 26); fx.spark(fx.at(e.x + R(-2, 2), e.y + R(-1, 2), R(0, 4)), fx.dir(e.x, Math.cos(an) * s, Math.sin(an) * s * .8 + 6, R(-6, 14)), i % 4 ? ICE : HOT, R(.4, 1), R(.05, .16)); }
  fx.smoke(e.x, e.y, 14, SNOW, 9, { w: .8, op: .34, life: .8, grow: 2.2, d: 1.2, r: 4 }); fx.chunks(e.x, e.y + 1, 22, 15, .5); cam.kick = 1; cam.roll += .012 * (e.h ? -1 : 1);
});
when('handsKnock', (v, e, run, fx, cam) => { fx.ring(fx.at(e.x, e.y, 7), 1, 9, [.7, .95, 1.25], .38, .6); for (let i = 0; i < 12; i++) fx.puff(fx.at(e.x + R(-7, 7), e.y + R(-.6, .8), R(5, 8)), fx.dir(e.x, R(-9, 9), R(-1, 5), R(1, 5)), SNOW, R(.4, .8), R(.4, .9), 2, .5); fx.boom(e.x, e.y, 1.5, [.9, 1.4, 2], { chunks: 5 }); for (let i = 0; i < 26; i++) fx.spark(fx.at(e.x + R(-1.5, 1.5), e.y + R(-.5, 1), R(0, 5)), fx.dir(e.x, R(-13, 13), R(2, 13), R(-3, 8)), ICE, R(.3, .7), .06); cam.kick = Math.max(cam.kick, .5); });
// The breath goes out of it: every bit of ice they still have flies off both of them.
when('handsRoar', (v, e, run, fx, cam) => {
  const B = v.boss; if (!B?.pair) return; cam.kick = Math.max(cam.kick, 1); fx.ring(fx.at(e.x, e.y, 2), 2, 34, [.8, 1, 1.3], .9, .7); fx.ring(fx.at(e.x, e.y, 2), 1, 20, HOT, .6, .5);
  for (const h of B.b.h) { h.ice = 0; for (const f of h.f) for (let n = 0; n < 3; n++) { const P = f.J[n]; for (let i = 0; i < 5; i++) fx.puff(fx.at(P[0] + R(-2, 2), P[1] + R(-1, 2), P[2] + R(-1, 3)), fx.dir(P[0], R(-14, 14), R(2, 16), R(-4, 10)), SNOW, R(.6, 1.4), R(.5, 1.2), 2.4, .55); fx.spark(fx.at(P[0], P[1], P[2] + 1), fx.dir(P[0], R(-20, 20), R(4, 20), R(-4, 12)), ICE, R(.5, 1), .08); } }
});
when('handsClap', (v, e, run, fx, cam) => { for (let i = 0; i < 5; i++) { fx.smoke(e.x, e.y - 3 + i * 2.6, 3, SNOW, 12, { w: .8, op: .34, life: .8, grow: 2.2, d: -.5 }); fx.burst(e.x, e.y - 3 + i * 2.6, 16, HOT, 22, { life: .5, d: 2.4 }); } cam.kick = 1; });
when('handsSet', (v, e, run, fx) => { const d = v.boss?.b?.map && e.y > v.boss.b.map.y + 1.5 ? 8 : .8; fx.ring(fx.at(e.x, e.y + .3, d), 4.6, 1.2, AMBER, .22); fx.flash(fx.at(e.x, e.y + .3, d), 2.2, AMBER, .07); });
when('handsUp', (v, e, run, fx) => { fx.smoke(e.x, e.y, 8, SNOW, 4, { w: .6, op: .45, life: .8 }); });
when('handsShut', (v, e, run, fx, cam) => { for (const s of [-1, 1]) fx.smoke(e.x + s * e.g, e.y + .4, 8, SNOW, 4, { vx: -s * 5, w: .9, op: .5, life: 1 }); cam.kick = Math.max(cam.kick, .4); });
when('handsBroken', (v, e, run, fx, cam) => { const B = v.boss; if (B?.pair) for (const h of B.b.h) for (const f of h.f) { const P = f.J[1]; fx.boom(P[0], P[1], 2.6, [.9, 1.4, 2], { chunks: 8 }); } fx.flash(fx.at(e.x, e.y, 3), 8, [.6, .8, 1], .12); cam.kick = 1; });
when('handsCup', (v, e, run, fx) => { fx.smoke(e.x, e.y + .3, 14, SNOW, 3, { w: .8, op: .5, life: 1.3 }); });
when('handsDrop', (v, e, run, fx) => { for (let i = 0; i < 24; i++) fx.puff(fx.at(e.x + R(-5, 5), e.y + R(-2, 1), R(0, 4)), fx.dir(e.x, R(-3, 3), R(-9, -2), R(-1, 2)), SNOW, 1, R(.3, .8), 2, .5); });
