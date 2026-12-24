// DYNASTY: run your own franchise through seasons against computer teams.
// The franchise (roster, contracts, draft, facilities, staff...) is saved in this browser.
// The season record (and the gold/rank rewards) is kept by the database: see dynasty_* in schema.sql.
// Rules that match the database: 12 regular-season games, 7 wins makes the playoffs, then a semifinal and
// the championship.
import { xmasScr, xmasCardHtml, xmasTitleTree } from './menu-fx.js';


const KEY = (uid) => `sbr_dynasty_${uid || 'local'}`;
const REG_GAMES = 12;
const PLAYOFF_WINS = 7;
const CAP = 100;          // salary cap, in $M
const ROSTER_MAX = 24;
const DRAFT_ROUNDS = 7;   // a new franchise and every offseason: 7 rounds, one pick per team per round
const SLOTS = ['QB', 'RB', 'WR', 'WR', 'OL', 'DL', 'LB', 'CB', 'S', 'K'];
const POS_LIST = ['QB', 'RB', 'WR', 'OL', 'DL', 'LB', 'CB', 'S', 'K'];
const POS_NAME = { QB: 'QUARTERBACK', RB: 'RUNNING BACK', WR: 'WIDE RECEIVER', OL: 'LINEMAN', DL: 'D-LINEMAN', LB: 'LINEBACKER', CB: 'CORNERBACK', S: 'SAFETY', K: 'KICKER' };
const LEAGUE = [
  ['COMETS', 'orange'], ['IRONCLADS', 'black'], ['THUNDERHAWKS', 'yellow'], ['SEA WOLVES', 'blue'],
  ['RATTLERS', 'green'], ['GRIZZLIES', 'red'], ['BLIZZARD', 'white'], ['MONARCHS', 'violet'],
  ['NIGHT OWLS', 'indigo'], ['STAMPEDE', 'orange'], ['VOLCANOES', 'red'], ['STINGRAYS', 'blue'],
];
const FIRST = ['JAX', 'TREY', 'MARCUS', 'DEV', 'COLE', 'ELI', 'MALIK', 'RYDER', 'TOMMY', 'ANDRE', 'BEAU', 'KAI', 'DARIUS', 'MILES', 'OWEN', 'ZEKE', 'LUKE', 'TYRESE', 'NICO', 'GRANT', 'REGGIE', 'CALEB', 'JALEN', 'BRODY', 'ISAIAH', 'WES', 'DANTE', 'HANK', 'OSCAR', 'RICO'];
const LAST = ['STONE', 'BROOKS', 'RIVERS', 'HAYES', 'CARTER', 'BANKS', 'FOSTER', 'KNIGHT', 'PRICE', 'WELLS', 'COLEMAN', 'REED', 'HOLT', 'MASON', 'VANCE', 'PIERCE', 'FLOYD', 'GRAVES', 'NASH', 'BOONE', 'CROSS', 'DUKE', 'LANE', 'MOORE', 'QUINN', 'SHAW', 'TATE', 'WADE', 'YORK', 'BLAZE'];
const STAFF_FIRST = ['BIG', 'OLD', 'DOC', 'SARGE', 'SKIP', 'COACH'];

const rnd = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Math.random().toString(36).slice(2, 10);

// ---------- players ----------
// Every position has its own stats, each with a range for that position (a lineman is never as fast as a
// corner). OVR = the average of where each stat sits in its range, on a 40-99 scale. Stars come from OVR.
// In games each stat does something (see stat() in src/game/engine.js).
export const STATS = {
  QB: [['THP', 'THROW POWER', 55, 99], ['ACC', 'ACCURACY', 50, 99], ['SPD', 'SPEED', 45, 90], ['AGI', 'AGILITY', 45, 90]],
  RB: [['SPD', 'SPEED', 70, 99], ['AGI', 'AGILITY', 65, 99], ['STR', 'STRENGTH', 50, 95], ['CAR', 'BALL SECURITY', 50, 99]],
  WR: [['SPD', 'SPEED', 72, 99], ['AGI', 'AGILITY', 65, 99], ['CTH', 'CATCHING', 55, 99], ['JMP', 'JUMPING', 50, 99]],
  OL: [['BLK', 'PASS BLOCK', 55, 99], ['STR', 'RUN BLOCK', 60, 99], ['SPD', 'SPEED', 35, 70]],
  DL: [['RSH', 'PASS RUSH', 50, 99], ['STR', 'STRENGTH', 60, 99], ['SPD', 'SPEED', 50, 88], ['TKL', 'TACKLING', 50, 95]],
  LB: [['TKL', 'TACKLING', 55, 99], ['SPD', 'SPEED', 60, 92], ['COV', 'COVERAGE', 45, 90], ['AGI', 'AGILITY', 55, 92]],
  CB: [['SPD', 'SPEED', 75, 99], ['COV', 'COVERAGE', 55, 99], ['HND', 'HANDS', 45, 95], ['AGI', 'AGILITY', 70, 99]],
  S: [['SPD', 'SPEED', 70, 97], ['COV', 'COVERAGE', 55, 99], ['HND', 'HANDS', 45, 95], ['TKL', 'TACKLING', 50, 95]],
  K: [['KPW', 'KICK POWER', 50, 99], ['KAC', 'KICK ACCURACY', 50, 99]],
};
export const STAT_TIPS = {
  THP: 'HOW FAR AND HOW FAST HIS PASSES GO', ACC: 'HOW CLOSE HIS THROWS LAND TO WHERE YOU AIM', SPD: 'TOP SPEED',
  AGI: 'HOW QUICKLY HE CUTS AND GETS UP TO SPEED', STR: 'BREAKING TACKLES (RUNNERS) / PUSHING IN THE RUN GAME (LINEMEN)',
  CAR: 'HOLDING ON TO THE BALL (FEWER FUMBLES)', CTH: 'CATCHING IN TRAFFIC', JMP: 'HOW HIGH HE LEAPS FOR THE BALL',
  BLK: 'HOW LONG HE HOLDS OFF PASS RUSHERS', RSH: 'HOW FAST HE BEATS BLOCKS TO GET TO THE QB', TKL: 'BRINGING THE BALL CARRIER DOWN (FEWER BROKEN TACKLES)',
  COV: 'KNOCKING AWAY PASSES IN TRAFFIC', HND: 'INTERCEPTIONS', KPW: 'FIELD GOAL RANGE, SLOWER KICK BAR ON LONG KICKS AND LONGER PUNTS', KAC: 'A WIDER GREEN ZONE ON THE KICK BAR',
};
const statNorm = (pos, k, v) => { const s = STATS[pos].find((x) => x[0] === k); return s ? clamp((v - s[2]) / (s[3] - s[2]), 0, 1) : 0.5; };
export function ovrOf(p) {
  const list = STATS[p.pos];
  return clamp(Math.round(40 + 59 * list.reduce((a, [k]) => a + statNorm(p.pos, k, p.st[k]), 0) / list.length), 40, 99);
}
// Stars: 0.5 to 5 in half steps, from OVR (99 = 5 stars)
export const starsOf = (ovr) => clamp(Math.round(((ovr - 40) / 59) * 10) / 2, 0.5, 5);
export const starsHtml = (s, extra = '') => `<span class="dyn-stars ${extra}" style="--s:${s}" title="${s} STAR${s === 1 ? '' : 'S'}">★★★★★</span>`;
function genStats(pos, ovr) {
  const base = (clamp(ovr, 40, 99) - 40) / 59;
  const st = {};
  for (const [k, , lo, hi] of STATS[pos]) st[k] = Math.round(lo + (hi - lo) * clamp(base + rnd(-0.14, 0.14), 0, 1));
  return st;
}
function salaryFor(ovr, pos) {
  const base = clamp((ovr - 45) * 0.42, 0.6, 22);
  return Math.round(base * (pos === 'QB' ? 1.5 : pos === 'K' ? 0.5 : 1) * 10) / 10;
}
function makePlayer(pos, ovr, age) {
  const a = age ?? ri(22, 31);
  const p = { id: uid(), name: `${pick(FIRST)} ${pick(LAST)}`, pos, age: a, st: genStats(pos, ovr), up: 0, yrs: ri(1, 4), mor: ri(55, 80), inj: 0 };
  p.ovr = ovrOf(p);
  p.pot = clamp(p.ovr + (a < 25 ? ri(4, 18) : a < 28 ? ri(0, 8) : ri(0, 2)), p.ovr, 99);
  p.sal = salaryFor(p.ovr, pos);
  return p;
}
// Upgrade points: what +1 in a stat costs (more the higher it already is in its range)
export const upCost = (p, k) => 1 + Math.floor(statNorm(p.pos, k, p.st[k]) * 4);
function canUpgrade(p, k) {
  const s = STATS[p.pos].find((x) => x[0] === k);
  if (!s || p.st[k] >= s[3]) return 'MAXED FOR A ' + p.pos;
  const t = { ...p, st: { ...p.st, [k]: p.st[k] + 1 } };
  if (ovrOf(t) > p.pot) return 'HE\'S AT HIS POTENTIAL';
  if ((p.up || 0) < upCost(p, k)) return 'NOT ENOUGH POINTS';
  return '';
}
function upgradeStat(p, k) {
  if (canUpgrade(p, k)) return false;
  p.up -= upCost(p, k); p.st[k]++; p.ovr = ovrOf(p);
  return true;
}
// Old saves (before stats): give every player stats that match his OVR
function migrate(d) {
  if (d.v >= 2) return d;
  const fix = (p) => { if (!p.st) { const want = p.ovr; p.pot = Math.max(p.pot || want, want); p.st = genStats(p.pos, want); p.ovr = ovrOf(p); ageStats(p, want - p.ovr); p.up = 0; delete p.xp; } };
  d.roster.forEach(fix);
  if (d.off) { (d.off.fa || []).forEach(fix); delete d.off.draft; }
  if (d.stage === 'off' && !d.draft) { d.draft = newDraft(d, false); runCpuPicks(d); }
  d.v = 2;
  return d;
}

