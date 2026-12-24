// TRAINING: pick one of the 3 Pocket Presence minigames, see its leaderboard, and play it.
// The minigame itself (rules, rushers, rings, slow motion) is src/game/drill.js; it is drawn by the
// normal game renderer. Scores and badges are saved by submit_drill() / drill_board() in schema.sql.
import { Drill, DRILLS, DRILL_ORDER, DRILL_GOALS } from './game/drill.js';
import { Renderer } from './game/render.js';
import { Input } from './game/input.js';
import { mountTouchControls, isTouchDevice } from './game/touch.js';
import { gameSounds, soundButton } from './sound.js';
import { fullscreenButton } from './fullscreen.js';
import { resolveColors } from './constants.js';
import { xmasScr, xmasCardHtml, xmasTitleTree } from './menu-fx.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOCAL_BEST = 'sbr_drill_best';
const localBest = () => { try { return JSON.parse(localStorage.getItem(LOCAL_BEST) || '{}'); } catch (_) { return {}; } };
const saveLocalBest = (m, r) => {
  const all = localBest(), b = all[m];
  if (b && (b.score > r.score || (b.score === r.score && b.secs <= r.secs))) return false;
  all[m] = { score: r.score, secs: r.secs };
  try { localStorage.setItem(LOCAL_BEST, JSON.stringify(all)); } catch (_) { /* private mode */ }
  return true;
};
const secsText = (s) => `${Number(s || 0).toFixed(1)}S`;
const MEDAL = ['BRONZE', 'SILVER', 'GOLD'];

