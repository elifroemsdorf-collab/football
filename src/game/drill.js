// TRAINING: the Pocket Presence minigames. You are the quarterback behind your line; rushers come
// after you and glowing target rings pop up downfield. Throw the ball into the rings for points.
// When a rusher gets free and close, the game slows down for a moment (the "pocket presence" moment):
// step up into the pocket and throw for the most accurate pass; drifting backward makes throws wilder.
//   pp     POCKET PRESENCE                 4 rushers, 60 seconds, a sack costs 5 seconds
//   blitz  POCKET PRESENCE - ALL-OUT BLITZ 7 rushers (everyone comes), 60 seconds, a sack costs 5 seconds
//   sd     POCKET PRESENCE - SUDDEN DEATH  5 rushers, no clock: one sack or one miss ends the run
// Leaderboards: best score, ties go to whoever got there faster (secs = when the last point was scored).
import { Game, FIELD_W, FIELD_H, CY } from './engine.js';

export const DRILLS = {
  pp: {
    id: 'pp', name: 'POCKET PRESENCE', short: 'POCKET PRESENCE',
    desc: '4 RUSHERS · 60 SECONDS · A SACK COSTS 5 SECONDS',
    rush: [7, 8, 9, 10], time: 60, sackPen: 5, speed: 1.0, ramp: 0.015, trigger: 3.2, slow: { scale: 0.7, len: 1.2 },
  },
  blitz: {
    id: 'blitz', name: 'POCKET PRESENCE - ALL-OUT BLITZ', short: 'ALL-OUT BLITZ',
    desc: 'ALL 7 DEFENDERS RUSH · 60 SECONDS · A SACK COSTS 5 SECONDS',
    rush: [7, 8, 9, 10, 11, 12, 13], rbBlocks: true, time: 60, sackPen: 5, speed: 1.05, ramp: 0.015, trigger: 4.2, slow: { scale: 0.4, len: 0.45 },
  },
  sd: {
    id: 'sd', name: 'POCKET PRESENCE - SUDDEN DEATH', short: 'SUDDEN DEATH',
    desc: '5 RUSHERS · NO CLOCK · THE RUSH GETS FASTER · ONE SACK OR ONE MISS AND IT\'S OVER',
    rush: [7, 8, 9, 10, 11], time: 0, sackPen: 0, speed: 1.0, ramp: 0.03, trigger: 3.4, slow: { scale: 0.8, len: 1.6 },
  },
};
export const DRILL_ORDER = ['pp', 'blitz', 'sd'];
// Badge goals (bronze / silver / gold). Keep in step with _badge_prize() and claim_badge() in schema.sql.
export const DRILL_GOALS = { pp: [10, 20, 30], blitz: [8, 16, 25], sd: [6, 15, 30] };

const LOS = 30;            // the drill is always run from your own 30
const CATCH_H = 1.4;       // a pass arrives about chest high: that's when it counts as in or out of a ring
const START_HOLD = 3;      // 3, 2, 1 before the first snap
const REP_HOLD = 0.8;      // short pause between reps
const MAX_TARGETS = 3;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = (v) => Math.round(v * 100) / 100;

export class Drill extends Game {
  constructor({ mode, team, opp = null }) {
    const cfg = DRILLS[mode] || DRILLS.pp;
    super({ teams: { A: team, B: opp || { name: 'DEFENSE', color: team.color === 'red' ? 'blue' : 'red', em: [] } }, aiSide: 'B', aiLevel: 'hard', weather: 'clear' });
    this.cfg = cfg;
    this.drill = cfg.id;
    this.fumPct = 0;          // no fumbles in training
    this.offense = 'A';
    this.half = 1;
    this.score = { A: 0, B: 0 };
    this.tleft = cfg.time;    // seconds left (0 = no clock)
    this.elapsed = 0;         // game seconds since the first snap (slow motion runs slower)
    this.lastAt = 0;          // when the last point was scored
    this.reps = 0; this.hits = 0; this.sacks = 0; this.misses = 0;
    this.targets = [];
    this.tid = 0;
    this.slowT = 0; this.slowLen = 0; this.slowUsed = false;
    this.pressure = 0;
    this.endWhy = '';
    this.feed = null;         // last rep result shown on screen { t, txt, pts }
    this.startPossession(LOS);
    this.enterPresnap(true);
  }

