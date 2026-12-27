// Christmas pass: the panel on the right of the main menu, reward icons, and win notifications.
import { PASS_ITEMS, NY_PASS_ITEMS, passGold, passActive, currentPass, NEON, SWORD_LEVELS, GRINCH_HEX, gameClock, HERO } from './constants.js';
import { drawSwordAt, drawCapeBack } from './xmas-art.js';
import { drawNyBall, drawNySkin } from './newyear-art.js';

// The pass that's running: the Christmas pass until Dec 26, then the NEW YEAR pass until Jan 31
const passCfg = () => (currentPass() === 'ny'
  ? { items: NY_PASS_ITEMS, field: 'ny_wins', name: 'NEW YEAR', cls: 'nypass', title: '<span class="ng">NEW YEAR</span> <span class="xg">PASS</span>', done: 'PASS COMPLETE! HAPPY NEW YEAR!', ends: 'ENDS JAN 31' }
  : { items: PASS_ITEMS, field: 'xmas_wins', name: 'CHRISTMAS', cls: '', title: '<span class="xr">CHRISTMAS</span> <span class="xg">PASS</span>', done: 'PASS COMPLETE! MERRY CHRISTMAS!', ends: 'ENDS JAN 10' });

export const PASS_TIERS = 20;
export const ITEM_INFO = {
  ball_neon: { name: 'NEON BALL', note: 'PICK ANY NEON COLOR (ONLY ONCE)' },
  cape_xmas: { name: 'CHRISTMAS CAPE', note: 'BLOWS IN THE WIND · SANTA ON THE BACK' },
  ball_sword: { name: 'WOODEN SWORD BALL', note: 'UPGRADE IT IN YOUR INVENTORY' },
  grinch: { name: 'GRINCH SKIN', note: 'ONLY FROM THE PASS · COLORS LOCKED' },
  santa: { name: 'SANTA SKIN', note: 'EXCLUSIVE · ONLY FROM A CHRISTMAS PRESENT' },
  ball_xmas: { name: 'CHRISTMAS BALL', note: 'EXCLUSIVE · CANDY-CANE STRIPES' },
  // NEW YEAR pass
  em_countdown: { name: 'COUNTDOWN EMOTE', note: '3, 2, 1... HAPPY 2027!' },
  ball_firework: { name: 'FIREWORK BALL', note: 'FIZZING FUSE · SPARK TRAIL' },
  cape_confetti: { name: 'GOLDEN CONFETTI CAPE', note: 'GOLD CONFETTI FALLS DOWN IT' },
  ny_midnight: { name: 'MIDNIGHT SKIN', note: 'ONLY FROM THE PASS · TOP HAT AND TUX' },
};
export const passItems = () => passCfg().items;
export const rewardText = (tier, items = passCfg().items) => (items[tier] ? ITEM_INFO[items[tier]].name : `${passGold(tier)} GOLD`);

