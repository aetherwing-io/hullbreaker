import { THREE } from './shared.js';

// Its own shell, far below, with the spires along the ridge: for a moment, from the sheet of ice
// in CHILLS. It comes up out of the cloud as the rail ends and has sunk again before the blade, so
// nothing lies behind what you have to see coming. The painting is the title's (strider.js).
const CUT = [4, 170, 700, 600], SHEET = [1264, 1200];   // x0, y0, x1, y1 on it: the shell, and where the ribs begin
const BACK = 330, WIDE = 285, UP = -64, ASIDE = 66;    // metres behind the way, how wide, how far below your eyes, how far ahead
export function shell(H) {
  const S = H.run.level.sheet; if (!S) return; const from = S.leap[0] - 12, up = S.leap[0] + 2, down = S.blade - 40, gone = S.blade - 22, mid = (S.leap[0] + S.leap[1]) / 2;
  const u = { t: { value: H.view.sky.map('titan') }, uShow: { value: 0 }, uTime: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, WIDE * (CUT[3] - CUT[1]) / (CUT[2] - CUT[0])), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 q; uniform sampler2D t; uniform float uShow, uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      vec4 at(vec2 p){ return texture2D(t, vec2(p.x / ${SHEET[0]}., 1. - p.y / ${SHEET[1]}.)); }
      void main(){
        vec2 px = vec2(mix(${CUT[0]}., ${CUT[2]}., q.x), mix(${CUT[3]}., ${CUT[1]}., q.y)); vec4 c = at(px);
        float cloud = n(q * vec2(9., 5.) + uTime * .03) * .6 + n(q * vec2(22., 11.) - uTime * .02) * .4;
        float edge = .3 + .22 * cloud + 1.1 * (1. - uShow);                                   // the cloud's own height: it sinks away from the shell, and closes over it again
        float a = c.a * smoothstep(edge - .1, edge + .12, q.y) * smoothstep(.86, .6, q.x - .08 * cloud);
        // Moonlight from above, along the arc of its armored back (measured on the painting): one long bright edge
        // makes it a body. The spires over it stay dark, or it's a town in the mist.
        float k = px.x < 384. ? (384. - px.x) / 372. : (px.x - 384.) / 130., deep = px.y - (px.x < 384. ? 340. + 187. * pow(k, 1.75) : 340. + 65. * k * k), on = smoothstep(-3., 3., deep) * smoothstep(545., 500., px.x);
        float lit = on * (exp(-max(deep, 0.) / 9.) * .9 + exp(-max(deep, 0.) / 55.) * smoothstep(.08, .3, c.r - c.b) * .55);
        float hot = smoothstep(.75, 1., c.r) * smoothstep(.35, .7, c.r - c.b) * step(px.x, 470.), grey = dot(c.rgb, vec3(.35, .5, .15));
        vec3 body = mix(vec3(.04, .06, .275), mix(grey * vec3(.62, .66, 1.05), c.rgb * .6, .28), .5) * mix(.55, 1., on);
        a *= mix(smoothstep(.72, .58, q.x), 1., on);
        gl_FragColor = vec4(body + c.a * lit * vec3(.3, .29, .5) + hot * .9 * vec3(1., .5, .18), a * .96);
      }` }));
  m.renderOrder = -9.2; m.frustumCulled = false; m.visible = false; H.group.add(m); let show = 0, warm = 2;
  H.live.push((run, t, dt, cam) => {
    const x = run.p.x, k = Math.min(1, Math.max(0, (x - from) / (up - from))) * Math.min(1, Math.max(0, (gone - x) / (gone - down)));
    show = Math.abs(k - show) > .5 ? k : show + (k - show) * Math.min(1, dt * 6); m.visible = show > .01 || warm > 0; if (warm > 0) warm--; if (!m.visible) return;   // drawn twice unseen at the start, or its shader is built during the leap and the picture stops
    const s = Math.sin(cam.head), c = Math.cos(cam.head), a = ASIDE - (cam.x - 12 - mid) * .5;   // by the camera, which looks ahead of him the faster he goes
    u.uShow.value = show; u.uTime.value = t;
    m.position.set(cam.look.x - s * BACK + c * a, cam.look.y + UP, cam.look.z - c * BACK - s * a); m.rotation.y = cam.head;
  });
}
