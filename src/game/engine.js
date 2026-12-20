// Authoritative football simulation. Runs on the host (or locally vs AI).
// Field coordinates are in yards. The offense always attacks to the right:
// offense goal line at x=10, opponent goal line at x=110, y from 0 to 53.33.
import { HALF_SECONDS, PLAY_CLOCK, TIMEOUTS, OT_SECONDS, OT_TIMEOUTS } from '../constants.js';
import { CHAOS, CHAOS_ORDER } from './weather.js';
export { CHAOS_ORDER };

export const FIELD_W = 120;
export const FIELD_H = 53.33;
export const CY = FIELD_H / 2;

const rand = (a, b) => a + Math.random() * (b - a);
// Touchdown celebrations: the scorer's player has 5 seconds to pick an emote from their wheel; the emote plays for EMOTE_TIME
// Defenders who dive within this many seconds of the snap get stopped by the offensive line
export const EARLY_DIVE = 1.5;
export const CELEB_PICK_TIME = 5;
export const FOURTH_PICK_TIME = 15; // seconds to make the 4th down call (the game clock is stopped meanwhile)
export const EMOTE_TIME = 3.2;
export const FREE_EMOTES = ['spike', 'flex'];
const CPU_EMOTES = ['spike', 'flex', '67', 'griddy', 'takel', 'reindeer', 'shuffle', 'worm'];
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
const REROLLS = 3; // NEW PLAY presses per down

const SPEEDS = { QB: 6.0, RB: 8.0, WR: 7.4, OL: 5.2, DL: 5.5, LB: 6.6, CB: 7.1, S: 7.0 };
const MAX_THROW = 51; // extra yards beyond the 4-yard minimum
const HUMAN_DEF_SPEED = 7.1;
const CARRY_MUL = 0.95;   // ball carriers run a bit slower than empty-handed
const RB_CARRY_MUL = 1.0; // ...except the running back behind the line of scrimmage
const RB_ACCEL = 6.5;     // where he also has quicker feet (past the line he runs like a WR)

// Ball physics (yards, seconds)
const GRAVITY = 10.7;     // 9.8 m/s²
const RELEASE_H = 2.0;    // the QB lets go of the ball about 6 ft up
const DOUBLE_COVER = 3;     // 2+ defenders this close (yards) to the receiver = double coverage
const DC_CATCH = 0.10, DC_PICK = 0.15; // double coverage: 10% caught, 15% picked off, 75% knocked down
const CATCH_H = 1.4;      // passes are aimed to arrive about chest high
const REACH = 2.6;        // highest a standing player can catch (~8 ft)
const JUMP_REACH = 3.4;   // ...and a jumping one
const FUMBLE_TIMEOUT = 7; // a loose ball nobody can grab is blown dead after this long
const PURSUIT_MUL = 1.03; // defenders close fast once someone has the ball

// Human-controlled movement
const JOG_MUL = 0.9;      // speed without sprint
const SPRINT_MUL = 1.13;  // speed while holding Shift
const DIAG_MUL = 0.88;    // moving diagonally is slower than straight
const HUMAN_ACCEL = 4.5;  // lower = more momentum (AI players use 9)
const SPRINT_DRAIN = 0.42; // full bar lasts about 2.4 s
const SPRINT_REGEN = 0.16; // per second while not sprinting during a play
const SPRINT_REGEN_DEAD = 0.4; // per second between plays

// Contested catches and the "Click for the Ball!" battle
const BATTLE_COUNTDOWN = 3; // "3, 2, 1" before clicks count
const BATTLE_CLICK = 3;     // seconds of clicking
const KICK_GREEN = 0.18;  // width of the green zone on the kick bar
const ONSIDE_CHANCE = 0.05; // onside kicks (2nd half only) are recovered about 1 time in 20
const TWO_PT_LOS = 97;      // 2-point tries are one play from the 3-yard line
const KO_SPOT = 35;
const HURDLE_OK = 0.07;    // hurdles work about 1 time in 15 (maybe once a half)
const KPOW_SPEED = 0.8;    // kick power bar: trips up (or down) per second
const KPOW_WAIT = 6;       // seconds to pick the power before a weak kick goes off         // kickoffs are from the kicking team's 35
const KICK_WIND = 0.35;     // kickoffs feel the wind less than passes (they're in the air longer)
const PUNT_MUFF = 0.05;     // how often a returner drops a punt he tries to catch (a live ball either team can grab)
export const WHEEL_TIME = 5.2; // seconds the weather wheel spins before the coin toss
export const WX_VOTE_TIME = 8;  // seconds both players get to vote on switching the weather to clear
export const FUM_VOTE_TIME = 8; // seconds both players get to pick the fumble chance (2%, 1% or none)
export const FUM_CHOICES = [2, 1, 0];

// Weather (picked by the wheel at the start of every game). spd = everyone's speed,
// fum = fumble chance, miss = how far throws miss, green = width of the kick bar's green zone.
export const WEATHER = {
  clear: { name: 'CLEAR', spd: 1, fum: 1, miss: 1, green: 1, fx: {} },
  rain: { name: 'RAIN', spd: 0.96, fum: 1.7, miss: 1.3, green: 0.9, fx: { rain: 190, tint: 'rgba(15,25,45,0.18)' } },
  snow: { name: 'SNOW', spd: 0.9, fum: 1.25, miss: 1.15, green: 0.9, fx: { snow: 150, tint: 'rgba(230,240,255,0.14)' } },
  wind: { name: 'WIND', spd: 1, fum: 1, miss: 1.1, green: 0.75, wind: [2.4, 3.6], fx: { streak: 40 } },
  fog: { name: 'FOG', spd: 1, fum: 1, miss: 1, green: 1, fx: { fog: 0.9 } },
  ...CHAOS, // Weather Chaos mode (weather.js)
};
export const WEATHER_ORDER = ['clear', 'rain', 'snow', 'wind', 'fog'];

// Computer difficulty. spd = AI players' speed, miss = AI throw accuracy (higher = worse),
// react = AI coverage reaction, click = AI clicks per second in ball battles,
// brk = chance your runner breaks an AI tackle, kick = AI kicking accuracy bonus.
export const AI_LEVELS = {
  // dive = diving tackles per second when close, jump = chance to leap for a pass, smart = follows the go-for-2 chart
  // read = chance the computer notices you keep calling the same thing
  // bust = chance per play that one AI defender blows his coverage (bites on a fake, reacts very late)
  // eat = chance the QB just takes the sack when a rusher is on him and nobody is open,
  // sep = extra yards of space the computer's cornerbacks give your wide receivers
  // early = chance he sees a rusher break free and gets the ball out early to someone open
  easy: { spd: 0.86, miss: 2.3, react: 0.55, click: [3, 4.4], brk: 0.1, kick: -0.3, dive: 0.7, jump: 0.35, smart: 0.5, read: 0.4, bust: 0.3, eat: 0.5, early: 0.3, sep: 2 },
  medium: { spd: 1, miss: 1, react: 1, click: [5.2, 7.2], brk: 0.04, kick: 0, dive: 1.6, jump: 0.7, smart: 0.85, read: 0.75, bust: 0.2, eat: 0.3, early: 0.5, sep: 1.5 },
  hard: { spd: 1.03, miss: 0.75, react: 1.2, click: [6.6, 8.2], brk: 0.02, kick: 0.05, dive: 1.9, jump: 0.75, smart: 0.9, read: 0.85, bust: 0.15, eat: 0.2, early: 0.65, sep: 1 },
  // Insane (normal games only): faster than you, nearly perfect throws, reads everything, never blows a coverage
  insane: { spd: 1.12, miss: 0.35, react: 1.55, click: [8.6, 10.2], brk: 0, kick: 0.12, dive: 2.6, jump: 0.97, smart: 1, read: 1, bust: 0, eat: 0.1, early: 0.8, sep: 0.5 },
};

export const otName = (half) => (half <= 3 ? 'OT' : `${half - 2}OT`);

export class Game {
  constructor({ teams, aiSide = null, aiLevel = 'medium', weather = null, showdown = false, chaos = false, ratings = null }) {
    this.teams = teams; // { A: {name, color}, B: {name, color} }
    // Dynasty: how good each team's players are, 0..1 per position group (null = everyone average)
    // { A: { QB, RB, WR, OL, DL, LB, DB, K } }
    this.ratings = ratings;
    this.aiSide = aiSide;
    this.lv = AI_LEVELS[aiLevel] || AI_LEVELS.medium;
    this.aiLevel = AI_LEVELS[aiLevel] ? aiLevel : 'medium';
    // The weather wheel: picked now, revealed by the spinning wheel before the coin toss
    // Weather Chaos mode spins the big wheel (about 50 weathers) instead of the normal 5
    this.chaos = !!chaos;
    const wheel = this.chaos ? CHAOS_ORDER : WEATHER_ORDER;
    this.weather = WEATHER[weather] ? weather : wheel[Math.floor(Math.random() * wheel.length)];
    this.wx = WEATHER[this.weather];
    // Wind blows one way all game (yards/s² on the ball, in team A's direction of attack)
    const wr = this.wx.wind;
    this.wind = wr ? { x: (Math.random() < 0.5 ? -1 : 1) * rand(wr[0], wr[1]), y: rand(-0.8, 0.8) } : null;
    this.wt = 0; // game time, for gusty winds
    this.fumPct = 2;     // fumble chance picked by the vote before the coin toss (2 = normal, 1 = half, 0 = none)
    this.caller = 'A';
    this.phase = 'weather';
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
    this.ctrlRec = -1;      // receiver the offense steers with the pass in the air (Q after the throw)
    this.recRank = -1;
    this.aim = null;
    this.playType = null;
    this.liveT = 0;
    this.next = null;
    this.over = false;
    this.ai = { t: 0, plan: null, throwAt: 0 };
    this.cel = null;        // touchdown celebration: { i: scorer, side, em: emote or null, t }
    // Game stats for badges (per team)
    const st0 = () => ({ fgs: 0, ints: 0, tds: 0, longTd: 0, pick6: 0, twoPt: 0, fgLong: 0, hurdles: 0, hurdled: 0, spins: 0, celebrated: 0, maxBehind: 0 });
    this.gstats = { A: st0(), B: st0() };
    this.timeouts = { A: TIMEOUTS, B: TIMEOUTS };
    this.runClock = false;  // clock keeps running between plays
    this.stamina = { A: 1, B: 1 };
    this.sprinting = { A: false, B: false };
    this.battle = null;     // "Click for the Ball!" tug of war
    this.kick = null;       // field goal / extra point timing bar
    this.kickId = 0;
    this.ret = false;       // interception return in progress
    this.retOut = false;    // the returner has carried it out of his own end zone (going down back in it = safety)
    this.conv = false;      // a 2-point try is being played
    this.convTeam = null;   // who is choosing: kick or go for 2
    this.kickTeam = null;   // who is choosing: kickoff or onside kick (2nd half)
    this.ko = false;        // a kickoff (kick + return) is being played
    this.punt = false;      // ...and it's a punt (same kick + return flow, from the line of scrimmage)
    this.ctrlKick = -1;     // kicking team player the human controls on a kickoff
    this.koT = 0;
    // Overtime (half 3 = OT, 4 = 2OT, ...). NFL playoff rules: both teams get the ball once,
    // then the next score wins. otDone = that team's first OT possession is over.
    this.showdown = !!showdown; // OT Showdown mode: the whole game is overtime
    this.otDone = { A: false, B: false };
    this.otHas = null;          // team that has the ball on a real possession (not a kickoff)
    this.otSafety = false;
    if (this.showdown) { this.half = 3; this.clock = OT_SECONDS; this.timeouts = { A: OT_TIMEOUTS, B: OT_TIMEOUTS }; }
  }

  // Wind along the field in the current offense's direction of attack
  // Gusty weathers: the wind swells and dies down every few seconds
  gustMul() { return this.wx.gust ? 0.45 + 0.75 * (0.5 + 0.5 * Math.sin(this.wt * 1.3) * Math.sin(this.wt * 0.47 + 1)) : 1; }
  windX() { return this.wind ? this.wind.x * this.gustMul() * (this.offense === 'A' ? 1 : -1) : 0; }

  get defense() { return this.offense === 'A' ? 'B' : 'A'; }
  // Count a stat for the team a player is on
  statAdd(p, key, n = 1) {
    const side = p.team === 'O' ? this.offense : this.defense;
    this.gstats[side][key] = (this.gstats[side][key] || 0) + n;
  }
  statMax(side, key, v) { if (v > this.gstats[side][key]) this.gstats[side][key] = v; }
  isAI(side) { return this.aiSide === side; }
  other(side) { return side === 'A' ? 'B' : 'A'; }

  banner(text, sub = '', t = 1.8) { this.msg = text; this.sub = sub; this.msgT = t; }

