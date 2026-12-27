// Main menu look: pixel icons for the buttons, the team-color glow, and the MENU EFFECTS setting.
import { JERSEY_COLORS, HERO, gameClock, nyActive } from './constants.js';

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
  house: ['...XX...', '..XXXX..', '.XXXXXX.', 'XXXXXXXX', '.X....X.', '.X.XX.X.', '.X.XX.X.', '.XXXXXX.'],
  list: ['XX.XXXXX', '........', 'XX.XXXXX', '........', 'XX.XXXXX', '........', 'XX.XXXXX', '........'],
  cal: ['.X....X.', 'XXXXXXXX', 'XXXXXXXX', 'X......X', 'X.X.X.XX', 'X......X', 'X.X.X..X', 'XXXXXXXX'],
  chart: ['......XX', '......XX', '...XX.XX', '...XX.XX', 'XX.XX.XX', 'XX.XX.XX', 'XX.XX.XX', 'XXXXXXXX'],
  doc: ['XXXXXX..', 'X....XX.', 'X.XX..X.', 'X.....X.', 'X.XXX.X.', 'X.....X.', 'X.XXX.X.', 'XXXXXXX.'],
  user: ['..XXXX..', '..XXXX..', '..XXXX..', '...XX...', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX'],
  clip: ['..XXXX..', 'XXX..XXX', 'X.XXXX.X', 'X......X', 'X.XX.X.X', 'X......X', 'X.XXX..X', 'XXXXXXXX'],
  whistle: ['........', '.....XXX', '.XXXXX..', 'XX..XX..', 'X....X..', 'X....X..', 'XX..XX..', '.XXXX...'],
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

// ---------- Christmas menu (all of December on the game's clock; gone at midnight Jan 1) ----------
// (Christmas ends early in 2026: the New Year look takes over on Dec 26 at 9pm game clock)
export const xmasMenuOn = (d = new Date()) => gameClock(d).m === 12 && !nyActive(d);
// ---------- New Year look (Dec 27 - Jan 31): gold and black, confetti, party hats and fireworks ----------
export const nyMenuOn = (d = new Date()) => nyActive(d);
// Multi-color pixel art: one letter per pixel ('.' = empty)
const PAL = { G: '#1f9d4a', g: '#137a36', Y: '#ffd54f', R: '#e53935', B: '#42a5f5', W: '#ffffff', T: '#7a4a24', P: '#ab47bc', w: '#d9e6f2',
  K: '#ff4f9a', C: '#4fc3ff', O: '#ff8a3d', L: '#7be36a', S: '#c9ced6', D: '#c99a10' };
const ART = {
  tree: ['....Y....', '...YYY...', '....G....', '...GRG...', '..GGGGG..', '..GBGGY..', '.GGGGGGG.', '.GYGGGRG.', 'GGGGBGGGG', '....T....', '...TTT...'],
  gift: ['..R...R..', '...R.R...', 'YYYYRYYYY', 'GGGGRGGGG', 'GGGGRGGGG', 'RRRRRRRRR', 'GGGGRGGGG', 'GGGGRGGGG', 'GGGGRGGGG'],
  holly: ['.gg...gg.', 'gGGg.gGGg', '.gGGgGGg.', '..gGRGg..', '...RRR...', '....R....'],
  flake: ['....W....', '..W.W.W..', '...WWW...', 'W.WwWwW.W', '.WWWWWWW.', 'W.WwWwW.W', '...WWW...', '..W.W.W..', '....W....'],
  // New Year
  firework: ['....Y....', '.K..Y..C.', '..K.Y.C..', '...KYC...', 'YYYYWYYYY', '...CYK...', '..C.Y.K..', '.C..Y..K.', '....Y....'],
  hat: ['....W....', '....Y....', '...YKY...', '...KYK...', '..YKYKY..', '..KYKYK..', '.YKYKYKY.', '.KYKYKYK.', 'DDDDDDDDD'],
  horn: ['.........', 'K.......Y', 'KK....YYY', 'KKYYYYYYY', 'KK....YYY', 'K.......Y', '.........'],
  clock: ['..DDDDD..', '.DWWWWWD.', 'DWWWRWWWD', 'DWWWRWWWD', 'DWWWRWWWD', 'DWWWWWWWD', 'DWWWWWWWD', '.DWWWWWD.', '..DDDDD..'],
};
export function xmArt(name, cls = '') {
  const rows = ART[name];
  const by = {};
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (PAL[c]) by[c] = (by[c] || '') + `M${x} ${y}h1v1h-1z`; }));
  const paths = Object.entries(by).map(([c, d]) => `<path d="${d}" fill="${PAL[c]}"/>`).join('');
  return `<svg class="xm-art ${cls}" viewBox="0 0 ${rows[0].length} ${rows.length}" aria-hidden="true" shape-rendering="crispEdges">${paths}</svg>`;
}
// The string of lights across the top, the hat on the title and the Christmas countdown line
export function xmasLightsHtml() {
  return `<div class="xm-lights" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>`;
}
export function xmasLine(d = new Date()) {
  const c = gameClock(d);
  if (c.d < 24) { const n = 25 - c.d; return `${n} SLEEPS TILL CHRISTMAS!`; }
  if (c.d === 24) return 'CHRISTMAS EVE! SANTA IS ON HIS WAY';
  if (c.d === 25) return 'MERRY CHRISTMAS!';
  return 'HAPPY HOLIDAYS! SEE YOU IN THE NEW YEAR';
}
// New Year menu: confetti streamers across the top and the countdown line
export function nyConfettiHtml(n = 28, cls = 'ny-confetti') {
  return `<div class="${cls}" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>`;
}
export function nyLine(d = new Date()) {
  const c = gameClock(d);
  if (c.m === 12 && c.d < 31) { const n = 32 - c.d; return `${n} DAYS TILL 2027!`; }
  if (c.m === 12) return "NEW YEAR'S EVE! COUNTDOWN TO MIDNIGHT";
  if (c.d === 1) return 'HAPPY NEW YEAR! WELCOME TO 2027';
  return 'HAPPY NEW YEAR 2027!';
}
// Shop / inventory / training / dynasty: class for the screen + lights, holly and trees for its card
// (December = Christmas; from Dec 27 to Jan 31 = New Year: confetti, party hats and a firework)
export const xmasScr = () => (xmasMenuOn() ? 'xmas-scr' : nyMenuOn() ? 'ny-scr' : '');
export function xmasCardHtml() {
  if (nyMenuOn()) return nyConfettiHtml(18, 'ny-card-confetti') + xmArt('hat', 'ny-hat l') + xmArt('hat', 'ny-hat r');
  if (!xmasMenuOn()) return '';
  return `<div class="xm-card-lights" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>`
    + xmArt('holly', 'xm-holly l') + xmArt('holly', 'xm-holly r');
}
export const xmasTitleTree = () => (xmasMenuOn() ? xmArt('tree', 'xm-h2-tree') : nyMenuOn() ? xmArt('firework', 'ny-h2-fw') : '');
