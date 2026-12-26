import { get } from '../core/net.js';
import { THREE, hook } from './shared.js';
import { tex } from './materials.js';
import { damp, clamp } from '../core/math.js';
import { GLOW, SMOKE, DOT } from './draw.js';
import { eye } from '../sim/player.js';
import { REACH } from '../sim/guns/index.js';
import { KEY, LAMP, RIM, SMALL, Touch } from './rig.light.js';

// A lit painted sprite: one quad, cut from an atlas, facing the camera.
//   ghost    show him, a little darker, through whatever covers him
//   outline  a thin light edge, about two screen pixels at any zoom
//   place    lit by the place he's in: the outline is the lamp's light, on the lamp's side
//   light    not lit at all: a painted flash or flame that glows. hue() recolours it
// RIG in his place. The light keeps its side and half its colour, but it's squeezed, so he
// never sinks into the dark and a furnace never bleaches him; then the rim of every plate.
const PLACED = `
      { vec3 wn = inverseTransformDirection(normal, viewMatrix), paint = max(diffuseColor.rgb, vec3(.012)), L = outgoingLight / paint; float m = max(dot(L, vec3(.3, .5, .2)), 1e-3);
        L = mix(vec3(1.), L / m, .5); outgoingLight = paint * L * (.2 + .26 * (wn.y * .5 + .5) + 1.45 * m / (m + .8)) * (1.08 + .28 * uSmall);
        float e = pow(1. - clamp(normal.z, 0., 1.), 1.7), side = clamp(dot(wn, uKeyDir) * .75 + .3, 0., 1.); outgoingLight += uLamp * e * side * (.05 + .6 * paint) + uRim * e * (1. - side) * (.1 + .5 * paint); }`;
// His outline there: which way each bit of it faces, from where the paint is; the lamp's colour toward the lamp.
const LAMPLIT = `
      { vec2 q = vMapUv / uPx, r = uPx * clamp(length(fwidth(q)) * 1.15, 1., 6.), in_ = vec2(1e-4); float a = texture2D(map, vMapUv).a * 3.;
        for (int i = 0; i < 12; i++) { float t = float(i) * .5236; vec2 d = vec2(cos(t), sin(t)); float b = texture2D(map, vMapUv + r * d).a * .5; a += b; in_ += d * b; }
        vec2 out_ = -vec2(dot(dFdx(q), in_), dot(dFdy(q), in_)), key = (viewMatrix * vec4(uKeyDir, 0.)).xy; float k = smoothstep(-.35, .75, dot(out_ / max(length(out_), 1e-5), key / max(length(key), 1e-3)));
        vec3 lamp = uLamp / max(max(uLamp.r, uLamp.g), max(uLamp.b, .01));
        diffuseColor.rgb = diffuse * mix(mix(uRim, vec3(1.), .25) * .5, mix(lamp, vec3(1.), .35), max(k, uSmall));
        diffuseColor.a = min(1., a * .5) * mix(mix(.2, .9, k), .95, uSmall) * opacity; }`;
