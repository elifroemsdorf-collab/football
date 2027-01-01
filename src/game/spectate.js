// Watch a game: anyone can watch from the online list, the admin also from the LIVE tab. Listens to the
// same realtime channel the guest does (the host's state updates) and never sends any game input.
// Every 4 seconds it says "spec" ({ id, a }) so the players see "ADMIN WATCHING" (a = 1) or "👁 2 WATCHING".
// Normal watchers see the game 10 seconds late (so they can't help a player); admins see it live.
// Watchers can send quick reactions that pop up for everyone watching (the players never see them).
// Games vs the computer pass match.channel (the player's game only streams while the admin watches).
import { Renderer } from './render.js';
import { fullscreenButton } from '../fullscreen.js';
import { gameSounds, soundButton } from '../sound.js';
import { isTouchDevice } from './touch.js';
import { runClocks } from './net.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const WATCH_DELAY = 10000;
const REACTIONS = ['🔥', '😮', '👏', '😂', '💀', '🏈'];

export function watchMatch(root, { sb, match, onExit, admin = true, me = null, backLabel = 'BACK TO LIVE GAMES' }) {
  const touch = isTouchDevice();
  const delay = admin ? 0 : WATCH_DELAY;
  root.innerHTML = `
    <div class="game-wrap ${touch ? 'touch' : ''}">
      <div class="rotate-msg"><div class="rotate-phone"></div>TURN YOUR PHONE SIDEWAYS TO WATCH</div>
      <div class="stage">
        <canvas></canvas>
        <div class="overlay hidden"></div>
        <div class="netstatus hidden"></div>
        <div class="spec-count hidden"></div>
        <div class="react-layer"></div>
        <div class="react-bar">${REACTIONS.map((r) => `<button type="button" class="react-btn" data-r="${r}" aria-label="React ${r}">${r}</button>`).join('')}</div>
      </div>
      <div class="game-bar">
        <span class="mode-tag">${delay ? 'WATCHING · 10s DELAY' : 'WATCHING LIVE'} · ${esc(match.p1_name)} VS ${esc(match.p2_name)}</span>
        <div class="row"><button class="btn small leave">LEAVE</button></div>
      </div>
    </div>`;
  root.querySelector('.game-bar .row').prepend(fullscreenButton());
  root.querySelector('.game-bar .row').prepend(soundButton());
  const sounds = gameSounds();
  const canvas = root.querySelector('canvas');
  const overlay = root.querySelector('.overlay');
  const netEl = root.querySelector('.netstatus');
  const renderer = new Renderer(canvas, { smooth: true });
  renderer.touch = touch;
  renderer.specHint = admin ? 'WATCHING LIVE  ·  THE PLAYERS SEE "ADMIN WATCHING"  ·  LEAVE = GO BACK'
    : 'WATCHING 10 SECONDS LATE  ·  THE PLAYERS SEE HOW MANY PEOPLE ARE WATCHING  ·  TAP AN EMOJI TO REACT';

  let snap = null, alive = true, done = false;
  const buf = [];                 // [receivedAt, snapshot]: shown `delay` ms after it arrived
  const watchers = new Map();     // other watchers: id -> [lastSeen, admin]
  const myId = (me && me.id) || 'admin';
  const countEl = root.querySelector('.spec-count'), layer = root.querySelector('.react-layer');
  let lastHeard = performance.now();
  const started = performance.now();

  const channel = sb.channel(match.channel || `match-${match.id}`, { config: { broadcast: { self: false } } });
  channel.on('broadcast', { event: 's' }, ({ payload }) => {
    lastHeard = performance.now();
    if (!delay) { snap = payload; return; }
    buf.push([performance.now(), payload]);
    if (buf.length > 200) buf.shift();
  });
  const later = (fn) => (delay ? setTimeout(() => alive && fn(), delay) : fn());
  channel.on('broadcast', { event: 'result' }, () => later(() => finish('FINAL')));
  channel.on('broadcast', { event: 'quit' }, () => later(() => finish('A PLAYER LEFT THE GAME')));
  channel.on('broadcast', { event: 'spec' }, ({ payload }) => {
    const id = payload && payload.id ? String(payload.id) : 'admin';
    if (id !== myId) watchers.set(id, [performance.now(), payload === 1 || !!(payload && payload.a)]);
  });
  channel.on('broadcast', { event: 'react' }, ({ payload }) => { if (payload && REACTIONS.includes(payload.r)) pop(payload.r, payload.n); });
  channel.subscribe();
  const say = () => channel.send({ type: 'broadcast', event: 'spec', payload: { id: myId, a: admin ? 1 : 0 } }).catch(() => {});
  // reactions: float up from the bottom with the sender's name
  function pop(r, name) {
    const el = document.createElement('div');
    el.className = 'react-pop';
    el.style.left = `${10 + Math.random() * 80}%`;
    el.innerHTML = `<b>${r}</b><span>${esc(String(name || '').slice(0, 16))}</span>`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }
  let lastReact = 0;
  root.querySelectorAll('.react-btn').forEach((b) => b.addEventListener('click', () => {
    const now = performance.now();
    if (now - lastReact < 1200) return;            // one reaction a little over every second
    lastReact = now;
    const n = (me && (me.display_name || me.username)) || 'ADMIN';
    pop(b.dataset.r, n);
    channel.send({ type: 'broadcast', event: 'react', payload: { r: b.dataset.r, n } }).catch(() => {});
  }));
  say();
  const timers = [setInterval(say, 4000), setInterval(status, 1000)];

  function status() {
    // how many others are watching (you see it too)
    const now = performance.now();
    let n = 1, adm = false;
    for (const [id, [t, a]] of watchers) { if (now - t > 9000) watchers.delete(id); else if (a) adm = true; else n++; }
    countEl.textContent = `👁 ${n} WATCHING${adm ? ' · ADMIN HERE' : ''}`;
    countEl.classList.toggle('hidden', done);
    if (done) return;
    if (delay && !snap && now - started < delay + 1500 && buf.length) { netEl.textContent = `STARTING IN ${Math.max(1, Math.ceil((delay - (now - started)) / 1000))}s (WATCHERS SEE THE GAME 10s LATE)`; netEl.classList.remove('hidden'); return; }
    const silent = (performance.now() - lastHeard) / 1000;
    if (!snap && performance.now() - started > 8000) netEl.textContent = 'NO UPDATES FROM THIS GAME. IT MAY HAVE ENDED.';
    else if (!snap) netEl.textContent = 'CONNECTING TO THE GAME...';
    else if (silent > 4) netEl.textContent = `NO UPDATES FOR ${Math.floor(silent)}s (THE HOST MAY BE LAGGING OR GONE)`;
    else return netEl.classList.add('hidden');
    netEl.classList.remove('hidden');
  }

  function finish(title) {
    if (done) return;
    done = true;
    netEl.classList.add('hidden');
    const s = snap && snap.s ? `${esc(snap.t.A.name)} ${snap.s.A} - ${snap.s.B} ${esc(snap.t.B.name)}` : '';
    overlay.innerHTML = `<div class="panel"><h2>${esc(title)}</h2>${s ? `<p>${s}</p>` : ''}
      <div class="row"><button class="btn back">${esc(backLabel)}</button></div></div>`;
    overlay.classList.remove('hidden');
    overlay.querySelector('.back').addEventListener('click', exit);
  }

  root.querySelector('.leave').addEventListener('click', exit);

  let last = performance.now();
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (delay) while (buf.length && now - buf[0][0] >= delay) snap = buf.shift()[1];
    runClocks(snap, dt);
    renderer.render(snap, { me: 'S' }, dt); // 'S' = spectator: on neither team, sees no hidden aim
    try { sounds.update(snap, 'S'); } catch (_) { /* never stop the view */ }
    if (snap && snap.over) finish('FINAL');
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function cleanup() {
    if (!alive) return;
    alive = false;
    sounds.stop();
    timers.forEach(clearInterval);
    sb.removeChannel(channel);
  }
  function exit() { cleanup(); onExit && onExit(); }
  return { cleanup };
}