// ---------- the draft ----------
// 7 rounds, every team picks once a round in the same order (worst record first after a season; random for a
// new franchise). One big board of prospects: the computer teams take the best players they see, so the good
// ones go fast. A prospect's real stars are hidden (you see a range) until you scout him (1 CC).
function makeProspect() {
  const roll = Math.random();
  const ovr = roll < 0.08 ? rnd(76, 88) : roll < 0.3 ? rnd(66, 76) : roll < 0.7 ? rnd(56, 66) : rnd(46, 56);
  const p = makePlayer(pick([...POS_LIST, 'WR', 'DL', 'CB', 'LB', 'OL']), ovr, ri(21, 23));
  p.pot = clamp(p.ovr + ri(6, 22), p.ovr, 99);
  p.yrs = 3;
  p.scout = false;
  const s = starsOf(p.ovr), spread = pick([0.5, 1, 1, 1.5]);
  const lo = clamp(s - rnd(0, spread), 0.5, 5);
  p.srange = [Math.round(lo * 2) / 2, clamp(Math.round((lo + spread) * 2) / 2, 0.5, 5)];
  return p;
}
function newDraft(d, fresh) {
  const ids = d.league.map((t) => t.id);
  const order = fresh ? [...ids].sort(() => Math.random() - 0.5)
    : [...d.league].sort((a, b) => a.w - b.w || b.l - a.l || Math.random() - 0.5).map((t) => t.id);
  const board = Array.from({ length: ids.length * DRAFT_ROUNDS + 14 }, makeProspect);
  return { order, board, n: 0, total: ids.length * DRAFT_ROUNDS, log: [], mine: [], scouts: 3 + (d.fac ? d.fac.train - 1 : 0) };
}
const draftTeam = (dr) => dr.order[dr.n % dr.order.length];
const draftRound = (dr) => Math.floor(dr.n / dr.order.length) + 1;
const draftDone = (dr) => !dr || dr.n >= dr.total;
// Rookie contracts: set by the round he's picked in (like the real draft), not by how good he turns out
const rookiePay = (round) => Math.round(Math.max(0.8, 4.6 - round * 0.6) * 10) / 10;
function rookieDeal(p, round) { p.sal = rookiePay(round); p.yrs = 3; p.mor = 75; }
// How good a prospect looks: his real OVR once scouted, else the middle of his star range
const looks = (p) => (p.scout ? p.ovr : 40 + ((p.srange[0] + p.srange[1]) / 2) * 11.8);
function takeProspect(d, p, teamId) {
  const dr = d.draft;
  dr.board = dr.board.filter((x) => x !== p);
  const round = draftRound(dr);
  dr.log.unshift({ r: round, n: dr.n + 1, team: teamId, name: p.name, pos: p.pos, stars: starsOf(p.ovr) });
  dr.log = dr.log.slice(0, 24);
  if (teamId === 'me') {
    delete p.scout; delete p.srange; rookieDeal(p, round);
    d.roster.push(p); dr.mine.push({ r: round, name: p.name, pos: p.pos, stars: starsOf(p.ovr) });
  } else {
    const t = team(d, teamId);
    if (t) t.str = clamp(Math.round((t.str + Math.max(0, (p.ovr - 62) / 20)) * 10) / 10, 50, 88);   // good rookies make computer teams a bit better
  }
  dr.n++;
}
// The computer teams pick until it's your turn (or the draft ends). They don't see true ratings perfectly.
function runCpuPicks(d) {
  const dr = d.draft;
  while (!draftDone(dr) && draftTeam(dr) !== 'me') {
    const best = dr.board.map((p) => ({ p, v: p.ovr + rnd(-7, 7) })).sort((a, b) => b.v - a.v)[0];
    if (!best) { dr.n = dr.total; break; }
    takeProspect(d, best.p, draftTeam(dr));
  }
}
// Your pick: skip it (roster full / over the cap) for 1 CC, or let the computer pick the best one for you
function passPick(d) { const dr = d.draft; dr.log.unshift({ r: draftRound(dr), n: dr.n + 1, team: 'me', name: 'PASSED (+1 CC)', pos: '', stars: 0 }); d.cc += 1; dr.n++; }
function autoPick(d) {
  const dr = d.draft;
  const room = d.roster.length < ROSTER_MAX;
  const fits = room && payroll(d) + rookiePay(draftRound(dr)) <= CAP ? dr.board : [];
  if (!fits.length) return passPick(d);
  const need = new Set(SLOTS.filter((pos) => !d.roster.some((x) => x.pos === pos)));
  const best = fits.map((p) => ({ p, v: looks(p) + (need.has(p.pos) ? 8 : 0) })).sort((a, b) => b.v - a.v)[0].p;
  takeProspect(d, best, 'me');
}
const ovrColor = (o) => (o >= 85 ? '#f6c445' : o >= 75 ? '#5ad15a' : o >= 62 ? '#e8e8e8' : '#ff6b6b');

