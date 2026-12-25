import { THREE } from '../shared.js';
import { surface } from '../materials.js';

// The enemies' own copy of the bone. In a level that is itself made of bone they
// have to be darker than what they stand on, so the copy takes a colour per theme.
const SHADE = { ribs: [.46, .5, .56] };
const mats = new Map();
// thin: 1 for bodies that are all legs, which a dark wall would swallow at the full shade.
export function hide(view, g, thin = 0) {
  const bone = view.mats.get('bone');
  let mat = mats.get(thin); if (!mat) mats.set(thin, mat = surface(new THREE.MeshStandardMaterial({ map: bone.map, normalMap: bone.normalMap, roughnessMap: bone.roughnessMap, vertexColors: true, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(1.15, 1.15) })));
  const c = SHADE[view.run?.level.theme] || [1, 1, 1]; const k = c[0] < 1 && thin ? 1.5 : 1; mat.color.setRGB(c[0] * k, c[1] * k, c[2] * k);
  g.traverse(o => { if (o.isMesh && o.material === bone) o.material = mat; });
  return g;
}
