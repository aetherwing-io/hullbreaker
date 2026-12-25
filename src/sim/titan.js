// The body you're standing on. It walks: every few seconds the far leg comes
// down and everything jumps. Zones, bosses and levels can lean on this clock.
export function makeTitan(level) {
  return { gait: level.gait ?? 8.5, t: (level.gait ?? 8.5) * .55, walk: level.gait !== 0, step: 0, breath: 0, breathing: level.breathing || 0, wind: 0, shiver: 0 };
}
export function stepTitan(run, dt) {
  const b = run.titan;
  if (b.walk) {
    b.t += dt;
    if (b.t >= b.gait) {
      b.t -= b.gait; b.step++;
      run.emit('footfall', { power: 1 });
      run.jolt = .35;
      for (const f of run.foes) if (f.on && f.jolt !== false) { f.vy = 5; f.on = null; f.stun = Math.max(f.stun || 0, .25); }
    }
  }
  run.jolt = Math.max(0, (run.jolt || 0) - dt);
  if (b.breathing) {
    const was = b.breath, T = b.breathing;
    b.breath = (b.breath + dt / T) % 1;
    // in 0-.4, hold, out .5-.9, hold
    const k = b.breath, s = (a, c) => Math.sin(Math.PI * Math.min(1, Math.max(0, (k - a) / (c - a))));
    b.wind = -s(0, .42) + s(.5, .92);
    if (was > k) run.emit('breath', { dir: -1 });
    if (was < .5 && k >= .5) run.emit('breath', { dir: 1 });
  }
  if (b.shiver > 0) b.shiver -= dt;
}

// Ledges on their last bolt (loose: seconds they'll hold). They shudder under
// RIG's boots, drop, and are back a few seconds later. A footfall shakes them too.
export function loosen(run, dt) {
  for (const f of run.T.loose ||= run.T.floors.filter(q => q.loose)) {
    if (f.gone > 0) { f.fall = (f.fall || 0) + dt; f.gone -= dt; if (f.gone <= 0 && Math.abs(run.p.y - f.y0) > 1) { f.live = true; f.wear = f.fall = 0; } else if (f.gone <= 0) f.gone = .3; continue; }
    if (run.p.on === f) { if (!f.wear) run.emit('creak', { x: (f.x0 + f.x1) / 2, y: f.y0 }); f.wear = (f.wear || 0) + dt; }
    else if (f.wear) f.wear = Math.max(0, f.wear - dt * .25);
    if (f.wear > f.loose) { f.live = false; f.gone = 4.5; f.fall = 0; run.emit('shear', { x: (f.x0 + f.x1) / 2, y: f.y0, w: f.x1 - f.x0 }); }
  }
}

// Moving air. level.winds = [{ box: [x0, y0, x1, y1], x, y, breath }], force in
// m/s^2 at full strength. With breath, it follows the titan's lungs: +1 out, -1 in
// (or give out/in vectors separately). RIG feels it fully in the air, a little on foot.
export function blow(run, dt) {
  const p = run.p; run.air = null;
  for (const w of run.level.winds || []) {
    const b = w.box, k = w.breath ? run.titan.wind : 1;
    const f = w.breath && k < 0 && w.in ? w.in : w.breath && k > 0 && w.out ? w.out : [w.x || 0, w.y || 0], g = w.breath && (w.in || w.out) ? Math.abs(k) : k;
    if (Math.abs(k) < .04) continue;
    const at = o => o.x > b[0] && o.x < b[2] && o.y + 1 > b[1] && o.y < b[3];
    if (at(p) && p.st !== 'dash' && p.st !== 'down' && p.st !== 'recover') {
      run.air = { x: f[0] * g, y: f[1] * g };
      const grip = p.st === 'air' ? 1 : p.st === 'ground' ? .22 : .08;
      p.vx += f[0] * g * grip * dt; if (p.st === 'air') p.vy += f[1] * g * dt;
      const cap = w.cap || 17; if (f[1] * g > 0 && p.vy > cap) p.vy = cap;
    }
    for (const q of run.foes) if (!q.part && !q.dead && q.light && at(q)) { q.vx += f[0] * g * .6 * dt; q.vy += f[1] * g * .6 * dt; }
    for (const q of run.bolts) if (q.k === 'gas' && at(q)) { q.vx += f[0] * g * .8 * dt; q.vy += f[1] * g * .8 * dt; }
    for (const q of run.pickups) if (!q.cap && at(q)) q.vx += f[0] * g * dt;
  }
}
