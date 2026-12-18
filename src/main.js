import './style.css';
import './nozoom.js';
import { sb, configured, configProblem, usernameToEmail, USERNAME_RE } from './supabase.js';
import { JERSEY_COLORS, COLOR_ORDER, HELMET_COLORS, HELMET_ORDER, helmetHex, NEON, NEON_ORDER, SKIN_PRICE, PACK_PRICE, isNeon, skinLabel, formatRank, GAME_TITLE, ADMIN_USERNAME, rankTier, ballSkinOf, SWORD_LEVELS, GRINCH_HEX, PASS_ITEMS, passGold, lookOf, METAL, MEDAL_COLORS, HERO, HERO_ORDER, HERO_PRICE, isHero, skinName, HERO_BALLS, HERO_BALL_ORDER, HERO_BALL_PRICE, HERO_PACK_PRICE, heroBallOf, HEROES_ON_SALE, SUNSET_ORDER, SUNSET_PRICE, TROOPER_ORDER, RAIDER_ORDER, DAILY_POOL, DAILY_ALL, DAILY_PRICE, dailySkins, msToGameMidnight, BUDDY_ORDER, WATER_BUDDY_ORDER, BUDDY_PRICE, BUDDY_PACK_PRICE, isBuddy, doubleWeekend, XMAS_BALLS, RARITY, CRATES, crateItemName, XMAS_SKIN_ORDER, XMAS_BALL_ORDER, passActive, STYLE_ORDER, STYLE_BALLS, CAPES, CAPE_ORDER, capeOf, STYLE_SKIN_PRICE, STYLE_BALL_PRICE, STYLE_CAPE_PRICE, STYLE_SET_PRICE, FOOD_ORDER, FOOD_BALLS, FOOD_SKIN_PRICE, FOOD_BALL_PRICE, FOOD_CAPE_PRICE, FOOD_SET_PRICE, ROBO_ORDER, ROBO_BALLS, ROBO_SKIN_PRICE, ROBO_BALL_PRICE, ROBO_CAPE_PRICE, ROBO_SET_PRICE, BUDDIES_ON_SALE, FOOD_ON_SALE, EMOTES, EMOTE_ORDER, EMOTE_SHOP, MAX_EMOTES, emotesOf, BADGES, BEGINNER_BADGES, badgeItemName, gameDateText, gameTimeText, QUESTS, MILESTONES, QUEST_CRATE, QUEST_ODDS, QUEST_SKINS, QUEST_CAPES, BM_SKINS, BM_STARTERS, BM_BALLS, BM_CAPES, ARMOR_LEVELS, armorOf, bmActive, PICK_LEVELS } from './constants.js';
import { mountBlockMine } from './blockmine.js';
import { drawCrown } from './crown.js';
import { Renderer } from './game/render.js';
import { startMatch } from './game/match.js';
import { watchMatch } from './game/spectate.js';
import { watchReplay, unpackReplay } from './game/replay.js';
import { mountStadium } from './stadium.js';
import { pxIcon, teamGlow, menuFxOn, setMenuFx } from './menu-fx.js';
import { mountChat } from './chat.js';
import { fullscreenButton } from './fullscreen.js';
import { showUpdates, hasNewUpdates } from './updates.js';
import { dynastyScreen } from './dynasty.js';
import { sound, soundButton, songChip } from './sound.js';
import { tutorialStage, setTutorialStage, createCoach, runMenuTour } from './tutorial.js';
import { passPanelHtml, mountPassPanel, announceRewards, inventoryAlert, animateIcons, ITEM_INFO, toast, presentsYear } from './xmas.js';
import { drawCapeBack, drawSwordAt } from './xmas-art.js';
import { startSocial, stopSocial, setMyStatus, onOnlineChange, onlinePlayers, showChallengePopup, CHALLENGE_SECONDS, setHidden, isHidden, onHiddenChange } from './social.js';
import { startParty, stopParty, partyNow, onParty, refreshParty, partyCall, showInvitePopup, INVITE_SECONDS, PARTY_MAX } from './party.js';
import { mountLobbyChars } from './lobby-art.js';

document.title = GAME_TITLE;
const isAdmin = () => !!(profile && profile.is_admin && String(profile.username || '').toLowerCase() === ADMIN_USERNAME);
const nameError = (e) => {
  const m = (e && e.message) || '';
  if ((e && e.code === '23505') || /duplicate|unique|taken/i.test(m)) return 'THAT NAME IS TAKEN. TRY ANOTHER ONE.';
  return m.toUpperCase();
};

// Banned right now? (permanent, or a timed ban that hasn't run out)
const bannedNow = (p) => !!p && (p.banned || (p.banned_until && new Date(p.banned_until).getTime() > Date.now()));
const minsLeft = (t) => Math.max(1, Math.ceil((new Date(t).getTime() - Date.now()) / 60000));
const timeLeftText = (t) => {
  const m = minsLeft(t);
  if (m >= 1440) return `${Math.floor(m / 1440)}D ${Math.floor((m % 1440) / 60)}H`;
  if (m >= 60) return `${Math.floor(m / 60)}H ${m % 60}M`;
  return `${m}M`;
};

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let profile = null;   // { id, username, display_name, rank, jersey_color, is_admin }
let current = null;   // cleanup for the active screen
const LOCAL_KEY = 'gridiron-rank-offline-profile';

// Menu click sound for every button
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('button, .btn') && !e.target.closest('.snd-btn')) sound.click(); }, true);

function setScreen(html, cls = '') {
  if (current) { try { current(); } catch (_) { /* ignore */ } current = null; }
  app.className = cls;
  app.innerHTML = html;
  sound.music(html.includes('game-root') ? null : 'menu'); // the theme plays in menus, the crowd in games
}

function go(path) {
  if (location.pathname !== path) history.pushState({}, '', path);
  route();
}
window.addEventListener('popstate', () => route());

// ------------------------------------------------------------------ boot
async function boot() {
  try { await document.fonts.load('16px "Press Start 2P"'); } catch (_) { /* ignore */ }
  if (!configured) {
    const saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
    profile = saved || { id: 'offline', username: 'player', display_name: 'PLAYER', rank: 1, jersey_color: 'blue', is_admin: false };
    return route();
  }
  const { data } = await sb.auth.getSession();
  if (data.session) await loadProfile(data.session.user.id);
  route();
}

async function loadProfile(id) {
  const { data, error } = await sb.from('profiles').select('*').eq('id', id).single();
  if (error) { profile = null; return; }
  profile = data;
}

function route() {
  if (configured && !profile) { stopSocial(sb); stopParty(); return authScreen(); }
  if (configured && bannedNow(profile)) { stopSocial(sb); stopParty(); return bannedScreen(); }
  if (configured) { startSocial(sb, profile, { onChallenge }); startParty(sb, profile.id, { onInvite }); }
  if (location.pathname === '/admin') return adminScreen();
  menuScreen();
}

// ------------------------------------------------------------------ tutorial (src/tutorial.js)
const tutorialPending = () => !!profile && !!tutorialStage(profile.id);
// Welcome popup on the menu: START = practice game vs the Easy bot with a coach, then the menu tour
function tutorialIntro() {
  if (tutorialStage(profile.id) === 'menu') return startMenuTour();
  if (document.querySelector('.tut-pop')) return;
  const pop = document.createElement('div');
  pop.className = 'duel-pop tut-pop';
  pop.innerHTML = `<div class="duel-card" role="dialog" aria-modal="true" aria-label="Tutorial">
    <h2 class="duel-title">WELCOME, ${esc(String(profile.display_name).toUpperCase())}!</h2>
    <p class="duel-text">LET'S LEARN HOW TO PLAY. FIRST A PRACTICE GAME VS THE EASY BOT THAT SHOWS YOU EVERY CONTROL, THEN A QUICK TOUR OF THE MENU.</p>
    <div class="row"><button class="btn start">START TUTORIAL</button><button class="btn ghost skip">SKIP TUTORIAL</button></div>
    <p class="dim small">YOU CAN REPLAY IT ANY TIME FROM SETTINGS.</p></div>`;
  pop.querySelector('.start').onclick = () => { pop.remove(); playAI('easy', null, 'full', { tutorial: true }); };
  pop.querySelector('.skip').onclick = () => { pop.remove(); setTutorialStage(profile.id, null); };
  document.body.appendChild(pop);
  pop.querySelector('.start').focus();
}
function startMenuTour() {
  if (!app.querySelector('.menu') || document.querySelector('.tour')) return;
  runMenuTour([
    { title: 'WELCOME TO THE MENU!', text: "THIS IS WHERE EVERYTHING STARTS. LET'S GO THROUGH WHAT EVERY BUTTON DOES." },
    { sel: '.menu .lt-me', title: 'THIS IS YOU', text: 'YOUR PLAYER, WEARING WHAT YOU HAVE ON. ABOVE YOUR HEAD: YOUR RANK, THEN YOUR NAME.\nRANK: EVERYONE STARTS AT 1. BEAT PLAYERS TO TAKE RANK FROM THEM; LOSE AND THEY TAKE YOURS. YOUR RANK COLOR CHANGES AS YOU CLIMB.' },
    { sel: '.menu .lplus', title: 'MAKE A PARTY', text: 'PRESS + TO INVITE SOMEONE WHO IS ONLINE. A PARTY IS UP TO 3 PLAYERS ON THE SAME TEAM: THE LEADER (WITH THE CROWN) IS QB AND PICKS THE MODE, EVERYONE ELSE PLAYS A RECEIVER AND THEIR OWN DEFENDER.\nIN GAMES THE LEADER\'S CIRCLE IS RED, THE 2ND PLAYER\'S BLUE, THE 3RD\'S GREEN.' },
    { sel: '.menu .play-btn', title: 'PLAY', text: "FINDS A RANKED GAME IN THE MODE YOU PICKED. IN A PARTY EVERYONE HAS TO READY UP FIRST. NOBODY FOUND IN 5 SECONDS = YOU (OR YOUR LEADER) PICK THE BOTS: EASY, MEDIUM, HARD OR INSANE.\nWIN = RANK + 10 GOLD + A CHRISTMAS PASS TIER. LOSE OR QUIT = YOUR RANK DROPS." },
    { sel: '.menu .lobby-modes', title: 'GAME MODES', text: 'FULL GAME, OT SHOWDOWN (ONLY OVERTIME: NEXT SCORE WINS) OR WEATHER CHAOS (50+ WILD WEATHERS). PICK ONE, THEN PRESS PLAY.\nVS COMPUTER, DYNASTY AND BLOCK MINE ARE SOLO ONLY.' },
    { sel: '.menu .online-wrap', title: "WHO'S ONLINE", text: 'EVERYONE ON THE GAME RIGHT NOW. + INVITE PUTS THEM IN YOUR PARTY, ⚔ VS SENDS A RANKED DUEL (THEY HAVE 30 SECONDS TO SAY YES; UP TO 3 REWARDED WINS A DAY VS THE SAME PLAYER). 👁 WATCH SOMEONE WHO\'S IN A GAME.' },
    { sel: '.menu [data-go=shop]', title: 'SHOP', text: 'SPEND GOLD ON SKINS, BALLS, CAPES, SETS AND CRATES. CRATES GIVE A RANDOM ITEM: COMMON, RARE OR LEGENDARY.' },
    { sel: '.menu [data-go=inventory]', title: 'INVENTORY', text: 'PUT ON WHAT YOU OWN: SKINS, HELMET COLOR, BALLS, CAPES AND UPGRADES. A RED DOT MEANS SOMETHING NEW TO EQUIP OR UPGRADE.' },
    { sel: '.menu [data-go=updates]', title: 'UPDATES', text: "WHAT'S NEW IN THE GAME. IT POPS UP BY ITSELF AFTER EVERY UPDATE." },
    { sel: '.menu [data-go=settings]', title: 'SETTINGS', text: 'CHANGE THE NAME SHOWN IN GAMES, OR REPLAY THIS TUTORIAL.' },
    { sel: '.menu [data-go=suggest]', title: 'SUGGESTIONS', text: 'SEND YOUR IDEAS TO THE ADMIN. THE ADMIN MIGHT MESSAGE YOU BACK: IT SHOWS UP AS A POPUP.' },
    { sel: '.menu [data-go=badges]', title: 'BADGES', text: 'CHALLENGES LIKE SCORING A 99-YARD TOUCHDOWN OR WINNING 10 GAMES. EACH ONE GIVES GOLD OR A SPECIAL ITEM YOU CAN ONLY GET THERE. FINISH THIS TOUR FOR YOUR FIRST ONE!' },
    { sel: '.menu [data-go=vote]', title: 'VOTING', text: 'VOTE YES OR NO ON WHAT COMES TO THE GAME NEXT, LIKE NEW SKINS. NEW VOTES ALSO POP UP WHEN YOU OPEN THE GAME.' },
    { sel: '.menu .boost-banner, .menu .boost-next', title: '2X RANK WEEKENDS', text: 'FROM FRIDAY 4 PM TO SUNDAY MIDNIGHT, WINS GIVE DOUBLE RANK AND DOUBLE GOLD.' },
    { sel: '.menu .xpass, .menu [data-go=pass]', title: 'CHRISTMAS PASS', text: 'EVERY ONLINE WIN THAT GIVES REWARDS UNLOCKS THE NEXT OF 20 TIERS, UNTIL JAN 10.\nMOST TIERS GIVE EXTRA GOLD. TIER 5: A NEON BALL. TIER 10: THE CHRISTMAS CAPE. TIER 15: THE WOODEN SWORD BALL, WHICH UPGRADES WITH EVERY WIN AFTER (UP TO NETHERITE). TIER 20: THE GRINCH SKIN.\nWHAT YOU UNLOCK POPS UP AFTER A WIN; EQUIP IT IN YOUR INVENTORY.' },
    { sel: '.menu [data-go=leaderboard]', title: 'LEADERBOARD', text: 'THE TOP 10 RANKS AND THE PLAYERS OF THE DAY, WEEK AND MONTH. #1 GETS A GOLD CROWN, #2 AN ALL-SILVER SKIN AND #3 AN ALL-BRONZE SKIN, FOR AS LONG AS THEY HOLD THE SPOT.' },
    { sel: '.menu .chat', title: 'CHAT', text: "TALK TO EVERYONE. IN A PARTY YOU ALSO GET A PARTY TAB. IN ONLINE GAMES YOU ALSO GET A GAME CHAT WITH YOUR OPPONENT.\nRULES: NO SPAMMING, BAD WORDS, BEGGING, BEING MEAN OR CHEATING. BREAK THEM AND THE ADMIN CAN WARN YOU (YOU CAN'T CHAT FOR A WHILE) OR BAN YOU.\nGAMES ARE RECORDED SO ADMINS CAN CHECK FOR CHEATING." },
    { sel: '.menu .fs-menu', title: 'FULLSCREEN', text: 'HIDES THE BROWSER BARS SO THE GAME FILLS YOUR SCREEN.' },
    { sel: '.menu .logout-btn', title: 'LOG OUT', text: 'SIGNS YOU OUT. YOUR RANK, GOLD AND ITEMS ARE SAVED TO YOUR ACCOUNT.' },
    { title: "YOU'RE ALL SET!", text: "THAT'S EVERYTHING. PRESS PLAY TO FIND A GAME, OR MAKE A PARTY WITH FRIENDS. GOOD LUCK CLIMBING THE LEADERBOARD!" },
  ], { onDone: () => { setTutorialStage(profile.id, null); claimBadges(['tutorial']); } });
}

// ------------------------------------------------------------------ voting
// Open votes with my answer (mine = true / false / null). Totals are admin-only.
async function openPolls() {
  const [{ data: polls, error }, { data: votes }] = await Promise.all([
    sb.from('polls').select('*').eq('active', true).order('sort'),
    sb.from('poll_votes').select('poll_id, vote').eq('user_id', profile.id),
  ]);
  if (error) throw error;
  const mine = new Map((votes || []).map((v) => [v.poll_id, v.vote]));
  return (polls || []).map((p) => ({ ...p, mine: mine.has(p.id) ? mine.get(p.id) : null }));
}
async function castVote(id, yes) {
  const { error } = await sb.rpc('cast_vote', { pid: id, yes });
  return error ? (/cast_vote/.test(error.message) ? 'RE-RUN supabase/schema.sql TO VOTE' : error.message.toUpperCase()) : null;
}
async function votingScreen() {
  setScreen(`<div class="screen center"><div class="card voting">
    <h2>VOTING</h2>
    <p class="dim small">HELP DECIDE WHAT COMES TO THE GAME NEXT. YOU CAN CHANGE YOUR VOTE ANY TIME.</p>
    <div class="polls"><p class="dim small">LOADING...</p></div>
    <div class="row"><button class="btn ghost back">BACK</button></div></div></div>`);
  app.querySelector('.back').onclick = () => menuScreen();
  const box = app.querySelector('.polls');
  if (!configured) { box.innerHTML = '<p class="dim small">VOTING NEEDS ONLINE MODE.</p>'; return; }
  const render = async () => {
    let polls;
    try { polls = await openPolls(); } catch (e) { box.innerHTML = `<p class="err">${esc(/polls/.test(e.message) ? 'RE-RUN supabase/schema.sql TO ADD VOTING' : e.message.toUpperCase())}</p>`; return; }
    if (!box.isConnected) return;
    if (!polls.length) { box.innerHTML = '<p class="dim small">NOTHING TO VOTE ON RIGHT NOW. CHECK BACK SOON!</p>'; return; }
    box.innerHTML = polls.map((p, i) => `<div class="poll" data-i="${i}">
      <h3>${esc(p.title)}</h3>${p.details ? `<p class="small">${esc(p.details)}</p>` : ''}
      <div class="row vote-btns">
        <button class="btn vote-yes ${p.mine === true ? 'picked' : ''}">YES</button>
        <button class="btn vote-no ${p.mine === false ? 'picked' : ''}">NO</button>
      </div>
      <p class="small poll-mine">${p.mine == null ? 'YOU HAVEN\'T VOTED YET.' : `YOU VOTED ${p.mine ? 'YES' : 'NO'}.`}</p>
      <p class="err small"></p></div>`).join('');
    box.querySelectorAll('.poll').forEach((el) => {
      const p = polls[+el.dataset.i];
      const vote = async (yes) => { const e = await castVote(p.id, yes); if (e) el.querySelector('.err').textContent = e; else render(); };
      el.querySelector('.vote-yes').onclick = () => vote(true);
      el.querySelector('.vote-no').onclick = () => vote(false);
    });
  };
  render();
}
// After the update log: a popup for each open vote you haven't answered (X = ask again next time)
let votesAskedThisVisit = false;
async function votePopups() {
  if (votesAskedThisVisit) return;
  votesAskedThisVisit = true;
  let polls = [];
  try { polls = (await openPolls()).filter((p) => p.mine == null); } catch (_) { return; }
  for (const p of polls) {
    if (!app.querySelector('.menu')) return;
    await new Promise((done) => {
      const pop = document.createElement('div');
      pop.className = 'duel-pop vote-pop';
      pop.innerHTML = `<div class="duel-card" role="dialog" aria-modal="true" aria-label="New vote">
        <button class="pop-x" type="button" aria-label="Close">×</button>
        <p class="dim small">NEW VOTE!</p>
        <h2 class="duel-title">${esc(p.title)}</h2>
        ${p.details ? `<p class="duel-text">${esc(p.details)}</p>` : ''}
        <div class="row vote-btns"><button class="btn vote-yes">YES</button><button class="btn vote-no">NO</button></div>
        <p class="err small"></p></div>`;
      const close = () => { pop.remove(); done(); };
      const vote = async (yes) => {
        const e = await castVote(p.id, yes);
        if (e) { pop.querySelector('.err').textContent = e; return; }
        pop.querySelector('.duel-card').innerHTML = `<h2 class="duel-title">THANKS FOR VOTING!</h2><p class="duel-text">YOU VOTED ${yes ? 'YES' : 'NO'}. YOU CAN CHANGE IT IN VOTING.</p>`;
        app.querySelector('.menu [data-go=vote] .new-dot')?.remove();
        setTimeout(close, 1400);
      };
      pop.querySelector('.pop-x').onclick = close;
      pop.querySelector('.vote-yes').onclick = () => vote(true);
      pop.querySelector('.vote-no').onclick = () => vote(false);
      document.body.appendChild(pop);
    });
  }
}
// Messages the admin sent you (from your suggestion)
async function adminMessagesPopup() {
  if (!configured || !profile || document.querySelector('.admin-msg-pop')) return;
  const { data } = await sb.from('admin_messages').select('*').eq('user_id', profile.id).is('read_at', null).order('id');
  if (!data || !data.length) return;
  await new Promise((done) => {
    const pop = document.createElement('div');
    pop.className = 'duel-pop admin-msg-pop';
    pop.innerHTML = `<div class="duel-card" role="dialog" aria-modal="true" aria-label="Message from the admin">
      <h2 class="duel-title">MESSAGE${data.length > 1 ? 'S' : ''} FROM THE ADMIN</h2>
      ${data.map((m) => `<p class="mod-note">${esc(m.body)}</p>`).join('')}
      <p class="dim small">ABOUT YOUR SUGGESTION. THANKS FOR HELPING MAKE THE GAME BETTER!</p>
      <button class="btn ok">OK</button></div>`;
    pop.querySelector('.ok').onclick = () => { sb.rpc('read_admin_messages').then(() => {}, () => {}); pop.remove(); done(); };
    document.body.appendChild(pop);
  });
}

// Posted by the game at the top of global chat and at the start of every game chat

// ------------------------------------------------------------------ warn / ban reasons
// The admin picks a reason (and can add a message); the player sees "MUTED FOR 5 MINUTES BECAUSE OF SPAMMING".
const MOD_REASONS = ['SPAMMING', 'INAPPROPRIATE LANGUAGE', 'BEGGING', 'BEING MEAN', 'CHEATING', 'OTHER'];
const modDur = (m) => (m % 1440 === 0 ? `${m / 1440} DAY${m === 1440 ? '' : 'S'}`
  : m % 60 === 0 ? `${m / 60} HOUR${m === 60 ? '' : 'S'}` : `${m} MINUTE${m === 1 ? '' : 'S'}`);
function noticeText(n) {
  const dur = n.minutes ? `FOR ${modDur(n.minutes)}` : 'PERMANENTLY';
  return `${n.kind === 'warn' ? 'MUTED' : 'BANNED'} ${dur}${n.reason ? ` BECAUSE OF ${String(n.reason).toUpperCase()}` : ''}.`;
}
async function latestNotice(kind) {
  const { data } = await sb.from('mod_notices').select('*').eq('user_id', profile.id).eq('kind', kind).order('id', { ascending: false }).limit(1);
  return data && data[0];
}
// Warned: a popup tells the player why (once per warn)
async function showMuteNotice() {
  if (!configured || !profile || !profile.muted_until || new Date(profile.muted_until).getTime() <= Date.now()) return;
  const n = await latestNotice('warn');
  if (!n || localStorage.getItem('seen-mod-notice') === String(n.id) || document.querySelector('.mod-pop')) return;
  localStorage.setItem('seen-mod-notice', String(n.id));
  const pop = document.createElement('div');
  pop.className = 'duel-pop mod-pop';
  pop.innerHTML = `<div class="duel-card" role="dialog" aria-modal="true" aria-label="You were warned">
    <h2 class="duel-title">YOU WERE WARNED</h2>
    <p class="duel-text">${esc(noticeText(n))}</p>
    ${n.note ? `<p class="dim small">MESSAGE FROM THE ADMIN:</p><p class="mod-note">${esc(n.note)}</p>` : ''}
    <p class="dim small">YOU CAN'T CHAT UNTIL IT ENDS (${esc(timeLeftText(profile.muted_until))} LEFT).</p>
    <button class="btn ok">OK</button></div>`;
  pop.querySelector('.ok').onclick = () => pop.remove();
  document.body.appendChild(pop);
}
// Admin: warn or ban with a reason and an optional message. Returns an error message, or null.
async function modAction(kind, uid, minutes, reason, note) {
  const args = { uid, minutes, reason: reason || null, note: (note || '').trim() || null };
  const { error } = kind === 'warn' ? await sb.rpc('admin_warn', args) : await sb.rpc('admin_set_banned', { ...args, ban: true });
  if (!error) return null;
  return /admin_warn|admin_set_banned|function/i.test(error.message) && /reason|note|does not exist/i.test(error.message)
    ? 'RE-RUN supabase/schema.sql TO ADD REASONS' : error.message.toUpperCase();
}

function bannedScreen() {
  const timed = !profile.banned && profile.banned_until;
  setScreen(`<div class="screen center"><div class="logo">SUPERBOWL<br>RIVALS</div><div class="card"><h2>ACCOUNT BANNED</h2>
    <p class="dim small">${timed ? 'YOU WERE BANNED BY THE ADMIN. YOU CAN PLAY AGAIN IN' : 'THIS ACCOUNT HAS BEEN BANNED BY THE ADMIN.'}</p>
    ${timed ? '<p class="hi ban-left"></p>' : ''}
    <p class="ban-why"></p>
    <div class="row"><button class="btn ghost out">LOG OUT</button></div></div></div>`);
  app.querySelector('.out').onclick = logOut;
  latestNotice('ban').then((n) => {
    const why = app.querySelector('.ban-why');
    if (!n || !why) return;
    why.innerHTML = `<span class="duel-text">YOU WERE ${esc(noticeText(n))}</span>${n.note ? `<span class="dim small">MESSAGE FROM THE ADMIN:</span><span class="mod-note">${esc(n.note)}</span>` : ''}`;
  }, () => {});
  if (!timed) return;
  const left = app.querySelector('.ban-left');
  const tick = async () => {
    const ms = new Date(profile.banned_until).getTime() - Date.now();
    if (ms <= 0) {
      clearInterval(t);
      await loadProfile(profile.id);
      return route();
    }
    const s = Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    left.textContent = `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(s % 60).padStart(2, '0')}`;
  };
  const t = setInterval(tick, 1000);
  current = () => clearInterval(t);
  tick();
}

// ------------------------------------------------------------------ duel popup
let inOnlineMatch = false;
// APPEAR OFFLINE: hidden from the online list, no party invites or VS duels (the server blocks them too)
async function setAppearOffline(v) {
  const { error } = await sb.rpc('set_appear_offline', { v: !!v });
  if (error) return (error.message || 'COULD NOT CHANGE THAT').toUpperCase();
  profile.appear_offline = !!v;
  setHidden(!!v);
  return null;
}

function onChallenge(c, seconds) {
  if (inOnlineMatch || isHidden()) return; // don't interrupt a ranked game; it expires on its own
  showChallengePopup(c, seconds, {
    onYes: async () => {
      const { data, error } = await sb.rpc('respond_challenge', { cid: c.id, accept: true });
      if (error) return (error.message || 'COULD NOT JOIN').toUpperCase();
      await joinAny(data);
      return null;
    },
    onNo: () => { sb.rpc('respond_challenge', { cid: c.id, accept: false }).then(() => {}, () => {}); },
  });
}

// ------------------------------------------------------------------ party invite popup
function onInvite(v, seconds) {
  if (inOnlineMatch || isHidden()) return; // it expires on its own
  showInvitePopup(v, seconds, {
    onYes: async () => {
      const err = await partyCall('party_respond', { iid: v.id, accept: true });
      if (err) return err;
      // join the lobby to stand next to your new party
      if (!app.querySelector('.game-root') && !app.querySelector('.menu')) menuScreen();
      return null;
    },
    onNo: () => { sb.rpc('party_respond', { iid: v.id, accept: false }).then(() => {}, () => {}); },
  });
}

async function logOut() {
  stopSocial(sb);
  stopParty();
  await sb.auth.signOut();
  profile = null;
  go('/');
}

// A warn or ban notice in chat about me: reload my profile and react
async function onChatNotice(m, chat, kick = true) {
  if (!configured || !profile || (m.target && m.target !== profile.id)) return;
  const { data } = await sb.from('profiles').select('*').eq('id', profile.id).single();
  if (!data) return;
  profile = data;
  if (kick && bannedNow(profile) && location.pathname !== '/admin') return bannedScreen(); // mid-game bans apply after the game
  chat && chat.refreshMute();
  showMuteNotice();
}

