import { hypot } from './math.js';

const KEYS = {
  KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd',
  Space: 'jump', KeyK: 'jump', KeyZ: 'jump', KeyX: 'fire', KeyJ: 'fire', KeyC: 'dash', KeyL: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
  KeyE: 'purge', KeyQ: 'purge', KeyV: 'purge', KeyI: 'purge',
};
const ACTS = ['jump', 'fire', 'dash', 'purge'];
const MENU = ['Enter', 'Escape', 'Backspace', 'KeyP', 'KeyR', 'KeyM', 'KeyF'];
// Keys only someone playing without the mouse would reach for.
const KEYS_ONLY = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyX', 'KeyZ', 'KeyC', 'KeyV', 'KeyJ', 'KeyK', 'KeyL', 'KeyI'];

// Four ways to play: 'mouse' (with WASD), 'keys', 'pad' and 'touch'. scheme is
// whichever was last played with; every prompt on screen follows it. Walking a menu
// with the arrows says nothing about how you play, so it changes nothing.
export class Input {
  constructor(el) {
    this.down = new Set(); this.taps = new Set(); this.tapped = 0;   // taps: went down since the last read, even if already up again
    this.mouse = { x: 0, y: 0, on: false, far: 0, t: 0 }; this.menu = []; this.any = false; this.buttons = 0;
    this.stale = new Set(); this.fresh = false; this.touch = null; this.pads = []; this.prev = {}; this.stick = null; this.padKind = 'xb'; this.low = 0; this.owed = this.shot = false;
    this.scheme = matchMedia?.('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches ? 'touch' : 'mouse';
    this.desk = 'mouse';   // which of the two keyboard schemes to go back to from a pad or a touch
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (KEYS[e.code] || MENU.includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code); this.taps.add(e.code); this.menu.push(e.code); this.any = true;
      if (!this.playing) { if (this.scheme !== 'keys') this.scheme = this.desk; }
      else if (KEYS_ONLY.includes(e.code)) { this.mouse.on = false; this.scheme = this.desk = 'keys'; }
      else if (KEYS[e.code] && this.scheme !== 'mouse') this.scheme = this.desk = this.mouse.on ? 'mouse' : 'keys';
    });
    addEventListener('keyup', e => { this.down.delete(e.code); this.stale.delete(e.code); });
    addEventListener('blur', () => this.flush());
    document.addEventListener('visibilitychange', () => this.flush());
    addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const m = this.mouse, d = Math.abs(e.clientX - m.x) + Math.abs(e.clientY - m.y); m.x = e.clientX; m.y = e.clientY;
      // A nudged desk is not a change of mind: it takes a real move to leave the keys.
      if (e.timeStamp - m.t > 260) m.far = 0;
      m.t = e.timeStamp; m.far += d;
      if (!this.playing) { if (this.scheme === 'pad' && m.far > 60) this.scheme = this.desk; }
      else if (m.on || m.far > (this.scheme === 'mouse' ? 2 : 60)) { m.on = true; this.scheme = this.desk = 'mouse'; }
    });
    addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') return;
      const m = this.mouse; m.x = e.clientX; m.y = e.clientY; this.any = true;
      if (this.playing) { m.on = true; this.scheme = this.desk = 'mouse'; } else if (this.scheme !== 'keys') this.scheme = this.desk;
      if (e.target !== el) return;
      this.buttons |= 1 << e.button; this.tapped |= 1 << e.button;
      if (e.button === 0) this.menu.push('Click');
    });
    addEventListener('pointerup', e => { if (e.pointerType !== 'touch') this.buttons &= ~(1 << e.button); });
    addEventListener('contextmenu', e => e.preventDefault());
  }
  // Let go of everything: focus left, or a menu opened over the game.
  flush() { this.down.clear(); this.taps.clear(); this.stale.clear(); this.buttons = this.tapped = 0; this.touch?.release(); }
  has(k) { for (const s of [this.down, this.taps]) for (const c of s) if (KEYS[c] === k && !(this.stale.has(c) && ACTS.includes(k))) return true; return false; }

  // Reads the pads once a frame, menus included, and turns presses into menu keys.
  poll() {
    this.pads = [];
    for (const g of navigator.getGamepads?.() || []) {
      if (!g || !g.connected) continue;
      const ax = i => (Math.abs(g.axes[i] || 0) > .28 ? g.axes[i] : 0), prev = (this.prev[g.index] ||= []);
      if (g.buttons.some(q => q.pressed) || ax(0) || ax(1) || ax(2) || ax(3)) { this.scheme = 'pad'; this.mouse.on = false; this.padKind = /054c|dual ?s|playstation/i.test(g.id) ? 'ps' : 'xb'; }
      if (this.scheme !== 'pad') continue;
      this.pads.push({ g, ax });
      g.buttons.forEach((q, i) => { if (q.pressed && !prev[i]) { this.menu.push('Pad' + i); this.any = true; } prev[i] = q.pressed; if (!q.pressed) this.stale.delete('Pad' + i); });
      // The stick walks menus too: once per push, then repeats.
      const x = Math.abs(g.axes[0]) > .6 ? Math.sign(g.axes[0]) : 0, y = Math.abs(g.axes[1]) > .6 ? Math.sign(g.axes[1]) : 0, way = y ? (y > 0 ? 'Pad13' : 'Pad12') : x ? (x > 0 ? 'Pad15' : 'Pad14') : null, now = performance.now();
      if (!way) this.stick = null;
      else if (this.stick?.way !== way) { this.stick = { way, t: now + 380 }; this.menu.push('Stick' + way.slice(3)); }
      else if (now > this.stick.t) { this.stick.t = now + 130; this.menu.push('Stick' + way.slice(3)); }
    }
  }
  // shoulder: RIG's shoulder in screen pixels, for mouse aim. p: RIG.
  read(shoulder, p) {
    const o = { x: (this.has('r') ? 1 : 0) - (this.has('l') ? 1 : 0), y: (this.has('u') ? 1 : 0) - (this.has('d') ? 1 : 0), jump: this.has('jump'), fire: this.has('fire'), dash: this.has('dash'), purge: this.has('purge'), aim: null, keys: true };   // keys: the directions are exact, a corner is all he can say
    const m = this.buttons | this.tapped; if (m & 1) o.fire = true; if (m & 4) o.dash = true;
    this.taps.clear(); this.tapped = 0; this.fresh = this.playing = true;
    if (this.mouse.on && shoulder) { const x = this.mouse.x - shoulder.x, y = shoulder.y - this.mouse.y; if (hypot(x, y) > 8 && !this.under(o, p)) o.aim = { x, y }; }
    for (const { g, ax } of this.pads) {
      const b = i => !!g.buttons[i]?.pressed && !(i < 8 && this.stale.has('Pad' + i));
      const x = ax(0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), y = -ax(1) + (b(12) ? 1 : 0) - (b(13) ? 1 : 0);
      if (x || y) { o.x = x; o.y = y; o.keys = !ax(0) && !ax(1); }   // the cross on a pad is four keys
      o.jump ||= b(0); o.dash ||= b(1) || b(6); o.fire ||= b(2) || b(7); o.purge ||= b(3) || b(4);
      if (hypot(ax(2), ax(3)) > .35) { o.aim = { x: ax(2), y: -ax(3) }; o.fire = true; }
    }
    if (this.touch && this.scheme === 'touch') { o.keys = false; this.touch.read(o); }
    return o;
  }
  // Straight down is a long way for a pointer, longest on a trackpad. So in the air S alone points the rifle down,
  // wherever it points. Not with an S from the floor, that's for dropping through, unless he jumped with it; not
  // in a dive; and not with a mere tap, that takes a ring.
  under(o, p) {
    const now = performance.now(), air = p?.st === 'air' && !p.dive;
    if (!(o.y < 0)) this.low = 0; else if (!air) this.low = -1; else if (this.low === 0 || this.low < 0 && p.vy > 5) this.low = now;
    const down = air && !o.x && this.low > 0, held = now - this.low, was = this.shot; this.shot = o.fire;
    // The rifle is down before the first shot leaves it, or a slow gun's only one goes where the pointer is. A press that
    // comes with the S waits a tenth of a second for that, and isn't lost if it's a tap.
    if (down && held < 110) { if (o.fire && !was || this.owed) { this.owed = true; this.shot = o.fire = false; } } else if (this.owed) { this.owed = false; o.fire = true; }
    return down && held > 70;
  }
  take() {
    this.playing = this.fresh; this.poll();
    // Nobody was playing last frame, so whatever is down was meant for a menu: it
    // doesn't jump or fire until it has been let go. Directions carry straight on.
    if (!this.fresh) { this.taps.clear(); this.tapped = 0; if (this.touch) this.touch.taps = {}; for (const c of this.down) this.stale.add(c); for (const { g } of this.pads) g.buttons.forEach((q, i) => { if (q.pressed) this.stale.add('Pad' + i); }); }
    this.fresh = false;
    const m = this.menu; this.menu = []; return m;
  }
}
