// FIREWORKS FESTIVAL: the New Year event (until Jan 31 at midnight, game clock). It replaced Block Mine.
// A show lasts 60 seconds on a rooftop at night: move left and right to catch falling sparks. 8 sparks fill
// the fuse and launch a firework worth STARS (more for a streak of fireworks without catching a dud).
// Gold sparks fill the fuse 3 times as fast; catching a dud bomb burns off part of the fuse and ends the streak.
// Stars buy event skins, capes and a ball in the STAR SHOP. The server (fw_* in schema.sql) checks the show
// lasted a full minute and caps stars at 80 a show and 300 a day.
import { HERO, JERSEY_COLORS, CAPES, NY_BALLS, NY_END, FW_SHOP } from './constants.js';
import { Renderer } from './game/render.js';
import { drawNyBall } from './newyear-art.js';
import { drawCapeBack } from './xmas-art.js';
import { sound } from './sound.js';
import './fireworks.css';

const SHOW_SECS = 60, FUSE = 8, SHOW_CAP = 80, DAY_CAP = 300;
const VW = 320, VH = 180, ROOF = 150;       // the scene is drawn at 320x180 and scaled up
const COLS = ['#ff4f9a', '#4fc3ff', '#ffd23f', '#7be36a', '#b388ff', '#ff8a3d', '#ffffff'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const itemName = (id) => (HERO[id] ? HERO[id].name : id.startsWith('ball_') ? NY_BALLS[id.slice(5)].name : CAPES[id.slice(5)].name);
const itemKind = (id) => (HERO[id] ? 'SKIN' : id.startsWith('ball_') ? 'BALL' : 'CAPE');
const gameDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
// Stars for one firework: 3, plus 1 for each firework in a row before it (up to +4)
export const fireworkStars = (streak) => 3 + Math.min(4, streak);

// ------------------------------------------------------------------ server (or this browser in offline mode)
function makeApi(sb, configured, profile) {
  const rpc = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(/fw_|does not exist|schema cache/i.test(error.message) && !/JOIN|STARS|FESTIVAL|SHOW|OWN|SHOP/.test(error.message)
      ? 'RE-RUN supabase/schema.sql TO OPEN THE FIREWORKS FESTIVAL' : error.message.toUpperCase());
    return data;
  };
  if (configured) {
    return {
      state: () => rpc('fw_state'),
      join: () => rpc('fw_join'),
      start: () => rpc('fw_start'),
      finish: (earned) => rpc('fw_finish', { earned }),
      buy: (item) => rpc('fw_buy', { item }),
      board: () => rpc('fw_board'),
      owned: async () => { const { data } = await sb.from('owned_items').select('item').eq('user_id', profile.id); return new Set((data || []).map((r) => r.item)); },
    };
  }
  const KEY = 'fw-local';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (_) { return null; } };
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  const today = (s) => (s.day === gameDay() ? s.today : 0);
  const view = (s) => (s ? { stars: s.stars, stars_total: s.total, best: s.best, shows: s.shows, stars_today: today(s), cap: DAY_CAP, open: Date.now() < NY_END } : null);
  return {
    state: async () => view(load()),
    join: async () => { const s = load() || { stars: 0, total: 0, best: 0, shows: 0, today: 0, day: gameDay(), owned: ['ball_sparkler'] }; save(s); return view(s); },
    start: async () => view(load()),
    finish: async (earned) => {
      const s = load(); const n = today(s);
      const got = Math.max(0, Math.min(earned | 0, SHOW_CAP, DAY_CAP - n));
      Object.assign(s, { stars: s.stars + got, total: s.total + got, today: n + got, day: gameDay(), best: Math.max(s.best, Math.min(earned | 0, SHOW_CAP)), shows: s.shows + 1 });
      save(s); return { ...view(s), got };
    },
    buy: async (item) => {
      const s = load(); const it = FW_SHOP.find((x) => x.id === item);
      if (!it) throw new Error('NOT IN THE STAR SHOP');
      if (s.owned.includes(item)) throw new Error('YOU ALREADY OWN THAT');
      if (s.stars < it.price) throw new Error(`NOT ENOUGH STARS: YOU NEED ${it.price - s.stars} MORE`);
      s.stars -= it.price; s.owned.push(item); save(s); return view(s);
    },
    board: async () => { const s = load(); return s && s.best > 0 ? [{ name: profile.display_name || 'YOU', best: s.best, stars_total: s.total }] : []; },
    owned: async () => new Set((load() || { owned: [] }).owned),
  };
}