  // ---------------------------------------------------------------- main step
  step(dt, input) {
    const inA = input.A || { keys: {}, intents: [] };
    const inB = input.B || { keys: {}, intents: [] };
    const inp = { A: inA, B: inB };
    this.statMax('A', 'maxBehind', this.score.B - this.score.A);
    this.statMax('B', 'maxBehind', this.score.A - this.score.B);
    this.phaseT += dt;
    this.wt += dt;
    if (this.msgT > 0) this.msgT -= dt;

    const O = this.offense, D = this.defense;
    const between = this.phase === 'dead' || this.phase === 'presnap' || this.phase === 'fourth';
    if (between) {
      // Timeouts can only be called after a play has ended
      for (const side of ['A', 'B']) {
        for (const it of inp[side].intents) if (it.type === 'timeout') this.callTimeout(side);
        if (this.isAI(side)) this.aiTimeout(side);
      }
      for (const side of ['A', 'B']) { this.stamina[side] = Math.min(1, this.stamina[side] + dt * SPRINT_REGEN_DEAD); this.sprinting[side] = false; }
      // The game clock stops while the offense makes the 4th down call (it runs again after, if it was running)
      if (this.runClock && this.clock > 0 && this.phase !== 'fourth') {
        this.clock = Math.max(0, this.clock - dt);
        if (this.clock <= 0 && this.phase !== 'dead') return this.endPeriod();
      }
    }
    switch (this.phase) {
      case 'weather':
        // The weather wheel spins (drawn by the game screen), then the coin toss
        if (this.phaseT > WHEEL_TIME) {
          if (this.isClear()) { this.afterWeather(); break; }
          // Not clear: both players can vote to switch it to clear
          this.wxVote = { A: null, B: null };
          this.setPhase('wx_vote');
        }
        break;
      case 'wx_vote': {
        for (const side of ['A', 'B']) {
          for (const it of inp[side].intents) if (it.type === 'wxvote' && this.wxVote[side] === null) this.wxVote[side] = it.v === 'yes';
          if (this.isAI(side) && this.wxVote[side] === null && this.phaseT > 1.5) this.wxVote[side] = Math.random() < 0.5; // the computer agrees half the time
        }
        const { A, B } = this.wxVote;
        if (A && B) {
          const was = this.wx.name;
          this.weather = 'clear';
          this.wx = WEATHER.clear;
          this.wind = null;
          this.afterWeather(`BOTH PLAYERS AGREED · NO MORE ${was}`);
        } else if (A === false || B === false || this.phaseT > WX_VOTE_TIME) {
          this.afterWeather(A === false || B === false ? 'NOT BOTH PLAYERS AGREED' : 'NOT BOTH PLAYERS VOTED');
        }
        break;
      }
      case 'fum_vote': {
        // Each player picks 2%, 1% or no fumbles. Same pick = that; different picks = a coin flip between them.
        for (const side of ['A', 'B']) {
          for (const it of inp[side].intents) {
            const v = Number(it.v);
            if (it.type === 'fumvote' && this.fumVote[side] === null && FUM_CHOICES.includes(v)) this.fumVote[side] = v;
          }
          if (this.isAI(side) && this.fumVote[side] === null && this.phaseT > 1.5) this.fumVote[side] = FUM_CHOICES[Math.floor(Math.random() * 3)];
        }
        const { A, B } = this.fumVote;
        if ((A !== null && B !== null) || this.phaseT > FUM_VOTE_TIME) {
          const picks = [A, B].filter((v) => v !== null);
          this.fumPct = !picks.length ? 2 : picks[Math.floor(Math.random() * picks.length)];
          this.fumVote = null;
          this.afterFumVote();
        }
        break;
      }
      case 'ot_intro':
        // "OVERTIME" card, then a new coin toss
        if (this.phaseT > 4) this.setPhase('toss_call');
        break;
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
          // The team that starts on offense receives the opening kickoff
          this.startKickoff(this.other(this.firstOffense));
          this.banner('KICKOFF', `${this.teams[this.other(this.firstOffense)].name.toUpperCase()} KICKS TO ${this.teams[this.firstOffense].name.toUpperCase()}`, 1.6);
        }
        break;
      }
      case 'presnap': {
        this.playClock -= dt;
        for (const it of inp[D].intents) if (it.type === 'cycle') this.cycleDef(); else if (it.type === 'pick') this.pickDef(it.i);
        for (const it of inp[O].intents) {
          if (this.phase !== 'presnap') break;
          if (it.type === 'handoff') this.snap('run');
          else if (it.type === 'aimStart') { this.snap('pass'); this.aim = { power: 0, dy: 0 }; }
          else if (it.type === 'snap') this.snap('pass');
          else if (it.type === 'newplay') this.newPlay();
          else if (it.type === 'kneel' && !this.conv) this.kneel();
          else if (it.type === 'fgnow' && !this.conv && this.canFG()) this.fourthChoice('fg'); // kick it on any down
        }
        if (this.phase === 'presnap' && this.isAI(O)) {
          // Ahead late with the clock able to run out: let the play clock drain, then kneel
          if (this.aiShouldKneel()) { if (this.playClock < 1.2) this.kneel(); }
          else if (this.phaseT > 1.4) this.snap(Math.random() < 0.42 ? 'run' : 'pass');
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
        if (this.ret) this.updateReturn(dt, inp);
        else this.updateLive(dt, inp);
        break;
      case 'battle':
        this.updateBattle(dt, inp);
        break;
      case 'kick':
        this.updateKick(dt, inp);
        break;
      case 'dead':
        for (const p of this.players) {
          if (p.fallT > 0) p.fallT += dt;
          const k = Math.max(0, 1 - dt * 4);
          p.vx *= k; p.vy *= k;
          p.x += p.vx * dt; p.y += p.vy * dt;
        }
        if (this.ball.st === 'bounce') this.ballPhysics(dt); // incomplete pass bouncing away
        // Out of time: no waiting for the pause after the play, the half ends now
        // (afterPlay still runs the overtime check and an untimed try after a touchdown)
        if (this.phaseT > (this.deadHold || 1.8) || this.clock <= 0) this.afterPlay();
        break;
      case 'fourth': {
        let choice = null;
        for (const it of inp[O].intents) if (it.type === 'fourth') choice = it.v;
        if (this.isAI(O) && this.phaseT > 1.2) choice = this.aiFourth();
        // No call in time: the computer makes it for you
        const auto = !choice && this.phaseT > FOURTH_PICK_TIME;
        if (auto) choice = this.aiFourth();
        if (choice) this.fourthChoice(choice);
        if (auto) { this.sub = 'TIME RAN OUT: THE COMPUTER MADE THE CALL'; this.msgT = Math.max(this.msgT, 1.8); }
        break;
      }
      case 'celebrate': {
        // The scorer picks an emote from the wheel (5 seconds), then it plays; no pick = no celebration
        const c = this.cel;
        const allowed = (this.teams[c.side].em && this.teams[c.side].em.length ? this.teams[c.side].em : FREE_EMOTES);
        if (!c.em) {
          for (const it of inp[c.side].intents) if (it.type === 'emote' && allowed.includes(it.v)) c.em = it.v;
          if (!c.em && this.isAI(c.side) && this.phaseT > 1.2) c.em = CPU_EMOTES[Math.floor(Math.random() * CPU_EMOTES.length)];
          if (c.em) { c.t = 0; this.gstats[c.side].celebrated++; }
          else if (this.phaseT > CELEB_PICK_TIME) { this.cel = null; this.setPhase('convert'); }
        } else {
          c.t += dt;
          if (c.t > EMOTE_TIME) { this.cel = null; this.setPhase('convert'); }
        }
        break;
      }
      case 'convert': {
        // After a touchdown: kick the extra point (+1) or go for 2 (one play from the 3)
        const side = this.convTeam;
        let choice = null;
        for (const it of inp[side].intents) if (it.type === 'convert') choice = it.v;
        if (this.isAI(side) && this.phaseT > 1.2) choice = this.aiConvert(side);
        if (choice === 'kick') this.startKick('pat', side);
        else if (choice === 'two') this.startTwoPoint(side);
        break;
      }
      case 'kickoff': {
        // 2nd half, after a score: normal kickoff or a risky onside kick
        const side = this.kickTeam;
        let choice = null;
        for (const it of inp[side].intents) if (it.type === 'kickoff') choice = it.v;
        if (this.isAI(side) && this.phaseT > 1.2) choice = this.aiKickoff(side);
        if (choice === 'kick' || choice === 'onside') this.kickOff(side, choice === 'onside');
        break;
      }
      case 'halftime':
        if (this.phaseT > 3.5) {
          this.half = 2;
          this.clock = HALF_SECONDS;
          this.runClock = false;
          this.timeouts = { A: TIMEOUTS, B: TIMEOUTS };
          // The other team receives to start the 2nd half
          this.startKickoff(this.firstOffense);
          this.banner('2ND HALF', `${this.teams[this.other(this.firstOffense)].name.toUpperCase()} RECEIVES THE KICKOFF`, 1.8);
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
    this.ret = false;
    this.ko = false;
    this.punt = false;
    this.ctrlKick = -1;
    this.battle = null;
    this.kick = null;
    this.playClock = PLAY_CLOCK;
    this.playType = null;
    this.aim = null;
    this.liveT = 0;
    this.deadHold = 1.8;
    const L = 10 + this.los;
    this.lineX = L;
    const mk = (team, role, x, y) => ({
      team, role, x, y, vx: 0, vy: 0, spd: SPEEDS[role],
      stun: 0, eng: -1, engT: 0, shed: 0, assign: null, route: null, wp: 0, settle: false, fdir: null, freeT: 0, settleT: 0, blitz: false,
      dive: 0, dove: false, jump: 0, jumped: false, blk: 0, blkCd: 0,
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
    this.assignRoutes();
    this.rerolls = REROLLS;
    this.ball = { st: 'held', c: 0, x: L - 4, y: CY, h: 0 };
    this.ai = { t: 0, plan: null, throwAt: rand(1.3, 2.4) };
    // One linebacker blitzes on some plays
    if (Math.random() < 0.3) this.players[Math.random() < 0.5 ? 9 : 10].blitz = true;
    this.callCoverage();
    this.readHabits();
    this.cycleRank = -1;
    this.cycleAt = -9;
    if (this.down === 4 && this.phase === 'presnap') { /* going for it */ }
  }

  // ---------------------------------------------------------------- the computer learns your habits
  // It remembers your last plays (run or pass, and who you threw to). Call the same thing 3 times
  // in a row (or 4 of your last 5) and it starts expecting it: it reacts faster if you do it again,
  // but it gets fooled if you switch it up. Throw to the same receiver 3 times and the safety shadows him.
  readHabits() {
    this.expect = null; this.readRun = false; this.slowRun = false;
    const O = this.offense;
    if (!this.aiSide || this.isAI(O) || !this.isAI(this.defense)) return;
    const h = (this.habit && this.habit[O]) || [];
    const last = h.slice(-5).map((x) => x.t);
    let guess = null;
    for (const k of ['run', 'pass']) {
      const in3 = last.slice(-3).length === 3 && last.slice(-3).every((x) => x === k);
      if (in3 || last.filter((x) => x === k).length >= 4) guess = k;
    }
    if (guess && Math.random() < this.lv.read) this.expect = guess;
    // A favorite receiver: the deep safety follows him
    const tg = h.filter((x) => x.t === 'pass' && x.r != null).slice(-3).map((x) => x.r);
    if (tg.length === 3 && tg[0] === tg[1] && tg[1] === tg[2] && Math.random() < this.lv.read) {
      this.players[13].cov = { kind: 'man', man: tg[0], shade: 0, cushion: rand(1, 2.2), react: rand(5, 7) * this.lv.react };
    }
  }

  // Random routes for both receivers and the running back.
  // When re-rolling (NEW PLAY), each receiver gets a different route than before.
  assignRoutes(reroll = false) {
    for (const i of [2, 3]) {
      const p = this.players[i];
      const choices = reroll ? ROUTE_NAMES.filter((n) => n !== p.routeName) : ROUTE_NAMES;
      const name = choices[Math.floor(Math.random() * choices.length)];
      p.routeName = name;
      p.route = this.buildRoute(p, ROUTES[name].pts);
      p.settle = !!ROUTES[name].settle;
    }
    const rb = this.players[1];
    const prev = rb.route ? Math.sign(rb.route[0][1] - rb.y) : 0;
    const side = reroll && prev ? -prev : Math.random() < 0.5 ? -1 : 1;
    rb.route = [[rb.x + 1, rb.y + side * 3], [rb.x + 5, rb.y + side * 11], [rb.x + 14, rb.y + side * 13]].map(([x, y]) => [x, clamp(y, 1.5, FIELD_H - 1.5)]);
    rb.routeName = 'flat';
  }

  // NEW PLAY button: the offense swaps in new routes before the snap (a few times per down)
  newPlay() {
    if (this.phase !== 'presnap' || this.rerolls <= 0) return;
    this.rerolls--;
    this.assignRoutes(true);
  }

  buildRoute(p, pts) {
    const inSign = p.y < CY ? 1 : -1;
    return pts.map(([f, c]) => [Math.min(p.x + f, 119), clamp(p.y + c * inSign, 1.5, FIELD_H - 1.5)]);
  }

  // Kneel (F): the QB takes the snap and goes down right away. Loses a yard, but the clock keeps running.
  kneel() {
    this.expect = null; // a kneel isn't a real play call
    this.snap('pass');
    if (this.habit && !this.isAI(this.offense)) this.habit[this.offense].pop();
    this.kneelT = 1.2;
    this.banner('QB KNEEL', 'RUNNING OUT THE CLOCK', 1.2);
  }

  // Computer: kneel when it's ahead in the 2nd half and kneeling on every down left runs out the clock.
  // Each kneel that isn't the last burns about 17 seconds (kneel + pause + play clock); each timeout
  // the other team still has gives that time back.
  aiShouldKneel() {
    if (this.half !== 2 || this.conv) return false;
    const O = this.offense, D = this.defense;
    if (this.score[O] <= this.score[D]) return false;
    const kneelsLeft = 5 - this.down;
    return this.clock <= (kneelsLeft - 1 - this.timeouts[D]) * 17 + 2.5;
  }

  snap(type) {
    this.kneelT = 0;
    this.setPhase('live');
    this.playType = type;
    if (!this.isAI(this.offense)) {
      if (!this.habit) this.habit = { A: [], B: [] };
      const hb = this.habit[this.offense];
      hb.push({ t: type, r: null });
      if (hb.length > 8) hb.shift();
    }
    if (this.expect) {
      const P = this.players;
      if (this.expect === type) {
        if (type === 'run') this.readRun = true;   // linebackers and safety fly to the ball right away
        else for (let j = 9; j < 14; j++) if (P[j].cov) { P[j].cov.react *= 1.35; if (P[j].cov.cushion != null) P[j].cov.cushion *= 0.7; }
      } else if (type === 'pass') {
        for (let j = 9; j < 14; j++) if (P[j].cov) P[j].cov.react *= 0.7; // they bit on the run fake
      } else this.slowRun = true;                  // they dropped back for the pass
    }
    this.liveT = 0;
    this.thrown = false;
    this.fumbled = false;
    this.looseCtl = -1;
    this.ctrlRec = -1;
    this.recRank = -1;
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
    if (!this.conv) this.clock = Math.max(0, this.clock - dt); // tries are untimed
    this.liveT += dt;
    if (this.kneelT > 0) {
      // QB kneel: everyone eases up, then the ball is down a yard behind the line
      this.kneelT -= dt;
      for (const p of this.players) { p.vx *= 0.8; p.vy *= 0.8; p.x += p.vx * dt; p.y += p.vy * dt; }
      if (this.kneelT <= 0) { this.kneelT = 0; return this.endPlay({ type: 'tackle', x: this.lineX - 1, kneel: true }); }
      return;
    }
    this.sprinting = { A: false, B: false };

    if (oHuman) for (const it of oIn.intents) this.offenseIntent(it);
    if (dHuman) for (const it of dIn.intents) if (it.type === 'cycle') this.cycleDef(); else if (it.type === 'pick') this.pickDef(it.i);
    if (!dHuman) this.ctrlDef = -1;
    if (oHuman) for (const it of oIn.intents) if (it.type === 'e') this.pressE(O, oIn.keys || {});
    if (dHuman) for (const it of dIn.intents) if (it.type === 'e') this.pressE(D, dIn.keys || {});
    if (oHuman && this.ball.st === 'held' && this.ball.c < 7) {
      const c = this.players[this.ball.c];
      const inPocket = this.ball.c === 0 && c.x <= this.lineX + 0.2;
      for (const it of oIn.intents) if (it.type === 'juke' && !inPocket) this.startJuke(c, it.v, 1);
    }
    if (!oHuman) this.aiOffense(dt);
    if (this.phase !== 'live') return;
    if (!oHuman || !dHuman) this.aiDiveJump(dt, !oHuman, !dHuman);

    const P = this.players;
    const b = this.ball;
    const carrier = b.st === 'held' ? P[b.c] : null;
    const qbHolding = carrier && b.c === 0 && !this.fumbled && P[0].x <= this.lineX + 0.2;
    const loose = b.st === 'loose';
    if (loose) this.pickLooseControl(oHuman, dHuman);
    if (carrier && b.c === 0 && P[0].x > this.lineX + 0.2) this.aim = null; // crossed the line: now a runner

    let diveDown = false;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.shed > 0) p.shed -= dt;
      if (p.jump > 0) p.jump -= dt;
      if (p.jukeCd > 0) p.jukeCd -= dt;
      if (p.risk > 0) p.risk -= dt;
      if (p.juke && this.stepJuke(p, dt)) continue;
      if (this.stepDive(p, dt)) { if (p.dive <= 0 && carrier === p) diveDown = true; continue; }
      if (p.stun > 0) { p.stun -= dt; this.steer(p, 0, 0, 0, dt); continue; }
      if (loose) { this.moveLoose(p, i, dt, oIn.keys || {}, dIn.keys || {}, oHuman, dHuman); continue; }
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
      // The carrier's dive ends: he's down where he lands
      if (diveDown) return this.endPlay({ type: 'tackle', x: carrier.x, dive: true, slide: !!carrier.slide });
      // Tackles (a diving defender reaches farther and can't be shrugged off)
      for (let i = 7; i < 14; i++) {
        const d = P[i];
        if (d.stun > 0 || d.eng >= 0) continue;
        if (dist(d, carrier) < (d.dive > 0 ? 1.5 : 0.85)) {
          if (this.jukeDodge(carrier, d)) continue;
          const vsAI = this.isAI(this.defense) && !this.isAI(this.offense);
          const breakChance = (d.dive > 0 ? 0 : b.c === 0 ? 0.02 : (i === this.ctrlDef ? 0.03 : vsAI ? this.lv.brk : 0.04)) * this.breakMul(carrier, d);
          if (Math.random() < breakChance) {
            d.stun = 0.9;
            this.banner('BROKEN TACKLE!', '', 0.9);
            continue;
          }
          // Big hits can knock the ball loose: harder (faster closing speed) and diving hits more often,
          // and a quarterback hit while holding it in the pocket can be stripped
          const hit = Math.hypot(d.vx - carrier.vx, d.vy - carrier.vy);
          const sack = b.c === 0 && this.playType === 'pass' && carrier.x < this.lineX && !this.fumbled;
          let pf = 0.02 +Math.max(0, hit - 7) * 0.008 + (d.dive > 0 ? 0.025 : 0) + (sack ? 0.03 : 0);
          pf *= this.wx.fum; // wet or frozen balls are harder to hold on to
          if (this.ratings) pf *= 1.4 - 0.8 * this.pst(carrier, 'CAR'); // ball security
          // A hurdle leaves the ball out in the open: hits during or just after one jar it loose much more often
          const risky = carrier.risk > 0;
          if (risky) pf = pf * 3 + 0.04;
          const fm = this.fumPct / 2; // the fumble vote: 2% = normal, 1% = half as often, none = never
          if (fm > 0 && !carrier.slide && carrier.x < 110 && carrier.x > 10 && Math.random() < Math.min(pf, (risky ? 0.2 : 0.08) * this.wx.fum) * fm) return this.fumble(carrier, d);
          this.fallTogether(carrier, d);
          return this.endPlay({ type: 'tackle', x: carrier.x, sack });
        }
      }
    } else if (b.st === 'air') {
      b.ft += dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.vz -= GRAVITY * dt; b.h += b.vz * dt;
      if (this.wind) { b.vx += this.windX() * dt; b.vy += this.wind.y * dt; this.aimPoint(); } // the wind pushes it off course
      if (this.airCatch()) return;
      if (b.h <= 0) return this.passHitsGround();
    } else if (loose) {
      this.updateLoose(dt);
    }
  }

  // ---------------------------------------------------------------- ball physics
  // Where (and when) a ball in flight comes down to catching height: receivers and
  // defenders run to this spot, and the offense's target marker shows it.
  aimPoint() {
    const b = this.ball;
    const disc = b.vz * b.vz + 2 * GRAVITY * Math.max(0, b.h - CATCH_H);
    const t = Math.max(0.05, (b.vz + Math.sqrt(disc)) / GRAVITY);
    b.tx = clamp(b.x + b.vx * t, -2, FIELD_W + 2);
    b.ty = b.y + b.vy * t;
    b.T = b.ft + t;
  }

  // Gravity, odd football bounces and rolling. Shared by fumbles and incomplete passes.
  ballPhysics(dt) {
    const b = this.ball;
    b.vz -= GRAVITY * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.h += b.vz * dt;
    if (b.h > 0) return;
    b.h = 0;
    if (b.vz < -1.2) {
      // A football bounces off its points: it can kick off to either side
      b.vz = -b.vz * rand(0.3, 0.55);
      const turn = rand(-0.7, 0.7), keep = rand(0.5, 0.85);
      const c = Math.cos(turn), s = Math.sin(turn);
      [b.vx, b.vy] = [(b.vx * c - b.vy * s) * keep, (b.vx * s + b.vy * c) * keep];
    } else {
      b.vz = 0;
      const sp = Math.hypot(b.vx, b.vy);
      const k = sp > 0 ? Math.max(0, sp - 6 * dt) / sp : 0; // rolling slows it down
      b.vx *= k; b.vy *= k;
    }
  }

  // A pass in flight: anyone whose hands are where the ball is can try to catch it.
  // Returns true if the play changed (catch, interception or battle).
  // b.tried[i] = flight time when player i may try again (Infinity = it went past him).
  airCatch() {
    const P = this.players, b = this.ball;
    if (b.ft < 0.12 || b.h < 0.15) return false;
    const inReach = (i, extra = 0) => {
      const p = P[i];
      if (p.stun > 0 || p.dive > 0 || b.ft < (b.tried[i] || 0)) return Infinity;
      if (b.h > (p.jump > 0 ? JUMP_REACH + (this.ratings ? 0.6 * (this.pst(p, 'JMP') - 0.5) : 0) : REACH) + extra) return Infinity;
      return Math.hypot(p.x - b.x, p.y - b.y);
    };
    const armLen = (i) => (P[i].jump > 0 ? 1.15 : P[i].role === 'DL' || P[i].role === 'LB' ? 0.8 : 0.9);
    let rec = -1, rd = Infinity;
    for (const i of [1, 2, 3]) { const d = inReach(i); if (d < armLen(i) && d < rd) { rd = d; rec = i; } }
    let def = -1, dd = Infinity;
    for (let i = 7; i < 14; i++) { const d = inReach(i); if (d < armLen(i) && d < dd) { dd = d; def = i; } }
    if (rec < 0 && def < 0) return false;

    // A defender who gets there first catches it: he can reach the ball, he's at least as close
    // to it as the nearest receiver, and he's in front of that receiver (between him and the
    // throw), so the ball reaches him first. Linemen batting it at the line don't count.
    if (def >= 0 && b.ft >= 0.4) {
      const F = P[def];
      let near = -1, nd = Infinity;
      for (const i of [1, 2, 3]) { const d = Math.hypot(P[i].x - b.x, P[i].y - b.y); if (d < nd) { nd = d; near = i; } }
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const ahead = near < 0 || ((P[near].x - F.x) * b.vx + (P[near].y - F.y) * b.vy) / sp > 0.8;
      if (nd > 4 || (dd <= nd - 0.3 && ahead)) { this.startReturn(def); return true; }
    }
    // Double coverage: throwing it up between two defenders almost never works.
    // Rolled once per pass: 10% caught, 15% intercepted, 75% knocked to the ground.
    if (rec >= 0 && !b.dc) {
      const R = P[rec];
      const cov = [];
      for (let i = 7; i < 14; i++) if (P[i].stun <= 0 && Math.hypot(P[i].x - R.x, P[i].y - R.y) <= DOUBLE_COVER) cov.push(i);
      if (cov.length >= 2) {
        b.dc = true;
        const r = Math.random();
        if (r < DC_CATCH) { this.completeCatch(rec, 'CAUGHT IN DOUBLE COVERAGE!'); return true; }
        cov.sort((a, c) => Math.hypot(P[a].x - b.x, P[a].y - b.y) - Math.hypot(P[c].x - b.x, P[c].y - b.y));
        if (r < DC_CATCH + DC_PICK) { this.startReturn(cov[0]); return true; }
        this.knockDown(cov[0]);
        return false;
      }
    }
    // Nearest defender close enough to fight for it
    let fight = -1, fd = Infinity;
    for (let i = 7; i < 14; i++) { const d = inReach(i, 0.5); if (d < 2 && d < fd) { fd = d; fight = i; } }
    const cd = this.ctrlDef;
    if (rec >= 0 && cd >= 0 && !this.isAI(this.defense) && inReach(cd, 0.5) < 1.6) {
      this.startBattle(rec, cd);
      return true;
    }
    if (rec >= 0) {
      const R = P[rec];
      // Open receivers always hang on. In traffic it's about a coin flip.
      if (fight < 0) { this.completeCatch(rec, R.jump > 0 ? 'LEAPING CATCH!' : this.brokenUp ? 'CAUGHT THE DEFLECTION!' : 'CATCH!'); return true; }
      const speed = Math.hypot(b.vx, b.vy);
      let pc = 0.58 - Math.max(0, speed - 22) * 0.012; // a fastball is harder to hang on to in traffic
      if (R.jump > 0) pc += 0.15;
      if (P[fight].jump > 0) pc -= 0.1;
      if (this.ratings) pc += 0.24 * (this.pst(R, 'CTH') - 0.5) - 0.2 * (this.pst(P[fight], 'COV') - 0.5); // hands vs coverage
      if (Math.random() < pc) { this.completeCatch(rec, R.jump > 0 ? 'LEAPING CATCH!' : this.brokenUp ? 'CAUGHT THE DEFLECTION!' : 'CATCH!'); return true; }
      // Picks happen when the throw gives the defender a chance: he's undercutting the route
      // (between the QB and the receiver), the ball hangs in the air, or the QB threw under pressure
      const F = P[fight];
      let pick = 0.02;               // from behind he can only get lucky
      if (b.T > 1.6) pick += 0.02;
      if (F.jump > 0) pick += 0.03;
      if (this.ratings) pick *= 0.5 + this.pst(F, 'HND');
      if (Math.random() < pick) { this.startReturn(fight); return true; }
      this.breakUp(rec, fight);
      return false;
    }
    // Only a defender can get a hand on it. Linemen near the QB never pick it off.
    const D = P[def];
    let pi = b.ft < 0.4 ? 0 : D.role === 'CB' || D.role === 'S' ? 0.09 : D.role === 'LB' ? 0.055 : 0.02;
    if (pi && D.jump > 0) pi += 0.06;
    if (pi && this.brokenUp) pi += 0.08; // a tipped ball floating free is easy to pick off
    if (pi && b.rushed) pi += 0.04;
    if (Math.random() < pi) { this.startReturn(def); return true; }
    b.tried[def] = Infinity; // it sails just past his hands
    return false;
  }

  // A defender knocks the ball away from the receiver. It pops up nearby, so the
  // receiver (or anyone else) gets a second chance to catch it before it lands.
  breakUp(rec, defender) {
    const b = this.ball;
    if (this.brokenUp) {
      // Only one tip per play: a ball that was already knocked up is swatted to the turf this time
      for (let i = 0; i < this.players.length; i++) b.tried[i] = Infinity;
      b.vz = -Math.abs(b.vz) - 4;
      b.vx *= 0.3; b.vy *= 0.3;
      this.aimPoint();
      this.banner('KNOCKED DOWN!', '', 0.8);
      return;
    }
    this.brokenUp = true;
    b.tried[rec] = b.ft + 0.3;      // a moment to recover, then he can grab it again
    b.tried[defender] = b.ft + 0.3; // same for the defender who hit it
    b.vz = Math.max(b.vz * -0.3, 0) + rand(2.5, 4.5);
    b.vx = b.vx * rand(0.1, 0.3) + rand(-1, 1);
    b.vy = b.vy * rand(0.1, 0.3) + rand(-2, 2);
    this.aimPoint();
    this.banner('BROKEN UP', '', 0.7);
  }

  // Double coverage knockdown: the ball is slapped to the turf and nobody can catch it
  knockDown(defender) {
    const b = this.ball;
    this.brokenUp = true;
    for (let i = 0; i < this.players.length; i++) b.tried[i] = Infinity;
    const D = this.players[defender];
    b.vz = -Math.abs(b.vz) - 4;
    b.vx = b.vx * 0.15 + (b.x - D.x) * 2;
    b.vy = b.vy * 0.15 + (b.y - D.y) * 2;
    this.aimPoint();
    this.banner('KNOCKED DOWN!', 'DOUBLE COVERAGE', 1);
  }

  // Nobody caught it: incomplete. The ball bounces around while the whistle blows.
  passHitsGround() {
    const b = this.ball;
    const label = this.brokenUp ? 'BROKEN UP' : '';
    const ball = { ...b, st: 'bounce', h: 0, vz: Math.abs(b.vz) * 0.4, vx: b.vx * 0.55, vy: b.vy * 0.55 };
    this.endPlay({ type: 'inc', sub: label });
    this.ball = ball;
  }

  // ---------------------------------------------------------------- fumbles
  fumble(carrier, tackler) {
    const P = this.players;
    const from = this.ball.c;
    carrier.stun = 1.1; tackler.stun = 0.9; tackler.dive = 0; carrier.dive = 0;
    const a = Math.random() * Math.PI * 2, pop = rand(2, 5);
    this.ball = { st: 'loose', c: -1, from, x: carrier.x, y: carrier.y, h: 0.9,
      vx: carrier.vx * 0.5 + Math.cos(a) * pop, vy: carrier.vy * 0.5 + Math.sin(a) * pop, vz: rand(1.5, 3.5), lt: 0 };
    this.fumbled = true;
    this.thrown = true;
    this.aim = null;
    for (const p of P) { p.eng = -1; p.engT = 0; } // blocks break up: everyone goes for the ball
    this.looseCtl = -1;
    this.banner('FUMBLE!', 'GET THE BALL!', 1.4);
  }

  // Humans control whoever on their team is closest to the loose ball (defense can still press Q)
  pickLooseControl(oHuman, dHuman) {
    const P = this.players, b = this.ball;
    const nearest = (a, z) => {
      let best = -1, bd = Infinity;
      for (let i = a; i < z; i++) { if (P[i].stun > 0) continue; const d = Math.hypot(P[i].x - b.x, P[i].y - b.y); if (d < bd) { bd = d; best = i; } }
      return best;
    };
    if (oHuman) {
      const n = nearest(0, 7);
      // keep the same player unless someone else is clearly closer (no flickering)
      const cur = this.looseCtl >= 0 && P[this.looseCtl].stun <= 0 ? Math.hypot(P[this.looseCtl].x - b.x, P[this.looseCtl].y - b.y) : Infinity;
      if (n >= 0 && (cur === Infinity || Math.hypot(P[n].x - b.x, P[n].y - b.y) < cur - 2)) this.looseCtl = n;
    }
    if (dHuman && (this.ctrlDef < 0 || P[this.ctrlDef].stun > 0)) this.ctrlDef = nearest(7, 14);
  }

  moveLoose(p, i, dt, oKeys, dKeys, oHuman, dHuman) {
    const b = this.ball;
    const offense = p.team === 'O';
    if (offense ? (oHuman && i === this.looseCtl) : (dHuman && i === this.ctrlDef)) {
      const keys = offense ? oKeys : dKeys;
      const k = this.keysDir(keys);
      if (!offense) { const base = p.spd; p.spd = HUMAN_DEF_SPEED; this.humanSteer(p, this.defense, k.x, k.y, 1, keys, dt); p.spd = base; }
      else this.humanSteer(p, this.offense, k.x, k.y, 1, keys, dt);
      return;
    }
    // Everyone else scrambles for it, aiming a little ahead of where it is rolling
    this.seek(p, b.x + b.vx * 0.3, b.y + b.vy * 0.3, 1.05, dt);
  }

  updateLoose(dt) {
    const P = this.players, b = this.ball;
    b.lt += dt;
    this.ballPhysics(dt);
    // Out of bounds: the team that fumbled keeps it there (or it's a safety / touchback in an end zone)
    // A muffed punt that nobody gets (out of bounds, or it just sits there): the returning team's ball there
    if (b.muff && (b.y < 0 || b.y > FIELD_H || b.x < 0 || b.x > FIELD_W || b.lt > FUMBLE_TIMEOUT)) {
      this.retKind = 'punt';
      return this.endPlay({ type: 'retdown', x: clamp(b.x, 11, 115), oob: b.lt <= FUMBLE_TIMEOUT });
    }
    if (b.y < 0 || b.y > FIELD_H || b.x < 0 || b.x > FIELD_W) {
      if (b.x >= 110) return this.endPlay({ type: 'touchback' });
      return this.endPlay({ type: 'oob', x: clamp(b.x, 0, 109.5), fumble: true });
    }
    if (b.lt > FUMBLE_TIMEOUT) return this.endPlay({ type: 'tackle', x: clamp(b.x, 0, 109.5), fumble: true });
    if (b.h > 1.0 || b.lt < 0.25) return;
    // Closest player who can reach it tries to scoop it up
    let best = -1, bd = 0.75;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.stun > 0 || p.dive > 0) continue;
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0 || Math.random() > 1 - Math.exp(-dt * 10)) return;
    if (P[best].team === 'O') {
      // Offense gets it back: the play goes on with him as the runner
      this.ball = { st: 'held', c: best, x: P[best].x, y: P[best].y, h: 0.9 };
      this.looseCtl = -1;
      this.banner('FUMBLE!', 'OFFENSE RECOVERS!', 1.2);
      if (P[best].x >= 110) return this.endPlay({ type: 'td' });
    } else {
      this.startReturn(best, 'fumble');
    }
  }