// ------------------------------------------------------------------ auth
function authScreen() {
  setScreen(`
    <div class="screen center">
      <div class="logo">SUPERBOWL<br>RIVALS</div>
      <form class="card auth" autocomplete="on">
        <label>USERNAME<input name="u" maxlength="16" autocomplete="username" required></label>
        <label>PASSWORD<input name="p" type="password" minlength="6" autocomplete="current-password" required></label>
        <p class="err"></p>
        <div class="row">
          <button class="btn" type="submit" data-act="login">LOG IN</button>
          <button class="btn alt" type="button" data-act="signup">SIGN UP</button>
        </div>
        <p class="dim small">EVERYONE STARTS AT RANK 1. WIN GAMES TO TAKE RANK FROM OTHER PLAYERS.</p>
      </form>
    </div>`);
  const form = app.querySelector('form');
  const err = app.querySelector('.err');
  const submit = async (act) => {
    err.textContent = '';
    const u = form.u.value.trim();
    const p = form.p.value;
    if (!USERNAME_RE.test(u)) { err.textContent = 'USERNAME: 3-16 LETTERS, NUMBERS OR _'; return; }
    if (p.length < 6) { err.textContent = 'PASSWORD: AT LEAST 6 CHARACTERS'; return; }
    form.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      if (act === 'signup') {
        const { data, error } = await sb.auth.signUp({ email: usernameToEmail(u), password: p, options: { data: { username: u } } });
        if (error) throw error;
        if (!data.session) throw new Error('ACCOUNT CREATED, BUT "CONFIRM EMAIL" IS ON IN SUPABASE. TURN IT OFF (SEE README), THEN LOG IN.');
        setTutorialStage(data.user.id, 'start'); // new account: the tutorial starts on the menu
        await loadProfile(data.user.id);
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email: usernameToEmail(u), password: p });
        if (error) throw error;
        await loadProfile(data.user.id);
      }
      if (!profile) throw new Error('COULD NOT LOAD YOUR PROFILE. DID YOU RUN supabase/schema.sql?');
      route();
    } catch (e) {
      let m = (e && e.message) || 'SOMETHING WENT WRONG';
      if (/invalid login/i.test(m)) m = 'WRONG USERNAME OR PASSWORD';
      if (/already registered|already exists/i.test(m)) m = 'THAT USERNAME IS TAKEN';
      err.textContent = m.toUpperCase();
    } finally {
      form.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); submit('login'); });
  app.querySelector('[data-act=signup]').addEventListener('click', () => {
    if (form.reportValidity()) submit('signup');
  });
}

// ------------------------------------------------------------------ menu: the field lobby
// You stand on the field with your party (up to 3). Left: shop, inventory and the rest. Top right: gold, music
// and ☰ (who's online: invite to your party, VS, watch). Bottom: PLAY and the game modes.
let soloMode = localStorage.getItem('lobby-mode') || 'full';
const leftMids = new Set();       // party games I already played / left: don't get pulled back in
let lobbySearch = null;           // { mode, t0, sAt, busy } while looking for a game
const lobbyFaces = new Map();     // member id -> profile (looks, names, ranks)
let lobbyMedal = () => 0;

// A party member's look for the lobby canvas
function lobbyLook(p, medal) {
  const look = lookOf(p, medal);
  return {
    color: JERSEY_COLORS[look.color] || JERSEY_COLORS.blue,
    helmet: isHero(look.color) || look.color === 'grinch' || !JERSEY_COLORS[look.color] ? null : helmetHex({ color: look.color, helmet: look.helmet }),
    cape: capeOf(p) || false, crown: !!look.crown, armor: armorOf(p),
  };
}

const lobbyGold = (g) => `<i class="coin"></i>${Math.max(0, Math.floor(Number(g) || 0)).toLocaleString()}<span class="gold-label">GOLD</span>`;
const lobbyMode = () => { const p = partyNow(); return p && p.members.length > 1 ? p.mode : soloMode; };
const inParty = () => { const p = partyNow(); return !!(p && p.members && p.members.length > 1); };

// Stop looking for a game (and tell the database)
function stopLobbySearch(tell = true) {
  if (!lobbySearch) return;
  clearInterval(lobbySearch.timer); clearInterval(lobbySearch.tick);
  if (lobbySearch.off) lobbySearch.off();
  lobbySearch = null;
  if (tell && configured) sb.rpc('lobby_cancel').then(() => {}, () => {});
}
let lobbyNotice = '';   // a message the main menu shows when you land back on it

// ------------------------------------------------------------------ searching (the black screen)
// Solo or the whole party (once everyone is ready). The timer counts up; after 5 seconds with nobody,
// the leader (or you, solo) picks which computer to play, while the search keeps going.
// Party members just watch: "YOUR LEADER IS PICKING THE BOTS...".
const BOT_LEVELS = ['easy', 'medium', 'hard', 'insane'];
function botReward(lv, party, mode) {
  if (lv === 'easy') return 'PRACTICE · NO REWARDS';
  if (party) return { medium: 'WIN: HALF RANK + 5 GOLD · LOSE: HALF', hard: 'RANKED: WIN = RANK + 10 GOLD · LOSE = RANK DROPS', insane: 'WIN: 1.5X RANK + 15 GOLD · LOSE: LIKE RANKED' }[lv];
  if (lv === 'insane' && mode !== 'full') return 'ONLY IN FULL GAMES';
  return { medium: 'WIN: +5 GOLD + 1 PASS WIN', hard: 'RANKED: WIN = RANK + 10 GOLD · LOSE = RANK DROPS', insane: 'WIN: THE HACKER SKIN' }[lv];
}
function searchScreen(mode, { member = false } = {}) {
  stopLobbySearch(false);
  const p0 = partyNow(), party = inParty(), n = party ? p0.members.length : 1;
  const tag = mode === 'ot' ? '<div class="ot-badge">OT SHOWDOWN</div>' : mode === 'chaos' ? '<div class="ot-badge chaos-badge">WEATHER CHAOS</div>' : '';
  setScreen(`
    <div class="screen center black">
      <div class="queue search-q">
        ${tag}
        <div class="dots">${party ? `FINDING A PARTY OF ${n}` : 'FINDING A PLAYER'}</div>
        <div class="elapsed">0:00</div>
        <p class="dim small">${party ? `YOUR PARTY OF ${n} · ${MODE_NAMES[mode]} · ONLY PARTIES OF ${n} CAN BE MATCHED WITH YOU` : `${MODE_NAMES[mode]} · WAITING FOR ANOTHER SOLO PLAYER`}</p>
        ${member ? '<p class="small q-wait hidden">NOBODY YET. YOUR LEADER IS PICKING THE BOTS...</p>' : `
        <div class="bot-pick hidden">
          <p class="small">NOBODY YET. PICK THE COMPUTER TO PLAY${party ? ' (YOUR WHOLE PARTY VS THE BOTS)' : ''}:</p>
          <div class="bot-levels">
            ${BOT_LEVELS.map((lv) => `<button class="bot-lv lv-${lv}" data-lv="${lv}" ${!party && lv === 'insane' && mode !== 'full' ? 'disabled' : ''}>
              <b>${lv.toUpperCase()}</b><span class="ai-stars">${{ easy: '★☆☆', medium: '★★☆', hard: '★★★', insane: '★★★★' }[lv]}</span>
              <span class="bot-pay">${botReward(lv, party, mode)}</span></button>`).join('')}
          </div>
          <p class="dim tiny">STILL SEARCHING FOR PLAYERS WHILE YOU PICK.</p>
        </div>`}
        <button class="btn ghost cancel">${member ? 'NOT READY · BACK TO THE MENU' : 'CANCEL'}</button>
        <p class="err"></p>
      </div>
    </div>`, 'black');
  const root = app.querySelector('.search-q');
  const errEl = root.querySelector('.err');
  const s = { mode, t0: Date.now(), sAt: member ? Date.now() : 0, busy: false, timer: null, tick: null, off: null, done: false, member };
  lobbySearch = s;
  // back to the menu. The leader's search is cancelled first (that un-readies everyone), so the menu
  // doesn't see "everyone ready" and start searching again right away.
  const back = async (msg = '', tell = !member) => {
    if (lobbySearch !== s) return;
    s.done = true;
    stopLobbySearch(false);
    if (tell && configured) { try { await sb.rpc('lobby_cancel'); } catch (_) { /* ignore */ } }
    if (party) { try { await refreshParty(); } catch (_) { /* ignore */ } }
    lobbyNotice = msg;
    menuScreen();
  };
  current = () => { if (lobbySearch === s) stopLobbySearch(!s.done && !member); };

  s.tick = setInterval(() => {
    const sec = Math.floor((Date.now() - s.t0) / 1000);
    root.querySelector('.elapsed').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if (s.sAt && Date.now() - s.sAt >= 5000) root.querySelector(member ? '.q-wait' : '.bot-pick')?.classList.remove('hidden');
  }, 250);

  // party changes: members follow the leader into the game (or back to the menu if the search stops)
  if (party) {
    s.off = onParty((p) => {
      if (lobbySearch !== s) return;
      if (p && p.state === 'game' && p.match_id) { s.done = true; return partyAutoJoin(p); }
      if (!inParty()) return back('YOUR PARTY BROKE UP');
      if (member && p.state === 'lobby') return back('THE SEARCH STOPPED', false);
    });
  }

  root.querySelector('.cancel').onclick = async () => {
    if (member) {
      s.done = true;
      stopLobbySearch(false);
      await partyCall('party_ready', { r: false });   // the leader's search stops too
      lobbyNotice = 'YOU\'RE NOT READY ANYMORE';
      return menuScreen();
    }
    back();
  };
  if (member) return;

  const found = (data) => { s.done = true; stopLobbySearch(false); return data.team ? joinTeam(data.mid) : joinMatch(data.mid); };
  async function step() {
    if (lobbySearch !== s || s.busy || s.picking) return;
    s.busy = true;
    try {
      const { data, error } = await sb.rpc('lobby_find', { qmode: mode });
      if (lobbySearch !== s || s.picking) return;
      if (error) return back(/lobby_find|function/i.test(error.message) && /exist|function/i.test(error.message) ? 'RE-RUN supabase/schema.sql TO TURN ON THE NEW LOBBY' : error.message.toUpperCase());
      if (data && data.mid) return found(data);
      if (data && data.wait) return back('SOMEONE IN YOUR PARTY ISN\'T READY');
      if (!s.sAt) s.sAt = Date.now();
    } finally { s.busy = false; }
  }
  root.querySelectorAll('.bot-lv').forEach((b) => b.addEventListener('click', async () => {
    if (lobbySearch !== s || s.picking) return;
    const lv = b.dataset.lv;
    s.picking = true;
    root.querySelectorAll('.bot-lv').forEach((x) => { x.disabled = true; });
    errEl.textContent = '';
    const fail = (msg) => {
      s.picking = false;
      root.querySelectorAll('.bot-lv').forEach((x) => { x.disabled = !party && x.dataset.lv === 'insane' && mode !== 'full'; });
      errEl.textContent = msg;
    };
    const { data, error } = await sb.rpc('lobby_bots', { qmode: mode, lvl: lv });
    if (lobbySearch !== s) return;
    if (error) return fail(/lobby_bots|lvl|function/i.test(error.message) ? 'RE-RUN supabase/schema.sql TO PICK THE BOTS' : error.message.toUpperCase());
    if (data && data.mid) return found(data);
    if (data && data.wait) return back('SOMEONE IN YOUR PARTY ISN\'T READY');
    if (data && data.solo) {
      s.done = true;
      stopLobbySearch(false);
      if (lv === 'easy') return playAI('easy', null, mode);
      const { data: gid, error: e3 } = await sb.rpc('start_ai_game', { level: lv, mode });
      if (e3) { lobbyNotice = e3.message.toUpperCase(); return menuScreen(); }   // (solo: no auto-search loop)
      return playAI(lv, gid, mode);
    }
    fail('TRY AGAIN');
  }));
  s.timer = setInterval(step, 1500);
  step();
}

// Party teammates: when the leader's search finds a game, everyone in the lobby joins it
let joiningTeam = false;
function partyAutoJoin(p) {
  if (!p || p.state !== 'game' || !p.match_id || leftMids.has(p.match_id) || joiningTeam) return;
  if (inOnlineMatch || app.querySelector('.game-root')) return;
  stopLobbySearch(false);
  joinTeam(p.match_id);
}

