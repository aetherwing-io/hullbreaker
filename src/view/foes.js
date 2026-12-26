import { THREE } from './shared.js';
import { GLOW, ORB, STAR, RING } from './draw.js';
import { HUE } from './fx.js';
import { guard } from './load.js';
import { Wrecks } from './foes/bones.js';
import { edged, tone } from './foes/edge.js';
import { RIM } from '../levels/kit.js';
import { Doors, squeeze, free } from './foes/door.js';

// Enemy views register here: { make(view, f) -> object, update(view, f, o, dt), gone? }.
// 'part' is a piece of a boss: the boss draws it, so there's nothing to show here.
export const VIEWS = { part: { make: () => ({}), update() {} } };
export class FoesView {
  constructor(scene, draw, fx, mats) { Object.assign(this, { scene, draw, fx, mats }); this.live = new Map(); this.wrecks = new Wrecks(scene); this.doors = new Doors(this); }
  clear() { for (const [, o] of this.live) this.drop(o); this.live.clear(); this.wrecks.clear(); this.doors.clear(); }
  // Shapes are shared between all of a kind and stay. One that was made for this one alone says so (userData.own) and goes with it, its edge too.
  drop(o) { if (!o.g) return; if (o.hole) free(this, o); this.scene.remove(o.g); o.g.traverse(q => { const s = q.geometry; if (s?.userData.own) { s.userData.puffed?.dispose(); s.dispose(); } }); }
  update(run, cam, dt, t) {
    this.run = run; this.cam = cam; this.t = t; this.path = run.path;
    const seen = new Set(), rim = run.level.rim; tone(rim || RIM);
    for (const f of run.foes) {
      const V = VIEWS[f.k]; if (!V) { this.draw.glow(f.x, f.y + f.h / 2, f.w, HUE.foe, f.flash > 0 ? 2 : .8); continue; }
      if (f.dead) continue;
      // f.crumb: what's left of a dead crab has the light edge in every level.
      let o = this.live.get(f); if (!o) { o = guard('make ' + f.k, () => V.make(this, f)) || {}; if (o.g && (rim || f.crumb) && !o.twin) edged(o.g, f.friend); this.live.set(f, o); if (o.g) this.scene.add(o.g); }
      seen.add(f); if (o.g && f.lid) { squeeze(this, f, o); if (f.ghost) { o.g.visible = false; continue; } } else if (o.hole) free(this, o);   // nothing of it shows while the plate's still shut
      guard('draw ' + f.k, () => V.update(this, f, o, dt));
    }
    for (const [f, o] of this.live) if (!seen.has(f)) { // it comes apart into its own pieces, thrown along the shot that did it
      if (f.dead && !f.lost) VIEWS[f.k].gone ? VIEWS[f.k].gone(this, f, o) : this.wrecks.shatter(this, f, o);
      this.drop(o); this.live.delete(f);
    }
    this.wrecks.update(dt); guard('doors', () => this.doors.update(run, dt));
    this.bolts(run);
  }
  // Place a group in the hull frame at (x, y, d), facing out of the wall.
  place(g, x, y, d = 0) { this.path.at(x, y, d, g.position); g.rotation.set(0, this.path.heading(x), 0); }
  bolts(run) {
    const D = this.draw;
    for (const b of run.bolts) {
      const V = BOLT_VIEWS[b.k]; if (V) { V(this, b); continue; }
      const p = 1 + Math.sin(b.t * 30) * .12;
      D.sprite(ORB, b.x, b.y, b.r * 2.3 * p, [1.5, 2.6, .25], 1, .2); D.glow(b.x, b.y, b.r * 5, [.5, 1.1, .1], .5, .1);
      D.streak(b.x - b.vx * .05, b.y - b.vy * .05, b.x, b.y, .03, b.r * .8, [.8, 1.8, .15], .6, .1);
    }
  }
}
export const BOLT_VIEWS = {};
