import { THREE } from '../shared.js';
import { VIEWS, BOLT_VIEWS } from '../foes.js';
import { mesher, once, flash, IVORY } from './parts.js';
import { ACID } from '../mesher.js';
import { damp, clamp, angDiff } from '../../core/math.js';
import { STAR, RING, ORB, GLOW, SMOKE } from '../draw.js';
import { when } from '../events.js';
import { shake } from '../../sim/foes/cold.js';
import { poseLimb, thrift, outline } from './bones.js';

// Killer T: RIG's proportions grown instead of built. Ivory husks over dark
// sinew, a slit of acid for a visor, and your gun. Local space faces +x.
const BIG = 1.1; // it stands a head over you
const SINEW = { hue: [.75, .85, .8], tint: 1.5 }, DEG = Math.PI / 180;

// A curved husk wrapped round a bone lying along x; its middle faces +y.
function husk(m, x0, x1, r0, r1, spread, o = {}) {
  const S = o.seg || 5, N = o.around || 8, rows = [];
  for (const [t, g] of [[0, .9], [.06, 1.04], ...Array.from({ length: S - 1 }, (_, i) => [(i + 1) / S, 1.04 + Math.sin((i + 1) / S * Math.PI) * (o.belly ?? .12)]), [.95, 1.03], [1, .88]]) {
    const x = x0 + (x1 - x0) * t, r = (r0 + (r1 - r0) * t) * g, w = spread * (o.point ? 1 - .5 * t : 1);
    rows.push(Array.from({ length: N + 1 }, (_, j) => { const a = w - 2 * w * j / N; return [x, Math.cos(a) * r + (o.y || 0), Math.sin(a) * r * (o.wide || 1)]; }));
  }
  return m.grid(o.k || 'bone', rows, { hue: o.hue || IVORY, flip: true, tint: o.tint ?? 1, shade: (r, j) => .5 + .62 * Math.sin(Math.PI * (j + .5) / (N + 1)) });
}
const sinew = (m, pts, r) => m.tube('plate_dark', pts, r, 8, SINEW);
const joint = (m, x, y, r, z = r) => { m.at(x, y, 0); m.lathe('bronze', [[r, -z], [r, z], [r * .7, z * 1.35], [0, z * 1.35]], 10, { tint: 1.2 }); m.at(0, 0, 0); };

const part = (key, v, uv, fn) => once('kt.' + key, v, () => { const m = mesher(uv); fn(m); return m; });
const limb = (key, v, l1, l2, a, b) => ({ l1, l2, a: part(key + 1, v, 7, a), b: part(key + 2, v, 7, b) });
const leg = v => limb('leg', v, .44, .46,
  m => { sinew(m, [[0, 0, 0], [.2, .02, 0], [.44, 0, 0]], k => .115 - .035 * k); husk(m, .13, .36, .135, .115, 1.25, { point: true, tint: .95 }); joint(m, 0, 0, .1); },
  m => { sinew(m, [[0, 0, 0], [.18, -.03, 0], [.42, 0, 0]], k => .085 - .03 * k + .02 * Math.sin(k * 3.1)); joint(m, 0, 0, .09); husk(m, -.09, .1, .1, .12, 1.3, { belly: .3 }); husk(m, .08, .4, .12, .085, 1.8); });
const boot = v => part('boot', v, 7, m => {
  m.box('plate_dark', -.12, -.1, -.1, .24, -.055, .1, .02, SINEW); m.plate('bone', [[-.12, -.06], [.24, -.06], [.22, .01], [.06, .1], [-.1, .1]], -.1, .1, .035, { hue: IVORY });
  for (const z of [-.055, .055]) m.poly('bone', [[.2, -.09, z - .03], [.34, -.1, z], [.2, -.03, z + .03]], { hue: IVORY, tint: 1.2 });
});
const arm = v => limb('arm', v, .31, .33,
  m => { sinew(m, [[0, 0, 0], [.31, 0, 0]], k => .085 - .02 * k); joint(m, .31, 0, .07); husk(m, .1, .27, .095, .085, 1.5, { tint: .85 }); },
  m => { sinew(m, [[0, 0, 0], [.3, 0, 0]], .06); husk(m, .02, .27, .085, .075, 2, { tint: 1.05 }); m.box('plate_dark', .25, -.055, -.05, .37, .055, .05, .02, SINEW); for (let i = 0; i < 3; i++) m.box('bone', .3 + i * .03, .03, -.04, .325 + i * .03, .075, .045, .008, { hue: IVORY }); });

