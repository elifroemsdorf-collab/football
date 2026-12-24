// BLOCK MINE EVENT: a side-view pixel world. Walk the village, talk to the traders, dig down into the
// mine and break ores for gems. Other players in the event walk around live with their name over their head.
// Each player digs their own copy of the mine (only positions are shared). The database checks every ore
// (bm_mine in schema.sql): no faster than your pickaxe can break it, 300 gems a day max.
import {
  HERO, JERSEY_COLORS, CAPES, BM_TRADES, BM_STARTERS, PICK_LEVELS, PICK_COSTS, PICK_SPEED, ARMOR_LEVELS, ARMOR_PRICE,
  ORES, BM_END, BM_DAILY_CAP, bmItemName, RACE_UNLOCK_SECS, RACE_DAILY, RACE_WIN_BONUS, raceGems,
} from './constants.js';
import { mountBoatRace, createLobby, raceTime, COURSES, COURSE_IDS, drawCourseMap } from './boatrace.js';
import { Renderer } from './game/render.js';
import { drawPickaxeAt, drawBmBall } from './blockmine-art.js';
import { drawCapeBack } from './xmas-art.js';
import { xmasMenuOn } from './menu-fx.js';

const T = 16;                 // tile size in world pixels (a player is about 2 tiles tall)
const W = 72, H = 86;         // world size in tiles
const GROUND = 14;            // the surface row
const VILLAGE_END = 36;       // the village (x < this) can't be dug
const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, COAL = 4, COPPER = 5, IRON = 6, GOLD = 7, DIAMOND = 8, BEDROCK = 9, PATH = 10;
const ORE_OF = { [COAL]: 'coal', [COPPER]: 'copper', [IRON]: 'iron', [GOLD]: 'gold', [DIAMOND]: 'diamond' };
const BREAK = { [GRASS]: 0.4, [DIRT]: 0.4, [STONE]: 0.9 };
const breakSecs = (tile, lvl) => (ORE_OF[tile] ? ORES[ORE_OF[tile]].secs : BREAK[tile] || 1) / PICK_SPEED[lvl];
const REACH = 2.7 * T;
// Village spots (tile x)
const SKIN_TRADER = 9, ARMOR_TRADER = 22, ANVIL = 26, SPAWN = 15, DOCK = 17.6;
const STARTER_INFO = {
  bm_pip: 'A TOUGH OLD PROSPECTOR WITH A HARD HAT, A HEADLAMP AND A BIG MUSTACHE.',
  bm_dot: 'A FAST DIGGER WITH A TOOL BELT, GOGGLES AND RED BRAIDS.',
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Ores get rarer the more gems they give, and only show up deeper down
const ORE_RULES = [[DIAMOND, 50, 0.006], [GOLD, 35, 0.01], [IRON, 20, 0.016], [COPPER, 10, 0.022], [COAL, 2, 0.035]];
function makeWorld(seed) {
  const r = rng(seed), t = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = AIR;
    if (x === 0 || x === W - 1 || y >= H - 1) v = BEDROCK;
    else if (y < GROUND) v = AIR;
    else if (x < VILLAGE_END && y <= GROUND + 3) v = PATH;
    else if (y === GROUND) v = GRASS;
    else if (y < GROUND + 4) v = DIRT;
    else if (y >= H - 3 && r() < (y - (H - 4)) * 0.3) v = BEDROCK;
    else v = STONE;
    t[y * W + x] = v;
  }
  for (let y = GROUND + 2; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (t[y * W + x] !== STONE || x < VILLAGE_END && y <= GROUND + 3) continue;
    const d = y - GROUND;
    for (const [ore, minD, p] of ORE_RULES) {
      if (d >= minD && r() < p) {
        t[y * W + x] = ore;
        if (r() < 0.45) { const nx = x + (r() < 0.5 ? -1 : 1), ny = y + (r() < 0.5 ? 0 : 1); if (t[ny * W + nx] === STONE) t[ny * W + nx] = ore; }
        break;
      }
    }
  }
  // the mine entrance: a little pit just past the village
  for (let y = GROUND; y < GROUND + 2; y++) for (let x = VILLAGE_END + 1; x < VILLAGE_END + 3; x++) t[y * W + x] = AIR;
  return t;
}

// ------------------------------------------------------------------ server (or local in offline mode)
function makeApi(sb, configured, profile) {
  const rpc = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(/bm_|does not exist|schema cache/i.test(error.message) && !/PICK|GEMS|EVENT|FAST|OWN|SELL|DIAMOND/.test(error.message)
      ? 'RE-RUN supabase/schema.sql TO OPEN THE BLOCK MINE EVENT' : error.message.toUpperCase());
    return data;
  };
  if (configured) {
    return {
      state: () => rpc('bm_state'),
      join: (pick) => rpc('bm_join', { pick }),
      mine: (ore) => rpc('bm_mine', { ore }),
      upgrade: () => rpc('bm_upgrade_pick'),
      buy: (item) => rpc('bm_buy', { item }),
      owned: async () => { const { data } = await sb.from('owned_items').select('item').eq('user_id', profile.id); return new Set((data || []).map((r) => r.item)); },
      race: (secs, place, racers, course) => rpc('bm_race_finish', { secs, place, racers, course }),
      board: (course) => rpc('bm_race_board', { course }),
    };
  }
  // Offline mode: progress lives in this browser only
  const KEY = 'bm-local';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (_) { return null; } };
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  const view = (s) => (s ? { skin: s.skin, gems: s.gems, gems_total: s.total, gems_today: s.today, cap: BM_DAILY_CAP, pick_level: s.pick, armor_level: 0, armor_wins: 0, open: Date.now() < BM_END, race_best: s.best ?? null, race_bests: { ...(s.bests || {}), ...(s.best != null ? { bay: s.best } : {}) }, races_today: s.races || 0 } : null);
  return {
    state: async () => view(load()),
    join: async (pick) => { const s = { skin: pick, gems: 0, total: 0, today: 0, pick: 0, owned: [pick, 'ball_pickaxe'] }; save(s); return view(s); },
    mine: async (ore) => { const s = load(); if (s.today >= BM_DAILY_CAP) throw new Error('YOU MINED 300 GEMS TODAY. THE MINE OPENS AGAIN AT MIDNIGHT'); s.gems += ORES[ore].gems; s.total += ORES[ore].gems; s.today += ORES[ore].gems; save(s); return view(s); },
    upgrade: async () => { const s = load(); const c = PICK_COSTS[s.pick]; if (s.gems < c) throw new Error(`NOT ENOUGH GEMS: YOU NEED ${c - s.gems} MORE`); s.gems -= c; s.pick += 1; save(s); return view(s); },
    buy: async (item) => {
      const s = load(); const tr = BM_TRADES.find((x) => x[0] === item); const price = tr ? tr[1] : item === 'armor_wood' ? ARMOR_PRICE : null;
      if (s.owned.includes(item)) throw new Error('YOU ALREADY OWN THAT');
      if (s.gems < price) throw new Error(`NOT ENOUGH GEMS: YOU NEED ${price - s.gems} MORE`);
      s.gems -= price; s.owned.push(item); save(s); return view(s);
    },
    owned: async () => new Set((load() || { owned: [] }).owned),
    race: async (secs, place, racers, course = 'bay') => {
      const s = load(); const paid = (s.races || 0) < RACE_DAILY;
      let g = paid ? raceGems(secs) : 0; const won = paid && place === 1 && racers >= 2 && course === 'bay';
      if (won) g += RACE_WIN_BONUS;
      s.gems += g; s.total += g; s.races = Math.min(RACE_DAILY, (s.races || 0) + 1);
      if (course === 'bay') s.best = Math.min(s.best ?? secs, secs);
      s.bests = { ...(s.bests || {}), [course]: Math.min((s.bests || {})[course] ?? secs, secs) };
      const unlocked = secs < RACE_UNLOCK_SECS && !s.owned.includes('ball_boat');
      if (unlocked) s.owned.push('ball_boat');
      save(s); return { gems: g, won, paid, unlocked, state: view(s) };
    },
    board: async (course = 'bay') => { const s = load(); const b = s && (course === 'bay' ? s.best : (s.bests || {})[course]); return b != null ? [{ name: profile.display_name || 'YOU', best: b }] : []; },
  };
}

