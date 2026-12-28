// FIREWORKS FESTIVAL: the New Year event (until Jan 31 at midnight, game clock). It replaced Block Mine.
// A show lasts 60 seconds. Run, JUMP and DASH to catch falling sparks: a full fuse launches a firework worth
// STARS (more for a streak of fireworks without getting hit). Gold sparks count 3. Dud bombs and rolling
// firecrackers burn off part of the fuse and end the streak (jump the firecrackers, dash through anything).
// Floating lanterns are worth bonus stars if you jump into them. The last 10 seconds are the GRAND FINALE:
// sparks rain down with no duds, and catching enough launches a giant firework.
// There are 3 SHOWS (stages): the city rooftop, the harbor pier (wind, x1.25 stars) and the snowy peak (faster
// sparks and icy ground, x1.5 stars). Stars buy UPGRADES (shoes, tube, fuse, shield) and STAR SHOP items.
// The server (fw_* in schema.sql) checks the show lasted a full minute and caps stars at 100 a show and 400 a day.
import { HERO, JERSEY_COLORS, CAPES, NY_BALLS, EMOTES, NY_END, FW_SHOP, FW_UPGRADES } from './constants.js';
import { Renderer } from './game/render.js';
import { drawNyBall } from './newyear-art.js';
import { drawCapeBack } from './xmas-art.js';
import { VW, VH, GROUND, COLS, SHAPES, getStage, drawStageThumb, makeBurst, stepParticles, drawParticles } from './fireworks-art.js';
import { sound } from './sound.js';
import './fireworks.css';

const SHOW_SECS = 60, FINALE_SECS = 10, FINALE_NEED = 12, FINALE_STARS = 12, SHOW_CAP = 100, DAY_CAP = 400;
// The three shows. `need` = shows you must have finished to unlock it (fw_start() checks the same numbers)
export const FW_STAGES = [
  { id: 'city', name: 'CITY ROOFTOP', mult: 1, need: 0, note: 'THE CLASSIC SHOW' },
  { id: 'harbor', name: 'HARBOR PIER', mult: 1.25, need: 3, note: 'WIND GUSTS PUSH THE SPARKS' },
  { id: 'peak', name: 'SNOWY PEAK', mult: 1.5, need: 8, note: 'FASTER SPARKS · ICY GROUND' },
];
const UP_KEYS = Object.keys(FW_UPGRADES);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const itemName = (id) => (HERO[id] ? HERO[id].name : id.startsWith('ball_') ? NY_BALLS[id.slice(5)].name : id.startsWith('em_') ? EMOTES[id.slice(3)].name : CAPES[id.slice(5)].name);
const itemKind = (id) => (HERO[id] ? 'SKIN' : id.startsWith('ball_') ? 'BALL' : id.startsWith('em_') ? 'EMOTE' : 'CAPE');
const gameDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
// Stars for one firework: 3, plus 1 for each firework in a row before it (up to +4), times the show's bonus
export const fireworkStars = (streak, mult = 1) => Math.round((3 + Math.min(4, streak)) * mult);