async function menuScreen() {
  if (configured && profile) {
    // Settle any game someone walked out of (counts as a loss for them), then refresh rank
    await sb.rpc('settle_abandoned').then(() => {}, () => {});
    const { data } = await sb.from('profiles').select('*').eq('id', profile.id).single();
    if (data) profile = data;
  }
  if (configured && bannedNow(profile)) { stopSocial(sb); return bannedScreen(); }
  if (configured) lobbyMedal = await medalLookup();
  lobbyFaces.set(profile.id, profile);
  setScreen(`
    <div class="screen menu lobby ${menuFxOn() ? 'fx' : ''}" style="--team:${teamGlow(profile.jersey_color)}">
      <div class="topline lobby-top">
        <h1 class="game-title lobby-title"><span class="gt-a">SUPERBOWL</span> <span class="gt-b">RIVALS</span></h1>
        ${configured ? (doubleWeekend()
          ? '<div class="boost-banner" title="Friday 4 PM to Sunday midnight">2X RANK WEEKEND! <span>DOUBLE RANK + DOUBLE GOLD · ENDS SUNDAY MIDNIGHT</span></div>'
          : '<div class="boost-next dim tiny">2X RANK WEEKENDS: FRI 4 PM - SUN MIDNIGHT</div>')
          : `<span class="dim small offline-note">OFFLINE MODE · ${esc(configProblem || 'ONLINE PLAY NOT SET UP')}</span>`}
        <span class="gold pc-gold" title="Gold: +10 for every online win. Spend it in the shop.">${lobbyGold(profile.gold)}</span>
        <span class="lobby-tools"></span>
        ${configured ? `<div class="online-wrap">
          <button type="button" class="online-btn burger" aria-expanded="false" title="Players online: invite them to your party, VS them or watch"><span class="burger-ic" aria-hidden="true"><i></i><i></i><i></i></span><i class="online-dot"></i><span class="online-n">1</span></button>
          <div class="online-list hidden" role="dialog" aria-label="Players online"></div>
        </div>` : ''}
      </div>
      <nav class="lobby-side" aria-label="Menu">
        <button class="side-btn t-shop" data-go="shop" title="Shop"><i class="coin"></i><span>SHOP</span></button>
        <button class="side-btn t-inv" data-go="inventory" title="Inventory">${pxIcon('inv')}<span>INVENTORY</span></button>
        ${configured ? `<button class="side-btn t-lb" data-go="leaderboard" title="Leaderboard + players of the day">${pxIcon('trophy')}<span>LEADERBOARD</span></button>` : ''}
        <button class="side-btn t-quest" data-go="quests" title="Quests">${pxIcon('flag')}<span>QUESTS</span></button>
        <button class="side-btn t-badge" data-go="badges" title="Badges">${pxIcon('star')}<span>BADGES</span></button>
        <button class="side-btn t-upd" data-go="updates" title="Updates">${pxIcon('upd')}<span>UPDATES</span>${hasNewUpdates() ? '<i class="new-dot" title="New updates"></i>' : ''}</button>
        <button class="side-btn t-vote" data-go="vote" title="Voting">${pxIcon('vote')}<span>VOTING</span></button>
        <button class="side-btn" data-go="suggest" title="Suggestions">${pxIcon('idea')}<span>IDEAS</span></button>
        <button class="side-btn" data-go="settings" title="Settings">${pxIcon('set')}<span>SETTINGS</span></button>
        ${configured ? `<button class="side-btn t-pass" data-go="pass" title="Christmas pass">${pxIcon('star')}<span>XMAS PASS</span></button>` : ''}
        ${isAdmin() ? `<button class="side-btn alt" data-go="admin" title="Admin">${pxIcon('shield')}<span>ADMIN</span></button>` : ''}
        ${configured ? '<button class="side-btn ghost logout-btn" data-go="logout" title="Log out"><span class="lo-x">⏻</span><span>LOG OUT</span></button>' : ''}
      </nav>
      <div class="lobby-tags"></div>
      <div class="lobby-bottom">
        <p class="lobby-status" aria-live="polite">&nbsp;</p>
        <button type="button" class="btn leave-party hidden" title="Leave your party and play on your own">🚪 LEAVE PARTY</button>
        <button class="btn big play-btn" data-go="play">${pxIcon('ball')}<span class="play-txt">PLAY</span></button>
        <div class="lobby-modes" role="group" aria-label="Game modes">
          ${['full', 'ot', 'chaos'].map((m) => `<button class="mode-sq m-${m}" data-mode="${m}" aria-pressed="false" title="${MODE_INFO[m]}">${pxIcon(m === 'full' ? 'ball' : m === 'ot' ? 'clock' : 'bolt')}<span>${MODE_NAMES[m]}</span></button>`).join('')}
          <button class="mode-sq m-cpu" data-go="cpu" title="Play the computer: easy, medium, hard or insane">${pxIcon('shield')}<span>VS COMPUTER</span></button>
          <button class="mode-sq m-dyn dynasty-btn" data-go="dynasty" title="Run your own franchise through seasons vs computer teams">${pxIcon('trophy')}<span>DYNASTY</span></button>
          ${bmActive() ? `<button class="mode-sq m-bm" data-go="blockmine" title="Mine ores for gems, trade for skins and armor"><b class="bm-ic">⛏</b><span>BLOCK MINE</span>${localStorage.getItem('bm-seen') ? '' : '<i class="new-dot"></i>'}</button>` : ''}
        </div>
      </div>
      ${configured ? passPanelHtml(profile) : ''}
      ${configured ? '<div class="lobby-chatbox"><div class="chat-tabs hidden" role="tablist"><button class="ctab on" data-tab="global" role="tab">GLOBAL</button><button class="ctab" data-tab="party" role="tab">PARTY</button></div></div>' : ''}
    </div>`, 'black');
  const menu = app.querySelector('.menu');
  const look0 = lookOf(profile, myMedal);
  const stopStadium = mountStadium(menu, look0.color, look0.helmet, { noTeam: true, name: profile.username, rank: formatRank(profile.rank), tier: rankTier(profile.rank).name });
  const tools = menu.querySelector('.lobby-tools');
  tools.appendChild(songChip());
  tools.appendChild(soundButton('btn small ghost fs-menu'));
  tools.appendChild(fullscreenButton('btn small ghost fs-menu'));
  const tagsEl = menu.querySelector('.lobby-tags');
  const statusEl = menu.querySelector('.lobby-status');
  const playBtn = menu.querySelector('.play-btn');
  let flash = '', flashT = null;
  const say = (msg) => { flash = msg; clearTimeout(flashT); flashT = setTimeout(() => { flash = ''; refresh(); }, 4000); refresh(); };

  // ---- who stands where: [left, you, right]
  const people = () => {
    const p = partyNow();
    const mine = p && p.members ? p.members.find((m) => m.id === profile.id) : null;
    const others = p && p.members ? p.members.filter((m) => m.id !== profile.id) : [];
    return [others[0] || null, mine || { id: profile.id, slot: 1, ready: false }, others[1] || null];
  };
  const slotLook = (m) => {
    if (!m) return null;
    const pr = lobbyFaces.get(m.id);
    if (!pr) return null;
    const p = partyNow();
    const party = inParty();
    return { ...lobbyLook(pr, lobbyMedal(m.id)), leader: party && p.leader === m.id, ready: party ? !!m.ready : !!lobbySearch };
  };
  let spots = [], tagsHtml = '';
  const bottomEl = menu.querySelector('.lobby-bottom');
  // Low camera: zoom the stadium so the top of the field (the bottom of the stands) sits just over the players' heads
  const lowCamera = (s) => {
    const bg = menu.querySelector('.stadium-bg');
    if (!bg || !s.length) return;
    const H = window.innerHeight, k = 1.25;
    const y0 = H * (98 / 180);                                  // where the field starts in the stadium picture
    const want = Math.min(...s.map((q) => q.head)) - H * 0.02;  // a little over the tallest head
    const o = Math.max(0, Math.min(H * 2, (k * y0 - want) / (k - 1)));
    bg.style.transformOrigin = `50% ${o.toFixed(1)}px`;
    bg.style.transform = `scale(${k})`;
  };
  const chars = mountLobbyChars(menu, () => people().map(slotLook), (s) => { spots = s; lowCamera(s); renderTags(); }, () => bottomEl.getBoundingClientRect().top - 14);

  // ---- name tags over heads (rank, then name), ✔ READY, and the + spots
  function renderTags() {
    if (!spots.length) return;
    const ppl = people(), party = inParty(), p = partyNow();
    const full = p && p.members && p.members.length >= PARTY_MAX;
    const html = ppl.map((m, i) => {
      const q = spots[i];
      if (!m) {
        if (!configured || full) return '';
        return `<button type="button" class="lplus" data-i="${i}" style="left:${q.x}px;top:${q.feet - 15 * q.s}px;--s:${q.s}" title="Invite a player to your party"><b>+</b><span>INVITE</span></button>`;
      }
      const pr = lobbyFaces.get(m.id) || { display_name: '...', rank: 1 };
      const t = rankTier(pr.rank);
      const leader = party && p.leader === m.id;
      const ready = party ? m.ready : !!lobbySearch;
      const lift = (leader ? 48 : 34) * q.s;
      return `<button type="button" class="ltag ${m.id === profile.id ? 'lt-me' : ''} ${i === 1 ? 'mid' : ''}" data-id="${esc(m.id)}" style="left:${q.x}px;top:${q.feet - lift}px" ${party ? '' : 'tabindex="-1"'}>
        ${ready ? '<span class="lt-ready">✔ READY</span>' : ''}
        <span class="rank-num ${t.cls} lt-rank" title="Rank">${formatRank(pr.rank)}</span>
        <span class="lt-name">${esc(pr.display_name || pr.username || 'PLAYER')}${leader ? ' <i class="lt-lead" title="Party leader">♛</i>' : ''}</span>
      </button>`;
    }).join('');
    if (html !== tagsHtml) { tagsHtml = html; tagsEl.innerHTML = html; }   // only when something changed (keeps clicks working)
  }

  // ---- the PLAY button, mode squares and the status line
  function refresh() {
    if (!playBtn.isConnected) return;
    const p = partyNow(), party = inParty(), lead = !party || p.leader === profile.id;
    const me = party ? p.members.find((m) => m.id === profile.id) : null;
    const mode = lobbyMode();
    menu.querySelectorAll('.mode-sq[data-mode]').forEach((b) => {
      const on = b.dataset.mode === mode;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    const txt = playBtn.querySelector('.play-txt');
    let status = '';
    if (party && lead && me && me.ready) {
      const n = p.members.filter((m) => m.ready).length;
      txt.textContent = 'NOT READY';
      playBtn.classList.add('searching');
      status = `READY! ${n}/${p.members.length} READY · THE SEARCH STARTS WHEN EVERYONE IS READY · ${MODE_NAMES[mode]}`;
    } else if (party && !lead) {
      txt.textContent = me && me.ready ? 'NOT READY' : 'READY UP';
      playBtn.classList.toggle('searching', !!(me && me.ready));
      const leadName = (lobbyFaces.get(p.leader) || {}).display_name || 'THE LEADER';
      status = me && me.ready ? `READY! WAITING FOR ${String(leadName).toUpperCase()} TO START · ${MODE_NAMES[mode]}` : `${String(leadName).toUpperCase()} PICKED ${MODE_NAMES[mode]} · READY UP TO PLAY`;
    } else {
      txt.textContent = `PLAY · ${MODE_NAMES[mode]}`;
      playBtn.classList.remove('searching');
      if (party) {
        const n = p.members.filter((m) => m.ready).length;
        status = `PARTY OF ${p.members.length} · ${n}/${p.members.length} READY · YOU'RE THE LEADER: PICK A MODE, THEN PRESS PLAY TO READY UP`;
      } else status = configured ? 'PRESS + OR ☰ TO MAKE A PARTY (UP TO 3) · NOBODY FOUND IN 5 SECONDS = YOU PICK THE BOTS' : 'OFFLINE: PLAY THE COMPUTER';
    }
    statusEl.textContent = flash || status;
    statusEl.classList.toggle('err', !!flash);
    renderTags();
  }

  // ---- PLAY: solo = the black search screen. In a party PLAY / READY UP toggles your ready; once everyone
  // (the leader too) is ready, the whole party goes to the search screen (see onParty below).
  playBtn.onclick = async () => {
    if (!configured) return aiPickScreen(lobbyMode());
    const p = partyNow(), party = inParty();
    if (!party) return searchScreen(lobbyMode());
    const me = p.members.find((m) => m.id === profile.id);
    playBtn.disabled = true;
    const e = await partyCall('party_ready', { r: !(me && me.ready) });
    playBtn.disabled = false;
    if (e) say(e);
  };
  // everyone ready: the leader starts the search; members follow when the party is searching
  function maybeSearch(p) {
    if (!inParty() || !app.contains(menu) || joiningTeam || inOnlineMatch) return;
    if (p.leader === profile.id) {
      if (p.state === 'lobby' && p.members.every((m) => m.ready)) searchScreen(p.mode);
    } else if (p.state === 'queue' && (p.members.find((m) => m.id === profile.id) || {}).ready) searchScreen(p.mode, { member: true });
  }

  // ---- modes: the leader (or you, solo) picks; DYNASTY / BLOCK MINE / VS COMPUTER are solo only
  menu.querySelectorAll('.mode-sq[data-mode]').forEach((b) => b.addEventListener('click', async () => {
    const m = b.dataset.mode;
    if (inParty()) {
      if (partyNow().leader !== profile.id) return say('ONLY THE PARTY LEADER PICKS THE GAME MODE');
      if (lobbySearch) stopLobbySearch();
      const e = await partyCall('party_set_mode', { m });
      if (e) say(e);
      return;
    }
    if (lobbySearch && lobbySearch.mode !== m) stopLobbySearch();
    soloMode = m;
    localStorage.setItem('lobby-mode', m);
    refresh();
  }));
  const soloOnly = (what, go) => {
    if (!inParty()) { stopLobbySearch(); return go(); }
    lobbyConfirm(`${what} IS SOLO ONLY`, 'LEAVE YOUR PARTY FIRST TO PLAY IT.', 'LEAVE PARTY + PLAY', async () => {
      stopLobbySearch();
      const e = await partyCall('party_leave');
      if (e) return say(e);
      go();
    });
  };
  menu.querySelector('[data-go=cpu]').onclick = () => soloOnly('VS COMPUTER', () => aiPickScreen(lobbyMode()));
  menu.querySelector('[data-go=dynasty]').onclick = () => soloOnly('DYNASTY', openDynasty);
  const bmBtn = menu.querySelector('[data-go=blockmine]');
  if (bmBtn) bmBtn.onclick = () => soloOnly('BLOCK MINE', blockMineScreen);

  // ---- click a player in your party: kick / make leader / leave
  tagsEl.addEventListener('click', (e) => {
    const plus = e.target.closest('.lplus');
    if (plus) { e.stopPropagation(); openList(true); return; }
    const tag = e.target.closest('.ltag');
    if (!tag || !inParty()) return;
    e.stopPropagation();
    memberMenu(tag, tag.dataset.id);
  });
  function memberMenu(anchor, id) {
    document.querySelector('.lmenu')?.remove();
    const p = partyNow(), lead = p.leader === profile.id, mine = id === profile.id;
    const pr = lobbyFaces.get(id) || {};
    const box = document.createElement('div');
    box.className = 'lmenu';
    box.innerHTML = `<b>${esc(pr.display_name || pr.username || 'PLAYER')}</b>
      ${mine ? '<button class="btn small alt" data-a="leave">LEAVE PARTY</button>' : ''}
      ${!mine && lead ? '<button class="btn small" data-a="promote">MAKE LEADER ♛</button><button class="btn small alt" data-a="kick">KICK</button>' : ''}
      ${!mine && !lead ? '<p class="dim tiny">ONLY THE LEADER CAN KICK</p>' : ''}
      <button class="btn small ghost" data-a="x">CLOSE</button>`;
    const r = anchor.getBoundingClientRect();
    box.style.left = `${r.left + r.width / 2}px`; box.style.top = `${r.top - 8}px`;
    document.body.appendChild(box);
    box.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const a = ev.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      box.remove();
      if (a === 'x') return;
      stopLobbySearch();
      const err = a === 'leave' ? await partyCall('party_leave') : await partyCall(a === 'kick' ? 'party_kick' : 'party_promote', { uid: id });
      if (err) say(err);
    });
  }
  const closeMenus = () => document.querySelector('.lmenu')?.remove();
  document.addEventListener('click', closeMenus);

  // ---- ☰ who's online: INVITE (party) / VS / WATCH
  const wrap = menu.querySelector('.online-wrap');
  let listOpen = false, inviting = false;
  const listBox = wrap ? wrap.querySelector('.online-list') : null;
  const renderList = (list) => {
    if (!wrap) return;
    const ghost = isHidden();
    wrap.classList.toggle('ghosted', ghost);
    wrap.querySelector('.online-n').textContent = String(Math.max(1, list.length + (ghost ? 1 : 0)));
    if (!listOpen) return;
    const p = partyNow(), mates = new Set(p && p.members ? p.members.map((m) => m.id) : []);
    const full = mates.size >= PARTY_MAX;
    listBox.innerHTML = `<div class="online-head">${inviting ? 'INVITE TO YOUR PARTY' : 'PLAYERS ONLINE'} · ${Math.max(1, list.length)}</div>
      <button type="button" class="btn small ${ghost ? '' : 'ghost'} appear-off" title="Hide from this list. Nobody can send you party invites or VS requests. You can still invite and VS others.">👻 APPEAR OFFLINE: ${ghost ? 'ON' : 'OFF'}</button>
      ${ghost ? '<p class="dim tiny">YOU\'RE HIDDEN. NO INVITES OR VS REQUESTS CAN REACH YOU.</p>' : ''}
      ${list.length ? list.map((o) => {
        const me = o.id === profile.id, busy = o.status === 'game', mate = mates.has(o.id);
        const watch = busy && !me && canWatch(o);
        const gm = busy ? MODE_NAMES[statusMode(o)] : '';
        return `<div class="op lop ${me ? 'me' : ''}" data-u="${esc(o.username)}" data-id="${esc(o.id)}">
          <i class="online-dot ${busy ? 'busy' : ''}"></i>
          <span class="op-name">${esc(o.username)}${potpTags(o.id)}${busy ? `<span class="op-mode m-${statusMode(o)}">IN GAME${gm ? ' · ' + gm : ''}</span>` : ''}</span>
          ${me ? '<span class="op-tag">YOU</span>' : mate ? '<span class="op-tag in-party">IN PARTY</span>'
            : busy ? (watch ? '<button class="btn small ghost op-act" data-a="watch">👁 WATCH</button>' : '')
            : `${full ? '' : '<button class="btn small op-act" data-a="invite">+ INVITE</button>'}<button class="btn small alt op-act" data-a="vs">⚔ VS</button>`}
        </div>`;
      }).join('') : '<p class="dim small">CONNECTING...</p>'}
      <p class="dim tiny">+ INVITE = SAME TEAM (UP TO 3). ⚔ VS = A RANKED GAME AGAINST THEM${inParty() ? ' (YOUR PARTY VS THEIRS)' : ''}.</p>`;
  };
  function openList(invite = false) {
    if (!wrap) return;
    listOpen = true; inviting = invite;
    listBox.classList.remove('hidden');
    wrap.querySelector('.online-btn').setAttribute('aria-expanded', 'true');
    renderList(onlinePlayers());
  }
  const closeList = () => {
    if (!wrap || !listOpen) return;
    listOpen = false;
    listBox.classList.add('hidden');
    wrap.querySelector('.online-btn').setAttribute('aria-expanded', 'false');
  };
  let offOnline = () => {};
  if (wrap) {
    wrap.querySelector('.online-btn').onclick = (e) => { e.stopPropagation(); if (listOpen) closeList(); else openList(false); };
    listBox.addEventListener('click', async (e) => {
      e.stopPropagation();
      const ao = e.target.closest('.appear-off');
      if (ao) {
        ao.disabled = true;
        const err = await setAppearOffline(!isHidden());
        if (err) { ao.disabled = false; say(err); return; }
        say(isHidden() ? 'YOU APPEAR OFFLINE · NO INVITES OR VS REQUESTS' : 'YOU\'RE ONLINE AGAIN');
        renderList(onlinePlayers());
        return;
      }
      const btn = e.target.closest('.op-act');
      if (!btn) return;
      const row = btn.closest('.op');
      if (btn.dataset.a === 'watch') { stopLobbySearch(); return watchPlayer(row.dataset.id); }
      if (btn.dataset.a === 'vs') {
        if (inParty() && partyNow().leader !== profile.id) return say('ONLY YOUR PARTY LEADER CAN VS');
        stopLobbySearch();
        return challengeScreen(row.dataset.u, true);
      }
      btn.disabled = true;
      const err = await partyCall('party_invite', { target: row.dataset.id });
      if (err) { btn.disabled = false; say(err); return; }
      btn.textContent = 'INVITED ✔';
      say(`INVITE SENT TO ${String(row.dataset.u).toUpperCase()} · THEY HAVE ${INVITE_SECONDS} SECONDS TO JOIN`);
    });
    document.addEventListener('click', closeList);
    offOnline = onOnlineChange(renderList);
    const offHide = onHiddenChange(() => renderList(onlinePlayers()));
    const off0 = offOnline; offOnline = () => { off0(); offHide(); };
  }

  // ---- chat: GLOBAL, plus a PARTY tab while you're in a party
  let chat = null, pchat = null, pchatId = null, tab = 'global';
  const chatBox = menu.querySelector('.lobby-chatbox');
  const showTab = (t) => {
    tab = t;
    chatBox.querySelectorAll('.ctab').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    if (chat) chat.el.classList.toggle('hidden', t !== 'global');
    if (pchat) pchat.el.classList.toggle('hidden', t !== 'party');
  };
  if (chatBox) {
    chat = mountChat(chatBox, { sb, channel: 'global', title: 'GLOBAL CHAT', me: () => profile, onNotice: (m) => onChatNotice(m, chat) });
    chat.el = chatBox.lastElementChild;
    chatBox.querySelectorAll('.ctab').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });
  }
  function syncPartyChat(p) {
    if (!chatBox) return;
    const id = p && p.members && p.members.length > 1 ? p.id : null;
    if (id === pchatId) return;
    if (pchat) { pchat.destroy(); pchat = null; }
    pchatId = id;
    chatBox.querySelector('.chat-tabs').classList.toggle('hidden', !id);
    if (id) {
      pchat = mountChat(chatBox, { sb, channel: `party-${id}`, title: 'PARTY CHAT', me: () => profile, onNotice: (m) => onChatNotice(m, pchat) });
      pchat.el = chatBox.lastElementChild;
    }
    showTab(id ? tab : 'global');
  }

  // ---- party changes: faces, tags, chat tab, auto-join
  let lastIds = '';
  async function loadFaces(p) {
    const ids = p && p.members ? p.members.map((m) => m.id) : [profile.id];
    const key = ids.join();
    if (key === lastIds) return;
    lastIds = key;
    const need = ids.filter((id) => id !== profile.id);
    if (need.length) {
      const { data } = await sb.from('profiles').select('*').in('id', need);
      (data || []).forEach((pr) => lobbyFaces.set(pr.id, pr));
    }
    refresh();
  }
  // the big LEAVE PARTY button over PLAY (only while you're in a party)
  const leaveBtn = menu.querySelector('.leave-party');
  const syncLeave = () => {
    const hide = !inParty();
    if (leaveBtn.classList.contains('hidden') === hide) return;
    leaveBtn.classList.toggle('hidden', hide);
    chars.relayout();   // PLAY moved up or down: the players stand just above it
  };
  leaveBtn.onclick = async () => {
    leaveBtn.disabled = true;
    stopLobbySearch();
    const err = await partyCall('party_leave');
    leaveBtn.disabled = false;
    if (err) say(err); else { say('YOU LEFT THE PARTY'); syncLeave(); }
  };
  syncLeave();
  const offParty = onParty((p) => {
    syncLeave();
    if (!app.contains(menu)) return;
    if (configured) loadFaces(p);
    syncPartyChat(p);
    refresh();
    partyAutoJoin(p);
    if (configured && p) maybeSearch(p);
  });
  if (lobbyNotice) { say(lobbyNotice); lobbyNotice = ''; }
  // ranks and looks of the party, now and then
  const faceTimer = setInterval(() => { lastIds = ''; loadFaces(partyNow()); }, 30000);
  const tick = setInterval(refresh, 1000);
  if (configured) refreshParty();

  // ---- side buttons
  const stopPass = mountPassPanel(menu, configured ? {
    load: async () => {
      const { data, error } = await sb.from('xmas_presents').select('slot, prize').eq('user_id', profile.id).eq('yr', presentsYear());
      return error ? null : data || [];
    },
    open: async (n) => {
      const { data, error } = await sb.rpc('open_present', { which: n });
      if (error) return { error: /open_present/.test(error.message) ? 'RE-RUN supabase/schema.sql TO OPEN PRESENTS' : error.message.toUpperCase() };
      return data;
    },
    onOpened: (r) => {
      if (r.total != null) {
        profile = { ...profile, gold: r.total };
        const g = app.querySelector('.menu .pc-gold');
        if (g) g.innerHTML = lobbyGold(r.total);
      }
      if (r.prize === 'santa' || r.prize === 'ball_xmas') toast(`<div><b>${ITEM_INFO[r.prize].name}!</b><br>IT'S IN YOUR INVENTORY.</div>`);
    },
  } : null);
  const leave = (fn) => () => { stopLobbySearch(); fn(); };
  menu.querySelector('[data-go=settings]').onclick = leave(settingsScreen);
  menu.querySelector('[data-go=shop]').onclick = leave(shopScreen);
  menu.querySelector('[data-go=inventory]').onclick = leave(inventoryScreen);
  const upBtn = menu.querySelector('[data-go=updates]');
  const openUpdates = (onClose) => { showUpdates(onClose); upBtn.querySelector('.new-dot')?.remove(); };
  upBtn.onclick = () => openUpdates();
  menu.querySelector('[data-go=suggest]').onclick = leave(suggestScreen);
  menu.querySelector('[data-go=vote]').onclick = leave(votingScreen);
  menu.querySelector('[data-go=badges]').onclick = leave(badgesScreen);
  menu.querySelector('[data-go=quests]').onclick = leave(questsScreen);
  const lbBtn = menu.querySelector('[data-go=leaderboard]');
  if (lbBtn) lbBtn.onclick = leave(leaderboardScreen);
  const passBtn = menu.querySelector('[data-go=pass]');
  if (passBtn) passBtn.onclick = () => menu.classList.toggle('show-pass');
  const admin = menu.querySelector('[data-go=admin]');
  if (admin) admin.onclick = leave(() => go('/admin'));
  const lo = menu.querySelector('[data-go=logout]');
  if (lo) lo.onclick = async () => { stopLobbySearch(); if (inParty()) await partyCall('party_leave'); logOut(); };

  current = () => {
    stopLobbySearch();
    stopStadium(); chars.stop(); stopPass(); offOnline(); offParty();
    clearInterval(faceTimer); clearInterval(tick); clearTimeout(flashT);
    document.removeEventListener('click', closeList); document.removeEventListener('click', closeMenus);
    closeMenus();
    if (chat) chat.destroy();
    if (pchat) pchat.destroy();
  };
  refresh();

  if (configured) {
    // Christmas pass: pop up what the last wins unlocked; red dot on INVENTORY when there's something to do there
    announceRewards(profile);
    loadOwned().then((owned) => {
      const inv = menu.querySelector('[data-go=inventory]');
      if (inv && inventoryAlert(profile, owned) && !inv.querySelector('.new-dot')) inv.insertAdjacentHTML('beforeend', '<i class="new-dot" title="Something new to equip or upgrade"></i>');
    });
    claimWinBadges().then(syncBadgeRewards);
    // a dot on QUESTS when there's something to claim or a crate to open
    sb.rpc('my_quests').then(({ data }) => {
      const b = menu.querySelector('[data-go=quests]');
      if (b && data && questsReady(data)) b.insertAdjacentHTML('beforeend', '<i class="new-dot" title="Rewards ready"></i>');
    }, () => {});
    loadPotp();
  }
  // New players get the tutorial first (it covers everything the popups would). Otherwise popups,
  // one after another: what's new (once per update), votes you haven't answered (each time you
  // open the game), messages from the admin, then why you were warned
  if (tutorialPending()) tutorialIntro();
  else (async () => {
    if (hasNewUpdates() && !document.querySelector('.duel-pop')) await new Promise((res) => openUpdates(res));
    if (!configured || !app.querySelector('.menu')) return;
    await votePopups();
    await adminMessagesPopup();
    await adminAlertPopup();
    showMuteNotice();
  })();
  if (configured) {
    openPolls().then((ps) => {
      const vb = app.querySelector('.menu [data-go=vote]');
      if (ps.some((p) => p.mine == null) && vb && !vb.querySelector('.new-dot')) vb.insertAdjacentHTML('beforeend', '<i class="new-dot" title="A vote you haven\'t answered"></i>');
    }, () => {});
    // A message from the admin while you're on the menu pops up right away
    const inbox = sb.channel(`admin-msg-${profile.id}-${Math.random().toString(36).slice(2, 7)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_messages', filter: `user_id=eq.${profile.id}` }, () => adminMessagesPopup())
      .subscribe();
    const prev = current;
    current = () => { prev && prev(); sb.removeChannel(inbox); };
  }
  if (admin) sb.rpc('admin_new_flags').then(({ data }) => { if (data > 0 && admin.isConnected) admin.insertAdjacentHTML('beforeend', `<i class="flag-count">${data}</i>`); }, () => {});
}

// A small yes / cancel box over the lobby
function lobbyConfirm(title, text, yesLabel, onYes) {
  const pop = document.createElement('div');
  pop.className = 'duel-pop';
  pop.innerHTML = `<div class="duel-card" role="dialog" aria-modal="true"><h2 class="duel-title">${esc(title)}</h2>
    <p class="duel-text">${esc(text)}</p>
    <div class="row"><button class="btn yes">${esc(yesLabel)}</button><button class="btn ghost no">CANCEL</button></div></div>`;
  document.body.appendChild(pop);
  pop.querySelector('.yes').onclick = () => { pop.remove(); onYes(); };
  pop.querySelector('.no').onclick = () => pop.remove();
  pop.querySelector('.no').focus();
}

// LEADERBOARD (left side of the lobby): the global top 10 + players of the day / week / month
function leaderboardScreen() {
  setScreen(`
    <div class="screen center lb-screen">
      <div class="card lb-card">
        <h2>${pxIcon('trophy')} LEADERBOARD</h2>
        <section class="leaderboard"><h3>GLOBAL TOP 10</h3><ol class="lb-list"><li class="dim">LOADING...</li></ol></section>
        <section class="leaderboard potp"><h3>★ PLAYERS OF THE DAY · WEEK · MONTH</h3><div class="potp-grid"><p class="dim small">LOADING...</p></div></section>
        <div class="row"><button class="btn ghost back">BACK</button></div>
      </div>
    </div>`);
  app.querySelector('.back').onclick = () => menuScreen();
  loadPotp().then(() => { renderPotp(app.querySelector('.potp-grid')); renderLeaderboard(app.querySelector('.lb-list')); });
}

// ------------------------------------------------------------------ party games
// Everyone in a party game: the host (team A's leader) runs it, everyone else sends their keys
async function joinTeam(mid) {
  if (joiningTeam) return;
  joiningTeam = true;
  try {
    const { data: m, error } = await sb.from('team_matches').select('*').eq('id', mid).single();
    if (error || !m) { leftMids.add(mid); alertScreen('COULD NOT JOIN THE PARTY GAME'); return; }
    if (m.status !== 'active') { leftMids.add(mid); return; }
    leftMids.add(mid);
    stopLobbySearch(false);
    const ids = [...m.a_ids, ...m.b_ids];
    const { data: profs } = await sb.from('profiles').select('*').in('id', ids);
    const byId = new Map((profs || []).map((p) => [p.id, p]));
    byId.set(profile.id, byId.get(profile.id) || profile);
    const medalOf = await medalLookup();
    const look = (id) => (byId.get(id) ? teamOf(byId.get(id), medalOf(id)) : { id, name: 'PLAYER', color: 'red' });
    const hostP = look(m.a_ids[0]);
    const guestP = m.b_ids.length ? look(m.b_ids[0])
      : { id: 'cpu', name: `${String(m.level || 'hard').toUpperCase()} BOTS`, color: cpuColorFor(hostP.color), emotes: ['spike', 'flex', 'griddy', 'reindeer'] };
    // team names: the leader's name, + how many teammates
    const tag = (t, n) => ({ ...t, name: n > 1 ? `${t.name} +${n - 1}` : t.name });
    const gameMode = MODE_NAMES[m.mode] ? m.mode : 'full';
    setScreen('<div class="game-root"></div>', 'black');
    const root = app.querySelector('.game-root');
    const h = startMatch(root, {
      mode: 'team', sb, team: { mid, a: m.a_ids, b: m.b_ids, kind: m.kind, level: m.level || 'hard' },
      me: teamOf(profile, medalOf(profile.id)), hostP: tag(hostP, m.a_ids.length), guestP: m.b_ids.length ? tag(guestP, m.b_ids.length) : guestP, gameMode,
      onStats: (r) => { claimBadges(badgesFromGame({ ...r, online: true })); reportQuestGame(r, false); },
      chat: { sb, channel: mid, title: 'GAME CHAT', me: () => profile, onNotice: (x, c) => onChatNotice(x, c, false) },
      onExit: () => { current = null; leftMatch(); menuScreen(); },
    });
    inOnlineMatch = true;
    setMyStatus('game', { mode: gameMode, party: true, vs: [hostP.name, guestP.name] });
    const leftMatch = () => { inOnlineMatch = false; setMyStatus('menu'); refreshParty(); };
    current = () => { h.cleanup(); leftMatch(); };
    window.__match = h;
  } finally { joiningTeam = false; }
}

// A match id that could be a party game or a 1v1
async function joinAny(mid) {
  const { data } = await sb.from('team_matches').select('id').eq('id', mid).maybeSingle();
  return data ? joinTeam(mid) : joinMatch(mid);
}

// ------------------------------------------------------------------ game modes
const MODE_NAMES = { full: 'FULL GAME', ot: 'OT SHOWDOWN', chaos: 'WEATHER CHAOS' };
const MODE_INFO = {
  full: 'A NORMAL GAME: 4 QUARTERS.',
  ot: 'OVERTIME ONLY: BOTH TEAMS GET THE BALL, THEN NEXT SCORE WINS.',
  chaos: 'A NORMAL GAME, BUT THE WEATHER WHEEL HAS 50+ WILD WEATHERS.',
};
// What a player in a game is playing (from their online status)
const statusMode = (p) => (p.bot ? (p.bot.mode || (p.bot.ot ? 'ot' : 'full')) : p.mode);

// ------------------------------------------------------------------ who's online (menu, top left)
function onlineRows(list, { compact = false } = {}) {
  if (!list.length) return '<p class="dim small">CONNECTING...</p>';
  return list.map((p) => {
    const me = p.id === profile.id;
    const busy = p.status === 'game';
    const watch = busy && !me && canWatch(p);
    const gm = busy ? MODE_NAMES[statusMode(p)] : '';
    const showName = p.name && String(p.name).toLowerCase() !== String(p.username).toLowerCase();
    return `<button type="button" class="op ${me ? 'me' : ''} ${watch ? 'can-watch' : ''}" data-u="${esc(p.username)}" data-id="${esc(p.id)}" ${me || (busy && !watch) ? 'disabled' : ''}
        title="${me ? 'You' : busy ? `${watch ? 'Watch' : 'In'} a game${gm ? ` (${gm.toLowerCase()}${p.bot ? ' vs a bot' : ''})` : ''}` : 'Challenge ' + esc(p.username)}">
      <i class="online-dot ${busy ? 'busy' : ''}"></i>
      <span class="op-name">${esc(p.username)}${showName && !compact ? ` <span class="dim">(${esc(p.name)})</span>` : ''}${potpTags(p.id)}</span>
      <span class="op-tag">${me ? 'YOU' : busy ? `${watch ? '👁 WATCH' : 'IN GAME'}${gm ? `<span class="op-mode m-${statusMode(p)}">${gm}</span>` : ''}` : '⚔ CHALLENGE'}</span>
    </button>`;
  }).join('');
}

// Watching other players: anyone in an online game (status.mid) or a game vs the computer / dynasty (status.bot.ch)
const canWatch = (p) => configured && p && p.status === 'game' && (!!p.mid || !!(p.bot && p.bot.ch));
function watchPlayer(id) {
  const p = onlinePlayers().find((x) => x.id === id);
  if (!canWatch(p) || p.id === profile.id) return;
  const match = p.mid
    ? { id: p.mid, p1_name: (p.vs && p.vs[0]) || p.username, p2_name: (p.vs && p.vs[1]) || 'OPPONENT' }
    : { id: p.bot.ch, channel: p.bot.ch, p1_name: p.name || p.username, p2_name: `CPU · ${String(p.bot.level || 'easy').toUpperCase()}` };
  if (current) { current(); current = null; }
  setScreen('<div class="game-root"></div>', 'black');
  const h = watchMatch(app.querySelector('.game-root'), { sb, match, admin: isAdmin(), me: profile, backLabel: 'BACK TO MENU', onExit: () => { current = null; menuScreen(); } });
  current = h.cleanup;
}

// ------------------------------------------------------------------ challenge a friend
let chMode = 'full'; // the last game mode picked for a challenge
function challengeScreen(prefill = '', sendNow = false) {
  setScreen(`
    <div class="screen center">
      <div class="card challenge">
        <h2>⚔ CHALLENGE A FRIEND</h2>
        <p class="dim small">TYPE THEIR USERNAME. THEY GET ${CHALLENGE_SECONDS} SECONDS TO SAY YES.</p>
        <form class="ch-form">
          <label>USERNAME<input name="u" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(prefill)}"></label>
          <p class="label">GAME MODE</p>
          <div class="ch-modes" role="radiogroup" aria-label="Game mode">
            ${['full', 'ot', 'chaos'].map((m) => `<button type="button" class="ch-mode m-${m} ${m === chMode ? 'on' : ''}" data-m="${m}" role="radio" aria-checked="${m === chMode}">${MODE_NAMES[m]}</button>`).join('')}
          </div>
          <p class="dim tiny ch-mode-info">${MODE_INFO[chMode]}</p>
          <div class="row">
            <button class="btn alt send" type="submit">SEND CHALLENGE</button>
            <button class="btn ghost back" type="button">BACK</button>
          </div>
        </form>
        <div class="ch-wait hidden">
          <p class="ch-status"></p>
          <div class="duel-timer"><i></i></div>
          <div class="row"><button class="btn ghost cancel" type="button">CANCEL</button></div>
        </div>
        <p class="err"></p>
        <div class="ch-rewards small">
          <b>WIN = ALL THE REWARDS OF A RANKED GAME:</b> YOU TAKE RANK FROM THEM AND GET 10 GOLD.
          <span class="dim">ONLY YOUR FIRST 3 WINS AGAINST THE SAME PLAYER EACH DAY GIVE REWARDS. LOSING COSTS RANK TOO.</span>
        </div>
        <div class="ch-online"><p class="label">ONLINE NOW</p><div class="ch-online-list"></div></div>
      </div>
    </div>`);
  const form = app.querySelector('.ch-form');
  const input = form.u;
  form.querySelectorAll('.ch-mode').forEach((b) => b.addEventListener('click', () => {
    chMode = b.dataset.m;
    form.querySelectorAll('.ch-mode').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
    form.querySelector('.ch-mode-info').textContent = MODE_INFO[chMode];
  }));
  const err = app.querySelector('.err');
  const wait = app.querySelector('.ch-wait');
  const status = app.querySelector('.ch-status');
  const bar = app.querySelector('.ch-wait .duel-timer i');
  const olist = app.querySelector('.ch-online-list');
  let cid = null, poll = null, tick = null, rt = null, done = false;

  const stopWaiting = () => {
    clearInterval(poll); clearInterval(tick);
    if (rt) { sb.removeChannel(rt); rt = null; }
  };
  const backToForm = (msg) => {
    stopWaiting();
    cid = null;
    wait.classList.add('hidden');
    form.classList.remove('hidden');
    err.textContent = msg || '';
  };
  const handle = async (c) => {
    if (!c || done || c.id !== cid) return;
    if (c.status === 'accepted' && (c.match_id || c.team_mid)) {
      done = true; stopWaiting();
      status.textContent = `${c.to_name.toUpperCase()} SAID YES! STARTING...`;
      if (c.team_mid) await joinTeam(c.team_mid); else await joinMatch(c.match_id);
    } else if (c.status === 'declined') backToForm(`${c.to_name.toUpperCase()} SAID NO.`);
    else if (c.status === 'cancelled') backToForm('CHALLENGE CANCELLED.');
  };
  const send = async () => {
    const name = input.value.trim();
    err.textContent = '';
    if (!name) { err.textContent = 'TYPE A USERNAME'; return; }
    const btn = form.querySelector('.send');
    btn.disabled = true;
    const { data, error } = await sb.rpc('send_challenge', { target: name, gmode: chMode });
    btn.disabled = false;
    if (error) { err.textContent = /send_challenge/.test(error.message) ? 'RE-RUN supabase/schema.sql TO PICK GAME MODES IN CHALLENGES.' : error.message.toUpperCase(); return; }
    cid = data;
    form.classList.add('hidden');
    wait.classList.remove('hidden');
    status.textContent = `WAITING FOR ${name.toUpperCase()} TO ANSWER... (${MODE_NAMES[chMode]})`;
    const end = Date.now() + CHALLENGE_SECONDS * 1000;
    tick = setInterval(() => {
      const left = end - Date.now();
      bar.style.width = `${Math.max(0, (left / (CHALLENGE_SECONDS * 1000)) * 100)}%`;
      if (left <= -2000 && cid) {
        const old = cid;
        backToForm(`NO ANSWER FROM ${name.toUpperCase()}.`);
        sb.rpc('cancel_challenge', { cid: old }).then(() => {}, () => {});
      }
    }, 100);
    rt = sb.channel(`challenge-${cid}`);
    rt.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'challenges', filter: `id=eq.${cid}` }, (p) => handle(p.new));
    rt.subscribe();
    const mine = cid;
    poll = setInterval(async () => {
      const { data: c } = await sb.from('challenges').select('*').eq('id', mine).single();
      handle(c);
    }, 1500);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
  app.querySelector('.back').onclick = () => menuScreen();
  app.querySelector('.cancel').onclick = () => {
    const old = cid;
    backToForm('');
    if (old) sb.rpc('cancel_challenge', { cid: old }).then(() => {}, () => {});
  };
  olist.addEventListener('click', (e) => {
    const row = e.target.closest('.op');
    if (!row || row.disabled || cid) return;
    if (row.classList.contains('can-watch')) { watchPlayer(row.dataset.id); return; }
    input.value = row.dataset.u;
    send();
  });
  const off = onOnlineChange((list) => { olist.innerHTML = onlineRows(list, { compact: true }); });
  current = () => {
    off(); stopWaiting();
    if (cid && !done) sb.rpc('cancel_challenge', { cid }).then(() => {}, () => {});
  };
  if (sendNow && prefill) send(); else input.focus();
}

// ------------------------------------------------------------------ badges
// Earned badges (ids). Loaded from the database; game feats are checked when a game ends.
let myBadges = null;
async function loadBadges() {
  if (!configured) return new Set();
  const { data, error } = await sb.from('badges').select('badge').eq('user_id', profile.id);
  myBadges = new Set(error ? [] : (data || []).map((r) => r.badge));
  return myBadges;
}
const crateText = (n) => `${n} QUEST CRATE${n === 1 ? '' : 'S'}`;
const badgeReward = (b) => (b.gold ? `${b.gold} GOLD` : b.crates ? crateText(b.crates) : badgeItemName(b.item));
// Badges whose claim didn't go through (no connection, the game closed...) are kept here and tried again
const PENDING_KEY = () => 'sbr_badges_' + (profile && profile.id);
const pendingBadges = () => { try { return JSON.parse(localStorage.getItem(PENDING_KEY()) || '[]'); } catch { return []; } };
const setPending = (ids) => { try { if (ids.length) localStorage.setItem(PENDING_KEY(), JSON.stringify(ids)); else localStorage.removeItem(PENDING_KEY()); } catch { /* private mode */ } };
// Claim the badges you just earned (one popup each). Unknown/already-earned ones are skipped.
async function claimBadges(ids) {
  if (!configured) return;
  ids = [...new Set([...pendingBadges(), ...ids])];
  if (!ids.length) return;
  const have = await loadBadges();
  const retry = [];
  for (const id of ids) {
    if (have.has(id) || !BADGES.find((b) => b.id === id)) continue;
    const { data, error } = await sb.rpc('claim_badge', { bid: id });
    if (error) {
      // a network hiccup: try again next time. Rule errors (not earned, already have it) are final.
      if (!/WIN|ALREADY|NO SUCH|BANNED|QUESTS/i.test(error.message || '')) retry.push(id);
      continue;
    }
    have.add(id);
    if (data && data.gold != null) profile = { ...profile, gold: data.gold };
    showBadgeToast(BADGES.find((b) => b.id === id), data);
  }
  setPending(retry);
}
// Gives back any badge item you earned but are missing (shows a popup for each one)
async function syncBadgeRewards() {
  if (!configured) return;
  const { data, error } = await sb.rpc('sync_badge_rewards');
  if (error || !Array.isArray(data)) return;
  for (const it of data) {
    const b = BADGES.find((x) => x.item === it);
    if (b) showBadgeToast({ ...b, name: b.name + ' (REWARD RESTORED)' }, { item: it });
  }
}
function showBadgeToast(b, data) {
  const el = document.createElement('div');
  el.className = 'badge-toast';
  el.innerHTML = `<i class="badge-ic t-${b.tier}">★</i><div><b>BADGE EARNED: ${esc(b.name)}</b><span>${esc(b.desc)}</span>
    <span class="hi">+ ${esc(data && data.extra ? `${data.extra} GOLD (YOU ALREADY HAD IT)` : badgeReward(b))}</span>
    ${b.item && !(data && data.extra) ? '<span class="dim">EQUIP IT IN YOUR INVENTORY</span>' : ''}</div>`;
  const stack = document.querySelector('.badge-toasts') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'badge-toasts' }));
  stack.appendChild(el);
  setTimeout(() => el.classList.add('out'), 5200);
  setTimeout(() => el.remove(), 5800);
}
// Which badges a finished game earned. Easy-computer games only count for the beginner badges.
function badgesFromGame(r) {
  const st = r.stats || {};
  const won = r.mine > r.theirs;
  const hit = {
    first_td: st.tds >= 1, celebrate: st.celebrated >= 1, two_pt: st.twoPt >= 1, hurdle: st.hurdled >= 1,
    pick6: st.pick6 >= 1, chaos_win: won && r.mode === 'chaos', long_fg: st.fgLong >= 50, hat_trick: st.tds >= 3,
    shutout: won && r.theirs === 0, comeback: won && st.maxBehind >= 14, td99: st.longTd >= 99,
    nail_biter: won && r.mine - r.theirs <= 3, spin_cycle: st.spins >= 3, leapfrog: st.hurdled >= 3,
    ballhawk: st.ints >= 2, automatic: st.fgs >= 3, blowout: won && r.mine - r.theirs >= 28,
    fifty: r.mine >= 50, five_tds: st.tds >= 5,
  };
  const easy = !r.online && r.level === 'easy';
  return Object.keys(hit).filter((k) => hit[k] && (!easy || BEGINNER_BADGES.includes(k)));
}
// Wins are counted by the database, so these badges are checked whenever the menu opens
function claimWinBadges() {
  const w = Number(profile.wins) || 0;
  return claimBadges([...(w >= 1 ? ['first_win'] : []), ...(w >= 10 ? ['ten_wins'] : [])]);
}

async function badgesScreen() {
  const have = configured ? await loadBadges() : new Set();
  const tierName = { easy: 'EASY', medium: 'MEDIUM', hard: 'HARD' };
  setScreen(`
    <div class="screen center">
      <div class="card badges">
        <div class="card-head"><h2>BADGES</h2><span class="dim small">${have.size}/${BADGES.length}</span></div>
        <p class="dim tiny">EVERY BADGE GIVES ONE REWARD: GOLD, QUEST CRATES, OR FOR SOME HARD ONES AN ITEM YOU CAN ONLY GET THERE.
          THE QUEST BADGES COME FROM DOING QUESTS.
          GAME BADGES COUNT IN ONLINE GAMES AND VS THE MEDIUM OR HARD COMPUTER (THE BEGINNER ONES ALSO VS EASY).</p>
        ${configured ? '' : '<p class="err">BADGES NEED ONLINE MODE.</p>'}
        <div class="badge-list">
          ${BADGES.map((b) => `<div class="badge-row ${have.has(b.id) ? 'got' : ''}">
            <i class="badge-ic t-${b.tier}">${have.has(b.id) ? '★' : '☆'}</i>
            <div class="badge-txt"><b>${esc(b.name)}</b><span>${esc(b.desc)}</span></div>
            <div class="badge-prize"><span class="tier t-${b.tier}">${tierName[b.tier]}</span><span class="${b.item ? 'hi' : ''}">${esc(badgeReward(b))}</span>${have.has(b.id) ? '<span class="owned-tag">EARNED</span>' : ''}</div>
          </div>`).join('')}
        </div>
        <div class="row"><button class="btn ghost back">BACK</button></div>
      </div>
    </div>`);
  app.querySelector('.back').onclick = () => menuScreen();
}

// ------------------------------------------------------------------ quests
// Daily + weekly quests, quest crates and milestones (all checked and paid by the database)
const questsReady = (d) => [...(d.day || []), ...(d.week || [])].some((x) => !x.claimed && x.progress >= x.goal)
  || d.crates > 0 || MILESTONES.some((m) => m.tiers.some((t, i) => (Number((d.totals || {})[m.track]) || 0) >= t.goal && !(d.milestones || []).includes(`${m.track}:${i + 1}`)));
const prizeText = (p) => [p.gold ? `${p.gold} GOLD` : '', p.crates ? crateText(p.crates) : '', p.item ? `${badgeItemName(p.item)} (QUEST ONLY)` : ''].filter(Boolean).join(' + ');
function timeLeft(ts) {
  const m = Math.max(0, Math.round((new Date(ts) - Date.now()) / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}D ${h}H` : `${h}H ${m % 60}M`;
}
function questToast(title, line, extra = '') {
  const el = document.createElement('div');
  el.className = 'badge-toast q-toast';
  el.innerHTML = `<i class="badge-ic">!</i><div><b>${esc(title)}</b><span>${esc(line)}</span>${extra ? `<span class="hi">${esc(extra)}</span>` : ''}</div>`;
  const stack = document.querySelector('.badge-toasts') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'badge-toasts' }));
  stack.appendChild(el);
  setTimeout(() => el.classList.add('out'), 5200);
  setTimeout(() => el.remove(), 5800);
}
const badgeToasts = (list) => (list || []).forEach((b) => { const def = BADGES.find((x) => x.id === b.badge); if (def) showBadgeToast(def, b); });

