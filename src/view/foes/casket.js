import { THREE } from '../shared.js';
import { surface } from '../materials.js';
import { VIEWS } from '../foes.js';
import { clamp } from '../../core/math.js';
import { STAR } from '../draw.js';
import { when } from '../events.js';
import { flash } from './parts.js';

// Casket: a rough block of clear ice with somebody in it. Who, is drawn by whoever draws
// them outside; the ice only goes over the top. Cracks run further with every knock.
let geo = null, ice = null, rim = null;
function kit() {
  if (!geo) { // a box with its corners knocked off, unevenly
    geo = new THREE.IcosahedronGeometry(1, 1); const P = geo.attributes.position, seen = new Map(); let n = 1;
    const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), key = [x, y, z].map(q => q.toFixed(3)).join(), m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)); if (!seen.has(key)) seen.set(key, (.9 + rnd() * .16) / m); const k = 1 + (seen.get(key) - 1) * .82; P.setXYZ(i, clamp(x * k, -1, 1), clamp(y * k, -1, 1), clamp(z * k, -1, 1)); }
    geo.computeVertexNormals();
  }
  ice ||= surface(new THREE.MeshStandardMaterial({ color: '#a9cdf2', emissive: '#5f8fc4', emissiveIntensity: .22, roughness: .12, metalness: 0, transparent: true, opacity: .24, depthWrite: false, flatShading: true }), false);
  // The far wall holds the light, so whoever's in there stands dark against it.
  rim ||= new THREE.MeshBasicMaterial({ color: '#a8d4ff', transparent: true, opacity: .62, side: THREE.BackSide, depthWrite: false, fog: false });
}
VIEWS.casket = {
  make(v, f) {
    kit(); const g = new THREE.Group(), box = new THREE.Group(), a = new THREE.Mesh(geo, ice), b = new THREE.Mesh(geo, rim), q = f.inner, V = VIEWS[q.k], o = V.make(v, q) || {};
    a.renderOrder = 6; b.renderOrder = 5; a.userData.bare = b.userData.bare = true; box.add(b, a); box.scale.set(f.w / 2, f.h / 2, .95); b.scale.setScalar(1.05); g.add(box); if (o.g) g.add(o.g);
    // Where it will crack: a few jagged lines from the middle out, the same for good.
    const cracks = Array.from({ length: 6 }, (_, i) => { const A = i * 1.05 + f.id, L = [[0, 0]]; for (let k = 1; k < 5; k++) L.push([Math.cos(A + Math.sin(k * 3 + i) * .35) * k * .24, Math.sin(A + Math.sin(k * 3 + i) * .35) * k * .24]); return L; });
    return { g, box, V, o, cracks, jig: 0 };
  },
  update(v, f, o, dt) {
    const D = v.draw, hurt = clamp(1 - f.hp / f.max, 0, 1); o.jig = Math.max(0, o.jig - dt * 4); const j = Math.sin(v.t * 70) * .04 * o.jig;
    v.place(o.box, f.x + j, f.y + f.h / 2, .1); o.V.update(v, f.inner, o.o, 0);
    flash(o.box, f);
    const n = Math.min(o.cracks.length, Math.ceil(hurt * o.cracks.length * 1.01));
    for (let i = 0; i < n; i++) { const L = o.cracks[i], u = clamp(hurt * o.cracks.length - i, .25, 1); for (let k = 1; k < L.length; k++) if (k / (L.length - 1) <= u + .01) D.beam(f.x + j + L[k - 1][0] * f.w * .5, f.y + f.h * (.5 + L[k - 1][1] * .5), f.x + j + L[k][0] * f.w * .5, f.y + f.h * (.5 + L[k][1] * .5), .028, [1.5, 1.75, 2.1], .9, 1.05); }
    if (f.melt > 0 && Math.random() < .6) v.fx.smoke(f.x + (Math.random() - .5) * f.w, f.y + f.h * .8, 1, [.8, .88, 1], 1, { vy: 2, w: .25, op: .5, life: .6 });
    // Something in there is awake.
    if (Math.sin(v.t * 1.7 + f.id) > .86) D.sprite(STAR, f.x + f.inner.dir * f.w * .16, f.y + f.h * .6, .16, [.8, 2, .3], .8, 1.1, v.t);
  },
  gone(v, f, o) { v.fx.chunks(f.x, f.y + f.h / 2, 12, 8, .24); },
};
const ICY = [1.3, 1.6, 2.1];
when('casketChip', (v, e, run, fx) => { const o = v.foes.live.get(e.f); if (o) o.jig = Math.min(1, o.jig + .3); fx.burst(e.x, e.y, 5, ICY, 7, { life: .25 }); });
when('casketCrack', (v, e, run, fx, cam) => { const o = v.foes.live.get(e.f); if (o) o.jig = 1.6; fx.burst(e.x, e.y, 16, ICY, 9, { life: .4 }); fx.flash(fx.at(e.x, e.y, 1), 1.2, ICY, .08); });
when('casketThud', (v, e, run, fx) => { fx.smoke(e.x, e.y + .1, 10, [.82, .89, 1], 4, { w: .35, op: .6, life: .5 }); fx.burst(e.x, e.y + .3, 14, ICY, 9, { life: .35 }); });
when('casketOpen', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .8), 2.2, ICY, .1); fx.burst(e.x, e.y, 30, ICY, 13, { life: .5 }); fx.smoke(e.x, e.y, 14, [.84, .91, 1], 5, { w: .5, op: .6, life: .7 }); fx.ring(fx.at(e.x, e.y, .3), .5, 3, ICY, .3, .7); cam.shake(.3, Math.hypot(e.x - run.p.x, e.y - run.p.y)); });
