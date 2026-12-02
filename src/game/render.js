import { JERSEY_COLORS } from '../constants.js';
import { FIELD_H } from './engine.js';

export const W = 960;
export const H = 540;
export const XS = 16; // pixels per yard horizontally
export const YS = 8;  // pixels per yard vertically (squashed retro perspective)
export const TOP = 88;
const FONT = '"Press Start 2P", monospace';

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.max(0, Math.min(255, Math.round(r + amt)));
  g = Math.max(0, Math.min(255, Math.round(g + amt)));
  b = Math.max(0, Math.min(255, Math.round(b + amt)));
  return `rgb(${r},${g},${b})`;
}

export class Renderer {
  constructor(canvas, { smooth = false } = {}) {
    this.c = canvas;
    canvas.width = W;
    canvas.height = H;
    this.x = canvas.getContext('2d');
    this.x.imageSmoothingEnabled = false;
    this.smooth = smooth;
    this.camX = 40;
    this.disp = null;
    this.dball = null;
    this.time = 0;
  }

  toScreen(x, y) { return { sx: (x - this.camX) * XS + W / 2, sy: TOP + y * YS }; }
  toField(sx, sy) { return { x: (sx - W / 2) / XS + this.camX, y: (sy - TOP) / YS }; }

  // Screen position of player i (feet)
  playerScreen(i) {
    if (!this.disp || !this.disp[i]) return null;
    return this.toScreen(this.disp[i][0], this.disp[i][1]);
  }

  render(s, view, dt) {
    this.time += dt;
    const ctx = this.x;
    if (!s) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      this.text('CONNECTING...', W / 2, H / 2, 16, '#fff');
      return;
    }
    // Smooth positions (used for the remote player)
    const k = this.smooth ? Math.min(1, dt * 14) : 1;
    if (!this.disp || this.disp.length !== s.p.length) this.disp = s.p.map((p) => [...p]);
    else {
      for (let i = 0; i < s.p.length; i++) {
        const d = this.disp[i], p = s.p[i];
        if (Math.hypot(p[0] - d[0], p[1] - d[1]) > 6) { this.disp[i] = [...p]; continue; }
        d[0] += (p[0] - d[0]) * k; d[1] += (p[1] - d[1]) * k; d[2] = p[2]; d[3] = p[3]; d[4] = p[4];
      }
    }
    if (!this.dball || Math.hypot(s.b.x - this.dball.x, s.b.y - this.dball.y) > 8) this.dball = { ...s.b };
    else {
      this.dball.x += (s.b.x - this.dball.x) * k;
      this.dball.y += (s.b.y - this.dball.y) * k;
      this.dball.h += (s.b.h - this.dball.h) * k;
      Object.assign(this.dball, { st: s.b.st, c: s.b.c, tx: s.b.tx, ty: s.b.ty });
    }

    // Camera
    let target = s.lx + 8;
    if (s.ph === 'live' || s.ph === 'dead') {
      target = this.dball.st === 'held' && this.disp[this.dball.c] ? this.disp[this.dball.c][0] + 6 : this.dball.x + 4;
    }
    target = Math.max(30, Math.min(90, target));
    this.camX += (target - this.camX) * Math.min(1, dt * 4);

    const offColor = JERSEY_COLORS[s.t[s.o].color];
    const def = s.o === 'A' ? 'B' : 'A';
    const defColor = JERSEY_COLORS[s.t[def].color];
    const me = view.me;
    const iAmOffense = me === s.o;

    this.drawField(offColor, defColor, s);

