// Admin only: watch an online game live. Listens to the same realtime channel the
// guest does (the host's state updates) and never sends any game input.
// Every 2 seconds it says "spec" so both players see "ADMIN WATCHING".
// Games vs the computer pass match.channel (the player's game only streams while the admin watches).
import { Renderer } from './render.js';
import { fullscreenButton } from '../fullscreen.js';
import { gameSounds, soundButton } from '../sound.js';
import { isTouchDevice } from './touch.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function watchMatch(root, { sb, match, onExit }) {
  const touch = isTouchDevice();
  root.innerHTML = `
    <div class="game-wrap ${touch ? 'touch' : ''}">
      <div class="rotate-msg"><div class="rotate-phone"></div>TURN YOUR PHONE SIDEWAYS TO WATCH</div>
      <div class="stage">
        <canvas></canvas>
        <div class="overlay hidden"></div>
        <div class="netstatus hidden"></div>
      </div>
      <div class="game-bar">
        <span class="mode-tag">WATCHING LIVE · ${esc(match.p1_name)} VS ${esc(match.p2_name)}</span>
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

  let snap = null, alive = true, done = false;
  let lastHeard = performance.now();
  const started = performance.now();

  const channel = sb.channel(match.channel || `match-${match.id}`, { config: { broadcast: { self: false } } });
  channel.on('broadcast', { event: 's' }, ({ payload }) => { lastHeard = performance.now(); snap = payload; });
  channel.on('broadcast', { event: 'result' }, () => finish('FINAL'));
  channel.on('broadcast', { event: 'quit' }, () => finish('A PLAYER LEFT THE GAME'));
  channel.subscribe();
  const say = () => channel.send({ type: 'broadcast', event: 'spec', payload: 1 }).catch(() => {});
  say();
  const timers = [setInterval(say, 2000), setInterval(status, 1000)];

  function status() {
    if (done) return;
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
      <div class="row"><button class="btn back">BACK TO LIVE GAMES</button></div></div>`;
    overlay.classList.remove('hidden');
    overlay.querySelector('.back').addEventListener('click', exit);
  }

  root.querySelector('.leave').addEventListener('click', exit);

  let last = performance.now();
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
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
