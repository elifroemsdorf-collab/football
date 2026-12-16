// Main menu look: pixel icons for the buttons, the team-color glow, and the MENU EFFECTS setting.
import { JERSEY_COLORS, HERO } from './constants.js';

// 8x8 pixel icons (X = filled). Drawn as crisp SVG squares in the button's text color.
const ICONS = {
  inv: ['..XXXX..', '.X....X.', 'XXXXXXXX', 'X..XX..X', 'X......X', 'X.XXXX.X', 'X.X..X.X', 'XXXXXXXX'],
  upd: ['...XX...', '..XXXX..', '.XXXXXX.', '.XXXXXX.', '.XXXXXX.', 'XXXXXXXX', '........', '...XX...'],
  set: ['...XX...', '.X.XX.X.', '..XXXX..', 'XXX..XXX', 'XXX..XXX', '..XXXX..', '.X.XX.X.', '...XX...'],
  idea: ['..XXXX..', '.XXXXXX.', 'XXX..XXX', 'XX....XX', '.XX..XX.', '..XXXX..', '..X..X..', '...XX...'],
  vote: ['XXXXXXXX', 'X......X', 'X.....XX', 'X....X.X', 'XX..X..X', 'X.XX...X', 'X......X', 'XXXXXXXX'],
  star: ['...XX...', '...XX...', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '.XXXXXX.', '.XX..XX.', 'X......X'],
  flag: ['XXXXXX..', 'XXXXXXX.', 'XXXXXX..', 'X.......', 'X.......', 'X.......', 'X.......', 'X.......'],
  shield: ['XXXXXXXX', 'X......X', 'X.XXXX.X', 'X.XXXX.X', 'X..XX..X', '.X....X.', '..X..X..', '...XX...'],
  clock: ['..XXXX..', '.X....X.', 'X..X...X', 'X..X...X', 'X..XXX.X', 'X......X', '.X....X.', '..XXXX..'],
  bolt: ['....XXX.', '...XXX..', '..XXX...', '.XXXXXX.', '...XXX..', '..XXX...', '.XX.....', 'X.......'],
  trophy: ['XXXXXXXX', 'X.XXXX.X', 'X.XXXX.X', '.XXXXXX.', '..XXXX..', '...XX...', '..XXXX..', '.XXXXXX.'],
  swords: ['X......X', '.X....X.', '..X..X..', '...XX...', '...XX...', '..X..X..', 'XX....XX', 'XX....XX'],
  ball: ['..XXXX..', '.XXXXXX.', 'XX.XX.XX', 'X.XXXX.X', 'XX.XX.XX', '.XXXXXX.', '..XXXX..', '........'],
};
export function pxIcon(name) {
  const rows = ICONS[name];
  if (!rows) return '';
  let d = '';
  rows.forEach((r, y) => { for (let x = 0; x < 8; x++) if (r[x] === 'X') d += `M${x} ${y}h1v1h-1z`; });
  return `<svg class="px-ic" viewBox="0 0 8 8" aria-hidden="true" shape-rendering="crispEdges"><path d="${d}" fill="currentColor"/></svg>`;
}

// The glow color for the menu: your jersey color (very dark jerseys glow gold so it still shows)
export function teamGlow(jersey) {
  let hex = JERSEY_COLORS[jersey] || (HERO[jersey] && HERO[jersey].hex) || '';
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#ffe14d';
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum < 0.12) return '#ffe14d';
  if (lum < 0.3) { // lift dark colors so the glow is visible
    const m = (c) => Math.round(c + (255 - c) * 0.35).toString(16).padStart(2, '0');
    return `#${m(r)}${m(g)}${m(b)}`;
  }
  return hex;
}

// SETTINGS > MENU EFFECTS (saved on this device)
export const menuFxOn = () => localStorage.getItem('menu-fx') !== 'off';
export const setMenuFx = (on) => localStorage.setItem('menu-fx', on ? 'on' : 'off');