// ------------------------------------------------------------------ the screen
export function mountFireworks(root, { sb, configured, profile, onExit, onProfile }) {
  const api = makeApi(sb, configured, profile);
  root.innerHTML = `
    <div class="fw-wrap">
      <canvas class="fw-cv" width="${VW}" height="${VH}"></canvas>
      <div class="fw-hud">
        <div class="fw-stats"><b class="fw-stars">★ <span>0</span> STARS</b><span class="fw-today"></span></div>
        <div class="fw-title">FIREWORKS FESTIVAL<span class="fw-ends"></span></div>
        <div class="fw-btns"><button class="btn small fw-exit">EXIT</button></div>
      </div>
      <div class="fw-show hidden">
        <span class="fw-time">60</span>
        <div class="fw-fuse" role="progressbar" aria-label="Fuse" aria-valuemin="0" aria-valuemax="${FUSE}"><i></i></div>
        <span class="fw-earn">★ 0</span>
      </div>
      <div class="fw-touch hidden">
        <button data-k="left" aria-label="Move left">◀</button><button data-k="right" aria-label="Move right">▶</button>
      </div>
      <div class="fw-msg"></div>
      <div class="fw-overlay hidden"></div>
    </div>`;
  const wrap = root.querySelector('.fw-wrap');
  const cv = root.querySelector('.fw-cv'), ctx = cv.getContext('2d');
  const painter = Object.assign(Object.create(Renderer.prototype), { x: ctx, toScreen: (x, y) => ({ sx: x, sy: y }) });
  const overlay = root.querySelector('.fw-overlay'), msgEl = root.querySelector('.fw-msg');
  const showBar = root.querySelector('.fw-show'), touch = root.querySelector('.fw-touch');
  let alive = true, st = null, owned = new Set(), raf = 0, last = performance.now(), t = 0;

  // ---- scene: sky, stars, skyline (made once), plus things that move
  const rnd = (a, b) => a + Math.random() * (b - a);
  const skyStars = Array.from({ length: 70 }, () => ({ x: rnd(0, VW), y: rnd(0, ROOF - 50), p: rnd(0, 6) }));
  const skyline = [];
  for (let x = 0; x < VW;) { const w = Math.round(rnd(14, 30)), h = Math.round(rnd(25, 70)); skyline.push({ x, w, h, lit: Array.from({ length: 40 }, () => Math.random() < 0.35) }); x += w + Math.round(rnd(0, 3)); }
  const bursts = [];     // firework particles { x, y, vx, vy, c, life }
  const rockets = [];    // { x, y, vy, c, big, at }
  const drops = [];      // falling things { x, y, vy, kind: 'spark'|'gold'|'dud' }
  const floats = [];     // "+5 ★" text { x, y, text, c, life }
  const bgShow = { next: 1 };   // fireworks in the background when no show is running

  const me = { x: VW / 2, f: 1, vx: 0 };
  const keys = {};
  let show = null;       // { start, left, fuse, earned, streak, launched, spawn }
  let pointerX = null;

  const say = (text, ms = 2200) => { msgEl.textContent = text; msgEl.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => msgEl.classList.remove('on'), ms); };
  const daysLeft = () => Math.max(0, Math.ceil((NY_END - Date.now()) / 86400000));
  const hud = () => {
    root.querySelector('.fw-stars span').textContent = st ? st.stars : 0;
    root.querySelector('.fw-today').textContent = st ? `TODAY ${st.stars_today}/${st.cap || DAY_CAP}` : '';
    root.querySelector('.fw-ends').textContent = `ENDS IN ${daysLeft()} DAY${daysLeft() === 1 ? '' : 'S'} · JAN 31`;
  };

  const burst = (x, y, big, c) => {
    const n = big ? 46 : 26;
    const c2 = COLS[Math.floor(Math.random() * COLS.length)];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, sp = (big ? 55 : 38) * rnd(0.6, 1);
      bursts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: i % 3 ? c : c2, life: rnd(0.9, 1.5) });
    }
  };
  const launch = (x, big, c = COLS[Math.floor(Math.random() * 6)]) => rockets.push({ x, y: ROOF - 10, vy: -rnd(120, 150), c, big, top: rnd(25, 60) });

  // ---- input
  const kd = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keys.left = true; e.preventDefault(); }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keys.right = true; e.preventDefault(); }
    if (e.key === 'Escape' && !show) leave();
  };
  const ku = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  };
  const blur = () => { keys.left = keys.right = false; pointerX = null; };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  window.addEventListener('blur', blur);
  const toScene = (e) => { const r = cv.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * VW; };
  cv.addEventListener('pointerdown', (e) => { if (show) pointerX = toScene(e); });
  cv.addEventListener('pointermove', (e) => { if (show && (e.buttons || e.pointerType === 'mouse')) pointerX = toScene(e); });
  cv.addEventListener('pointerleave', () => { pointerX = null; });
  touch.querySelectorAll('button').forEach((b) => {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); keys[k] = true; pointerX = null; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { keys[k] = false; });
  });
  root.querySelector('.fw-exit').onclick = () => { if (show && !confirm('Leave the show? You won\'t get its stars.')) return; leave(); };
  const leave = () => { if (onProfile) onProfile(); onExit(); };

  // ---- the show
  async function startShow() {
    closeOverlay();
    try { st = await api.start(); } catch (e) { hub(e.message); return; }
    if (!alive) return;
    drops.length = 0;
    show = { start: performance.now(), left: SHOW_SECS, fuse: 0, earned: 0, streak: 0, launched: 0, spawn: 0.4, countdown: 3 };
    showBar.classList.remove('hidden'); touch.classList.remove('hidden');
    say('CATCH THE SPARKS! DODGE THE DUDS', 2600);
  }
  async function endShow() {
    const earned = Math.min(SHOW_CAP, show.earned), launched = show.launched;
    show = null; drops.length = 0;
    showBar.classList.add('hidden'); touch.classList.add('hidden');
    keys.left = keys.right = false; pointerX = null;
    for (let i = 0; i < 5; i++) setTimeout(() => alive && launch(rnd(40, VW - 40), true), i * 260);   // finale
    let res = null, err = null;
    try { res = await api.finish(earned); } catch (e) { err = e.message; }
    if (!alive) return;
    if (res) { st = res; hud(); }
    if (res && res.got > 0) sound.reward();
    openOverlay(`
      <h2 class="fw-h">SHOW OVER!</h2>
      <p class="fw-big">★ ${res ? res.got : 0} STARS</p>
      <p class="fw-p">${launched} FIREWORK${launched === 1 ? '' : 'S'} LAUNCHED${earned >= SHOW_CAP ? ' · MAX STARS FOR ONE SHOW!' : ''}</p>
      ${res && res.got < earned ? `<p class="fw-p dim">YOU HIT TODAY'S LIMIT OF ${DAY_CAP} STARS. MORE TOMORROW!</p>` : ''}
      ${err ? `<p class="err">${esc(err)}</p>` : ''}
      <div class="fw-row"><button class="btn fw-again">PLAY AGAIN</button><button class="btn alt fw-hub">BACK</button></div>`);
    overlay.querySelector('.fw-again').onclick = startShow;
    overlay.querySelector('.fw-hub').onclick = () => hub();
  }
  function catchDrop(d) {
    if (d.kind === 'dud') {
      show.fuse = Math.max(0, show.fuse - 3); show.streak = 0;
      floats.push({ x: d.x, y: ROOF - 40, text: 'FIZZLE!', c: '#9aa0a6', life: 1 });
      for (let i = 0; i < 10; i++) bursts.push({ x: d.x, y: d.y, vx: rnd(-30, 30), vy: rnd(-40, -5), c: '#6b6f75', life: rnd(0.4, 0.8) });
      sound.blip(140);
      return;
    }
    show.fuse += d.kind === 'gold' ? 3 : 1;
    sound.blip(d.kind === 'gold' ? 1200 : 700 + show.fuse * 40);
    if (show.fuse >= FUSE) {
      show.fuse = 0;
      const stars = fireworkStars(show.streak);
      show.streak += 1; show.launched += 1;
      show.earned = Math.min(SHOW_CAP, show.earned + stars);
      launch(me.x, show.streak >= 3);
      floats.push({ x: me.x, y: ROOF - 44, text: `+${stars} ★`, c: '#ffd23f', life: 1.3 });
      if (show.streak >= 3) floats.push({ x: me.x, y: ROOF - 56, text: `${show.streak} IN A ROW!`, c: '#ff4f9a', life: 1.3 });
    }
  }
  function stepShow(dt) {
    if (show.countdown > 0) { show.countdown -= dt; return; }
    show.left = Math.max(0, SHOW_SECS - (performance.now() - show.start) / 1000 + 3);
    const prog = 1 - show.left / SHOW_SECS;          // gets busier as the show goes on
    show.spawn -= dt;
    if (show.spawn <= 0) {
      show.spawn = Math.max(0.22, 0.62 - prog * 0.38) * rnd(0.7, 1.3);
      const r = Math.random(), dudOdds = 0.14 + prog * 0.16;
      drops.push({ x: rnd(12, VW - 12), y: -6, vy: rnd(38, 52) + prog * 40, kind: r < dudOdds ? 'dud' : r < dudOdds + 0.06 ? 'gold' : 'spark', wob: rnd(0, 6) });
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.y += d.vy * dt; d.x += Math.sin(t * 3 + d.wob) * 6 * dt;
      if (d.y > ROOF - 30 && d.y < ROOF + 2 && Math.abs(d.x - me.x) < 12) { catchDrop(d); drops.splice(i, 1); continue; }
      if (d.y > ROOF + 4) drops.splice(i, 1);
    }
    if (show.left <= 0) endShow();
  }

  // ---- drawing
  function draw() {
    // sky
    const g = ctx.createLinearGradient(0, 0, 0, ROOF);
    g.addColorStop(0, '#05061a'); g.addColorStop(0.7, '#141640'); g.addColorStop(1, '#2a1f4f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    for (const s of skyStars) { ctx.fillStyle = Math.sin(t * 2 + s.p) > 0.6 ? '#ffffff' : '#6d72a8'; ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1); }
    // moon
    ctx.fillStyle = 'rgba(255,243,196,0.12)'; ctx.beginPath(); ctx.arc(270, 26, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(270, 26, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e6d9a8'; ctx.fillRect(266, 22, 3, 3); ctx.fillRect(272, 28, 2, 2); ctx.fillRect(273, 21, 2, 2);
    // fireworks behind the city
    for (const r of rockets) { ctx.fillStyle = r.c; ctx.fillRect(Math.round(r.x), Math.round(r.y), 1, 3); ctx.fillStyle = 'rgba(255,220,150,0.6)'; ctx.fillRect(Math.round(r.x), Math.round(r.y) + 3, 1, 3); }
    for (const p of bursts) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life)); ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.life > 0.9 ? 2 : 1, p.life > 0.9 ? 2 : 1); }
    ctx.globalAlpha = 1;
    // skyline
    for (const b of skyline) {
      const top = ROOF - 12 - b.h;
      ctx.fillStyle = '#0b0c22'; ctx.fillRect(b.x, top, b.w, b.h + 12);
      let k = 0;
      for (let y = top + 4; y < ROOF - 14; y += 6) for (let x = b.x + 3; x < b.x + b.w - 3; x += 5) { if (b.lit[k++ % b.lit.length]) { ctx.fillStyle = '#ffcf6b'; ctx.fillRect(x, y, 2, 3); } }
    }
    // rooftop with a string of party lights
    ctx.fillStyle = '#2a2833'; ctx.fillRect(0, ROOF, VW, VH - ROOF);
    ctx.fillStyle = '#3c3a47'; ctx.fillRect(0, ROOF, VW, 3);
    ctx.fillStyle = '#1b1a22'; for (let x = 0; x < VW; x += 16) ctx.fillRect(x, ROOF + 3, 1, VH - ROOF);
    for (let x = 6; x < VW; x += 12) { const sag = Math.sin((x / VW) * Math.PI * 6) * 2; ctx.fillStyle = COLS[(x / 12 + Math.floor(t * 2)) % 6 | 0]; ctx.fillRect(x, ROOF + 10 + Math.round(Math.abs(sag)), 2, 2); }
    // falling sparks and duds
    for (const d of drops) {
      const x = Math.round(d.x), y = Math.round(d.y);
      if (d.kind === 'dud') {
        ctx.fillStyle = '#2b2d31'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff4040'; if (Math.sin(t * 10 + d.wob) > 0) ctx.fillRect(x + 1, y, 2, 1);   // a red X so duds stand out
        ctx.fillStyle = '#55585e'; ctx.fillRect(x - 2, y - 2, 1, 1);
        ctx.fillStyle = '#8b6b3a'; ctx.fillRect(x, y - 6, 1, 2);
        ctx.fillStyle = 'rgba(160,160,160,0.5)'; ctx.fillRect(x + (Math.sin(t * 8) > 0 ? 1 : -1), y - 9, 2, 2);
      } else {
        const c = d.kind === 'gold' ? '#ffd23f' : COLS[(Math.floor(d.wob * 10)) % 6];
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - 1, y - 9, 3, 7);
        ctx.globalAlpha = 0.35; ctx.fillStyle = c; ctx.fillRect(x - 3, y - 3, 7, 7); ctx.globalAlpha = 1;
        ctx.fillStyle = c; ctx.fillRect(x - 2, y - 2, 5, 5);
        ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y - 1, 3, 3);
        if (d.kind === 'gold' && Math.sin(t * 12 + d.wob) > 0) { ctx.fillRect(x - 3, y, 1, 1); ctx.fillRect(x + 3, y, 1, 1); ctx.fillRect(x, y - 3, 1, 1); ctx.fillRect(x, y + 3, 1, 1); }
      }
    }
    // the player (their own skin) holding a launch tube
    const color = JERSEY_COLORS[profile.jersey_color] || JERSEY_COLORS.blue;
    painter.time = t;
    painter.drawPlayer(Math.round(me.x), ROOF + 1, color, me.f, Math.abs(me.vx) > 5, t, 0, 0, 0, 0, 1, null);
    const tx = Math.round(me.x) + me.f * 7;
    ctx.fillStyle = '#c62828'; ctx.fillRect(tx - 2, ROOF - 30, 5, 14);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(tx - 2, ROOF - 27, 5, 2); ctx.fillRect(tx - 2, ROOF - 21, 5, 2);
    if (show && show.fuse > 0) { ctx.fillStyle = Math.sin(t * 30) > 0 ? '#fff3a0' : '#ff8a3d'; ctx.fillRect(tx, ROOF - 32 - Math.round(show.fuse / 3), 1, 2); }
    // floating text
    ctx.textAlign = 'center'; ctx.font = 'bold 8px monospace';
    for (const f of floats) { ctx.globalAlpha = Math.min(1, f.life); ctx.fillStyle = '#000'; ctx.fillText(f.text, f.x + 1, f.y + 1); ctx.fillStyle = f.c; ctx.fillText(f.text, f.x, f.y); }
    ctx.globalAlpha = 1;
    if (show && show.countdown > 0) {
      ctx.font = 'bold 28px monospace'; ctx.fillStyle = '#000'; ctx.fillText(String(Math.ceil(show.countdown)), VW / 2 + 2, 82);
      ctx.fillStyle = '#ffd23f'; ctx.fillText(String(Math.ceil(show.countdown)), VW / 2, 80);
    }
  }

  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    // move
    let want = 0;
    if (show && show.countdown <= 0) {
      if (keys.left) want -= 1;
      if (keys.right) want += 1;
      if (!want && pointerX != null && Math.abs(pointerX - me.x) > 2) want = Math.sign(pointerX - me.x) * Math.min(1, Math.abs(pointerX - me.x) / 12);
    }
    me.vx = want * 170;
    me.x = Math.max(10, Math.min(VW - 10, me.x + me.vx * dt));
    if (want) me.f = want > 0 ? 1 : -1;
    if (show) stepShow(dt);
    else { bgShow.next -= dt; if (bgShow.next <= 0) { bgShow.next = rnd(0.7, 1.6); launch(rnd(30, VW - 30), Math.random() < 0.3); } }
    // fireworks physics
    for (let i = rockets.length - 1; i >= 0; i--) { const r = rockets[i]; r.y += r.vy * dt; if (r.y <= r.top) { burst(r.x, r.y, r.big, r.c); rockets.splice(i, 1); } }
    for (let i = bursts.length - 1; i >= 0; i--) { const p = bursts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; p.vx *= 0.98; p.life -= dt; if (p.life <= 0) bursts.splice(i, 1); }
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.y -= 14 * dt; f.life -= dt; if (f.life <= 0) floats.splice(i, 1); }
    if (show) {
      root.querySelector('.fw-time').textContent = Math.ceil(Math.min(SHOW_SECS, show.left));
      root.querySelector('.fw-fuse i').style.width = `${(show.fuse / FUSE) * 100}%`;
      root.querySelector('.fw-earn').textContent = `★ ${show.earned}`;
    }
    draw();
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  // ---- menus (overlay)
  function openOverlay(html) { overlay.innerHTML = `<div class="fw-card">${html}</div>`; overlay.classList.remove('hidden'); }
  function closeOverlay() { overlay.classList.add('hidden'); overlay.innerHTML = ''; stopPreviews(); }
  let previewTimer = 0;
  const stopPreviews = () => clearInterval(previewTimer);

  function joinCard() {
    openOverlay(`
      <h2 class="fw-h">🎆 FIREWORKS FESTIVAL</h2>
      <p class="fw-p">CATCH SPARKS ON THE ROOFTOP TO LIGHT THE FUSE. EVERY FULL FUSE LAUNCHES A FIREWORK WORTH STARS. SPEND STARS ON EVENT SKINS, CAPES AND A BALL.</p>
      <p class="fw-p gold">JOIN FOR FREE AND GET THE SPARKLER BALL!</p>
      <div class="fw-row"><button class="btn fw-join">JOIN THE FESTIVAL</button><button class="btn alt fw-back">BACK</button></div>
      <p class="err"></p>`);
    overlay.querySelector('.fw-back').onclick = leave;
    overlay.querySelector('.fw-join').onclick = async (e) => {
      e.target.disabled = true;
      try { st = await api.join(); owned = await api.owned(); if (onProfile) onProfile(); hud(); sound.reward(); hub('YOU GOT THE SPARKLER BALL! EQUIP IT IN YOUR INVENTORY.'); }
      catch (er) { e.target.disabled = false; overlay.querySelector('.err').textContent = er.message; }
    };
  }

  function hub(note = '') {
    const full = st && st.stars_today >= (st.cap || DAY_CAP);
    openOverlay(`
      <h2 class="fw-h">🎆 FIREWORKS FESTIVAL</h2>
      <div class="fw-statrow">
        <div><b>★ ${st.stars}</b><span>STARS</span></div>
        <div><b>${st.stars_today}/${st.cap || DAY_CAP}</b><span>TODAY</span></div>
        <div><b>${st.best}</b><span>BEST SHOW</span></div>
      </div>
      ${note ? `<p class="fw-p gold">${esc(note)}</p>` : ''}
      ${full ? `<p class="fw-p dim">YOU GOT ALL ${DAY_CAP} STARS FOR TODAY. YOU CAN STILL PLAY FOR FUN!</p>` : ''}
      <div class="fw-col">
        <button class="btn fw-play">▶ START A SHOW<small>60 SECONDS · UP TO ${SHOW_CAP} STARS</small></button>
        <div class="fw-row"><button class="btn alt fw-shop">★ STAR SHOP</button><button class="btn alt fw-board">LEADERBOARD</button><button class="btn alt fw-how">HOW TO PLAY</button></div>
        <button class="btn small ghost fw-back">BACK TO THE MENU</button>
      </div>`);
    overlay.querySelector('.fw-play').onclick = startShow;
    overlay.querySelector('.fw-shop').onclick = () => shop();
    overlay.querySelector('.fw-board').onclick = board;
    overlay.querySelector('.fw-how').onclick = howTo;
    overlay.querySelector('.fw-back').onclick = leave;
  }

  function howTo() {
    openOverlay(`
      <h2 class="fw-h">HOW TO PLAY</h2>
      <ul class="fw-list">
        <li>MOVE WITH ◀ ▶, A / D, OR DRAG ON THE SCREEN.</li>
        <li>CATCH <b class="c1">SPARKS</b> WITH YOUR LAUNCH TUBE. ${FUSE} SPARKS FILL THE FUSE AND LAUNCH A FIREWORK.</li>
        <li><b class="c2">GOLD SPARKS</b> COUNT AS 3.</li>
        <li>DODGE <b class="c3">DUD BOMBS</b>: THEY BURN OFF PART OF THE FUSE AND END YOUR STREAK.</li>
        <li>A FIREWORK IS WORTH 3 STARS, +1 FOR EACH ONE IN A ROW (UP TO 7).</li>
        <li>UP TO ${SHOW_CAP} STARS A SHOW AND ${DAY_CAP} A DAY. THE FESTIVAL ENDS JAN 31.</li>
      </ul>
      <button class="btn fw-ok">GOT IT</button>`);
    overlay.querySelector('.fw-ok').onclick = () => hub();
  }

  async function board() {
    openOverlay('<h2 class="fw-h">BEST SHOWS</h2><p class="fw-p">LOADING…</p>');
    let rows = [];
    try { rows = await api.board(); } catch (e) { rows = null; }
    if (!alive) return;
    openOverlay(`
      <h2 class="fw-h">BEST SHOWS</h2>
      ${rows === null ? '<p class="err">COULDN\'T LOAD THE LEADERBOARD</p>' : rows.length ? `<ol class="fw-board-list">${rows.map((r, i) => `<li><span>${i + 1}. ${esc(r.name)}</span><b>★ ${r.best}</b></li>`).join('')}</ol>` : '<p class="fw-p">NO SHOWS YET. BE THE FIRST!</p>'}
      <button class="btn fw-ok">BACK</button>`);
    overlay.querySelector('.fw-ok').onclick = () => hub();
  }

  function shop(note = '') {
    openOverlay(`
      <h2 class="fw-h">★ STAR SHOP <span class="fw-have">★ ${st.stars}</span></h2>
      ${note ? `<p class="fw-p gold">${esc(note)}</p>` : ''}
      <div class="fw-shop">${FW_SHOP.map((it) => `
        <div class="fw-item ${owned.has(it.id) ? 'got' : ''}">
          <canvas class="fw-pv" data-id="${it.id}" width="96" height="96" aria-label="${itemName(it.id)}"></canvas>
          <b>${itemName(it.id)}</b><small>${itemKind(it.id)}</small>
          ${owned.has(it.id) ? '<span class="fw-own">✓ OWNED</span>' : `<button class="btn small fw-buy" data-id="${it.id}" ${st.stars < it.price ? 'disabled' : ''}>★ ${it.price}</button>`}
        </div>`).join('')}
      </div>
      <p class="err"></p>
      <button class="btn alt fw-ok">BACK</button>`);
    const pvs = [...overlay.querySelectorAll('.fw-pv')];
    const paint = () => pvs.forEach((c) => drawItem(c, c.dataset.id, performance.now() / 1000));
    paint(); previewTimer = setInterval(() => { if (pvs[0] && pvs[0].isConnected) paint(); else stopPreviews(); }, 80);
    overlay.querySelector('.fw-ok').onclick = () => hub();
    overlay.querySelectorAll('.fw-buy').forEach((b) => b.onclick = async () => {
      if (!confirm(`Buy ${itemName(b.dataset.id)} for ${FW_SHOP.find((x) => x.id === b.dataset.id).price} stars?`)) return;
      b.disabled = true;
      try { st = await api.buy(b.dataset.id); owned.add(b.dataset.id); if (onProfile) onProfile(); hud(); sound.reward(); stopPreviews(); shop(`${itemName(b.dataset.id)} IS IN YOUR INVENTORY!`); }
      catch (e) { b.disabled = false; overlay.querySelector('.err').textContent = e.message; }
    });
  }

  function drawItem(c, id, time) {
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    if (HERO[id]) {
      const p = Object.assign(Object.create(Renderer.prototype), { x: g, time, toScreen: (x, y) => ({ sx: x, sy: y }) });
      const s = c.height / 50; g.setTransform(s, 0, 0, s, (c.width - 40 * s) / 2, 7 * s);
      p.drawPlayer(20, 40, JERSEY_COLORS[id], Math.sin(time * 0.8) > 0 ? 1 : -1, true, time, 0, 0, 0, 0, 1, null);
    } else if (id.startsWith('ball_')) {
      g.setTransform(4, 0, 0, 4, c.width / 2, c.height / 2); drawNyBall(g, id.slice(5), time * 4, time, true);
    } else {
      const s = c.width / 24; g.setTransform(s, 0, 0, s, 0, 0); drawCapeBack(g, 12, 2, 12, 20, time, 0, id.slice(5));
    }
  }

  // ---- start
  (async () => {
    hud();
    if (Date.now() >= NY_END) {
      openOverlay('<h2 class="fw-h">THE FIREWORKS FESTIVAL IS OVER</h2><p class="fw-p">THANKS FOR PLAYING! EVERYTHING YOU GOT STAYS IN YOUR INVENTORY.</p><button class="btn fw-ok">BACK TO THE MENU</button>');
      overlay.querySelector('.fw-ok').onclick = leave;
      return;
    }
    try { st = await api.state(); owned = await api.owned(); }
    catch (e) {
      openOverlay(`<h2 class="fw-h">COULDN'T OPEN THE FESTIVAL</h2><p class="err">${esc(e.message)}</p><button class="btn fw-ok">BACK</button>`);
      overlay.querySelector('.fw-ok').onclick = leave;
      return;
    }
    if (!alive) return;
    hud();
    if (!st) joinCard(); else hub();
  })();

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    stopPreviews();
    clearTimeout(say.t);
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    window.removeEventListener('blur', blur);
    wrap.remove();
  };
}