  offenseIntent(it) {
    const b = this.ball, qb = this.players[0];
    const canThrow = b.st === 'held' && b.c === 0 && qb.x <= this.lineX + 0.2 && this.playType === 'pass' && !this.thrown;
    if (it.type === 'aimStart' && canThrow) this.aim = { power: 0, dy: 0 };
    else if (it.type === 'aim' && this.aim && canThrow) this.aim = { power: clamp(+it.power || 0, 0, 1), dy: clamp(+it.dy || 0, -50, 50) };
    else if (it.type === 'throw' && canThrow) {
      const power = clamp(+it.power || 0, 0, 1);
      if (power < 0.06) { this.aim = null; return; }
      this.throwBall(power, clamp(+it.dy || 0, -50, 50));
    } else if (it.type === 'aimCancel') this.aim = null;
    else if (it.type === 'cycle' && b.st === 'air' && this.thrown && !this.fumbled && !this.drill) this.cycleRec();
  }

  // Q with the pass in the air (only after the ball has left the QB's hand): take over the receiver
  // closest to where it will land; pressing again quickly steps to the next closest
  cycleRec() {
    const b = this.ball, P = this.players;
    const order = [2, 3, 1].filter((i) => P[i] && P[i].stun <= 0)
      .sort((x, y) => Math.hypot(P[x].x - b.tx, P[x].y - b.ty) - Math.hypot(P[y].x - b.tx, P[y].y - b.ty));
    if (!order.length) return;
    let rank;
    if (this.recRank >= 0 && this.liveT - this.recAt < 1.5) rank = this.recRank + 1;
    else rank = order[0] === this.ctrlRec ? 1 : 0;
    rank %= order.length;
    this.ctrlRec = order[rank];
    this.recRank = rank;
    this.recAt = this.liveT;
  }

  throwTarget(power, dy) {
    const qb = this.players[0];
    return {
      x: clamp(qb.x + 4 + power * this.maxThrow(), 0.5, FIELD_W - 0.5),
      y: clamp(qb.y + dy, 0.5, FIELD_H - 0.5),
    };
  }

  throwBall(power, dy) {
    const qb = this.players[0];
    const t = this.throwTarget(power, dy);
    // Nobody is perfectly accurate: long throws and throws under pressure miss by more
    const rushed = this.players.slice(7).some((p) => p.stun <= 0 && dist(p, qb) < 3); // 7-13 = defense
    const skill = this.wx.miss * (this.isAI(this.offense) ? this.lv.miss : 1) * (this.ratings ? 1.3 - 0.6 * this.stat(this.offense, 'QB', 'ACC') : 1);
    const miss = (0.3 + Math.hypot(t.x - qb.x, t.y - qb.y) * 0.035 + (rushed ? 1.5 : 0)) * skill * Math.sqrt(Math.random())
      * (this.missMul ? this.missMul() : 1); // training: stepping up / drifting back changes accuracy
    const ang = Math.random() * Math.PI * 2;
    t.x = clamp(t.x + Math.cos(ang) * miss, 0.5, FIELD_W - 0.5);
    t.y += Math.sin(ang) * miss; // may sail out of bounds
    const len = Math.hypot(t.x - qb.x, t.y - qb.y);
    // A real arc: the ball leaves the QB's hand, rises and falls with gravity, and arrives at the
    // target about chest high. Short throws are fast and flat; long ones go high and take longer.
    const T = 0.2 + len / (24 * (this.ratings ? 0.92 + 0.16 * this.stat(this.offense, 'QB', 'THP') : 1)); // a strong arm throws it faster
    const vz = (CATCH_H - RELEASE_H + 0.5 * GRAVITY * T * T) / T;
    this.ball = { st: 'air', c: -1, x: qb.x, y: qb.y, h: RELEASE_H, vx: (t.x - qb.x) / T, vy: (t.y - qb.y) / T, vz,
      tx: t.x, ty: t.y, ft: 0, T, tried: {}, rushed };
    this.brokenUp = false;
    this.aim = null;
    this.thrown = true;
    if (this.habit && !this.isAI(this.offense)) {
      const hb = this.habit[this.offense], last = hb[hb.length - 1];
      if (last && last.t === 'pass') {
        let r = null, rd = 1e9;
        for (const i of [1, 2, 3]) { const d = Math.hypot(this.players[i].x - t.x, this.players[i].y - t.y); if (d < rd) { rd = d; r = i; } }
        last.r = rd < 6 ? r : null;
      }
    }
  }

  completeCatch(i, label) {
    const P = this.players;
    this.ball = { st: 'held', c: i, x: P[i].x, y: P[i].y, h: 0.9 };
    this.battle = null;
    this.banner(label, '', 0.8);
    if (this.phase !== 'live') this.setPhase('live');
    if (P[i].x >= 110) return this.endPlay({ type: 'td' });
  }