const torso = (v, f) => part('torso' + (f.mem?.scars || []).slice(-3).join(''), v, 6, m => {
  sinew(m, [[0, -.02, 0], [0, .16, 0], [.03, .34, 0]], k => .14 + .05 * k);
  for (let i = 0; i < 3; i++) { m.at(0, .0 + i * .07, 0); m.lathe('plate_dark', [[.13, -.03], [.165 + i * .012, -.015], [.165 + i * .012, .015], [.13, .03]], 14, { axis: 'y', ...SINEW, tint: 1.9 }); } m.at(0, 0, 0);
  // Chest and back: two big overlapping shells.
  m.at(0, .29, 0, 1.42); husk(m, -.07, .2, .225, .25, 2.7, { wide: 1.15, belly: .08, around: 14 });
  m.at(.1, .24, 0, .15); m.plate('bone', [[-.1, -.16], [.1, -.1], [.15, .06], [.06, .17], [-.1, .17]], -.2, .29, .05, { hue: IVORY, tint: 1.08 }); m.at(0, 0, 0);
  m.at(.165, .27, .29); m.lathe('glow', [[.05, 0], [.035, .015], [0, .015]], 8, { hue: ACID.map(c => c * 1.6) });
  // Collar ring, like yours.
  m.at(.02, .49, 0, -.12); m.lathe('bone', [[.2, -.05], [.235, -.02], [.235, .05], [.2, .08], [.15, .07]], 14, { axis: 'y', hue: IVORY, tint: 1.1 }); m.at(0, 0, 0);
  // Two sacs where your tanks go.
  for (const z of [-.12, .12]) { m.at(-.29, .3, z, 1.62); husk(m, -.2, .2, .11, .1, 3.14, { belly: .22, around: 12 }); m.at(-.29, .3, z); for (let i = 0; i < 3; i++) m.lamp(-.02, -.1 + i * .1, .125, .035, .055, ACID, 1.9); m.at(-.3, .08, z, -.35); m.lathe('plate_dark', [[.05, .05], [.09, -.06], [.075, -.08], [.03, 0]].reverse(), 9, { axis: 'y', ...SINEW }); }
  m.at(0, 0, 0); sinew(m, [[-.2, .08, .16], [-.12, -.06, .19], [.04, -.03, .17]], .03);
  // Belt and hips.
  m.at(0, -.06, 0); m.lathe('plate_dark', [[.14, -.09], [.19, -.05], [.19, .05], [.15, .08]], 12, { axis: 'y', ...SINEW }); m.at(.13, -.1, 0); m.plate('bone', [[-.05, -.1], [.03, -.12], [.07, .02], [.05, .08], [-.05, .08]], -.1, .12, .03, { hue: IVORY });
  // Where you beat it before: a riveted patch in the colour that did it.
  (f.mem?.scars || []).slice(-3).forEach((el, i) => { const h = v.hue[el]; m.at(.04 - i * .1, .36 - i * .11, .3, .3 - i * .5); m.plate('bronze', [[-.075, -.05], [.075, -.05], [.075, .05], [-.075, .05]], -.02, .02, .012, { tint: 1.5 }); m.lamp(0, 0, .024, .1, .022, h, 1.4); m.lamp(0, 0, .025, .02, .07, h, 1.4); m.at(0, 0, 0); });
});
// A band of the helmet's own curve, for the visor and what frames it.
const band = (m, k, R, y0, y1, a0, a1, o) => m.grid(k, [y0, (y0 + y1) / 2, y1].map(y => Array.from({ length: 11 }, (_, j) => { const a = a0 + (a1 - a0) * j / 10, r = R * Math.sqrt(Math.max(.05, 1 - ((y - .07) / .25) ** 2)); return [Math.cos(a) * r, y, -Math.sin(a) * r]; })), o);
function skull(v) {
  const g = new THREE.Group();
  g.add(part('skull', v, 6, m => {
  sinew(m, [[-.03, -.17, 0], [0, .02, 0]], .08);
  m.lathe('bone', [[.1, -.11], [.165, -.07], [.2, 0], [.212, .07], [.2, .14], [.165, .205], [.11, .25], [.05, .272], [0, .277]], 20, { axis: 'y', hue: IVORY, tint: 1.12 });
  band(m, 'dark', .219, -.015, .115, -1.75, 1.75, {}); band(m, 'bone', .236, .1, .165, -1.5, 1.5, { hue: IVORY, tint: 1.35 }); // brow
  m.at(.13, -.09, 0, -.06); m.plate('bone', [[-.1, -.045], [.07, -.06], [.125, -.01], [.1, .055], [-.08, .06]], -.13, .135, .03, { hue: IVORY, tint: 1.1 }); for (let i = 0; i < 3; i++) m.box('dark', .0 + i * .032, -.03, .13, .014 + i * .032, .03, .142, .003); m.at(0, 0, 0);
  // A blade swept back off the crown: the one thing RIG hasn't got.
  m.plate('bone', [[-.02, .2], [.1, .255], [-.06, .36], [-.38, .4], [-.2, .27]], -.03, .03, .018, { hue: IVORY, tint: 1.25 }); m.plate('plate_dark', [[-.17, .1], [-.05, .24], [-.18, .27], [-.36, .3]], -.045, .045, .015, SINEW);
  m.at(-.05, .03, .185); m.lathe('plate_dark', [[.085, -.05], [.085, .01], [.065, .03], [0, .03]], 12, SINEW); m.lathe('bronze', [[.045, .025], [.035, .05], [0, .05]], 9, { tint: 1.4 }); m.at(0, 0, 0);
  }));
  const visor = part('visor', v, 5, s => band(s, 'glow', .228, .018, .085, -1.45, 1.45, { hue: ACID.map(c => c * 1.7) })); g.add(visor);
  const crack = part('crack', v, 5, c => { for (const z of [[[.03, .1, .215], [.1, .17, .165], [.09, .18, .165], [.015, .11, .212]], [[.1, .17, .168], [.055, .245, .09], [.04, .245, .1], [.085, .18, .168]], [[.085, .17, .172], [-.05, .2, .165], [-.05, .188, .17], [.08, .157, .178]]]) c.poly('glow', z, { hue: ACID.map(k => k * 3) }); }); crack.visible = false; g.add(crack);
  return { g, visor, crack };
}
const rifle = v => part('rifle', v, 5, m => {
  m.box('plate_dark', -.3, -.07, -.055, .62, .075, .055, .02, SINEW); m.plate('bone', [[-.02, .02], [1.02, .03], [1.06, .1], [.96, .15], [.1, .16], [-.02, .1]], -.07, .075, .03, { hue: IVORY });
  m.plate('bone', [[-.42, -.12], [-.3, -.09], [-.14, .05], [-.16, .09], [-.42, .06]], -.05, .055, .025, { hue: IVORY, tint: .9 });
  m.at(.5, .02, 0); m.lathe('plate_dark', [[.055, 0], [.055, .6], [.085, .62], [.085, .74], [.045, .75], [.04, .6]], 10, { axis: 'x', ...SINEW }); m.at(0, 0, 0);
  m.box('plate_dark', .16, -.2, -.035, .25, -.05, .035, .015, SINEW); m.box('plate_dark', .62, -.12, -.045, .84, -.02, .045, .02, SINEW); m.lamp(.42, .055, .08, .42, .018, ACID, 1.8);
  for (const x of [.3, .47]) { m.at(x, -.05, .055); m.lathe('bronze', [[.075, -.02], [.075, .03], [.055, .04]], 10, { tint: 1.4 }); m.lathe('dark', [[.055, .025], [0, .025]], 10); } m.at(0, 0, 0);
});

