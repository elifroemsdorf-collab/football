import { W, H, YS } from './render.js';

const KEYMAP = { w: 'w', a: 'a', s: 's', d: 'd', arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd', shift: 'sh' };
// Jukes while carrying the ball: I = hurdle, J / L = spin left / right, K = slide
const JUKES = { i: 'up', j: 'left', l: 'right', k: 'down' };
const MASH_GAP_MS = 60; // fastest click rate that counts in the ball battle

// Turns keyboard and mouse into key state + "intents" for the game.
export class Input {
  constructor(canvas, renderer, getSnap, getMe) {
    this.canvas = canvas;
    this.r = renderer;
    this.getSnap = getSnap;
    this.getMe = getMe;
    this.keys = { w: false, a: false, s: false, d: false, sh: false };
    this.lastMash = 0;
    this.kickSent = 0;
    this.intents = [];
    this.drag = null;
    this.localAim = null;
    this.onKeys = null;
    this.helper = false;   // party teammate (slot 2 / 3): moves, jukes, dives and picks a defender, no team choices

    this._kd = (e) => this.key(e, true);
    this._ku = (e) => this.key(e, false);
    this._blur = () => { for (const k in this.keys) this.keys[k] = false; this.onKeys && this.onKeys(this.keys); };
    this._pd = (e) => this.down(e);
    this._pm = (e) => this.move(e);
    this._pu = (e) => this.up(e);
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    window.addEventListener('blur', this._blur);
    canvas.addEventListener('pointerdown', this._pd);
    window.addEventListener('pointermove', this._pm);
    window.addEventListener('pointerup', this._pu);
  }

  destroy() {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    window.removeEventListener('blur', this._blur);
    this.canvas.removeEventListener('pointerdown', this._pd);
    window.removeEventListener('pointermove', this._pm);
    window.removeEventListener('pointerup', this._pu);
  }

  push(intent) { this.intents.push(intent); }

  // Touch controls set the same keys the keyboard does
  setKeys(next) {
    let changed = false;
    for (const k in next) if (k in this.keys && this.keys[k] !== next[k]) { this.keys[k] = next[k]; changed = true; }
    if (changed && this.onKeys) this.onKeys({ ...this.keys });
  }
  drain() { const out = this.intents; this.intents = []; return out; }

  key(e, isDown) {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = e.key.toLowerCase();
    if (KEYMAP[k]) {
      e.preventDefault();
      const name = KEYMAP[k];
      if (this.keys[name] !== isDown) {
        this.keys[name] = isDown;
        this.onKeys && this.onKeys({ ...this.keys });
      }
    } else if (JUKES[k] && isDown && !e.repeat) {
      this.push({ type: 'juke', v: JUKES[k] });
    } else if (k === 'q' && isDown && !e.repeat) {
      this.push({ type: 'cycle' });
    } else if (k === 'e' && isDown && !e.repeat) {
      this.push({ type: 'e' }); // dive, or jump for a pass in the air
    } else if (this.helper && isDown && !e.repeat && k === ' ') {
      e.preventDefault();
      this.push({ type: 'cycle' }); // teammates: Space = the next free defender
    } else if (this.helper && 'trgf'.includes(k) && k.length === 1) {
      // timeouts, new plays, field goals and kneels belong to the party leader
    } else if (k === 't' && isDown && !e.repeat) {
      this.push({ type: 'timeout' });
    } else if (k === 'r' && isDown && !e.repeat) {
      this.push({ type: 'newplay' });
    } else if (k === 'g' && isDown && !e.repeat) {
      this.push({ type: 'fgnow' }); // kick a field goal now (any down, in range)
    } else if (k === 'f' && isDown && !e.repeat) {
      this.push({ type: 'kneel' }); // QB kneel before the snap, or a touchback in your own end zone
    } else if (k === ' ' && isDown) {
      e.preventDefault();
      if (!e.repeat) this.push({ type: 'snap' });
    }
  }

  canvasPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) * W) / rect.width, y: ((e.clientY - rect.top) * H) / rect.height };
  }

  hit(i, pos, touch = false) {
    pos = this.r.unview ? this.r.unview(pos) : pos; // the game camera is zoomed out
    const p = this.r.playerScreen(i);
    if (!p) return false;
    // Fingers are less precise than a mouse, so touches get a bigger target
    return Math.hypot(pos.x - p.sx, pos.y - (p.sy - 14)) < (touch ? 46 : 28);
  }

  down(e) {
    if (e.pointerType === 'touch') e.preventDefault();
    const s = this.getSnap();
    const me = this.getMe();
    if (!s) return;
    if (s.ph === 'battle') {
      // "Click for the Ball!" — both players mash (only counts after the countdown)
      if (!s.bt || s.bt.t < s.bt.cd || s.bt.t > s.bt.cd + s.bt.len) return;
      const now = performance.now();
      if (now - this.lastMash >= MASH_GAP_MS) { this.lastMash = now; this.push({ type: 'mash' }); this.r.mashFx(me); }
      return;
    }
    if (this.helper && (s.ph === 'kick' || (s.ph === 'live' && s.ko))) return;
    if (s.ph === 'kick') {
      if (s.kk && s.kk.side === me && !s.kk.done && this.kickSent !== s.kk.id) {
        const pos = this.r.kickPos(s);
        if (pos != null) { this.kickSent = s.kk.id; this.r.freezeKick(pos); this.push({ type: 'kick', id: s.kk.id, pos }); }
      }
      return;
    }
    if (s.ph === 'live' && s.ko && s.kp && s.kp.s === me && !s.kp.done) {
      // Kickoff power bar
      if (this.kpSent !== s.kp.id) {
        const p = this.r.kpPos(s);
        if (p != null) { this.kpSent = s.kp.id; this.r.freezeKp(p); this.push({ type: 'kpow', id: s.kp.id, pos: p }); }
      }
      return;
    }
    const pos = this.canvasPos(e);
    const touch = e.pointerType === 'touch';
    // Click a player to control him: a defender, or a chaser after a pick / on a kickoff
    if (s.ph === 'presnap' || s.ph === 'live') {
      const chasing = s.ret && s.o === me && !this.helper;
      const defending = !s.ret && s.o !== me;
      if (chasing || defending) {
        const ids = chasing ? [0, 1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12, 13];
        let best = -1, bd = 1e9;
        for (const i of ids) {
          if (!this.hit(i, pos, touch)) continue;
          const p = this.r.playerScreen(i), w = this.r.unview(pos), d = Math.hypot(w.x - p.sx, w.y - (p.sy - 14));
          if (d < bd) { bd = d; best = i; }
        }
        if (best >= 0) this.push({ type: 'pick', i: best });
        return;
      }
    }
    if (s.o !== me || this.helper) return;
    if (s.ph === 'presnap') {
      // Click the running back to run. Drag anywhere else to pass (the ball is snapped once you start dragging).
      if (this.hit(1, pos) || (touch && this.hit(1, pos, true) && !this.hit(0, pos))) { this.push({ type: 'handoff' }); return; }
      this.startDrag(pos, e.pointerId, true);
    } else if (s.ph === 'live' && s.ty === 'pass' && s.b.st === 'held' && s.b.c === 0) {
      this.startDrag(pos, e.pointerId);                // drag anywhere to throw
    }
  }

  // pending = presnap: nothing happens until the pointer actually moves (a plain click doesn't snap the ball)
  startDrag(pos, id, pending = false) {
    this.drag = { x0: pos.x, y0: pos.y, id, pending };
    if (pending) return;
    this.localAim = { power: 0, dy: 0 };
    this.push({ type: 'aimStart' });
  }

  aimFrom(e) {
    const pos = this.canvasPos(e);
    const back = this.drag.x0 - pos.x;
    const power = Math.max(0, Math.min(1, back / 240));
    // Inverted aim, like pulling back a slingshot: mouse down = throw up the field (and vice versa)
    const dy = -((pos.y - this.drag.y0) / YS) * 1.8;
    return { power, dy: Math.max(-50, Math.min(50, dy)) };
  }

  move(e) {
    if (!this.drag || e.pointerId !== this.drag.id) return; // ignore the joystick finger
    if (this.drag.pending) {
      const pos = this.canvasPos(e);
      if (Math.hypot(pos.x - this.drag.x0, pos.y - this.drag.y0) < 10) return;
      this.drag.pending = false;
      this.localAim = { power: 0, dy: 0 };
      this.push({ type: 'aimStart' });
    }
    const aim = this.aimFrom(e);
    this.localAim = aim;
    this.push({ type: 'aim', ...aim });
  }

  up(e) {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    if (this.drag.pending) { this.drag = null; return; }   // just a click: nothing
    const aim = this.aimFrom(e);
    this.drag = null;
    this.localAim = null;
    this.push({ type: 'throw', ...aim });
  }
}
