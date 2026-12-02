// Authoritative football simulation. Runs on the host (or locally vs AI).
// Field coordinates are in yards. The offense always attacks to the right:
// offense goal line at x=10, opponent goal line at x=110, y from 0 to 53.33.
import { HALF_SECONDS, PLAY_CLOCK } from '../constants.js';

export const FIELD_W = 120;
export const FIELD_H = 53.33;
export const CY = FIELD_H / 2;

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const r2 = (v) => Math.round(v * 100) / 100;

// Routes: cumulative waypoints [forward, towardCenter] from the receiver's start.
const ROUTES = {
  go: { pts: [[42, 0]] },
  slant: { pts: [[2, 0], [16, 9]] },
  out: { pts: [[10, 0], [11, -10]], settle: true },
  post: { pts: [[12, 0], [36, 11]] },
  curl: { pts: [[13, 0], [10, 1.5]], settle: true },
  corner: { pts: [[12, 0], [30, -10]] },
  dig: { pts: [[12, 0], [13, 14]] },
  hitch: { pts: [[6, 0], [5, 0.5]], settle: true },
};
const ROUTE_NAMES = Object.keys(ROUTES);

const SPEEDS = { QB: 6.0, RB: 7.2, WR: 7.4, OL: 5.2, DL: 5.5, LB: 6.6, CB: 7.1, S: 7.0 };
const MAX_THROW = 51; // extra yards beyond the 4-yard minimum
const HUMAN_DEF_SPEED = 7.1;
const CARRY_MUL = 0.95;   // ball carriers run a bit slower than empty-handed
const PURSUIT_MUL = 1.03; // defenders close fast once someone has the ball

export class Game {
  constructor({ teams, aiSide = null }) {
    this.teams = teams; // { A: {name, color}, B: {name, color} }
    this.aiSide = aiSide;
    this.caller = 'A';
    this.phase = 'toss_call';
    this.phaseT = 0;
    this.half = 1;
    this.clock = HALF_SECONDS;
    this.playClock = PLAY_CLOCK;
    this.score = { A: 0, B: 0 };
    this.offense = 'A';
    this.firstOffense = 'A';
    this.down = 1;
    this.toGo = 10;
    this.los = 25;
    this.lineX = 35;
    this.players = [];
    this.ball = { st: 'none', x: 0, y: 0, h: 0, c: -1 };
    this.msg = '';
    this.msgT = 0;
    this.sub = '';
    this.toss = { call: null, result: null, winner: null };
    this.ctrlDef = -1;
    this.aim = null;
    this.playType = null;
    this.liveT = 0;
    this.next = null;
    this.over = false;
    this.ai = { t: 0, plan: null, throwAt: 0 };
  }

  get defense() { return this.offense === 'A' ? 'B' : 'A'; }
  isAI(side) { return this.aiSide === side; }
  other(side) { return side === 'A' ? 'B' : 'A'; }

  banner(text, sub = '', t = 1.8) { this.msg = text; this.sub = sub; this.msgT = t; }

