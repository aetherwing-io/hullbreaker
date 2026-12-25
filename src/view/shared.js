import * as THREE from '../../vendor/three.module.js';
export { THREE };

// A point light that doesn't reach a pixel shouldn't cost anything there. three works
// that out (directLight.visible) and then does the whole sum anyway; we have up to 14.
{ const C = THREE.ShaderChunk, k = 'lights_fragment_begin', i = C[k].indexOf('getPointLightInfo( pointLight'), j = C[k].indexOf('RE_Direct(', i);
  if (i > 0 && j > i) C[k] = C[k].slice(0, j) + 'if ( directLight.visible ) ' + C[k].slice(j); else console.warn('point lights: three has changed, no early out'); }

// Uniforms every surface shares: air, weather, and the body's own state.
export const U = {
  time: { value: 0 },
  fogNear: { value: new THREE.Color('#0e2a33') },   // air behind the play plane
  fogFar: { value: new THREE.Color('#1f5560') },    // open sky
  fogGlow: { value: new THREE.Color('#e0762e') },   // toward the horizon light
  fogDepth: { value: new THREE.Vector4(24, 120, .9, 0) }, // start, range, max, height bias
  camY: { value: 0 },
  wet: { value: .6 },
  fever: { value: 0 },
  flash: { value: 0 },
  rim: { value: new THREE.Color('#4fb7c4') },
};

const FOG_PARS = `
  uniform vec3 uFogNear, uFogFar, uFogGlow; uniform vec4 uFogDepth; uniform float uCamY, uFever, uFlash, uTime, uWet; uniform vec3 uRim;
  varying vec3 vWorld;
  vec3 air(vec3 c, vec3 w, float dist) {
    float k = clamp((dist - uFogDepth.x) / uFogDepth.y, 0., 1.); k = 1. - pow(1. - k, 1.7);
    float up = clamp((w.y - uCamY) / 90. + .5, 0., 1.);
    vec3 f = mix(uFogNear, uFogFar, smoothstep(.12, .8, k + up * .25));
    f = mix(f, uFogGlow, .2 * (1. - smoothstep(.1, .46, up)) * smoothstep(.5, 1., k));
    f *= mix(.34, 1., smoothstep(.02, .52, up));
    // The first few metres behind the play plane go cooler and darker, so
    // RIG, the ledges and anything that can hurt you sit in front of the wall.
    float behind = smoothstep(.6, 5.5, dist - uFogDepth.x + 2.); c = mix(c, c * vec3(.4, .55, .66) + uFogNear * .36, behind * .8);
    f += uFlash * vec3(.1, .16, .2) * k * up;
    return mix(c, f, k * uFogDepth.z);
  }`;

export function hook(mat, extra) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, {
      uFogNear: U.fogNear, uFogFar: U.fogFar, uFogGlow: U.fogGlow, uFogDepth: U.fogDepth, uCamY: U.camY,
      uFever: U.fever, uFlash: U.flash, uTime: U.time, uWet: U.wet, uRim: U.rim,
    });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wq = instanceMatrix * wq;
        #endif
        vWorld = (modelMatrix * wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FOG_PARS)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        gl_FragColor.rgb = air(gl_FragColor.rgb, vWorld, length(vWorld - cameraPosition));`);
    if (extra) extra(s);
  };
  mat.customProgramCacheKey = () => (extra ? extra.key || extra.toString().slice(0, 80) : 'air');
  return mat;
}
export const AIR_GLSL = FOG_PARS;
export const airUniforms = () => ({ uFogNear: U.fogNear, uFogFar: U.fogFar, uFogGlow: U.fogGlow, uFogDepth: U.fogDepth, uCamY: U.camY, uFever: U.fever, uFlash: U.flash, uTime: U.time, uWet: U.wet, uRim: U.rim });
