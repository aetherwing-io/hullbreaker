import { THREE } from '../shared.js';

// Two-bone limbs that bend in all three dimensions. A bone is any object built
// along +x from its joint, with +y as its outer side.
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), K = new THREE.Vector3(), M = new THREE.Matrix4();

// Put a bone's root at a, pointing at b, outer side toward `up`. Our meshes have
// no backs, so a bone that would face away from the camera is mirrored instead.
export function aimBone(o, a, b, up) {
  X.subVectors(b, a).normalize(); Z.crossVectors(X, up);
  if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); Z.normalize();
  const m = Z.z < 0 ? -1 : 1; Z.multiplyScalar(m); Y.crossVectors(Z, X); o.scale.y = m;
  o.position.copy(a); o.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}
// Bend root -> joint -> tip with lengths l1, l2; the joint leans toward `pole`
// (a direction). A tip out of reach is pulled in. Returns the joint.
export function bend2(a, tip, l1, l2, pole, out = K) {
  X.subVectors(tip, a); let d = X.length(); const m = (l1 + l2) * .998;
  if (d > m) { tip.copy(a).addScaledVector(X, m / d); d = m; }
  const lo = Math.abs(l1 - l2) + .02; X.normalize(); if (d < lo) { tip.copy(a).addScaledVector(X, lo); d = lo; }
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s = Math.sqrt(Math.max(0, 1 - c * c));
  Y.copy(pole).addScaledVector(X, -pole.dot(X)); if (Y.lengthSq() < 1e-6) Y.set(-X.y, X.x, 0); Y.normalize();
  return out.copy(a).addScaledVector(X, c * l1).addScaledVector(Y, s * l1);
}
const J = new THREE.Vector3();
export function poseLimb(L, a, tip, pole) {
  bend2(a, tip, L.l1, L.l2, pole, J);
  aimBone(L.a, a, J, pole); aimBone(L.b, J, tip, pole);
  return J;
}

// Only the pale shells cast shadows. Nobody misses a rivet's.
export const thrift = (view, g) => g.traverse(o => { if (o.isMesh && o.material !== view.mats.get('bone')) o.castShadow = false; });

// A bright edge round the whole figure, the same width on screen at any zoom:
// every piece again, flat, a little fatter, and just behind itself.
const wide = { value: .0052 };
export function outline(g, r, gr, b, k = 1) {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(r, gr, b), side: THREE.DoubleSide, fog: false, transparent: k < 1, opacity: k });
  mat.onBeforeCompile = q => {
    q.uniforms.uWide = wide; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 out3; uniform float uWide;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 back = projectionMatrix * (mvPosition - vec4(0., 0., .5, 0.)); vec2 n = (normalMatrix * out3).xy; n /= max(length(n), 1e-4);
          gl_Position.xy += n * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.) * uWide * gl_Position.w; gl_Position.z = back.z / back.w * gl_Position.w; }`);
  };
  const all = [], edges = []; g.traverse(o => { if (o.isMesh && o.geometry.attributes.normal && !o.userData.bare) all.push(o); });   // bare: see-through, an edge behind it would fill it in
  for (const o of all) { const e = new THREE.Mesh(puffed(o.geometry), mat); e.castShadow = e.receiveShadow = false; e.userData.edge = true; o.add(e); edges.push(e); }
  const again = () => { for (const e of edges) e.material = mat; }; again.color = mat.color; return again;   // call after a hit flash, which paints everything; .color is the edge's own
}
// Corners that share a place share a direction too, or the edge would split there.
function puffed(geo) {
  if (geo.userData.puffed) return geo.userData.puffed;
  const P = geo.attributes.position, N = geo.attributes.normal, sum = new Map(), key = i => `${Math.round(P.getX(i) * 400)},${Math.round(P.getY(i) * 400)},${Math.round(P.getZ(i) * 400)}`, out = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const k = key(i), s = sum.get(k) || [0, 0, 0]; s[0] += N.getX(i); s[1] += N.getY(i); s[2] += N.getZ(i); sum.set(k, s); }
  for (let i = 0; i < P.count; i++) { const s = sum.get(key(i)), l = Math.hypot(...s) || 1; out.set([s[0] / l, s[1] / l, s[2] / l], i * 3); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', P); q.setAttribute('out3', new THREE.BufferAttribute(out, 3)); if (geo.index) q.setIndex(geo.index); q.boundingSphere = geo.boundingSphere; return geo.userData.puffed = q;
}

// What's left of a machine: its own pieces, thrown. Everything visible under
// o.g (or just o.parts) is cut loose, tumbles, bounces once and shrinks away.
const G = new THREE.Vector3();
export class Wrecks {
  constructor(scene) { this.scene = scene; this.list = []; }
  clear() { for (const w of this.list) this.scene.remove(w.o); this.list.length = 0; }
  shatter(view, f, o, power = 1) {
    if (!o.g) return;
    const parts = o.parts || o.g.children.slice(0, 9), h = f.lastHit || {}, c = view.path.at(f.x, f.y + (f.h || 1) * .5, 0, new THREE.Vector3()), g = view.run.T.ground(f.x, f.y + .5, .3);
    o.g.updateMatrixWorld(true);
    o.g.traverse(m => { if (m.userData.m) m.material = m.userData.m; });   // not still white from the last hit
    for (const q of parts) {
      if (!q.visible) continue;
      this.scene.attach(q); q.getWorldPosition(G);
      const a = Math.atan2(G.y - c.y + .2, (G.x - c.x) || Math.random() - .5) + (Math.random() - .5) * .9, s = (4 + Math.random() * 6) * power;
      const v = view.fx.dir(f.x, Math.cos(a) * s + (h.vx || 0) * .1, Math.sin(a) * s * .7 + 5 + (h.vy || 0) * .06, 1 + Math.random() * 4);
      this.list.push({ o: q, v, w: new THREE.Vector3((Math.random() - .5) * 16, (Math.random() - .5) * 9, (Math.random() - .5) * 18), t: 0, life: 1 + Math.random() * .7, s: q.scale.x, floor: g ? g.y + .1 : -Infinity });
    }
    while (this.list.length > 60) this.scene.remove(this.list.shift().o);
  }
  update(dt) {
    if (!this.list.length) return;
    this.list = this.list.filter(w => {
      w.t += dt; if (w.t > w.life) { this.scene.remove(w.o); return false; }
      w.v.y -= 34 * dt; w.o.position.addScaledVector(w.v, dt);
      if (w.o.position.y < w.floor && w.v.y < 0) { w.o.position.y = w.floor; w.v.y *= -.38; w.v.x *= .6; w.v.z *= .6; w.w.multiplyScalar(.5); }
      w.o.rotation.x += w.w.x * dt; w.o.rotation.y += w.w.y * dt; w.o.rotation.z += w.w.z * dt;
      w.o.scale.setScalar(w.s * Math.min(1, (w.life - w.t) * 4)); return true;
    });
  }
}
