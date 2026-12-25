import { THREE } from '../shared.js';
import { VIEWS } from '../foes.js';
import { surface } from '../materials.js';
import { mesher, once } from './parts.js';

// The washing line in SHOCK: two old harpoons and the rope between them (sim: flee.js, line).
// The rope is one strip that's bent to the sim's points each frame; nothing new is made. Until there are points its parts are
// hidden, not the group: a hidden group counts as drawn by the herd (meet.js), and the herd never lets a shape go.
let hemp = null; const rope = () => (hemp ||= surface(new THREE.MeshStandardMaterial({ color: '#c9a878', emissive: '#4a3520', emissiveIntensity: .5, roughness: .9, metalness: 0, side: THREE.DoubleSide }), false));
const pole = () => { const m = mesher(5); m.tube('bronze', [[0, -.03, 0], [0, 1, 0]], .11, 7, { tint: 1.5 }); m.tube('plate_dark', [[0, .86, 0], [0, .93, 0]], u => .2 - u * .06, 7, { tint: 1.6 }); return m; };
const A = new THREE.Vector3(), WIDE = .075;
VIEWS.washing = {
  make(v, f) {
    const g = new THREE.Group(), poles = [0, 1].map(() => { const q = once('washing.pole', v, pole); g.add(q); return q; }), n = f.X?.length || 15, geo = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(n * 6), 3), nor = new Float32Array(n * 6), idx = [];
    for (let i = 0; i < n * 2; i++) nor[i * 3 + 2] = 1; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setAttribute('position', at); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 4), 2)); geo.setIndex(idx); geo.userData.own = true; const m = new THREE.Mesh(geo, rope()); m.frustumCulled = false; g.add(m); for (const q of g.children) q.visible = false; return { g, poles, at, n, m };
  },
  update(v, f, o) {
    if (!f.X) return; for (const q of o.g.children) q.visible = true; const X = f.X, Y = f.Y, P = o.at.array;
    for (let i = 0; i < 2; i++) { const q = i ? f.b : f.a, g = o.poles[i]; v.place(g, q.x, q.y, f.d); g.rotateZ(-(q.lean || 0)); g.scale.set(1, f.tall, 1); }
    for (let i = 0; i < o.n; i++) { const j = Math.min(o.n - 1, i + 1), k = Math.max(0, i - 1), dx = X[j] - X[k], dy = Y[j] - Y[k], l = Math.hypot(dx, dy) || 1, nx = -dy / l * WIDE, ny = dx / l * WIDE; v.path.at(X[i] + nx, Y[i] + ny, f.d + .1, A).toArray(P, i * 6); v.path.at(X[i] - nx, Y[i] - ny, f.d + .1, A).toArray(P, i * 6 + 3); }
    o.at.needsUpdate = true;
  },
  gone() {},   // no wreck: the rope is just not there any more
};