// Small pixel icon for a pass item, drawn into a canvas
export function paintItemIcon(cv, item, t = performance.now() / 1000) {
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height, s = W / 24;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  if (item === 'ball_neon') {
    // cycles through the neon colors you can pick
    const keys = Object.keys(NEON);
    const n = NEON[keys[Math.floor(t * 1.5) % keys.length]];
    ctx.save(); ctx.translate(12, 12); ctx.rotate(-0.5);
    ctx.shadowColor = n.glow; ctx.shadowBlur = 6;
    ctx.fillStyle = n.hex; ctx.beginPath(); ctx.ellipse(0, 0, 9, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.fillStyle = n.hex === '#ffffff' ? '#333' : '#fff'; ctx.fillRect(-3, -0.5, 6, 1.5);
    ctx.restore();
  } else if (item === 'cape_xmas') {
    drawCapeBack(ctx, 12, 2, 12, 20, t);
  } else if (item === 'ball_sword' || item?.startsWith?.('sword_')) {
    const lvl = item === 'ball_sword' ? 0 : Number(item.slice(6));
    ctx.save(); ctx.translate(12, 12); ctx.rotate(-Math.PI / 4); drawSwordAt(ctx, lvl, 1.05); ctx.restore();
  } else if (item === 'grinch') {
    ctx.fillStyle = '#2f6b17'; ctx.fillRect(4, 4, 16, 16);
    ctx.fillStyle = GRINCH_HEX; ctx.fillRect(5, 5, 14, 14);
    ctx.fillRect(3, 1, 3, 4); ctx.fillRect(18, 1, 3, 4);
    ctx.fillStyle = '#1b3d0c'; ctx.fillRect(6, 8, 4, 1); ctx.fillRect(14, 8, 4, 1);
    ctx.fillStyle = '#ffe14d'; ctx.fillRect(7, 9, 3, 3); ctx.fillRect(14, 9, 3, 3);
    ctx.fillStyle = '#c62828'; ctx.fillRect(8, 10, 1, 1); ctx.fillRect(15, 10, 1, 1);
    ctx.fillStyle = '#1b3d0c'; ctx.fillRect(7, 15, 10, 1); ctx.fillRect(16, 14, 1, 1); ctx.fillRect(7, 14, 1, 1);
  } else if (item === 'em_countdown') {
    // a gold "3 2 1" over a little firework burst
    const n = 3 - (Math.floor(t * 1.5) % 4), cols = ['#ff4f9a', '#4fc3ff', '#ffd23f', '#7be36a'];
    if (n > 0) { ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), 12, 13); }
    else for (let a = 0; a < 8; a++) { const an = (a / 8) * Math.PI * 2; ctx.fillStyle = cols[a % 4]; ctx.fillRect(Math.round(12 + Math.cos(an) * 7) - 1, Math.round(12 + Math.sin(an) * 7) - 1, 2, 2); ctx.fillRect(11, 11, 2, 2); }
  } else if (item?.startsWith?.('ball_')) {
    ctx.save(); ctx.translate(12, 12); ctx.scale(1.4, 1.4); drawNyBall(ctx, item.slice(5), -0.5, t, false); ctx.restore();
  } else if (item?.startsWith?.('cape_')) {
    drawCapeBack(ctx, 12, 2, 12, 20, t, 0, item.slice(5));
  } else if (HERO[item] && HERO[item].ny) {
    // the costume on a little body (feet at the bottom)
    const h = { ...HERO[item], key: item };
    ctx.save(); ctx.translate(12, 23); ctx.scale(0.56, 0.56);
    const px = (x, y, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, hh); };
    px(-5, -8, 4, 8, h.pants); px(1, -8, 4, 8, h.pants);
    drawNySkin(px, 1, h, 0, t);
    ctx.restore();
  }
}

// Repaint every [data-icon] canvas inside root, and keep the animated ones moving. Returns a stop function.
export function animateIcons(root) {
  const paint = () => root.querySelectorAll('canvas[data-icon]').forEach((c) => paintItemIcon(c, c.dataset.icon));
  paint();
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const id = reduce ? null : setInterval(() => { if (root.isConnected) paint(); }, 120);
  return () => clearInterval(id);
}

const icon = (item, size = 24) => `<canvas class="px-icon" data-icon="${item}" width="${size * 2}" height="${size * 2}" style="width:${size}px;height:${size}px"></canvas>`;

// The pass panel (main menu, middle right)
// ---- Christmas presents: 3 new presents every day on Christmas Eve, Christmas Day and the day after
// (game clock; the server checks too, see open_present() in schema.sql).
const chicagoDay = (d = new Date()) => gameClock(d);
export const presentsOpen = (d = new Date()) => { const c = chicagoDay(d); return c.m === 12 && c.d >= 24 && c.d <= 26; };
const presentsComing = (d = new Date()) => { const c = chicagoDay(d); return c.m === 12 && c.d < 24; };
export const presentsYear = () => chicagoDay().y;
// Today on the game clock as 'YYYY-MM-DD' (each day has its own 3 presents)
export const presentsDay = () => { const c = chicagoDay(); return `${c.y}-${String(c.m).padStart(2, '0')}-${String(c.d).padStart(2, '0')}`; };
export const PRESENTS = [
  { n: 1, odds: '1 IN 50', prize: 'SANTA SKIN' },
  { n: 2, odds: '1 IN 5', prize: '100 GOLD' },
  { n: 3, odds: '1 IN 10', prize: 'CHRISTMAS BALL' },
];
export const PRESENT_PRIZE = { santa: 'SANTA SKIN!', gold100: '100 GOLD!', ball_xmas: 'CHRISTMAS BALL!', gold10: '10 GOLD' };

