import './style.css';
import { sb, configured, configProblem, usernameToEmail, USERNAME_RE } from './supabase.js';
import { JERSEY_COLORS, COLOR_ORDER, HELMET_COLORS, HELMET_ORDER, helmetHex, NEON, NEON_ORDER, SKIN_PRICE, PACK_PRICE, isNeon, skinLabel, formatRank, GAME_TITLE, ADMIN_USERNAME, rankTier } from './constants.js';
import { Renderer } from './game/render.js';
import { startMatch } from './game/match.js';
import { mountStadium } from './stadium.js';
import { mountChat } from './chat.js';
import { fullscreenButton } from './fullscreen.js';
import { showUpdates, hasNewUpdates } from './updates.js';
import { startSocial, stopSocial, setMyStatus, onOnlineChange, onlinePlayers, showChallengePopup, CHALLENGE_SECONDS } from './social.js';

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

function setScreen(html, cls = '') {
  if (current) { try { current(); } catch (_) { /* ignore */ } current = null; }
  app.className = cls;
  app.innerHTML = html;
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
  if (configured && !profile) { stopSocial(sb); return authScreen(); }
  if (configured && bannedNow(profile)) { stopSocial(sb); return bannedScreen(); }
  if (configured) startSocial(sb, profile, { onChallenge });
  if (location.pathname === '/admin') return adminScreen();
  menuScreen();
}

