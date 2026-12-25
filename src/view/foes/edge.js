import { THREE } from '../shared.js';
import { outline } from './bones.js';

// A thin light edge like RIG's, for small foes that live among things of their own
// colour. One material for all of them, so a herd still draws in one go per part.
let mat = null;
const edge = () => {
  if (mat) return mat; mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, .98, .66), side: THREE.DoubleSide, fog: false });
  mat.onBeforeCompile = q => {
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 out3;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec3 o3 = out3;
        #ifdef USE_INSTANCING
          o3 = mat3(instanceMatrix) * o3;
        #endif
        vec4 back = projectionMatrix * (mvPosition - vec4(0., 0., .4, 0.)); vec2 n = (normalMatrix * o3).xy; n /= max(length(n), 1e-4);
        gl_Position.xy += n * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.) * .0038 * gl_Position.w; gl_Position.z = back.z / back.w * gl_Position.w; }`);
  };
  return mat;
};
export function edged(g) { outline(g, 1, 1, 1); g.traverse(o => { if (o.userData.edge) o.material = edge(); }); return g; }