// A game ended: send what you did to your quests (wins vs the easy computer don't count)
async function reportQuestGame(r, easy) {
  if (!configured || !profile) return;
  const st = r.stats || {}, won = r.mine > r.theirs;
  const game = {
    wins: won && !easy ? 1 : 0, shutouts: won && !easy && r.theirs === 0 ? 1 : 0, points: r.mine || 0,
    tds: st.tds || 0, hurdled: st.hurdled || 0, spins: st.spins || 0, celebrated: st.celebrated || 0,
    fgs: st.fgs || 0, ints: st.ints || 0, twoPt: st.twoPt || 0,
  };
  const { data, error } = await sb.rpc('record_quest_game', { st: game });
  if (error || !data) return;
  for (const per of ['day', 'week']) {
    for (const x of data[per] || []) {
      const add = x.stat === 'games' ? 1 : game[x.stat] || 0;
      if (add > 0 && !x.claimed && x.progress >= x.goal && x.progress - add < x.goal) {
        questToast(`${per === 'day' ? 'DAILY' : 'WEEKLY'} QUEST DONE!`, QUESTS[x.qid] || x.qid, 'CLAIM IT IN QUESTS');
      }
    }
  }
}

async function questsScreen() {
  if (!configured) {
    setScreen(`<div class="screen center"><div class="card quests"><h2>QUESTS</h2><p class="err">QUESTS NEED ONLINE MODE.</p>
      <div class="row"><button class="btn ghost back">BACK</button></div></div></div>`);
    app.querySelector('.back').onclick = () => menuScreen();
    return;
  }
  const { data, error } = await sb.rpc('my_quests');
  if (error || !data) {
    setScreen(`<div class="screen center"><div class="card quests"><h2>QUESTS</h2>
      <p class="err">${/my_quests/.test(error?.message || '') ? "QUESTS AREN'T SET UP YET. RE-RUN supabase/schema.sql." : esc((error?.message || 'COULD NOT LOAD QUESTS').toUpperCase())}</p>
      <div class="row"><button class="btn ghost back">BACK</button></div></div></div>`);
    app.querySelector('.back').onclick = () => menuScreen();
    return;
  }
  renderQuests(data);
}
function renderQuests(data) {
  const totals = data.totals || {}, got = new Set(data.milestones || []);
  const qRow = (per, x) => {
    const done = x.progress >= x.goal, pct = Math.min(100, Math.round((x.progress / x.goal) * 100));
    return `<div class="q-row ${x.claimed ? 'claimed' : done ? 'done' : ''}">
      <div class="q-txt"><b>${esc(QUESTS[x.qid] || x.qid)}</b>
        <div class="q-bar"><i style="width:${pct}%"></i></div><span>${Math.min(x.progress, x.goal)} / ${x.goal}</span></div>
      <div class="q-prize"><span class="hi">${prizeText(x)}</span>
        ${x.claimed ? '<span class="owned-tag">CLAIMED</span>' : done ? `<button class="btn small q-claim" data-per="${per}" data-s="${x.slot}">CLAIM</button>` : ''}</div>
    </div>`;
  };
  const sweep = (data.day || []).every((x) => x.claimed);
  const mRow = (m) => {
    const have = Number(totals[m.track]) || 0;
    const next = m.tiers.findIndex((t, i) => !got.has(`${m.track}:${i + 1}`));
    const goal = next < 0 ? m.tiers[m.tiers.length - 1].goal : m.tiers[next].goal;
    const pct = Math.min(100, Math.round((have / goal) * 100));
    return `<div class="m-row">
      <div class="m-head"><b>${m.name}</b><span>${have.toLocaleString()}${next < 0 ? ' · MAXED OUT' : ` / ${goal}`}</span></div>
      <div class="q-bar"><i style="width:${pct}%"></i></div>
      <div class="m-tiers">${m.tiers.map((t, i) => {
        const id = `${m.track}:${i + 1}`, claimed = got.has(id), ready = !claimed && have >= t.goal;
        return `<div class="m-tier ${claimed ? 'claimed' : ready ? 'ready' : ''} ${t.item ? 'item' : ''}">
          <span class="m-goal">${t.goal}</span><span class="m-prize">${prizeText(t)}</span>
          ${claimed ? '<span class="owned-tag">✓</span>' : ready ? `<button class="btn small m-claim" data-tr="${m.track}" data-ti="${i + 1}">CLAIM</button>` : ''}
        </div>`;
      }).join('')}</div>
    </div>`;
  };
  setScreen(`
    <div class="screen center">
      <div class="card quests">
        <div class="card-head"><h2>QUESTS</h2><span class="gold"><i class="coin"></i>${goldText()}<span class="gold-label">GOLD</span></span></div>
        <p class="dim tiny">QUESTS COUNT IN EVERY GAME: ONLINE, VS THE COMPUTER AND DYNASTY (WINS VS THE EASY COMPUTER DON'T COUNT).</p>
        <p class="err"></p>
        <div class="q-scroll">
          <h3 class="q-h">DAILY QUESTS <span class="dim">NEW ONES IN ${timeLeft(data.day_ends)}</span></h3>
          ${(data.day || []).map((x) => qRow('day', x)).join('')}
          <p class="q-bonus ${sweep ? 'got' : ''}">${sweep ? '✓ DAILY BONUS CLAIMED' : 'FINISH ALL 3 DAILY QUESTS FOR A BONUS QUEST CRATE'}</p>
          <h3 class="q-h">WEEKLY QUESTS <span class="dim">NEW ONES IN ${timeLeft(data.week_ends)}</span></h3>
          ${(data.week || []).map((x) => qRow('week', x)).join('')}
          <h3 class="q-h">QUEST CRATES</h3>
          <div class="q-crate">
            <canvas class="crate-art" data-crate="quest" width="144" height="126" aria-label="Quest crate"></canvas>
            <div class="q-crate-info">
              <b>YOU HAVE ${crateText(data.crates || 0)}</b>
              <ul class="crate-items">${[['common', '40-80 GOLD'], ['rare', 'ALL-STAR SKIN OR ALL-STAR CAPE'], ['legendary', 'MVP SKIN OR MVP CAPE']].map(([r, t]) =>
                `<li style="--rc:${RARITY[r].color}"><b style="color:${RARITY[r].color}">${RARITY[r].name} ${QUEST_ODDS[r]}</b> ${t}</li>`).join('')}</ul>
              <span class="dim tiny">ONLY FROM QUESTS, MILESTONES AND BADGES. AN ITEM YOU ALREADY HAVE GIVES 60 GOLD.</span>
              <button class="btn alt q-open" ${data.crates > 0 ? '' : 'disabled'}>OPEN A CRATE</button>
            </div>
          </div>
          <h3 class="q-h">MILESTONES <span class="dim">ALL-TIME TOTALS</span></h3>
          ${MILESTONES.map(mRow).join('')}
        </div>
        <div class="row"><button class="btn ghost back">BACK</button></div>
      </div>
    </div>`);
  const err = app.querySelector('.err'), scroller = app.querySelector('.q-scroll');
  const crateCv = app.querySelector('.crate-art');
  const crateTimer = setInterval(() => { if (crateCv.isConnected) drawCrate(crateCv, 'quest', performance.now() / 1000); else clearInterval(crateTimer); }, 80);
  drawCrate(crateCv, 'quest', 0);
  current = () => clearInterval(crateTimer);
  const again = async () => { const y = scroller.scrollTop; await questsScreen(); const s = app.querySelector('.q-scroll'); if (s) s.scrollTop = y; };
  app.querySelector('.back').onclick = () => menuScreen();
  app.querySelectorAll('.q-claim').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    const { data: r, error: e } = await sb.rpc('claim_quest', { per: b.dataset.per, s: Number(b.dataset.s) });
    if (e) { err.textContent = e.message.toUpperCase(); b.disabled = false; return; }
    profile = { ...profile, gold: r.gold };
    sound.reward();
    questToast('QUEST REWARD', `+ ${prizeText({ gold: r.got_gold, crates: r.got_crates })}`, r.sweep ? 'ALL 3 DAILY QUESTS DONE: BONUS QUEST CRATE!' : '');
    badgeToasts(r.badges);
    again();
  }));
  app.querySelectorAll('.m-claim').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    const { data: r, error: e } = await sb.rpc('claim_milestone', { tr: b.dataset.tr, ti: Number(b.dataset.ti) });
    if (e) { err.textContent = e.message.toUpperCase(); b.disabled = false; return; }
    profile = { ...profile, gold: r.gold };
    sound.reward();
    questToast('MILESTONE REACHED!', `+ ${prizeText({ gold: r.got_gold, crates: r.got_crates, item: r.extra ? null : r.item })}`,
      r.extra ? `YOU ALREADY HAD ${badgeItemName(r.item)}, SO +${r.extra} GOLD` : r.item ? 'EQUIP IT IN YOUR INVENTORY' : '');
    badgeToasts(r.badges);
    again();
  }));
  app.querySelector('.q-open').addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    const { data: r, error: e } = await sb.rpc('open_quest_crate');
    if (e) { err.textContent = e.message.toUpperCase(); ev.target.disabled = false; return; }
    profile = { ...profile, gold: r.gold };
    clearInterval(crateTimer);
    crateReveal('quest', r, () => { badgeToasts(r.badges); again(); }, QUEST_CRATE);
  });
}