const A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), H = new THREE.Vector3();
VIEWS.killer = {
  make(v, f) {
    const g = new THREE.Group(), body = new THREE.Group(), tor = new THREE.Group(), head = skull(v), gun = new THREE.Group();
    tor.add(torso(v, f)); gun.add(rifle(v)); const legs = [leg(v), leg(v)], arms = [arm(v), arm(v)], boots = [boot(v), boot(v)], pads = [0, 1].map(() => part('pad', v, 6, m => { m.at(0, -.03, 0, 1.57); husk(m, -.13, .17, .155, .185, 2.1, { belly: .25, around: 12, hue: [.27, .5, .25], tint: 1.1 }); m.at(0, -.03, 0, 1.57); husk(m, -.17, -.115, .175, .17, 2.15, { belly: 0, seg: 2, around: 12, tint: 1.15 }); }));
    body.add(tor, head.g, gun, ...legs.flatMap(l => [l.a, l.b]), ...arms.flatMap(l => [l.a, l.b]), ...boots, ...pads); g.add(body);
    thrift(v, g); if (f.mode === 'watch') g.traverse(o => { if (o.isMesh && o.material !== v.mats.m.glow) o.material = v.mats.m.dark; });
    // Everything on it that shines, so that it can stop: see calm below.
    const lit = v.mats.get('glow'), lamps = []; g.traverse(m => { if (m.isMesh && m.material === lit) lamps.push(m); }); const dim = lit.clone(); dim.onBeforeCompile = lit.onBeforeCompile;
    const edge = outline(g, .5, 1.75, .12, f.mode === 'watch' ? .45 : 1);
    return { g, edge, lamps, lit, dim, calm: f.mode === 'truce' ? 1 : 0, body, tor, head, gun, legs, arms, boots, pads, parts: body.children.slice(), face: f.dir, eye: 1.2, lean: 0, pitch: 0, sq: 0, feet: [new THREE.Vector3(.2, 0, .12), new THREE.Vector3(-.2, 0, -.12)], tail: [], kick: 0, roll: 0, slump: 0, ghosts: [], blink: 0 };
  },
  update(v, f, o, dt) {
    const b = f.b, D = v.draw, S = f.st, st = S === 'arrive' || S === 'reel' ? 'line' : b.hurtT > 0 && S !== 'dying' ? 'hurt' : b.st, seat = S === 'sit' || S === 'look' || S === 'share', bow = S === 'honor' || S === 'honor2', down = S === 'dying' || S === 'stagger' || S === 'mend', wind = S === 'ram' && b.st !== 'dash';
    const face = st === 'dash' ? (b.dx ? Math.sign(b.dx) : b.dir) : Math.cos(f.look) >= 0 ? 1 : -1; o.face = damp(o.face, face, 26, dt); const F = o.face < 0 ? -1 : 1;
    const chill = f.mode === 'truce' || seat ? shake(v.run).k : 0, cold = f.mode === 'truce' || seat ? .012 + .05 * chill : 0; o.hunch = damp(o.hunch || 0, seat ? chill : 0, 7, dt); o.sit = damp(o.sit || 0, seat ? 1 : 0, 8, dt);
    o.off = damp(o.off || 0, b.st === 'cling' ? -(b.side || 0) * .2 : 0, 20, dt); v.place(o.g, b.x + o.off + Math.sin(v.t * 71) * cold, b.y, .05); /* room for the sacs on its back */ o.g.rotateY((1 - Math.min(1, Math.abs(o.face))) * -1.2 * F); o.body.scale.set(F * BIG, BIG, BIG);
    // Aim, in the frame it's facing.
    let al = Math.atan2(Math.sin(f.look), Math.cos(f.look) * F); al = clamp(al, -1.75, 1.75);
    o.sq = damp(o.sq, 0, 13, dt); o.kick = damp(o.kick, 0, 14, dt); o.slump = damp(o.slump, S === 'dying' ? 1 : down ? .55 : 0, S === 'dying' ? 3.5 : 9, dt);
    const run = st === 'ground' && Math.abs(b.vx) > 1.2, way = Math.sign(b.vx) * F || 1, ph = b.stride / 2.35, air = st === 'air' || st === 'hurt';
    const eyeY = seat ? .84 - .1 * o.hunch : wind ? .92 : down ? .88 - .16 * o.slump : b.crouch ? .72 : st === 'hang' || st === 'line' ? 1.05 : 1.2; o.eye = damp(o.eye, eyeY, 22, dt);
    const breath = Math.sin(v.t * 2.4) * .012, bob = run ? Math.abs(Math.sin(ph * Math.PI * 2)) * .06 - .05 : breath, sq = o.sq;
    const grip = S === 'hold'; o.grip = damp(o.grip || 0, grip ? 1 : 0, 16, dt);
    // The throw: a short pull back while it still has you, then the whole body goes after the arm.
    // fling and nod run from 0 to 1 and are over.
    const pull = grip && !f.grip?.soft ? clamp((f.stT - .34) / .14, 0, 1) : 0; o.fling = o.fling < 1 ? Math.min(1, o.fling + dt / .36) : 1; o.nod = o.nod < 1 ? Math.min(1, o.nod + dt / .55) : 1;
    const swing = 1 - (1 - o.fling) ** 3, lean = o.fling < 1 ? -.62 * Math.sin(Math.min(1, swing * 1.15) * Math.PI) : o.nod < 1 ? -.06 - .03 * Math.sin(o.nod * Math.PI) : grip ? -.06 + .3 * pull : seat ? -.3 - .3 * o.hunch : bow ? .02 : st === 'dash' ? -1.05 : wind ? .38 : run ? -.26 * way : air ? clamp(-b.vx * F * .018, -.25, .25) - (b.vy < -8 ? .1 : 0) : st === 'cling' ? .12 : down ? -.42 * o.slump : -.09; o.lean = damp(o.lean, lean, 15, dt);
    o.pitch = damp(o.pitch, al, 30, dt);
    // Hips hang below the shoulder that carries the gun.
    const hx = Math.sin(o.lean) * -.3 - (run ? .04 : 0), sy = o.eye + .04 + bob + sq * .18, hy = Math.max(.3, sy - .46 * Math.cos(o.lean)), sx = hx + Math.sin(-o.lean) * .46;
    const spin = b.spin > 0 && st === 'air' ? (1 - b.spin / .42) * Math.PI * 2 : 0; o.body.rotation.z = -spin * F * (Math.sign(b.vx || F)); o.body.position.set(0, 0, 0);
    if (spin) { const c = Math.cos(o.body.rotation.z), s = Math.sin(o.body.rotation.z); o.body.position.set(.93 * s, .93 - .93 * c, 0); }
    o.tor.position.set(hx, hy, 0); o.tor.rotation.set(0, run ? Math.sin(ph * 6.283) * .16 : 0, o.lean + o.pitch * .16 - o.kick * .05);
    o.tor.scale.set(1 - sq * .4, 1 + sq * .5 + breath, 1);

    const tilt = o.tor.rotation.z, nx = hx - Math.sin(tilt) * .56, ny = hy + Math.cos(tilt) * .56;
    o.head.g.position.set(nx + .03, ny + .02, 0); o.head.g.rotation.z = damp(o.head.g.rotation.z, S === 'dying' ? (f.stT < 1.5 ? .45 : -.75) : clamp(o.pitch * .62, -.7, .75) + (S === 'mend' ? -.35 : 0) - (o.nod < 1 ? .24 * Math.sin(o.nod * Math.PI) : 0), o.nod < 1 ? 22 : 9, dt);
    o.head.crack.visible = f.phase > 1 || f.worn > .05; const blink = S === 'dying' ? (f.stT > 1.75 ? 0 : Math.sin(f.stT * 40) > -.3 ? 1 : 0) : S === 'stagger' ? (Math.sin(v.t * 50) > 0 ? 1 : 0) : 1; o.head.visor.visible = !!blink;

    // Your gun, held like you hold it. One hand if the other is busy.
    const rec = o.kick * .12, ca = Math.cos(o.pitch), sa = Math.sin(o.pitch), jeer = S === 'gloat', low = down ? -.95 * o.slump : -.8 * (o.vent = damp(o.vent || 0, f.vent > 0 && S === 'fight' ? 1 : 0, 14, dt)), ga = spin ? .5 : o.pitch + low, gx = sx * .5 - ca * rec, gy = o.eye - (down ? .14 : 0) - sa * rec; o.gun.position.set(gx + (-.35 - gx) * o.sit, gy + (.13 - gy) * o.sit, .2 + .32 * o.sit); o.gun.rotation.z = ga * (1 - o.sit) + (bow ? -.9 : 0); if (o.grip > .02) { o.gun.position.x += (sx - .2 - o.gun.position.x) * o.grip; o.gun.position.y += (hy + .3 - o.gun.position.y) * o.grip; o.gun.rotation.z += (1.95 - o.gun.rotation.z) * o.grip; o.gun.position.z += (-.3 - o.gun.position.z) * o.grip; }
    const at = (x, y, out) => out.set(gx + Math.cos(ga) * x - Math.sin(ga) * y, gy + Math.sin(ga) * x + Math.cos(ga) * y, .2);
    const line = st === 'line' || st === 'hang', climb = st === 'cling' || st === 'rungs', shY = hy + Math.cos(tilt) * .42, shX = hx - Math.sin(tilt) * .42;
    o.arms.forEach((l, i) => {
      const z = i ? -.24 : .26; A.set(shX - .02, shY, z); if (i) at(.72, -.06, B); else at(.2, -.12, B); B.z = i ? .13 : .24;
      if (i && line) B.set(.04, 1.95, 0); else if (i && climb) { const k = b.stride * 2.4; B.set((b.side || F) * F * (st === 'cling' ? .5 : .1), 1.35 + Math.sin(k) * .22, -.1); } else if (i && S === 'dying') B.set(shX + .28, .12, -.2); else if (i && S === 'mend') B.set(hx + .22, hy + .22, .2); else if (seat) { const rub = Math.sin(v.t * 6 + i * 2.6) * .035; B.set(shX + .52 + rub, shY - .24 + rub * .6, z * .45); } else if (i && bow) B.set(nx + .2, ny + .16, -.2); else if (i && jeer) { const w = Math.sin(f.stT * 13); B.set(shX + .5 + w * .1, shY + .22 + w * .14, -.3); } // come on, then
      if (i && o.grip > .5) B.set(sx - .12, hy + .34, -.3);
      if (!i && o.fling < 1) { const a = 1.15 - 1.75 * swing; B.set(shX + Math.cos(a) * .74, shY + Math.sin(a) * .74, .5); }
      if (!i && S === 'hold' && v.run.p.caught) B.set((v.run.p.caught.x - b.x) * F / BIG, (v.run.p.caught.y - b.y) / BIG, .56);
      P.set(-.45, -1, z * .9); poseLimb(l, A, B, P); o.pads[i].position.set(shX - .01, shY + .02, z * 1.12); o.pads[i].rotation.set(i ? .25 : -.25, 0, tilt * .6 + (i ? .1 : -.05));
    });

    // Legs: planted when it stands, long when it runs, tucked when it tumbles.
    for (let i = 0; i < 2; i++) {
      const z = i ? -.13 : .13, foot = o.feet[i]; let fx, fy, rate = 40, toe = 0;
      if (spin) { fx = hx + .22 - i * .1; fy = hy - .4; toe = -.6; }
      else if (st === 'dash') { fx = hx - .62 - i * .16; fy = hy - .3 + i * .22; toe = -1.1; }
      else if (climb) { const k = b.stride * 2.4 + i * Math.PI, sd = st === 'cling' ? (b.side || F) * F : .2; fx = sd * (st === 'cling' ? .46 : .3); fy = .28 + Math.sin(k) * .2 + i * .12; toe = sd > 0 ? 1.2 : -1.2; }
      else if (line) { fx = hx - .08 - i * .14; fy = .12 + i * .1 + Math.sin(v.t * 6 + i) * .03; toe = -.6; rate = 14; }
      else if (air) { const up = clamp(b.vy / 14, -1, 1); fx = hx + (i ? -.3 - up * .12 : .24 + up * .05); fy = hy - (i ? .74 + up * .06 : .52 - up * .1); toe = i ? -.7 : -.2; rate = 18; }
      else if (seat) { fx = hx + (i ? .3 : .5); fy = i ? .02 : .05; toe = i ? .2 : -.1; rate = 12; }
      else if (down) { fx = hx + (i ? -.42 : .26); fy = i ? .06 : 0; toe = i ? -1.1 : 0; rate = 12; }
      else if (run) {
        const u = ((ph * way + (i ? .5 : 0)) % 1 + 1) % 1, dty = .36; if (u < dty) { fx = .43 * (1 - 2 * u / dty) * way; fy = 0; } else { const w = (u - dty) / (1 - dty); fx = (-.43 + .86 * w * w * (3 - 2 * w)) * way - Math.sin(w * Math.PI) * .12 * way; fy = Math.sin(Math.min(1, w * 1.15) * Math.PI) * .42 * (1 - w * .35); toe = -Math.sin(Math.min(1, w * 1.6) * Math.PI) * .9 * way; }
        fx += hx; rate = 60;
      } else { fx = hx + (i ? -.3 : .27) + (b.crouch ? (i ? -.08 : .06) : 0); fy = 0; rate = 22; }
      foot.x = damp(foot.x, fx, rate, dt); foot.y = damp(foot.y, fy, rate, dt); foot.z = z * 1.25;
      A.set(hx, hy - .06, z); B.set(foot.x, foot.y + .13, foot.z); P.set(seat ? .35 : 1, seat ? 1 : down && i ? -.6 : .25, z * .6); poseLimb(o.legs[i], A, B, P);
      o.boots[i].position.set(B.x, B.y, B.z); const bt = o.boots[i]; bt.rotation.z = damp(bt.rotation.z, toe, 22, dt);
    }
    // At the vent it's nobody's enemy: no green round it, only the fire on its armour, and a
    // trace in the visor. It all comes back at once when it gets up, or has to.
    const calm = o.calm = damp(o.calm, f.mode === 'truce' && ['sit', 'look', 'shift', 'share'].includes(S) ? 1 : 0, S === 'warned' || S === 'fight' ? 16 : 3.5, dt), loud = 1 - calm;
    o.edge.color.setRGB(.5 + .72 * calm, 1.75 - 1.2 * calm, .12 + .06 * calm); o.dim.color.copy(o.lit.color).multiplyScalar(1 - .84 * calm);
    flash(o.g, f); o.edge(); if (!(f.flash > 0)) for (const m of o.lamps) m.material = calm > .02 ? o.dim : o.lit;
     o.g.visible = !(S === 'dying' && f.stT > 2.25);

    // ---- light
    const cx = Math.cos(f.look), sn = Math.sin(f.look), ey = b.y + o.eye * BIG, mx = b.x + cx * 1.36, my = ey + sn * 1.36, hdx = b.x + (nx + .16) * F * BIG, hdy = b.y + (ny + .06) * BIG;
    if (blink) D.glow(hdx, hdy, f.wary > 0 ? .3 : .22, [.5, 1.5, .1], (S === 'watch' ? .75 : .4) * (1 - .7 * calm), .45);
    f.key.split('').forEach((e, i, l) => { const q = l.length > 1 ? [.3, .47][i] : .385, G0 = o.gun.position, gA = o.gun.rotation.z, x = b.x + (G0.x + Math.cos(gA) * q + Math.sin(gA) * .05) * F * BIG, y = b.y + (G0.y + Math.sin(gA) * q - Math.cos(gA) * .05) * BIG; if (!spin && S !== 'watch') { const h = v.hue[e]; D.glow(x, y, .15, h, .75, .62); D.glow(x, y, .3, h, .22, .62); } });
    const G = f.g;
    if (S === 'fight' && (G.st === 'tell' || G.st === 'wait') || S === 'salute' || S === 'warned') {
      const k = S === 'salute' || S === 'warned' ? clamp(f.stT * 2, 0, 1) : G.k || 0, q = cast(v.run, mx, my, f.look, 24), lock = G.lock && S !== 'salute';
      D.beam(mx, my, q.x, q.y, lock ? .035 + .02 * Math.sin(v.t * 80) : .014 + k * .014, lock ? [1.2, 2.7, .3] : [.7, 1.9, .16], lock ? .95 : .25 + .35 * k, .15); D.glow(q.x, q.y, .22 + k * .2, [.9, 2.2, .2], .6 * k, .2);
      D.sprite(STAR, mx, my, .15 + k * .45, [1.1, 2.6, .3], k, .35, v.t * 7); D.sprite(RING, mx, my, .75 - k * .55, [.6, 1.8, .15], k * .6, .35, 0, .8);
    }
    if (o.vent > .05) { // spent: the barrel glows and smokes, and the gun hangs. Your turn.
      const bx = b.x + (gx + Math.cos(ga) * .62) * F * BIG, by = b.y + (gy + Math.sin(ga) * .62) * BIG; D.streak(b.x + gx * F * BIG, b.y + gy * BIG, bx, by, .05, .1, [1.7, 2.6, .9], o.vent * .8, .4); D.glow(bx, by, .6, G1, o.vent * .5, .4);
      if (Math.random() < .5 * o.vent) v.fx.smoke(bx, by, 1, [.5, .52, .46], .5, { vy: 2.6, w: .3, op: .6, life: .7 });
    }
    if (jeer) D.sprite(STAR, hdx, hdy, .14 + .05 * Math.sin(f.stT * 13), [1.1, 2.6, .3], .6, .5, v.t * 3);
    // Its breath. It has one.
    if ((seat || bow) && f.mode !== 'duel' && Math.sin(v.t * 2.1) > .985) v.fx.smoke(hdx + F * .12, hdy - .08, 1, [.8, .87, 1], .3, { vx: F * .7, vy: .5, w: .16, op: .55, life: .9 });
    if (wind) { const u = clamp(f.stT / .4, 0, 1); D.sprite(RING, b.x, b.y + 1, 1.9 - u * 1.3, [.5, 1.5, .12], u * .6, .3, 0, .95); D.sprite(STAR, hdx, hdy, .12 + u * .22, [1.1, 2.6, .3], u, .5, v.t * 9); }
    if (f.beam) { const q = f.beam, k = Math.min(1, q.k * 9) * Math.min(1, (1 - q.k) * 9), j = 1 + Math.sin(v.t * 90) * .14; D.beam(q.x0, q.y0, q.x1, q.y1, .26 * k * j, [.35, 1.1, .08], .8, .1); D.beam(q.x0, q.y0, q.x1, q.y1, .1 * k * j, [.9, 1.8, .25], 1, .2); D.sprite(STAR, q.x1, q.y1, .8 * k, [1, 2.5, .3], .9, .3, v.t * 11); if (q.wall) v.fx.burst(q.x1, q.y1, 2, [1.2, 2.4, .3], 8, { a: f.look + Math.PI, arc: 1.1, life: .3 }); }
    if (o.rail) { const r = o.rail, k = 1 - r.t / .22; r.t += dt; if (k <= 0) o.rail = null; else { D.beam(r.x0, r.y0, r.x1, r.y1, .3 * k * k, [.5, 1.6, .12], k, .15); D.beam(r.x0, r.y0, r.x1, r.y1, .09 * k, [1.2, 2.2, .6], k, .2); } }
    D.glow(b.x, b.y + 1, 1.7, [.2 + .32 * calm, .62 - .36 * calm, .05], S === 'watch' ? .28 : .24, -.6); // lifts it off the hull
    if (st === 'line') { const y1 = b.y + 26, x1 = b.x + .04 * F; D.beam(x1, b.y + 1.9, x1, y1, .022, [.6, 1.6, .2], .9, .05); D.glow(x1, b.y + 1.95, .3, [.8, 2, .2], .7, .1); }
    if (S === 'mend') { const n = 7, wx = b.x - F * .3; for (let i = 0; i < n; i++) { const u = (i / n + v.t * .9) % 1; D.glow(wx + Math.sin(u * 5 + v.t * 3) * .25 * (1 - u), b.y + .7 + (1 - u) * 3.2, .16, [.7, 2, .2], u, -.2); } D.sprite(RING, b.x, b.y + .8, 1.5 - (v.t * 1.4 % 1) * .8, [.5, 1.6, .15], (v.t * 1.4 % 1) * .5, .2, 0, .8); if (Math.random() < .3) v.fx.ember(v.fx.at(b.x + (Math.random() - .5) * .8, b.y + .3, .3), v.fx.dir(b.x, 0, 2.5), [.7, 2, .2], .6, .06); }
    // Dash ghosts and a rag of a scarf. It copied that too.
    if (b.st === 'dash' || b.spin > .1) o.ghosts.push({ x: b.x, y: b.y + .95, t: 0 });
    o.ghosts = o.ghosts.filter(q => { q.t += dt; if (q.t > .22) return false; D.sprite(GLOW, q.x, q.y, .9, [.35, 1.1, .08], .45 * (1 - q.t / .22), -.1); return true; });
    if (S !== 'watch' && loud > .15) tail(D, v, o.tail, b.x - F * .16, b.y + (shY + .1) * BIG, F, b, dt);
    if (f.phase === 3 && S === 'fight' && Math.random() < .25) v.fx.spark(v.fx.at(hdx, hdy + .1, .4), v.fx.dir(b.x, (Math.random() - .5) * 4, 3), [1, 2.6, .3], .4, .035, 16);
  },
  gone(v, f, o) { v.wrecks.shatter(v, f, o, 1.15); },
};
function tail(D, v, T, ax, ay, F, b, dt) {
  const n = 9; if (!T.length || Math.hypot(T[0].x - ax, T[0].y - ay) > 6) { T.length = 0; for (let i = 0; i < n; i++) T.push({ x: ax, y: ay }); } T[0].x = ax; T[0].y = ay;
  for (let i = 1; i < n; i++) { const q = T[i], r = T[i - 1]; q.x += (-F * .8 - b.vx * .05) * dt * 1.2; q.y += (-.9 - b.vy * .02) * dt + Math.sin(v.t * 9 - i * .9) * .025 * dt * 20; const dx = q.x - r.x, dy = q.y - r.y, d = Math.hypot(dx, dy) || 1; if (d > .12) { q.x = r.x + dx / d * .12; q.y = r.y + dy / d * .12; } }
  for (let i = 1; i < n; i++) { const p = T[i - 1], q = T[i], k = 1 - i / n; D.beam(p.x, p.y, q.x, q.y, .035 + .06 * k, i % 3 ? [.16, .5, .05] : [.5, .55, .35], .85, -.06); }
}
function cast(run, x, y, a, len) { let ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len; const b = run.path.bendBetween(x, ex); if (b) { ey = y + (ey - y) * (b.x - x) / (ex - x); ex = b.x; } return run.T.ray(x, y, ex, ey) || { x: ex, y: ey }; }

