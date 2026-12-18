// Runs one game: local vs AI, or online (host simulates, guest mirrors).
import { drawQuarter } from './quarter.js';
import { Game, WEATHER, WEATHER_ORDER, CHAOS_ORDER, WHEEL_TIME, WX_VOTE_TIME, FUM_VOTE_TIME, CELEB_PICK_TIME } from './engine.js';
import { EMOTES, emotesOf } from '../constants.js';
import { wxInfo } from './weather.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { resolveColors, formatRank } from '../constants.js';
import { mountChat } from '../chat.js';
import { supabaseUrl, supabaseKey } from '../supabase.js';
import { fullscreenButton } from '../fullscreen.js';
import { gameSounds, soundButton } from '../sound.js';
import { mountTouchControls, isTouchDevice } from './touch.js';
import { createRecorder } from './replay.js';

const SEND_MS = 90;      // host → guest state rate (~11/s; the guest's screen keeps players moving in between)
const HEARTBEAT_MS = 5000;
const FORFEIT_S = 50;   // seconds of silence before you can claim the win (the database waits 45)

// What each weather does (shown when the wheel stops)
const WEATHER_INFO = {
  clear: 'NO EFFECTS. PERFECT DAY FOR FOOTBALL!',
  rain: 'SLIPPERY BALL: MORE FUMBLES, LESS ACCURATE THROWS AND A LITTLE SLOWER.',
  snow: 'SNOW ON THE FIELD: EVERYONE IS SLOWER AND THE BALL IS HARDER TO HOLD.',
  wind: 'PASSES AND KICKS DRIFT WITH THE WIND. SMALLER GREEN ZONE ON KICKS.',
  fog: 'THICK FOG: YOU CAN ONLY SEE THE FIELD CLOSE TO THE BALL.',
};
const infoOf = (k) => WEATHER_INFO[k] || wxInfo(WEATHER[k]);
// Weather Chaos wheel: each kind of weather has its own color
const chaosColor = (k) => {
  const w = WEATHER[k] || {}, fx = w.fx || {};
  return fx.bolt || fx.tornado || fx.rumble ? '#8e44ff' : fx.snow || fx.frost ? '#dfeaff' : fx.hail ? '#b9e3ff' : fx.rain ? '#3b7ddd'
    : fx.dust || fx.streak ? '#4fb98f' : fx.fog ? '#8f98a3' : fx.shimmer ? '#ff7a2f' : fx.rainbow ? '#ff5fa2' : '#f6c445';
};
const MODE_TAG = { ot: 'OT SHOWDOWN · ', chaos: 'WEATHER CHAOS · ' };
const WHEEL_COLORS = { clear: '#f6c445', rain: '#3b7ddd', snow: '#dfeaff', wind: '#4fb98f', fog: '#8f98a3' };
const LEVEL_TAG = { easy: 'VS AI · EASY · PRACTICE, NO REWARDS', medium: 'VS AI · MEDIUM · WIN = 5 GOLD + PASS WIN', hard: 'VS AI · HARD · RANKED REWARDS', insane: 'VS AI · INSANE · WIN = HACKER SKIN', dynasty: 'DYNASTY' };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function startMatch(root, opts) {
  const { mode, sb, onExit } = opts;
  // Party game: { mid, a: [ids], b: [ids] (empty = the computer), kind }. Slot 1 of each team is its leader.
  const team = opts.team || null;
  const matchId = team ? team.mid : opts.matchId;
  const online = mode === 'pvp' || !!team;
  const botsB = !!team && !team.b.length;
  const botLevel = (team && team.level) || 'hard';   // party vs bots: the level the leader picked
  const BOT_PAY = { easy: 'PRACTICE', medium: 'HALF REWARDS', hard: 'RANKED REWARDS', insane: '1.5X REWARDS' };
  const level = opts.aiLevel || 'easy';
  const aiGid = !online && opts.aiGid ? opts.aiGid : null; // medium / hard game recorded by the database
  const aiRanked = !!aiGid && level === 'hard' && !opts.dynasty;           // quitting a hard game = a loss
  // Bot games: anyone can watch on this realtime channel (we only stream while someone is watching)
  const watchName = !online && sb && opts.watchChannel ? opts.watchChannel : null;
  // Game mode: 'full', 'ot' = OT Showdown (overtime only), 'chaos' = Weather Chaos (the big weather wheel)
  const gameMode = opts.gameMode || (online ? (opts.kind === 'showdown' ? 'ot' : 'full') : opts.showdown ? 'ot' : 'full');
  const showdown = gameMode === 'ot';
  const chaos = gameMode === 'chaos';
  const me = opts.me;
  const isHost = !online || (team ? team.a[0] === me.id : opts.isHost);
  const mySide = team ? (team.a.includes(me.id) ? 'A' : 'B') : isHost ? 'A' : 'B';
  const mySlot = team ? Math.max(0, (mySide === 'A' ? team.a : team.b).indexOf(me.id)) : 0;  // 0 = leader
  const leaderMe = mySlot === 0;
  const hostP = team ? opts.hostP : isHost ? me : opts.opp, guestP = team ? opts.guestP : isHost ? opts.opp : me;
  const opp = team ? (mySide === 'A' ? guestP : hostP) : opts.opp;
  const hostLabel = team && !isHost ? 'GAME HOST' : 'OPPONENT';
  const [ca, cb] = resolveColors(hostP.color, guestP.color);
  const teams = {
    A: { name: hostP.name, color: ca, helmet: hostP.helmet || null, medal: hostP.medal || 0, ball: hostP.ball || null, cape: hostP.cape || 0, armor: hostP.armor || 0, crown: hostP.crown ? 1 : 0, em: emotesOf({ emotes: hostP.emotes }) },
    B: { name: guestP.name, color: cb, helmet: guestP.helmet || null, medal: guestP.medal || 0, ball: guestP.ball || null, cape: guestP.cape || 0, armor: guestP.armor || 0, crown: guestP.crown ? 1 : 0, em: emotesOf({ emotes: guestP.emotes }) },
  };

  const touch = isTouchDevice();
  root.innerHTML = `
    <div class="game-wrap ${touch ? 'touch' : ''}">
      <div class="rotate-msg"><div class="rotate-phone"></div>TURN YOUR PHONE SIDEWAYS TO PLAY</div>
      <div class="stage">
        <canvas></canvas>
        <button type="button" class="btn small newplay hidden">NEW PLAY${touch ? '' : ' (R)'}</button>
        <button type="button" class="btn small kneel-btn hidden">KNEEL${touch ? '' : ' (F)'}</button>
        <button type="button" class="btn small fg-btn hidden">FIELD GOAL${touch ? '' : ' (G)'}</button>
        <div class="overlay hidden"></div>
        <div class="netstatus hidden"></div>
        <div class="watching hidden">ADMIN WATCHING</div>
        <div class="draw-offer hidden"></div>
      </div>
      <div class="game-bar">
        <span class="mode-tag">${MODE_TAG[gameMode] || ''}${team ? (botsB ? `PARTY VS ${String(botLevel).toUpperCase()} BOTS · ${BOT_PAY[botLevel] || ''}` : 'PARTY MATCH · RANKED') : !online ? opts.tag || LEVEL_TAG[level] || LEVEL_TAG.easy : opts.kind === 'challenge' ? 'CHALLENGE · RANKED REWARDS' : 'RANKED MATCH'}</span>
        <div class="row">
          <button class="btn small timeout" disabled>TIMEOUT (T)</button>
          ${online && !team ? '<button class="btn small draw-btn" title="Offer a draw: if they accept, nobody loses rank">DRAW</button>' : ''}
          <button class="btn small quit">QUIT</button>
        </div>
      </div>
    </div>`;
  root.querySelector('.game-bar .row').prepend(fullscreenButton());
  root.querySelector('.game-bar .row').prepend(soundButton());
  const sounds = gameSounds();
  const canvas = root.querySelector('canvas');
  const overlay = root.querySelector('.overlay');
  const netEl = root.querySelector('.netstatus');
  const quitBtn = root.querySelector('.quit');
  const toBtn = root.querySelector('.timeout');
  let chat = null;
  if (opts.chat) {
    const c = opts.chat;
    chat = mountChat(root.querySelector('.stage'), {
      ...c, compact: true, alsoGlobalNotices: c.channel !== 'global',
      onNotice: (m) => c.onNotice && c.onNotice(m, chat),
      // Typing in chat lets go of any movement keys you were holding
      onFocusChange: (typing) => { if (typing) input._blur(); },
    });
  }

  const renderer = new Renderer(canvas, { smooth: !isHost });
  renderer.touch = touch;
  let snap = null;
  const input = new Input(canvas, renderer, () => snap, () => mySide);
  input.helper = mySlot > 0;   // party teammates play their own guy; the leader makes the team's choices
  if (!leaderMe) toBtn.classList.add('hidden');
  toBtn.addEventListener('click', () => { input.push({ type: 'timeout' }); toBtn.blur(); });

  // NEW PLAY (top right): the offense gets different routes before the snap
  const npBtn = root.querySelector('.newplay');
  npBtn.addEventListener('click', () => { input.push({ type: 'newplay' }); npBtn.blur(); });
  npBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  let npLabel = '';
  function updateNewPlayBtn(s) {
    const show = leaderMe && !!s && !ended && s.ph === 'presnap' && s.o === mySide && s.rr != null;
    const left = show ? s.rr : 0;
    const label = `${show}|${left}`;
    if (label === npLabel) return;
    npLabel = label;
    npBtn.classList.toggle('hidden', !show);
    npBtn.disabled = left <= 0;
    npBtn.textContent = `NEW PLAY${touch ? '' : ' (R)'} · ${left} LEFT`;
  }
  // KNEEL: before the snap (run out the clock), or in your own end zone on a return (touchback)
  const knBtn = root.querySelector('.kneel-btn');
  knBtn.addEventListener('click', () => { input.push({ type: 'kneel' }); knBtn.blur(); });
  knBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  let knLabel = '';
  function updateKneelBtn(s) {
    let mode = '';
    if (s && !ended && leaderMe) {
      if (s.ph === 'presnap' && s.o === mySide && !s.cv) mode = 'kneel';
      else if (s.ph === 'live' && s.ret && s.o !== mySide && s.b.st === 'held' && s.b.c >= 7 && !s.ro && s.p[s.b.c] && s.p[s.b.c][0] >= 110) mode = 'tb';
    }
    if (mode === knLabel) return;
    knLabel = mode;
    knBtn.classList.toggle('hidden', !mode);
    knBtn.textContent = (mode === 'tb' ? 'KNEEL · TOUCHBACK' : 'KNEEL · RUN THE CLOCK') + (touch ? '' : ' (F)');
  }
  // FIELD GOAL: before the snap, on any down, when the kick is in range. Sits right above the game chat.
  const fgBtn = root.querySelector('.fg-btn');
  const stageEl = root.querySelector('.stage');
  fgBtn.addEventListener('click', () => { input.push({ type: 'fgnow' }); fgBtn.blur(); });
  fgBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  let fgLabel = '';
  function updateFgBtn(s) {
    const show = leaderMe && !!s && !ended && s.ph === 'presnap' && s.o === mySide && !!s.fg && !s.cv;
    const label = show ? `${Math.round(100 - s.los + 17)}` : '';
    if (label !== fgLabel) {
      fgLabel = label;
      fgBtn.classList.toggle('hidden', !show);
      if (show) fgBtn.textContent = `FIELD GOAL · ${label} YD${touch ? '' : ' (G)'}`;
    }
    if (!show) return;
    const chatEl = stageEl.querySelector('.chat');
    fgBtn.style.bottom = chatEl ? `${stageEl.clientHeight - chatEl.offsetTop + 6}px` : '';
  }
  const touchUI = touch ? mountTouchControls(root.querySelector('.game-wrap'), input, () => snap, () => mySide) : null;
  let toLabel = '';
  function updateTimeoutBtn(s) {
    const left = s && s.to ? s.to[mySide] : 0;
    const usable = !!s && !ended && s.rc && left > 0 && ['dead', 'presnap', 'fourth'].includes(s.ph);
    const label = `TIMEOUT (T) · ${left} LEFT|${usable}`;
    if (label === toLabel) return;
    toLabel = label;
    toBtn.textContent = touch ? `TIMEOUT · ${left}` : `TIMEOUT (T) · ${left} LEFT`;
    toBtn.disabled = !usable;
  }

  let game = null;
  if (isHost) {
    game = new Game({ teams, aiSide: online && !botsB ? null : 'B', aiLevel: botsB ? botLevel : level, showdown, chaos, ratings: opts.ratings || null,
      humans: team ? { A: team.a.length, B: team.b.length || 1 } : null });
    snap = game.snapshot();
  }
  // Replay for the admin: the host records every game (not the tutorial) and uploads it at the end,
  // or when leaving after 20+ seconds. Watched in ADMIN > REPLAYS.
  const recorder = isHost && sb && !opts.tutorial ? createRecorder() : null;
  let replaySaved = false;
  function saveReplay(fin) {
    if (!recorder || replaySaved || !snap || !snap.s) return;
    replaySaved = true;
    recorder.add(snap, performance.now() + 1000); // the final score
    recorder.stop();
    const secs = recorder.secs();
    if (secs < 20) return;
    const sA = snap.s.A, sB = snap.s.B;
    recorder.pack()
      .then((d) => sb.rpc('save_replay', { mid: online && !team ? matchId : null,
        opp_name: team ? (botsB ? `${String(botLevel).toUpperCase()} BOTS` : guestP.name) : online ? null : opp.name,
        k: team ? 'party' : online ? null : opts.dynasty ? 'dynasty' : 'ai_' + level, md: gameMode, sa: sA, sb: sB, fin, secs, d }))
      .then(() => {}, () => {});
  }

  let alive = true;
  let ended = false;
  let channel = null;
  const guestIn = { keys: {}, intents: [] };
  // Party games: what each person sent the host (uid -> keys, intents, when last heard)
  const tin = new Map();
  const tget = (u) => { let r = tin.get(u); if (!r) { r = { keys: {}, intents: [], t: -1e9 }; tin.set(u, r); } return r; };
  const wrapK = (k) => (team ? { u: me.id, k } : k);
  const wrapI = (i) => (team ? { u: me.id, i } : i);
  let lastHeard = performance.now();
  let opponentConnected = !online || (botsB && isHost);
  let timers = [];
  let specSeen = -1e9; // when a watcher last said they are watching
  const watchEl = root.querySelector('.watching');
  const specs = new Map(); // watcher id -> [lastSeen, admin]
  const onSpec = ({ payload }) => {
    specSeen = performance.now();
    const id = payload && payload.id ? String(payload.id) : 'admin';     // old admin clients just send 1
    specs.set(id, [specSeen, payload === 1 || !!(payload && payload.a)]);
  };
  // "ADMIN WATCHING" only when an admin watches; normal watchers are just a count
  function updateWatch() {
    const now = performance.now();
    let n = 0, adm = false;
    for (const [id, [t, a]] of specs) { if (now - t > 5000) specs.delete(id); else if (a) adm = true; else n++; }
    const txt = [adm ? 'ADMIN WATCHING' : '', n ? `👁 ${n} WATCHING` : ''].filter(Boolean).join(' · ');
    watchEl.textContent = txt;
    watchEl.classList.toggle('admin', adm);
    watchEl.classList.toggle('hidden', ended || !txt);
  }

  // ------------------------------------------------------------ networking
  function send(event, payload) {
    if (channel) channel.send({ type: 'broadcast', event, payload }).catch(() => {});
  }

  // The live connection to the other player. If it drops (bad wifi, the phone slept), it's opened again.
  let reopenT = null;
  function openChannel() {
    const ch = sb.channel(`match-${matchId}`, { config: { broadcast: { self: false } } });
    channel = ch;
    const heard = () => { lastHeard = performance.now(); opponentConnected = true; };
    if (team) {
      // Everyone hears everyone on this channel: only the right person counts as "connected"
      const party = (p) => p && typeof p.u === 'string' && (team.a.includes(p.u) || team.b.includes(p.u));
      const seen = (p) => {
        if (!party(p)) return null;
        const r = tget(p.u); r.t = performance.now();
        if (p.u === (isHost ? team.b[0] : team.a[0])) heard();
        return r;
      };
      if (isHost) {
        channel.on('broadcast', { event: 'k' }, ({ payload }) => { const r = seen(payload); if (r) r.keys = payload.k || {}; });
        channel.on('broadcast', { event: 'i' }, ({ payload }) => {
          const r = seen(payload);
          if (r && Array.isArray(payload.i) && r.intents.length < 60) r.intents.push(...payload.i.slice(0, 20));
        });
      } else {
        channel.on('broadcast', { event: 's' }, ({ payload }) => { heard(); snap = payload; });
        channel.on('broadcast', { event: 'result' }, ({ payload }) => { heard(); showResult(payload); });
      }
      channel.on('broadcast', { event: 'ping' }, ({ payload }) => { seen(payload); });
      channel.on('broadcast', { event: 'quit' }, ({ payload }) => {
        if (!party(payload)) return;
        if (payload.u === team.a[0] || payload.u === team.b[0]) {
          // a leader quit: the game is over (their team lost)
          const mine = (mySide === 'A' ? team.a[0] : team.b[0]) === payload.u;
          opponentQuit(mine ? 'YOUR PARTY LEADER QUIT' : 'THE OTHER TEAM QUIT');
        } else if (isHost) tget(payload.u).t = -1e9;   // a teammate left: the computer runs his player
      });
    } else if (isHost) {
      channel.on('broadcast', { event: 'k' }, ({ payload }) => { heard(); guestIn.keys = payload || {}; });
      channel.on('broadcast', { event: 'i' }, ({ payload }) => { heard(); if (Array.isArray(payload)) guestIn.intents.push(...payload.slice(0, 20)); });
      channel.on('broadcast', { event: 'ping' }, heard);
    } else {
      channel.on('broadcast', { event: 's' }, ({ payload }) => { heard(); snap = payload; });
      channel.on('broadcast', { event: 'result' }, ({ payload }) => { heard(); showResult(payload); });
    }
    if (!team) channel.on('broadcast', { event: 'quit' }, () => { heard(); opponentQuit(); });
    channel.on('broadcast', { event: 'draw' }, () => { heard(); drawOffered(); });
    channel.on('broadcast', { event: 'drawn' }, ({ payload }) => { heard(); if (payload) showResult(payload); });
    channel.on('broadcast', { event: 'drawno' }, () => { heard(); drawAnswer('DRAW DECLINED'); });
    // Someone is watching (spectate.js says so every 2 seconds)
    channel.on('broadcast', { event: 'spec' }, onSpec);
    ch.subscribe((status) => {
      if (ch !== channel || !alive || ended) return;
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        if (reopenT) return;
        reopenT = setTimeout(() => {
          reopenT = null;
          if (ch !== channel || !alive || ended) return;
          channel = null;
          try { sb.removeChannel(ch); } catch (_) { /* already gone */ }
          openChannel();
        }, 1500);
      }
    });
  }

  if (online) {
    openChannel();
    if (!isHost) {
      // Keys go out when they change, at most one message every 40 ms (the last change always gets sent).
      // Fewer messages = less lag: every message counts toward the server's per-second limit for ALL games.
      let kLast = 0, kTimer = null;
      const sendKeys = () => { kTimer = null; kLast = performance.now(); send('k', wrapK(input.keys)); };
      input.onKeys = () => {
        if (kTimer) return;
        const wait = 40 - (performance.now() - kLast);
        if (wait <= 0) sendKeys(); else kTimer = setTimeout(sendKeys, wait);
      };
      timers.push(setInterval(() => { if (performance.now() - kLast > 900) sendKeys(); }, 1000));   // also says "still here"
    }
    // (the host needs no ping: its game updates already say it's connected)
    const beat = beatNow;
    beat();
    timers.push(setInterval(beat, HEARTBEAT_MS));
    timers.push(setInterval(checkConnection, 1000));
  } else if (watchName) {
    channel = sb.channel(watchName, { config: { broadcast: { self: false } } });
    channel.on('broadcast', { event: 'spec' }, onSpec);
    channel.subscribe();
    timers.push(setInterval(updateWatch, 1000));
  }
  // Tell the menu the score whenever it changes (shown to the admin in the live games list)
  let lastScore = '';
  function reportScore() {
    if (!opts.onScore || !game) return;
    const k = game.score.A + '-' + game.score.B;
    if (k !== lastScore) { lastScore = k; opts.onScore(game.score.A, game.score.B); }
  }

  function beatNow() {
    if (team) {
      if (!leaderMe) return;   // only the two leaders keep the game alive in the database
      const a = { mid: matchId };
      if (isHost && game) { a.sa = game.score.A; a.sb = game.score.B; }
      sb.rpc('team_heartbeat', a).then(() => {}, () => {});
      return;
    }
    const args = { mid: matchId };
    if (isHost && game) { args.s1 = game.score.A; args.s2 = game.score.B; }
    sb.rpc('match_heartbeat', args).then(() => {}, () => {});
  }

  let forfeitTry = 0;
  let statusCheck = 0;
  function checkConnection() {
    updateWatch();
    if (ended) return;
    if (team && isHost && botsB) return;   // vs bots: the host has nobody to wait for
    const silent = (performance.now() - lastHeard) / 1000;
    // Party teammates can't claim a win: they wait for the database to settle a dead game
    const canClaim = !team || leaderMe;
    if (!opponentConnected) {
      netEl.textContent = `WAITING FOR ${hostLabel} TO CONNECT...`;
      netEl.classList.remove('hidden');
    } else if (silent > 4) {
      netEl.textContent = canClaim ? `${hostLabel} CONNECTION LOST... ${silent > FORFEIT_S ? 'CLAIMING WIN' : Math.ceil(FORFEIT_S - silent) + 's'}`
        : `${hostLabel} CONNECTION LOST... WAITING`;
      netEl.classList.remove('hidden');
    } else netEl.classList.add('hidden');

    // If they closed the tab, the game is already settled: show the result right away
    if ((opponentConnected || team) && silent > 3 && performance.now() - statusCheck > 3000) {
      statusCheck = performance.now();
      sb.from(team ? 'team_matches' : 'matches').select('status').eq('id', matchId).single().then(({ data }) => {
        if (data && data.status === 'finished') opponentQuit();
      }, () => {});
    }
    if (canClaim && silent > FORFEIT_S && performance.now() - forfeitTry > 5000) {
      forfeitTry = performance.now();
      sb.rpc(team ? 'claim_team_forfeit' : 'claim_forfeit', { mid: matchId }).then(({ data, error }) => {
        if (!error && data) showResult(data, 'OPPONENT LEFT THE GAME');
      });
    }
  }

  async function opponentQuit(note) {
    if (ended) return;
    if (team) {
      // The quitter tells us first, then the database settles it: wait for "finished"
      if (opponentQuit.busy) return;
      opponentQuit.busy = true;
      setTimeout(() => { opponentQuit.busy = false; }, 10000);
      for (let i = 0; i < 6 && alive && !ended; i++) {
        await new Promise((r) => setTimeout(r, i ? 1500 : 600));
        const res = await fetchResult();
        if (ended) return;
        if (res && res.status === 'finished') return showResult(res, note || '');
      }
      return;
    }
    const res = await fetchResult();
    showResult(res, res && res.drawn ? '' : 'OPPONENT QUIT');
  }

  async function fetchResult() {
    if (team) {
      const { data } = await sb.from('team_matches').select('*').eq('id', matchId).single();
      if (!data) return null;
      const { data: profs } = await sb.from('profiles').select('id, rank').in('id', [...data.a_ids, ...data.b_ids]);
      const ranks = {};
      (profs || []).forEach((p) => { ranks[p.id] = p.rank; });
      return { ...data, ranks };
    }
    const { data } = await sb.from('matches').select('*').eq('id', matchId).single();
    if (!data) return null;
    const ids = [data.p1, data.p2];
    const { data: profs } = await sb.from('profiles').select('id, rank').in('id', ids);
    const rankOf = (id) => (profs || []).find((p) => p.id === id)?.rank;
    return { winner: data.winner, amount: data.rank_moved || 0, lost: data.rank_lost ?? data.rank_moved ?? 0, p1: data.p1, p2: data.p2, p1_score: data.p1_score, p2_score: data.p2_score, p1_rank: rankOf(data.p1), p2_rank: rankOf(data.p2), gold: 10 * (data.boost || 1), boost: data.boost || 1, drawn: !!data.drawn, capped: !data.rewarded && !data.drawn };
  }

  // ------------------------------------------------------------ draw (online only)
  // Offer a draw once per half. If the other player accepts, the game ends: no rank, gold, win or loss.
  const drawBtn = root.querySelector('.draw-btn');
  const drawEl = root.querySelector('.draw-offer');
  let drawUsedHalf = 0, drawWaitT = null, drawInT = null;
  const half = () => (snap && snap.h) || 1;
  function drawAnswer(text) {
    clearTimeout(drawWaitT);
    if (!drawBtn || ended) return;
    drawBtn.textContent = text; drawBtn.disabled = true;
    drawWaitT = setTimeout(() => { if (!ended) { drawBtn.textContent = 'DRAW'; drawBtn.disabled = drawUsedHalf === half(); } }, 2500);
  }
  async function acceptDraw() {
    drawEl.classList.add('hidden'); clearTimeout(drawInT);
    const { data, error } = await sb.rpc('offer_draw', { mid: matchId });
    if (error || !data) return drawAnswer('DRAW EXPIRED');
    send('drawn', data);
    showResult(data);
  }
  function drawOffered() {
    if (ended) return;
    drawEl.innerHTML = `<b>${esc(opp.name || 'OPPONENT')} OFFERS A DRAW</b><span>NOBODY LOSES RANK · NO WIN OR LOSS</span>
      <div class="row"><button class="btn small yes">ACCEPT</button><button class="btn small alt no">NO</button></div>`;
    drawEl.classList.remove('hidden');
    drawEl.querySelector('.yes').onclick = acceptDraw;
    drawEl.querySelector('.no').onclick = () => { drawEl.classList.add('hidden'); clearTimeout(drawInT); send('drawno', 1); };
    clearTimeout(drawInT);
    drawInT = setTimeout(() => drawEl.classList.add('hidden'), 25000);
  }
  if (drawBtn) {
    timers.push(setInterval(() => { if (!ended && drawBtn.textContent === 'DRAW') drawBtn.disabled = drawUsedHalf === half(); }, 1000));
    drawBtn.addEventListener('click', async () => {
      if (ended || drawUsedHalf === half()) return;
      drawUsedHalf = half();
      drawBtn.disabled = true; drawBtn.textContent = 'DRAW OFFERED...';
      const { data, error } = await sb.rpc('offer_draw', { mid: matchId });
      if (error) return drawAnswer(/offer_draw|function/i.test(error.message) ? 'DRAWS NOT SET UP' : 'COULD NOT OFFER');
      if (data) { send('drawn', data); return showResult(data); }   // they had offered too
      send('draw', 1);
      clearTimeout(drawWaitT);
      drawWaitT = setTimeout(() => drawAnswer('NO ANSWER'), 25000);
    });
  }

  // ------------------------------------------------------------ quit
  let quitArmed = false;
  quitBtn.addEventListener('click', async () => {
    if (ended) return exit();
    if (!quitArmed) {
      quitArmed = true;
      const again = touch ? 'TAP AGAIN' : 'CLICK AGAIN';
      quitBtn.textContent = online || aiRanked || (aiGid && opts.dynasty) ? `${again}: QUIT = LOSS` : `${again} TO QUIT`;
      setTimeout(() => { quitArmed = false; if (!ended) quitBtn.textContent = 'QUIT'; }, 3000);
      return;
    }
    if (!online) {
      if (aiGid) { ended = true; await sb.rpc('concede_ai_game', { gid: aiGid }).then(() => {}, () => {}); }
      return exit();
    }
    ended = true;
    send('quit', team ? { u: me.id } : 1);
    await sb.rpc(team ? 'concede_team_match' : 'concede_match', { mid: matchId }).then(() => {}, () => {});
    exit();
  });

  // ------------------------------------------------------------ leaving without QUIT
  // Closing the tab, refreshing, or going back counts as quitting: you lose, whatever the score.
  let token = null;
  const refreshToken = () => sb && sb.auth.getSession().then(({ data }) => { token = data?.session?.access_token || token; }, () => {});
  function abandon() {
    if ((!online && !aiGid) || ended) return;
    ended = true;
    if (online) send('quit', team ? { u: me.id } : 1);
    const fn = team ? 'concede_team_match' : online ? 'concede_match' : 'concede_ai_game';
    const args = online ? { mid: matchId } : { gid: aiGid };
    // keepalive lets the request finish even while the page is closing
    if (token && supabaseUrl && supabaseKey) {
      try {
        fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
          method: 'POST', keepalive: true,
          headers: { apikey: supabaseKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(args),
        }).catch(() => {});
        return;
      } catch (_) { /* fall back below */ }
    }
    sb.rpc(fn, args).then(() => {}, () => {});
  }
  if (online || aiGid) {
    refreshToken();
    timers.push(setInterval(refreshToken, 60000));
    window.addEventListener('pagehide', abandon);
  }

  // ------------------------------------------------------------ overlay
  let overlayKey = '';
  let wheelStart = 0;
  function setOverlay(key, html, bind) {
    if (key === overlayKey) return;
    overlayKey = key;
    if (!html) { overlay.classList.add('hidden'); overlay.innerHTML = ''; return; }
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
    if (bind) bind(overlay);
  }
  const intentBtn = (el, sel, intent) => el.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => {
    input.push({ ...intent, v: b.dataset.v });
    el.querySelectorAll('button').forEach((x) => { x.disabled = true; });
  }));

  function updateOverlay(s) {
    if (ended) return;
    if (!s) return setOverlay('none', '');
    const name = (side) => esc(s.t[side].name);
    // Party teammates: the leader makes every team choice
    const mine = (side) => side === mySide && leaderMe;
    if (!leaderMe && (s.ph === 'wx_vote' || s.ph === 'fum_vote')) {
      return setOverlay('lead-' + s.ph, '<div class="panel"><h2>' + (s.ph === 'wx_vote' ? 'WEATHER VOTE' : 'FUMBLES') + '</h2><p>YOUR PARTY LEADER IS VOTING...</p></div>');
    }
    switch (s.ph) {
      case 'weather': {
        if (s.ch) {
          // Weather Chaos: ~50 weathers are too many slices for a wheel, so the names roll like a slot machine
          if (overlayKey !== 'chaoswheel') wheelStart = performance.now() / 1000 - (s.pt || 0);
          setOverlay('chaoswheel', `<div class="panel wheel-panel chaos-wheel"><h2>WEATHER CHAOS</h2>
            <div class="chaos-reel"><span class="cw-prev"></span><b class="cw-name"></b><span class="cw-next"></span></div>
            <p class="wheel-result hi">SPINNING...</p><p class="dim small wheel-info">&nbsp;</p></div>`);
          const n = CHAOS_ORDER.length, target = Math.max(0, CHAOS_ORDER.indexOf(s.wx));
          const u = Math.min(1, (performance.now() / 1000 - wheelStart) / (WHEEL_TIME - 1.1));
          const pos = Math.floor((n * 3 + target) * (1 - Math.pow(1 - u, 3)));
          const at = (d) => CHAOS_ORDER[(((pos - (n * 3 + target) + target + d) % n) + n) % n];
          const nm = overlay.querySelector('.cw-name');
          if (nm && nm.dataset.k !== at(0)) {
            nm.dataset.k = at(0);
            nm.textContent = WEATHER[at(0)].name;
            nm.style.color = chaosColor(at(0));
            overlay.querySelector('.cw-prev').textContent = WEATHER[at(-1)].name;
            overlay.querySelector('.cw-next').textContent = WEATHER[at(1)].name;
          }
          if (u >= 1 && !overlay.querySelector('.wheel-result.done')) {
            const r = overlay.querySelector('.wheel-result');
            r.textContent = `${WEATHER[s.wx].name}!`;
            r.classList.add('done');
            overlay.querySelector('.chaos-reel').classList.add('stopped');
            overlay.querySelector('.wheel-info').textContent = infoOf(s.wx);
          }
          return;
        }
        if (overlayKey !== 'wheel') wheelStart = performance.now() / 1000 - (s.pt || 0);
        setOverlay('wheel', `<div class="panel wheel-panel"><h2>WEATHER WHEEL</h2>
          <div class="wheel-box"><div class="wheel-pointer"></div>
            <div class="wheel" style="background:conic-gradient(${WEATHER_ORDER.map((k, i) => `${WHEEL_COLORS[k]} ${i * 72}deg ${(i + 1) * 72}deg`).join(',')})">
              ${WEATHER_ORDER.map((k, i) => `<span class="wheel-label ${k}" style="transform:rotate(${i * 72 + 36}deg) translateY(-62px)">${WEATHER[k].name}</span>`).join('')}
            </div><div class="wheel-hub"></div></div>
          <p class="wheel-result hi">SPINNING...</p><p class="dim small wheel-info">&nbsp;</p></div>`);
        // Spin and slow down so the picked weather stops under the pointer
        const el = overlay.querySelector('.wheel');
        const spin = WHEEL_TIME - 1.1;
        const u = Math.min(1, (performance.now() / 1000 - wheelStart) / spin);
        const ease = 1 - Math.pow(1 - u, 3);
        const i = Math.max(0, WEATHER_ORDER.indexOf(s.wx));
        const final = 360 * 5 + (360 - (i * 72 + 36));
        if (el) el.style.transform = `rotate(${final * ease}deg)`;
        if (u >= 1 && !overlay.querySelector('.wheel-result.done')) {
          const r = overlay.querySelector('.wheel-result');
          r.textContent = `${WEATHER[s.wx].name}!`;
          r.classList.add('done');
          overlay.querySelector('.wheel-info').textContent = infoOf(s.wx);
        }
        return;
      }
      case 'wx_vote': {
        // Both players must agree to switch the weather to clear
        const them = mySide === 'A' ? 'B' : 'A';
        setOverlay('wxvote', `<div class="panel wx-vote"><h2>${WEATHER[s.wx].name}</h2>
          <p class="small">${esc(infoOf(s.wx))}</p>
          <p class="hi">CHANGE IT TO ${WEATHER.clear.name}?</p>
          <p class="dim small">BOTH PLAYERS HAVE TO SAY YES. ONE NO (OR NO VOTE) KEEPS THE WEATHER.</p>
          <div class="row"><button class="btn" data-v="yes">YES, MAKE IT ${WEATHER.clear.name}</button><button class="btn alt" data-v="no">NO, KEEP ${WEATHER[s.wx].name}</button></div>
          <p class="small wx-status">&nbsp;</p></div>`,
        (el) => intentBtn(el, 'button', { type: 'wxvote' }));
        const st = overlay.querySelector('.wx-status');
        if (st && s.wv) {
          const left = Math.max(0, Math.ceil(WX_VOTE_TIME - (s.pt || 0)));
          st.textContent = `YOU: ${s.wv[mySide] ? 'VOTED' : 'NOT YET'} · ${s.t[them].name.toUpperCase()}: ${s.wv[them] ? 'VOTED' : 'NOT YET'} · ${left}s`;
        }
        return;
      }
      case 'fum_vote': {
        // Both players pick how often fumbles happen this game
        const them = mySide === 'A' ? 'B' : 'A';
        setOverlay('fumvote', `<div class="panel fum-vote"><h2>FUMBLES</h2>
          <p class="small">HOW OFTEN SHOULD THE BALL GET KNOCKED LOOSE ON A TACKLE THIS GAME?</p>
          <div class="row fum-picks"><button class="btn" data-v="2">2%<span class="tiny">NORMAL</span></button><button class="btn" data-v="1">1%<span class="tiny">HALF</span></button><button class="btn alt" data-v="0">NONE<span class="tiny">0%</span></button></div>
          <p class="dim small">SAME PICK = THAT ONE. DIFFERENT PICKS = A COIN FLIP BETWEEN THEM. NO VOTE = 2%.</p>
          <p class="small fum-status">&nbsp;</p></div>`,
        (el) => intentBtn(el, 'button', { type: 'fumvote' }));
        const st = overlay.querySelector('.fum-status');
        if (st && s.fv) {
          const left = Math.max(0, Math.ceil(FUM_VOTE_TIME - (s.pt || 0)));
          st.textContent = `YOU: ${s.fv[mySide] ? 'VOTED' : 'NOT YET'} · ${s.t[them].name.toUpperCase()}: ${s.fv[them] ? 'VOTED' : 'NOT YET'} · ${left}s`;
        }
        return;
      }
      case 'celebrate': {
        // Touchdown! The scorer picks an emote from their wheel within 5 seconds; everyone watches
        const c = s.cel;
        if (!c || c.em) return setOverlay(null, '');
        if (!mine(c.s)) {
          return setOverlay('cel-wait', `<div class="cel-tag">${esc(s.t[c.s].name.toUpperCase())} IS CELEBRATING...</div>`);
        }
        const list = (s.t[mySide].em && s.t[mySide].em.length ? s.t[mySide].em : ['spike', 'flex']).slice(0, 4);
        setOverlay('cel-wheel-' + list.join(), `<div class="emote-wheel n${list.length}"><div class="ew-center"><b class="ew-left">5</b><span>PICK A<br>CELEBRATION</span></div>
          ${list.map((k, i) => `<button type="button" class="ew-btn p${i}" data-v="${k}">${EMOTES[k] ? EMOTES[k].name : k}</button>`).join('')}</div>`,
        (el) => intentBtn(el, 'button', { type: 'emote' }));
        const left = overlay.querySelector('.ew-left');
        if (left) left.textContent = String(Math.max(0, Math.ceil(CELEB_PICK_TIME - (s.pt || 0))));
        return;
      }
      case 'ot_intro':
        return setOverlay('ot-intro', `<div class="panel ot-panel"><h2>${s.sd ? 'OT SHOWDOWN' : 'OVERTIME!'}</h2>
          ${s.sd ? '' : `<p>TIED ${s.s.A} - ${s.s.B} AFTER REGULATION</p>`}
          <p class="hi">BOTH TEAMS GET THE BALL AT LEAST ONCE</p>
          <p class="small">AFTER THAT, THE NEXT SCORE WINS. A SAFETY ENDS IT RIGHT AWAY.</p>
          <p class="dim small">2-MINUTE PERIODS · 2 TIMEOUTS EACH · NO TIES: IT KEEPS GOING UNTIL SOMEONE WINS</p>
          <p class="dim small">NEW COIN TOSS COMING UP...</p></div>`);
      case 'toss_call':
        if (mine(s.toss.caller)) {
          return setOverlay('call-me', `<div class="panel"><h2>${s.h >= 3 ? 'OVERTIME ' : ''}COIN TOSS</h2><p>CALL IT!</p>
            <div class="row"><button class="btn" data-v="heads">HEADS</button><button class="btn" data-v="tails">TAILS</button></div></div>`,
          (el) => intentBtn(el, 'button', { type: 'call' }));
        }
        return setOverlay('call-wait', `<div class="panel"><h2>${s.h >= 3 ? 'OVERTIME ' : ''}COIN TOSS</h2><p>${name(s.toss.caller)} IS CALLING HEADS OR TAILS...</p></div>`);
      case 'toss_result': {
        const flipping = s.pt < 1.4;
        const key = flipping ? 'flip' : 'flipped';
        const face = flipping ? '' : s.toss.result.toUpperCase();
        setOverlay(key, `<div class="panel"><h2>${s.h >= 3 ? 'OVERTIME ' : ''}COIN TOSS</h2>
          <canvas class="quarter ${flipping ? 'spin' : ''}" width="96" height="96" aria-label="${flipping ? 'Coin flipping' : face}"></canvas>
          <p>${name(s.toss.caller)} CALLED ${s.toss.call.toUpperCase()}</p>
          ${flipping ? '<p>&nbsp;</p>' : `<p class="hi">IT'S ${face}! ${s.toss.winner === mySide ? 'YOU WIN' : name(s.toss.winner) + ' WINS'} THE TOSS</p>`}</div>`);
        {
          // The quarter: flips between heads and tails while it spins, then lands on the result
          const q = overlay.querySelector('.quarter');
          const show = flipping ? (Math.floor((s.pt || 0) / 0.125) % 2 ? 'tails' : 'heads') : s.toss.result;
          if (q && q.dataset.face !== show) { q.dataset.face = show; drawQuarter(q, show); }
        }
        return;
      }
      case 'toss_choose':
        if (mine(s.toss.winner)) {
          return setOverlay('choose-me', `<div class="panel"><h2>YOU WON THE TOSS</h2><p>CHOOSE YOUR SIDE</p>
            <div class="row"><button class="btn" data-v="offense">OFFENSE</button><button class="btn" data-v="defense">DEFENSE</button></div></div>`,
          (el) => intentBtn(el, 'button', { type: 'choose' }));
        }
        return setOverlay('choose-wait', `<div class="panel"><h2>${name(s.toss.winner)} WON THE TOSS</h2><p>WAITING FOR THEIR CHOICE...</p></div>`);
      case 'fourth':
        if (mine(s.o)) {
          return setOverlay('4th-me', `<div class="panel"><h2>4TH DOWN</h2><p>WHAT'S THE CALL?</p>
            <div class="row"><button class="btn" data-v="go">GO FOR IT</button><button class="btn" data-v="punt">PUNT</button>
            <button class="btn" data-v="fg" ${s.fg ? '' : 'disabled'}>FIELD GOAL</button></div>
            ${s.fg ? '' : '<p class="dim">TOO FAR FOR A FIELD GOAL</p>'}</div>`,
          (el) => intentBtn(el, 'button:not([disabled])', { type: 'fourth' }));
        }
        return setOverlay('4th-wait', `<div class="panel"><h2>4TH DOWN</h2><p>${name(s.o)} IS DECIDING...</p></div>`);
      case 'convert':
        if (mine(s.ct)) {
          return setOverlay('conv-me', `<div class="panel"><h2>TOUCHDOWN!</h2><p>EXTRA POINT OR GO FOR 2?</p>
            <div class="row"><button class="btn" data-v="kick">KICK (+1)</button><button class="btn alt" data-v="two">GO FOR 2</button></div>
            <p class="dim">GO FOR 2 = ONE PLAY FROM THE 3-YARD LINE. SCORE AND IT'S +2.</p></div>`,
          (el) => intentBtn(el, 'button', { type: 'convert' }));
        }
        return setOverlay('conv-wait', `<div class="panel"><h2>TOUCHDOWN ${name(s.ct)}</h2><p>KICK OR GO FOR 2? THEY'RE DECIDING...</p></div>`);
      case 'kickoff':
        if (mine(s.ct)) {
          return setOverlay('ko-me', `<div class="panel"><h2>KICKOFF</h2><p>KICK IT DEEP OR TRY AN ONSIDE KICK?</p>
            <div class="row"><button class="btn" data-v="kick">KICK OFF</button><button class="btn alt" data-v="onside">ONSIDE KICK</button></div>
            <p class="dim">ONSIDE KICKS ALMOST NEVER WORK (ABOUT 1 IN 20). A POWER BAR SETS HOW FAR IT GOES: IT MUST GO 10 YARDS. IF YOU DON'T GET IT BACK, THEY GET THE BALL WHERE IT STOPS.</p></div>`,
          (el) => intentBtn(el, 'button', { type: 'kickoff' }));
        }
        return setOverlay('ko-wait', `<div class="panel"><h2>KICKOFF</h2><p>${name(s.ct)} IS CHOOSING: KICK OFF OR ONSIDE KICK...</p></div>`);
      case 'final':
        return; // handled by endGame
      default:
        return setOverlay('none', '');
    }
  }

  // ------------------------------------------------------------ results
  let finalizing = false;
  async function endGame(s) {
    if (finalizing || ended) return;
    finalizing = true;
    saveReplay(true);
    // Badges: what you did this game (the scores are from your side)
    if (opts.onStats) {
      const them = mySide === 'A' ? 'B' : 'A';
      try { opts.onStats({ stats: (s.gs && s.gs[mySide]) || null, mine: s.s[mySide], theirs: s.s[them], mode: gameMode }); } catch (_) { /* never block the result */ }
    }
    if (!online) {
      const mine = s.s.A, theirs = s.s.B;
      if (aiGid) {
        setOverlay('final-wait', `<div class="panel"><h2>FINAL</h2><p>${mine} - ${theirs}</p><p class="dim">SAVING REWARDS...</p></div>`);
        const { data, error } = await sb.rpc('finish_ai_game', { gid: aiGid, mine, theirs });
        showResult({ local: true, mine, theirs, ai: error ? { error: error.message } : data });
        return;
      }
      showResult({ local: true, mine, theirs });
      return;
    }
    setOverlay('final-wait', `<div class="panel"><h2>FINAL</h2><p>${s.s.A} - ${s.s.B}</p><p class="dim">UPDATING RANKS...</p></div>`);
    if (team) {
      if (isHost) {
        const { data, error } = await sb.rpc('finish_team_match', { mid: matchId, sa: s.s.A, sb: s.s.B });
        const res = error ? await fetchResult() : data;
        showResult(res);
        [0, 600, 1500, 3000].forEach((ms) => setTimeout(() => send('result', res), ms));
      } else {
        // the host sends the result; if it never comes, read it from the database
        for (let i = 0; i < 8 && alive && !ended; i++) {
          await new Promise((r) => setTimeout(r, i ? 3000 : 7000));
          if (ended) return;
          const res = await fetchResult();
          if (res && res.status === 'finished') return showResult(res);
        }
      }
      return;
    }
    if (isHost) {
      const { data, error } = await sb.rpc('finish_match', { mid: matchId, s1: s.s.A, s2: s.s.B });
      const res = error ? await fetchResult() : data;
      showResult(res);
      [0, 600, 1500, 3000].forEach((ms) => setTimeout(() => send('result', res), ms));
    } else {
      setTimeout(async () => { if (!ended) showResult(await fetchResult()); }, 7000);
    }
  }

  let finalSent = false;
  function showResult(res, note = '') {
    if (ended && !finalizing) return;
    ended = true;
    let title, lines = [];
    if (res && res.local) {
      title = res.mine > res.theirs ? 'YOU WIN!' : res.mine < res.theirs ? 'YOU LOSE' : 'TIE GAME';
      lines.push(`${res.mine} - ${res.theirs}`);
      const a = res.ai;
      if (opts.onFinal && !finalSent) { finalSent = true; try { opts.onFinal(res.mine, res.theirs, a || null); } catch (_) { /* never block the result */ } }
      if (!a) lines.push(opts.dynasty ? 'DYNASTY · OFFLINE, NO GOLD OR RANK' : level === 'easy' ? 'EASY AI · PRACTICE, NO REWARDS' : 'OFFLINE · REWARDS NEED ONLINE MODE');
      else if (a.error) lines.push('COULD NOT SAVE REWARDS: ' + String(a.error).toUpperCase());
      else if (a.result === 'short') lines.push('NO REWARDS: THE GAME WAS TOO SHORT');
      else if (a.level === 'insane') {
        if (a.result === 'win') lines.push(a.item ? 'YOU BEAT INSANE! THE HACKER SKIN IS YOURS' : `YOU ALREADY HAVE THE HACKER SKIN · +${a.gold} GOLD`);
        else lines.push('INSANE AI · NOTHING LOST. WIN TO GET THE HACKER SKIN');
      } else if (a.level === 'dynasty') {
        const stage = a.stage === 'final' ? 'CHAMPIONSHIP' : a.stage === 'semi' ? 'PLAYOFF' : 'SEASON';
        if (a.result === 'win') lines.push(`${stage} WIN · +${a.gold} GOLD · +${formatRank(a.rank_change)} RANK`);
        else lines.push(a.stage === 'reg' ? 'NO REWARDS FOR A LOSS (AND NOTHING LOST)' : 'KNOCKED OUT OF THE PLAYOFFS');
        if (a.rank != null) { lines.push(`YOUR RANK: ${formatRank(a.rank)}`); me.rank = a.rank; }
      } else if (a.level === 'medium') {
        if (a.result === 'win') { lines.push(`+${a.gold} GOLD`); if (a.tier) lines.push(`CHRISTMAS PASS · TIER ${a.tier}`); }
        else lines.push('MEDIUM AI · WIN TO EARN 5 GOLD + A PASS WIN');
      } else {
        if (a.result === 'win') { lines.push(`+${formatRank(a.rank_change)} RANK`, `+${a.gold} GOLD`); if (a.tier) lines.push(`CHRISTMAS PASS · TIER ${a.tier}`); }
        else if (a.result === 'loss') lines.push(a.rank_change ? `-${formatRank(a.rank_change)} RANK` : 'RANK STAYS AT 1 (IT CAN\'T GO LOWER)');
        else lines.push('NO RANK CHANGE');
        if (a.rank != null) { lines.push(`YOUR RANK: ${formatRank(a.rank)}`); me.rank = a.rank; }
      }
      if (a && a.boost === 2 && (a.result === 'win' || (a.level === 'hard' && a.result === 'loss'))) lines.push('2X RANK WEEKEND!');
      if (opts.onReward && a && !a.error) opts.onReward(a);
    } else if (res && res.a_ids) {
      // Party game
      const r = (res.results || {})[me.id];
      const mine = mySide === 'A' ? res.a_score : res.b_score, theirs = mySide === 'A' ? res.b_score : res.a_score;
      title = r ? ({ win: 'YOU WIN!', loss: 'YOU LOSE', quit: 'YOU QUIT', tie: 'TIE GAME' }[r.r] || 'GAME OVER')
        : res.win_side ? (res.win_side === mySide ? 'YOU WIN!' : 'YOU LOSE') : 'TIE GAME';
      if (note) lines.push(note);
      lines.push(`${mine} - ${theirs}`);
      const d = r ? Number(r.d || 0) : 0;
      if (r && r.r === 'win' && res.rewarded === false) lines.push('NO REWARDS: 3 PARTY VS WINS AGAINST THIS LEADER TODAY ALREADY');
      else if (d > 0) lines.push(`+${formatRank(d)} RANK`);
      else if (d < 0) lines.push(`-${formatRank(-d)} RANK`);
      else if (r && (r.r === 'loss' || r.r === 'quit')) lines.push('RANK STAYS AT 1 (IT CAN\'T GO LOWER)');
      else lines.push('NO RANK CHANGE');
      if (r && r.g) lines.push(`+${r.g} GOLD`);
      if (res.boost === 2 && d) lines.push('2X RANK WEEKEND!');
      const myRank = res.ranks ? res.ranks[me.id] : null;
      if (myRank != null) { lines.push(`YOUR RANK: ${formatRank(myRank)}`); me.rank = myRank; }
    } else if (res) {
      const myId = me.id;
      const myScore = myId === res.p1 ? res.p1_score : res.p2_score;
      const oppScore = myId === res.p1 ? res.p2_score : res.p1_score;
      const myRank = myId === res.p1 ? res.p1_rank : res.p2_rank;
      title = res.drawn ? 'DRAW' : !res.winner ? 'TIE GAME' : res.winner === myId ? 'YOU WIN!' : 'YOU LOSE';
      if (res.drawn) lines.push('BOTH PLAYERS AGREED TO A DRAW');
      if (note) lines.push(note);
      lines.push(`${myScore} - ${oppScore}`);
      const amt = Number(res.amount || 0);
      const lost = Number(res.lost ?? amt);
      if (res.capped) lines.push('NO REWARDS: 3 CHALLENGE WINS VS THIS PLAYER TODAY ALREADY');
      else if (res.winner === myId && amt > 0) lines.push(`+${formatRank(amt)} RANK`);
      else if (res.winner && res.winner !== myId && lost > 0) lines.push(`-${formatRank(lost)} RANK`);
      else if (res.winner && res.winner !== myId) lines.push('RANK STAYS AT 1 (IT CAN\'T GO LOWER)');
      else lines.push('NO RANK CHANGE');
      if (res.winner === myId && !res.capped) lines.push(`+${res.gold ?? 10} GOLD`);
      if (res.boost === 2 && res.winner && !res.capped) lines.push('2X RANK WEEKEND!');
      if (myRank != null) lines.push(`YOUR RANK: ${formatRank(myRank)}`);
      me.rank = myRank ?? me.rank;
    } else {
      title = 'GAME OVER';
      lines.push(note || 'COULD NOT LOAD THE RESULT');
    }
    overlayKey = 'result';
    overlay.innerHTML = `<div class="panel"><h2>${title}</h2>${lines.map((l, i) => `<p class="${i === lines.length - 1 && !res?.local ? 'hi' : ''}">${esc(l)}</p>`).join('')}
      <div class="row"><button class="btn to-menu">${opts.dynasty ? "BACK TO DYNASTY" : team ? "BACK TO THE LOBBY" : "MAIN MENU"}</button></div></div>`;
    overlay.classList.remove('hidden');
    netEl.classList.add('hidden');
    overlay.querySelector('.to-menu').addEventListener('click', exit);
    quitBtn.textContent = 'MENU';
  }

  // ------------------------------------------------------------ loop
  let last = performance.now();
  let acc = 0;
  let lastSend = 0;
  const STEP = 1 / 60;
  // The game loop. It never stops because of an error (an error used to freeze the game for good),
  // and while the tab is hidden a background ticker keeps the game running (see below).
  let errors = 0;
  function frame(now) {
    if (!alive) return;
    requestAnimationFrame(frame);
    if (document.hidden) return;                 // the background ticker is in charge
    try { tick(now, true); } catch (e) { if (errors++ < 5) console.error(e); }
  }
  function tick(now, draw) {
    const dt = Math.min(draw ? 0.1 : 0.5, Math.max(0, (now - last) / 1000));
    last = now;

    if (isHost) {
      const paused = (online && !botsB && (!opponentConnected || (now - lastHeard) > 4000)) || (!!opts.tutorial && opts.tutorial.paused());
      if (!paused && !ended) {
        acc += dt;
        let first = true;
        while (acc >= STEP) {
          const myIntents = first ? input.drain() : [];
          if (first && opts.tutorial) opts.tutorial.see(myIntents, input.keys, snap);
          let inp;
          if (team) {
            // Party game: each teammate's keys go to their own player (null = gone 6s+, the computer runs him)
            const hIn = (ids, k) => {
              const u = ids[k + 1], r = u ? tin.get(u) : null;
              if (!r || now - r.t > 6000) return null;
              return { keys: r.keys, intents: first ? r.intents.splice(0) : [] };
            };
            const bl = team.b[0] ? tget(team.b[0]) : null;
            inp = {
              A: { keys: input.keys, intents: myIntents, h: [hIn(team.a, 0), hIn(team.a, 1)] },
              B: bl ? { keys: bl.keys, intents: first ? bl.intents.splice(0) : [], h: [hIn(team.b, 0), hIn(team.b, 1)] } : { keys: {}, intents: [] },
            };
          } else {
            const theirIntents = first ? guestIn.intents.splice(0) : [];
            inp = { A: { keys: input.keys, intents: myIntents }, B: { keys: online ? guestIn.keys : {}, intents: theirIntents } };
          }
          try { game.step(STEP, inp); } catch (e) { if (errors++ < 5) console.error(e); }
          first = false;
          acc -= STEP;
        }
      } else {
        // Keep menu choices (coin toss etc.) until play resumes; drop gameplay input
        input.intents = input.intents.filter((i) => ['call', 'choose', 'fourth', 'kick', 'convert', 'kickoff', 'wxvote', 'fumvote', 'emote', 'kpow'].includes(i.type));
        guestIn.intents.length = 0;
        for (const r of tin.values()) r.intents.length = 0;
      }
      snap = game.snapshot();
      if (recorder) recorder.add(snap, now);
      reportScore();
      if (watchName && channel && now - specSeen < 5000 && now - lastSend > SEND_MS) { lastSend = now; send('s', snap); }
      if (online && now - lastSend > SEND_MS) {
        lastSend = now;
        // When the guest is on defense, don't send where the QB is aiming (once thrown, everyone sees the landing circle)
        const out = snap.o === 'A' && snap.ph === 'live' ? { ...snap, aim: null } : snap;
        send('s', out);
      }
    } else {
      // Guest: forward intents (coalesce aim updates)
      const its = input.drain();
      if (its.length) {
        const out = [];
        let lastAim = null;
        for (const it of its) { if (it.type === 'aim') lastAim = it; else { if (lastAim) { out.push(lastAim); lastAim = null; } out.push(it); } }
        if (lastAim) {
          if (now - (frame.lastAim || 0) > 60) { out.push(lastAim); frame.lastAim = now; } else frame.pendingAim = lastAim;
        }
        if (out.length) send('i', wrapI(out));
      } else if (frame.pendingAim && now - (frame.lastAim || 0) > 60) {
        send('i', wrapI([frame.pendingAim])); frame.lastAim = now; frame.pendingAim = null;
      }
    }

    if (draw) {
      try { renderer.render(snap, { me: mySide, slot: mySlot, localAim: input.localAim }, dt); } catch (e) { if (errors++ < 5) console.error(e); }
      try { sounds.update(snap, mySide); } catch (e) { if (errors++ < 5) console.error(e); }
      updateOverlay(snap);
      updateTimeoutBtn(snap);
      updateNewPlayBtn(snap);
      updateKneelBtn(snap);
      updateFgBtn(snap);
      if (touchUI) touchUI.update();
      if (opts.tutorial) opts.tutorial.update(snap);
    }
    if (snap && snap.over) endGame(snap);
  }
  requestAnimationFrame(frame);
  // Hidden tab (switched apps or tabs): the browser stops drawing frames and slows normal timers,
  // which used to freeze the game and lose the connection. A tiny worker keeps ticking instead.
  let bgWorker = null;
  if (online) {
    try {
      const src = 'setInterval(() => postMessage(0), 50)';
      bgWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      let lastBeat = 0, lastPing = 0;
      bgWorker.onmessage = () => {
        if (!alive || !document.hidden) return;
        const now = performance.now();
        try { tick(now, false); } catch (e) { if (errors++ < 5) console.error(e); }
        if (now - lastPing > 1000 && !ended && !isHost) { lastPing = now; send('k', wrapK(input.keys)); }
        if (now - lastBeat > HEARTBEAT_MS && !ended) { lastBeat = now; beatNow(); }
      };
    } catch (_) { bgWorker = null; }
  }

  function exit() {
    cleanup();
    onExit && onExit();
  }

  function cleanup() {
    if (!alive) return;
    saveReplay(false);
    sounds.stop();
    if (watchName && !ended) send('quit', 1); // the admin's view says the player left
    abandon(); // leaving mid-game by any route (back button, accepting another screen) = quit
    window.removeEventListener('pagehide', abandon);
    alive = false;
    if (touchUI) touchUI.destroy();
    input.destroy();
    if (chat) chat.destroy();
    if (opts.tutorial) opts.tutorial.destroy();
    timers.forEach(clearInterval);
    timers = [];
    if (bgWorker) { bgWorker.terminate(); bgWorker = null; }
    if (reopenT) { clearTimeout(reopenT); reopenT = null; }
    if (channel) sb.removeChannel(channel);
  }

  return { cleanup, _debug: () => ({ game, snap, renderer }) };
}
