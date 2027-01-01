// Who's online (Supabase Realtime presence) and friend challenges (duel popups).
// Both run for as long as you're logged in, on every screen.

import { whenForgotten } from './idle.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const CHALLENGE_SECONDS = 30;

let presence = null;      // realtime channel
let watcher = null;       // challenge popups
let online = [];          // [{ id, username, name, status }]
const listeners = new Set();
let myInfo = null;
let hidden = false;       // APPEAR OFFLINE: we watch the list but don't show up in it
const hideListeners = new Set();

export function isHidden() { return hidden; }
export function onHiddenChange(fn) { hideListeners.add(fn); return () => hideListeners.delete(fn); }
export function setHidden(v) {
  v = !!v;
  if (v === hidden) return;
  hidden = v;
  if (presence && myInfo) {
    try { if (hidden) { clearTimeout(tellT); tellT = null; told = ''; presence.untrack(); } else tell(true); } catch (_) { /* ignore */ }
  }
  hideListeners.forEach((fn) => fn(hidden));
}

// Tell everyone about a change. Each one is a message to every player online, so changes that come
// together (back on the menu + a new rank) go out as one, and nothing is sent if nothing changed.
const TELL_MS = 2500;
let tellT = null, told = '', offIdle = null;
function tell(now = false) {
  clearTimeout(tellT);
  const go = () => {
    tellT = null;
    if (!presence || !myInfo || hidden) return;
    const s = JSON.stringify(myInfo);
    if (s === told) return;
    told = s;
    presence.track(myInfo);
  };
  if (now) go(); else tellT = setTimeout(go, TELL_MS);
}

export function onlinePlayers() { return online; }
export function onOnlineChange(fn) { listeners.add(fn); fn(online); return () => listeners.delete(fn); }

function readPresence() {
  const state = presence.presenceState();
  const seen = new Map();
  for (const key of Object.keys(state)) {
    for (const p of state[key]) if (p && p.id && !seen.has(p.id)) seen.set(p.id, p);
  }
  online = [...seen.values()].sort((a, b) => String(a.username).localeCompare(String(b.username)));
  listeners.forEach((fn) => fn(online));
}

/**
 * Start presence + challenge watching for the logged-in player.
 * opts.onChallenge(challenge, popup) is called when someone challenges you.
 */
export function startSocial(sb, me, opts) {
  if (myInfo && myInfo.id === me.id) return;
  stopSocial(sb);
  myInfo = { id: me.id, username: me.username, name: me.display_name, rank: Math.round(Number(me.rank) || 1), status: 'menu' };
  hidden = !!me.appear_offline;
  const connect = () => {
    const ch = sb.channel('online-players', { config: { presence: { key: me.id } } });
    presence = ch;
    ch.on('presence', { event: 'sync' }, () => { if (presence === ch) readPresence(); });
    ch.subscribe((status) => { if (status === 'SUBSCRIBED' && presence === ch) { told = ''; tell(true); } });
    watcher = watchChallenges(sb, me.id, opts.onChallenge);
  };
  connect();
  offIdle = whenForgotten(() => disconnect(sb), connect);
}

function disconnect(sb) {
  clearTimeout(tellT); tellT = null; told = '';
  if (presence) { try { presence.untrack(); } catch (_) { /* ignore */ } sb.removeChannel(presence); }
  presence = null;
  if (watcher) watcher.stop();
  watcher = null;
}

export function stopSocial(sb) {
  if (offIdle) offIdle();
  offIdle = null;
  disconnect(sb);
  myInfo = null; online = [];
  listeners.forEach((fn) => fn(online));
}

// 'menu' or 'game' (shown next to names in the online list). extra.bot = details of a game vs
// the computer ({ level, ot, ch, started, s }), which the admin sees in the live games list.
export function setMyStatus(status, extra = {}) {
  if (!myInfo) return;
  const next = { id: myInfo.id, username: myInfo.username, name: myInfo.name, rank: myInfo.rank, status, ...extra };
  if (JSON.stringify(next) === JSON.stringify(myInfo)) return;
  myInfo = next;
  tell();
}

// Your rank in the online list. Only sends an update when it changed (after a game).
export function setMyRank(rank) {
  if (!myInfo) return;
  const r = Math.round(Number(rank) || 1);
  if (r === myInfo.rank) return;
  myInfo = { ...myInfo, rank: r };
  tell();
}

// ---------------------------------------------------------------- challenges sent to me
function watchChallenges(sb, myId, onChallenge) {
  const shown = new Set();
  let alive = true;
  const consider = (c) => {
    if (!alive || !c || c.to_id !== myId || c.status !== 'pending' || shown.has(c.id)) return;
    const age = (Date.now() - new Date(c.created_at).getTime()) / 1000;
    if (age > CHALLENGE_SECONDS) return;
    shown.add(c.id);
    onChallenge(c, Math.max(3, CHALLENGE_SECONDS - Math.max(0, age)));
  };
  const rt = sb.channel(`challenges-to-${myId}`);
  rt.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'challenges', filter: `to_id=eq.${myId}` }, (p) => consider(p.new));
  rt.subscribe();
  // Backup in case realtime isn't on: check every few seconds
  const poll = async () => {
    const since = new Date(Date.now() - CHALLENGE_SECONDS * 1000).toISOString();
    const { data } = await sb.from('challenges').select('*').eq('to_id', myId).eq('status', 'pending')
      .gt('created_at', since).order('created_at', { ascending: false }).limit(3);
    (data || []).forEach(consider);
  };
  poll();
  const t = setInterval(poll, 4000);
  return { stop() { alive = false; clearInterval(t); sb.removeChannel(rt); } };
}

// ---------------------------------------------------------------- the popup
// Lives on <body> so it shows over any screen. Returns a function that closes it.
export function showChallengePopup(c, seconds, { onYes, onNo }) {
  const el = document.createElement('div');
  el.className = 'duel-pop';
  el.setAttribute('role', 'alertdialog');
  el.innerHTML = `
    <div class="duel-card">
      <div class="duel-title">⚔ DUEL ⚔</div>
      <p class="duel-text"><b>${esc(c.from_name)}</b> CHALLENGED YOU TO A DUEL</p>
      <p class="duel-mode m-${c.mode || 'full'}">${{ full: 'FULL GAME', ot: 'OT SHOWDOWN', chaos: 'WEATHER CHAOS' }[c.mode] || 'FULL GAME'}</p>
      <p class="dim small">RANKED REWARDS IF YOU WIN</p>
      <div class="duel-timer"><i></i></div>
      <p class="err duel-err"></p>
      <div class="row">
        <button type="button" class="btn yes">YES</button>
        <button type="button" class="btn ghost no">NO</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  const bar = el.querySelector('.duel-timer i');
  const errEl = el.querySelector('.duel-err');
  const end = Date.now() + seconds * 1000;
  let closed = false;
  const close = () => { if (closed) return; closed = true; clearInterval(t); el.remove(); };
  const t = setInterval(() => {
    const left = end - Date.now();
    bar.style.width = `${Math.max(0, (left / (CHALLENGE_SECONDS * 1000)) * 100)}%`;
    if (left <= 0) close();
  }, 100);
  const yes = el.querySelector('.yes'), no = el.querySelector('.no');
  yes.onclick = async () => {
    yes.disabled = no.disabled = true;
    const msg = await onYes();
    if (msg) { errEl.textContent = msg; no.disabled = false; setTimeout(close, 2500); } else close();
  };
  no.onclick = () => { close(); onNo(); };
  return close;
}