// ------------------------------------------------------------------ emote previews (shop / inventory)
// Every .emote-pv canvas plays its emote on a loop while it's on screen
function animateEmotes(getColor) {
  const cvs = [...app.querySelectorAll('.emote-pv')];
  if (!cvs.length) return;
  const painters = cvs.map((c) => ({ c, p: Object.assign(Object.create(Renderer.prototype), { x: c.getContext('2d'), time: 0, noTitle: true }) }));
  const t0 = performance.now();
  const frame = () => {
    if (!cvs[0].isConnected) return;
    const sec = (performance.now() - t0) / 1000;
    const col = JERSEY_COLORS[getColor()] || JERSEY_COLORS.red;
    for (const { c, p } of painters) {
      const ctx = p.x;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      p.time = sec;
      p.drawEmote(c.width / 4, c.height / 2 - 4, col, null, 1, c.dataset.em, sec % 3.4, sec);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ leaderboard
async function fetchTop(n = 10) {
  const { data, error } = await sb.from('profiles')
    .select('id, display_name, rank')
    .order('rank', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(n);
  if (error) throw error;
  return data || [];
}

// 1 = gold, 2 = silver, 3 = bronze, 0 = none
let myMedal = 0; // my current spot in the top 3 (refreshed with the leaderboard)
async function medalLookup() {
  if (!configured) return () => 0;
  try {
    const top = await fetchTop(3);
    const of = (id) => { const i = top.findIndex((p) => p.id === id); return i >= 0 ? i + 1 : 0; };
    myMedal = of(profile.id);
    return of;
  } catch (_) { return () => 0; }
}

// A player's team in a game: their colors, ball and cape, plus the leaderboard skins
// (#1 crown, #2 silver, #3 bronze) only while they actually hold that spot.
function teamOf(p, medal) {
  const look = lookOf(p, medal);
  return { id: p.id, name: p.display_name || 'PLAYER', color: look.color, helmet: look.helmet, rank: p.rank, medal, ball: ballSkinOf(p), cape: capeOf(p) || 0, armor: armorOf(p), crown: look.crown, emotes: emotesOf(p) };
}

// ------------------------------------------------------------------ players of the day / week / month
// players_of_the_period() in schema.sql: last finished day/week/month winners + who leads the current one.
// Winners wear a ★ DAY / ★ WEEK / ★ MONTH tag next to their name (leaderboard, online list).
let potp = null, potpAt = 0;
async function loadPotp() {
  if (!configured || Date.now() - potpAt < 60000) return potp;
  const { data, error } = await sb.rpc('players_of_the_period');
  if (!error) { potp = data; potpAt = Date.now(); }
  return potp;
}
const POTP_KINDS = [['day', 'DAY', 'TODAY', 2], ['week', 'WEEK', 'THIS WEEK', 5], ['month', 'MONTH', 'THIS MONTH', 15]];
function potpTags(id) {
  if (!potp || !id) return '';
  return POTP_KINDS.filter(([k]) => potp[k] && potp[k].winner && potp[k].winner.id === id)
    .map(([k, label]) => `<i class="potp-tag t-${k}" title="Player of the ${label.toLowerCase()}">★ ${label}</i>`).join('');
}
function renderPotp(box) {
  if (!box) return;
  if (!potp) { box.innerHTML = '<p class="dim small">RE-RUN supabase/schema.sql TO SEE THE PLAYERS OF THE DAY, WEEK AND MONTH</p>'; return; }
  const rec = (p) => `${p.w}-${p.l}${p.t ? '-' + p.t : ''}`;
  const diff = (n) => (n > 0 ? '+' + n : String(n));
  box.innerHTML = POTP_KINDS.map(([k, label, now, need]) => {
    const { winner: w, leader: l } = potp[k] || {};
    return `<div class="potp-card t-${k}">
      <span class="potp-label">PLAYER OF THE ${label}</span>
      ${w ? `<span class="potp-name ${w.id === profile.id ? 'me' : ''}"><i class="swatch" style="background:${JERSEY_COLORS[w.color] || '#888'}"></i>${esc(w.name)}</span>
        <span class="potp-stats">${rec(w)} · ${w.pts} PTS · ${diff(w.diff)}</span>
        <span class="potp-score">${w.score} PTS SCORE</span>`
        : `<span class="potp-none dim">NOBODY YET</span><span class="potp-stats dim">NEEDS ${need}+ GAMES</span>`}
      <span class="potp-lead dim">${now}: ${l ? `${esc(l.name)} (${l.score})` : '-'}</span>
    </div>`;
  }).join('') + '<p class="potp-how dim tiny">ONLINE GAMES + HARD VS CPU · WIN +30, TIE +10, LOSS -10, + POINTS SCORED + POINT DIFFERENCE</p>';
}

async function renderLeaderboard(list) {
  if (!list) return;
  try {
    const rows = await fetchTop(10);
    if (!list.isConnected) return;
    if (!rows.length) { list.innerHTML = '<li class="dim">NO PLAYERS YET</li>'; return; }
    const spot = rows.slice(0, 3).findIndex((p) => p.id === profile.id);
    myMedal = spot >= 0 ? spot + 1 : 0;
    const medal = ['gold', 'silver', 'bronze'];
    list.innerHTML = rows.map((p, i) => `
      <li class="${medal[i] || ''} ${p.id === profile.id ? 'me' : ''}">
        <span class="pos">${i + 1}</span>
        <span class="nm">${esc(p.display_name)}${potpTags(p.id)}</span>
        <span class="rk">${formatRank(p.rank)}</span>
      </li>`).join('');
  } catch (e) {
    if (list.isConnected) list.innerHTML = `<li class="err">COULD NOT LOAD THE LEADERBOARD</li>`;
  }
}

// ------------------------------------------------------------------ settings
function settingsScreen() {
  setScreen(`
    <div class="screen center">
      <div class="card settings">
        <h2>SETTINGS</h2>
        <label>NAME SHOWN IN GAME<input name="n" maxlength="16" value="${esc(profile.display_name)}"></label>
        <p class="dim small">TEAM COLORS ARE IN YOUR INVENTORY.</p>
        <p class="err"></p>
        <div class="row">
          <button class="btn save">SAVE</button>
          <button class="btn ghost back">BACK</button>
        </div>
        <div class="snd-set">
          <p class="small">SOUND</p>
          <label class="snd-row"><input type="checkbox" name="snd-on" ${sound.prefs.on ? 'checked' : ''}> SOUND ON</label>
          <label class="snd-row">MUSIC <input type="range" name="snd-music" min="0" max="100" value="${Math.round(sound.prefs.music * 100)}"></label>
          <label class="snd-row">MENU SONG <select name="snd-song"><option value="shuffle">SHUFFLE ALL 10</option>${sound.songs.map((s) => `<option value="${s.id}" ${sound.prefs.song === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
          <label class="snd-row">EFFECTS + CROWD <input type="range" name="snd-sfx" min="0" max="100" value="${Math.round(sound.prefs.sfx * 100)}"></label>
        </div>
        <div class="snd-set">
          <p class="small">MAIN MENU</p>
          <label class="snd-row"><input type="checkbox" name="menu-fx" ${menuFxOn() ? 'checked' : ''}> BUTTON EFFECTS (SHINE, PULSE)</label>
        </div>
        ${configured ? `<div class="snd-set">
          <p class="small">ONLINE</p>
          <label class="snd-row"><input type="checkbox" name="appear-off" ${isHidden() ? 'checked' : ''}> 👻 APPEAR OFFLINE (NO INVITES OR VS REQUESTS)</label>
        </div>` : ''}
        <button class="btn small alt replay-tut">REPLAY THE TUTORIAL</button>
      </div>
    </div>`);
  app.querySelector('.back').onclick = () => menuScreen();
  app.querySelector('.replay-tut').onclick = () => { setTutorialStage(profile.id, 'start'); menuScreen(); };
  app.querySelector('[name=snd-on]').onchange = (e) => sound.set({ on: e.target.checked });
  app.querySelector('[name=menu-fx]').onchange = (e) => setMenuFx(e.target.checked);
  const aoBox = app.querySelector('[name=appear-off]');
  if (aoBox) aoBox.onchange = async (e) => {
    const want = e.target.checked;
    e.target.disabled = true;
    const err = await setAppearOffline(want);
    e.target.disabled = false;
    if (err) { e.target.checked = !want; app.querySelector('.err').textContent = err; }
  };
  app.querySelector('[name=snd-music]').oninput = (e) => sound.set({ music: e.target.value / 100 });
  app.querySelector('[name=snd-song]').onchange = (e) => sound.set({ song: e.target.value });
  app.querySelector('[name=snd-sfx]').oninput = (e) => sound.set({ sfx: e.target.value / 100 });
  app.querySelector('[name=snd-sfx]').onchange = () => sound.click();
  app.querySelector('.save').onclick = async () => {
    const name = app.querySelector('[name=n]').value.trim();
    const err = app.querySelector('.err');
    if (!name || name.length > 16) { err.textContent = 'NAME: 1-16 CHARACTERS'; return; }
    if (!configured) {
      profile = { ...profile, display_name: name };
      localStorage.setItem(LOCAL_KEY, JSON.stringify(profile));
      return menuScreen();
    }
    const { error } = await sb.from('profiles').update({ display_name: name }).eq('id', profile.id);
    if (error) { err.textContent = nameError(error); return; }
    profile = { ...profile, display_name: name };
    menuScreen();
  };
}

// ------------------------------------------------------------------ shop
const goldText = () => Math.max(0, Math.floor(Number(profile.gold) || 0)).toLocaleString();

// Neon skins you own (from the owned_items table)
async function loadOwned() {
  if (!configured) return new Set();
  const { data } = await sb.from('owned_items').select('item').eq('user_id', profile.id);
  return new Set((data || []).map((r) => r.item));
}
const heroSwatch = (name) =>
  `<span class="hero-sw-mini" style="background:linear-gradient(135deg, ${HERO[name].main} 55%, ${HERO[name].alt} 55%)"></span>`;
const neonSwatch = (name, extra = '') =>
  `<span class="neon-sw ${extra}" style="--c:${NEON[name].hex};--g:${NEON[name].glow}"></span>`;

// Admin only: how many players bought each item
const players = (n) => `${n} ${n === 1 ? 'PLAYER' : 'PLAYERS'}`;
async function loadSales(box) {
  box.textContent = 'LOADING...';
  const { data, error } = await sb.rpc('shop_stats');
  if (error) {
    box.textContent = /shop_stats/.test(error.message) ? 'RE-RUN supabase/schema.sql TO SEE SALES.' : error.message.toUpperCase();
    return;
  }
  const by = Object.fromEntries((data || []).map((r) => [r.skin, r]));
  const pack = by.pack_neon || { owners: 0 };
  const skins = NEON_ORDER.map((n) => ({ n, ...(by[n] || { owners: 0, alone: 0, via_pack: 0 }) }));
  const heroes = HERO_ORDER.map((n) => ({ n, ...(by[n] || { owners: 0, alone: 0 }) }));
  const balls = HERO_BALL_ORDER.map((k) => ({ k, ...(by['ball_' + k] || { owners: 0, alone: 0 }) }));
  const hpacks = HERO_ORDER.map((n) => ({ n, ...(by['pack_' + n] || { owners: 0 }) }));
  const buddies = [...BUDDY_ORDER, ...WATER_BUDDY_ORDER].map((n) => ({ n, ...(by[n] || { owners: 0, alone: 0, via_pack: 0 }) }));
  const bpack = by.pack_buddy || { owners: 0 };
  const suns = SUNSET_ORDER.map((n) => ({ n, ...(by[n] || { owners: 0, alone: 0 }) }));
  const total = skins.reduce((t, s) => t + s.alone, 0) + pack.owners + heroes.reduce((t, s) => t + s.alone, 0)
    + balls.reduce((t, s) => t + s.alone, 0) + hpacks.reduce((t, s) => t + s.owners, 0)
    + buddies.reduce((t, s) => t + s.alone, 0) + bpack.owners + suns.reduce((t, s) => t + s.alone, 0);
  box.classList.remove('dim');
  box.innerHTML = `
    ${suns.map((s) => `
      <div class="sale">${heroSwatch(s.n)}<span class="sale-name">${HERO[s.n].name}</span>
        <span class="sale-n">${players(s.owners)} OWN IT</span></div>`).join('')}
    <div class="sale pack-sale">${heroSwatch('eb_earth')}<span class="sale-name">EARTH BUDDY PACK</span><span class="sale-n">${players(bpack.owners)} BOUGHT IT</span></div>
    ${buddies.map((s) => `
      <div class="sale">${heroSwatch(s.n)}<span class="sale-name">${HERO[s.n].name}</span>
        <span class="sale-n">${players(s.owners)} OWN IT <span class="dim">(${s.alone} BOUGHT ALONE · ${s.via_pack} FROM PACK)</span></span></div>`).join('')}
    <div class="sale pack-sale">${NEON_ORDER.slice(0, 3).map((n) => neonSwatch(n)).join('')}
      <span class="sale-name neon-title">NEON PACK</span><span class="sale-n">${players(pack.owners)} BOUGHT IT</span></div>
    ${skins.map((s) => `
      <div class="sale">${neonSwatch(s.n)}<span class="sale-name">${skinLabel(s.n)}</span>
        <span class="sale-n">${players(s.owners)} OWN IT
          <span class="dim">(${s.alone} BOUGHT ALONE · ${s.via_pack} FROM PACK)</span></span></div>`).join('')}
    ${heroes.map((s) => `
      <div class="sale">${heroSwatch(s.n)}<span class="sale-name">${HERO[s.n].name}</span>
        <span class="sale-n">${players(s.owners)} OWN IT <span class="dim">(${s.alone} BOUGHT ALONE)</span></span></div>`).join('')}
    ${balls.map((s) => `
      <div class="sale">${heroSwatch(HERO_BALLS[s.k].hero)}<span class="sale-name">${HERO_BALLS[s.k].name}</span>
        <span class="sale-n">${players(s.owners)} OWN IT <span class="dim">(${s.alone} BOUGHT ALONE)</span></span></div>`).join('')}
    ${hpacks.map((s) => `
      <div class="sale">${heroSwatch(s.n)}<span class="sale-name">${HERO[s.n].name} PACK</span>
        <span class="sale-n">${players(s.owners)} BOUGHT IT</span></div>`).join('')}
    <p class="dim tiny">${total} PURCHASE${total === 1 ? '' : 'S'} IN TOTAL · <button type="button" class="link refresh">REFRESH</button></p>`;
  box.querySelector('.refresh').onclick = () => loadSales(box);
}

// A costume's face: the player's head close up (heroes, Christmas, style, Grinch, leaderboard metals)
function drawFace(c, key, t) {
  const g = c.getContext('2d'), s = c.width / 16;
  g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  g.setTransform(s, 0, 0, s, -12 * s, (isBuddy(key) ? -17 : -5) * s);   // head of a player drawn at (20, 40) fills the canvas (a Buddy's face is lower)
  const p = Object.assign(Object.create(Renderer.prototype), { x: g, time: t });
  p.drawPlayer(20, 40, JERSEY_COLORS[key], 1, false, t, 0, 0, 0, 0, 1, null);
}

// A cape seen from behind, waving, filling its canvas
function drawCapePreview(c, kind, t, phase = 0) {
  const g = c.getContext('2d'), s = c.width / 24;
  g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(s, 0, 0, s, 0, 0);
  drawCapeBack(g, 12, 2, 14, 20, t, phase, kind);
}

// Christmas crate box: a wrapped crate with a ribbon, a bow and a bouncing lid
function drawCrate(c, kind, t) {
  const g = c.getContext('2d'), s = c.width / 48;
  g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(s, 0, 0, s, 0, 0);
  const body = kind === 'quest' ? '#5e35b1' : kind === 'skin' ? '#c62828' : '#1b7a3a', dark = kind === 'quest' ? '#311b92' : kind === 'skin' ? '#8e1b1b' : '#0f5226', rib = '#ffd54f';
  const lift = Math.max(0, Math.sin(t * 3)) * 2;
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(8, 37, 32, 3);
  g.fillStyle = dark; g.fillRect(9, 17, 30, 21);
  g.fillStyle = body; g.fillRect(10, 18, 28, 19);
  for (let x = 12; x < 38; x += 6) { g.fillStyle = dark; g.fillRect(x, 18, 1, 19); }      // planks
  g.fillStyle = rib; g.fillRect(22, 18, 4, 19);                                        // ribbon
  g.fillStyle = dark; g.fillRect(7, 12 - lift, 34, 6);                                 // lid
  g.fillStyle = body; g.fillRect(8, 13 - lift, 32, 4);
  g.fillStyle = rib; g.fillRect(22, 12 - lift, 4, 6);
  g.fillStyle = rib; g.fillRect(16, 7 - lift, 6, 5); g.fillRect(26, 7 - lift, 6, 5);  // bow
  g.fillStyle = '#ffb300'; g.fillRect(22, 8 - lift, 4, 4);
  const tw = 0.5 + 0.5 * Math.sin(t * 6);                                              // sparkle
  g.fillStyle = `rgba(255,255,255,${tw})`; g.fillRect(40, 8, 1, 5); g.fillRect(38, 10, 5, 1);
  g.fillStyle = `rgba(255,255,255,${1 - tw})`; g.fillRect(6, 22, 1, 3); g.fillRect(5, 23, 3, 1);
}

// Draws one crate item (a skin on a player, or a ball) into a canvas
function drawCrateItem(c, id, t) {
  const g = c.getContext('2d');
  const p = Object.assign(Object.create(Renderer.prototype), { x: g, time: t, toScreen: (x, y) => ({ sx: x, sy: y }) });
  g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  if (id.startsWith('cape_')) return drawCapePreview(c, id.slice(5), t);
  if (id === 'gold') {
    // a bouncing pile of coins
    const s = c.width / 24; g.setTransform(s, 0, 0, s, 0, 0);
    [[8, 16], [12, 16], [16, 16], [10, 13], [14, 13], [12, 10]].forEach(([x, y], k) => {
      const yy = y - Math.max(0, Math.sin(t * 4 - k * 0.6)) * 1.2;
      g.fillStyle = '#b8860b'; g.fillRect(x - 2, yy - 1, 4, 3);
      g.fillStyle = '#ffd54f'; g.fillRect(x - 2, yy - 1, 4, 2);
      g.fillStyle = '#fff3b0'; g.fillRect(x - 1, yy - 1, 1, 1);
    });
    return;
  }
  if (HERO[id]) {
    const s = c.height / 50; g.setTransform(s, 0, 0, s, (c.width - 40 * s) / 2, 7 * s); // room for tall hats
    p.drawPlayer(20, 40, JERSEY_COLORS[id], Math.sin(t * 0.8) > 0 ? 1 : -1, true, t, 0, 0, 0, 0, 1, null);
  } else {
    const s = c.width / 20; g.setTransform(s, 0, 0, s, 0, 0);
    p.ballSkin = { k: id.replace(/^ball_/, '') };
    p.ballArt(10, c.height / s / 2, t * 4, true, true);
  }
}

// Opening animation: names spin past and slow down, then the prize shows up
function crateReveal(kind, res, done, crate = CRATES[kind]) {
  const ov = document.createElement('div');
  ov.className = 'crate-open';
  ov.innerHTML = `<div class="crate-box-reveal">
      <h3>${crate.name}</h3>
      <div class="crate-roll"><span class="roll-name"></span></div>
      <canvas class="crate-prize hidden" width="160" height="160"></canvas>
      <p class="crate-result"></p>
      <button class="btn alt crate-done hidden">NICE!</button>
    </div>`;
  document.body.appendChild(ov);
  const nameEl = ov.querySelector('.roll-name'), cv = ov.querySelector('.crate-prize');
  const resEl = ov.querySelector('.crate-result'), btn = ov.querySelector('.crate-done');
  const nameOf = (id) => (id === 'gold' ? 'GOLD' : id.startsWith('cape_') ? CAPES[id.slice(5)].name : crateItemName(id));
  const show = (it) => { nameEl.textContent = nameOf(it.id); nameEl.style.color = RARITY[it.rarity].color; };
  let i = Math.floor(Math.random() * 6), delay = 50, timer = null, anim = null;
  const spin = () => {
    show(crate.items[i++ % crate.items.length]);
    delay *= 1.13;
    if (delay < 420) { timer = setTimeout(spin, delay); return; }
    const it = crate.items.find((x) => x.id === res.item) || { id: res.item, rarity: res.rarity };
    show(it);
    ov.querySelector('.crate-roll').classList.add('done', 'r-' + res.rarity);
    cv.classList.remove('hidden');
    anim = setInterval(() => drawCrateItem(cv, res.item, performance.now() / 1000), 60);
    resEl.innerHTML = `<b style="color:${RARITY[res.rarity].color}">${RARITY[res.rarity].name}</b><br>` + (res.duplicate
      ? (kind === 'quest' ? `YOU ALREADY HAVE IT, SO YOU GET ${res.gold_won} GOLD.` : `YOU ALREADY HAVE IT, SO YOU GET ${res.refund} GOLD BACK.`)
      : res.item === 'gold' ? `+${res.gold_won} GOLD!` : "IT'S IN YOUR INVENTORY!");
    btn.classList.remove('hidden');
    btn.focus();
  };
  spin();
  btn.onclick = () => { clearTimeout(timer); clearInterval(anim); ov.remove(); done(); };
}

// ------------------------------------------------------------------ shop: item close-up
// Click a shop card to see the item big and moving, try it on your own player, read what it is, and buy it.
const POP_INFO = {
  'DAILY SKINS': 'ONLY IN THE SHOP TODAY. NEW SKINS EVERY MIDNIGHT, SO GRAB IT WHILE IT\'S HERE!',
  'FOOD FIGHT': 'SILLY FOOD MASCOT GEAR WITH A BIG FOOD HEAD.',
  'ROBO BEASTS': 'ANIMAL MECH SUITS WITH A ROBOT BEAST HEAD AND GLOWING EYES. THE BALLS AND CAPES GLOW TOO.',
  'EARTH BUDDIES': 'BLOCKY BUDDIES WITH A CARVED MASK AND GLOWING EYES. YOU PLAY AS THE BUDDY.',
  'CELEBRATIONS': 'AFTER A TOUCHDOWN THE CAMERA ZOOMS IN AND YOU PICK IT FROM YOUR WHEEL.',
  'SUNSET CITY': 'BEACH-TOWN CHARACTERS FROM A CITY WHERE THE SUN NEVER SETS.',
  'SUPER HEROES': 'A FULL COSTUME. THE HELMET COMES WITH THE SUIT.',
};
// What an item id is: { kind, skins?, ball?, cape?, em? }
function popParts(item) {
  if (HERO[item]) return { kind: 'skin', skins: [item] };
  if (item.startsWith('ball_')) return { kind: 'ball', ball: item.slice(5) };
  if (item.startsWith('cape_')) return { kind: 'cape', cape: item.slice(5) };
  if (item.startsWith('em_')) return { kind: 'emote', em: item.slice(3) };
  if (item === 'pack_buddy') return { kind: 'pack', skins: BUDDY_ORDER };
  if (item.startsWith('pack_food_')) { const k = item.slice(10); return { kind: 'set', skins: ['ff_' + k], cape: k, ball: k }; }
  if (item.startsWith('pack_robo_')) { const k = item.slice(10); return { kind: 'set', skins: ['rb_' + k], cape: k, ball: k }; }
  if (item.startsWith('pack_') && HERO[item.slice(5)]) return { kind: 'set', skins: [item.slice(5)], ball: heroBallOf(item.slice(5)) };
  return { kind: 'skin', skins: [] };
}
const POP_KIND_LINE = {
  skin: 'SKIN · YOUR WHOLE TEAM WEARS IT',
  ball: 'FOOTBALL · EVERYONE SEES IT WHEN YOUR TEAM HAS THE BALL',
  cape: 'CAPE · ALL YOUR PLAYERS WEAR IT AND IT BLOWS IN THE WIND',
  emote: 'CELEBRATION · EQUIP UP TO 4 IN YOUR INVENTORY',
  pack: 'PACK · EVERY SKIN IN THE SET',
  set: 'FULL SET · EVERYTHING SHOWN',
};
function openItemPop(cardEl, onBuy) {
  const item = cardEl.dataset.item, price = Number(cardEl.dataset.price), have = cardEl.classList.contains('owned');
  const secEl = cardEl.closest('.ss');
  const acc = secEl ? secEl.style.getPropertyValue('--acc') : '#ffe14d';
  const setName = secEl ? secEl.querySelector('h3').textContent : '';
  const name = cardEl.dataset.name || item;
  const parts = popParts(item);
  const canBuy = !have && !cardEl.querySelector('.buy')?.disabled;
  const ov = document.createElement('div');
  ov.className = 'item-pop';
  ov.innerHTML = `<div class="ip-box" style="--acc:${acc}" role="dialog" aria-label="${esc(name)}">
      <button class="ip-x" aria-label="Close">✕</button>
      <span class="ip-set">${esc(setName)}</span>
      <canvas class="ip-cv" width="480" height="300"></canvas>
      <div class="ip-labels">${parts.kind === 'ball' || parts.kind === 'cape' ? '<span>THE ITEM</span><span>ON YOUR PLAYER</span>' : parts.kind === 'emote' ? '<span>ON YOUR PLAYER</span>' : ''}</div>
      <h3>${esc(name)}</h3>
      <p class="ip-kind">${POP_KIND_LINE[parts.kind]}</p>
      <p class="ip-info">${esc(POP_INFO[setName] || '')}</p>
      <div class="ip-buy">${have ? '<span class="sc-owned">✓ YOU OWN THIS</span>'
        : `<button class="btn alt ip-buy-btn" data-item="${item}" data-price="${price}" ${canBuy ? '' : 'disabled'}><i class="coin"></i> ${price} · BUY</button>`}</div>
      ${!have && !canBuy && configured ? `<p class="dim tiny">YOU NEED ${Math.max(0, price - Math.floor(Number(profile.gold) || 0))} MORE GOLD</p>` : ''}
    </div>`;
  document.body.appendChild(ov);
  const cv = ov.querySelector('.ip-cv'), g = cv.getContext('2d');
  const p = Object.assign(Object.create(Renderer.prototype), { x: g, capeWind: true, toScreen: (x, y) => ({ sx: x, sy: y }) });
  // your own look (team color key -> colors)
  const look = lookOf(profile);
  const me = { color: JERSEY_COLORS[look.color] || JERSEY_COLORS.blue,
    helmet: isHero(look.color) || look.color === 'grinch' || !JERSEY_COLORS[look.color] ? null : helmetHex({ color: look.color, helmet: look.helmet }) };
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  ov.querySelector('.ip-x').onclick = close;
  const bb = ov.querySelector('.ip-buy-btn');
  if (bb) bb.onclick = () => { close(); onBuy(bb); };
  ov.querySelector('.ip-x').focus();
  // the scene, in 80 x 50 world pixels (x6 on the canvas)
  const S = 6;
  const player = (x, y, hex, helmet, facing, moving, t, cape = null, ball = null) => {
    p.cape = cape; p.time = t;
    p.drawPlayer(x, y, hex, facing, moving, t, 0, 0, 0, 0, 1, helmet);
    p.cape = false;
    if (ball) { p.ballSkin = { k: ball }; p.ballArt(x + 6, y - 14, 0, false, true); }
  };
  const frame = () => {
    if (!ov.isConnected) return;
    const t = performance.now() / 1000;
    g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(S, 0, 0, S, 0, 0);
    const facing = Math.sin(t * 0.7) > 0 ? 1 : -1;
    if (parts.kind === 'skin') {
      player(40, 44, JERSEY_COLORS[parts.skins[0]], null, facing, true, t);
    } else if (parts.kind === 'pack') {
      const n = parts.skins.length, w = 76 / n;
      const sc = Math.min(1, 2.2 / n * 1.1);
      g.setTransform(S * sc, 0, 0, S * sc, 0, 0);
      parts.skins.forEach((k, i) => player((2 + w * i + w / 2) / sc, 44 / sc, JERSEY_COLORS[k], null, Math.sin(t * 0.7 + i) > 0 ? 1 : -1, true, t + i * 0.3));
    } else if (parts.kind === 'set') {
      player(40, 44, JERSEY_COLORS[parts.skins[0]], null, facing, true, t, parts.cape || null, parts.ball);
    } else if (parts.kind === 'ball') {
      g.setTransform(S * 2, 0, 0, S * 2, 0, 0);
      p.ballSkin = { k: parts.ball }; p.time = t;
      p.ballArt(10, 12.5 - Math.abs(Math.sin(t * 2.5)) * 3, t * 5, true, true);
      g.setTransform(S, 0, 0, S, 0, 0);
      player(60, 44, me.color, me.helmet, -1, false, t, null, parts.ball);
    } else if (parts.kind === 'cape') {
      g.setTransform(S * 0.75, 0, 0, S * 0.75, 0, 0);
      drawCapeBack(g, 26, 10, 24, 34, t, 0, parts.cape);
      g.setTransform(S, 0, 0, S, 0, 0);
      player(60, 44, me.color, me.helmet, facing, true, t, parts.cape);
    } else if (parts.kind === 'emote') {
      g.setTransform(S * 0.8, 0, 0, S * 0.8, 0, 0);
      p.time = t;
      p.drawEmote(50, 50, me.color, me.helmet, 1, parts.em, t % 3.4, t);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

async function shopScreen() {

  const owned = await loadOwned();
  const gold = Math.max(0, Math.floor(Number(profile.gold) || 0));
  // Every item in the shop uses the same card: preview, name, price (or OWNED), plus NEW / ✓ tags
  const NEW_IN_SHOP = new Set(['gt_trooper', 'gt_zombie', 'gt_pink', 'hero_brute', 'hero_shield', 'ball_brute', 'ball_shield', 'pack_hero_brute', 'pack_hero_shield',
    ...ROBO_ORDER.flatMap((k) => ['rb_' + k, 'ball_' + k, 'cape_' + k, 'pack_robo_' + k])]);
  const today = dailySkins();
  const leftText = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}H ${m % 60}M` : `${m}M`; };
  const card = ({ art, name, item, price, have = owned.has(item), sub = '', wide = false, alt = false }) => `
    <div class="sc ${have ? 'owned' : ''} ${wide ? 'wide' : ''}" data-item="${item}" data-price="${price}" data-name="${name}" tabindex="0" role="button" title="Click to see it bigger">
      ${NEW_IN_SHOP.has(item) && !have ? '<i class="sc-new">NEW</i>' : ''}${have ? '<i class="sc-own" title="Owned">✓</i>' : ''}
      <div class="sc-art">${art}</div>
      <span class="sc-name">${name}</span>${sub ? `<span class="sc-sub">${sub}</span>` : ''}
      ${have ? '<span class="sc-owned">OWNED</span>'
        : `<button class="btn small ${alt ? 'alt' : ''} buy" data-item="${item}" data-price="${price}" ${gold < price ? 'disabled' : ''}><i class="coin"></i> ${price}</button>`}
    </div>`;
  const sec = (acc, title, sub, body) => `<section class="ss" style="--acc:${acc}">
      <div class="ss-head"><h3>${title}</h3>${sub ? `<span>${sub}</span>` : ''}</div>${body}</section>`;
  const grid = (cards) => `<div class="sc-grid">${cards.join('')}</div>`;
  const label = (t, p) => `<p class="ss-label"><span>${t}</span>${p ? `<span><i class="coin"></i> ${p}</span>` : ''}</p>`;
  const heroArt = (n) => `<canvas class="hero-pv" data-hero="${n}" width="120" height="132" aria-label="${HERO[n].name} skin"></canvas>`;
  const packArt = (list) => `<div class="pack-row">${list.map((n) => `<canvas class="hero-pv small" data-hero="${n}" width="80" height="88" aria-label="${HERO[n].name} skin"></canvas>`).join('')}</div>`;
  const foodOwned = (k) => owned.has('ff_' + k) && owned.has('ball_' + k) && owned.has('cape_' + k);
  const roboOwned = (k) => owned.has('rb_' + k) && owned.has('ball_' + k) && owned.has('cape_' + k);
  const buddyMiss = BUDDY_ORDER.filter((n) => !owned.has(n)).length;
  setScreen(`
    <div class="screen center">
      <div class="card shop">
        <div class="card-head"><h2>SHOP</h2><span class="gold"><i class="coin"></i>${goldText()}<span class="gold-label">GOLD</span></span></div>
        <div class="shop-sections">
        ${passActive() ? sec('#ffd54f', 'CHRISTMAS CRATES', 'UNTIL JAN 10 · A DUPLICATE GIVES HALF THE GOLD BACK', `
          <div class="crate-grid">
            ${['skin', 'ball'].map((kind) => { const cr = CRATES[kind], have = cr.items.filter((it) => owned.has(it.id)).length; return `
              <div class="crate">
                <canvas class="crate-art" data-crate="${kind}" width="144" height="126" aria-label="${cr.name}"></canvas>
                <h4>${cr.name}</h4>
                <ul class="crate-items">
                  ${cr.items.map((it) => `<li class="r-${it.rarity} ${owned.has(it.id) ? 'got' : ''}">
                    <canvas class="ci-pv" data-ci="${it.id}" width="32" height="32"></canvas>
                    <span class="ci-name">${crateItemName(it.id)}${owned.has(it.id) ? ' ✓' : ''}</span>
                    <span class="ci-r">${RARITY[it.rarity].name}</span></li>`).join('')}
                </ul>
                <p class="dim tiny">YOU OWN ${have}/6</p>
                <button class="btn alt open-crate" data-crate="${kind}" ${gold < cr.price ? 'disabled' : ''}><i class="coin"></i> ${cr.price} · OPEN</button>
              </div>`; }).join('')}
          </div>`) : ''}
        ${sec('#e8503a', 'DAILY SKINS', `NEW SKINS IN <b class="daily-timer">${leftText(msToGameMidnight())}</b>`, grid(
          today.map((n) => card({ art: heroArt(n), name: HERO[n].name, item: n, price: DAILY_PRICE, sub: 'TODAY ONLY' }))))}
        ${HEROES_ON_SALE ? sec('#e53935', 'SUPER HEROES', 'FULL COSTUMES · THE HELMET COMES WITH THE SUIT', `
          ${label('SKINS', HERO_PRICE)}${grid(HERO_ORDER.map((n) => card({ art: heroArt(n), name: HERO[n].name, item: n, price: HERO_PRICE })))}
          ${label('FOOTBALLS', HERO_BALL_PRICE)}${grid(HERO_BALL_ORDER.map((k) => card({ art: `<canvas class="hb-pv" data-hb="${k}" width="120" height="72" aria-label="${HERO_BALLS[k].name}"></canvas>`,
            name: HERO_BALLS[k].name, item: 'ball_' + k, price: HERO_BALL_PRICE, sub: HERO_BALLS[k].trail ? `${HERO_BALLS[k].trail} TRAIL` : '' })))}
          ${label('PACKS · SKIN + FOOTBALL', HERO_PACK_PRICE)}${grid(HERO_ORDER.map((n) => { const k = heroBallOf(n); return card({ item: 'pack_' + n, price: HERO_PACK_PRICE, alt: true,
            have: owned.has(n) && owned.has('ball_' + k), name: `${HERO[n].name} PACK`,
            art: `<div class="set-art"><canvas class="hero-pv small" data-hero="${n}" width="80" height="88" aria-label="${HERO[n].name} skin"></canvas><canvas class="hb-pv small" data-hb="${k}" width="80" height="48" aria-label="${HERO_BALLS[k].name}"></canvas></div>` }); }))}`) : ''}
        ${sec('#4ff0ff', 'ROBO BEASTS', 'ANIMAL MECH SUITS', `
          ${label('SKINS', ROBO_SKIN_PRICE)}${grid(ROBO_ORDER.map((k) => card({ art: heroArt('rb_' + k), name: HERO['rb_' + k].name, item: 'rb_' + k, price: ROBO_SKIN_PRICE })))}
          ${label('BALLS', ROBO_BALL_PRICE)}${grid(ROBO_ORDER.map((k) => card({ art: `<canvas class="ci-pv style-ball" data-ci="ball_${k}" width="96" height="64" aria-label="${ROBO_BALLS[k].name}"></canvas>`, name: ROBO_BALLS[k].name, item: 'ball_' + k, price: ROBO_BALL_PRICE })))}
          ${label('CAPES', ROBO_CAPE_PRICE)}${grid(ROBO_ORDER.map((k) => card({ art: `<canvas class="cape-shop" data-cape="${k}" width="96" height="96" aria-label="${CAPES[k].name}"></canvas>`, name: CAPES[k].name, item: 'cape_' + k, price: ROBO_CAPE_PRICE })))}
          ${label('FULL SETS · SKIN + BALL + CAPE', ROBO_SET_PRICE)}${grid(ROBO_ORDER.map((k) => card({ item: 'pack_robo_' + k, price: ROBO_SET_PRICE, alt: true, have: roboOwned(k), name: `${HERO['rb_' + k].name} SET`,
            art: `<div class="set-art"><canvas class="hero-pv small" data-hero="rb_${k}" width="80" height="88" aria-label="${HERO['rb_' + k].name} skin"></canvas>
              <canvas class="cape-shop small" data-cape="${k}" width="48" height="48" aria-label="${CAPES[k].name}"></canvas>
              <canvas class="ci-pv style-ball small" data-ci="ball_${k}" width="48" height="32" aria-label="${ROBO_BALLS[k].name}"></canvas></div>` })))}`)}
        ${FOOD_ON_SALE ? sec('#ff8a3d', 'FOOD FIGHT', 'BIG-HEAD FOOD MASCOTS', `
          ${label('SKINS', FOOD_SKIN_PRICE)}${grid(FOOD_ORDER.map((k) => card({ art: heroArt('ff_' + k), name: HERO['ff_' + k].name, item: 'ff_' + k, price: FOOD_SKIN_PRICE })))}
          ${label('BALLS', FOOD_BALL_PRICE)}${grid(FOOD_ORDER.map((k) => card({ art: `<canvas class="ci-pv style-ball" data-ci="ball_${k}" width="96" height="64" aria-label="${FOOD_BALLS[k].name}"></canvas>`, name: FOOD_BALLS[k].name, item: 'ball_' + k, price: FOOD_BALL_PRICE })))}
          ${label('CAPES', FOOD_CAPE_PRICE)}${grid(FOOD_ORDER.map((k) => card({ art: `<canvas class="cape-shop" data-cape="${k}" width="96" height="96" aria-label="${CAPES[k].name}"></canvas>`, name: CAPES[k].name, item: 'cape_' + k, price: FOOD_CAPE_PRICE })))}
          ${label('FULL SETS · SKIN + BALL + CAPE', FOOD_SET_PRICE)}${grid(FOOD_ORDER.map((k) => card({ item: 'pack_food_' + k, price: FOOD_SET_PRICE, alt: true, have: foodOwned(k), name: `${HERO['ff_' + k].name} SET`,
            art: `<div class="set-art"><canvas class="hero-pv small" data-hero="ff_${k}" width="80" height="88" aria-label="${HERO['ff_' + k].name} skin"></canvas>
              <canvas class="cape-shop small" data-cape="${k}" width="48" height="48" aria-label="${CAPES[k].name}"></canvas>
              <canvas class="ci-pv style-ball small" data-ci="ball_${k}" width="48" height="32" aria-label="${FOOD_BALLS[k].name}"></canvas></div>` })))}`) : ''}
        ${BUDDIES_ON_SALE ? sec('#36dccb', 'EARTH BUDDIES', 'BLOCKY BUDDIES WITH GLOWING EYES', grid([
          ...BUDDY_ORDER.map((n) => card({ art: heroArt(n), name: HERO[n].name, item: n, price: BUDDY_PRICE })),
          card({ art: packArt(BUDDY_ORDER), name: `EARTH BUDDY PACK · ALL ${BUDDY_ORDER.length}`, item: 'pack_buddy', wide: true, alt: true, have: !buddyMiss,
            price: Math.min(BUDDY_PACK_PRICE, buddyMiss * BUDDY_PRICE), sub: buddyMiss === BUDDY_ORDER.length ? `SAVE ${BUDDY_ORDER.length * BUDDY_PRICE - BUDDY_PACK_PRICE} GOLD` : `GETS YOUR ${buddyMiss} MISSING` }),
        ])) : ''}
        ${sec('#ffe14d', 'CELEBRATIONS', `PICK ONE AFTER A TOUCHDOWN · EQUIP ${MAX_EMOTES} IN YOUR INVENTORY`, grid(EMOTE_SHOP.map((k) => card({
          art: `<canvas class="emote-pv" data-em="${k}" width="120" height="120" aria-label="${EMOTES[k].name} emote"></canvas>`, name: EMOTES[k].name, item: 'em_' + k, price: EMOTES[k].price }))))}
        ${sec('#ff7f45', 'SUNSET CITY', 'BEACH-TOWN CHARACTERS', grid(SUNSET_ORDER.map((n) => card({ art: heroArt(n), name: HERO[n].name, item: n, price: SUNSET_PRICE }))))}
        </div>
        ${configured && isAdmin() ? `<details class="sales">
          <summary>SALES · ONLY YOU CAN SEE THIS</summary>
          <div class="sales-list dim small">LOADING...</div>
        </details>` : ''}
        <p class="err"></p>
        <p class="dim tiny shop-foot">${configured ? 'WIN ONLINE GAMES FOR GOLD · WEAR WHAT YOU BUY IN YOUR INVENTORY' : 'BUYING NEEDS ONLINE MODE.'}</p>
        <div class="row"><button class="btn ghost back">BACK</button>${owned.size ? '<button class="btn inv">INVENTORY</button>' : ''}</div>
      </div>
    </div>`);
  const err = app.querySelector('.err');
  // Animated hero previews (they run in place)
  const heroCvs = [...app.querySelectorAll('.hero-pv')];
  const heroPainters = heroCvs.map((c) => ({ c, p: Object.assign(Object.create(Renderer.prototype), { x: c.getContext('2d') }) }));
  const ballPainters = [...app.querySelectorAll('.hb-pv')].map((c) =>
    ({ c, p: Object.assign(Object.create(Renderer.prototype), { x: c.getContext('2d'), toScreen: (x, y) => ({ sx: x, sy: y }) }) }));
  const drawHeroes = () => {
    const t = performance.now() / 1000;
    for (const { c, p } of heroPainters) {
      const g = c.getContext('2d');
      const sc = c.width / 40;
      g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(sc, 0, 0, sc, 0, 0);
      p.time = t;
      const facing = Math.sin(t * 0.8 + c.dataset.hero.length) > 0 ? 1 : -1;
      p.drawPlayer(20, 40, JERSEY_COLORS[c.dataset.hero], facing, true, t, 0, 0, 0, 0, 1, null);
    }
    // Hero footballs fly across their card (the web and beam ones leave their trail)
    ballPainters.forEach(({ c, p }, i) => {
      const g = c.getContext('2d'), sc = c.width / 60, k = c.dataset.hb;
      g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(sc, 0, 0, sc, 0, 0);
      p.time = t;
      p.ballSkin = { k };
      const f = (t * 0.55 + i * 0.17) % 1.35, ff = Math.min(1, f);
      const at = (q) => ({ x: 7 + q * 46, y: 29 - Math.sin(q * Math.PI) * 19, h: 0 });
      if (HERO_BALLS[k].trail) {
        p.trail = { k, pts: Array.from({ length: 21 }, (_, j) => at((j / 20) * ff)), cur: at(ff) };
        p.drawTrail();
      }
      const b = at(ff);
      p.ballArt(b.x, b.y, t * 12, f < 1, true);
    });
  };
  const crateCvs = [...app.querySelectorAll('.crate-art')], ciCvs = [...app.querySelectorAll('.ci-pv')];
  const capeCvs = [...app.querySelectorAll('.cape-shop')];
  const drawCrates = () => {
    const t = performance.now() / 1000;
    crateCvs.forEach((c) => drawCrate(c, c.dataset.crate, t));
    ciCvs.forEach((c) => drawCrateItem(c, c.dataset.ci, t));
    capeCvs.forEach((c, i) => drawCapePreview(c, c.dataset.cape, t, i));
  };
  drawHeroes(); drawCrates();
  const heroTimer = setInterval(() => { if (heroCvs[0] && heroCvs[0].isConnected) { drawHeroes(); drawCrates(); } else clearInterval(heroTimer); }, 80);
  // DAILY SKINS countdown; at midnight the shop reloads with the new skins
  const dailyTimer = setInterval(() => {
    const el = app.querySelector('.daily-timer');
    if (!el) { clearInterval(dailyTimer); return; }
    if (dailySkins().join() !== today.join()) { clearInterval(dailyTimer); if (!document.querySelector('.item-pop')) shopScreen(); return; }
    el.textContent = leftText(msToGameMidnight());
  }, 15000);
  current = () => { clearInterval(heroTimer); clearInterval(dailyTimer); };
  app.querySelector('.back').onclick = () => menuScreen();
  app.querySelector('.inv')?.addEventListener('click', inventoryScreen);
  const sales = app.querySelector('.sales');
  if (sales) sales.addEventListener('toggle', () => { if (sales.open) loadSales(sales.querySelector('.sales-list')); });
  app.querySelectorAll('.open-crate').forEach((b) => b.addEventListener('click', async () => {
    if (!configured) { err.textContent = 'OPENING CRATES NEEDS ONLINE MODE'; return; }
    const kind = b.dataset.crate, cr = CRATES[kind];
    if (!confirm(`Open a ${cr.name} for ${cr.price} gold?`)) return;
    app.querySelectorAll('.open-crate').forEach((x) => { x.disabled = true; });
    const { data, error } = await sb.rpc('open_crate', { crate: kind });
    if (error) {
      shopScreen().then(() => {
        app.querySelector('.err').textContent = /open_crate/.test(error.message) ? "CRATES AREN'T SET UP YET. RE-RUN supabase/schema.sql." : error.message.toUpperCase();
      });
      return;
    }
    profile = { ...profile, gold: data.gold };
    crateReveal(kind, data, () => shopScreen());
  }));
  animateEmotes(() => profile.jersey_color);
  const buy = async (b) => {
    if (!configured) { err.textContent = 'BUYING NEEDS ONLINE MODE'; return; }
    const item = b.dataset.item, price = Number(b.dataset.price);
    const bk = item.replace(/^ball_/, ''), hb = HERO_BALLS[bk] || STYLE_BALLS[bk] || FOOD_BALLS[bk] || ROBO_BALLS[bk];
    const what = item === 'pack_buddy' ? 'the EARTH BUDDY PACK (every Earth Buddy you don\'t have yet)'
      : item.startsWith('pack_food_') ? `the ${HERO['ff_' + item.slice(10)].name} SET (skin + ball + cape)`
      : item.startsWith('pack_robo_') ? `the ${HERO['rb_' + item.slice(10)].name} SET (skin + ball + cape)`
      : item.startsWith('pack_set_') ? `the ${HERO['sk_' + item.slice(9)].name} SET (skin + ball + cape)`
      : HERO[item.replace(/^pack_/, '')] && item.startsWith('pack_') ? `the ${HERO[item.slice(5)].name} PACK (skin + ${HERO_BALLS[heroBallOf(item.slice(5))].name})`
      : item.startsWith('cape_') ? `the ${CAPES[item.slice(5)].name}`
      : item.startsWith('em_') ? `the ${EMOTES[item.slice(3)].name} celebration`
      : item.startsWith('ball_') && hb ? `the ${hb.name}` : `the ${skinName(item)} skin`;
    if (!confirm(`Buy ${what} for ${price} gold?`)) return;
    b.disabled = true;
    const { data, error } = await sb.rpc('buy_item', { item_id: item });
    if (error) {
      b.disabled = false;
      err.textContent = /buy_item/.test(error.message) ? "THE SHOP ISN'T SET UP YET. RE-RUN supabase/schema.sql." : error.message.toUpperCase();
      return;
    }
    profile = { ...profile, gold: data };
    shopScreen();
  };
  app.querySelectorAll('.buy').forEach((b) => b.addEventListener('click', () => buy(b)));
  // click a card (not its buy button) to see the item up close
  app.querySelectorAll('.sc').forEach((c) => {
    c.addEventListener('click', (e) => { if (!e.target.closest('.buy')) openItemPop(c, buy); });
    c.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); openItemPop(c, buy); } });
  });
}

// ------------------------------------------------------------------ BLOCK MINE EVENT (src/blockmine.js)
function blockMineScreen() {
  localStorage.setItem('bm-seen', '1');
  setScreen('<div class="screen bm-screen"></div>', 'black');
  if (configured) setMyStatus('menu');
  current = mountBlockMine(app.querySelector('.bm-screen'), {
    sb, configured, profile, onExit: () => menuScreen(),
    // picking a miner, buying and upgrades change what you own: reload your profile for the menu/inventory
    onProfile: async () => { if (!configured) return; const { data } = await sb.from('profiles').select('*').eq('id', profile.id).single(); if (data) profile = data; },
  });
}

// ------------------------------------------------------------------ inventory
let invTab = 'skins';
async function inventoryScreen() {
  const owned = await loadOwned();
  if (configured) {
    const { data } = await sb.from('profiles').select('*').eq('id', profile.id).single();
    if (data) profile = data;
    await medalLookup(); // updates myMedal: leaderboard skins only work while you hold the spot
  }
  const medal = myMedal;
  const metalKey = medal === 2 ? 'msilver' : medal === 3 ? 'mbronze' : null;
  let medalSkin = !!profile.medal_skin && !!metalKey; // wearing the silver/bronze skin
  let crownOn = profile.crown_on !== false;
  const myNeon = NEON_ORDER.filter((n) => owned.has(n));
  const hasGrinch = owned.has('grinch');
  const myCapes = CAPE_ORDER.filter((k) => owned.has('cape_' + k));   // capes you can pick from
  const hasCape = myCapes.length > 0;
  const myStyleSkins = STYLE_ORDER.map((k) => 'sk_' + k).filter((n) => owned.has(n));
  const myStyleBalls = STYLE_ORDER.filter((k) => owned.has('ball_' + k));
  const myFoodSkins = FOOD_ORDER.map((k) => 'ff_' + k).filter((n) => owned.has(n));
  const myFoodBalls = FOOD_ORDER.filter((k) => owned.has('ball_' + k));
  const myRoboSkins = ROBO_ORDER.map((k) => 'rb_' + k).filter((n) => owned.has(n));
  const myRoboBalls = ROBO_ORDER.filter((k) => owned.has('ball_' + k));
  const myHeroes = HERO_ORDER.filter((n) => owned.has(n));
  const myBuddies = [...BUDDY_ORDER, ...WATER_BUDDY_ORDER].filter((n) => owned.has(n));
  const mySunset = [...SUNSET_ORDER, ...DAILY_ALL].filter((n) => owned.has(n));
  const hasNeonBall = owned.has('ball_neon'), hasSword = owned.has('ball_sword');
  const myBalls = HERO_BALL_ORDER.filter((k) => owned.has('ball_' + k));
  const hasSanta = owned.has('santa'), hasXmasBall = owned.has('ball_xmas');
  const myXSkins = XMAS_SKIN_ORDER.filter((n) => owned.has(n));          // from the Christmas skin crate
  const myXBalls = XMAS_BALL_ORDER.filter((k) => owned.has('ball_' + k)); // from the Christmas ball crate
  const myBmBalls = Object.keys(BM_BALLS).filter((k) => owned.has('ball_' + k));   // Block Mine event
  const myBmSkins = BM_SKINS.filter((n) => owned.has(n));
  const hasArmor = owned.has('armor_wood');
  let armorOn = !!profile.armor_on && hasArmor;
  const armorLvl = Math.min(6, profile.armor_level | 0), armorWins = Math.min(6, profile.armor_wins | 0);
  const anyBall = hasNeonBall || hasSword || myBalls.length > 0 || hasXmasBall || myXBalls.length > 0 || myStyleBalls.length > 0 || myFoodBalls.length > 0 || myBmBalls.length > 0;
  const passItems = ['ball_neon', 'cape_xmas', 'ball_sword', 'grinch'].filter((i) => owned.has(i));
  let color = profile.jersey_color;
  let helmet = profile.helmet_color || null; // null = matches the jersey
  let ball = profile.ball_skin || null;       // null = normal football, 'neon', 'sword'
  let cape = capeOf(profile);                 // which cape you wear, or null
  if (cape && !myCapes.includes(cape)) cape = null;
  const swordLvl = Math.min(6, profile.sword_level | 0), swordWins = Math.min(6, profile.sword_wins | 0);
  const sw = (kind, c, hex, label) =>
    `<button class="sw ${isNeon(c) ? 'neon' : ''}" data-k="${kind}" data-c="${c}" title="${label}" aria-label="${label}" style="background:${hex};${isNeon(c) ? `--g:${NEON[c].glow}` : ''}"></button>`;
  const neonRow = (kind) => (myNeon.length
    ? `<div class="swatches wide neon-row">${myNeon.map((n) => sw(kind, n, NEON[n].hex, `${skinLabel(n)} ${kind === 'j' ? 'jersey' : 'helmet'}`)).join('')}</div>` : '');
  const ballPv = (b) => `<canvas class="ball-pv" data-ball="${b}" width="64" height="40"></canvas>`;
  const icon = (item, size = 24) => `<canvas class="px-icon" data-icon="${item}" width="${size * 2}" height="${size * 2}" style="width:${size}px;height:${size}px"></canvas>`;
  const canUpgrade = hasSword && swordLvl < 6;      // the upgrade track disappears once the sword is maxed
  const costumes = [
    ...(metalKey ? [{ key: metalKey, name: `${METAL[metalKey].name} (#${medal})`, metal: true }] : []),
    ...(hasSanta ? [{ key: 'santa', name: 'SANTA' }] : []),
    ...(hasGrinch ? [{ key: 'grinch', name: 'GRINCH' }] : []),
    ...myBuddies.map((n) => ({ key: n, name: HERO[n].name })),
    ...mySunset.map((n) => ({ key: n, name: HERO[n].name })),
    ...myHeroes.map((n) => ({ key: n, name: HERO[n].name })),
    ...myStyleSkins.map((n) => ({ key: n, name: HERO[n].name })),
    ...myFoodSkins.map((n) => ({ key: n, name: HERO[n].name })),
    ...myRoboSkins.map((n) => ({ key: n, name: HERO[n].name })),
    ...myXSkins.map((n) => ({ key: n, name: HERO[n].name })),
    ...(owned.has('bg_legend') ? [{ key: 'bg_legend', name: HERO.bg_legend.name + ' (BADGE)' }] : []),
    ...(owned.has('hk_hacker') ? [{ key: 'hk_hacker', name: HERO.hk_hacker.name + ' (INSANE)' }] : []),
    ...QUEST_SKINS.filter((k) => owned.has(k)).map((k) => ({ key: k, name: HERO[k].name + ' (QUEST)' })),
    ...myBmSkins.map((k) => ({ key: k, name: HERO[k].name + ' (EVENT)' })),
  ];
  const costumeBtn = (c) => `<button type="button" class="costume ${c.metal ? 'metal-sw' : ''}" ${c.metal ? 'data-metal="1"' : `data-k="j" data-c="${c.key}"`} title="${c.name}" aria-label="${c.name} skin">
      <canvas class="face-ic" data-face="${c.key}" width="54" height="54"></canvas><span>${c.name}</span></button>`;
  if (invTab === 'upgrades' && !canUpgrade) invTab = 'skins';
  if (invTab === 'armor' && !hasArmor) invTab = 'skins';
  const tabs = [['skins', 'SKINS'], ['helmet', 'HELMET'], ['balls', 'BALLS'], ['capes', 'CAPES'], ['emotes', 'EMOTES'], ...(hasArmor ? [['armor', 'ARMOR']] : []), ...(canUpgrade ? [['upgrades', 'UPGRADES']] : [])];
  const myEmotes = EMOTE_ORDER.filter((k) => EMOTES[k].free || owned.has('em_' + k));
  let emotes = emotesOf(profile).filter((k) => myEmotes.includes(k));
  setScreen(`
    <div class="screen center">
      <div class="card inventory">
        <div class="card-head"><h2>INVENTORY</h2><span class="gold"><i class="coin"></i>${goldText()}<span class="gold-label">GOLD</span></span></div>
        <div class="inv-top">
          <canvas class="preview" width="160" height="140"></canvas>
          <div class="inv-wearing">
            <p class="label">WEARING</p>
            <p class="w-line"><span class="dim">SKIN</span> <b class="w-skin"></b></p>
            <p class="w-line"><span class="dim">BALL</span> <b class="w-ball"></b></p>
            <p class="w-line"><span class="dim">CAPE</span> <b class="w-cape"></b></p>
          </div>
        </div>
        <div class="inv-tabs" role="tablist">
          ${tabs.map(([k, l]) => `<button type="button" class="inv-tab" role="tab" data-tab="${k}">${l}${(k === 'upgrades' && swordLvl < swordWins) || (k === 'armor' && armorLvl < armorWins) ? '<i class="new-dot"></i>' : ''}</button>`).join('')}
        </div>

        <section class="inv-panel" data-panel="skins">
          <p class="label">COLORS</p>
          <div class="swatches wide">${COLOR_ORDER.map((c) => sw('j', c, JERSEY_COLORS[c], `${c} jersey`)).join('')}</div>
          ${myNeon.length ? `<p class="label">NEON</p>${neonRow('j')}` : ''}
          <p class="label">COSTUMES</p>
          ${costumes.length ? `<div class="costumes">${costumes.map(costumeBtn).join('')}</div>`
            : '<p class="dim tiny">NO COSTUMES YET. GET SUPER HERO, ROBO BEAST AND DAILY SKINS IN THE SHOP.</p>'}
          ${medal === 1 ? `<div class="lb-skin gold have"><b>#1</b> CROWN ON YOUR SKIN <button class="btn small crown-toggle"></button></div>` : ''}
          <p class="dim tiny">${medal ? `YOU'RE #${medal} ON THE LEADERBOARD${medal === 1 ? '' : `, SO THE ${METAL[metalKey].name} SKIN IS YOURS`} WHILE YOU HOLD THAT SPOT.` : 'TOP 3 ON THE LEADERBOARD UNLOCKS A CROWN (#1), AN ALL-SILVER SKIN (#2) OR AN ALL-BRONZE SKIN (#3) WHILE YOU HOLD THAT SPOT.'}</p>
        </section>

        <section class="inv-panel" data-panel="helmet">
          <div class="helmet-picks">
            <div class="swatches wide">
              <button class="sw match" data-k="h" data-c="" title="Match jersey" aria-label="Helmet matches jersey">=</button>
              ${HELMET_ORDER.map((c) => sw('h', c, HELMET_COLORS[c], `${c} helmet`)).join('')}
            </div>
            ${neonRow('h')}
          </div>
          <p class="dim tiny grinch-note hidden">THE GRINCH SKIN'S COLORS CAN'T BE CHANGED.</p>
          <p class="dim tiny hero-note hidden">COSTUMES COME WITH THEIR OWN HELMET, SO IT CAN'T BE CHANGED.</p>
          <p class="dim tiny metal-note hidden">THE ${metalKey ? METAL[metalKey].name : ''} SKIN IS ALL ${metalKey ? METAL[metalKey].name : ''}: JERSEY, HELMET AND PANTS.</p>
        </section>

        <section class="inv-panel" data-panel="balls">
          <div class="ball-opts">
            <button class="ball-opt" data-b="">${ballPv('')}NORMAL</button>
            ${hasNeonBall && profile.neon_ball ? `<button class="ball-opt" data-b="neon">${ballPv('neon')}${skinLabel(profile.neon_ball)}</button>` : ''}
            ${hasSword ? `<button class="ball-opt" data-b="sword">${ballPv('sword')}${SWORD_LEVELS[swordLvl].name} SWORD</button>` : ''}
            ${myBalls.map((k) => `<button class="ball-opt" data-b="${k}">${ballPv(k)}${HERO_BALLS[k].name}</button>`).join('')}
            ${hasXmasBall ? `<button class="ball-opt" data-b="xmas">${ballPv('xmas')}CHRISTMAS BALL</button>` : ''}
            ${myXBalls.map((k) => `<button class="ball-opt" data-b="${k}">${ballPv(k)}${XMAS_BALLS[k].name}</button>`).join('')}
            ${myStyleBalls.map((k) => `<button class="ball-opt" data-b="${k}">${ballPv(k)}${STYLE_BALLS[k].name}</button>`).join('')}
            ${myFoodBalls.map((k) => `<button class="ball-opt" data-b="${k}">${ballPv(k)}${FOOD_BALLS[k].name}</button>`).join('')}
            ${myRoboBalls.map((k) => `<button class="ball-opt" data-b="${k}">${ballPv(k)}${ROBO_BALLS[k].name}</button>`).join('')}
            ${myBmBalls.map((k) => `<button class="ball-opt" data-b="${k}">${ballPv(k)}${k === 'pickaxe' ? `${PICK_LEVELS[Math.min(5, profile.pick_level | 0)].name} PICKAXE` : BM_BALLS[k].name}</button>`).join('')}
          </div>
          ${hasNeonBall && !profile.neon_ball ? `
            <div class="pick-neon">
              <p class="small">PICK YOUR NEON BALL COLOR. <b>YOU CAN ONLY CHOOSE ONCE!</b></p>
              <div class="swatches wide">${NEON_ORDER.map((n) => `<button class="sw neon nb" data-n="${n}" title="${skinLabel(n)} ball" aria-label="${skinLabel(n)} ball" style="background:${NEON[n].hex};--g:${NEON[n].glow}"></button>`).join('')}</div>
            </div>` : ''}
          <p class="dim tiny">EVERYONE SEES YOUR BALL WHEN YOUR TEAM HAS IT.</p>
        </section>

        <section class="inv-panel" data-panel="capes">
          <div class="cape-opts">
            <button class="cape-opt" data-cape="">NO CAPE</button>
            ${myCapes.map((k) => `<button class="cape-opt" data-cape="${k}"><canvas class="cape-pv" data-cape="${k}" width="72" height="72" aria-label="${CAPES[k].name}"></canvas>${CAPES[k].name}</button>`).join('')}
          </div>
          <p class="dim tiny">${hasCape ? 'ALL YOUR PLAYERS WEAR YOUR CAPE.' : 'NO CAPES YET. BUY ONE IN THE SHOP.'}</p>
        </section>

        <section class="inv-panel" data-panel="emotes">
          <p class="label">CELEBRATION WHEEL · <span class="em-count"></span>/${MAX_EMOTES}</p>
          <div class="emote-opts">
            ${myEmotes.map((k) => `<button type="button" class="emote-opt" data-em="${k}"><canvas class="emote-pv" data-em="${k}" width="96" height="96"></canvas><span>${EMOTES[k].name}</span></button>`).join('')}
          </div>
          <p class="dim tiny">PICK UP TO ${MAX_EMOTES}. THEY SHOW ON YOUR WHEEL AFTER EVERY TOUCHDOWN. GET MORE IN THE SHOP OR FROM BADGES.</p>
        </section>

        ${hasArmor ? `
        <section class="inv-panel" data-panel="armor">
          <p class="label">BLOCK MINE ARMOR · ${ARMOR_LEVELS[armorLvl].name}</p>
          <div class="row"><button class="btn small armor-toggle"></button></div>
          <div class="sword-line" role="list">
            ${ARMOR_LEVELS.map((L, i) => `
              <div class="sp ${i <= armorLvl ? 'done' : i <= armorWins ? 'ready' : 'locked'} ${i === armorLvl ? 'cur' : ''}" role="listitem">
                <span class="sp-win">${i === 0 ? 'START' : `WIN ${i}`}</span>
                <span class="sp-dot"></span>
                <i class="armor-chip" style="background:${L.blade};border-color:${L.dark}"></i>
                <span class="sp-name">${L.name}</span>
              </div>`).join('')}
          </div>
          <p class="dim tiny">IT GOES OVER ANY SKIN. EVERY ONLINE WIN AFTER YOU BOUGHT IT UNLOCKS THE NEXT TIER · WINS SO FAR: ${armorWins}/6.</p>
          ${armorLvl < 6 ? (armorLvl < armorWins ? `<button class="btn alt armor-up">🛡 UPGRADE TO ${ARMOR_LEVELS[armorLvl + 1].name}</button>`
            : `<p class="dim tiny">WIN 1 MORE ONLINE GAME TO UNLOCK ${ARMOR_LEVELS[armorLvl + 1].name}.</p>`) : '<p class="ok small">MAXED OUT: DARK STEEL!</p>'}
        </section>` : ''}
        ${canUpgrade ? `
        <section class="inv-panel" data-panel="upgrades">
          <p class="label">SWORD · ${SWORD_LEVELS[swordLvl].name}</p>
          <div class="sword-line" role="list">
            ${SWORD_LEVELS.map((L, i) => `
              <div class="sp ${i <= swordLvl ? 'done' : i <= swordWins ? 'ready' : 'locked'} ${i === swordLvl ? 'cur' : ''}" role="listitem">
                <span class="sp-win">${i === 0 ? 'START' : `WIN ${i}`}</span>
                <span class="sp-dot"></span>
                ${icon('sword_' + i, 40)}
                <span class="sp-name">${L.name}</span>
              </div>`).join('')}
          </div>
          <p class="dim tiny">EVERY ONLINE WIN AFTER YOU GOT THE SWORD UNLOCKS THE NEXT UPGRADE · WINS SO FAR: ${swordWins}/6. THIS TAB GOES AWAY ONCE IT'S NETHERITE.</p>
          ${swordLvl < swordWins ? `<button class="btn alt upgrade">⚔ UPGRADE TO ${SWORD_LEVELS[swordLvl + 1].name}</button>`
            : `<p class="dim tiny">WIN 1 MORE ONLINE GAME TO UNLOCK ${SWORD_LEVELS[swordLvl + 1].name}.</p>`}
        </section>` : ''}
        <p class="err"></p>
        <div class="row">
          <button class="btn save">SAVE</button>
          <button class="btn ghost back">BACK</button>
        </div>
      </div>
    </div>`);
  const err = app.querySelector('.err');
  const pv = app.querySelector('.preview');
  const matchBtn = app.querySelector('.sw.match');
  const painter = Object.assign(Object.create(Renderer.prototype), { x: pv.getContext('2d'), capeWind: true });
  const skinFor = (b) => ballSkinOf({ ...profile, ball_skin: b || null });
  const ballPainters = [...app.querySelectorAll('.ball-pv')].map((c) =>
    ({ c, p: Object.assign(Object.create(Renderer.prototype), { x: c.getContext('2d'), ballSkin: skinFor(c.dataset.ball) }) }));
  const capeCvs = [...app.querySelectorAll('.cape-pv')];
  const clear = (cv, s) => { const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(s, 0, 0, s, 0, 0); return c; };
  const crownBtn = app.querySelector('.crown-toggle');
  const draw = () => {
    const grinch = color === 'grinch' && !medalSkin;
    const heroOn = isHero(color) && !medalSkin;
    const fixed = grinch || heroOn || medalSkin; // helmet can't be picked
    app.querySelectorAll('[data-k=j]').forEach((b) => b.classList.toggle('on', !medalSkin && b.dataset.c === color));
    app.querySelector('.metal-sw')?.classList.toggle('on', medalSkin);
    app.querySelectorAll('.sw[data-k=h]').forEach((b) => { b.classList.toggle('on', !fixed && b.dataset.c === (helmet || '')); b.disabled = fixed; });
    app.querySelector('.helmet-picks').classList.toggle('locked', fixed);
    app.querySelector('.grinch-note').classList.toggle('hidden', !grinch);
    app.querySelector('.metal-note').classList.toggle('hidden', !medalSkin);
    app.querySelector('.hero-note').classList.toggle('hidden', !heroOn);
    if (crownBtn) { crownBtn.textContent = crownOn ? 'WEARING IT · TAKE OFF' : 'PUT IT ON'; crownBtn.classList.toggle('alt', !crownOn); }
    matchBtn.style.background = JERSEY_COLORS[color];
    matchBtn.style.color = /white|yellow/.test(color) ? '#000' : '#fff';
    app.querySelectorAll('.ball-opt').forEach((b) => b.classList.toggle('on', (b.dataset.b || null) === ball));
    app.querySelectorAll('.cape-opt').forEach((b) => b.classList.toggle('on', (b.dataset.cape || null) === cape));
    const t = performance.now() / 1000;
    // player preview: colors, cape, and the ball in hand
    clear(pv, 4);
    painter.time = t;
    painter.cape = cape;
    painter.ballSkin = skinFor(ball);
    painter.crown = medal === 1 && crownOn;
    painter.armor = armorOn ? 1 + armorLvl : 0;
    if (medalSkin) painter.drawPlayer(18, 33, JERSEY_COLORS[metalKey], 1, false, 0, 0, 0, 0, 0, 1, null);
    else painter.drawPlayer(18, 33, JERSEY_COLORS[color], 1, false, 0, 0, 0, 0, 0, 1, grinch || heroOn ? null : helmetHex({ color, helmet }));
    painter.cape = false;
    painter.crown = false;
    painter.armor = 0;
    const at = app.querySelector('.armor-toggle');
    if (at) { at.textContent = armorOn ? 'WEARING IT · TAKE OFF' : 'PUT IT ON'; at.classList.toggle('alt', !armorOn); }
    if (!medalSkin && isBuddy(color)) painter.ballArt(30, 22, 0, false, true); // held out to the side so it doesn't cover the face
    else painter.ballArt(24, 19, 0, false, true);
    for (const { c, p } of ballPainters) { clear(c, 2); p.time = t; p.ballArt(16, 10, 0, true, true); }
    capeCvs.forEach((c, i) => drawCapePreview(c, c.dataset.cape, t, i));
    faceCvs.forEach((c) => drawFace(c, c.dataset.face, t));
    // what you're wearing, by name
    app.querySelector('.w-skin').textContent = medalSkin ? METAL[metalKey].name : HERO[color] ? HERO[color].name : color === 'grinch' ? 'GRINCH' : isNeon(color) ? skinLabel(color) : String(color).toUpperCase();
    app.querySelector('.w-ball').textContent = (app.querySelector('.ball-opt.on') || { textContent: 'NORMAL' }).textContent.trim();
    app.querySelector('.w-cape').textContent = cape ? CAPES[cape].name : 'NONE';
  };
  const faceCvs = [...app.querySelectorAll('.face-ic')];
  const showTab = (k) => {
    invTab = k;
    app.querySelectorAll('.inv-tab').forEach((b) => { const on = b.dataset.tab === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    app.querySelectorAll('.inv-panel').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== k));
  };
  app.querySelectorAll('.inv-tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  showTab(invTab);
  draw();
  const stopIcons = animateIcons(app.querySelector('.inventory'));
  // keep the glow pulsing, the cape waving and the embers flying in the previews
  const pulse = setInterval(() => { if (pv.isConnected) draw(); }, 60);
  current = () => { clearInterval(pulse); stopIcons(); };
  app.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.k === 'j') { color = b.dataset.c; medalSkin = false; }
    else helmet = b.dataset.c || null;
    draw();
  }));
  app.querySelector('.metal-sw')?.addEventListener('click', () => { medalSkin = true; draw(); });
  if (crownBtn) crownBtn.onclick = () => { crownOn = !crownOn; draw(); };
  app.querySelectorAll('.ball-opt').forEach((b) => b.addEventListener('click', () => { ball = b.dataset.b || null; draw(); }));
  app.querySelectorAll('.cape-opt').forEach((b) => b.addEventListener('click', () => { cape = b.dataset.cape || null; draw(); }));
  app.querySelectorAll('.nb').forEach((b) => b.addEventListener('click', async () => {
    const n = b.dataset.n;
    if (!confirm(`Make ${skinLabel(n)} your neon ball? You can only choose once!`)) return;
    const { error } = await sb.rpc('choose_neon_ball', { color: n });
    if (error) { err.textContent = error.message.toUpperCase(); return; }
    inventoryScreen();
  }));
  app.querySelector('.armor-toggle')?.addEventListener('click', () => { armorOn = !armorOn; draw(); });
  const aup = app.querySelector('.armor-up');
  if (aup) aup.onclick = async () => {
    aup.disabled = true;
    const { data, error } = await sb.rpc('upgrade_armor');
    if (error) { aup.disabled = false; err.textContent = /upgrade_armor/.test(error.message) ? 'RE-RUN supabase/schema.sql' : error.message.toUpperCase(); return; }
    toast(`<div><b>ARMOR UPGRADED!</b><br>YOU NOW HAVE ${ARMOR_LEVELS[data].name} ARMOR.</div>`);
    inventoryScreen();
  };
  const up = app.querySelector('.upgrade');
  if (up) up.onclick = async () => {
    up.disabled = true;
    const { data, error } = await sb.rpc('upgrade_sword');
    if (error) { up.disabled = false; err.textContent = error.message.toUpperCase(); return; }
    toast(`<canvas class="px-icon" data-icon="sword_${data}" width="64" height="64" style="width:32px;height:32px"></canvas><div><b>SWORD UPGRADED!</b><br>YOU NOW HAVE THE ${SWORD_LEVELS[data].name} SWORD.</div>`);
    inventoryScreen();
  };
  const emBtns = [...app.querySelectorAll('.emote-opt')];
  const drawEm = () => {
    emBtns.forEach((b) => b.classList.toggle('on', emotes.includes(b.dataset.em)));
    const n = app.querySelector('.em-count'); if (n) n.textContent = String(emotes.length);
  };
  emBtns.forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.em;
    if (emotes.includes(k)) emotes = emotes.filter((x) => x !== k);
    else if (emotes.length < MAX_EMOTES) emotes = [...emotes, k];
    else { err.textContent = `YOUR WHEEL HOLDS ${MAX_EMOTES}. TAKE ONE OFF FIRST.`; return; }
    err.textContent = '';
    drawEm();
  }));
  drawEm();
  animateEmotes(() => color);
  app.querySelector('.back').onclick = () => menuScreen();
  app.querySelector('.save').onclick = async () => {
    if (color === 'grinch' || isHero(color)) helmet = null;
    const changes = { jersey_color: color, helmet_color: helmet };
    if (emotes.join() !== emotesOf(profile).join()) changes.emotes = emotes;
    if (anyBall) changes.ball_skin = ball;
    if (hasCape) { changes.cape_on = !!cape; if (cape) changes.cape_skin = cape; }
    if (metalKey) changes.medal_skin = medalSkin;
    if (medal === 1) changes.crown_on = crownOn;
    if (hasArmor) changes.armor_on = armorOn;
    if (!configured) {
      profile = { ...profile, ...changes };
      localStorage.setItem(LOCAL_KEY, JSON.stringify(profile));
      return menuScreen();
    }
    const { error } = await sb.from('profiles').update(changes).eq('id', profile.id);
    if (error) {
      const m = error.message || '';
      err.textContent = /DON'T OWN|NEON BALL|CAPE|EMOTE/.test(m) ? m.toUpperCase()
        : /helmet_color|jersey_color|ball_skin|cape_on|cape_skin|medal_skin|crown_on|emotes|armor_on/i.test(m) ? "NEW ITEMS AREN'T SET UP YET. RE-RUN supabase/schema.sql." : 'COULD NOT SAVE. TRY AGAIN.';
      return;
    }
    profile = { ...profile, ...changes };
    menuScreen();
  };
}

// Every item the admin can give (admin_give_item in schema.sql), exclusives first
const GIVE_ITEMS = () => [
  ['santa', 'SANTA SKIN (EXCLUSIVE)'], ['ball_xmas', 'CHRISTMAS BALL (EXCLUSIVE)'],
  ['grinch', 'GRINCH SKIN'], ['cape_xmas', 'CHRISTMAS CAPE'], ['ball_sword', 'SWORD BALL'], ['ball_neon', 'NEON BALL'],
  ['hk_hacker', 'HACKER SKIN (INSANE)'],
  ...[...BUDDY_ORDER, ...WATER_BUDDY_ORDER].map((n) => [n, `${HERO[n].name} SKIN`]),
  ...SUNSET_ORDER.map((n) => [n, `${HERO[n].name} SKIN`]),
  ...DAILY_ALL.map((n) => [n, `${HERO[n].name} SKIN`]),
  ...HERO_ORDER.map((n) => [n, `${HERO[n].name} SKIN`]),
  ...HERO_BALL_ORDER.map((k) => ['ball_' + k, HERO_BALLS[k].name]),
  ...NEON_ORDER.map((n) => [n, `${skinLabel(n)} NEON SKIN`]),
  ...XMAS_SKIN_ORDER.map((n) => [n, `${HERO[n].name} SKIN (CRATE)`]),
  ...XMAS_BALL_ORDER.map((k) => ['ball_' + k, `${XMAS_BALLS[k].name} (CRATE)`]),
  ...STYLE_ORDER.map((k) => ['sk_' + k, `${HERO['sk_' + k].name} SKIN`]),
  ...STYLE_ORDER.map((k) => ['ball_' + k, STYLE_BALLS[k].name]),
  ...STYLE_ORDER.map((k) => ['cape_' + k, CAPES[k].name]),
  ...FOOD_ORDER.map((k) => ['ff_' + k, `${HERO['ff_' + k].name} SKIN`]),
  ...FOOD_ORDER.map((k) => ['ball_' + k, FOOD_BALLS[k].name]),
  ...FOOD_ORDER.map((k) => ['cape_' + k, CAPES[k].name]),
  ...ROBO_ORDER.map((k) => ['rb_' + k, `${HERO['rb_' + k].name} SKIN`]),
  ...ROBO_ORDER.map((k) => ['ball_' + k, ROBO_BALLS[k].name]),
  ...ROBO_ORDER.map((k) => ['cape_' + k, CAPES[k].name]),
  ...EMOTE_SHOP.map((k) => ['em_' + k, `${EMOTES[k].name} EMOTE`]),
  ...['em_robot', 'em_backflip', 'cape_hof', 'bg_legend'].map((k) => [k, `${badgeItemName(k)} (BADGE)`]),
  ...QUEST_SKINS.map((k) => [k, `${HERO[k].name} SKIN (QUEST)`]),
  ...QUEST_CAPES.map((k) => ['cape_' + k, `${CAPES[k].name} (QUEST)`]),
  ...BM_SKINS.map((k) => [k, `${HERO[k].name} SKIN (EVENT)`]),
  ...Object.keys(BM_BALLS).map((k) => ['ball_' + k, `${BM_BALLS[k].name}${k === 'pickaxe' ? ' BALL' : ''} (EVENT)`]),
  ...BM_CAPES.map((k) => ['cape_' + k, `${CAPES[k].name} (EVENT)`]),
  ['armor_wood', 'WOODEN ARMOR (EVENT)'],
];

// ------------------------------------------------------------------ suggestions
function suggestScreen() {
  setScreen(`
    <div class="screen center">
      <div class="card suggest">
        <h2>SUGGESTIONS</h2>
        <p class="dim small">WHAT SHOULD BE ADDED NEXT? THE DEVELOPER READS EVERY ONE.</p>
        <textarea maxlength="1000" rows="6" placeholder="Your idea..."></textarea>
        <p class="err"></p>
        <div class="row">
          <button class="btn send">SEND</button>
          <button class="btn ghost back">BACK</button>
        </div>
      </div>
    </div>`);
  const ta = app.querySelector('textarea');
  const err = app.querySelector('.err');
  app.querySelector('.back').onclick = () => menuScreen();
  app.querySelector('.send').onclick = async (e) => {
    const body = ta.value.trim();
    if (!body) { err.textContent = 'TYPE A SUGGESTION FIRST'; return; }
    if (!configured) { err.textContent = 'SUGGESTIONS NEED ONLINE MODE (SEE README)'; return; }
    e.target.disabled = true;
    const { error } = await sb.from('suggestions').insert({ body, user_id: profile.id });
    e.target.disabled = false;
    if (error) { err.textContent = error.message.toUpperCase(); return; }
    ta.value = '';
    err.className = 'ok';
    err.textContent = 'SENT! THANK YOU.';
  };
}

// ------------------------------------------------------------------ admin
// Only AcaciaBoat_ can open this. The database checks it again on every action.
async function adminScreen(tab = 'players') {
  if (!configured || !isAdmin()) {
    setScreen(`<div class="screen center"><div class="card"><h2>NOT ALLOWED</h2><p class="dim small">THIS PAGE IS ONLY FOR THE GAME'S OWNER.</p><div class="row"><button class="btn back">MENU</button></div></div></div>`);
    app.querySelector('.back').onclick = () => go('/');
    return;
  }
  setScreen(`<div class="screen admin">
    <div class="admin-head"><h2>ADMIN PANEL</h2><button class="btn small back">MENU</button></div>
    <div class="tabs row">
      <button class="btn small ${tab === 'players' ? 'alt' : 'ghost'}" data-tab="players">PLAYERS</button>
      <button class="btn small ${tab === 'stats' ? 'alt' : 'ghost'}" data-tab="stats">STATS</button>
      <button class="btn small ${tab === 'suggestions' ? 'alt' : 'ghost'}" data-tab="suggestions">SUGGESTIONS</button>
      <button class="btn small ${tab === 'live' ? 'alt' : 'ghost'}" data-tab="live">LIVE GAMES</button>
      <button class="btn small ${tab === 'replays' ? 'alt' : 'ghost'}" data-tab="replays">REPLAYS</button>
      <button class="btn small ${tab === 'flags' ? 'alt' : 'ghost'}" data-tab="flags">ALERTS</button>
      <button class="btn small ${tab === 'votes' ? 'alt' : 'ghost'}" data-tab="votes">VOTES</button>
    </div>
    <div class="admin-body"></div>
  </div>`);
  app.querySelector('.back').onclick = () => go('/');
  app.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => adminScreen(b.dataset.tab); });
  const body = app.querySelector('.admin-body');
  // New alerts since the admin last opened ALERTS
  const flagTab = app.querySelector('[data-tab=flags]');
  if (tab !== 'flags') sb.rpc('admin_new_flags').then(({ data }) => { if (data > 0 && flagTab.isConnected) flagTab.innerHTML = `ALERTS <i class="flag-count">${data}</i>`; }, () => {});
  if (tab === 'players') return adminPlayers(body);
  if (tab === 'live') return adminLive(body);
  if (tab === 'replays') return adminReplays(body);
  if (tab === 'stats') return adminStats(body);
  if (tab === 'flags') return adminFlags(body);
  if (tab === 'votes') return adminVotes(body);
  return adminSuggestions(body);
}

