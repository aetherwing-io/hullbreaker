import { THREE, U } from './shared.js';
import { Post } from './post.js';
import { Materials, pending } from './materials.js';
import { Camera } from './camera.js';
import { Hull } from './hull.js';
import { Sky } from './sky.js';
import { Draw, SMOKE, GLOW, STAR, RING, LIFT, forward } from './draw.js';
import { Fx, HUE } from './fx.js';
import { RigView, sheet } from './rig.js';
import { lightOf } from './rig.light.js';
import { FoesView, VIEWS } from './foes.js';
import { preheat, HOT } from './foes/parts.js';
import { meet } from './foes/meet.js';
import './foes/all.js';
import './themes/all.js';
import './guns.js';
import { BOSS_VIEWS } from './bosses/index.js';
import { Run } from '../sim/run.js';
import { LEVELS } from '../levels/index.js';
import { drawShots, drawCells } from './shots.js';
import { gunSpec, muzzle } from '../sim/guns/index.js';
import { damp } from '../core/math.js';
import { Ending } from './ending.js';

// Extra handlers from other modules: EVENTS.name = [fn, ...]. Use when().
export { when } from './events.js';
import { EVENTS } from './events.js';
import { guard } from './load.js';

const mixc = (a, b) => a.map((v, i) => (v + b[i]) / 2);
export const gunHue = els => (els.length > 1 && els[0] !== els[1] ? mixc(HUE[els[0]], HUE[els[1]]) : HUE[els[0]]);

