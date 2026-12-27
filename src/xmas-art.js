// Pixel art for the Christmas pass rewards: the cape, the sword ball and the Grinch's back.
// Shared by the game renderer, the menu's sideline and the inventory/pass previews.
import { SWORD_LEVELS, GRINCH_HEX, CAPES } from './constants.js';
import { drawNyCape } from './newyear-art.js';

const CAPE = '#c62828', CAPE_DARK = '#8e1b1b', TRIM = '#f5f5f5', SKIN = '#f1c27d';

// Cape seen from the side (in games): hangs from the shoulders and blows back in the wind.
export function drawCapeSide(ctx, sx, sy, facing, moving, t, kind = 'xmas') {
  const C = kind !== 'xmas' && CAPES[kind];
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
    if (C) {
      ctx.fillStyle = tip ? C.trim : capeColor(kind, C, i, t);
      ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
      if (kind === 'galaxy' && !tip && Math.sin(t * 5 + i * 2.3) > 0.55) { ctx.fillStyle = C.spot; ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 1); }
      continue;
    }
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

// Color of one piece of a style cape (side view), with its pattern
function capeColor(kind, C, i, t) {
  if (kind === 'lava') return i % 4 === 2 ? (Math.sin(t * 6 + i) > 0 ? C.spot : C.trim) : i % 3 === 0 ? C.dark : C.main;
  if (kind === 'camo') return [C.main, C.dark, C.spot, C.main, C.trim][i % 5];
  if (kind === 'zebra') return i % 2 ? C.spot : C.main;
  if (kind === 'chrome') return i === Math.floor(t * 9) % 14 ? C.spot : i % 3 === 0 ? C.dark : C.main;
  if (kind === 'ice') return i % 4 === 1 ? C.spot : i % 3 === 0 ? C.dark : C.main;
  if (kind === 'allstar') return i % 4 === 1 ? C.spot : i % 3 === 0 ? C.dark : C.main;   // white stars
  if (kind === 'mvp') return i % 4 === 2 ? C.spot : i % 3 === 0 ? C.dark : C.main;       // gold bands
  if (kind === 'champ') return i === 4 || i === 5 ? C.trim : i % 3 === 0 ? C.dark : C.main;
  if (kind === 'hawk') return i % 5 === 4 ? C.spot : i % 2 ? C.dark : C.main;            // feathers
  if (kind === 'ore') return i % 5 === 1 ? C.trim : i % 7 === 3 ? C.spot : i % 3 === 0 ? C.dark : C.main;  // ore flecks
  if (kind === 'cave') return i % 4 === 2 ? C.trim : i % 6 === 5 ? C.spot : i % 3 === 0 ? C.dark : C.main;
  if (kind === 'drake') return i % 3 === 1 ? C.spot : i === 6 ? C.trim : C.main;                         // scales
  if (C.food) return i % 4 === 1 ? C.spot : i % 5 === 3 ? C.dark : C.main;
  if (C.myth === 'fire') return i === Math.floor(t * 10) % 14 ? C.spot : i % 3 === 1 ? C.trim : i % 4 === 0 ? C.dark : C.main;   // MYTHIC: flames run up
  if (C.myth === 'scale') return i % 2 ? C.dark : C.main;
  if (C.myth === 'feather') return i % 3 === 2 ? C.trim : i % 2 ? C.dark : C.main;
  if (C.myth === 'fur') return i % 4 === 1 ? C.spot : i % 3 === 0 ? C.dark : C.main;
  if (C.robo) return i === Math.floor(t * 8) % 14 ? C.trim : i % 4 === 2 ? C.spot : i % 3 === 0 ? C.dark : C.main;   // ROBO: glow runs down the panels   // Food Fight: sprinkles/toppings
  if (C.ny) return i === Math.floor(t * 9) % 14 ? C.spot : i % 4 === 1 ? C.trim : i % 3 === 0 ? C.dark : C.main;     // NEW YEAR: a sparkle runs down
  return i % 3 === 0 ? C.dark : C.main;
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
export function drawCapeBack(ctx, cx, top, w, len, t, phase = 0, kind = 'xmas') {
  const sway = Math.sin(t * 2.2 + phase) * 1.2;
  const C = kind !== 'xmas' && CAPES[kind];
  if (C) return drawStyleCapeBack(ctx, cx, top, w, len, t, phase, kind, C, sway);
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

// Style capes from behind: the pattern fills the cape, the bottom edge waves in the trim color
function drawStyleCapeBack(ctx, cx, top, w, len, t, phase, kind, C, sway) {
  const rows = [];
  for (let row = 0; row < len; row++) {
    const v = row / len;
    const half = Math.round(w / 2 + v * 1.5);
    const dx = Math.round(sway * v);
    rows.push([cx - half + dx, half * 2]);
    ctx.fillStyle = row === 0 ? C.dark : kind === 'zebra' && row % 3 === 1 ? C.spot : C.main;
    ctx.fillRect(cx - half + dx, top + row, half * 2, 1);
  }
  const dot = (row, f, c, s = 1) => { if (row < 1 || row >= len - 1) return; const [x0, wd] = rows[row]; ctx.fillStyle = c; ctx.fillRect(x0 + Math.floor(f * (wd - s)), top + row, s, s); };
  const fill = (row, c) => { if (row < 1 || row >= len - 1) return; const [x0, wd] = rows[row]; ctx.fillStyle = c; ctx.fillRect(x0, top + row, wd, 1); };
  if (C.ny) {
    drawNyCape(C.ny, { dot, fill, len, t, phase, C });
  } else if (kind === 'lava') {
    // glowing cracks that pulse
    const glow = Math.sin(t * 4 + phase) > 0 ? C.spot : C.trim;
    for (let row = 2; row < len - 1; row += 2) { dot(row, ((row * 37) % 10) / 10, glow, 2); dot(row + 1, ((row * 37) % 10) / 10 + 0.08, C.trim); }
  } else if (kind === 'ice') {
    for (let row = 1; row < len - 1; row += 3) dot(row, ((row * 53) % 10) / 10, C.spot, 2);
    for (let row = 0; row < len - 1; row++) dot(row, 0.15, 'rgba(255,255,255,0.7)');
  } else if (kind === 'galaxy') {
    for (let k = 0; k < 7; k++) {
      const row = 1 + ((k * 7) % (len - 2)), f = ((k * 41) % 10) / 10;
      dot(row, f, Math.sin(t * 5 + k * 2.1 + phase) > 0 ? C.spot : C.trim);
    }
    dot(Math.floor(len / 2), 0.4, 'rgba(199,125,255,0.55)', 3);
  } else if (kind === 'camo') {
    for (let row = 1; row < len - 1; row += 2) { dot(row, ((row * 29) % 10) / 10, row % 4 === 1 ? C.dark : C.spot, 3); dot(row, ((row * 61) % 10) / 10, C.trim, 2); }
  } else if (C.food) {
    // toppings: pepperoni, sprinkles, seeds...
    const sprinkle = kind === 'donut' ? ['#5ad1ff', '#ffe14d', '#ffffff', '#7be36a'] : [C.spot];
    for (let k = 0; k < 9; k++) {
      const row = 1 + ((k * 5) % (len - 2)), f = ((k * 37) % 10) / 10;
      dot(row, f, sprinkle[k % sprinkle.length], kind === 'pizza' ? 2 : 1);
    }
    if (kind === 'burger') for (let row = 2; row < len - 1; row += 4) { const [x0, wd] = rows[row]; ctx.fillStyle = C.dark; ctx.fillRect(x0, top + row, wd, 1); }
    if (kind === 'hotdog') for (let row = 1; row < len - 1; row++) dot(row, 0.5 + Math.sin(row * 1.3) * 0.15, C.spot);
  } else if (C.myth) {
    // MYTHIC BEASTS: scales in offset rows, feather V marks, rising embers, or fur tufts, with a little shimmer
    if (C.myth === 'scale') for (let row = 1; row < len - 1; row += 2) for (const fr of row % 4 === 1 ? [0.2, 0.5, 0.8] : [0.35, 0.65]) dot(row, fr, C.trim);
    if (C.myth === 'feather') for (let row = 2; row < len - 1; row += 3) { dot(row, 0.3, C.trim); dot(row + 1, 0.38, C.trim); dot(row, 0.7, C.trim); dot(row + 1, 0.62, C.trim); }
    if (C.myth === 'fire') for (let k = 0; k < 6; k++) { const ph = (t * 1.5 + k / 6 + phase) % 1, row = Math.floor((1 - ph) * (len - 2)) + 1; dot(row, 0.15 + ((k * 37) % 70) / 100, k % 2 ? C.spot : C.trim); }
    if (C.myth === 'fur') for (let row = 1; row < len - 1; row += 2) dot(row, ((row * 41) % 10) / 10, C.spot);
    const sh = Math.floor((t * 6 + phase * 3) % Math.max(1, len));
    if (sh > 0 && sh < len - 1) dot(sh, 0.5, '#ffffff');
  } else if (C.robo) {
    // metal panels: seams every few rows, rivets at the sides, and a glowing circuit line down the middle
    for (let row = 3; row < len - 1; row += 4) { const [x0, wd] = rows[row]; ctx.fillStyle = C.dark; ctx.fillRect(x0, top + row, wd, 1); dot(row - 1, 0.08, C.spot); dot(row - 1, 0.92, C.spot); }
    const pulse = Math.floor((t * 10 + phase * 3) % Math.max(1, len));
    for (let row = 1; row < len - 1; row++) dot(row, 0.5, Math.abs(row - pulse) < 2 ? '#ffffff' : C.trim);
    for (let row = 2; row < len - 1; row += 5) { dot(row, 0.3, C.trim); dot(row, 0.7, C.trim); }
  } else if (kind === 'allstar') {
    // red stripe across the middle with white stars above it
    const mid = Math.floor(len * 0.55);
    for (let row = mid; row < mid + 2 && row < len - 1; row++) { const [x0, wd] = rows[row]; ctx.fillStyle = C.trim; ctx.fillRect(x0, top + row, wd, 1); }
    for (let k = 0; k < 5; k++) { const row = 2 + ((k * 3) % Math.max(1, mid - 3)), f = 0.12 + k * 0.18; dot(row, f, C.spot); dot(row + 1, f, Math.sin(t * 4 + k + phase) > 0.3 ? C.spot : C.main); }
  } else if (kind === 'mvp') {
    // two gold bands and a twinkling gold crown in the middle
    for (const row of [2, len - 4]) if (row > 0 && row < len - 1) { const [x0, wd] = rows[row]; ctx.fillStyle = C.spot; ctx.fillRect(x0, top + row, wd, 1); }
    const cr = Math.floor(len / 2) - 1;
    dot(cr, 0.3, C.spot); dot(cr, 0.5, C.spot); dot(cr, 0.7, C.spot);
    dot(cr + 1, 0.3, C.spot, 2); dot(cr + 1, 0.5, C.spot, 2); dot(cr + 1, 0.65, C.spot, 2);
    if (Math.sin(t * 3 + phase) > 0.6) dot(cr - 1, 0.5, '#ffffff');
  } else if (kind === 'champ') {
    // a gold trophy in the middle
    const r = Math.floor(len / 2) - 3;
    dot(r, 0.5, C.trim, 3); dot(r + 1, 0.5, C.trim, 3); dot(r + 2, 0.5, C.trim); dot(r + 3, 0.5, C.trim); dot(r + 4, 0.5, C.trim, 3);
    dot(r, 0.3, C.trim); dot(r, 0.7, C.trim);
    if (Math.sin(t * 4 + phase) > 0.5) dot(r - 1, 0.62, C.spot);
  } else if (kind === 'hawk') {
    // rows of feathers with orange tips
    for (let row = 2; row < len - 1; row += 3) {
      const [x0, wd] = rows[row];
      for (let x = 1; x < wd - 1; x += 3) { ctx.fillStyle = C.dark; ctx.fillRect(x0 + x, top + row, 2, 1); ctx.fillStyle = C.spot; ctx.fillRect(x0 + x, top + row + 1, 1, 1); }
    }
  } else if (kind === 'chrome') {
    const r0 = Math.floor(((t * 0.8 + phase * 0.05) % 1.6) * len);
    for (let k = 0; k < 3; k++) { const row = r0 - k; if (row >= 1 && row < len) { const [x0, wd] = rows[row]; ctx.fillStyle = C.spot; ctx.fillRect(x0 + Math.floor(wd * 0.15) + k, top + row, 2, 1); } }
    for (let row = 1; row < len - 1; row++) dot(row, 0.9, C.dark);
  }
  for (let x = -Math.round(w / 2 + 1.5); x < Math.round(w / 2 + 1.5); x++) {
    const wave = Math.round(Math.sin(t * 5 + x * 0.9 + phase) * 0.8);
    ctx.fillStyle = C.trim;
    ctx.fillRect(cx + x + Math.round(sway), top + len - 1 + wave, 1, 1);
  }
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
