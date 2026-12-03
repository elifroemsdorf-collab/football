// Pixel art for the Christmas pass rewards: the cape, the sword ball and the Grinch's back.
// Shared by the game renderer, the menu's sideline and the inventory/pass previews.
import { SWORD_LEVELS, GRINCH_HEX } from './constants.js';

const CAPE = '#c62828', CAPE_DARK = '#8e1b1b', TRIM = '#f5f5f5', SKIN = '#f1c27d';

// Cape seen from the side (in games): hangs from the shoulders and blows back in the wind.
export function drawCapeSide(ctx, sx, sy, facing, moving, t) {
  const back = -facing;
  let x = sx + back * 5, y = sy - 19;
  const lift = moving ? 0.95 : 0.45; // how far the wind lifts it toward horizontal
  const N = 11;
  for (let i = 0; i < N; i++) {
    const v = i / (N - 1);
    const ang = Math.PI / 2 - lift * (Math.PI / 2 - 0.25) + Math.sin(t * (moving ? 11 : 4) - v * 5) * 0.22 * v;
    x += Math.cos(ang) * 1.5 * back;
    y += Math.sin(ang) * 1.5;
    const tip = i >= N - 2;
    ctx.fillStyle = tip ? TRIM : i % 3 === 0 ? CAPE_DARK : CAPE;
    ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
    if (i === 5) {
      // a tiny Santa on the cape
      ctx.fillStyle = '#e53935'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 2, 2, 1);
      ctx.fillStyle = SKIN; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 1);
      ctx.fillStyle = TRIM; ctx.fillRect(Math.round(x) - 1, Math.round(y), 2, 1);
    }
  }
}

// Santa Claus face, w pixels wide (w >= 5), top-left at (x, y)
export function drawSanta(ctx, x, y, w) {
  const u = Math.max(1, Math.floor(w / 5));
  const W = u * 5;
  ctx.fillStyle = '#e53935'; ctx.fillRect(x + u, y, W - 2 * u, u); ctx.fillRect(x, y + u, W, u); // hat
  ctx.fillStyle = TRIM; ctx.fillRect(x + W - u, y - u, u, u);                                     // pompom
  ctx.fillStyle = TRIM; ctx.fillRect(x, y + 2 * u, W, u);                                         // hat trim
  ctx.fillStyle = SKIN; ctx.fillRect(x + u, y + 3 * u, W - 2 * u, u);                             // face
  ctx.fillStyle = '#222'; ctx.fillRect(x + u, y + 3 * u, u, u); ctx.fillRect(x + W - 2 * u, y + 3 * u, u, u); // eyes
  ctx.fillStyle = TRIM; ctx.fillRect(x, y + 4 * u, W, 2 * u); ctx.fillRect(x + u, y + 6 * u, W - 2 * u, u); // beard
  ctx.fillStyle = '#ef9a9a'; ctx.fillRect(x + 2 * u, y + 4 * u, u, u);                           // nose
}

// Cape seen from behind (menu sideline, inventory): Santa on the back, bottom edge waving.
export function drawCapeBack(ctx, cx, top, w, len, t, phase = 0) {
  const sway = Math.sin(t * 2.2 + phase) * 1.2;
  for (let row = 0; row < len; row++) {
    const v = row / len;
    const half = Math.round(w / 2 + v * 1.5);
    const dx = Math.round(sway * v);
    ctx.fillStyle = row === 0 ? CAPE_DARK : CAPE;
    ctx.fillRect(cx - half + dx, top + row, half * 2, 1);
  }
  // waving white trim along the bottom
  for (let x = -Math.round(w / 2 + 1.5); x < Math.round(w / 2 + 1.5); x++) {
    const wave = Math.round(Math.sin(t * 5 + x * 0.9 + phase) * 0.8);
    ctx.fillStyle = TRIM;
    ctx.fillRect(cx + x + Math.round(sway), top + len - 1 + wave, 1, 1);
  }
  const sw = Math.max(5, Math.floor(w * 0.55));
  drawSanta(ctx, cx - Math.floor(sw / 2) + Math.round(sway * 0.5), top + Math.max(2, Math.floor(len * 0.18)), sw);
}

// Sword ball, centered at (0,0), pointing along +x. Call inside a translated/rotated ctx.
export function drawSwordAt(ctx, level, scale = 1) {
  const L = SWORD_LEVELS[Math.max(0, Math.min(6, level | 0))];
  const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * scale, y * scale, w * scale, h * scale); };
  r(-9, -1, 2, 2, '#3b2a14');           // pommel
  r(-7, -1, 4, 2, '#6b4a22');           // handle
  r(-6, -1, 1, 2, '#8a6232');
  r(-3, -3.5, 2, 7, '#3b2a14');         // guard
  r(-1, -1.5, 10, 3, L.dark);           // blade outline
  r(-1, -1, 10, 2, L.blade);            // blade
  r(0, -0.5, 8, 1, L.light);            // shine
  r(9, -1, 1, 2, L.dark); r(10, -0.5, 1, 1, L.dark); // tip
  if (level === 6) { r(1, 0.5, 2, 0.5, '#9b5de5'); r(5, -1, 2, 0.5, '#ff7a2f'); } // netherite veins
}

// Grinch seen from behind (menu sideline): shaggy green fur and a green head
export function drawGrinchBack(ctx, x, y, hgt, out) {
  ctx.fillStyle = '#2f6b17'; ctx.fillRect(x - 3, y - 6, 2, 6); ctx.fillRect(x + 1, y - 6, 2, 6); // furry legs
  ctx.fillStyle = out; ctx.fillRect(x - 5, y - hgt, 10, hgt - 5);
  ctx.fillStyle = GRINCH_HEX; ctx.fillRect(x - 4, y - hgt + 1, 8, hgt - 7);
  ctx.fillStyle = '#3c7d1d';
  for (let k = 0; k < 6; k++) ctx.fillRect(x - 4 + ((k * 3) % 8), y - hgt + 2 + ((k * 5) % (hgt - 8)), 1, 2); // fur
  ctx.fillStyle = out; ctx.fillRect(x - 3, y - hgt - 6, 6, 6);
  ctx.fillStyle = GRINCH_HEX; ctx.fillRect(x - 2, y - hgt - 5, 4, 4);
  ctx.fillStyle = '#3c7d1d'; ctx.fillRect(x - 3, y - hgt - 7, 1, 2); ctx.fillRect(x + 2, y - hgt - 7, 1, 2); // tufts
}