export class Sprite {
  constructor(sheet, o = {}) {
    this.sheet = sheet;
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(12, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(8, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.flash = { value: new THREE.Vector4(1, 1, 1, 0) };
    if (o.light) {
      const m = this.mat = new THREE.MeshBasicMaterial({ map: sheet.map, transparent: true, depthWrite: false, side: THREE.DoubleSide }), hue = this.flash, pow = { value: o.light };
      m.onBeforeCompile = q => { q.uniforms.uHue = hue; q.uniforms.uPow = pow; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uHue; uniform float uPow;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n { float l = dot(diffuseColor.rgb, vec3(.3, .59, .11)); vec3 q = mix(uHue.rgb * l * 1.5, vec3(1.), smoothstep(.62, .95, l)); diffuseColor.rgb = mix(diffuseColor.rgb, q, uHue.a) * uPow; }'); };
      this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = o.order || 16; this.mesh.visible = false; return;
    }
    const m = this.mat = new THREE.MeshStandardMaterial({ map: sheet.map, normalMap: sheet.normal, alphaTest: .42, roughness: .62, metalness: .1, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: sheet.map, emissiveIntensity: o.glow ?? .3, normalScale: new THREE.Vector2(.9, .9) });
    this.coat = { value: new THREE.Vector2(0, 0) };   // x: snow lying on him, y: how wet he is
    const extra = s => { if (o.place) Object.assign(s.uniforms, { uKeyDir: KEY, uLamp: LAMP, uSmall: SMALL }); s.uniforms.uCoat = this.coat; s.uniforms.uTintUp = this.flash; s.uniforms.uKey = { value: o.key ?? 1 }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uTintUp; uniform float uKey, uSmall; uniform vec2 uCoat; uniform vec3 uKeyDir, uLamp;').replace('#include <opaque_fragment>', `
${o.place ? PLACED : `{ vec3 wn = inverseTransformDirection(normal, viewMatrix); float e = pow(1. - clamp(normal.z, 0., 1.), 1.6); outgoingLight += uRim * e * (.3 + clamp(wn.y, 0., 1.)) * .9; }
      // The world's light models and colours him, but he carries his own exposure:
      // never lost in the dark, never bleached by a furnace or his own muzzle.
      // Divide the paint out, squeeze the light into a narrow range, put it back.
      { vec3 paint = max(diffuseColor.rgb, vec3(.012)), L = outgoingLight / paint; float m = max(L.r, max(L.g, L.b));
        L = mix(L, vec3(dot(L, vec3(.3, .59, .11))), .8) / max(m, 1e-4); paint = max(mix(vec3(dot(paint, vec3(.3, .59, .11))), paint, 1.04), 0.); outgoingLight = paint * L * (uKey + .8 * m / (m + .7)); }`}
      if (uCoat.x + uCoat.y > .01) { vec3 cn = inverseTransformDirection(normal, viewMatrix); vec2 cell = floor(vMapUv * vec2(1365., 683.)); float grain = fract(sin(dot(cell, vec2(41.3, 289.1))) * 43758.5);
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(.6, .68, .74), uCoat.y * .8) + vec3(.55, .7, .8) * pow(clamp(cn.y * .8 + cn.z * .3, 0., 1.), 5.) * uCoat.y * .5;
        outgoingLight = mix(outgoingLight, vec3(.8, .87, 1.) * (.62 + .38 * grain), smoothstep(1.02 - uCoat.x, 1.24 - uCoat.x, cn.y + grain * .3) * .92); }
      outgoingLight = mix(outgoingLight, uTintUp.rgb, uTintUp.a);
      #include <opaque_fragment>`); };
    extra.key = 'sprite' + !!o.place; hook(m, extra);
    this.mesh = new THREE.Mesh(g, m); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = o.order || 2;
    // Drawn again over glare and smoke, so an explosion can wash across him but
    // never bury him. Same paint, same light: with nothing in the way it's invisible.
    if (o.over) {
      const v = hook(m.clone(), extra); v.transparent = true; v.opacity = o.over; v.depthWrite = false; v.polygonOffset = true; v.polygonOffsetFactor = v.polygonOffsetUnits = -1;
      this.over = new THREE.Mesh(g, v); this.over.frustumCulled = false; this.over.renderOrder = 24 + (o.order || 2) * .1; this.mesh.add(this.over);
    }
    // Seen through anything that covers him: a flat cool silhouette.
    if (o.ghost) {
      this.ghost = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: sheet.map, alphaTest: .5, transparent: true, color: '#ffffff', side: THREE.DoubleSide, depthFunc: THREE.GreaterDepth, depthWrite: false }));
      this.ghost.material.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= .86;'); };
      this.ghost.frustumCulled = false; this.ghost.renderOrder = 12; this.ghost.position.z = NEAR; this.mesh.add(this.ghost);
      // What lies less than NEAR in front of him hides his body, but not the ghost's plane: there he had a gap, chest above, legs below.
      // This fills it: solid, after the world and before his body, which paints over it wherever it can be seen.
      const c = this.ghost.material.clone(); c.onBeforeCompile = this.ghost.material.onBeforeCompile; c.transparent = false; c.depthFunc = THREE.LessEqualDepth;
      this.close = new THREE.Mesh(g, c); this.close.frustumCulled = false; this.close.renderOrder = (o.order || 2) - .5; this.ghost.add(this.close);
    }
    if (o.outline) {
      // Sits just behind him, soft-edged, so it also smooths the cut-out's steps.
      const px = new THREE.Vector2(1 / (sheet.width || 4), 1 / (sheet.height || 4)), e = this.edgeMat = new THREE.MeshBasicMaterial({ map: sheet.map, side: THREE.DoubleSide, color: o.outline, transparent: true, depthWrite: false });
      // The atlas leaves 7 clear texels round every frame, so 6 is as wide as it goes.
      e.onBeforeCompile = q => { Object.assign(q.uniforms, { uPx: { value: px }, uKeyDir: KEY, uLamp: LAMP, uRim: RIM, uSmall: SMALL }); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uPx; uniform vec3 uKeyDir, uLamp, uRim; uniform float uSmall;')
        .replace('#include <map_fragment>', o.place ? LAMPLIT : `{ vec2 r = uPx * clamp(length(fwidth(vMapUv / uPx)) * 1.15, 1., 6.); float a = texture2D(map, vMapUv).a * 3.; for (int i = 0; i < 12; i++) { float t = float(i) * .5236; vec2 d = vec2(cos(t), sin(t)); a += texture2D(map, vMapUv + r * d).a * .5; } diffuseColor.a = min(1., a * .5) * opacity; }`); };
      e.customProgramCacheKey = () => 'edge' + !!o.place; this.edge = new THREE.Mesh(g, e); this.edge.frustumCulled = false; this.edge.renderOrder = 13;
      this.rim = new THREE.Mesh(g, e); this.rim.frustumCulled = false; this.rim.renderOrder = 23.9; this.rim.visible = false;   // the same again above smoke and glare, see clear()
      // And once more round the ghost: behind a giant's hand it's the white line that says where he is.
      if (this.ghost) { const t = e.clone(); t.color = e.color; const low = this.soles = { value: -1e9 };   // nothing of it below his soles, or it shines through the front edge of the floor he stands on
        t.onBeforeCompile = q => { e.onBeforeCompile(q); q.uniforms.uLow = low; q.vertexShader = 'varying float vHigh;\n' + q.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vHigh = (modelMatrix * vec4(transformed, 1.)).y;'); q.fragmentShader = 'varying float vHigh; uniform float uLow;\n' + q.fragmentShader.replace('void main() {', 'void main() {\n if (vHigh < uLow) discard;'); };
        t.customProgramCacheKey = () => 'thru' + !!o.place; t.depthFunc = THREE.GreaterDepth; this.thru = new THREE.Mesh(g, t); this.thru.frustumCulled = false; this.thru.renderOrder = 11.9; this.thru.position.z = NEAR; this.mesh.add(this.thru); }
    }
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: sheet.map, alphaTest: .4, side: THREE.DoubleSide });
  }
  // Draw frame `name` with its anchor at the origin, turned by rot. skew slides
  // each side up or down with its distance from the anchor: both boots on a ramp.
  show(name, flip = 1, rot = 0, sx = 1, sy = 1, skew = 0) {
    const S = this.sheet, f = S.frames[name];
    this.mesh.visible = !!f; if (!f) return null;
    const k = 1 / S.ppu, l = -f.ax * k, r = (f.w - f.ax) * k, t = f.ay * k, b = -(f.h - f.ay) * k, c = Math.cos(rot), s = Math.sin(rot);
    const P = this.geo.attributes.position, put = (i, x, y) => { x *= sx; y *= sy; const X = (x * c - y * s) * flip; P.setXYZ(i, X, x * s + y * c + X * skew, 0); };
    // Mirrored, the corners swap places so the quad still faces the camera;
    // back-to-front, every normal points away and the lighting goes wrong.
    const o = flip < 0 ? [1, 0, 3, 2] : [0, 1, 2, 3];
    put(o[0], l, b); put(o[1], r, b); put(o[2], r, t); put(o[3], l, t); P.needsUpdate = true;
    const U = this.geo.attributes.uv, W = S.width, H = S.height, u0 = f.x / W, u1 = (f.x + f.w) / W, v0 = 1 - (f.y + f.h) / H, v1 = 1 - f.y / H;
    U.setXY(o[0], u0, v0); U.setXY(o[1], u1, v0); U.setXY(o[2], u1, v1); U.setXY(o[3], u0, v1); U.needsUpdate = true;
    return f;
  }
  tint(r, g, b, a) { this.flash.value.set(r, g, b, a); }
}
// One drawn for the place he's in (place), or as it was painted.
export async function sheet(name, place) {
  let j; try { j = await get(`art/sprites/${name}.json`); } catch { console.warn('missing sheet', name); return { frames: {}, ppu: 160, width: 4, height: 4, map: new THREE.Texture(), normal: null }; }
return { ...j, place, width: j.size[0], height: j.size[1], map: tex(`art/sprites/${name}.webp`, { repeat: false }), normal: tex(`art/sprites/${name}_n.webp`, { srgb: false, repeat: false, fall: '#8080ff' }) };
}

// Which upper body goes with which aim, in degrees above the way he faces.
const AIM = {
  free: [['aim_dn', -90], ['aim_dnsteep', -67.5], ['aim_dnfwd', -45], ['aim_dnlow', -22.5], ['aim_fwd', 0], ['aim_uplow', 22.5], ['aim_upfwd', 45], ['aim_upsteep', 67.5], ['aim_up', 90]],
  rungs: [['ladder_dnfwd', -45], ['ladder_fwd', 0], ['ladder_upfwd', 45], ['ladder_up', 90]],
  hang: [['hang_dnfwd', -45], ['hang_fwd', 0], ['hang_upfwd', 45], ['hang_up', 90]],
  cling: [['cling_dn', -90], ['cling_backdn', -45], ['cling_back', 0], ['cling_backup', 45], ['cling_up', 90]],   // measured away from the wall
};
// The climbs, near boot low first. 4 to 7 were painted later, between 0 to 3.
const CYCLE = [0, 4, 1, 5, 2, 6, 3, 7], CLIMB = CYCLE.map(i => 'climb_' + i), LADDER = CYCLE.map(i => 'ladder_' + i);
const DUST = [.42, .37, .31], SPARK = [2.2, 1.9, 1.3], SNOW = [.8, .87, 1], DROP = [.45, .6, .68], STEAM = [.72, .78, .86], WIND = [.7, .85, .9];
const ROLL = .3;   // seconds
// Rolled up he is one painting, turned smoothly. In quarter turns the tip of the gun, all that sticks out of the ball, jumped from corner to corner.
const ball = turns => -clamp(turns, 0, 2) * Math.PI * 2;
const EDGE = '#cfe9ea', RAD = Math.PI / 180, GRAB = 2, RUNG = 1.8;   // metres climbed per full cycle, on a wall and on a ladder
// Where his collar is in the poses painted whole: metres from their anchor, facing right.
const NECK = { mantle_0: [-.23, .44], mantle_1: [.06, .9], hurt: [-.39, .42], die_0: [-.64, .47], die_1: [-.78, -.28], down: [-.61, .14], victory: [-.08, .64], warm: [-.31, .46], lowe: [-.17, .62], held: [-.02, -1.24], wall: [-.17, 1.5], wgun: [.06, 1.48], lad: [0, 1.5], bar: [-.12, 1.38] };
const spinV = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
// Painted flash at the end of the barrel: size and colour, by what was fired.
const FLASH = { rivet: [.8, 0], hammerstorm: [.95, 0], nailbomb: [1.15, 0], flak: [1.7, 0], firefly: [.55, 0], bolt: [.9, [.35, 1.5, 2.2]], railsplitter: [1.5, [.35, 1.5, 2.2]], dart: [.6, [1.3, .5, 2.2]], swarm: [1.4, [1.3, .5, 2.2]], ripsaw: [1.1, [1.3, .5, 2.2]] };

// The climb, eight pictures for every 2.2 m, four rungs. Two hands and the rifle on his back;
// or one, and the arm with the gun turns on his shoulder (sx, sy in the sheet) to wherever he aims.
const HANGS = 1.95;   // how far below an edge his feet are when both hands can reach it
const AIR = ['jump_up', 'air_0', 'air_1', 'air_2', 'jump_apex', 'air_3', 'air_4', 'air_5', 'fall', 'air_6', 'air_7'];
const NEAR = .16;   // metres in front of him: what's further forward than that covers him, and he's shown through it
const FIST = [2.02, 1.78, 1.48, 1.17, .82];   // how high the free fist is in wgun_0 to wgun_4
const REACHES = 2.2, HOPS = 1.65, BELT = .92, DEEP = -.42, OUT = .5;   // HOPS: along a bar by one hand; OUT: how long after a shot he keeps the gun out
// Cloth has the same side to the light whichever way round it hangs.
const folds = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; folds.key = 'folds';
const GLOWS = .26;   // the scarf's own light: enough that it's red in the dark
const OVER = .6, CLEAR = .5;   // how far he shows through glare and smoke; and for how long all the way, after a kill close by
export class RigView {
  // C: the sheet of his climb, painted whole. Whoever hasn't got one climbs with his legs alone.
  constructor(scene, S, draw, C) {
    this.S = S; this.draw = draw; this.g = new THREE.Group(); scene.add(this.g);
    const o = { ghost: true, over: OVER, outline: EDGE, glow: S.place ? .1 : .34, place: S.place };
    this.lo = new Sprite(S, { ...o, order: 2 }); this.hi = new Sprite(S, { ...o, order: 3 }); this.hi.mesh.position.z = .035;
    this.g.add(this.lo.mesh, this.hi.mesh, this.lo.edge, this.hi.edge, this.lo.rim, this.hi.rim);   // both outlines go behind both halves, or one would cross his belt
    this.lo.edge.position.z = this.hi.edge.position.z = -.03;
    this.skins = [this.lo, this.hi];
    if (C) { this.C = C; this.whole = new Sprite(C, { ...o, order: 2 }); this.arm = new Sprite(C, { ...o, order: 3 }); this.skins.push(this.whole, this.arm); for (const s of [this.whole, this.arm]) { s.mesh.visible = s.edge.visible = false; this.g.add(s.mesh, s.edge, s.rim); } this.outT = 0; this.along = 0; this.still = null; this.pend = this.pendV = this.vx1 = this.goT = this.restT = this.gunUp = 0; this.slung = false; this.barX = null; this.gripX = 0; this.grip = .5; this.airI = 0; this.wasAir = false; }
    if (S.place) this.touch = new Touch(scene, 2);
    this.star = new Sprite(S, { light: 2.6 }); this.jets = [0, 1].map(() => new Sprite(S, { light: 2.2, order: 1.5 })); this.g.add(this.star.mesh, ...this.jets.map(j => j.mesh)); this.star.mesh.position.z = .3;
    // Walking away: his back above the belt, the rifle that hangs down beside it, and the legs of the ladder under both.
    { const F = S.frames, b = F.back_0; if (b && !F.back_hi) { F.back_hi = { ...b, h: 206 }; F.back_gun = { ...b, x: b.x + 172, w: b.w - 172, ax: b.ax - 172, y: b.y + 206, h: b.h - 206, ay: b.ay - 206 }; } }
    this.rifle = new Sprite(S, { over: OVER, outline: EDGE, glow: o.glow, order: 3, place: S.place }); this.g.add(this.rifle.mesh, this.rifle.edge); this.rifle.edge.position.z = -.03;
    this.lean = 0; this.squash = 0; this.t = 0; this.trail = []; this.tail = []; this.flipNow = 1; this.turn = 0; this.landT = 0; this.nkX = 0; this.nkY = 0; this.deepT = 0; this.runs = 0; this.beltY = 0; this.beltV = 0; this.dip = 0; this.dipV = 0; this.flies = false; this.chest = 0; this.jetT = 0; this.skidT = 0; this.stopT = 0; this.bounceT = 0; this.slipX = 0; this.slipY = 0; this.oxP = 0; this.oyP = 0; this.stP = ''; this.was1 = false; this.rollT = 0; this.slideT = 0; this.satT = 0; this.riseT = 0; this.hugT = 0; this.lookT = 0; this.heldT = 0; this.swung = 0; this.sway = 0; this.setT = 0; this.flungT = 0; this.clearT = 0; this.fellT = 0; this.fellTo = 1; this.steamT = 0; this.grab = null; this.seat = ''; this.calmT = 0; this.shakeT = 0; this.snow = 0; this.wet = 0; this.vault = null; this.fl = 0; this.flecks = Array.from({ length: 28 }, () => ({ t: 1, life: 0, x: 0, y: 0, vx: 0, vy: 0, c: SNOW })); this.vx0 = 0; this.wasSlide = 0; this.way = 1; this.push = 0; this.heave = 0; this.swing = 0; this.hold = 0; this.ramp = 0; this.step = 0; this.shot = null; this.neck = { x: 0, y: 0 };
    this.tip = { x: 0, y: 0 };   // the painted muzzle, in hull space
    // A soft patch of shade on the wall behind him, so whatever he's in front of steps back.
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: .62 } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k; void main(){ float r = length(v); gl_FragColor = vec4(.004, .014, .02, k * pow(max(0., 1. - r), 1.3)); }' }));
    this.shade.frustumCulled = false; this.shade.renderOrder = 12.5; this.shade.scale.set(5, 4.2, 1); this.g.add(this.shade);
    this.cloth(scene);
  }
  on(e) {
    if (e.type === 'land') { this.squash = -.12; this.landT = .07; } if (e.type === 'landHard') { this.squash = -.26; this.landT = .17; }
    if (e.type === 'jump' || e.type === 'kick') { this.squash = .16; this.landT = 0; this.vault = null; } if (e.type === 'spin') { this.squash = .1; this.jetT = .2; } if (e.type === 'dash') this.jetT = .2;
    if (e.type === 'landHard' && e.v > 25.5 && this.p) { if (Math.abs(this.p.vx) > 4) { this.rollT = ROLL; this.landT = 0; } else { this.landT = this.deepT = Math.min(.36, .22 + (e.v - 25.5) * .012); this.squash = -.12; } }
    if (e.type === 'ktSetDown') this.setT = .3;
    if (e.type === 'mantle' && e.hands !== undefined) this.grab = e.hands;
    if ((e.type === 'kill' || e.type === 'boom') && this.p) { const f = e.f, r = f ? Math.max(f.w || 1, f.h || 1) * .5 : e.r || 1; if (Math.hypot(e.x - this.p.x, e.y - this.p.y - .9) - r < 3) this.clearT = CLEAR; }
    if (e.type === 'stomp' || e.type === 'lungThrow') { this.squash = .24; this.bounceT = .24; } else if (e.type === 'lungBounce') this.squash = .3;
    if (this.snow > .3 && (e.type === 'landHard' || e.type === 'dash' || e.type === 'hurt')) this.shakeT = Math.max(this.shakeT, .2);
    if (e.type === 'fire') {
      // The sim fires from a simple arm's length. Everything drawn about the shot
      // belongs at the muzzle you can see, unless a wall is what cut it short.
      const F = FLASH[e.k], q = this.p && eye(this.p); if (q && Math.hypot(e.x - q.x, e.y - q.y) > REACH - .06) { e.x = this.p.x + this.tip.x - this.was.x; e.y = this.p.y + this.tip.y - this.was.y; }
      if (F && !e.quiet) this.shot = { t: 0, a: e.a, size: F[0] * (.9 + Math.random() * .25), hue: F[1] };
    }
  }
  update(run, cam, dt) {
    const p = run.p, S = this.S, K = 1 / S.ppu, F = S.frames; this.t += dt; this.landT -= dt; this.jetT -= dt;
    const has = n => !!F[n], cyc = (n, k) => ((Math.floor(k) % n) + n) % n;
    // What to draw. The sim keeps few states and says the rest in fields; the roll
    // is ours: he comes down hard at a run, and it ends the moment he shoots.
    this.rollT = p.on && this.rollT > 0 && Math.abs(p.vx) > 4 && !run.gun?.firing && !(p.slide > 0) ? this.rollT - dt : 0;
    this.catches(run, p);
    const st = p.st === 'air' && this.vault?.free && this.vault.ey - p.y > 1.2 ? 'hang' : p.st === 'ground' ? (p.slide > 0 ? 'slide' : this.rollT > 0 ? 'roll' : 'ground') : p.st === 'air' ? (p.dive ? 'dive' : p.flat > 0 ? 'leap' : 'air') : p.st === 'cling' && p.rush > 0 ? 'wallrun' : p.st;
    this.slideT = st === 'slide' ? this.slideT + dt : 0;
    // Pushing one way while still sliding the other: boots braced, not running. The
    // sim turns him in three ticks; the pose stays a moment longer, or nobody would
    // see it. Only while he's still slow, so his legs catch up before he's away.
    const grounded = st === 'ground' && !p.low && !p.crouch && p.hurtT <= 0;
    if (grounded && Math.abs(p.vx) > (this.lo0 === 'skid' ? .01 : 2.5) && p.dir !== Math.sign(p.vx)) this.skidT = .075; else this.skidT -= dt;
    const skid = grounded && this.skidT > 0 && (p.dir !== Math.sign(p.vx) || Math.abs(p.vx) < 7.5);
    // Stopping dead from a run is the same brace with the leg out in front.
    if (grounded && dt > 0 && Math.abs(this.vx0) > 6 && Math.abs(p.vx) < Math.abs(this.vx0) - 60 * dt && p.dir === Math.sign(this.vx0)) this.stopT = .1; else this.stopT -= dt;
    // And from standing he pushes off the back foot before the run has him.
    if (grounded && this.st0 === 'ground' && Math.abs(this.vx0) < 1.5 && Math.abs(p.vx) > 2) { this.wasSlide = .065; this.way = Math.sign(p.vx); this.push = this.way; }
    const stops = grounded && !skid && this.stopT > 0 && Math.abs(p.vx) < 5;
    // Weight: quick to pitch, slow to settle. Forward when he starts, back when he stops.
    if (dt > 0) { const to = clamp((p.vx - this.vx0) / dt / 200, -1, 1); this.push = damp(this.push, to, Math.abs(to) > Math.abs(this.push) ? 30 : 9, dt); this.vx0 = p.vx; }
    if (st === 'slide') { this.wasSlide = .1; this.way = Math.sign(p.vx) || p.dir; } else this.wasSlide -= dt;
    let lo = 'idle', full = null, set = 'free', loRot = 0, way = 0, away = false;   // way: the legs face somewhere the gun doesn't
    this.squash = damp(this.squash, 0, 13, dt);
    if (st === 'down') full = this.dies(p, dt);
    else if (this.hangs(run, p, dt)) full = this.seat;
    else if (p.hurtT > 0 || st === 'recover') full = run.level.slab?.lying > run.time && (p.on || run.level.slab.under) ? 'down' : 'hurt';   // lying: knocked flat (shock.js)
    else if (run.out?.st === 'in' && has('back_hi')) away = true;   // through the door, his back to you
    else if (run.out?.pose && has('victory')) full = 'victory';   // only once he stands
    else if (this.vent(run, p, dt)) full = this.seat;
    else if (this.setT > 0) { this.setT -= dt; full = 'spin_0'; loRot = ball(.5 + .5 * (1 - this.setT / .3)); this.wasSlide = .1; this.way = p.dir; }   // set down on his head, and over onto his feet
    else if (st === 'roll') { full = 'spin_0'; loRot = ball(1 - this.rollT / ROLL); this.wasSlide = .08; this.way = Math.sign(p.vx) || p.dir; }
    else if (this.bounceT > .14) lo = 'bounce';   // off its back, and then he spins
    else if (this.ledge(run, p, p.st, dt)) full = this.vault.slung ? 'over' : st === 'cling' || this.vault.free && this.vault.ey - p.y > .55 ? 'mantle_0' : 'mantle_1';
    else if (p.spin > 0 && st === 'air') { full = 'spin_0'; loRot = ball(2 - p.spin / .21); }
    else if (st === 'dash') { lo = 'dash'; loRot = Math.asin(clamp(p.dy, -1, 1)) * .7; }
    else if (st === 'slide') { lo = this.slideT < .055 ? 'slide_in' : 'slide'; way = this.way; }
    else if (st === 'cling') { set = 'cling'; lo = p.vy > 1.6 ? CLIMB[cyc(8, p.stride / GRAB * 8)] : 'cling'; }   // going down he slides
    else if (st === 'rungs') { set = 'rungs'; lo = LADDER[Math.hypot(p.vx, p.vy) > 1 ? cyc(8, p.stride / RUNG * 8) : 0]; }
    else if (st === 'hang') { set = 'hang'; lo = 'hang'; }
    else if (st === 'dive') { lo = has('dive') ? 'dive' : 'fall'; way = p.dir; this.squash = Math.max(this.squash, .07); }
    else if (st === 'wallrun') { lo = 'wrun_' + cyc(4, p.stride / 2.6 * 4); way = p.side; }   // boots on the wall, gun free
    else if (st === 'leap') { way = this.dirOf(p); if (p.vy < -9.5) lo = 'run_0'; else { lo = 'leap'; loRot = clamp(p.vy * .013, -.16, .2); } }   // along its arc, and at the end he reaches for the ground
    else if (st === 'air' && this.bounceT > 0) lo = 'bounce';
    else if (st === 'air') {   // how fast he's rising or falling says which step of the jump, and none is left out
      const y = p.vy, to = y > 11 ? 0 : y > 5 ? 1 + Math.floor((11 - y) / 2) : y > -3 ? 4 : y > -9 ? 5 + Math.floor((-3 - y) / 2) : y > -14 ? 8 : y > -17 ? 9 : 10;
      this.airI = this.wasAir ? this.airI + clamp(to - this.airI, -dt * 60, dt * 60) : to; lo = has('air_0') ? AIR[Math.round(this.airI)] : y > 6 ? 'jump_up' : y > -5 ? 'jump_apex' : 'fall';
    }
    else if (p.low) lo = 'duck_' + (Math.abs(p.vx) > .6 ? cyc(4, p.stride / .38 * (Math.sign(p.vx) !== p.aimDir ? -1 : 1)) : 0);
    else if (p.crouch && !(this.wasSlide > .06)) lo = 'crouch';
    else if (skid) { lo = has('skid') ? 'skid' : 'land'; way = p.dir; }
    else if (stops && has('skid')) { lo = 'skid'; way = -p.dir; }
    else if (this.wasSlide > 0 && has('slide_out')) { lo = 'slide_out'; way = this.way; }
    else if (Math.abs(p.vx) > 1.2) lo = 'run_' + cyc(8, p.stride / (S.run_stride_m || 3.7) * 8 * (Math.sign(p.vx) !== p.aimDir ? -1 : 1));
    else if (this.landT > 0) lo = this.landT > this.deepT * .45 && this.deepT ? 'crouch' : 'land';   // from high up right down into his knees first
    if (away) { set = 'away'; lo = LADDER[cyc(8, p.stride / 1.9 * 8)]; }
    if (!has(lo)) lo = has('idle') ? 'idle' : 'run_2';
    if ((this.lo0 === 'land' || this.lo0 === 'skid' || this.lo0 === 'slide_out') && lo !== this.lo0 && st === 'ground' && !full && !p.low && !p.crouch) this.squash = Math.min(this.squash, this.lo0 === 'skid' ? -.1 : -.18);   // up out of the crouch through his legs, not in one frame
    if (this.lo0 === 'crouch' && lo === 'land') this.squash = Math.min(this.squash, -.22);
    if (this.landT <= 0) this.deepT = 0;
    this.lo0 = lo; this.wasAir = st === 'air';

    // Facing follows the gun, except on a wall or when his whole body is thrown.
    const flip = away ? 1 : st === 'cling' ? p.side : full?.startsWith('mantle') || full === 'over' ? this.vault.dir : full?.startsWith('warm') || full?.startsWith('held') ? this.way : st === 'dash' ? p.dir : full ? st === 'down' ? this.fellTo : (full === 'hurt' && Math.abs(p.vx) > 1 ? -Math.sign(p.vx) : p.dir) : p.aimDir;
    if (flip !== this.flipNow || away && !this.away) { this.flipNow = flip; if (!full && st === 'ground') this.turn = 1; } this.away = away;
    this.turn = damp(this.turn, 0, 24, dt);

    // Aim: the nearest painted pose, then turn it the last few degrees. Not on a
    // wall, where the hand would leave it; on a bar the whole body swings instead.
    let up = null, hiRot = 0, swing = 0;
    if (away) up = 'back_hi';
    else if (!full) {
      const deg = Math.atan2(Math.sin(p.aim), Math.cos(p.aim) * (set === 'cling' ? -flip : flip)) / RAD, L = AIM[set].some(u => has(u[0])) ? AIM[set] : AIM.free;
      let best = null, bd = 999; for (const u of L) { const d = Math.abs(u[1] - deg); if (d < bd && has(u[0])) { bd = d; best = u; } }
      // With nothing to shoot at he looks up: at what's above him, or just at how much of it there is.
      const calm = st === 'ground' && !p.crouch && Math.abs(p.vx) < .5 && !run.gun?.firing && Math.abs(deg) < 14, b = run.boss; this.calmT = calm ? this.calmT + dt : 0;
      const over = b && b.y > p.y + 4 && Math.abs(b.x - p.x) < 18, look = has('aim_look') && (this.calmT > .7 && over || this.calmT % 7.5 > 3.4 && this.calmT % 7.5 < 5.2);
      if (best) { up = look && best[0] === 'aim_fwd' ? 'aim_look' : best[0]; const ma = F[up].ma ?? best[1], off = deg - (set === 'cling' ? 180 - ma : ma), max = set === 'free' ? 26 : set === 'rungs' ? 10 : 0; hiRot = clamp(off, -max, max) * RAD; if (set === 'hang') swing = clamp(off, -22, 22) * RAD; }
    }
    const want = st === 'ground' ? (p.low ? -.2 : clamp(-p.vx * flip * .011 - this.push * flip * .17, -.26, .22)) : st === 'slide' ? this.way * flip * .2 : st === 'air' ? clamp(-p.vx * flip * .008, -.1, .08) : st === 'leap' ? -.16 * flip * this.dirOf(p) : st === 'wallrun' ? (flip === p.side ? .14 : -.14) : 0;
    this.lean = damp(this.lean, set === 'free' ? want : 0, 10, dt); this.swing = damp(this.swing, swing + (st === 'hang' ? -p.vx * flip * .035 : 0), 14, dt);
    const sq = set === 'free' ? this.squash : 0, rest = full?.startsWith('lower') || full?.startsWith('warm'), still = st === 'ground' && (!full || rest) && Math.abs(p.vx) < 1, br = still ? Math.sin(this.t * 2.4) : 0;
    const sy = 1 + sq + (rest ? br * .009 : 0), sx = (1 - sq * .7) * (1 - .5 * this.turn);   // painted whole he has no chest to lift, so all of him breathes, boots planted
    // Leaning tips the barrel off his aim, so while he's shooting he mostly
    // shifts his weight instead and the shots leave along the gun.
    this.hold = damp(this.hold, run.gun?.firing ? 1 : 0, 18, dt); const lean = this.lean * (1 - .85 * this.hold), shift = -this.lean * .45 * this.hold * flip;
    // Breath lifts the chest and tips the gun; a shot kicks it up and lets it fall.
    let bob = br * .017, a = hiRot + lean + br * .012 + (set === 'free' ? p.recoil * .05 : 0);
    // Climbing goes hand over hand: nearly still while he reaches, then a heave.
    const climbs = (st === 'cling' && p.vy > 1.6) || (st === 'rungs' && Math.abs(p.vy) > 1), cy = p.stride / (st === 'rungs' ? RUNG : GRAB) * Math.PI * 2;
    this.heave = damp(this.heave, climbs ? 1 : 0, 14, dt); const surge = -Math.sin(cy * 2) * .1 * this.heave * Math.sign(p.vy || 1), sway = st === 'rungs' ? Math.sin(cy) * this.heave : 0;

    // Where the anchor goes. On his feet, by the soles. On a wall, so the boots
    // rest on it. On a bar, so the fist closes round it.
    let ramp = 0, step = 0;
    if (!full && (st === 'ground' || st === 'slide')) { // the floor under each boot, not just under his middle: ramps, and where they meet the flat
      const under = d => { const g = run.T.ground(p.x + d, p.y + .5, .02), y = g ? g.y - p.y : 0; return y > -.45 ? y : 0; }, l = under(-.45), r = under(.45);
      ramp = clamp((r - l) / .9, -.7, .7); step = (l + r) / 2;
    }
    // The sim takes a knee-high ledge in one tick. He takes it in a few frames:
    // give back what the floor jumped, beyond its slope, and let it ease in.
    const foots = st === 'ground' || st === 'slide'; if (foots && !(p.z < 0) && (this.st0 === 'ground' || this.st0 === 'slide') && dt > 0) { const hop = p.y - this.was.y - this.ramp * (p.x - this.was.x); if (Math.abs(hop) > .08 && Math.abs(hop) < .7 && Math.abs(p.x - this.was.x) < .7) this.step -= hop; }
    this.st0 = st;
    this.ramp = foots ? damp(this.ramp, ramp, 26, dt) : 0; this.step = foots ? damp(this.step, step, 26, dt) : 0;
    // Everything above the belt has weight. The belt itself goes down with every footfall and up between them; what
    // sits on it is a mass on a spring and does the rest by itself: late at take-off, deep on landing, a nod at every step up.
    const free = set === 'free' && !full && !away, runs = free && lo.startsWith('run_'); this.runs = damp(this.runs, runs ? Math.min(1, Math.abs(p.vx) / 10) : 0, 16, dt);
    const tread = -Math.cos((p.stride / (S.run_stride_m || 3.7) * 8 * (Math.sign(p.vx) !== p.aimDir ? -1 : 1) - 2.5) * Math.PI / 2) * .023 * this.runs, belt = p.y + this.step + tread;
    if (dt > 0) {
      const v = Math.abs(belt - this.beltY) > 1.2 ? this.beltV : clamp((belt - this.beltY) / dt, -40, 40), dv = st === 'air' && this.flies ? 0 : v - this.beltV; this.beltV = v; this.flies = st === 'air'; this.dipV -= dv / (1 + Math.abs(dv) / 2.2);   // in the air all of him falls alike
      for (let i = 0, h = Math.min(dt, 1 / 30) / 2; i < 2; i++) { this.dipV += (-820 * this.dip - 27 * this.dipV) * h; this.dip = clamp(this.dip + this.dipV * h, -.085, .045); }
      this.chest = damp(this.chest, st === 'air' ? clamp(p.vy * .005, -.05, .085) : 0, 13, dt);
    }
    this.beltY = belt; const dip = free ? this.dip : 0; if (free) { a += (this.chest + (p.on ? dip * .75 : 0)) * (1 - .8 * this.hold); bob += dip; }
    this.seen = full || lo;
    const step2 = p.stride / 1.9 * Math.PI * 2, legs = away ? (177 + 7 * Math.abs(Math.sin(step2))) / F[lo].foot : sy + (runs ? tread / (F[lo].foot * K) : 0);   // on a ladder the legs hang long; here every step ends on the same floor
    if (away) a = Math.sin(step2) * .035;
    const C = this.C && !full && !away ? this.climbs(run, p, st === 'hang' && p.st !== 'hang' ? '' : st, flip, dt) : null; if (C) { up = null; set = 'climb'; }
    const round = full === 'spin_0', f = this.lo.show(full || lo, way || flip, loRot, round ? 1 : sx, round ? 1 : legs, this.ramp), u = up ? this.hi.show(up, flip, a, 1 - .5 * this.turn, 1 + sq * .4) : null; if (away) this.rifle.show('back_gun', 1, a, 1 - .5 * this.turn); else this.rifle.mesh.visible = false; if (!u) this.hi.mesh.visible = false;
    const stands = f?.foot && (!full || p.on) && !full?.startsWith('mantle'), foot = (f?.foot || 160) * K;
    let ox = 0, oy = stands ? foot * legs + this.step : full ? .86 : .92, gx = 0, gy = 0, roll = 0;
    if (!full) {
      if (st === 'air' || st === 'dash' || st === 'leap' || st === 'dive') oy = .95; if (st === 'wallrun') { ox = -p.side * ((f?.wall || 155) * K - p.hw); oy = .95; } if (st === 'dash' && p.on) oy = foot;
      if (st === 'cling') { ox = -flip * ((f?.wall || 85) * K - p.hw + .05); oy = .92; }
      if (st === 'rungs') { oy = .95; ox = sway * .05; roll = -sway * .05; }
      if (st === 'cling' || st === 'rungs' || st === 'air') oy += surge;   // in the air it fades out, so topping a wall doesn't jolt him
      if (C) { ox = 0; oy = C.top; gy = -oy; roll = C.roll; } else if (st === 'hang') { const V = p.st === 'air' ? this.vault : null; if (V) ox = V.ex + V.dir * .06 - p.x; oy = V ? V.ey - p.y : 1.95; gx = -(u?.hx || 0) * K * flip; gy = -(u?.hy || 231) * K; roll = this.swing * flip; }
    }
    if (full?.startsWith('warm')) { ox = Math.sin(this.t * 71) * (.013 * Math.exp(-this.satT / 5) + .028 * (run.chill?.k || 0)); if (full === 'warm_1' && this.rubs) oy += Math.sin(this.t * 25) * .0045; }   // shivering, less and less; and the rubbing
    // Over the top his hands are on the edge and stay there: the pictures hang on it, and how high he is says which.
    let over = null; if (full === 'over') {
      const V = this.vault, d = p.y - V.ey; let u = .68; if (p.st === 'cling' || d < -.55) u *= clamp((d + HANGS) / (HANGS - .55), 0, 1); else { V.up += dt; u += .32 * Math.min(1, V.up / .11); }
      over = 'over_' + Math.min(11, Math.floor(u * 12)); ox = V.ex + Math.max(0, (p.x - V.ex) * V.dir - .3) * V.dir * .8 - p.x; oy = -d;
    }
    if (full?.startsWith('mantle')) { const V = this.vault; ox = V.ex + Math.max(0, (p.x - V.ex) * V.dir) * V.dir * .7 - p.x; oy = V.ey - p.y + (full === 'mantle_0' ? (p.y - V.ey + .9) * .4 : Math.min(0, p.y - V.ey + .1) * .5); }   // hand and boot stay by the edge while he heaves himself past it
    if (full === 'spin_0' && st !== 'air') oy = .56;
    if (full?.startsWith('die')) { oy = p.on ? .62 : .86; roll = flip * (full === 'die_0' ? -.15 + 2.2 * (p.stT - .03) : p.on ? .1 : Math.min(.3, -.2 + 1.6 * (p.stT - .2))); }   // tipping over backward
    if (st === 'down' && p.on) { // he lies the way the ground does, from his shoulders to his heels
      const under = d => { const g = run.T.ground(p.x + d, p.y + .9, .02), y = g ? g.y - p.y : 0; return Math.abs(y) < .8 ? y : 0; }, l = under(-.7), r = under(.7); roll += Math.atan2(r - l, 1.4); oy += (l + r) / 2;
    }
    if (full?.startsWith('held')) { ox = p.caught.x - p.x; oy = p.caught.y - p.y; roll = this.sway * flip; }
    if (this.flungT > 0) { this.flungT -= dt; if (full === 'hurt') roll = -(Math.sign(p.vx) || 1) * Math.PI * Math.max(0, this.flungT / .16); }   // thrown head over heels
    // One pose may hold his belt half a metre from the next. On the ground that's the
    // knees' work; in the air he glides from one to the other over a few frames.
    const flies = !full && (st === 'air' || st === 'leap' || st === 'dive' || st === 'cling' || st === 'wallrun' || st === 'dash');
    if (flies && this.was1 && st !== this.stP && dt > 0) { this.slipX += this.oxP - ox; this.slipY += this.oyP - oy; }
    this.was1 = !full && st !== 'rungs' && st !== 'hang'; this.stP = st; this.oxP = ox; this.oyP = oy; const ease = flies ? 15 : 45;
    this.slipX = damp(this.slipX, 0, ease, dt); this.slipY = damp(this.slipY, 0, ease, dt); if (!full) { ox += C ? clamp(this.slipX, -.08, .08) : this.slipX; oy += this.slipY; }
    // A shake, like a dog's, to be rid of the snow.
    const wag = this.weather(run, p, st, dt); roll += wag;
    const x = p.x + ox, y = p.y + oy, w = run.path.at(x, y, full?.startsWith('held') ? .4 : p.z || 0, tmp);
    this.g.position.copy(w); this.g.rotation.set(0, cam.head, roll); this.at0 = { x, y };
    const rec = p.recoil * .09, [rx, ry] = [-Math.cos(p.aim) * rec, -Math.sin(p.aim) * rec];
    this.lo.mesh.position.set(gx, gy, 0); this.hi.mesh.position.set(gx + rx + shift, gy + ry + bob, .035);
    this.rifle.mesh.position.copy(this.hi.mesh.position); this.rifle.mesh.position.z = .04;
    if (this.C) { this.whole.mesh.visible = this.arm.mesh.visible = false; if (over) { this.whole.show(over, this.vault.dir); this.whole.mesh.position.set(0, 0, 0); } if (C) {
      const { q, armed, side, turn, face, z } = C; this.lo.mesh.visible = false; this.whole.show(q, face); this.whole.mesh.position.set(0, gy + C.dy, z);
      if (armed) { this.arm.show('arm', side, turn - roll * side); this.arm.mesh.position.set(C.sx * face + rx, gy + C.sy + C.dy + ry, z + .035); }
    } }
    for (const s of this.C ? [...this.skins, this.rifle] : [this.lo, this.hi, this.rifle]) { s.edge.visible = s.mesh.visible; s.edge.position.set(s.mesh.position.x, s.mesh.position.y, C ? C.z - .03 : -.03); }
    this.clear(dt);

    { const low = p.on && stands ? y - foot * legs + .035 - Math.abs(this.ramp) * .5 : -1e9; for (const q of this.skins) q.soles.value = low; }
    // On his way out nothing shows him through a wall any more: behind it he's gone.
    const out = run.out, dim = p.dim || 0, leaving = !!out?.how && out.how !== 'script' || (p.z || 0) < -.05; for (const s of this.skins) s.ghost.visible = s.thru.visible = !leaving;
    if (full?.startsWith('held')) this.lo.ghost.visible = this.lo.thru.visible = false;   // the fist goes over the boot
    const lost = !!out?.gone && out.how !== 'leap';   // off the plank he flies on until the picture has lost him
    if (lost || this.hid) { this.hid = lost; this.g.visible = !this.hid; for (const m of this.ribbons) m.visible = !this.hid; }
    if (!!p.bare !== !!this.bare) { this.bare = !!p.bare; for (const m of this.ribbons) m.visible = !this.bare; }   // somebody has his scarf (sim/foes/ywing.js)
    if (this.S.place) { this.shade.material.uniforms.k.value = .34 + .4 * SMALL.value; const T = this.touch, P = run.path; T.begin(); if (!leaving && !this.hid) { if (p.on && (st === 'ground' || st === 'slide')) for (const d of [-.32, .34]) T.at(P, cam.head, p.x + d * flip, p.y + .015, .05, .75, .5, .6, 0); else if (st === 'cling') for (const [h, k] of [[1.7, .45], [.35, .55]]) T.at(P, cam.head, p.x + p.side * (p.hw + .01), p.y + h, .1, .7, .8, k, p.side); } }
    this.shade.visible = !(p.z < -.05); this.ribbons[1].material.emissiveIntensity = GLOWS * (1 - dim); this.ribbons[1].material.color.setRGB(1, .056, .008).multiplyScalar(1 - dim);
    this.shade.position.set(gx + flip * .25, gy + (full?.startsWith('held') ? -.9 : .2), (C ? Math.min(0, C.z) : 0) - .35);   // on a ladder he hangs further back, and it has to stay behind him

    // From a point on the upper body (metres, facing right) to hull space.
    const spot = (px, py, r = a) => { let [qx, qy] = spinV(px, py, r); [qx, qy] = spinV(qx * flip + gx, qy + gy, roll); return { x: x + qx, y: y + qy }; };
    if (over) { this.tip.x = p.x + Math.cos(p.aim) * 1.6; this.tip.y = p.y + 1.25 + Math.sin(p.aim) * 1.6; } else if (C) { const c = Math.cos(C.turn), i = Math.sin(C.turn), m = this.C.frames.arm, k = 1 / this.C.ppu, [sx, sy] = spinV(C.sx * C.face, C.sy + C.dy - C.top, roll); this.tip.x = x + sx + C.side * (m.mx * c - m.my * i) * k; this.tip.y = y + sy + (m.mx * i + m.my * c) * k; } else if (u) { this.tip = spot(u.mx * K, u.my * K); this.tip.x += shift; this.tip.y += bob; } else if (full === 'held_2') this.tip = spot(.33, -1.04, 0);
    this.p = p; this.was = { x: p.x, y: p.y };
    this.flames(run, p, spot, u || C?.armed || full === 'held_2', full, dt);

    // Untouchable: he shimmers. He never blinks out; losing sight of him is worse
    // than being hit. A dash is too short to need saying.
    const safe = p.grace > .24 && st !== 'dash' && st !== 'recover' && run.over === null && p.hurtT <= 0, sh = safe ? .5 + .5 * Math.sin(this.t * 34) : 0;
    const fl = st === 'down' ? (p.stT < .03 ? .85 : 0) : p.hurtT > .16 ? .85 : 0, mu = run.mutate > 0 ? .1 + .1 * Math.sin(this.t * 18) : 0;
    for (const s of this.skins) { dim > .01 ? s.tint(.004, .01, .013, dim) : fl ? s.tint(3, 1.4, .9, fl) : safe ? s.tint(.3, .85, 1, .02 + .1 * sh) : mu ? s.tint(2.4, .5, 2, mu) : s.tint(0, 0, 0, 0); s.edgeMat.color.set(safe ? '#ffffff' : EDGE); s.edgeMat.opacity = 1 - dim; }
    if (away) { this.rifle.tint(.004, .01, .013, dim); this.rifle.edgeMat.opacity = 1 - dim; }

    // After-images, and the scarf that says which way you went.
    const D = this.draw;
    if (st === 'leap' || st === 'wallrun') for (const q of [-.05, .45]) { const X = p.x + (st === 'leap' ? 0 : -p.side * .75), Y = p.y + .75 + q; D.streak(X - p.vx * .09, Y - p.vy * .09, X, Y, .004, .045, WIND, .45, -.12); }
    if (st === 'dive') for (const q of [-.34, 0, .3]) D.streak(p.x + q - p.vx * .07, p.y + 1.7 - p.vy * .07, p.x + q, p.y + (q ? .9 : 1.9), .005, .05, WIND, .5, -.12);   // the air it tears
    this.scuff(p, st === 'slide' ? .8 : skid ? -1.15 : 0, way, dt);
    this.bounceT -= dt;
    if (st === 'dash' || p.spin > .1) this.trail.push({ x: p.x, y: p.y + .95, t: 0 });
    this.trail = this.trail.filter(q => { q.t += dt; if (q.t > .22) return false; D.sprite(GLOW, q.x, q.y, .95, [.25, .9, 1.2], .5 * (1 - q.t / .22), -.1); return true; });
    const T = { aim_up: 8, aim_upsteep: 7, aim_upfwd: 6, aim_uplow: 3, aim_dnlow: -7, aim_dnfwd: -14, aim_dnsteep: -21, aim_dn: -28 }[up] || 0;
    const N = over ? [this.C.frames[over].nx, this.C.frames[over].ny] : full && (NECK[full] || NECK[full.slice(0, 4)]), lad = set === 'rungs' || C?.lad;
    this.scarf(p, away ? spot(.02, .6) : N ? spot(N[0], N[1], 0) : full ? { x, y } : C ? spot(C.neck[0] * C.face * flip, C.neck[1], 0) : set === 'cling' ? spot(.13, .55) : set === 'rungs' ? spot(-.05, .66) : spot(-.12, .62, a + T * RAD), dt, away || lad ? 0 : C ? C.chest : flip, lad ? C ? DEEP + .14 : .2 : away ? .2 : 0, lad || st === 'cling');
  }
  climbs(run, p, st, flip, dt) {
    const lad = st === 'rungs', bar = st === 'hang'; if (st !== 'cling' && !lad && !bar) { this.still = null; this.outT = this.pend = this.pendV = this.goT = this.restT = this.gunUp = 0; this.slung = false; this.barX = null; this.vx1 = p.vx; return null; }
    if (!bar) this.barX = null; else if (this.barX === null) { this.barX = this.gripX = p.x; this.grip = .5; }   // the first hold is where he caught it
    const goes = lad ? Math.hypot(p.vx, p.vy) > 1 : bar ? Math.abs(p.vx) > 1 : p.vy > 1.6, shoots = run.gun?.firing; this.outT = shoots ? OUT : Math.max(0, this.outT - dt); if (lad) this.along += Math.abs(p.vx) * dt;
    // The gun: over his shoulder once he's been climbing a while, back in his hand when he rests. A shot has it there at once.
    this.goT = goes ? this.goT + dt : 0; this.restT = goes ? 0 : this.restT + dt; if (this.outT > 0) this.slung = false; else if (this.goT > .3) this.slung = true; else if (this.restT > .4) this.slung = false;
    this.gunUp = shoots ? 0 : clamp(this.gunUp + (this.slung ? dt : -dt) / .11, 0, 1);
    const armed = this.gunUp < 1, F = this.C.frames, face = bar && !armed && goes ? Math.sign(p.vx) : bar && !armed ? this.face0 || flip : flip; this.face0 = face;
    // Where he is on the wall says which picture, up or down, so a hold stays where it is. Stopped, he hangs from an outstretched arm.
    let i = Math.round((lad ? p.y + .12 - (p.rung?.y0 || 0) - .2 + this.along : bar ? (p.x - this.barX) * face : p.y) / (bar && armed ? HOPS : REACHES) * 8) + (bar ? 1 : 0); i = (i % 8 + 8) % 8; let dy = 0;
    // Fast along a bar he doesn't get by hand over hand: a hold of 1.1 m, then he lets go and flies to the next, the further the faster. grip counts the holds, halfway to the next he's in the air.
    if (bar) { const dx = (p.x - this.gripX) * face; this.gripX = p.x; if (armed) this.grip = .5; else if (goes && Math.abs(dx) < 1) {
      const far = clamp((Math.abs(p.vx) - 3) * .25, .05, 1), f0 = this.grip - Math.floor(this.grip); this.grip += Math.max(0, dx) * .5 / (f0 < .5 ? 1.1 : far); const n = Math.floor(this.grip), f = this.grip - n;
      i = (6 + 4 * (n % 2) + (f < .5 ? Math.round(f * 8) : 4)) % 8; if (f >= .5) dy = -Math.sin((f - .5) * 2 * Math.PI) * .18 * far; } }
    // By one hand up to an edge: that hand takes the edge and keeps it.
    if (armed && goes && !lad && !bar && p.holdO) { const top = p.holdO.y1 + p.holdO.py, e = top - p.y; if (e < HANGS && !run.T.solid(p.x + p.side * (p.hw + .1), top + .4)) { i = 1; while (i < 5 && e + .05 < (FIST[i - 1] + FIST[i]) / 2) i++; dy = e + .05 - FIST[i - 1]; if (shoots) dy = clamp(dy, -.08, .08); } }
    if (goes) this.still = null; else { if (this.still === null) this.still = lad && i % 2 === 0 ? 2 : 1; i = this.still; }   // two pictures on is one rung on
    const k = (i + 7) % 8, q = (lad ? armed ? 'lgun_' : 'ladder_' : bar ? armed ? 'bgun_' : 'bar_' : armed ? 'wgun_' : 'wall_') + k, h = F[(lad ? 'lgun_' : bar ? 'bgun_' : 'wgun_') + k], c = Math.cos(p.aim);
    if (lad || bar) this.gunSide = flip; else { const away = -p.side; if (this.wasWall !== p.side || c * p.side < .05) this.gunSide = away; else if (c * p.side > .3) this.gunSide = p.side; this.wasWall = p.side; }
    // Under a bar he's a pendulum on his fist: he lags when he starts and swings on when he stops.
    let roll = 0; if (bar && dt > 0) { const s = Math.min(dt, 1 / 30); this.pendV += (-24 * this.pend - 3 * this.pendV) * s - (p.vx - this.vx1) * .2; this.pend = clamp(this.pend + this.pendV * s, -.42, .42); this.vx1 = p.vx; } if (bar) roll = this.pend;
    const H = this.hold1 ||= {}; H.q = q; H.lad = lad; H.armed = armed; H.side = this.gunSide; { const a = Math.atan2(Math.sin(p.aim), c * this.gunSide), g = this.gunUp; H.turn = a + (1.85 - a) * g * g * (3 - 2 * g); } H.dy = dy; H.sx = h.sx; H.sy = h.sy; H.face = face; H.roll = roll;
    H.top = bar ? 1.95 : BELT; H.z = lad ? DEEP : bar ? .13 : 0; H.neck = lad ? NECK.lad : bar ? NECK.bar : armed ? NECK.wgun : NECK.wall; H.chest = bar ? face : armed ? flip : -flip; return H;   // z: his fist closes in front of the bar
  }
  // Over the top. The last metre of a climb he has both hands on the edge and pulls;
  // then the sim throws him over, and as he passes, his boot is on it. Not while he's
  // shooting: then the gun matters more. A low lip at speed he just runs over.
  ledge(run, p, st, dt) {
    if (st === 'cling') {
      const q = p.holdO, top = q ? q.y1 + q.py : 0, V = this.edge0 ||= { x: 0, y: 0, ex: 0, ey: 0, dir: 1, t: 0, g: 0 };
      if (!q || p.vy < 1.6 || top - p.y > (this.C && this.gunUp >= 1 ? HANGS : 1.3) || run.gun?.firing || run.T.solid(p.x + p.side * (p.hw + .1), top + .4)) { this.vault = null; return false; }
      V.dir = p.side; V.ex = p.x + p.side * p.hw; V.ey = top; V.t = V.g = V.up = 0; V.on = true; V.free = false; V.slung = !!this.C && this.gunUp >= 1; this.vault = V; return !this.C || V.slung;   // gun in hand: one hand is enough, see climbs()
    }
    const V = this.vault; if (!V) return false; V.t += dt; if (st === 'ground') V.g += dt;
    if (V.free && st === 'air' && V.t < .3 && V.ey - p.y > 1.2) return false;   // still hanging from it, see catches()
    if (!V.on || st !== 'air' && st !== 'ground' || V.g > .05 || V.t > (V.free ? .32 : .2) || p.y > V.ey + .5 || p.spin > 0 || run.gun?.firing) { this.vault = null; if (st === 'ground' && V.on) { this.wasSlide = .05; this.way = V.dir; } return false; }
    return true;
  }
  // A free edge, caught by hand: one fist on it while it's still over his head, then
  // both and a heave. Where the edge is, the floor says; how high, the event.
  catches(run, p) {
    const H = this.vault; if (H?.free) { H.ex = (H.dir > 0 ? H.o.x0 : H.o.x1) + (H.o.px || 0); H.ey = H.y + (H.o.py || 0); }   // the floor may be on its way somewhere
    if (this.grab === null) return; const y = this.grab, d = Math.sign(p.vx) || p.dir, o = run.T.ground(p.x + d * .6, y + .1, 0)?.o; this.grab = null; if (!o) return;
    const V = this.edge0 ||= { x: 0, y: 0, ex: 0, ey: 0, dir: 1, t: 0, g: 0 }; V.dir = d; V.ex = (d > 0 ? o.x0 : o.x1) + (o.px || 0); V.ey = y; V.o = o; V.y = y - (o.py || 0); V.t = V.g = V.up = 0; V.slung = false; V.on = V.free = true; this.vault = V;
  }
  // The last hit. White for as long as the world holds its breath, then everything goes
  // out of him: thrown back, limp, over onto his shoulders, and still.
  dies(p, dt) {
    if (p.stT < .02) { this.fellT = 0; this.fellTo = Math.abs(p.vx) > 1 ? -Math.sign(p.vx) : p.dir; }
    if (!p.on) return p.stT < .03 ? 'hurt' : p.stT < .2 ? 'die_0' : 'die_1';
    return (this.fellT += dt) < .05 ? 'die_1' : 'down';
  }
  // Something has just died or blown up next to him. Normally glare and smoke may wash
  // over him a little; for this half second he stands clear of it, white rim and all.
  clear(dt) {
    this.clearT = Math.max(0, this.clearT - dt); const k = Math.min(1, this.clearT / .15);
    for (const s of this.skins) { s.over.material.opacity = OVER + (1 - OVER) * k; s.rim.visible = k > .1 && s.edge.visible; if (s.rim.visible) s.rim.position.copy(s.edge.position); }
  }
  // Caught by the boot. p.caught is the spot where the fist is, for as long as it holds
  // him: he swings from it head down, gets a look at who has him, and kicks. If he
  // shoots he does it upside down.
  hangs(run, p, dt) {
    if (!p.caught) { if (this.heldT > 0 && p.hurtT > 0) this.flungT = .16; this.heldT = 0; return false; }
    const T = this.heldT += dt, f = p.caught.f, x = f ? f.b?.x ?? f.x : p.x; const fall = Math.min(1, T / .16);
    this.way = Math.sign(x - p.caught.x) || this.way; const c = T % .85, kick = c > .3 && c < .44;
    this.sway = (fall < 1 ? -Math.PI * (1 - fall * fall) : .34 * Math.exp(-6 * (T - .16)) * Math.sin(16 * (T - .16))) + (kick ? .1 * Math.sin((c - .3) / .14 * Math.PI) : 0);
    this.seat = run.gun?.firing ? 'held_2' : kick ? 'held_1' : 'held_0'; return true;
  }
  // The one warm place. p.warm is where it is (its x), for as long as he sits there.
  // He holds his hands to it, rubs them, and now and then looks up at whoever sits
  // across from him; if that one is looking just then, they see each other.
  vent(run, p, dt) {
    if (Number.isFinite(p.warm) && p.on && p.hurtT <= 0) {
      this.satT += dt; this.way = Math.sign(p.warm - p.x) || p.dir; const T = this.satT, c = T % 9.5;
      let met = false, goes = false; for (const f of run.foes) if (f.mode === 'truce' && !f.dead) { met = T > 1.2 && Math.sin(f.t * .9) > .8; goes = f.st !== 'share'; }   // when that one gets up to go, he watches till it's gone
      // Too far off to reach the warmth he keeps his hands together: held out to nothing, they'd say stop.
      const rubs = !goes && c > 3.6 && c < 5.6, far = Math.abs(p.warm - p.x) > 3.8; this.rubs = rubs;
      // When the shiver comes he wraps his arms round himself, and it's a moment before he trusts the warmth again.
      // First he looks across: did it get you too?
      const q = run.chill; if (q && (q.k > .12 || q.tell > .7)) { this.hugT = .45; this.lookT = 1.7; } else if (this.hugT > 0) this.hugT -= dt; else this.lookT -= dt;
      this.seat = T < .17 ? 'warm_in' : this.hugT > 0 && !goes ? 'warm_3' : this.lookT > 0 ? 'warm_2' : rubs ? 'warm_1' : goes || met || c > 1.7 && c < 3 ? 'warm_2' : far ? 'warm_1' : 'warm_0'; this.riseT = .05; return true;
    }
    if (this.satT > 0) { // up again: never while he shoots, and never longer than a few frames
      this.riseT -= dt; if (this.riseT > 0 && p.on && !run.gun?.firing && p.hurtT <= 0) { this.seat = 'warm_in'; return true; }
      this.satT = this.hugT = this.lookT = 0; this.wasSlide = .06;
    }
    return false;
  }
  // What the weather leaves on him. Snow settles while he's out in it and comes off
  // when he shakes; a flood soaks him and he drips until he's dry.
  weather(run, p, st, dt) {
    const cold = run.level.id === 'chills', deep = run.tide && p.y - run.tide.y < 1.7 && run.level.id !== 'sepsis';
    const hot = !!p.on?.warm; if (hot && this.snow > .05) this.steam(p, dt);
    this.wet = deep ? 1 : Math.max(0, this.wet - dt / (hot ? 4 : 22)); this.snow = cold && !hot ? Math.min(1, this.snow + dt * (Math.abs(p.vx) + Math.abs(p.vy) < 1 ? .11 : .045)) : Math.max(0, this.snow - dt * (hot ? 2.5 : .4)); if (this.satT > .5) this.snow = Math.max(0, this.snow - dt * .35);
    if (this.snow > .75 && this.calmT > 1.1 && this.shakeT <= 0) this.shakeT = .5;
    let wag = 0; if (this.shakeT > 0) { this.shakeT -= dt; this.snow = Math.max(0, this.snow - dt * 2.4); if (st === 'ground' && this.calmT > 1) wag = Math.sin(this.t * 58) * .045; if (this.snow > .05) for (let i = 0; i < 2; i++) this.fleck(p.x + (Math.random() - .5) * .8, p.y + .7 + Math.random() * 1.1, (Math.random() - .5) * 7 + p.vx * .3, 1.5 + Math.random() * 3, SNOW, .5); }
    if (this.wet > .15 && Math.random() < this.wet * dt * 16) this.fleck(p.x + (Math.random() - .5) * .6, p.y + .5 + Math.random() * .8, p.vx * .2, 0, DROP, .45);
    for (const s of this.skins) s.coat.value.set(this.snow * .95, this.wet);
    for (const q of this.flecks) { if (q.t >= q.life) continue; q.t += dt; if (q.c !== STEAM) q.vy -= 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt; const u = 1 - q.t / q.life; if (q.c === STEAM) this.draw.sprite(SMOKE, q.x, q.y, .16 + .34 * (1 - u), STEAM, .34 * u * Math.min(1, q.t * 12), .2, q.x * 3, (q.x * 7.3) % 1); else if (q.c === DROP) this.draw.streak(q.x, q.y + .12, q.x, q.y, .004, .018, DROP, .7 * u, .15); else this.draw.sprite(DOT, q.x, q.y, .035 + .03 * u, SNOW, .8 * u, .2); }
    return wag;
  }
  // Warm floor: the snow is off him before he's taken a breath. It runs down him and goes up as steam.
  steam(p, dt) {
    this.wet = Math.max(this.wet, Math.min(.6, this.snow)); if ((this.steamT -= dt) > 0) return; this.steamT = .03;
    this.fleck(p.x + (Math.random() - .5) * .7, p.y + .5 + Math.random() * 1.2, (Math.random() - .5) * .8, 1.4 + Math.random(), STEAM, .75);
  }
  fleck(x, y, vx, vy, c, life) { const q = this.flecks[this.fl = (this.fl + 1) % this.flecks.length]; q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.c = c; q.t = 0; q.life = life; }
  dirOf(p) { return Math.sign(p.vx) || p.dir; }
  // Dust off a heel that's dragging, and a few sparks where it bites. A fixed handful.
  scuff(p, at, way, dt) {
    const S = this.dust ||= Array.from({ length: 14 }, () => ({ t: 9, x: 0, y: 0, vx: 0, vy: 0, s: 0, k: 0 })), D = this.draw;
    if (at && Math.abs(p.vx) > 2 && (this.dustT = (this.dustT || 0) - dt) <= 0) { this.dustT = .022; let q = S[0]; for (const o of S) if (o.t > q.t) q = o; q.t = 0; q.x = p.x + way * at; q.y = p.y + .08; q.vx = p.vx * .25; q.vy = .8 + Math.random() * 1.2; q.s = .22 + Math.random() * .16; q.k = Math.random(); }
    for (const q of S) { if (q.t > .42) continue; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 1 - 5 * dt; const u = Math.min(1, q.t / .42); D.sprite(SMOKE, q.x, q.y, q.s * (1 + 1.8 * u), DUST, .42 * (1 - u), .12, 0, q.k); if (u < .3 && q.k > .55) D.streak(q.x - Math.sign(q.vx) * .1, q.y, q.x - Math.sign(q.vx) * (.35 + q.k * .4), q.y + .12 + q.k * .2, .03, .008, SPARK, 1 - u * 3, .2); }
  }
  // Painted light: the star on the barrel, and the boot jets that push a double
  // jump or a dash.
  flames(run, p, spot, u, full, dt) {
    const q = this.shot, s = this.star; s.mesh.visible = false; if (q && !u && (q.t += dt) > .05) this.shot = null;   // fired rolled up: no flash left over for when he's out of it
    if (q && u) { q.t += dt; const i = Math.floor(q.t / .018); if (i > 2) this.shot = null; else { const g = this.local(this.tip); s.show('muzzle_' + i, Math.cos(q.a) < 0 ? -1 : 1, Math.atan2(Math.sin(q.a), Math.abs(Math.cos(q.a))), q.size, q.size); s.mesh.position.set(g[0], g[1], .3); q.hue ? s.tint(...q.hue, 1) : s.tint(0, 0, 0, 0); } }
    const spin = full?.startsWith('spin'), dash = p.st === 'dash';
    this.jets.forEach((j, i) => {
      j.mesh.visible = false; if (this.jetT <= 0 || !(spin || dash)) return;
      const k = clamp(this.jetT / .2, 0, 1), n = 'jetflame_' + ((Math.floor(this.t * 40) + i) % 3), at = dash ? { x: p.x - p.dx * (1 + i * .1) + p.dy * (i - .5) * .3, y: p.y + .5 - p.dy * .5 - p.dx * (i - .5) * .3 } : { x: p.x + (i - .5) * .5, y: p.y + .42 };
      const g = this.local(at); j.show(n, 1, dash ? Math.atan2(p.dy, p.dx) - Math.PI / 2 : (i - .5) * .35, 1.1 + k * .5, (dash ? 2.6 : 2) * (.35 + .65 * k)); j.mesh.position.set(g[0], g[1], dash ? -.02 : .06); j.tint(0, 0, 0, 0);
    });
  }
  // Hull space to the group's own space (he is flat to the camera, so this is plain).
  local(q) { return spinV(q.x - this.at0.x, q.y - this.at0.y, -this.g.rotation.z); }