// ------------------------------------------------------------------ server (or this browser in offline mode)
function makeApi(sb, configured, profile) {
  const rpc = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(/fw_|does not exist|schema cache/i.test(error.message) && !/JOIN|STARS|FESTIVAL|SHOW|OWN|SHOP|MAX|UPGRADE/.test(error.message)
      ? 'RE-RUN supabase/schema.sql TO GET THE NEW FIREWORKS FESTIVAL' : error.message.toUpperCase());
    return data;
  };
  if (configured) {
    return {
      state: () => rpc('fw_state'),
      join: () => rpc('fw_join'),
      start: (stage) => rpc('fw_start', { stage }),
      finish: (earned) => rpc('fw_finish', { earned }),
      buy: (item) => rpc('fw_buy', { item }),
      upgrade: (kind) => rpc('fw_upgrade', { kind }),
      board: () => rpc('fw_board'),
      owned: async () => { const { data } = await sb.from('owned_items').select('item').eq('user_id', profile.id); return new Set((data || []).map((r) => r.item)); },
    };
  }
  const KEY = 'fw-local';
  const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)) || null; if (s && !s.ups) s.ups = {}; return s; } catch (_) { return null; } };
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  const today = (s) => (s.day === gameDay() ? s.today : 0);
  const view = (s) => (s ? { stars: s.stars, stars_total: s.total, best: s.best, shows: s.shows, stars_today: today(s), cap: DAY_CAP, show_cap: SHOW_CAP, open: Date.now() < NY_END,
    ups: Object.fromEntries(UP_KEYS.map((k) => [k, s.ups[k] || 0])) } : null);
  return {
    state: async () => view(load()),
    join: async () => { const s = load() || { stars: 0, total: 0, best: 0, shows: 0, today: 0, day: gameDay(), owned: ['ball_sparkler'], ups: {} }; save(s); return view(s); },
    start: async (stage) => { const s = load(); if (s.shows < FW_STAGES[stage].need) throw new Error('THAT SHOW IS STILL LOCKED'); return view(s); },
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
    upgrade: async (kind) => {
      const s = load(); const u = FW_UPGRADES[kind];
      if (!u) throw new Error('NOT AN UPGRADE');
      const lvl = s.ups[kind] || 0;
      if (lvl >= 3) throw new Error('THAT UPGRADE IS MAXED');
      if (s.stars < u.cost[lvl]) throw new Error(`NOT ENOUGH STARS: YOU NEED ${u.cost[lvl] - s.stars} MORE`);
      s.stars -= u.cost[lvl]; s.ups[kind] = lvl + 1; save(s); return view(s);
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
        <div class="fw-fuse" role="progressbar" aria-label="Fuse"><i></i></div>
        <span class="fw-earn">★ 0</span>
        <span class="fw-shield" title="Dud shields"></span>
      </div>
      <div class="fw-touch hidden">
        <div><button data-k="left" aria-label="Move left">◀</button><button data-k="right" aria-label="Move right">▶</button></div>
        <div><button data-k="dash" class="fw-tdash" aria-label="Dash">DASH</button><button data-k="jump" class="fw-tjump" aria-label="Jump">JUMP</button></div>
      </div>
      <div class="fw-msg"></div>
      <div class="fw-overlay hidden"></div>
    </div>`;
  const wrap = root.querySelector('.fw-wrap');
  const cv = root.querySelector('.fw-cv'), ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const painter = Object.assign(Object.create(Renderer.prototype), { x: ctx, toScreen: (x, y) => ({ sx: x, sy: y }) });
  const overlay = root.querySelector('.fw-overlay'), msgEl = root.querySelector('.fw-msg');
  const showBar = root.querySelector('.fw-show'), touch = root.querySelector('.fw-touch');
  const timeEl = root.querySelector('.fw-time'), fuseEl = root.querySelector('.fw-fuse'), fuseFill = fuseEl.querySelector('i');
  const earnEl = root.querySelector('.fw-earn'), shieldEl = root.querySelector('.fw-shield');
  let alive = true, st = null, owned = new Set(), raf = 0, last = performance.now(), t = 0;
  let stageIx = Math.max(0, Math.min(2, +localStorage.getItem('fw-stage') || 0)), stage = getStage(FW_STAGES[stageIx].id);

  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const parts = [];      // firework particles
  const rockets = [];    // { x, y, vy, c, c2, kind, radius, top }
  const drops = [];      // falling things { x, y, vy, kind: 'spark'|'gold'|'dud', wob }
  const lanterns = [];   // floating bonus lanterns { x, y, vx, p }
  const crackers = [];   // firecrackers that roll along the ground { x, v, warn, side }
  const floats = [];     // "+5 ★" text { x, y, text, c, life }
  const dust = [];       // little puffs { x, y, vx, vy, c, life }
  const ghosts = [];     // dash afterimages { x, y, life }
  const fx = { cheer: 0, light: { a: 0, c: '#ffffff' }, wind: 0, shake: 0 };
  const bgShow = { next: 1 };   // fireworks in the background when no show is running

  const me = { x: VW / 2, y: 0, vy: 0, vx: 0, f: 1, dash: 0, dashCd: 0, dashDir: 1, hurt: 0, jumpBuf: 0 };
  const keys = {};
  let show = null;
  let pointerX = null;

  const ups = () => (st && st.ups) || {};
  const say = (text, ms = 2200) => { msgEl.textContent = text; msgEl.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => msgEl.classList.remove('on'), ms); };
  const daysLeft = () => Math.max(0, Math.ceil((NY_END - Date.now()) / 86400000));
  const hud = () => {
    root.querySelector('.fw-stars span').textContent = st ? st.stars : 0;
    root.querySelector('.fw-today').textContent = st ? `TODAY ${st.stars_today}/${st.cap || DAY_CAP}` : '';
    root.querySelector('.fw-ends').textContent = `ENDS IN ${daysLeft()} DAY${daysLeft() === 1 ? '' : 'S'} · JAN 31`;
  };
  const setStage = (i) => { stageIx = i; stage = getStage(FW_STAGES[i].id); localStorage.setItem('fw-stage', i); };

  const launch = (x, o = {}) => {
    const c = o.c || pick(COLS.slice(0, 6));
    let c2 = pick(COLS); if (c2 === c) c2 = '#ffffff';
    rockets.push({ x, y: o.y == null ? GROUND - 30 : o.y, vx: rnd(-8, 8), vy: -rnd(150, 185), c, c2, kind: o.kind || pick(SHAPES), radius: o.radius || rnd(34, 46), top: o.top == null ? rnd(28, 84) : o.top, quiet: o.quiet });
  };
  const boom = (r) => {
    makeBurst(parts, r.x, r.y, r.kind, r.c, r.c2, r.radius);
    fx.light.c = r.c; fx.light.a = Math.max(fx.light.a, r.radius > 50 ? 1 : 0.6); fx.cheer = 1;
    if (r.radius > 50) fx.shake = Math.max(fx.shake, 0.3);
    if (!r.quiet) sound.blip(90 + Math.random() * 60);
  };
  const puff = (x, y, n, c, sp = 30) => { for (let i = 0; i < n; i++) dust.push({ x, y, vx: rnd(-sp, sp), vy: rnd(-sp, 0), c, life: rnd(0.25, 0.55) }); };

  // ---- input
  const KEYMAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump', Shift: 'dash', x: 'dash', X: 'dash', ArrowDown: 'dash', s: 'dash', S: 'dash' };
  const press = (k) => {
    if (k === 'jump') me.jumpBuf = 0.14;
    else if (k === 'dash') keys.dashNow = true;
    else keys[k] = true;
  };
  const kd = (e) => {
    const k = KEYMAP[e.key];
    if (k && show) { e.preventDefault(); if (!e.repeat) press(k); }
    if (e.key === 'Escape' && !show) leave();
  };
  const ku = (e) => { const k = KEYMAP[e.key]; if (k === 'left' || k === 'right') keys[k] = false; };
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
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); pointerX = null; press(k); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { if (k === 'left' || k === 'right') keys[k] = false; });
  });
  root.querySelector('.fw-exit').onclick = () => { if (show && !confirm('Leave the show? You won\'t get its stars.')) return; leave(); };
  const leave = () => { if (onProfile) onProfile(); onExit(); };

  // ---- the show
  async function startShow(ix = stageIx) {
    closeOverlay();
    try { st = await api.start(ix); } catch (e) { hub(e.message); return; }
    if (!alive) return;
    setStage(ix);
    drops.length = lanterns.length = crackers.length = 0;
    const u = ups(), S = FW_STAGES[ix];
    show = {
      start: performance.now(), left: SHOW_SECS, fuse: 0, earned: 0, streak: 0, best: 0, launched: 0, caught: 0, lanterns: 0, jumps: 0, blocked: 0,
      spawn: 0.4, countdown: 3, mult: S.mult, id: S.id,
      need: 8 - (u.fuse || 0), speed: 170 + 22 * (u.shoes || 0), reach: 12 + 3 * (u.net || 0), shield: u.shield || 0,
      lantern: rnd(4, 7), cracker: rnd(11, 14), gust: 2, windTo: 0, finale: null,
    };
    Object.assign(me, { x: VW / 2, y: 0, vy: 0, vx: 0, dash: 0, dashCd: 0, hurt: 0, jumpBuf: 0 });
    fx.wind = 0; keys.dashNow = false;
    showBar.classList.remove('hidden'); touch.classList.remove('hidden'); fuseEl.classList.remove('finale');
    say(ix === 1 ? 'WATCH THE WIND!' : ix === 2 ? 'CAREFUL, THE SNOW IS SLIPPERY!' : 'CATCH THE SPARKS! DODGE THE DUDS', 2600);
  }
  async function endShow() {
    const s = show, earned = Math.min(SHOW_CAP, s.earned);
    show = null; drops.length = lanterns.length = crackers.length = 0;
    showBar.classList.add('hidden'); touch.classList.add('hidden');
    keys.left = keys.right = false; pointerX = null; fx.wind = 0;
    for (let i = 0; i < 6; i++) setTimeout(() => alive && launch(rnd(40, VW - 40), { radius: rnd(44, 58) }), i * 240);
    let res = null, err = null;
    try { res = await api.finish(earned); } catch (e) { err = e.message; }
    if (!alive) return;
    const before = st ? st.shows : 0;
    if (res) { st = res; hud(); }
    if (res && res.got > 0) sound.reward();
    const unlocked = res ? FW_STAGES.find((g) => g.need > before && g.need <= res.shows) : null;
    openOverlay(`
      <h2 class="fw-h">SHOW OVER!</h2>
      <p class="fw-big">★ ${res ? res.got : 0} STARS</p>
      <div class="fw-statrow four">
        <div><b>${s.launched}</b><span>FIREWORKS</span></div>
        <div><b>${s.best}</b><span>BEST STREAK</span></div>
        <div><b>${s.lanterns}</b><span>LANTERNS</span></div>
        <div><b>${s.finale && s.finale.done ? 'YES!' : 'NO'}</b><span>GRAND FINALE</span></div>
      </div>
      ${earned >= SHOW_CAP ? '<p class="fw-p gold">MAX STARS FOR ONE SHOW!</p>' : ''}
      ${unlocked ? `<p class="fw-p gold">NEW SHOW UNLOCKED: ${unlocked.name}!</p>` : ''}
      ${res && res.got < earned ? `<p class="fw-p dim">YOU HIT TODAY'S LIMIT OF ${DAY_CAP} STARS. MORE TOMORROW!</p>` : ''}
      ${err ? `<p class="err">${esc(err)}</p>` : ''}
      <div class="fw-row"><button class="btn fw-again">PLAY AGAIN</button><button class="btn alt fw-upg">UPGRADES</button><button class="btn alt fw-hub">BACK</button></div>`);
    overlay.querySelector('.fw-again').onclick = () => startShow();
    overlay.querySelector('.fw-upg').onclick = () => upgrades();
    overlay.querySelector('.fw-hub').onclick = () => hub();
  }
  const addStars = (n, x, y, label) => {
    show.earned = Math.min(SHOW_CAP, show.earned + n);
    floats.push({ x, y, text: label || `+${n} ★`, c: '#ffd23f', life: 1.3 });
  };
  // A dud bomb or a firecracker got you (unless a shield soaks it up)
  function hit(x, y) {
    if (show.shield > 0) {
      show.shield -= 1; show.blocked += 1;
      floats.push({ x, y: GROUND - 46 - me.y, text: 'BLOCKED!', c: '#7fd6ff', life: 1 });
      puff(x, y, 12, '#7fd6ff', 50); sound.blip(520);
      return;
    }
    show.fuse = Math.max(0, show.fuse - 3); show.streak = 0; me.hurt = 0.5; fx.shake = Math.max(fx.shake, 0.22);
    floats.push({ x, y: GROUND - 46 - me.y, text: 'FIZZLE!', c: '#9aa0a6', life: 1 });
    puff(x, y, 12, '#6b6f75', 40); sound.blip(140);
  }
  function megaFinale() {
    const stars = Math.round(FINALE_STARS * show.mult);
    addStars(stars, VW / 2, 70, `GRAND FINALE! +${stars} ★`);
    say('★ GRAND FINALE! ★', 3000); sound.reward();
    fx.shake = 0.6;
    for (let i = 0; i < 16; i++) setTimeout(() => alive && launch(40 + ((i * 137) % (VW - 80)), { kind: SHAPES[i % SHAPES.length], radius: rnd(48, 66), top: rnd(26, 70), quiet: i % 3 > 0 }), i * 150);
    setTimeout(() => alive && launch(VW / 2, { kind: 'star', radius: 84, top: 56, c: '#ffd23f' }), 900);
    setTimeout(() => alive && launch(VW / 2, { kind: 'heart', radius: 70, top: 60, c: '#ff4f9a' }), 1700);
  }
  function catchDrop(d) {
    if (d.kind === 'dud') { hit(d.x, d.y); return; }
    const n = d.kind === 'gold' ? 3 : 1;
    show.fuse += n; show.caught += 1;
    puff(d.x, d.y, 5, d.kind === 'gold' ? '#ffd23f' : '#ffffff', 36);
    sound.blip(d.kind === 'gold' ? 1200 : 700 + Math.min(8, show.fuse) * 40);
    if (show.finale && !show.finale.done) {
      show.finale.n += n;
      if (show.finale.n >= FINALE_NEED) { show.finale.done = true; megaFinale(); }
    }
    while (show.fuse >= show.need) {
      show.fuse -= show.need;
      const stars = fireworkStars(show.streak, show.mult);
      show.streak += 1; show.launched += 1; show.best = Math.max(show.best, show.streak);
      const fancy = show.streak >= 3;
      launch(me.x + me.f * 7, { y: GROUND - 32 - me.y, kind: fancy ? pick(['heart', 'star', 'palm', 'willow', 'double']) : pick(['peony', 'ring', 'crackle']), radius: fancy ? rnd(50, 60) : rnd(36, 44), top: rnd(30, 76) });
      addStars(stars, me.x, GROUND - 50 - me.y);
      if (fancy) floats.push({ x: me.x, y: GROUND - 62 - me.y, text: `${show.streak} IN A ROW!`, c: '#ff4f9a', life: 1.3 });
    }
  }
  function stepShow(dt) {
    if (show.countdown > 0) { show.countdown -= dt; return; }
    show.left = Math.max(0, SHOW_SECS - (performance.now() - show.start) / 1000 + 3);
    const peak = show.id === 'peak', harbor = show.id === 'harbor';
    const prog = Math.min(1, (SHOW_SECS - show.left) / (SHOW_SECS - FINALE_SECS));          // gets busier as the show goes on
    if (!show.finale && show.left <= FINALE_SECS) {
      show.finale = { n: 0, done: false };
      for (const d of drops) if (d.kind === 'dud') { d.kind = 'spark'; puff(d.x, d.y, 6, '#ffffff'); }
      for (const c of crackers) puff(c.x, GROUND - 4, 8, '#ff8a3d');
      crackers.length = 0;
      fuseEl.classList.add('finale');
      say('GRAND FINALE! CATCH EVERYTHING!', 2600); sound.reward();
    }
    if (harbor) {                                                                             // wind gusts
      show.gust -= dt;
      if (show.gust <= 0) { show.gust = rnd(4, 7); show.windTo = show.finale ? 0 : pick([-1, -0.6, 0, 0.6, 1]); if (show.windTo) say(show.windTo < 0 ? '◀ WIND' : 'WIND ▶', 1200); }
      fx.wind += Math.max(-dt * 1.2, Math.min(dt * 1.2, show.windTo - fx.wind));
    }
    show.spawn -= dt;
    if (show.spawn <= 0) {
      const fin = !!show.finale;
      show.spawn = fin ? rnd(0.11, 0.17) : Math.max(0.22, 0.62 - prog * 0.38) * rnd(0.7, 1.3);
      const r = Math.random(), dudOdds = fin ? 0 : 0.14 + prog * 0.16 + (peak ? 0.03 : 0);
      drops.push({ x: rnd(14, VW - 14), y: -6, vy: (fin ? rnd(84, 108) : rnd(48, 64) + prog * 46) * (peak ? 1.22 : 1), kind: r < dudOdds ? 'dud' : r < dudOdds + (fin ? 0.1 : 0.06) ? 'gold' : 'spark', wob: rnd(0, 6) });
    }
    show.lantern -= dt;
    if (show.lantern <= 0 && show.left > 4) { show.lantern = rnd(6, 9); const dir = Math.random() < 0.5 ? 1 : -1; lanterns.push({ x: dir > 0 ? -10 : VW + 10, y: GROUND - rnd(54, 60), vx: dir * rnd(30, 40), p: rnd(0, 6) }); }
    show.cracker -= dt;
    if (show.cracker <= 0 && !show.finale && show.left > FINALE_SECS + 3) { show.cracker = peak ? rnd(5.5, 8) : rnd(7, 10.5); const dir = me.x > VW / 2 ? 1 : -1; crackers.push({ x: dir > 0 ? -8 : VW + 8, v: dir * (peak ? 104 : 88), warn: 1, side: 0 }); }

    const top = GROUND - me.y - 36, bottom = GROUND - me.y + 2;                               // what the tube can reach
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.y += d.vy * dt; d.x += (Math.sin(t * 3 + d.wob) * 6 + fx.wind * 30) * dt;
      d.x = Math.max(6, Math.min(VW - 6, d.x));
      const reach = d.kind === 'dud' ? 10 : show.reach;
      if (d.y > top && d.y < bottom && Math.abs(d.x - me.x) < reach && !(d.kind === 'dud' && me.dash > 0)) { catchDrop(d); drops.splice(i, 1); continue; }
      if (d.y > GROUND + 2) { if (d.kind !== 'dud') puff(d.x, GROUND, 3, '#8a8fa8', 20); drops.splice(i, 1); }
    }
    for (let i = lanterns.length - 1; i >= 0; i--) {
      const l = lanterns[i];
      l.x += l.vx * dt; const ly = l.y + Math.sin(t * 2 + l.p) * 3;
      if (Math.abs(l.x - me.x) < show.reach + 3 && ly > top - 4 && ly < bottom - 14) {
        const stars = Math.round(2 * show.mult);
        show.lanterns += 1; show.fuse += 2; addStars(stars, l.x, ly - 8, `LANTERN! +${stars} ★`);
        puff(l.x, ly, 14, '#ff8a3d', 60); sound.blip(980); lanterns.splice(i, 1);
        if (show.fuse >= show.need) catchDrop({ kind: 'none', x: l.x, y: ly });
        continue;
      }
      if (l.x < -20 || l.x > VW + 20) lanterns.splice(i, 1);
    }
    for (let i = crackers.length - 1; i >= 0; i--) {
      const c = crackers[i];
      if (c.warn > 0) { c.warn -= dt; continue; }
      c.x += c.v * dt;
      const side = Math.sign(c.x - me.x);
      if (Math.abs(c.x - me.x) < 9 && me.y < 9 && me.dash <= 0) { hit(c.x, GROUND - 6); crackers.splice(i, 1); continue; }
      if (c.side && side && side !== c.side && !c.done) { c.done = true; if (me.y >= 9) { show.jumps += 1; addStars(1, me.x, GROUND - 56 - me.y, 'NICE JUMP! +1 ★'); sound.blip(880); } }
      if (side) c.side = side;
      if (c.x < -14 || c.x > VW + 14) crackers.splice(i, 1);
    }
    if (show.left <= 0) endShow();
  }

  // ---- drawing
  function drawDrop(d) {
    const x = Math.round(d.x), y = Math.round(d.y);
    if (d.kind === 'dud') {
      ctx.fillStyle = '#1d1f24'; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a3d45'; ctx.fillRect(x - 3, y - 4, 2, 2); ctx.fillRect(x - 4, y - 2, 1, 2);
      ctx.fillStyle = '#ff4040'; ctx.fillRect(x - 2, y - 1, 1, 1); ctx.fillRect(x + 2, y - 1, 1, 1); ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x, y + 1, 1, 1); ctx.fillRect(x - 1, y + 2, 1, 1); ctx.fillRect(x + 1, y + 2, 1, 1); ctx.fillRect(x - 2, y + 3, 1, 1); ctx.fillRect(x + 2, y + 3, 1, 1);
      ctx.fillStyle = '#8b6b3a'; ctx.fillRect(x, y - 8, 1, 3); ctx.fillRect(x + 1, y - 9, 1, 1);
      ctx.fillStyle = Math.sin(t * 20 + d.wob) > 0 ? '#ff8a3d' : '#ffd23f'; ctx.fillRect(x + 1, y - 11, 2, 2);
      ctx.fillStyle = 'rgba(170,170,180,0.4)'; ctx.fillRect(x + (Math.sin(t * 8 + d.wob) > 0 ? 2 : 0), y - 15, 2, 2); ctx.fillRect(x + 1, y - 19, 3, 2);
      return;
    }
    const gold = d.kind === 'gold', c = gold ? '#ffd23f' : COLS[Math.floor(d.wob * 10) % 6];
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 1; k <= 5; k++) { ctx.globalAlpha = 0.34 - k * 0.055; ctx.fillStyle = c; ctx.fillRect(x - (k < 3 ? 1 : 0) + Math.round(Math.sin(t * 9 + d.wob + k) * 0.8), y - 3 - k * 3, k < 3 ? 3 : 1, 3); }
    ctx.globalAlpha = 0.3; ctx.fillStyle = c; ctx.fillRect(x - 4, y - 4, 9, 9);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = c; ctx.fillRect(x - 2, y - 3, 5, 7); ctx.fillRect(x - 3, y - 2, 7, 5);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 1, 3, 3);
    if (gold) { const s = Math.sin(t * 12 + d.wob) > 0 ? 6 : 5; ctx.fillRect(x - s, y, 2, 1); ctx.fillRect(x + s - 1, y, 2, 1); ctx.fillRect(x, y - s, 1, 2); ctx.fillRect(x, y + s - 1, 1, 2); }
  }
  function drawLantern(l) {
    const x = Math.round(l.x), y = Math.round(l.y + Math.sin(t * 2 + l.p) * 3);
    ctx.globalAlpha = 0.22 + Math.sin(t * 6 + l.p) * 0.05; ctx.fillStyle = '#ffb05a'; ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#e53935'; ctx.fillRect(x - 5, y - 6, 10, 12); ctx.fillRect(x - 6, y - 4, 12, 8);
    ctx.fillStyle = '#ff7a5c'; ctx.fillRect(x - 3, y - 5, 2, 10); ctx.fillRect(x + 1, y - 5, 2, 10);
    ctx.fillStyle = '#fff3a0'; ctx.fillRect(x - 1, y - 2, 2, 4);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(x - 4, y - 8, 8, 2); ctx.fillRect(x - 4, y + 6, 8, 2); ctx.fillRect(x, y + 8, 1, 4); ctx.fillRect(x - 1, y + 12, 3, 2);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 7px monospace'; ctx.textAlign = 'center'; if (Math.sin(t * 5 + l.p) > 0) ctx.fillText('★', x, y - 11);
  }
  function drawCracker(c) {
    if (c.warn > 0) {                                           // a warning at the edge it will come from
      if (Math.sin(t * 24) > 0) { const wx = c.v > 0 ? 8 : VW - 8; ctx.fillStyle = '#ff4040'; ctx.fillRect(wx - 5, GROUND - 18, 10, 12); ctx.fillStyle = '#ffffff'; ctx.fillRect(wx - 1, GROUND - 16, 2, 5); ctx.fillRect(wx - 1, GROUND - 10, 2, 2); }
      return;
    }
    const x = Math.round(c.x), y = GROUND - 3 - Math.round(Math.abs(Math.sin(c.x * 0.2)) * 2), d = c.v > 0 ? 1 : -1;
    ctx.fillStyle = '#c62828'; ctx.fillRect(x - 6, y - 3, 12, 6); ctx.fillStyle = '#ffd23f'; ctx.fillRect(x - 3, y - 3, 1, 6); ctx.fillRect(x + 2, y - 3, 1, 6);
    ctx.fillStyle = '#7a1414'; ctx.fillRect(x - 6, y + 2, 12, 1);
    ctx.fillStyle = '#8b6b3a'; ctx.fillRect(x - d * 8, y - 1, 2, 1);
    ctx.fillStyle = Math.sin(t * 30) > 0 ? '#ffffff' : '#ffd23f'; ctx.fillRect(x - d * 10, y - 2, 2, 2);
    for (let k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? '#ff8a3d' : '#fff3a0'; ctx.fillRect(x - d * (12 + k * 4) + Math.round(Math.sin(t * 40 + k) * 1), y - 1 - ((k + Math.floor(t * 20)) % 3), 1, 1); }
  }
  function drawPlayer() {
    const px = Math.round(me.x), py = GROUND + 1 - Math.round(me.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; const sw = Math.max(4, 9 - me.y / 6); ctx.fillRect(Math.round(px - sw), GROUND + 1, Math.round(sw * 2), 2);
    for (const g of ghosts) { ctx.globalAlpha = g.life * 1.6; ctx.fillStyle = '#7fd6ff'; ctx.fillRect(Math.round(g.x) - 5, GROUND - 32 - Math.round(g.y), 10, 30); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(g.x) - 12, GROUND - 26 - Math.round(g.y) + ((g.x * 7) % 14 | 0), 24, 1); }
    ctx.globalAlpha = 1;
    if (me.hurt > 0 && Math.sin(t * 50) > 0) return;            // blink after a hit
    const color = JERSEY_COLORS[profile.jersey_color] || JERSEY_COLORS.blue;
    painter.time = t;
    painter.drawPlayer(px, py, color, me.f, Math.abs(me.vx) > 8 && me.y === 0, t, 0, 0, 0, 0, 1, null);
    const tx = px + me.f * 7, ty = py - 31;                     // the launch tube
    ctx.fillStyle = '#8a1c1c'; ctx.fillRect(tx - 3, ty, 7, 15); ctx.fillStyle = '#c62828'; ctx.fillRect(tx - 3, ty, 5, 15);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(tx - 3, ty + 2, 7, 2); ctx.fillRect(tx - 3, ty + 10, 7, 2); ctx.fillStyle = '#1d1f24'; ctx.fillRect(tx - 2, ty, 5, 1);
    if (show && show.reach > 12) { ctx.fillStyle = '#ffd23f'; const w = Math.round((show.reach - 12) / 3); ctx.fillRect(tx - 3 - w, ty - 2, 7 + w * 2, 2); }   // WIDE TUBE flare
    if (show && show.fuse > 0) { const k = show.fuse / show.need; ctx.fillStyle = Math.sin(t * 30) > 0 ? '#fff3a0' : '#ff8a3d'; ctx.fillRect(tx - 1, ty - 3 - Math.round(k * 4), 3, 2); ctx.globalAlpha = 0.35; ctx.fillRect(tx - 3, ty - 5 - Math.round(k * 4), 7, 6); ctx.globalAlpha = 1; }
    if (show && show.shield > 0) {                              // the dud shield bubble
      ctx.strokeStyle = `rgba(127,214,255,${0.45 + Math.sin(t * 5) * 0.2})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(px, py - 18, 15, 22, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(127,214,255,0.08)'; ctx.fill();
    }
    if (show && me.dashCd > 0) { ctx.fillStyle = '#1d1f24'; ctx.fillRect(px - 8, py + 4, 16, 2); ctx.fillStyle = '#7fd6ff'; ctx.fillRect(px - 8, py + 4, Math.round(16 * (1 - me.dashCd / 1.1)), 2); }
  }
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (fx.shake > 0) ctx.translate(Math.round(rnd(-1, 1) * fx.shake * 7), Math.round(rnd(-1, 1) * fx.shake * 5));
    ctx.drawImage(stage.back, 0, 0);
    stage.sky(ctx, t, fx);
    if (fx.light.a > 0.02) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fx.light.a * 0.16; ctx.fillStyle = fx.light.c; ctx.fillRect(-10, -10, VW + 20, GROUND + 10); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (stage.reflect) stage.reflect(ctx, parts);
    drawParticles(ctx, parts);
    ctx.drawImage(stage.near, 0, 0);
    stage.mid(ctx, t, fx);
    for (const r of rockets) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(r.x), Math.round(r.y), 2, 3); ctx.fillStyle = r.c; ctx.fillRect(Math.round(r.x), Math.round(r.y) + 3, 2, 2); }
    if (fx.light.a > 0.02) { ctx.globalAlpha = fx.light.a * 0.2; ctx.fillStyle = fx.light.c; ctx.fillRect(-10, GROUND, VW + 20, 2); ctx.globalAlpha = fx.light.a * 0.07; ctx.fillRect(-10, GROUND + 2, VW + 20, VH); ctx.globalAlpha = 1; }
    for (const l of lanterns) drawLantern(l);
    for (const c of crackers) drawCracker(c);
    drawPlayer();
    for (const d of drops) drawDrop(d);
    for (const p of dust) { ctx.globalAlpha = Math.min(1, p.life * 3); ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); }
    ctx.globalAlpha = 1;
    stage.fore(ctx, t, fx);
    // floating text
    ctx.textAlign = 'center'; ctx.font = 'bold 9px monospace';
    for (const f of floats) {
      const half = ctx.measureText(f.text).width / 2 + 3, x = Math.round(Math.max(half, Math.min(VW - half, f.x))), y = Math.round(Math.max(24, f.y));   // keep the words on screen
      ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = '#000'; ctx.fillText(f.text, x + 1, y + 1); ctx.fillStyle = f.c; ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1;
    if (show && show.finale) {                                  // the GRAND FINALE meter
      const k = Math.min(1, show.finale.n / FINALE_NEED), w = 150, x0 = (VW - w) / 2;
      ctx.font = 'bold 10px monospace'; ctx.fillStyle = '#000'; ctx.fillText(show.finale.done ? '★ GRAND FINALE! ★' : 'GRAND FINALE', VW / 2 + 1, 41);
      ctx.fillStyle = COLS[Math.floor(t * 8) % 6]; ctx.fillText(show.finale.done ? '★ GRAND FINALE! ★' : 'GRAND FINALE', VW / 2, 40);
      if (!show.finale.done) { ctx.fillStyle = '#000'; ctx.fillRect(x0 - 2, 44, w + 4, 9); ctx.fillStyle = '#2a2833'; ctx.fillRect(x0, 46, w, 5); for (let i = 0; i < w * k; i += 3) { ctx.fillStyle = COLS[(Math.floor(i / 9) + Math.floor(t * 6)) % 6]; ctx.fillRect(x0 + i, 46, 3, 5); } }
    }
    if (show && show.countdown > 0) {
      const n = String(Math.ceil(show.countdown));
      ctx.font = 'bold 34px monospace'; ctx.fillStyle = '#000'; ctx.fillText(n, VW / 2 + 2, 102); ctx.fillStyle = '#ffd23f'; ctx.fillText(n, VW / 2, 100);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    // move
    let want = 0;
    const playing = show && show.countdown <= 0;
    if (playing) {
      if (keys.left) want -= 1;
      if (keys.right) want += 1;
      if (!want && pointerX != null && Math.abs(pointerX - me.x) > 2) want = Math.sign(pointerX - me.x) * Math.min(1, Math.abs(pointerX - me.x) / 12);
      if (want) me.f = want > 0 ? 1 : -1;
      if (keys.dashNow && me.dashCd <= 0) { me.dash = 0.16; me.dashCd = 1.1; me.dashDir = want ? Math.sign(want) : me.f; me.f = me.dashDir; sound.blip(400); puff(me.x, GROUND, 6, '#c8d0e0', 40); }
      me.jumpBuf -= dt;
      if (me.jumpBuf > 0 && me.y === 0) { me.vy = 218; me.y = 0.01; me.jumpBuf = 0; sound.blip(560); puff(me.x, GROUND, 5, '#c8d0e0', 30); }
    }
    keys.dashNow = false;
    const speed = show ? show.speed : 170;
    if (me.dash > 0) { me.dash -= dt; me.vx = me.dashDir * 520; if (Math.random() < dt * 60) ghosts.push({ x: me.x, y: me.y, life: 0.25 }); }
    else if (show && show.id === 'peak' && me.y === 0) { const target = want * speed, a = (want ? 620 : 300) * dt; me.vx += Math.max(-a, Math.min(a, target - me.vx)); }     // icy ground: you slide
    else if (show && show.id === 'peak') { const target = want * speed, a = 380 * dt; me.vx += Math.max(-a, Math.min(a, target - me.vx)); }
    else me.vx = want * speed;
    me.dashCd -= dt; me.hurt -= dt;
    me.x += me.vx * dt;
    if (me.x < 10) { me.x = 10; me.vx = 0; } else if (me.x > VW - 10) { me.x = VW - 10; me.vx = 0; }
    if (me.y > 0) { me.y += me.vy * dt; me.vy -= 640 * dt; if (me.y <= 0) { me.y = 0; me.vy = 0; puff(me.x, GROUND, 4, '#c8d0e0', 26); } }
    if (show) stepShow(dt);
    else { bgShow.next -= dt; if (bgShow.next <= 0) { bgShow.next = rnd(0.6, 1.5); launch(rnd(30, VW - 30), { y: GROUND - 4, radius: Math.random() < 0.3 ? rnd(50, 60) : rnd(32, 44), quiet: true }); } }
    // fireworks physics
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]; r.y += r.vy * dt; r.x += (r.vx + Math.sin(t * 20 + i) * 6) * dt;
      if (parts.length < 1500) parts.push({ x: r.x + 1, y: r.y + 4, vx: rnd(-6, 6), vy: rnd(10, 30), c: Math.random() < 0.5 ? '#ffd9a0' : '#ff8a3d', life: 0.35, max: 0.35, grav: 20, drag: 0.945, ember: true });
      if (r.y <= r.top) { boom(r); rockets.splice(i, 1); }
    }
    stepParticles(parts, dt, fx.wind * 14);
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.y -= 16 * dt; f.life -= dt; if (f.life <= 0) floats.splice(i, 1); }
    for (let i = dust.length - 1; i >= 0; i--) { const p = dust[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt; p.life -= dt; if (p.life <= 0) dust.splice(i, 1); }
    for (let i = ghosts.length - 1; i >= 0; i--) { ghosts[i].life -= dt; if (ghosts[i].life <= 0) ghosts.splice(i, 1); }
    fx.light.a = Math.max(0, fx.light.a - dt * 1.6); fx.cheer = Math.max(0, fx.cheer - dt * 0.7); fx.shake = Math.max(0, fx.shake - dt);
    if (show) {
      timeEl.textContent = Math.ceil(Math.min(SHOW_SECS, show.left));
      fuseFill.style.width = `${Math.min(1, show.fuse / show.need) * 100}%`;
      earnEl.textContent = `★ ${show.earned}`;
      shieldEl.textContent = show.shield > 0 ? `🛡${show.shield}` : '';
    }
    draw();
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  // ---- menus (overlay)
  function openOverlay(html) { stopPreviews(); overlay.innerHTML = `<div class="fw-card">${html}</div>`; overlay.classList.remove('hidden'); }
  function closeOverlay() { overlay.classList.add('hidden'); overlay.innerHTML = ''; stopPreviews(); }
  let previewTimer = 0;
  const stopPreviews = () => clearInterval(previewTimer);

  function joinCard() {
    openOverlay(`
      <h2 class="fw-h">🎆 FIREWORKS FESTIVAL</h2>
      <p class="fw-p">RUN, JUMP AND DASH TO CATCH SPARKS AND LIGHT THE FUSE. EVERY FULL FUSE LAUNCHES A FIREWORK WORTH STARS. SPEND STARS ON UPGRADES, EVENT SKINS, CAPES, BALLS AND AN EMOTE.</p>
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
      <div class="fw-statrow four">
        <div><b>★ ${st.stars}</b><span>STARS</span></div>
        <div><b>${st.stars_today}/${st.cap || DAY_CAP}</b><span>TODAY</span></div>
        <div><b>${st.best}</b><span>BEST SHOW</span></div>
        <div><b>${st.shows}</b><span>SHOWS</span></div>
      </div>
      ${note ? `<p class="fw-p gold">${esc(note)}</p>` : ''}
      ${full ? `<p class="fw-p dim">YOU GOT ALL ${DAY_CAP} STARS FOR TODAY. YOU CAN STILL PLAY FOR FUN!</p>` : ''}
      <div class="fw-col">
        <button class="btn fw-play">▶ START A SHOW<small>3 SHOWS · 60 SECONDS · UP TO ${SHOW_CAP} STARS</small></button>
        <div class="fw-row"><button class="btn alt fw-upg">⚡ UPGRADES</button><button class="btn alt fw-shop">★ STAR SHOP</button></div>
        <div class="fw-row"><button class="btn alt small fw-board">LEADERBOARD</button><button class="btn alt small fw-how">HOW TO PLAY</button></div>
        <button class="btn small ghost fw-back">BACK TO THE MENU</button>
      </div>`);
    overlay.querySelector('.fw-play').onclick = stages;
    overlay.querySelector('.fw-upg').onclick = () => upgrades();
    overlay.querySelector('.fw-shop').onclick = () => shop();
    overlay.querySelector('.fw-board').onclick = board;
    overlay.querySelector('.fw-how').onclick = howTo;
    overlay.querySelector('.fw-back').onclick = leave;
  }

  function stages() {
    openOverlay(`
      <h2 class="fw-h">PICK A SHOW</h2>
      <div class="fw-stages">${FW_STAGES.map((s, i) => {
        const locked = st.shows < s.need;
        return `<button class="fw-stage ${locked ? 'locked' : ''} ${i === stageIx ? 'on' : ''}" data-i="${i}" ${locked ? 'disabled' : ''}>
          <canvas class="fw-thumb" data-id="${s.id}" width="200" height="112" aria-hidden="true"></canvas>
          <b>${s.name}</b>
          <span class="fw-mult">${s.mult === 1 ? 'NORMAL STARS' : `★ x${s.mult} STARS`}</span>
          <small>${locked ? `🔒 FINISH ${s.need - st.shows} MORE SHOW${s.need - st.shows === 1 ? '' : 'S'}` : s.note}</small>
        </button>`;
      }).join('')}</div>
      <button class="btn alt fw-ok">BACK</button>`);
    const thumbs = [...overlay.querySelectorAll('.fw-thumb')];
    const paint = () => thumbs.forEach((c) => drawStageThumb(c, c.dataset.id, performance.now() / 1000));
    paint(); previewTimer = setInterval(() => { if (thumbs[0] && thumbs[0].isConnected) paint(); else stopPreviews(); }, 120);
    overlay.querySelectorAll('.fw-stage').forEach((b) => b.onclick = () => startShow(+b.dataset.i));
    overlay.querySelector('.fw-ok').onclick = () => hub();
  }

  const UP_ICON = { shoes: '👟', net: '🎇', fuse: '🔥', shield: '🛡' };
  function upgrades(note = '') {
    const u = ups();
    openOverlay(`
      <h2 class="fw-h">⚡ UPGRADES <span class="fw-have">★ ${st.stars}</span></h2>
      <p class="fw-p ${note ? 'gold' : 'dim'}">${note ? esc(note) : 'UPGRADES LAST FOR THE WHOLE FESTIVAL AND WORK IN EVERY SHOW.'}</p>
      <div class="fw-ups">${UP_KEYS.map((k) => {
        const lvl = u[k] || 0, d = FW_UPGRADES[k], cost = d.cost[lvl];
        return `<div class="fw-up ${lvl >= 3 ? 'max' : ''}">
          <span class="fw-upicon" aria-hidden="true">${UP_ICON[k]}</span>
          <div class="fw-upinfo"><b>${d.name}</b><small>${d.note}</small><span class="fw-pips" aria-label="Level ${lvl} of 3">${[0, 1, 2].map((i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></div>
          ${lvl >= 3 ? '<span class="fw-own">MAX</span>' : `<button class="btn small fw-upbuy" data-k="${k}" ${st.stars < cost ? 'disabled' : ''}>★ ${cost}</button>`}
        </div>`;
      }).join('')}</div>
      <p class="err"></p>
      <div class="fw-row"><button class="btn fw-go">▶ START A SHOW</button><button class="btn alt fw-ok">BACK</button></div>`);
    overlay.querySelector('.fw-ok').onclick = () => hub();
    overlay.querySelector('.fw-go').onclick = stages;
    overlay.querySelectorAll('.fw-upbuy').forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try { st = await api.upgrade(b.dataset.k); hud(); sound.reward(); upgrades(`${FW_UPGRADES[b.dataset.k].name} IS NOW LEVEL ${st.ups[b.dataset.k]}!`); }
      catch (e) { b.disabled = false; overlay.querySelector('.err').textContent = e.message; }
    });
  }

  function howTo() {
    openOverlay(`
      <h2 class="fw-h">HOW TO PLAY</h2>
      <ul class="fw-list">
        <li>MOVE WITH ◀ ▶ OR A / D (OR DRAG). <b class="c1">JUMP</b> WITH ▲, W OR SPACE. <b class="c1">DASH</b> WITH SHIFT, X OR ▼.</li>
        <li>CATCH <b class="c1">SPARKS</b> WITH YOUR LAUNCH TUBE TO FILL THE FUSE. A FULL FUSE LAUNCHES A FIREWORK.</li>
        <li><b class="c2">GOLD SPARKS</b> COUNT AS 3. JUMP INTO A <b class="c4">LANTERN</b> FOR BONUS STARS.</li>
        <li>DODGE <b class="c3">DUD BOMBS</b> AND JUMP OVER <b class="c4">FIRECRACKERS</b>: THEY BURN THE FUSE AND END YOUR STREAK. A DASH GOES RIGHT THROUGH THEM.</li>
        <li>A FIREWORK IS WORTH 3 STARS, +1 FOR EACH ONE IN A ROW (UP TO 7).</li>
        <li>THE LAST ${FINALE_SECS} SECONDS ARE THE <b class="c2">GRAND FINALE</b>: NO DUDS! CATCH ${FINALE_NEED} SPARKS FOR A GIANT FIREWORK.</li>
        <li>FINISH SHOWS TO UNLOCK THE HARBOR (x1.25 STARS) AND THE SNOWY PEAK (x1.5 STARS).</li>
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
      try { st = await api.buy(b.dataset.id); owned.add(b.dataset.id); if (onProfile) onProfile(); hud(); sound.reward(); shop(`${itemName(b.dataset.id)} IS IN YOUR INVENTORY!`); }
      catch (e) { b.disabled = false; overlay.querySelector('.err').textContent = e.message; }
    });
  }

  function drawItem(c, id, time) {
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    const p = Object.assign(Object.create(Renderer.prototype), { x: g, time, toScreen: (x, y) => ({ sx: x, sy: y }) });
    if (HERO[id]) {
      const s = c.height / 50; g.setTransform(s, 0, 0, s, (c.width - 40 * s) / 2, 7 * s);
      p.drawPlayer(20, 40, JERSEY_COLORS[id], Math.sin(time * 0.8) > 0 ? 1 : -1, true, time, 0, 0, 0, 0, 1, null);
    } else if (id.startsWith('em_')) {
      p.noTitle = true; g.setTransform(1.6, 0, 0, 1.6, 0, 0);
      p.drawEmote(30, 50, JERSEY_COLORS[profile.jersey_color] || JERSEY_COLORS.blue, null, 1, id.slice(3), time % 3.4, time);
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
    if (st && st.shows < FW_STAGES[stageIx].need) setStage(0);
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
