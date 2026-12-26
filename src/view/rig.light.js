import { THREE, U } from './shared.js';

// The light RIG stands in: which side the level's lamp is on and its colour. And how small
// he is on this screen, 0 big to 1 tiny. Big, only the lamp's side of him has a bright edge.
// The smaller he gets, the more it closes round him and the more his paint lifts, or he'd be lost.
export const KEY = { value: new THREE.Vector3(0, 1, 0) }, LAMP = { value: new THREE.Color(1, 1, 1) }, SMALL = { value: 0 }, RIM = U.rim;
export function lightOf(sky, c, at) {
  KEY.value.subVectors(sky.key.position, sky.key.target.position).normalize(); LAMP.value.copy(sky.key.color).multiplyScalar(1.15);
  const px = 1.75 * innerHeight * (devicePixelRatio > 1 ? 1.35 : 1) / (2 * c.position.distanceTo(at) * Math.tan(c.fov * Math.PI / 360)), k = Math.min(1, Math.max(0, (170 - px) / 105)); SMALL.value = k * k * (3 - 2 * k);
}
// Shade where he touches: under each boot on a floor, by hand and boot on a wall.
export class Touch {
  constructor(scene, n) {
    this.q = Array.from({ length: n }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k; void main(){ gl_FragColor = vec4(.004, .008, .012, k * pow(max(0., 1. - length(v)), 1.4)); }' })); m.frustumCulled = false; m.renderOrder = 1.7; m.visible = false; scene.add(m); return m; }); this.n = 0;
  }
  begin() { for (const m of this.q) m.visible = false; this.n = 0; }
  // side: 0 a floor, 1 or -1 the wall on that side
  at(path, head, x, y, z, w, h, k, side) { const m = this.q[this.n++]; if (!m) return; path.at(x, y, z, m.position); m.rotation.set(side ? 0 : -Math.PI / 2, head - side * Math.PI / 2, 0, 'YXZ'); m.scale.set(w, h, 1); m.material.uniforms.k.value = k; m.visible = true; }
}