// ---------------------------------------------------------------- its shots

const G1 = [1, 2.5, .25], G2 = [.5, 1.6, .12], DUST = [.3, .26, .22];
const LOOK = {
  rivet(D, b) { D.streak(b.x - b.vx * .04, b.y - b.vy * .04, b.x + b.vx * .008, b.y + b.vy * .008, .03, .15, G1, 1, .15); D.glow(b.x, b.y, .5, G2, .5, .1); },
  flak(D, b) { D.streak(b.x - b.vx * .03, b.y - b.vy * .03, b.x, b.y, .03, .14, G1, 1 - b.t / b.life * .5, .15); },
  bolt(D, b, t) { let x = b.x, y = b.y; const v = Math.hypot(b.vx, b.vy), c = b.vx / v, s = b.vy / v; for (let i = 1; i < 5; i++) { const j = Math.sin(t * 90 + i * 2.7) * .16, nx = b.x - c * i * .42 - s * j, ny = b.y - s * i * .42 + c * j; D.beam(x, y, nx, ny, .06 - i * .008, [.9, 2.6, .9], 1 - i * .18, .15); x = nx; y = ny; } D.glow(b.x, b.y, .5, G1, .7, .2); },
  dart(D, b) { D.streak(b.x - b.vx * .07, b.y - b.vy * .07, b.x + b.vx * .02, b.y + b.vy * .02, .02, .16, [.8, 2, .7], 1, .15); D.glow(b.x, b.y, .3, G1, .7, .2); },
  missile(D, b, t, v) { const q = Math.hypot(b.vx, b.vy), c = b.vx / q, s = b.vy / q; D.streak(b.x - c * .5, b.y - s * .5, b.x + c * .2, b.y + s * .2, .05, .16, [.9, 2.2, .5], 1, .15); D.streak(b.x - c * 1.1, b.y - s * 1.1, b.x - c * .4, b.y - s * .4, .02, .13, G1, .9, .12); if (Math.random() < .4) v.fx.smoke(b.x - c * .6, b.y - s * .6, 1, [.2, .24, .16], .3, { w: .14, op: .4, life: .45 }); },
  flame(D, b, t) { const u = b.t / b.life; D.sprite(SMOKE, b.x, b.y, .22 + u * .6, [.7 * (1 - u) + .1, 1.7 * (1 - u) + .12, .12], .75 * (1 - u * u), .1, t * 3 + b.life * 9, b.x % 1); D.glow(b.x, b.y, .35 + u * .45, [1, 2.2, .2], .55 * (1 - u), .2); },
  ember(D, b, t) { D.glow(b.x, b.y, .5 + Math.sin(t * 30 + b.x) * .08, G1, .8, .15); D.sprite(ORB, b.x, b.y, .22, G1, 1, .2); D.streak(b.x - b.vx * .06, b.y - b.vy * .06, b.x, b.y, .02, .12, G2, .7, .1); },
  wisp(D, b, t) { D.sprite(ORB, b.x, b.y, .85 + Math.sin(t * 13) * .06, [.45, 1.3, .4], 1, .2); for (let i = 0; i < 5; i++) { const a = t * 7 + i * 1.257, r = .5 + Math.sin(t * 23 + i * 4) * .16; D.beam(b.x + Math.cos(a) * .2, b.y + Math.sin(a) * .2, b.x + Math.cos(a + .4) * r, b.y + Math.sin(a + .4) * r, .035, [.8, 2.6, 1], .9, .25); } D.glow(b.x, b.y, 1.1, G2, .4, .05); },
  saw(D, b, t) { const a = t * 26 * (Math.sign(b.vx) || 1) * -1; D.sprite(RING, b.x, b.y, .5, G1, .9, .2, 0, .9); for (let i = 0; i < 6; i++) { const q = a + i * 1.047; D.streak(b.x + Math.cos(q) * .14, b.y + Math.sin(q) * .14, b.x + Math.cos(q + .5) * .48, b.y + Math.sin(q + .5) * .48, .07, .02, [.9, 2.1, .4], .95, .22); } D.glow(b.x, b.y, .6, G2, .4, .1); },
  nail(D, b, t) {
    if (!b.stuck) { D.streak(b.x - b.vx * .04, b.y - b.vy * .04, b.x, b.y, .02, .11, G1, 1, .15); return; }
    const c = Math.cos(b.na), s = Math.sin(b.na), w = clamp(b.t / .75, 0, 1); D.beam(b.x, b.y, b.x + c * .5, b.y + s * .5, .04, [.9, 1.1, .7], .9, .15); D.glow(b.x + c * .5, b.y + s * .5, .2 + w * .3, G1, .4 + w * .5 * (Math.sin(t * (20 + w * 50)) * .5 + .5), .2);
    if (b.arc) { const n = b.arc, k = 6, x0 = b.x + c * .5, y0 = b.y + s * .5, x1 = n.x + Math.cos(n.na) * .5, y1 = n.y + Math.sin(n.na) * .5; let px = x0, py = y0; for (let i = 1; i <= k; i++) { const u = i / k, j = i === k ? 0 : (Math.random() - .5) * .6, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + j; D.beam(px, py, x, y, .06, [1, 2.7, 1], 1, .2); px = x; py = y; } }
    else if (b.t < .75) { /* a faint thread shows where the arcs will run */ const n = v0.run.bolts.filter(q => q !== b && q.stuck && q.nail === b.nail && q.x > b.x).sort((p, q) => p.x - q.x)[0]; if (n && Math.hypot(n.x - b.x, n.y - b.y) < 7) D.beam(b.x + c * .5, b.y + s * .5, n.x + Math.cos(n.na) * .5, n.y + Math.sin(n.na) * .5, .014, G2, .3 + .4 * w, .15); }
  },
};
let v0 = null;
BOLT_VIEWS.kt = (v, b) => { v0 = v; (LOOK[b.sh] || LOOK.rivet)(v.draw, b, v.t, v); };
BOLT_VIEWS.kfire = (v, b) => { const D = v.draw, k = Math.min(1, (b.life - b.t) * 3); for (let i = 0; i < 4; i++) { const u = (v.t * 1.7 + i * .25 + b.x) % 1; D.sprite(SMOKE, b.x + Math.sin(i * 2.4 + v.t * 3) * .24, b.y - .2 + u * .8, .3 * (1.2 - u), [.8 * (1 - u), 1.9 * (1 - u), .12], .7 * k * (1 - u), .1, u * 3, i * .2); } D.glow(b.x, b.y, .8, [.8, 2, .15], .5 * k, .1); };
BOLT_VIEWS.kbomb = (v, b) => {
  const D = v.draw, h = G1; D.sprite(ORB, b.x, b.y, .5, h, 1, .2); D.glow(b.x, b.y, 1, h, .5, .1);
  if (b.fuse !== undefined) { const u = 1 - b.fuse / .7; D.sprite(RING, b.x, b.y, 3.6, [h[0] * .5, h[1] * .5, h[2] * .5], .35 + u * .5, .1, 0, .95); D.sprite(RING, b.x, b.y, 3.6 * u, h, .8, .1, 0, .9); D.sprite(STAR, b.x, b.y, .8 + u * 1.2, h, (Math.sin(b.fuse * 70) * .5 + .5), .3, v.t * 5); }
};

