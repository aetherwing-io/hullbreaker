import { THREE } from '../shared.js';
import { outline } from './bones.js';
import { RIM } from '../../levels/kit.js';

// A thin light edge like RIG's, so nobody gets lost in front of a wall of their own colour.
// A level asks for it with rim: [r, g, b], and every enemy there gets it (see foes.js).
// One material for all of them, so a herd still draws in one go per part.
// Whoever is on RIG's side (f.friend) has his: pale and cool, whatever the level gives the others.
let mats = {};
const edge = friend => {
  const key = friend ? 'his' : 'theirs'; if (mats[key]) return mats[key]; const mat = mats[key] = new THREE.MeshBasicMaterial({ color: friend ? new THREE.Color(.42, .43, .42) : new THREE.Color(...RIM), side: THREE.DoubleSide, fog: false });
  mat.onBeforeCompile = q => {
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 out3;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec3 o3 = out3;
        #ifdef USE_INSTANCING
          o3 = mat3(instanceMatrix) * o3;
        #endif
        vec4 back = projectionMatrix * (mvPosition - vec4(0., 0., .4, 0.)); vec2 n = (normalMatrix * o3).xy; n /= max(length(n), 1e-4);
        gl_Position.xy += n * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.) * .0038 * gl_Position.w; gl_Position.z = back.z / back.w * gl_Position.w; }`);
  };
  mat.customProgramCacheKey = () => 'edge';   // so its fallen copy (bodies.js) uses the same shader
  return mat;
};
export const tone = c => edge().color.setRGB(...c);
export function edged(g, friend) { let has = false; g.traverse(o => { has ||= !!o.userData.edge; }); if (has) return g; outline(g, 1, 1, 1); g.traverse(o => { if (o.userData.edge) o.material = edge(friend); }); return g; }