  // ---------------------------------------------------------------- main step
  step(dt, input) {
    const inA = input.A || { keys: {}, intents: [] };
    const inB = input.B || { keys: {}, intents: [] };
    const inp = { A: inA, B: inB };
    this.phaseT += dt;
    if (this.msgT > 0) this.msgT -= dt;

    const O = this.offense, D = this.defense;
    switch (this.phase) {
      case 'toss_call': {
        const calls = [...inp[this.caller].intents];
        if (this.isAI(this.caller) && this.phaseT > 1) calls.push({ type: 'call', v: Math.random() < 0.5 ? 'heads' : 'tails' });
        for (const it of calls) {
          if (it.type === 'call' && (it.v === 'heads' || it.v === 'tails')) {
            this.toss.call = it.v;
            this.toss.result = Math.random() < 0.5 ? 'heads' : 'tails';
            this.toss.winner = this.toss.call === this.toss.result ? this.caller : this.other(this.caller);
            this.setPhase('toss_result');
            break;
          }
        }
        break;
      }
      case 'toss_result':
        if (this.phaseT > 2.6) this.setPhase('toss_choose');
        break;
      case 'toss_choose': {
        const w = this.toss.winner;
        let choice = null;
        for (const it of inp[w].intents) if (it.type === 'choose') choice = it.v;
        if (this.isAI(w) && this.phaseT > 1.2) choice = Math.random() < 0.5 ? 'offense' : 'defense';
        if (choice === 'offense' || choice === 'defense') {
          this.firstOffense = choice === 'offense' ? w : this.other(w);
          this.offense = this.firstOffense;
          this.startPossession(25);
          this.banner(`${this.teams[this.offense].name.toUpperCase()} BALL`, 'KICKOFF: BALL AT THE 25');
          this.enterPresnap();
        }
        break;
      }
      case 'presnap': {
        this.playClock -= dt;
        for (const it of inp[D].intents) if (it.type === 'cycle') this.cycleDef();
        for (const it of inp[O].intents) {
          if (this.phase !== 'presnap') break;
          if (it.type === 'handoff') this.snap('run');
          else if (it.type === 'aimStart') { this.snap('pass'); this.aim = { power: 0, dy: 0 }; }
          else if (it.type === 'snap') this.snap('pass');
        }
        if (this.phase === 'presnap' && this.isAI(O)) {
          if (this.phaseT > 1.4) this.snap(Math.random() < 0.42 ? 'run' : 'pass');
        }
        if (this.phase === 'presnap' && this.playClock <= 0) {
          this.los = Math.max(1, this.los - 5);
          this.toGo = Math.min(this.toGo + 5, 100 - this.los);
          this.banner('DELAY OF GAME', '-5 YARDS');
          this.enterPresnap();
        }
        break;
      }
      case 'live':
        this.updateLive(dt, inp);
        break;
      case 'dead':
        for (const p of this.players) {
          const k = Math.max(0, 1 - dt * 4);
          p.vx *= k; p.vy *= k;
          p.x += p.vx * dt; p.y += p.vy * dt;
        }
        if (this.phaseT > (this.deadHold || 1.8)) this.afterPlay();
        break;
      case 'fourth': {
        let choice = null;
        for (const it of inp[O].intents) if (it.type === 'fourth') choice = it.v;
        if (this.isAI(O) && this.phaseT > 1.2) choice = this.aiFourth();
        if (choice) this.fourthChoice(choice);
        break;
      }
      case 'halftime':
        if (this.phaseT > 3.5) {
          this.half = 2;
          this.clock = HALF_SECONDS;
          this.offense = this.other(this.firstOffense);
          this.startPossession(25);
          this.banner('2ND HALF', `${this.teams[this.offense].name.toUpperCase()} BALL`);
          this.enterPresnap();
        }
        break;
      default:
        break;
    }
  }

  setPhase(p) { this.phase = p; this.phaseT = 0; }

  startPossession(los) {
    this.los = clamp(los, 1, 99);
    this.down = 1;
    this.toGo = Math.min(10, 100 - this.los);
  }

  // ---------------------------------------------------------------- formation
  enterPresnap() {
    this.setPhase('presnap');
    this.playClock = PLAY_CLOCK;
    this.playType = null;
    this.aim = null;
    this.liveT = 0;
    this.deadHold = 1.8;
    const L = 10 + this.los;
    this.lineX = L;
    const mk = (team, role, x, y) => ({
      team, role, x, y, vx: 0, vy: 0, spd: SPEEDS[role],
      stun: 0, eng: -1, engT: 0, shed: 0, assign: null, route: null, wp: 0, settle: false, blitz: false,
    });
    const dx = (x) => Math.min(x, 119);
    this.players = [
      mk('O', 'QB', L - 4, CY),          // 0
      mk('O', 'RB', L - 6, CY + 2.4),    // 1
      mk('O', 'WR', L - 0.6, 8),         // 2
      mk('O', 'WR', L - 0.6, FIELD_H - 8), // 3
      mk('O', 'OL', L - 0.6, CY - 2.2),  // 4
      mk('O', 'OL', L - 0.6, CY),        // 5
      mk('O', 'OL', L - 0.6, CY + 2.2),  // 6
      mk('D', 'DL', dx(L + 1.1), CY - 1.3), // 7
      mk('D', 'DL', dx(L + 1.1), CY + 1.3), // 8
      mk('D', 'LB', dx(L + 5.5), CY - 4),   // 9
      mk('D', 'LB', dx(L + 5.5), CY + 4),   // 10
      mk('D', 'CB', dx(L + 5.5), 8),        // 11 covers 2
      mk('D', 'CB', dx(L + 5.5), FIELD_H - 8), // 12 covers 3
      mk('D', 'S', dx(L + 14), CY),         // 13
    ];
    // Assign WR routes
    for (const i of [2, 3]) {
      const p = this.players[i];
      const name = ROUTE_NAMES[Math.floor(Math.random() * ROUTE_NAMES.length)];
      p.routeName = name;
      p.route = this.buildRoute(p, ROUTES[name].pts);
      p.settle = !!ROUTES[name].settle;
    }
    const side = Math.random() < 0.5 ? -1 : 1;
    const rb = this.players[1];
    rb.route = [[rb.x + 1, rb.y + side * 3], [rb.x + 5, rb.y + side * 11], [rb.x + 14, rb.y + side * 13]].map(([x, y]) => [x, clamp(y, 1.5, FIELD_H - 1.5)]);
    rb.routeName = 'flat';
    this.ball = { st: 'held', c: 0, x: L - 4, y: CY, h: 0 };
    this.ai = { t: 0, plan: null, throwAt: rand(1.3, 2.4) };
    // One linebacker blitzes on some plays
    if (Math.random() < 0.3) this.players[Math.random() < 0.5 ? 9 : 10].blitz = true;
    if (this.down === 4 && this.phase === 'presnap') { /* going for it */ }
  }