// STATS: totals for the whole game (admin_stats in schema.sql) + who's online right now
async function adminStats(body) {
  body.innerHTML = '<p class="dim small">LOADING...</p>';
  const { data: s, error } = await sb.rpc('admin_stats');
  if (!body.isConnected) return;
  if (error) { body.innerHTML = `<p class="err">${esc(/admin_stats/.test(error.message) ? 'RE-RUN supabase/schema.sql TO SEE STATS' : error.message.toUpperCase())}</p>`; return; }
  const online = onlinePlayers();
  const inGame = online.filter((p) => p.status === 'game').length;
  const n = (v) => Number(v || 0).toLocaleString();
  const tile = (label, value, sub = '') => `<div class="stat-tile"><span class="dim tiny">${label}</span><b>${value}</b>${sub ? `<span class="dim tiny">${sub}</span>` : ''}</div>`;
  const days = s.signups || [];
  const max = Math.max(1, ...days.map((d) => d.n));
  body.innerHTML = `
    <h3 class="stat-h">PLAYERS</h3>
    <div class="stat-grid">
      ${tile('TOTAL PLAYERS', n(s.players))}
      ${tile('ONLINE NOW', n(online.length), `${inGame} IN A GAME`)}
      ${tile('NEW TODAY', n(s.new_today))}
      ${tile('NEW THIS WEEK', n(s.new_week))}
      ${tile('NEW THIS MONTH', n(s.new_month))}
      ${tile('PLAYED THIS WEEK', n(s.active_week), 'PLAYERS WHO PLAYED A GAME')}
    </div>
    <h3 class="stat-h">GAMES</h3>
    <div class="stat-grid">
      ${tile('ONLINE GAMES LIVE', n(s.online_live))}
      ${tile('ONLINE GAMES TODAY', n(s.online_today))}
      ${tile('ONLINE GAMES · 7 DAYS', n(s.online_week))}
      ${tile('VS COMPUTER TODAY', n(s.ai_today), 'MEDIUM AND UP')}
      ${tile('VS COMPUTER · 7 DAYS', n(s.ai_week))}
      ${tile('DYNASTY TEAMS', n(s.dynasty_players), `${n(s.dynasty_titles)} TITLES WON`)}
    </div>
    <h3 class="stat-h">ECONOMY + RULES</h3>
    <div class="stat-grid">
      ${tile('GOLD OWNED', n(s.gold_total), 'BY ALL PLAYERS')}
      ${tile('ITEMS OWNED', n(s.items_owned))}
      ${tile('AVERAGE RANK', s.avg_rank ?? '-', `TOP: ${n(s.top_rank)}`)}
      ${tile('BANNED NOW', n(s.banned))}
      ${tile('WARNED NOW', n(s.warned))}
    </div>
    <h3 class="stat-h">NEW PLAYERS · LAST 14 DAYS</h3>
    <div class="signup-chart">${days.map((d) => `<div class="sbar" title="${d.day}: ${d.n}"><span class="dim tiny">${d.n}</span><i style="height:${Math.round((d.n / max) * 100)}%"></i><span class="dim tiny">${String(d.day).slice(5).replace('-', '/')}</span></div>`).join('')}</div>
    <div class="row"><button class="btn small ghost refresh">REFRESH</button></div>`;
  body.querySelector('.refresh').onclick = () => adminStats(body);
}

