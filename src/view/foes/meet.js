import { THREE } from '../shared.js';
import { Run } from '../../sim/run.js';
import { FOES } from '../../sim/foes/index.js';
import { LEVELS } from '../../levels/index.js';
import { Level } from '../../levels/kit.js';
import { guard } from '../load.js';
import { VIEWS } from '../foes.js';
import { stamp, HOT } from './parts.js';

// Everyone who could come, drawn once before the level opens, so nobody costs a frame
// when they first turn up. They're made and moved by the game itself, on a small floor of
// their own: every kind there is, and this level's the way its waves dress them. Then all
// of them again with their hidden parts out, lit up as when they're hit, and as they fall.
// There's no list to keep: only what lives in one single other level stays away.
// Call it before a render, and what it returns after.
let homes = null;
const home = () => { if (!homes) { homes = {}; for (const id in LEVELS) for (const w of LEVELS[id]().waves) for (const q of w.foes || []) (homes[q[0]] ||= new Set()).add(id); } return homes; };
const floor = rim => { const L = new Level('meet', { rim, gait: 0, start: { x: 8, y: 0 }, acid: () => -2 }); L.face(60, 0).ledge(-1, 61, 0, 0); return L; };
// dress: whatever the place does to those who live in it (FEVER lights their backs).
export function meet(foes, level, cam, t, dress) {
  const run = new Run(floor(level.rim), { seed: 1 }), seen = new Set(), H = home(); run.god = true;
  const add = (k, o) => {
    const look = k + JSON.stringify(o || {}, (n, v) => typeof v === 'number' ? 0 : v); if (k === 'part' || !VIEWS[k] || seen.has(look)) return;
    seen.add(look); guard('meet ' + k, () => { run.addFoe(k, 16 + seen.size, .1, o).keep = true; });
  };
  for (const k in FOES) if (H[k]?.size !== 1 || H[k].has(level.id)) add(k);
  for (const w of level.waves) for (const [k, , , o] of w.foes || []) add(k, o);
  for (let i = 0; i < 3; i++) guard('meet', () => run.step({}));
  // Alive some are drawn piece by piece, and the dead always in batches (see bodies.js):
  // one of each for every material, as they come and as the place dresses them.
  const twins = new THREE.Group(), had = new Set(); foes.scene.add(twins);
  const twin = () => { for (const [f, o] of foes.live) if (o.g?.visible) guard('meet ' + f.k, () => { o.g.updateMatrixWorld(true); o.g.traverse(m => {
    const key = m.material?.uuid + m.castShadow; if (!m.isMesh || had.has(key)) return; had.add(key);
    const one = new THREE.Mesh(m.geometry, m.material), many = new THREE.InstancedMesh(m.geometry, m.material, 1); m.matrixWorld.decompose(one.position, one.quaternion, one.scale); many.setMatrixAt(0, m.matrixWorld);
    for (const q of [one, many]) { q.castShadow = q.receiveShadow = m.castShadow; q.frustumCulled = false; twins.add(q); }
  }); }); };
  foes.update(run, cam, 1 / 60, t); twin(); dress(); twin();
  for (const [f, o] of foes.live) if (o.g) guard('meet ' + f.k, () => {
    const herd = !o.g.visible; o.g.traverse(q => { q.visible = true; });
    if (herd) { const all = { g: o.g }; stamp(foes, all, null); stamp(foes, all, { flash: 1 }); }
  });
  // All shadows share one material, and three only looks for the right shader when single
  // and batched things take turns. Someone hit, first one way and then the other, and the
  // same for their outline, which the flash paints too and which has no normals. In this order.
  const dot = new THREE.PlaneGeometry(1e-4, 1e-4), flat = dot.clone(); flat.deleteAttribute('normal'); for (const g of [dot, flat]) for (const q of [new THREE.Mesh(g, HOT), new THREE.InstancedMesh(g, HOT, 1)]) { q.castShadow = true; q.renderOrder = twins.children.length; q.frustumCulled = false; twins.add(q); }
  return () => { foes.clear(); foes.scene.remove(twins); for (const q of twins.children) q.dispose?.(); dot.dispose(); flat.dispose(); };
}