  // The scarf: a chain of links, drawn three times as fine, in soft folds that take the light.
  cloth(scene) {
    const n = this.links = 10, R = this.rows = (n - 1) * 3 + 1, mk = (color, w, d, em) => {
      const g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.Float32BufferAttribute(R * 6, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(R * 6).map((_, i) => i % 3 === 2 ? 1 : 0), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(R * 6).fill(1), 3));
      for (let i = 0; i < R - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
      const m = new THREE.Mesh(g, hook(new THREE.MeshStandardMaterial({ color, roughness: .8, metalness: 0, emissive: color, emissiveIntensity: em, vertexColors: true, side: THREE.DoubleSide }), folds)); m.frustumCulled = false; m.renderOrder = 1.6; m.w = w; m.d = d; scene.add(m); return m;
    };
    this.ribbons = [mk('#120a08', .022, -.075, 0), mk('#ff4316', 0, -.06, GLOWS)];
  }
  // at: his collar. face: which way his chest points, 0 if we see his back; the cloth stays behind it.
  // front: how far in front of the picture it hangs. close: on a wall or a ladder it lies on him and doesn't fly up.
  scarf(p, at, dt, face, front, close) {
    const T = this.tail, n = this.links, L = .125, v = -face, h = Math.min(dt, 1 / 30);
    if (!T.length || Math.hypot(T[0].x - at.x, T[0].y - at.y) > 6) { T.length = 0; for (let i = 0; i < n; i++) { const x = at.x + v * i * L * .6, y = at.y - i * L * .6; T.push({ x, y, ox: x, oy: y }); } this.nkX = at.x - p.x; this.nkY = at.y - p.y; }
    // Another pose, or turned round: his collar is somewhere else at once. That isn't a movement, so the cloth comes along.
    const jx = at.x - p.x - this.nkX, jy = at.y - p.y - this.nkY; this.nkX += jx; this.nkY += jy;
    if (Math.hypot(jx, jy) > .05) for (let i = 1; i < n; i++) { const q = T[i]; q.x += jx; q.y += jy; q.ox += jx; q.oy += jy; }
    // Climbing, it lies on his back and comes along with him, up or down.
    if (close) { const mx = (at.x - T[0].x) * .8, my = (at.y - T[0].y) * .8; for (let i = 1; i < n; i++) { const q = T[i]; q.x += mx; q.y += my; q.ox += mx; q.oy += my; } }
    T[0].x = at.x; T[0].y = at.y; const stood = p.st === 'ground' && !close && !(this.deepT && this.landT > 0);   // out of a deep fall it may stand for a moment
    // It keeps its own momentum, but the air brakes it, the more the faster it goes, or it would overtake him: it trails a run, streams up in a fall, never quite still, and drops behind his shoulder when he stops.
    if (h > 0) for (let i = 1; i < n; i++) {
      const q = T[i], keep = Math.exp(-9 * h - 2.2 * Math.hypot(q.x - q.ox, q.y - q.oy)), vx = (q.x - q.ox) * keep, vy = (q.y - q.oy) * keep, g = Math.sin(this.t * 7 - i * .8), loose = Math.min(1, Math.abs(p.vy) / 18) * (close ? 0 : 1), high = stood ? clamp((q.y - at.y) * 3, 0, 1) : 0;   // high: he's landed and it's still up there, so down it comes, behind him
      q.ox = q.x; q.oy = q.y; q.x += clamp(vx, -.5, .5) + (v * (14 + 16 * loose + 330 * high) + g * 9 + Math.sin(this.t * 19 - i * 1.3) * 70 * loose) * h * h; q.y += clamp(vy, -.5, .5) + (-34 - 110 * high + g * 11) * h * h;
    }
    const soft = Math.min(1, 14 * h);
    for (let k = 0; k < 4; k++) for (let i = 1; i < n; i++) {
      const q = T[i], r = T[i - 1], dx = q.x - r.x, dy = q.y - r.y, d = Math.hypot(dx, dy) || 1; if (d > L) { q.x = r.x + dx / d * L; q.y = r.y + dy / d * L; }
      const over = (q.x - at.x) * face + .012 * i; if (face && over > 0) { q.x -= face * over * soft; q.ox -= face * over * soft; }
      const up = q.y - at.y - .03; if (close && up > 0) { q.y -= up * soft; q.oy -= up * soft; }
    }
    const G = this.g.position, cH = Math.cos(this.g.rotation.y), sH = Math.sin(this.g.rotation.y), fast = clamp(Math.hypot(p.vx, p.vy) / 10, .25, 1.3), R = this.rows;
    for (const m of this.ribbons) {
      const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, C = m.geometry.attributes.color, z = m.d + front;
      for (let j = 0; j < R; j++) {
        // A smooth curve through the links, and which way it runs there. In his own plane, not the wall's, so it stays behind him through a turn.
        const i = Math.min(n - 2, (j / 3) | 0), f = j / 3 - i, a = T[Math.max(0, i - 1)], b = T[i], c = T[i + 1], e = T[Math.min(n - 1, i + 2)], u = j / (R - 1), s = u * (n - 1);
        const w0 = -.5 * f + f * f - .5 * f * f * f, w1 = 1 - 2.5 * f * f + 1.5 * f * f * f, w2 = .5 * f + 2 * f * f - 1.5 * f * f * f, w3 = -.5 * f * f + .5 * f * f * f, x = a.x * w0 + b.x * w1 + c.x * w2 + e.x * w3, y = a.y * w0 + b.y * w1 + c.y * w2 + e.y * w3;
        const d0 = -.5 + 2 * f - 1.5 * f * f, d1 = -5 * f + 4.5 * f * f, d2 = .5 + 4 * f - 4.5 * f * f, d3 = -f + 1.5 * f * f; let dx = a.x * d0 + b.x * d1 + c.x * d2 + e.x * d3, dy = a.y * d0 + b.y * d1 + c.y * d2 + e.y * d3; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
        const wave = this.t * (11 + 9 * fast) - s * 1.15, rip = Math.sin(wave) * .085 * fast * u, fold = Math.cos(wave * .9 + 1) * Math.min(1, u * 3), wide = (.06 + .055 * Math.sin(Math.min(1, u * 1.5) * 2.2)) * (1 - .45 * u * u) * (1 + .22 * Math.sin(this.t * 13 - s * 1.7) * u) + m.w;
        const nx = dx * fold * .75, ny = dy * fold * .75, nl = 1 / Math.hypot(nx, ny, 1), lit = .74 + .26 * fold;
        for (const o of [0, 1]) { const k = o ? 1 : -1, end = j === R - 1 ? m.w + (o ? .11 : -.02) : 0, qx = x + dx * end - dy * (wide * k + rip) - this.at0.x, qy = y + dy * end + dx * (wide * k + rip) - this.at0.y, q = j * 2 + o;
          P.setXYZ(q, G.x + qx * cH + z * sH, G.y + qy, G.z - qx * sH + z * cH); N.setXYZ(q, (nx * cH + sH) * nl, ny * nl, (-nx * sH + cH) * nl); C.setXYZ(q, lit, lit, lit); }
      }
      P.needsUpdate = N.needsUpdate = C.needsUpdate = true;
    }
  }
}
const tmp = new THREE.Vector3();