// ---------- franchise ----------
function newLeague(teamName) {
  const names = [...LEAGUE].sort(() => Math.random() - 0.5).slice(0, 7);
  const league = [{ id: 'me', name: teamName, color: null, str: 0, w: 0, l: 0 }];
  names.forEach(([n, c], i) => league.push({ id: `t${i}`, name: n, color: c, str: ri(52, 80), w: 0, l: 0 }));
  return league;
}
function newSchedule(league) {
  const others = league.filter((t) => t.id !== 'me').map((t) => t.id);
  const sched = [];
  // play everyone once, then 5 rematches, in a shuffled order
  const a = [...others].sort(() => Math.random() - 0.5);
  const b = [...others].sort(() => Math.random() - 0.5).slice(0, REG_GAMES - others.length);
  [...a, ...b].forEach((t) => sched.push(t));
  for (let i = sched.length - 1; i > 0; i--) { if (sched[i] === sched[i - 1]) { const j = (i + 2) % sched.length; [sched[i], sched[j]] = [sched[j], sched[i]]; } }
  return sched;
}
export function newFranchise(teamName) {
  // a starting lineup of so-so players: one young QB to build around and one veteran WR. The draft adds the rest.
  const roster = SLOTS.map((pos, i) => (i === 0 ? makePlayer('QB', ri(62, 68), 23) : i === 2 ? makePlayer('WR', ri(68, 74), 30) : makePlayer(pos, rnd(48, 64))));
  roster[0].pot = ri(84, 94);
  const league = newLeague(teamName);
  const d = {
    v: 2, name: teamName, season: 1, week: 0, cc: 6, stage: 'reg', po: 0, elim: false, champs: 0,
    roster, league, sched: newSchedule(league), results: [], playoffOpp: null,
    fac: { train: 1, rehab: 1, stadium: 1 },
    oc: { name: `${pick(STAFF_FIRST)} ${pick(LAST)}`, lvl: 1 },
    dc: { name: `${pick(STAFF_FIRST)} ${pick(LAST)}`, lvl: 1 },
    off: null, history: [], news: ['WELCOME, COACH! FIRST UP: THE DRAFT (7 ROUNDS). THEN WIN 7 OF 12 GAMES TO MAKE THE PLAYOFFS.'],
  };
  d.draft = newDraft(d, true);
  runCpuPicks(d);
  return d;
}
export function loadFranchise(userId) {
  try { const d = JSON.parse(localStorage.getItem(KEY(userId)) || 'null'); return d && (d.v === 1 || d.v === 2) ? migrate(d) : null; } catch (_) { return null; }
}
function save(userId, d) { try { localStorage.setItem(KEY(userId), JSON.stringify(d)); } catch (_) { /* full storage */ } }

const payroll = (d) => Math.round(d.roster.reduce((s, p) => s + p.sal, 0) * 10) / 10;
// The best healthy player at each slot plays (2 WRs). Injured players sit; an empty slot gets a 42 OVR backup.
function starters(d) {
  const used = new Set();
  return SLOTS.map((pos) => {
    const p = d.roster.filter((x) => x.pos === pos && !used.has(x.id) && !x.inj).sort((x, y) => y.ovr - x.ovr)[0];
    if (p) { used.add(p.id); return p; }
    return { id: null, name: 'BACKUP', pos, ovr: 42, mor: 50 };
  });
}
function teamOvr(d) { const s = starters(d); return Math.round(s.reduce((a, p) => a + p.ovr, 0) / s.length); }
function myStr(d) { return teamOvr(d) + (d.oc.lvl + d.dc.lvl - 2) * 0.8; }
// Ratings for the game engine: 0..1 per position group (morale and coordinators help a little), plus
// st: 0..1 for every stat of every group (where the starters sit in that position's range). 0.5 = average.
export function ratingsOf(d) {
  const s = starters(d);
  const bonus = (p, staff) => (p.mor - 60) / 800 + (staff - 1) * 0.02;
  const r = (p, staff) => clamp((p.ovr - 40) / 59 + bonus(p, staff), 0, 1);
  const by = (...pos) => s.filter((p) => pos.includes(p.pos));
  const avg = (ps, staff) => ps.reduce((a, p) => a + r(p, staff), 0) / ps.length;
  const groups = { QB: ['QB'], RB: ['RB'], WR: ['WR'], OL: ['OL'], DL: ['DL'], LB: ['LB'], DB: ['CB', 'S'], K: ['K'] };
  const staffOf = (g) => (g === 'K' ? 1 : ['QB', 'RB', 'WR', 'OL'].includes(g) ? d.oc.lvl : d.dc.lvl);
  const out = { st: {} };
  for (const [g, pos] of Object.entries(groups)) {
    const ps = by(...pos), staff = staffOf(g);
    out[g] = avg(ps, staff);
    const st = {};
    for (const p of ps) {
      for (const [k] of STATS[p.pos]) {
        // a backup (no stats) plays like his OVR
        const v = p.st ? statNorm(p.pos, k, p.st[k]) : (p.ovr - 40) / 59;
        (st[k] = st[k] || []).push(clamp(v + bonus(p, staff), 0, 1));
      }
    }
    out.st[g] = Object.fromEntries(Object.entries(st).map(([k, a]) => [k, a.reduce((x, y) => x + y, 0) / a.length]));
  }
  return out;
}
function oppRatings(str) {
  const v = clamp((str - 40) / 59, 0, 1);
  const st = {};
  for (const [g, pos] of Object.entries({ QB: 'QB', RB: 'RB', WR: 'WR', OL: 'OL', DL: 'DL', LB: 'LB', DB: 'CB', K: 'K' })) {
    st[g] = Object.fromEntries([...STATS[pos], ...(g === 'DB' ? STATS.S : [])].map(([k]) => [k, clamp(v + rnd(-0.08, 0.08), 0, 1)]));
  }
  return { QB: v, RB: v, WR: v, OL: v, DL: v, LB: v, DB: v, K: v, st };
}
// How hard the computer plays: weak teams are Easy, good teams Medium, great teams (and the title game) Hard
function aiLevelFor(str, stage) {
  if (stage === 'final') return 'hard';
  if (str >= 74 || stage === 'semi') return str >= 70 ? 'hard' : 'medium';
  return str >= 62 ? 'medium' : 'easy';
}
const team = (d, id) => d.league.find((t) => t.id === id);

function nextGame(d) {
  if (d.stage === 'reg' && d.week < REG_GAMES) { const t = team(d, d.sched[d.week]); return { opp: t, stage: 'reg' }; }
  if ((d.stage === 'semi' || d.stage === 'final') && d.playoffOpp) return { opp: team(d, d.playoffOpp), stage: d.stage };
  return null;
}