    const showPlay = ['presnap', 'live', 'dead', 'fourth'].includes(s.ph);
    if (showPlay) {
      // Line of scrimmage and first-down line
      this.vline(s.lx, '#3fa9ff', 3);
      const fd = s.lx + s.tg;
      if (fd < 110) this.vline(fd, '#ffe14d', 3);

      // Routes (offense only, before the snap)
      if (s.rt && iAmOffense && s.ph === 'presnap') {
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        for (let r = 0; r < s.rt.length; r++) {
          const route = s.rt[r];
          if (!route) continue;
          const p0 = this.disp[r + 1];
          ctx.beginPath();
          let a = this.toScreen(p0[0], p0[1]);
          ctx.moveTo(a.sx, a.sy - 6);
          for (const [x, y] of route) { a = this.toScreen(x, y); ctx.lineTo(a.sx, a.sy - 6); }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Shadows + players sorted by y
      const order = s.p.map((_, i) => i).sort((a, b) => this.disp[a][1] - this.disp[b][1]);
      const t = this.time;
      // Highlights under players
      if (s.ph === 'presnap') {
        const rb = this.playerScreen(1);
        const pulse = 0.5 + 0.5 * Math.sin(t * 6);
        this.ring(rb.sx, rb.sy, 15, 7, `rgba(30,136,229,${0.45 + 0.35 * pulse})`, '#64b5f6');
        if (iAmOffense) {
          const qb = this.playerScreen(0);
          this.ring(qb.sx, qb.sy, 14, 6, 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.7)');
        }
      }
      if (s.cd >= 0 && this.disp[s.cd]) {
        const p = this.playerScreen(s.cd);
        this.ring(p.sx, p.sy, 15, 7, 'rgba(255,225,77,0.35)', '#ffe14d');
      }
      for (const i of order) {
        const p = this.disp[i];
        const off = i < 7;
        const sc = this.toScreen(p[0], p[1]);
        const moving = Math.hypot(p[2], p[3]) > 0.5;
        this.drawPlayer(sc.sx, sc.sy, off ? offColor : defColor, off ? 1 : -1, moving, t + i * 0.37, p[4]);
      }
      // Labels
      if (s.ph === 'presnap' && iAmOffense) {
        const rb = this.playerScreen(1), qb = this.playerScreen(0);
        this.text('PASS', qb.sx, qb.sy - 36, 8, '#fff');
        this.text('RUN', rb.sx, rb.sy + 18, 8, '#64b5f6');
      }
      if (s.cd >= 0 && this.disp[s.cd] && me !== s.o) {
        const p = this.playerScreen(s.cd);
        this.arrow(p.sx, p.sy - 40, '#ffe14d');
      }
      if (this.dball.st === 'held' && s.ph === 'live' && iAmOffense) {
        const p = this.playerScreen(this.dball.c);
        if (p) this.arrow(p.sx, p.sy - 40, '#ffe14d');
      }

      this.drawBall();

      // Aim
      const aim = iAmOffense && view.localAim ? view.localAim : s.aim;
      if (aim && this.dball.st === 'held' && this.dball.c === 0) {
        const qb = this.disp[0];
        const tx = Math.min(119.5, qb[0] + 4 + aim.power * 51);
        const ty = Math.max(0.5, Math.min(FIELD_H - 0.5, qb[1] + aim.dy));
        this.drawAim(qb[0], qb[1], tx, ty, aim.power);
      }
    }

    this.drawHUD(s, me);

    // Banner
    if (s.m) {
      this.text(s.m, W / 2, TOP + 150, s.m.length > 14 ? 26 : 34, '#ffe14d', true);
      if (s.ms) this.text(s.ms, W / 2, TOP + 192, 14, '#fff', true);
    }

    // Help line
    ctx.fillStyle = '#000';
    ctx.fillRect(0, H - 26, W, 26);
    this.text(this.helpText(s, me), W / 2, H - 9, 9, '#bbb');
  }

  helpText(s, me) {
    const off = me === s.o;
    if (s.ph === 'presnap') return off ? 'CLICK THE BLUE RB TO RUN  ·  CLICK + HOLD THE QB AND DRAG BACK TO PASS' : 'PRESS Q TO CONTROL A DEFENDER (AGAIN TO SWITCH)  ·  WASD TO MOVE';
    if (s.ph === 'live') {
      if (off) {
        if (s.b.st === 'held' && s.b.c === 0 && s.ty === 'pass') return 'DRAG LEFT = POWER  ·  MOUSE UP/DOWN = AIM  ·  RELEASE = THROW  ·  WASD = MOVE QB';
        return 'WASD TO RUN';
      }
      return 'Q = CONTROL / SWITCH DEFENDER  ·  WASD = MOVE  ·  RUN INTO THE BALL CARRIER TO TACKLE';
    }
    return '';
  }

  // ------------------------------------------------------------ field
  drawField(offColor, defColor, s) {
    const ctx = this.x;
    ctx.fillStyle = '#163d16';
    ctx.fillRect(0, 0, W, H);
    const fh = FIELD_H * YS;
    const left = Math.floor(this.camX - W / 2 / XS) - 1;
    const right = Math.ceil(this.camX + W / 2 / XS) + 1;
    for (let x = Math.max(0, Math.floor(left / 5) * 5); x < Math.min(120, right); x += 5) {
      const a = this.toScreen(x, 0);
      let col = (x / 5) % 2 === 0 ? '#3c8f3c' : '#358535';
      if (x < 10) col = shade(offColor, -60);
      if (x >= 110) col = shade(defColor, -60);
      ctx.fillStyle = col;
      ctx.fillRect(Math.floor(a.sx), TOP, Math.ceil(5 * XS) + 1, fh);
    }
    // Endzone names
    ctx.save();
    for (const [x0, team] of [[5, s.o], [115, s.o === 'A' ? 'B' : 'A']]) {
      const a = this.toScreen(x0, FIELD_H / 2);
      if (a.sx < -60 || a.sx > W + 60) continue;
      ctx.save();
      ctx.translate(a.sx, a.sy);
      ctx.rotate(x0 < 60 ? -Math.PI / 2 : Math.PI / 2);
      ctx.globalAlpha = 0.55;
      this.text(s.t[team].name.toUpperCase().slice(0, 14), 0, 8, 20, '#fff');
      ctx.restore();
    }
    ctx.restore();
    // Yard lines
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let x = 10; x <= 110; x += 5) {
      if (x < left || x > right) continue;
      const a = this.toScreen(x, 0);
      ctx.fillRect(Math.round(a.sx) - 1, TOP, x === 10 || x === 110 ? 4 : 2, fh);
    }
    // Hash marks
    for (let x = 10; x <= 110; x++) {
      if (x < left || x > right || x % 5 === 0) continue;
      for (const y of [0.3, 18.5, 34.8, FIELD_H - 0.9]) {
        const a = this.toScreen(x, y);
        ctx.fillRect(Math.round(a.sx), a.sy, 2, 5);
      }
    }
    // Numbers
    for (let x = 20; x <= 100; x += 10) {
      if (x < left || x > right) continue;
      const n = x <= 60 ? x - 10 : 110 - x;
      for (const y of [7, FIELD_H - 5]) {
        const a = this.toScreen(x, y);
        ctx.globalAlpha = 0.8;
        this.text(String(n), a.sx, a.sy, 16, '#fff');
        ctx.globalAlpha = 1;
      }
    }
    // Sidelines
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, TOP - 3, W, 3);
    ctx.fillRect(0, TOP + fh, W, 3);
  }

  vline(x, color, w) {
    const a = this.toScreen(x, 0);
    this.x.fillStyle = color;
    this.x.globalAlpha = 0.8;
    this.x.fillRect(Math.round(a.sx) - 1, TOP, w, FIELD_H * YS);
    this.x.globalAlpha = 1;
  }

  ring(sx, sy, rx, ry, fill, stroke) {
    const ctx = this.x;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  arrow(sx, sy, color) {
    const ctx = this.x;
    const bob = Math.sin(this.time * 8) * 2;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy - 8 + bob);
    ctx.lineTo(sx + 6, sy - 8 + bob);
    ctx.lineTo(sx, sy + bob);
    ctx.fill();
  }

  drawPlayer(sx, sy, color, facing, moving, t, stunned) {
    const ctx = this.x;
    sx = Math.round(sx); sy = Math.round(sy);
    const isWhite = color === JERSEY_COLORS.white;
    const outline = isWhite ? '#777' : shade(color, -70);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    if (stunned) {
      // knocked down: lying flat
      ctx.fillStyle = outline; ctx.fillRect(sx - 11, sy - 7, 22, 8);
      ctx.fillStyle = color; ctx.fillRect(sx - 10, sy - 6, 14, 6);
      ctx.fillStyle = color; ctx.fillRect(sx + 4, sy - 7, 7, 7);
      return;
    }
    const step = moving ? (Math.floor(t * 10) % 2 === 0 ? 2 : -2) : 0;
    const pants = isWhite ? '#5a5a5a' : '#e8e8e8';
    // legs
    ctx.fillStyle = pants;
    ctx.fillRect(sx - 5, sy - 8 + Math.max(0, step), 4, 8 - Math.max(0, step));
    ctx.fillRect(sx + 1, sy - 8 + Math.max(0, -step), 4, 8 - Math.max(0, -step));
    ctx.fillStyle = '#111';
    ctx.fillRect(sx - 5 + (step > 0 ? facing : 0), sy - 2, 4, 2);
    ctx.fillRect(sx + 1 + (step < 0 ? facing : 0), sy - 2, 4, 2);
    // body
    ctx.fillStyle = outline;
    ctx.fillRect(sx - 7, sy - 20, 14, 13);
    ctx.fillStyle = color;
    ctx.fillRect(sx - 6, sy - 19, 12, 11);
    // stripe
    ctx.fillStyle = isWhite ? '#bbb' : shade(color, 45);
    ctx.fillRect(sx - 6, sy - 14, 12, 2);
    // arms
    ctx.fillStyle = color;
    ctx.fillRect(sx - 9, sy - 18 + (moving ? -step / 2 : 0), 3, 7);
    ctx.fillRect(sx + 6, sy - 18 + (moving ? step / 2 : 0), 3, 7);
    // helmet
    ctx.fillStyle = outline;
    ctx.fillRect(sx - 5, sy - 29, 10, 10);
    ctx.fillStyle = color;
    ctx.fillRect(sx - 4, sy - 28, 8, 8);
    ctx.fillStyle = '#fff';
    ctx.fillRect(sx - 1, sy - 28, 2, 8);
    // facemask
    ctx.fillStyle = '#9e9e9e';
    ctx.fillRect(facing > 0 ? sx + 4 : sx - 6, sy - 25, 2, 5);
  }

  drawBall() {
    const b = this.dball;
    if (!b || b.st === 'none') return;
    const ctx = this.x;
    if (b.st === 'held') {
      const p = this.playerScreen(b.c);
      if (!p) return;
      this.football(p.sx + 6, p.sy - 14, 0);
      return;
    }
    const g = this.toScreen(b.x, b.y);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(g.sx, g.sy, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // target marker
    const tg = this.toScreen(b.tx, b.ty);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(tg.sx, tg.sy, 12, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    this.football(g.sx, g.sy - b.h * 10, this.time * 12);
  }

  football(sx, sy, spin) {
    const ctx = this.x;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(spin) * 0.3);
    ctx.fillStyle = '#7b3f12';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-2, -0.5, 4, 1);
    ctx.restore();
  }

  drawAim(qx, qy, tx, ty, power) {
    const ctx = this.x;
    const a = this.toScreen(qx, qy), b = this.toScreen(tx, ty);
    const len = Math.hypot(tx - qx, ty - qy);
    const apex = 1 + len * 0.09;
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const f = i / 24;
      const x = a.sx + (b.sx - a.sx) * f;
      const y = a.sy + (b.sy - a.sy) * f - (1.2 + 4 * apex * f * (1 - f)) * 10;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
    this.ring(b.sx, b.sy, 14, 7, 'rgba(255,225,77,0.25)', '#ffe14d');
    // power meter
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(a.sx - 22, a.sy + 8, 44, 7);
    ctx.fillStyle = power > 0.85 ? '#ff5252' : '#ffe14d';
    ctx.fillRect(a.sx - 21, a.sy + 9, 42 * power, 5);
  }

  // ------------------------------------------------------------ HUD
  drawHUD(s, me) {
    const ctx = this.x;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, TOP - 4);
    for (const [side, x, align] of [['A', 20, 'left'], ['B', W - 20, 'right']]) {
      const team = s.t[side];
      const col = JERSEY_COLORS[team.color];
      const bx = align === 'left' ? x : x - 26;
      ctx.fillStyle = col === JERSEY_COLORS.black ? '#444' : col;
      ctx.fillRect(bx, 14, 26, 26);
      if (col === JERSEY_COLORS.black) { ctx.fillStyle = col; ctx.fillRect(bx + 2, 16, 22, 22); }
      const nameX = align === 'left' ? x + 36 : x - 36;
      const label = team.name.toUpperCase().slice(0, 14) + (side === me ? ' (YOU)' : '');
      this.text(label, nameX, 26, 9, '#fff', false, align);
      this.text(String(s.s[side]), nameX, 50, 20, '#fff', false, align);
      if (s.o === side && ['presnap', 'live', 'dead', 'fourth'].includes(s.ph)) {
        this.text('● BALL', nameX, 72, 8, '#ffe14d', false, align);
      }
    }
    const mm = Math.floor(s.c / 60), ss = Math.floor(s.c % 60);
    const clock = `${mm}:${String(ss).padStart(2, '0')}`;
    this.text(`${s.h === 1 ? '1ST' : '2ND'} HALF  ${clock}`, W / 2, 24, 12, '#fff');
    if (['presnap', 'live', 'dead', 'fourth'].includes(s.ph)) {
      const ord = ['', '1ST', '2ND', '3RD', '4TH'][Math.min(4, s.dn)] || '4TH';
      const goal = s.tg >= 100 - s.los - 0.01;
      const spot = s.los < 50 ? `OWN ${Math.round(s.los)}` : s.los === 50 ? 'MIDFIELD' : `OPP ${Math.round(100 - s.los)}`;
      this.text(`${ord} & ${goal ? 'GOAL' : Math.ceil(s.tg)}  ·  ${spot}`, W / 2, 48, 10, '#ffe14d');
      if (s.ph === 'presnap') this.text(`PLAY CLOCK ${s.pc}`, W / 2, 70, 8, s.pc <= 5 ? '#ff5252' : '#888');
    }
  }

  text(str, x, y, size, color, outline = false, align = 'center') {
    const ctx = this.x;
    ctx.font = `${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    if (outline) {
      ctx.lineWidth = Math.max(3, size / 4);
      ctx.strokeStyle = '#000';
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
}