function bannedScreen() {
  const timed = !profile.banned && profile.banned_until;
  setScreen(`<div class="screen center"><div class="logo">SUPERBOWL<br>RIVALS</div><div class="card"><h2>ACCOUNT BANNED</h2>
    <p class="dim small">${timed ? 'YOU WERE BANNED BY THE ADMIN. YOU CAN PLAY AGAIN IN' : 'THIS ACCOUNT HAS BEEN BANNED BY THE ADMIN.'}</p>
    ${timed ? '<p class="hi ban-left"></p>' : ''}
    <div class="row"><button class="btn ghost out">LOG OUT</button></div></div></div>`);
  app.querySelector('.out').onclick = logOut;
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
function onChallenge(c, seconds) {
  if (inOnlineMatch) return; // don't interrupt a ranked game; it expires on its own
  showChallengePopup(c, seconds, {
    onYes: async () => {
      const { data, error } = await sb.rpc('respond_challenge', { cid: c.id, accept: true });
      if (error) return (error.message || 'COULD NOT JOIN').toUpperCase();
      await joinMatch(data);
      return null;
    },
    onNo: () => { sb.rpc('respond_challenge', { cid: c.id, accept: false }).then(() => {}, () => {}); },
  });
}

async function logOut() {
  stopSocial(sb);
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

// ------------------------------------------------------------------ menu
async function menuScreen() {
  if (configured && profile) {
    // Settle any game someone walked out of (counts as a loss for them), then refresh rank
    await sb.rpc('settle_abandoned').then(() => {}, () => {});
    const { data } = await sb.from('profiles').select('*').eq('id', profile.id).single();
    if (data) profile = data;
  }
  if (configured && bannedNow(profile)) { stopSocial(sb); return bannedScreen(); }
  const tier = rankTier(profile.rank);
  setScreen(`
    <div class="screen menu">
      <div class="game-title">SUPERBOWL RIVALS</div>
      <div class="topline">
        ${configured ? `<div class="online-wrap">
          <button type="button" class="online-btn" aria-expanded="false" title="Players online right now"><i class="online-dot"></i><span class="online-n">1</span> ONLINE</button>
          <div class="online-list hidden" role="dialog" aria-label="Players online"></div>
        </div>` : ''}
        <span class="who"><i class="swatch" style="background:${JERSEY_COLORS[profile.jersey_color]}"></i>${esc(profile.display_name)}</span>
        ${configured ? '' : `<span class="dim small">OFFLINE MODE · ${esc(configProblem || 'ONLINE PLAY NOT SET UP')}</span>`}
        <span class="gold" title="Gold: +10 for every online win. Spend it in the shop."><i class="coin"></i>${Math.max(0, Math.floor(Number(profile.gold) || 0)).toLocaleString()}<span class="gold-label">GOLD</span></span>
      </div>
      <nav class="side-buttons" aria-label="Shop and inventory">
        <button class="btn small side-btn" data-go="shop"><i class="coin"></i>SHOP</button>
        <button class="btn small side-btn" data-go="inventory">INVENTORY</button>
        <button class="btn small side-btn" data-go="updates">UPDATES${hasNewUpdates() ? '<i class="new-dot" title="New updates"></i>' : ''}</button>
      </nav>
      <div class="rank-wrap">
        <div class="rank-num ${tier.cls}" title="Your rank">${formatRank(profile.rank)}</div>
        <div class="tier-label">${tier.name}${tier.next ? ` · NEXT COLOR AT RANK ${tier.next.min}` : ' · TOP TIER'}</div>
      </div>
      ${configured ? '<section class="leaderboard"><h3>GLOBAL TOP 10</h3><ol class="lb-list"><li class="dim">LOADING...</li></ol></section>' : ''}
      <nav class="menu-buttons">
        <div class="play-row">
          <button class="btn big" data-go="play">PLAY</button>
          ${configured ? '<button class="btn alt challenge-btn" data-go="challenge">CHALLENGE<br>A FRIEND</button>' : ''}
        </div>
        <div class="row">
          <button class="btn small" data-go="settings">SETTINGS</button>
          <button class="btn small" data-go="suggest">SUGGESTIONS</button>
          ${isAdmin() ? '<button class="btn small alt" data-go="admin">ADMIN</button>' : ''}
          ${configured ? '<button class="btn small ghost" data-go="logout">LOG OUT</button>' : ''}
        </div>
      </nav>
    </div>`, 'black');
  const stopStadium = mountStadium(app.querySelector('.menu'), profile.jersey_color, profile.helmet_color);
  let chat = null;
  if (configured) {
    chat = mountChat(app.querySelector('.menu'), {
      sb, channel: 'global', title: 'GLOBAL CHAT', me: () => profile,
      onNotice: (m) => onChatNotice(m, chat),
    });
  }
  app.querySelector('.menu .topline').appendChild(fullscreenButton('btn small ghost fs-menu'));
  const stopOnline = configured ? mountOnlineList(app.querySelector('.online-wrap')) : () => {};
  current = () => { stopStadium(); stopOnline(); if (chat) chat.destroy(); };
  const chBtn = app.querySelector('[data-go=challenge]');
  if (chBtn) chBtn.onclick = () => challengeScreen();
  app.querySelector('[data-go=play]').onclick = () => (configured ? queueScreen() : playAI());
  app.querySelector('[data-go=settings]').onclick = settingsScreen;
  app.querySelector('[data-go=shop]').onclick = shopScreen;
  app.querySelector('[data-go=inventory]').onclick = inventoryScreen;
  const upBtn = app.querySelector('[data-go=updates]');
  const openUpdates = () => { showUpdates(); upBtn.querySelector('.new-dot')?.remove(); };
  upBtn.onclick = openUpdates;
  // Show what's new once, the first time the menu opens after an update
  if (hasNewUpdates() && !document.querySelector('.duel-pop')) openUpdates();
  app.querySelector('[data-go=suggest]').onclick = suggestScreen;
  const admin = app.querySelector('[data-go=admin]');
  if (admin) admin.onclick = () => go('/admin');
  const lo = app.querySelector('[data-go=logout]');
  if (lo) lo.onclick = logOut;
  if (configured) renderLeaderboard(app.querySelector('.lb-list'));
}

// ------------------------------------------------------------------ who's online (menu, top left)
function onlineRows(list, { compact = false } = {}) {
  if (!list.length) return '<p class="dim small">CONNECTING...</p>';
  return list.map((p) => {
    const me = p.id === profile.id;
    const busy = p.status === 'game';
    const showName = p.name && String(p.name).toLowerCase() !== String(p.username).toLowerCase();
    return `<button type="button" class="op ${me ? 'me' : ''}" data-u="${esc(p.username)}" ${me || busy ? 'disabled' : ''}
        title="${me ? 'You' : busy ? 'In a game' : 'Challenge ' + esc(p.username)}">
      <i class="online-dot ${busy ? 'busy' : ''}"></i>
      <span class="op-name">${esc(p.username)}${showName && !compact ? ` <span class="dim">(${esc(p.name)})</span>` : ''}</span>
      <span class="op-tag">${me ? 'YOU' : busy ? 'IN GAME' : '⚔ CHALLENGE'}</span>
    </button>`;
  }).join('');
}

function mountOnlineList(wrap) {
  if (!wrap) return () => {};
  const btn = wrap.querySelector('.online-btn');
  const n = wrap.querySelector('.online-n');
  const box = wrap.querySelector('.online-list');
  let open = false;
  const render = (list) => {
    n.textContent = String(Math.max(1, list.length));
    if (open) box.innerHTML = `<div class="online-head">PLAYERS ONLINE · ${Math.max(1, list.length)}</div>${onlineRows(list)}<p class="dim tiny">CLICK A NAME TO CHALLENGE THEM</p>`;
  };
  const toggle = (v) => {
    open = v;
    box.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', String(open));
    render(onlinePlayers());
  };
  btn.onclick = (e) => { e.stopPropagation(); toggle(!open); };
  box.addEventListener('click', (e) => {
    e.stopPropagation();
    const row = e.target.closest('.op');
    if (row && !row.disabled) challengeScreen(row.dataset.u, true);
  });
  const outside = () => { if (open) toggle(false); };
  document.addEventListener('click', outside);
  const off = onOnlineChange(render);
  return () => { off(); document.removeEventListener('click', outside); };
}

// ------------------------------------------------------------------ challenge a friend
function challengeScreen(prefill = '', sendNow = false) {
  setScreen(`
    <div class="screen center">
      <div class="card challenge">
        <h2>⚔ CHALLENGE A FRIEND</h2>
        <p class="dim small">TYPE THEIR USERNAME. THEY GET ${CHALLENGE_SECONDS} SECONDS TO SAY YES.</p>
        <form class="ch-form">
          <label>USERNAME<input name="u" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(prefill)}"></label>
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
    if (c.status === 'accepted' && c.match_id) {
      done = true; stopWaiting();
      status.textContent = `${c.to_name.toUpperCase()} SAID YES! STARTING...`;
      await joinMatch(c.match_id);
    } else if (c.status === 'declined') backToForm(`${c.to_name.toUpperCase()} SAID NO.`);
    else if (c.status === 'cancelled') backToForm('CHALLENGE CANCELLED.');
  };
  const send = async () => {
    const name = input.value.trim();
    err.textContent = '';
    if (!name) { err.textContent = 'TYPE A USERNAME'; return; }
    const btn = form.querySelector('.send');
    btn.disabled = true;
    const { data, error } = await sb.rpc('send_challenge', { target: name });
    btn.disabled = false;
    if (error) { err.textContent = /send_challenge/.test(error.message) ? "CHALLENGES AREN'T SET UP YET. RE-RUN supabase/schema.sql." : error.message.toUpperCase(); return; }
    cid = data;
    form.classList.add('hidden');
    wait.classList.remove('hidden');
    status.textContent = `WAITING FOR ${name.toUpperCase()} TO ANSWER...`;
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
async function medalLookup() {
  if (!configured) return () => 0;
  try {
    const top = await fetchTop(3);
    return (id) => { const i = top.findIndex((p) => p.id === id); return i >= 0 ? i + 1 : 0; };
  } catch (_) { return () => 0; }
}

async function renderLeaderboard(list) {
  if (!list) return;
  try {
    const rows = await fetchTop(10);
    if (!list.isConnected) return;
    if (!rows.length) { list.innerHTML = '<li class="dim">NO PLAYERS YET</li>'; return; }
    const medal = ['gold', 'silver', 'bronze'];
    list.innerHTML = rows.map((p, i) => `
      <li class="${medal[i] || ''} ${p.id === profile.id ? 'me' : ''}">
        <span class="pos">${i + 1}</span>
        <span class="nm">${esc(p.display_name)}</span>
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
      </div>
    </div>`);
  app.querySelector('.back').onclick = () => menuScreen();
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
  const total = skins.reduce((t, s) => t + s.alone, 0) + pack.owners;
  box.classList.remove('dim');
  box.innerHTML = `
    <div class="sale pack-sale">${NEON_ORDER.slice(0, 3).map((n) => neonSwatch(n)).join('')}
      <span class="sale-name neon-title">NEON PACK</span><span class="sale-n">${players(pack.owners)} BOUGHT IT</span></div>
    ${skins.map((s) => `
      <div class="sale">${neonSwatch(s.n)}<span class="sale-name">${skinLabel(s.n)}</span>
        <span class="sale-n">${players(s.owners)} OWN IT
          <span class="dim">(${s.alone} BOUGHT ALONE · ${s.via_pack} FROM PACK)</span></span></div>`).join('')}
    <p class="dim tiny">${total} PURCHASE${total === 1 ? '' : 'S'} IN TOTAL · <button type="button" class="link refresh">REFRESH</button></p>`;
  box.querySelector('.refresh').onclick = () => loadSales(box);
}

async function shopScreen() {
  const owned = await loadOwned();
  const missing = NEON_ORDER.filter((n) => !owned.has(n));
  const gold = Math.max(0, Math.floor(Number(profile.gold) || 0));
  setScreen(`
    <div class="screen center">
      <div class="card shop">
        <div class="card-head"><h2>SHOP</h2><span class="gold"><i class="coin"></i>${goldText()}<span class="gold-label">GOLD</span></span></div>
        <section class="pack">
          <div class="pack-art">${NEON_ORDER.map((n) => neonSwatch(n)).join('')}</div>
          <div class="pack-info">
            <h3 class="neon-title">NEON PACK</h3>
            <p class="dim small">ALL 9 NEON SKINS: GLOWING JERSEYS AND HELMETS.${owned.size ? ` YOU OWN ${owned.size}/9.` : ''}</p>
            ${missing.length
              ? `<button class="btn alt buy" data-item="pack_neon" data-price="${PACK_PRICE}" ${gold < PACK_PRICE ? 'disabled' : ''}><i class="coin"></i> ${PACK_PRICE} · BUY PACK</button>`
              : '<span class="owned-tag">OWNED</span>'}
          </div>
        </section>
        <p class="label">NEON SKINS · ${SKIN_PRICE} GOLD EACH</p>
        <div class="skin-grid">
          ${NEON_ORDER.map((n) => `
            <div class="skin ${owned.has(n) ? 'owned' : ''}">
              ${neonSwatch(n, 'big')}
              <span class="skin-name">${skinLabel(n)}</span>
              ${owned.has(n) ? '<span class="owned-tag">OWNED</span>'
                : `<button class="btn small buy" data-item="${n}" data-price="${SKIN_PRICE}" ${gold < SKIN_PRICE ? 'disabled' : ''}><i class="coin"></i> ${SKIN_PRICE}</button>`}
            </div>`).join('')}
        </div>
        ${configured && isAdmin() ? `<details class="sales">
          <summary>SALES · ONLY YOU CAN SEE THIS</summary>
          <div class="sales-list dim small">LOADING...</div>
        </details>` : ''}
        <p class="err"></p>
        <p class="dim small">${configured ? 'EARN 10 GOLD FOR EVERY ONLINE WIN. WEAR WHAT YOU BUY IN YOUR INVENTORY.' : 'BUYING NEEDS ONLINE MODE.'}</p>
        <div class="row"><button class="btn ghost back">BACK</button>${owned.size ? '<button class="btn inv">INVENTORY</button>' : ''}</div>
      </div>
    </div>`);
  const err = app.querySelector('.err');
  app.querySelector('.back').onclick = () => menuScreen();
  app.querySelector('.inv')?.addEventListener('click', inventoryScreen);
  const sales = app.querySelector('.sales');
  if (sales) sales.addEventListener('toggle', () => { if (sales.open) loadSales(sales.querySelector('.sales-list')); });
  app.querySelectorAll('.buy').forEach((b) => b.addEventListener('click', async () => {
    if (!configured) { err.textContent = 'BUYING NEEDS ONLINE MODE'; return; }
    const item = b.dataset.item, price = Number(b.dataset.price);
    const what = item === 'pack_neon' ? `the NEON PACK (${missing.length} skin${missing.length === 1 ? '' : 's'} you don't have yet)` : skinLabel(item);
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
  }));
}

// ------------------------------------------------------------------ inventory
async function inventoryScreen() {
  const owned = await loadOwned();
  const myNeon = NEON_ORDER.filter((n) => owned.has(n));
  let color = profile.jersey_color;
  let helmet = profile.helmet_color || null; // null = matches the jersey
  const sw = (kind, c, hex, label) =>
    `<button class="sw ${isNeon(c) ? 'neon' : ''}" data-k="${kind}" data-c="${c}" title="${label}" aria-label="${label}" style="background:${hex};${isNeon(c) ? `--g:${NEON[c].glow}` : ''}"></button>`;
  const neonRow = (kind) => (myNeon.length
    ? `<div class="swatches wide neon-row">${myNeon.map((n) => sw(kind, n, NEON[n].hex, `${skinLabel(n)} ${kind === 'j' ? 'jersey' : 'helmet'}`)).join('')}</div>` : '');
  setScreen(`
    <div class="screen center">
      <div class="card inventory">
        <div class="card-head"><h2>INVENTORY</h2><span class="gold"><i class="coin"></i>${goldText()}<span class="gold-label">GOLD</span></span></div>
        <p class="label">TEAM COLORS</p>
        <div class="preview-row">
          <canvas class="preview" width="120" height="140"></canvas>
          <div class="pickers">
            <p class="label">JERSEY</p>
            <div class="swatches wide">
              ${COLOR_ORDER.map((c) => sw('j', c, JERSEY_COLORS[c], `${c} jersey`)).join('')}
            </div>
            ${neonRow('j')}
            <p class="label">HELMET</p>
            <div class="swatches wide">
              <button class="sw match" data-k="h" data-c="" title="Match jersey" aria-label="Helmet matches jersey">=</button>
              ${HELMET_ORDER.map((c) => sw('h', c, HELMET_COLORS[c], `${c} helmet`)).join('')}
            </div>
            ${neonRow('h')}
          </div>
        </div>
        <p class="label">ITEMS · ${owned.size}</p>
        ${owned.size
          ? `<div class="inv-items">${myNeon.map((n) => `<span class="inv-item">${neonSwatch(n)}${skinLabel(n)}</span>`).join('')}</div>`
          : '<div class="inv-empty dim small">NO ITEMS YET. BUY NEON SKINS IN THE SHOP AND THEY SHOW UP HERE.</div>'}
        <p class="err"></p>
        <div class="row">
          <button class="btn save">SAVE</button>
          <button class="btn ghost back">BACK</button>
        </div>
      </div>
    </div>`);
  const pv = app.querySelector('.preview');
  const matchBtn = app.querySelector('.sw.match');
  const draw = () => {
    app.querySelectorAll('.sw[data-k=j]').forEach((b) => b.classList.toggle('on', b.dataset.c === color));
    app.querySelectorAll('.sw[data-k=h]').forEach((b) => b.classList.toggle('on', b.dataset.c === (helmet || '')));
    matchBtn.style.background = JERSEY_COLORS[color];
    matchBtn.style.color = /white|yellow/.test(color) ? '#000' : '#fff';
    const ctx = pv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pv.width, pv.height);
    ctx.setTransform(4, 0, 0, 4, 0, 0);
    painter.time = performance.now() / 1000;
    painter.drawPlayer(15, 33, JERSEY_COLORS[color], 1, false, 0, 0, 0, 0, 0, 1, helmetHex({ color, helmet }));
  };
  const painter = Object.assign(Object.create(Renderer.prototype), { x: pv.getContext('2d') });
  draw();
  // keep the neon glow pulsing in the preview
  const pulse = setInterval(() => { if (pv.isConnected) draw(); }, 80);
  current = () => clearInterval(pulse);
  app.querySelectorAll('.sw').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.k === 'j') color = b.dataset.c;
    else helmet = b.dataset.c || null;
    draw();
  }));
  app.querySelector('.back').onclick = () => menuScreen();
  app.querySelector('.save').onclick = async () => {
    const err = app.querySelector('.err');
    if (!configured) {
      profile = { ...profile, jersey_color: color, helmet_color: helmet };
      localStorage.setItem(LOCAL_KEY, JSON.stringify(profile));
      return menuScreen();
    }
    const { error } = await sb.from('profiles').update({ jersey_color: color, helmet_color: helmet }).eq('id', profile.id);
    if (error) {
      const m = error.message || '';
      err.textContent = /DON'T OWN/.test(m) ? m.toUpperCase()
        : /helmet_color|jersey_color/i.test(m) ? "NEW COLORS AREN'T SET UP YET. RE-RUN supabase/schema.sql." : 'COULD NOT SAVE. TRY AGAIN.';
      return;
    }
    profile = { ...profile, jersey_color: color, helmet_color: helmet };
    menuScreen();
  };
}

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
      <button class="btn small ${tab === 'suggestions' ? 'alt' : 'ghost'}" data-tab="suggestions">SUGGESTIONS</button>
    </div>
    <div class="admin-body"></div>
  </div>`);
  app.querySelector('.back').onclick = () => go('/');
  app.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => adminScreen(b.dataset.tab); });
  const body = app.querySelector('.admin-body');
  if (tab === 'players') return adminPlayers(body);
  return adminSuggestions(body);
}

function adminPlayers(body) {
  body.innerHTML = `
    <div class="admin-search row">
      <input class="q" maxlength="16" placeholder="SEARCH USERNAME OR NAME">
      <button class="btn small find">SEARCH</button>
    </div>
    <p class="err msg"></p>
    <div class="players"><p class="dim small">LOADING...</p></div>`;
  const list = body.querySelector('.players');
  const msg = body.querySelector('.msg');
  const say = (t, good = false) => { msg.className = good ? 'ok msg' : 'err msg'; msg.textContent = t; };
  const load = async () => {
    const q = body.querySelector('.q').value.replace(/[^a-zA-Z0-9_ ]/g, '').trim();
    let req = sb.from('profiles').select('id, username, display_name, rank, wins, losses, gold, banned, banned_until, muted_until').order('rank', { ascending: false }).limit(50);
    if (q) req = req.or(`username.ilike.%${q}%,display_name.ilike.%${q}%`);
    const { data, error } = await req;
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
          <div class="dim small">RANK ${formatRank(p.rank)} · ${p.wins}W ${p.losses}L · ${p.gold ?? 0} GOLD</div>
        </div>
        <div class="pact">
          <label class="inline">RANK <input class="r" type="number" min="1" step="1" value="${formatRank(p.rank)}"></label>
          <button class="btn small set-rank">SET</button>
          <label class="inline">NAME <input class="n" maxlength="16" value="${esc(p.display_name)}"></label>
          <button class="btn small rename">RENAME</button>
          <label class="inline">GOLD <input class="g" type="number" min="0" step="1" value="${Math.max(0, Math.floor(Number(p.gold) || 0))}"></label>
          <button class="btn small set-gold">SET</button>
          ${p.id === profile.id ? '' : `
          <label class="inline">MINUTES <input class="mins" type="number" min="1" step="1" placeholder="5"></label>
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
      row.querySelector('.warn')?.addEventListener('click', () => {
        const m = readMins();
        if (m === null || Number.isNaN(m)) return say('TYPE HOW MANY MINUTES TO WARN FOR (1 TO 525600)');
        act('admin_warn', { uid: id, minutes: m }, `${name.toUpperCase()} WARNED FOR ${durText(m)}. THEY CAN'T CHAT UNTIL IT ENDS.`);
      });
      row.querySelector('.unwarn')?.addEventListener('click', () => act('admin_warn', { uid: id, minutes: 0 }, `${name.toUpperCase()} CAN CHAT AGAIN`));
      row.querySelector('.ban')?.addEventListener('click', () => {
        const m = readMins();
        if (Number.isNaN(m)) return say('MINUTES MUST BE A WHOLE NUMBER FROM 1 TO 525600 (BLANK = PERMANENT)');
        const how = m ? `for ${durText(m).toLowerCase()}` : 'PERMANENTLY';
        if (!confirm(`Ban ${name} ${how}? They won't be able to play, chat or send suggestions.`)) return;
        act('admin_set_banned', { uid: id, ban: true, minutes: m }, `${name.toUpperCase()} BANNED ${m ? 'FOR ' + durText(m) : 'PERMANENTLY'}`);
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
  const { data, error } = await sb.from('suggestions').select('id, body, created_at, profiles(username, display_name)').order('created_at', { ascending: false });
  if (error) { list.innerHTML = `<p class="err">${esc(error.message)}</p>`; return; }
  if (!data.length) { list.innerHTML = '<p class="dim">NO SUGGESTIONS YET.</p>'; return; }
  list.innerHTML = data.map((s) => `
    <div class="sugg" data-id="${s.id}">
      <div class="meta">${esc(s.profiles?.username || 'deleted user')} · ${new Date(s.created_at).toLocaleString()}</div>
      <div class="body">${esc(s.body)}</div>
      <button class="btn small ghost del">DELETE</button>
    </div>`).join('');
  list.querySelectorAll('.del').forEach((b) => b.addEventListener('click', async () => {
    const row = b.closest('.sugg');
    const { error: e } = await sb.from('suggestions').delete().eq('id', row.dataset.id);
    if (!e) row.remove();
  }));
}

// ------------------------------------------------------------------ queue + games
function queueScreen() {
  const started = Date.now();
  let stopped = false;
  let poll = null, tick = null;
  setScreen(`
    <div class="screen center black">
      <div class="queue">
        <div class="dots">FINDING OPPONENT</div>
        <div class="elapsed">0:00</div>
        <p class="dim small">WAITING FOR ANOTHER PLAYER TO PRESS PLAY</p>
        <div class="ai-offer hidden">
          <p class="small">NO ONE YET. KEEP WAITING OR PRACTICE AGAINST THE COMPUTER.</p>
          <button class="btn ai">PLAY AI (PRACTICE · NO RANK)</button>
        </div>
        <button class="btn ghost cancel">CANCEL</button>
        <p class="err"></p>
      </div>
    </div>`, 'black');
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(poll); clearInterval(tick);
    window.removeEventListener('beforeunload', leave);
  };
  const leave = () => { sb.rpc('leave_queue').then(() => {}, () => {}); };
  window.addEventListener('beforeunload', leave);
  current = () => { if (!stopped) { stop(); leave(); } };

  tick = setInterval(() => {
    const s = Math.floor((Date.now() - started) / 1000);
    const el = app.querySelector('.elapsed');
    if (el) el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (s >= 30) app.querySelector('.ai-offer')?.classList.remove('hidden');
  }, 250);

  const check = async () => {
    if (stopped) return;
    const { data, error } = await sb.rpc('find_match');
    if (stopped) return;
    if (error) { app.querySelector('.err').textContent = error.message.toUpperCase(); return; }
    if (data) { stop(); await joinMatch(data); }
  };
  check();
  poll = setInterval(check, 1500);

  app.querySelector('.cancel').onclick = () => { stop(); leave(); menuScreen(); };
  app.querySelector('.ai').onclick = () => { stop(); leave(); playAI(); };
}