  // ---------------------------------------------------------------- ball battle
  // 3-second countdown, then 3 seconds of clicking. Most clicks wins:
  // offense = catch, defense = interception, tie = incomplete.
  startBattle(rec, def) {
    this.battle = { rec, def, t: 0, n: { O: 0, D: 0 }, ai: 0, aiRate: rand(this.lv.click[0], this.lv.click[1]) };
    this.setPhase('battle');
    for (const p of this.players) { p.vx = 0; p.vy = 0; }
    this.ball.h = 2.2;
  }

  updateBattle(dt, inp) {
    const bt = this.battle;
    const O = this.offense, D = this.defense;
    bt.t += dt;
    if (bt.t < BATTLE_COUNTDOWN) return; // clicks during the countdown don't count
    if (bt.t < BATTLE_COUNTDOWN + BATTLE_CLICK) {
      for (const [side, key] of [[O, 'O'], [D, 'D']]) {
        if (this.isAI(side)) {
          bt.ai += dt * bt.aiRate;
          while (bt.ai >= 1) { bt.ai -= 1; bt.n[key]++; }
        } else {
          let c = 0;
          for (const it of inp[side].intents) if (it.type === 'mash' && c < 3) { c++; bt.n[key]++; }
        }
      }
      return;
    }
    // Hold the final count on screen for a moment, then resolve
    if (bt.t < BATTLE_COUNTDOWN + BATTLE_CLICK + 0.8) return;
    const { O: co, D: cdn } = bt.n;
    if (co > cdn) return this.completeCatch(bt.rec, 'WON THE BALL!');
    if (cdn > co) return this.startReturn(bt.def);
    this.battle = null;
    return this.endPlay({ type: 'inc', sub: `DEAD EVEN ${co}-${cdn}` });
  }

  // ---------------------------------------------------------------- interception return
  startReturn(i, kind = 'int') {
    const P = this.players;
    this.battle = null;
    this.ret = true;
    this.retKind = kind;
    this.retX = P[i].x; // where the return started (for the 99-yard touchdown badge)
    if (kind === 'int') this.statAdd(P[i], 'ints');
    this.retOut = P[i].x < 110;
    this.ball = { st: 'held', c: i, x: P[i].x, y: P[i].y, h: 0.9 };
    for (const p of P) { p.eng = -1; p.engT = 0; p.blk = 0; p.blkCd = 0; }
    if (!this.isAI(this.defense)) this.ctrlDef = i;
    // The team that lost it steers whoever is closest to the returner, to chase him down
    this.ctrlKick = -1;
    if (!this.isAI(this.offense)) this.cycleKick();
    this.banner(kind === 'fumble' ? 'FUMBLE RECOVERED!' : 'INTERCEPTED!', 'RUN IT BACK!', 1.4);
    if (this.phase !== 'live') this.setPhase('live');
  }

