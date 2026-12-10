// Chat panel: global chat on the main menu, game chat in online matches.
// Messages are saved in the chat_messages table and arrive live through Supabase Realtime
// (with a slow poll as a backup). Sending goes through the send_chat() database function,
// which blocks warned and banned players and hides bad words.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HISTORY = 50;
const POLL_MS = 6000;

/**
 * @param host       element to put the panel in
 * @param opts.sb    Supabase client
 * @param opts.me    () => current profile ({ id, muted_until, ... })
 * @param opts.channel 'global' or a match id
 * @param opts.title  header text
 * @param opts.alsoGlobalNotices  also show warn/ban notices from global chat (used in game chat)
 * @param opts.compact  game mode: smaller, see-through, new messages fade
 * @param opts.onNotice (msg) => {}   called for warn/ban notices about anyone
 * @param opts.onFocusChange (typing) => {}
 */
export function mountChat(host, opts) {
  const { sb, channel, title, alsoGlobalNotices = false, compact = false } = opts;
  // On narrower screens the menu chat starts minimized so it doesn't cover the buttons
  // On phones/iPads the game chat also starts minimized so it doesn't cover the touch controls
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const startCollapsed = compact ? coarse : window.innerWidth < 1240; // open, it would cover the menu panel
  const el = document.createElement('div');
  el.className = `chat ${compact ? 'compact' : ''} ${startCollapsed ? 'collapsed' : ''}`;
  el.innerHTML = `
    <div class="chat-head">
      <span class="chat-title">${esc(title)}</span>
      <span class="chat-unread hidden">0</span>
      <button class="chat-toggle" type="button" aria-label="Show or hide chat">${startCollapsed ? '+' : '–'}</button>
    </div>
    <div class="chat-log" aria-live="polite"></div>
    <form class="chat-form">
      <input class="chat-input" maxlength="200" autocomplete="off" placeholder="${compact ? (coarse ? 'TAP TO CHAT' : 'PRESS ENTER TO CHAT') : 'SAY SOMETHING...'}">
      <button class="chat-send" type="submit">SEND</button>
    </form>
    <div class="chat-note hidden"></div>`;
  host.appendChild(el);
  const log = el.querySelector('.chat-log');
  const form = el.querySelector('.chat-form');
  const input = el.querySelector('.chat-input');
  const note = el.querySelector('.chat-note');
  const unread = el.querySelector('.chat-unread');
  const toggle = el.querySelector('.chat-toggle');

  const seen = new Set();
  let lastId = 0;
  let alive = true;
  let unreadN = 0;
  let noteTimer = null;

  const flash = (text) => {
    note.textContent = text;
    note.classList.remove('hidden');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => note.classList.add('hidden'), 4000);
  };

  // --- warned (muted) countdown
  let muteTimer = null;
  function refreshMute() {
    const me = opts.me();
    const until = me && me.muted_until ? new Date(me.muted_until).getTime() : 0;
    const left = until - Date.now();
    clearInterval(muteTimer);
    if (left > 0) {
      const show = () => {
        const ms = until - Date.now();
        if (ms <= 0) { refreshMute(); return; }
        const s = Math.ceil(ms / 1000);
        input.placeholder = `WARNED · CHAT LOCKED ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      };
      input.disabled = true; input.value = '';
      el.classList.add('muted');
      show();
      muteTimer = setInterval(show, 1000);
    } else {
      input.disabled = false;
      el.classList.remove('muted');
      input.placeholder = compact ? (coarse ? 'TAP TO CHAT' : 'PRESS ENTER TO CHAT') : 'SAY SOMETHING...';
    }
  }
  refreshMute();

  // --- rendering
  function add(m, { live = false } = {}) {
    if (!m || seen.has(m.id)) return;
    if (m.channel !== channel && !(alsoGlobalNotices && m.channel === 'global' && m.kind === 'system')) return;
    seen.add(m.id);
    if (m.channel === channel) lastId = Math.max(lastId, m.id);
    const row = document.createElement('div');
    const me = opts.me();
    if (m.kind === 'system') {
      row.className = 'chat-msg system';
      row.innerHTML = `<span class="chat-body">${esc(m.body)}</span>`;
    } else {
      row.className = `chat-msg ${m.is_admin ? 'admin' : ''} ${me && m.user_id === me.id ? 'mine' : ''}`;
      row.innerHTML = `<span class="chat-name">${m.is_admin ? '<i class="chat-badge">ADMIN</i>' : ''}${esc(m.name)}:</span> <span class="chat-body">${esc(m.body)}</span>`;
    }
    // keep messages in id order (realtime and polling can race)
    const after = [...log.children].find((c) => Number(c.dataset.id) > m.id);
    row.dataset.id = m.id;
    log.insertBefore(row, after || null);
    while (log.children.length > HISTORY) log.firstChild.remove();
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    if (nearBottom || (me && m.user_id === me.id)) log.scrollTop = log.scrollHeight;
    if (live) {
      if (compact) { el.classList.add('fresh'); clearTimeout(add.t); add.t = setTimeout(() => el.classList.remove('fresh'), 7000); }
      if (el.classList.contains('collapsed')) { unreadN++; unread.textContent = unreadN > 9 ? '9+' : String(unreadN); unread.classList.remove('hidden'); }
      if (m.kind === 'system' && opts.onNotice) opts.onNotice(m);
    }
  }

  async function loadHistory() {
    const { data, error } = await sb.from('chat_messages').select('*').eq('channel', channel)
      .order('id', { ascending: false }).limit(HISTORY);
    if (!alive) return;
    if (error) { log.innerHTML = `<div class="chat-msg system">CHAT ISN'T SET UP YET. RE-RUN supabase/schema.sql.</div>`; return; }
    (data || []).reverse().forEach((m) => add(m));
    postRules();
    log.scrollTop = log.scrollHeight;
  }

  // The chat rules, posted by the game itself (only on this screen, not saved)
  function postRules() {
    if (!opts.rules || !alive) return;
    const row = document.createElement('div');
    row.className = 'chat-msg system rules';
    row.dataset.id = String(lastId + 0.5);
    row.innerHTML = `<span class="chat-body">${esc(opts.rules)}</span>`;
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    log.appendChild(row);
    while (log.children.length > HISTORY) log.firstChild.remove();
    if (nearBottom) log.scrollTop = log.scrollHeight;
  }
  // opts.rulesEvery (ms): post the rules again on the clock (e.g. every 5 minutes at :00, :05, :10...),
  // so everyone online sees them at the same moment
  let rulesTimer = null;
  if (opts.rules && opts.rulesEvery) {
    const every = opts.rulesEvery;
    const next = () => { rulesTimer = setTimeout(() => { postRules(); next(); }, every - (Date.now() % every) + 50); };
    next();
  }

  async function poll() {
    if (!alive) return;
    const { data } = await sb.from('chat_messages').select('*').eq('channel', channel).gt('id', lastId).order('id').limit(HISTORY);
    if (alive && data) data.forEach((m) => add(m, { live: true }));
  }

  // --- live updates
  const rt = sb.channel(`chat-${channel}-${Math.random().toString(36).slice(2, 8)}`);
  rt.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `channel=eq.${channel}` },
    (p) => add(p.new, { live: true }));
  if (alsoGlobalNotices && channel !== 'global') {
    rt.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: 'channel=eq.global' },
      (p) => { if (p.new && p.new.kind === 'system') add(p.new, { live: true }); });
  }
  rt.subscribe();
  loadHistory();
  const pollTimer = setInterval(poll, POLL_MS);

  // --- sending
  let sending = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) { if (compact) input.blur(); return; }
    if (sending) return;
    sending = true;
    const { error } = await sb.rpc('send_chat', { ch: channel, msg: text });
    sending = false;
    if (error) {
      const msg = (error.message || 'COULD NOT SEND').toUpperCase();
      flash(msg);
      if (/WARNED/.test(msg) && opts.onNotice) opts.onNotice({ kind: 'system', target: opts.me()?.id });
      return;
    }
    input.value = '';
    if (compact) input.blur();
    poll();
  });

  // --- show / hide
  toggle.addEventListener('click', () => {
    const c = el.classList.toggle('collapsed');
    toggle.textContent = c ? '+' : '–';
    if (!c) { unreadN = 0; unread.classList.add('hidden'); log.scrollTop = log.scrollHeight; }
    toggle.blur();
  });

  // Game chat: Enter opens the box, Escape leaves it. Typing never moves your player.
  const onKey = (e) => {
    if (!compact) return;
    const typing = document.activeElement === input;
    if (e.key === 'Enter' && !typing && !input.disabled) {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      if (el.classList.contains('collapsed')) toggle.click();
      input.focus();
    } else if (e.key === 'Escape' && typing) {
      input.value = '';
      input.blur();
    }
  };
  window.addEventListener('keydown', onKey);
  input.addEventListener('focus', () => { el.classList.add('typing'); opts.onFocusChange && opts.onFocusChange(true); });
  input.addEventListener('blur', () => { el.classList.remove('typing'); opts.onFocusChange && opts.onFocusChange(false); });

  return {
    refreshMute,
    destroy() {
      alive = false;
      clearInterval(pollTimer); clearInterval(muteTimer); clearTimeout(noteTimer); clearTimeout(rulesTimer);
      window.removeEventListener('keydown', onKey);
      sb.removeChannel(rt);
      el.remove();
    },
  };
}