async function joinMatch(matchId) {
  const { data: m, error } = await sb.from('matches').select('*').eq('id', matchId).single();
  if (error || !m) { alertScreen('COULD NOT JOIN THE MATCH'); return; }
  const oppId = m.p1 === profile.id ? m.p2 : m.p1;
  const { data: opp } = await sb.from('profiles').select('*').eq('id', oppId).single();
  const medalOf = await medalLookup();
  const me = { id: profile.id, name: profile.display_name, color: profile.jersey_color, helmet: profile.helmet_color, rank: profile.rank, medal: medalOf(profile.id) };
  const them = { id: oppId, name: opp?.display_name || 'OPPONENT', color: opp?.jersey_color || 'red', helmet: opp?.helmet_color, rank: opp?.rank, medal: medalOf(oppId) };
  setScreen('<div class="game-root"></div>', 'black');
  const root = app.querySelector('.game-root');
  const h = startMatch(root, {
    mode: 'pvp', sb, matchId, isHost: m.p1 === profile.id, me, opp: them, kind: m.kind || 'ranked',
    chat: { sb, channel: matchId, title: 'GAME CHAT', me: () => profile, onNotice: (m, c) => onChatNotice(m, c, false) },
    onExit: () => { current = null; leftMatch(); menuScreen(); },
  });
  // No duel popups during an online game; others see you as "IN GAME"
  inOnlineMatch = true;
  setMyStatus('game');
  const leftMatch = () => { inOnlineMatch = false; setMyStatus('menu'); };
  current = () => { h.cleanup(); leftMatch(); };
}