  updateReturn(dt, inp) {
    if (this.ko && this.ball.st !== 'held') return this.updateKickFlight(dt, inp);
    // Kneel (F) in your own end zone after catching a kickoff or a pick: touchback.
    // Once you've run it out of the end zone, going down back in there is a safety.
    if (this.ball.st === 'held' && this.ball.c >= 7 && this.players[this.ball.c].x < 110) this.retOut = true;
    if (!this.isAI(this.defense) && this.ball.st === 'held' && this.ball.c >= 7) {
      const C = this.players[this.ball.c];
      for (const it of inp[this.defense].intents) if (it.type === 'kneel' && C.x >= 110) return this.endPlay({ type: 'retdown', x: C.x });
    }
    const O = this.offense, D = this.defense;
    const P = this.players, b = this.ball;
    const dIn = inp[D];
    const oIn = inp[O];
    const kHuman = !this.isAI(O); // kicking team (or the team that threw the pick) chasing the returner
    if (kHuman) {
      for (const it of oIn.intents) if (it.type === 'cycle') this.cycleKick(); else if (it.type === 'pick') this.pickKick(it.i);
      if (this.ctrlKick < 0) this.cycleKick();
      for (const it of oIn.intents) if (it.type === 'e' && this.ctrlKick >= 0) this.startDive(P[this.ctrlKick], oIn.keys || {}, -1, P[b.c]);
    }
    if (!this.conv) this.clock = Math.max(0, this.clock - dt);
    this.liveT += dt;
    this.sprinting = { A: false, B: false };
    const carrier = P[b.c];
    if (!this.isAI(D)) for (const it of dIn.intents) if (it.type === 'e') this.pressE(D, dIn.keys || {});
    if (!this.isAI(D) && b.st === 'held') for (const it of dIn.intents) if (it.type === 'juke') this.startJuke(P[b.c], it.v, -1);
    if (this.isAI(O)) this.aiTackleDive(dt, P[b.c], 0, 7, -1);

    let diveDown = false;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.blk > 0) p.blk -= dt;
      if (p.blkCd > 0) p.blkCd -= dt;
      if (p.jump > 0) p.jump -= dt;   // a leaping interceptor comes back down (the jump used to never end on a return)
      if (p.jukeCd > 0) p.jukeCd -= dt;
      if (p.risk > 0) p.risk -= dt;
      if (p.juke && this.stepJuke(p, dt)) continue;
      if (this.stepDive(p, dt)) { if (p.dive <= 0 && p === carrier) diveDown = true; continue; }
      if (p.stun > 0) { p.stun -= dt; this.steer(p, 0, 0, 0, dt); continue; }
      if (i === b.c) {
        if (!this.isAI(D)) {
          const k = this.keysDir(dIn.keys || {});
          // Returner only moves while WASD is held (no auto-run)
          this.humanSteer(p, D, k.x, k.y, CARRY_MUL * (7.6 / p.spd), dIn.keys || {}, dt);
        } else this.carrierAI(p, dt, -1);
      } else if (p.team === 'D') {
        // Teammates of the returner turn into blockers
        let best = null, bs = 1e9;
        for (let j = 0; j < 7; j++) {
          const o = P[j];
          if (o.blk > 0 || o.stun > 0) continue;
          const s = dist(o, carrier) + dist(o, p) * 0.7;
          if (s < bs) { bs = s; best = o; }
        }
        if (!best) { this.steer(p, -1, 0, 0.8, dt); continue; }
        const dx = carrier.x - best.x, dy = carrier.y - best.y, m = Math.hypot(dx, dy) || 1;
        this.seek(p, best.x + (dx / m) * 0.7, best.y + (dy / m) * 0.7, 1, dt);
        if (p.blkCd <= 0 && dist(p, best) < 0.9) { best.blk = 0.6; p.blkCd = 1.8; }
      } else if (kHuman && i === this.ctrlKick) {
        // The kicking team's player you steer to make the tackle
        const k = this.keysDir(oIn.keys || {});
        const base = p.spd;
        p.spd = HUMAN_DEF_SPEED;
        this.humanSteer(p, O, k.x, k.y, p.blk > 0 ? 0.25 : 1, oIn.keys || {}, dt);
        p.spd = base;
      } else {
        // Offense has to turn around and chase, so it is a touch slower than usual
        // (on a kickoff the cover team is already running downfield at full speed)
        this.pursue(p, carrier, dt, p.blk > 0 ? 0.25 : this.ko ? 1 : 0.95);
      }
    }
    for (const p of P) {
      p.x = clamp(p.x + p.vx * dt, 0.3, FIELD_W - 0.3);
      p.y += p.vy * dt;
      if (p !== carrier) p.y = clamp(p.y, 0.4, FIELD_H - 0.4);
    }
    this.separate(b.c);
    b.x = carrier.x; b.y = carrier.y; b.h = 0.9;
    if (carrier.x <= 10) return this.endPlay({ type: 'pick6' });
    if (carrier.y < 0 || carrier.y > FIELD_H) return this.endPlay({ type: 'retdown', x: carrier.x, oob: true });
    if (diveDown) return this.endPlay({ type: 'retdown', x: carrier.x });
    for (let i = 0; i < 7; i++) {
      const o = P[i];
      if (o.stun > 0 || o.blk > 0) continue;
      if (dist(o, carrier) < (o.dive > 0 ? 1.5 : 0.85)) {
        if (this.jukeDodge(carrier, o)) continue;
        if (!(o.dive > 0) && Math.random() < 0.04 * this.breakMul(carrier, o)) { o.stun = 0.9; this.banner('BROKEN TACKLE!', '', 0.9); continue; }
        this.fallTogether(carrier, o);
        return this.endPlay({ type: 'retdown', x: carrier.x });
      }
    }
  }

  // Dynasty ratings: a 0..1 rating for this player's position group (0.5 = average)
  rating(side, group) {
    const r = this.ratings && this.ratings[side];
    return r && r[group] != null ? r[group] : 0.5;
  }
  // ...and 0..1 for one stat of that group (THP, SPD, TKL...); without it, the group rating
  stat(side, group, key) {
    const r = this.ratings && this.ratings[side];
    const s = r && r.st && r.st[group];
    return s && s[key] != null ? s[key] : this.rating(side, group);
  }
  pst(p, key) {
    const side = p.team === 'O' ? this.offense : this.defense;
    return this.stat(side, p.role === 'CB' || p.role === 'S' ? 'DB' : p.role, key);
  }
  rateMul(p) {
    if (!this.ratings) return 1;
    return 0.93 + 0.14 * this.pst(p, 'SPD');               // 93% to 107% speed
  }
  // Agility: how fast a player cuts and gets up to speed
  agiMul(p) { return this.ratings ? 0.82 + 0.36 * this.pst(p, 'AGI') : 1; }
  // Broken tackles: the runner's strength vs the tackler's tackling
  breakMul(carrier, tackler) { return this.ratings ? (0.5 + this.pst(carrier, 'STR')) * (1.5 - this.pst(tackler, 'TKL')) : 1; }
  // Throw power: how far a full-power pass goes
  maxThrow() { return this.ratings ? MAX_THROW * (0.88 + 0.24 * this.stat(this.offense, 'QB', 'THP')) : MAX_THROW; }

  // ---------------------------------------------------------------- movement
  steer(p, dx, dy, mul, dt, accel = 9) {
    const m = Math.hypot(dx, dy);
    let tvx = 0, tvy = 0;
    if (m > 0.001 && mul > 0) {
      let s = this.topSpeed(p) * mul * this.wx.spd;
      if (this.aiSide && this.isAI(p.team === 'O' ? this.offense : this.defense)) s *= this.lv.spd;
      s *= this.rateMul(p);
      tvx = (dx / m) * s; tvy = (dy / m) * s;
    }
    const k = Math.min(1, dt * accel * this.agiMul(p));
    p.vx += (tvx - p.vx) * k;
    p.vy += (tvy - p.vy) * k;
  }

  // E: dive (ball carrier dives forward for yards / defender dives to tackle),
  // or jump for the ball while a pass is in the air over your player.
  pressE(side, keys) {
    const P = this.players, b = this.ball;
    const O = this.offense;
    if (b.st === 'air') {
      let p = null;
      if (side === O && !this.ret) {
        let best = 1e9;
        for (const i of [1, 2, 3]) { const d = Math.hypot(P[i].x - b.tx, P[i].y - b.ty); if (d < best) { best = d; p = P[i]; } }
        if (this.ctrlRec >= 0) p = P[this.ctrlRec]; // the receiver you took over with Q jumps
      } else if (side !== O && this.ctrlDef >= 0) p = P[this.ctrlDef];
      // Only when the ball is coming down over his head
      if (p && !p.jumped && p.stun <= 0 && Math.hypot(p.x - b.tx, p.y - b.ty) < 3.5) { p.jump = 0.6; p.jumped = true; }
      return;
    }
    if (b.st !== 'held') return;
    const carrier = P[b.c];
    const carrierSide = this.ret ? this.defense : O;
    if (side === carrierSide) {
      const qbHolding = b.c === 0 && !this.ret && carrier.x <= this.lineX + 0.2;
      if (!qbHolding) this.startDive(carrier, keys, this.ret ? -1 : 1);
    } else if (!this.ret && this.ctrlDef >= 0) {
      this.startDive(P[this.ctrlDef], keys, -1, carrier);
    }
  }

  // ---------------------------------------------------------------- jukes (ball carrier only)
  // I = hurdle: jump over a tackler. Very rare: works about 1 in 15 times, and any hit during or right after it
  //     knocks the ball loose much more often. A bad hurdle slows you down.
  // J / L = spin move to the runner's left / right: a quick cut that shakes the next tackle about half the time.
  // K = slide: go down safely a couple of yards ahead (no fumble).
  // fwd = which way the carrier runs (1 = offense, -1 = a returner)
  startJuke(p, v, fwd) {
    if (!p || p.juke || p.dive > 0 || p.stun > 0 || p.fallT > 0 || p.jukeCd > 0) return;
    if (v === 'up') {
      p.juke = { k: 'hurdle', t: 0.55, ok: Math.random() < HURDLE_OK, dir: fwd };
      p.risk = 1.2;
      this.statAdd(p, 'hurdles');
    } else if (v === 'left' || v === 'right') {
      // the runner's left when running right is up the screen
      p.juke = { k: 'spin', t: 0.42, lat: (v === 'left' ? -1 : 1) * fwd, dir: fwd, used: false };
    } else if (v === 'down') {
      p.dive = 0.32; p.dove = true; p.slide = true;
      p.dvx = fwd * 6.5; p.dvy = p.vy * 0.2;
    }
  }

  // Moves a player in the middle of a juke. Returns true while the juke steers him.
  stepJuke(p, dt) {
    const j = p.juke;
    j.t -= dt;
    if (j.k === 'hurdle') {
      const sp = Math.max(Math.abs(p.vx), 5.5) * (j.ok ? 1 : 0.5);
      p.vx = j.dir * sp; p.vy *= 0.9;
    } else {
      p.vx = j.dir * 4.2; p.vy = j.lat * 5;
    }
    if (j.t <= 0) {
      p.juke = null; p.jukeCd = 0.8;
      if (j.k === 'hurdle' && !j.ok) { p.vx *= 0.3; this.banner('BAD HURDLE!', '', 0.8); }
    }
    return true;
  }

  // A tackler reaches a juking carrier: a good hurdle goes right over him, a spin can shake him.
  jukeDodge(carrier, d) {
    const j = carrier.juke;
    if (!j || d.dive > 0) return false;
    if (j.k === 'hurdle' && j.ok) {
      if (!j.shown) { j.shown = true; d.stun = 0.6; this.banner('HURDLE!', '', 0.9); this.statAdd(carrier, 'hurdled'); }
      return true;
    }
    if (j.k === 'spin' && !j.used) {
      j.used = true;
      if (Math.random() < 0.55) { d.stun = 0.9; this.banner('SPIN MOVE!', '', 0.9); this.statAdd(carrier, 'spins'); return true; }
    }
    return false;
  }

  // ---------------------------------------------------------------- the computer dives and jumps
  // Same moves a human gets with E: leap for a pass coming down over its head, diving tackles,
  // and the ball carrier diving forward for a first down or the end zone.
  aiDiveJump(dt, aiO, aiD) {
    const P = this.players, b = this.ball, lv = this.lv;
    if (b.st === 'air') {
      const left = (b.T || 0) - b.ft; // time until the ball comes down
      const who = [...(aiO && !this.ret ? [1, 2, 3] : []), ...(aiD ? [7, 8, 9, 10, 11, 12, 13] : [])];
      for (const i of who) {
        const p = P[i];
        if (p.jumped || p.stun > 0 || p.dive > 0 || left > 0.45 || left < 0) continue;
        if (Math.hypot(p.x - b.tx, p.y - b.ty) > 2.2) continue;
        p.jumped = true; // one try per play: it either leaps now or not at all
        if (Math.random() < lv.jump) p.jump = 0.6;
      }
      return;
    }
    if (b.st !== 'held') return;
    const carrier = P[b.c];
    const qbHolding = b.c === 0 && carrier.x <= this.lineX + 0.2;
    if (aiD) this.aiTackleDive(dt, carrier, 7, 14, -1);
    // The computer's runner dives for the marker or the goal line when a tackle is coming anyway
    if (aiO && !qbHolding && !carrier.dove && carrier.stun <= 0 && !(carrier.fallT > 0)) {
      const goal = 110, first = this.conv ? goal : Math.min(goal, this.los + this.toGo + 10);
      const short = first - carrier.x;
      if (short > 0 && short < 3.6) {
        let close = false;
        for (let j = 7; j < 14; j++) { const d = P[j]; if (d.eng < 0 && d.stun <= 0 && dist(d, carrier) < 1.6) close = true; }
        if (close && Math.random() < lv.jump) this.startDive(carrier, {}, 1);
        else if (close) carrier.dove = true; // it decided to keep running
      }
    }
  }

  // The computer's closest free tackler (players j0..j1-1) dives at the carrier when it's 1.7-3 yards away
  aiTackleDive(dt, carrier, j0, j1, fwd) {
    if (!carrier || carrier.dive > 0) return;
    const P = this.players;
    let best = null, bd = 1e9;
    for (let j = j0; j < j1; j++) {
      const d = P[j];
      if (d.dove || d.dive > 0 || d.stun > 0 || d.eng >= 0 || d.blk > 0 || d.fallT > 0) continue;
      const dd = dist(d, carrier);
      if (dd < bd) { bd = dd; best = d; }
    }
    if (!best || bd < 1.7 || bd > 3) return;
    if (Math.random() > this.lv.dive * dt) return;
    // aim where the carrier will be a moment from now
    const lead = 0.22;
    const tgt = { x: carrier.x + carrier.vx * lead, y: carrier.y + carrier.vy * lead };
    this.startDive(best, {}, fwd, tgt);
  }

  startDive(p, keys, fwd, toward = null) {
    if (p.dove || p.dive > 0 || p.stun > 0) return;
    const k = this.keysDir(keys);
    let dx = k.x, dy = k.y;
    if (!dx && !dy) {
      // No direction held: carriers dive straight ahead for yards, defenders at the carrier
      if (toward) { dx = toward.x - p.x; dy = toward.y - p.y; }
      else dx = fwd;
    }
    const m = Math.hypot(dx, dy) || 1;
    // A defender who dives right after the snap (EARLY_DIVE seconds) runs into the offensive line
    const early = p.team === 'D' && !this.ret && this.phase === 'live' && this.phaseT < EARLY_DIVE;
    if (early && p.eng >= 0) return this.diveBlocked(p, this.players[p.eng]);   // already in a block: the blocker holds you
    p.earlyDive = early;
    p.dive = 0.42;
    p.dove = true;
    p.dvx = (dx / m) * 9.5;
    p.dvy = (dy / m) * 9.5;
    if (p.eng >= 0) { this.players[p.eng].eng = -1; p.eng = -1; }
  }

  // Tackle: ball carrier and tackler go down together, toppling the way the hit drives them.
  fallTogether(carrier, tackler) {
    let dir = Math.sign(carrier.x - tackler.x) || Math.sign(tackler.vx) || 1;
    if (Math.abs(carrier.x - tackler.x) < 0.25 && Math.abs(tackler.vx) > 1) dir = Math.sign(tackler.vx);
    for (const p of [carrier, tackler]) {
      p.fallT = 0.001; p.fallDir = dir; p.dive = 0; p.jump = 0;
    }
    // A little momentum carries them forward as they fall
    carrier.vx = carrier.vx * 0.4 + dir * 1.6;
    tackler.vx = carrier.vx; tackler.vy = carrier.vy * 0.5;
  }

  // An early dive into the offensive line: the lineman stops you and you go down.
  diveBlocked(p, bl) {
    p.dive = 0; p.vx = 0; p.vy = 0; p.dvx = 0; p.dvy = 0; p.earlyDive = false;
    p.stun = 1.4;   // longer than a normal missed dive
    if (p.eng >= 0) { this.players[p.eng].eng = -1; p.eng = -1; }
    if (bl) { bl.vx = 0; bl.vy = 0; }
  }

  // Returns true while a player is in a dive (and handles landing).
  stepDive(p, dt) {
    if (!(p.dive > 0)) return false;
    if (p.earlyDive) {
      for (const i of [4, 5, 6]) {   // the offensive linemen
        const bl = this.players[i];
        if (bl && bl.stun <= 0 && dist(p, bl) < 1.25) { this.diveBlocked(p, bl); return true; }
      }
    }
    p.dive -= dt;
    p.vx = p.dvx; p.vy = p.dvy;
    if (p.dive <= 0) {
      p.dive = 0; p.vx = 0; p.vy = 0; p.earlyDive = false;
      p.stun = 0.8; // on the ground after a dive
    }
    return true;
  }

  // Movement for a player a human controls: jog by default, hold Shift to sprint
  // (limited stamina), diagonal is slower than straight, and turns carry momentum.
  humanSteer(p, side, dx, dy, mul, keys, dt) {
    const moving = Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001;
    let m = mul * JOG_MUL;
    if (moving && keys.sh && this.stamina[side] > 0.01) {
      m = mul * SPRINT_MUL;
      this.stamina[side] = Math.max(0, this.stamina[side] - dt * SPRINT_DRAIN);
      this.sprinting[side] = true;
    } else {
      this.stamina[side] = Math.min(1, this.stamina[side] + dt * SPRINT_REGEN);
    }
    if (moving && Math.abs(dx) > 0.001 && Math.abs(dy) > 0.001) m *= DIAG_MUL;
    // Sharp cuts bleed speed: steering against your momentum is slower
    const sp = Math.hypot(p.vx, p.vy);
    if (moving && sp > 1) {
      const dm = Math.hypot(dx, dy);
      const dot = (p.vx * dx + p.vy * dy) / (sp * dm);
      if (dot < 0.3) m *= 0.8;
    }
    this.steer(p, dx, dy, moving ? m : 0, dt, this.rbBehindLine(p) ? RB_ACCEL : HUMAN_ACCEL);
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
        const side = this.offense;
        if (i === 0 && qbHolding) {
          const slow = this.aim ? 0.55 : 1;
          if (k.x || k.y) this.humanSteer(p, side, k.x, k.y, slow, keys, dt);
          else if (this.liveT < 0.9) this.seek(p, this.lineX - 7.5, p.y, 1, dt);
          else this.steer(p, 0, 0, 0, dt);
        } else {
          // Runner only moves while WASD is held (no auto-run)
          this.humanSteer(p, side, k.x, k.y, this.carryMul(p), keys, dt);
        }
      } else {
        if (i === 0 && qbHolding) {
          if (this.liveT < 0.9) this.seek(p, this.lineX - 7.5, p.y, 1, dt);
          else this.steer(p, 0, 0, 0, dt);
        } else this.carrierAI(p, dt);
      }
      return;
    }
    // Ball in the air: the receiver you took over with Q goes where you steer him
    // (let go of the keys and he goes for the ball by himself again)
    if (b.st === 'air' && human && i === this.ctrlRec) {
      const k = this.keysDir(keys);
      if (k.x || k.y) return this.humanSteer(p, this.offense, k.x, k.y, 1, keys, dt);
      return this.seek(p, b.tx, b.ty, 1, dt);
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
      // Hooks and curls sit down for a moment first
      if (p.settle && (p.settleT += dt) < 0.8) return this.steer(p, 0, 0, 0, dt);
      // Route finished: keep running, breaking off in a new direction (toward open grass) every second or so
      p.freeT -= dt;
      if (!p.fdir || p.freeT <= 0) { p.fdir = this.freeDir(p); p.freeT = 1 + Math.random() * 0.6; }
      return this.steer(p, p.fdir[0], p.fdir[1], 1, dt);
    }
    const [tx, ty] = p.route[p.wp];
    if (Math.hypot(tx - p.x, ty - p.y) < 0.7) { p.wp++; return this.runRoute(p, dt); }
    this.steer(p, tx - p.x, ty - p.y, 1, dt);
  }

  // A new direction for a receiver whose route is done: not the way he's already going, not out of
  // bounds or out the back of the end zone, and toward the most open space
  freeDir(p) {
    const last = p.route[p.route.length - 1];
    const prev = p.route.length > 1 ? p.route[p.route.length - 2] : [p.x - 1, p.y];
    const cur = p.fdir || (p.settle ? [0, 0] : [last[0] - prev[0], last[1] - prev[1]]);
    const cm = Math.hypot(cur[0], cur[1]);
    const toMid = Math.sign(CY - p.y) || 1;
    let best = null, bs = -1e9;
    for (const o of [[1, 0], [1, 0.7 * toMid], [1, -0.7 * toMid], [0.35, toMid], [0.35, -toMid], [-0.3, toMid]]) {
      const m = Math.hypot(o[0], o[1]), ox = o[0] / m, oy = o[1] / m;
      if (cm > 0 && (ox * cur[0] + oy * cur[1]) / cm > 0.93) continue;
      const nx = p.x + ox * 5, ny = p.y + oy * 5;
      if (ny < 1.5 || ny > FIELD_H - 1.5 || nx > FIELD_W - 2) continue;
      let near = 1e9;
      for (let j = 7; j < 14; j++) near = Math.min(near, Math.hypot(this.players[j].x - nx, this.players[j].y - ny));
      const sc = near + ox * 1.5 + Math.random() * 1.5;      // prefers open space, a little upfield
      if (sc > bs) { bs = sc; best = [ox, oy]; }
    }
    return best || [0, toMid];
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

  carrierAI(p, dt, dir = 1) {
    if (dir === 1 && this.playType === 'run' && this.ball.c === 1 && p.x < this.lineX + 0.5 && this.liveT < 1.4) {
      // Hit the hole beside the pile first
      return this.seek(p, this.lineX + 3, CY + this.runGap, this.carryMul(p), dt);
    }
    let ax = 1.2 * dir, ay = 0;
    const [j0, j1] = dir === 1 ? [7, 14] : [0, 7];
    for (let j = j0; j < j1; j++) {
      const d = this.players[j];
      if (d.blk > 0) continue;
      const dx = p.x - d.x, dy = p.y - d.y;
      const dd = Math.hypot(dx, dy);
      if (dd < 7 && (d.x - p.x) * dir > -2) {
        const w = 2.2 / Math.max(dd * dd, 0.5);
        ay += (dy === 0 ? (Math.random() - 0.5) : Math.sign(dy)) * w * 1.6;
        ax += (dx / dd) * w * 0.5;
      }
    }
    if (p.y < 4) ay += 0.8;
    if (p.y > FIELD_H - 4) ay -= 0.8;
    const fwd = dir === 1 ? Math.max(ax, 0.3) : Math.min(ax, -0.3);
    this.steer(p, fwd, ay, dir === 1 ? this.carryMul(p) : CARRY_MUL, dt);
  }

  carryMul(p) { return this.rbBehindLine(p) ? RB_CARRY_MUL : CARRY_MUL; }

  // The running back's burst (top speed, quick cuts, no slowdown with the ball) only lasts
  // until he crosses the line of scrimmage; past it he runs like a receiver.
  rbBehindLine(p) { return p.role === 'RB' && p.x <= this.lineX; }
  topSpeed(p) { return p.role === 'RB' && p.x > this.lineX ? SPEEDS.WR : p.spd; }

  moveDefense(p, i, dt, keys, human, carrier, qbHolding) {
    const P = this.players, b = this.ball;
    const engMul = p.eng >= 0 ? 0.15 : 1;
    if (human && i === this.ctrlDef) {
      const k = this.keysDir(keys);
      const base = p.spd;
      p.spd = HUMAN_DEF_SPEED;
      this.humanSteer(p, this.defense, k.x, k.y, engMul, keys, dt);
      p.spd = base;
      return;
    }
    const t = this.liveT;
    // Ball in the air: only defenders who can get there (or who are covering the
    // targeted receiver) break on it, after their own reaction time. Everyone
    // else stays with their man / zone until the play is over.
    if (b.st === 'air') {
      const d2 = Math.hypot(b.tx - p.x, b.ty - p.y);
      const left = Math.max(0, b.T - b.ft);
      let targeted = -1, td = 1e9;
      for (const r of [1, 2, 3]) { const d = Math.hypot(P[r].x - b.tx, P[r].y - b.ty); if (d < td) { td = d; targeted = r; } }
      const onHim = p.cov && p.cov.kind === 'man' && p.cov.man === targeted;
      const canGet = d2 < left * p.spd * 1.15 + 2.5;
      if (b.ft > (p.breakDelay || 0.2) && (canGet || onHim || p.role === 'S')) return this.seek(p, b.tx, b.ty, engMul, dt);
      if (p.role === 'DL' || (p.role === 'LB' && p.blitz)) return this.steer(p, 0, 0, 0, dt);
      return this.guard(p, i, dt, engMul);
    }
    if (!carrier) return this.steer(p, 0, 0, 0, dt);

    const runnerMode = !(qbHolding && this.playType === 'pass') && !(b.c === 0 && qbHolding);
    if (runnerMode) {
      // Run play / after the catch / QB scramble: pursue with a lead
      // A run they read: nobody waits. A run when they expected a pass: everyone is slow to come up.
      const wait = this.readRun ? 0 : this.slowRun ? 1.6 : 1;
      if (p.role === 'CB' && this.playType === 'run' && t < 0.4 * wait) return this.guard(p, i, dt, engMul);
      if (p.role === 'S' && t < 0.5 * wait) return this.steer(p, 0, 0, 0, dt);
      if (p.role === 'LB' && this.playType === 'run' && t < 0.7 * wait) return this.steer(p, 0, 0, 0, dt);
      return this.pursue(p, carrier, dt, engMul);
    }
    // Pass play, QB holding the ball behind the line
    switch (p.role) {
      case 'DL':
        return this.seek(p, P[0].x, P[0].y, engMul, dt);
      case 'LB':
        if (p.blitz && t > 0.3) return this.seek(p, P[0].x, P[0].y, engMul, dt);
        if (t < (p.cov && p.cov.rb ? 0.1 : 0.5)) return this.steer(p, 0, 0, 0, dt);
        return this.guard(p, i, dt, engMul);
      case 'CB':
      case 'S':
        return this.guard(p, i, dt, engMul);
      default:
        return this.steer(p, 0, 0, 0, dt);
    }
  }

  // ---------------------------------------------------------------- pass coverage
  // Each play the defense mixes man and zone, and each defender gets his own
  // cushion and reaction speed, so coverage is sometimes tight, sometimes soft,
  // and sometimes a step behind. They keep covering until the play ends.
  callCoverage() {
    const P = this.players;
    const zone = Math.random() < 0.4;
    const pickStyle = () => {
      const r = Math.random();
      if (r < 0.3) return { cushion: rand(0.3, 0.9), react: rand(5.5, 8) };      // press: in his hip pocket
      if (r < 0.75) return { cushion: rand(2.2, 4), react: rand(3, 5) };        // off: gives a cushion
      return { cushion: rand(-1.2, -0.4), react: rand(3.5, 5.5) };              // trail: underneath, a step behind
    };
    for (const [i, man] of [[11, 2], [12, 3]]) {
      const p = P[i];
      if (zone) p.cov = { kind: 'zone', lane: P[man].y < CY ? 9 : FIELD_H - 9, depth: rand(7, 10), react: rand(3, 5.5) };
      else p.cov = { kind: 'man', man, shade: rand(-0.8, 0.8), ...pickStyle() };
      if (Math.random() < 0.15) p.cov.react *= 0.45; // sometimes he gets turned around
      if (Math.random() < 0.14) p.cov.biteAt = rand(0.8, 1.6); // sometimes he bites on a fake and gets beat
    }
    // The running back always has a linebacker on him (the other one if the first blitzes), and he
    // reacts quickly, so dump-offs to the back get covered fast
    let rbSide = P[1].route && P[1].route.length ? (P[1].route[P[1].route.length - 1][1] < CY ? 9 : 10) : 9;
    if (P[rbSide].blitz) rbSide = rbSide === 9 ? 10 : 9;
    for (const i of [9, 10]) {
      const p = P[i];
      if (!p.blitz && i === rbSide) p.cov = { kind: 'man', man: 1, shade: 0, cushion: rand(0.3, 1.2), react: rand(5.5, 8), rb: true };
      else p.cov = { kind: 'hook', react: rand(3, 6) };
    }
    P[13].cov = { kind: 'deep', react: rand(2.5, 4.5) };
    if (this.isAI(this.defense)) {
      for (let j = 9; j < 14; j++) if (P[j].cov) P[j].cov.react *= this.lv.react;
      for (const j of [11, 12]) if (P[j].cov) P[j].cov.sep = this.lv.sep || 0;   // cornerbacks play looser on easier levels
      // Mistakes: now and then one defender blows his coverage
      if (Math.random() < (this.lv.bust || 0)) { const j = 9 + Math.floor(Math.random() * 5); if (P[j].cov && !P[j].blitz) P[j].cov.react *= 0.35; }
    }
    for (let j = 7; j < 14; j++) { P[j].gx = P[j].x; P[j].gy = P[j].y; P[j].breakDelay = P[j].cov && P[j].cov.rb ? rand(0.05, 0.2) : rand(0.1, 0.45); }
  }

  guard(p, i, dt, mul) {
    const P = this.players, c = p.cov;
    if (!c) return this.steer(p, 0, 0, 0, dt);
    let tx, ty, mark = null;
    if (c.kind === 'man') {
      mark = P[c.man];
      const inside = mark.y < CY ? 1 : -1;
      tx = mark.x + mark.vx * 0.3 + c.cushion + (c.cushion < 0 ? -1 : 1) * (c.sep || 0);
      ty = mark.y + mark.vy * 0.3 + c.shade * inside;
    } else if (c.kind === 'zone') {
      // Deep outside zone: sink, then pick up whoever enters it
      const zx = this.lineX + c.depth + Math.min(this.liveT, 2.5) * 2, zy = c.lane;
      let best = null, bd = 9;
      for (const r of [1, 2, 3]) { const d = Math.hypot(P[r].x - zx, P[r].y - zy); if (d < bd) { bd = d; best = P[r]; } }
      if (best) { mark = best; tx = best.x + 1.5 + (c.sep || 0); ty = best.y * 0.7 + zy * 0.3; } else { tx = zx; ty = zy; }
    } else if (c.kind === 'hook') {
      // Underneath zone, shading toward the closest receiver
      const zx = this.lineX + 6.5, zy = i === 9 ? CY - 7 : CY + 7;
      let near = null, nd = 9;
      for (const r of [1, 2, 3]) { const d = Math.hypot(P[r].x - zx, P[r].y - zy); if (d < nd) { nd = d; near = P[r]; } }
      if (near) { tx = (zx + near.x) / 2 + 1; ty = (zy + near.y) / 2; } else { tx = zx; ty = zy; }
    } else {
      // Deep safety: stay over the top of the deepest receiver
      const deep = P[2].x > P[3].x ? P[2] : P[3];
      tx = Math.min(Math.max(this.lineX + 12, deep.x + 4), 118);
      ty = deep.y * 0.6 + CY * 0.4;
    }
    // Reaction lag: he chases where his man WAS a moment ago, so he can be a little off
    const bit = c.biteAt && this.liveT > c.biteAt && this.liveT < c.biteAt + 0.9;
    const k = Math.min(1, dt * (bit ? 0.35 : c.react));
    if (p.gx == null) { p.gx = p.x; p.gy = p.y; }
    p.gx += (tx - p.gx) * k;
    p.gy += (ty - p.gy) * k;
    // Beaten deep? Turn and run to recover
    const catchUp = mark && mark.x > p.x + 1.5 ? 1.07 : 1;
    this.seek(p, Math.min(p.gx, 119), clamp(p.gy, 0.5, FIELD_H - 0.5), mul * catchUp, dt);
  }

  pursue(p, c, dt, mul) {
    const d = dist(p, c);
    const lead = Math.min(d / p.spd, 0.9) * 0.7;
    this.seek(p, c.x + c.vx * lead, c.y + c.vy * lead, mul * PURSUIT_MUL, dt);
  }

  updateBlocks(dt) {
    const P = this.players, b = this.ball;
    if (b.st === 'loose') return; // nobody blocks while everyone is diving for a fumble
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
          const push = this.ratings ? 1.1 * (0.7 + 0.6 * this.pst(bl, 'STR')) * (1.3 - 0.6 * this.pst(d, 'STR')) : 1.1;
          d.x += (dx / m) * push * dt; d.y += (dy / m) * push * dt;
        }
        continue;
      }
      if (d.shed > 0 || d.stun > 0 || d.dive > 0) continue;
      for (let i = 1; i < 7; i++) {
        const bl = P[i];
        if (bl.eng >= 0 || (b.st === 'held' && b.c === i) || bl.stun > 0) continue;
        if (b.st !== 'held' && (bl.role === 'WR' || bl.role === 'RB')) continue;
        const passRoute = this.playType === 'pass' && b.st === 'held' && b.c === 0 && (bl.role === 'WR' || bl.role === 'RB');
        if (passRoute) continue;
        if (dist(d, bl) < 1.0) {
          d.eng = i; bl.eng = j;
          let t = d.role === 'DL' ? rand(1.3, 3.0) : rand(0.6, 1.5);
          if (this.ratings) t *= (0.75 + 0.5 * this.pst(bl, 'BLK')) * (1.25 - 0.5 * this.pst(d, d.role === 'DL' ? 'RSH' : 'STR')); // blocking vs pass rush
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

  // Clicked a defender: control him
  pickDef(i) {
    i = Math.floor(+i);
    if (i >= 7 && i <= 13 && this.players[i]) { this.ctrlDef = i; this.cycleRank = -1; }
  }
  // Clicked a player on the chasing team (kickoff cover team, or after your pass got picked)
  pickKick(i) {
    i = Math.floor(+i);
    if (i >= 0 && i <= 6 && this.players[i] && !(this.ball.st === 'held' && this.ball.c === i)) this.ctrlKick = i;
  }

  cycleDef() {
    const ref = this.ball;
    const order = [7, 8, 9, 10, 11, 12, 13].sort((a, b) => dist(this.players[a], ref) - dist(this.players[b], ref));
    if (this.phase !== 'live') {
      // Before the snap: step through defenders as before
      if (this.ctrlDef < 0) this.ctrlDef = order[0];
      else this.ctrlDef = order[(order.indexOf(this.ctrlDef) + 1) % order.length];
      return;
    }
    // After the snap: Q = the defender closest to the ball. If you already are him,
    // the 2nd closest; pressing again quickly goes to the 3rd closest, and so on.
    let rank;
    if (this.cycleRank >= 0 && this.liveT - this.cycleAt < 1.5) rank = this.cycleRank + 1;
    else rank = order[0] === this.ctrlDef ? 1 : 0;
    rank %= order.length;
    this.ctrlDef = order[rank];
    this.cycleRank = rank;
    this.cycleAt = this.liveT;
  }

  // ---------------------------------------------------------------- AI offense
  aiOffense(dt) {
    const P = this.players, b = this.ball;
    if (this.playType !== 'pass' || b.st !== 'held' || b.c !== 0) return;
    const qb = P[0];
    if (qb.x > this.lineX) return;
    const t = this.liveT;
    // Pressure: the closest free (unblocked, on his feet) rusher. Within 2.6 = about to be sacked;
    // a free rusher already past the line and within 7 = he broke free and is coming.
    let near = 99, broke = false;
    for (let j = 7; j < 14; j++) {
      const D = P[j];
      if (D.eng >= 0 || D.stun > 0) continue;
      const d = dist(D, qb);
      near = Math.min(near, d);
      if (D.dive > 0 && d < 4.5) near = Math.min(near, 2);   // diving at him = about to be sacked
      if (d < 7 && D.x < this.lineX + 0.5) broke = true;
    }
    const pressured = near < 2.6;
    // Decided once per play: does he eat the sack if nobody's open, throw it away or force it, see the rush early?
    const ai = this.ai;
    if (ai.eat == null) { ai.eat = Math.random() < (this.lv.eat ?? 0.3); ai.away = Math.random() < 0.5; ai.early = Math.random() < (this.lv.early ?? 0.5); }
    const early = broke && ai.early && t >= 0.4;
    if (!pressured && !early && (t < 0.8 || t < ai.throwAt)) return;
    // Pick the most open receiver
    let best = null, bestScore = -1e9;
    for (const r of [1, 2, 3]) {
      const p = P[r];
      const est = 0.25 + dist(qb, p) / 23;
      const fx = p.x + p.vx * est, fy = p.y + p.vy * est;
      let open = 99, lane = false;
      const lx = fx - qb.x, ly = fy - qb.y, l2 = lx * lx + ly * ly || 1;
      for (let j = 7; j < 14; j++) {
        const D = P[j];
        open = Math.min(open, Math.hypot(D.x - fx, D.y - fy));
        // A defender sitting in the throwing lane, in front of the receiver, would pick it off
        const u = ((D.x - qb.x) * lx + (D.y - qb.y) * ly) / l2;
        if (u > 0.3 && u < 1.02 && j > 8 && Math.abs((D.x - qb.x) * ly - (D.y - qb.y) * lx) / Math.sqrt(l2) < 1.3 + u * 1.2) lane = true;
      }
      const s = Math.min(open, 6) * 2 + (fx - this.lineX) * 0.12 - (lane ? 12 : 0);
      if (s > bestScore) { bestScore = s; best = { fx, fy, open: lane ? 0 : open }; }
    }
    if (!best) return;
    if (pressured && best.open < 1.2) {
      // About to be sacked and nobody's open: take the sack, throw it away, or force it in there
      if (ai.eat) return;
      if (ai.away) {
        const side = qb.y > CY ? FIELD_H + 3 - qb.y : -3 - qb.y;   // over everyone's head, out of bounds
        this.throwBall(0.35 + Math.random() * 0.2, side);
        return;
      }
    } else if (!pressured && best.open < 1.6 && (early || t < 4.2)) return;   // wait for someone to get open
    const power = clamp((best.fx - qb.x - 4) / this.maxThrow(), 0.06, 1);
    const miss = (0.6 + Math.abs(best.fx - qb.x) * 0.05) * this.lv.miss;
    this.throwBall(clamp(power + rand(-miss, miss) / this.maxThrow(), 0.06, 1), best.fy - qb.y + rand(-miss, miss));
  }

  aiFourth() {
    const fgDist = 100 - this.los + 17;
    if (fgDist <= 48) return 'fg';
    if (this.toGo <= 2 && this.los >= 40) return 'go';
    const losing = this.score[this.offense] < this.score[this.defense];
    if (losing && this.half === 2 && this.clock < 40) return 'go';
    if (this.half >= 3) {
      // In overtime a punt while behind loses the game; a field goal only helps if it ties or wins
      const diff = this.score[this.offense] - this.score[this.defense];
      if (diff < -3 || (diff < 0 && fgDist > 48)) return 'go';
    }
    if (fgDist <= 54 && Math.random() < 0.5) return 'fg';
    return 'punt';
  }

  canFG() { return 100 - this.los + 17 <= 57; }

  fourthChoice(choice) {
    const O = this.offense, D = this.defense;
    if (choice === 'go') { this.enterPresnap(); this.banner('GOING FOR IT!', '', 1.2); return; }
    if (choice === 'punt') { this.runClock = false; this.startPunt(O); return; }
    if (choice === 'fg' && this.canFG()) {
      this.clock = Math.max(0, this.clock - 5);
      this.runClock = false;
      this.startKick('fg', O);
    }
  }

  // ---------------------------------------------------------------- kicking bar
  // A white marker slides across a red bar with a green zone in the middle.
  // The kicker clicks while it is in the green. Longer kicks = faster marker.
  startKick(kind, side) {
    if (kind === 'pat') { this.offense = side; this.los = 98; this.down = 1; this.toGo = 2; }
    this.enterPresnap(); // lines the teams up at the spot
    const d = Math.round(100 - this.los + 17);
    // a strong leg makes long kicks feel shorter (a slower bar); an accurate one gets a bigger green zone
    const kpw = this.ratings ? this.stat(side || this.offense, 'K', 'KPW') : 0.5;
    const spd = 0.55 + Math.max(0, d - 18) * 0.035 * (1.3 - 0.6 * kpw); // bar crossings per second
    const green = KICK_GREEN * this.wx.green * (this.ratings ? 0.75 + 0.5 * this.stat(side || this.offense, 'K', 'KAC') : 1); // wind and bad weather shrink the green zone; a good kicker grows it
    this.kick = { id: ++this.kickId, kind, side, dist: d, spd: r2(spd), g0: r2(0.5 - green / 2), g1: r2(0.5 + green / 2), aiAt: rand(0.9, 1.6) };
    this.setPhase('kick');
  }

  updateKick(dt, inp) {
    const k = this.kick;
    let pos = null;
    if (this.isAI(k.side)) {
      if (this.phaseT >= k.aiAt) {
        const p = clamp((k.kind === 'pat' ? 0.95 : clamp(1.02 - (k.dist - 18) * 0.017, 0.2, 0.97)) + this.lv.kick, 0.05, 0.99);
        pos = Math.random() < p ? rand(k.g0 + 0.01, k.g1 - 0.01) : (Math.random() < 0.5 ? rand(0, k.g0 - 0.02) : rand(k.g1 + 0.02, 1));
      }
    } else {
      for (const it of inp[k.side].intents) if (it.type === 'kick' && it.id === k.id && Number.isFinite(+it.pos)) { pos = clamp(+it.pos, 0, 1); break; }
    }
    if (pos === null && this.phaseT > 8) pos = -1; // waited too long
    if (pos === null) return;
    this.resolveKick(pos >= k.g0 && pos <= k.g1, pos < 0, pos);
  }

  resolveKick(good, late, pos) {
    const k = this.kick;
    const side = k.side, other = this.other(side);
    this.kick = { ...k, done: true, good, pos: pos < 0 ? null : pos };
    this.deadHold = 2.4;
    this.runClock = false;
    if (k.kind === 'pat') {
      if (good) { this.score[side] += 1; this.banner('EXTRA POINT IS GOOD!', `${this.teams[side].name.toUpperCase()} +1`, 2.2); }
      else this.banner('EXTRA POINT NO GOOD', late ? 'TOO SLOW!' : 'MISSED IT', 2.2);
      this.next = { kind: 'possession', team: other, los: 25, kickoff: side };
    } else if (good) {
      this.score[side] += 3;
      this.statMax(side, 'fgLong', k.dist);
      this.gstats[side].fgs++;
      this.banner('FIELD GOAL IS GOOD!', `${k.dist} YARDS · +3`, 2.2);
      this.next = { kind: 'possession', team: other, los: 25, kickoff: side };
    } else {
      this.banner('NO GOOD!', late ? 'TOO SLOW!' : `${k.dist}-YARD ATTEMPT MISSED`, 2.2);
      this.next = { kind: 'possession', team: other, los: clamp(100 - this.los + 7, 20, 99) };
    }
    this.setPhase('dead');
  }

  // ---------------------------------------------------------------- clock + timeouts
  callTimeout(side) {
    if (this.timeouts[side] <= 0 || !this.runClock || this.clock <= 0) return;
    this.timeouts[side] -= 1;
    this.runClock = false;
    if (this.phase === 'presnap') this.playClock = PLAY_CLOCK;
    const n = this.timeouts[side];
    this.banner('TIMEOUT', `${this.teams[side].name.toUpperCase()} · ${n} LEFT`, 1.8);
  }

  aiTimeout(side) {
    if (!this.runClock || this.half < 2 || this.clock > 60 || this.timeouts[side] <= 0) return;
    if (this.score[side] <= this.score[this.other(side)]) this.callTimeout(side);
  }

  endPeriod() {
    this.runClock = false;
    if (this.half === 1) {
      this.setPhase('halftime');
      this.banner('HALFTIME', `${this.score.A} - ${this.score.B}`, 3.5);
    } else if (this.half === 2 && this.score.A === this.score.B) {
      this.startOvertime();
    } else if (this.half >= 3) {
      this.nextOtPeriod();
    } else {
      this.finish();
    }
  }

  // After the weather wheel (and the vote): coin toss, or overtime right away in OT Showdown
  afterWeather(why = null) {
    this.wxVote = null;
    this.wxWhy = why;
    this.fumVote = { A: null, B: null };
    this.setPhase('fum_vote');
  }

  // After the fumble vote: coin toss, or overtime right away in OT Showdown
  afterFumVote() {
    const why = this.wxWhy;
    const fum = this.fumPct ? `FUMBLES ${this.fumPct}%` : 'NO FUMBLES';
    if (this.showdown) { this.startOvertime(); this.banner(this.wx.name, why ? `${why} · ${fum}` : fum, 2.2); return; }
    this.setPhase('toss_call');
    this.banner(this.wx.name, `${why || (this.isClear() ? 'PERFECT DAY FOR FOOTBALL' : 'WEATHER FOR THIS GAME')} · ${fum}`, 2.4);
  }
  isClear() { return this.weather === 'clear' || this.weather === 'c_clear' || this.weather === 'c_calm'; }

  finish() {
    this.runClock = false;
    this.next = null;
    this.setPhase('final');
    this.over = true;
    const { A, B } = this.score;
    const w = A > B ? 'A' : B > A ? 'B' : null;
    this.banner('FINAL', this.half >= 3 && w ? `${this.teams[w].name.toUpperCase()} WINS IN ${otName(this.half)} · ${A} - ${B}` : `${A} - ${B}`, 999);
  }

  // Tied after regulation (or an OT Showdown starts): overtime with a new coin toss
  startOvertime() {
    this.half = 3;
    this.clock = OT_SECONDS;
    this.runClock = false;
    this.timeouts = { A: OT_TIMEOUTS, B: OT_TIMEOUTS };
    this.otDone = { A: false, B: false };
    this.otHas = null;
    this.otSafety = false;
    this.next = null;
    this.toss = { call: null, result: null, winner: null };
    if (!this.showdown) this.caller = this.other(this.caller); // the other team calls this toss
    this.setPhase('ot_intro');
    this.banner(this.showdown ? 'OT SHOWDOWN' : 'OVERTIME!', 'BOTH TEAMS GET THE BALL · THEN NEXT SCORE WINS', 4);
  }

  // An overtime period ran out with no winner: keep playing (playoff rules)
  nextOtPeriod() {
    const was = otName(this.half);
    this.half += 1;
    this.clock = OT_SECONDS;
    this.runClock = false;
    if ((this.half - 3) % 2 === 0) this.timeouts = { A: OT_TIMEOUTS, B: OT_TIMEOUTS };
    this.banner(`END OF ${was}`, `ON TO ${otName(this.half)} · NO TIES IN OVERTIME`, 2.2);
  }

  // Overtime: is the game over? Called between plays (see afterPlay).
  // Both teams get one possession; after that whoever is ahead wins. Exceptions, like the NFL:
  // a safety ends it right away, and a touchdown ends it if the scoring team is now ahead
  // and the other team already had the ball (otherwise they still kick or go for 2 first).
  otCheck() {
    const n = this.next;
    const lead = this.score.A !== this.score.B;
    const safety = this.otSafety;
    this.otSafety = false;
    if (n && n.kind === 'pat') {
      const s = n.team;
      if (this.otHas && this.otHas !== s) this.otDone[this.otHas] = true; // pick six: they lost it
      this.otDone[s] = true;
      this.otHas = null;
      return this.otDone.A && this.otDone.B && this.score[s] > this.score[this.other(s)];
    }
    if (n && n.kind === 'possession') {
      if (n.kickoff) { this.otDone[n.kickoff] = true; this.otHas = null; } // they scored
      else if (this.otHas && n.team !== this.otHas) { this.otDone[this.otHas] = true; this.otHas = null; }
    }
    if (safety && lead) return true;
    return this.otDone.A && this.otDone.B && lead;
  }

  // ---------------------------------------------------------------- play results
  endPlay(r) {
    const O = this.offense, D = this.defense;
    this.setPhase('dead');
    this.aim = null;
    this.deadHold = 1.8;
    this.next = { kind: 'same' };
    this.ret = false;
    this.ko = false;
    this.punt = false;
    this.ctrlKick = -1;
    this.battle = null;
    // Clock keeps running only after an in-bounds tackle with no change of possession
    this.runClock = r.type === 'tackle' && r.x > 10;
    const spotLos = (x) => x - 10;
    if (this.conv) return this.endTwoPoint(r);
    switch (r.type) {
      case 'td':
        this.score[O] += 6;
        this.gstats[O].tds++;
        this.statMax(O, 'longTd', Math.round(100 - this.los));
        this.celebBy = { i: this.ball.c, side: O };
        this.banner('TOUCHDOWN!', `${this.teams[O].name.toUpperCase()} +6 · EXTRA POINT OR GO FOR 2`, 2.8);
        this.deadHold = 2.8;
        this.next = { kind: 'pat', team: O };
        break;
      case 'pick6':
        this.score[D] += 6;
        this.gstats[D].tds++;
        if (this.retKind === 'int') this.gstats[D].pick6++;
        this.statMax(D, 'longTd', Math.round(Math.min(100, (this.retX || 10) - 10)));
        this.celebBy = { i: this.ball.c, side: D };
        this.banner(this.retKind === 'ko' ? 'KICK RETURN TOUCHDOWN!' : this.retKind === 'punt' ? 'PUNT RETURN TOUCHDOWN!' : this.retKind === 'fumble' ? 'SCOOP AND SCORE!' : 'PICK SIX!', `${this.teams[D].name.toUpperCase()} +6 · EXTRA POINT OR GO FOR 2`, 2.8);
        this.deadHold = 2.8;
        this.next = { kind: 'pat', team: D };
        break;
      case 'retdown': {
        if (r.x >= 110 && this.retOut) {
          // Took it out of the end zone and went down back in it: safety for the other team
          this.score[O] += 2;
          this.otSafety = this.half >= 3;
          this.banner('SAFETY!', `${this.teams[D].name.toUpperCase()} WENT DOWN IN THEIR OWN END ZONE · ${this.teams[O].name.toUpperCase()} +2`, 2.6);
          this.deadHold = 2.6;
          this.next = { kind: 'possession', team: O, los: 25 };
          break;
        }
        if (this.retKind === 'ko' || this.retKind === 'punt') {
          // Kickoff / punt return: the receiving team starts where the returner went down (or the punt died).
          // Touchback = their 25 on a kickoff, their 20 on a punt.
          const pu = this.retKind === 'punt';
          const tb = r.x >= 110;
          const spot = tb ? (pu ? 20 : 25) : clamp(Math.round(110 - r.x), 1, 99);
          const where = spot < 50 ? `OWN ${spot}` : spot === 50 ? 'MIDFIELD' : `OPP ${100 - spot}`;
          const what = tb ? 'TOUCHBACK' : !pu ? 'KICK RETURN' : r.fc ? 'FAIR CATCH' : r.downed ? 'PUNT DOWNED' : r.dead ? 'THE PUNT ROLLS DEAD' : r.oob ? 'PUNT OUT OF BOUNDS' : 'PUNT RETURN';
          this.banner(what, `${this.teams[D].name.toUpperCase()} BALL · ${where}`, 2);
          this.deadHold = 2;
          this.next = { kind: 'possession', team: D, los: spot };
          break;
        }
        // Interception / fumble returned to here: defense takes over, now attacking the other way
        const recv = r.x >= 110 ? 20 : clamp(Math.round((110 - r.x) * 2) / 2, 1, 99);
        const yds = Math.max(0, Math.round(this.lineX - r.x));
        const fum = this.retKind === 'fumble';
        this.banner(fum ? 'TURNOVER!' : 'INTERCEPTED!', r.x >= 110 ? 'TOUCHBACK'
          : fum ? `FUMBLE RECOVERED · ${this.teams[D].name.toUpperCase()} BALL` : `RETURNED ${yds} YDS · ${this.teams[D].name.toUpperCase()} BALL`, 2.2);
        this.deadHold = 2.2;
        this.next = { kind: 'possession', team: D, los: recv };
        break;
      }
      case 'touchback':
        // A fumble that rolls out of the other team's end zone: their ball at the 20
        this.banner('FUMBLE OUT OF THE END ZONE', `TOUCHBACK · ${this.teams[D].name.toUpperCase()} BALL`, 2.4);
        this.deadHold = 2.4;
        this.next = { kind: 'possession', team: D, los: 20 };
        break;
      case 'tackle':
      case 'oob': {
        if (r.x <= 10) {
          this.score[D] += 2;
          this.otSafety = this.half >= 3;
          this.banner('SAFETY!', `${this.teams[D].name.toUpperCase()} +2`, 2.4);
          this.deadHold = 2.4;
          this.next = { kind: 'possession', team: D, los: 25 };
          break;
        }
        const newLos = clamp(Math.round(spotLos(r.x) * 2) / 2, 1, 99);
        const gain = Math.round(newLos - this.los);
        const label = r.fumble ? (r.type === 'oob' ? 'FUMBLE OUT OF BOUNDS' : 'BALL IS DEAD')
          : r.sack ? 'SACKED!' : r.slide ? 'SLIDE' : r.dive ? 'DIVE!' : r.type === 'oob' ? 'OUT OF BOUNDS' : 'TACKLED';
        this.advance(newLos, label, `${gain >= 0 ? '+' : ''}${gain} YDS`);
        break;
      }
      case 'inc':
        this.advance(this.los, 'INCOMPLETE', r.sub || '');
        break;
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
      this.runClock = false;
      this.banner('TURNOVER ON DOWNS', '', 2.2);
      this.deadHold = 2.2;
      this.next = { kind: 'possession', team: this.defense, los: clamp(100 - newLos, 1, 99) };
    }
  }

  // ---------------------------------------------------------------- tries + kickoffs
  aiConvert(side) {
    const diff = this.score[side] - this.score[this.other(side)]; // already counts the touchdown
    // Down by 2 (like after the other team scored a touchdown AND a 2-point try): always go for 2 to tie it
    if (diff === -2) return 'two';
    if (this.half >= 3) return 'kick'; // overtime: tie it up with the kick
    // The 2-point chart: down 5, 9, 10 or 13, up 1, 5 or 12. Easier computers don't always follow it.
    const chart = [-5, -9, -10, -13, 1, 5, 12].includes(diff);
    const late = this.half === 2;
    if (chart && (late || diff < 0) && Math.random() < this.lv.smart) return 'two';
    // Otherwise it usually kicks, but now and then it gambles
    return Math.random() < (late ? 0.04 : 0.08) ? 'two' : 'kick';
  }

  startTwoPoint(side) {
    this.offense = side;
    this.startPossession(TWO_PT_LOS);
    this.conv = true;
    this.runClock = false;
    this.banner('GOING FOR 2!', 'ONE PLAY FROM THE 3', 1.6);
    this.enterPresnap();
  }

  // Any 2-point play: in the end zone = +2, anything else = no good. A defense that
  // takes it back all the way (interception or fumble return) scores 2 instead.
  endTwoPoint(r) {
    const O = this.offense, D = this.defense;
    this.conv = false;
    this.runClock = false;
    this.deadHold = 2.4;
    if (r.type === 'td') {
      this.score[O] += 2;
      this.gstats[O].twoPt++;
      this.banner('2-POINT CONVERSION IS GOOD!', `${this.teams[O].name.toUpperCase()} +2`, 2.4);
    } else if (r.type === 'pick6') {
      this.score[D] += 2;
      this.banner('DEFENSIVE 2-POINT RETURN!', `${this.teams[D].name.toUpperCase()} +2`, 2.4);
    } else {
      this.banner('2-POINT TRY FAILED', r.type === 'inc' ? 'INCOMPLETE' : 'STOPPED SHORT', 2.4);
    }
    // The team that scored the touchdown kicks off
    this.next = { kind: 'possession', team: D, los: 25, kickoff: O };
  }

  // Kickoff: the kicker kicks it to the middle of the end zone and the receiving team returns it.
  // Played in the kicking team's direction (they're "offense" until the return ends).
  // onside = a short kick along the ground the kicking team tries to get back.
  // Before every kickoff the kicker picks the power on a bar (top of the bar = max power).
  startKickoff(K, onside = false) {
    this.offense = K;
    this.conv = false;
    this.startPossession(KO_SPOT);
    this.enterPresnap();
    this.ko = true;
    this.ret = true;
    this.retOut = false;
    this.retKind = 'ko';
    this.runClock = false;
    const L = this.lineX, P = this.players;
    // kicking team: the kicker behind the ball, five cover men spread across the line
    P[0].role = 'K'; P[0].x = L - 7; P[0].y = CY; P[0].spd = 6.4;
    const lanes = [4, 13, 22, 31.3, 40.3, 49.3];
    for (let i = 1; i < 7; i++) Object.assign(P[i], { role: 'KC', x: L - 1, y: lanes[i - 1], spd: 7.0 });
    // receiving team: two lines of blockers and the returner deep in the end zone
    const wall = [[84, 10], [84, 43.3], [78, 19], [78, 34.3], [94, 22], [94, 31.3]];
    for (let j = 0; j < 6; j++) Object.assign(P[7 + j], { role: 'KR', x: wall[j][0], y: wall[j][1], spd: 6.6 });
    Object.assign(P[13], { role: 'KR', x: 114, y: CY, spd: 7.4 });
    if (onside) {
      // Onside: the cover team bunches up, the receiving "hands team" waits 10-15 yards away
      const ol = [12, 17.5, 23, 30.3, 35.8, 41.3];
      for (let i = 1; i < 7; i++) Object.assign(P[i], { x: L - 1, y: ol[i - 1] });
      const hw = [[L + 11, 12], [L + 11, 20], [L + 11, 26.6], [L + 11, 33.3], [L + 11, 41.3], [L + 16, 22]];
      for (let j = 0; j < 6; j++) Object.assign(P[7 + j], { x: hw[j][0], y: hw[j][1] });
      Object.assign(P[13], { x: L + 16, y: 31.3 });
    }
    for (const p of P) { p.route = null; p.cov = null; p.blitz = false; p.assign = null; }
    this.ball = { st: 'tee', c: -1, x: L, y: CY, h: 0.25 };
    this.onside = onside;
    this.kpow = { id: ++this.kickId, side: K, onside, spd: KPOW_SPEED, pos: null, aiAt: rand(0.8, 1.4) };
    this.koT = 0;
    this.ctrlKick = -1;
    this.ctrlDef = this.isAI(this.defense) ? -1 : 13; // the returner is yours
    this.playType = 'ko';
    this.thrown = true;
    this.setPhase('live');
    this.liveT = 0;
  }

  // Punt: a real punt formation at the line of scrimmage. The punter picks the power on the same bar as a
  // kickoff (about 30 to 50 yards), the cover team runs down (2 gunners wide), the returner waits deep.
  // The returner can catch it and run, call a fair catch (E / F), let it bounce, or muff it (a live ball).
  startPunt(K) {
    this.offense = K;
    this.conv = false;
    this.enterPresnap();   // lines everyone up at the current spot (and clears ko / ret)
    const L = this.lineX, P = this.players;
    this.ko = true; this.punt = true; this.ret = true; this.retOut = false; this.retKind = 'punt';
    this.onside = false;
    this.runClock = false;
    // punting team: the punter 13 yards back, 2 gunners split wide, a line + a personal protector
    Object.assign(P[0], { role: 'K', x: L - 13, y: CY, spd: 6.4 });
    const cover = [[L - 0.6, 3.5, 7.4], [L - 0.6, FIELD_H - 3.5, 7.4], [L - 0.6, CY - 2.4, 6.8], [L - 0.6, CY, 6.8], [L - 0.6, CY + 2.4, 6.8], [L - 5, CY + 1.5, 6.8]];
    for (let i = 1; i < 7; i++) Object.assign(P[i], { role: 'KC', x: cover[i - 1][0], y: cover[i - 1][1], spd: cover[i - 1][2] });
    // returning team: rushers on the line, 2 men on the gunners, a deep blocker and the returner
    const deep = Math.min(L + 44, 117);
    const ret = [[L + 1.2, CY - 2.4], [L + 1.2, CY + 2.4], [L + 1.2, CY], [L + 2.5, 6.5], [L + 2.5, FIELD_H - 6.5], [Math.min(L + 30, 112), CY]];
    for (let j = 7; j < 13; j++) Object.assign(P[j], { role: 'KR', x: Math.min(ret[j - 7][0], 118), y: ret[j - 7][1], spd: 6.6 });
    Object.assign(P[13], { role: 'KR', x: deep, y: CY, spd: 7.4 });
    for (const p of P) { p.route = null; p.cov = null; p.blitz = false; p.assign = null; p.fc = false; }
    this.ball = { st: 'tee', c: -1, x: P[0].x, y: CY, h: 0.9, punt: true };
    this.kpow = { id: ++this.kickId, side: K, onside: false, punt: true, spd: KPOW_SPEED, pos: null, aiAt: rand(0.8, 1.4) };
    this.koT = 0;
    this.ctrlKick = -1;
    this.ctrlDef = this.isAI(this.defense) ? -1 : 13; // the returner is yours
    this.playType = 'ko';
    this.thrown = true;
    this.fumbled = false;
    this.setPhase('live');
    this.liveT = 0;
    this.banner('PUNT', `${this.teams[K].name.toUpperCase()} PUNTS TO ${this.teams[this.other(K)].name.toUpperCase()}`, 1.2);
  }

  // The returner drops the punt: a live ball. The punting team keeps it if they fall on it; the returning
  // team can scoop it up and run. Everyone gets a normal role for the scramble.
  muffPunt() {
    const P = this.players, R = P[13];
    const roles = ['RB', 'WR', 'WR', 'OL', 'OL', 'OL', 'OL', 'DL', 'DL', 'LB', 'LB', 'CB', 'CB', 'S'];
    P.forEach((p, i) => { p.role = roles[i]; p.fc = false; });
    this.ko = false; this.punt = false; this.ret = false; this.kpow = null;
    this.ctrlKick = -1;
    this.playType = 'run';
    this.fumbled = true;
    this.thrown = true;
    R.stun = 0.9;
    const a = Math.random() * Math.PI * 2;
    this.ball = { st: 'loose', c: -1, from: 13, muff: true, x: R.x, y: R.y, h: 0.9, vx: Math.cos(a) * rand(2, 4), vy: Math.sin(a) * rand(2, 4), vz: rand(1.5, 3), lt: 0 };
    for (const p of P) { p.eng = -1; p.engT = 0; p.blk = 0; p.blkCd = 0; }
    this.looseCtl = -1;
    if (!this.isAI(this.defense)) this.ctrlDef = -1;
    this.banner('MUFFED PUNT!', 'LIVE BALL! GET IT!', 1.6);
  }

  // Kicking team human: Q = the cover man closest to the ball (again = the next closest)
  cycleKick() {
    const P = this.players, b = this.ball;
    const order = [1, 2, 3, 4, 5, 6, 0].filter((i) => P[i].stun <= 0).sort((a, c) => dist(P[a], b) - dist(P[c], b));
    if (!order.length) return;
    const at = order.indexOf(this.ctrlKick);
    this.ctrlKick = at < 0 || order[0] !== this.ctrlKick ? order[0] : order[(at + 1) % order.length];
  }

  // Run-up, kick and the ball in the air until the returner has it
  updateKickFlight(dt, inp) {
    const P = this.players, b = this.ball, L = this.lineX;
    const O = this.offense, D = this.defense;
    const oIn = inp[O];
    this.koT += dt;
    this.liveT += dt;
    this.sprinting = { A: false, B: false };
    const kHuman = !this.isAI(O);
    const R = P[13];
    const kp = this.kpow;
    const punt = this.punt;
    if (b.st === 'tee' && kp && kp.pos == null) {
      // Everyone waits while the kicker picks the power
      let pos = null;
      if (this.isAI(O)) {
        if (this.koT >= kp.aiAt) {
          const lo = this.aiLevel === 'insane' ? 0.95 : this.aiLevel === 'hard' ? 0.85 : this.aiLevel === 'easy' ? 0.45 : 0.7;
          pos = kp.onside ? rand(0.3, 0.55) : rand(lo, 1);
        }
      } else {
        for (const it of oIn.intents) if (it.type === 'kpow' && it.id === kp.id && Number.isFinite(+it.pos)) { pos = clamp(+it.pos, 0, 1); break; }
      }
      if (pos === null && this.koT > KPOW_WAIT) { pos = 0.35; this.banner('TOO SLOW!', punt ? 'A SHANKED PUNT' : 'A WEAK KICK', 1.2); }
      for (const p of P) this.steer(p, 0, 0, 0, dt);
      if (pos === null) return;
      kp.pos = pos;
      this.koT = 0;
      return;
    }
    if (b.st === 'tee' && punt) {
      // The snap: the punter catches it, takes a step and boots it
      for (const p of P) this.steer(p, 0, 0, 0, dt);
      b.x = P[0].x; b.y = P[0].y;
      if (this.koT > 0.6) {
        const pw = kp && kp.pos != null ? kp.pos : 1;
        const d = 30 + 20 * pw + rand(-2, 2) + (this.ratings ? 12 * (this.stat(O, 'K', 'KPW') - 0.5) : 0); // a big leg punts farther
        const sx = P[0].x, tx = Math.min(L + d, 126), ty = clamp(CY + rand(-9, 9), 3, FIELD_H - 3), T = 2.9 + 1.1 * pw, h0 = 1.2;
        this.ball = { st: 'air', c: -1, punt: true, x: sx, y: CY, h: h0, vx: (tx - sx) / T, vy: (ty - CY) / T,
          vz: (CATCH_H - h0 + 0.5 * GRAVITY * T * T) / T, tx, ty, ft: 0, T, tried: {} };
        this.clock = Math.max(0, this.clock - 4);
        if (kHuman) this.ctrlKick = 1; // start on a gunner
      }
    } else if (b.st === 'tee') {
      // The kicker runs up to the ball; the cover team starts with him
      this.seek(P[0], L, CY, 0.95, dt);
      for (let i = 1; i < 7; i++) this.steer(P[i], 1, 0, this.koT > 0.5 ? 0.45 : 0, dt);
      for (let j = 7; j < 14; j++) this.steer(P[j], 0, 0, 0, dt);
      if (this.koT > 0.8 && (dist(P[0], b) < 0.8 || this.koT > 1.6)) {
        const pw = kp && kp.pos != null ? kp.pos : 1;
        if (this.onside) {
          // A short kick along the ground: the bar picks how far it rolls (6-20 yards)
          const d = 6 + 14 * pw;
          this.ball = { st: 'onside', c: -1, x: L, y: CY, h: 0.25, t: 0, T: 0.9 + d * 0.05, sx: L, ex: L + d, ey: clamp(CY + rand(-5, 5), 4, FIELD_H - 4), tx: L + d, ty: CY };
          this.ball.ty = this.ball.ey;
          return;
        }
        // Boom: the power bar picks how deep (full power = the middle of the end zone, high and long)
        const tx = Math.min(117, 75 + 40 * pw + rand(-1.5, 1.5)), ty = CY + rand(-3, 3), T = rand(2.2, 2.5) + 0.9 * pw, h0 = 0.25;
        this.ball = { st: 'air', c: -1, x: L, y: CY, h: h0, vx: (tx - L) / T, vy: (ty - CY) / T,
          vz: (CATCH_H - h0 + 0.5 * GRAVITY * T * T) / T, tx, ty, ft: 0, T, tried: {} };
        if (kHuman) this.ctrlKick = 3; // start on a cover man in the middle of the field
      }
    } else if (b.st === 'onside') {
      return this.stepOnside(dt);
    } else {
      if (kHuman) for (const it of oIn.intents) if (it.type === 'cycle') this.cycleKick(); else if (it.type === 'pick') this.pickKick(it.i);
      const dIn = inp[D];
      const rHuman = !this.isAI(D);
      // Punt: E / F (or the action button) waves for a fair catch while it's in the air
      if (punt && b.st === 'air' && !R.fc) {
        let wave = false;
        if (rHuman) { for (const it of dIn.intents) if (it.type === 'e' || it.type === 'kneel') wave = true; }
        else if (b.ft > b.T - 0.9 && b.tx < 108) {
          // computer returner: fair catch when a cover man will be right on top of him
          wave = [1, 2, 3, 4, 5, 6].some((i) => Math.hypot(P[i].x - b.tx, P[i].y - b.ty) < 5);
        }
        if (wave) { R.fc = true; this.banner('FAIR CATCH', 'NO RETURN · NOBODY CAN HIT HIM', 1); }
      }
      // Ball in flight (or rolling after it lands)
      if (b.st === 'air') {
        b.ft += dt;
        b.vz -= GRAVITY * dt;
        if (this.wind) { b.vx += this.windX() * KICK_WIND * dt; b.vy += this.wind.y * KICK_WIND * dt; }
        b.x += b.vx * dt; b.y += b.vy * dt; b.h += b.vz * dt;
        this.aimPoint();
        if (b.vz < 0 && b.h <= CATCH_H + 0.3 && Math.hypot(R.x - b.x, R.y - b.y) < 1.6) return this.koCatch();
        if (b.h <= 0) {
          b.st = 'roll'; b.h = 0; b.vz = Math.abs(b.vz) * 0.35;
          if (punt) { b.vz = Math.abs(b.vz) + 2.5; b.rt = 0; this.banner('IT BOUNCES!', '', 0.8); }   // punts take wild hops
        }
      } else {
        this.ballPhysics(dt);
        if (b.h < 0.9 && Math.hypot(R.x - b.x, R.y - b.y) < 0.8) return this.koCatch();
        if (punt) {
          // A bouncing punt: in the end zone = touchback; a cover man touches it = downed there; stops = dead
          b.rt = (b.rt || 0) + dt;
          if (b.x >= 110) return this.endPlay({ type: 'retdown', x: 115 });
          if (b.h < 0.6 && b.rt > 0.3 && [1, 2, 3, 4, 5, 6].some((i) => Math.hypot(P[i].x - b.x, P[i].y - b.y) < 0.9)) return this.endPlay({ type: 'retdown', x: b.x, downed: true });
          if (b.h < 0.15 && Math.hypot(b.vx, b.vy) < 0.6) return this.endPlay({ type: 'retdown', x: b.x, dead: true });
        }
      }
      // Out the back of the end zone: touchback. Out the side: their ball where it went out.
      if (b.x > FIELD_W) return this.endPlay({ type: 'retdown', x: 115 });
      if (b.y < 0 || b.y > FIELD_H) return this.endPlay({ type: 'retdown', x: clamp(b.x, 11, 115), oob: true });
      const land = b.st === 'air' ? { x: b.tx, y: b.ty } : { x: b.x + b.vx * 0.3, y: b.y + b.vy * 0.3 };
      // Kicker trails as the safety; the cover team sprints down in its lanes, closing on the ball
      this.seek(P[0], Math.min(land.x - 30, L + 22), CY, 0.8, dt);
      for (let i = 1; i < 7; i++) {
        const p = P[i];
        if (kHuman && i === this.ctrlKick) {
          const k = this.keysDir(oIn.keys || {});
          const base = p.spd; p.spd = HUMAN_DEF_SPEED;
          this.humanSteer(p, O, k.x, k.y, 1, oIn.keys || {}, dt);
          p.spd = base;
          continue;
        }
        const lane = p.y + (land.y - p.y) * Math.min(1, b.ft / 6);
        this.seek(p, Math.min(land.x - 3, 109), lane, 1, dt);
      }
      // Blockers drop back in front of the returner; the returner goes to the ball
      for (let j = 7; j < 13; j++) {
        const p = P[j];
        const depth = j < 9 ? 24 : j < 11 ? 30 : 17;
        this.seek(p, land.x - depth, p.y + (land.y - p.y) * 0.15, 0.85, dt);
      }
      if (punt && rHuman && b.st === 'air' && !R.fc && this.keysMoving(dIn.keys)) {
        // you steer the returner: get under it, or run away from it and let it bounce
        const k = this.keysDir(dIn.keys);
        this.humanSteer(R, D, k.x, k.y, 1, dIn.keys, dt);
      } else if (punt && !rHuman && b.st === 'air' && b.tx >= 107) {
        this.seek(R, Math.min(b.tx - 7, 106), b.ty, 0.8, dt);   // computer: let a deep one bounce into the end zone
      } else this.seek(R, land.x, land.y, 1, dt);
    }
    for (const p of P) {
      p.x = clamp(p.x + p.vx * dt, 0.3, FIELD_W - 0.3);
      p.y = clamp(p.y + p.vy * dt, 0.4, FIELD_H - 0.4);
    }
    this.separate(-1);
  }

  // Onside kick: the ball hops along the ground, both teams crash in, then a pile-up decides it
  stepOnside(dt) {
    const P = this.players, b = this.ball;
    b.t += dt;
    const u = Math.min(1, b.t / b.T), e = 1 - (1 - u) * (1 - u);
    b.x = b.sx + (b.ex - b.sx) * e;
    b.y = CY + (b.ey - CY) * e;
    b.h = 0.15 + Math.abs(Math.sin(u * Math.PI * 3.5)) * 1.3 * (1 - u);   // bouncing hops that die down
    const spot = { x: b.ex, y: b.ey };
    this.seek(P[0], b.sx + 3, CY, 0.6, dt);
    for (let i = 1; i < 14; i++) {
      const p = P[i];
      const ang = (i / 13) * Math.PI * 2;   // everyone dives into a pile around the ball
      this.seek(p, spot.x + Math.cos(ang) * 1.1, spot.y + Math.sin(ang) * 1.1, 1, dt);
    }
    for (const p of P) {
      p.x = clamp(p.x + p.vx * dt, 0.3, FIELD_W - 0.3);
      p.y = clamp(p.y + p.vy * dt, 0.4, FIELD_H - 0.4);
    }
    this.separate(-1);
    if (b.t > b.T + 0.7) this.resolveOnside();
  }

  resolveOnside() {
    const b = this.ball, side = this.offense, other = this.defense;
    const fx = b.ex, d = Math.round(b.ex - b.sx);
    const keep = d >= 10 && Math.random() < ONSIDE_CHANCE;
    this.ko = false; this.ret = false; this.onside = false; this.kpow = null;
    this.ctrlKick = -1;
    this.runClock = false;
    this.deadHold = 2.4;
    this.clock = Math.max(0, this.clock - 4);
    b.st = 'dead'; b.h = 0;
    for (const p of this.players) { p.fallT = 0.001; p.fallDir = Math.sign(fx - p.x) || 1; }   // the pile goes down
    if (keep) {
      this.next = { kind: 'possession', team: side, los: clamp(Math.round(fx - 10), 1, 99) };
      this.banner('ONSIDE KICK RECOVERED!', `${this.teams[side].name.toUpperCase()} KEEPS THE BALL!`, 2.6);
    } else {
      this.next = { kind: 'possession', team: other, los: clamp(Math.round(110 - fx), 1, 99) };
      this.banner(d < 10 ? "IT DIDN'T GO 10 YARDS" : 'ONSIDE KICK FAILED', `${this.teams[other].name.toUpperCase()} RECOVERS AFTER ${d} YARDS`, 2.6);
    }
    this.setPhase('dead');
  }

  keysMoving(keys) { const k = this.keysDir(keys || {}); return Math.abs(k.x) + Math.abs(k.y) > 0; }

  // The returner has it: now it plays like any return
  koCatch() {
    const P = this.players, R = P[13];
    if (this.punt) {
      const inAir = this.ball.st === 'air';
      if (Math.random() < (R.fc ? 0.02 : inAir ? PUNT_MUFF : PUNT_MUFF * 0.6)) return this.muffPunt();
      if (R.fc && inAir) return this.endPlay({ type: 'retdown', x: R.x >= 110 ? 115 : R.x, fc: true });   // in the end zone = touchback
    }
    this.retOut = R.x < 110;
    this.ball = { st: 'held', c: 13, x: R.x, y: R.y, h: 0.9 };
    this.kpow = null;
    for (const p of P) { p.eng = -1; p.engT = 0; p.blk = 0; p.blkCd = 0; }
    if (!this.isAI(this.defense)) this.ctrlDef = 13;
    if (!this.isAI(this.offense)) { this.ctrlKick = -1; this.cycleKick(); }
    this.banner(this.punt ? 'PUNT RETURN!' : 'KICK RETURN!', R.x >= 110 && !this.isAI(this.defense) ? 'STAY IN THE END ZONE FOR A TOUCHBACK' : '', 1.1);
  }

  aiKickoff(side) {
    const behind = this.score[this.other(side)] - this.score[side];
    return behind > 0 && behind <= 16 && this.clock < 75 ? 'onside' : 'kick';
  }

  kickOff(side, onside) {
    const other = this.other(side);
    this.runClock = false;
    this.startKickoff(side, onside);
    if (onside) this.banner('ONSIDE KICK!', `${this.teams[side].name.toUpperCase()} TRIES TO GET IT BACK`, 1.4);
    else this.banner('KICKOFF', `${this.teams[side].name.toUpperCase()} KICKS TO ${this.teams[other].name.toUpperCase()}`, 1.4);
  }

  afterPlay() {
    if (this.half >= 3 && this.otCheck()) return this.finish();
    if (this.half >= 3 && this.clock <= 0 && !(this.next && this.next.kind === 'pat')) this.nextOtPeriod();
    if (this.next && this.next.kind === 'pat') {
      // The try (extra point or 2-point play) happens even if time has run out
      this.convTeam = this.next.team;
      this.next = null;
      this.ctrlDef = -1;
      // First the celebration: zoom in on the scorer, who picks an emote
      const cb = this.celebBy;
      this.celebBy = null;
      if (cb && this.players[cb.i]) { this.cel = { i: cb.i, side: cb.side, em: null, t: 0 }; return this.setPhase('celebrate'); }
      return this.setPhase('convert');
    }
    if (this.next && this.next.kind === 'possession' && this.next.kickoff && this.half >= 2 && this.clock > 0) {
      // 2nd half, after a score: the scoring team picks a kickoff or an onside kick
      this.kickTeam = this.next.kickoff;
      this.next = null;
      this.ctrlDef = -1;
      this.runClock = false;
      return this.setPhase('kickoff');
    }
    if (this.next && this.next.kind === 'possession' && this.next.kickoff && this.clock > 0) {
      // 1st half, after a score: kick off
      const k = this.next.kickoff;
      this.next = null;
      return this.startKickoff(k);
    }
    if (this.next && this.next.kind === 'possession') {
      this.offense = this.next.team;
      this.otHas = this.offense;
      this.startPossession(this.next.los);
      this.ctrlDef = -1;
      this.runClock = false;
    }
    this.next = null;
    if (this.clock <= 0) return this.endPeriod();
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
      // [x, y, vx, vy, down, pose, fall progress, fall direction]
      // pose: 1 = diving, 2 = jumping, 3 = falling from a tackle, 4 = spin move, 5 = slide, 6 = hurdle
      p: this.players.map((p) => {
        const falling = p.fallT > 0;
        const pose = p.dive > 0 ? (p.slide ? 5 : 1) : falling ? 3 : p.juke ? (p.juke.k === 'spin' ? 4 : 6) : p.jump > 0 ? 2 : 0;
        return [r2(p.x), r2(p.y), r2(p.vx), r2(p.vy), p.stun > 0 && !pose ? 1 : 0, pose,
          falling ? r2(Math.min(1, p.fallT / 0.4)) : 0, falling ? p.fallDir : 0];
      }),
      b: { st: b.st, x: r2(b.x), y: r2(b.y), h: r2(b.h || 0), c: b.c, tx: r2(b.tx || 0), ty: r2(b.ty || 0),
        v: b.st === 'air' || b.st === 'loose' ? [r2(b.vx || 0), r2(b.vy || 0), r2(b.vz || 0)] : null },   // so screens can keep it moving between updates
      rt: this.phase === 'presnap' ? [1, 2, 3].map((i) => this.players[i].route) : null,
      rr: this.phase === 'presnap' ? this.rerolls : 0,
      m: this.msgT > 0 ? this.msg : '',
      ms: this.msgT > 0 ? this.sub : '',
      toss: { ...this.toss, caller: this.caller },
      cd: this.ctrlDef,
      cv: this.conv ? 1 : 0, // 2-point try in progress
      ko: this.ko ? 1 : 0,   // kickoff in progress
      kp: this.ko && this.kpow ? { id: this.kpow.id, s: this.kpow.side, spd: this.kpow.spd, on: this.kpow.onside ? 1 : 0, pu: this.kpow.punt ? 1 : 0, done: this.kpow.pos != null, pos: this.kpow.pos != null ? r2(this.kpow.pos) : null } : null,
      pu: this.ko && this.punt ? 1 : 0,                                       // a punt in progress
      fc: this.ko && this.punt && this.players[13] && this.players[13].fc ? 1 : 0, // the returner called a fair catch
      kc: this.ret ? this.ctrlKick : -1, // kicking team / chasing player the human steers
      wx: this.weather,
      fv: this.phase === 'fum_vote' ? { A: this.fumVote.A !== null, B: this.fumVote.B !== null } : null,
      fp: this.fumPct,
      wv: this.phase === 'wx_vote' ? { A: this.wxVote.A !== null, B: this.wxVote.B !== null } : null,
      wd: this.wind ? r2(this.windX()) : 0,
      lv: this.aiSide ? this.aiLevel : null,
      sd: this.showdown ? 1 : 0,
      ch: this.chaos ? 1 : 0,
      ct: this.phase === 'convert' ? this.convTeam : this.phase === 'kickoff' ? this.kickTeam : null, // who is choosing
      lc: this.ball.st === 'loose' ? this.looseCtl : -1, // offense player chasing a fumble
      cr: this.ball.st === 'air' && this.ctrlRec >= 0 ? this.ctrlRec : -1, // receiver the offense took over with Q mid-throw
      aim: this.aim,
      fg: this.canFG(),
      over: this.over,
      t: this.teams,
      cel: this.cel ? { i: this.cel.i, s: this.cel.side, em: this.cel.em, t: r2(this.cel.t) } : null,
      gs: this.over ? this.gstats : null,
      to: { ...this.timeouts },
      rc: this.runClock,
      st: { A: r2(this.stamina.A), B: r2(this.stamina.B) },
      sp: { ...this.sprinting },
      ret: this.ret,
      ro: this.ret && this.retOut ? 1 : 0,
      bt: this.battle ? {
        t: r2(this.battle.t), cd: BATTLE_COUNTDOWN, len: BATTLE_CLICK,
        o: this.battle.n.O, d: this.battle.n.D, rec: this.battle.rec, def: this.battle.def,
      } : null,
      kk: this.kick ? { id: this.kick.id, kind: this.kick.kind, side: this.kick.side, dist: this.kick.dist, spd: this.kick.spd, g0: this.kick.g0, g1: this.kick.g1, done: !!this.kick.done, good: !!this.kick.good, pos: this.kick.pos != null ? r2(this.kick.pos) : null } : null,
    };
  }
}