// ------------------------------------------------------------------ the screen
export function mountBlockMine(root, { sb, configured, profile, onExit, onProfile }) {
  const api = makeApi(sb, configured, profile);
  const xm = xmasMenuOn();   // December: a snowy Christmas village
  root.innerHTML = `
    <div class="bm-wrap ${xm ? 'xmas' : ''}">
      <canvas class="bm-cv"></canvas>
      <div class="bm-hud">
        <div class="bm-stats">
          <b class="bm-gems"><i class="gem-ic"></i><span>0</span> GEMS</b>
          <span class="bm-pick"></span>
          <span class="bm-today"></span>
        </div>
        <div class="bm-title">${xm ? 'CHRISTMAS ' : ''}BLOCK MINE EVENT<span class="bm-sub"><span class="bm-ends"></span></span></div>
        <div class="bm-btns">
          <button class="btn small ghost bm-home" title="Back to the village">HOME</button>
          <button class="btn small ghost bm-help" title="How to play">?</button>
          <button class="btn small bm-exit">EXIT</button>
        </div>
      </div>
      <div class="bm-prompt hidden"></div>
      <div class="bm-msg"></div>
      <div class="bm-touch">
        <div class="bm-pad"><button data-k="left" aria-label="Walk left">◀</button><button data-k="right" aria-label="Walk right">▶</button></div>
        <div class="bm-pad"><button data-k="mine" aria-label="Mine">⛏</button><button data-k="up" aria-label="Jump or climb">▲</button><button data-k="down" aria-label="Dig down">▼</button></div>
      </div>
      <div class="bm-overlay hidden"></div>
    </div>`;
  const wrap = root.querySelector('.bm-wrap');
  const cv = root.querySelector('.bm-cv'), ctx = cv.getContext('2d');
  const painter = Object.assign(Object.create(Renderer.prototype), { x: ctx, toScreen: (x, y) => ({ sx: x, sy: y }) });
  const overlay = root.querySelector('.bm-overlay');
  const promptEl = root.querySelector('.bm-prompt');
  const msgEl = root.querySelector('.bm-msg');
  let alive = true;

  // state
  let st = null;              // bm_state()
  let owned = new Set();
  let armorOn = !!profile.armor_on;
  const world = makeWorld((Date.now() ^ (Math.random() * 1e9)) | 0);
  const seen = new Uint8Array(W * H);
  const tile = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? BEDROCK : world[y * W + x]);
  const solid = (x, y) => tile(x, y) !== AIR;
  const reveal = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H) seen[ny * W + nx] = 1; } };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (y <= GROUND || world[y * W + x] === AIR) reveal(x, y);
  const me = { x: SPAWN * T + 8, y: GROUND * T, vx: 0, vy: 0, f: 1, ground: false };
  const keys = {};
  let mining = null;          // { tx, ty, p }
  let mouse = null;           // { x, y, down } in screen pixels
  const parts = [], floats = [];
  const others = new Map();   // id -> { n, s, x, y, f, dx, dy, m, a, at }
  let zoom = 3, camX = 0, camY = 0, xmT = 0;

  const say = (text, ms = 2200) => { msgEl.textContent = text; msgEl.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => msgEl.classList.remove('on'), ms); };
  const daysLeft = () => Math.max(0, Math.ceil((BM_END - Date.now()) / 86400000));
  const hud = () => {
    if (!st) return;
    root.querySelector('.bm-gems span').textContent = String(st.gems);
    root.querySelector('.bm-pick').textContent = `${PICK_LEVELS[st.pick_level].name} PICKAXE`;
    root.querySelector('.bm-today').textContent = `TODAY ${st.gems_today}/${st.cap || BM_DAILY_CAP}`;
    root.querySelector('.bm-ends').textContent = `ENDS JAN 31 · ${daysLeft()} DAY${daysLeft() === 1 ? '' : 'S'} LEFT`;
  };

  // ---------------------------------------------------------------- overlays (pick a miner, traders, anvil, help)
  const previews = [];        // animated canvases inside the overlay
  let lobby = null, race = null, racing = false, raceListener = null, liveRace = false;
  let raceCourse = (() => { try { const c = localStorage.getItem('br-course'); return COURSES[c] ? c : 'bay'; } catch (_) { return 'bay'; } })();
  let chan = null, dropT = null;   // realtime channel: only while in the live race lobby / a live race
  const leaveLobby = () => { if (lobby) { lobby.leave(); lobby = null; } };
  const closeOverlay = () => { leaveLobby(); dropDockSoon(); overlay.classList.add('hidden'); overlay.innerHTML = ''; previews.length = 0; };
  const openOverlay = (html, { closable = true } = {}) => {
    overlay.innerHTML = `<div class="bm-box" role="dialog">${closable ? '<button class="bm-x" aria-label="Close">✕</button>' : ''}${html}</div>`;
    overlay.classList.remove('hidden');
    overlay.querySelector('.bm-x')?.addEventListener('click', closeOverlay);
    previews.length = 0;
    overlay.querySelectorAll('canvas[data-pv]').forEach((c) => previews.push({ c, kind: c.dataset.pv, item: c.dataset.item }));
  };
  const pv = (kind, item, w = 96, h = 96) => `<canvas data-pv="${kind}" data-item="${item}" width="${w}" height="${h}"></canvas>`;
  const drawPreviews = (t) => {
    for (const { c, kind, item } of previews) {
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      const p = Object.assign(Object.create(Renderer.prototype), { x: g, toScreen: (x, y) => ({ sx: x, sy: y }), time: t, capeWind: true });
      const s = c.width / 40;
      if (kind === 'skin') {
        g.setTransform(s, 0, 0, s, 0, 0);
        p.drawPlayer(20, 37, JERSEY_COLORS[item], Math.sin(t * 0.8) > 0 ? 1 : -1, true, t, 0, 0, 0, 0, 1, null);
      } else if (kind === 'armor') {
        g.setTransform(s, 0, 0, s, 0, 0);
        p.armor = 1 + (Number(item) || 0);
        p.drawPlayer(20, 37, JERSEY_COLORS[st && st.skin || 'bm_pip'], 1, true, t, 0, 0, 0, 0, 1, null);
      } else if (kind === 'ball') {
        g.setTransform(s * 1.6, 0, 0, s * 1.6, 0, 0);
        g.translate(12.5, 12.5 - Math.abs(Math.sin(t * 2.5)) * 3);
        if (item === 'pickaxe') { g.rotate(t * 2); drawPickaxeAt(g, Number(c.dataset.lvl) || 0); } else drawBmBall(g, item, t * 4, t);
      } else if (kind === 'pick') {
        g.setTransform(s * 1.6, 0, 0, s * 1.6, 0, 0);
        g.translate(12.5, 12.5); g.rotate(-0.7 + Math.sin(t * 3) * 0.15); drawPickaxeAt(g, Number(item));
      } else if (kind === 'cape') {
        g.setTransform(s, 0, 0, s, 0, 0);
        drawCapeBack(g, 20, 5, 22, 30, t, 0, item);
      }
    }
  };

  const pickMiner = () => {
    openOverlay(`
      <h2 class="bm-h">PICK YOUR MINER</h2>
      <p class="bm-p">IT'S FREE, AND IT'S WHO YOU PLAY AS IN THE EVENT. YOU ALSO GET THE <b>WOODEN PICKAXE</b> BALL (UPGRADE IT WITH GEMS). YOU CAN ONLY PICK ONCE!</p>
      <div class="bm-cards">${BM_STARTERS.map((k) => `
        <div class="bm-card big">${pv('skin', k, 140, 140)}<b>${HERO[k].name}</b><span>${STARTER_INFO[k]}</span>
          <button class="btn alt bm-pickme" data-k="${k}">PICK ${HERO[k].name.split(' ')[1]}</button></div>`).join('')}</div>
      <p class="err bm-err"></p>`, { closable: false });
    overlay.querySelectorAll('.bm-pickme').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm(`Play the event as ${HERO[b.dataset.k].name}? You can only pick once.`)) return;
      overlay.querySelectorAll('.bm-pickme').forEach((x) => { x.disabled = true; });
      try {
        st = await api.join(b.dataset.k);
        owned = await api.owned();
        hud(); closeOverlay();
        say(`YOU'RE ${HERO[st.skin].name}! GRAB YOUR PICKAXE AND HEAD RIGHT TO THE MINE ▶`, 4000);
        if (onProfile) onProfile();
      } catch (e) {
        overlay.querySelector('.bm-err').textContent = e.message;
        overlay.querySelectorAll('.bm-pickme').forEach((x) => { x.disabled = false; });
      }
    }));
  };

  const gemTag = (n) => `<span class="bm-price"><i class="gem-ic"></i>${n}</span>`;
  const skinTrader = () => {
    const card = ([item, price, rar]) => {
      const kind = item.startsWith('ball_') ? 'ball' : item.startsWith('cape_') ? 'cape' : 'skin';
      const key = kind === 'skin' ? item : item.slice(5);
      const have = owned.has(item);
      return `<div class="bm-card r-${rar.toLowerCase()} ${have ? 'owned' : ''}">
        <i class="bm-rar">${rar}</i>${pv(kind, key)}<b>${bmItemName(item)}</b>
        <span class="dim">${kind === 'skin' ? 'SKIN' : kind === 'ball' ? 'BALL' : 'CAPE'}</span>
        ${have ? '<span class="ok">✓ OWNED</span>' : `<button class="btn small alt bm-buy" data-item="${item}" data-price="${price}" ${st.gems < price ? 'disabled' : ''}>${gemTag(price)}</button>`}
      </div>`;
    };
    openOverlay(`
      <h2 class="bm-h">SKIN TRADER</h2>
      <p class="bm-p">"FINEST CAVE COSTUMES IN THE VILLAGE! PAY IN GEMS." · YOU HAVE ${gemTag(st.gems)}</p>
      <div class="bm-cards">${BM_TRADES.map(card).join('')}</div>
      <p class="dim tiny">EVERYTHING YOU BUY STAYS IN YOUR INVENTORY FOREVER. IN THE EVENT YOU ALWAYS PLAY AS ${HERO[st.skin].name}.</p>
      <p class="err bm-err"></p>`);
    wireBuy(skinTrader);
  };
  const armorTrader = () => {
    const have = owned.has('armor_wood');
    const lvl = st.armor_level || 0;
    openOverlay(`
      <h2 class="bm-h">ARMOR TRADER</h2>
      <p class="bm-p">"WOODEN ARMOR FITS OVER ANY SKIN. WIN GAMES AND IT TOUGHENS UP!" · YOU HAVE ${gemTag(st.gems)}</p>
      <div class="bm-cards">
        <div class="bm-card big ${have ? 'owned' : ''}">${pv('armor', have ? lvl : 0, 140, 140)}<b>${have ? ARMOR_LEVELS[lvl].name : 'WOODEN'} ARMOR</b>
          <span>HELMET, CHESTPLATE AND BOOTS OVER ANY SKIN IN YOUR GAMES.</span>
          ${have ? '<span class="ok">✓ OWNED · TURN IT ON OR OFF IN YOUR INVENTORY</span>'
            : `<button class="btn alt bm-buy" data-item="armor_wood" data-price="${ARMOR_PRICE}" ${st.gems < ARMOR_PRICE ? 'disabled' : ''}>${gemTag(ARMOR_PRICE)} · BUY</button>`}
        </div>
      </div>
      <div class="bm-track">${ARMOR_LEVELS.map((L, i) => `<span class="${have && i <= lvl ? 'done' : ''}"><i style="background:${L.blade}"></i>${L.name}</span>`).join('<b>›</b>')}</div>
      <p class="dim tiny">LIKE THE SWORD: EVERY ONLINE WIN AFTER YOU BUY IT UNLOCKS THE NEXT TIER. UPGRADE IT IN YOUR INVENTORY.</p>
      <p class="err bm-err"></p>`);
    wireBuy(armorTrader);
  };
  const anvil = () => {
    const lvl = st.pick_level, max = lvl >= 5;
    openOverlay(`
      <h2 class="bm-h">PICKAXE ANVIL</h2>
      <p class="bm-p">BETTER PICKAXES MINE FASTER. YOUR PICKAXE BALL IN GAMES UPGRADES TOO! · YOU HAVE ${gemTag(st.gems)}</p>
      <div class="bm-cards">
        <div class="bm-card big">${pv('pick', lvl, 120, 120)}<b>${PICK_LEVELS[lvl].name} PICKAXE</b><span>MINES ${PICK_SPEED[lvl]}× AS FAST AS WOOD</span></div>
        ${max ? '' : `<div class="bm-card big next">${pv('pick', lvl + 1, 120, 120)}<b>${PICK_LEVELS[lvl + 1].name} PICKAXE</b><span>MINES ${PICK_SPEED[lvl + 1]}× AS FAST</span>
          <button class="btn alt bm-up" ${st.gems < PICK_COSTS[lvl] ? 'disabled' : ''}>${gemTag(PICK_COSTS[lvl])} · UPGRADE</button></div>`}
      </div>
      <div class="bm-track">${PICK_LEVELS.map((L, i) => `<span class="${i <= lvl ? 'done' : ''}"><i style="background:${L.blade}"></i>${L.name}${i ? ` ${PICK_COSTS[i - 1]}` : ''}</span>`).join('<b>›</b>')}</div>
      ${max ? '<p class="ok">YOUR PICKAXE IS MAXED OUT: DIAMOND!</p>' : ''}
      <p class="err bm-err"></p>`);
    overlay.querySelector('.bm-up')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { st = await api.upgrade(); hud(); say(`⛏ ${PICK_LEVELS[st.pick_level].name} PICKAXE!`); anvil(); if (onProfile) onProfile(); }
      catch (err) { overlay.querySelector('.bm-err').textContent = err.message; e.target.disabled = false; }
    });
  };
  const wireBuy = (reopen) => {
    overlay.querySelectorAll('.bm-buy').forEach((b) => b.addEventListener('click', async () => {
      const item = b.dataset.item;
      if (!confirm(`Buy ${bmItemName(item)} for ${b.dataset.price} gems?`)) return;
      b.disabled = true;
      try {
        st = await api.buy(item); owned.add(item); hud();
        if (item === 'armor_wood') armorOn = true;
        say(`YOU GOT ${bmItemName(item)}! IT'S IN YOUR INVENTORY.`);
        if (onProfile) onProfile();
        reopen();
      } catch (e) { overlay.querySelector('.bm-err').textContent = e.message; b.disabled = false; }
    }));
  };
  // ---------------------------------------------------------------- ACACIA BOAT race (the dock)
  const net = configured ? {
    send: (p) => { if (chan) chan.send({ type: 'broadcast', event: 'race', payload: p }).catch(() => {}); },
    listen: (fn) => { raceListener = fn; },
  } : null;
  const startRace = (live) => {
    leaveLobby();
    liveRace = !!live;
    if (!live) dropDockSoon();   // solo time trial: nobody else needs to hear you
    overlay.classList.add('hidden'); overlay.innerHTML = ''; previews.length = 0;
    for (const k in keys) keys[k] = false;
    racing = true;
    const course = live ? 'bay' : raceCourse;
    race = mountBoatRace(wrap, {
      profile, skin: st.skin, net, live, course,
      finish: async (secs, place, racers) => {
        const res = await api.race(secs, place, racers, course);
        if (res.state) { st = res.state; hud(); }
        if (res.unlocked) { owned.add('ball_boat'); if (onProfile) onProfile(); }
        return res;
      },
      onExit: () => { racing = false; race = null; liveRace = false; dropDockSoon(); dock(); },
      onAgain: () => { race = null; startRace(null); },
    });
  };
  const dock = async () => {
    const bests = { ...(st.race_bests || {}), ...(st.race_best != null ? { bay: st.race_best } : {}) };
    const best = bests[raceCourse] != null ? Number(bests[raceCourse]) : null;
    const today = st.races_today || 0;
    const hasBall = owned.has('ball_boat');
    const courseCards = COURSE_IDS.map((id) => {
      const c = COURSES[id], b = bests[id] != null ? Number(bests[id]) : null;
      return `<button class="br-course ${id === raceCourse ? 'on' : ''}" data-course="${id}">
        <canvas class="br-map" data-map="${id}" width="150" height="104"></canvas>
        <b>${c.name}</b><span>${c.tag}</span><span class="br-cbest">BEST: ${raceTime(b)}</span></button>`;
    }).join('');
    openOverlay(`
      <h2 class="bm-h br-dock-h">ACACIA DOCK · BOAT RACE</h2>
      <p class="bm-p">ROW AN ACACIA BOAT THROUGH THE BUOY GATES! TAP THE LEFT AND RIGHT PADDLE ONE AFTER THE OTHER IN A STEADY RHYTHM TO GO FAST. PADDLE ONE SIDE TWICE TO TURN. DODGE THE ROCKS.
      GOLD RINGS = BOOST · SEAWEED SLOWS YOU · STREAKS IN THE WATER = A CURRENT PUSHING YOU. SOLO RACES SHOW A GHOST OF YOUR BEST RUN.</p>
      <h3 class="bm-h small">PICK A COURSE</h3>
      <div class="br-courses">${courseCards}</div>
      <div class="bm-cards">
        <div class="bm-card big ${hasBall ? 'owned' : ''}">${pv('ball', 'boat', 110, 110)}<b>ACACIA BOAT BALL</b>
          <span>${hasBall ? '<span class="ok">✓ UNLOCKED · PICK IT IN YOUR INVENTORY</span>' : `FINISH UNDER ${RACE_UNLOCK_SECS} SECONDS TO GET IT FREE`}</span></div>
        <div class="bm-card big br-stats">
          <b>${COURSES[raceCourse].name}: ${raceTime(best)}</b>
          <span>PAID RACES TODAY: ${today}/${RACE_DAILY}</span>
          <span class="dim">GEMS: 10 AT 40s OR FASTER, DOWN TO 3 AT 90s. WIN A LIVE RACE: +${RACE_WIN_BONUS}.</span>
          <button class="btn alt br-solo">SOLO: ${COURSES[raceCourse].name}</button>
          <button class="btn br-live" ${net ? '' : 'disabled title="Live races need online mode"'}>JOIN LIVE RACE</button>
          <span class="dim tiny">LIVE RACES ARE ALWAYS ON ACACIA BAY</span>
          ${net ? '' : '<span class="dim tiny">LIVE RACES NEED ONLINE MODE</span>'}
        </div>
      </div>
      <div class="br-lobby hidden"></div>
      <h3 class="bm-h small">TOP 10 FASTEST · ${COURSES[raceCourse].name}</h3>
      <ol class="br-board"><li class="dim">LOADING...</li></ol>
      <p class="err bm-err"></p>`);
    overlay.querySelector('.br-solo').onclick = () => startRace(null);
    overlay.querySelectorAll('[data-course]').forEach((b) => { b.onclick = () => { if (lobby) return; raceCourse = b.dataset.course; try { localStorage.setItem('br-course', raceCourse); } catch (_) { /* */ } dock(); }; });
    overlay.querySelectorAll('[data-map]').forEach((cvs) => drawCourseMap(cvs, COURSES[cvs.dataset.map]));
    const lob = overlay.querySelector('.br-lobby');
    overlay.querySelector('.br-live').onclick = (e) => {
      if (!net || lobby) return;
      e.target.disabled = true;
      lob.classList.remove('hidden');
      joinDock();
      lobby = createLobby(net, { id: profile.id, n: profile.display_name || 'PLAYER', s: st.skin }, {
        onUpdate: ({ list, cd }) => {
          if (!lob.isConnected) return;
          lob.innerHTML = `<b>${list.length < 2 ? `WAITING FOR PLAYERS (${list.length}/4)...` : cd != null ? `RACE STARTS IN ${cd}s (${list.length}/4)` : `${list.length}/4 READY`}</b>
            <div class="br-lobby-list">${list.map((m) => `<span class="${m.id === profile.id ? 'me' : ''}">⛵ ${esc(m.n)}</span>`).join('')}</div>
            <button class="btn small ghost br-leave-lobby">LEAVE LOBBY</button>`;
          lob.querySelector('.br-leave-lobby').onclick = () => { leaveLobby(); dropDockSoon(); dock(); };
        },
        onStart: (live) => startRace(live),
      });
    };
    try {
      const rows = await api.board(raceCourse);
      const ol = overlay.querySelector('.br-board');
      if (ol) ol.innerHTML = rows.length ? rows.map((x) => `<li><span>${esc(x.name)}</span><b>${raceTime(Number(x.best))}</b></li>`).join('') : '<li class="dim">NO TIMES YET. BE THE FIRST!</li>';
    } catch (e) { const ol = overlay.querySelector('.br-board'); if (ol) ol.innerHTML = `<li class="err">${esc(e.message)}</li>`; }
  };

  const help = () => openOverlay(`
    <h2 class="bm-h">HOW TO PLAY</h2>
    <ul class="bm-help-list">
      <li><b>WALK</b> A/D OR ◀ ▶ · <b>JUMP / CLIMB</b> W, SPACE OR ▲ (HOLD IT NEXT TO A WALL TO CLIMB)</li>
      <li><b>MINE</b> HOLD THE MOUSE (OR YOUR FINGER) ON A BLOCK NEXT TO YOU, OR HOLD F / ⛏. HOLD S / ▼ TO DIG DOWN.</li>
      <li><b>ORES</b> <span class="ore-c">COAL 1</span> · <span class="ore-cu">COPPER 2</span> · <span class="ore-fe">IRON 3</span> · <span class="ore-au">GOLD 4</span> · <span class="ore-di">DIAMOND 5</span> GEMS. THE DEEPER YOU GO, THE BETTER (AND RARER) THE ORES.</li>
      <li><b>TALK</b> WALK UP TO A TRADER OR THE ANVIL AND PRESS E (OR TAP THEM).</li>
      <li><b>BOAT RACE</b> THE ACACIA DOCK NEXT TO THE VILLAGE: RACE FOR GEMS (${RACE_DAILY} PAID RACES A DAY), AND FINISH UNDER ${RACE_UNLOCK_SECS}s FOR THE FREE ACACIA BOAT BALL.</li>
      <li><b>HOME</b> TAKES YOU BACK UP TO THE VILLAGE. UP TO ${BM_DAILY_CAP} GEMS A DAY.</li>
      <li>OTHER PLAYERS IN THE EVENT WALK AROUND TOO. EVERYONE DIGS THEIR OWN MINE.</li>
    </ul>`);

  // ---------------------------------------------------------------- input
  const KEYMAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ' ': 'up',
    ArrowDown: 'down', s: 'down', S: 'down', f: 'mine', F: 'mine', e: 'talk', E: 'talk', Enter: 'talk' };
  const onKey = (down) => (e) => {
    if (racing) return;
    if (!overlay.classList.contains('hidden')) { if (down && e.key === 'Escape') closeOverlay(); return; }
    const k = KEYMAP[e.key];
    if (!k) return;
    e.preventDefault();
    if (k === 'talk') { if (down) talk(); return; }
    keys[k] = down;
  };
  const kd = onKey(true), ku = onKey(false);
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  const blur = () => { for (const k in keys) keys[k] = false; if (mouse) mouse.down = false; };
  window.addEventListener('blur', blur);
  root.querySelectorAll('.bm-touch button').forEach((b) => {
    const k = b.dataset.k;
    const on = (e) => { e.preventDefault(); keys[k] = true; b.classList.add('on'); };
    const off = (e) => { e.preventDefault(); keys[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
  });
  const toWorld = (sx, sy) => ({ x: sx / zoom + camX, y: sy / zoom + camY });
  const ptr = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height) }; };
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    mouse = { ...ptr(e), down: true };
    cv.setPointerCapture?.(e.pointerId);
    // tapping a trader or the anvil talks to it
    const w = toWorld(mouse.x, mouse.y);
    const spot = spotAt(w.x, w.y);
    if (spot && Math.abs(me.x - w.x) < 3 * T) { mouse.down = false; openSpot(spot); }
  });
  cv.addEventListener('pointermove', (e) => { if (mouse) Object.assign(mouse, ptr(e)); else mouse = { ...ptr(e), down: false }; });
  const up = () => { if (mouse) mouse.down = false; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());

  const SPOTS = [
    { k: 'skins', x: SKIN_TRADER, name: 'SKIN TRADER', open: () => skinTrader() },
    { k: 'armor', x: ARMOR_TRADER, name: 'ARMOR TRADER', open: () => armorTrader() },
    { k: 'anvil', x: ANVIL, name: 'PICKAXE ANVIL', open: () => anvil() },
    { k: 'dock', x: DOCK, name: 'ACACIA DOCK · BOAT RACE', open: () => dock() },
  ];
  const spotAt = (wx, wy) => SPOTS.find((s) => Math.abs(wx - (s.x * T + 8)) < 14 && wy > GROUND * T - 36 && wy < GROUND * T + 2);
  const nearSpot = () => (me.y <= GROUND * T + 1 && me.y > GROUND * T - 40 ? SPOTS.find((s) => Math.abs(me.x - (s.x * T + 8)) < 1.6 * T) : null);
  const openSpot = (s) => { if (st) s.open(); };
  const talk = () => { const s = nearSpot(); if (s) openSpot(s); };
  root.querySelector('.bm-home').onclick = () => { me.x = SPAWN * T + 8; me.y = GROUND * T; me.vx = me.vy = 0; say('BACK IN THE VILLAGE'); };
  root.querySelector('.bm-help').onclick = help;
  root.querySelector('.bm-exit').onclick = () => onExit();

  // ---------------------------------------------------------------- mining + server sync
  const queue = [];
  let pumping = false;
  const pump = async () => {
    if (pumping) return;
    pumping = true;
    while (queue.length && alive) {
      const ore = queue.shift();
      try { st = await api.mine(ore); hud(); }
      catch (e) { say(/TOO FAST/.test(e.message) ? 'TOO FAST! THAT ORE DIDN\'T COUNT' : e.message, 3500); }
    }
    pumping = false;
  };
  const breakTile = (tx, ty) => {
    const v = tile(tx, ty);
    world[ty * W + tx] = AIR;
    reveal(tx, ty);
    const col = ORE_OF[v] ? ORES[ORE_OF[v]].fleck : v === STONE ? '#8a8a8a' : '#7a5232';
    for (let i = 0; i < 8; i++) parts.push({ x: tx * T + 8, y: ty * T + 8, vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 90, c: i % 2 ? col : '#6a6a6a', life: 0.6 });
    if (ORE_OF[v]) {
      const ore = ORE_OF[v];
      floats.push({ x: tx * T + 8, y: ty * T, text: `+${ORES[ore].gems}`, c: ORES[ore].fleck, life: 1.2 });
      queue.push(ore); pump();
    }
  };
  const canMine = (tx, ty) => {
    const v = tile(tx, ty);
    if (v === AIR || v === BEDROCK || v === PATH || !seen[ty * W + tx]) return false;
    const cx = tx * T + 8, cy = ty * T + 8;
    return Math.hypot(cx - me.x, cy - (me.y - 15)) <= REACH;
  };
  const keyTarget = () => {
    const fx = Math.floor(me.x / T), fy = Math.floor((me.y - 1) / T);
    if (keys.down) return { tx: fx, ty: fy + 1 };
    if (keys.up && keys.mine) return { tx: fx, ty: fy - 2 };
    const nx = Math.floor((me.x + me.f * 8) / T);
    if (solid(nx, fy)) return { tx: nx, ty: fy };
    return { tx: nx, ty: fy - 1 };
  };

  // ---------------------------------------------------------------- physics
  const PW = 5, PH = 28;
  const hits = (x, y) => {
    const x0 = Math.floor((x - PW) / T), x1 = Math.floor((x + PW - 0.01) / T);
    const y0 = Math.floor((y - PH) / T), y1 = Math.floor((y - 0.01) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solid(tx, ty)) return true;
    return false;
  };
  const step = (dt) => {
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    me.vx = dir * 82;
    if (dir) me.f = dir;
    const wallL = hits(me.x - 2, me.y - 1), wallR = hits(me.x + 2, me.y - 1);
    const climbing = keys.up && !me.ground && (wallL || wallR);
    if (keys.up && me.ground) { me.vy = -215; me.ground = false; }
    else if (climbing) me.vy = -72;
    else me.vy = Math.min(420, me.vy + 900 * dt);
    // x
    const nx = me.x + me.vx * dt;
    if (!hits(nx, me.y)) me.x = nx;
    else if (me.ground && dir && !keys.mine && !(mouse && mouse.down) && !hits(nx, me.y - T) && !hits(me.x, me.y - T)) { me.x = nx; me.y -= T; } // walk up a 1-block step
    // y
    const ny = me.y + me.vy * dt;
    if (!hits(me.x, ny)) { me.y = ny; me.ground = false; }
    else {
      if (me.vy > 0) { me.y = Math.floor(ny / T) * T; me.ground = true; }
      else me.y = Math.floor((ny - PH) / T) * T + T + PH;
      me.vy = 0;
    }
    if (!hits(me.x, me.y + 1)) me.ground = false; else if (me.vy >= 0) me.ground = true;
    me.x = Math.max(T + PW, Math.min((W - 1) * T - PW, me.x));
    // mining: mouse/finger held on a block, or the mine key
    let target = null;
    if (mouse && mouse.down) { const w = toWorld(mouse.x, mouse.y); target = { tx: Math.floor(w.x / T), ty: Math.floor(w.y / T) }; }
    else if (keys.mine || (keys.down && me.ground)) target = keyTarget();
    if (target && st && canMine(target.tx, target.ty)) {
      if (!mining || mining.tx !== target.tx || mining.ty !== target.ty) mining = { tx: target.tx, ty: target.ty, p: 0 };
      mining.p += dt / breakSecs(tile(target.tx, target.ty), st.pick_level);
      if (target.tx * T + 8 > me.x + 4) me.f = 1; else if (target.tx * T + 8 < me.x - 4) me.f = -1;
      if (mining.p >= 1) { breakTile(mining.tx, mining.ty); mining = null; }
    } else mining = null;
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; p.life -= dt; }
    for (const f of floats) { f.y -= 20 * dt; f.life -= dt; }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life <= 0) parts.splice(i, 1);
    for (let i = floats.length - 1; i >= 0; i--) if (floats[i].life <= 0) floats.splice(i, 1);
    for (const o of others.values()) { o.dx += (o.x - o.dx) * Math.min(1, dt * 10); o.dy += (o.y - o.dy) * Math.min(1, dt * 10); }
  };

  // ---------------------------------------------------------------- drawing
  const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const drawTile = (x, y, v, t) => {
    const X = x * T, Y = y * T, n = hash(x, y);
    if (!seen[y * W + x]) { r(X, Y, T, T, '#141418'); if (n > 0.8) r(X + 5, Y + 7, 2, 2, '#1c1c22'); return; }
    if (v === GRASS && xm) { r(X, Y, T, T, '#7a5232'); r(X, Y, T, 5, '#f4f8ff'); r(X, Y + 5, T, 1, '#b9d3ea'); r(X + (n * 12) | 0, Y + 6, 2, 2, '#f4f8ff'); r(X + 3, Y + 9, 2, 2, '#6b4529'); return; }
    if (v === GRASS) { r(X, Y, T, T, '#7a5232'); r(X, Y, T, 5, '#4fae3a'); r(X + (n * 12) | 0, Y + 5, 2, 2, '#4fae3a'); r(X + 3, Y + 9, 2, 2, '#6b4529'); return; }
    if (v === DIRT) { r(X, Y, T, T, '#7a5232'); r(X + (n * 12) | 0, Y + 3, 2, 2, '#6b4529'); r(X + 9, Y + ((n * 10) | 0) + 3, 2, 2, '#8d623d'); return; }
    if (v === PATH) { r(X, Y, T, T, '#8a8478'); r(X, Y, 8, 8, '#9a9488'); r(X + 8, Y + 8, 8, 8, '#9a9488'); r(X, Y + 7, T, 1, '#6e695f'); r(X + 7, Y, 1, T, '#6e695f'); return; }
    if (v === BEDROCK) { r(X, Y, T, T, '#2a2a2e'); r(X + 2, Y + 3, 5, 4, '#1a1a1d'); r(X + 9, Y + 9, 5, 4, '#3a3a40'); return; }
    // stone (and ores sit in stone)
    r(X, Y, T, T, '#7d7d82');
    r(X + ((n * 11) | 0), Y + 2, 4, 2, '#6e6e73'); r(X + 2, Y + 9 + ((n * 4) | 0), 3, 2, '#8c8c91'); r(X + 10, Y + 11, 3, 2, '#6e6e73');
    if (ORE_OF[v]) {
      const c = ORES[ORE_OF[v]].fleck;
      r(X + 3, Y + 3, 3, 3, c); r(X + 10, Y + 4, 3, 2, c); r(X + 6, Y + 9, 3, 3, c); r(X + 11, Y + 11, 2, 2, c);
      if (v === DIAMOND || v === GOLD) { if (Math.sin(t * 4 + x * 3 + y) > 0.7) r(X + 4, Y + 3, 1, 1, '#ffffff'); }
    }
  };
  const house = (x, w, h, wall, roof) => {
    const X = x * T, Y = GROUND * T;
    r(X, Y - h, w, h, wall); r(X, Y - h, w, 2, '#00000022');
    for (let i = 0; i < h; i += 6) r(X, Y - h + i, w, 1, '#0000001c');          // planks
    r(X - 4, Y - h - 4, w + 8, 4, roof);                                         // roof
    for (let i = 0; i < w / 2 + 4; i += 2) r(X - 4 + i, Y - h - 4 - i / 2, w + 8 - i * 2, 2, roof);
    r(X + w / 2 - 5, Y - 18, 10, 18, '#4a3018'); r(X + w / 2 + 2, Y - 10, 2, 2, '#ffd23f'); // door
    r(X + 4, Y - h + 8, 8, 8, '#ffe9a0'); r(X + w - 12, Y - h + 8, 8, 8, '#ffe9a0');        // windows
    r(X + 7, Y - h + 8, 2, 8, '#4a3018'); r(X + w - 9, Y - h + 8, 2, 8, '#4a3018');
    if (xm) {
      // snow on every step of the roof, a wreath on the door and a string of lights under the roof
      for (let i = 0; i < w / 2 + 4; i += 2) r(X - 4 + i, Y - h - 5 - i / 2, w + 8 - i * 2, 1, '#ffffff');
      r(X - 5, Y - h - 5, w + 10, 2, '#ffffff');
      r(X + w / 2 - 3, Y - 16, 6, 6, '#1f9d4a'); r(X + w / 2 - 1, Y - 14, 2, 2, '#4a3018'); r(X + w / 2 - 1, Y - 11, 2, 2, '#e53935');
      const cols = ['#e53935', '#ffd54f', '#43d36b', '#42a5f5'];
      for (let i = 0, k = 0; i <= w; i += 6, k++) {
        const on = Math.sin(xmT * 5 + k * 1.7) > -0.3;
        r(X + i - 1, Y - h + 1 + (k % 2), 2, 3, on ? cols[k % 4] : '#3a3a3a');
      }
    }
  };
  const tree = (x, star = false) => {
    const X = x * T, Y = GROUND * T;
    if (!xm) { r(X + 6, Y - 22, 4, 22, '#6b4529'); r(X - 4, Y - 40, 24, 20, '#3f8f3a'); r(X, Y - 46, 16, 8, '#4fae3a'); r(X - 2, Y - 34, 6, 4, '#2f7a2a'); return; }
    // a snowy pine with ornaments (the middle one has a star)
    r(X + 6, Y - 8, 4, 8, '#6b4529');
    [[-6, 28, 12], [-3, 22, 20], [0, 16, 28], [3, 10, 36]].forEach(([dx, w, up]) => { r(X + 8 - w / 2, Y - up, w, 8, '#1f7a3a'); r(X + 8 - w / 2, Y - up, w, 2, '#ffffff'); });
    const orn = [[1, -14, '#e53935'], [12, -16, '#ffd54f'], [5, -22, '#42a5f5'], [10, -28, '#e53935'], [6, -33, '#ffd54f']];
    for (const [ox, oy, c] of orn) r(X + ox, Y + oy, 2, 2, c);
    if (star) { const g = Math.sin(xmT * 3) > 0 ? '#fff3a0' : '#ffd54f'; r(X + 7, Y - 42, 2, 6, g); r(X + 5, Y - 40, 6, 2, g); }
  };
  const snowman = (x) => {
    const X = x * T + 8, Y = GROUND * T;
    r(X - 7, Y - 12, 14, 12, '#ffffff'); r(X - 5, Y - 21, 10, 9, '#ffffff'); r(X - 7, Y - 2, 14, 2, '#d9e6f2');
    r(X - 2, Y - 18, 1, 1, '#111'); r(X + 2, Y - 18, 1, 1, '#111'); r(X, Y - 16, 3, 1, '#ff8a00');      // eyes + carrot
    r(X - 5, Y - 13, 10, 2, '#e53935'); r(X + 3, Y - 13, 2, 5, '#e53935');                          // scarf
    r(X - 1, Y - 9, 1, 1, '#111'); r(X - 1, Y - 6, 1, 1, '#111');                                  // buttons
    r(X - 5, Y - 23, 10, 2, '#222'); r(X - 3, Y - 29, 6, 6, '#222');                               // top hat
    r(X - 12, Y - 14, 6, 1, '#6b4529'); r(X + 6, Y - 14, 6, 1, '#6b4529');                         // stick arms
  };
  const npc = (x, kind, t) => {
    const X = x * T + 8, Y = GROUND * T, bob = Math.sin(t * 2 + x) > 0 ? 0 : 1;
    const skin = '#c68e64';
    // stall behind them
    const awn = kind === 'skins' ? ['#9b5cff', '#f2f2f2'] : ['#c0392b', '#f2c21b'];
    r(X - 22, Y - 40, 44, 3, '#4a3018'); r(X - 22, Y - 37, 2, 37, '#4a3018'); r(X + 20, Y - 37, 2, 37, '#4a3018');
    for (let i = 0; i < 6; i++) r(X - 22 + i * 7.3, Y - 46, 7.3, 6, xm ? (i % 2 ? '#ffffff' : '#e53935') : awn[i % 2]);
    if (xm) r(X - 23, Y - 48, 46, 2, '#ffffff');                                     // snow on the awning
    r(X - 22, Y - 14, 44, 3, '#6b4529');                                           // counter
    if (kind === 'skins') {
      // tailor: purple robe, tall hat with a feather, measuring tape around the neck
      r(X - 6, Y - 20 + bob, 12, 18, '#6a3aa8'); r(X - 6, Y - 4, 12, 4, '#3a2a4a');
      r(X - 4, Y - 18 + bob, 1, 12, '#ffd23f'); r(X + 3, Y - 18 + bob, 1, 12, '#ffd23f');   // tape
      r(X - 5, Y - 30 + bob, 10, 10, skin); r(X - 2, Y - 26 + bob, 1, 1, '#111'); r(X + 2, Y - 26 + bob, 1, 1, '#111');
      r(X - 2, Y - 22 + bob, 4, 1, '#7a3b2a');
      r(X - 6, Y - 32 + bob, 12, 3, '#3a2a4a'); r(X - 4, Y - 40 + bob, 8, 8, '#3a2a4a'); r(X + 3, Y - 44 + bob, 2, 6, '#ff6fa3'); // hat + feather
    } else {
      // blacksmith: leather apron, gray beard, holding a hammer
      r(X - 6, Y - 20 + bob, 12, 18, '#5a6a7a'); r(X - 4, Y - 18 + bob, 8, 16, '#7a4a2a'); r(X - 6, Y - 4, 12, 4, '#2a2a2a');
      r(X - 5, Y - 30 + bob, 10, 10, skin); r(X - 5, Y - 24 + bob, 10, 5, '#b8b8b8');      // beard
      r(X - 2, Y - 27 + bob, 1, 1, '#111'); r(X + 2, Y - 27 + bob, 1, 1, '#111');
      r(X - 5, Y - 31 + bob, 10, 2, '#6b4529');                                         // headband
      r(X + 7, Y - 22 + bob, 2, 10, '#6b4529'); r(X + 5, Y - 24 + bob, 6, 4, '#8a8a8a'); // hammer
    }
  };
  const anvilArt = (x) => { const X = x * T, Y = GROUND * T; r(X + 1, Y - 12, 14, 4, '#3a3a40'); r(X + 4, Y - 8, 8, 4, '#2a2a2e'); r(X + 2, Y - 4, 12, 4, '#3a3a40'); r(X + 2, Y - 12, 10, 1, '#6a6a70'); };
  const dockArt = (t) => {
    const Y = GROUND * T, X = 262;
    r(X, Y, 42, 6, '#2f7fc4'); r(X + ((t * 8) % 30), Y + 1, 8, 1, '#7cc4ff'); r(X + ((t * 8 + 15) % 30), Y + 3, 6, 1, '#7cc4ff');  // water
    r(X - 4, Y - 3, 16, 3, '#8a5a32'); r(X - 2, Y, 2, 6, '#6b4529'); r(X + 8, Y, 2, 6, '#6b4529');                          // dock planks
    const bob = Math.sin(t * 2) > 0 ? 0 : 1;
    r(X + 15, Y - 4 + bob, 24, 3, '#c2602c'); r(X + 17, Y - 1 + bob, 20, 2, '#9e4a20'); r(X + 13, Y - 6 + bob, 3, 3, '#c2602c'); r(X + 38, Y - 6 + bob, 3, 3, '#c2602c'); // boat
    r(X + 15, Y - 4 + bob, 24, 1, '#e08a4e'); r(X + 22, Y - 9 + bob, 1, 6, '#8a6a4a'); r(X + 21, Y - 10 + bob, 3, 2, '#d9a066');   // shine + paddle
  };
  const sign = (x, text) => { const X = x * T, Y = GROUND * T; r(X + 7, Y - 18, 2, 18, '#6b4529'); r(X - 4, Y - 26, 24, 10, '#8d623d'); painter.text(text, X + 8, Y - 18, 6, '#fff3c2'); };
  const drawMiner = (x, y, skin, f, moving, t, armor, swing) => {
    painter.time = t; painter.armor = armor || 0; painter.cape = false;
    painter.drawPlayer(x, y, JERSEY_COLORS[skin] || JERSEY_COLORS.bm_pip, f, moving, t, 0, 0, 0, 0, 1, null);
    painter.armor = 0;
    // the pickaxe in hand (swings while mining)
    ctx.save();
    ctx.translate(x + f * 8, y - 13);
    ctx.scale(f, 1);
    ctx.rotate(swing ? -1.4 + Math.abs(Math.sin(t * 14)) * 1.6 : -1.2);
    ctx.scale(0.7, 0.7);
    drawPickaxeAt(ctx, st ? st.pick_level : 0);
    ctx.restore();
  };

  let last = performance.now(), t0 = last;
  const frame = (now) => {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = (now - t0) / 1000;
    // canvas size
    const cw = cv.clientWidth, ch = cv.clientHeight;
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    zoom = Math.max(2, Math.round(Math.min(ch / (12.5 * T), cw / (14 * T))));   // whole numbers keep the tiles seamless
    if (overlay.classList.contains('hidden') && st && !racing) step(dt);
    const vw = cv.width / zoom, vh = cv.height / zoom;
    camX = Math.max(0, Math.min(W * T - vw, me.x - vw / 2));
    camY = Math.max(0, Math.min(H * T - vh, me.y - 16 - vh / 2));
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    xmT = t;
    // sky (a wintry evening blue in December)
    const sky = ctx.createLinearGradient(0, 0, 0, cv.height);
    if (xm) { sky.addColorStop(0, '#24407a'); sky.addColorStop(1, '#9ec0e6'); } else { sky.addColorStop(0, '#5fb3ff'); sky.addColorStop(1, '#bfe6ff'); }
    ctx.fillStyle = sky; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(zoom, 0, 0, zoom, -Math.round(camX * zoom), -Math.round(camY * zoom));
    // sun, clouds and hills (slower = farther away)
    r(camX * 0.9 + vw - 60, 40, 22, 22, '#fff3a0');
    for (let i = 0; i < 6; i++) { const cx = ((i * 197 + t * 6) % (W * T + 200)) - 100 + camX * 0.6; r(cx, 30 + (i % 3) * 22, 40, 10, '#ffffff'); r(cx + 8, 24 + (i % 3) * 22, 22, 8, '#ffffff'); }
    for (let i = 0; i < 14; i++) { const hx = i * 90 + camX * 0.5 - 60; r(hx, GROUND * T - 40 - (i % 3) * 14, 100, 60 + (i % 3) * 14, xm ? (i % 2 ? '#e3eef8' : '#d2e2f1') : '#8fd18a'); }
    // village (behind the tiles' top edge)
    house(2, 64, 50, '#b48a5a', '#8a3a2a'); tree(7); house(13, 48, 44, '#c9a46a', '#3a5a8a'); tree(19, true); house(29, 56, 48, '#a87a4a', '#5a7a3a'); tree(34);
    if (xm) snowman(11);
    npc(SKIN_TRADER, 'skins', t); npc(ARMOR_TRADER, 'armor', t); anvilArt(ANVIL);
    sign(VILLAGE_END, 'MINE ▼');
    dockArt(t); sign(16, 'RACE');
    // tiles in view
    const x0 = Math.max(0, Math.floor(camX / T)), x1 = Math.min(W - 1, Math.ceil((camX + vw) / T));
    const y0 = Math.max(0, Math.floor(camY / T)), y1 = Math.min(H - 1, Math.ceil((camY + vh) / T));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const v = world[y * W + x];
      if (v === AIR) { if (y > GROUND) { r(x * T, y * T, T, T, '#3a3530'); if (hash(x, y) > 0.7) r(x * T + 4, y * T + 6, 3, 2, '#332e29'); } continue; }
      drawTile(x, y, v, t);
    }
    // the block you're mining: outline + cracks
    if (mouse && st && !mining) { const w = toWorld(mouse.x, mouse.y), tx = Math.floor(w.x / T), ty = Math.floor(w.y / T); if (canMine(tx, ty)) { ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(tx * T + 0.5, ty * T + 0.5, T - 1, T - 1); } }
    if (mining) {
      const X = mining.tx * T, Y = mining.ty * T, n = Math.floor(mining.p * 5);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(X + 0.5, Y + 0.5, T - 1, T - 1);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      for (let i = 0; i < n; i++) { ctx.fillRect(X + 2 + ((i * 5) % 12), Y + 3 + ((i * 7) % 10), 5 - (i % 2) * 2, 1); ctx.fillRect(X + 6 + ((i * 3) % 7), Y + 2 + ((i * 5) % 12), 1, 4); }
    }
    // other players (faded if they're inside rock in your copy of the mine)
    for (const o of others.values()) {
      const inside = solid(Math.floor(o.dx / T), Math.floor((o.dy - 8) / T));
      ctx.globalAlpha = inside ? 0.45 : 1;
      painter.time = t; painter.armor = o.a || 0;
      painter.drawPlayer(o.dx, o.dy, JERSEY_COLORS[o.s] || JERSEY_COLORS.bm_pip, o.f || 1, Math.abs(o.x - o.dx) > 0.5, t, 0, 0, 0, 0, 1, null);
      painter.armor = 0;
      ctx.globalAlpha = 1;
    }
    if (st) drawMiner(me.x, me.y, st.skin, me.f, Math.abs(me.vx) > 1, t, armorOn && owned.has('armor_wood') ? 1 + (st.armor_level || 0) : 0, !!mining);
    for (const p of parts) r(p.x, p.y, 2, 2, p.c);
    // falling snow above ground (fades out as you dig down)
    if (xm && me.y / T - GROUND < 4) {
      ctx.globalAlpha = Math.max(0, Math.min(1, 1 - (me.y / T - GROUND) / 4));
      for (let i = 0; i < 90; i++) {
        const sp = 10 + (i % 5) * 4, fx = camX + ((i * 73.7 + Math.sin(t * 0.8 + i) * 6) % vw + vw) % vw, fy = camY + ((i * 41.3 + t * sp) % vh);
        if (fy < GROUND * T) r(Math.round(fx), Math.round(fy), i % 3 ? 1 : 2, i % 3 ? 1 : 2, '#ffffff');
      }
      ctx.globalAlpha = 1;
    }
    // darkness deeper down, with a light around you
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const depth = me.y / T - GROUND;
    if (depth > 3) {
      const a = Math.min(0.8, (depth - 3) / 30);
      const sx = (me.x - camX) * zoom, sy = (me.y - 16 - camY) * zoom;
      const g = ctx.createRadialGradient(sx, sy, 40 * zoom, sx, sy, 120 * zoom);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);
    }
    // names over everyone's heads, floating gem numbers
    const fs = Math.max(8, Math.round(zoom * 3.2));
    for (const o of others.values()) painter.text(o.n || 'PLAYER', (o.dx - camX) * zoom, (o.dy - 40 - camY) * zoom, fs, '#ffffff', true);
    if (st) painter.text(profile.display_name || 'YOU', (me.x - camX) * zoom, (me.y - 40 - camY) * zoom, fs, '#ffe14d', true);
    for (const f of floats) { ctx.globalAlpha = Math.min(1, f.life * 2); painter.text(`${f.text} GEM${f.text === '+1' ? '' : 'S'}`, (f.x - camX) * zoom, (f.y - camY) * zoom, fs, f.c, true); ctx.globalAlpha = 1; }
    if (depth > 0.5) painter.text(`DEPTH ${Math.floor(depth)}`, 12, cv.height - 14, fs, '#ffffff', true, 'left');
    // talk prompt
    const s = st && !racing && overlay.classList.contains('hidden') ? nearSpot() : null;
    promptEl.classList.toggle('hidden', !s);
    if (s) promptEl.textContent = `PRESS E OR TAP · ${s.name}`;
    drawPreviews(t);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // ---------------------------------------------------------------- live races only
  // Mining is solo (other miners aren't shown: that used up the Supabase realtime limit). The realtime
  // channel is only joined while you're in the live race lobby or in a live race.
  function joinDock() {
    clearTimeout(dropT);
    if (chan || !configured) return;
    chan = sb.channel('blockmine-dock', { config: { broadcast: { self: false } } });
    chan.on('broadcast', { event: 'race' }, ({ payload: p }) => { if (lobby) lobby.onMsg(p); if (raceListener) raceListener(p); });
    chan.subscribe();
  }
  function dropDockSoon() {
    clearTimeout(dropT);
    dropT = setTimeout(() => {   // a moment later, so the "leave" message still goes out
      if (!chan || lobby || (race && liveRace)) return;
      sb.removeChannel(chan); chan = null; raceListener = null;
    }, 1500);
  }

  // ---------------------------------------------------------------- start
  (async () => {
    if (Date.now() >= BM_END) {
      openOverlay('<h2 class="bm-h">THE BLOCK MINE EVENT IS OVER</h2><p class="bm-p">THANKS FOR MINING! EVERYTHING YOU GOT STAYS IN YOUR INVENTORY.</p><button class="btn bm-leave">BACK TO THE MENU</button>', { closable: false });
      overlay.querySelector('.bm-leave').onclick = () => onExit();
      return;
    }
    try {
      st = await api.state();
      owned = await api.owned();
    } catch (e) {
      openOverlay(`<h2 class="bm-h">COULDN'T OPEN THE EVENT</h2><p class="err">${esc(e.message)}</p><button class="btn bm-leave">BACK</button>`, { closable: false });
      overlay.querySelector('.bm-leave').onclick = () => onExit();
      return;
    }
    if (!alive) return;
    if (!st) { pickMiner(); const wait = setInterval(() => { if (st) { clearInterval(wait); hud(); } if (!alive) clearInterval(wait); }, 300); }
    else { hud(); say('WELCOME BACK! THE MINE IS TO THE RIGHT ▶', 3000); }
  })();

  return () => {
    alive = false;
    leaveLobby();
    if (race) race.cleanup();
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    window.removeEventListener('blur', blur);
    clearTimeout(dropT);
    if (chan) sb.removeChannel(chan);
    wrap.remove();
  };
}