// ctx: { app, setScreen, profile, sb, configured, team, badges (Set of earned ids), onBack, onBadges(list), setCurrent(fn) }
export async function trainingScreen(ctx, open = null) {
  const { app, setScreen, configured, sb } = ctx;
  setScreen(`
    <div class="screen center ${xmasScr()}">
      <div class="card training">
        ${xmasCardHtml()}
        <div class="card-head"><h2>${xmasTitleTree()}TRAINING</h2><span class="dim small">POCKET PRESENCE</span></div>
        <p class="dim tiny">YOU'RE THE QUARTERBACK. RUSHERS COME AFTER YOU AND GLOWING RINGS POP UP DOWNFIELD: THROW THE BALL INTO THEM.
          FARTHER RINGS ARE SMALLER AND WORTH MORE (1, 2 OR 3), +1 FOR A BULLSEYE AND +1 FOR A THROW UNDER PRESSURE.
          WHEN A RUSHER BREAKS FREE THE GAME SLOWS DOWN FOR A MOMENT: STEP UP INTO THE POCKET (MORE ACCURATE), DON'T DRIFT BACK (WILDER).</p>
        <div class="drill-list">
          ${DRILL_ORDER.map((m) => {
            const d = DRILLS[m];
            return `<div class="drill-card d-${m}" data-m="${m}">
              <div class="drill-top">
                <div><b>${esc(d.name)}</b><span class="dim tiny">${esc(d.desc)}</span></div>
                <button class="btn drill-play" data-m="${m}">PLAY</button>
              </div>
              <div class="drill-badges">${DRILL_GOALS[m].map((g, i) => {
                const got = ctx.badges && ctx.badges.has(`${m}_${i + 1}`);
                return `<span class="drill-goal t-${i} ${got ? 'got' : ''}" title="${MEDAL[i]} BADGE">${got ? '★' : '☆'} ${MEDAL[i]} · ${g} PTS</span>`;
              }).join('')}</div>
              <div class="drill-best dim tiny">YOUR BEST: <span class="best-val">${configured ? 'LOADING...' : '-'}</span></div>
              <button class="btn small ghost drill-lb-btn" data-m="${m}">LEADERBOARD ▾</button>
              <ol class="drill-lb hidden"></ol>
            </div>`;
          }).join('')}
        </div>
        ${configured ? '' : '<p class="dim tiny">OFFLINE MODE: YOUR BEST SCORES ARE SAVED ON THIS DEVICE ONLY. LEADERBOARDS AND BADGES NEED ONLINE MODE.</p>'}
        <div class="row"><button class="btn ghost back">BACK</button></div>
      </div>
    </div>`);
  app.querySelector('.back').onclick = () => ctx.onBack();
  app.querySelectorAll('.drill-play').forEach((b) => { b.onclick = () => runDrill(ctx, b.dataset.m); });
  const boards = {};
  const fill = (m) => {
    const card = app.querySelector(`.drill-card[data-m=${m}]`);
    if (!card) return;
    const best = card.querySelector('.best-val'), list = card.querySelector('.drill-lb');
    if (!configured) {
      const b = localBest()[m];
      best.textContent = b ? `${b.score} PTS IN ${secsText(b.secs)}` : 'NO RUNS YET';
      list.innerHTML = '<li class="dim">LEADERBOARDS NEED ONLINE MODE</li>';
      return;
    }
    const d = boards[m];
    if (!d) { list.innerHTML = '<li class="err">COULD NOT LOAD</li>'; best.textContent = '-'; return; }
    best.textContent = d.me ? `${d.me.score} PTS IN ${secsText(d.me.secs)} · #${d.me.pos}` : 'NO RUNS YET';
    const top = d.top || [];
    list.innerHTML = top.length ? top.map((r) => `<li class="${['gold', 'silver', 'bronze'][r.pos - 1] || ''} ${r.id === ctx.profile.id ? 'me' : ''}">
        <span class="pos">${r.pos}</span><span class="nm">${esc(r.name)}</span><span class="rk">${r.score} · ${secsText(r.secs)}</span></li>`).join('')
      + (d.me && d.me.pos > 10 ? `<li class="me"><span class="pos">${d.me.pos}</span><span class="nm">${esc(ctx.profile.display_name || 'YOU')}</span><span class="rk">${d.me.score} · ${secsText(d.me.secs)}</span></li>` : '')
      : '<li class="dim">NO SCORES YET. BE THE FIRST!</li>';
  };
  app.querySelectorAll('.drill-lb-btn').forEach((b) => {
    b.onclick = () => {
      const list = b.nextElementSibling, show = list.classList.contains('hidden');
      list.classList.toggle('hidden', !show);
      b.textContent = show ? 'LEADERBOARD ▴' : 'LEADERBOARD ▾';
    };
  });
  if (open) {
    const b = app.querySelector(`.drill-lb-btn[data-m=${open}]`);
    if (b) b.click();
  }
  if (!configured) { DRILL_ORDER.forEach(fill); return; }
  await Promise.all(DRILL_ORDER.map(async (m) => {
    try {
      const { data, error } = await sb.rpc('drill_board', { m });
      if (!error) boards[m] = data;
    } catch (_) { /* shown as could not load */ }
    fill(m);
  }));
}

