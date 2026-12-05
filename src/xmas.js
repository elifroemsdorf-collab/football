// Christmas pass: the panel on the right of the main menu, reward icons, and win notifications.
import { PASS_ITEMS, passGold, passActive, NEON, SWORD_LEVELS, GRINCH_HEX } from './constants.js';
import { drawSwordAt, drawCapeBack } from './xmas-art.js';

export const PASS_TIERS = 20;
export const ITEM_INFO = {
  ball_neon: { name: 'NEON BALL', note: 'PICK ANY NEON COLOR (ONLY ONCE)' },
  cape_xmas: { name: 'CHRISTMAS CAPE', note: 'BLOWS IN THE WIND · SANTA ON THE BACK' },
  ball_sword: { name: 'WOODEN SWORD BALL', note: 'UPGRADE IT IN YOUR INVENTORY' },
  grinch: { name: 'GRINCH SKIN', note: 'ONLY FROM THE PASS · COLORS LOCKED' },
};
export const rewardText = (tier) => (PASS_ITEMS[tier] ? ITEM_INFO[PASS_ITEMS[tier]].name : `${passGold(tier)} GOLD`);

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
// Ad at the top of the pass panel, shown until the end of Christmas Day (US Central)
const PRESENTS_AD_END = new Date('2026-12-26T06:00:00Z');
const presentsAd = () => (new Date() < PRESENTS_AD_END ? `
      <div class="xmas-ad" role="note">
        <span class="xmas-ad-gift" aria-hidden="true">🎁</span>
        <p><b>SPECIAL PRESENTS</b><span>AVAILABLE ONLY ON CHRISTMAS</span></p>
        <span class="xmas-ad-gift" aria-hidden="true">🎁</span>
      </div>` : '');

export function passPanelHtml(profile) {
  if (!passActive()) return '';
  const wins = Math.max(0, Math.min(PASS_TIERS, Number(profile.xmas_wins) || 0));
  const rows = [];
  for (let t = 1; t <= PASS_TIERS; t++) {
    const item = PASS_ITEMS[t];
    const got = t <= wins, next = t === wins + 1;
    rows.push(`
      <li class="tier ${got ? 'got' : next ? 'next' : 'locked'} ${item ? 'special' : ''}" ${next ? 'data-next' : ''}>
        <span class="t-n">${t}</span>
        <span class="t-icon">${item ? icon(item) : '<i class="coin"></i>'}</span>
        <span class="t-name">${rewardText(t)}${item ? `<small>${ITEM_INFO[item].note}</small>` : ''}</span>
        <span class="t-state" aria-label="${got ? 'unlocked' : 'locked'}">${got ? '✓' : next ? 'NEXT' : ''}</span>
      </li>`);
  }
  return `
    <section class="xpass" aria-label="Christmas pass">${presentsAd()}
      <div class="xpass-head"><h3><span class="xr">CHRISTMAS</span> <span class="xg">PASS</span></h3><span class="xpass-n">${wins}/${PASS_TIERS}</span></div>
      <div class="xpass-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${PASS_TIERS}" aria-valuenow="${wins}"><i style="width:${(wins / PASS_TIERS) * 100}%"></i></div>
      <p class="xpass-sub">${wins >= PASS_TIERS ? 'PASS COMPLETE! MERRY CHRISTMAS!' : '1 ONLINE WIN = 1 TIER · ENDS JAN 10'}</p>
      <ol class="xpass-list">${rows.join('')}</ol>
    </section>`;
}

export function mountPassPanel(menu) {
  const box = menu.querySelector('.xpass');
  if (!box) return () => {};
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
  const now = { x: Math.min(PASS_TIERS, p.xmas_wins | 0), s: Math.min(6, p.sword_wins | 0) };
  const seen = readSeen(p.id);
  writeSeen(p.id, now);
  if (!seen) return; // first visit on this device: nothing to compare with
  for (let t = seen.x + 1; t <= now.x; t++) {
    const item = PASS_ITEMS[t];
    toast(`${item ? icon(item, 32) : '<i class="coin"></i>'}<div><b>CHRISTMAS PASS · TIER ${t}</b><br>${item
      ? `${ITEM_INFO[item].name} UNLOCKED! ${item === 'ball_neon' ? 'PICK YOUR COLOR IN THE INVENTORY.' : 'EQUIP IT IN YOUR INVENTORY.'}`
      : `+${passGold(t)} GOLD`}</div>`);
  }
  if (now.s > seen.s && (p.sword_level | 0) < now.s) {
    const lvl = Math.min(6, (p.sword_level | 0) + 1);
    toast(`${icon('sword_' + lvl, 32)}<div><b>SWORD UPGRADE READY!</b><br>GO TO YOUR INVENTORY TO UPGRADE TO ${SWORD_LEVELS[lvl].name}.</div>`);
  }
}