  buildRoute(p, pts) {
    const inSign = p.y < CY ? 1 : -1;
    return pts.map(([f, c]) => [Math.min(p.x + f, 119), clamp(p.y + c * inSign, 1.5, FIELD_H - 1.5)]);
  }

  snap(type) {
    this.setPhase('live');
    this.playType = type;
    this.liveT = 0;
    this.thrown = false;
    if (type === 'run') {
      this.ball.c = 1;
      this.runGap = (Math.random() < 0.5 ? -1 : 1) * rand(3, 5.5);
      // Blocking assignments: tackles on the DL, center leads on the play-side LB, WRs on the CBs
      const P = this.players;
      P[4].assign = 7; P[6].assign = 8; P[5].assign = this.runGap < 0 ? 9 : 10;
      P[2].assign = 11; P[3].assign = 12;
      this.players[1].route = null;
    }
  }

  // ---------------------------------------------------------------- live play
  updateLive(dt, inp) {
    const O = this.offense, D = this.defense;
    const oIn = inp[O], dIn = inp[D];
    const oHuman = !this.isAI(O);
    const dHuman = !this.isAI(D);
    this.clock = Math.max(0, this.clock - dt);
    this.liveT += dt;

    if (oHuman) for (const it of oIn.intents) this.offenseIntent(it);
    if (dHuman) for (const it of dIn.intents) if (it.type === 'cycle') this.cycleDef();
    if (!dHuman) this.ctrlDef = -1;
    if (!oHuman) this.aiOffense(dt);
    if (this.phase !== 'live') return;

    const P = this.players;
    const b = this.ball;
    const carrier = b.st === 'held' ? P[b.c] : null;
    const qbHolding = carrier && b.c === 0 && P[0].x <= this.lineX + 0.2;
    if (carrier && b.c === 0 && P[0].x > this.lineX + 0.2) this.aim = null; // crossed the line: now a runner

    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.shed > 0) p.shed -= dt;
      if (p.stun > 0) { p.stun -= dt; this.steer(p, 0, 0, 0, dt); continue; }
      if (p.team === 'O') this.moveOffense(p, i, dt, oIn.keys || {}, oHuman, carrier, qbHolding);
      else this.moveDefense(p, i, dt, dIn.keys || {}, dHuman, carrier, qbHolding);
    }

    // Integrate
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!(carrier && i === b.c)) {
        p.y = clamp(p.y, 0.4, FIELD_H - 0.4);
      }
      p.x = clamp(p.x, 0.3, FIELD_W - 0.3);
    }

    this.updateBlocks(dt);
    this.separate(carrier ? b.c : -1);

    if (carrier) {
      b.x = carrier.x; b.y = carrier.y; b.h = 0.9;
      // Touchdown / out of bounds
      if (carrier.x >= 110) return this.endPlay({ type: 'td' });
      if (carrier.y < 0 || carrier.y > FIELD_H) return this.endPlay({ type: 'oob', x: carrier.x });
      // Tackles
      for (let i = 7; i < 14; i++) {
        const d = P[i];
        if (d.stun > 0 || d.eng >= 0) continue;
        if (dist(d, carrier) < 0.85) {
          const breakChance = b.c === 0 ? 0.05 : (i === this.ctrlDef ? 0.06 : 0.09);
          if (Math.random() < breakChance) {
            d.stun = 0.9;
            this.banner('BROKEN TACKLE!', '', 0.9);
            continue;
          }
          return this.endPlay({ type: 'tackle', x: carrier.x, sack: b.c === 0 && this.playType === 'pass' && carrier.x < this.lineX });
        }
      }
    } else if (b.st === 'air') {
      b.ft += dt;
      const f = Math.min(1, b.ft / b.T);
      b.x = b.sx + (b.tx - b.sx) * f;
      b.y = b.sy + (b.ty - b.sy) * f;
      b.h = 1.2 + 4 * b.apex * f * (1 - f);
      if (f >= 1) this.resolveCatch();
    }
  }

  offenseIntent(it) {
    const b = this.ball, qb = this.players[0];
    const canThrow = b.st === 'held' && b.c === 0 && qb.x <= this.lineX + 0.2 && this.playType === 'pass';
    if (it.type === 'aimStart' && canThrow) this.aim = { power: 0, dy: 0 };
    else if (it.type === 'aim' && this.aim && canThrow) this.aim = { power: clamp(+it.power || 0, 0, 1), dy: clamp(+it.dy || 0, -50, 50) };
    else if (it.type === 'throw' && canThrow) {
      const power = clamp(+it.power || 0, 0, 1);
      if (power < 0.06) { this.aim = null; return; }
      this.throwBall(power, clamp(+it.dy || 0, -50, 50));
    } else if (it.type === 'aimCancel') this.aim = null;
  }

  throwTarget(power, dy) {
    const qb = this.players[0];
    return {
      x: clamp(qb.x + 4 + power * MAX_THROW, 0.5, FIELD_W - 0.5),
      y: clamp(qb.y + dy, 0.5, FIELD_H - 0.5),
    };
  }

  throwBall(power, dy) {
    const qb = this.players[0];
    const t = this.throwTarget(power, dy);
    const len = Math.hypot(t.x - qb.x, t.y - qb.y);
    this.ball = { st: 'air', c: -1, sx: qb.x, sy: qb.y, tx: t.x, ty: t.y, x: qb.x, y: qb.y, h: 1.2, ft: 0, T: 0.25 + len / 23, apex: 1 + len * 0.09 };
    this.aim = null;
    this.thrown = true;
  }

  resolveCatch() {
    const P = this.players, b = this.ball;
    const t = { x: b.tx, y: b.ty };
    let bo = null, bod = 1.7, bd = null, bdd = 1.5;
    for (let i = 1; i <= 3; i++) {
      const d = dist(P[i], t);
      if (d < bod) { bod = d; bo = i; }
    }
    for (let i = 7; i < 14; i++) {
      if (P[i].stun > 0) continue;
      const d = dist(P[i], t);
      if (d < bdd) { bdd = d; bd = i; }
    }
    if (b.tx >= 120 || b.ty <= 0 || b.ty >= FIELD_H) return this.endPlay({ type: 'inc' });
    if (bo !== null && (bd === null || bod <= bdd + 0.35)) {
      const contested = bd !== null && bdd < 1.2;
      if (Math.random() < (contested ? 0.55 : 0.93)) {
        this.ball = { st: 'held', c: bo, x: P[bo].x, y: P[bo].y, h: 0.9 };
        this.banner('CATCH!', '', 0.7);
        if (P[bo].x >= 110) return this.endPlay({ type: 'td' });
        return;
      }
      return this.endPlay({ type: 'inc', sub: contested ? 'BROKEN UP' : 'DROPPED' });
    }
    if (bd !== null && Math.random() < 0.5) return this.endPlay({ type: 'int', x: P[bd].x });
    this.endPlay({ type: 'inc' });
  }

  // ---------------------------------------------------------------- movement
  steer(p, dx, dy, mul, dt) {
    const m = Math.hypot(dx, dy);
    let tvx = 0, tvy = 0;
    if (m > 0.001 && mul > 0) { const s = p.spd * mul; tvx = (dx / m) * s; tvy = (dy / m) * s; }
    const k = Math.min(1, dt * 9);
    p.vx += (tvx - p.vx) * k;
    p.vy += (tvy - p.vy) * k;
  }

  seek(p, tx, ty, mul, dt) {
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.12) return this.steer(p, 0, 0, 0, dt);
    this.steer(p, dx, dy, mul * Math.min(1, d / 0.8), dt);
  }

  keysDir(k) {
    return { x: (k.d ? 1 : 0) - (k.a ? 1 : 0), y: (k.s ? 1 : 0) - (k.w ? 1 : 0) };
  }

  moveOffense(p, i, dt, keys, human, carrier, qbHolding) {
    const b = this.ball, P = this.players;
    const isCarrier = carrier && b.c === i;
    if (isCarrier) {
      if (human) {
        const k = this.keysDir(keys);
        if (i === 0 && qbHolding) {
          const slow = this.aim ? 0.55 : 1;
          if (k.x || k.y) this.steer(p, k.x, k.y, slow, dt);
          else if (this.liveT < 0.9) this.seek(p, this.lineX - 7.5, p.y, 1, dt);
          else this.steer(p, 0, 0, 0, dt);
        } else {
          // Runner keeps going forward unless told otherwise
          this.steer(p, k.x !== 0 ? k.x : 1, k.y, CARRY_MUL, dt);
        }
      } else {
        if (i === 0 && qbHolding) {
          if (this.liveT < 0.9) this.seek(p, this.lineX - 7.5, p.y, 1, dt);
          else this.steer(p, 0, 0, 0, dt);
        } else this.carrierAI(p, dt);
      }
      return;
    }
    // Ball in the air: eligible receivers near the target go get it
    if (b.st === 'air' && (p.role === 'WR' || p.role === 'RB')) {
      if (Math.hypot(b.tx - p.x, b.ty - p.y) < 10) return this.seek(p, b.tx, b.ty, 1, dt);
    }
    const passPlayOpen = this.playType === 'pass' && b.st === 'held' && b.c === 0;
    if ((p.role === 'WR' || p.role === 'RB') && (passPlayOpen || b.st === 'air') && p.route) {
      return this.runRoute(p, dt);
    }
    if (p.role === 'QB') return this.steer(p, 0, 0, 0, dt);
    // Blockers
    const protect = carrier || P[0];
    this.blockFor(p, protect, dt);
  }

  runRoute(p, dt) {
    if (p.wp >= p.route.length) {
      if (p.settle) return this.steer(p, 0, 0, 0, dt);
      const last = p.route[p.route.length - 1];
      const prev = p.route.length > 1 ? p.route[p.route.length - 2] : [p.x - 1, p.y];
      return this.steer(p, last[0] - prev[0], last[1] - prev[1], 1, dt);
    }
    const [tx, ty] = p.route[p.wp];
    if (Math.hypot(tx - p.x, ty - p.y) < 0.7) { p.wp++; return this.runRoute(p, dt); }
    this.steer(p, tx - p.x, ty - p.y, 1, dt);
  }

  blockFor(p, protect, dt) {
    const P = this.players;
    if (p.eng >= 0) {
      const d = P[p.eng];
      return this.seek(p, d.x - 0.3 * Math.sign(d.x - p.x || 1), d.y, 0.8, dt);
    }
    if (p.assign != null && this.liveT < 2.5) {
      const d = P[p.assign];
      if (d.stun <= 0 && d.eng < 0 && dist(d, p) < 14) {
        const dx = protect.x - d.x, dy = protect.y - d.y, m = Math.hypot(dx, dy) || 1;
        return this.seek(p, d.x + (dx / m) * 0.6, d.y + (dy / m) * 0.6, 1, dt);
      }
    }
    // Find the most threatening defender near the protected player
    let best = null, bs = 1e9;
    for (let j = 7; j < 14; j++) {
      const d = P[j];
      if (d.stun > 0) continue;
      const dp = dist(d, protect);
      const db = dist(d, p);
      if (db > 9) continue;
      const s = dp + db * 0.8 + (d.eng >= 0 && d.eng !== P.indexOf(p) ? 6 : 0);
      if (s < bs) { bs = s; best = d; }
    }
    if (!best) return this.steer(p, protect === P[0] ? 0 : 1, 0, 0.6, dt);
    const dx = protect.x - best.x, dy = protect.y - best.y;
    const m = Math.hypot(dx, dy) || 1;
    let tx = best.x + (dx / m) * 0.8, ty = best.y + (dy / m) * 0.8;
    if (p.role === 'OL' && this.playType === 'pass' && this.ball.st === 'held' && this.ball.c === 0) tx = Math.min(tx, this.lineX + 0.5);
    this.seek(p, tx, ty, 1, dt);
  }

  carrierAI(p, dt) {
    if (this.playType === 'run' && this.ball.c === 1 && p.x < this.lineX + 0.5 && this.liveT < 1.4) {
      // Hit the hole beside the pile first
      return this.seek(p, this.lineX + 3, CY + this.runGap, CARRY_MUL, dt);
    }
    let ax = 1.2, ay = 0;
    for (let j = 7; j < 14; j++) {
      const d = this.players[j];
      const dx = p.x - d.x, dy = p.y - d.y;
      const dd = Math.hypot(dx, dy);
      if (dd < 7 && d.x > p.x - 2) {
        const w = 2.2 / Math.max(dd * dd, 0.5);
        ay += (dy === 0 ? (Math.random() - 0.5) : Math.sign(dy)) * w * 1.6;
        ax += (dx / dd) * w * 0.5;
      }
    }
    if (p.y < 4) ay += 0.8;
    if (p.y > FIELD_H - 4) ay -= 0.8;
    this.steer(p, Math.max(ax, 0.3), ay, CARRY_MUL, dt);
  }

  moveDefense(p, i, dt, keys, human, carrier, qbHolding) {
    const P = this.players, b = this.ball;
    const engMul = p.eng >= 0 ? 0.15 : 1;
    if (human && i === this.ctrlDef) {
      const k = this.keysDir(keys);
      const base = p.spd;
      p.spd = HUMAN_DEF_SPEED;
      this.steer(p, k.x, k.y, k.x || k.y ? engMul : 0, dt);
      p.spd = base;
      return;
    }
    const t = this.liveT;
    // Ball in the air: break on it
    if (b.st === 'air') {
      const dt2 = Math.hypot(b.tx - p.x, b.ty - p.y);
      const react = b.ft > 0.15;
      if (react && dt2 < 11) return this.seek(p, b.tx, b.ty, engMul, dt);
      return this.seek(p, b.tx, b.ty, engMul * 0.8, dt);
    }
    if (!carrier) return this.steer(p, 0, 0, 0, dt);

    const runnerMode = !(qbHolding && this.playType === 'pass') && !(b.c === 0 && qbHolding);
    if (runnerMode) {
      // Run play / after the catch / QB scramble: pursue with a lead
      if (p.role === 'CB' && this.playType === 'run' && t < 0.4) return this.coverWR(p, i, dt, engMul);
      if (p.role === 'S' && t < 0.5) return this.steer(p, 0, 0, 0, dt);
      if (p.role === 'LB' && this.playType === 'run' && t < 0.7) return this.steer(p, 0, 0, 0, dt);
      return this.pursue(p, carrier, dt, engMul);
    }
    // Pass play, QB holding the ball behind the line
    switch (p.role) {
      case 'DL':
        return this.seek(p, P[0].x, P[0].y, engMul, dt);
      case 'LB': {
        if (p.blitz && t > 0.3) return this.seek(p, P[0].x, P[0].y, engMul, dt);
        if (t < 0.5) return this.steer(p, 0, 0, 0, dt);
        // Zone drop, then shade toward the nearest receiver
        const zx = this.lineX + 6.5, zy = i === 9 ? CY - 7 : CY + 7;
        let near = null, nd = 9;
        for (const r of [1, 2, 3]) {
          const d = Math.hypot(P[r].x - zx, P[r].y - zy);
          if (d < nd) { nd = d; near = P[r]; }
        }
        if (near) return this.seek(p, (zx + near.x) / 2 + 1, (zy + near.y) / 2, engMul * 0.9, dt);
        return this.seek(p, zx, zy, engMul, dt);
      }
      case 'CB':
        return this.coverWR(p, i, dt, engMul);
      case 'S': {
        let deep = P[2].x > P[3].x ? P[2] : P[3];
        const tx = Math.max(this.lineX + 12, deep.x + 4);
        const ty = (deep.y * 0.6 + CY * 0.4);
        return this.seek(p, Math.min(tx, 118), ty, engMul * 0.95, dt);
      }
      default:
        return this.steer(p, 0, 0, 0, dt);
    }
  }

  coverWR(p, i, dt, mul) {
    const wr = this.players[i === 11 ? 2 : 3];
    // Stay a step deep (cushion) — leaves short routes open underneath
    this.seek(p, wr.x + 1.6, wr.y + (wr.y < CY ? 0.4 : -0.4), mul, dt);
  }

  pursue(p, c, dt, mul) {
    const d = dist(p, c);
    const lead = Math.min(d / p.spd, 0.9) * 0.7;
    this.seek(p, c.x + c.vx * lead, c.y + c.vy * lead, mul * PURSUIT_MUL, dt);
  }

  updateBlocks(dt) {
    const P = this.players, b = this.ball;
    for (let j = 7; j < 14; j++) {
      const d = P[j];
      if (d.eng >= 0) {
        const bl = P[d.eng];
        d.engT -= dt;
        if (d.engT <= 0 || dist(d, bl) > 1.7 || (b.st === 'held' && b.c === d.eng)) {
          bl.eng = -1; d.eng = -1; d.shed = 1.0;
        }
        else if (this.playType === 'run' || (b.st === 'held' && b.c !== 0)) {
          // Run blocking drives the defender back
          const dx = d.x - bl.x, dy = d.y - bl.y, m = Math.hypot(dx, dy) || 1;
          d.x += (dx / m) * 1.1 * dt; d.y += (dy / m) * 1.1 * dt;
        }
        continue;
      }
      if (d.shed > 0 || d.stun > 0) continue;
      for (let i = 1; i < 7; i++) {
        const bl = P[i];
        if (bl.eng >= 0 || (b.st === 'held' && b.c === i) || bl.stun > 0) continue;
        if (b.st !== 'held' && (bl.role === 'WR' || bl.role === 'RB')) continue;
        const passRoute = this.playType === 'pass' && b.st === 'held' && b.c === 0 && (bl.role === 'WR' || bl.role === 'RB');
        if (passRoute) continue;
        if (dist(d, bl) < 1.0) {
          d.eng = i; bl.eng = j;
          let t = d.role === 'DL' ? rand(1.3, 3.0) : rand(0.6, 1.5);
          if (j === this.ctrlDef) t *= 0.55;
          d.engT = t;
          break;
        }
      }
    }
  }

  separate(carrierIdx) {
    const P = this.players;
    for (let i = 0; i < P.length; i++) {
      for (let j = i + 1; j < P.length; j++) {
        const a = P[i], c = P[j];
        const dx = c.x - a.x, dy = c.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 0.7;
        if (d < min && d > 0.0001) {
          // Defenders touching the carrier are handled by tackle logic
          if (i === carrierIdx || j === carrierIdx) continue;
          const push = (min - d) / 2;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          c.x += (dx / d) * push; c.y += (dy / d) * push;
        }
      }
    }
  }

  cycleDef() {
    const ref = this.ball;
    const order = [7, 8, 9, 10, 11, 12, 13].sort((a, b) => dist(this.players[a], ref) - dist(this.players[b], ref));
    if (this.ctrlDef < 0) this.ctrlDef = order[0];
    else this.ctrlDef = order[(order.indexOf(this.ctrlDef) + 1) % order.length];
  }

  // ---------------------------------------------------------------- AI offense
  aiOffense(dt) {
    const P = this.players, b = this.ball;
    if (this.playType !== 'pass' || b.st !== 'held' || b.c !== 0) return;
    const qb = P[0];
    if (qb.x > this.lineX) return;
    const t = this.liveT;
    let pressured = false;
    for (let j = 7; j < 14; j++) if (P[j].eng < 0 && dist(P[j], qb) < 2.6) pressured = true;
    if (t < 0.8 || (t < this.ai.throwAt && !pressured)) return;
    // Pick the most open receiver
    let best = null, bestScore = -1e9;
    for (const r of [1, 2, 3]) {
      const p = P[r];
      const est = 0.25 + dist(qb, p) / 23;
      const fx = p.x + p.vx * est, fy = p.y + p.vy * est;
      let open = 99;
      for (let j = 7; j < 14; j++) open = Math.min(open, Math.hypot(P[j].x - fx, P[j].y - fy));
      const s = Math.min(open, 6) * 2 + (fx - this.lineX) * 0.12;
      if (s > bestScore) { bestScore = s; best = { fx, fy, open }; }
    }
    if (!best) return;
    if (best.open < 1.6 && t < 3.4 && !pressured) return;
    const power = clamp((best.fx - qb.x - 4) / MAX_THROW, 0.06, 1);
    const miss = 0.6 + Math.abs(best.fx - qb.x) * 0.05;
    this.throwBall(clamp(power + rand(-miss, miss) / MAX_THROW, 0.06, 1), best.fy - qb.y + rand(-miss, miss));
  }

  aiFourth() {
    const fgDist = 100 - this.los + 17;
    if (fgDist <= 48) return 'fg';
    if (this.toGo <= 2 && this.los >= 40) return 'go';
    const losing = this.score[this.offense] < this.score[this.defense];
    if (losing && this.half === 2 && this.clock < 40) return 'go';
    if (fgDist <= 54 && Math.random() < 0.5) return 'fg';
    return 'punt';
  }

  canFG() { return 100 - this.los + 17 <= 57; }

  fourthChoice(choice) {
    const O = this.offense, D = this.defense;
    if (choice === 'go') { this.enterPresnap(); this.banner('GOING FOR IT!', '', 1.2); return; }
    if (choice === 'punt') {
      const spot = this.los + rand(34, 47);
      const recv = spot >= 100 ? 20 : clamp(100 - spot, 1, 99);
      this.clock = Math.max(0, this.clock - 5);
      this.next = { kind: 'possession', team: D, los: recv };
      this.banner('PUNT', spot >= 100 ? 'TOUCHBACK' : `${Math.round(spot - this.los)} YARDS`);
      this.deadHold = 1.8;
      this.setPhase('dead');
      return;
    }
    if (choice === 'fg' && this.canFG()) {
      const d = 100 - this.los + 17;
      const p = clamp(1.02 - (d - 18) * 0.017, 0.2, 0.98);
      this.clock = Math.max(0, this.clock - 5);
      if (Math.random() < p) {
        this.score[O] += 3;
        this.banner('FIELD GOAL IS GOOD!', `${d} YARDS · +3`, 2.2);
        this.next = { kind: 'possession', team: D, los: 25 };
      } else {
        this.banner('NO GOOD!', `${d}-YARD ATTEMPT MISSED`, 2.2);
        this.next = { kind: 'possession', team: D, los: clamp(100 - this.los + 7, 20, 99) };
      }
      this.deadHold = 2.4;
      this.setPhase('dead');
    }
  }

  // ---------------------------------------------------------------- play results
  endPlay(r) {
    const O = this.offense, D = this.defense;
    this.setPhase('dead');
    this.aim = null;
    this.deadHold = 1.8;
    this.next = { kind: 'same' };
    const spotLos = (x) => x - 10;
    switch (r.type) {
      case 'td':
        this.score[O] += 7;
        this.banner('TOUCHDOWN!', `${this.teams[O].name.toUpperCase()} +7`, 2.8);
        this.deadHold = 2.8;
        this.next = { kind: 'possession', team: D, los: 25 };
        break;
      case 'tackle':
      case 'oob': {
        if (r.x <= 10) {
          this.score[D] += 2;
          this.banner('SAFETY!', `${this.teams[D].name.toUpperCase()} +2`, 2.4);
          this.deadHold = 2.4;
          this.next = { kind: 'possession', team: D, los: 25 };
          break;
        }
        const newLos = clamp(Math.round(spotLos(r.x) * 2) / 2, 1, 99);
        const gain = Math.round(newLos - this.los);
        const label = r.sack ? 'SACKED!' : r.type === 'oob' ? 'OUT OF BOUNDS' : 'TACKLED';
        this.advance(newLos, label, `${gain >= 0 ? '+' : ''}${gain} YDS`);
        break;
      }
      case 'inc':
        this.advance(this.los, 'INCOMPLETE', r.sub || '');
        break;
      case 'int': {
        const x = spotLos(r.x);
        const recv = x >= 100 ? 20 : clamp(100 - x, 1, 99);
        this.banner('INTERCEPTED!', `${this.teams[D].name.toUpperCase()} BALL`, 2.2);
        this.deadHold = 2.2;
        this.next = { kind: 'possession', team: D, los: recv };
        break;
      }
    }
  }

  advance(newLos, label, sub) {
    const firstLine = this.los + this.toGo;
    if (newLos >= firstLine) {
      this.down = 1;
      this.toGo = Math.min(10, 100 - newLos);
      this.banner('FIRST DOWN!', sub);
    } else {
      this.down += 1;
      this.toGo = firstLine - newLos;
      this.banner(label, sub);
    }
    this.los = newLos;
    if (this.down > 4) {
      this.banner('TURNOVER ON DOWNS', '', 2.2);
      this.deadHold = 2.2;
      this.next = { kind: 'possession', team: this.defense, los: clamp(100 - newLos, 1, 99) };
    }
  }

  afterPlay() {
    if (this.next && this.next.kind === 'possession') {
      this.offense = this.next.team;
      this.startPossession(this.next.los);
      this.ctrlDef = -1;
    }
    this.next = null;
    if (this.clock <= 0) {
      if (this.half === 1) {
        this.setPhase('halftime');
        this.banner('HALFTIME', `${this.score.A} - ${this.score.B}`, 3.5);
      } else {
        this.setPhase('final');
        this.over = true;
        const { A, B } = this.score;
        this.banner('FINAL', `${A} - ${B}`, 999);
      }
      return;
    }
    if (this.down === 4) { this.setPhase('fourth'); return; }
    this.enterPresnap();
  }

  // ---------------------------------------------------------------- snapshot
  snapshot() {
    const b = this.ball;
    return {
      ph: this.phase,
      pt: this.phaseT,
      h: this.half,
      c: Math.ceil(this.clock * 10) / 10,
      pc: Math.max(0, Math.ceil(this.playClock)),
      s: { ...this.score },
      o: this.offense,
      dn: this.down,
      tg: Math.round(this.toGo * 2) / 2,
      los: this.los,
      lx: this.lineX,
      ty: this.playType,
      p: this.players.map((p) => [r2(p.x), r2(p.y), r2(p.vx), r2(p.vy), p.stun > 0 ? 1 : 0]),
      b: { st: b.st, x: r2(b.x), y: r2(b.y), h: r2(b.h || 0), c: b.c, tx: r2(b.tx || 0), ty: r2(b.ty || 0) },
      rt: this.phase === 'presnap' ? [1, 2, 3].map((i) => this.players[i].route) : null,
      m: this.msgT > 0 ? this.msg : '',
      ms: this.msgT > 0 ? this.sub : '',
      toss: { ...this.toss, caller: this.caller },
      cd: this.ctrlDef,
      aim: this.aim,
      fg: this.canFG(),
      over: this.over,
      t: this.teams,
    };
  }
}