async function playAI() {
  const medalOf = await medalLookup();
  const mine = profile.jersey_color;
  const options = COLOR_ORDER.filter((c) => c !== mine && !(mine === 'black' && c === 'indigo') && !(mine === 'indigo' && c === 'black'));
  const cpuColor = options[Math.floor(Math.random() * options.length)];
  setScreen('<div class="game-root"></div>', 'black');
  const root = app.querySelector('.game-root');
  const h = startMatch(root, {
    mode: 'ai',
    me: { id: profile.id, name: profile.display_name, color: mine, helmet: profile.helmet_color, rank: profile.rank, medal: medalOf(profile.id) },
    opp: { id: 'cpu', name: 'CPU', color: cpuColor },
    // Practice has no opponent to talk to, so it shows global chat instead
    chat: configured ? { sb, channel: 'global', title: 'GLOBAL CHAT', me: () => profile, onNotice: (m, c) => onChatNotice(m, c, false) } : null,
    onExit: () => { current = null; menuScreen(); },
  });
  current = h.cleanup;
  window.__match = h; // handy for debugging in the console
}

function alertScreen(msg) {
  setScreen(`<div class="screen center"><div class="card"><h2>${esc(msg)}</h2><div class="row"><button class="btn back">MENU</button></div></div></div>`);
  app.querySelector('.back').onclick = () => menuScreen();
}

boot();