// Play one minigame
function runDrill(ctx, mode) {
  const { app, setScreen, configured, sb } = ctx;
  setScreen('<div class="game-root"></div>', 'black');
  const root = app.querySelector('.game-root');
  const touch = isTouchDevice();
  const d = DRILLS[mode];
  root.innerHTML = `
    <div class="game-wrap ${touch ? 'touch' : ''}">
      <div class="rotate-msg"><div class="rotate-phone"></div>TURN YOUR PHONE SIDEWAYS TO PLAY</div>
      <div class="stage">
        <canvas></canvas>
        <div class="overlay hidden"></div>
      </div>
      <div class="game-bar">
        <span class="mode-tag">TRAINING · ${esc(d.name)}</span>
        <div class="row">
          <button class="btn small restart">RESTART</button>
          <button class="btn small quit">QUIT</button>
        </div>
      </div>
    </div>`;
  const row = root.querySelector('.game-bar .row');
  row.prepend(fullscreenButton());
  row.prepend(soundButton());
  const canvas = root.querySelector('canvas');
  const overlay = root.querySelector('.overlay');
  const [ca, cb] = resolveColors(ctx.team.color, ctx.team.color === 'red' ? 'blue' : 'red');
  const team = { ...ctx.team, color: ca, em: [] };
  const opp = { name: 'DEFENSE', color: cb, em: [] };
  const renderer = new Renderer(canvas);
  renderer.touch = touch;
  let game = new Drill({ mode, team, opp });
  let snap = game.snapshot();
  const input = new Input(canvas, renderer, () => snap, () => 'A');
  const touchUI = touch ? mountTouchControls(root.querySelector('.stage'), input, () => snap, () => 'A') : null;
  const sounds = gameSounds();
  let alive = true, ended = false, last = performance.now(), acc = 0, errors = 0;
  const STEP = 1 / 60;

  function restart() {
    game = new Drill({ mode, team, opp });
    snap = game.snapshot();
    ended = false;
    input.intents = [];
    overlay.classList.add('hidden');
    overlay.innerHTML = '';
  }
  root.querySelector('.restart').onclick = (e) => { e.currentTarget.blur(); restart(); };
  root.querySelector('.quit').onclick = () => leave();

  function frame(now) {
    if (!alive) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    try {
      if (!ended && !document.hidden) {
        acc += dt;
        let first = true;
        while (acc >= STEP) {
          game.step(STEP, { A: { keys: input.keys, intents: first ? input.drain() : [] }, B: { keys: {}, intents: [] } });
          first = false;
          acc -= STEP;
        }
      } else acc = 0;
      snap = game.snapshot();
      renderer.render(snap, { me: 'A', localAim: input.localAim }, dt);
      sounds.update(snap, 'A');
      if (touchUI) touchUI.update();
      if (snap.over && !ended) { ended = true; setTimeout(() => { if (alive) finish(game.result()); }, 1200); }
    } catch (e) { if (errors++ < 5) console.error(e); }
  }
  requestAnimationFrame(frame);

  async function finish(r) {
    const rows = [`SCORE: ${r.score}`, `${r.hits} RINGS HIT · ${r.sacks} SACKS · ${r.misses} MISSES`, `LAST POINT AT ${secsText(r.secs)}`];
    overlay.innerHTML = `<div class="panel drill-result"><h2>${esc(r.why || 'DONE')}</h2>${rows.map((l) => `<p>${esc(l)}</p>`).join('')}
      <p class="hi save-line">${configured ? 'SAVING...' : ''}</p>
      <div class="row"><button class="btn again">PLAY AGAIN</button><button class="btn ghost to-lb">LEADERBOARD</button><button class="btn ghost to-menu">TRAINING</button></div></div>`;
    overlay.classList.remove('hidden');
    overlay.querySelector('.again').onclick = restart;
    overlay.querySelector('.to-menu').onclick = () => leave();
    overlay.querySelector('.to-lb').onclick = () => leave(mode);
    const line = overlay.querySelector('.save-line');
    if (!configured) {
      line.textContent = saveLocalBest(mode, r) ? 'NEW BEST (SAVED ON THIS DEVICE)' : `YOUR BEST: ${localBest()[mode].score} PTS`;
      return;
    }
    try {
      const { data, error } = await sb.rpc('submit_drill', { m: mode, sc: r.score, secs: r.secs, total: r.total });
      if (!line.isConnected) return;
      if (error) { line.textContent = `NOT SAVED: ${(error.message || 'ERROR').toUpperCase()}`; return; }
      line.textContent = data.best ? `NEW BEST! #${data.rank} ON THE LEADERBOARD` : `YOUR BEST: ${data.score} PTS IN ${secsText(data.secs)} · #${data.rank}`;
      if (data.badges && data.badges.length) {
        for (const b of data.badges) if (ctx.badges) ctx.badges.add(b.badge);
        ctx.onBadges && ctx.onBadges(data.badges);
      }
    } catch (_) { if (line.isConnected) line.textContent = 'NOT SAVED: NO CONNECTION'; }
  }

  function cleanup() {
    if (!alive) return;
    alive = false;
    sounds.stop();
    if (touchUI) touchUI.destroy();
    input.destroy();
  }
  function leave(openBoard = null) {
    cleanup();
    ctx.setCurrent && ctx.setCurrent(null);
    trainingScreen(ctx, openBoard);
  }
  ctx.setCurrent && ctx.setCurrent(cleanup);
  window.__drill = { game: () => game, snap: () => snap };
}