  // ---------------------------------------------------------------- reps
  enterPresnap(first = false) {
    this.los = LOS; this.toGo = 200; this.down = 1;
    super.enterPresnap();
    this.hold = first ? START_HOLD : REP_HOLD;
    this.slowT = 0; this.slowUsed = false;
    const P = this.players, L = this.lineX;
    // vs the all-out blitz the running back stays in to block (a 4th blocker); otherwise he sits out
    if (this.cfg.rbBlocks) { P[1].role = 'OL'; P[1].spd = 5.4; P[1].route = null; P[1].x = L - 0.6; P[1].y = CY + 4.4; }
    else Object.assign(P[1], { hid: true, x: 1, y: 3, route: null, role: 'OL' });
    // every rep the rush gets a little faster
    const ramp = Math.min(1.4, 1 + this.reps * this.cfg.ramp);
    P[4].y = CY - 2.2; P[5].y = CY; P[6].y = CY + 2.2;
    // Receivers sit out (the rings are your targets)
    for (const i of [2, 3]) Object.assign(P[i], { hid: true, x: 1, y: 1, route: null });
    // The rush: who comes and where they line up
    const spots = {
      7: [1.1, -1.3], 8: [1.1, 1.3], 9: [3.6, -3.6], 10: [3.6, 3.6], 11: [1.6, -6.2], 12: [1.6, 6.2], 13: [5.5, 0],
    };
    for (let i = 7; i < 14; i++) {
      const p = P[i];
      if (this.cfg.rush.includes(i)) {
        const [fx, fy] = spots[i];
        Object.assign(p, { x: L + fx, y: CY + fy, blitz: true, cov: null, rusher: true, hid: false });
        p.spd = (p.role === 'DL' ? 5.6 : 6.4) * this.cfg.speed * ramp;
      } else Object.assign(p, { hid: true, x: 1, y: FIELD_H - 1, cov: null });
    }
    this.ball = { st: 'held', c: 0, x: P[0].x, y: P[0].y, h: 0 };
    this.fillTargets();
  }

