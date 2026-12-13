// DYNASTY: run your own franchise through seasons against computer teams.
// The franchise (roster, contracts, draft, facilities, staff...) is saved in this browser.
// The season record (and the gold/rank rewards) is kept by the database: see dynasty_* in schema.sql.
// Rules that match the database: 12 regular-season games, 7 wins makes the playoffs, then a semifinal and
// the championship.

const KEY = (uid) => `sbr_dynasty_${uid || 'local'}`;
const REG_GAMES = 12;
const PLAYOFF_WINS = 7;
const CAP = 100;          // salary cap, in $M
const ROSTER_MAX = 14;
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
function salaryFor(ovr, pos) {
  const base = clamp((ovr - 45) * 0.42, 0.6, 22);
  return Math.round(base * (pos === 'QB' ? 1.5 : pos === 'K' ? 0.5 : 1) * 10) / 10;
}
function makePlayer(pos, ovr, age) {
  const a = age ?? ri(22, 31);
  const o = clamp(Math.round(ovr), 40, 99);
  return {
    id: uid(), name: `${pick(FIRST)} ${pick(LAST)}`, pos, age: a, ovr: o,
    pot: clamp(o + (a < 25 ? ri(4, 18) : a < 28 ? ri(0, 8) : 0), o, 99),
    xp: 0, sal: salaryFor(o, pos), yrs: ri(1, 4), mor: ri(55, 80), inj: 0,
  };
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
  const roster = SLOTS.map((pos) => makePlayer(pos, rnd(50, 68)));
  // one young star to build around, one veteran
  roster[0].ovr = ri(64, 70); roster[0].age = 23; roster[0].pot = ri(84, 94); roster[0].sal = salaryFor(roster[0].ovr, 'QB');
  roster[2].ovr = ri(68, 74); roster[2].age = 30; roster[2].sal = salaryFor(roster[2].ovr, 'WR');
  roster.forEach((p) => { p.pot = Math.max(p.pot, p.ovr); });
  const league = newLeague(teamName);
  return {
    v: 1, name: teamName, season: 1, week: 0, cc: 6, stage: 'reg', po: 0, elim: false, champs: 0,
    roster, league, sched: newSchedule(league), results: [], playoffOpp: null,
    fac: { train: 1, rehab: 1, stadium: 1 },
    oc: { name: `${pick(STAFF_FIRST)} ${pick(LAST)}`, lvl: 1 },
    dc: { name: `${pick(STAFF_FIRST)} ${pick(LAST)}`, lvl: 1 },
    off: null, history: [], news: ['WELCOME, COACH! WIN 7 OF 12 GAMES TO MAKE THE PLAYOFFS.'],
  };
}
export function loadFranchise(userId) {
  try { const d = JSON.parse(localStorage.getItem(KEY(userId)) || 'null'); return d && d.v === 1 ? d : null; } catch (_) { return null; }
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
// Ratings for the game engine: 0..1 per position group (morale and coordinators help a little)
export function ratingsOf(d) {
  const s = starters(d);
  const r = (p, staff) => clamp((p.ovr - 40) / 59 + (p.mor - 60) / 800 + (staff - 1) * 0.02, 0, 1);
  const by = (pos) => s.filter((p) => p.pos === pos);
  const avg = (ps, staff) => ps.reduce((a, p) => a + r(p, staff), 0) / ps.length;
  return {
    QB: avg(by('QB'), d.oc.lvl), RB: avg(by('RB'), d.oc.lvl), WR: avg(by('WR'), d.oc.lvl), OL: avg(by('OL'), d.oc.lvl),
    DL: avg(by('DL'), d.dc.lvl), LB: avg(by('LB'), d.dc.lvl), DB: avg([...by('CB'), ...by('S')], d.dc.lvl), K: avg(by('K'), 1),
  };
}
function oppRatings(str) {
  const v = clamp((str - 40) / 59, 0, 1);
  return { QB: v, RB: v, WR: v, OL: v, DL: v, LB: v, DB: v, K: v };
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
function growPlayers(d, won) {
  const tf = 1 + 0.15 * (d.fac.train - 1);
  const injChance = 0.035 - 0.005 * (d.fac.rehab - 1);
  const notes = [];
  for (const p of d.roster) {
    if (p.inj) { p.inj = Math.max(0, p.inj - (d.fac.rehab >= 4 ? 2 : 1)); if (!p.inj) notes.push(`${p.name} IS BACK FROM INJURY`); continue; }
    p.xp += Math.round(rnd(8, 20) * tf * (p.age < 26 ? 1.3 : p.age > 30 ? 0.6 : 1));
    while (p.xp >= 100) { p.xp -= 100; if (p.ovr < p.pot) { p.ovr++; notes.push(`${p.pos} ${p.name} IMPROVED TO ${p.ovr} OVR`); } }
    p.mor = clamp(p.mor + (won ? ri(2, 6) : -ri(2, 6)) + (d.fac.stadium - 1) * 0.5, 0, 100);
    if (p.pos !== 'K' && Math.random() < injChance) {
      p.inj = Math.max(1, ri(1, 3) - Math.floor((d.fac.rehab - 1) / 2));
      notes.push(`INJURY: ${p.pos} ${p.name} IS OUT ${p.inj} WEEK${p.inj > 1 ? 'S' : ''}`);
    }
  }
  return notes.slice(0, 4);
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
  notes.push(...growPlayers(d, won === true));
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
  // aging: young players grow, old players slow down, some retire
  d.roster = d.roster.filter((p) => {
    p.age++; p.inj = 0;
    if (p.age >= 34 && Math.random() < (p.age - 32) * 0.25) { notes.push(`${p.pos} ${p.name} RETIRED (AGE ${p.age})`); return false; }
    if (p.age <= 25) p.ovr = Math.min(p.pot, p.ovr + ri(1, 4));
    else if (p.age >= 31) p.ovr = Math.max(40, p.ovr - ri(1, 4));
    p.yrs--;
    return true;
  });
  // the league shuffles a little
  d.league.forEach((t) => { if (t.id !== 'me') t.str = clamp(t.str + ri(-5, 5), 50, 86); });
  // draft class: true OVR is hidden until you scout
  d.off = {
    step: 'contracts',
    draft: Array.from({ length: 6 }, () => { const p = makePlayer(pick(POS_LIST), rnd(52, 80), ri(21, 22)); p.pot = clamp(p.ovr + ri(6, 20), p.ovr, 99); p.yrs = 3; p.sal = salaryFor(p.ovr, p.pos) * 0.6; p.sal = Math.round(p.sal * 10) / 10; p.scout = false; const lo = p.ovr - ri(3, 10); p.range = [clamp(lo, 40, 99), clamp(lo + ri(10, 16), 40, 99)]; return p; }),
    picked: false, pickSold: false,
    fa: Array.from({ length: 5 }, () => { const p = makePlayer(pick(POS_LIST), rnd(58, 84), ri(25, 32)); p.sal = Math.round(salaryFor(p.ovr, p.pos) * 1.15 * 10) / 10; p.yrs = ri(1, 3); return p; }),
  };
  d.stage = 'off';
  d.news = notes.length ? notes : ['THE SEASON IS OVER. RE-SIGN YOUR PLAYERS, DRAFT A ROOKIE AND UPGRADE YOUR TEAM.'];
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
  let tab = 'home';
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
      <div class="screen center"><div class="card dyn">
        <h2>DYNASTY</h2>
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
      persist(); render();
    };
  }

  const tabs = () => {
    const list = d.stage === 'off'
      ? [['home', 'HOME'], ['roster', 'ROSTER'], ['contracts', 'CONTRACTS'], ['draft', 'DRAFT'], ['fa', 'FREE AGENTS'], ['team', 'FACILITIES']]
      : [['home', 'HOME'], ['roster', 'ROSTER'], ['standings', 'STANDINGS'], ['schedule', 'SCHEDULE'], ['team', 'FACILITIES']];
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
      <td>${p.age}</td><td><b style="color:${ovrColor(p.ovr)}">${p.ovr}</b></td><td class="dim">${p.pot}</td>
      <td>$${p.sal}M×${Math.max(p.yrs, 0)}</td><td>${p.mor >= 70 ? '😀' : p.mor >= 40 ? '😐' : '😠'}</td>${extra}</tr>`;
  const tableHead = (extra = '') => `<tr class="dim"><th>POS</th><th>NAME</th><th>AGE</th><th>OVR</th><th>POT</th><th>CONTRACT</th><th>MOOD</th>${extra}</tr>`;

  function body() {
    const me = team(d, 'me');
    if (tab === 'home') {
      const g = nextGame(d);
      let main;
      if (g) {
        const lvl = aiLevelFor(g.opp.str, g.stage);
        const label = g.stage === 'reg' ? `WEEK ${d.week + 1} OF ${REG_GAMES}` : g.stage === 'semi' ? 'PLAYOFF SEMIFINAL' : 'CHAMPIONSHIP GAME';
        const reward = configured ? (g.stage === 'reg' ? 'WIN: +5 GOLD +1 RANK' : g.stage === 'semi' ? 'WIN: +10 GOLD +2 RANK' : 'WIN: +50 GOLD +5 RANK') : 'OFFLINE · NO GOLD OR RANK';
        main = `<div class="dyn-next">
          <p class="dim small">${label}</p>
          <h3>${esc(d.name)} <span class="dim">VS</span> ${esc(g.opp.name)}</h3>
          <p class="small">THEIR OVR <b style="color:${ovrColor(g.opp.str)}">${g.opp.str}</b> · ${g.opp.w}-${g.opp.l} · COMPUTER: ${lvl.toUpperCase()}</p>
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
          ${d.off.picked || d.off.pickSold ? 'DRAFT DONE.' : 'YOU HAVE A 1ST-ROUND PICK (DRAFT TAB).'}</p>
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
      const rows = [...d.roster].sort((a, b) => POS_LIST.indexOf(a.pos) - POS_LIST.indexOf(b.pos) || b.ovr - a.ovr)
        .map((p) => playerRow(p, `<td>${s.has(p.id) ? '<span class="dyn-st">START</span>' : ''}</td><td><button class="btn small ghost" data-cut="${p.id}">CUT</button></td>`)).join('');
      return `<p class="dim small">THE BEST HEALTHY PLAYER AT EACH SPOT STARTS. OVR = HOW GOOD HE IS, POT = HOW GOOD HE CAN GET. PLAYERS EARN XP EVERY GAME. ${d.roster.length}/${ROSTER_MAX} PLAYERS.</p>
        <div class="dyn-scroll"><table class="dyn-table">${tableHead('<th></th><th></th>')}${rows}</table></div>`;
    }
    if (tab === 'standings') {
      const rows = [...d.league].sort((a, b) => b.w - a.w || a.l - b.l || b.str - a.str)
        .map((t, i) => `<tr${t.id === 'me' ? ' class="dyn-me"' : ''}><td>${i + 1}</td><td>${esc(t.id === 'me' ? d.name : t.name)}</td><td>${t.w}-${t.l}</td><td>${t.id === 'me' ? teamOvr(d) : t.str}</td></tr>`).join('');
      return `<p class="dim small">7+ WINS = PLAYOFFS. THE SEMIFINAL IS VS THE BEST OTHER TEAM.</p><table class="dyn-table"><tr class="dim"><th>#</th><th>TEAM</th><th>W-L</th><th>OVR</th></tr>${rows}</table>`;
    }
    if (tab === 'schedule') {
      const rows = d.sched.map((id, i) => {
        const t = team(d, id), r = d.results[i];
        const res = r ? `<b style="color:${r.mine > r.theirs ? '#5ad15a' : r.mine < r.theirs ? '#ff6b6b' : '#ccc'}">${r.mine > r.theirs ? 'W' : r.mine < r.theirs ? 'L' : 'T'} ${r.mine}-${r.theirs}</b>` : i === d.week ? '<b>NEXT</b>' : '';
        return `<tr${i === d.week ? ' class="dyn-me"' : ''}><td>WK ${i + 1}</td><td>${esc(t.name)}</td><td>${t.str}</td><td>${res}</td></tr>`;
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
    if (tab === 'draft') {
      const o = d.off;
      if (o.picked || o.pickSold) return `<p class="small">${o.pickSold ? 'YOU TRADED YOUR PICK FOR 3 CC.' : 'YOU MADE YOUR PICK. WELCOME TO THE TEAM, ROOKIE!'}</p>`;
      const rows = o.draft.map((p) => `<tr><td>${p.pos}</td><td class="dyn-pname">${esc(p.name)}</td><td>${p.age}</td>
        <td>${p.scout ? `<b style="color:${ovrColor(p.ovr)}">${p.ovr}</b>` : `${p.range[0]}-${p.range[1]}`}</td><td class="dim">${p.scout ? p.pot : '?'}</td><td>$${p.sal}M×3</td>
        <td>${p.scout ? '' : `<button class="btn small ghost" data-scout="${p.id}" ${d.cc < 1 ? 'disabled' : ''}>SCOUT (1 CC)</button>`}<button class="btn small" data-draft="${p.id}" ${d.roster.length >= ROSTER_MAX || payroll(d) + p.sal > CAP ? 'disabled' : ''}>DRAFT</button></td></tr>`).join('');
      return `<p class="dim small">YOU HAVE ONE 1ST-ROUND PICK. A ROOKIE'S REAL OVR IS HIDDEN: SCOUT HIM TO SEE IT (AND HOW GOOD HE CAN GET). ROOKIES ARE CHEAP.</p>
        <div class="dyn-scroll"><table class="dyn-table"><tr class="dim"><th>POS</th><th>NAME</th><th>AGE</th><th>OVR</th><th>POT</th><th>CONTRACT</th><th></th></tr>${rows}</table></div>
        <div class="row"><button class="btn small alt dyn-sellpick">TRADE THE PICK FOR 3 CC</button></div>`;
    }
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

  function render() {
    if (!d) { createScreen(); return; }
    setScreen(`<div class="screen dyn-screen"><div class="card dyn dyn-wide">
      <div class="row between"><h2>DYNASTY</h2><button class="btn small ghost back">MENU</button></div>
      ${header()}${tabs()}<div class="dyn-body">${body()}</div><p class="err"></p>
    </div></div>`);
    wire();
  }
  const err = (m) => { const e = app.querySelector('.err'); if (e) e.textContent = m; };

  function wire() {
    app.querySelector('.back').onclick = onBack;
    app.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; render(); }; });
    const on = (sel, fn) => app.querySelectorAll(sel).forEach((b) => { b.onclick = () => fn(b); });
    on('.dyn-play', () => startGame());
    on('.dyn-off', () => { startOffseason(d); tab = 'home'; persist(); render(); });
    on('.dyn-next-season', async () => {
      if (busy) return; busy = true;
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
    on('[data-scout]', (b) => { const p = d.off.draft.find((x) => x.id === b.dataset.scout); if (!p || d.cc < 1) return; d.cc--; p.scout = true; persist(); render(); });
    on('[data-draft]', (b) => {
      const p = d.off.draft.find((x) => x.id === b.dataset.draft); if (!p) return;
      delete p.scout; delete p.range; p.mor = 75; d.roster.push(p); d.off.picked = true; d.news = [`YOU DRAFTED ${p.pos} ${p.name} (${p.ovr} OVR)!`]; persist(); render();
    });
    on('.dyn-sellpick', () => { d.cc += 3; d.off.pickSold = true; persist(); render(); });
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
export const _test = { newFranchise, applyGame, nextGame, startOffseason, startSeason, ratingsOf, teamOvr, syncRecord, aiLevelFor, starters };
