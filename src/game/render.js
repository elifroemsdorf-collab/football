import { drawPickaxeAt, drawBmBall, drawArmor, drawBmSkin } from '../blockmine-art.js';
import { drawNySkin, drawNyBall } from '../newyear-art.js';
import { JERSEY_COLORS, MEDAL_COLORS, helmetHex, glowFor, isGrinch, GRINCH_HEX, NEON, metalFor, heroFor, HERO_BALLS, XMAS_BALLS, STYLE_BALLS, FOOD_BALLS, ROBO_BALLS, MYTH_BALLS, NY_BALLS, capeKind } from '../constants.js';
import { drawCrown } from '../crown.js';
import { drawCapeSide, drawSwordAt } from '../xmas-art.js';
import { FIELD_H, WEATHER } from './engine.js';

export const W = 960;
export const H = 540;
export const XS = 16; // pixels per yard horizontally
export const YS = 8;  // pixels per yard vertically (squashed retro perspective)
export const TOP = 88;
export const GAME_ZOOM = 0.84; // the game camera is zoomed out to 84% to show the sidelines and fans
const VIEW_TOP = 142;           // where the top sideline of the field lands on screen
const CEL_ZOOM = 3.2;           // touchdown celebration close-up (on top of GAME_ZOOM)
const SIDE_FAR = 46, SIDE_NEAR = 38, SIDE_END = 44; // grass between the field and the walls (screen px at zoom 1)
const crowdHash = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };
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
    this.kickId = 0;      // which kick the local marker belongs to
    this.kickT0 = 0;      // local time that kick's marker started
    this.kickFrozen = null;
    this.mash = [];       // click bursts for the ball battle
  }

  // ------------------------------------------------------------ kick bar timing (local, so clicks feel exact)
  kickPos(s) {
    if (!s || !s.kk || s.kk.id !== this.kickId) return null;
    if (this.kickFrozen != null) return this.kickFrozen;
    if (s.kk.done) return s.kk.pos != null ? s.kk.pos : 0;
    const u = ((performance.now() / 1000 - this.kickT0) * s.kk.spd) % 2;
    return u <= 1 ? u : 2 - u;
  }
  freezeKick(pos) { this.kickFrozen = pos; }
  // Kickoff power bar: same local timing as the kick bar
  kpPos(s) {
    if (!s || !s.kp) return null;
    if (s.kp.id !== this.kpId) { this.kpId = s.kp.id; this.kpT0 = performance.now() / 1000; this.kpFrozen = null; }
    if (s.kp.done) return s.kp.pos != null ? s.kp.pos : 0;
    if (this.kpFrozen != null) return this.kpFrozen;
    const u = ((performance.now() / 1000 - this.kpT0) * s.kp.spd) % 2;
    return u <= 1 ? u : 2 - u;
  }
  freezeKp(pos) { this.kpFrozen = pos; }
  mashFx(side) { this.mash.push({ side, t: 0.35, x: (Math.random() - 0.5) * 60 }); }

  // Match the canvas to its real size on screen (times the screen's pixel density) so the field and
  // players are drawn sharp instead of a small 960x540 picture stretched up (which looked blurry)
  fitCanvas() {
    const cw = this.c.clientWidth || W;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const tw = Math.max(320, Math.min(3200, Math.round(cw * dpr)));
    if (this.c.width !== tw) {
      this.c.width = tw;
      this.c.height = Math.round(tw * H / W);
      this.x.imageSmoothingEnabled = false;
    }
    this.k = this.c.width / W;
  }

  toScreen(x, y) { return { sx: (x - this.camX) * XS + W / 2, sy: TOP + y * YS }; }
  // Canvas position (what the mouse / finger touched) -> the unzoomed screen position used by toScreen
  unview(pos) {
    if (!this.view) return pos;
    const p = this.view.inverse().transformPoint({ x: pos.x, y: pos.y });
    return { x: p.x, y: p.y };
  }
  toField(sx, sy) { return { x: (sx - W / 2) / XS + this.camX, y: (sy - TOP) / YS }; }

  // Screen position of player i (feet)
  playerScreen(i) {
    if (!this.disp || !this.disp[i]) return null;
    return this.toScreen(this.disp[i][0], this.disp[i][1]);
  }

  render(s, view, dt) {
    this.time += dt;
    this.fitCanvas();
    const ctx = this.x;
    ctx.setTransform(this.k, 0, 0, this.k, 0, 0); // draw in 960x540 game units, shown at the screen's real resolution
    if (!s) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      this.text('CONNECTING...', W / 2, H / 2, 16, '#fff');
      return;
    }
    // Smooth positions (online guests, spectators, replays). States arrive ~7 times a second during a play, so between
    // them everyone keeps moving the way they were going (their speed is in the state), then eases to it.
    // This hides the gaps without drawing the game later than it is.
    const k = this.smooth ? Math.min(1, dt * 18) : 1;
    const nowMs = performance.now();
    if (s !== this.lastSnap) { this.lastSnap = s; this.snapAt = nowMs; }
    const age = this.smooth ? Math.min(0.2, (nowMs - (this.snapAt || nowMs)) / 1000) : 0;
    if (!this.disp || this.disp.length !== s.p.length) this.disp = s.p.map((p) => [...p]);
    else {
      for (let i = 0; i < s.p.length; i++) {
        const d = this.disp[i], p = s.p[i];
        const tx = p[0] + p[2] * age, ty = p[1] + p[3] * age;
        if (Math.hypot(tx - d[0], ty - d[1]) > 6) { this.disp[i] = [tx, ty, ...p.slice(2)]; continue; }
        d[0] += (tx - d[0]) * k; d[1] += (ty - d[1]) * k; d[2] = p[2]; d[3] = p[3]; d[4] = p[4]; d[5] = p[5]; d[6] = p[6]; d[7] = p[7];
      }
    }
    const bv = s.b.v && (s.b.st === 'air' || s.b.st === 'loose') ? s.b.v : null;
    const bx = s.b.x + (bv ? bv[0] * age : 0), by = s.b.y + (bv ? bv[1] * age : 0), bh = Math.max(0, (s.b.h || 0) + (bv ? bv[2] * age : 0));
    if (!this.dball || Math.hypot(bx - this.dball.x, by - this.dball.y) > 8 || s.b.st !== this.dball.st) this.dball = { ...s.b, x: bx, y: by, h: bh };
    else {
      this.dball.x += (bx - this.dball.x) * k;
      this.dball.y += (by - this.dball.y) * k;
      this.dball.h += (bh - this.dball.h) * k;
      Object.assign(this.dball, { st: s.b.st, c: s.b.c, tx: s.b.tx, ty: s.b.ty });
    }

    if (s.ph === 'kick' && s.kk && s.kk.id !== this.kickId) {
      this.kickId = s.kk.id;
      this.kickT0 = performance.now() / 1000;
      this.kickFrozen = null;
    }

    // Camera
    let target = s.lx + 8;
    if (s.ph === 'live' || s.ph === 'dead' || s.ph === 'battle') {
      const lead = s.ret ? -6 : 6;
      target = this.dball.st === 'held' && this.disp[this.dball.c] ? this.disp[this.dball.c][0] + lead : this.dball.x + 4;
    }
    if (s.ph === 'kick') target = s.lx + 14;
    if (s.dr && this.dball.st !== 'air') target = s.lx + 12; // training: keep the QB and the rings downfield in view
    const celI = s.ph === 'celebrate' && s.cel && this.disp[s.cel.i] ? s.cel.i : -1;
    if (celI >= 0) { target = this.disp[celI][0]; this.celAnchor = celI; }
    target = Math.max(30, Math.min(90, target));
    this.camX += (target - this.camX) * Math.min(1, dt * 4);

    const offColor = JERSEY_COLORS[s.t[s.o].color];
    const def = s.o === 'A' ? 'B' : 'A';
    const defColor = JERSEY_COLORS[s.t[def].color];
    const offHelmet = helmetHex(s.t[s.o]), defHelmet = helmetHex(s.t[def]);
    const offCape = capeKind(s.t[s.o].cape), defCape = capeKind(s.t[def].cape);
    const offArmor = s.t[s.o].armor || 0, defArmor = s.t[def].armor || 0;   // Block Mine armor (tier + 1)
    const offCrown = !!s.t[s.o].crown, defCrown = !!s.t[def].crown; // #1 on the leaderboard
    // Everyone sees the ball skin of the team that has the ball (returns: the returning team's)
    this.ballSkin = (s.t[s.ret ? def : s.o] || {}).ball || null;
    const me = view.me;
    const iAmOffense = me === s.o;

    // Celebration: zoom in on the scorer (and back out after)
    this.celZ = this.celZ || 1;
    this.celZ += ((celI >= 0 ? CEL_ZOOM : 1) - this.celZ) * Math.min(1, dt * 3);
    if (this.celZ < 1.01) this.celZ = 1;
    const zoomed = this.celZ > 1 && this.celAnchor != null && this.disp[this.celAnchor];
    // Wipe the whole screen every frame (nothing from old frames can get stuck around the edges)
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, W, H);
    // Camera: zoomed out a little so the sidelines, benches and the first rows of fans are in view
    ctx.save();
    ctx.translate(W / 2, VIEW_TOP);
    ctx.scale(GAME_ZOOM, GAME_ZOOM);
    ctx.translate(-W / 2, -TOP);
    // Training: the pocket presence moment zooms in on the quarterback (Sudden Death pulls back a little)
    this.drZ = this.drZ || 1;
    const drWant = s.dr && s.dr.fx > 0 ? 1 + (s.dr.m === 'blitz' ? 0.13 : s.dr.m === 'sd' ? -0.05 : 0.07) * s.dr.fx : 1;
    this.drZ += (drWant - this.drZ) * Math.min(1, dt * 8);
    if (Math.abs(this.drZ - 1) > 0.002 && this.disp[0]) {
      const q = this.toScreen(this.disp[0][0], this.disp[0][1]);
      ctx.translate(q.sx, q.sy - 20);
      ctx.scale(this.drZ, this.drZ);
      ctx.translate(-q.sx, -(q.sy - 20));
    }
    if (zoomed) {
      const a = this.playerScreen(this.celAnchor), u = (this.celZ - 1) / (CEL_ZOOM - 1);
      const ax = a.sx, ay = a.sy - 14;
      ctx.translate(ax + (W / 2 - ax) * u, ay + (TOP + 170 - ay) * u);
      ctx.scale(this.celZ, this.celZ);
      ctx.translate(-ax, -ay);
    }
    this.view = new DOMMatrix().scale(1 / this.k).multiply(ctx.getTransform()); // in 960x540 game units
    this.drawField(offColor, defColor, s);

    const showPlay = ['presnap', 'live', 'dead', 'fourth', 'battle', 'kick', 'celebrate'].includes(s.ph);
    if (!showPlay) this.trail = null;
    if (showPlay) {
      // Line of scrimmage and first-down line
      this.vline(s.lx, '#3fa9ff', 3);
      const fd = s.lx + s.tg;
      if (fd < 110 && s.ph !== 'kick' && !s.kk && !s.ko) this.vline(fd, '#ffe14d', 3);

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

      if (s.dr) this.drawRings(s);
      // Shadows + players sorted by y (training hides the players who sit out)
      const hid = s.hid && s.hid.length ? new Set(s.hid) : null;
      const order = s.p.map((_, i) => i).filter((i) => !hid || !hid.has(i)).sort((a, b) => this.disp[a][1] - this.disp[b][1]);
      const t = this.time;
      // Highlights under players
      if (s.dr && s.dr.m === 'blitz' && (s.ph === 'presnap' || s.ph === 'live')) {
        // All-out blitz: every rusher pulses red
        const pulse = 0.5 + 0.5 * Math.sin(t * 9);
        for (const i of s.dr.rs) { const p = this.playerScreen(i); if (p) this.ring(p.sx, p.sy, 16, 7, `rgba(255,40,40,${0.25 + 0.3 * pulse})`, '#ff2b2b'); }
      }
      if (s.ph === 'presnap' && !s.dr) {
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
      if (s.cr >= 0 && me === s.o && this.disp[s.cr] && this.dball.st === 'air') {
        const p = this.playerScreen(s.cr);
        this.ring(p.sx, p.sy, 15, 7, 'rgba(255,225,77,0.35)', '#ffe14d');
      }
      if (s.ret && s.kc >= 0 && this.disp[s.kc]) {
        const p = this.playerScreen(s.kc);
        this.ring(p.sx, p.sy, 15, 7, 'rgba(255,225,77,0.35)', '#ffe14d');
      }
      for (const i of order) {
        const p = this.disp[i];
        const off = i < 7;
        const sc = this.toScreen(p[0], p[1]);
        const moving = Math.hypot(p[2], p[3]) > 0.5;
        this.cape = off ? offCape : defCape;
        this.crown = off ? offCrown : defCrown;
        this.armor = off ? offArmor : defArmor;
        if (i === celI && s.cel.em) { this.drawEmote(sc.sx, sc.sy, off ? offColor : defColor, off ? offHelmet : defHelmet, off ? 1 : -1, s.cel.em, s.cel.t, t); continue; }
        this.drawPlayer(sc.sx, sc.sy, off ? offColor : defColor, off ? 1 : -1, moving, t + i * 0.37, p[4], p[5] || 0, p[2], p[6] || 0, p[7] || 1, off ? offHelmet : defHelmet);
      }
      this.cape = false;
      this.crown = false;
      this.armor = 0;
      // Labels
      if (s.ph === 'presnap' && iAmOffense && !s.dr) {
        const rb = this.playerScreen(1), qb = this.playerScreen(0);
        this.text('PASS', qb.sx, qb.sy - 36, 8, '#fff');
        this.text('RUN', rb.sx, rb.sy + 18, 8, '#64b5f6');
      }
      if ((s.ph === 'presnap' || (s.ph === 'live' && this.dball.st === 'held' && this.dball.c === 0)) && iAmOffense && !s.ret && !s.ko && !s.dr) {
        for (const r of [1, 2, 3]) {
          const R = this.disp[r];
          if (!R) continue;
          let n = 0;
          for (let i = 7; i < 14; i++) { const d = this.disp[i]; if (d && Math.hypot(d[0] - R[0], d[1] - R[1]) <= 3) n++; }
          if (n >= 2) { const p = this.playerScreen(r); this.text('DOUBLE COVERED', p.sx, p.sy - 38, 7, '#ff5252'); }
        }
      }
      const carrierTeam = s.ret ? def : s.o;
      if (s.cd >= 0 && this.disp[s.cd] && me !== s.o && !s.ret) {
        const p = this.playerScreen(s.cd);
        this.arrow(p.sx, p.sy - 40, '#ffe14d');
      }
      if (this.dball.st === 'held' && s.ph === 'live' && me === carrierTeam) {
        const p = this.playerScreen(this.dball.c);
        if (p) this.arrow(p.sx, p.sy - 40, '#ffe14d');
      }
      // Kickoff: arrows over the cover man you steer / your returner waiting for the kick
      if (s.ko && s.ph === 'live') {
        if (me === s.o && s.kc >= 0 && this.disp[s.kc]) { const p = this.playerScreen(s.kc); this.arrow(p.sx, p.sy - 40, '#ffe14d'); }
        if (me === def && this.dball.st !== 'held' && this.disp[13]) { const p = this.playerScreen(13); this.arrow(p.sx, p.sy - 40, '#ffe14d'); }
        // a fair catch: the returner waves his arm
        if (s.fc && this.disp[13]) { const p = this.playerScreen(13); const wv = Math.sin(performance.now() / 120) * 4; this.x.fillStyle = '#fff'; this.x.fillRect(p.sx + 6 + wv, p.sy - 34, 3, 12); this.text('FAIR CATCH', p.sx, p.sy - 52, 8, '#fff', true); }
      } else if (s.ret && s.ph === 'live' && me === s.o && s.kc >= 0 && this.disp[s.kc]) {
        const p = this.playerScreen(s.kc); this.arrow(p.sx, p.sy - 40, '#ffe14d');   // chasing an interception
      }
      // Q mid-throw: an arrow over the receiver you took over
      if (s.cr >= 0 && s.ph === 'live' && me === s.o && this.disp[s.cr] && this.dball.st === 'air') {
        const p = this.playerScreen(s.cr);
        this.arrow(p.sx, p.sy - 40, '#ffe14d');
      }
      // Fumble: the offense steers whoever is closest to the ball
      if (s.lc >= 0 && s.ph === 'live' && me === s.o && this.disp[s.lc]) {
        const p = this.playerScreen(s.lc);
        this.arrow(p.sx, p.sy - 40, '#ffe14d');
      }

      // Sprint meter under the player I control
      if (s.ph === 'live' && s.st) {
        let ctl = -1;
        if (me === carrierTeam && this.dball.st === 'held') ctl = this.dball.c;
        else if (me === s.o && s.ret && s.kc >= 0) ctl = s.kc;
        else if (me === s.o && s.lc >= 0) ctl = s.lc;
        else if (me === s.o && s.cr >= 0 && this.dball.st === 'air') ctl = s.cr;
        else if (me === def && !s.ret && s.cd >= 0) ctl = s.cd;
        if (ctl >= 0 && this.disp[ctl]) this.drawStamina(this.playerScreen(ctl), s.st[me], s.sp && s.sp[me]);
      }

      // Web / Iron footballs: a web line or beam from the QB that follows the ball until the play ends
      this.updateTrail(s.ph === 'live' && !s.ko && !s.kk);
      this.drawTrail();
      if (!(celI >= 0 && s.cel.em)) this.drawBall(true);   // everyone sees where a thrown ball will land

      // Aim: only the quarterback's player sees it; the defense has to read the throw
      const aim = iAmOffense ? (view.localAim || s.aim) : null;
      if (aim && this.dball.st === 'held' && this.dball.c === 0) {
        const qb = this.disp[0];
        const tx = Math.min(119.5, qb[0] + 4 + aim.power * 51);
        const ty = Math.max(0.5, Math.min(FIELD_H - 0.5, qb[1] + aim.dy));
        this.drawAim(qb[0], qb[1], tx, ty, aim.power);
      }
    }

    ctx.restore();
    this.drawWeather(s, dt);
    if (s.dr) this.drawDrillFx(s);
    if (s.dr) this.drawDrillHUD(s); else this.drawHUD(s, me);
    if (s.ph === 'battle' && s.bt) this.drawBattle(s, me, dt);
    if (s.kk && (s.ph === 'kick' || (s.ph === 'dead' && s.kk.done))) this.drawKick(s, me);
    if (s.ko && s.kp && s.ph === 'live' && s.b.st === 'tee') this.drawKickPower(s, me);

    // Banner
    if (s.m && s.ph !== 'battle') {
      this.text(s.m, W / 2, TOP + 150, s.m.length > 14 ? 26 : 34, '#ffe14d', true);
      if (s.ms) this.text(s.ms, W / 2, TOP + 192, 14, '#fff', true);
    }

    // Help line
    ctx.fillStyle = '#000';
    ctx.fillRect(0, H - 26, W, 26);
    this.text(this.helpText(s, me), W / 2, H - 9, 9, '#bbb');
  }

  helpText(s, me) {
    if (me === 'S') return this.specHint || 'WATCHING LIVE  ·  THE PLAYERS SEE "ADMIN WATCHING"  ·  LEAVE = BACK TO THE ADMIN PANEL';
    if (s.dr) {
      if (s.ph === 'live' && s.b.st === 'held' && s.b.c === 0) return this.touch
        ? 'STICK = MOVE IN THE POCKET (STEP UP = MORE ACCURATE)  ·  DRAG BACK + LET GO = THROW INTO A RING'
        : 'WASD = MOVE IN THE POCKET (STEP UP = MORE ACCURATE, DRIFTING BACK = WILDER)  ·  DRAG + RELEASE = THROW INTO A RING';
      return 'BIGGER POINTS FOR FARTHER RINGS  ·  +1 BULLSEYE (CENTER)  ·  +1 UNDER PRESSURE';
    }
    return this.touch ? this.touchHelp(s, me) : this.keyHelp(s, me);
  }

  // Phones and iPads: describe the on-screen controls instead of keys
  touchHelp(s, me) {
    const off = me === s.o;
    if (s.ph === 'presnap') return off ? 'TAP THE BLUE RB TO RUN  ·  DRAG ANYWHERE TO PASS  ·  NEW PLAY = NEW ROUTES' : 'TAP A DEFENDER OR SWITCH TO CONTROL HIM  ·  STICK = MOVE';
    if (s.ph === 'battle') return 'MOST TAPS WINS: OFFENSE = CATCH  ·  DEFENSE = INTERCEPTION  ·  TIE = INCOMPLETE';
    if (s.ph === 'kick') return s.kk && s.kk.side === me ? 'TAP WHEN THE WHITE BAR IS IN THE GREEN' : 'WAITING FOR THE KICK...';
    if (s.ph === 'live') {
      if (s.ko && s.kp && !s.kp.done) return s.kp.s === me ? (s.kp.on ? 'TAP TO SET HOW FAR THE ONSIDE KICK GOES' : 'TAP WHEN THE BAR IS FULL FOR MAX POWER') : s.kp.pu ? 'WAITING FOR THE PUNTER...' : 'WAITING FOR THE KICKER...';
      if (s.ko && s.b.st === 'onside') return 'ONSIDE KICK!  ·  EVERYONE DIVES FOR THE BALL...';
      if (s.ko && s.pu && s.b.st !== 'held') {
        if (me === s.o) return 'PUNT!  ·  SWITCH = NEAREST PLAYER  ·  STICK = COVER IT  ·  TOUCH A BOUNCING PUNT TO DOWN IT';
        return s.fc ? 'FAIR CATCH CALLED: CATCH IT, NOBODY CAN HIT YOU' : 'PUNT!  ·  GET UNDER IT  ·  DIVE BUTTON = FAIR CATCH  ·  STICK AWAY = LET IT BOUNCE';
      }
      if (s.ko) {
        if (me === s.o) return 'KICKOFF!  ·  SWITCH = NEAREST PLAYER  ·  STICK = CHASE THE RETURNER  ·  DIVE = TACKLE';
        return s.b.st === 'held' ? 'RUN IT BACK!  ·  STICK = STEER  ·  HOLD SPRINT  ·  DIVE' : 'HERE COMES THE KICK...  ·  YOUR RETURNER CATCHES IT, THEN RUN IT BACK!';
      }
      if (s.ret) return me !== s.o ? 'RUN IT BACK!  ·  STICK = STEER  ·  HOLD SPRINT  ·  DIVE' : 'CHASE HIM DOWN!  ·  STICK = RUN  ·  HOLD SPRINT  ·  DIVE = TACKLE  ·  SWITCH';
      if (s.b.st === 'air') return off && !s.dr ? 'SWITCH = TAKE OVER THE RECEIVER  ·  STICK = STEER HIM  ·  TAP JUMP WHEN THE BALL COMES DOWN' : 'TAP JUMP WHEN THE BALL COMES DOWN OVER YOUR PLAYER';
      if (s.b.st === 'loose') return 'FUMBLE!  ·  RUN TO THE LOOSE BALL TO PICK IT UP  ·  HOLD SPRINT';
      if (off) {
        if (s.b.st === 'held' && s.b.c === 0 && s.ty === 'pass') return 'DRAG LEFT = POWER  ·  DRAG DOWN = AIM UP, UP = AIM DOWN  ·  LET GO = THROW';
        return 'STICK = RUN  ·  HOLD SPRINT  ·  DIVE FOR YARDS';
      }
      return 'TAP A DEFENDER OR SWITCH  ·  STICK = MOVE  ·  DIVE = TACKLE';
    }
    return '';
  }

  keyHelp(s, me) {
    const off = me === s.o;
    const to = s.rc && s.to && s.to[me] > 0 ? '  ·  T = TIMEOUT' : '';
    if (s.ph === 'presnap') return (off ? 'CLICK THE BLUE RB TO RUN  ·  CLICK + DRAG ANYWHERE TO PASS' + (s.cv ? '' : '  ·  F = KNEEL' + (s.fg ? '  ·  G = FIELD GOAL' : '')) : 'CLICK A DEFENDER (OR Q) TO CONTROL HIM  ·  WASD = MOVE  ·  SHIFT = SPRINT') + to;
    if (s.ph === 'dead' || s.ph === 'fourth') return to ? 'T = TIMEOUT (STOPS THE CLOCK)' : '';
    if (s.ph === 'battle') return 'MOST CLICKS WINS: OFFENSE = CATCH  ·  DEFENSE = INTERCEPTION  ·  TIE = INCOMPLETE';
    if (s.ph === 'kick') return s.kk && s.kk.side === me ? 'CLICK WHEN THE WHITE BAR IS IN THE GREEN' : 'WAITING FOR THE KICK...';
    if (s.ph === 'live') {
      if (s.ko && s.kp && !s.kp.done) return s.kp.s === me ? (s.kp.on ? 'CLICK TO SET HOW FAR THE ONSIDE KICK GOES' : 'CLICK WHEN THE BAR IS FULL FOR MAX POWER') : s.kp.pu ? 'WAITING FOR THE PUNTER...' : 'WAITING FOR THE KICKER...';
      if (s.ko && s.b.st === 'onside') return 'ONSIDE KICK!  ·  EVERYONE DIVES FOR THE BALL...';
      if (s.ko && s.pu && s.b.st !== 'held') {
        if (me === s.o) return 'PUNT!  ·  Q = SWITCH  ·  WASD = COVER IT  ·  SHIFT = SPRINT  ·  TOUCH A BOUNCING PUNT TO DOWN IT';
        return s.fc ? 'FAIR CATCH CALLED: CATCH IT, NOBODY CAN HIT YOU' : 'PUNT!  ·  GET UNDER IT  ·  E OR F = FAIR CATCH  ·  WASD = MOVE (RUN AWAY TO LET IT BOUNCE)';
      }
      if (s.ko) {
        if (me === s.o) return 'KICKOFF!  ·  Q = SWITCH  ·  WASD = CHASE THE RETURNER  ·  SHIFT = SPRINT  ·  E = DIVE TACKLE';
        if (s.b.st === 'held' && s.p[s.b.c] && s.p[s.b.c][0] >= 110) return s.ro ? 'YOU LEFT THE END ZONE!  ·  GOING DOWN IN HERE NOW IS A SAFETY · RUN IT OUT!' : 'IN YOUR END ZONE: F = KNEEL FOR A TOUCHBACK  ·  OR RUN IT BACK!';
        return s.b.st === 'held' ? 'RUN IT BACK!  ·  WASD = STEER  ·  SHIFT = SPRINT  ·  E = DIVE' : 'HERE COMES THE KICK...  ·  YOUR RETURNER CATCHES IT, THEN RUN IT BACK!';
      }
      if (s.ret && me !== s.o && s.b.st === 'held' && s.p[s.b.c] && s.p[s.b.c][0] >= 110) return s.ro ? 'YOU LEFT THE END ZONE!  ·  GOING DOWN IN HERE NOW IS A SAFETY · RUN IT OUT!' : 'IN YOUR END ZONE: F = KNEEL FOR A TOUCHBACK  ·  OR RUN IT BACK!';
      if (s.ret) return me !== s.o ? 'RUN IT BACK!  ·  WASD = STEER  ·  SHIFT = SPRINT  ·  E = DIVE' : 'CHASE HIM DOWN!  ·  WASD = RUN  ·  SHIFT = SPRINT  ·  E = DIVE TACKLE  ·  Q = SWITCH';
      if (s.b.st === 'air') return off && !s.dr ? 'Q = TAKE OVER THE RECEIVER  ·  WASD = STEER HIM  ·  E = JUMP WHEN THE BALL COMES DOWN' : 'E = JUMP FOR THE BALL WHEN IT COMES DOWN OVER YOUR PLAYER';
      if (s.b.st === 'loose') return 'FUMBLE!  ·  WASD = RUN TO THE LOOSE BALL TO PICK IT UP  ·  SHIFT = SPRINT' + (off ? '' : '  ·  Q = SWITCH');
      if (off) {
        if (s.b.st === 'held' && s.b.c === 0 && s.ty === 'pass') return 'DRAG LEFT = POWER  ·  MOUSE DOWN = AIM UP, UP = AIM DOWN  ·  RELEASE = THROW';
        return 'WASD = RUN  ·  SHIFT = SPRINT  ·  E = DIVE FOR YARDS';
      }
      return 'CLICK A PLAYER OR Q = SWITCH  ·  WASD = MOVE  ·  SHIFT = SPRINT  ·  E = DIVE TACKLE';
    }
    return '';
  }

  // ------------------------------------------------------------ minigames
  drawStamina(p, st, sprinting) {
    if (!p) return;
    const ctx = this.x;
    const w = 34, x = Math.round(p.sx - w / 2), y = Math.round(p.sy + 6);
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(x - 1, y - 1, w + 2, 6);
    ctx.fillStyle = st < 0.2 ? '#ff5252' : sprinting ? '#64ffda' : '#4fc3f7';
    ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, st))), 4);
  }

  drawBattle(s, me, dt) {
    const ctx = this.x;
    const off = s.o, def = off === 'A' ? 'B' : 'A';
    const cO = JERSEY_COLORS[s.t[off].color], cD = JERSEY_COLORS[s.t[def].color];
    const w = 520, h = 34, x = (W - w) / 2, y = TOP + 24;
    const bt = s.bt;
    const counting = bt.t < bt.cd;
    const clicking = !counting && bt.t < bt.cd + bt.len;
    // Dim the field so the minigame stands out
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, TOP, W, H - TOP - 26);
    // Big center text: 3, 2, 1, then CLICK!
    const cy = TOP + 250;
    if (counting) {
      const n = Math.ceil(bt.cd - bt.t);
      const frac = (bt.cd - bt.t) % 1 || 1;
      ctx.save();
      ctx.translate(W / 2, cy);
      const sc = 1 + frac * 0.35;
      ctx.scale(sc, sc);
      this.text(String(n), 0, 40, 110, '#fff', true);
      ctx.restore();
      this.text('GET READY TO CLICK FOR THE BALL!', W / 2, cy + 100, 14, '#ffe14d', true);
    } else if (clicking) {
      const pulse = 1 + Math.sin(this.time * 16) * 0.08;
      ctx.save();
      ctx.translate(W / 2, cy);
      ctx.scale(pulse, pulse);
      this.text('CLICK!', 0, 30, 80, '#ffe14d', true);
      ctx.restore();
      this.text(`${Math.max(0, bt.cd + bt.len - bt.t).toFixed(1)}s`, W / 2, cy + 90, 16, '#fff', true);
    } else {
      this.text('TIME!', W / 2, cy + 30, 70, '#fff', true);
      const res = bt.o > bt.d ? 'OFFENSE CATCHES IT!' : bt.d > bt.o ? 'INTERCEPTED!' : 'TIE: INCOMPLETE';
      this.text(res, W / 2, cy + 90, 16, '#ffe14d', true);
    }
    this.text('CLICK FOR THE BALL!', W / 2, y - 12, 18, '#ffe14d', true);
    // Bar: share of clicks, offense color on the left, defense on the right
    ctx.fillStyle = '#000';
    ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    const total = bt.o + bt.d;
    const share = total ? bt.o / total : 0.5;
    const split = x + w * share;
    ctx.fillStyle = cO; ctx.fillRect(x, y, split - x, h);
    ctx.fillStyle = cD; ctx.fillRect(split, y, x + w - split, h);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, y, w, 6);
    ctx.fillStyle = '#000'; ctx.fillRect(split - 4, y - 10, 8, h + 20);
    ctx.fillStyle = '#fff'; ctx.fillRect(split - 2, y - 8, 4, h + 16);
    // Click counts on the bar
    this.text(String(bt.o), x + 12, y + h - 8, 18, '#fff', true, 'left');
    this.text(String(bt.d), x + w - 12, y + h - 8, 18, '#fff', true, 'right');
    // Team names under each side
    const nm = (side) => s.t[side].name.toUpperCase().slice(0, 12) + (side === me ? ' (YOU)' : '');
    this.text(nm(off) + ' · CATCH', x, y + h + 20, 9, '#fff', true, 'left');
    this.text('PICK · ' + nm(def), x + w, y + h + 20, 9, '#fff', true, 'right');
    // Click bursts
    for (const m of this.mash) {
      m.t -= dt;
      const a = Math.max(0, m.t / 0.35);
      ctx.globalAlpha = a;
      this.text('+1', (m.side === off ? x + 60 : x + w - 60) + m.x, y - 12 - (1 - a) * 26, 12, '#fff', true);
      ctx.globalAlpha = 1;
    }
    this.mash = this.mash.filter((m) => m.t > 0);
  }

  // Kickoff / onside power bar: it fills up and drains; click at the very top for max power
  drawKickPower(s, me) {
    const ctx = this.x, k = s.kp;
    const w = 420, h = 24, x = (W - w) / 2, y = H - 26 - h - 22;
    const mine = k.s === me;
    const title = k.on ? 'ONSIDE KICK · HOW FAR?' : k.pu ? 'PUNT POWER' : 'KICKOFF POWER';
    this.text(k.done ? title : mine ? (k.on ? 'ONSIDE KICK · CLICK TO SET HOW FAR (PAST 10 YARDS!)' : k.pu ? 'PUNT · CLICK AT THE TOP FOR A 50-YARD BOOM' : 'KICKOFF · CLICK AT THE TOP FOR MAX POWER') : `${title} · WAITING FOR THE ${k.pu ? 'PUNTER' : 'KICKER'}...`, W / 2, y - 14, 11, '#fff', true);
    ctx.fillStyle = '#000'; ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#222'; ctx.fillRect(x, y, w, h);
    let pos = this.kpPos(s); if (pos == null) pos = 0;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#2ecc40'); g.addColorStop(0.65, '#ffe14d'); g.addColorStop(1, '#ff5a2a');
    ctx.fillStyle = g; ctx.fillRect(x, y, Math.round(w * pos), h);
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x, y, w, 5);
    if (k.on) {
      // onside: the ball has to go 10 yards (6 + 14 x power)
      const tx = Math.round(x + w * (4 / 14));
      ctx.fillStyle = '#fff'; ctx.fillRect(tx - 1, y - 6, 3, h + 12);
      this.text('10 YDS', tx, y + h + 14, 8, '#fff');
    } else {
      ctx.fillStyle = '#ffe14d'; ctx.fillRect(x + w - 6, y - 6, 6, h + 12);
      this.text('MAX', x + w - 3, y + h + 14, 8, '#ffe14d');
    }
    if (pos >= 0.97 && !k.on) this.text('MAX!', x + w + 30, y + h / 2 + 4, 11, '#ffe14d', true);
  }

  drawKick(s, me) {
    const ctx = this.x, k = s.kk;
    const w = 620, h = 26, x = (W - w) / 2, y = H - 26 - h - 22;
    const title = k.kind === 'pat' ? 'EXTRA POINT' : `${k.dist}-YARD FIELD GOAL`;
    this.text(title, W / 2, y - 14, 12, '#fff', true);
    ctx.fillStyle = '#000'; ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#d32f2f'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#2ecc40'; ctx.fillRect(x + w * k.g0, y, w * (k.g1 - k.g0), h);
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x, y, w, 5);
    let pos = this.kickPos(s);
    if (pos == null) pos = 0;
    const mx = Math.round(x + w * pos);
    ctx.fillStyle = '#000'; ctx.fillRect(mx - 4, y - 9, 8, h + 18);
    ctx.fillStyle = '#fff'; ctx.fillRect(mx - 2, y - 7, 4, h + 14);
  }

  // ------------------------------------------------------------ field
  drawField(offColor, defColor, s) {
    const ctx = this.x;
    const fh = FIELD_H * YS;
    this.drawStadiumBack(offColor, defColor, fh, s);
    const left = Math.floor(this.camX - W / 2 / XS / GAME_ZOOM) - 1;
    const right = Math.ceil(this.camX + W / 2 / XS / GAME_ZOOM) + 1;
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
    if (left < 75 && right > 45) this.drawMidLogo();
    if (s.wx === 'snow' && s.ph !== 'weather') {
      ctx.fillStyle = 'rgba(240,246,255,0.75)';
      for (let x = Math.max(0, left); x < Math.min(120, right); x++) {
        for (let k = 0; k < 16; k++) {
          const h = Math.sin(x * 127.1 + k * 311.7) * 43758.5453;
          const fx = x + (h - Math.floor(h)), fy = ((h * 7.13) % 1 + 1) % 1 * FIELD_H;
          const a = this.toScreen(fx, fy);
          ctx.fillRect(Math.round(a.sx), Math.round(a.sy), 3 + (k % 4), 3);
        }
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
    const sl0 = this.toScreen(0, 0).sx, sl1 = this.toScreen(120, 0).sx;
    ctx.fillRect(sl0 - 3, TOP - 3, sl1 - sl0 + 6, 3);
    ctx.fillRect(sl0 - 3, TOP + fh, sl1 - sl0 + 6, 3);
    ctx.fillRect(sl0 - 3, TOP - 3, 3, fh + 6);
    ctx.fillRect(sl1, TOP - 3, 3, fh + 6);
  }

  // The stadium around the field (the game camera is zoomed out a little, so it's always in view):
  // a thick grass sideline, both teams' benches with backup players and a coach on the far side,
  // the chain crew with the down markers on the near side, padded walls and the first rows of fans.
  drawStadiumBack(offColor, defColor, fh, s) {
    const ctx = this.x;
    // What part of the world is on screen right now (the camera transform is active)
    const inv = ctx.getTransform().inverse();
    const c0 = inv.transformPoint({ x: 0, y: 0 }), c1 = inv.transformPoint({ x: this.c.width, y: this.c.height });
    const vx0 = Math.min(c0.x, c1.x) - 8, vx1 = Math.max(c0.x, c1.x) + 8;
    const vy0 = Math.min(c0.y, c1.y) - 8, vy1 = Math.max(c0.y, c1.y) + 8;
    const fx0 = this.toScreen(0, 0).sx, fx1 = this.toScreen(120, 0).sx;
    const top = TOP - 3, bot = TOP + fh + 3;
    const ax0 = fx0 - SIDE_END, ax1 = fx1 + SIDE_END, ay0 = top - SIDE_FAR, ay1 = bot + SIDE_NEAR;
    const t = this.time || 0;
    const colA = JERSEY_COLORS[s.t.A.color] || offColor, colB = JERSEY_COLORS[s.t.B.color] || defColor;
    // concrete behind everything
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
    // the stands
    const inStands = (x, y, w, h) => !(x + w > ax0 - 6 && x < ax1 + 6 && y + h > ay0 - 6 && y < ay1 + 6);
    const rects = [
      [vx0, vy0, vx1 - vx0, ay0 - 6 - vy0],               // far side
      [vx0, ay1 + 6, vx1 - vx0, vy1 - ay1 - 6],           // near side
      [vx0, ay0 - 6, ax0 - 6 - vx0, ay1 - ay0 + 12],      // behind the left end zone
      [ax1 + 6, ay0 - 6, vx1 - ax1 - 6, ay1 - ay0 + 12],  // behind the right end zone
    ];
    const celebrating = this.celZ > 1;
    // The crowd is fixed to the stadium (not the screen), and every seat is a different fan,
    // so when the camera follows the play it pans past new people in the stands.
    const camOff = this.camX * XS - W / 2; // screen x + camOff = position along the stadium
    if (!celebrating) {
      const key = colA + colB;
      if (!this.crowdImg || this.crowdKey !== key) { this.crowdImg = this.crowdCanvas(colA, colB, fh); this.crowdKey = key; }
      const C = this.crowdImg;
      // copy just the part of the stands that's on screen
      const sx0 = Math.max(0, vx0 + camOff - C.x0), sy0 = Math.max(0, vy0 - C.y0);
      const sx1 = Math.min(C.c.width, vx1 + camOff - C.x0), sy1 = Math.min(C.c.height, vy1 - C.y0);
      if (sx1 > sx0 && sy1 > sy0) ctx.drawImage(C.c, sx0, sy0, sx1 - sx0, sy1 - sy0, sx0 + C.x0 - camOff, sy0 + C.y0, sx1 - sx0, sy1 - sy0);
    } else {
      // celebration close-up: every fan is drawn, and they jump
      const seat = 9;
      const x0 = Math.floor((vx0 + camOff) / seat) * seat, y0 = Math.floor(vy0 / seat) * seat;
      for (let y = y0; y < vy1; y += seat) {
        for (let fx = x0; fx < vx1 + camOff; fx += seat) {
          const x = fx - camOff;
          if (!inStands(x, y, seat, seat)) continue;
          const gx = Math.round(fx / seat), gy = Math.round(y / seat);
          this.drawFan(ctx, x, y, gx, gy, colA, colB, Math.max(0, Math.sin(t * 7 + crowdHash(gx, gy) * 40)) * 2.5);
        }
      }
    }
    // padded walls (team colors)
    ctx.fillStyle = shade(colA, -30);
    ctx.fillRect(ax0 - 6, ay0 - 6, (ax1 - ax0) / 2 + 6, 6);
    ctx.fillRect(ax0 - 6, ay0 - 6, 6, ay1 - ay0 + 12);
    ctx.fillRect(ax0 - 6, ay1, (ax1 - ax0) / 2 + 6, 6);
    ctx.fillStyle = shade(colB, -30);
    ctx.fillRect((ax0 + ax1) / 2, ay0 - 6, (ax1 - ax0) / 2 + 6, 6);
    ctx.fillRect(ax1, ay0 - 6, 6, ay1 - ay0 + 12);
    ctx.fillRect((ax0 + ax1) / 2, ay1, (ax1 - ax0) / 2 + 6, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(ax0 - 6, ay0 - 6, ax1 - ax0 + 12, 1);
    // grass around the field, mowed in stripes
    ctx.fillStyle = '#1d4d1d';
    ctx.fillRect(ax0, ay0, ax1 - ax0, ay1 - ay0);
    ctx.fillStyle = '#215421';
    for (let x = ax0; x < ax1; x += 40) ctx.fillRect(x, ay0, 20, ay1 - ay0);
    // the coaches' box: a white dashed line along each sideline
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const yy of [top - 14, bot + 11]) for (let x = this.toScreen(25, 0).sx; x < this.toScreen(95, 0).sx; x += 14) ctx.fillRect(x, yy, 8, 2);
    // goal posts behind each end line
    for (const gx of [fx0, fx1]) {
      const cy = TOP + fh / 2, dir = gx === fx0 ? -1 : 1, px = gx + dir * 10;
      ctx.fillStyle = '#ffd21f';
      ctx.fillRect(px - 2, cy - 4, 4, 8);
      ctx.fillRect(px - 2 + dir * 6, cy - 3, 3, 6);
      ctx.fillRect(px - 1 + dir * 8, cy - 46, 3, 92);
      ctx.fillRect(px - 1 + dir * 8, cy - 46, dir * 10, 3);
      ctx.fillRect(px - 1 + dir * 8, cy + 43, dir * 10, 3);
    }
    if (vy0 < top) this.drawBenches(s, colA, colB, top, t);
    if (vy1 > bot) this.drawChainCrew(s, bot, t);
  }

  // The whole stadium's crowd drawn once (every seat different), in stadium coordinates:
  // x = yards * XS (0 = left end line), y = the same screen y as the field
  crowdCanvas(colA, colB, fh) {
    const seat = 9, pad = 640;
    const top = TOP - 3, bot = TOP + fh + 3;
    const ax0 = -SIDE_END - 6, ax1 = 120 * XS + SIDE_END + 6, ay0 = top - SIDE_FAR - 6, ay1 = bot + SIDE_NEAR + 6;
    const x0 = Math.floor((ax0 - pad) / seat) * seat, y0 = Math.floor((ay0 - 150) / seat) * seat;
    const x1 = ax1 + pad, y1 = ay1 + 150;
    const c = document.createElement('canvas');
    c.width = Math.ceil(x1 - x0); c.height = Math.ceil(y1 - y0);
    const g = c.getContext('2d');
    for (let y = y0; y < y1; y += seat) {
      for (let x = x0; x < x1; x += seat) {
        if (x + seat > ax0 && x < ax1 && y + seat > ay0 && y < ay1) continue; // field, sideline and walls
        this.drawFan(g, x - x0, y - y0, Math.round(x / seat), Math.round(y / seat), colA, colB, 0);
      }
    }
    return { c, x0, y0 };
  }
  drawFan(g, x, y, gx, gy, colA, colB, hop) {
    const seat = 9;
    g.fillStyle = gy % 2 ? '#1c2438' : '#232c44';
    g.fillRect(x, y, seat, seat);
    const r = crowdHash(gx, gy);
    if (r < 0.12) return; // empty seat
    const shirts = ['#e74c3c', '#f6c445', '#3b7ddd', '#ffffff', '#2ecc71', '#9b59b6', '#ff8c2f', '#222831', '#8d99ae', colA, colB, colA, colB, colA, colB];
    const skins = ['#f1c27d', '#c68642', '#8d5524', '#e0ac69', '#ffdbac'];
    const hairs = ['#2b1d14', '#5a3a22', '#e8c36a', '#111111', '#a0522d', '#cfcfcf'];
    const r2 = crowdHash(gx + 31, gy * 7), r3 = crowdHash(gx * 13, gy + 5);
    const kid = r3 < 0.1 ? 1 : 0;                     // kids sit lower
    const lean = r3 > 0.85 ? 1 : r3 > 0.7 ? -1 : 0;   // some lean to talk to a neighbor
    const yy = y - hop + kid, xx = x + lean;
    g.fillStyle = shirts[Math.floor(crowdHash(gy, gx) * shirts.length)];
    g.fillRect(xx + 2, yy + 4, 5, 4 - kid);
    if (r3 > 0.4 && r3 < 0.47) { g.fillStyle = '#ffffff'; g.fillRect(xx + 4, yy + 4, 1, 4 - kid); } // stripe / jersey number
    g.fillStyle = skins[Math.floor(r * 97) % skins.length];
    g.fillRect(xx + 3, yy + 1, 3, 3);
    // hair or a hat
    if (r2 < 0.22) { g.fillStyle = r2 < 0.11 ? colA : colB; g.fillRect(xx + 2, yy, 5, 1); g.fillRect(xx + 3, yy - 1, 3, 1); } // team cap
    else if (r2 < 0.3) { g.fillStyle = '#d63a3a'; g.fillRect(xx + 3, yy - 1, 3, 2); }                                         // beanie
    else if (r2 < 0.85) { g.fillStyle = hairs[Math.floor(r2 * 61) % hairs.length]; g.fillRect(xx + 3, yy, 3, 1); }
    if (r > 0.975) {
      // a homemade sign held up high
      g.fillStyle = '#f4f4f4'; g.fillRect(xx - 1, yy - 6, 11, 5);
      g.fillStyle = r2 > 0.5 ? colA : '#d63a3a'; g.fillRect(xx + 1, yy - 4, 7, 1);
    } else if (r > 0.93) { g.fillStyle = r > 0.955 ? colA : '#ffe14d'; g.fillRect(xx + 1, yy - 3, 2, 4); g.fillRect(xx + 6, yy - 3, 2, 4); } // arms up / foam fingers
  }

  // Far sideline: each team's bench, backups standing in front of it, a coach and a water cooler
  drawBenches(s, colA, colB, top, t) {
    const ctx = this.x;
    const scoring = s.ph === 'celebrate' && s.cel ? s.cel.side : null;
    for (const [side, x0, x1, col] of [['A', 28, 50, colA], ['B', 70, 92, colB]]) {
      const a = this.toScreen(x0, 0).sx, b = this.toScreen(x1, 0).sx;
      const by = top - SIDE_FAR + 6;
      // bench: a long seat with team-color backs
      ctx.fillStyle = '#3a3f4a'; ctx.fillRect(a, by + 6, b - a, 5);
      ctx.fillStyle = shade(col, -20); ctx.fillRect(a, by, b - a, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(a, by, b - a, 1);
      // water cooler at the end of the bench
      ctx.fillStyle = '#ff8c2f'; ctx.fillRect(b + 6, by + 1, 9, 10);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(b + 6, by + 1, 9, 2);
      // backup players standing in front of the bench, watching the game
      const team = s.t[side];
      const helm = helmetHex(team) || col;
      const n = 8;
      for (let i = 0; i < n; i++) {
        const px = a + 10 + i * ((b - a - 20) / (n - 1));
        const seed = crowdHash(i * 3 + (side === 'A' ? 1 : 7), 5);
        const jump = scoring === side ? Math.max(0, Math.sin(t * 9 + seed * 20)) * 6 : Math.max(0, Math.sin(t * 2 + seed * 30)) * 0.8;
        this.drawBackup(px, top - 6 - jump, col, helm, seed, scoring === side);
      }
      // head coach with a headset and a play sheet, pacing a little
      const cx = (a + b) / 2 + Math.sin(t * 0.6 + (side === 'A' ? 0 : 2)) * 30;
      const cy = top - 3;
      ctx.fillStyle = '#20232a'; ctx.fillRect(cx - 3, cy - 8, 6, 8);          // pants
      ctx.fillStyle = shade(col, 10); ctx.fillRect(cx - 4, cy - 17, 8, 9);    // team polo
      ctx.fillStyle = '#e0ac69'; ctx.fillRect(cx - 3, cy - 23, 6, 6);        // head
      ctx.fillStyle = '#111'; ctx.fillRect(cx - 4, cy - 24, 8, 2); ctx.fillRect(cx + 3, cy - 22, 2, 4); // cap + headset
      ctx.fillStyle = '#ffffff'; ctx.fillRect(cx + 4, cy - 15, 4, 5);        // play sheet
    }
  }
  drawBackup(x, feet, col, helm, seed, cheering) {
    const ctx = this.x;
    ctx.fillStyle = '#e8e8e8'; ctx.fillRect(x - 3, feet - 7, 2, 7); ctx.fillRect(x + 1, feet - 7, 2, 7); // pants
    ctx.fillStyle = col; ctx.fillRect(x - 4, feet - 15, 8, 8);                                          // jersey
    ctx.fillStyle = shade(col, -35); ctx.fillRect(x - 4, feet - 15, 8, 2);                              // shoulder pads
    if (cheering) { ctx.fillStyle = col; ctx.fillRect(x - 6, feet - 21, 2, 7); ctx.fillRect(x + 4, feet - 21, 2, 7); } // arms up
    else if (seed > 0.6) { ctx.fillStyle = helm; ctx.fillRect(x + 4, feet - 12, 5, 4); }                // helmet in hand
    ctx.fillStyle = seed > 0.6 && !cheering ? ['#f1c27d', '#c68642', '#8d5524'][Math.floor(seed * 30) % 3] : helm;
    ctx.fillRect(x - 3, feet - 21, 6, 6);                                                               // helmet / head
  }

  // Near sideline: the chain crew holding the down marker and the first-down stick, plus photographers
  drawChainCrew(s, bot, t) {
    const ctx = this.x;
    const y = bot + 16;
    const marks = [[s.lx, '#ff8c2f', String(Math.min(4, s.dn || 1))]];
    if (s.lx + s.tg < 110) marks.push([s.lx + s.tg, '#ffe14d', '']);
    for (const [yd, col, label] of marks) {
      const x = this.toScreen(yd, 0).sx;
      ctx.fillStyle = '#20232a'; ctx.fillRect(x - 3, y + 6, 6, 8);              // crew member
      ctx.fillStyle = '#f4f4f4'; ctx.fillRect(x - 4, y - 2, 8, 8);
      ctx.fillStyle = '#111'; for (let k = 0; k < 4; k++) ctx.fillRect(x - 4 + k * 2, y - 2, 1, 8); // striped shirt
      ctx.fillStyle = '#e0ac69'; ctx.fillRect(x - 2, y - 7, 5, 5);
      ctx.fillStyle = col; ctx.fillRect(x - 1, y - 14, 3, 18);                  // pole
      ctx.fillRect(x - 6, y - 20, 13, 8);                                       // sign on top
      if (label) this.text(label, x + 1, y - 13, 7, '#000');
    }
    // photographers near each end zone
    for (const yd of [8, 112]) {
      const x = this.toScreen(yd, 0).sx + Math.sin(t * 0.4 + yd) * 6;
      ctx.fillStyle = '#2b2f38'; ctx.fillRect(x - 4, y - 4, 8, 14);
      ctx.fillStyle = '#c68642'; ctx.fillRect(x - 3, y - 10, 6, 6);
      ctx.fillStyle = '#111'; ctx.fillRect(x - 9, y - 9, 6, 5); ctx.fillRect(x - 14, y - 8, 5, 3); // camera + lens
      if ((Math.floor(t * 3 + yd) % 17) === 0) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(x - 12, y - 12, 4, 4); } // flash
    }
  }

  // Big football painted on the grass at the 50, with the game's name around it.
  // Drawn flat (squashed like the field) so it looks like paint, not a sticker.
  drawMidLogo() {
    const ctx = this.x;
    const c = this.toScreen(60, FIELD_H / 2);
    ctx.save();
    ctx.translate(Math.round(c.sx), Math.round(c.sy));
    ctx.scale(1, YS / XS);
    ctx.globalAlpha = 0.88;
    const rx = 150, ry = 78;
    const ball = () => { ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); };
    // white paint border, then the leather
    ctx.lineWidth = 16; ctx.strokeStyle = '#f4f4f4'; ball(); ctx.stroke();
    ctx.fillStyle = '#7a3f1c'; ball(); ctx.fill();
    ctx.save();
    ball(); ctx.clip();
    ctx.fillStyle = '#5c2d12'; // shading along the bottom
    ctx.beginPath(); ctx.ellipse(0, ry * 0.55, rx * 1.05, ry * 0.75, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4f4f4'; // stripes near the tips
    for (const sx of [-1, 1]) ctx.fillRect(sx * 104 - 8, -ry, 16, ry * 2);
    ctx.restore();
    ctx.lineWidth = 5; ctx.strokeStyle = '#2b1408'; ball(); ctx.stroke();
    // laces
    ctx.fillStyle = '#f4f4f4';
    ctx.fillRect(-48, -7, 96, 14);
    for (let i = -3; i <= 3; i++) ctx.fillRect(i * 14 - 4, -24, 8, 48);
    // the name, painted above and below
    this.text('SUPERBOWL', 0, -ry - 30, 44, '#f4f4f4', true);
    this.text('RIVALS', 0, ry + 74, 44, '#ffe14d', true);
    ctx.restore();
  }

  // ------------------------------------------------------------ weather
  drawWeather(s, dt) {
    const wx = s.wx;
    if (!wx || s.ph === 'weather') return; // the wheel hasn't stopped yet
    const w = WEATHER[wx];
    const fx = (w && w.fx) || {};
    const ctx = this.x;
    const y0 = TOP, y1 = H - 26, fh = y1 - y0, t = this.time || 0;
    const dir = s.wd < 0 ? -1 : 1, wmag = Math.min(1.6, Math.abs(s.wd || 0) / 3.5); // wind direction + strength on screen
    // One set of particles per weather
    if (!this.wxp || this.wxp.kind !== wx) {
      const mk = (n) => Array.from({ length: n || 0 }, () => ({ x: Math.random() * W, y: y0 + Math.random() * fh, s: 0.6 + Math.random() * 0.8, ph: Math.random() * 6 }));
      this.wxp = { kind: wx, rain: mk(fx.rain), snow: mk(fx.snow), hail: mk(fx.hail), streak: mk(fx.streak), dust: mk(fx.dust ? 90 : 0), flash: 0, bx: 0, rumble: 0 };
    }
    const P = this.wxp;
    const wrap = (p) => {
      if (p.y > y1) { p.y = y0; p.x = Math.random() * W; }
      if (p.x < -50) p.x += W + 100; else if (p.x > W + 50) p.x -= W + 100;
    };
    ctx.save();
    if (fx.tint) { ctx.fillStyle = fx.tint; ctx.fillRect(0, y0, W, fh); }
    // drifting cloud shadows
    if (fx.cloud) {
      ctx.fillStyle = 'rgba(20,30,40,0.13)';
      for (let i = 0; i < fx.cloud; i++) {
        const x = ((t * (10 + (i % 3) * 4) + i * 233) % (W + 400)) - 200;
        ctx.beginPath(); ctx.ellipse(x, y0 + 30 + ((i * 97) % (fh - 40)), 120 + (i % 4) * 30, 40 + (i % 3) * 12, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (fx.rainbow) {
      const cols = ['#ff3b3b', '#ff9f1a', '#ffe14d', '#3ddc4b', '#3b8cff', '#7a4dff'];
      ctx.globalAlpha = 0.28; ctx.lineWidth = 9;
      cols.forEach((c, i) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(W * 0.3, y1 + 60, 430 - i * 9, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); });
      ctx.globalAlpha = 1;
    }
    if (fx.sun) {
      const g = ctx.createRadialGradient(W - 40, y0 + 10, 10, W - 40, y0 + 10, 260);
      g.addColorStop(0, 'rgba(255,245,180,0.45)'); g.addColorStop(1, 'rgba(255,245,180,0)');
      ctx.fillStyle = g; ctx.fillRect(W - 320, y0, 320, 300);
      ctx.strokeStyle = 'rgba(255,240,170,0.18)'; ctx.lineWidth = 6;
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * (0.55 + i * 0.09) + Math.sin(t * 0.5 + i) * 0.02;
        ctx.beginPath(); ctx.moveTo(W - 40, y0 + 10); ctx.lineTo(W - 40 + Math.cos(a) * 300, y0 + 10 + Math.sin(a) * 300); ctx.stroke();
      }
    }
    // fog / haze / dust in the air: you can see around the ball, but not far downfield
    if (fx.fog) {
      const a = fx.fog, col = fx.fogc || '205,210,218';
      const fx0 = this.dball && this.disp ? this.toScreen(this.dball.x, 0).sx : W / 2;
      const reach = 1 - a * 0.45; // thinner fog = you see farther
      const g = ctx.createLinearGradient(0, 0, W, 0);
      const stop = (px, al) => g.addColorStop(Math.max(0, Math.min(1, px / W)), `rgba(${col},${al})`);
      stop(fx0 - 460 / reach, a); stop(fx0 - 200 / reach, a * 0.13); stop(fx0 + 170 / reach, a * 0.13); stop(fx0 + 430 / reach, a);
      if (fx0 + 430 / reach < W) g.addColorStop(1, `rgba(${col},${a})`);
      if (fx0 - 460 / reach > 0) g.addColorStop(0, `rgba(${col},${a})`);
      ctx.fillStyle = g; ctx.fillRect(0, y0, W, fh);
      ctx.fillStyle = `rgba(${col},0.16)`;
      for (let i = 0; i < 6; i++) {
        const x = ((t * (18 + wmag * 60) * (fx.dust ? dir : 1) + i * 197) % (W + 300) + W + 300) % (W + 300) - 150;
        ctx.beginPath(); ctx.ellipse(x, y0 + 50 + i * 60, 160, 22, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    // rain (virga = rain that dries up before it reaches the ground)
    if (P.rain.length) {
      const rs = fx.rs || 1, col = fx.rc || '185,205,255';
      const side = -90 + dir * wmag * 260;
      ctx.lineWidth = 2;
      for (const p of P.rain) {
        p.x += side * dt * p.s; p.y += 620 * rs * dt * p.s;
        if (fx.virga && p.y > y0 + fh * 0.45) { p.y = y0; p.x = Math.random() * W; }
        const fade = fx.virga ? Math.max(0, 1 - (p.y - y0) / (fh * 0.45)) : 1;
        ctx.strokeStyle = `rgba(${col},${0.7 * fade})`;
        const len = (rs < 0.8 ? 7 : 14) * p.s;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - side * 0.02 + 3, p.y - len); ctx.stroke();
        wrap(p);
      }
    }
    if (P.snow.length) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (const p of P.snow) {
        p.ph += dt * 2;
        p.x += (Math.sin(p.ph) * 20 - 12 + dir * wmag * 320) * dt; p.y += 55 * dt * p.s * (1 + wmag * 0.6);
        const z = p.s > 1.1 ? 5 : 3;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), z, z);
        wrap(p);
      }
    }
    if (P.hail.length) {
      const z = fx.hs || 3;
      for (const p of P.hail) {
        p.y += 520 * dt * p.s; p.x += dir * wmag * 120 * dt;
        ctx.fillStyle = 'rgba(235,245,255,0.95)'; ctx.fillRect(Math.round(p.x), Math.round(p.y), z, z);
        ctx.fillStyle = 'rgba(120,150,180,0.8)'; ctx.fillRect(Math.round(p.x) + z - 1, Math.round(p.y) + z - 1, 1, 1);
        if (p.y > y0 + ((p.ph * 997) % fh)) { // bounce off the turf
          ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(p.x - 2, p.y + 1, z + 4, 1);
          p.y = y0 - Math.random() * 40; p.x = Math.random() * W; p.ph = Math.random() * 6;
        }
        wrap(p);
      }
    }
    if (P.dust.length) {
      for (const p of P.dust) {
        p.x += dir * (300 + wmag * 300) * dt * p.s; p.y += Math.sin(t * 3 + p.ph) * 20 * dt;
        ctx.fillStyle = `rgba(${fx.dust},${0.35 + 0.3 * p.s / 1.4})`;
        ctx.fillRect(p.x, p.y, 6 * p.s, 2);
        wrap(p);
      }
    }
    if (P.streak.length) {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3;
      for (const p of P.streak) {
        p.x += dir * (500 + wmag * 300) * dt * p.s; p.y += Math.sin(t * 2 + p.ph) * 12 * dt;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - dir * 40 * p.s, p.y); ctx.stroke();
        wrap(p);
      }
    }
    if (fx.tornado) {
      // A twister wandering across the far side of the field, kicking up debris
      const tx = W / 2 + Math.sin(t * 0.13) * (W * 0.42), base = y0 + 70;
      for (let i = 0; i < 14; i++) {
        const yy = base - i * 6, rw = 6 + i * i * 0.55, sway = Math.sin(t * 2 + i * 0.4) * i * 0.8;
        ctx.fillStyle = `rgba(70,72,80,${0.55 - i * 0.02})`;
        ctx.beginPath(); ctx.ellipse(tx + sway, yy, rw, 4, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(60,50,40,0.7)';
      for (let i = 0; i < 10; i++) {
        const a = t * 6 + i * 0.63, r = 14 + (i % 3) * 8;
        ctx.fillRect(tx + Math.cos(a) * r, base - 4 + Math.sin(a) * 4 - (i % 4) * 6, 3, 3);
      }
    }
    if (fx.shimmer) {
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 4;
      for (let i = 0; i < 9; i++) {
        const yy = y1 - ((t * 25 + i * 60) % fh);
        ctx.beginPath();
        for (let x = 0; x <= W; x += 40) ctx.lineTo(x, yy + Math.sin(x * 0.03 + t * 3 + i) * 4);
        ctx.stroke();
      }
    }
    if (fx.frost) {
      // Ice creeping in from the edges of the screen
      const d = 46 * fx.frost;
      const edge = (x, y, w, h, gx0, gy0, gx1, gy1) => {
        const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
        g.addColorStop(0, 'rgba(225,242,255,0.55)'); g.addColorStop(1, 'rgba(225,242,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      };
      edge(0, y0, d, fh, 0, 0, d, 0); edge(W - d, y0, d, fh, W, 0, W - d, 0);
      edge(0, y0, W, d, 0, y0, 0, y0 + d); edge(0, y1 - d, W, d, 0, y1, 0, y1 - d);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 40; i++) {
        const side = i % 4, k = (i * 53) % 100 / 100;
        const x = side === 0 ? (i * 7) % d : side === 1 ? W - (i * 7) % d : k * W;
        const y = side === 2 ? y0 + (i * 5) % d : side === 3 ? y1 - (i * 5) % d : y0 + k * fh;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // lightning: a bolt and a white flash every so often
    if (fx.bolt) {
      if (P.flash <= 0 && Math.random() < fx.bolt * dt * 0.22) { P.flash = 0.35; P.bx = 80 + Math.random() * (W - 160); P.seed = Math.random() * 100; }
      if (P.flash > 0) {
        P.flash -= dt;
        ctx.fillStyle = `rgba(255,255,255,${Math.max(0, P.flash) * 0.9})`; ctx.fillRect(0, y0, W, fh);
        ctx.strokeStyle = `rgba(255,250,200,${Math.min(1, P.flash * 4)})`; ctx.lineWidth = 3;
        ctx.beginPath(); let x = P.bx, y = y0; ctx.moveTo(x, y);
        for (let i = 1; i <= 8; i++) { x += Math.sin(P.seed + i * 2.7) * 22; y += fh * 0.09; ctx.lineTo(x, y); }
        ctx.stroke();
      }
    }
    // dry thunder: the sky darkens and flickers with a rumble, no rain
    if (fx.rumble) {
      if (P.rumble <= 0 && Math.random() < dt * 0.12) P.rumble = 1.4;
      if (P.rumble > 0) {
        P.rumble -= dt;
        ctx.fillStyle = `rgba(10,10,25,${0.18 * Math.abs(Math.sin(P.rumble * 14)) * P.rumble})`; ctx.fillRect(0, y0, W, fh);
      }
    }
    ctx.restore();
    this.drawWeatherTag(s);
  }

  // Small weather badge in the bottom-left corner of the field
  drawWeatherTag(s) {
    const w = WEATHER[s.wx];
    if (!w || s.ph === 'weather') return; // don't spoil the wheel
    let label = w.name;
    if (s.wd) label += `  ${s.wd < 0 ? '◄' : '►'} ${Math.round(Math.abs(s.wd) * 4)} MPH`;
    const ctx = this.x;
    ctx.font = `9px "Press Start 2P", monospace`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(8, H - 26 - 24, tw + 16, 18);
    this.text(label, 16, H - 26 - 11, 9, s.wx === 'clear' || s.wx === 'c_clear' || s.wx === 'c_calm' ? '#9be59b' : '#9fd3ff', false, 'left');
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

  // Neon skins glow: draw the player with a colored blur around it
  drawPlayer(sx, sy, color, facing, moving, t, stunned, pose = 0, vx = 0, fall = 0, fallDir = 1, helmet = null) {
    const glow = glowFor(color) || glowFor(helmet);
    if (!glow) return this.drawPlayerBody(sx, sy, color, facing, moving, t, stunned, pose, vx, fall, fallDir, helmet);
    const ctx = this.x;
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 9 + 3 * Math.sin((this.time || 0) * 5 + sx * 0.05);
    this.drawPlayerBody(sx, sy, color, facing, moving, t, stunned, pose, vx, fall, fallDir, helmet);
    ctx.restore();
  }

  drawPlayerBody(sx, sy, color, facing, moving, t, stunned, pose = 0, vx = 0, fall = 0, fallDir = 1, helmet = null) {
    const ctx = this.x;
    sx = Math.round(sx); sy = Math.round(sy);
    if (pose === 4) {
      // Spin move: whirls around (facing flips fast) with speed lines
      facing = Math.sin((this.time || 0) * 38) > 0 ? 1 : -1;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(sx - 13, sy - 20, 3, 1); ctx.fillRect(sx + 10, sy - 14, 3, 1); ctx.fillRect(sx - 12, sy - 8, 4, 1);
      pose = 0;
    } else if (pose === 6) {
      // Hurdle: higher than a jump, knees tucked
      sy -= 7; pose = 2;
    } else if (pose === 5 && !(heroFor(color) || {}).buddy) {
      // Slide: leaning back feet-first with turf spraying up
      const dir = vx < -0.1 ? -1 : 1;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(sx, sy, 13, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(sx - dir * 4, sy); ctx.rotate(-dir * Math.PI * 0.4);
      this.drawPlayerBody(0, 0, color, dir, false, 0, 0, -1, 0, 0, 1, helmet);
      ctx.restore();
      ctx.fillStyle = 'rgba(120,190,90,0.8)';
      for (let k = 0; k < 4; k++) ctx.fillRect(sx + dir * (10 + k * 3), sy - 2 - ((k + Math.floor((this.time || 0) * 12)) % 3) * 2, 2, 2);
      return;
    }
    if (pose === 5) pose = 1; // Buddies slide on their belly
    const hel = helmet || color;
    const helWhite = hel === JERSEY_COLORS.white;
    if (pose === 3) {
      // Tackled: topple over from the feet (eased, with a small bounce at the end)
      const e = fall < 1 ? 1 - Math.pow(1 - fall, 2) : 1;
      const bounce = fall >= 1 ? 0 : Math.sin(fall * Math.PI) * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(sx + fallDir * 10 * e, sy, 8 + 6 * e, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(sx, sy - bounce);
      ctx.rotate(fallDir * e * Math.PI * 0.48);
      this.drawPlayerBody(0, 0, color, fallDir, false, 0, 0, -1, 0, 0, 1, hel);
      ctx.restore();
      if (fall > 0.75 && fall < 1) {
        // Dust kicked up when they hit the turf
        ctx.fillStyle = 'rgba(220,220,200,0.6)';
        for (let k = 0; k < 5; k++) ctx.fillRect(sx + fallDir * (14 + k * 4) - 2, sy - 2 - (k % 2) * 3, 3, 2);
      }
      return;
    }
    const noShadow = pose === -1;
    if (noShadow) pose = 0;
    const isWhite = color === JERSEY_COLORS.white;
    const outline = isWhite ? '#777' : shade(color, -70);
    // shadow
    if (!noShadow) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 8, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const bud = heroFor(color);
    if (bud && bud.buddy) return this.buddyPose(sx, sy, facing, moving, t, stunned, pose, vx, bud);
    if (pose === 1) {
      // Diving: stretched out flat, a little off the ground, arms reaching ahead
      const dir = vx < -0.1 ? -1 : vx > 0.1 ? 1 : facing;
      const y = sy - 9;
      ctx.fillStyle = outline; ctx.fillRect(sx - 13, y - 4, 26, 9);
      ctx.fillStyle = color; ctx.fillRect(sx - 12, y - 3, 18, 7);
      ctx.fillStyle = isWhite ? '#5a5a5a' : '#e8e8e8';
      ctx.fillRect(dir > 0 ? sx - 18 : sx + 12, y - 2, 7, 5); // legs trailing
      ctx.fillStyle = hel; ctx.fillRect(dir > 0 ? sx + 6 : sx - 14, y - 4, 8, 8); // helmet
      ctx.fillStyle = color; ctx.fillRect(dir > 0 ? sx + 13 : sx - 19, y - 1, 6, 3); // arms
      return;
    }
    if (pose === 2) sy -= 12; // jumping: body lifted off the shadow
    if (stunned) {
      // knocked down: lying flat
      ctx.fillStyle = outline; ctx.fillRect(sx - 11, sy - 7, 22, 8);
      ctx.fillStyle = color; ctx.fillRect(sx - 10, sy - 6, 14, 6);
      ctx.fillStyle = hel; ctx.fillRect(sx + 4, sy - 7, 7, 7);
      return;
    }
    const step = moving ? (Math.floor(t * 10) % 2 === 0 ? 2 : -2) : 0;
    const grinch = isGrinch(color);
    const metal = metalFor(color); // #2 silver / #3 bronze leaderboard skin
    const hero = heroFor(color);   // hero costume (shop)
    if (this.cape) drawCapeSide(ctx, sx, sy, facing, moving || this.capeWind, (this.time || 0) + t * 0.3, capeKind(this.cape));
    const pants = grinch ? '#2f6b17' : metal ? metal.dark : hero ? (hero.pants || hero.alt) : isWhite ? '#5a5a5a' : '#e8e8e8';
    // legs
    if (!this.noLegs) {
      ctx.fillStyle = pants;
      ctx.fillRect(sx - 5, sy - 8 + Math.max(0, step), 4, 8 - Math.max(0, step));
      ctx.fillRect(sx + 1, sy - 8 + Math.max(0, -step), 4, 8 - Math.max(0, -step));
      ctx.fillStyle = '#111';
      ctx.fillRect(sx - 5 + (step > 0 ? facing : 0), sy - 2, 4, 2);
      ctx.fillRect(sx + 1 + (step < 0 ? facing : 0), sy - 2, 4, 2);
    }
    // body
    ctx.fillStyle = outline;
    ctx.fillRect(sx - 7, sy - 20, 14, 13);
    ctx.fillStyle = color;
    ctx.fillRect(sx - 6, sy - 19, 12, 11);
    // stripe
    ctx.fillStyle = isWhite ? '#bbb' : shade(color, 45);
    ctx.fillRect(sx - 6, sy - 14, 12, 2);
    // arms
    if (!this.noArms) {
      ctx.fillStyle = color;
      ctx.fillRect(sx - 9, sy - 18 + (moving ? -step / 2 : 0), 3, 7);
      ctx.fillRect(sx + 6, sy - 18 + (moving ? step / 2 : 0), 3, 7);
    }
    // helmet
    ctx.fillStyle = helWhite ? '#777' : shade(hel, -70);
    ctx.fillRect(sx - 5, sy - 29, 10, 10);
    ctx.fillStyle = hel;
    ctx.fillRect(sx - 4, sy - 28, 8, 8);
    ctx.fillStyle = helWhite ? '#bbb' : '#fff';
    ctx.fillRect(sx - 1, sy - 28, 2, 8);
    if (grinch) this.grinchDetails(sx, sy, facing);
    else if (hero) this.heroDetails(sx, sy, facing, hero, moving ? step / 2 : 0);
    else {
      // facemask
      ctx.fillStyle = '#9e9e9e';
      ctx.fillRect(facing > 0 ? sx + 4 : sx - 6, sy - 25, 2, 5);
    }
    if (metal) this.metalShine(sx, sy, metal, moving ? step / 2 : 0);
    if (this.armor) drawArmor(ctx, sx, sy, facing, this.armor - 1, moving ? step / 2 : 0);
    if (this.crown) drawCrown(ctx, sx, sy - (this.armor ? 30 : 29));
  }

  // ---------------------------------------------------------------- touchdown celebrations
  // The scorer does an emote (e = seconds since it started). Arms (and legs for some) are drawn here
  // instead of the body's own, so the same moves work for every skin.
  drawEmote(sx, sy, color, helmet, facing, em, e, t) {
    const ctx = this.x;
    sx = Math.round(sx); sy = Math.round(sy);
    const f = facing > 0 ? 1 : -1;
    const own = heroFor(color), hay = own && own.hay ? own : null;   // HAYMAKER celebrates with bare arms and big red gloves
    const glove = hay ? hay.glove : own && (own.riot || own.noon || own.camp || own.storm) ? own.glove : '#ffffff';   // ROAD RIOT: bare arms, dark gloves. HIGH NOON: tan gloves. CAMPFIRE COMMANDO: brown gloves
    const limb = (x0, y0, x1, y1, c = hay ? hay.skin : own && own.riot ? own.skin : color) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      ctx.fillStyle = c;
      for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n) - 1, Math.round(y0 + ((y1 - y0) * i) / n) - 1, 3, 3);
    };
    const fist = hay ? 2 : 1;
    const hand = (x, y) => { ctx.fillStyle = glove; ctx.fillRect(Math.round(x) - fist, Math.round(y) - fist, fist * 2 + 1, fist * 2 + 1); };
    const ball = (x, y) => {
      ctx.fillStyle = '#5a2d0c'; ctx.fillRect(Math.round(x) - 4, Math.round(y) - 2, 8, 5);
      ctx.fillStyle = '#8b4513'; ctx.fillRect(Math.round(x) - 3, Math.round(y) - 2, 6, 4);
      ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 1);
    };
    const shadow = (w = 8) => { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(sx, sy, w, 3, 0, 0, Math.PI * 2); ctx.fill(); };
    const body = (x, y, rot = 0, legs = true) => {
      ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
      this.noArms = true; this.noLegs = !legs;
      this.drawPlayerBody(0, 0, color, f, false, t, 0, -1, 0, 0, 1, helmet);
      this.noArms = false; this.noLegs = false;
      ctx.restore();
    };
    const L = { x: sx - 7, y: sy - 18 }, R = { x: sx + 7, y: sy - 18 }; // shoulders
    const pop = (txt, x, y, c = '#ffe14d') => this.text(txt, x, y, 10, c, true);
    const title = (...a) => { if (!this.noTitle) pop(...a); };   // the shop previews show the name below instead
    if (em === 'spike') {
      shadow();
      const slam = e > 0.5;
      body(sx, sy + (slam && e < 0.8 ? 2 : 0));
      limb(L.x, L.y, L.x - 3, L.y + 7); hand(L.x - 3, L.y + 8);
      if (!slam) {
        // winding up with the ball over his head
        const up = Math.min(1, e / 0.35);
        const hx = R.x + 2 * f, hy = R.y - 14 * up;
        limb(R.x, R.y, hx, hy); hand(hx, hy); ball(hx, hy - 4);
      } else {
        limb(R.x, R.y, R.x + 6, R.y + 9); hand(R.x + 6, R.y + 10);
        const u = e - 0.5;
        const by = u < 0.12 ? -26 + (u / 0.12) * 26 : -Math.abs(Math.sin((u - 0.12) * 10)) * 14 * Math.exp(-(u - 0.12) * 1.3);
        const bx = R.x + 8 + Math.min(u, 2) * 9;
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(Math.round(bx) - 3, sy - 1, 7, 2);
        ball(bx, sy - 3 + by);
        if (u < 0.35) { ctx.fillStyle = 'rgba(230,230,200,0.8)'; for (let k = 0; k < 4; k++) ctx.fillRect(bx - 8 + k * 5, sy - 3 - (k % 2) * 3, 2, 2); }
        title('SPIKE!', sx, sy - 42);
      }
    } else if (em === 'flex') {
      shadow();
      const b = Math.abs(Math.sin(e * 4)) * 2;
      body(sx, sy - b);
      for (const s of [-1, 1]) {
        const S = s < 0 ? L : R;
        const ex = S.x + s * 6, ey = S.y - b, hx = ex, hy = ey - 9 - Math.round(Math.sin(e * 8) * 1);
        limb(S.x, S.y - b, ex, ey); limb(ex, ey, hx, hy); hand(hx, hy);
        ctx.fillStyle = color; ctx.fillRect(ex - 2, ey - 5, 4, 3); // the bicep
      }
      if (Math.sin(e * 8) > 0.3) { ctx.fillStyle = '#ffe14d'; ctx.fillRect(sx - 18, sy - 34, 2, 4); ctx.fillRect(sx + 17, sy - 34, 2, 4); ctx.fillRect(sx - 1, sy - 42, 2, 4); }
      title('FLEX', sx, sy - 48, '#ffffff');
    } else if (em === '67') {
      // palms up, hands going up and down like a scale: 6... 7...
      shadow();
      body(sx, sy);
      const o = Math.sin(e * 11);
      const ly = L.y + 6 - o * 5, ry = R.y + 6 + o * 5;
      limb(L.x, L.y, L.x - 6, ly); limb(R.x, R.y, R.x + 6, ry);
      ctx.fillStyle = glove; ctx.fillRect(L.x - 10, Math.round(ly), 7, 2); ctx.fillRect(R.x + 4, Math.round(ry), 7, 2);
      if (o > 0.2) pop('6', L.x - 7, ly - 6); else if (o < -0.2) pop('7', R.x + 7, ry - 6);
      title('6 7', sx, sy - 46, '#ffffff');
    } else if (em === 'griddy') {
      // heel taps side to side, arms swinging, then the goggles
      shadow();
      const st = Math.floor(e * 5) % 2 ? 1 : -1;
      const b = Math.abs(Math.sin(e * Math.PI * 5)) * 3;
      const goggles = (e > 1.2 && e < 1.8) || (e > 2.5 && e < 3.1);
      const pants = '#e8e8e8';
      // legs: one planted, the other kicks back with the heel up
      ctx.fillStyle = pants;
      const plant = st > 0 ? -4 : 1;
      ctx.fillRect(sx + plant, sy - 8 - b, 4, 8 + b);
      ctx.fillStyle = '#111'; ctx.fillRect(sx + plant, sy - 2, 4, 2);
      limb(sx - plant - 1, sy - 8 - b, sx - plant - 1 - st * 4, sy - 3 - b, pants);
      ctx.fillStyle = '#111'; ctx.fillRect(sx - plant - 2 - st * 4, sy - 4 - b, 3, 2);
      body(sx, sy - b, 0, false);
      if (goggles) {
        // hands up to the face making goggles
        limb(L.x, L.y - b, sx - 4, sy - 26 - b); limb(R.x, R.y - b, sx + 4, sy - 26 - b);
        ctx.strokeStyle = glove; ctx.lineWidth = 1;
        ctx.strokeRect(sx - 6.5, sy - 27.5 - b, 4, 4); ctx.strokeRect(sx + 2.5, sy - 27.5 - b, 4, 4);
      } else {
        limb(L.x, L.y - b, L.x - 2 + st * 5, L.y + 7 - b); hand(L.x - 2 + st * 5, L.y + 8 - b);
        limb(R.x, R.y - b, R.x + 2 - st * 5, R.y + 7 - b); hand(R.x + 2 - st * 5, R.y + 8 - b);
      }
      title('THE GRIDDY', sx, sy - 46, '#ffffff');
    } else if (em === 'takel') {
      // hopping from foot to foot with an L on the forehead
      shadow();
      const st = Math.floor(e * 4) % 2 ? 1 : -1;
      const b = Math.abs(Math.sin(e * Math.PI * 4)) * 3;
      const pants = '#e8e8e8';
      const plant = st > 0 ? -4 : 1;
      ctx.fillStyle = pants; ctx.fillRect(sx + plant, sy - 8 - b, 4, 8 + b);
      ctx.fillStyle = '#111'; ctx.fillRect(sx + plant, sy - 2, 4, 2);
      const kx = sx - plant - 1 + st * 6;                                 // the other leg kicks out to the side
      limb(sx - plant + 1, sy - 8 - b, kx, sy - 5 - b, pants);
      ctx.fillStyle = '#111'; ctx.fillRect(kx - 1, sy - 6 - b, 3, 2);
      body(sx, sy - b, 0, false);
      const F = f > 0 ? R : L, B2 = f > 0 ? L : R;
      // front hand up on the forehead making an L
      const hx = sx + f * 3, hy = sy - 27 - b;
      limb(F.x, F.y - b, F.x + f * 4, F.y - 6 - b); limb(F.x + f * 4, F.y - 6 - b, hx, hy + 2);
      ctx.fillStyle = glove; ctx.fillRect(hx - 1, hy - 5, 2, 7); ctx.fillRect(Math.min(hx, hx + f * 5), hy, 5, 2);
      // other arm swings with the hop
      limb(B2.x, B2.y - b, B2.x - f * 3 + st * 3, B2.y + 7 - b); hand(B2.x - f * 3 + st * 3, B2.y + 8 - b);
      if (Math.floor(e * 2) % 2) pop('L', sx + f * 14, sy - 36, '#7be36a');
      title('TAKE THE L', sx, sy - 46, '#7be36a');
    } else if (em === 'reindeer') {
      // riding a reindeer in laps around the end zone
      const rx = this.noTitle ? 6 : 26, ry = this.noTitle ? 3 : 11;
      const a = (e / 1.6) * Math.PI * 2;
      const px = Math.round(sx + Math.cos(a) * rx), py = Math.round(sy + Math.sin(a) * ry);
      const fr = -Math.sin(a) >= 0 ? 1 : -1;                              // facing the way it runs
      const gal = Math.sin(e * 18);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(px, py, 14, 3, 0, 0, Math.PI * 2); ctx.fill();
      const fur = '#9a6532', dark = '#5e3a18', belly = '#e2c296';
      const X = (dx) => px + dx * fr;                                     // x measured toward the front
      // legs (galloping) with dark hooves
      for (const [lx, ph] of [[-10, 0], [-7, 1], [6, 1], [9, 0]]) {
        const sw = Math.round((ph ? gal : -gal) * 2);
        ctx.fillStyle = fur; ctx.fillRect(X(lx) + sw, py - 9, 2, 8);
        ctx.fillStyle = dark; ctx.fillRect(X(lx) + sw, py - 2, 2, 2);
      }
      const by = py - 18 - Math.round(Math.abs(gal));                     // top of the back
      ctx.fillStyle = fur; ctx.fillRect(px - 12, by, 24, 10);
      ctx.fillStyle = belly; ctx.fillRect(px - 9, by + 8, 18, 2);
      ctx.fillStyle = '#f2efe6'; ctx.fillRect(X(-13) - 1, by, 3, 3);    // white tail
      // the rider sits on its back, toward the rear
      const rxp = X(-3);
      ctx.save(); this.noArms = true; this.noLegs = true;
      this.drawPlayerBody(rxp, by + 4, color, fr, false, t, 0, -1, 0, 0, 1, helmet);
      this.noArms = false; this.noLegs = false; ctx.restore();
      ctx.fillStyle = '#e8e8e8'; ctx.fillRect(rxp - 2, by + 1, 4, 6);    // leg down the side
      // neck and head in front of the rider
      ctx.fillStyle = fur;
      ctx.fillRect(X(8) - 2, by - 8, 5, 10);                              // neck
      ctx.fillRect(Math.min(X(9), X(16)), by - 12, 8, 6);                 // head
      ctx.fillStyle = belly; ctx.fillRect(Math.min(X(14), X(16)), by - 9, 3, 3);   // snout
      ctx.fillStyle = Math.sin(t * 8) > 0 ? '#ff2a2a' : '#ff8a8a';
      ctx.fillRect(X(17) - 1, by - 10, 3, 3);                             // shiny red nose
      ctx.fillStyle = '#111'; ctx.fillRect(X(12), by - 11, 1, 1);         // eye
      ctx.fillStyle = '#c9a06a';                                          // antlers
      for (const d of [9, 12]) {
        const ax = X(d);
        ctx.fillRect(ax, by - 18, 1, 6); ctx.fillRect(ax - 2, by - 17, 2, 1); ctx.fillRect(ax + 1, by - 15, 2, 1); ctx.fillRect(ax - 1, by - 19, 1, 1);
      }
      // one hand on the reins, one waving
      const sy0 = by - 14;                                               // shoulders
      const front = { x: rxp + fr * 7, y: sy0 }, back = { x: rxp - fr * 7, y: sy0 };
      limb(front.x, front.y, X(8), by - 4); hand(X(8), by - 4);
      ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(8), by - 4); ctx.lineTo(X(14), by - 8); ctx.stroke();
      const wv = Math.sin(e * 12) * 3;
      limb(back.x, back.y, back.x - fr * 2 + wv, back.y - 9); hand(back.x - fr * 2 + wv, back.y - 10);
      if (!this.noTitle) for (let k = 0; k < 3; k++) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(X(-16 - k * 5), py - 2 - (k % 2) * 2, 2, 2); }
      title('REINDEER RIDE!', sx, sy - 60, '#ff8080');
    } else if (em === 'countdown') {
      // NEW YEAR pass emote: counts 3, 2, 1 with a finger in the air, then a firework bursts over the head
      shadow();
      const n = Math.floor(e / 0.55);
      const hop = n >= 3 ? Math.abs(Math.sin(e * 9)) * 3 : 0;
      body(sx, sy - hop);
      if (n < 3) {
        limb(L.x, L.y, L.x - 3, L.y + 7); hand(L.x - 3, L.y + 8);
        const hx = R.x + 3 * f, hy = R.y - 12;
        limb(R.x, R.y, hx, hy); hand(hx, hy);
        pop(String(3 - n), sx, sy - 40 - ((e % 0.55) / 0.55) * 4);
      } else {
        for (const S of [L, R]) { const s = S === L ? -1 : 1; limb(S.x, S.y - hop, S.x + s * 5, S.y - 11 - hop); hand(S.x + s * 5, S.y - 12 - hop); }
        const u = Math.min(1, (e - 1.65) / 0.7), cy = sy - 50, cols = ['#ff4f9a', '#4fc3ff', '#ffd23f', '#7be36a', '#b388ff'];
        if (u < 0.25) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(sx - 1, Math.round(sy - 20 - u * 120), 2, 4); }
        else {
          const r = (u - 0.25) * 30;
          for (let a = 0; a < 12; a++) { const an = (a / 12) * Math.PI * 2; ctx.fillStyle = cols[a % cols.length]; ctx.fillRect(Math.round(sx + Math.cos(an) * r), Math.round(cy + Math.sin(an) * r * 0.8), 2, 2); }
        }
        if (Math.floor(e * 8) % 2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(sx - 16, sy - 30, 2, 2); ctx.fillRect(sx + 15, sy - 26, 2, 2); }
        title('HAPPY 2027!', sx, sy - 66, '#ffd23f');
      }
    } else if (em === 'sparklers') {
      // FIREWORKS FESTIVAL emote: spin a sparkler in each hand in big circles, leaving glowing trails
      shadow();
      const hop = Math.abs(Math.sin(e * 5)) * 2;
      body(sx, sy - hop);
      const cols = ['#ffffff', '#fff3a0', '#ffd23f', '#ff8a3d', '#ff4f9a'];
      for (const S of [L, R]) {
        const s = S === L ? -1 : 1, a = e * 9 * s + (s < 0 ? Math.PI : 0);
        const hx = S.x + s * 5 + Math.cos(a) * 5, hy = S.y - 4 - hop + Math.sin(a) * 7;
        limb(S.x, S.y - hop, hx, hy); hand(hx, hy);
        const tx = hx + Math.cos(a) * 5, ty = hy + Math.sin(a) * 5;
        ctx.fillStyle = '#8a8a90'; ctx.fillRect(Math.round((hx + tx) / 2), Math.round((hy + ty) / 2), 1, 1);
        for (let k = 0; k < 9; k++) {                                   // the trail behind the tip
          const b = a - k * 0.32 * s, px2 = S.x + s * 5 + Math.cos(b) * 10, py2 = S.y - 4 - hop + Math.sin(b) * 12;
          ctx.globalAlpha = 1 - k / 10; ctx.fillStyle = cols[Math.min(4, k >> 1)];
          ctx.fillRect(Math.round(px2), Math.round(py2), k < 2 ? 2 : 1, k < 2 ? 2 : 1);
        }
        ctx.globalAlpha = 1;
        if (Math.floor(e * 20) % 2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(tx) + s * 2, Math.round(ty) - 2, 1, 1); ctx.fillRect(Math.round(tx) - s, Math.round(ty) + 2, 1, 1); }
      }
      title('SPARKLE!', sx, sy - 52, '#ffd23f');
    } else if (em === 'robot') {
      // stiff, snappy robot moves
      shadow();
      const k = Math.floor(e / 0.32) % 4;
      const jx = k % 2 ? 1 : 0;
      body(sx + jx, sy);
      const P = [[[-6, 0, -6, -8], [6, 0, 6, 8]], [[-6, 0, -6, 8], [6, 0, 6, -8]], [[-8, 0, -8, 0], [8, 0, 8, 0]], [[-6, 0, -6, -8], [6, 0, 6, -8]]][k];
      const [a, c] = P;
      limb(L.x + jx, L.y, L.x + jx + a[0], L.y + a[1]); limb(L.x + jx + a[0], L.y + a[1], L.x + jx + a[2], L.y + a[3]); hand(L.x + jx + a[2], L.y + a[3]);
      limb(R.x + jx, R.y, R.x + jx + c[0], R.y + c[1]); limb(R.x + jx + c[0], R.y + c[1], R.x + jx + c[2], R.y + c[3]); hand(R.x + jx + c[2], R.y + c[3]);
      if (Math.floor(e * 6) % 2) { ctx.fillStyle = '#7fe8ff'; ctx.fillRect(sx - 14, sy - 34, 2, 2); ctx.fillRect(sx + 13, sy - 30, 2, 2); }
      title('BEEP BOOP', sx, sy - 46, '#7fe8ff');
    } else if (em === 'backflip') {
      // two backflips with a landing puff
      const u = (e % 1.4) / 1.2;
      const air = u < 1 ? u : 1;
      const h = Math.sin(Math.PI * air) * 24;
      shadow(8 - h / 6);
      const rot = -f * Math.PI * 2 * (air < 1 ? air * air * (3 - 2 * air) : 1);
      ctx.save(); ctx.translate(sx, sy - 14 - h); ctx.rotate(rot); ctx.translate(-sx, -(sy - 14));
      body(sx, sy);
      limb(L.x, L.y, L.x - 3, L.y - 9); hand(L.x - 3, L.y - 10); limb(R.x, R.y, R.x + 3, R.y - 9); hand(R.x + 3, R.y - 10);
      ctx.restore();
      if (u > 0.95 && u < 1.15) { ctx.fillStyle = 'rgba(230,230,200,0.8)'; for (let k = 0; k < 5; k++) ctx.fillRect(sx - 10 + k * 5, sy - 2 - (k % 2) * 2, 2, 2); }
      title('BACKFLIP!', sx, sy - 52);
    } else if (em === 'shuffle') {
      // NEON SHUFFLE (original): fast heel-toe footwork sliding in and out, fists pumping, and a glowing
      // dance floor: neon footprints flash under every step and fade
      const NEON_C = ['#2ef2ff', '#ff3df2', '#b6ff2e', '#ffe14d'];
      const step = Math.floor(e * 6), u = (e * 6) % 1;
      for (let k = 0; k < 4; k++) {                                   // footprints from the last few steps
        const s = step - k; if (s < 0) break;
        ctx.globalAlpha = Math.max(0, 1 - (k + u) * 0.22);
        ctx.fillStyle = NEON_C[((s % 4) + 4) % 4];
        const px0 = sx + (s % 2 ? 3 : -7) + ((s * 7) % 5) - 2;
        ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 4;
        ctx.fillRect(px0, sy - 2, 5, 3);
      }
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
      shadow(9);
      const sw = Math.sin(e * Math.PI * 6);                             // feet slide in and out
      const b = Math.abs(sw) * 2;
      const pants = '#e8e8e8';
      const lift = (s) => Math.max(0, s) * 3;
      const lf = { x: sx - 3 - sw * 4, y: sy - 1 - lift(sw) }, rf = { x: sx + 3 + sw * 4, y: sy - 1 - lift(-sw) };
      limb(sx - 2, sy - 8 - b, lf.x, lf.y - 1, pants); limb(sx + 2, sy - 8 - b, rf.x, rf.y - 1, pants);
      ctx.fillStyle = '#111'; ctx.fillRect(Math.round(lf.x) - 2, Math.round(lf.y) - 1, 4, 2); ctx.fillRect(Math.round(rf.x) - 2, Math.round(rf.y) - 1, 4, 2);
      body(sx, sy - b, 0, false);
      const pump = Math.sin(e * Math.PI * 6);                           // fists pump up and down, opposite each other
      const lh = { x: sx - 4 + f * 4, y: L.y + 4 - pump * 5 - b }, rh = { x: sx + 4 + f * 4, y: R.y + 4 + pump * 5 - b };
      limb(L.x, L.y - b, lh.x - 3, lh.y + 3); limb(lh.x - 3, lh.y + 3, lh.x, lh.y); hand(lh.x, lh.y);
      limb(R.x, R.y - b, rh.x + 3, rh.y + 3); limb(rh.x + 3, rh.y + 3, rh.x, rh.y); hand(rh.x, rh.y);
      if (step % 2) { ctx.fillStyle = NEON_C[step % 4]; ctx.fillRect(sx - 16, sy - 36, 2, 2); ctx.fillRect(sx + 15, sy - 32, 2, 2); }
      title('NEON SHUFFLE', sx, sy - 46, NEON_C[Math.floor(e * 3) % 4]);
    } else if (em === 'worm') {
      // THE WORM: drop to the floor and ripple along it, then pop back up
      const T = 3.2, w = e % T;
      const lay = w < 0.35 ? w / 0.35 : w > T - 0.35 ? (T - w) / 0.35 : 1;  // 0 standing .. 1 lying flat
      const ph = Math.max(0, w - 0.35) * 8;
      const wave = lay >= 1 ? Math.sin(ph) : 0;
      const slide = Math.min(1, Math.max(0, w - 0.35) / 2.5) * 10 - 5; // creeps forward along the ground
      const fx = sx - f * 14 * lay + f * slide * lay;                  // where the feet are
      const fy = sy - 6 * lay - Math.max(0, wave) * 7;                 // hips/feet kick up on the wave
      const rot = f * (Math.PI / 2 * lay - 0.45 * Math.max(0, -wave) * lay); // then the chest rises
      shadow(14 * lay + 8 * (1 - lay));
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(rot); ctx.translate(-fx, -fy);
      body(fx, fy);
      ctx.restore();
      // arms reach from the chest down to the floor in front, pushing the wave along
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const chest = { x: fx + 18 * sr, y: fy - 18 * cr };
      const hx = chest.x + f * 6 * lay, hy = lay > 0.5 ? sy - 1 : chest.y + 8;
      limb(chest.x, chest.y, hx, hy); hand(hx, hy);
      limb(chest.x - f, chest.y + 2, hx - f * 3, hy); hand(hx - f * 3, hy);
      if (lay >= 1 && Math.sin(ph) > 0.85) { ctx.fillStyle = 'rgba(230,230,200,0.8)'; for (let k = 0; k < 3; k++) ctx.fillRect(fx - 3 + k * 3, sy - 2 - (k % 2), 2, 2); }
      title('THE WORM', sx, sy - 46, '#ffffff');
    } else {
      this.drawPlayerBody(sx, sy, color, f, false, t, 0, 0, 0, 0, 1, helmet);
    }
  }

  // Buddies (shop): a squishy jelly blob instead of a player. Diving and lying down turn the whole
  // blob on its side; otherwise it waddles on stubby legs with bubbles floating off the top.
  buddyPose(sx, sy, facing, moving, t, stunned, pose, vx, b) {
    const ctx = this.x;
    if (pose === 1 || stunned) {
      const dir = pose === 1 ? (vx < -0.1 ? -1 : vx > 0.1 ? 1 : facing) : facing;
      ctx.save();
      ctx.translate(sx - dir * 12, sy - (pose === 1 ? 9 : 2));
      ctx.rotate(dir * Math.PI / 2);
      this.drawBuddy(0, 0, dir, false, t, b, !stunned);
      ctx.restore();
      return;
    }
    if (pose === 2) sy -= 12; // jumping
    if (this.cape) drawCapeSide(ctx, sx, sy + 3, facing, moving || this.capeWind, (this.time || 0) + t * 0.3, capeKind(this.cape));
    this.drawBuddy(sx, sy, facing, moving, t, b, true);
    if (this.crown) drawCrown(ctx, sx, sy - 25);
  }

  // Earth Buddy: a blocky buddy with a carved mask over its face, glowing purple eyes, a sprout on top,
  // a leaf drifting past and a tree emblem on its belly. b.pat picks the surface (stone + moss, gold, crystal...).
  drawEarthBuddy(sx, sy, facing, moving, t, b, extras) {
    const ctx = this.x, time = this.time || 0;
    const f = facing > 0 ? 1 : -1;
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(sx + x, sy + y, w, h); };
    const step = moving ? (Math.floor(t * 10) % 2 === 0 ? 1 : -1) : 0;
    const bob = moving ? Math.abs(step) : 0;
    const top = -24 + bob, bot = -5 + bob, h = bot - top;
    // short square legs
    px(-6, -5 + Math.max(0, step), 4, 5 - Math.max(0, step), b.trim);
    px(2, -5 + Math.max(0, -step), 4, 5 - Math.max(0, -step), b.trim);
    px(-5, -5 + Math.max(0, step), 2, 4 - Math.max(0, step), b.alt);
    px(3, -5 + Math.max(0, -step), 2, 4 - Math.max(0, -step), b.alt);
    // little pointed arms
    const arm = moving ? step : Math.round(Math.sin(time * 2 + sx) * 0.6);
    if (!this.noArms) {
      px(-10, top + 10 - arm, 3, 2, b.trim); px(-11, top + 11 - arm, 1, 1, b.trim);
      px(7, top + 10 + arm, 3, 2, b.trim); px(10, top + 11 + arm, 1, 1, b.trim);
    }
    // the block body: outline, then a top-to-bottom fade
    px(-7, top - 1, 14, 1, b.trim); px(-8, top, 1, h, b.trim); px(7, top, 1, h, b.trim); px(-7, bot, 14, 1, b.trim);
    const P = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    const mix = (a, c, u) => { const A = P(a), C = P(c); return `rgb(${A.map((v, i) => Math.round(v + (C[i] - v) * u)).join(',')})`; };
    for (let r = 0; r < h; r++) {
      const u = r / (h - 1);
      const col = b.mid ? (u < 0.5 ? mix(b.main, b.mid, u * 2) : mix(b.mid, b.alt, (u - 0.5) * 2)) : mix(b.main, b.alt, u);
      px(-7, top + r, 14, 1, col);
    }
    const tw = (i) => Math.sin(time * 5 + i * 2.1 + sx * 0.05) > 0.2;
    const dots = (list, c) => { for (const [x, y] of list) px(x, top + y, 1, 1, c); };
    ctx.save();
    if (b.pat === 'earth') {
      // green jelly bottom, grey stone top with moss
      px(-7, top - 1, 14, 2, '#4f9a2f'); dots([[-6, 1], [-3, 1], [2, 1], [5, 1], [-5, 2], [4, 2]], '#6cc24a');
      ctx.globalAlpha = 0.35; dots([[-6, 15], [4, 16], [-2, 17], [5, 13]], '#ffffff');
    } else if (b.pat === 'gold') {
      ctx.globalAlpha = 0.6; dots([[2, 3], [-3, 15], [5, 9], [-5, 12]], '#fff3a8');
      [[-4, 4], [4, 15]].forEach(([x, y], i) => { if (tw(i * 3)) { ctx.globalAlpha = 0.9; px(x, top + y - 1, 1, 3, '#fffbe0'); px(x - 1, top + y, 3, 1, '#fffbe0'); } });
    } else if (b.pat === 'quack') {
      ctx.globalAlpha = 0.4;
      px(-6, top + 1, 5, 5, '#c8d4ff'); px(1, top + 7, 5, 6, '#e08cf2'); px(-6, top + 12, 4, 6, '#6b5be0'); px(2, top + 13, 4, 5, '#8fb0ff');
      ctx.globalAlpha = 0.8;
      dots([[-6, 7], [-5, 7], [-4, 8], [-3, 8], [-2, 9], [1, 12], [2, 13], [3, 13], [4, 13], [5, 12], [-2, 14], [-2, 15], [-1, 16]], '#efe6ff');
    } else if (b.pat === 'gummy') {
      ctx.globalAlpha = 0.55;
      dots([[-5, 1], [-2, 2], [2, 1], [5, 3], [-6, 5], [4, 6], [-4, 9], [1, 9], [5, 10], [-6, 12], [-2, 13], [3, 13], [-4, 15], [0, 16], [5, 16], [2, 17]], '#ffffff');
    } else if (b.pat === 'galaxy') {
      ctx.globalAlpha = 0.5;
      px(-6, top + 12, 5, 3, '#ff4fd8'); px(1, top + 14, 5, 3, '#36c9e8'); px(-3, top + 16, 4, 2, '#c03ad0');
      ctx.globalAlpha = 1;
      [[-5, 1], [3, 2], [5, 6], [-2, 10], [4, 15], [-5, 13], [0, 17], [-1, 3], [2, 11]].forEach(([x, y], i) => px(x, top + y, 1, 1, tw(i) ? '#ffffff' : '#9d8cff'));
    } else if (b.pat === 'cube') {
      // dark cube stone with glowing purple runes
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(time * 3 + sx * 0.1);
      px(1, top + 13, 1, 3, b.emblem); px(2, top + 13, 2, 1, b.emblem); px(4, top + 15, 2, 1, b.emblem); px(5, top + 16, 1, 2, b.emblem);
      px(-6, top + 16, 2, 1, b.emblem); px(-6, top + 14, 1, 2, b.emblem);
      ctx.globalAlpha = 0.7; dots([[-3, 2], [4, 3], [-5, 10], [5, 8]], '#9a7ad0');
    } else if (b.pat === 'gem') {
      const facets = [[-6, 1, 4, 1], [-2, 1, 3, -1], [2, 2, 4, 1], [-6, 7, 3, -1], [-3, 6, 4, 1], [2, 8, 4, -1], [-6, 13, 4, 1], [-1, 12, 4, -1], [3, 14, 3, 1]];
      facets.forEach(([x, y, w, d], i) => {
        ctx.globalAlpha = 0.5;
        const c = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#9fb4cc' : '#d8e6f5';
        for (let r = 0; r < w; r++) { const xx = d > 0 ? x + r : x + w - 1 - r; if (xx >= -7 && xx + w - r <= 7) px(xx, top + y + r, w - r, 1, c); }
      });
      [[-4, 3], [3, 5], [-1, 16]].forEach(([x, y], i) => { if (tw(i * 2)) { ctx.globalAlpha = 1; px(x, top + y - 1, 1, 3, '#ffffff'); px(x - 1, top + y, 3, 1, '#ffffff'); } });
    }
    // the carved mask over the top half: planks with a jagged, toothy bottom edge
    const mTop = top + 1, mBot = top + 11;
    ctx.globalAlpha = b.maskA;
    px(-6, mTop, 12, mBot - mTop, b.mask);
    for (let x = -6; x < 6; x += 2) px(x, mBot, 1, 1 + ((x + 6) % 4 === 0 ? 1 : 0), b.mask); // teeth
    ctx.globalAlpha = Math.min(1, b.maskA + 0.1);
    const groove = mix(b.mask, '#000000', 0.35);
    for (const x of [-4, -1, 2, 4]) px(x, mTop + 1, 1, mBot - mTop - 2, groove);              // plank grooves
    px(-5, mBot - 2, 10, 1, groove);                                                      // the grin line
    ctx.globalAlpha = Math.min(1, b.maskA) * 0.5; px(-6, mTop, 12, 1, '#ffffff');          // light on the top edge
    if (b.pat === 'earth') { ctx.globalAlpha = 0.9; px(-6, mTop + 2, 1, 1, '#c0392b'); px(5, mTop + 2, 1, 1, '#c0392b'); px(-6, mTop + 7, 1, 1, '#e06a6a'); px(5, mTop + 7, 1, 1, '#e06a6a'); }
    // tree emblem on the belly: a ring with a little tree
    ctx.globalAlpha = 0.75;
    px(-2, top + 13, 4, 1, b.emblem); px(-3, top + 14, 1, 3, b.emblem); px(2, top + 14, 1, 3, b.emblem); px(-2, top + 17, 4, 1, b.emblem);
    px(-1, top + 14, 2, 1, b.emblem); px(0, top + 15, 1, 2, b.emblem);
    // shine down the left side
    ctx.globalAlpha = 0.25; px(-7, top + 1, 1, h - 3, '#ffffff');
    ctx.restore();
    // glowing purple eyes in dark holes, looking where it's going
    const ex = f > 0 ? 0 : -1;
    ctx.save();
    ctx.shadowColor = '#b04dff'; ctx.shadowBlur = 4;
    for (const x of [-5 + ex, 1 + ex]) {
      px(x, top + 4, 4, 4, '#0b0612');
      px(x + 1, top + 5, 2, 2, '#b04dff');
      px(x + 1, top + 5, 1, 1, '#ffffff');
    }
    ctx.restore();
    if (!extras) return;
    // a sprout on top
    const sw = Math.round(Math.sin(time * 2.5 + sx * 0.1) * 0.6);
    px(0, top - 3, 1, 2, '#4f8f2a'); px(-2 + sw, top - 4, 2, 1, '#7ad04a'); px(1 + sw, top - 4, 2, 1, '#7ad04a');
    // a leaf drifting down beside its head
    const ph = (time * 0.35 + (sx % 11) * 0.07) % 1;
    const lx = (f > 0 ? 6 : -8) + Math.round(Math.sin(ph * 9) * 3), ly = top - 14 + Math.round(ph * 12);
    ctx.save(); ctx.globalAlpha = Math.min(1, 2 * (1 - ph));
    px(lx, ly, 2, 1, b.leaf); px(lx + (Math.sin(ph * 9) > 0 ? 1 : -1), ly - 1, 2, 1, b.leaf);
    ctx.restore();
  }

  drawBuddy(sx, sy, facing, moving, t, b, bubbles) {
    if (b.earth) return this.drawEarthBuddy(sx, sy, facing, moving, t, b, bubbles);
    const ctx = this.x, time = this.time || 0, k = b.key.slice(3);
    const f = facing > 0 ? 1 : -1;
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(sx + x, sy + y, w, h); };
    const step = moving ? (Math.floor(t * 10) % 2 === 0 ? 1 : -1) : 0;
    const bob = moving ? Math.abs(step) : 0;              // body hops a little while walking
    const top = -24 + bob, bot = -5 + bob;                // body rows (inclusive top, exclusive bottom)
    const h = bot - top;
    // stubby legs
    px(-6, -5 + Math.max(0, step), 4, 5 - Math.max(0, step), b.trim);
    px(2, -5 + Math.max(0, -step), 4, 5 - Math.max(0, -step), b.trim);
    px(-5, -5 + Math.max(0, step), 2, 4 - Math.max(0, step), b.alt);
    px(3, -5 + Math.max(0, -step), 2, 4 - Math.max(0, -step), b.alt);
    // stubby arms (they flap while walking)
    const arm = moving ? step : Math.round(Math.sin(time * 2 + sx) * 0.6);
    if (!this.noArms) {
      px(-10, top + 9 - arm, 3, 3, b.trim); px(-9, top + 10 - arm, 2, 1, b.mid || b.main);
      px(7, top + 9 + arm, 3, 3, b.trim); px(7, top + 10 + arm, 2, 1, b.mid || b.main);
    }
    // outline, then the body as a top-to-bottom color fade with rounded corners
    px(-7, top - 1, 14, 1, b.trim); px(-8, top, 1, h, b.trim); px(7, top, 1, h, b.trim); px(-7, bot, 14, 1, b.trim);
    const mix = (a, c, u) => {
      const p = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
      const A = p(a), C = p(c);
      return `rgb(${A.map((v, i) => Math.round(v + (C[i] - v) * u)).join(',')})`;
    };
    for (let r = 0; r < h; r++) {
      const u = r / (h - 1);
      const col = b.mid ? (u < 0.5 ? mix(b.main, b.mid, u * 2) : mix(b.mid, b.alt, (u - 0.5) * 2)) : mix(b.main, b.alt, u);
      const inset = r === 0 || r === h - 1 ? 1 : 0;
      px(-7 + inset, top + r, 14 - inset * 2, 1, col);
    }
    px(-7, top, 1, 1, b.trim); px(6, top, 1, 1, b.trim); px(-7, bot - 1, 1, 1, b.trim); px(6, bot - 1, 1, 1, b.trim);
    // the little squished bump on top, where the bubbles come out
    px(f > 0 ? 0 : -4, top - 2, 4, 1, b.trim); px(f > 0 ? 1 : -3, top - 3, 2, 1, b.trim); px(f > 0 ? 1 : -3, top - 2, 2, 1, b.main);
    // pattern for each Buddy
    const tw = (i) => Math.sin(time * 5 + i * 2.1 + sx * 0.05) > 0.2;
    const inBody = (x, y) => x >= -7 && x < 7 && y >= top && y < bot;
    const dots = (list, c) => { for (const [x, y] of list) if (inBody(x, top + y)) px(x, top + y, 1, 1, c); };
    ctx.save();
    if (k === 'water') {
      ctx.globalAlpha = 0.8;
      [[-5, 3], [3, 2], [-2, 12], [4, 14], [-4, 16], [1, 9]].forEach(([x, y], i) => { if (tw(i)) px(x, top + y, 1, 1, '#ffffff'); });
    } else if (k === 'gold') {
      [[-4, 3], [4, 13]].forEach(([x, y], i) => {
        if (!tw(i * 3)) return;
        ctx.globalAlpha = 0.9; px(x, top + y - 1, 1, 3, '#fffbe0'); px(x - 1, top + y, 3, 1, '#fffbe0');
      });
      ctx.globalAlpha = 0.6; dots([[2, 3], [-3, 14], [5, 8]], '#fff3a8');
    } else if (k === 'quack') {
      // cracked crystal: lighter and darker facets split by bright lines
      ctx.globalAlpha = 0.45;
      px(-6, top + 1, 5, 5, '#b9c4ff'); px(1, top + 7, 5, 6, '#e08cf2'); px(-6, top + 12, 4, 6, '#6b5be0'); px(2, top + 1, 4, 4, '#8f7bf0');
      ctx.globalAlpha = 0.85;
      dots([[-1, 1], [-1, 2], [0, 3], [0, 4], [1, 5], [-6, 7], [-5, 7], [-4, 8], [-3, 8], [-2, 9], [-1, 10], [0, 11], [1, 12],
        [2, 13], [3, 13], [4, 13], [5, 12], [-2, 14], [-2, 15], [-1, 16], [-1, 17], [5, 6], [4, 6], [3, 7]], '#efe6ff');
      [[-4, 2], [3, 10]].forEach(([x, y], i) => { if (tw(i)) px(x, top + y, 1, 1, '#ffffff'); });
    } else if (k === 'gummy') {
      // sugar-coated: lots of tiny white specks
      ctx.globalAlpha = 0.55;
      dots([[-5, 1], [-2, 2], [2, 1], [5, 3], [-6, 5], [-1, 6], [4, 6], [-4, 9], [1, 9], [5, 10], [-6, 12], [-2, 12], [3, 13],
        [-4, 15], [0, 15], [5, 16], [-6, 17], [2, 17]], '#ffffff');
    } else if (k === 'galaxy') {
      ctx.globalAlpha = 0.5;
      px(-6, top + 4, 5, 3, '#ff4fd8'); px(-5, top + 5, 6, 1, '#ff4fd8');
      px(1, top + 11, 5, 3, '#36c9e8'); px(-3, top + 14, 4, 2, '#c03ad0');
      ctx.globalAlpha = 1;
      [[-5, 1], [3, 2], [5, 6], [-2, 9], [4, 15], [-5, 13], [0, 17], [-1, 3], [2, 11]].forEach(([x, y], i) => {
        px(x, top + y, 1, 1, tw(i) ? '#ffffff' : '#9d8cff');
      });
    } else if (k === 'gem') {
      // cut diamond: light and shadowed triangle facets that glint
      const facets = [[-6, 1, 4, 1], [-2, 1, 3, -1], [2, 2, 4, 1], [-6, 7, 3, -1], [-3, 6, 4, 1], [2, 8, 4, -1], [-6, 13, 4, 1], [-1, 12, 4, -1], [3, 14, 3, 1]];
      facets.forEach(([x, y, w, d], i) => {
        ctx.globalAlpha = 0.5;
        const c = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#9fb4cc' : '#d8e6f5';
        for (let r = 0; r < w; r++) { const xx = d > 0 ? x + r : x + w - 1 - r; if (inBody(xx, top + y + r)) px(xx, top + y + r, w - r, 1, c); }
      });
      ctx.globalAlpha = 0.75;
      dots([[-6, 6], [-5, 6], [-4, 5], [-3, 5], [-2, 4], [1, 11], [2, 11], [3, 10], [4, 10], [5, 9], [-5, 12], [-4, 12], [-3, 13], [-2, 13], [0, 7], [0, 8], [1, 16], [2, 16]], '#7f93ad');
      [[-4, 3], [3, 5], [-1, 15], [4, 12]].forEach(([x, y], i) => {
        if (!tw(i * 2)) return;
        ctx.globalAlpha = 1; px(x, top + y - 1, 1, 3, '#ffffff'); px(x - 1, top + y, 3, 1, '#ffffff');
      });
      // the little ring on its belly
      ctx.globalAlpha = 0.55; px(-2, top + 13, 4, 1, '#ffffff'); px(-3, top + 14, 1, 2, '#ffffff'); px(2, top + 14, 1, 2, '#ffffff'); px(-2, top + 16, 4, 1, '#ffffff');
    } else if (k === 'holo') {
      // holofoil: rainbow shine that slides across the body, plus glitter
      const hues = ['#ff7ad9', '#b48cff', '#6fc8ff', '#6ff0b4', '#fff27a'];
      ctx.globalAlpha = 0.35;
      for (let r = 0; r < h; r++) {
        const band = Math.floor(((r + time * 9) / 4) % hues.length);
        const x0 = -7 + ((r + Math.floor(time * 6)) % 5);
        px(x0, top + r, 4, 1, hues[band]);
      }
      ctx.globalAlpha = 0.8;
      [[-5, 2], [2, 3], [5, 6], [-3, 8], [3, 11], [-6, 14], [1, 16], [-1, 4], [4, 17]].forEach(([x, y], i) => {
        px(x, top + y, 1, 1, tw(i) ? '#ffffff' : '#ffd6f4');
      });
      // the belly emblem: a ring with a face peeking out
      ctx.globalAlpha = 0.8; px(-2, top + 12, 4, 1, '#ffffff'); px(-3, top + 13, 1, 3, '#ffffff'); px(2, top + 13, 1, 3, '#ffffff'); px(-2, top + 16, 4, 1, '#ffffff');
      ctx.globalAlpha = 0.6; px(-2, top + 13, 4, 1, '#5a2a70');
    }
    // shine down the left side so it looks like jelly
    ctx.globalAlpha = 0.35; px(-6, top + 1, 1, h - 4, '#ffffff'); px(-5, top + 1, 3, 1, '#ffffff');
    ctx.restore();
    // face: big shiny eyes that look where it's going, and a tiny mouth
    const ex = f > 0 ? 0 : -1;
    for (const x of [-5 + ex, 1 + ex]) {
      px(x, top + 6, 4, 3, b.eye); px(x + 1, top + 5, 2, 5, b.eye);          // round eye
      px(x + 1, top + 6, 1, 1, '#ffffff');                                    // big shine
      px(x + 2, top + 8, 1, 1, 'rgba(255,255,255,0.6)');                      // little shine
    }
    px(-1 + ex, top + 12, 3, 1, b.eye);
    // a little star on the belly
    ctx.save(); ctx.globalAlpha = 0.55;
    px(-1, top + 14, 1, 3, '#ffffff'); px(-2, top + 15, 3, 1, '#ffffff');
    ctx.restore();
    // bubbles floating off the top
    if (bubbles) {
      for (let i = 0; i < 5; i++) {
        const ph = (time * 0.6 + i / 5 + (sx % 7) * 0.05) % 1;
        const bx = (f > 0 ? 1 : -3) + Math.round(Math.sin(ph * 5 + i * 1.7) * 2) + (i % 2 ? 2 : -1);
        const by = top - 5 - Math.round(ph * 10);
        const sz = i % 2 === 0 ? 3 : 2;                     // round-ish bubbles, 2 or 3 pixels
        ctx.save(); ctx.globalAlpha = Math.min(1, 1.6 * (1 - ph));
        if (sz === 3) { px(bx, by + 1, 3, 1, b.fx); px(bx + 1, by, 1, 3, b.fx); } else px(bx, by, 2, 2, b.fx);
        px(bx + (sz === 3 ? 1 : 0), by + (sz === 3 ? 1 : 0), 1, 1, 'rgba(255,255,255,0.8)');
        ctx.restore();
      }
    }
  }

  // Silver / bronze skin: polished highlights plus a shine that sweeps across every few seconds
  metalShine(sx, sy, m, armOff) {
    const ctx = this.x;
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = m.light;
    ctx.fillRect(sx - 6, sy - 19, 2, 9);   // body edge
    ctx.fillRect(sx - 4, sy - 28, 2, 3);   // helmet
    ctx.fillRect(sx - 9, sy - 18 - armOff, 1, 6); // arm
    ctx.globalAlpha = 1;
    const ph = ((this.time || 0) * 0.8 + sx * 0.004) % 2.4;
    if (ph < 1) {
      ctx.beginPath();
      ctx.rect(sx - 6, sy - 19, 12, 11);
      ctx.rect(sx - 4, sy - 28, 8, 8);
      ctx.rect(sx - 9, sy - 18 - armOff, 3, 7);
      ctx.rect(sx + 6, sy - 18 + armOff, 3, 7);
      ctx.clip();
      const x0 = sx - 12 + ph * 26;
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(x0 + 4, sy - 30); ctx.lineTo(x0 + 7, sy - 30); ctx.lineTo(x0 - 2, sy - 6); ctx.lineTo(x0 - 5, sy - 6);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // Style collection skins: the pattern covers the jersey, arms and helmet, with a facemask
  styleDetails(sx, sy, f, h, armOff, px) {
    const ctx = this.x, time = this.time || 0;
    const k = h.key.slice(3);
    // spots/stripes inside the body (12x11 at -6,-19), the arms and the helmet (8x8 at -4,-28)
    const parts = [[-6, -19, 12, 11], [-9, -18 - armOff, 3, 7], [6, -18 + armOff, 3, 7], [-4, -28, 8, 8]];
    const inPart = (x, y) => parts.some(([px0, py0, w, hh]) => x >= px0 && x < px0 + w && y >= py0 && y < py0 + hh);
    const dots = (list, c, w = 1, hh = 1) => { for (const [x, y] of list) if (inPart(x, y)) px(x, y, w, hh, c); };
    if (k === 'lava') {
      const g = (i) => (Math.sin(time * 4 + i + sx * 0.05) > 0 ? h.trim : h.alt);
      dots([[-5, -18], [-4, -17], [-3, -16], [-2, -16], [-1, -15], [0, -14], [1, -13], [2, -13], [3, -12], [4, -11]], g(0));
      dots([[3, -18], [2, -17], [-4, -12], [-3, -11], [-2, -10]], g(1.7));
      dots([[-8, -16 - armOff], [7, -14 + armOff], [-3, -27], [-2, -26], [1, -24], [2, -23]], g(3.1));
    } else if (k === 'ice') {
      dots([[-5, -18], [-4, -18], [-5, -17], [2, -16], [3, -16], [-2, -12], [-1, -12], [4, -10], [-8, -17 - armOff], [7, -16 + armOff], [-3, -27], [-2, -27], [-3, -26]], h.alt);
      dots([[0, -18], [1, -17], [-3, -14], [3, -12], [2, -26]], h.trim);
    } else if (k === 'galaxy') {
      ctx.save(); ctx.globalAlpha = 0.55; px(-4, -17, 6, 4, h.alt); px(1, -12, 4, 3, h.trim); ctx.restore();
      [[-5, -18], [3, -17], [-2, -15], [4, -13], [-4, -11], [1, -10], [-8, -15 - armOff], [7, -13 + armOff], [-3, -26], [2, -25]].forEach(([x, y], i) => {
        if (inPart(x, y)) px(x, y, 1, 1, Math.sin(time * 5 + i * 2.3 + sx * 0.03) > 0 ? '#ffffff' : h.trim);
      });
    } else if (k === 'camo') {
      dots([[-6, -19], [1, -16], [-3, -11], [6, -18 + armOff], [-4, -28]], h.alt, 3, 2);
      dots([[-2, -17], [3, -12], [-9, -15 - armOff], [1, -25]], h.trim, 3, 2);
      dots([[-5, -14], [2, -19], [-1, -27]], '#2c3320', 2, 2);
    } else if (k === 'chrome') {
      ctx.save(); ctx.globalAlpha = 0.6; px(-6, -19, 2, 9, h.alt); px(-4, -28, 2, 3, h.alt); px(-9, -18 - armOff, 1, 6, h.alt); ctx.restore();
      this.metalShine(sx, sy, { light: h.alt }, armOff);
    } else if (k === 'zebra') {
      for (const [x, y, w] of [[-6, -18, 5], [1, -17, 5], [-6, -15, 4], [2, -14, 4], [-6, -11, 6], [3, -10, 3], [-9, -16 - armOff, 3], [6, -14 + armOff, 3], [-4, -27, 3], [2, -25, 2], [-4, -23, 4]]) px(x, y, w, 1, h.alt);
    }
    // facemask so it still reads as a football player
    px(f > 0 ? 4 : -6, -25, 2, 5, k === 'chrome' ? '#fff3b0' : k === 'zebra' ? '#111' : '#9e9e9e');
  }

  // Food Fight mascots: the body is painted like the food and the head is a big food head with a face
  foodDetails(sx, sy, f, h, armOff, px) {
    const k = h.key.slice(3), time = this.time || 0;
    const face = (y, smile = true) => {
      const ex = f > 0 ? -2 : -3;
      px(ex, y, 2, 2, '#ffffff'); px(ex + 3, y, 2, 2, '#ffffff');
      px(ex + (f > 0 ? 1 : 0), y + 1, 1, 1, h.eye); px(ex + 3 + (f > 0 ? 1 : 0), y + 1, 1, 1, h.eye);
      if (smile) { px(ex, y + 3, 1, 1, h.eye); px(ex + 1, y + 4, 3, 1, h.eye); px(ex + 4, y + 3, 1, 1, h.eye); }
    };
    if (k === 'taco') {
      px(-6, -19, 12, 2, h.alt); px(-5, -17, 2, 1, h.trim); px(1, -17, 3, 1, h.trim);      // lettuce + tomato
      px(-9, -18 - armOff, 3, 2, h.alt); px(6, -18 + armOff, 3, 2, h.alt);
      // half-moon shell head with lettuce and cheese peeking out
      px(-5, -27, 10, 8, h.main); px(-4, -28, 8, 1, h.main); px(-6, -26, 1, 5, h.main); px(5, -26, 1, 5, h.main);
      px(-4, -30, 8, 2, h.alt); px(-2, -31, 2, 1, h.alt); px(1, -31, 2, 1, h.alt); px(-3, -29, 2, 1, h.trim); px(1, -29, 2, 1, '#ffd23f');
      px(-6, -21, 12, 1, '#c98a1e');
      face(-26);
    } else if (k === 'donut') {
      px(-6, -19, 12, 3, h.alt); px(-5, -16, 2, 2, h.alt); px(1, -16, 2, 1, h.alt); px(4, -16, 2, 2, h.alt);  // frosting drips
      [[-4, -18, '#5ad1ff'], [0, -19, '#ffe14d'], [3, -18, '#ffffff'], [-2, -17, '#7be36a']].forEach(([x, y, c]) => px(x, y, 1, 1, c));
      // round donut head: dough ring, pink frosting with sprinkles
      px(-5, -29, 10, 10, h.main); px(-6, -27, 1, 6, h.main); px(5, -27, 1, 6, h.main);
      px(-5, -29, 10, 6, h.alt); px(-4, -23, 2, 1, h.alt); px(2, -23, 2, 1, h.alt);
      [[-4, -28, '#5ad1ff'], [2, -29, '#ffe14d'], [3, -27, '#7be36a'], [-1, -29, '#ffffff'], [-5, -26, '#ffe14d']].forEach(([x, y, c]) => px(x, y, 1, 1, c));
      face(-27);
    } else if (k === 'pizza') {
      [[-4, -17], [2, -15], [-2, -12]].forEach(([x, y]) => px(x, y, 2, 2, h.alt));        // pepperoni
      px(-6, -10, 12, 1, h.trim);
      // slice head: crust on top, cheese narrowing to a point
      px(-6, -30, 12, 2, h.trim); px(-5, -28, 10, 2, h.main); px(-4, -26, 8, 2, h.main); px(-3, -24, 6, 2, h.main); px(-2, -22, 4, 2, h.main); px(-1, -20, 2, 1, h.main);
      px(-4, -27, 2, 1, h.alt); px(2, -25, 2, 1, h.alt);
      const drip = Math.sin(time * 3 + sx * 0.05) > 0 ? 1 : 0;
      px(3, -24, 1, 2 + drip, h.main);                                                         // melty cheese drip
      face(-28, false); px(-1, -24, 2, 1, h.eye);
    } else if (k === 'burger') {
      px(-6, -14, 12, 2, h.alt); px(-6, -15, 12, 1, h.trim); px(-6, -12, 12, 1, '#ffcf3a');   // patty + lettuce + cheese
      // stacked burger head: sesame bun, lettuce, cheese, patty, bottom bun
      px(-5, -30, 10, 4, h.main); px(-6, -29, 1, 3, h.main); px(5, -29, 1, 3, h.main);
      [[-3, -29], [0, -30], [2, -28]].forEach(([x, y]) => px(x, y, 1, 1, '#fff1c2'));
      px(-6, -26, 12, 1, h.trim); px(-5, -25, 10, 1, '#ffcf3a'); px(-6, -24, 12, 2, h.alt); px(-5, -22, 10, 2, h.main);
      const ex = f > 0 ? -2 : -3;
      px(ex, -28, 2, 1.5, '#ffffff'); px(ex + 3, -28, 2, 1.5, '#ffffff'); px(ex + (f > 0 ? 1 : 0), -28, 1, 1, h.eye); px(ex + 3 + (f > 0 ? 1 : 0), -28, 1, 1, h.eye);
    } else if (k === 'hotdog') {
      px(-3, -19, 6, 11, h.alt); px(-6, -19, 3, 11, h.main); px(3, -19, 3, 11, h.main);     // sausage in a bun
      for (let i = 0; i < 5; i++) px(-2 + (i % 2) * 2, -18 + i * 2, 2, 1, h.trim);          // mustard zigzag
      // tall bun head with the sausage poking out the top
      px(-5, -29, 10, 10, h.main); px(-2, -32, 4, 13, h.alt); px(-1, -33, 2, 1, h.alt);
      for (let i = 0; i < 4; i++) px(-1 + (i % 2), -31 + i * 2, 1, 1, h.trim);
      face(-26);
    } else if (k === 'icecream') {
      // waffle cone body
      for (let i = 0; i < 4; i++) { px(-6 + i * 3, -19, 1, 11, '#b07a3a'); px(-6, -18 + i * 3, 12, 1, '#b07a3a'); }
      // scoop head with a cherry on top and a drip
      px(-5, -29, 10, 9, h.alt); px(-6, -27, 1, 6, h.alt); px(5, -27, 1, 6, h.alt); px(-6, -21, 12, 2, h.alt);
      px(-3, -20, 2, 2, h.alt); px(2, -20, 1, 3, h.alt);
      px(-1, -32, 2, 2, h.trim); px(0, -34, 1, 2, '#3c7a2a');
      [[-4, -27, '#5ad1ff'], [3, -28, '#ffe14d'], [-2, -29, '#7be36a']].forEach(([x, y, c]) => px(x, y, 1, 1, c));
      face(-26);
    }
  }

  // ROBO BEASTS: metal armor plates with rivets, a glowing core, and a robot animal head with glowing eyes
  roboDetails(sx, sy, f, h, armOff, px) {
    const time = this.time || 0, k = h.robo;
    const glow = 0.6 + 0.4 * Math.sin(time * 5 + sx * 0.04);
    const ctx = this.x;
    // body plates
    px(-6, -19, 12, 11, h.main);
    px(-6, -19, 12, 1, h.alt); px(-6, -14, 12, 1, h.trim); px(-6, -10, 12, 1, h.trim);
    px(-5, -18, 1, 1, h.alt); px(4, -18, 1, 1, h.alt); px(-5, -12, 1, 1, h.alt); px(4, -12, 1, 1, h.alt);  // rivets
    ctx.save(); ctx.globalAlpha = glow; ctx.shadowColor = h.eye; ctx.shadowBlur = 5;
    px(-1, -17, 2, 2, h.eye); ctx.restore();                        // glowing core
    px(-9, -18 - armOff, 3, 7, h.trim); px(6, -18 + armOff, 3, 7, h.trim);   // piston arms
    px(-9, -18 - armOff, 3, 2, h.main); px(6, -18 + armOff, 3, 2, h.main);
    px(-8, -15 - armOff, 1, 3, h.alt); px(7, -15 + armOff, 1, 3, h.alt);
    px(-9, -12 - armOff, 3, 2, h.main); px(6, -12 + armOff, 3, 2, h.main);   // metal hands
    const fx = f > 0 ? 1 : -1, eyeX = f > 0 ? 1 : -3;
    const eye = (x, y, w = 2, hh = 1) => { ctx.save(); ctx.shadowColor = h.eye; ctx.shadowBlur = 4; px(x, y, w, hh, h.eye); ctx.restore(); };
    if (k === 'shark') {
      px(f > 0 ? -8 : 5, -18, 3, 3, h.main); px(f > 0 ? -9 : 7, -17, 2, 2, h.main);  // tail fin on the back
      px(-5, -28, 10, 9, h.main); px(-5, -22, 10, 3, h.alt);         // head + white belly jaw
      px(f > 0 ? 5 : -7, -26, 2, 5, h.main);                         // snout
      px(-2, -33, 3, 5, h.main); px(-1, -34, 2, 1, h.main); px(-2, -29, 4, 1, h.trim);  // dorsal fin
      for (let i = 0; i < 4; i++) px(-4 + i * 2 + (f > 0 ? 1 : 0), -22, 1, 1, '#ffffff');  // teeth
      px(-4, -25, 1, 2, h.trim); px(-2, -25, 1, 2, h.trim);          // gills
      eye(eyeX + fx, -26);
    } else if (k === 'rex') {
      px(-5, -29, 10, 7, h.main); px(f > 0 ? 3 : -8, -27, 5, 5, h.main);  // big head + snout
      px(f > 0 ? 3 : -8, -22, 5, 2, h.trim); px(-5, -22, 10, 2, h.trim);  // jaw
      for (let i = 0; i < 4; i++) px((f > 0 ? 3 : -8) + i, -23 + (i % 2), 1, 1, '#ffffff'); // teeth
      for (let i = 0; i < 4; i++) px(-4 + i * 2, -31 + (i % 2), 1, 2, h.alt);  // back spikes
      eye(f > 0 ? 1 : -3, -27);
      px(-10 + (f > 0 ? 0 : 17), -14, 2, 1, h.alt);                  // tiny claw
    } else if (k === 'gorilla') {
      px(-8, -20, 16, 4, h.main); px(-8, -20, 16, 1, h.alt);         // huge shoulders
      px(-10, -18 - armOff, 4, 9, h.trim); px(6, -18 + armOff, 4, 9, h.trim);  // long arms
      px(-11, -11 - armOff, 5, 3, h.main); px(6, -11 + armOff, 5, 3, h.main);  // big fists
      px(-5, -29, 10, 9, h.main); px(-5, -29, 10, 2, h.trim);        // head with a heavy brow
      px(-3, -23, 6, 3, h.alt); px(-2, -22, 1, 1, h.trim); px(1, -22, 1, 1, h.trim);  // muzzle
      ctx.save(); ctx.globalAlpha = glow; eye(-4, -26, 8, 1); ctx.restore();   // visor slit
    } else if (k === 'eagle') {
      px(-11, -18 - armOff, 5, 6, h.alt); px(6, -18 + armOff, 5, 6, h.alt);   // metal wing feathers on the arms
      for (let i = 0; i < 3; i++) { px(-12 + i, -12 - armOff + i, 1, 2, h.trim); px(10 - i, -12 + armOff + i, 1, 2, h.trim); }
      px(-5, -29, 10, 9, h.main); px(-5, -29, 10, 2, h.trim);
      px(f > 0 ? 4 : -7, -25, 3, 2, h.alt); px(f > 0 ? 6 : -7, -23, 1, 2, h.alt);  // hooked gold beak
      px(f > 0 ? -6 : 4, -27, 2, 3, h.trim);                         // head feathers
      eye(f > 0 ? 1 : -3, -26);
    } else if (k === 'bull') {
      px(-5, -29, 10, 9, h.main); px(-3, -23, 6, 3, h.trim);         // head + snout
      px(-2, -22, 1, 1, h.alt); px(1, -22, 1, 1, h.alt);             // nostrils
      px(-1, -21, 2, 1, '#e0b030');                                  // nose ring
      px(-8, -30, 3, 2, h.alt); px(5, -30, 3, 2, h.alt); px(-9, -32, 2, 2, h.alt); px(7, -32, 2, 2, h.alt);   // horns
      eye(-3, -26, 2); eye(1, -26, 2);
      if ((time * 1.5 + sx * 0.02) % 3 < 0.4) { ctx.save(); ctx.globalAlpha = 0.6; px(f > 0 ? 3 : -6, -22, 3, 1, '#ffffff'); ctx.restore(); }  // steam puff
    } else if (k === 'wolf') {
      px(-5, -28, 10, 8, h.main); px(f > 0 ? 3 : -7, -25, 4, 3, h.main); px(f > 0 ? 6 : -7, -25, 1, 1, h.trim); // head + snout
      px(-5, -32, 3, 4, h.main); px(2, -32, 3, 4, h.main); px(-4, -31, 1, 2, h.alt); px(3, -31, 1, 2, h.alt); // pointy ears
      px(-4, -22, 8, 2, h.alt);                                      // jaw plate
      eye(f > 0 ? 0 : -2, -26, 3);
      px(f > 0 ? -8 : 5, -12, 3, 2, h.alt); px(f > 0 ? -10 : 7, -11, 3, 2, h.alt);   // metal tail
    }
  }

  // MYTHIC BEASTS: creature costumes (no metal). Scales, feathers or fur on the body and a beast head with glowing eyes
  mythDetails(sx, sy, f, h, armOff, px) {
    const time = this.time || 0, k = h.myth, ctx = this.x;
    const glow = 0.6 + 0.4 * Math.sin(time * 4 + sx * 0.04);
    const eye = (x, y, w = 2, hh = 1) => { ctx.save(); ctx.shadowColor = h.eye; ctx.shadowBlur = 3 + glow * 3; px(x, y, w, hh, h.eye); ctx.restore(); };
    px(-6, -19, 12, 11, h.main);
    if (k === 'dragon' || k === 'kraken') {                         // scale rows
      for (let y = -18; y < -9; y += 2) for (let x = -5 + ((y / 2) & 1); x < 6; x += 2) px(x, y, 1, 1, h.trim);
      px(-3, -18, 6, 9, h.alt);                                     // belly plates
      for (let y = -17; y < -9; y += 2) px(-3, y, 6, 1, h.main);
    } else if (k === 'phoenix' || k === 'griffin') {                // feathers
      if (k === 'phoenix') for (let y = -18; y < -9; y += 3) for (let x = -6; x < 6; x += 3) { px(x, y, 2, 2, h.alt); px(x + 1, y + 2, 1, 1, h.trim); }
      else { px(-6, -19, 12, 3, h.alt); for (let y = -15; y < -9; y += 2) for (let x = -5 + ((y + 15) / 2 & 1); x < 6; x += 3) px(x, y, 2, 1, h.trim); }   // white ruff + lion fur
    } else {                                                        // shaggy fur
      for (let x = -6; x < 6; x += 2) { px(x, -10, 1, 2, h.main); px(x + 1, -18, 1, 1, h.trim); px(x, -14, 1, 1, h.trim); }
    }
    px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);   // arms
    px(-9, -12 - armOff, 3, 2, h.trim); px(6, -12 + armOff, 3, 2, h.trim);   // claws / hands
    px(-10, -11 - armOff, 1, 1, h.alt); px(9, -11 + armOff, 1, 1, h.alt);
    if (k === 'dragon') {
      px(f > 0 ? -12 : 7, -22, 5, 8, h.trim); px(f > 0 ? -13 : 10, -24, 3, 3, h.trim);   // folded wing on the back
      for (let i = 0; i < 3; i++) px(f > 0 ? -12 + i : 9 - i, -15 + i, 1, 2, h.main);
      px(f > 0 ? -9 : 6, -6, 3, 2, h.main); px(f > 0 ? -11 : 8, -4, 3, 2, h.main);   // tail
      px(-5, -29, 10, 8, h.main); px(f > 0 ? 3 : -8, -26, 5, 4, h.main);   // head + snout
      px(f > 0 ? 3 : -8, -22, 5, 1, h.alt); px(-5, -22, 10, 1, h.alt);     // jaw
      px(f > 0 ? 6 : -7, -26, 1, 1, h.trim);                          // nostril
      px(-4, -32, 2, 3, h.alt); px(2, -32, 2, 3, h.alt); px(-5, -33, 1, 1, h.alt); px(4, -33, 1, 1, h.alt);   // horns
      for (let i = 0; i < 3; i++) px(-3 + i * 2, -30, 1, 1, h.trim);  // head spikes
      eye(f > 0 ? 0 : -2, -27);
      if ((time * 1.2 + sx * 0.02) % 4 < 0.5) {                       // a puff of fire now and then
        ctx.save(); ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 5;
        px(f > 0 ? 8 : -12, -25, 4, 2, '#ff7a1a'); px(f > 0 ? 11 : -14, -25, 2, 1, '#ffd23f'); ctx.restore();
      }
    } else if (k === 'phoenix') {
      for (let i = 0; i < 4; i++) {                                   // fiery wing feathers on the arms
        const fl = Math.floor((time * 8 + i) % 3);
        px(-11 - (i % 2), -18 - armOff + i * 2, 2, 2, fl ? h.alt : h.main); px(9 + (i % 2), -18 + armOff + i * 2, 2, 2, fl ? h.main : h.alt);
      }
      px(-5, -29, 10, 8, h.main); px(-4, -27, 8, 5, h.alt);           // head + bright face
      px(f > 0 ? 4 : -7, -25, 3, 2, h.trim); px(f > 0 ? 6 : -7, -23, 1, 1, h.trim);   // beak
      for (let i = 0; i < 4; i++) {                                   // flickering flame crest
        const ph = (time * 3 + i * 0.3) % 1;
        ctx.globalAlpha = 1 - ph * 0.5; px(-3 + i * 2, -31 - ph * 3, 1, 2 + ph * 2, i % 2 ? h.alt : '#ff3b1a'); ctx.globalAlpha = 1;
      }
      eye(f > 0 ? 1 : -3, -26);
      px(f > 0 ? -9 : 6, -8, 3, 4, h.alt); px(f > 0 ? -10 : 8, -5, 2, 3, '#ff3b1a');   // tail feathers
    } else if (k === 'griffin') {
      px(f > 0 ? -11 : 6, -20, 5, 9, h.alt); for (let i = 0; i < 4; i++) px(f > 0 ? -11 : 10, -19 + i * 2, 1, 1, h.trim);   // eagle wing
      px(-5, -29, 10, 9, h.alt); px(-5, -22, 10, 1, h.trim);          // white eagle head
      px(f > 0 ? 4 : -7, -26, 3, 2, '#f2b632'); px(f > 0 ? 6 : -7, -24, 1, 2, '#f2b632');   // hooked beak
      px(f > 0 ? -6 : 4, -28, 2, 3, h.alt); px(f > 0 ? -7 : 5, -27, 1, 2, h.trim);   // head feathers
      eye(f > 0 ? 1 : -3, -26);
      px(f > 0 ? -9 : 6, -7, 3, 1, h.main); px(f > 0 ? -11 : 9, -8, 2, 2, h.trim);   // lion tail tuft
    } else if (k === 'kraken') {
      px(-5, -31, 10, 10, h.main); px(-4, -32, 8, 1, h.main);         // round head
      for (let i = 0; i < 3; i++) px(-4 + i * 3, -30 + (i % 2), 1, 1, h.alt);   // spots
      const wig = Math.sin(time * 5 + sx * 0.05);
      for (let i = 0; i < 4; i++) {                                   // tentacles hanging from the face
        const x = -4 + i * 2.5, len = 3 + (i % 2);
        px(x, -21, 1.5, len, h.main); px(x + (wig > 0 ? 0.5 : -0.5), -21 + len, 1.5, 1, h.alt);
      }
      px(f > 0 ? -8 : 6, -16 - armOff, 2, 1, h.alt); px(f > 0 ? -8 : 6, -14 - armOff, 2, 1, h.alt);   // suckers
      eye(-4, -26); eye(1, -26);
    } else if (k === 'minotaur') {
      px(-7, -20, 14, 3, h.main);                                     // big shoulders
      px(-5, -29, 10, 9, h.main); px(-3, -23, 6, 3, h.trim);          // head + muzzle
      px(-2, -22, 1, 1, '#1a0a04'); px(1, -22, 1, 1, '#1a0a04');      // nostrils
      px(-1, -21, 2, 1, '#e0b030');                                   // nose ring
      px(-9, -29, 4, 2, h.alt); px(5, -29, 4, 2, h.alt); px(-10, -31, 2, 2, h.alt); px(8, -31, 2, 2, h.alt);   // horns
      px(-6, -27, 1, 2, h.main); px(5, -27, 1, 2, h.main);            // ears
      eye(-3, -26); eye(1, -26);
      px(-5, -1, 4, 1, '#1a0a04'); px(1, -1, 4, 1, '#1a0a04');        // hooves
      if ((time * 1.5 + sx * 0.02) % 3 < 0.4) { ctx.save(); ctx.globalAlpha = 0.6; px(f > 0 ? 3 : -6, -22, 3, 1, '#ffffff'); ctx.restore(); }   // snort
    } else if (k === 'yeti') {
      px(-7, -20, 14, 2, h.main); for (let x = -7; x < 7; x += 2) px(x, -21, 1, 1, h.main);   // fluffy shoulders
      px(-11, -17 - armOff, 2, 6, h.main); px(9, -17 + armOff, 2, 6, h.main);   // shaggy arm fur
      px(-6, -30, 12, 10, h.main); for (let x = -6; x < 6; x += 2) px(x, -31, 1, 1, h.main);   // furry head
      px(-4, -27, 8, 6, h.alt);                                       // blue-gray face
      px(-3, -22, 6, 1, '#3a4a58'); px(-2, -22, 1, 1, '#ffffff'); px(1, -22, 1, 1, '#ffffff');   // mouth + fangs
      px(-5, -32, 2, 2, '#c9d6e0'); px(3, -32, 2, 2, '#c9d6e0');      // little horns
      eye(-3, -26); eye(1, -26);
      px(-6, -1, 5, 1, h.trim); px(1, -1, 5, 1, h.trim);              // big feet
    }
  }

  // Hero costumes: drawn over the normal body + helmet
  // BONE SOLDIER (original design): a skeleton commando. Open tactical vest over a ribcage, a spine and pelvis,
  // bone arms with a knuckle wrap, cargo pants with knee bones poking out, a cracked skull with a jaw and glowing
  // eyes: a pulsing halo, a bright core and little flame wisps drifting up out of the sockets.
  boneDetails(sx, sy, f, h, armOff, px) {
    const ctx = this.x, b = h.bone, bD = h.boneD, gap = h.gap;
    const t = this.time || 0;
    px(-6, -19, 12, 11, gap);                                       // dark inside the ribcage
    px(-1, -19, 2, 10, b);                                          // spine
    for (let r = 0; r < 4; r++) { px(-5, -18 + r * 2, 4, 1, b); px(1, -18 + r * 2, 4, 1, b); }   // ribs
    px(-5, -18, 1, 7, bD); px(4, -18, 1, 7, bD);
    px(-4, -10, 8, 2, b); px(-1, -10, 2, 1, gap);                   // pelvis
    px(-6, -19, 2, 10, h.main); px(4, -19, 2, 10, h.main);          // open vest
    px(-6, -19, 3, 1, h.trim); px(3, -19, 3, 1, h.trim);            // vest collar
    px(-6, -15, 2, 2, h.alt); px(4, -15, 2, 2, h.alt);              // vest pouches
    px(f > 0 ? -6 : 4, -12, 2, 1, h.trim);                          // pouch strap
    px(-9, -19 - armOff, 3, 2, h.main); px(6, -19 + armOff, 3, 2, h.main);   // vest shoulders
    px(-8, -17 - armOff, 1, 4, b); px(7, -17 + armOff, 1, 4, b);    // arm bones
    px(-9, -14 - armOff, 3, 1, bD); px(6, -14 + armOff, 3, 1, bD);  // elbows
    px(-9, -13 - armOff, 3, 2, h.alt); px(6, -13 + armOff, 3, 2, h.alt);   // knuckle wraps
    px(-9, -11 - armOff, 1, 1, b); px(-7, -11 - armOff, 1, 1, b); px(6, -11 + armOff, 1, 1, b); px(8, -11 + armOff, 1, 1, b); // fingers
    px(-6, -8, 12, 1, h.trim); px(-1, -8, 2, 1, h.alt);             // belt + buckle
    px(-5, -6, 4, 2, b); px(1, -6, 4, 2, b);                        // knee bones through ripped pants
    px(-4, -5, 2, 1, bD); px(2, -5, 2, 1, bD);
    px(-5, -1, 4, 1, h.trim); px(1, -1, 4, 1, h.trim);              // boots
    // skull
    px(-5, -30, 10, 7, b); px(-4, -31, 8, 1, b);
    px(-4, -23, 8, 2, b);                                           // cheekbones
    px(-3, -21, 6, 2, bD);                                          // jaw
    for (let k = 0; k < 3; k++) px(-2 + k * 2, -21, 1, 1, b);       // teeth
    px(-3, -22, 6, 1, gap);
    px(f > 0 ? 0 : -1, -23, 1, 1, gap);                             // nose hole
    px(f > 0 ? -4 : 2, -30, 1, 2, bD); px(f > 0 ? -3 : 1, -28, 1, 1, bD);   // crack
    px(f > 0 ? -5 : 4, -29, 1, 5, bD);                              // back of the skull
    // eye sockets
    const e1 = f > 0 ? -2 : -4, e2 = f > 0 ? 2 : 0;
    px(e1, -27, 3, 3, gap); px(e2, -27, 3, 3, gap);
    // glowing eyes
    const pulse = 0.65 + 0.35 * Math.sin(t * 5 + sx * 0.07);
    ctx.save();
    for (const ex of [e1, e2]) {
      const cx = sx + ex + 1.5, cy = sy - 25.5;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 4.5 + pulse * 2);
      g.addColorStop(0, h.eye); g.addColorStop(0.35, h.eyeG); g.addColorStop(1, h.eyeG + '00');
      ctx.globalAlpha = 0.45 + pulse * 0.4;
      ctx.fillStyle = g; ctx.fillRect(cx - 7, cy - 7, 14, 14);      // halo
      for (let w = 0; w < 3; w++) {                                 // flame wisps drifting up and back
        const ph = (t * 1.6 + w / 3 + ex * 0.13 + sx * 0.011) % 1;
        ctx.globalAlpha = (1 - ph) * 0.8;
        ctx.fillStyle = w ? h.eyeG : h.eye;
        ctx.fillRect(cx - 0.5 - f * ph * 3 + Math.sin((ph + w) * 9) * 0.6, cy - 1 - ph * 6, 1, 1);
      }
    }
    ctx.restore();
    ctx.save();
    ctx.shadowColor = h.eye; ctx.shadowBlur = 4 + pulse * 4;
    px(e1 + 0.5, -26.5, 2, 2, h.eye); px(e2 + 0.5, -26.5, 2, 2, h.eye);   // bright core
    ctx.restore();
    px(e1 + 1, -26, 1, 1, '#ffffff'); px(e2 + 1, -26, 1, 1, '#ffffff');   // hot center
  }

  heroDetails(sx, sy, facing, h, armOff) {
    const ctx = this.x;
    const f = facing > 0 ? 1 : -1;
    const px = (x, y, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(sx + x, sy + y, w, hh); };
    if (h.bm) {
      drawBmSkin(px, f, h, armOff, this.time || 0);   // Block Mine event skins (blockmine-art.js)
    } else if (h.ny) {
      drawNySkin(px, f, h, armOff, this.time || 0);   // New Year + Fireworks Festival skins (newyear-art.js)
    } else if (h.key === 'hero_web') {
      // WEB SLINGER (original): crimson suit with navy sides, a web pattern that light runs along, a glowing web-burst
      // emblem, glowing wrist web-shooters, big glowing lenses and a ragged scarf flapping behind
      const t = this.time || 0, pulse = 0.5 + 0.5 * Math.sin(t * 4);
      const mx = (x, y, w, hh, c) => px(f > 0 ? x : -x - w, y, w, hh, c);   // mirrored with the way they face
      const lit = (fn, blur) => { ctx.save(); ctx.shadowColor = h.glow; ctx.shadowBlur = blur; fn(); ctx.restore(); };
      const fl = Math.sin(t * 9) > 0 ? 1 : 0;
      mx(-8, -20, 3, 2, h.scarf); mx(-10, -19 + fl, 3, 2, h.scarf); mx(-12, -18 - fl, 2, 2, h.scarfD); mx(-13, -17 + fl, 1, 1, h.scarfD);   // scarf tail
      px(-6, -19, 12, 11, h.main); px(-6, -19, 2, 11, h.alt); px(4, -19, 2, 11, h.alt);   // suit + navy sides
      px(-5, -19, 1, 11, h.altL); px(4, -19, 1, 11, h.altL); px(-4, -19, 8, 1, h.mainL);
      px(-4, -17, 8, 1, h.trim); px(-4, -12, 8, 1, h.trim);                               // web rows
      px(0, -19, 1, 9, h.trim); px(-3, -19, 1, 2, h.trim); px(3, -19, 1, 2, h.trim); px(-3, -12, 1, 2, h.trim); px(3, -12, 1, 2, h.trim);   // web spokes
      const run = Math.floor(t * 10) % 14;                                                 // a spark of light runs along the web
      if (run < 8) px(-4 + run, [-17, -12][Math.floor(t * 10 / 14) % 2], 1, 1, h.glow);
      px(-6, -9, 12, 1, h.trim); px(-6, -8, 12, 1, h.alt);                                 // belt
      lit(() => { px(-1, -16, 2, 3, h.glow); px(-2, -15, 4, 1, h.glow); px(-2, -17, 1, 1, h.glow); px(1, -17, 1, 1, h.glow); px(-2, -13, 1, 1, h.glow); px(1, -13, 1, 1, h.glow); }, 3 + pulse * 5);   // web-burst emblem
      px(-1, -15, 2, 1, '#ffffff');
      px(-5, -4, 4, 2, h.main); px(1, -4, 4, 2, h.main); px(-5, -4, 4, 1, h.mainL); px(1, -4, 4, 1, h.mainL);   // boot tops
      if (!this.noArms) for (const [x, y] of [[-9, -armOff], [6, armOff]]) {              // arms: web sleeves, navy forearms, glowing shooters
        px(x, -18 + y, 3, 7, h.main); px(x, -18 + y, 3, 1, h.mainL); px(x, -16 + y, 3, 1, h.trim);
        px(x, -15 + y, 3, 2, h.alt); px(x, -12 + y, 3, 1, h.mainD);
        lit(() => px(x, -13 + y, 3, 1, h.glow), 2 + pulse * 4);
      }
      px(-6, -20, 12, 2, h.scarf); px(-5, -20, 10, 1, h.scarfD);                           // scarf around the neck
      px(-5, -29, 10, 9, h.mainD); px(-4, -28, 8, 8, h.main); px(-3, -28, 6, 1, h.mainL);  // mask
      px(-4, -22, 8, 1, h.trim); px(0, -28, 1, 3, h.trim); mx(-4, -25, 2, 1, h.trim);      // web lines on the mask
      const ex = f > 0 ? -2 : -5;
      px(ex, -27, 3, 4, h.trim); px(ex + 4, -27, 3, 4, h.trim);                           // lens frames
      lit(() => { px(ex, -26, 2, 2, h.eye); px(ex + 1, -25, 2, 2, h.eye); px(ex + 5, -26, 2, 2, h.eye); px(ex + 4, -25, 2, 2, h.eye); }, 2 + pulse * 4);   // big angled glowing lenses
      px(ex + 1, -24, 1, 1, h.glow); px(ex + 5, -24, 1, 1, h.glow);
    } else if (h.key === 'hero_iron') {
      // Red armor with gold plates and a glowing chest light
      px(-6, -14, 12, 2, h.main);
      px(-6, -19, 12, 2, h.alt); px(-6, -10, 12, 2, h.alt);        // gold shoulder + belt plates
      px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-9, -18 - armOff, 3, 2, h.alt); px(6, -18 + armOff, 3, 2, h.alt); // gold shoulder caps
      px(-9, -12 - armOff, 3, 1, h.alt); px(6, -12 + armOff, 3, 1, h.alt); // gauntlets
      const pulse = 0.65 + 0.35 * Math.sin((this.time || 0) * 6 + sx * 0.03);
      ctx.save();
      ctx.shadowColor = h.eye; ctx.shadowBlur = 6;
      ctx.globalAlpha = pulse;
      px(-2, -16, 4, 4, '#ffffff'); px(-1, -17, 2, 6, h.eye); px(-3, -15, 6, 2, h.eye);
      ctx.restore();
      // helmet: red with a gold faceplate and glowing eye slits
      px(-5, -29, 10, 10, h.trim); px(-4, -28, 8, 8, h.main);
      const fx = f > 0 ? sx - 2 : sx - 4;
      ctx.fillStyle = h.alt; ctx.fillRect(fx, sy - 27, 6, 6);
      ctx.fillStyle = '#b8891c'; ctx.fillRect(fx + 1, sy - 22, 4, 1);  // mouth line
      ctx.save(); ctx.shadowColor = h.eye; ctx.shadowBlur = 4;
      ctx.fillStyle = h.eye; ctx.fillRect(fx, sy - 25, 2, 1); ctx.fillRect(fx + 4, sy - 25, 2, 1);
      ctx.restore();
    } else if (h.key === 'hero_claw') {
      // Yellow and blue suit, a pointed mask and metal claws
      px(-6, -14, 12, 2, h.main);
      px(-6, -19, 2, 11, h.alt); px(4, -19, 2, 11, h.alt);          // blue sides
      px(-2, -19, 4, 3, h.alt);                                      // blue collar V
      px(-6, -10, 12, 2, '#c22020');                                 // red belt
      px(-1, -10, 2, 2, '#f2c21b');                                  // buckle
      px(-9, -18 - armOff, 3, 7, h.alt); px(6, -18 + armOff, 3, 7, h.alt);
      px(-9, -13 - armOff, 3, 2, h.main); px(6, -13 + armOff, 3, 2, h.main); // yellow gloves
      // claws come out of the hand on the side he faces
      const hx = f > 0 ? sx + 9 : sx - 9, hy = sy - 12 + (f > 0 ? armOff : -armOff);
      ctx.fillStyle = '#e6eef5';
      for (let k = 0; k < 3; k++) ctx.fillRect(f > 0 ? hx : hx - 5, hy - 2 + k * 2, 5, 1);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(f > 0 ? hx + 4 : hx - 5, hy - 2, 1, 1);
      // mask: yellow face with black fins sweeping up and white eyes
      px(-5, -29, 10, 10, '#8a6a00'); px(-4, -28, 8, 8, h.main);
      px(-4, -28, 8, 2, h.trim);                                     // black top
      px(-7, -32, 2, 5, h.trim); px(5, -32, 2, 5, h.trim);           // fins
      px(-6, -30, 2, 2, h.trim); px(4, -30, 2, 2, h.trim);
      const ex = f > 0 ? sx - 2 : sx - 4;
      ctx.fillStyle = h.trim; ctx.fillRect(ex - 1, sy - 26, 8, 3);  // dark eye band
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 25, 2, 1); ctx.fillRect(ex + 4, sy - 25, 2, 1);
      ctx.fillStyle = '#e8b48a'; ctx.fillRect(sx - 2, sy - 22, 4, 2);  // chin
    } else if (h.key === 'hero_thunder') {
      // Steel armor with silver discs, a red cape, bare arms, a winged helmet and a hammer
      const skin = '#e8b48a', hair = '#e2c25a';
      px(f > 0 ? -9 : 6, -19, 3, 16, h.trim);                       // cape hanging behind
      px(f > 0 ? -9 : 8, -19, 1, 16, '#7a1212');
      px(-6, -14, 12, 2, h.main);
      px(-4, -18, 2, 2, h.alt); px(2, -18, 2, 2, h.alt);            // silver chest discs
      px(-4, -14, 2, 2, h.alt); px(2, -14, 2, 2, h.alt);
      px(-6, -10, 12, 2, '#5b4126');                                // leather belt
      px(-9, -18 - armOff, 3, 7, skin); px(6, -18 + armOff, 3, 7, skin);
      px(-9, -18 - armOff, 3, 2, h.main); px(6, -18 + armOff, 3, 2, h.main); // shoulder plates
      px(-9, -13 - armOff, 3, 2, h.alt); px(6, -13 + armOff, 3, 2, h.alt);   // silver bracers
      // hammer held up in the hand he faces
      const hx = f > 0 ? sx + 7 : sx - 8, hy = sy - 12 + (f > 0 ? armOff : -armOff);
      ctx.fillStyle = '#6b4a22'; ctx.fillRect(hx, hy - 5, 1, 7);
      ctx.fillStyle = '#8d97a2'; ctx.fillRect(hx - 2, hy - 9, 5, 4);
      ctx.fillStyle = '#dfe6ec'; ctx.fillRect(hx - 2, hy - 9, 5, 1);
      if (((this.time || 0) * 1.3 + sx * 0.01) % 3 < 0.25) {        // a spark of lightning now and then
        ctx.save(); ctx.shadowColor = h.eye; ctx.shadowBlur = 6; ctx.fillStyle = '#fffbd0';
        ctx.fillRect(hx - 3, hy - 11, 1, 2); ctx.fillRect(hx - 2, hy - 12, 1, 1); ctx.fillRect(hx + 3, hy - 11, 1, 2); ctx.fillRect(hx + 4, hy - 13, 1, 2);
        ctx.restore();
      }
      // head: long blond hair, beard and a silver winged helmet
      px(f > 0 ? -6 : 4, -26, 2, 8, hair);
      px(-5, -29, 10, 10, '#6f5a2a'); px(-4, -28, 8, 8, skin);
      px(-4, -28, 8, 3, h.helmet); px(-5, -29, 10, 2, '#9aa4ae');
      px(-7, -31, 2, 4, '#eef2f6'); px(5, -31, 2, 4, '#eef2f6');    // wings
      px(-8, -32, 1, 2, '#eef2f6'); px(7, -32, 1, 2, '#eef2f6');
      px(-3, -22, 6, 2, '#c9a640');                                 // beard
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = '#20304a'; ctx.fillRect(ex, sy - 24, 1, 1); ctx.fillRect(ex + 3, sy - 24, 1, 1);
    } else if (h.key === 'hero_brute') {
      // Green Brute (original): huge green strongman, bare chest, torn purple shorts, wild black hair, angry brows
      const g = h.main, gd = h.trim, gl = '#6fbf52';
      px(-8, -20, 16, 12, g);                                        // big bare chest, wider than a normal player
      px(-8, -20, 16, 1, gd); px(-1, -18, 1, 5, gd);                 // collarbone + chest line
      px(-5, -16, 3, 1, gd); px(2, -16, 3, 1, gd);                   // pecs
      px(-3, -13, 2, 1, gd); px(1, -13, 2, 1, gd); px(-3, -11, 2, 1, gd); px(1, -11, 2, 1, gd); // abs
      px(-7, -19, 2, 3, gl); px(5, -19, 2, 3, gl);                   // shoulder shine
      px(-11, -19 - armOff, 4, 9, g); px(7, -19 + armOff, 4, 9, g);  // thick arms
      px(-11, -19 - armOff, 4, 3, gl); px(7, -19 + armOff, 4, 3, gl);
      px(-12, -12 - armOff, 5, 3, gd); px(7, -12 + armOff, 5, 3, gd); // big fists
      px(-7, -9, 14, 4, h.pants);                                    // torn purple shorts
      px(-7, -5, 2, 1, h.pants); px(-3, -5, 1, 1, h.pants); px(2, -5, 2, 1, h.pants); px(6, -5, 1, 1, h.pants); // ragged hem
      px(-7, -9, 14, 1, '#3e1d5c');
      px(-5, -4, 4, 4, g); px(1, -4, 4, 4, g);                       // bare legs + feet
      px(-5, -29, 10, 10, gd); px(-4, -28, 8, 8, g);                 // head
      px(-5, -31, 10, 3, h.hair); px(-6, -30, 2, 4, h.hair); px(4, -30, 2, 4, h.hair); px(-3, -32, 2, 1, h.hair); px(1, -32, 3, 1, h.hair); // wild hair
      const ex = f > 0 ? sx - 2 : sx - 4;
      ctx.fillStyle = gd; ctx.fillRect(ex - 1, sy - 27, 3, 1); ctx.fillRect(ex + 4, sy - 27, 3, 1);   // angry brows
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 26, 2, 1); ctx.fillRect(ex + 4, sy - 26, 2, 1);
      px(-2, -22, 4, 1, '#1e3d16'); px(-2, -23, 1, 1, '#ffffff'); px(1, -23, 1, 1, '#ffffff');        // gritted teeth
    } else if (h.key === 'hero_shield') {
      // Star Shield (original): navy suit, big white star, red-and-white stripes at the waist, red gloves and boots,
      // a navy helmet with a white star, and a round red/white/blue shield on the arm he faces
      px(-6, -14, 12, 2, h.main);
      px(-2, -19, 4, 1, h.trim); px(-3, -18, 6, 1, h.trim); px(-1, -17, 2, 2, h.trim); px(-3, -16, 2, 1, h.trim); px(1, -16, 2, 1, h.trim); // star
      for (let x = -6; x < 6; x += 2) { px(x, -13, 1, 3, h.alt); px(x + 1, -13, 1, 3, h.trim); }
      px(-6, -10, 12, 2, '#6a4a2a'); px(-1, -10, 2, 2, '#e0b030');   // belt
      px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-9, -13 - armOff, 3, 2, h.alt); px(6, -13 + armOff, 3, 2, h.alt);   // red gloves
      px(-5, -3, 4, 3, h.alt); px(1, -3, 4, 3, h.alt);               // red boots
      px(-5, -29, 10, 10, '#132658'); px(-4, -28, 8, 8, h.main);     // helmet
      px(-3, -24, 6, 4, '#e8b48a'); px(-2, -21, 4, 1, '#c68e64');     // face + chin
      px(-1, -28, 2, 1, h.trim); px(-2, -27, 4, 1, h.trim); px(-1, -26, 2, 1, h.trim); // star on the helmet
      px(-5, -26, 1, 3, h.trim); px(4, -26, 1, 3, h.trim);           // white ear wings
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = '#1a2a55'; ctx.fillRect(ex, sy - 24, 1, 1); ctx.fillRect(ex + 3, sy - 24, 1, 1);
      // round shield held on the side he faces
      const cx = sx + (f > 0 ? 9 : -9), cy = sy - 14 + (f > 0 ? armOff : -armOff);
      for (const [rr, c] of [[5, h.alt], [4, h.trim], [3, h.alt], [2, h.main]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = h.trim; ctx.fillRect(cx - 1, cy - 1, 2, 2); ctx.fillRect(cx - 0.5, cy - 1.8, 1, 0.8);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(cx - 3, cy - 4, 2, 1);
    } else if (h.scout) {
      // SCOUT SPECIALIST (original design): tan field jacket with rolled sleeves, olive chest rig with pouches,
      // olive cargo pants with knee pads, dark boots, blonde ponytail, dark sunglasses, black cap (NO HAT: no cap)
      const skin = '#e0ae86', skinD = '#bf8c66';
      px(-6, -19, 12, 9, h.main);                                     // field jacket
      px(-5, -18, 10, 6, h.rig);                                      // chest rig
      px(-5, -19, 2, 1, h.rig); px(3, -19, 2, 1, h.rig);              // rig straps over the shoulders
      px(-5, -15, 3, 3, h.rigD); px(-1, -15, 2, 3, h.rigD); px(2, -15, 3, 3, h.rigD);   // pouches
      px(-4, -14, 1, 1, h.rig); px(3, -14, 1, 1, h.rig);              // pouch flaps
      px(-1, -19, 2, 1, h.trim);                                      // collar
      px(-9, -19 - armOff, 3, 4, h.main); px(6, -19 + armOff, 3, 4, h.main);   // sleeves
      px(-9, -16 - armOff, 3, 1, h.trim); px(6, -16 + armOff, 3, 1, h.trim);   // rolled cuffs
      px(-9, -15 - armOff, 3, 3, skin); px(6, -15 + armOff, 3, 3, skin);       // forearms
      px(-9, -12 - armOff, 3, 2, h.pad); px(6, -12 + armOff, 3, 2, h.pad);     // gloves
      px(-6, -10, 12, 1, h.trim); px(-1, -10, 2, 1, '#a8a8a8');      // belt + buckle
      px(-6, -9, 12, 9, h.pants);                                     // cargo pants
      px(f > 0 ? -6 : 4, -8, 2, 3, h.rigD);                           // side cargo pocket
      px(-5, -5, 4, 2, h.pad); px(1, -5, 4, 2, h.pad);                // knee pads
      px(-5, -2, 4, 2, h.boot); px(1, -2, 4, 2, h.boot);              // boots
      // head: cover the football-helmet shape underneath so the hair (or the cap) is what you see
      px(-5, -29, 10, 10, h.hair); px(-4, -26, 8, 6, skin);           // blonde hair + face
      px(-5, -20, 1, 1, h.hairD); px(4, -20, 1, 1, h.hairD);          // hair ends by the jaw
      px(f > 0 ? -8 : 6, -27, 2, 8, h.hair); px(f > 0 ? -8 : 6, -20, 2, 1, h.hairD);   // long ponytail
      px(f > 0 ? -6 : 5, -27, 1, 2, h.hairD);                         // hair tie
      px(-4, -25, 8, 2, h.shade); px(-3, -25, 2, 1, h.shadeL); px(1, -25, 2, 1, h.shadeL);   // sunglasses
      px(-1, -21, 2, 1, skinD);                                       // mouth
      if (h.noHat) {
        px(-4, -30, 8, 1, h.hair);                                    // round top of the head
        px(-3, -29, 6, 1, h.hairD); px(-4, -28, 1, 1, h.hairD); px(3, -28, 1, 1, h.hairD);   // hair pulled straight back
      } else {
        px(-6, -31, 12, 4, h.cap); px(-5, -32, 10, 1, h.cap);         // baseball cap
        px(-6, -28, 12, 1, h.capL);                                   // cap band
        px(f > 0 ? 3 : -10, -28, 7, 2, h.cap);                        // brim sticking out the front
        px(f > 0 ? 4 : -9, -28, 5, 1, h.capL);                        // brim edge
        px(-2, -31, 4, 2, h.rig); px(-1, -30, 2, 1, h.rigD);          // olive patch on the front
      }
    } else if (h.strike) {
      // INITIAL STRIKE SPECIALIST (original design): navy camo vest and pants, gray-white camo scarf,
      // dark gray knee/shin armor, a navy camo cap with tinted goggles, blonde hair
      const skin = '#d9a07a', skinD = '#b5805c';
      px(-6, -19, 12, 9, h.main);                                     // sleeveless vest
      for (const [x, y, w] of [[-5, -17, 3], [2, -15, 3], [-3, -12, 2], [3, -11, 2]]) px(x, y, w, 1, h.camo);
      for (const [x, y] of [[-1, -16], [4, -18], [-5, -13]]) px(x, y, 2, 1, h.camo2);
      px(-6, -20, 12, 3, h.scarf); px(-4, -17, 5, 2, h.scarf);        // camo scarf around the neck, hanging in front
      px(-5, -20, 2, 1, h.scarf2); px(0, -19, 2, 1, h.scarf2); px(-3, -17, 2, 1, h.scarf2); px(3, -20, 2, 1, h.scarf2);
      px(-9, -19 - armOff, 3, 2, h.main); px(6, -19 + armOff, 3, 2, h.main);   // vest shoulders
      px(-9, -17 - armOff, 3, 5, skin); px(6, -17 + armOff, 3, 5, skin);       // bare arms
      px(-9, -15 - armOff, 3, 1, skinD); px(6, -15 + armOff, 3, 1, skinD);
      px(-9, -12 - armOff, 3, 2, h.armor); px(6, -12 + armOff, 3, 2, h.armor); // gloves
      px(f > 0 ? 6 : -9, -13 + (f > 0 ? armOff : -armOff), 3, 1, h.gogL);     // wrist gadget light
      px(-6, -10, 12, 1, h.armor); px(-1, -10, 2, 1, h.armorL);       // belt + buckle
      px(f > 0 ? -6 : 3, -10, 3, 3, h.armor);                         // pouch on the belt
      px(-6, -9, 12, 9, h.pants);                                     // camo pants
      px(-5, -8, 2, 1, h.camo); px(2, -7, 2, 1, h.camo); px(-2, -5, 2, 1, h.camo2);
      px(-5, -6, 4, 2, h.armor); px(1, -6, 4, 2, h.armor);            // knee armor
      px(-5, -6, 4, 1, h.armorL); px(1, -6, 4, 1, h.armorL);
      px(-5, -4, 4, 4, h.armor); px(1, -4, 4, 4, h.armor);            // shin guards + boots
      px(-5, -1, 4, 1, '#111111'); px(1, -1, 4, 1, '#111111');
      px(-5, -27, 10, 8, h.hair); px(-4, -26, 8, 6, skin);            // blonde hair + face
      px(f > 0 ? -5 : 3, -26, 2, 4, h.hair);                          // short hair at the back
      px(f > 0 ? -1 : -2, -24, 1, 1, h.eye); px(f > 0 ? 2 : 1, -24, 1, 1, h.eye);
      px(-2, -21, 3, 1, skinD);                                       // jaw
      px(-5, -30, 10, 4, h.cap); px(f > 0 ? 2 : -8, -27, 6, 1, h.cap); // camo cap + brim
      px(-3, -30, 2, 1, h.camo); px(1, -29, 2, 1, h.camo2);
      px(-4, -27, 8, 2, h.gog); px(-3, -27, 2, 1, h.gogL); px(1, -27, 2, 1, h.gogL);   // tinted goggles over the eyes line
    } else if (h.hay) {
      // HAYMAKER (original design): a prize fighter. Navy beret with a gold star, short auburn hair, a bandage across the
      // nose, a navy tank top with a gold collar, blue arm bands, big red gloves with taped wrists, a gold champion belt,
      // navy camo pants, one knee brace and tall laced boots
      const mx = (x, y, w, hh, c) => px(f > 0 ? x : -x - w, y, w, hh, c);   // mirrored with the way they face
      px(-6, -19, 12, 9, h.main); px(-6, -12, 12, 1, h.mainD);        // tank top
      px(-6, -19, 1, 9, h.trim); px(5, -19, 1, 9, h.trim);            // side stripes
      px(-3, -20, 6, 1, h.skin); px(-2, -19, 4, 1, h.skin);           // neck
      px(-3, -19, 1, 1, h.gold); px(2, -19, 1, 1, h.gold); px(-2, -18, 4, 1, h.gold);   // gold collar
      px(-6, -9, 12, 3, h.pants); px(-6, -6, 5, 3, h.pants); px(1, -6, 5, 3, h.pants);  // camo pants
      for (const [x, y, w] of [[-6, -8, 2], [2, -9, 3], [-4, -6, 2], [3, -5, 3], [-6, -4, 2]]) mx(x, y, w, 1, h.camo);
      for (const [x, y, w] of [[-4, -8, 2], [4, -7, 2], [-6, -6, 1], [-3, -5, 2]]) mx(x, y, w, 1, h.camo2);
      mx(1, -7, 4, 3, h.brace); mx(2, -6, 2, 1, h.braceL);            // knee brace on one leg
      for (const [x, s] of [[-5, armOff > 0 ? f : 0], [1, armOff < 0 ? f : 0]]) {   // tall laced boots (the foot in front steps)
        px(x, -4, 4, 4, h.boot); px(x + s, -2, 4, 1, h.boot); px(x + s, -1, 4, 1, h.sole);
        px(x + 1, -4, 1, 1, h.lace); px(x + 2, -3, 1, 1, h.lace); px(x + 1, -2, 1, 1, h.lace);
      }
      px(-6, -10, 12, 1, h.belt); px(-5, -10, 1, 1, h.gold); px(4, -10, 1, 1, h.gold);  // champion belt
      px(-3, -11, 6, 3, h.gold); px(-2, -11, 4, 1, h.goldL); px(-1, -10, 2, 1, h.alt);
      if (!this.noArms) for (const [x, g, y] of [[-9, -11, -armOff], [6, 6, armOff]]) { // bare arms, arm bands, big taped gloves
        const out = x < 0 ? 0 : 1;
        px(x, -19 + y, 3, 6, h.skin); px(x, -14 + y, 3, 1, h.skinD); px(x, -17 + y, 3, 2, h.band); px(x, -13 + y, 3, 1, h.tape);
        px(g + 1 - out, -12 + y, 4, 1, h.gloveL); px(g, -11 + y, 5, 3, h.glove); px(g + 1, -8 + y, 3, 1, h.gloveD);
        px(g, -9 + y, 5, 1, h.gloveD); px(x < 0 ? g + 4 : g, -12 + y, 1, 2, h.gloveD); px(g + 1 + out, -11 + y, 1, 1, h.gloveL);
      }
      px(-4, -28, 8, 9, h.skin);                                      // head
      mx(-5, -28, 2, 6, h.hair); mx(-5, -23, 1, 1, h.hairD); px(-4, -28, 8, 1, h.hair); mx(3, -28, 1, 3, h.hair);
      mx(-1, -25, 1, 1, h.hairD); mx(2, -25, 1, 1, h.hairD);          // brows
      mx(-1, -24, 1, 1, h.eye); mx(2, -24, 1, 1, h.eye);
      mx(0, -23, 2, 1, h.tape); mx(-1, -21, 3, 1, h.skinD);           // bandage across the nose, mouth
      px(-5, -31, 10, 3, h.beret); px(-4, -32, 8, 1, h.beret); px(-1, -33, 1, 1, h.beretD);   // beret, flopping over to the back
      mx(-7, -31, 2, 4, h.beret); mx(-7, -28, 2, 1, h.beretD); mx(-3, -32, 5, 1, h.beretL); px(-5, -29, 10, 1, h.beretD);
      mx(2, -32, 1, 3, h.gold); mx(1, -31, 3, 1, h.gold); mx(2, -31, 1, 1, h.goldL);          // gold star
    } else if (h.riot) {
      // ROAD RIOT (original design): a rebel soldier. Short spiky black hair, a gold headband with flapping tails, war
      // paint, a crimson sleeveless field jacket with a popped collar, a bullet bandolier, one steel shoulder guard, a
      // gold arm band, charcoal cargo pants with a red stripe and tall boots
      const mx = (x, y, w, hh, c) => px(f > 0 ? x : -x - w, y, w, hh, c);   // mirrored with the way they face
      const wave = Math.round(Math.sin((this.time || 0) * 9));
      px(-6, -9, 12, 3, h.pants); px(-6, -6, 5, 3, h.pants); px(1, -6, 5, 3, h.pants);   // cargo pants
      px(-1, -7, 2, 1, h.pantsD); px(-6, -9, 1, 6, h.pantsD); px(5, -9, 1, 6, h.pantsD); mx(3, -9, 1, 4, h.main);   // red stripe
      mx(-5, -8, 3, 3, h.pantsL); mx(-5, -8, 3, 1, h.pantsD); mx(-4, -7, 1, 1, h.brass); // thigh pocket
      for (const [x, s] of [[-5, armOff > 0 ? f : 0], [1, armOff < 0 ? f : 0]]) {        // tall boots (the foot in front steps)
        px(x, -5, 4, 1, h.bootL); px(x, -4, 4, 2, h.boot); px(x + s, -2, 4, 1, h.boot); px(x + s, -1, 4, 1, h.sole); px(x + 1, -3, 2, 1, h.bootL);
      }
      px(-6, -19, 12, 9, h.main); px(-6, -19, 1, 9, h.mainD); px(5, -19, 1, 9, h.mainD); px(-6, -11, 12, 1, h.mainD);   // field jacket
      px(-1, -19, 2, 8, h.shirt); mx(-5, -13, 3, 1, h.mainD);         // open over a black shirt, pocket flap
      for (let k = 0; k < 7; k++) {                                   // bandolier, brass rounds along it
        mx(-5 + k, -19 + k, 3, 2, h.strap); if (k % 2 === 0) { mx(-4 + k, -19 + k, 1, 2, h.brass); mx(-4 + k, -18 + k, 1, 1, h.brassD); }
      }
      px(-6, -10, 12, 1, h.belt); px(-1, -10, 2, 1, h.brass);         // belt
      if (!this.noArms) for (const [x, y] of [[-9, -armOff], [6, armOff]]) {   // bare arms, torn sleeves, fingerless gloves
        px(x, -19 + y, 3, 8, h.skin); px(x < 0 ? x : x + 2, -17 + y, 1, 5, h.skinD);
        px(x, -19 + y, 3, 1, h.main); px(x < 0 ? x + 2 : x, -18 + y, 1, 1, h.mainD);
        px(x, -13 + y, 3, 2, h.glove); px(x, -11 + y, 3, 1, h.skin);
        if ((x < 0) === (f > 0)) { px(x, -16 + y, 3, 1, h.band); px(x, -15 + y, 3, 1, h.bandD); }   // gold band on the back arm
      }
      mx(5, -21, 5, 1, h.steelL); mx(5, -20, 5, 2, h.steel); mx(5, -18, 5, 1, h.steelD); mx(7, -20, 1, 1, h.main);   // steel guard, front shoulder
      px(-4, -28, 8, 9, h.skin); mx(-4, -28, 1, 7, h.skinD); mx(-3, -24, 1, 2, h.skinD);   // head, ear
      mx(0, -25, 2, 1, h.hair); mx(3, -25, 1, 1, h.hair);             // brows
      mx(0, -24, 1, 1, h.eye); mx(3, -24, 1, 1, h.eye);
      mx(0, -23, 1, 2, h.paint); mx(3, -23, 1, 2, h.paint); mx(1, -21, 2, 1, h.skinD);   // war paint, mouth
      px(-5, -20, 3, 2, h.mainL); px(2, -20, 3, 2, h.mainL); mx(-5, -21, 2, 1, h.mainL);   // popped collar
      px(-4, -29, 8, 2, h.hair); mx(-5, -28, 1, 4, h.hair); mx(-4, -28, 1, 5, h.hair);   // short hair, faded at the back
      for (const [x, y, n] of [[-5, -29, 1], [-4, -30, 1], [-3, -31, 2], [-1, -32, 3], [1, -31, 2], [2, -33, 4], [4, -31, 3]]) mx(x, y, x < 0 ? 1 : 2, n, h.hair);   // spikes
      mx(-2, -30, 1, 2, h.hairL); mx(0, -31, 1, 2, h.hairL); mx(2, -32, 1, 2, h.hairL); mx(4, -30, 1, 1, h.hairL);
      px(-4, -27, 8, 1, h.band); mx(-4, -27, 2, 1, h.bandD);          // headband
      mx(-6, -27, 2, 2, h.band); mx(-7, -25, 2, 1, h.band); mx(-8 + (wave > 0 ? 1 : 0), -24, 2, 2, h.bandD); mx(-6, -25, 1, 3, h.bandD);   // knot, tails flapping behind
    } else if (h.noon) {
      // HIGH NOON (original design): a gunslinger. A big charcoal hat with a silver band that glints and a red feather, eyes
      // glowing in the shade of the brim, a dark mustache, a turquoise and cream striped poncho with a swaying fringe, dark
      // sleeves, a lasso on the hip, black pants with silver studs and tan boots with spurs
      const mx = (x, y, w, hh, c) => px(f > 0 ? x : -x - w, y, w, hh, c);   // mirrored with the way they face
      const t = this.time || 0;
      px(-6, -9, 12, 3, h.pants); px(-6, -6, 5, 3, h.pants); px(1, -6, 5, 3, h.pants); px(-1, -7, 2, 1, h.pantsD);   // pants, studs down the side
      mx(-5, -8, 1, 1, h.silver); mx(-5, -6, 1, 1, h.silver); mx(4, -8, 1, 1, h.silver); mx(4, -6, 1, 1, h.silver);
      for (const [x, s] of [[-5, armOff > 0 ? f : 0], [1, armOff < 0 ? f : 0]]) {   // tan boots and spurs (the foot in front steps)
        px(x, -5, 4, 1, h.bootD); px(x, -4, 4, 2, h.boot); px(x + s, -2, 4, 1, h.boot); px(x + s, -1, 4, 1, h.sole); px(x + 1, -4, 1, 2, h.bootD);
        px((f > 0 ? x - 1 : x + 4) + s, -2, 1, 1, h.silver);
      }
      px(-6, -19, 12, 9, h.main); px(-6, -10, 12, 1, h.belt); px(-1, -10, 2, 1, h.silver);   // dark shirt, belt and buckle
      if (!this.noArms) for (const [x, y] of [[-9, -armOff], [6, armOff]]) {   // dark sleeves, tan gloves
        px(x, -19 + y, 3, 7, h.main); px(x < 0 ? x : x + 2, -17 + y, 1, 5, h.mainD); px(x, -13 + y, 3, 1, h.gloveD); px(x, -12 + y, 3, 2, h.glove);
      }
      const sway = Math.round(Math.sin(t * 5) * 0.6 - (armOff ? f * 0.5 : 0));
      px(-8, -19, 16, 2, h.poncho); px(-8, -17, 16, 1, h.cream); px(-7, -16, 14, 1, h.poncho); px(-6, -15, 12, 1, h.rust);   // striped poncho, hanging to a point
      px(-5, -14, 10, 1, h.poncho); px(-4, -13, 8, 1, h.cream); px(-3, -12, 6, 1, h.poncho);
      for (let i = -6; i < 6; i += 3) px(i + 1, -17, 1, 1, h.ponchoD);                       // zigzag in the cream stripe
      for (const [x, y] of [[-8, -16], [-6, -14], [-4, -12], [-2, -11], [1, -11], [3, -12], [5, -14], [7, -16]]) px(x + (y > -14 ? sway : 0), y, 1, 1, h.cream);   // fringe
      mx(-7, -10, 4, 1, h.rope); mx(-8, -9, 1, 3, h.rope); mx(-3, -9, 1, 3, h.rope); mx(-7, -6, 4, 1, h.ropeD); mx(-6, -9, 1, 1, h.ropeD); mx(-5, -7, 1, 1, h.rope);   // coiled lasso
      px(-4, -28, 8, 9, h.skin); px(-4, -27, 8, 3, h.shade); mx(-5, -27, 1, 4, h.helmet); mx(-4, -27, 1, 5, h.helmet);   // face in the hat's shade, sideburn
      const eye = Math.sin(t * 3) > -0.92 ? h.eye : h.shade;          // eyes glow, and blink now and then
      mx(0, -25, 1, 1, eye); mx(3, -25, 1, 1, eye);
      mx(-1, -22, 5, 1, h.stache); mx(-1, -21, 1, 1, h.stache); mx(3, -21, 1, 1, h.stacheD); mx(0, -21, 1, 1, h.stacheD);   // mustache
      px(-4, -20, 8, 1, h.cream); mx(-2, -19, 3, 1, h.rust);          // neck cloth
      px(-8, -28, 16, 1, h.hat); px(-9, -29, 3, 1, h.hatL); px(6, -29, 3, 1, h.hatL); px(-6, -27, 12, 1, h.hatD);   // wide brim, curled up at the ends
      px(-5, -31, 10, 3, h.hat); px(-5, -33, 10, 2, h.hat); px(-4, -34, 3, 1, h.hat); px(1, -34, 3, 1, h.hat); px(-1, -33, 2, 2, h.hatD);   // pinched crown
      mx(-4, -33, 2, 1, h.hatL); mx(-5, -32, 1, 2, h.hatL);
      px(-5, -30, 10, 1, h.silver); px(-5, -29, 10, 1, h.silverD);    // silver band
      const g = Math.floor((t * 9) % 30); if (g < 9) mx(-5 + g, -30, 2, 1, h.silverL);   // a glint runs along it
      mx(-5, -35, 1, 5, h.feather); mx(-6, -36, 1, 4, h.feather); mx(-4, -32, 1, 2, h.featherD); mx(-6, -33, 1, 1, h.featherD);   // red feather
    } else if (h.camp) {
      // CAMPFIRE COMMANDO (original design): a wilderness survivor. A gray-green camo hood and short cape, a long dark braid,
      // face paint, a pack with an orange bedroll, a lantern that glows and swings, a rope across the chest, charcoal pants
      // with wrapped shins and fur-topped boots
      const mx = (x, y, w, hh, c) => px(f > 0 ? x : -x - w, y, w, hh, c);   // mirrored with the way they face
      const t = this.time || 0;
      mx(-9, -19, 4, 9, h.pack); mx(-9, -11, 4, 1, h.packD); mx(-9, -15, 4, 1, h.packD);   // pack on the back
      px(-6, -9, 12, 3, h.pants); px(-6, -6, 5, 2, h.pants); px(1, -6, 5, 2, h.pants); px(-1, -7, 2, 1, h.pantsD);   // pants
      for (const [x, s] of [[-5, armOff > 0 ? f : 0], [1, armOff < 0 ? f : 0]]) {   // wrapped shins, fur-topped boots (the foot in front steps)
        px(x, -6, 4, 2, h.wrap); px(x, -5, 4, 1, h.wrapD); px(x - (x < 0 ? 1 : 0), -4, 5, 1, h.fur); px(x + 1, -4, 1, 1, h.furD); px(x + 3, -4, 1, 1, h.furD);
        px(x, -3, 4, 1, h.boot); px(x + s, -2, 4, 1, h.boot); px(x + s, -1, 4, 1, h.sole);
      }
      px(-6, -19, 12, 9, h.main); px(-6, -11, 12, 1, h.mainD); mx(2, -14, 3, 2, h.mainL); mx(2, -14, 3, 1, h.mainD);   // jacket, chest pocket
      px(-6, -10, 12, 1, h.packD); px(-1, -10, 2, 1, h.rope);         // belt
      for (let k = 0; k < 7; k++) mx(-5 + k, -17 + k, 2, 1, k % 2 ? h.ropeD : h.rope);   // rope across the chest
      if (!this.noArms) for (const [x, y] of [[-9, -armOff], [6, armOff]]) {   // jacket sleeves, wrapped wrists, brown gloves
        px(x, -19 + y, 3, 7, h.main); px(x < 0 ? x : x + 2, -17 + y, 1, 5, h.mainD); px(x, -13 + y, 3, 1, h.wrap); px(x, -12 + y, 3, 2, h.glove);
      }
      px(-8, -20, 16, 2, h.camo); px(-7, -18, 14, 1, h.camo); px(-6, -17, 3, 1, h.camo); px(3, -17, 3, 1, h.camo); px(-1, -17, 2, 1, h.camo);   // short camo cape, ragged edge
      for (const [x, y, w, c] of [[-7, -20, 2, h.camoD], [-3, -19, 3, h.camoL], [2, -20, 2, h.camoD], [5, -19, 2, h.camoL], [-6, -18, 2, h.camoL], [1, -18, 2, h.camoD]]) mx(x, y, w, 1, c);
      mx(-12, -23, 6, 4, h.roll); mx(-12, -23, 6, 1, h.rollL); mx(-12, -20, 6, 1, h.rollD); mx(-10, -23, 1, 4, h.packD); mx(-11, -22, 1, 1, h.rollD);   // bedroll on top of the pack
      px(-4, -28, 8, 8, h.skin); mx(1, -21, 2, 1, h.skinD);           // face, mouth
      mx(-1, -26, 2, 1, h.hair); mx(2, -26, 2, 1, h.hair); mx(0, -25, 1, 1, h.eye); mx(3, -25, 1, 1, h.eye);   // brows, eyes
      mx(-1, -23, 3, 1, h.paint); mx(3, -23, 1, 1, h.paint);          // face paint
      px(-6, -30, 12, 3, h.camo); px(-5, -32, 10, 2, h.camo); px(-3, -33, 6, 1, h.camo); mx(-6, -27, 3, 7, h.camo); mx(4, -27, 2, 6, h.camo);   // hood
      for (const [x, y, w, c] of [[-5, -31, 3, h.camoD], [0, -32, 3, h.camoL], [3, -30, 2, h.camoD], [-3, -29, 3, h.camoL], [-6, -26, 2, h.camoL], [-5, -23, 2, h.camoD], [5, -25, 1, h.camoL], [-1, -30, 2, h.camoD]]) mx(x, y, w, 1, c);
      px(-4, -27, 8, 1, h.hair); mx(-3, -26, 1, 4, h.hair); mx(-7, -31, 2, 3, h.camoD);   // hair under the hood, hood point at the back
      for (let i = 0; i < 4; i++) { mx(3, -21 + i * 2, 2, 2, h.hair); mx(3 + (i % 2), -21 + i * 2, 1, 1, h.hairL); }   // long braid over the front shoulder
      mx(3, -13, 2, 1, h.alt); mx(3, -12, 1, 1, h.hair);              // orange tie
      const sw = Math.round(Math.sin(t * 4) * 0.8 - (armOff ? 0.6 : 0)), lx = -12 + sw;   // lantern hanging off the pack, swinging
      const a = ctx.globalAlpha; ctx.globalAlpha = a * (0.2 + Math.sin(t * 11) * 0.05);
      mx(lx - 2, -18, 7, 11, h.glow); mx(lx - 3, -17, 1, 9, h.glow); mx(lx + 5, -17, 1, 9, h.glow); mx(lx - 4, -15, 1, 5, h.glow); mx(lx + 6, -15, 1, 5, h.glow); ctx.globalAlpha = a;
      mx(-11, -18, 1, 2, h.ropeD); mx(lx, -16, 3, 1, h.lamp); mx(lx - 1, -15, 5, 1, h.lamp); mx(lx - 1, -11, 5, 1, h.lamp);
      mx(lx - 1, -14, 5, 3, h.glow); mx(lx + 1, Math.sin(t * 11) > 0 ? -14 : -13, 1, 2, h.glowL); mx(lx - 1, -14, 1, 3, h.lamp); mx(lx + 3, -14, 1, 3, h.lamp);
    } else if (h.storm) {
      // THUNDERCOAT (original design): a storm hunter. A yellow raincoat with a big hood and a flared hem, round goggles that
      // glow cyan, a navy scarf over the mouth with a tail that flaps, a lightning rod pack that sparks, teal rain boots
      const mx = (x, y, w, hh, c) => px(f > 0 ? x : -x - w, y, w, hh, c);   // mirrored with the way they face
      const t = this.time || 0;
      mx(-10, -19, 5, 9, h.pack); mx(-10, -19, 5, 1, h.rod); mx(-10, -11, 5, 1, h.packD); mx(-9, -16, 2, 2, Math.sin(t * 5) > 0 ? h.alt : h.packD);   // pack with a blinking light
      mx(-9, -33, 1, 14, h.rod); mx(-10, -30, 3, 1, h.rod); mx(-10, -26, 3, 1, h.rod); mx(-9, -34, 1, 1, h.eyeL);   // lightning rod
      px(-5, -7, 4, 3, h.pants); px(1, -7, 4, 3, h.pants); px(-1, -7, 2, 1, h.pantsD);   // pants
      for (const [x, s] of [[-5, armOff > 0 ? f : 0], [1, armOff < 0 ? f : 0]]) {   // tall rain boots (the foot in front steps)
        px(x, -5, 4, 1, h.bootL); px(x, -4, 4, 2, h.boot); px(x + s, -2, 4, 1, h.boot); px(x + s, -1, 4, 1, h.sole);
      }
      px(-6, -19, 12, 10, h.main); px(-7, -9, 14, 2, h.main); px(-7, -7, 14, 1, h.mainD);   // coat, flared hem
      mx(-6, -18, 2, 10, h.mainD); mx(0, -17, 1, 10, h.mainD);        // shade, front seam
      px(-6, -12, 12, 1, h.stripe); mx(2, -10, 3, 1, h.mainD);        // reflective stripe, pocket
      for (const y of [-15, -13, -10]) mx(1, y, 1, 1, h.strap);       // toggles
      if (!this.noArms) for (const [x, y] of [[-9, -armOff], [6, armOff]]) {   // wide sleeves, dark gloves
        px(x, -19 + y, 3, 7, h.main); px(x < 0 ? x : x + 2, -18 + y, 1, 6, h.mainD); px(x, -14 + y, 3, 1, h.stripe); px(x, -12 + y, 3, 2, h.glove);
      }
      px(-4, -28, 8, 8, h.skin); mx(-4, -28, 2, 8, h.skinD);          // face
      px(-5, -22, 10, 3, h.scarf); px(-6, -20, 12, 2, h.scarf); mx(-2, -21, 5, 1, h.scarfD); mx(0, -19, 4, 1, h.scarfD);   // scarf over the mouth
      const fl = Math.round(Math.sin(t * 7));                         // scarf tail flapping behind
      mx(-9, -20, 3, 2, h.scarf); mx(-12, -20 + fl, 3, 2, h.scarf); mx(-13, -19 + fl, 1, 1, h.scarfD);
      px(-6, -31, 12, 3, h.main); px(-5, -33, 10, 2, h.main); px(-3, -34, 6, 1, h.main); mx(-6, -28, 3, 7, h.main); mx(5, -28, 1, 6, h.main);   // big hood
      mx(-6, -30, 1, 9, h.mainD); mx(-3, -28, 1, 6, h.mainD); mx(-1, -33, 4, 1, h.mainL); mx(1, -32, 3, 1, h.mainL); mx(-3, -29, 10, 1, h.mainD); mx(4, -30, 3, 1, h.main);   // shade, shine, brim
      mx(-2, -27, 7, 1, h.rim); mx(-2, -26, 7, 2, h.rim); mx(-2, -24, 7, 1, h.rim);   // goggles
      ctx.save(); ctx.shadowColor = h.eye; ctx.shadowBlur = 6;
      mx(-1, -26, 2, 2, h.eye); mx(2, -26, 2, 2, h.eye); ctx.restore();
      mx(0, -26, 1, 1, h.eyeL); mx(3, -26, 1, 1, h.eyeL);
      const z = t * 1.3 % 1;                                          // every so often a bolt jumps off the rod
      if (z < 0.3) {
        const b = Math.floor(z * 20) % 2;
        ctx.save(); ctx.shadowColor = h.eye; ctx.shadowBlur = 8;
        for (const [x, y, w, hh] of b ? [[-10, -36, 1, 2], [-11, -37, 1, 2], [-12, -35, 2, 1], [-7, -36, 2, 1]] : [[-8, -37, 1, 2], [-7, -38, 1, 2], [-11, -34, 2, 1], [-12, -33, 1, 1]]) mx(x, y, w, hh, h.eyeL);
        ctx.restore();
      }
    } else if (h.recon) {
      // RECON RUNNER (original design): charcoal sleeveless vest, bunched olive-yellow scarf, bare arms with dark
      // wrist wraps, a yellow belt, dark cargo pants with a thigh pouch, yellow knee pads, short black hair
      const sk = h.skin, skD = h.skinD;
      px(-6, -19, 12, 9, h.main);                                     // sleeveless vest
      px(-1, -17, 1, 7, h.trim);                                      // zipper
      px(-5, -15, 3, 2, h.trim); px(3, -15, 3, 2, h.trim);            // chest pockets
      if (h.dust || h.ridge) px(-3, -20, 6, 1, sk);                   // DUST RUNNER / RIDGE RUNNER: bare neck, no scarf
      else if (h.look) {                                              // LOOKOUT: brown straps, then a big patterned bandana tied at the neck
        px(-5, -19, 2, 9, h.trim); px(3, -19, 2, 9, h.trim); px(-5, -15, 2, 1, h.pantsD); px(3, -15, 2, 1, h.pantsD);
        px(-6, -20, 12, 2, h.scarf); px(-5, -18, 10, 1, h.scarf); px(-4, -17, 8, 1, h.scarf); px(-3, -16, 6, 1, h.scarf); px(-2, -15, 4, 1, h.scarf); px(-1, -14, 2, 1, h.scarf);
        for (const [x, y] of [[-5, -20], [-1, -20], [3, -20], [-3, -18], [1, -18], [-1, -16], [4, -19]]) px(x, y, 1, 1, h.scarfD);
      } else {
        px(-6, -20, 12, 3, h.scarf); px(-5, -17, 4, 2, h.scarf);      // scarf bunched at the neck, tail in front
        px(-4, -20, 3, 1, h.scarfD); px(1, -19, 3, 1, h.scarfD); px(-4, -16, 2, 1, h.scarfD);
      }
      px(-9, -19 - armOff, 3, 2, h.main); px(6, -19 + armOff, 3, 2, h.main);   // vest shoulders
      px(-9, -17 - armOff, 3, 5, sk); px(6, -17 + armOff, 3, 5, sk);           // bare arms
      px(-9, -15 - armOff, 3, 1, skD); px(6, -15 + armOff, 3, 1, skD);
      px(-9, -12 - armOff, 3, 2, h.wrap); px(6, -12 + armOff, 3, 2, h.wrap);   // wrist wraps
      px(-9, -12 - armOff, 3, 1, h.wrapL); px(6, -12 + armOff, 3, 1, h.wrapL);
      if (h.camo) { px(-6, -19, 1, 9, h.trim); px(5, -19, 1, 9, h.trim); }     // dark vest straps
      if (h.ridge) {                                                  // RIDGE RUNNER: knit rows, backpack straps, dog tags, arm band, tattoo
        px(-6, -16, 12, 1, h.knit); px(-6, -13, 12, 1, h.knit);
        px(-6, -19, 2, 9, h.trim); px(4, -19, 2, 9, h.trim);
        px(-2, -19, 1, 1, h.tag); px(-1, -18, 1, 1, h.tag); px(0, -17, 2, 2, h.tag);
        px(f > 0 ? -9 : 6, -15 + (f > 0 ? -armOff : armOff), 3, 1, h.wrap);
        px(f > 0 ? 6 : -9, -17 + (f > 0 ? armOff : -armOff), 1, 2, h.tat);
      }
      if (h.track) {                                                  // TRAILBLAZER: dark vest straps + buckles, arm tattoo
        px(-5, -19, 2, 9, h.trim); px(3, -19, 2, 9, h.trim);
        px(-5, -15, 2, 1, h.beltD); px(3, -15, 2, 1, h.beltD);
        px(f > 0 ? -8 : 7, -17 + (f > 0 ? -armOff : armOff), 1, 3, h.tat); px(f > 0 ? -9 : 8, -16 + (f > 0 ? -armOff : armOff), 1, 1, h.tat);
      }
      if (h.ops) {                                                    // NIGHT OPS: sling strap, hip pouches, wrist device, arm tattoo
        for (let k = 0; k < 5; k++) px(f > 0 ? -5 + k * 2 : 3 - k * 2, -19 + k * 2, 2, 2, h.trim);
        px(-6, -11, 3, 3, h.pantsD); px(3, -11, 3, 3, h.pantsD); px(-6, -11, 3, 1, h.beltD);
        px(f > 0 ? -9 : 6, -13 + (f > 0 ? -armOff : armOff), 3, 1, h.beltD);
        px(f > 0 ? -8 : 7, -16 + (f > 0 ? -armOff : armOff), 1, 2, h.tat);
      }
      if (h.frost) {                                                  // FROST SENTRY: vest stripes, silver buckles, arm tattoo
        px(-6, -13, 12, 1, h.trim); px(-9, -18 - armOff, 3, 1, h.trim); px(6, -18 + armOff, 3, 1, h.trim);
        px(-4, -10, 1, 1, h.beltD); px(3, -10, 1, 1, h.beltD);
        px(f > 0 ? -8 : 7, -16 + (f > 0 ? -armOff : armOff), 1, 2, h.tat);
      }
      px(-6, -10, 12, 1, h.belt); px(-1, -10, 2, 1, h.beltD);         // belt + buckle
      px(-6, -9, 12, 9, h.pants);                                     // cargo pants
      if (h.camo) {                                                   // camo spots (TRAIL RANGER)
        for (const [x, y, w] of [[-5, -8, 3], [2, -7, 3], [-3, -4, 2], [3, -3, 2], [-6, -2, 2]]) px(x, y, w, 1, h.camo);
        for (const [x, y] of [[-2, -7], [4, -5], [-5, -5]]) px(x, y, 2, 1, h.camo2);
      }
      px(-1, -9, 1, 5, h.pantsD);                                     // seam
      if (h.frost) { px(-6, -7, 5, 1, h.pantsD); px(1, -7, 5, 1, h.pantsD); px(-6, -3, 5, 1, h.pantsD); px(1, -3, 5, 1, h.pantsD); }  // dark bands
      px(f > 0 ? 3 : -6, -9, 3, 4, h.pantsD); px(f > 0 ? 3 : -6, -9, 3, 1, h.trim);   // thigh pouch
      px(-5, -5, 4, 2, h.knee || h.belt); px(1, -5, 4, 2, h.knee || h.belt);   // knee pads
      px(-5, -4, 4, 1, h.kneeD || h.beltD); px(1, -4, 4, 1, h.kneeD || h.beltD);
      px(-5, -2, 4, 2, h.boot); px(1, -2, 4, 2, h.boot);              // boots
      px(-4, -28, 8, 9, sk);                                          // head
      px(-4, -29, 8, 2, h.hair); px(f > 0 ? -4 : 3, -27, 1, 2, h.hair); // short buzzed hair
      if (h.camo) { px(-3, -30, 7, 1, h.hair); px(f > 0 ? 1 : -4, -31, 3, 1, h.hair); }   // taller blonde top
      if (h.dust) {                                                   // DUST RUNNER: harness strap, wrist gadget, low ponytail
        px(f > 0 ? -4 : 2, -19, 2, 9, h.trim); px(-6, -20, 12, 1, h.main);
        px(f > 0 ? -9 : 6, -13 + (f > 0 ? -armOff : armOff), 3, 1, h.wrapL);
        px(-4, -30, 8, 2, h.hair); px(-5, -28, 1, 4, h.hair); px(4, -28, 1, 4, h.hair);
        px(f > 0 ? -6 : 5, -26, 2, 2, h.hair); px(f > 0 ? -7 : 6, -24, 2, 4, h.hair);
      }
      if (h.look) {                                                   // teal cap, amber goggles up on it, headset with a mic, arm tattoo
        px(f > 0 ? 6 : -9, -17 + (f > 0 ? armOff : -armOff), 2, 3, h.tat); px(f > 0 ? 8 : -7, -16 + (f > 0 ? armOff : -armOff), 1, 1, h.tat);
        px(-4, -28, 8, 1, h.hair); px(f > 0 ? -4 : 3, -27, 1, 3, h.hair);   // a little hair under the cap
        px(-5, -32, 10, 4, h.cap); px(-4, -33, 8, 1, h.cap); px(-5, -29, 10, 1, h.capD);
        px(-5, -31, 10, 1, h.phone);                                  // goggle strap around the cap
        px(-5, -35, 10, 3, h.gogF); px(-4, -34, 3, 2, h.gog); px(1, -34, 3, 2, h.gog);   // goggles pushed up on top
        px(-3, -34, 1, 1, h.gogL); px(2, -34, 1, 1, h.gogL);
        px(-6, -27, 2, 4, h.phone); px(4, -27, 2, 4, h.phone); px(-5, -29, 1, 2, h.phone); px(4, -29, 1, 2, h.phone);   // headset
        const mx = f > 0 ? 4 : -5;
        px(mx, -23, 1, 2, h.phone); px(f > 0 ? 2 : -3, -21, 3, 1, h.phone); px(f > 0 ? 1 : -2, -21, 1, 1, '#555');  // mic boom
      }
      if (h.ridge) {                                                  // copper hair pulled back, ponytail, freckles
        px(-4, -30, 8, 2, h.hair); px(-3, -31, 6, 1, h.hair); px(-4, -28, 1, 2, h.hair); px(3, -28, 1, 2, h.hair);
        px(-2, -30, 4, 1, h.hairD); px(-5, -29, 1, 8, h.hair); px(4, -29, 1, 8, h.hair); px(f > 0 ? -5 : 4, -22, 1, 1, h.hairD);
        px(f > 0 ? -6 : 4, -29, 2, 2, h.hair); px(f > 0 ? -6 : 5, -27, 1, 5, h.hair); px(f > 0 ? -6 : 5, -23, 1, 1, h.hairD);
        px(f > 0 ? -2 : 1, -23, 1, 1, skD); px(f > 0 ? 3 : -3, -23, 1, 1, skD);
      }
      if (h.track) {                                                  // swept-back hair down to the shoulders
        px(-4, -30, 8, 2, h.hair); px(-3, -31, 6, 1, h.hair);
        px(-5, -29, 1, 8, h.hair); px(4, -29, 1, 8, h.hair);
        px(f > 0 ? -6 : 5, -26, 1, 6, h.hair);
      }
      if (h.ops) {                                                    // black beret tilted to one side, silver badge
        px(-5, -31, 10, 3, h.beret); px(-4, -32, 7, 1, h.beret);
        px(f > 0 ? 3 : -7, -30, 4, 2, h.beret); px(-5, -29, 10, 1, '#0a0a0c');
        px(f > 0 ? -3 : 2, -31, 2, 2, h.beretB);
      }
      if (h.frost) {                                                  // spiky black hair + hood behind the neck
        px(-4, -30, 8, 1, h.hair); px(-3, -31, 1, 1, h.hair); px(0, -31, 1, 1, h.hair); px(3, -31, 1, 1, h.hair);
        px(f > 0 ? -5 : 4, -23, 1, 4, h.scarf); px(-5, -20, 10, 1, h.scarfD);
      }
      px(f > 0 ? -1 : -2, -24, 1, 1, h.eye); px(f > 0 ? 2 : 1, -24, 1, 1, h.eye);
      px(-2, -21, 3, 1, skD);                                         // jaw
      if (h.track) { px(-2, -22, 4, 1, h.hair); px(-1, -21, 2, 1, h.hair); }   // TRAILBLAZER: mustache + goatee
    } else if (h.grave) {
      // GRAVE TROOPER (original design): undead soldier. Torn field jacket with a bandolier, bony hands,
      // a pale rotting face with glowing eyes and stitches, a dented army helmet with a chin strap
      const sk = h.skin, skD = h.skinD;
      px(-6, -19, 12, 11, h.main);                                    // field jacket
      px(-6, -19, 12, 1, h.trim);                                     // collar
      for (let k = 0; k < 6; k++) px(f > 0 ? -5 + k * 2 : 3 - k * 2, -18 + k * 1.4, 2, 1.5, h.strap); // bandolier
      px(-6, -10, 12, 1, h.strap); px(-1, -10, 2, 1, '#8a8a70');      // belt + buckle
      px(-4, -14, 2, 2, sk); px(3, -16, 2, 1, sk); px(1, -12, 1, 1, skD);   // holes in the jacket
      if (h.torn) { px(-6, -12, 1, 3, sk); px(5, -18, 1, 2, sk); px(-2, -17, 1, 1, skD); }
      px(-6, -8, 2, 1, h.main); px(-1, -8, 3, 1, h.main); px(4, -8, 2, 1, h.main);   // ragged hem
      px(-9, -18 - armOff, 3, 4, h.main); px(6, -18 + armOff, 3, 4, h.main);         // sleeves
      px(-9, -14 - armOff, 3, 3, sk); px(6, -14 + armOff, 3, 3, sk);                 // bony hands
      px(-9, -12 - armOff, 1, 1, skD); px(8, -12 + armOff, 1, 1, skD);
      px(-4, -5, 2, 1, sk);                                           // a rip in the pants
      // face
      px(-4, -27, 8, 7, sk);
      px(f > 0 ? -4 : 1, -23, 3, 2, skD);                             // sunken cheek
      ctx.save();
      ctx.shadowColor = h.eye; ctx.shadowBlur = 3;
      px(f > 0 ? -1 : -3, -25, 2, 1, h.eye); px(f > 0 ? 2 : 0, -25, 2, 1, h.eye);   // glowing eyes
      ctx.restore();
      px(-2, -21, 4, 1, '#2a1a1a'); px(-1, -21, 1, 1, '#e8e2c8'); px(1, -21, 1, 1, '#e8e2c8'); // mouth + teeth
      px(f > 0 ? -3 : 2, -24, 1, 1, '#3a2a2a'); px(f > 0 ? -3 : 2, -22, 1, 1, '#3a2a2a');      // stitches
      // dented army helmet with a chin strap
      px(-6, -31, 12, 4, h.helmet); px(-7, -28, 14, 1, h.helmetD); px(-4, -32, 8, 1, h.helmet);
      px(-2, -31, 2, 1, h.helmetD);                                   // the dent
      px(f > 0 ? -5 : 4, -27, 1, 6, h.strap);                         // chin strap
    } else if (h.bones) {
      this.boneDetails(sx, sy, f, h, armOff, px);
    } else if (h.myth) {
      this.mythDetails(sx, sy, f, h, armOff, px);
    } else if (h.key === 'hero_mystic') {
      // MYSTIC MASTER (original): deep blue tunic, a red cloak with a tall collar, gold sash, a glowing green amulet,
      // dark swept hair with gray sides, and spinning orange magic sigils on both hands
      const t = this.time || 0;
      px(f > 0 ? -8 : 5, -20, 3, 18, h.alt); px(f > 0 ? -9 : 7, -6, 2, 5, h.alt);   // cloak hanging behind
      px(-6, -21, 12, 2, h.alt); px(-7, -23, 2, 4, h.alt); px(5, -23, 2, 4, h.alt);  // tall cloak collar
      px(-6, -19, 12, 10, h.main); px(-1, -19, 2, 10, '#16306a');    // tunic + center fold
      px(-6, -12, 12, 2, h.trim); px(-4, -10, 2, 4, h.trim);         // gold sash + hanging end
      ctx.save(); ctx.shadowColor = '#5fff8a'; ctx.shadowBlur = 5; px(-1, -18, 2, 2, '#5fff8a'); ctx.restore();   // amulet
      px(-2, -19, 4, 1, h.trim);
      px(-9, -18 - armOff, 3, 6, h.main); px(6, -18 + armOff, 3, 6, h.main);
      px(-9, -13 - armOff, 3, 2, '#c08a5a'); px(6, -13 + armOff, 3, 2, '#c08a5a');   // gloves
      px(-5, -3, 4, 3, '#3a2a1a'); px(1, -3, 4, 3, '#3a2a1a');       // boots
      px(-4, -28, 8, 8, '#e0b08c'); px(-2, -21, 4, 1, '#b88866');    // face
      px(-5, -30, 10, 3, h.hair); px(-5, -28, 1, 4, '#9a9a9a'); px(4, -28, 1, 4, '#9a9a9a');   // hair + gray sides
      px(-2, -22, 4, 1, h.hair);                                     // goatee
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 25, 1, 1); ctx.fillRect(ex + 3, sy - 25, 1, 1);
      for (const [hx, hy] of [[-8, -12 - armOff], [7, -12 + armOff]]) {   // magic sigils
        ctx.save(); ctx.translate(sx + hx, sy + hy); ctx.rotate(t * 3 * (hx < 0 ? 1 : -1));
        ctx.shadowColor = h.fx; ctx.shadowBlur = 6; ctx.strokeStyle = h.fx; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeRect(-2, -2, 4, 4); ctx.restore();
      }
    } else if (h.key === 'hero_panther') {
      // JUNGLE KING (original): a sleek black suit with a silver claw necklace, glowing purple lines that pulse,
      // a full black mask with pointed cat ears and white eye lenses
      const pulse = 0.55 + 0.45 * Math.sin((this.time || 0) * 4 + sx * 0.05);
      px(-6, -19, 12, 10, h.main); px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      for (let i = 0; i < 5; i++) px(-4 + i * 2, -19 + (i % 2), 1, 2, h.trim);   // silver claw necklace
      ctx.save(); ctx.globalAlpha = pulse; ctx.shadowColor = h.alt; ctx.shadowBlur = 5;
      px(-5, -15, 1, 5, h.alt); px(4, -15, 1, 5, h.alt); px(-3, -11, 6, 1, h.alt);   // glowing suit lines
      px(-8, -16 - armOff, 1, 3, h.alt); px(7, -16 + armOff, 1, 3, h.alt);
      px(-4, -7, 1, 5, h.alt); px(3, -7, 1, 5, h.alt);
      ctx.restore();
      px(-9, -12 - armOff, 3, 1, h.trim); px(6, -12 + armOff, 3, 1, h.trim);        // claw tips on the gloves
      px(-6, -9, 12, 9, h.pants); px(-5, -1, 4, 1, '#000'); px(1, -1, 4, 1, '#000');
      px(-5, -29, 10, 9, h.main); px(-5, -32, 2, 3, h.main); px(3, -32, 2, 3, h.main);   // mask + cat ears
      px(-4, -31, 1, 1, h.trim); px(4, -31, 1, 1, h.trim);
      px(-1, -29, 2, 4, '#26262c');                                  // ridge down the mask
      const ex = f > 0 ? sx - 2 : sx - 4;
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 26, 2, 1); ctx.fillRect(ex + 4, sy - 26, 2, 1);   // white lenses
      ctx.fillRect(ex + 1, sy - 27, 1, 1); ctx.fillRect(ex + 4, sy - 27, 1, 1);
    } else if (h.key === 'hero_hex') {
      // CRIMSON HEX (original): a crimson corset suit and long flowing cape, a pointed crimson headpiece,
      // long auburn hair, and swirling red hex magic around both hands
      const t = this.time || 0;
      px(f > 0 ? -8 : 5, -20, 3, 19, h.alt); px(f > 0 ? -9 : 7, -8, 2, 7, h.alt);   // long cape
      px(-6, -19, 12, 10, h.main); px(-4, -17, 8, 5, h.alt); px(-3, -16, 6, 3, h.main);   // corset panel
      px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-9, -13 - armOff, 3, 2, h.alt); px(6, -13 + armOff, 3, 2, h.alt);
      px(-6, -9, 12, 9, h.pants); px(-5, -3, 4, 3, h.alt); px(1, -3, 4, 3, h.alt);   // tall boots
      px(-6, -30, 12, 4, h.hair); px(-6, -27, 2, 9, h.hair); px(4, -27, 2, 9, h.hair);   // long hair
      px(-4, -28, 8, 8, '#efc4a4'); px(-2, -21, 4, 1, '#c99a7c');    // face
      px(-4, -30, 8, 2, h.main); px(-1, -32, 2, 2, h.main); px(-3, -31, 1, 1, h.main); px(2, -31, 1, 1, h.main);   // pointed headpiece
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 25, 1, 1); ctx.fillRect(ex + 3, sy - 25, 1, 1);
      px(-1, -22, 2, 1, '#c2203a');                                  // lips
      for (const [hx, hy] of [[-8, -12 - armOff], [7, -12 + armOff]]) {   // swirling hex magic
        ctx.save(); ctx.shadowColor = h.fx; ctx.shadowBlur = 6;
        for (let i = 0; i < 4; i++) {
          const a = t * 4 + i * 1.6 + hx, rr = 2 + (i % 2);
          ctx.globalAlpha = 0.85 - i * 0.15; ctx.fillStyle = i % 2 ? h.trim : h.fx;
          ctx.fillRect(sx + hx + Math.cos(a) * rr - 0.6, sy + hy + Math.sin(a) * rr - 0.6, 1.2, 1.2);
        }
        ctx.restore();
      }
    } else if (h.key === 'hero_blaze') {
      // BLAZE RIDER (original): a black leather biker jacket with silver studs, a chain across the chest, and a
      // bare skull head wreathed in flickering flames
      const t = this.time || 0;
      px(-6, -19, 12, 10, h.main); px(-1, -19, 1, 10, h.trim);       // jacket + zipper
      px(-6, -19, 3, 3, '#3a2e2e'); px(3, -19, 3, 3, '#3a2e2e');     // lapels
      for (let i = 0; i < 6; i++) px(-5 + i * 2, -17 + i, 1, 1, h.alt);   // chain across the chest
      px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-9, -17 - armOff, 3, 1, h.alt); px(6, -17 + armOff, 3, 1, h.alt);   // shoulder studs
      px(-9, -12 - armOff, 3, 2, '#141010'); px(6, -12 + armOff, 3, 2, '#141010');
      px(-6, -9, 12, 9, h.pants); px(-5, -2, 4, 2, '#141010'); px(1, -2, 4, 2, '#141010');
      for (let i = 0; i < 7; i++) {                                  // flames around the skull
        const ph = (t * 2.2 + i * 0.37 + sx * 0.01) % 1, fx0 = -5 + i * 1.6;
        ctx.globalAlpha = 1 - ph * 0.7; px(fx0, -31 - ph * 5, 1.6, 3, ph < 0.4 ? h.fx : h.eye); ctx.globalAlpha = 1;
      }
      px(-5, -29, 10, 7, h.helmet); px(-4, -22, 8, 2, h.helmet);     // skull + jaw
      px(-3, -21, 6, 1, '#1a1010'); for (let k = 0; k < 3; k++) px(-2 + k * 2, -21, 1, 1, h.helmet);   // teeth
      px(f > 0 ? 0 : -1, -23, 1, 1, '#1a1010');                      // nose hole
      const e1 = f > 0 ? -2 : -4, e2 = f > 0 ? 2 : 0;
      px(e1, -27, 3, 2, '#1a1010'); px(e2, -27, 3, 2, '#1a1010');
      ctx.save(); ctx.shadowColor = h.eye; ctx.shadowBlur = 5; px(e1 + 1, -26, 1, 1, h.fx); px(e2 + 1, -26, 1, 1, h.fx); ctx.restore();
    } else if (h.key === 'hero_justice') {
      // BLIND JUSTICE (original): a dark red armored suit with two crossing chest lines, a mask with small horns
      // and dark lenses, and a red baton in the hand he faces
      px(-6, -19, 12, 10, h.main);
      px(-5, -18, 1, 1, h.trim); px(-4, -17, 1, 1, h.trim); px(-3, -16, 1, 1, h.trim); px(-2, -15, 4, 1, h.trim);   // chest lines
      px(4, -18, 1, 1, h.trim); px(3, -17, 1, 1, h.trim); px(2, -16, 1, 1, h.trim);
      px(-6, -11, 12, 1, h.alt); px(-1, -11, 2, 1, h.trim);          // belt
      px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-9, -16 - armOff, 3, 1, h.alt); px(6, -16 + armOff, 3, 1, h.alt);
      px(-6, -9, 12, 9, h.pants); px(-5, -6, 4, 1, h.alt); px(1, -6, 4, 1, h.alt);   // knee armor lines
      px(-5, -2, 4, 2, h.alt); px(1, -2, 4, 2, h.alt);
      px(-5, -29, 10, 7, h.main); px(-3, -22, 6, 2, '#d9a07a');      // mask + chin
      px(-2, -21, 4, 1, '#b5805c');
      px(-4, -31, 2, 2, h.main); px(2, -31, 2, 2, h.main); px(-4, -32, 1, 1, h.main); px(3, -32, 1, 1, h.main);   // little horns
      px(-1, -29, 2, 5, h.alt);                                      // brow ridge
      const ex = f > 0 ? sx - 2 : sx - 4;
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 26, 2, 2); ctx.fillRect(ex + 4, sy - 26, 2, 2);   // dark lenses
      const bx = f > 0 ? 7 : -9, by = -13 + (f > 0 ? armOff : -armOff);
      px(bx, by - 5, 2, 8, h.trim); px(bx, by - 5, 2, 1, '#e8606a');  // baton
    } else if (h.key === 'hero_surfer') {
      // COSMIC SURFER (original): an all-chrome body that shimmers, a smooth bald chrome head, glowing white eyes,
      // and a silver surfboard floating under his feet with a cosmic glow
      const t = this.time || 0, sh = Math.floor((t * 6 + sx * 0.05) % 14) - 7;
      ctx.save(); ctx.shadowColor = h.fx; ctx.shadowBlur = 6;
      px(-10, 0, 20, 2, h.alt); px(-11, 1, 1, 1, h.alt); px(10, 1, 1, 1, h.alt); px(-9, 1, 18, 1, h.trim);   // surfboard
      ctx.restore();
      px(-6, -19, 12, 10, h.main); px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-6, -9, 12, 9, h.pants);
      px(-6, -19, 12, 1, h.alt); px(-4, -16, 3, 2, h.alt); px(1, -16, 3, 2, h.alt);   // chrome highlights
      px(-1, -13, 2, 3, h.trim); px(-5, -6, 1, 4, h.trim); px(4, -6, 1, 4, h.trim);
      ctx.save(); ctx.globalAlpha = 0.7; px(sh, -19, 1, 19, '#ffffff'); ctx.restore();   // shimmer sweeping across
      px(-4, -29, 8, 9, h.main); px(-4, -29, 8, 2, h.alt); px(-5, -27, 1, 5, h.main); px(4, -27, 1, 5, h.main);   // bald chrome head
      px(-2, -21, 4, 1, h.trim);
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.save(); ctx.shadowColor = h.fx; ctx.shadowBlur = 4; ctx.fillStyle = h.eye;
      ctx.fillRect(ex, sy - 25, 2, 1); ctx.fillRect(ex + 3, sy - 25, 2, 1); ctx.restore();
    } else if (h.key === 'hero_tree') {
      // TREE GUARDIAN (original): a walking tree person. Bark body with grain lines, branch arms with little leaves,
      // root feet, a knotted wooden face with glowing amber eyes and a leafy crown that sways
      const t = this.time || 0, sway = Math.sin(t * 2 + sx * 0.03) > 0 ? 1 : 0;
      px(-6, -19, 12, 10, h.main); px(-6, -9, 12, 9, h.pants);
      for (const [x, y, hh] of [[-4, -18, 6], [-1, -16, 8], [3, -19, 7], [-3, -8, 6], [2, -7, 5]]) px(x, y, 1, hh, h.trim);   // bark grain
      px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-10, -12 - armOff, 1, 2, h.main); px(9, -12 + armOff, 1, 2, h.main);   // twig fingers
      px(-10, -17 - armOff, 2, 2, h.alt); px(8, -16 + armOff, 2, 2, h.alt);     // leaves on the arms
      px(-6, -1, 3, 1, h.trim); px(-2, -1, 1, 1, h.trim); px(3, -1, 3, 1, h.trim);   // roots
      px(-5, -29, 10, 9, h.main); px(-5, -29, 1, 9, h.trim); px(4, -29, 1, 9, h.trim);   // wooden head
      px(-2, -22, 4, 1, h.trim);                                     // mouth crack
      px(-5 + sway, -33, 10, 4, h.alt); px(-6 + sway, -31, 2, 2, '#3a8a3e'); px(4 + sway, -32, 2, 2, '#3a8a3e');   // leafy crown
      px(-2 + sway, -34, 4, 1, h.alt);
      const ex = f > 0 ? sx - 2 : sx - 4;
      ctx.save(); ctx.shadowColor = h.eye; ctx.shadowBlur = 4; ctx.fillStyle = h.eye;
      ctx.fillRect(ex, sy - 26, 2, 2); ctx.fillRect(ex + 4, sy - 26, 2, 2); ctx.restore();
    } else if (h.robo) {
      this.roboDetails(sx, sy, f, h, armOff, px);
    } else if (h.style) {
      this.styleDetails(sx, sy, f, h, armOff, px);
    } else if (h.food) {
      this.foodDetails(sx, sy, f, h, armOff, px);
    } else if (h.key === 'xs_candy') {
      // White suit with red candy-cane stripes, striped head with a black visor
      for (const y of [-18, -15, -12, -9]) px(-6, y, 12, 1.5, h.alt);
      for (const y of [-17, -14]) { px(-9, y - armOff, 3, 1.5, h.alt); px(6, y + armOff, 3, 1.5, h.alt); }
      px(-5, -29, 10, 10, '#b9aeb4'); px(-4, -28, 8, 8, h.main);
      px(-4, -27, 8, 1.5, h.alt); px(-4, -23, 8, 1.5, h.alt);
      px(f > 0 ? -1 : -4, -25, 5, 2, h.trim);                       // visor
    } else if (h.key === 'xs_ginger') {
      // Gingerbread: icing trim, gumdrop buttons, a round cookie head with a smile
      px(-6, -14, 12, 2, h.main);
      px(-6, -19, 12, 1, h.alt); px(-6, -9, 12, 1, h.alt);           // icing
      px(-1, -17, 2, 2, '#e53935'); px(-1, -13, 2, 2, '#2e7d32');     // gumdrops
      px(-9, -12 - armOff, 3, 1, h.alt); px(6, -12 + armOff, 3, 1, h.alt);
      px(-5, -29, 10, 10, h.trim); px(-4, -28, 8, 8, h.main);
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 26, 1.5, 1.5); ctx.fillRect(ex + 3, sy - 26, 1.5, 1.5);
      px(-2, -22, 4, 1, h.alt); px(-3, -23, 1, 1, h.alt); px(2, -23, 1, 1, h.alt); // icing smile
    } else if (h.key === 'xs_elf') {
      // Elf: green tunic, red collar, black belt with a gold buckle, pointy hat with a bell
      px(-6, -14, 12, 2, h.main);
      px(-6, -19, 12, 2, h.alt); px(-4, -17, 2, 1, h.alt); px(2, -17, 2, 1, h.alt); // collar points
      px(-6, -12, 12, 2, '#111'); px(-1, -12, 2, 2, h.trim);
      px(-5, -29, 10, 10, '#145c27');
      px(-4, -26, 8, 6, '#f1c27d');                                 // face
      px(-6, -25, 1, 2, '#f1c27d'); px(5, -25, 1, 2, '#f1c27d');     // pointy ears
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 24, 1, 1); ctx.fillRect(ex + 3, sy - 24, 1, 1);
      px(-4, -30, 8, 4, h.main); px(-5, -27, 10, 1, h.alt);           // hat + red band
      px(f > 0 ? -7 : 4, -32, 3, 2, h.main);                         // floppy tip
      px(f > 0 ? -9 : 7, -33, 2, 2, '#f2cc2f');                      // bell
    } else if (h.key === 'xs_snowman') {
      // Snowman: coal buttons, red scarf, twig arms, carrot nose and a top hat
      px(-6, -14, 12, 2, h.main);
      px(-1, -17, 2, 2, h.trim); px(-1, -13, 2, 2, h.trim); px(-1, -10, 2, 1.5, h.trim);
      px(-6, -19, 12, 2, '#c62828'); px(f > 0 ? -5 : 3, -17, 2, 4, '#c62828'); // scarf
      px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-10, -17 - armOff, 4, 1, '#6b4a22'); px(6, -17 + armOff, 4, 1, '#6b4a22'); // twigs
      px(-5, -29, 10, 10, '#b8c4d0'); px(-4, -28, 8, 8, h.main);
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = h.trim; ctx.fillRect(ex, sy - 26, 1.5, 1.5); ctx.fillRect(ex + 3, sy - 26, 1.5, 1.5);
      px(f > 0 ? 1 : -5, -24, 4, 1.5, h.alt);                       // carrot
      px(-4, -34, 8, 5, h.trim); px(-6, -29.5, 12, 1.5, h.trim); px(-4, -30.5, 8, 1, '#c62828'); // top hat
    } else if (h.key === 'xs_reindeer') {
      // Reindeer: tan belly, antlers, ears and a glowing red nose
      px(-6, -14, 12, 2, h.main);
      px(-3, -18, 6, 9, h.alt);
      px(-5, -29, 10, 10, '#4e2c12'); px(-4, -28, 8, 8, h.main);
      px(-3, -23, 6, 3, h.alt);                                     // muzzle
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 26, 1, 1.5); ctx.fillRect(ex + 3, sy - 26, 1, 1.5);
      ctx.save(); ctx.shadowColor = '#ff5252'; ctx.shadowBlur = 6;
      px(f > 0 ? 1 : -3, -24, 2, 2, '#e53935'); ctx.restore();     // red nose
      px(-6, -27, 1, 2, h.main); px(5, -27, 1, 2, h.main);           // ears
      px(-4, -33, 1, 4, h.trim); px(-6, -33, 2, 1, h.trim); px(-5, -31, 1, 1, h.trim); // antlers
      px(3, -33, 1, 4, h.trim); px(4, -33, 2, 1, h.trim); px(4, -31, 1, 1, h.trim);
    } else if (h.key === 'xs_nutcracker') {
      // Nutcracker soldier: red jacket with gold trim, blue pants, white beard and a tall black hat
      px(-6, -14, 12, 2, h.main);
      px(-6, -19, 1, 11, h.alt); px(5, -19, 1, 11, h.alt);
      px(-1, -18, 2, 1, h.alt); px(-1, -16, 2, 1, h.alt); px(-1, -14, 2, 1, h.alt); // gold buttons
      px(-6, -10, 12, 1.5, '#ffffff');                              // white belt
      px(-9, -19 - armOff, 3, 2, h.alt); px(6, -19 + armOff, 3, 2, h.alt);    // epaulettes
      px(-5, -29, 10, 10, '#8a6a4a');
      px(-4, -26, 8, 6, '#f1c27d');
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 25, 1, 1); ctx.fillRect(ex + 3, sy - 25, 1, 1);
      px(-3, -23, 6, 1, '#f5f5f5'); px(-4, -21, 8, 2, '#f5f5f5');    // mustache + beard
      px(-2, -22, 4, 1, '#ffffff');                                  // big teeth
      px(-4, -35, 8, 9, h.trim); px(-4, -28, 8, 1, h.alt);           // tall hat + gold band
      px(-1, -37, 2, 2, '#c62828');                                  // red plume
    } else if (h.key === 'sn_boss') {
      // Beach Boss: teal palm-print shirt with pink flowers, open collar + gold chain, slicked-back hair, gold shades
      const skin = '#c98a5c';
      px(-6, -14, 12, 2, h.main);                                    // cover the jersey stripe
      for (const [x, y] of [[-5, -18], [3, -17], [-3, -13], [2, -11], [-5, -10]]) { px(x, y, 2, 2, h.alt); px(x + 0.5, y + 0.5, 1, 1, '#ffe14d'); } // flowers
      for (const [x, y] of [[0, -15], [-6, -16], [4, -13]]) px(x, y, 2, 1, '#2e8b3a');   // palm leaves
      px(-1, -19, 2, 3, skin); px(-2, -17, 4, 1, '#f2c21b');          // open collar + gold chain
      px(-9, -14 - armOff, 3, 3, skin); px(6, -14 + armOff, 3, 3, skin); // short sleeves
      px(-5, -29, 10, 10, '#4a2c16'); px(-4, -27, 8, 7, skin);        // head + face
      px(-4, -29, 8, 3, h.trim); px(f > 0 ? -5 : 3, -28, 2, 4, h.trim); // slicked-back hair
      px(f > 0 ? -3 : -3, -25, 6, 2, '#151515'); px(-3, -26, 6, 1, '#f2c21b'); // gold aviator shades
      px(-3, -21, 6, 1, '#a46a42');                                   // stubble
    } else if (h.hacker) {
      // Hacker: black hoodie with green 1s and 0s raining down it, and a glowing green visor
      const time = this.time || 0;
      px(-6, -19, 12, 11, h.main); px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      ctx.save();
      ctx.shadowColor = h.alt; ctx.shadowBlur = 3;
      const cols = [[-5, 0.0], [-2, 0.37], [1, 0.71], [4, 0.19], [-8, 0.55], [7, 0.83]];
      for (const [x, off] of cols) {
        const arm = x === -8 ? -armOff : x === 7 ? armOff : 0;
        const y0 = x < -6 || x > 5 ? -18 + arm : -19, len = x < -6 || x > 5 ? 7 : 11;
        const head = Math.floor(((time * 1.3 + off + sx * 0.003) % 1) * (len + 4));
        for (let r = 0; r < len; r += 3) {
          const bit = (Math.floor(time * 4 + off * 10) + r + x) & 1;            // flips between 1 and 0
          const lit = r <= head && head - r < 7;
          ctx.globalAlpha = lit ? (head - r < 2 ? 1 : 0.75) : 0.25;
          ctx.fillStyle = head - r < 2 && lit ? '#c8ffd4' : h.alt;
          if (bit) ctx.fillRect(sx + x, sy + y0 + r, 1, 2);                      // a 1
          else { ctx.fillRect(sx + x, sy + y0 + r, 2, 2); ctx.fillStyle = h.main; ctx.fillRect(sx + x, sy + y0 + r, 1, 1); } // a 0
        }
      }
      ctx.restore();
      // hood + glowing visor
      px(-5, -29, 10, 10, '#050805'); px(-4, -28, 8, 8, h.main);
      ctx.save(); ctx.shadowColor = h.alt; ctx.shadowBlur = 5;
      px(f > 0 ? -2 : -4, -26, 6, 2, h.alt);
      ctx.restore();
      px(-4, -29, 8, 1, h.trim);
    } else if (h.key === 'bg_legend') {
      // Badge skin: black and gold with a big gold star and gold shoulder stripes
      px(-6, -14, 12, 2, h.main);                                   // cover the jersey stripe
      px(-1, -18, 2, 7, h.alt); px(-3, -16, 6, 2, h.alt); px(-2, -13, 1, 2, h.alt); px(1, -13, 1, 2, h.alt);
      px(-9, -18 - armOff, 3, 2, h.alt); px(6, -18 + armOff, 3, 2, h.alt);
      px(-4, -28, 8, 1, '#fff3b0');                                  // shine on the gold helmet
    } else if (h.trooper) {
      // Airborne paratrooper (original design): flight suit, chest harness, chute pack,
      // leather flight helmet with ear flaps and goggles pushed up on the forehead
      const bx = f > 0 ? -10 : 6;                                     // the back side
      px(bx, -20, 4, 9, h.pack); px(bx, -20, 4, 1, h.trim); px(bx + 1, -16, 2, 1, h.trim); // chute pack
      px(-6, -14, 12, 2, h.main);                                     // cover the jersey stripe
      px(-6, -19, 12, 1, h.alt);                                      // collar
      px(-4, -19, 1, 8, h.trim); px(3, -19, 1, 8, h.trim);             // shoulder straps
      px(-4, -15, 8, 1, h.trim); px(-1, -16, 2, 2, h.buckle);          // chest strap + buckle
      px(-6, -11, 12, 1, h.trim);                                     // belt
      px(-9, -12 - armOff, 3, 1, h.trim); px(6, -12 + armOff, 3, 1, h.trim); // gloves
      px(-3, -26, 6, 6, '#c68e64');                                   // face
      px(f > 0 ? -1 : -2, -24, 1, 1, '#111111'); px(f > 0 ? 2 : 1, -24, 1, 1, '#111111'); // eyes
      px(-3, -21, 6, 1, '#a8704c');                                   // chin shadow
      px(-5, -29, 10, 4, h.helmet);                                   // flight helmet
      px(-5, -25, 2, 5, h.helmet); px(3, -25, 2, 5, h.helmet);         // ear flaps
      px(-3, -20, 6, 1, h.trim);                                      // chin strap
      px(-4, -28, 3, 2, h.gog); px(1, -28, 3, 2, h.gog); px(-1, -28, 2, 1, h.trim); // goggles
      px(-3, -28, 1, 1, '#ffffff'); px(2, -28, 1, 1, '#ffffff');       // lens shine
      px(-5, -29, 10, 1, h.alt);                                      // helmet seam
    } else if (h.raider) {
      // Rouge Raider (original design): sleeveless tank top with a shoulder harness, cargo pants
      // with knee straps, fingerless gloves, tall laced boots, and a scout cap with goggles on top
      const skin = '#c68e64', skinD = '#a8704c';
      px(-6, -19, 12, 8, h.top);                                      // tank top
      if (h.checker) {                                                // black-and-white check side panels
        for (const vx of [-6, 4]) for (let yy = -19; yy < -11; yy++) for (let xx = vx; xx < vx + 2; xx++) px(xx, yy, 1, 1, (xx + yy) & 1 ? h.alt : '#111111');
      }
      px(-9, -19 - armOff, 3, 2, h.top); px(6, -19 + armOff, 3, 2, h.top); // shoulders
      px(-9, -17 - armOff, 3, 4, skin); px(6, -17 + armOff, 3, 4, skin);   // bare arms
      px(-9, -15 - armOff, 3, 1, skinD); px(6, -15 + armOff, 3, 1, skinD); // arm band
      px(-9, -13 - armOff, 3, 2, h.glove); px(6, -13 + armOff, 3, 2, h.glove); // fingerless gloves
      px(-9, -11 - armOff, 3, 1, skin); px(6, -11 + armOff, 3, 1, skin);       // fingers
      px(-4, -19, 1, 7, h.strap); px(3, -19, 1, 7, h.strap);           // harness straps
      px(-4, -16, 8, 1, h.strap); px(-1, -17, 2, 3, h.strap);          // chest strap + center plate
      px(-1, -16, 2, 1, h.buckle);                                    // rivets
      px(-6, -11, 12, 1, h.belt);                                     // belt
      px(-1, -11, 2, 1, h.buckle);                                    // buckle
      px(-6, -10, 12, 5, h.pants);                                    // cargo pants (top)
      px(-5, -9, 1, 1, h.camo); px(2, -8, 2, 1, h.camo); px(-3, -7, 1, 1, h.camo); // worn spots
      px(f > 0 ? 3 : -5, -9, 2, 2, h.camo);                           // cargo pocket
      px(-5, -7, 4, 1, h.knee); px(1, -7, 4, 1, h.knee);               // knee straps
      px(-5, -5, 4, 5, h.boot); px(1, -5, 4, 5, h.boot);               // tall boots
      px(-4, -4, 1, 1, h.strap); px(-2, -3, 1, 1, h.strap); px(2, -4, 1, 1, h.strap); px(4, -3, 1, 1, h.strap); // laces
      px(-5, -1, 4, 1, '#111111'); px(1, -1, 4, 1, '#111111');         // soles
      px(-5, -27, 10, 8, h.hair); px(-4, -26, 8, 6, skin);             // hair + face
      px(f > 0 ? -6 : 4, -24, 2, 6, h.hair);                          // braid down the back
      px(f > 0 ? -6 : 4, -18, 2, 1, h.strap);                         // braid tie
      px(f > 0 ? -1 : -2, -24, 1, 1, h.eye); px(f > 0 ? 2 : 1, -24, 1, 1, h.eye); // eyes
      px(-1, -21, 2, 1, '#8a4a3a');                                   // mouth
      px(-5, -30, 10, 4, h.cap); px(-6, -27, 12, 1, h.capTrim);        // scout cap + brim
      if (h.checker) for (let xx = -5; xx < 5; xx++) px(xx, -28, 1, 1, xx & 1 ? h.alt : '#111111'); // check band
      px(-4, -31, 3, 2, h.gogRim); px(1, -31, 3, 2, h.gogRim); px(-1, -31, 2, 1, h.gogRim); // goggles on the cap
      px(-3, -31, 2, 1, h.gog); px(2, -31, 2, 1, h.gog);               // lenses
      px(-3, -31, 1, 1, '#ffffff');                                   // lens shine
    } else if (h.key === 'qs_allstar') {
      // Quest skin: white with a red sash and a blue star on the chest
      px(-6, -14, 12, 2, h.alt);                                     // red sash
      px(-1, -20, 2, 1, h.trim); px(-3, -19, 6, 1, h.trim);            // blue star: point + arms
      px(-2, -18, 4, 1, h.trim); px(-2, -17, 1, 1, h.trim); px(1, -17, 1, 1, h.trim); // body + legs
      px(-9, -18 - armOff, 3, 2, h.alt); px(6, -18 + armOff, 3, 2, h.alt);
      px(-4, -28, 8, 1, '#ffffff');                                   // white helmet stripe
    } else if (h.key === 'qs_mvp') {
      // Quest skin: purple and gold, "MVP" crown on the chest
      px(-6, -14, 12, 2, h.main);
      px(-3, -18, 1, 3, h.alt); px(-1, -19, 2, 4, h.alt); px(2, -18, 1, 3, h.alt); px(-3, -16, 6, 1, h.alt);
      px(-9, -18 - armOff, 3, 7, h.alt); px(6, -18 + armOff, 3, 7, h.alt);   // gold sleeves
      px(-4, -28, 8, 1, '#fff3b0');                                   // shine on the gold helmet
    } else if (h.key === 'qs_endzone') {
      // Quest skin: end-zone green with white yard-line stripes
      for (let y = -19; y < -11; y += 3) px(-6, y, 12, 1, h.alt);
      px(-1, -29, 2, 10, h.alt);                                      // white helmet stripe
    } else if (h.key === 'qs_marathon') {
      // Quest skin: steel gray with an orange race number
      px(-6, -14, 12, 2, h.main);
      px(-3, -19, 6, 5, '#ffffff'); px(-2, -18, 1, 3, h.alt); px(0, -18, 2, 1, h.alt); px(1, -17, 1, 2, h.alt);
      px(-9, -18 - armOff, 3, 2, h.alt); px(6, -18 + armOff, 3, 2, h.alt);
      px(-4, -28, 8, 1, h.alt);                                       // orange helmet stripe
    } else if (h.key === 'sn_queen') {
      // Sunset Queen: orange-to-pink sunset crop top, high-waist purple pants, long wavy hair, hoops, heart shades
      const skin = '#a8694a';
      px(-6, -19, 12, 4, h.main); px(-6, -15, 12, 3, h.alt);          // sunset top fading orange to pink
      px(-6, -16, 12, 1, '#ffb347');                                  // the sun line
      px(-6, -12, 12, 2, skin);                                       // crop top: a little midriff
      px(-6, -10, 12, 2, h.pants); px(-1, -10, 2, 1, '#f2c21b');       // high-waist pants + gold button
      px(-9, -18 - armOff, 3, 7, skin); px(6, -18 + armOff, 3, 7, skin); // bare arms
      px(-9, -12 - armOff, 3, 1, '#f2c21b');                           // gold bracelet
      px(f > 0 ? -7 : 3, -28, 4, 12, h.trim);                         // long hair down her back
      px(f > 0 ? -7 : 5, -17, 2, 2, h.trim);                          // wavy ends
      px(-5, -29, 10, 10, h.trim); px(-4, -26, 8, 6, skin);           // hair + face
      px(-4, -29, 8, 3, h.trim); px(f > 0 ? 3 : -5, -28, 2, 3, h.trim); // bangs swept to the side
      px(f > 0 ? -3 : -3, -25, 6, 2, '#ff4f9a'); px(-3, -25, 6, 0.6, '#ffffff'); // pink heart-ish shades
      px(f > 0 ? -5 : 4, -23, 1, 2, '#f2c21b');                         // hoop earring
      px(-1, -21, 2, 1, '#d9366f');                                   // lipstick
    } else if (h.key === 'santa') {
      // Red suit with white fur, a black belt, a white beard and a floppy hat with a pompom
      px(-6, -14, 12, 2, h.trim); px(-1, -14, 2, 2, '#e0b030');     // belt + gold buckle
      px(-1, -19, 2, 5, h.alt); px(-1, -12, 2, 4, h.alt);           // fur down the front
      px(-6, -9, 12, 1, h.alt);                                     // fur hem
      px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-9, -12 - armOff, 3, 1, h.alt); px(6, -12 + armOff, 3, 1, h.alt);   // fur cuffs
      px(-5, -29, 10, 10, '#8e1428');                               // hat / head outline
      px(-4, -26, 8, 6, '#f1c27d');                                 // face
      px(-5, -23, 10, 4, h.alt); px(-4, -20, 8, 2, h.alt);          // beard
      px(-3, -23, 6, 1, '#e3e3e3');                                 // mustache
      const ex = f > 0 ? sx - 1 : sx - 3;
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 25, 1, 1); ctx.fillRect(ex + 3, sy - 25, 1, 1);
      px(-4, -30, 8, 3, h.main);                                    // hat
      px(-5, -28, 10, 2, h.alt);                                    // fur brim
      px(f > 0 ? -7 : 4, -31, 3, 2, h.main);                        // floppy tip (behind him)
      px(f > 0 ? -9 : 7, -31, 2, 2, h.alt);                         // pompom
    } else if (h.key === 'hero_merc') {
      // Red suit with black sides, two sword handles over the shoulders and a black-eyed mask
      px(-7, -24, 1, 5, '#2c2c2c'); px(6, -24, 1, 5, '#2c2c2c');    // sword handles
      px(-8, -20, 3, 1, '#c8a040'); px(5, -20, 3, 1, '#c8a040');    // hand guards
      px(-6, -14, 12, 2, h.main);
      px(-6, -19, 2, 11, h.alt); px(4, -19, 2, 11, h.alt);          // black side panels
      px(-6, -10, 12, 2, '#3a2a1a');                                // belt
      px(-2, -11, 4, 3, h.alt); px(-1, -10, 2, 1, h.main);          // round buckle
      px(-9, -18 - armOff, 3, 7, h.main); px(6, -18 + armOff, 3, 7, h.main);
      px(-9, -13 - armOff, 3, 2, h.alt); px(6, -13 + armOff, 3, 2, h.alt);   // black gloves
      // mask: all red with big black eye patches and small white eyes
      px(-5, -29, 10, 10, '#5a0910'); px(-4, -28, 8, 8, h.main);
      const ex = f > 0 ? sx - 2 : sx - 4;
      ctx.fillStyle = h.alt; ctx.fillRect(ex - 1, sy - 27, 3, 4); ctx.fillRect(ex + 3, sy - 27, 3, 4);
      ctx.fillStyle = h.eye; ctx.fillRect(ex, sy - 26, 1, 2); ctx.fillRect(ex + 4, sy - 26, 1, 2);
      px(0, -28, 1, 2, '#7a0c15');                                  // seam
    }
  }

  // Grinch skin: shaggy fur on the body and a grumpy green face instead of a helmet
  grinchDetails(sx, sy, facing) {
    const ctx = this.x;
    ctx.fillStyle = '#3c7d1d';
    for (const [x, y] of [[-5, -18], [-1, -17], [3, -18], [-4, -12], [2, -11], [-2, -9], [4, -9]]) ctx.fillRect(sx + x, sy + y, 1, 2);
    ctx.fillStyle = '#2f6b17';
    ctx.fillRect(sx - 5, sy - 29, 10, 10);          // head outline
    ctx.fillStyle = GRINCH_HEX;
    ctx.fillRect(sx - 4, sy - 28, 8, 8);            // head
    ctx.fillRect(sx - 6, sy - 31, 2, 3); ctx.fillRect(sx + 4, sy - 31, 2, 3); // fur tufts
    const f = facing > 0 ? 1 : -1, ex = f > 0 ? sx : sx - 4;
    ctx.fillStyle = '#ffe14d'; ctx.fillRect(ex, sy - 26, 2, 2); ctx.fillRect(ex + 3, sy - 26, 2, 2);   // yellow eyes
    ctx.fillStyle = '#c62828'; ctx.fillRect(ex + (f > 0 ? 1 : 0), sy - 26, 1, 1); ctx.fillRect(ex + (f > 0 ? 4 : 3), sy - 26, 1, 1); // red pupils
    ctx.fillStyle = '#1b3d0c'; ctx.fillRect(ex - 1, sy - 27, 3, 1); ctx.fillRect(ex + 3, sy - 27, 3, 1); // angry brows
    ctx.fillStyle = '#1b3d0c'; ctx.fillRect(sx - 3, sy - 22, 6, 1); ctx.fillRect(f > 0 ? sx + 3 : sx - 4, sy - 23, 1, 1); // sly grin
  }

  drawBall(showTarget = true) {
    const b = this.dball;
    if (!b || b.st === 'none') return;
    const ctx = this.x;
    if (b.st === 'held') {
      const p = this.playerScreen(b.c);
      if (!p) return;
      const d = this.disp[b.c];
      const running = !!d && Math.hypot(d[2], d[3]) > 0.5;
      this.ballArt(p.sx + 6, p.sy - 14, 0, false, running);
      return;
    }
    const g = this.toScreen(b.x, b.y);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(g.sx, g.sy, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // landing circle: where the thrown ball comes down (both teams see it); none for a fumble
    if (showTarget && b.st === 'air' && (b.tx || b.ty)) {
      const tg = this.toScreen(b.tx, b.ty);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 10);
      ctx.save();
      ctx.fillStyle = `rgba(255,214,0,${0.16 + 0.12 * pulse})`;
      ctx.beginPath(); ctx.ellipse(tg.sx, tg.sy, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#000';
      ctx.beginPath(); ctx.ellipse(tg.sx, tg.sy, 15 + pulse * 2, 7 + pulse, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffd600';
      ctx.beginPath(); ctx.ellipse(tg.sx, tg.sy, 15 + pulse * 2, 7 + pulse, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(tg.sx, tg.sy, 7, 3.3, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffd600'; ctx.fillRect(tg.sx - 1, tg.sy - 1, 2, 2);
      ctx.restore();
    }
    // A pass spirals; a fumble tumbles only while it is still moving
    const last = this.lastBallPos || [b.x, b.y, b.h];
    const moving = b.st === 'air' || Math.hypot(b.x - last[0], b.y - last[1], (b.h || 0) - last[2]) > 0.01;
    this.lastBallPos = [b.x, b.y, b.h || 0];
    if (moving) this.ballSpin = (this.ballSpin || 0) + 0.2;
    this.ballArt(g.sx, g.sy - (b.h || 0) * 10, b.st === 'air' ? this.time * 12 : this.ballSpin, moving, moving);
  }

  // The ball, wearing the ball skin of the team that has it
  ballArt(sx, sy, spin, flying, moving) {
    const skin = this.ballSkin;
    if (skin && skin.k === 'neon' && NEON[skin.c]) return this.football(sx, sy, spin, NEON[skin.c].hex, NEON[skin.c].glow);
    if (skin && HERO_BALLS[skin.k]) return this.heroBall(skin.k, sx, sy, spin, flying);
    if (skin && skin.k === 'xmas') return this.xmasBall(sx, sy, spin);
    if (skin && XMAS_BALLS[skin.k]) return this.crateBall(skin.k, sx, sy, spin, flying);
    if (skin && STYLE_BALLS[skin.k]) return this.styleBall(skin.k, sx, sy, spin);
    if (skin && FOOD_BALLS[skin.k]) return this.foodBall(skin.k, sx, sy, spin);
    if (skin && ROBO_BALLS[skin.k]) return this.roboBall(skin.k, sx, sy, spin);
    if (skin && MYTH_BALLS[skin.k]) return this.mythBall(skin.k, sx, sy, spin, flying);
    if (skin && NY_BALLS[skin.k]) {
      const ctx = this.x;
      ctx.save(); ctx.translate(sx, sy); drawNyBall(ctx, skin.k, spin, this.time || 0, flying); ctx.restore();
      return;
    }
    if (skin && skin.k === 'pickaxe') {
      const ctx = this.x;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(flying ? (this.time || 0) * 14 : -0.7);
      drawPickaxeAt(ctx, skin.l);
      ctx.restore();
      return;
    }
    if (skin && (skin.k === 'gem' || skin.k === 'dyn' || skin.k === 'magma' || skin.k === 'boat')) {
      const ctx = this.x;
      ctx.save(); ctx.translate(sx, sy); drawBmBall(ctx, skin.k, spin, this.time || 0); ctx.restore();
      return;
    }
    if (skin && skin.k === 'sword') {
      const ctx = this.x;
      if (skin.l === 6) this.netheriteSparks(sx, sy, moving);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(flying ? (this.time || 0) * 14 : -0.7); // spins through the air, held pointing up
      drawSwordAt(ctx, skin.l);
      ctx.restore();
      return;
    }
    this.football(sx, sy, spin);
  }

  // Super hero footballs. Weapons (claws, hammer, katanas) point along +x like the sword ball:
  // they spin through the air and are held pointing up.
  heroBall(k, sx, sy, spin, flying) {
    const ctx = this.x, time = this.time || 0;
    const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const ball = (main) => { ctx.fillStyle = main; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill(); };
    ctx.save();
    ctx.translate(sx, sy);
    if (k === 'mystic' || k === 'panther' || k === 'hex' || k === 'blaze' || k === 'surfer' || k === 'tree') {
      ctx.rotate(Math.sin(spin) * 0.3);
      if (k === 'mystic') {                                         // blue ball with a spinning orange sigil ring
        ball('#24418f'); ctx.save(); ctx.clip(); r(-6, -0.5, 12, 1, '#e0b030'); ctx.restore();
        ctx.save(); ctx.rotate(time * 3); ctx.shadowColor = '#ff9a1f'; ctx.shadowBlur = 6; ctx.strokeStyle = '#ff9a1f'; ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.strokeRect(-3, -3, 6, 6); ctx.restore();
      } else if (k === 'panther') {                                 // black ball with glowing purple claw marks
        ball('#17171c'); ctx.save(); ctx.clip();
        ctx.shadowColor = '#b07dff'; ctx.shadowBlur = 4 + 2 * Math.sin(time * 5);
        for (const x of [-2.5, 0, 2.5]) { ctx.save(); ctx.translate(x, 0); ctx.rotate(0.5); r(-0.4, -3, 0.8, 6, '#b07dff'); ctx.restore(); }
        ctx.restore();
      } else if (k === 'hex') {                                     // crimson orb with swirling red magic
        ball('#b0122b'); ctx.save(); ctx.shadowColor = '#ff2a55'; ctx.shadowBlur = 6;
        for (let i = 0; i < 6; i++) { const a = time * 5 + i; r(Math.cos(a) * 7.5 - 0.6, Math.sin(a) * 4.5 - 0.6, 1.2, 1.2, i % 2 ? '#ff4d6d' : '#ff2a55'); }
        ctx.restore();
      } else if (k === 'blaze') {                                   // a dark ball wrapped in flames and a chain
        for (let i = 0; i < 6; i++) { const ph = (time * 3 + i / 6) % 1; ctx.globalAlpha = 1 - ph; r(-5 + i * 2, -4 - ph * 4, 1.5, 2, ph < 0.4 ? '#ffd23f' : '#ff7a1a'); }
        ctx.globalAlpha = 1; ball('#2a2020'); ctx.save(); ctx.clip(); for (let x = -5; x < 6; x += 2) r(x, -0.5, 1.2, 1, '#8a8f99'); ctx.restore();
      } else if (k === 'surfer') {                                  // a chrome surfboard-shaped ball with a cosmic glow
        ctx.shadowColor = '#9fe8ff'; ctx.shadowBlur = 6; ctx.fillStyle = '#c9d1dc';
        ctx.beginPath(); ctx.ellipse(0, 0, 8, 2.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        r(-6, -1, 12, 0.8, '#eef3f8'); r(-1, -2, 2, 4, '#8a96a6');
        if (Math.sin(time * 4) > 0.3) r(4, -2, 1, 1, '#ffffff');
      } else {                                                      // wooden ball with sprouting leaves
        ball('#6b4a2c'); ctx.save(); ctx.clip(); for (const x of [-4, -1, 2, 4.5]) r(x, -4, 0.6, 8, '#4a3018'); ctx.restore();
        const sw = Math.sin(time * 3) * 0.6;
        r(-1 + sw, -6, 2, 2, '#4caf50'); r(1 + sw, -7, 2, 1.5, '#3a8a3e'); r(-0.3, -4.5, 0.6, 1.5, '#4a3018');
      }
    } else if (k === 'web' || k === 'iron') {
      ctx.rotate(Math.sin(spin) * 0.3);
      if (k === 'web') {
        ball('#d0202e');
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = '#111'; ctx.lineWidth = 0.6;
        for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI / 2]) {
          ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 7, -Math.sin(a) * 4); ctx.lineTo(Math.cos(a) * 7, Math.sin(a) * 4); ctx.stroke();
        }
        for (const s of [0.4, 0.75]) { ctx.beginPath(); ctx.ellipse(0, 0, 6 * s, 3.5 * s, 0, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
      } else {
        ball('#a51c1c');
        ctx.save();
        ctx.clip();
        r(-6, -4, 2.2, 8, '#e0b030'); r(3.8, -4, 2.2, 8, '#e0b030');   // gold tips
        ctx.restore();
        ctx.shadowColor = '#8ff6ff'; ctx.shadowBlur = 8 + 3 * Math.sin(time * 8);
        ctx.fillStyle = '#dfffff';
        ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();   // glowing reactor
      }
    } else {
      ctx.rotate(flying ? time * 14 : -0.7);
      if (k === 'claw') {
        r(-9, -3, 6, 6, '#f2c21b');            // gloved fist
        r(-9, -3, 1, 6, '#1d3e9e'); r(-5, -3, 1, 6, '#c99a10');
        for (const y of [-2.2, -0.4, 1.4]) {   // three metal claws
          r(-3, y, 12, 0.9, '#d8dde3');
          r(-3, y + 0.9, 12, 0.3, '#8f979f');
          r(9, y + 0.2, 1.5, 0.5, '#ffffff');
        }
      } else if (k === 'thunder') {
        r(-10, -1, 12, 2, '#6b3e1f');           // leather-wrapped handle
        for (let x = -9; x < 2; x += 2.5) r(x, -1, 0.8, 2, '#4a2a12');
        r(-11.5, -0.5, 1.5, 1, '#3a2a1a');      // wrist strap
        r(2, -5, 7, 10, '#5d6670');             // hammer head
        r(2.5, -4.5, 6, 9, '#9aa3ad');
        r(2.5, -4.5, 6, 1.5, '#c8d0d8');
        r(4.5, -1.5, 2, 3, '#6d7680');          // rune
        if (flying) { ctx.shadowColor = '#9fe8ff'; ctx.shadowBlur = 6; r(9, -5, 0.6, 10, '#bff4ff'); }
      } else if (k === 'brute') {
        r(-4, -5, 10, 10, '#4f9a3a');             // a huge green fist
        r(-4, -5, 10, 2, '#6fbf52');
        for (const y of [-3, -0.5, 2]) r(5, y, 2, 2, '#4f9a3a');
        r(-4, -1, 10, 0.6, '#2f5e22'); r(-4, 2, 10, 0.6, '#2f5e22');
        r(-9, -2.5, 5, 5, '#5e2f86');             // torn purple sleeve
        r(-9, 2, 1, 1.5, '#5e2f86'); r(-6, 2, 1, 1, '#5e2f86');
        if (flying) { ctx.globalAlpha = 0.5; r(-14, -4, 4, 1, '#ffffff'); r(-15, 0, 5, 1, '#ffffff'); r(-13, 3, 3, 1, '#ffffff'); ctx.globalAlpha = 1; }
      } else if (k === 'shield') {
        ctx.rotate(-(flying ? time * 14 : -0.7));  // the shield is round: spin it flat instead
        ctx.rotate(flying ? time * 18 : 0);
        for (const [rr, c] of [[6.5, '#d22630'], [5, '#f2f2f2'], [3.6, '#d22630'], [2.4, '#1f3a8b']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#f2f2f2';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 0.9 : 2.1; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-4, -5, 3, 1);
      } else if (k === 'justice') {
        r(-9, -1, 18, 2, '#c0303a');            // a red baton, spinning end over end
        r(-9, -1, 18, 0.6, '#e8606a'); r(-2, -1.2, 4, 2.4, '#4e0a10');   // grip in the middle
        r(-9.5, -1.2, 1, 2.4, '#4e0a10'); r(8.5, -1.2, 1, 2.4, '#4e0a10');
        if (flying) { ctx.globalAlpha = 0.35; r(-9, -3, 18, 1, '#ffffff'); ctx.globalAlpha = 1; }
      } else if (k === 'merc') {
        for (const a of [0.32, -0.32]) {        // two crossed katanas
          ctx.save();
          ctx.rotate(a);
          r(-9, -0.8, 5, 1.6, '#1a1a1a');       // handle with red wrap
          r(-8, -0.8, 0.8, 1.6, '#b3121f'); r(-6, -0.8, 0.8, 1.6, '#b3121f');
          r(-4, -2, 1, 4, '#222');              // guard
          r(-3, -0.7, 12, 1.4, '#e6ebef');      // blade
          r(-3, -0.7, 12, 0.4, '#ffffff');
          r(9, -0.3, 1.5, 0.8, '#e6ebef');      // tip
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  // Christmas ball: a candy-cane striped football with a gold ornament cap and a twinkle
  xmasBall(sx, sy, spin) {
    const ctx = this.x, time = this.time || 0;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(spin) * 0.3);
    ctx.fillStyle = '#f8f8f8';
    ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#d0202e';
    for (let x = -10; x <= 8; x += 3.4) {
      ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x + 1.6, 4); ctx.lineTo(x + 4.6, -4); ctx.lineTo(x + 3, -4); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#b08a10'; ctx.fillRect(-7.5, -1.6, 2, 3.2);     // ornament cap
    ctx.fillStyle = '#f2cc2f'; ctx.fillRect(-7, -1.2, 1, 2.4);
    ctx.strokeStyle = '#f2cc2f'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.arc(-8.6, 0, 1.1, 0, Math.PI * 2); ctx.stroke(); // hanging loop
    const tw = 0.5 + 0.5 * Math.sin(time * 7);
    ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * tw})`;          // twinkle
    ctx.fillRect(2.5, -3.5 - tw, 0.8, 1.6 + tw * 2); ctx.fillRect(2 - tw, -2.9, 1.6 + tw * 2, 0.8);
    ctx.restore();
  }

  // Style collection balls: a football with the set's pattern
  styleBall(k, sx, sy, spin) {
    const ctx = this.x, time = this.time || 0;
    const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(spin) * 0.3);
    const base = { lava: '#2a1812', ice: '#a9dcf2', galaxy: '#24124a', camo: '#5b6b3a', chrome: '#d4af38', zebra: '#f4f4f2' }[k];
    if (k === 'lava') { ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 4 + 2 * Math.sin(time * 5); }
    if (k === 'ice') { ctx.shadowColor = '#bfe6ff'; ctx.shadowBlur = 5; }
    ctx.fillStyle = base; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.save(); ctx.clip();
    if (k === 'lava') {
      const g = Math.sin(time * 5) > 0 ? '#ffd23f' : '#ff7a1a';
      ctx.strokeStyle = g; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(-5, -1); ctx.lineTo(-2, 1); ctx.lineTo(0, -1.5); ctx.lineTo(3, 1); ctx.lineTo(5, -0.5); ctx.stroke();
      r(-3, -2.5, 1, 1, g); r(2, 2, 1, 1, g);
    } else if (k === 'ice') {
      r(-4, -2.5, 3, 1, '#ffffff'); r(-1, 1, 4, 0.8, '#e8f8ff'); r(3, -1.5, 1, 1, '#ffffff');
    } else if (k === 'galaxy') {
      ctx.fillStyle = 'rgba(142,68,255,0.6)'; ctx.beginPath(); ctx.ellipse(-1, 0.5, 3, 1.6, 0.4, 0, Math.PI * 2); ctx.fill();
      [[-4, -1], [-1, -2], [2, 1], [4, -1], [0, 2]].forEach(([x, y], i) => r(x, y, 0.9, 0.9, Math.sin(time * 6 + i * 2) > 0 ? '#ffffff' : '#ff6ad5'));
    } else if (k === 'camo') {
      r(-5, -2, 3, 2, '#3a4524'); r(-1, 0, 3, 2, '#8a7a4a'); r(2, -3, 3, 2, '#3a4524'); r(-3, 1, 2, 2, '#2c3320'); r(3, 1, 2, 1.5, '#2c3320');
    } else if (k === 'chrome') {
      r(-5, -2.5, 10, 1, '#fff3b0');
      const x0 = ((time * 7) % 16) - 8;
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.moveTo(x0, -4); ctx.lineTo(x0 + 2, -4); ctx.lineTo(x0, 4); ctx.lineTo(x0 - 2, 4); ctx.closePath(); ctx.fill();
    } else if (k === 'zebra') {
      ctx.fillStyle = '#111';
      for (const x of [-5, -2, 1, 4]) { ctx.beginPath(); ctx.moveTo(x, -4); ctx.lineTo(x + 1.4, -4); ctx.lineTo(x + 0.6, 4); ctx.lineTo(x - 0.8, 4); ctx.closePath(); ctx.fill(); }
    }
    ctx.restore();
    // laces
    r(-2, -0.5, 4, 1, k === 'zebra' || k === 'ice' || k === 'chrome' ? '#5a4a3a' : '#ffffff');
    for (const x of [-1.5, -0.25, 1]) r(x, -1.2, 0.5, 2.4, k === 'zebra' || k === 'ice' || k === 'chrome' ? '#5a4a3a' : '#ffffff');
    ctx.restore();
  }

  // Food Fight balls: a football made of food
  foodBall(k, sx, sy, spin) {
    const ctx = this.x;
    const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(spin) * 0.3);
    const base = { taco: '#f2b632', donut: '#d9a066', pizza: '#ffd56a', burger: '#c98a3c', hotdog: '#e0a25a', icecream: '#f7c9d9' }[k];
    ctx.fillStyle = base; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.clip();
    let lace = '#ffffff';
    if (k === 'taco') { r(-6, -4, 12, 1.6, '#4caf3a'); r(-3, -2.4, 1.5, 1, '#e53935'); r(2, -2.4, 1.5, 1, '#e53935'); r(-6, 2.5, 12, 1, '#c98a1e'); lace = '#8a5a14'; }
    else if (k === 'donut') {
      r(-6, -4, 12, 4, '#ff7eb6'); r(-4, 0, 2, 1, '#ff7eb6'); r(2, 0, 2, 1.4, '#ff7eb6');
      [[-4, -2.5, '#5ad1ff'], [3, -2, '#ffe14d'], [0, -3, '#7be36a'], [-1, -1, '#ffffff']].forEach(([x, y, c]) => r(x, y, 1, 0.8, c));
    } else if (k === 'pizza') { r(-6, -4, 12, 1.4, '#c98a3c'); [[-4, -1.5], [1.5, 0.5], [3, -2]].forEach(([x, y]) => r(x, y, 1.6, 1.6, '#c0392b')); lace = '#8a5a14'; }
    else if (k === 'burger') { r(-6, -1, 12, 1, '#4caf50'); r(-6, 0, 12, 1.6, '#5a3218'); r(-6, -1.6, 12, 0.6, '#ffcf3a'); [[-3, -3], [1, -2.6], [3, -3.2]].forEach(([x, y]) => r(x, y, 0.8, 0.6, '#fff1c2')); }
    else if (k === 'hotdog') { r(-6, -1.4, 12, 2.8, '#c4472d'); for (let x = -5; x < 5; x += 2) r(x, (x / 2) % 2 ? -0.6 : 0, 1.6, 0.6, '#ffd400'); }
    else if (k === 'icecream') { r(-6, 1, 12, 3, '#d9a15a'); r(-6, 0.4, 12, 0.8, '#f7c9d9'); [[-4, -2.5, '#5ad1ff'], [2, -2.8, '#ffe14d'], [-1, -1.5, '#7be36a']].forEach(([x, y, c]) => r(x, y, 1, 0.8, c)); r(4, -3.5, 1.5, 1.5, '#e0203a'); lace = '#c2185b'; }
    ctx.restore();
    if (k !== 'burger' && k !== 'hotdog') {
      r(-2, -0.5, 4, 1, lace);
      for (const x of [-1.5, -0.25, 1]) r(x, -1.2, 0.5, 2.4, lace);
    }
    ctx.restore();
  }

  // ROBO BEASTS balls: a metal football with rivets, a glowing seam and the beast's feature
  // MYTHIC BEASTS balls: a creature-themed football with a feature on top and a little animated touch
  mythBall(k, sx, sy, spin, flying) {
    const ctx = this.x, time = this.time || 0;
    const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const C = { dragon: ['#b3261e', '#e8b04a', '#5a120e'], phoenix: ['#e8661a', '#ffd23f', '#9a2a0a'], griffin: ['#b8935a', '#f2efe6', '#6b4f2a'],
      kraken: ['#2e6b7a', '#7fd6c6', '#163a44'], minotaur: ['#6b3e22', '#efe4c8', '#3e2210'], yeti: ['#eef3f7', '#5fd0ff', '#b8c8d6'] }[k];
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(spin) * 0.3);
    if (k === 'phoenix' && flying) for (let i = 1; i < 5; i++) { ctx.globalAlpha = 0.6 - i * 0.12; r(-6 - i * 2.5, -1.5 + Math.sin(time * 20 + i) * 0.8, 2.5, 3, i % 2 ? C[1] : '#ff3b1a'); }
    ctx.globalAlpha = 1;
    if (k === 'griffin') { ctx.fillStyle = C[1]; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 3, -2); ctx.lineTo(s * 9, -5 + Math.sin(time * 10) * 1.5); ctx.lineTo(s * 4, 1); ctx.closePath(); ctx.fill(); } }
    if (k === 'minotaur' || k === 'dragon') { const hc = C[1]; r(-6, -4, 2, 1.2, hc); r(-7, -5.5, 1.2, 2, hc); r(4, -4, 2, 1.2, hc); r(5.8, -5.5, 1.2, 2, hc); }
    if (k === 'kraken') { const w = Math.sin(time * 6); for (const x of [-4, -1.5, 1, 3.5]) r(x + w * 0.4, 2.5, 1.2, 3, C[0]); }
    if (k === 'yeti') for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; r(Math.cos(a) * 6.3 - 0.5, Math.sin(a) * 3.8 - 0.5, 1, 1, C[2]); }   // fur fuzz
    ctx.fillStyle = C[0]; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.clip();
    r(-6, -4, 12, 1.2, 'rgba(255,255,255,0.3)');
    if (k === 'dragon' || k === 'kraken') for (let x = -5; x < 6; x += 2) { r(x, -1.5, 1, 1, C[2]); r(x + 1, 0.5, 1, 1, C[2]); }   // scales
    if (k === 'phoenix') { r(-6, 0.5, 12, 1.5, C[1]); r(-3, -1, 2, 1, '#fff3a0'); }
    if (k === 'griffin') for (let x = -5; x < 6; x += 2.5) r(x, -1, 1.5, 2.5, C[1]);   // feathers
    if (k === 'minotaur') { r(-6, -0.5, 12, 1, C[2]); }
    ctx.restore();
    ctx.shadowColor = C[1]; ctx.shadowBlur = 3 + 2 * Math.sin(time * 5);
    r(-2.5, -0.5, 5, 1, k === 'yeti' ? C[1] : C[1]);                 // glowing seam
    for (const x of [-1.8, -0.3, 1.2]) r(x, -1.2, 0.5, 2.4, k === 'yeti' ? '#ffffff' : C[1]);
    ctx.restore();
  }

  roboBall(k, sx, sy, spin) {
    const ctx = this.x, time = this.time || 0;
    const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const C = { shark: ['#5f7d99', '#4ff0ff', '#dfe7ee'], rex: ['#3e8a4c', '#ff3b3b', '#c9d2c2'], gorilla: ['#45474d', '#ff9a1f', '#7a7d85'], eagle: ['#eef0f2', '#ffe14d', '#d9a628'], bull: ['#b3302a', '#ffd23f', '#d8dde2'], wolf: ['#4b3f6e', '#6fb8ff', '#b8bfcc'] }[k];
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(spin) * 0.3);
    // the feature behind/above the ball
    if (k === 'shark') { ctx.fillStyle = C[0]; ctx.beginPath(); ctx.moveTo(-1, -3); ctx.lineTo(1.5, -7); ctx.lineTo(3, -3); ctx.closePath(); ctx.fill(); }
    if (k === 'rex' || k === 'wolf') for (const x of [-3, 0, 3]) { ctx.fillStyle = C[2]; ctx.beginPath(); ctx.moveTo(x - 1, -3); ctx.lineTo(x, k === 'wolf' && x === 0 ? -3 : -5.5); ctx.lineTo(x + 1, -3); ctx.closePath(); ctx.fill(); }
    if (k === 'bull') { r(-6, -4, 2, 1.2, C[2]); r(-7, -5.5, 1.2, 2, C[2]); r(4, -4, 2, 1.2, C[2]); r(5.8, -5.5, 1.2, 2, C[2]); }
    if (k === 'eagle') { ctx.fillStyle = C[2]; ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(-9, -5); ctx.lineTo(-4, 1); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(3, -2); ctx.lineTo(9, -5); ctx.lineTo(4, 1); ctx.closePath(); ctx.fill(); }
    if (k === 'gorilla') { r(-7, -2, 2, 4, C[2]); r(5, -2, 2, 4, C[2]); }
    ctx.fillStyle = C[0]; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.clip();
    r(-6, -4, 12, 1.2, 'rgba(255,255,255,0.35)');
    r(-4.5, -1.8, 0.8, 0.8, C[2]); r(3.7, -1.8, 0.8, 0.8, C[2]); r(-4.5, 1, 0.8, 0.8, C[2]); r(3.7, 1, 0.8, 0.8, C[2]);
    ctx.restore();
    ctx.shadowColor = C[1]; ctx.shadowBlur = 4 + 2 * Math.sin(time * 6);
    r(-2.5, -0.5, 5, 1, C[1]);                                   // glowing seam
    for (const x of [-1.8, -0.3, 1.2]) r(x, -1.2, 0.5, 2.4, C[1]);
    ctx.restore();
  }

  // Christmas Ball Crate balls
  crateBall(k, sx, sy, spin, flying) {
    const ctx = this.x, time = this.time || 0;
    const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const oval = (c, rx = 6, ry = 3.5) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
    ctx.save();
    ctx.translate(sx, sy);
    if (k === 'snow') {
      ctx.rotate(Math.sin(spin) * 0.3);
      ctx.shadowColor = '#bfe6ff'; ctx.shadowBlur = 6;
      oval('#f5f9ff'); ctx.shadowBlur = 0;
      r(-3, 0.5, 6, 1.5, '#cfe3f5'); r(-4, -2, 2, 1, '#ffffff');
      r(1, -1.5, 1, 1, '#d6ecff'); r(-1, 1, 1, 1, '#d6ecff');
    } else if (k === 'ginger') {
      ctx.rotate(Math.sin(spin) * 0.3);
      oval('#b5703a');
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8;
      ctx.beginPath(); for (let i = 0; i <= 6; i++) { const x = -4.5 + i * 1.5, y = i % 2 ? 1 : -1; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); // icing zigzag
      r(-4.5, -3, 1, 1, '#e53935'); r(3.5, 2, 1, 1, '#2e7d32');
    } else if (k === 'present') {
      ctx.rotate(flying ? Math.sin(spin) * 0.6 : 0);
      r(-5, -4, 10, 8, '#c62828'); r(-5, -4, 10, 1, '#e53935');
      r(-0.8, -4, 1.6, 8, '#f2cc2f'); r(-5, -0.8, 10, 1.6, '#f2cc2f');   // ribbon
      r(-3, -6, 2.5, 2, '#f2cc2f'); r(0.5, -6, 2.5, 2, '#f2cc2f');        // bow
    } else if (k === 'ornament') {
      ctx.rotate(Math.sin(spin) * 0.3);
      ctx.fillStyle = '#1f8a3b'; ctx.beginPath(); ctx.arc(0, 0.5, 4.5, 0, Math.PI * 2); ctx.fill();
      r(-4, 0, 8, 1, '#f2cc2f');                                         // gold band
      r(-1.5, -5.5, 3, 2, '#b08a10'); r(-0.5, -6.5, 1, 1, '#f2cc2f');     // cap
      r(-2.5, -2.5, 1.5, 1.5, 'rgba(255,255,255,0.8)');                  // shine
    } else if (k === 'star') {
      ctx.rotate(flying ? time * 10 : 0);
      ctx.shadowColor = '#ffe14d'; ctx.shadowBlur = 8 + 3 * Math.sin(time * 6);
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 2.4 : 6; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; r(-1, -1.5, 2, 1, '#fff6c0');
    } else if (k === 'lights') {
      ctx.rotate(Math.sin(spin) * 0.3);
      oval('#1b4d2a');
      ctx.strokeStyle = '#0d2b16'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(0, -3, 6, 0); ctx.stroke();
      const cols = ['#ff5252', '#ffe14d', '#69f0ae', '#40c4ff', '#e040fb'];
      [-4, -1.5, 1.5, 4].forEach((x, i) => {
        const on = Math.sin(time * 8 + i * 1.7) > -0.3;
        ctx.shadowColor = cols[i]; ctx.shadowBlur = on ? 5 : 0;
        ctx.fillStyle = on ? cols[i] : '#444'; ctx.fillRect(x - 0.7, -1.6 + Math.abs(x) * 0.25, 1.4, 1.6);
      });
    }
    ctx.restore();
  }

  // Web / Iron footballs: remember where the ball has been since the snap (field coords, so the
  // trail stays put while the camera moves). Cleared when the play ends.
  updateTrail(on) {
    const k = this.ballSkin && this.ballSkin.k;
    if (!on || (k !== 'web' && k !== 'iron' && k !== 'lights')) { this.trail = null; return; }
    const b = this.dball;
    if (!b || b.st === 'none') return;
    let x, y, h;
    if (b.st === 'held') {
      const d = this.disp && this.disp[b.c];
      if (!d) return;
      x = d[0] + 6 / XS; y = d[1]; h = 1.4;    // where the ball sits in the carrier's hands
    } else { x = b.x; y = b.y; h = b.h || 0; }
    if (!this.trail || this.trail.k !== k) this.trail = { k, pts: [] };
    const pts = this.trail.pts, l = pts[pts.length - 1];
    this.trail.cur = { x, y, h };
    if (!l || Math.hypot(x - l.x, y - l.y) > 0.25 || Math.abs(h - l.h) > 0.15) {
      pts.push({ x, y, h });
      if (pts.length > 600) pts.shift();
    }
  }

  drawTrail() {
    const tr = this.trail;
    if (!tr || !tr.pts.length) return;
    const ctx = this.x, time = this.time || 0;
    const pts = [...tr.pts, tr.cur].map((p) => { const s = this.toScreen(p.x, p.y); return [s.sx, s.sy - p.h * 10]; });
    const path = (wob = 0) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => { const o = wob ? Math.sin(i * 0.9) * wob : 0; if (i) ctx.lineTo(x, y + o); else ctx.moveTo(x, y + o); });
    };
    const [ox, oy] = pts[0];
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (tr.k === 'lights') {
      // a string of Christmas lights from the QB to the ball, blinking
      ctx.strokeStyle = '#174a24'; ctx.lineWidth = 1.4; path(); ctx.stroke();
      const cols = ['#ff5252', '#ffe14d', '#69f0ae', '#40c4ff', '#e040fb'];
      for (let i = 0; i < pts.length; i += 3) {
        const [x, y] = pts[i], c = cols[(i / 3) % cols.length];
        const on = Math.sin(time * 6 + i * 0.9) > -0.2;
        ctx.shadowColor = c; ctx.shadowBlur = on ? 7 : 0;
        ctx.fillStyle = on ? c : '#3a3a3a';
        ctx.beginPath(); ctx.arc(x, y + 2, 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.shadowBlur = 0;
    } else if (tr.k === 'web') {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.2; path(); ctx.stroke();
      ctx.strokeStyle = 'rgba(215,225,255,0.55)'; ctx.lineWidth = 1; path(1.6); ctx.stroke();
      // little cross threads along the line
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      for (let i = 4; i < pts.length; i += 5) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / L) * 3, ny = ((x1 - x0) / L) * 3;
        ctx.beginPath(); ctx.moveTo(x1 - nx, y1 - ny); ctx.lineTo(x1 + nx, y1 + ny); ctx.stroke();
      }
      // the web the QB spat out at the snap
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1;
      for (let a = 0; a < 8; a++) {
        const an = (a * Math.PI) / 4;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(an) * 10, oy + Math.sin(an) * 6); ctx.stroke();
      }
      for (const rr of [3.5, 7]) {
        ctx.beginPath();
        for (let a = 0; a <= 8; a++) {
          const an = (a * Math.PI) / 4, X = ox + Math.cos(an) * rr * 1.4, Y = oy + Math.sin(an) * rr * 0.8;
          if (a) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
        }
        ctx.stroke();
      }
    } else {
      ctx.globalCompositeOperation = 'lighter';
      const fl = 1 + 0.25 * Math.sin(time * 40);
      ctx.strokeStyle = 'rgba(80,200,255,0.25)'; ctx.lineWidth = 10 * fl; path(); ctx.stroke();
      ctx.strokeStyle = 'rgba(143,246,255,0.7)'; ctx.lineWidth = 5 * fl; path(); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; path(); ctx.stroke();
      ctx.fillStyle = 'rgba(143,246,255,0.55)';
      ctx.beginPath(); ctx.arc(ox, oy, 5 * fl, 0, Math.PI * 2); ctx.fill();   // where the beam started
    }
    ctx.restore();
  }

  // Netherite sword: purple and orange embers trail behind it when thrown or carried on the run
  netheriteSparks(sx, sy, moving) {
    const now = this.time || 0;
    const dt = Math.min(0.1, Math.max(0, now - (this.sparkT ?? now)));
    this.sparkT = now;
    this.sparks = (this.sparks || []).filter((p) => (p.life -= dt) > 0);
    if (moving) {
      for (let k = 0; k < 3; k++) {
        this.sparks.push({ x: sx + (Math.random() - 0.5) * 10, y: sy + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 30, vy: -10 - Math.random() * 25,
          life: 0.35 + Math.random() * 0.35, c: ['#9b5de5', '#c77dff', '#ff7a2f', '#ffb347', '#5a189a'][Math.floor(Math.random() * 5)] });
      }
    }
    const ctx = this.x;
    ctx.save();
    for (const p of this.sparks) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, p.life * 2.5);
      ctx.fillStyle = p.c;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
    ctx.restore();
  }

  football(sx, sy, spin, color = '#7b3f12', glow = null) {
    const ctx = this.x;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(spin) * 0.3);
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 10 + 3 * Math.sin((this.time || 0) * 6); }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color === '#ffffff' ? '#333' : '#fff';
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
  // Last seconds of each half (and each overtime period): a red warning under the clock at
  // 20, 15, 10 and 5 seconds left, and the scoreboard shakes when it appears.
  // ------------------------------------------------------------ training (Pocket Presence)
  // Target rings on the field: 1, 2 or 3 points (farther = smaller), fading out as their time runs down
  drawRings(s) {
    const ctx = this.x, t = this.time;
    const cols = { 1: '#4fc3f7', 2: '#69f0ae', 3: '#ffd740' };
    for (const [x, y, r, pts, left] of s.dr.tg) {
      const g = this.toScreen(x, y);
      const rx = r * XS, ry = r * YS;
      const a = 0.35 + 0.65 * Math.min(1, left * 3);
      const blink = left < 0.25 ? (Math.sin(t * 20) > 0 ? 1 : 0.35) : 1;
      ctx.save();
      ctx.globalAlpha = a * blink;
      ctx.fillStyle = cols[pts] + '33';
      ctx.beginPath(); ctx.ellipse(g.sx, g.sy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = '#000';
      ctx.beginPath(); ctx.ellipse(g.sx, g.sy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = cols[pts];
      ctx.beginPath(); ctx.ellipse(g.sx, g.sy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(g.sx, g.sy, rx * 0.4, ry * 0.4, 0, 0, Math.PI * 2); ctx.stroke(); // bullseye
      // time left: a shrinking arc
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(g.sx, g.sy, rx + 4, ry + 3, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
      ctx.restore();
      this.text(`${pts}`, g.sx, g.sy - ry - 6, 9, cols[pts], true);
    }
    // the ring you just hit pops
    if (s.dr.fd && s.dr.fd.x) {
      const g = this.toScreen(s.dr.fd.x, s.dr.fd.y), u = 1 - s.dr.fd.t / 1.2;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - u);
      ctx.lineWidth = 3; ctx.strokeStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(g.sx, g.sy, 20 + u * 60, 10 + u * 30, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      this.text(`+${s.dr.fd.pts}`, g.sx, g.sy - 20 - u * 30, 16, '#ffe14d', true);
    }
  }

  // Pocket presence moment: tunnel vision (dark edges), red for the blitz, washed-out colors for sudden death
  drawDrillFx(s) {
    const ctx = this.x, fx = s.dr.fx || 0, pr = (s.dr.pr || 0) / 100;
    const live = s.ph === 'live';
    const edge = Math.min(1, fx * 0.85 + (live ? pr * 0.25 : 0));
    if (edge > 0.01) {
      const g = ctx.createRadialGradient(W / 2, H / 2 + 20, H * 0.25, W / 2, H / 2 + 20, H * 0.85);
      const tint = s.dr.m === 'blitz' ? '90,0,0' : '0,0,0';
      g.addColorStop(0, `rgba(${tint},0)`);
      g.addColorStop(1, `rgba(${tint},${0.75 * edge})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    if (s.dr.m === 'sd' && fx > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'saturation';
      ctx.fillStyle = `rgba(128,128,128,${0.6 * fx})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (fx > 0.3) this.text(s.dr.m === 'blitz' ? 'BLITZ!' : s.dr.m === 'sd' ? 'CLUTCH' : 'POCKET PRESENCE', W / 2, TOP + 40, 12, s.dr.m === 'blitz' ? '#ff5252' : '#fff', true);
    if (s.dr.cd > 0) this.text(String(s.dr.cd), W / 2, H / 2, 64, '#ffe14d', true);
  }

  drawDrillHUD(s) {
    const ctx = this.x, d = s.dr;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, TOP - 4);
    const name = { pp: 'POCKET PRESENCE', blitz: 'ALL-OUT BLITZ', sd: 'SUDDEN DEATH' }[d.m];
    this.text('TRAINING', 20, 24, 8, '#888', false, 'left');
    this.text(name, 20, 46, 12, d.m === 'blitz' ? '#ff5252' : d.m === 'sd' ? '#ffd740' : '#4fc3f7', false, 'left');
    this.text(`HITS ${d.hits}  ·  SACKS ${d.sacks}`, 20, 68, 8, '#bbb', false, 'left');
    this.text('SCORE', W - 20, 24, 8, '#888', false, 'right');
    this.text(String(d.sc), W - 20, 54, 24, '#ffe14d', false, 'right');
    if (d.tl != null) {
      const sec = Math.ceil(d.tl), mm = Math.floor(sec / 60), ss = sec % 60;
      this.text(`${mm}:${String(ss).padStart(2, '0')}`, W / 2, 34, 18, sec <= 10 ? '#ff5252' : '#fff');
    } else {
      this.text(`REP ${Math.max(1, d.reps)}  ·  ${d.el.toFixed(1)}S`, W / 2, 34, 12, '#fff');
    }
    // pressure meter
    const bw = 220, bx = W / 2 - bw / 2, by = 50;
    ctx.fillStyle = '#222'; ctx.fillRect(bx - 2, by - 2, bw + 4, 12);
    const pr = s.ph === 'live' ? d.pr : 0;
    ctx.fillStyle = pr > 66 ? '#ff3b3b' : pr > 33 ? '#ffb74d' : '#4caf50';
    ctx.fillRect(bx, by, Math.round(bw * pr / 100), 8);
    this.text('PRESSURE', W / 2, by + 24, 7, '#888');
  }

  drawHUD(s, me) {
    const ctx = this.x, now = this.time || 0;
    if (this.warnH !== s.h) { this.warnH = s.h; this.warnC = s.c; }
    for (const m of [20, 15, 10, 5]) if (this.warnC > m && s.c <= m && s.c > 0) this.warn = { m, t: now };
    this.warnC = s.c;
    const age = this.warn ? now - this.warn.t : Infinity;
    const shake = age < 0.7 ? (0.7 - age) * 7 : 0;
    ctx.save();
    if (shake) ctx.translate(Math.sin(now * 70) * shake, Math.cos(now * 55) * shake * 0.6);
    this.drawScoreboard(s, me);
    if (age < 2.5) {
      const j = 1.5 + shake;
      this.text(`${this.warn.m} SECOND WARNING`, W / 2 + Math.sin(now * 60) * j, TOP + 26 + Math.cos(now * 47) * j, 16, '#ff3b3b', true);
    }
    ctx.restore();
  }

  drawScoreboard(s, me) {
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
      // Top-3 players wear their medal color: gold, silver, bronze
      const medal = MEDAL_COLORS[team.medal];
      const label = (medal ? `#${team.medal} ` : '') + team.name.toUpperCase().slice(0, 14) + (side === me ? ' (YOU)' : '');
      this.text(label, nameX, 26, 9, medal || '#fff', !!medal, align);
      this.text(String(s.s[side]), nameX, 50, 20, '#fff', false, align);
      // Timeouts left: three little bars
      if (s.to) {
        for (let i = 0; i < 3; i++) {
          const tx = align === 'left' ? nameX + 52 + i * 14 : nameX - 62 - i * 14;
          ctx.fillStyle = i < s.to[side] ? '#ffe14d' : '#333';
          ctx.fillRect(tx, 42, 10, 6);
        }
      }
      if (s.o === side && !s.ko && ['presnap', 'live', 'dead', 'fourth', 'battle'].includes(s.ph)) {
        this.text('● BALL', nameX, 72, 8, '#ffe14d', false, align);
      }
    }
    const mm = Math.floor(s.c / 60), ss = Math.floor(s.c % 60);
    const clock = `${mm}:${String(ss).padStart(2, '0')}`;
    this.text(`${s.h === 1 ? '1ST HALF' : s.h === 2 ? '2ND HALF' : s.sd && s.h === 3 ? 'OT SHOWDOWN' : s.h === 3 ? 'OVERTIME' : `${s.h - 2}OT`}  ${clock}`, W / 2, 24, 12, s.rc && s.ph !== 'live' ? '#ffb74d' : '#fff');
    if (s.ph === 'kick' && s.kk) {
      this.text(s.kk.kind === 'pat' ? 'EXTRA POINT ATTEMPT' : `FIELD GOAL ATTEMPT · ${s.kk.dist} YDS`, W / 2, 48, 10, '#ffe14d');
    } else if (s.ko && s.ph === 'live') {
      this.text(`${s.pu ? 'PUNT' : 'KICKOFF'}  ·  ${s.t[s.o].name.toUpperCase().slice(0, 12)} ${s.pu ? 'PUNTING' : 'KICKING'}`, W / 2, 48, 10, '#ffe14d');
    } else if (s.cv && ['presnap', 'live', 'dead', 'battle'].includes(s.ph)) {
      this.text('2-POINT TRY  ·  ONE PLAY FROM THE 3', W / 2, 48, 10, '#ffe14d');
      if (s.ph === 'presnap') this.text(`PLAY CLOCK ${s.pc}`, W / 2, 70, 8, s.pc <= 5 ? '#ff5252' : '#888');
    } else if (['presnap', 'live', 'dead', 'fourth', 'battle'].includes(s.ph)) {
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