// ---------- after a game ----------
function simOthers(d, oppId) {
  const rest = d.league.filter((t) => t.id !== 'me' && t.id !== oppId).sort(() => Math.random() - 0.5);
  for (let i = 0; i + 1 < rest.length; i += 2) {
    const a = rest[i], b = rest[i + 1];
    const pa = 1 / (1 + Math.exp(-(a.str - b.str) / 6));
    if (Math.random() < pa) { a.w++; b.l++; } else { b.w++; a.l++; }
  }
}
// Upgrade points from a game: every healthy player gets some (more with a better training facility, more for
// young players), starters get more, a win adds 2, and a big game by his side of the ball adds more.
function gamePoints(d, p, won, mine, theirs, startIds) {
  const tf = 1 + 0.15 * (d.fac.train - 1);
  const off = ['QB', 'RB', 'WR', 'OL'].includes(p.pos);
  let pts = rnd(1.5, 3) + (startIds.has(p.id) ? 1.5 : 0) + (won ? 2 : 0);
  if (off) pts += mine >= 28 ? 2 : mine >= 17 ? 1 : 0;
  else if (p.pos !== 'K') pts += theirs <= 7 ? 2 : theirs <= 14 ? 1 : 0;
  else pts += mine >= 10 ? 1 : 0;
  return Math.max(1, Math.round(pts * tf * (p.age < 26 ? 1.25 : p.age > 30 ? 0.75 : 1)));
}
function growPlayers(d, won, mine = 0, theirs = 0) {
  const injChance = 0.035 - 0.005 * (d.fac.rehab - 1);
  const notes = [];
  const startIds = new Set(starters(d).map((p) => p.id));
  let total = 0;
  for (const p of d.roster) {
    if (p.inj) { p.inj = Math.max(0, p.inj - (d.fac.rehab >= 4 ? 2 : 1)); if (!p.inj) notes.push(`${p.name} IS BACK FROM INJURY`); continue; }
    const pts = gamePoints(d, p, won, mine, theirs, startIds);
    p.up = (p.up || 0) + pts; total += pts;
    p.mor = clamp(p.mor + (won ? ri(2, 6) : -ri(2, 6)) + (d.fac.stadium - 1) * 0.5, 0, 100);
    if (p.pos !== 'K' && Math.random() < injChance) {
      p.inj = Math.max(1, ri(1, 3) - Math.floor((d.fac.rehab - 1) / 2));
      notes.push(`INJURY: ${p.pos} ${p.name} IS OUT ${p.inj} WEEK${p.inj > 1 ? 'S' : ''}`);
    }
  }
  if (total) notes.unshift(`YOUR PLAYERS EARNED ${total} UPGRADE POINTS. SPEND THEM ON THE ROSTER TAB.`);
  return notes.slice(0, 5);
}
// Apply one game you played. won: true/false/null (tie)
function applyGame(d, g, mine, theirs) {
  const won = mine > theirs ? true : mine < theirs ? false : null;
  const opp = g.opp;
  const notes = [];
  if (g.stage === 'reg') {
    d.results.push({ opp: opp.id, mine, theirs });
    const me = team(d, 'me');
    if (won === true) { me.w++; opp.l++; } else if (won === false) { me.l++; opp.w++; }
    simOthers(d, opp.id);
    d.week++;
  } else if (won === true) {
    d.po++;
    if (d.stage === 'final') { d.champs++; d.stage = 'done'; notes.push(`🏆 ${d.name} WIN THE CHAMPIONSHIP!`); } else { d.stage = 'final'; d.playoffOpp = finalOpp(d); notes.push(`ON TO THE CHAMPIONSHIP VS THE ${team(d, d.playoffOpp).name}!`); }
  } else { d.elim = true; d.stage = 'done'; notes.push(`KNOCKED OUT BY THE ${opp.name}.`); }
  if (won === true) {
    const cc = (g.stage === 'final' ? 5 : g.stage === 'semi' ? 3 : 2) + Math.floor((d.fac.stadium - 1) / 2);
    d.cc += cc; notes.unshift(`WIN VS THE ${opp.name}! +${cc} COACHING CREDITS`);
  } else notes.unshift(won === null ? `TIE WITH THE ${opp.name}.` : `LOSS TO THE ${opp.name}.`);
  notes.push(...growPlayers(d, won === true, mine, theirs));
  endOfRegular(d, notes);
  d.news = notes;
}
function endOfRegular(d, notes) {
  if (d.stage !== 'reg' || d.week < REG_GAMES) return;
  const me = team(d, 'me');
  if (me.w >= PLAYOFF_WINS) {
    d.stage = 'semi';
    d.playoffOpp = d.league.filter((t) => t.id !== 'me').sort((a, b) => b.w - a.w || b.str - a.str)[0].id;
    notes.push(`PLAYOFFS! SEMIFINAL VS THE ${team(d, d.playoffOpp).name}.`);
  } else { d.stage = 'done'; notes.push(`${me.w}-${me.l}: NOT ENOUGH WINS FOR THE PLAYOFFS (NEED ${PLAYOFF_WINS}).`); }
}
function finalOpp(d) {
  const top = d.league.filter((t) => t.id !== 'me' && t.id !== d.playoffOpp).sort((a, b) => b.w - a.w || b.str - a.str).slice(0, 2);
  if (top.length < 2) return top[0].id;
  const pa = 1 / (1 + Math.exp(-(top[0].str - top[1].str) / 6));
  return (Math.random() < pa ? top[0] : top[1]).id;
}
// The database's record wins: games you left or lost while away count as losses here too.
function syncRecord(d, srv) {
  if (!srv) return;
  if (srv.season !== d.season && d.stage !== 'off') {
    // a new season started somewhere else (or the franchise was reset): line up with it
    d.season = srv.season; startSeason(d, true);
  }
  if (d.stage === 'off') return;
  const me = team(d, 'me');
  while (d.stage === 'reg' && d.week < srv.games) {
    const g = nextGame(d);
    if (srv.wins > me.w) applyGame(d, g, 1, 0);
    else if (srv.losses > me.l) applyGame(d, g, 0, 1);
    else applyGame(d, g, 0, 0);
  }
  if (srv.eliminated && (d.stage === 'semi' || d.stage === 'final')) { d.elim = true; d.stage = 'done'; }
}

// ---------- offseason ----------
function startOffseason(d) {
  const me = team(d, 'me');
  d.history.unshift({ season: d.season, w: me.w, l: me.l, res: d.champs && d.po === 2 ? 'CHAMPIONS' : d.po === 1 ? 'LOST FINAL' : me.w >= PLAYOFF_WINS ? 'LOST SEMIFINAL' : 'MISSED PLAYOFFS' });
  const notes = [];
  // aging: young players grow, old players slow down (speed first), some retire
  d.roster = d.roster.filter((p) => {
    p.age++; p.inj = 0;
    if (p.age >= 34 && Math.random() < (p.age - 32) * 0.25) { notes.push(`${p.pos} ${p.name} RETIRED (AGE ${p.age})`); return false; }
    if (p.age <= 25) ageStats(p, ri(1, 3));
    else if (p.age >= 31) ageStats(p, -ri(1, 4));
    p.yrs--;
    return true;
  });
  // the league shuffles a little
  d.league.forEach((t) => { if (t.id !== 'me') t.str = clamp(Math.round(t.str + ri(-6, 4)), 50, 86); });
  d.off = {
    step: 'contracts',
    fa: Array.from({ length: 5 }, () => { const p = makePlayer(pick(POS_LIST), rnd(58, 84), ri(25, 32)); p.sal = Math.round(salaryFor(p.ovr, p.pos) * 1.15 * 10) / 10; p.yrs = ri(1, 3); return p; }),
  };
  // the 7-round draft: worst record picks first
  d.draft = newDraft(d, false);
  runCpuPicks(d);
  d.stage = 'off';
  d.news = notes.length ? notes : ['THE SEASON IS OVER. RE-SIGN YOUR PLAYERS, RUN THE 7-ROUND DRAFT AND UPGRADE YOUR TEAM.'];
}
// Change a player's OVR by about n (stats move inside their ranges; going down, speed and agility drop first)
function ageStats(p, n) {
  const target = clamp(p.ovr + n, 40, n > 0 ? p.pot : 99);
  for (let i = 0; i < 80 && p.ovr !== target; i++) {
    const list = STATS[p.pos];
    const fast = list.filter(([k]) => k === 'SPD' || k === 'AGI');
    const [k, , lo, hi] = n < 0 && fast.length && Math.random() < 0.6 ? pick(fast) : pick(list);
    p.st[k] = clamp(p.st[k] + (n > 0 ? 1 : -1), lo, hi);
    p.ovr = ovrOf(p);
  }
}
function startSeason(d, keepSeason = false) {
  if (!keepSeason) d.season++;
  d.week = 0; d.stage = 'reg'; d.po = 0; d.elim = false; d.results = []; d.playoffOpp = null; d.off = null;
  d.league.forEach((t) => { t.w = 0; t.l = 0; });
  d.sched = newSchedule(d.league);
  d.roster.forEach((p) => { p.inj = 0; });
  d.news = [`SEASON ${d.season} STARTS! WIN 7 OF 12 TO MAKE THE PLAYOFFS.`];
}
// What a player wants to re-sign: a raise if he's good, and he may say no if he's unhappy
function askingPrice(p) { return Math.round(salaryFor(p.ovr, p.pos) * (p.mor >= 70 ? 0.95 : p.mor >= 45 ? 1.1 : 1.3) * 10) / 10; }