// --------------------------------------------------------------- what it does

const q = (v, e) => v.foes.live.get(e.f), near = (run, e) => Math.hypot(e.x - run.p.x, e.y - run.p.y);
when('ktMove', (v, e, run, fx) => {
  const o = q(v, e); if (!o || e.f.st === 'watch') return;
  if (e.move === 'land' || e.move === 'landHard') { o.sq = e.move === 'land' ? -.14 : -.28; for (const s of [-1, 1]) fx.smoke(e.x + s * .3, e.y + .08, 3, DUST, 1.2, { vx: s * 3.4, w: .28, op: .4, life: .45 }); }
  if (e.move === 'jump' || e.move === 'kick') { o.sq = .17; fx.smoke(e.x, e.y + .1, 4, DUST, 2.4, { w: .3, op: .4, life: .4 }); }
  if (e.move === 'spin') { fx.ring(fx.at(e.x, e.y + .3, 0), .2, 1.5, G1, .22, .7); fx.burst(e.x, e.y + .3, 10, G1, 9, { a: -Math.PI / 2, arc: .7, life: .25 }); }
  if (e.move === 'dash') { fx.burst(e.x, e.y, 14, G1, 13, { a: Math.atan2(-e.dy, -e.dx), arc: .5, life: .28 }); fx.ring(fx.at(e.x, e.y, 0), .3, 1.7, G1, .2, .7); }
});
when('ktFire', (v, e, run, fx, cam) => { const o = q(v, e); if (o) o.kick = 1; const p = fx.at(e.x, e.y, .3); fx.flash(p, .8 + Math.random() * .4, G1, .05); fx.light(p, G1, 26, 10, .07); if (e.key === 'RB') { fx.smoke(e.x, e.y, 6, DUST, 3, { w: .35, op: .5, life: .5 }); cam.shake(.2, near(run, e)); } });
when('ktRail', (v, e, run, fx, cam) => { const o = q(v, e); if (o) { o.kick = 1.6; o.rail = { ...e, t: 0 }; } const p = fx.at(e.x0, e.y0, .3); fx.flash(p, 1.3, G1, .08); fx.light(p, G1, 45, 12, .14); fx.burst(e.x1, e.y1, 22, G1, 13, { a: e.a + Math.PI, arc: 1.2, life: .4 }); fx.flash(fx.at(e.x1, e.y1, .3), 1.8, G1, .12); cam.shake(.35, Math.hypot(e.x0 - run.p.x, e.y0 - run.p.y)); for (let i = 0; i < 16; i++) { const u = Math.random(), x = e.x0 + (e.x1 - e.x0) * u, y = e.y0 + (e.y1 - e.y0) * u; fx.spark(fx.at(x, y, .2), fx.dir(x, (Math.random() - .5) * 5, (Math.random() - .5) * 5), G1, .4, .04, 2); if (i % 2) fx.ember(fx.at(x, y, .2), fx.dir(x, 0, .8), G2, .5, .12); } });
when('ktLand', (v, e, run, fx) => { const o = q(v, e); if (o) o.sq = -.34; for (const s of [-1, 1]) fx.smoke(e.x + s * .4, e.y + .1, 8, DUST, 2, { vx: s * 6, w: .5, op: .5, life: .7 }); fx.ring(fx.at(e.x, e.y + .2, .2), .3, 3, G1, .3, .8); fx.burst(e.x, e.y + .1, 12, [2, 1.4, .5], 10, { a: 1.57, arc: 1.3, life: .35 }); });
// It rips your nails out: you see it has worked your gun out, and which one.
when('ktTear', (v, e, run, fx, cam) => {
  const c = v.foes.hue.A; fx.flash(fx.at(e.x, e.y, .5), 1.7, c, .09); fx.ring(fx.at(e.x, e.y, .4), .3, 2.6, c, .3); fx.light(fx.at(e.x, e.y, 1), c, 30, 9, .16);
  for (const [x, y] of e.nails) { const a = Math.atan2(y - e.y, x - e.x || .01); fx.burst(x, y, 9, c, 13, { a, arc: .5, life: .38 }); }
  fx.burst(e.x, e.y, 12, G1, 9, { life: .35 }); fx.chunks(e.x, e.y, Math.min(5, e.nails.length), 6, .12); cam.shake(.16, near(run, e));
});
when('ktVent', (v, e, run, fx) => { fx.smoke(e.x, e.y, 5, [.5, .52, .46], 1.6, { vy: 2, w: .35, op: .6, life: .6 }); });
when('ktSmoke', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .5), 4, G1, .12); fx.ring(fx.at(e.x, e.y, .2), .5, 5, G1, .35); fx.smoke(e.x, e.y, 22, [.2, .24, .17], 5, { w: .9, r: 1, op: .75, life: 1.3 }); cam.shake(.35, near(run, e)); });
when('ktThrow', (v, e, run, fx, cam) => { const o = q(v, e); if (o) o.fling = 0; fx.smoke(e.x, e.y - 1.6, 6, DUST, 3, { w: .3, op: .55, life: .45 }); cam.shake(.22); });
when('ktSetDown', (v, e) => { const o = q(v, e); if (o) o.nod = 0; });
when('ktReel', (v, e, run, fx) => { fx.burst(e.x, e.y + 1.9, 10, G1, 9, { a: 1.57, arc: .3, life: .3 }); fx.smoke(e.x, e.y + .2, 5, DUST, 2, { w: .3, op: .45, life: .5 }); });
when('ktFlinch', (v, e, run, fx, cam) => { fx.flash(fx.at(e.x, e.y, .5), 1.8, [2.4, 2.4, 1.6], .08); fx.burst(e.x, e.y, 20, G1, 12, { life: .4 }); fx.chunks(e.x, e.y, 4, 7, .14); cam.shake(.25, near(run, e)); });
when('ktPlate', (v, e, run, fx) => { fx.burst(e.x, e.y, 3, v.foes.hue[e.el], 7, { life: .2 }); });
when('ktFeint', (v, e, run, fx) => { const f = e.f; fx.burst(f.x + Math.cos(f.look) * 1.3, f.y + 1.2 + Math.sin(f.look) * 1.3, 4, G2, 4, { life: .2 }); });
when('ktGun', (v, e, run, fx) => { const f = e.f, el = run.cells.at(-1) || 'R'; fx.ring(fx.at(f.x, f.y + 1, .3), 2.2, .3, v.foes.hue[el], .4); fx.flash(fx.at(f.x, f.y + 1, .5), 1.8, G1, .12); fx.burst(f.x, f.y + 1.2, 14, G1, 9, { life: .3 }); });
when('nemesisPhase', (v, e, run, fx, cam) => { fx.boom(e.x, e.y + 1, 2.2, G1, { chunks: 9 }); cam.shake(.6); cam.kick = 1; run.stop = Math.max(run.stop, .12); });
when('nemesisHurt', (v, e, run, fx, cam) => { fx.boom(e.x, e.y + 1, 1.6, G1, { chunks: 6 }); cam.shake(.4); });
when('nemesisDown', (v, e, run, fx, cam) => { fx.boom(e.x, e.y + 1, 2.6, G1, { chunks: 10 }); cam.shake(.8); cam.kick = 1; run.stop = Math.max(run.stop, .2); });