const BOSSES_OF = { itch: [['hand']], rash: [['macrophage']], fever: [['wyrm']], nausea: [['tenant']], tenant: [['tenant']], chills: [['hands']], hands: [['hands']], sepsis: [['face', { stage: 1 }]] };
export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = true; r.info.autoReset = true;
    this.post = new Post(r); this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#0c2630');
    this.mats = new Materials(); this.sky = new Sky(this.scene); this.draw = new Draw(this.scene); this.fx = new Fx(this.scene, this.draw, this.mats);
    this.foes = new FoesView(this.scene, this.draw, this.fx, this.mats); this.foes.hue = HUE; this.cam = new Camera(null); this.hurt = 0; this.fade = 0; this.t = 0;
    this.scaleCap = 2; this.quality = 1; this.wait = 8; this.resize(); addEventListener('resize', () => this.resize());
  }
  async load() { [this.rigSheet, this.suitSheet, this.climbSheet] = await Promise.all([sheet('rig', true), sheet('suits'), sheet('rig_climb', true)]); this.rig = new RigView(this.scene, this.rigSheet, this.draw, this.climbSheet); for (const k of ['sky_storm', 'sky_above', 'sky_fever', 'sky_dawn']) this.sky.map(k);   // painted before the first frame, not a second later
    await Promise.all(pending); }
  // Can't keep up? Draw a little smaller rather than stutter: a step down after a bad second
  // and a half, a step back up after a good while. If going up was too much, wait three times as long.
  pace(dt) {
    if (document.hidden || dt > .2) { this.late = this.seen = 0; return; }
    this.seen = (this.seen || 0) + 1; if (dt > .0215) this.late = (this.late || 0) + 1; if (this.seen < 90) return;
    const bad = this.late / this.seen, q = this.quality; this.seen = this.late = 0; this.good = bad < .03 ? (this.good || 0) + 1 : 0; let to = q;
    if (bad > .25 && q > .56) { to = q * .85; if (this.rose > 0) this.wait = Math.min(400, this.wait * 3); }   // too much too soon: next time we wait three times as long
    else if (q < 1 && this.good >= this.wait) { to = Math.min(1, q / .85); this.rose = 4; this.good = 0; }
    if (this.rose > 0) this.rose--;
    if (to !== q) { this.quality = to; this.post.part(to); console.info('drawing at', Math.round(to * 100) + '%'); }
  }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.scaleCap);
    this.r.setPixelRatio(1); this.r.setSize(Math.round(w * d), Math.round(h * d), false); this.post.size(Math.round(w * d), Math.round(h * d)); this.aspect = w / h; this.w = w; this.h = h;
  }
  enter(run, fresh) {
    this.ending?.dispose?.(); this.ending = null;
    if (this.level !== run.level.id || fresh || !this.hull) {
      if (this.hull) { this.hull.leave?.(); this.scene.remove(this.hull.group); for (const g of [this.hull.group, this.hull.front, ...this.hull.movers.map(m => m.g)]) g?.traverse(away); }   // a theme may have taken movers out of the group while they're out of sight
      // Anything a level or a boss put in the scene goes with it. Shared pools of
      // instances (casings, saws, small enemies) and `userData.keep` stay.
      this.residents ||= new Set(this.scene.children);
      for (const c of [...this.scene.children]) if (!this.residents.has(c) && !c.isInstancedMesh && !c.userData.keep) this.scene.remove(c);
      // Whatever the last level borrowed goes back: sky, fill light, camera.
      const k = this.sky; k.dome.visible = true; k.group.visible = true; k.fill.color.set('#7fd6e4'); k.fill.intensity = .9; k.key.castShadow = true; this.cam.hold = null; this.cam.free = null;
      this.hull = new Hull(run, this.mats, this); this.scene.add(this.hull.group); this.post.front = this.hull.front; this.level = run.level.id;
      this.sky.set(run.level.theme, run.path, run.level);
    } else this.hull.rebind?.(run);
    this.hull.run = run; this.hull.known = undefined; this.hull.movers = this.hull.movers.filter(m => { if (m.late) { this.hull.group.remove(m.g); m.g.traverse(o => o.geometry?.dispose()); } return !m.late; }); this.hull.movers.forEach(m => { m.o = (m.block ? run.T.blocks : run.T.floors)[m.o.id] || m.o; });
    this.draw.path = this.fx.path = run.path; this.fx.clear(); this.foes.clear(); this.boss?.dispose?.(); this.boss = null; this.cam.snap(run); this.cam.update(run, 0, this.aspect); this.fade = 0; this.hurt = 0;
    const cd = this.sky.m; this.post.final.uniforms.expo.value = cd.expo;
    if (fresh !== false) { this.warm(run); if (run.level.reveal !== false && !new URLSearchParams(location.search).has('at')) this.cam.reveal(); }
  }
  // Draw one of everything once, tiny and out of the way, so the first shot, the
  // first explosion and the first enemy don't stop the game to build a shader.
  warm(run) {
    const p = run.p, D = this.draw, fx = this.fx, r = this.r;
    this.mats.hold(r, run.level.id, run.dawn);
    for (let i = 0; i < 9; i++) D.sprite(i, p.x, p.y, .001, [0, 0, 0], .01); D.streak(p.x, p.y, p.x + .001, p.y, .001, .001, [0, 0, 0], .01); D.beam(p.x, p.y, p.x + .001, p.y, .001, [0, 0, 0], .01);
    this.m0 ||= new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4); fx.chunk.setMatrixAt(0, this.m0); fx.chunk.count = 1; fx.chunk.instanceMatrix.needsUpdate = true;
    const hot = this.warmHot ||= new THREE.Mesh(new THREE.PlaneGeometry(1e-4, 1e-4), new THREE.MeshBasicMaterial({ color: '#000' })); hot.position.copy(this.cam.look); this.scene.add(hot);
    this.hull.update(run.time, run, 0, this.cam); this.sky.update(run, this.cam, 0); lightOf(this.sky, this.cam.c, this.rig.g.position); this.rig.update(run, this.cam, 0); D.flush();
    this.post.final.uniforms.fade.value = 0; this.post.render(this.scene, this.cam.c);   // once as it is, so three knows the lights. Its very first shadows are built as if there were none
    // Everyone who could come, and what they look like when they're hit. Nobody is to see this: the picture stays black.
    guard('preheat', () => preheat(this.foes, VIEWS)); const part = guard('meet', () => meet(this.foes, run.level, this.cam, this.t, () => this.hull.update(run.time, run, 0, this.cam))); D.flush(); const cast = [];
    // And what RIG keeps for his first shot: his own light on him, the casings.
    guard('wake', () => drawShots(run, D, fx, this.t)); const asleep = []; this.rig.g.traverse(o => { if (o.isMesh && !o.visible) { asleep.push(o); o.visible = true; } }); const pools = this.scene.children.filter(o => o.isInstancedMesh && !o.count); for (const o of pools) o.count = 1;
    const hit = new THREE.Mesh(this.warmHot.geometry, HOT); hit.position.copy(this.cam.look); hit.castShadow = true; this.scene.add(hit); cast.push(hit);
    // And this level's bosses, on a throwaway copy of the game: a boss must not drop frames as it enters.
    const acts = []; for (const [k, o] of BOSSES_OF[run.level.id] || []) guard('preheat ' + k, () => { const r2 = new Run(LEVELS[run.level.id](), { seed: 1 }); r2.startBoss(k, { ...r2.level.waves?.find(w => w.boss === k), ...o }); const v = BOSS_VIEWS[k]?.make(this, r2, r2.boss); if (v) { acts.push(v); v.update?.(r2, r2.boss, 1 / 60); } });
    const all = []; this.scene.traverse(o => { if (o.frustumCulled && o.isMesh) { all.push(o); o.frustumCulled = false; } });   // the whole level, once
    this.post.render(this.scene, this.cam.c);
    for (const o of asleep) o.visible = false; for (const o of pools) o.count = 0;
    for (const o of all) o.frustumCulled = true; for (const v of acts) guard('put away a boss', () => v.dispose?.());
    for (const q of r.info.programs) if (!q.kept) { q.kept = true; q.usedTimes++; }   // three drops a shader with its last material; these stay
    for (const g of cast) this.scene.remove(g); this.scene.remove(hot); part?.(); fx.clear(); fx.chunk.count = 0;
  }
  shoulder(run) { const p = run.path.at(run.p.x, run.p.y + 1.2, 0, tmp).project(this.cam.c); return { x: (p.x * .5 + .5) * this.w, y: (-p.y * .5 + .5) * this.h }; }

  on(e, run) {
    const fx = this.fx, cam = this.cam, near = (x, y) => Math.hypot(x - run.p.x, y - run.p.y);
    this.rig.on(e);
    const F = ON[e.type]; if (F) F(this, e, run, fx, cam, near);
    for (const h of EVENTS[e.type] || []) guard('on ' + e.type, () => h(this, e, run, fx, cam, near));
    if (e.type === 'boss') { this.boss?.dispose?.(); this.boss = guard('make boss ' + e.k, () => BOSS_VIEWS[e.k]?.make(this, run, run.boss)) || null; }
  }
  frame(run, dt, mode, skip) {
    if (!run) return;
    this.t += dt; U.time.value = this.t;
    if (run.ending || run.dawn) { this.ending ||= new Ending(this, run); if (this.ending.frame(run, dt, skip)) return; } else if (this.ending) { this.ending.dispose(); this.ending = null; }   // dawn: the morning after, behind the title
    const u = this.post.final.uniforms;
    this.cam.update(run, dt, this.aspect); this.sky.update(run, this.cam, dt); this.hull.update(run.time, run, dt, this.cam);
    U.fever.value = damp(U.fever.value, Math.max(0, (run.heat - 1.6) / 2.4) * .55, 1, dt);
    const front = run.boss && this.boss?.front || 0; const him = front && run.path.at(run.p.x, run.p.y + .9, 0, this.him ||= new THREE.Vector3()); LIFT.light = false; forward(front, this.cam.c, him);
    drawShots(run, this.draw, this.fx, this.t); drawCells(run, this.draw, this.t); LIFT.by = 0;
    lightOf(this.sky, this.cam.c, this.rig.g.position);   // the light RIG stands in
    this.foes.update(run, this.cam, dt, this.t); this.rig.update(run, this.cam, dt); if (run.boss) guard('boss ' + run.boss.k, () => this.boss?.update?.(run, run.boss, dt)); if (front) { LIFT.light = true; forward(front, this.cam.c, him); } this.fx.update(dt); LIFT.by = 0;   // sparks too, but not the smoke
    if (run.tide) this.tide(run);
    this.hurt = damp(this.hurt, run.p.hp === 1 && !run.over ? .28 + .12 * Math.sin(this.t * 6) : 0, 5, dt); this.fade = damp(this.fade, run.over && run.p.stT > .9 ? 0 : 1, 7, dt);
    u.time.value = this.t; u.kick.value = this.cam.kick; u.hurt.value = this.hurt; u.fever.value = U.fever.value; u.fade.value = this.fade;
    this.draw.flush();
    if (!skip) this.post.render(this.scene, this.cam.c);
  }
  tide() {}
}
const tmp = new THREE.Vector3();
// Off the graphics card with it. The lettering too: it was painted for one level only, 23 MB a round.
const away = o => { o.geometry?.dispose(); o.skeleton?.dispose(); for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v?.isCanvasTexture) v.dispose(); };
const DUST = [.3, .26, .22], STEAM = [.5, .62, .66];