// ---------- screens ----------
export function dynastyScreen(ctx) {
  const { app, setScreen, esc, profile, sb, configured, onBack, play } = ctx;
  const userId = profile && profile.id;
  let d = loadFranchise(userId);
  let tab = d && d.draft && !draftDone(d.draft) ? 'draft' : 'home';
  let upId = null;        // the player whose upgrade panel is open (roster tab)
  let dpos = 'ALL';       // draft board position filter
  let srv = null;
  let busy = false;
  const persist = () => save(userId, d);

  async function fetchSrv() {
    if (!configured || !sb) return null;
    const { data, error } = await sb.rpc('dynasty_state');
    if (error) { srv = { error: error.message }; return srv; }
    srv = data; return data;
  }

  function createScreen() {
    setScreen(`
      <div class="screen center ${xmasScr()}"><div class="card dyn">
        ${xmasCardHtml()}
        <h2>${xmasTitleTree()}DYNASTY</h2>
        <p class="small">RUN YOUR OWN FRANCHISE. PLAY A 12-GAME SEASON VS COMPUTER TEAMS, MAKE THE PLAYOFFS AND WIN IT ALL.
        BETWEEN SEASONS: RE-SIGN PLAYERS, DRAFT ROOKIES, SIGN FREE AGENTS, UPGRADE FACILITIES AND HIRE COACHES.</p>
        <p class="small dyn-rew">${configured ? 'EVERY WIN: +5 GOLD +1 RANK · PLAYOFF WIN: +10 GOLD +2 RANK · TITLE: +50 GOLD +5 RANK<br><span class="dim">LOSSES TAKE NOTHING</span>' : 'OFFLINE: NO GOLD OR RANK'}</p>
        <label>TEAM NAME<input class="dyn-name" maxlength="16" placeholder="e.g. ROCKETS" value="${esc((profile && profile.display_name) || '').slice(0, 16)}"></label>
        <p class="err"></p>
        <div class="row"><button class="btn ghost back">BACK</button><button class="btn go">START FRANCHISE</button></div>
      </div></div>`);
    app.querySelector('.back').onclick = onBack;
    app.querySelector('.go').onclick = async () => {
      const name = app.querySelector('.dyn-name').value.trim().toUpperCase().replace(/[^A-Z0-9 .'-]/g, '').slice(0, 16);
      if (name.length < 2) { app.querySelector('.err').textContent = 'PICK A TEAM NAME (2+ LETTERS)'; return; }
      if (configured && sb) {
        const { data, error } = await sb.rpc('dynasty_reset');
        if (error) { app.querySelector('.err').textContent = /dynasty_reset/.test(error.message) ? 'RE-RUN supabase/schema.sql TO TURN ON DYNASTY.' : error.message.toUpperCase(); return; }
        srv = data;
      }
      d = newFranchise(name);
      if (srv && srv.season) d.season = srv.season;
      tab = 'draft';
      persist(); render();
    };
  }

  const draftLive = () => !!(d.draft && !draftDone(d.draft));
  const tabs = () => {
    const list = d.stage === 'off'
      ? [['home', 'HOME'], ['roster', 'ROSTER'], ['contracts', 'CONTRACTS'], ['draft', 'DRAFT'], ['fa', 'FREE AGENTS'], ['team', 'FACILITIES']]
      : [['home', 'HOME'], ...(draftLive() ? [['draft', 'DRAFT']] : []), ['roster', 'ROSTER'], ['standings', 'STANDINGS'], ['schedule', 'SCHEDULE'], ['team', 'FACILITIES']];
    return `<div class="dyn-tabs">${list.map(([k, n]) => `<button class="btn small ${tab === k ? '' : 'ghost'}" data-tab="${k}">${n}</button>`).join('')}</div>`;
  };
  const header = () => {
    const me = team(d, 'me');
    return `<div class="dyn-head">
      <div><b class="dyn-team">${esc(d.name)}</b><span class="dim small"> · SEASON ${d.season}</span></div>
      <div class="dyn-stats"><span>${me.w}-${me.l}</span><span>OVR <b style="color:${ovrColor(teamOvr(d))}">${teamOvr(d)}</b></span><span class="dyn-cc" title="Coaching credits">CC ${d.cc}</span><span>CAP $${payroll(d)}M / $${CAP}M</span>${d.champs ? `<span>🏆 ${d.champs}</span>` : ''}</div>
    </div>`;
  };
  const playerRow = (p, extra = '') => `<tr${p.inj ? ' class="dyn-inj"' : ''}>
      <td>${p.pos}</td><td class="dyn-pname">${esc(p.name)}${p.inj ? ` <span class="warn">INJ ${p.inj}W</span>` : ''}</td>
      <td>${p.age}</td><td class="dyn-ovr">${starsHtml(starsOf(p.ovr))}<b style="color:${ovrColor(p.ovr)}">${p.ovr}</b></td><td class="dim">${p.pot}</td>
      <td>$${p.sal}M×${Math.max(p.yrs, 0)}</td><td>${p.mor >= 70 ? '😀' : p.mor >= 40 ? '😐' : '😠'}</td>${extra}</tr>`;
  const tableHead = (extra = '') => `<tr class="dim"><th>POS</th><th>NAME</th><th>AGE</th><th>OVR</th><th>POT</th><th>CONTRACT</th><th>MOOD</th>${extra}</tr>`;

  function body() {
    const me = team(d, 'me');
    if (tab === 'home') {
      const g = nextGame(d);
      let main;
      if (draftLive()) {
        const dr = d.draft;
        main = `<div class="dyn-next"><p class="dim small">${d.stage === 'off' ? 'OFFSEASON' : `BEFORE SEASON ${d.season}`}</p>
          <h3>THE DRAFT IS ON</h3>
          <p class="small">ROUND ${draftRound(dr)} OF ${DRAFT_ROUNDS} · YOU'RE ON THE CLOCK</p>
          <button class="btn big" data-tab="draft">GO TO THE DRAFT</button></div>`;
      } else if (g) {
        const lvl = aiLevelFor(g.opp.str, g.stage);
        const label = g.stage === 'reg' ? `WEEK ${d.week + 1} OF ${REG_GAMES}` : g.stage === 'semi' ? 'PLAYOFF SEMIFINAL' : 'CHAMPIONSHIP GAME';
        const reward = configured ? (g.stage === 'reg' ? 'WIN: +5 GOLD +1 RANK' : g.stage === 'semi' ? 'WIN: +10 GOLD +2 RANK' : 'WIN: +50 GOLD +5 RANK') : 'OFFLINE · NO GOLD OR RANK';
        main = `<div class="dyn-next">
          <p class="dim small">${label}</p>
          <h3>${esc(d.name)} <span class="dim">VS</span> ${esc(g.opp.name)}</h3>
          <p class="small">THEIR OVR <b style="color:${ovrColor(g.opp.str)}">${Math.round(g.opp.str)}</b> · ${g.opp.w}-${g.opp.l} · COMPUTER: ${lvl.toUpperCase()}</p>
          <p class="small dyn-rew">${reward}</p>
          <button class="btn big dyn-play">PLAY GAME</button>
        </div>`;
      } else if (d.stage === 'done') {
        main = `<div class="dyn-next"><h3>SEASON ${d.season} OVER · ${me.w}-${me.l}</h3>
          <p class="small">${d.po === 2 ? '🏆 CHAMPIONS!' : d.elim ? 'KNOCKED OUT OF THE PLAYOFFS' : 'MISSED THE PLAYOFFS'}</p>
          <button class="btn big dyn-off">GO TO OFFSEASON</button></div>`;
      } else {
        const exp = d.roster.filter((p) => p.yrs <= 0).length;
        main = `<div class="dyn-next"><h3>OFFSEASON</h3>
          <p class="small">${exp ? `${exp} CONTRACT${exp > 1 ? 'S' : ''} ENDED: RE-SIGN OR RELEASE THEM (CONTRACTS TAB).` : 'ALL CONTRACTS SETTLED.'}<br>
          DRAFT DONE: ${d.draft ? d.draft.mine.length : 0} ROOKIE${d.draft && d.draft.mine.length === 1 ? '' : 'S'} JOINED.</p>
          <button class="btn big dyn-next-season"${exp ? ' disabled' : ''}>START SEASON ${d.season + 1}</button></div>`;
      }
      const morale = Math.round(d.roster.reduce((a, p) => a + p.mor, 0) / Math.max(1, d.roster.length));
      return `${main}
        <div class="dyn-news">${d.news.map((n) => `<p class="small">• ${esc(n)}</p>`).join('')}</div>
        <div class="row wrap"><span class="small">TEAM MOOD: ${morale >= 70 ? '😀' : morale >= 40 ? '😐' : '😠'} ${morale}</span>
        <button class="btn small alt dyn-dinner" ${d.cc < 1 ? 'disabled' : ''} title="Every player's mood goes up">TEAM DINNER (1 CC)</button></div>
        ${d.history.length ? `<p class="dim small">HISTORY: ${d.history.slice(0, 6).map((h) => `S${h.season} ${h.w}-${h.l} ${h.res}`).join(' · ')}</p>` : ''}
        <div class="row"><button class="btn small ghost dyn-reset">NEW FRANCHISE</button></div>`;
    }
    if (tab === 'roster') {
      const s = new Set(starters(d).map((p) => p.id));
      const up = d.roster.find((p) => p.id === upId);
      const rows = [...d.roster].sort((a, b) => POS_LIST.indexOf(a.pos) - POS_LIST.indexOf(b.pos) || b.ovr - a.ovr)
        .map((p) => playerRow(p, `<td>${s.has(p.id) ? '<span class="dyn-st">START</span>' : ''}</td>
          <td><button class="btn small ${p.up ? 'alt' : 'ghost'}" data-upg="${p.id}">UPGRADE${p.up ? ` <span class="dyn-pts">${p.up}</span>` : ''}</button><button class="btn small ghost" data-cut="${p.id}">CUT</button></td>`)).join('');
      return `<p class="dim small">THE BEST HEALTHY PLAYER AT EACH SPOT STARTS. OVR = HOW GOOD HE IS, POT = HOW GOOD HE CAN GET.
        PLAYERS EARN UPGRADE POINTS EVERY GAME (MORE FOR STARTERS, WINS AND BIG GAMES): SPEND THEM ON HIS STATS. ${d.roster.length}/${ROSTER_MAX} PLAYERS.</p>
        ${up ? upgradePanel(up) : ''}
        <div class="dyn-scroll"><table class="dyn-table">${tableHead('<th></th><th></th>')}${rows}</table></div>`;
    }
    if (tab === 'standings') {
      const rows = [...d.league].sort((a, b) => b.w - a.w || a.l - b.l || b.str - a.str)
        .map((t, i) => `<tr${t.id === 'me' ? ' class="dyn-me"' : ''}><td>${i + 1}</td><td>${esc(t.id === 'me' ? d.name : t.name)}</td><td>${t.w}-${t.l}</td><td>${t.id === 'me' ? teamOvr(d) : Math.round(t.str)}</td></tr>`).join('');
      return `<p class="dim small">7+ WINS = PLAYOFFS. THE SEMIFINAL IS VS THE BEST OTHER TEAM.</p><table class="dyn-table"><tr class="dim"><th>#</th><th>TEAM</th><th>W-L</th><th>OVR</th></tr>${rows}</table>`;
    }
    if (tab === 'schedule') {
      const rows = d.sched.map((id, i) => {
        const t = team(d, id), r = d.results[i];
        const res = r ? `<b style="color:${r.mine > r.theirs ? '#5ad15a' : r.mine < r.theirs ? '#ff6b6b' : '#ccc'}">${r.mine > r.theirs ? 'W' : r.mine < r.theirs ? 'L' : 'T'} ${r.mine}-${r.theirs}</b>` : i === d.week ? '<b>NEXT</b>' : '';
        return `<tr${i === d.week ? ' class="dyn-me"' : ''}><td>WK ${i + 1}</td><td>${esc(t.name)}</td><td>${Math.round(t.str)}</td><td>${res}</td></tr>`;
      }).join('');
      return `<table class="dyn-table"><tr class="dim"><th>WEEK</th><th>OPPONENT</th><th>OVR</th><th>RESULT</th></tr>${rows}</table>`;
    }
    if (tab === 'team') {
      const fac = [
        ['train', 'TRAINING', 'PLAYERS EARN MORE XP AND GET BETTER FASTER'],
        ['rehab', 'REHAB', 'FEWER INJURIES AND FASTER HEALING'],
        ['stadium', 'STADIUM', 'HAPPIER PLAYERS AND MORE CC PER WIN'],
      ].map(([k, n, t]) => {
        const lvl = d.fac[k], cost = lvl * 4;
        return `<div class="dyn-fac"><b>${n}</b> <span class="dyn-lvl">${'■'.repeat(lvl)}${'□'.repeat(5 - lvl)}</span><p class="dim small">${t}</p>
          ${lvl < 5 ? `<button class="btn small" data-fac="${k}" ${d.cc < cost ? 'disabled' : ''}>UPGRADE (${cost} CC)</button>` : '<span class="small">MAXED</span>'}</div>`;
      }).join('');
      const staff = [['oc', 'OFFENSIVE COORDINATOR', 'BOOSTS QB, RB, WR AND LINEMEN'], ['dc', 'DEFENSIVE COORDINATOR', 'BOOSTS THE WHOLE DEFENSE']].map(([k, n, t]) => {
        const c = d[k], cost = c.lvl * 5;
        return `<div class="dyn-fac"><b>${n}</b>: ${esc(c.name)} <span class="dyn-lvl">${'★'.repeat(c.lvl)}${'☆'.repeat(5 - c.lvl)}</span><p class="dim small">${t}</p>
          ${c.lvl < 5 ? `<button class="btn small" data-staff="${k}" ${d.cc < cost ? 'disabled' : ''}>HIRE A BETTER ONE (${cost} CC)</button>` : '<span class="small">BEST IN THE LEAGUE</span>'}</div>`;
      }).join('');
      return `<p class="dim small">SPEND COACHING CREDITS (CC). YOU EARN CC FOR EVERY WIN.</p>${fac}${staff}`;
    }
    if (tab === 'contracts') {
      const exp = d.roster.filter((p) => p.yrs <= 0);
      if (!exp.length) return '<p class="small">NO CONTRACTS ENDED. YOU\'RE GOOD.</p>';
      const rows = exp.map((p) => {
        const ask = askingPrice(p), refuses = p.mor < 30;
        return playerRow(p, `<td>${refuses ? '<span class="warn">WON\'T RE-SIGN</span>' : `ASKS $${ask}M`}</td><td>${refuses ? '' : `<button class="btn small" data-resign="${p.id}" ${payroll(d) - p.sal + ask > CAP ? 'disabled title="Over the cap"' : ''}>RE-SIGN 3 YRS</button>`}<button class="btn small ghost" data-cut="${p.id}">RELEASE</button></td>`);
      }).join('');
      return `<p class="dim small">THESE CONTRACTS ENDED. UNHAPPY PLAYERS ASK FOR MORE (OR LEAVE). STAY UNDER THE $${CAP}M CAP.</p>
        <div class="dyn-scroll"><table class="dyn-table">${tableHead('<th>ASK</th><th></th>')}${rows}</table></div>`;
    }
    if (tab === 'draft') return draftBody();
    if (tab === 'fa') {
      const rows = d.off.fa.map((p) => {
        const cost = Math.max(1, Math.floor((p.ovr - 50) / 10));
        return playerRow(p, `<td><button class="btn small" data-sign="${p.id}" ${d.cc < cost || d.roster.length >= ROSTER_MAX || payroll(d) + p.sal > CAP ? 'disabled' : ''}>SIGN (${cost} CC)</button></td>`);
      }).join('');
      return `<p class="dim small">VETERANS LOOKING FOR A TEAM. SIGNING COSTS CC, AND THEIR SALARY COUNTS AGAINST THE CAP. ${d.roster.length}/${ROSTER_MAX} PLAYERS.</p>
        <div class="dyn-scroll"><table class="dyn-table">${tableHead('<th></th>')}${rows || '<tr><td colspan="8">NO FREE AGENTS LEFT</td></tr>'}</table></div>`;
    }
    return '';
  }

  const teamName = (id) => (id === 'me' ? d.name : (team(d, id) || {}).name || '?');
  const statBar = (pos, k, v) => { const s = STATS[pos].find((x) => x[0] === k); const w = Math.round(((v - s[2]) / (s[3] - s[2])) * 100); return `<span class="dyn-bar"><i style="width:${clamp(w, 3, 100)}%"></i></span>`; };
  function upgradePanel(p) {
    const rows = STATS[p.pos].map(([k, n, lo, hi]) => {
      const why = canUpgrade(p, k);
      return `<div class="dyn-uprow" title="${STAT_TIPS[k] || ''}">
        <span class="dyn-statname"><b>${k}</b> <span class="dim">${n}</span></span>
        ${statBar(p.pos, k, p.st[k])}<b class="dyn-statv">${p.st[k]}</b><span class="dim small">/${hi}</span>
        <button class="btn small" data-plus="${k}" ${why ? `disabled title="${why}"` : ''}>+1 (${upCost(p, k)} PT${upCost(p, k) > 1 ? 'S' : ''})</button>
        <span class="dim small dyn-tip">${STAT_TIPS[k] || ''}</span></div>`;
    }).join('');
    return `<div class="dyn-up">
      <div class="row between"><b>${p.pos} ${esc(p.name)} · ${starsHtml(starsOf(p.ovr))} <span style="color:${ovrColor(p.ovr)}">${p.ovr}</span> <span class="dim">/ POT ${p.pot}</span></b>
      <span><span class="dyn-pts big">${p.up || 0} PTS</span> <button class="btn small ghost dyn-upclose">CLOSE</button></span></div>
      ${rows}
      <p class="dim small">HIGHER STATS COST MORE. A STAT CAN'T GO PAST THE TOP FOR HIS POSITION, AND HIS OVR CAN'T GO PAST HIS POTENTIAL.</p></div>`;
  }
  function draftBody() {
    const dr = d.draft;
    if (!dr) return '<p class="small">NO DRAFT RIGHT NOW. THE NEXT ONE IS AFTER THE SEASON.</p>';
    const log = dr.log.slice(0, 10).map((l) => `<p class="small${l.team === 'me' ? ' dyn-mine' : ''}">R${l.r} #${l.n} ${esc(teamName(l.team))}: ${l.pos} ${esc(l.name)} ${l.stars ? starsHtml(l.stars) : ''}</p>`).join('');
    const mine = dr.mine.map((m) => `<span class="dyn-chip">R${m.r} ${m.pos} ${esc(m.name)} ${starsHtml(m.stars)}</span>`).join('') || '<span class="dim small">NONE YET</span>';
    if (draftDone(dr)) {
      return `<h3>THE DRAFT IS OVER</h3><p class="small">YOUR ROOKIES:</p><div class="dyn-chips">${mine}</div>
        <p class="dim small">ROOKIES ARE ON CHEAP 3-YEAR DEALS. UPGRADE THEM WITH POINTS FROM GAMES (ROSTER TAB).</p>
        <div class="dyn-log">${log}</div>`;
    }
    const round = draftRound(dr);
    const full = d.roster.length >= ROSTER_MAX;
    const scoutCost = dr.scouts > 0 ? 'FREE' : '1 CC';
    const list = dr.board.filter((p) => dpos === 'ALL' || p.pos === dpos).sort((a, b) => looks(b) - looks(a));
    const sal = rookiePay(round);
    const over = payroll(d) + sal > CAP;
    const rows = list.slice(0, 40).map((p) => {
      const stars = p.scout ? `${starsHtml(starsOf(p.ovr))} <b style="color:${ovrColor(p.ovr)}">${p.ovr}</b>`
        : `${starsHtml(p.srange[1], 'dyn-unknown')} <span class="dim small">${p.srange[0]}-${p.srange[1]}★</span>`;
      const stats = p.scout ? STATS[p.pos].map(([k]) => `<span title="${STAT_TIPS[k] || ''}">${k} <b>${p.st[k]}</b></span>`).join(' ') : '<span class="dim">?</span>';
      return `<tr><td>${p.pos}</td><td class="dyn-pname">${esc(p.name)}</td><td>${stars}</td><td class="dyn-dstats small">${stats}</td>
        <td class="dim">${p.scout ? p.pot : '?'}</td>
        <td>${p.scout ? '' : `<button class="btn small ghost" data-scout="${p.id}" ${dr.scouts <= 0 && d.cc < 1 ? 'disabled' : ''}>SCOUT (${scoutCost})</button>`}<button class="btn small" data-draft="${p.id}" ${full || over ? `disabled title="${full ? 'Roster full' : 'Over the cap'}"` : ''}>DRAFT</button></td></tr>`;
    }).join('');
    const posBtns = ['ALL', ...POS_LIST].map((x) => `<button class="btn small ${dpos === x ? '' : 'ghost'}" data-dpos="${x}">${x}</button>`).join('');
    return `<div class="dyn-clock"><b>ROUND ${round} OF ${DRAFT_ROUNDS}</b> · PICK ${dr.n + 1} OF ${dr.total} · <span class="dyn-mine">YOU'RE ON THE CLOCK</span></div>
      <p class="dim small">EVERY TEAM PICKS ONCE A ROUND${d.season > 1 || d.stage === 'off' ? ' (WORST RECORD FIRST)' : ''}. A PROSPECT'S REAL STARS ARE HIDDEN: YOU SEE A RANGE UNTIL YOU SCOUT HIM.
      SCOUTS LEFT: <b>${dr.scouts}</b> FREE, THEN 1 CC EACH. A ROUND ${round} PICK GETS $${sal}M×3 YRS. ${d.roster.length}/${ROSTER_MAX} PLAYERS · CAP $${payroll(d)}M / $${CAP}M.</p>
      <p class="small">YOUR PICKS: </p><div class="dyn-chips">${mine}</div>
      <div class="dyn-tabs">${posBtns}</div>
      <div class="dyn-scroll"><table class="dyn-table"><tr class="dim"><th>POS</th><th>NAME</th><th>STARS</th><th>STATS</th><th>POT</th><th></th></tr>${rows || '<tr><td colspan="6">NO ONE LEFT AT THIS SPOT</td></tr>'}</table></div>
      <div class="row wrap"><button class="btn small alt dyn-autopick">AUTO PICK</button><button class="btn small ghost dyn-autorest">AUTO-DRAFT THE REST</button><button class="btn small ghost dyn-pass">PASS THIS PICK (+1 CC)</button></div>
      <div class="dyn-log"><p class="dim small">LATEST PICKS</p>${log}</div>`;
  }

  function render() {
    if (!d) { createScreen(); return; }
    setScreen(`<div class="screen dyn-screen ${xmasScr()}"><div class="card dyn dyn-wide">
      ${xmasCardHtml()}
      <div class="row between"><h2>${xmasTitleTree()}DYNASTY</h2><button class="btn small ghost back">MENU</button></div>
      ${header()}${tabs()}<div class="dyn-body">${body()}</div><p class="err"></p>
    </div></div>`);
    wire();
  }
  const err = (m) => { const e = app.querySelector('.err'); if (e) e.textContent = m; };

  function wire() {
    app.querySelector('.back').onclick = onBack;
    app.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; render(); }; });
    const on = (sel, fn) => app.querySelectorAll(sel).forEach((b) => { b.onclick = () => fn(b); });
    on('.dyn-play', () => { if (draftLive()) { tab = 'draft'; render(); return; } startGame(); });
    on('.dyn-off', () => { startOffseason(d); tab = 'home'; persist(); render(); });
    on('.dyn-next-season', async () => {
      if (busy || draftLive()) return; busy = true;
      if (configured && sb) {
        const { data, error } = await sb.rpc('dynasty_next_season');
        if (error && !/ISN'T OVER/.test(error.message)) { busy = false; err(error.message.toUpperCase()); return; }
        if (data) srv = data;
      }
      busy = false;
      // fill empty spots with cheap backups so every position has someone
      SLOTS.forEach((pos) => { if (!d.roster.some((p) => p.pos === pos) && d.roster.length < ROSTER_MAX) { const p = makePlayer(pos, rnd(46, 54), ri(22, 25)); p.sal = 0.8; d.roster.push(p); } });
      startSeason(d); if (srv && srv.season) d.season = srv.season; tab = 'home'; persist(); render();
    });
    on('.dyn-dinner', () => { if (d.cc < 1) return; d.cc--; d.roster.forEach((p) => { p.mor = clamp(p.mor + 12, 0, 100); }); d.news = ['TEAM DINNER! EVERYONE IS IN A BETTER MOOD.']; persist(); render(); });
    on('.dyn-reset', async () => {
      if (!confirm('Start a new franchise? Your team, roster and seasons here are gone (championships you already won stay on your account).')) return;
      localStorage.removeItem(KEY(userId)); d = null; render();
    });
    on('[data-cut]', (b) => {
      const p = d.roster.find((x) => x.id === b.dataset.cut);
      if (!p || !confirm(`Release ${p.name}?`)) return;
      d.roster = d.roster.filter((x) => x !== p); persist(); render();
    });
    on('[data-resign]', (b) => {
      const p = d.roster.find((x) => x.id === b.dataset.resign); if (!p) return;
      p.sal = askingPrice(p); p.yrs = 3; p.mor = clamp(p.mor + 10, 0, 100); persist(); render();
    });
    on('[data-fac]', (b) => { const k = b.dataset.fac, cost = d.fac[k] * 4; if (d.cc < cost || d.fac[k] >= 5) return; d.cc -= cost; d.fac[k]++; persist(); render(); });
    on('[data-staff]', (b) => { const k = b.dataset.staff, c = d[k], cost = c.lvl * 5; if (d.cc < cost || c.lvl >= 5) return; d.cc -= cost; d[k] = { name: `${pick(STAFF_FIRST)} ${pick(LAST)}`, lvl: c.lvl + 1 }; persist(); render(); });
    // the draft: your pick, then the computer teams pick until you're up again
    const afterPick = (msg) => {
      runCpuPicks(d);
      if (draftDone(d.draft)) d.news = [`THE DRAFT IS OVER: ${d.draft.mine.length} ROOKIE${d.draft.mine.length === 1 ? '' : 'S'} JOINED ${d.name}.`, ...(d.stage === 'off' ? [] : ['TIME TO PLAY! WIN 7 OF 12 GAMES TO MAKE THE PLAYOFFS.'])];
      else if (msg) d.news = [msg];
      persist(); render();
    };
    on('[data-dpos]', (b) => { dpos = b.dataset.dpos; render(); });
    on('[data-scout]', (b) => {
      const dr = d.draft, p = dr && dr.board.find((x) => x.id === b.dataset.scout); if (!p || p.scout) return;
      if (dr.scouts > 0) dr.scouts--; else if (d.cc >= 1) d.cc--; else return;
      p.scout = true; persist(); render();
    });
    on('[data-draft]', (b) => {
      const dr = d.draft, p = dr && dr.board.find((x) => x.id === b.dataset.draft); if (!p || draftDone(dr) || draftTeam(dr) !== 'me') return;
      if (d.roster.length >= ROSTER_MAX) { err('YOUR ROSTER IS FULL. CUT SOMEONE OR PASS.'); return; }
      takeProspect(d, p, 'me');
      afterPick(`YOU DRAFTED ${p.pos} ${p.name} (${starsOf(p.ovr)}★, ${p.ovr} OVR)!`);
    });
    on('.dyn-autopick', () => { if (draftLive() && draftTeam(d.draft) === 'me') { autoPick(d); afterPick(''); } });
    on('.dyn-autorest', () => {
      if (!confirm('Let the computer make the rest of your picks?')) return;
      while (draftLive()) { if (draftTeam(d.draft) === 'me') autoPick(d); runCpuPicks(d); }
      afterPick('');
    });
    on('.dyn-pass', () => { if (draftLive() && draftTeam(d.draft) === 'me') { passPick(d); afterPick(''); } });
    // upgrades
    on('[data-upg]', (b) => { upId = upId === b.dataset.upg ? null : b.dataset.upg; render(); const el = app.querySelector('.dyn-up'); if (el) el.scrollIntoView({ block: 'nearest' }); });
    on('.dyn-upclose', () => { upId = null; render(); });
    on('[data-plus]', (b) => {
      const p = d.roster.find((x) => x.id === upId); if (!p) return;
      const before = p.ovr;
      if (!upgradeStat(p, b.dataset.plus)) return;
      if (p.ovr > before) d.news = [`${p.pos} ${p.name} IS NOW ${p.ovr} OVR!`];
      persist(); render();
    });
    on('[data-sign]', (b) => {
      const p = d.off.fa.find((x) => x.id === b.dataset.sign); if (!p) return;
      const cost = Math.max(1, Math.floor((p.ovr - 50) / 10));
      if (d.cc < cost) return;
      d.cc -= cost; d.off.fa = d.off.fa.filter((x) => x !== p); p.mor = 70; d.roster.push(p); d.news = [`SIGNED ${p.pos} ${p.name} (${p.ovr} OVR)!`]; persist(); render();
    });
  }

  async function startGame() {
    if (busy) return;
    const g = nextGame(d); if (!g) return;
    busy = true;
    let gid = null;
    if (configured && sb) {
      const { data, error } = await sb.rpc('dynasty_start');
      if (error) {
        busy = false;
        err(/dynasty_start/.test(error.message) ? 'RE-RUN supabase/schema.sql TO TURN ON DYNASTY.' : error.message.toUpperCase());
        // the database may know more than this browser (a game you left counts as a loss)
        await fetchSrv(); syncRecord(d, srv); persist(); setTimeout(render, 1500);
        return;
      }
      gid = data.gid;
      if (data.stage !== g.stage) { busy = false; await fetchSrv(); syncRecord(d, srv); persist(); render(); return; }
    }
    busy = false;
    persist();
    play({
      gid,
      aiLevel: aiLevelFor(g.opp.str, g.stage),
      ratings: { A: ratingsOf(d), B: oppRatings(g.opp.str) },
      oppName: g.opp.name,
      oppColor: g.opp.color,
      myName: d.name,
      stage: g.stage,
      onFinal: (mine, theirs) => { const g2 = nextGame(d); if (g2) { applyGame(d, g2, mine, theirs); persist(); } },
      onBack: async () => { d = loadFranchise(userId) || d; await fetchSrv(); if (srv && !srv.error) { syncRecord(d, srv); persist(); } tab = 'home'; render(); },
    });
  }

  (async () => {
    if (d) render(); else createScreen();
    if (d) { await fetchSrv(); if (srv && !srv.error) { syncRecord(d, srv); persist(); render(); } }
  })();
}

// for tests
export const _test = { newFranchise, applyGame, nextGame, startOffseason, startSeason, ratingsOf, teamOvr, syncRecord, aiLevelFor, starters, runCpuPicks, autoPick, passPick, takeProspect, draftDone, draftTeam, draftRound, upgradeStat, canUpgrade, migrate, oppRatings, ovrOf, ageStats };
