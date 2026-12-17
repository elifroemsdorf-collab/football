// Parties (up to 3 players): who's in mine, invites to me, and the invite popup.
// party_state() is polled every 2 seconds for as long as you're logged in, on every screen and in games too:
// that's what keeps you in the party (25 seconds unseen = you left) and tells teammates a game started.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const INVITE_SECONDS = 30;
export const PARTY_MAX = 3;

let sbRef = null, myId = null, timer = null, inviteW = null;
let party = null;            // { id, leader, mode, state, match_id, members: [{ id, slot, ready }] } or null
let busy = false, broken = false;
const listeners = new Set();

export const partyNow = () => party;
export const partySize = () => (party && party.members ? party.members.length : 1);
export const isLeader = () => !party || party.leader === myId;
export function onParty(fn) { listeners.add(fn); fn(party); return () => listeners.delete(fn); }
const emit = () => listeners.forEach((fn) => { try { fn(party); } catch (e) { console.error(e); } });

export function setParty(p) {
  const before = JSON.stringify(party);
  party = p && p.members ? p : null;
  if (JSON.stringify(party) !== before) emit();
}

export async function refreshParty() {
  if (!sbRef || busy || broken) return party;
  busy = true;
  try {
    const { data, error } = await sbRef.rpc('party_state');
    if (error) { if (/party_state|function/i.test(error.message)) broken = true; } // schema.sql not re-run yet
    else setParty(data);
  } catch (_) { /* offline for a moment */ }
  busy = false;
  return party;
}
export const partyReady = () => !broken;

export function startParty(sb, id, { onInvite } = {}) {
  if (sbRef && myId === id) return;
  stopParty();
  sbRef = sb; myId = id; broken = false;
  refreshParty();
  timer = setInterval(refreshParty, 2000);
  inviteW = watchInvites(sb, id, onInvite || (() => {}));
}

export function stopParty() {
  clearInterval(timer); timer = null;
  if (inviteW) inviteW.stop();
  inviteW = null; sbRef = null; myId = null;
  setParty(null);
}

// Run a party RPC; returns an error message (upper case) or null. The result (party_state) is applied.
export async function partyCall(fn, args = {}) {
  if (!sbRef) return 'NOT ONLINE';
  const { data, error } = await sbRef.rpc(fn, args);
  if (error) return /party_|lobby_|function/.test(error.message) && /does not exist|function/i.test(error.message)
    ? 'RE-RUN supabase/schema.sql TO TURN ON PARTIES' : String(error.message || 'SOMETHING WENT WRONG').toUpperCase();
  if (data && typeof data === 'object' && 'members' in data) setParty(data);
  else refreshParty();
  return null;
}

// ---------------------------------------------------------------- invites sent to me
function watchInvites(sb, me, onInvite) {
  const shown = new Set();
  let alive = true;
  const consider = (v) => {
    if (!alive || !v || v.to_id !== me || v.status !== 'pending' || shown.has(v.id)) return;
    const age = (Date.now() - new Date(v.created_at).getTime()) / 1000;
    if (age > INVITE_SECONDS) return;
    shown.add(v.id);
    onInvite(v, Math.max(3, INVITE_SECONDS - Math.max(0, age)));
  };
  const rt = sb.channel(`party-invites-${me}-${Math.random().toString(36).slice(2, 7)}`);
  rt.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'party_invites', filter: `to_id=eq.${me}` }, (p) => consider(p.new));
  rt.subscribe();
  const poll = async () => {
    if (broken) return;
    const since = new Date(Date.now() - INVITE_SECONDS * 1000).toISOString();
    const { data } = await sb.from('party_invites').select('*').eq('to_id', me).eq('status', 'pending')
      .gt('created_at', since).order('created_at', { ascending: false }).limit(3);
    (data || []).forEach(consider);
  };
  poll();
  const t = setInterval(poll, 4000);
  return { stop() { alive = false; clearInterval(t); sb.removeChannel(rt); } };
}

// The popup (on <body>, over any screen): JOIN or NO, 30 seconds
export function showInvitePopup(v, seconds, { onYes, onNo }) {
  const el = document.createElement('div');
  el.className = 'duel-pop party-pop';
  el.setAttribute('role', 'alertdialog');
  el.innerHTML = `
    <div class="duel-card">
      <div class="duel-title">★ PARTY INVITE ★</div>
      <p class="duel-text"><b>${esc(v.from_name || 'A PLAYER')}</b> INVITED YOU TO THEIR PARTY</p>
      <p class="dim small">PLAY ON THE SAME TEAM: THE LEADER IS QB, EVERYONE ELSE PLAYS A RECEIVER AND THEIR OWN DEFENDER</p>
      <div class="duel-timer"><i></i></div>
      <p class="err duel-err"></p>
      <div class="row">
        <button type="button" class="btn yes">JOIN</button>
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
    bar.style.width = `${Math.max(0, (left / (INVITE_SECONDS * 1000)) * 100)}%`;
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
