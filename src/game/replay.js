// Game replays (admin only to watch).
// Recording: the host keeps a copy of the game state 5 times a second. Each frame only stores what
// changed since the last one, then the whole thing is gzip'd and uploaded with save_replay().
// Watching: watchReplay() plays it back with the normal renderer, from one player's own view.
import { Renderer } from './render.js';
import { fullscreenButton } from '../fullscreen.js';
import { gameSounds, soundButton } from '../sound.js';
import { isTouchDevice } from './touch.js';

const FRAME_MS = 200;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createRecorder() {
  const frames = [];
  const prev = {};
  let t0 = 0, lastAt = -1e9, ended = false;
  return {
    add(snap, now = performance.now()) {
      if (ended || !snap || now - lastAt < FRAME_MS) return;
      if (!frames.length) t0 = now;
      lastAt = now;
      const diff = {};
      let any = false;
      for (const k of Object.keys(snap)) {
        const j = JSON.stringify(snap[k]);
        if (prev[k] !== j) { prev[k] = j; diff[k] = snap[k] === undefined ? null : JSON.parse(j); any = true; }
      }
      for (const k of Object.keys(prev)) if (!(k in snap)) { delete prev[k]; diff[k] = null; any = true; }
      frames.push(any ? [Math.round(now - t0), diff] : [Math.round(now - t0)]);
    },
    secs() { return frames.length ? Math.round(frames[frames.length - 1][0] / 1000) : 0; },
    count() { return frames.length; },
    stop() { ended = true; },
    async pack() { return packReplay({ v: 1, f: frames }); },
  };
}

async function packReplay(obj) {
  const json = JSON.stringify(obj);
  if (typeof CompressionStream === 'undefined') return 'j:' + json;
  try {
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
    const buf = new Uint8Array(await new Response(stream).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return 'g:' + btoa(bin);
  } catch (_) { return 'j:' + json; }
}

export async function unpackReplay(data) {
  if (!data) throw new Error('NO RECORDING');
  if (data.startsWith('j:')) return JSON.parse(data.slice(2));
  const bin = atob(data.slice(2));
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}

// Play a recording. side = 'A' or 'B': whose view to show (their routes, aim and menus).
export function watchReplay(root, { rec, side, title, onExit }) {
  const touch = isTouchDevice();
  root.innerHTML = `
    <div class="game-wrap ${touch ? 'touch' : ''}">
      <div class="rotate-msg"><div class="rotate-phone"></div>TURN YOUR PHONE SIDEWAYS TO WATCH</div>
      <div class="stage">
        <canvas></canvas>
        <div class="overlay hidden"></div>
      </div>
      <div class="game-bar replay-bar">
        <span class="mode-tag">REPLAY · ${esc(title)}</span>
        <div class="row">
          <span class="replay-time dim tiny">0:00</span>
          <button class="btn small rp-play" title="Play / pause (space)">PAUSE</button>
          <button class="btn small ghost rp-speed" data-s="1">1X</button>
          <button class="btn small ghost rp-speed" data-s="2">2X</button>
          <button class="btn small ghost rp-speed" data-s="4">4X</button>
          <button class="btn small ghost rp-restart">RESTART</button>
          <button class="btn small leave">LEAVE</button>
        </div>
      </div>
    </div>`;
  root.querySelector('.game-bar .row').append(fullscreenButton());
  root.querySelector('.game-bar .row').prepend(soundButton());
  const sounds = gameSounds();
  const canvas = root.querySelector('canvas');
  const overlay = root.querySelector('.overlay');
  const timeEl = root.querySelector('.replay-time');
  const playBtn = root.querySelector('.rp-play');
  const renderer = new Renderer(canvas, { smooth: true });
  renderer.touch = touch;
  const frames = rec.f || [];
  const total = frames.length ? frames[frames.length - 1][0] : 0;
  const fmt = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  let state = {}, idx = 0, clock = 0, speed = 1, paused = false, alive = true, last = performance.now();
  const restart = () => { state = {}; idx = 0; clock = 0; renderer.disp = null; renderer.dball = null; overlay.classList.add('hidden'); paused = false; playBtn.textContent = 'PAUSE'; };
  const setSpeed = (s) => {
    speed = s;
    root.querySelectorAll('.rp-speed').forEach((b) => { b.classList.toggle('alt', +b.dataset.s === s); b.classList.toggle('ghost', +b.dataset.s !== s); });
  };
  setSpeed(1);
  const togglePause = () => { paused = !paused; playBtn.textContent = paused ? 'PLAY' : 'PAUSE'; };
  playBtn.onclick = togglePause;
  root.querySelectorAll('.rp-speed').forEach((b) => { b.onclick = () => setSpeed(+b.dataset.s); });
  root.querySelector('.rp-restart').onclick = restart;
  const exit = () => { cleanup(); onExit && onExit(); };
  root.querySelector('.leave').onclick = exit;
  const onKey = (e) => { if (e.code === 'Space') { e.preventDefault(); togglePause(); } };
  window.addEventListener('keydown', onKey);

  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused && idx < frames.length) {
      clock += dt * 1000 * speed;
      while (idx < frames.length && frames[idx][0] <= clock) {
        const d = frames[idx][1];
        if (d) { state = { ...state }; for (const k in d) { if (d[k] === null) delete state[k]; else state[k] = d[k]; } }
        idx++;
      }
      if (idx >= frames.length) {
        overlay.innerHTML = `<div class="panel"><h2>END OF REPLAY</h2><div class="row"><button class="btn rp-again">WATCH AGAIN</button><button class="btn ghost rp-leave">LEAVE</button></div></div>`;
        overlay.classList.remove('hidden');
        overlay.querySelector('.rp-again').onclick = restart;
        overlay.querySelector('.rp-leave').onclick = exit;
      }
    }
    timeEl.textContent = `${fmt(Math.min(clock, total))} / ${fmt(total)}`;
    const snap = state.ph ? state : null;
    renderer.render(snap, { me: side }, paused ? 0 : dt * speed);
    if (!paused && speed === 1) { try { sounds.update(snap, side); } catch (_) { /* never stop the replay */ } }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function cleanup() {
    alive = false;
    window.removeEventListener('keydown', onKey);
    try { sounds.stop && sounds.stop(); } catch (_) { /* ignore */ }
  }
  return { cleanup };
}