  // Glowing rings downfield: farther = smaller = more points. They fade after a few seconds.
  fillTargets() {
    while (this.targets.length < MAX_TARGETS) {
      let t = null;
      for (let k = 0; k < 20 && !t; k++) {
        const depth = rand(8, 42);
        const c = { x: this.lineX + depth, y: rand(5, FIELD_H - 5) };
        if (this.targets.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < 7)) continue;
        const pts = depth < 17 ? 1 : depth < 29 ? 2 : 3;
        t = { id: ++this.tid, x: c.x, y: c.y, pts, r: pts === 1 ? 2.4 : pts === 2 ? 2.0 : 1.7, life: rand(7, 10), age: 0 };
      }
      if (!t) break;
      this.targets.push(t);
    }
  }

  // How much game time passes per real second: slow motion for the pocket presence moment
  timeScale() {
    if (this.slowT <= 0) return 1;
    const s = this.cfg.slow, u = this.slowLen - this.slowT; // time since it started
    const env = Math.min(1, u / 0.12, this.slowT / 0.25);  // ease in and out
    return 1 - (1 - s.scale) * Math.max(0, env);
  }
  slowFx() { return this.slowT > 0 ? 1 - (this.timeScale() - this.cfg.slow.scale) / (1 - this.cfg.slow.scale) : 0; }

  // ---------------------------------------------------------------- main step
  step(dt, input) {
    const inA = input.A || { keys: {}, intents: [] };
    const none = { keys: {}, intents: [] };
    if (this.over) return;
    if (this.slowT > 0) this.slowT = Math.max(0, this.slowT - dt);
    const gdt = dt * this.timeScale();
    this.phaseT += gdt;
    this.wt += gdt;
    if (this.msgT > 0) this.msgT -= dt;
    if (this.feed) { this.feed.t -= dt; if (this.feed.t <= 0) this.feed = null; }
    const running = !(this.phase === 'presnap' && this.reps === 0);
    if (running) {
      this.elapsed += gdt;
      if (this.cfg.time) {
        this.tleft = Math.max(0, this.tleft - gdt);
        if (this.tleft <= 0) return this.finishRun('TIME!');
      }
      // rings fade (not while one is about to be hit)
      for (const t of this.targets) t.age += gdt;
      const flying = this.ball.st === 'air';
      this.targets = this.targets.filter((t) => t.age < t.life || (flying && Math.hypot(this.ball.tx - t.x, this.ball.ty - t.y) < t.r + 1));
      this.fillTargets();
    }
    this.clock = 900; this.playClock = 99; // the game's own clocks never run out in training
    switch (this.phase) {
      case 'presnap': {
        // The ball is snapped by itself (or as soon as you start a throw)
        const early = inA.intents.some((it) => it.type === 'aimStart' || it.type === 'snap');
        if (this.phaseT >= this.hold || (this.reps > 0 && early)) {
          const aimed = inA.intents.some((it) => it.type === 'aimStart');
          this.reps++;
          this.snap('pass');
          if (aimed) this.aim = { power: 0, dy: 0 };
        }
        break;
      }
      case 'live':
        this.updateLive(gdt, { A: inA, B: none });
        if (this.phase === 'live') this.pocketCheck();
        break;
      case 'dead':
        for (const p of this.players) {
          if (p.fallT > 0) p.fallT += gdt;
          const k = Math.max(0, 1 - gdt * 4);
          p.vx *= k; p.vy *= k;
          p.x += p.vx * gdt; p.y += p.vy * gdt;
        }
        if (this.ball.st === 'bounce') this.ballPhysics(gdt);
        if (this.phaseT > 1.1) {
          if (this.ending) this.finishRun(this.ending);
          else this.enterPresnap();
        }
        break;
      default:
        break;
    }
  }

  // Pressure (0-100) from the closest free rusher, and the slow-motion moment when one gets close
  pocketCheck() {
    const P = this.players, b = this.ball, qb = P[0];
    if (!(b.st === 'held' && b.c === 0)) { this.pressure = Math.max(0, this.pressure - 4); return; }
    let near = 1e9, close = 0;
    for (const i of this.cfg.rush) {
      const d = P[i];
      if (d.stun > 0) continue;
      const dd = Math.hypot(d.x - qb.x, d.y - qb.y);
      if (dd < 5) close++;
      if (d.eng < 0 && dd < near) near = dd;
    }
    this.pressure = Math.round(clamp((6.5 - near) / 5.5, 0, 1) * 70 + Math.min(30, close * 10));
    if (!this.slowUsed && near < this.cfg.trigger && this.liveT > 0.6) {
      this.slowUsed = true;
      this.slowT = this.slowLen = this.cfg.slow.len;
    }
    // ran past the line: not a pass anymore
    if (qb.x > this.lineX + 0.2) this.endRep('miss', 'PAST THE LINE', 0);
  }

  // The defense in training: rushers go straight for the quarterback, the rest sit out
  moveDefense(p, i, dt, keys, human, carrier, qbHolding) {
    if (p.hid) return this.steer(p, 0, 0, 0, dt);
    const P = this.players, b = this.ball;
    const engMul = p.eng >= 0 ? 0.15 : 1;
    if (b.st === 'held' && b.c === 0) {
      const wait = p.role === 'DL' ? 0 : p.role === 'LB' ? 0.15 : 0.25;
      if (this.liveT < wait) return this.steer(p, 0, 0, 0, dt);
      return this.seek(p, P[0].x, P[0].y, engMul, dt);
    }
    return this.steer(p, 0, 0, 0, dt); // ball's gone: pull up
  }

  moveOffense(p, i, dt, keys, human, carrier, qbHolding) {
    if (p.hid) return this.steer(p, 0, 0, 0, dt);
    return super.moveOffense(p, i, dt, keys, human, carrier, qbHolding);
  }

  // Step up into the pocket = steadier throws. Drift backward = wilder. Feet set in Sudden Death = a little steadier.
  missMul() {
    const qb = this.players[0];
    let m = 1;
    if (qb.vx > 1) m *= 0.7;
    else if (qb.vx < -1) m *= 1.5;
    if (this.slowT > 0) m *= 0.85;
    if (this.drill === 'sd' && Math.hypot(qb.vx, qb.vy) < 0.6) m *= 0.8;
    if (this.drill === 'blitz' && this.pressure > 60) m *= 1.15;
    return m;
  }

  // A pass counts when it comes down to chest height: inside a ring = points
  airCatch() {
    const b = this.ball;
    if (b.judged || b.vz > 0 || b.h > CATCH_H + 0.05) return false;
    b.judged = true;
    let hit = null, hd = 1e9;
    for (const t of this.targets) { const d = Math.hypot(b.x - t.x, b.y - t.y); if (d <= t.r && d < hd) { hd = d; hit = t; } }
    if (!hit) return false; // falls to the ground: a miss (passHitsGround)
    let pts = hit.pts;
    const bonus = [];
    if (hd <= hit.r * 0.4) { pts++; bonus.push('BULLSEYE'); }
    if (b.rushed) { pts++; bonus.push('UNDER PRESSURE'); }
    this.targets = this.targets.filter((t) => t !== hit);
    this.ball = { st: 'dead', c: -1, x: b.x, y: b.y, h: 0.3, vx: 0, vy: 0, vz: 0, tx: b.x, ty: b.y };
    this.endRep('hit', bonus.length ? bonus.join(' + ') : (hit.pts === 3 ? 'DEEP SHOT' : hit.pts === 2 ? 'NICE THROW' : 'ON TARGET'), pts, hit);
    return true;
  }

  // The engine's end of a play, turned into the end of a rep
  endPlay(r) {
    if (this.phase !== 'live') return;
    if (r.type === 'tackle' && (r.sack || this.ball.c === 0)) return this.endRep('sack', 'SACKED!', 0);
    if (r.type === 'inc') return this.endRep('miss', 'MISSED', 0);
    return this.endRep('miss', 'NO GOOD', 0);
  }

  endRep(kind, txt, pts, ring = null) {
    if (this.phase !== 'live') return;
    this.aim = null;
    this.slowT = 0;
    this.setPhase('dead');
    if (kind === 'hit') {
      this.score.A += pts;
      this.hits++;
      this.lastAt = this.elapsed;
      this.banner(`+${pts}`, txt, 1.1);
      this.feed = { t: 1.2, txt, pts, x: ring ? ring.x : 0, y: ring ? ring.y : 0 };
    } else if (kind === 'sack') {
      this.sacks++;
      if (this.drill === 'sd') { this.ending = 'SACKED!'; this.banner('SACKED!', 'SUDDEN DEATH IS OVER', 1.3); }
      else { this.tleft = Math.max(0, this.tleft - this.cfg.sackPen); this.banner('SACKED!', `-${this.cfg.sackPen} SECONDS`, 1.1); }
    } else {
      this.misses++;
      if (this.drill === 'sd') { this.ending = txt; this.banner(txt, 'SUDDEN DEATH IS OVER', 1.3); }
      else this.banner(txt, '', 0.9);
    }
  }

  finishRun(why) {
    if (this.over) return;
    this.endWhy = why;
    this.over = true;
    this.slowT = 0;
    this.setPhase('final');
    this.banner(why, `SCORE ${this.score.A}`, 3);
  }

  // Results for the end screen and the leaderboard
  result() {
    return { mode: this.drill, score: this.score.A, secs: Math.round(this.lastAt * 10) / 10, total: Math.round(this.elapsed * 10) / 10,
      hits: this.hits, sacks: this.sacks, misses: this.misses, reps: this.reps, why: this.endWhy };
  }

  snapshot() {
    const s = super.snapshot();
    s.rt = null;
    s.tg = 200;
    s.hid = this.players.map((p, i) => (p.hid ? i : -1)).filter((i) => i >= 0);
    s.dr = {
      m: this.drill,
      sc: this.score.A,
      tl: this.cfg.time ? Math.ceil(this.tleft * 10) / 10 : null,
      el: r2(this.elapsed),
      cd: this.phase === 'presnap' && this.reps === 0 ? Math.max(0, Math.ceil(this.hold - this.phaseT)) : 0,
      pr: this.pressure,
      fx: r2(this.slowFx()),
      rs: this.cfg.rush,
      tg: this.targets.map((t) => [r2(t.x), r2(t.y), t.r, t.pts, r2(Math.max(0, 1 - t.age / t.life)), t.id]),
      hits: this.hits, sacks: this.sacks, reps: this.reps,
      fd: this.feed ? { t: r2(this.feed.t), txt: this.feed.txt, pts: this.feed.pts, x: r2(this.feed.x), y: r2(this.feed.y) } : null,
    };
    return s;
  }
}

export { FIELD_W };
