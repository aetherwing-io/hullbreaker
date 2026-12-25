import { THREE } from '../shared.js';
import { surface } from '../materials.js';
import { VIEWS } from '../foes.js';
import { damp, clamp } from '../../core/math.js';
import { STAR, SMOKE } from '../draw.js';
import { when } from '../events.js';
import { flash } from './parts.js';
import { BREATHS } from '../../sim/foes/whitecell.js';

// White cell: one soft body made of a few lumps that slide about in each other, and
// inside it the three dark lobes every white cell has for a heart. In the drift it's the
// drift: only its breath shows, and up close the three lobes, like coal in a snowman.
const BREATH = [.86, .93, 1.1], LUMPS = 5;
let geo = null, skin = null, core = null;
function kit() {
  geo ||= new THREE.SphereGeometry(1, 18, 12);
  skin ||= surface(new THREE.MeshStandardMaterial({ color: '#e9f1fb', emissive: '#5b7296', emissiveIntensity: .16, roughness: .82, metalness: 0 }), false);
  core ||= surface(new THREE.MeshStandardMaterial({ color: '#1b1430', emissive: '#2a0f3e', emissiveIntensity: .5, roughness: .35, metalness: 0 }), false);
}
VIEWS.whitecell = {
  make(v, f) {
    kit(); const g = new THREE.Group(), body = new THREE.Group(), lumps = [], lobes = [];
    for (let i = 0; i < LUMPS; i++) { const m = new THREE.Mesh(geo, skin); m.castShadow = true; m.receiveShadow = true; body.add(m); lumps.push(m); }
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(geo, core); body.add(m); lobes.push(m); }
    // What it opens: a dark mouth and four soft arms round it.
    const maw = new THREE.Mesh(geo, core), arms = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(geo, skin); m.castShadow = true; body.add(m); return m; }); body.add(maw);
    g.add(body); return { g, body, lumps, lobes, maw, arms, gape: 0, parts: [...lumps, ...lobes], low: 1, long: 0, face: f.dir || 1, open: 0, wob: 0, x: f.x };
  },
  update(v, f, o, dt) {
    const S = f.st, t = v.t, hid = S === 'lie' || S === 'hush', D = v.draw, leap = S === 'leap', near = clamp(1 - (Math.abs(v.run.p.x - f.x) - 5) / 4, 0, 1);
    v.place(o.g, f.x, f.y, .1);
    o.low = damp(o.low, hid ? 1 : S === 'dig' ? clamp(f.stT / .5, 0, 1) : 0, hid ? 14 : 9, dt); o.long = damp(o.long, leap ? 1 : S === 'flow' ? .45 : 0, 13, dt); o.face = damp(o.face, f.dir || 1, 12, dt);
    o.wob = damp(o.wob, S === 'bare' ? 1 : leap ? .3 : .12, 6, dt);
    const F = o.face < 0 ? -1 : 1, breath = hid && S === 'lie' ? Math.max(0, Math.sin((f.breath / BREATHS) * Math.PI * 2)) * .04 : S === 'hush' ? Math.sin(t * 70) * .012 : 0;
    const w = 1 + o.low * .3 + o.long * .5, h = (1 - o.low * .62 - o.long * .28) * (S === 'bare' ? clamp(.5 + f.stT * .7, .5, 1) : 1) + breath, tilt = leap ? Math.atan2(f.vy, Math.abs(f.vx)) * .8 : 0;
    o.body.rotation.z = damp(o.body.rotation.z, tilt * F, 14, dt); o.body.position.y = leap ? .45 : 0;
    // Five lumps in a row, big in the middle, always sliding a little.
    o.lumps.forEach((m, i) => {
      const u = i / (LUMPS - 1) * 2 - 1, slide = Math.sin(t * (2.2 + i * .37) + i * 1.9) * .09 * o.wob + (S === 'flow' ? Math.sin(t * 11 - i * 1.25) * .11 : 0), r = (.62 - Math.abs(u) * .26) * (1 + slide), x = u * .78 * w * F + slide * .3;
      m.position.set(x, (leap ? 0 : r * h * .62) + (S === 'flow' ? Math.max(0, Math.sin(t * 11 - i * 1.25)) * .12 : 0), Math.sin(i * 2.4) * .16); m.scale.set(r * (1.05 + o.long * .35), r * h * 1.02, r * 1.05);
    });
    // The heart. Loose inside it; pressed to the front when it means it.
    const show = hid ? near * (S === 'hush' ? 1 : .55) : 1 - o.gape * .1, fwd = leap ? 1.42 : hid ? .42 : .2;
    o.lobes.forEach((m, i) => { const a = i * 2.094 + t * (hid ? .3 : 1.6), q = hid ? .17 : .2; m.visible = show > .08; m.position.set((fwd + Math.cos(a) * q * (leap ? .3 : 1)) * F, .34 * h + .2 * (leap ? 0 : 1) * h + Math.sin(a) * q * .8 * (hid ? .5 : 1), (leap ? .3 : .5) + .06 * Math.sin(a)); m.scale.setScalar(.115 * show * (S === 'hush' ? 1.25 : 1)); });
    o.gape = damp(o.gape, leap ? 1 : S === 'bare' ? .28 : S === 'flow' ? .2 : 0, leap ? 16 : 7, dt);
    const G = o.gape, mx = (.98 + o.long * .42) * F, my = .36 * h; o.maw.visible = G > .3; o.maw.position.set(mx + .02 * F, my, .1); o.maw.scale.set(.16 + G * .1, .12 + G * .4, .2 + G * .3);
    o.arms.forEach((m, i) => { const a = .5 + i * 1.571 + Math.sin(t * 5 + i * 2) * .15, len = .16 + G * .62, up = Math.sin(a), out = .1 + G * .42, bend = up * (.3 + .5 * G - (leap ? clamp(f.stT * 1.6, 0, .9) : 0)); m.visible = G > .05; m.position.set(mx + F * len * .55, my + up * out + bend * len * .3, .1 + Math.cos(a) * out * .8); m.rotation.set(0, 0, bend * F); m.scale.set(len, .1 + G * .05, .12 + G * .04); });
    flash(o.g, f);
    // Hold your breath: its own stops, and the three lobes light.
    if (S === 'hush') { const u = clamp(f.stT / .55, 0, 1); D.sprite(STAR, f.x + F * .42, f.y + .3, .14 + u * .34, [2.2, 1.2, .35], u * .9, .7, t * 5); D.glow(f.x + F * .42, f.y + .3, .7, [1.7, .8, .2], u * .5, .6); if (Math.random() < .5) v.fx.smoke(f.x + (Math.random() - .5) * 1.8, f.y + .3, 1, [.82, .89, 1], .5, { w: .1, op: .6, life: .3 }); }
    if (leap) { D.streak(f.x - f.vx * .1, f.y + .45 - f.vy * .1, f.x, f.y + .45, .03, .42, [.55, .62, .78], .5, -.1); if (Math.random() < .7) v.fx.smoke(f.x, f.y + .4, 1, [.85, .92, 1], .8, { w: .22, op: .6, life: .45 }); }
    if (S === 'bare' && Math.random() < .12) v.fx.smoke(f.x + F * .6, f.y + .5, 1, BREATH, .5, { vx: F, vy: .8, w: .2, op: .45, life: .6 });
    if (S === 'flow' && Math.random() < .4) v.fx.smoke(f.x - F * .7, f.y + .1, 1, [.82, .89, 1], .6, { w: .14, op: .5, life: .35 });
  },
};
// The breath. Big enough to see across the screen, warm enough to rise.
when('whiteBreath', (v, e, run, fx) => { for (let i = 0; i < 5; i++) fx.smoke(e.x, e.y + i * .05, 1, BREATH, .5, { vx: (e.f.dir || 1) * (.5 + i * .16), vy: .7 + i * .22, w: .2 + i * .07, op: .8, life: 1.15 }); });
when('whiteHush', (v, e, run, fx) => { fx.ring(fx.at(e.x, e.y, .2), 1.5, .3, [1.8, 1, .3], .4, .5); });
when('whiteLeap', (v, e, run, fx, cam) => { fx.smoke(e.x, e.y, 16, [.85, .92, 1], 5, { w: .4, op: .75, life: .6 }); fx.burst(e.x, e.y, 12, [1.4, 1.6, 2], 8, { life: .35 }); cam.shake(.1, Math.hypot(e.x - run.p.x, e.y - run.p.y)); });
when('whiteFound', (v, e, run, fx) => { fx.smoke(e.x, e.y, 14, [.85, .92, 1], 4, { w: .35, op: .7, life: .6 }); fx.flash(fx.at(e.x, e.y, .5), 1, [1.8, 2, 2.4], .08); });
when('whiteSplat', (v, e, run, fx) => { fx.smoke(e.x, e.y + .1, 9, [.85, .92, 1], 3, { w: .3, op: .6, life: .5 }); });