// The ad at the top of the pass panel; it turns into the 3 presents once they can be opened
const presentsAd = () => {
  if (presentsOpen()) {
    return `
      <div class="xmas-ad presents" role="group" aria-label="Christmas presents">
        <p><b>OPEN YOUR PRESENTS!</b><span>3 NEW PRESENTS EVERY DAY: CHRISTMAS EVE, DAY, AND THE DAY AFTER</span></p>
        <div class="gifts">${PRESENTS.map((p) => `
          <button class="gift" data-n="${p.n}" disabled title="${p.odds} CHANCE: ${p.prize} (OTHERWISE 10 GOLD)">
            <span class="gift-box" aria-hidden="true">🎁</span>
            <small class="gift-odds">${p.odds}<br>${p.prize}</small>
          </button>`).join('')}
        </div>
        <p class="gift-msg"><span>&nbsp;</span></p>
      </div>`;
  }
  if (!presentsComing()) return '';
  return `
      <div class="xmas-ad" role="note">
        <span class="xmas-ad-gift" aria-hidden="true">🎁</span>
        <p><b>SPECIAL PRESENTS</b><span>3 A DAY ON CHRISTMAS EVE, DAY, AND THE DAY AFTER</span></p>
        <span class="xmas-ad-gift" aria-hidden="true">🎁</span>
      </div>`;
};

// Wire up the presents. api = { load() -> [{slot, prize}], open(n) -> {prize, gold, total}, onOpened(result) }
function mountPresents(box, api) {
  const wrap = box.querySelector('.presents');
  if (!wrap || !api) return;
  const msg = wrap.querySelector('.gift-msg span');
  const show = (btn, prize) => {
    btn.disabled = true;
    btn.classList.add('opened', prize === 'gold10' ? 'small-prize' : 'big-prize');
    btn.querySelector('.gift-box').textContent = prize === 'santa' ? '🎅' : prize === 'ball_xmas' ? '🏈' : '🪙';
    btn.querySelector('.gift-odds').innerHTML = PRESENT_PRIZE[prize] || '10 GOLD';
  };
  api.load().then((rows) => {
    if (rows === null) { msg.textContent = 'RE-RUN supabase/schema.sql TO OPEN PRESENTS'; return; }
    const got = Object.fromEntries(rows.map((r) => [r.slot, r.prize]));
    wrap.querySelectorAll('.gift').forEach((b) => { if (got[b.dataset.n]) show(b, got[b.dataset.n]); else b.disabled = false; });
    if (rows.length >= 3) msg.textContent = doneText();
  });
  const doneText = () => (chicagoDay().d >= 26 ? 'MERRY CHRISTMAS! SEE YOU NEXT YEAR.' : 'ALL OPENED! COME BACK TOMORROW FOR 3 MORE.');
  wrap.querySelectorAll('.gift').forEach((b) => b.addEventListener('click', async () => {
    if (b.disabled) return;
    b.disabled = true;
    b.classList.add('shake');
    const [res] = await Promise.all([api.open(Number(b.dataset.n)), new Promise((r) => setTimeout(r, 900))]);
    b.classList.remove('shake');
    if (res.error) { b.disabled = false; msg.textContent = res.error; return; }
    show(b, res.prize);
    msg.textContent = res.prize === 'santa' ? 'NO WAY! THE EXCLUSIVE SANTA SKIN! WEAR IT IN YOUR INVENTORY.'
      : res.prize === 'ball_xmas' ? 'THE CHRISTMAS BALL! PICK IT IN YOUR INVENTORY.'
      : res.prize === 'gold100' ? '100 GOLD! MERRY CHRISTMAS!' : '10 GOLD. NOT THIS TIME, BUT MERRY CHRISTMAS!';
    if (wrap.querySelectorAll('.gift.opened').length >= 3) setTimeout(() => { msg.textContent = doneText(); }, 3500);
    if (api.onOpened) api.onOpened(res);
  }));
}