const ON = {
  ping(v, e, run, fx) { if (e.f?.k === 'lodger' || e.f?.dull) return;   // a shut shell has its own, duller answer; so do the hands
    fx.burst(e.x, e.y, 6, [2, 2.2, 2.4], 13, { a: Math.atan2(-e.vy, -e.vx), arc: 1, life: .2 }); fx.flash(fx.at(e.x, e.y, .4), .8, HUE.white, .05); },
  healFull(v, e, run, fx) { fx.ring(fx.at(e.x, e.y, .2), .8, 1.15, [.9, .9, .82], .22); },
  spark(v, e, run, fx) { fx.burst(e.x, e.y, 5, gunHue(e.els || 'R'), 9, { a: Math.atan2(e.ny, e.nx), arc: 1.1, life: .25 }); fx.flash(fx.at(e.x, e.y, .3), .5, gunHue(e.els || 'R'), .05); if (Math.random() < .4) fx.smoke(e.x, e.y, 1, DUST, 1, { w: .25, op: .35, life: .5 }); },
  fizz(v, e, run, fx) { fx.burst(e.x, e.y, 5, HUE.foe, 6, { life: .25 }); },
  stray(v, e, run, fx) { fx.stray(e.s, e.bend.x); },
  boom(v, e, run, fx, cam, near) { const c = gunHue(e.els || 'B'); fx.boom(e.x, e.y, e.r * .8, c); if (e.purge) { fx.ring(fx.at(e.x, e.y, .3), 1, 15, c, .5); fx.flash(fx.at(e.x, e.y, .5), 14, c, .14); } cam.shake(e.purge ? .75 : .18 + e.r * .06, near(e.x, e.y)); },
  break(v, e, run, fx, cam, near) { if (e.b.crust) return; const b = e.b; for (let i = 0; i < 4; i++) fx.boom(b.x0 + Math.random() * (b.x1 - b.x0), b.y0 + Math.random() * (b.y1 - b.y0), 1.2, HUE.B, { chunks: 7 }); cam.shake(.4, near(e.x, e.y)); },
  jump(v, e, run, fx) { fx.smoke(e.x, e.y + .1, 4, DUST, 2.4, { w: .3, op: .4, life: .4 }); },
  spin(v, e, run, fx) { const c = HUE.A; fx.ring(fx.at(e.x, e.y + .3, 0), .2, 1.6, c, .22, .8); fx.burst(e.x, e.y + .3, 12, c, 10, { a: -Math.PI / 2, arc: .7, life: .25 }); fx.light(fx.at(e.x, e.y, .4), c, 24, 9, .12); },
  land(v, e, run, fx) { if (e.v > 12) for (const s of [-1, 1]) fx.smoke(e.x + s * .3, e.y + .08, 3, DUST, 1.2, { vx: s * 3.4, w: .28, op: .4, life: .45 }); },
  landHard(v, e, run, fx, cam) { for (const s of [-1, 1]) fx.smoke(e.x + s * .4, e.y + .1, 7, DUST, 2, { vx: s * 5.5, w: .45, op: .5, life: .6 }); fx.burst(e.x, e.y + .1, 8, HUE.R, 8, { life: .3 }); cam.shake(.26); },
  step(v, e, run, fx) { if (Math.random() < .5) fx.smoke(e.x, e.y + .05, 1, DUST, .6, { w: .18, op: .3, life: .35 }); },
  dash(v, e, run, fx) { fx.burst(e.x, e.y, 16, HUE.A, 14, { a: Math.atan2(-e.dy, -e.dx), arc: .5, life: .28 }); fx.ring(fx.at(e.x, e.y, 0), .3, 1.9, HUE.A, .2, .9); fx.light(fx.at(e.x, e.y, .4), HUE.A, 30, 10, .16); v.cam.kick = Math.max(v.cam.kick, .3); },
  kick(v, e, run, fx) { fx.smoke(e.x, e.y, 5, DUST, 2, { vx: -e.side * 3, w: .3, op: .45, life: .4 }); fx.burst(e.x, e.y, 7, HUE.R, 7, { a: e.side > 0 ? Math.PI : 0, life: .25 }); },
  cling(v, e, run, fx) { fx.burst(e.x, e.y, 5, HUE.R, 6, { life: .22 }); },
  hurt(v, e, run, fx, cam) { fx.burst(e.x, e.y, 22, HUE.blood, 13, { life: .4 }); fx.flash(fx.at(e.x, e.y, .5), 2.6, HUE.blood, .1); cam.shake(.6); cam.kick = 1; v.hurt = 1; },
  down(v, e, run, fx, cam) { fx.boom(e.x, e.y + .8, 2.4, HUE.R); cam.shake(.9); cam.kick = 1; },
  cell(v, e, run, fx, cam) { const c = HUE[e.el], p = fx.at(e.x, e.y, .3); fx.ring(p, .3, 3.2, c, .35); fx.flash(p, 2.4, c, .1); fx.burst(e.x, e.y, 18, c, 9, { life: .5, g: 4 }); fx.light(p, c, 60, 14, .25); cam.kick = Math.max(cam.kick, .4); },
  cycle(v, e, run, fx) { fx.flash(fx.at(e.x, e.y, .3), 1.8, HUE[e.el], .1); fx.ring(fx.at(e.x, e.y, .2), .5, 1.7, HUE[e.el], .22); },
  mutate(v, e, run, fx, cam) { const p = run.p, q = fx.at(p.x, p.y + .9, .2); fx.ring(q, .4, 7, HUE.pink, .5); fx.burst(p.x, p.y + .9, 34, HUE.pink, 16, { life: .6, g: 0 }); fx.light(q, HUE.pink, 140, 20, .4); cam.kick = 1; },
  checkpoint(v, e, run, fx) { fx.ring(fx.at(e.x, e.y + 1, .2), .4, 4.5, HUE.A, .5); fx.burst(e.x, e.y + .4, 24, HUE.A, 9, { life: .7, g: -4 }); },
  footfall(v, e, run, fx, cam) { cam.shake(.42); cam.roll += .006; const p = run.p; for (let i = 0; i < 9; i++) { const x = p.x + (Math.random() - .5) * 26, y = p.y + 4 + Math.random() * 8; fx.smoke(x, y, 1, DUST, .5, { vy: -2, w: .35, op: .4, life: 1.1, d: -2.5 }); fx.spark(fx.at(x, y, -2.4), fx.dir(x, 0, -2), [.5, .35, .2], .8, .03, 18, .2); } },
  turnClank(v, e, run, fx) { for (let i = 0; i < 7; i++) { const y = e.y - 3 + i * 1.6; fx.smoke(e.x, y, 1, STEAM, 1.6, { d: -1.2, vx: (Math.random() - .5) * 5, w: .5, op: .4, life: .7 }); } fx.burst(e.x, e.y + 1, 16, HUE.R, 12, { d: -1, life: .4 }); },
  irisShot(v, e, run, fx) { fx.flash(fx.at(e.x + Math.cos(e.a) * .9, e.y + Math.sin(e.a) * .9, .4), 1.1, HUE.foe, .07); },
  creak(v, e, run, fx) { fx.smoke(e.x, e.y - .5, 4, DUST, 1, { w: .3, op: .45, life: .6, r: 1.5 }); },
  shear(v, e, run, fx, cam) { fx.burst(e.x - e.w / 2, e.y - .3, 9, HUE.R, 9, { life: .4 }); fx.burst(e.x + e.w / 2, e.y - .3, 9, HUE.R, 9, { life: .4 }); fx.smoke(e.x, e.y - .4, 8, DUST, 2, { w: .5, op: .5, r: e.w * .4 }); cam.shake(.2); },
  reel(v, e, run, fx) { fx.burst(e.x, e.y, 10, HUE.A, 8); },
  shake(v, e, run, fx, cam, near) { cam.shake(e.power, near(e.x, e.y)); },
};