// Vote totals (only the admin can see them). New votes: insert a row into the polls table.
async function adminVotes(body) {
  body.innerHTML = '<p class="dim">LOADING...</p>';
  const { data, error } = await sb.rpc('admin_poll_results');
  if (!body.isConnected) return;
  if (error) { body.innerHTML = `<p class="err">${esc(/admin_poll_results/.test(error.message) ? 'RE-RUN supabase/schema.sql TO SEE VOTES' : error.message.toUpperCase())}</p>`; return; }
  if (!data.length) { body.innerHTML = '<p class="dim">NO VOTES YET.</p>'; return; }
  body.innerHTML = `<div class="flags-head row"><p class="dim small">ONLY YOU CAN SEE THESE TOTALS. TO ADD A VOTE, ADD A ROW TO THE polls TABLE IN SUPABASE.</p>
    <button class="btn small ghost refresh">REFRESH</button></div>` + data.map((p) => {
    const total = p.yes + p.no, pct = total ? Math.round((p.yes / total) * 100) : 0;
    return `<div class="prow vote-result">
      <div><b>${esc(p.title)}</b> ${p.active ? '<span class="ok">OPEN</span>' : '<span class="dim">CLOSED</span>'}</div>
      <div class="vote-bar" title="${pct}% YES"><i style="width:${pct}%"></i></div>
      <div class="small"><span class="vote-y">YES ${p.yes}</span> · <span class="vote-n">NO ${p.no}</span> · ${total} VOTE${total === 1 ? '' : 'S'}${total ? ` · ${pct}% YES` : ''}</div>
    </div>`;
  }).join('');
  body.querySelector('.refresh').onclick = () => adminVotes(body);
}

// ALERTS: chat rule breaks and cheat checks (schema.sql _flag / _cheat_check). Alerts never punish anyone by
// themselves. WARN / BAN sends the player the reason and clears their alerts until they get flagged again;
// DISMISS just hides the alert. A player flagged again shows what already happened this month on the same alert.
const ALERT_KINDS = {
  spam: { name: 'SPAM', reason: 'SPAMMING', info: (f) => `${f.msgs} MESSAGES · AUTO-MUTED 5 MIN` },
  words: { name: 'BAD WORDS', reason: 'INAPPROPRIATE LANGUAGE', info: (f) => `${f.msgs} MESSAGES TODAY` },
  caps: { name: 'CAPS / FLOODING', reason: 'SPAMMING', info: (f) => `${f.msgs} MESSAGES TODAY` },
  quitfarm: { name: 'QUIT FARMING', reason: 'CHEATING', info: (f) => `${f.msgs} QUICK QUITS` },
  alt: { name: 'ALT ACCOUNT?', reason: 'CHEATING', info: (f) => `${f.msgs} GAMES` },
};
async function adminFlags(body) {
  body.innerHTML = '<p class="dim">LOADING...</p>';
  const { data, error } = await sb.rpc('admin_flags');
  if (!body.isConnected) return;
  if (error) {
    body.innerHTML = `<p class="err">${esc(/admin_flags|other_name|does not exist/.test(error.message) ? 'RE-RUN supabase/schema.sql TO SEE ALERTS' : error.message.toUpperCase())}</p>`;
    return;
  }
  sb.rpc('admin_flags_seen').then(() => {}, () => {}); // opening the tab = seen
  const head = `<div class="row flags-head"><p class="dim small">ALERTS FOR SPAM (5+ MESSAGES IN 10 SECONDS OR THE SAME MESSAGE 3 TIMES: AUTO-MUTED 5 MIN), BAD WORDS OR ALL CAPS (3+ IN A DAY),
    QUIT FARMING (QUITTING TO THE SAME PLAYER IN UNDER 2 MINUTES) AND ALT ACCOUNTS (NEW ACCOUNTS THAT ONLY PLAY ONE PERSON).
    WARN OR BAN CLEARS THE ALERT UNTIL THEY GET FLAGGED AGAIN. WARNINGS OLDER THAN A MONTH ARE DELETED.</p>
    <button class="btn small ghost refresh">REFRESH</button></div><p class="err msg"></p>`;
  if (!data.length) {
    body.innerHTML = head + '<p class="dim">NO ALERTS. ALL CLEAR!</p>';
    body.querySelector('.refresh').onclick = () => adminFlags(body);
    return;
  }
  const ago = (ts) => {
    const s = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
    return s < 60 ? 'JUST NOW' : s < 3600 ? `${Math.floor(s / 60)} MIN AGO` : s < 86400 ? `${Math.floor(s / 3600)} HR AGO` : `${Math.floor(s / 86400)} DAY${s < 172800 ? '' : 'S'} AGO`;
  };
  const future = (ts) => ts && new Date(ts).getTime() > Date.now();
  body.innerHTML = head + `<div class="flags">${data.map((f, i) => {
    const k = ALERT_KINDS[f.kind] || ALERT_KINDS.spam;
    const game = f.kind === 'quitfarm' || f.kind === 'alt';
    const state = [
      f.banned ? '<span class="err">BANNED FOREVER</span>' : future(f.banned_until) ? `<span class="err">BANNED · ${timeLeftText(f.banned_until)} LEFT</span>` : '',
      future(f.muted_until) ? `<span class="warn-tag">MUTED · ${timeLeftText(f.muted_until)} LEFT</span>` : '',
    ].join(' ');
    const month = [f.warns_month ? `WARNED ${f.warns_month}×` : '', f.bans_month ? `BANNED ${f.bans_month}×` : ''].filter(Boolean).join(' · ');
    return `<div class="prow flag ${f.kind} ${f.seen ? '' : 'unseen'}" data-i="${i}">
      <div class="pinfo">
        <div><span class="flag-kind">${k.name}</span> <b>${esc(f.display_name)}</b> <span class="dim">@${esc(f.username)}</span>
          ${f.seen ? '' : '<span class="new-tag">NEW</span>'} ${state}
          ${month ? `<span class="month-tag" title="Already handled this month">ALREADY ${month} THIS MONTH</span>` : ''}</div>
        <div class="dim small">${ago(f.last_at)} · ${game ? 'ONLINE GAMES' : f.channel === 'global' ? 'GLOBAL CHAT' : 'GAME CHAT'} · ${k.info(f)}${game && f.other_name ? ` · WITH ${esc(f.other_name.toUpperCase())}` : ''}</div>
        <div class="flag-msg">${game ? '' : f.kind === 'words' ? 'SAID: ' : 'LAST: '}<q>${esc(f.body)}</q></div>
      </div>
      <div class="pact">
        ${game && f.other_id ? `<label class="inline">WHO <select class="who"><option value="${f.user_id}">${esc(f.display_name)}</option><option value="${f.other_id}">${esc(f.other_name || 'OTHER PLAYER')}</option></select></label>` : ''}
        <label class="inline">MINUTES <input class="mins" type="number" min="1" step="1" placeholder="${game ? 'BLANK = FOREVER' : '5'}"></label>
        <label class="inline">MESSAGE <input class="note" maxlength="300" placeholder="OPTIONAL, SENT TO THE PLAYER"></label>
        <button class="btn small ghost warn">WARN</button>
        <button class="btn small ghost ban">BAN</button>
        <button class="btn small ghost dismiss" title="Hide this alert (nothing happens to the player)">DISMISS</button>
      </div></div>`;
  }).join('')}</div>`;
  const msg = body.querySelector('.msg');
  const say = (text, good = false) => { msg.className = good ? 'ok msg' : 'err msg'; msg.textContent = text; };
  body.querySelector('.refresh').onclick = () => adminFlags(body);
  body.querySelectorAll('.flag').forEach((row) => {
    const f = data[+row.dataset.i];
    const reason = (ALERT_KINDS[f.kind] || ALERT_KINDS.spam).reason;
    const who = () => row.querySelector('.who')?.value || f.user_id;
    const name = () => (who() === f.other_id ? f.other_name || 'THE OTHER PLAYER' : f.display_name);
    const readMins = () => {
      const raw = row.querySelector('.mins').value.trim();
      if (!raw) return null;
      const n = Number(raw);
      return Number.isInteger(n) && n >= 1 && n <= 525600 ? n : NaN;
    };
    const note = () => row.querySelector('.note').value;
    row.querySelector('.warn').onclick = async () => {
      const m = readMins();
      if (m === null || Number.isNaN(m)) return say('TYPE HOW MANY MINUTES TO WARN FOR (1 TO 525600)');
      const e = await modAction('warn', who(), m, reason, note());
      if (e) return say(e);
      say(`${name().toUpperCase()} WAS MUTED FOR ${modDur(m)} BECAUSE OF ${reason}.`, true);
      setTimeout(() => adminFlags(body), 1200);
    };
    row.querySelector('.ban').onclick = async () => {
      const m = readMins();
      if (Number.isNaN(m)) return say('MINUTES MUST BE A WHOLE NUMBER FROM 1 TO 525600 (BLANK = PERMANENT)');
      if (!confirm(`Ban ${name()} ${m ? 'for ' + modDur(m).toLowerCase() : 'PERMANENTLY'} because of ${reason.toLowerCase()}?`)) return;
      const e = await modAction('ban', who(), m, reason, note());
      if (e) return say(e);
      say(`${name().toUpperCase()} WAS BANNED ${m ? 'FOR ' + modDur(m) : 'PERMANENTLY'} BECAUSE OF ${reason}.`, true);
      setTimeout(() => adminFlags(body), 1200);
    };
    row.querySelector('.dismiss').onclick = async () => {
      const { error: e } = await sb.rpc('admin_dismiss_flag', { fid: f.id });
      if (e) return say(/admin_dismiss_flag/.test(e.message) ? 'RE-RUN supabase/schema.sql' : e.message.toUpperCase());
      row.remove();
      if (!body.querySelector('.flag')) adminFlags(body);
    };
  });
}

// One popup when the admin opens the game and there are new alerts (once per visit)
async function adminAlertPopup() {
  if (!configured || !isAdmin() || sessionStorage.getItem('alert-pop') || document.querySelector('.duel-pop')) return;
  const { data } = await sb.rpc('admin_new_flags');
  if (!(data > 0) || !app.querySelector('.menu')) return;
  sessionStorage.setItem('alert-pop', '1');
  await new Promise((done) => {
    const pop = document.createElement('div');
    pop.className = 'duel-pop alert-pop';
    pop.innerHTML = `<div class="duel-card" role="dialog" aria-modal="true" aria-label="New alerts">
      <h2 class="duel-title">⚠ ${data} NEW ALERT${data === 1 ? '' : 'S'}</h2>
      <p class="duel-text">SOMEONE BROKE THE CHAT RULES OR MIGHT BE CHEATING.</p>
      <div class="row"><button class="btn alt open">OPEN ALERTS</button><button class="btn ghost later">LATER</button></div></div>`;
    const close = () => { pop.remove(); done(); };
    pop.querySelector('.later').onclick = close;
    pop.querySelector('.open').onclick = () => { close(); go('/admin'); setTimeout(() => adminScreen('flags'), 0); };
    document.body.appendChild(pop);
  });
}

// Games being played right now (online games, then games vs the computer); WATCH opens a live view
function adminLive(body) {
  body.innerHTML = '<p class="dim">LOADING...</p>';
  const ago = (t) => { const mins = Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 60000)); return mins ? mins + ' MIN AGO' : 'JUST NOW'; };
  const load = async () => {
    if (!body.isConnected) return clearInterval(timer);
    const { data, error } = await sb.rpc('admin_live_matches');
    if (!body.isConnected) return;
    // Games vs the computer aren't in the database (easy ones aren't saved at all): players say so in their online status
    const bots = onlinePlayers().filter((p) => p.status === 'game' && p.bot && p.bot.ch).map((p) => ({
      id: p.bot.ch, channel: p.bot.ch, p1_name: p.name || p.username, p2_name: `CPU · ${String(p.bot.level || 'easy').toUpperCase()}`,
      p1_score: (p.bot.s || [])[0] || 0, p2_score: (p.bot.s || [])[1] || 0, started: p.bot.started, mode: statusMode(p), level: p.bot.level,
    }));
    const err = error ? `<p class="err">${esc(/admin_live_matches/.test(error.message) ? 'RE-RUN supabase/schema.sql TO WATCH LIVE GAMES' : error.message.toUpperCase())}</p>` : '';
    const games = [...(error ? [] : data), ...bots];
    if (!games.length) { body.innerHTML = err || '<p class="dim">NO GAMES RIGHT NOW. THIS LIST UPDATES BY ITSELF.</p>'; return; }
    body.innerHTML = err + `<div class="live-games">${games.map((m, i) => `<div class="live-game ${m.channel ? 'bot-game' : ''}">
        <div><div class="vs">${esc(m.p1_name)} ${m.p1_score} - ${m.p2_score} ${esc(m.p2_name)}</div>
        <div class="meta">${m.channel ? `VS BOT · ${MODE_NAMES[m.mode] || 'FULL GAME'} · ${String(m.level || 'easy').toUpperCase()}` : `${m.kind === 'challenge' ? 'DUEL' : 'RANKED'} · ${MODE_NAMES[m.mode || (m.kind === 'showdown' ? 'ot' : 'full')]}`} · STARTED ${ago(m.started)}</div></div>
        <button class="btn small watch" data-i="${i}">WATCH</button></div>`).join('')}</div>`;
    body.querySelectorAll('.watch').forEach((b) => b.addEventListener('click', () => { clearInterval(timer); spectate(games[+b.dataset.i]); }));
  };
  const timer = setInterval(load, 5000);
  load();
}

// REPLAYS: search a player, see their recent games (each player's 10 newest, up to 14 days), watch one
// from either player's own view. Recorded by the host's browser (save_replay in schema.sql).
let replaySearch = '';
const REPLAY_KINDS = { ranked: 'RANKED', challenge: 'DUEL', showdown: 'RANKED', dynasty: 'DYNASTY', ai_easy: 'VS CPU EASY', ai_medium: 'VS CPU MEDIUM', ai_hard: 'VS CPU HARD', ai_insane: 'VS CPU INSANE' };
async function adminReplays(body) {
  body.innerHTML = `<form class="row replay-search"><input name="q" placeholder="PLAYER NAME (EMPTY = NEWEST GAMES)" value="${esc(replaySearch)}" maxlength="30"><button class="btn small">SEARCH</button></form>
    <p class="dim tiny">EVERY GAME IS RECORDED (ONLINE, VS THE COMPUTER, DYNASTY). EACH PLAYER'S 10 NEWEST GAMES ARE KEPT, UP TO 14 DAYS.</p>
    <div class="replay-list"><p class="dim small">LOADING...</p></div>`;
  const list = body.querySelector('.replay-list');
  body.querySelector('form').onsubmit = (e) => { e.preventDefault(); replaySearch = e.target.q.value.trim(); adminReplays(body); };
  const { data, error } = await sb.rpc('admin_replays', { q: replaySearch });
  if (!list.isConnected) return;
  if (error) { list.innerHTML = `<p class="err">${esc(/admin_replays/.test(error.message) ? 'RE-RUN supabase/schema.sql TO SEE REPLAYS' : error.message.toUpperCase())}</p>`; return; }
  if (!data.length) { list.innerHTML = `<p class="dim">${replaySearch ? 'NO SAVED GAMES FOR THAT PLAYER.' : 'NO SAVED GAMES YET. GAMES PLAYED FROM NOW ON SHOW UP HERE.'}</p>`; return; }
  const len = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const when = (t) => {
    const m = Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 60000));
    return m < 1 ? 'JUST NOW' : m < 60 ? `${m} MIN AGO` : m < 1440 ? `${Math.floor(m / 60)}H AGO` : `${Math.floor(m / 1440)}D AGO`;
  };
  const q = replaySearch.toLowerCase();
  const hit = (name) => q && String(name).toLowerCase().includes(q);
  list.innerHTML = `<div class="live-games">${data.map((r, i) => `<div class="live-game replay-row">
      <div><div class="vs"><span class="${hit(r.p1_name) ? 'hi' : ''}">${esc(r.p1_name)}</span> ${r.score_a} - ${r.score_b} <span class="${hit(r.p2_name) ? 'hi' : ''}">${esc(r.p2_name)}</span></div>
      <div class="meta">${REPLAY_KINDS[r.kind] || esc(r.kind).toUpperCase()} · ${MODE_NAMES[r.mode] || 'FULL GAME'} · ${len(r.secs)}${r.finished ? '' : ' · LEFT EARLY'} · ${when(r.created_at)}</div></div>
      <div class="row replay-btns">
        <button class="btn small watch-rp" data-i="${i}" data-side="A">WATCH AS ${esc(r.p1_name)}</button>
        ${r.p2 ? `<button class="btn small watch-rp" data-i="${i}" data-side="B">WATCH AS ${esc(r.p2_name)}</button>` : ''}
      </div></div>`).join('')}</div>`;
  list.querySelectorAll('.watch-rp').forEach((b) => b.addEventListener('click', async () => {
    const r = data[+b.dataset.i];
    b.disabled = true; b.textContent = 'LOADING...';
    try {
      const { data: d, error: e2 } = await sb.rpc('admin_replay', { rid: r.id });
      if (e2) throw e2;
      const rec = await unpackReplay(d);
      const side = b.dataset.side;
      setScreen('<div class="game-root"></div>', 'black');
      const h = watchReplay(app.querySelector('.game-root'), { rec, side, title: `${r.p1_name} VS ${r.p2_name} · ${side === 'A' ? r.p1_name : r.p2_name}'S VIEW`,
        onExit: () => { current = null; adminScreen('replays'); } });
      current = h.cleanup;
    } catch (err) {
      b.disabled = false; b.textContent = 'COULD NOT LOAD';
      console.error(err);
    }
  }));
}