export function passPanelHtml(profile) {
  if (!currentPass()) return '';
  const P = passCfg();
  const wins = Math.max(0, Math.min(PASS_TIERS, Number(profile[P.field]) || 0));
  const rows = [];
  for (let t = 1; t <= PASS_TIERS; t++) {
    const item = P.items[t];
    const got = t <= wins, next = t === wins + 1;
    rows.push(`
      <li class="tier ${got ? 'got' : next ? 'next' : 'locked'} ${item ? 'special' : ''}" ${next ? 'data-next' : ''}>
        <span class="t-n">${t}</span>
        <span class="t-icon">${item ? icon(item) : '<i class="coin"></i>'}</span>
        <span class="t-name">${rewardText(t, P.items)}${item ? `<small>${ITEM_INFO[item].note}</small>` : ''}</span>
        <span class="t-state" aria-label="${got ? 'unlocked' : 'locked'}">${got ? '✓' : next ? 'NEXT' : ''}</span>
      </li>`);
  }
  return `
    <section class="xpass ${P.cls}" aria-label="${P.name.toLowerCase()} pass">${passActive() ? presentsAd() : ''}
      <div class="xpass-head"><h3>${P.title}</h3><span class="xpass-n">${wins}/${PASS_TIERS}</span></div>
      <div class="xpass-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${PASS_TIERS}" aria-valuenow="${wins}"><i style="width:${(wins / PASS_TIERS) * 100}%"></i></div>
      <p class="xpass-sub">${wins >= PASS_TIERS ? P.done : `1 ONLINE WIN = 1 TIER · ${P.ends}`}</p>
      <ol class="xpass-list">${rows.join('')}</ol>
    </section>`;
}

export function mountPassPanel(menu, presentsApi = null) {
  const box = menu.querySelector('.xpass');
  if (!box) return () => {};
  mountPresents(box, presentsApi);
  const list = box.querySelector('.xpass-list');
  const next = list.querySelector('[data-next]') || list.lastElementChild;
  if (next) list.scrollTop = Math.max(0, next.offsetTop - list.offsetTop - 40);
  return animateIcons(box);
}

// ---- notifications after wins ----
export function toast(html, ms = 6500) {
  let wrap = document.querySelector('.toasts');
  if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toasts'; wrap.setAttribute('role', 'status'); document.body.appendChild(wrap); }
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = html;
  wrap.appendChild(t);
  const stop = animateIcons(t);
  const close = () => { stop(); t.remove(); };
  t.addEventListener('click', close);
  setTimeout(close, ms);
}

const seenKey = (id) => `sbr-xmas-seen-${id}`;
function readSeen(id) { try { return JSON.parse(localStorage.getItem(seenKey(id)) || 'null'); } catch { return null; } }
function writeSeen(id, v) { try { localStorage.setItem(seenKey(id), JSON.stringify(v)); } catch { /* private mode */ } }

// Something to do in the inventory? (sword upgrade ready, neon ball color not picked yet)
export const inventoryAlert = (p, owned) =>
  (owned.has('ball_sword') && (p.sword_level | 0) < Math.min(6, p.sword_wins | 0)) || (owned.has('ball_neon') && !p.neon_ball);

// Show what the last wins unlocked: new pass tiers and sword upgrades
export function announceRewards(p) {
  const now = { x: Math.min(PASS_TIERS, p.xmas_wins | 0), n: Math.min(PASS_TIERS, p.ny_wins | 0), s: Math.min(6, p.sword_wins | 0) };
  const seen = readSeen(p.id);
  writeSeen(p.id, now);
  if (!seen) return; // first visit on this device: nothing to compare with
  const tiers = (from, to, items, name) => {
    for (let t = from + 1; t <= to; t++) {
      const item = items[t];
      toast(`${item ? icon(item, 32) : '<i class="coin"></i>'}<div><b>${name} PASS · TIER ${t}</b><br>${item
        ? `${ITEM_INFO[item].name} UNLOCKED! ${item === 'ball_neon' ? 'PICK YOUR COLOR IN THE INVENTORY.' : 'EQUIP IT IN YOUR INVENTORY.'}`
        : `+${passGold(t)} GOLD`}</div>`);
    }
  };
  tiers(seen.x, now.x, PASS_ITEMS, 'CHRISTMAS');
  tiers(seen.n | 0, now.n, NY_PASS_ITEMS, 'NEW YEAR');
  if (now.s > seen.s && (p.sword_level | 0) < now.s) {
    const lvl = Math.min(6, (p.sword_level | 0) + 1);
    toast(`${icon('sword_' + lvl, 32)}<div><b>SWORD UPGRADE READY!</b><br>GO TO YOUR INVENTORY TO UPGRADE TO ${SWORD_LEVELS[lvl].name}.</div>`);
  }
}
