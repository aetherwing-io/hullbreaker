// Something big with many moving parts, drawn with few calls. Every part keeps its own group, moved as before; but what
// they're made of is welded together, one skinned mesh for each material, and the groups are its bones. The picture is the same.
//   weld(root, movers): movers are the groups inside root that move on their own. Call it once, when everything is built.
// Left alone: whatever isn't from a Mesher (no vertex colours), instanced meshes, and what has userData.alone.
import { THREE } from './shared.js';
const ATTR = [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]];
export function weld(root, movers) {
  const bones = [root, ...movers], index = new Map(bones.map((b, i) => [b, i])), sets = new Map(), rel = new THREE.Matrix4(); root.updateWorldMatrix(true, true);
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.alone || !o.geometry.index || !o.geometry.attributes.color) return;
    let p = o; while (!index.has(p)) p = p.parent; const k = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder].join();
    if (!sets.has(k)) sets.set(k, []); sets.get(k).push([o, index.get(p), rel.copy(p.matrixWorld).invert().multiply(o.matrixWorld).clone()]);
  });
  const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), made = [];
  for (const list of sets.values()) {
    const geo = new THREE.BufferGeometry(), n = list.reduce((s, [o]) => s + o.geometry.attributes.position.count, 0), I = new Uint32Array(list.reduce((s, [o]) => s + o.geometry.index.count, 0)), B = new Uint16Array(n * 4), W = new Float32Array(n * 4), A = ATTR.map(([, w]) => new Float32Array(n * w)); let v = 0, i = 0;
    for (const [o, bone, m] of list) {
      const g = o.geometry; g.applyMatrix4(m); ATTR.forEach(([a, w], q) => A[q].set(g.attributes[a].array, v * w)); for (const x of g.index.array) I[i++] = x + v;
      for (let c = g.attributes.position.count; c > 0; c--, v++) { B[v * 4] = bone; W[v * 4] = 1; } o.removeFromParent(); g.dispose();
    }
    ATTR.forEach(([a, w], q) => geo.setAttribute(a, new THREE.BufferAttribute(A[q], w))); geo.setAttribute('skinIndex', new THREE.BufferAttribute(B, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); geo.setIndex(new THREE.BufferAttribute(I, 1));
    const [o] = list[0], s = new THREE.SkinnedMesh(geo, o.material); s.castShadow = o.castShadow; s.receiveShadow = o.receiveShadow; s.renderOrder = o.renderOrder; s.frustumCulled = false;   // it reaches wherever its bones do
    root.add(s); s.updateMatrixWorld(true); s.bind(skeleton, new THREE.Matrix4()); made.push(s);
  }
  return made;
}