function spectate(match) {
  setScreen('<div class="game-root"></div>', 'black');
  const h = watchMatch(app.querySelector('.game-root'), { sb, match, admin: true, me: profile, onExit: () => { current = null; adminScreen('live'); } });
  current = h.cleanup;
}

// How the PLAYERS list can be sorted: [label, column, ascending]
const ADMIN_SORTS = {
  rank: ['RANK: HIGH TO LOW', 'rank', false],
  rank_low: ['RANK: LOW TO HIGH', 'rank', true],
  new: ['NEWEST PLAYERS', 'created_at', false],
  old: ['OLDEST PLAYERS', 'created_at', true],
  az: ['NAME: A TO Z', 'display_name', true],
  za: ['NAME: Z TO A', 'display_name', false],
  user_az: ['USERNAME: A TO Z', 'username', true],
  gold: ['MOST GOLD', 'gold', false],
  wins: ['MOST WINS', 'wins', false],
  losses: ['MOST LOSSES', 'losses', false],
  pass: ['HIGHEST PASS TIER', 'xmas_wins', false],
};
let adminSort = 'rank';
const agoText = (t) => {
  const m = Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 60000));
  if (m < 60) return `${m}M AGO`;
  if (m < 1440) return `${Math.floor(m / 60)}H AGO`;
  return `${Math.floor(m / 1440)}D AGO`;
};

function adminPlayers(body) {
  body.innerHTML = `
    <div class="admin-search row">
      <input class="q" maxlength="16" placeholder="SEARCH USERNAME OR NAME">
      <button class="btn small find">SEARCH</button>
      <label class="inline">SORT <select class="sort">${Object.entries(ADMIN_SORTS).map(([k, [l]]) => `<option value="${k}" ${k === adminSort ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <p class="admin-total small"></p>
    <p class="err msg"></p>
    <div class="players"><p class="dim small">LOADING...</p></div>
    <div class="row"><button class="btn small ghost more" hidden>LOAD 50 MORE</button></div>`;
  let limit = 50;
  body.querySelector('.sort').onchange = (e) => { adminSort = e.target.value; limit = 50; load(); };
  body.querySelector('.more').onclick = () => { limit += 50; load(); };
  const list = body.querySelector('.players');
  const msg = body.querySelector('.msg');
  const say = (t, good = false) => { msg.className = good ? 'ok msg' : 'err msg'; msg.textContent = t; };
  const load = async () => {
    const q = body.querySelector('.q').value.replace(/[^a-zA-Z0-9_ ]/g, '').trim();
    const [, col, asc] = ADMIN_SORTS[adminSort] || ADMIN_SORTS.rank;
    let req = sb.from('profiles').select('*', { count: 'exact' }).order(col, { ascending: asc, nullsFirst: false }).order('created_at', { ascending: false }).limit(limit);
    if (q) req = req.or(`username.ilike.%${q}%,display_name.ilike.%${q}%`);
    const { data, error, count } = await req;
    const totalEl = body.querySelector('.admin-total');
    if (!error) {
      totalEl.innerHTML = q
        ? `<b>${count ?? data.length}</b> PLAYER${count === 1 ? '' : 'S'} MATCH "${esc(q.toUpperCase())}" · SHOWING ${data.length}`
        : `TOTAL PLAYERS: <b>${count ?? data.length}</b> · SHOWING ${data.length}`;
      body.querySelector('.more').hidden = !(count > data.length);
    }
    if (error) { list.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
    if (!data.length) { list.innerHTML = '<p class="dim small">NO PLAYERS FOUND.</p>'; return; }
    const future = (t) => t && new Date(t).getTime() > Date.now();
    list.innerHTML = data.map((p) => {
      const isBanned = bannedNow(p);
      const isWarned = future(p.muted_until);
      const tags = [
        p.banned ? '<span class="err">BANNED FOREVER</span>' : '',
        !p.banned && future(p.banned_until) ? `<span class="err">BANNED · ${timeLeftText(p.banned_until)} LEFT</span>` : '',
        isWarned ? `<span class="warn-tag">WARNED · ${timeLeftText(p.muted_until)} LEFT</span>` : '',
      ].join(' ');
      return `
      <div class="prow ${isBanned ? 'banned' : ''}" data-id="${p.id}" data-banned="${isBanned ? 1 : ''}" data-warned="${isWarned ? 1 : ''}">
        <div class="pinfo">
          <div><b>${esc(p.display_name)}</b> <span class="dim">@${esc(p.username)}</span> ${tags}</div>
          <div class="dim small">RANK ${formatRank(p.rank)} · ${p.wins}W ${p.losses}L · ${p.gold ?? 0} GOLD · PASS ${p.xmas_wins || 0} · JOINED ${p.created_at ? `${gameDateText(p.created_at)} (${agoText(p.created_at)})` : '?'}</div>
        </div>
        <div class="pact">
          <label class="inline">RANK <input class="r" type="number" min="1" step="1" value="${formatRank(p.rank)}"></label>
          <button class="btn small set-rank">SET</button>
          <label class="inline">NAME <input class="n" maxlength="16" value="${esc(p.display_name)}"></label>
          <button class="btn small rename">RENAME</button>
          <label class="inline">GOLD <input class="g" type="number" min="0" step="1" value="${Math.max(0, Math.floor(Number(p.gold) || 0))}"></label>
          <button class="btn small set-gold">SET</button>
          <label class="inline" title="Christmas pass tier (0-20)">PASS <input class="xp" type="number" min="0" max="20" step="1" value="${Math.max(0, Number(p.xmas_wins) || 0)}"></label>
          <button class="btn small set-pass">SET</button>
          <button class="btn small skip-tier" title="+1 tier with its reward, like a win">SKIP TIER</button>
          <button class="btn small alt skip-pass" title="Straight to tier 20 with every reward">SKIP PASS</button>
          <label class="inline">ITEM <select class="gi">
            <option value="*">EVERYTHING</option>
            ${GIVE_ITEMS().map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}
          </select></label>
          <button class="btn small give">GIVE</button>
          ${p.id === profile.id ? '' : `
          <label class="inline">MINUTES <input class="mins" type="number" min="1" step="1" placeholder="5"></label>
          <label class="inline">REASON <select class="why"><option value="">NONE</option>${MOD_REASONS.map((r) => `<option>${r}</option>`).join('')}</select></label>
          <label class="inline">MESSAGE <input class="note" maxlength="300" placeholder="OPTIONAL, SENT TO THE PLAYER"></label>
          <button class="btn small ghost warn">WARN</button>
          ${isWarned ? '<button class="btn small unwarn">UNWARN</button>' : ''}
          <button class="btn small ghost ban">BAN</button>
          ${isBanned ? '<button class="btn small unban">UNBAN</button>' : ''}`}
        </div>
      </div>`;
    }).join('');
    list.querySelectorAll('.prow').forEach((row) => {
      const id = row.dataset.id;
      const name = row.querySelector('b').textContent;
      row.querySelector('.set-rank').onclick = async () => {
        const r = Math.round(Number(row.querySelector('.r').value));
        if (!Number.isFinite(r) || r < 1) return say('RANK MUST BE A WHOLE NUMBER, 1 OR MORE');
        const { error: e } = await sb.rpc('admin_set_rank', { uid: id, new_rank: r });
        if (e) return say(e.message.toUpperCase());
        say(`${name.toUpperCase()} IS NOW RANK ${r}`, true); load();
      };
      row.querySelector('.set-gold').onclick = async () => {
        const raw = row.querySelector('.g').value.trim();
        const g = Number(raw);
        if (!raw || !Number.isInteger(g) || g < 0 || g > 1000000000) return say('GOLD MUST BE A WHOLE NUMBER FROM 0 TO 1,000,000,000');
        const { error: e } = await sb.rpc('admin_set_gold', { uid: id, amount: g });
        if (e) return say(/admin_set_gold/.test(e.message) ? 'RE-RUN supabase/schema.sql TO EDIT GOLD' : e.message.toUpperCase());
        if (id === profile.id) profile = { ...profile, gold: g };
        say(`${name.toUpperCase()} NOW HAS ${g.toLocaleString()} GOLD`, true); load();
      };
      row.querySelector('.set-pass').onclick = async () => {
        const raw = row.querySelector('.xp').value.trim();
        const tier = Number(raw);
        if (!raw || !Number.isInteger(tier) || tier < 0 || tier > 20) return say('PASS TIER MUST BE 0 TO 20');
        const { error: e } = await sb.rpc('admin_set_pass', { uid: id, tier });
        if (e) return say(/admin_set_pass/.test(e.message) ? 'RE-RUN supabase/schema.sql TO SET PASS TIERS' : e.message.toUpperCase());
        say(`${name.toUpperCase()} IS NOW ON CHRISTMAS PASS TIER ${tier}`, true); load();
      };
      const skip = async (whole) => {
        if (whole && !confirm(`Skip ${name}'s whole Christmas pass? They get every reward up to tier 20, including all the gold.`)) return;
        const { data: t, error: e } = await sb.rpc('admin_skip_pass', { uid: id, whole });
        if (e) return say(/admin_skip_pass/.test(e.message) ? 'RE-RUN supabase/schema.sql TO SKIP PASSES' : e.message.toUpperCase());
        const reward = PASS_ITEMS[t] ? ITEM_INFO[PASS_ITEMS[t]].name : `${passGold(t)} GOLD`;
        say(whole ? `${name.toUpperCase()} FINISHED THE CHRISTMAS PASS WITH EVERY REWARD` : `${name.toUpperCase()} SKIPPED TO TIER ${t} AND GOT ${reward}`, true);
        load();
      };
      row.querySelector('.give').onclick = async () => {
        const v = row.querySelector('.gi').value;
        const items = v === '*' ? GIVE_ITEMS() : GIVE_ITEMS().filter(([k]) => k === v);
        let added = 0;
        for (const [k] of items) {
          const { data: ok, error: e } = await sb.rpc('admin_give_item', { uid: id, item_id: k });
          if (e) return say(/admin_give_item/.test(e.message) ? 'RE-RUN supabase/schema.sql TO GIVE ITEMS' : e.message.toUpperCase());
          if (ok) added++;
        }
        const who = id === profile.id ? 'YOU' : name.toUpperCase();
        if (v === '*') say(added ? `${who} GOT ${added} NEW ITEM${added === 1 ? '' : 'S'}. NOW ${id === profile.id ? 'YOU OWN' : 'THEY OWN'} EVERYTHING.` : `${who} ALREADY OWN${id === profile.id ? '' : 'S'} EVERYTHING.`, true);
        else say(added ? `GAVE ${items[0][1]} TO ${who}` : `${who} ALREADY ${id === profile.id ? 'HAVE' : 'HAS'} ${items[0][1]}`, true);
      };
      row.querySelector('.skip-tier').onclick = () => skip(false);
      row.querySelector('.skip-pass').onclick = () => skip(true);
      row.querySelector('.rename').onclick = async () => {
        const n = row.querySelector('.n').value.trim();
        if (!n || n.length > 16) return say('NAME: 1-16 CHARACTERS');
        const { error: e } = await sb.rpc('admin_rename', { uid: id, new_name: n });
        if (e) return say(nameError(e));
        say(`RENAMED TO ${n.toUpperCase()}`, true); load();
      };
      const minsBox = row.querySelector('.mins');
      // blank = null; otherwise a whole number of minutes (or NaN if it isn't one)
      const readMins = () => {
        const raw = (minsBox?.value || '').trim();
        if (!raw) return null;
        const n = Number(raw);
        return Number.isInteger(n) && n >= 1 && n <= 525600 ? n : NaN;
      };
      const durText = (m) => (m % 1440 === 0 ? `${m / 1440} DAY${m === 1440 ? '' : 'S'}`
        : m % 60 === 0 ? `${m / 60} HOUR${m === 60 ? '' : 'S'}` : `${m} MINUTE${m === 1 ? '' : 'S'}`);
      const act = async (fn, args, done) => {
        const { error: e } = await sb.rpc(fn, args);
        if (e) return say(e.message.toUpperCase());
        say(done, true); load();
      };
      const why = () => row.querySelector('.why')?.value || '';
      const because = () => (why() ? ` BECAUSE OF ${why()}` : '');
      const note = () => row.querySelector('.note')?.value || '';
      const modAct = async (kind, m, done) => {
        const e = await modAction(kind, id, m, why(), note());
        if (e) return say(e);
        say(done, true); load();
      };
      row.querySelector('.warn')?.addEventListener('click', () => {
        const m = readMins();
        if (m === null || Number.isNaN(m)) return say('TYPE HOW MANY MINUTES TO WARN FOR (1 TO 525600)');
        modAct('warn', m, `${name.toUpperCase()} MUTED FOR ${durText(m)}${because()}. THEY CAN'T CHAT UNTIL IT ENDS.`);
      });
      row.querySelector('.unwarn')?.addEventListener('click', () => act('admin_warn', { uid: id, minutes: 0 }, `${name.toUpperCase()} CAN CHAT AGAIN`));
      row.querySelector('.ban')?.addEventListener('click', () => {
        const m = readMins();
        if (Number.isNaN(m)) return say('MINUTES MUST BE A WHOLE NUMBER FROM 1 TO 525600 (BLANK = PERMANENT)');
        const how = m ? `for ${durText(m).toLowerCase()}` : 'PERMANENTLY';
        if (!confirm(`Ban ${name} ${how}? They won't be able to play, chat or send suggestions.`)) return;
        modAct('ban', m, `${name.toUpperCase()} BANNED ${m ? 'FOR ' + durText(m) : 'PERMANENTLY'}${because()}`);
      });
      row.querySelector('.unban')?.addEventListener('click', () => act('admin_set_banned', { uid: id, ban: false, minutes: null }, `${name.toUpperCase()} UNBANNED`));
    });
  };
  body.querySelector('.find').onclick = load;
  body.querySelector('.q').addEventListener('keydown', (e) => { if (e.key === 'Enter') load(); });
  load();
}

async function adminSuggestions(list) {
  list.innerHTML = '<p class="dim">LOADING...</p>';
  const { data, error } = await sb.from('suggestions').select('id, body, created_at, user_id, profiles(username, display_name)').order('created_at', { ascending: false });
  if (error) { list.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  if (!data.length) { list.innerHTML = '<p class="dim">NO SUGGESTIONS YET.</p>'; return; }
  // Messages already sent about each suggestion
  const { data: sent } = await sb.from('admin_messages').select('suggestion_id, body, created_at, read_at').in('suggestion_id', data.map((s) => s.id)).order('id');
  const sentFor = (id) => (sent || []).filter((m) => m.suggestion_id === id);
  list.innerHTML = data.map((s) => `
    <div class="sugg" data-id="${s.id}" data-uid="${s.user_id || ''}">
      <div class="meta">${esc(s.profiles?.username || 'deleted user')} · ${gameTimeText(s.created_at)}</div>
      <div class="body">${esc(s.body)}</div>
      <div class="sent-msgs">${sentFor(s.id).map((m) => `<p class="mod-note">YOU: ${esc(m.body)} <span class="dim small">${m.read_at ? '· READ' : '· NOT READ YET'}</span></p>`).join('')}</div>
      ${s.user_id ? `<div class="sugg-reply">
        <textarea class="pm" maxlength="500" rows="2" placeholder="PRIVATE MESSAGE TO ${esc(s.profiles?.username || 'THIS PLAYER')}"></textarea>
        <button class="btn small send-pm">SEND MESSAGE</button><span class="small pm-msg"></span></div>` : ''}
      <button class="btn small ghost del">DELETE</button>
    </div>`).join('');
  list.querySelectorAll('.send-pm').forEach((b) => b.addEventListener('click', async () => {
    const row = b.closest('.sugg');
    const box = row.querySelector('.pm'), note = row.querySelector('.pm-msg');
    const text = box.value.trim();
    if (!text) { note.className = 'small pm-msg err'; note.textContent = 'TYPE A MESSAGE'; return; }
    b.disabled = true;
    const { error: e } = await sb.rpc('admin_message', { uid: row.dataset.uid, msg: text, sid: Number(row.dataset.id) });
    b.disabled = false;
    if (e) { note.className = 'small pm-msg err'; note.textContent = /admin_message/.test(e.message) ? 'RE-RUN supabase/schema.sql TO SEND MESSAGES' : e.message.toUpperCase(); return; }
    row.querySelector('.sent-msgs').insertAdjacentHTML('beforeend', `<p class="mod-note">YOU: ${esc(text)} <span class="dim small">· NOT READ YET</span></p>`);
    box.value = ''; note.className = 'small pm-msg ok'; note.textContent = 'SENT! THEY\'LL SEE IT AS A POPUP.';
  }));
  list.querySelectorAll('.del').forEach((b) => b.addEventListener('click', async () => {
    const row = b.closest('.sugg');
    const { error: e } = await sb.from('suggestions').delete().eq('id', row.dataset.id);
    if (!e) row.remove();
  }));
}

// ------------------------------------------------------------------ queue + games
async function joinMatch(matchId) {
  const { data: m, error } = await sb.from('matches').select('*').eq('id', matchId).single();
  if (error || !m) { alertScreen('COULD NOT JOIN THE MATCH'); return; }
  const gameMode = MODE_NAMES[m.mode] ? m.mode : m.kind === 'showdown' ? 'ot' : 'full';
  const oppId = m.p1 === profile.id ? m.p2 : m.p1;
  const { data: opp } = await sb.from('profiles').select('*').eq('id', oppId).single();
  const medalOf = await medalLookup();
  const me = teamOf(profile, medalOf(profile.id));
  const them = opp ? teamOf(opp, medalOf(oppId)) : { id: oppId, name: 'OPPONENT', color: 'red' };
  setScreen('<div class="game-root"></div>', 'black');
  const root = app.querySelector('.game-root');
  const h = startMatch(root, {
    mode: 'pvp', sb, matchId, isHost: m.p1 === profile.id, me, opp: them, kind: m.kind || 'ranked', gameMode,
    onStats: (r) => { claimBadges(badgesFromGame({ ...r, online: true })); reportQuestGame(r, false); },
    chat: { sb, channel: matchId, title: 'GAME CHAT', me: () => profile, onNotice: (m, c) => onChatNotice(m, c, false) },
    onExit: () => { current = null; leftMatch(); menuScreen(); },
  });
  // No duel popups during an online game; others see you as "IN GAME"
  inOnlineMatch = true;
  setMyStatus('game', { mode: gameMode, mid: matchId, vs: m.p1 === profile.id ? [me.name, them.name] : [them.name, me.name] });   // mid: others can watch
  const leftMatch = () => { inOnlineMatch = false; setMyStatus('menu'); };
  current = () => { h.cleanup(); leftMatch(); };
}

// Pick how hard the computer is. Rewards: easy none, medium 5 gold + a pass win (no rank),
// hard = everything an online win gives (and an online loss takes).
function aiPickScreen(mode = 'full') {
  const online = configured;
  const ot = mode === 'ot';
  setScreen(`
    <div class="screen center">
      <div class="card ai-pick">
        <h2>${mode === 'full' ? 'PLAY THE COMPUTER' : `${MODE_NAMES[mode]} VS THE COMPUTER`}</h2>
        <p class="dim small">PICK A DIFFICULTY</p>
        <div class="ai-levels">
          <button class="ai-level easy" data-lv="easy">
            <b>EASY</b><span class="ai-stars">★☆☆</span>
            <span>A SLOW, SLOPPY AI. EASY TO BEAT.</span>
            <span class="ai-reward dim">NO REWARDS · PRACTICE</span>
          </button>
          <button class="ai-level medium" data-lv="medium">
            <b>MEDIUM</b><span class="ai-stars">★★☆</span>
            <span>A FAIR FIGHT.</span>
            <span class="ai-reward">WIN: +5 GOLD + 1 CHRISTMAS PASS WIN<br><span class="dim">NO RANK CHANGE</span></span>
          </button>
          <button class="ai-level hard" data-lv="hard">
            <b>HARD</b><span class="ai-stars">★★★</span>
            <span>FAST AND SMART, BUT IT STILL MAKES MISTAKES. TOUGH TO BEAT.</span>
            <span class="ai-reward">SAME AS AN ONLINE GAME: WIN = RANK + 10 GOLD + PASS WIN<br><span class="warn">LOSE OR QUIT = RANK DROPS</span></span>
          </button>
          ${mode === 'full' ? `<button class="ai-level insane" data-lv="insane">
            <b>INSANE</b><span class="ai-stars">★★★★</span>
            <span>FASTER THAN YOU, NEAR-PERFECT THROWS, READS EVERY PLAY. GOOD LUCK.</span>
            <span class="ai-reward">WIN: THE HACKER SKIN<br><span class="dim">LOSE OR QUIT: NOTHING LOST</span></span>
          </button>` : ''}
        </div>
        <p class="dim tiny">${online ? `MEDIUM AND HARD ONLY PAY FOR GAMES THAT LAST AT LEAST ${ot ? '1 MINUTE' : '4 MINUTES'}.` : 'OFFLINE MODE: MEDIUM AND HARD GIVE NO REWARDS.'}</p>
        <p class="err"></p>
        <div class="row"><button class="btn ghost back">BACK</button></div>
      </div>
    </div>`);
  app.querySelector('.back').onclick = () => menuScreen();
  app.querySelectorAll('.ai-level').forEach((b) => b.addEventListener('click', async () => {
    const lv = b.dataset.lv;
    if (lv === 'hard' && online && !confirm('Hard AI is a ranked game: losing or quitting drops your rank. Play?')) return;
    app.querySelectorAll('.ai-level').forEach((x) => { x.disabled = true; });
    let gid = null;
    if (online && lv !== 'easy') {
      const { data, error } = await sb.rpc('start_ai_game', { level: lv, mode });
      if (error) {
        app.querySelectorAll('.ai-level').forEach((x) => { x.disabled = false; });
        app.querySelector('.err').textContent = /start_ai_game|BAD MODE/.test(error.message) ? 'RE-RUN supabase/schema.sql TO TURN ON AI REWARDS.' : error.message.toUpperCase();
        return;
      }
      gid = data;
    }
    playAI(lv, gid, mode);
  }));
}

async function playAI(level = 'easy', gid = null, mode = 'full', { tutorial = false } = {}) {
  const medalOf = await medalLookup();
  const meTeam = teamOf(profile, medalOf(profile.id));
  const cpuColor = cpuColorFor(meTeam.color);
  setScreen('<div class="game-root"></div>', 'black');
  playAIGame(level, gid, mode, tutorial, meTeam, cpuColor);
}

// The computer's jersey: any color that doesn't look like yours
function cpuColorFor(mine) {
  const options = COLOR_ORDER.filter((c) => c !== mine && !(mine === 'black' && c === 'indigo') && !(mine === 'indigo' && c === 'black') && !(mine === 'grinch' && c === 'green') && !(mine === 'msilver' && c === 'white') && !(mine === 'mbronze' && c === 'orange') && !((mine === 'hero_web' || mine === 'hero_iron' || mine === 'hero_merc' || mine === 'santa') && c === 'red') && !(mine === 'hero_claw' && c === 'yellow') && !(mine === 'hero_thunder' && (c === 'black' || c === 'indigo')) && !((mine === 'xs_candy' || mine === 'xs_snowman') && c === 'white') && !(mine === 'xs_elf' && c === 'green') && !(mine === 'xs_nutcracker' && c === 'red') && !((mine === 'xs_ginger' || mine === 'xs_reindeer') && c === 'orange') && !(mine === 'sk_lava' && (c === 'black' || c === 'orange')) && !(mine === 'sk_ice' && (c === 'white' || c === 'blue')) && !(mine === 'sk_galaxy' && (c === 'indigo' || c === 'violet' || c === 'black')) && !(mine === 'sk_camo' && c === 'green') && !(mine === 'sk_chrome' && (c === 'yellow' || c === 'orange')) && !(mine === 'sk_zebra' && (c === 'white' || c === 'black')));
  return options[Math.floor(Math.random() * options.length)];
}

function playAIGame(level, gid, mode, tutorial, meTeam, cpuColor) {
  const root = app.querySelector('.game-root');
  // Others see you as "IN GAME" while you play the computer, and the admin can find and watch the game
  const bot = configured ? { level, mode, ot: mode === 'ot', ch: `bot-${crypto.randomUUID()}`, started: Date.now(), s: [0, 0] } : null;
  if (bot) setMyStatus('game', { bot });
  const leftBot = () => { if (bot) setMyStatus('menu'); };
  // Tutorial: a coach card teaches every control. Leaving the game any way goes to the menu tour.
  let coach = null;
  if (tutorial) {
    setTutorialStage(profile.id, 'menu');
    const leave = () => { if (current) current(); current = null; menuScreen(); };
    coach = createCoach({
      touch: !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches),
      onSkip: () => { setTutorialStage(profile.id, null); leave(); },
      onMenuTour: leave,
    });
  }
  const h = startMatch(root, {
    mode: 'ai',
    tutorial: coach,
    watchChannel: bot && bot.ch,
    onScore: (a, b) => { if (bot) { bot.s = [a, b]; setMyStatus('game', { bot: { ...bot } }); } },
    showdown: mode === 'ot',
    gameMode: mode,
    aiLevel: level,
    aiGid: gid,
    sb,
    me: meTeam,
    opp: { id: 'cpu', name: `CPU · ${level.toUpperCase()}`, color: cpuColor, emotes: ['spike', 'flex', 'griddy', 'reindeer'] },
    onStats: (r) => { claimBadges(badgesFromGame({ ...r, online: false, level })); reportQuestGame(r, level === 'easy'); },
    // Practice has no opponent to talk to, so it shows global chat instead
    chat: configured ? { sb, channel: 'global', title: 'GLOBAL CHAT', me: () => profile, onNotice: (m, c) => onChatNotice(m, c, false) } : null,
    onExit: () => { current = null; leftBot(); menuScreen(); },
  });
  current = () => { h.cleanup(); leftBot(); };
  if (coach) coach.mount(root.querySelector('.stage'));
  window.__match = h; // handy for debugging in the console
}

// DYNASTY: the franchise screens are in dynasty.js; this plays one of its games
function openDynasty() {
  dynastyScreen({ app, setScreen, esc, profile, sb, configured, onBack: () => menuScreen(), play: playDynasty });
}

async function playDynasty(g) {
  const medalOf = await medalLookup();
  const meTeam = { ...teamOf(profile, medalOf(profile.id)), name: g.myName };
  setScreen('<div class="game-root"></div>', 'black');
  const root = app.querySelector('.game-root');
  const bot = configured ? { level: g.aiLevel, mode: 'full', ot: false, ch: `bot-${crypto.randomUUID()}`, started: Date.now(), s: [0, 0] } : null;
  if (bot) setMyStatus('game', { bot });
  const leftBot = () => { if (bot) setMyStatus('menu'); };
  const stageTag = g.stage === 'final' ? 'CHAMPIONSHIP' : g.stage === 'semi' ? 'PLAYOFFS' : 'SEASON';
  const h = startMatch(root, {
    mode: 'ai',
    watchChannel: bot && bot.ch,
    onScore: (a, b) => { if (bot) { bot.s = [a, b]; setMyStatus('game', { bot: { ...bot } }); } },
    gameMode: 'full',
    aiLevel: g.aiLevel,
    aiGid: g.gid,
    tag: `DYNASTY · ${stageTag} · CPU ${g.aiLevel.toUpperCase()}`,
    dynasty: true,
    ratings: g.ratings,
    onFinal: g.onFinal,
    sb,
    me: meTeam,
    opp: { id: 'cpu', name: g.oppName, color: g.oppColor, emotes: ['spike', 'flex', 'griddy', 'reindeer'] },
    onStats: (r) => { claimBadges(badgesFromGame({ ...r, online: false, level: g.aiLevel })); reportQuestGame(r, g.aiLevel === 'easy'); },
    chat: configured ? { sb, channel: 'global', title: 'GLOBAL CHAT', me: () => profile, onNotice: (m, c) => onChatNotice(m, c, false) } : null,
    onExit: () => { current = null; leftBot(); g.onBack(); },
  });
  current = () => { h.cleanup(); leftBot(); };
  window.__match = h;
}

function alertScreen(msg) {
  setScreen(`<div class="screen center"><div class="card"><h2>${esc(msg)}</h2><div class="row"><button class="btn back">MENU</button></div></div></div>`);
  app.querySelector('.back').onclick = () => menuScreen();
}

boot();
