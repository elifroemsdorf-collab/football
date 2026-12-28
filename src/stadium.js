// Main-menu background: low-angle end-zone view looking down the field —
// camera at turf level, lights blazing overhead, packed stands on both sides,
// goal post at the far end. Drawn as low-res pixel art, scaled up.
import { JERSEY_COLORS, HELMET_COLORS, glowFor, metalFor, heroFor, gameClock, nyActive } from './constants.js';
import { drawCapeBack, drawGrinchBack } from './xmas-art.js';

const H = 180; // virtual pixel height; width follows the window's shape

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
const shade = (hex, f) => { const [r, g, b] = hexToRgb(hex); return rgb(r * f, g * f, b * f); };

const mixRgb = (hex, f) => hexToRgb(hex).map((v) => v + (255 - v) * f);   // f = how far toward white
const rgba = ([r, g, b], a) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

// 3x5 pixel font for the video boards and the LED ribbons
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111',
  9: '111101111001110', '!': '010010010000010', '#': '101111101111101', '.': '000000000000010', "'": '010010000000000',
  '-': '000000111000000', _: '000000000000111', '?': '110001010000010', '*': '000101010101000', ' ': '000000000000000',
};
function pxText(ctx, str, x, y, color, s = 1) {
  ctx.fillStyle = color;
  let cx = Math.round(x);
  const yy = Math.round(y);
  for (const ch of String(str)) {
    const g = FONT[ch] || FONT[' '];
    for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(cx + (i % 3) * s, yy + Math.floor(i / 3) * s, s, s);
    cx += 4 * s;
  }
}
const textW = (str, s = 1) => String(str).length * 4 * s - s;
const fontSafe = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9!#.'\-_? ]/g, '');

// Small deterministic random so the crowd doesn't reshuffle on every redraw
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Holiday season: it snows on the menu from Nov 25 through Jan 10 (game clock)
export function holidaySeason(d = new Date()) {
  const c = gameClock(d);
  return (c.m === 11 && c.d >= 25) || c.m === 12 || (c.m === 1 && c.d <= 10);
}

// Santa and his sleigh (pixel art, facing right; dir = -1 mirrors it). x, y = back of the sleigh's runner.
// About 92 px long: the sleigh with its sack of presents, Santa waving, and four galloping reindeer with
// Rudolph in front. sil = draw everything as a dark silhouette (used where he passes in front of the moon).
const LEGS = [[1, 2, -1, -2], [1, 1, 0, -1], [0, -1, 1, 1], [0, 0, 0, 0]]; // gallop frames: front dx1,dx2 / back dx1,dx2
function drawSanta(ctx, x, y, dir, f, sil = false) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (dir < 0) ctx.scale(-1, 1);
  const px = (a, b, w, h, c) => { ctx.fillStyle = sil ? '#080b18' : c; ctx.fillRect(a, b, w, h); };
  const line = (x0, y0, x1, y1, c) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let i = 0; i <= n; i++) px(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 1, 1, c);
  };
  const RED = '#c62828', RED_HI = '#e53935', RED_LO = '#8e0000', GOLD = '#ffd54f', GOLD_LO = '#c99a1e';
  const BROWN = '#8d5524', BROWN_LO = '#6d4019', LEG = '#5d3a17', HOOF = '#2b1a0e', ANTLER = '#e6d3b3';

  // reindeer: four in a line, Rudolph leading
  const deer = [];
  for (let k = 0; k < 4; k++) {
    const rx = 32 + k * 15, g = (f + k) % 4, b = g === 1 || g === 2 ? 1 : 0;
    deer.push([rx, b]);
    const leg = (x0, d1, d2, c) => { px(x0, -5 - b, 1, 2, c); px(x0 + d1, -3 - b, 1, 2, c); px(x0 + d2, -1 - b, 1, 1, HOOF); };
    const far = LEGS[(g + 2) % 4], near = LEGS[g];
    leg(rx + 9, far[0], far[1], '#4a2e12'); leg(rx + 2, far[2], far[3], '#4a2e12'); // far legs, a step out of time
    px(rx, -9 - b, 10, 4, BROWN); px(rx, -9 - b, 10, 1, BROWN_LO); px(rx + 1, -6 - b, 8, 1, '#b07a45'); // body
    px(rx - 1, -9 - b, 2, 2, '#f5f5f5');                                                             // tail
    px(rx + 9, -12 - b, 3, 5, BROWN);                                                                 // neck
    px(rx + 10, -14 - b, 4, 3, BROWN); px(rx + 14, -13 - b, 2, 2, '#a0683a');                          // head + snout
    px(rx + 12, -14 - b, 1, 1, '#111'); px(rx + 10, -15 - b, 1, 1, BROWN_LO);                           // eye, ear
    px(rx + 11, -17 - b, 1, 3, ANTLER); px(rx + 10, -19 - b, 1, 2, ANTLER); px(rx + 12, -19 - b, 1, 2, ANTLER);
    px(rx + 9, -20 - b, 1, 1, ANTLER); px(rx + 13, -20 - b, 1, 1, ANTLER);                              // antlers
    leg(rx + 8, near[0], near[1], LEG); leg(rx + 1, near[2], near[3], LEG);                            // near legs
    px(rx + 4, -9 - b, 2, 4, RED); px(rx + 4, -5 - b, 1, 1, GOLD);                                    // harness + bell
    px(rx + 9, -11 - b, 2, 1, RED); px(rx + 9, -10 - b, 1, 1, GOLD);                                  // collar + bell
    if (k < 3) px(rx + 15, -13 - b, 1, 1, HOOF);                                                      // plain nose
  }
  // traces between the team, and Santa's reins
  px(25, -7, 7, 1, GOLD_LO);
  for (let k = 0; k < 3; k++) { const [rx, b] = deer[k], [nx, nb] = deer[k + 1]; line(rx + 10, -8 - b, nx, -8 - nb, GOLD_LO); }
  line(21, -13, deer[0][0] + 9, -11 - deer[0][1], GOLD);

  // sleigh: high back, the sack of presents, red-and-gold body with a curled front
  px(0, -13, 4, 4, RED); px(1, -14, 2, 1, RED); px(0, -13, 1, 4, RED_LO);   // back rest
  px(1, -17, 8, 8, '#8d5a2b'); px(1, -17, 1, 8, '#6b4220'); px(3, -18, 4, 1, '#8d5a2b');
  px(2, -20, 3, 3, '#43a047'); px(3, -20, 1, 3, GOLD);                      // presents peeking out of the sack
  px(5, -21, 3, 4, '#1e88e5'); px(5, -20, 3, 1, '#f5f5f5');
  px(7, -19, 2, 2, '#e53935'); px(4, -16, 4, 1, '#c9a227');                 // sack tie
  px(0, -9, 22, 6, RED); px(1, -8, 19, 1, RED_HI); px(1, -3, 20, 1, RED_LO); // body
  px(20, -11, 5, 8, RED); px(22, -13, 4, 2, RED); px(25, -12, 1, 2, RED_HI); px(24, -11, 1, 1, RED_LO); // front curl
  px(0, -9, 22, 1, GOLD); px(22, -13, 3, 1, GOLD);                          // gold trim
  px(5, -7, 4, 1, GOLD); px(5, -6, 1, 1, GOLD); px(8, -5, 1, 1, GOLD);     // gold scrollwork
  px(13, -7, 4, 1, GOLD); px(13, -6, 1, 1, GOLD); px(16, -5, 1, 1, GOLD);
  px(4, -2, 1, 2, GOLD); px(12, -2, 1, 2, GOLD); px(20, -2, 1, 2, GOLD);   // struts
  px(-1, 0, 28, 1, GOLD); px(27, -1, 1, 1, GOLD); px(28, -3, 1, 2, GOLD); px(27, -4, 1, 1, GOLD); // runner

  // Santa, waving at the crowd with one hand and holding the reins with the other
  const wave = Math.floor(f / 2) % 2;
  px(10, -15, 7, 6, '#d32f2f'); px(10, -15, 1, 6, '#b71c1c');               // coat
  px(10, -11, 7, 1, '#212121'); px(13, -11, 2, 1, GOLD);                    // belt + buckle
  px(16, -14, 3, 2, '#d32f2f'); px(19, -14, 2, 2, '#f5f5f5');               // arm on the reins
  if (wave) { px(9, -18, 2, 4, '#d32f2f'); px(9, -21, 2, 3, '#f5f5f5'); }   // waving arm
  else { px(8, -18, 2, 4, '#d32f2f'); px(7, -21, 2, 3, '#f5f5f5'); }
  px(11, -20, 5, 4, '#f1c27d');                                             // face
  px(11, -17, 6, 3, '#f5f5f5'); px(12, -14, 4, 1, '#f5f5f5');               // beard
  px(14, -18, 3, 1, '#ffffff'); px(16, -19, 1, 1, '#e8a090');               // moustache, nose
  px(15, -20, 1, 1, '#222'); px(13, -19, 1, 1, '#f08a80');                   // eye, rosy cheek
  px(11, -23, 5, 2, '#d32f2f'); px(9, -24, 4, 1, '#d32f2f');                // hat, tip flopping back
  px(10, -21, 7, 1, '#f5f5f5');                                             // fur brim
  px(7, -24 + (f % 2), 2, 2, '#ffffff');                                    // pom-pom

  // Rudolph's nose glows (even in silhouette)
  const [rx, b] = deer[3], nx = rx + 16, ny = -13 - b, pulse = 0.5 + 0.5 * Math.sin(f * 0.9);
  if (!sil) { // the silhouette pass only redraws the nose itself
    const glow = ctx.createRadialGradient(nx, ny, 0, nx, ny, 6 + pulse * 2);
    glow.addColorStop(0, `rgba(255,40,60,${0.55 + pulse * 0.3})`); glow.addColorStop(1, 'rgba(255,40,60,0)');
    ctx.fillStyle = glow; ctx.fillRect(nx - 9, ny - 9, 18, 18);
  }
  ctx.fillStyle = '#ff1744'; ctx.fillRect(nx - 1, ny, 2, 2);
  ctx.fillStyle = '#ff8a80'; ctx.fillRect(nx - 1, ny, 1, 1);
  ctx.restore();
}

// A wrapped present (5x4 box with a ribbon and bow)
const GIFTS = [['#e53935', '#ffd54f'], ['#43a047', '#f5f5f5'], ['#1e88e5', '#ffd54f'], ['#8e24aa', '#f5f5f5'], ['#fdd835', '#e53935']];
function drawGift(ctx, x, y, [box, ribbon]) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = box; ctx.fillRect(x, y, 5, 4);
  ctx.fillStyle = ribbon; ctx.fillRect(x + 2, y, 1, 4); ctx.fillRect(x, y + 1, 5, 1);
  ctx.fillRect(x + 1, y - 1, 1, 1); ctx.fillRect(x + 3, y - 1, 1, 1);
}

export function mountStadium(host, teamColor = 'blue', helmetColor = null, { cape = null, crown = false, name = '', rank = '', tier = '' } = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'stadium-bg';
  cv.setAttribute('aria-hidden', 'true');
  host.prepend(cv);
  const ctx = cv.getContext('2d');
  const team = JERSEY_COLORS[teamColor] || JERSEY_COLORS.blue;

  let W = 320, VP_X = 160, frame = 0, timer = null;
  const ny = nyActive();
  const snowy = holidaySeason() && !ny;
  const CONF = ['#ff4f9a', '#4fc3ff', '#ffd23f', '#7be36a', '#b388ff', '#ffffff'];

  // Perspective: camera at near end zone, VP at top-center, K=3 foreshortening
  // FY(d): depth d [0=near/bottom, 1=far/top] → screen y. FY(0)=180, FY(1)≈62
  const VP_Y = 22;
  const K = 3;
  const FY  = (d) => VP_Y + (H - VP_Y) / (1 + d * K);
  const FT  = (y) => Math.max(0, (y - VP_Y) / (H - VP_Y));
  const FHW = (y) => VP_X * FT(y);               // half-width of field at screen y
  const FLX = (y) => VP_X - FHW(y);              // left sideline x
  const FRX = (y) => VP_X + FHW(y);              // right sideline x

  const G1 = '#1e5c22', G2 = '#24692a';
  const STAND_BG = '#12141f';
  const teamRgb = hexToRgb(team);
  const teamLite = rgb(...mixRgb(team, 0.5));
  const fanName = fontSafe(name) || 'FAN';
  const rankStr = fontSafe(rank) || '1';
  const tierStr = fontSafe(tier) || 'ROOKIE';

  let crowd = [], flakes = [];
  let santa = null, santaNext = 90 + Math.floor(Math.random() * 110), trail = [], moon = null;
  let gifts = [], pops = [];
  let show = null, showNext = 70;
  let rockets = [], sparks = [], skyFlash = 0, flashRgb = [255, 255, 255];
  let flames = [], smoke = [], flashes = [];
  let waveActive = false, wavePhase = 0, waveNext = 220;
  let spotT = 0;

  // ---- Crowd ----
  function buildCrowd() {
    const r = rng(7421 + W);
    const pal = [team, team, '#f5f5f5', '#c62828', '#fdd835', '#1565c0', '#1b1b1b', '#e65100', '#6a1b9a', '#2e7d32', '#795548'];
    crowd = [];
    // Side stands: outside the sidelines, y=60 to y=130
    for (let sy = 60; sy < 130; sy += 2) {
      const lx = Math.round(FLX(sy)), rx = Math.round(FRX(sy));
      const step = sy < 90 ? 2 : 3;
      for (let x = 2; x < lx - 1; x += step) {
        if (r() < 0.11) continue;
        crowd.push({ x, y: sy, c: pal[Math.floor(r() * pal.length)], up: false, side: -1 });
      }
      for (let x = rx + 2; x < W - 2; x += step) {
        if (r() < 0.11) continue;
        crowd.push({ x, y: sy, c: pal[Math.floor(r() * pal.length)], up: false, side: 1 });
      }
    }
    // Far end stands: horseshoe crowd, y=26 to y=56
    for (let sy = 26; sy < 56; sy += 2) {
      const spread = Math.round(W * 0.44 * Math.pow((57 - sy) / 32, 0.45));
      const step = sy < 42 ? 3 : 2;
      for (let x = VP_X - spread; x < VP_X + spread; x += step) {
        if (r() < 0.13) continue;
        crowd.push({ x: Math.round(x), y: sy, c: pal[Math.floor(r() * pal.length)], up: false, side: 0 });
      }
    }
  }

  // ---- Snow / confetti ----
  function buildSnow() {
    flakes = [];
    const count = Math.round(W * (ny ? 0.28 : 0.52));
    for (let i = 0; i < count; i++) {
      const big = Math.random() < 0.22;
      flakes.push({
        x: Math.random() * W, y: Math.random() * H,
        vy: big ? 0.8 + Math.random() * 0.5 : 0.3 + Math.random() * 0.3,
        sway: Math.random() * Math.PI * 2, size: big ? 2 : 1,
        a: big ? 0.9 : 0.5 + Math.random() * 0.35,
        c: ny ? CONF[Math.floor(Math.random() * CONF.length)] : null,
      });
    }
  }

  function moveSnow() {
    const wind = Math.sin(frame / 85) * 0.22;
    for (const f of flakes) {
      f.sway += 0.055; f.y += f.vy; f.x += wind + Math.sin(f.sway) * 0.22;
      if (f.y > H + 2) { f.y = -2; f.x = Math.random() * W; }
      if (f.x < -3) f.x += W + 6; else if (f.x > W + 3) f.x -= W + 6;
    }
  }

  function drawFlakes() {
    for (const f of flakes) {
      ctx.globalAlpha = f.a;
      if (f.c) {
        ctx.fillStyle = f.c;
        const h = Math.sin(f.sway * 2) > 0;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), h ? f.size + 1 : 1, h ? 1 : f.size + 1);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---- Draw routines ----

  function drawSky() {
    const grd = ctx.createLinearGradient(0, 0, 0, VP_Y + 22);
    grd.addColorStop(0, '#010210');
    grd.addColorStop(1, ny ? '#080230' : '#05122a');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, VP_Y + 22);
    // Horizon glow where sky meets far stands
    const hor = ctx.createLinearGradient(0, VP_Y - 2, 0, VP_Y + 16);
    hor.addColorStop(0, 'rgba(8,12,28,0)');
    hor.addColorStop(1, 'rgba(8,12,28,0.9)');
    ctx.fillStyle = hor; ctx.fillRect(0, VP_Y - 2, W, 18);

    // Stars
    const sr = rng(5555);
    for (let i = 0; i < Math.round(W / 4.2); i++) {
      const sx = Math.floor(sr() * W);
      const sy = Math.floor(sr() * (VP_Y + 1));
      const twink = i % 5 === 0 ? (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(frame * 0.1 + i * 2.1))) : 1;
      ctx.globalAlpha = (0.3 + sr() * 0.7) * twink;
      ctx.fillStyle = i % 11 === 0 ? '#fff4d4' : '#b8caff';
      ctx.fillRect(sx, sy, 1, 1);
    }
    ctx.globalAlpha = 1;

    if (moon && moon.a > 0) drawMoon();

    if (skyFlash > 0.02) {
      ctx.fillStyle = rgba(flashRgb, Math.min(0.28, skyFlash * 0.28));
      ctx.fillRect(0, 0, W, VP_Y + 4);
    }
  }

  function drawMoon() {
    const { x, y, r, a } = moon;
    ctx.save(); ctx.globalAlpha = a;
    const halo = ctx.createRadialGradient(x, y, r, x, y, r * 2.6);
    halo.addColorStop(0, 'rgba(255,242,196,0.38)');
    halo.addColorStop(1, 'rgba(255,242,196,0)');
    ctx.fillStyle = halo; ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
    ctx.fillStyle = '#fff5d8';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(210,190,145,0.5)';
    for (const [cx2, cy2, cr] of [[-5, -4, 2.5], [4, 2, 3.5], [-2, 6, 2], [5, -6, 1.5], [-7, 3, 1.5]]) {
      ctx.beginPath(); ctx.arc(x + cx2, y + cy2, cr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawTowers() {
    // Two light banks at upper corners: each has a pole, arm, and floodlight bank
    for (const [fx, side] of [[0.07, 1], [0.93, -1]]) {
      const tx = Math.round(W * fx), ty = 10;
      // Pole
      ctx.fillStyle = '#2a2d3e';
      ctx.fillRect(tx - 1, ty, 2, 18);
      // Arm toward field
      const ax = side > 0 ? tx : tx - 10;
      ctx.fillRect(ax, ty + 2, 10, 2);
      // Light bank casing
      const lx = side > 0 ? tx + 2 : tx - 12;
      ctx.fillStyle = '#1f2130';
      ctx.fillRect(lx, ty, 10, 6);
      // Individual bulbs
      ctx.fillStyle = '#fffde0';
      for (let li = 0; li < 3; li++) for (let lj = 0; lj < 2; lj++) ctx.fillRect(lx + 1 + li * 3, ty + 1 + lj * 2, 2, 1);
      // Glow halo
      const glx = lx + 5, gly = ty + 3;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gw = ctx.createRadialGradient(glx, gly, 1, glx, gly, 32);
      gw.addColorStop(0, 'rgba(255,248,200,0.5)');
      gw.addColorStop(1, 'rgba(255,248,200,0)');
      ctx.fillStyle = gw; ctx.fillRect(glx - 34, gly - 34, 68, 68);
      // Beam toward field
      const bg = ctx.createLinearGradient(glx, gly, VP_X, H);
      bg.addColorStop(0, 'rgba(255,248,195,0.08)');
      bg.addColorStop(1, 'rgba(255,248,195,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(glx - 1, gly); ctx.lineTo(glx + 1, gly);
      ctx.lineTo(VP_X + side * 25, H); ctx.lineTo(VP_X - side * 25, H);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawSearchlights() {
    if (spotT < 1) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const len = 56, half = 0.07;
    [[0.07, 0], [0.93, 2.3]].forEach(([fx, ph]) => {
      const ox = Math.round(W * fx), oy = 13;
      const ang = -Math.PI * 0.6 + Math.sin(spotT * 0.55 + ph) * 0.6;
      const c = hexToRgb(team);
      const a = show ? 0.35 : 0.18;
      const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len);
      g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ox - 1, oy);
      ctx.lineTo(ox + Math.cos(ang - half) * len, oy + Math.sin(ang - half) * len);
      ctx.lineTo(ox + Math.cos(ang + half) * len, oy + Math.sin(ang + half) * len);
      ctx.lineTo(ox + 1, oy);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawFireworks() {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const r of rockets) {
      ctx.fillStyle = '#fff5c8'; ctx.fillRect(Math.round(r.x), Math.round(r.y), 1, 2);
    }
    for (const s of sparks) {
      if (s.tw && Math.random() < 0.4) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, s.a));
      ctx.fillStyle = s.c;
      if (s.big && s.a > 0.4) {
        ctx.globalAlpha = s.a * 0.25;
        ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 1, 3, 3);
        ctx.globalAlpha = Math.min(1, s.a);
      }
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function drawSantaFx() {
    for (const t of trail) {
      const tx = Math.round(t.x), ty = Math.round(t.y);
      const tw = t.a * (0.6 + 0.4 * Math.sin(frame * 0.65 + t.h));
      ctx.fillStyle = `hsla(${t.h},100%,66%,${tw * 0.28})`; ctx.fillRect(tx - 1, ty - 1, 3, 3);
      ctx.fillStyle = `hsla(${t.h},100%,88%,${tw})`; ctx.fillRect(tx, ty, 1, 1);
      if (t.star && tw > 0.5) { ctx.fillRect(tx - 2, ty, 5, 1); ctx.fillRect(tx, ty - 2, 1, 5); }
    }
    if (santa) {
      const sy = santa.y + Math.sin(santa.t / 5) * 1.3, sf = Math.floor(santa.t / 3);
      drawSanta(ctx, santa.x, sy, santa.dir, sf);
      if (moon && moon.a > 0.05) {
        ctx.save(); ctx.beginPath(); ctx.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2); ctx.clip();
        ctx.globalAlpha = moon.a; drawSanta(ctx, santa.x, sy, santa.dir, sf, true); ctx.restore();
      }
    }
    for (const g of gifts) drawGift(ctx, g.x - 2, g.y - 2, g.c);
    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / 16);
      for (let i = 0; i < 8; i++) {
        const ang = i * Math.PI / 4 + p.spin, d2 = 1 + p.t * 0.5;
        ctx.fillStyle = GIFTS[i % GIFTS.length][i % 2];
        ctx.fillRect(Math.round(p.x + Math.cos(ang) * d2), Math.round(p.y + Math.sin(ang) * d2 - p.t * 0.15), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawFarStands() {
    // Dark structural background (far end stands, y=22 to y=63)
    ctx.fillStyle = '#0d1020';
    ctx.fillRect(0, 22, W, 41);
    // Far crowd: horseshoe rows
    for (const p of crowd) {
      if (p.side !== 0) continue;
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y - (p.up ? 1 : 0), 1, 1);
    }
    // Camera flashes
    for (const f of flashes) {
      if (f.y < 58) { ctx.fillStyle = `rgba(255,255,255,${f.a})`; ctx.fillRect(f.x, f.y, 2, 2); }
    }
    // Phone screens in far crowd
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const pr = rng(8880 + Math.floor(frame / 7));
    const farCrowd = crowd.filter((p) => p.side === 0);
    for (let k = 0; k < Math.ceil(farCrowd.length * 0.04); k++) {
      const fp = farCrowd[Math.floor(pr() * farCrowd.length)];
      if (fp) { ctx.fillStyle = `rgba(190,215,255,${0.28 + pr() * 0.28})`; ctx.fillRect(fp.x, fp.y, 2, 1); }
    }
    ctx.restore();

    // LED ribbon at y=56: base of far stands
    ctx.fillStyle = '#030408'; ctx.fillRect(0, 56, W, 4);
    const lc = show ? `hsl(${(frame * 15) % 360},100%,62%)` : ny ? `hsl(${(frame * 4) % 360},100%,60%)` : teamLite;
    ledTicker(`SUPERBOWL RIVALS  *  GO ${fanName}!  *  `, 56, -0.75, lc);

    // Jumbotron screen centered above the far stands
    drawJumbotron();
  }

  function drawJumbotron() {
    const bw = Math.min(60, Math.round(W * 0.22));
    const bh = 22, bx = Math.round(VP_X - bw / 2), by = 8;
    // Outer glow
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = rgba(teamRgb, show ? 0.18 : 0.08);
    ctx.fillRect(bx - 5, by - 2, bw + 10, bh + 6);
    ctx.restore();
    // Bezel
    ctx.fillStyle = '#181a26'; ctx.fillRect(bx - 2, by - 1, bw + 4, bh + 3);
    ctx.fillStyle = shade(team, 0.6); ctx.fillRect(bx - 2, by - 1, bw + 4, 1); ctx.fillRect(bx - 2, by + bh + 1, bw + 4, 1);
    // Screen
    ctx.fillStyle = '#030408'; ctx.fillRect(bx, by, bw, bh);
    ctx.save(); ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip();
    jumbotronContent(bx, by, bw, bh);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let yy = by + 1; yy < by + bh; yy += 2) ctx.fillRect(bx, yy, bw, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(bx, by, bw, 2);
    ctx.restore();
  }

  function jumbotronContent(x, y, w, h) {
    const mid = x + w / 2;
    const center = (s, yy, c, sc = 1) => pxText(ctx, s, Math.round(mid - textW(s, sc) / 2), yy, c, sc);
    const blink = Math.floor(frame / 5) % 2;
    if (show) {
      center(show.kind === 'pyro' ? 'FIRE!' : 'YAAAA!', y + 7, `hsl(${(frame * 12) % 360},100%,62%)`, 2);
      return;
    }
    const page = Math.floor(frame / 95) % 4;
    if (page === 0) {
      center('RANK', y + 2, '#9fb3ff');
      center(rankStr, y + 9, '#ffe14d', 2);
      center(tierStr, y + 16, teamLite);
    } else if (page === 1) {
      const msg = `WELCOME ${fanName}  `;
      const tw = textW(msg) + 8, off = (frame * 1.0 + 50) % tw;
      pxText(ctx, msg, x + w - off, y + 8, '#ffe14d');
      pxText(ctx, msg, x + w - off + tw, y + 8, '#ffe14d');
    } else if (page === 2 && ny) {
      center('HAPPY', y + 2, '#ffffff');
      center('NEW YEAR', y + 9, blink ? '#ff4f9a' : '#ffd23f');
      center('2027!', y + 16, blink ? '#ffd23f' : '#ff4f9a');
    } else {
      center("LET'S", y + 2, '#ffffff');
      center('GO!', y + 9, blink ? '#ffe14d' : teamLite, 2);
      center('MAKE NOISE', y + 16, '#888888');
    }
  }

  function drawGoalPost() {
    // Goal post at the far goal line center (d=11/12 ≈ y=64)
    const gy = Math.round(FY(11 / 12));
    const gx = VP_X;
    const crossY = gy - 12, postTop = gy - 24, cbHalf = 5;
    // Glow behind post
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gpg = ctx.createRadialGradient(gx, crossY, 1, gx, crossY, 14);
    gpg.addColorStop(0, 'rgba(255,235,80,0.28)'); gpg.addColorStop(1, 'rgba(255,235,80,0)');
    ctx.fillStyle = gpg; ctx.fillRect(gx - 16, postTop - 2, 32, gy - postTop + 4); ctx.restore();
    // Post
    ctx.fillStyle = '#ede82a';
    ctx.fillRect(gx, crossY, 1, gy - crossY);               // support
    ctx.fillRect(gx - cbHalf, crossY, cbHalf * 2 + 1, 1);   // crossbar
    ctx.fillRect(gx - cbHalf, postTop, 1, crossY - postTop); // left upright
    ctx.fillRect(gx + cbHalf, postTop, 1, crossY - postTop); // right upright
  }

  function drawField() {
    const farY = Math.round(FY(1)); // ≈ 62

    // Outer stand/concrete area (outside the sidelines, below the far stands)
    ctx.fillStyle = STAND_BG;
    ctx.fillRect(0, farY, W, H - farY);

    // Inner field: clipped to the perspective trapezoid
    const hfar = Math.round(FHW(farY));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(VP_X - hfar, farY);
    ctx.lineTo(VP_X + hfar, farY);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.clip();

    // 12 strips: i=0 near end zone (y≈148–180), i=11 far end zone (y≈62–64)
    for (let i = 0; i < 12; i++) {
      const y1 = Math.round(FY(i / 12));
      const y2 = Math.round(FY((i + 1) / 12));
      ctx.fillStyle = i === 0 ? shade(team, 0.72)
        : i === 11 ? '#1b3620'
        : i % 2 === 0 ? G1 : G2;
      ctx.fillRect(0, y2, W, y1 - y2);
    }

    // Subtle gradient on the near end zone
    {
      const nearGL = Math.round(FY(1 / 12));
      const g = ctx.createLinearGradient(0, nearGL, 0, H);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, `rgba(${teamRgb.join(',')},0.1)`);
      ctx.fillStyle = g; ctx.fillRect(0, nearGL, W, H - nearGL);
    }

    // Sideline white boundary lines
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(VP_X, VP_Y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W, H); ctx.lineTo(VP_X, VP_Y); ctx.stroke();

    // Yard lines (every 10 yards = every 1/12 depth)
    for (let i = 1; i <= 11; i++) {
      const y = Math.round(FY(i / 12));
      ctx.strokeStyle = i === 1 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.72)';
      ctx.lineWidth = i === 1 ? 1.5 : 1;
      ctx.beginPath(); ctx.moveTo(FLX(y), y); ctx.lineTo(FRX(y), y); ctx.stroke();
    }

    // 50-yard line extra bright + midfield logo
    {
      const y50 = Math.round(FY(0.5));
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(FLX(y50), y50); ctx.lineTo(FRX(y50), y50); ctx.stroke();
      const er = Math.max(2, Math.round(FHW(y50) * 0.14));
      ctx.strokeStyle = shade(team, 0.85); ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(VP_X, y50, er, Math.max(2, Math.round(er * 0.3)), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Hash marks
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    for (let i = 1; i <= 10; i++) {
      const y = Math.round(FY((i + 1) / 12));
      const hw = Math.round(FHW(y));
      const inset = Math.round(hw * 0.28);
      ctx.fillRect(VP_X - hw + inset, y, 2, 1);
      ctx.fillRect(VP_X + hw - inset - 2, y, 2, 1);
    }

    ctx.restore(); // end field clip
  }

  function drawSideStands() {
    // Side crowd pixels in the outer trapezoid (pre-positioned outside sidelines)
    for (const p of crowd) {
      if (p.side === 0) continue;
      const up2 = p.up || (waveActive && Math.abs(p.y - 65 - wavePhase * 65) < 7);
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y - (up2 ? 1 : 0), 1, p.y > 92 ? 2 : 1);
      if (p.y > 92) { ctx.fillStyle = '#d8a87c'; ctx.fillRect(p.x, p.y - 1 - (up2 ? 1 : 0), 1, 1); }
    }
    // Camera flashes
    for (const f of flashes) {
      if (f.y >= 60) { ctx.fillStyle = `rgba(255,255,255,${f.a})`; ctx.fillRect(f.x, f.y, 2, 2); }
    }
    // Phone screens in side crowd
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const pr2 = rng(8881 + Math.floor(frame / 7));
    const sideCrowd = crowd.filter((p) => p.side !== 0);
    for (let k = 0; k < Math.ceil(sideCrowd.length * 0.025); k++) {
      const fp = sideCrowd[Math.floor(pr2() * sideCrowd.length)];
      if (fp) { ctx.fillStyle = `rgba(190,215,255,${0.22 + pr2() * 0.26})`; ctx.fillRect(fp.x, fp.y - 1, 2, 1); }
    }
    ctx.restore();

    // Lower LED boards along the near sideline area (y≈128, outside the field)
    const lry = 128;
    const lrMsg = ny ? `FIREWORKS FESTIVAL  *  HAPPY NEW YEAR 2027!  *  ` : `TOUCHDOWN  *  MAKE SOME NOISE  *  DEFENSE!  *  `;
    const lrc = show ? (frame % 4 < 2 ? '#ffffff' : '#ffd54f') : ny ? `hsl(${(frame * 5 + 160) % 360},100%,60%)` : '#ffd54f';
    const llx = Math.round(FLX(lry)), lrx = Math.round(FRX(lry));
    ctx.fillStyle = '#030408';
    if (llx > 2) ctx.fillRect(0, lry, llx, 4);
    if (lrx < W - 2) ctx.fillRect(lrx, lry, W - lrx, 4);
    if (llx > 2) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, lry, llx, 4); ctx.clip();
      ledTicker(lrMsg, lry, -0.5, lrc); ctx.restore();
    }
    if (lrx < W - 2) {
      ctx.save(); ctx.beginPath(); ctx.rect(lrx, lry, W - lrx, 4); ctx.clip();
      ledTicker(lrMsg, lry, 0.5, lrc); ctx.restore();
    }
  }

  // ---- Pyro cannons at the near corners ----
  const cannonXs = () => [0.04, 0.2, 0.8, 0.96].map((f) => Math.round(W * f));
  const flameH = (f) => Math.round(42 * Math.max(0, Math.min(1, f.t / 3, (f.len - f.t) / 4)));

  function drawPyro() {
    const xs = cannonXs();
    for (const x of xs) {
      ctx.fillStyle = '#1f2130'; ctx.fillRect(x - 3, H - 6, 6, 6);
      ctx.fillStyle = '#3a3f52'; ctx.fillRect(x - 2, H - 7, 4, 1);
    }
    if (!flames.length) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,100,20,${Math.min(0.12, flames.length * 0.025)})`; ctx.fillRect(0, H - 55, W, 55);
    for (const f of flames) {
      const fh = flameH(f);
      const fg = ctx.createRadialGradient(f.x, H - fh * 0.4, 1, f.x, H - fh * 0.4, fh + 5);
      fg.addColorStop(0, 'rgba(255,130,30,0.38)'); fg.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = fg; ctx.fillRect(f.x - fh - 8, H - fh * 1.5 - 8, fh * 2 + 16, fh * 1.5 + 16);
    }
    ctx.restore();
    for (const f of flames) {
      const fh = flameH(f);
      for (let yi = 0; yi < fh; yi += 2) {
        const q = yi / Math.max(1, fh);
        const bulge = Math.sin(Math.min(1, q * 1.5) * Math.PI) * 4;
        const fw = Math.max(1, Math.round((1 - q) * 7 + bulge + Math.random() * 3 - 1));
        const jx = Math.round((Math.random() - 0.5) * 4 * q);
        ctx.fillStyle = q < 0.2 ? '#fffacc' : q < 0.45 ? '#ffd23f' : q < 0.72 ? '#ff7c1a' : '#cc2a0e';
        ctx.fillRect(Math.round(f.x - fw / 2) + jx, H - 2 - yi, fw, 2);
      }
    }
  }

  function drawSmoke() {
    for (const s of smoke) {
      ctx.fillStyle = `rgba(195,200,215,${s.a})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawSnowCover() {
    const sr = rng(5544 + W);
    ctx.fillStyle = 'rgba(235,242,255,0.7)';
    for (let i = 0; i < W * 1.4; i++) {
      ctx.fillRect(Math.floor(sr() * W), 25 + Math.floor(sr() * 55), 1 + Math.floor(sr() * 2), 1);
    }
  }

  // ---- LED ticker ----
  function ledTicker(msg, y, speed, color) {
    const tw = textW(msg) + 4;
    const off = (((frame * speed) % tw) + tw) % tw;
    for (let x = off - tw; x < W + tw; x += tw) pxText(ctx, msg, x, y, color);
    ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(0, y, W, 1);
  }

  // ---- Main draw ----
  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawSky();
    drawSearchlights();
    drawFireworks();
    drawSantaFx();
    drawTowers();
    drawFarStands();
    drawGoalPost();
    drawField();
    drawSideStands();
    drawPyro();
    drawSmoke();
    if (snowy) drawSnowCover();
    if (snowy || ny) drawFlakes();
  }

  // ---- Show system ----
  function burst(r) {
    const pal = [rgb(...mixRgb(team, 0.3)), '#ffd54f', '#ffffff', `hsl(${Math.floor(Math.random() * 360)},100%,62%)`];
    const types = ['peony', 'ring', 'willow', 'crackle'];
    const type = types[Math.floor(Math.random() * types.length)];
    const c1 = type === 'willow' ? '#ffcc66' : pal[Math.floor(Math.random() * pal.length)];
    const c2 = pal[Math.floor(Math.random() * pal.length)];
    const n = type === 'ring' ? 28 : 42;
    for (let i = 0; i < n; i++) {
      const ang = type === 'ring' ? (i / n) * Math.PI * 2 : Math.random() * Math.PI * 2;
      const sp = type === 'ring' ? 1.5 : 0.3 + Math.random() * 1.5;
      sparks.push({
        x: r.x, y: r.y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp * 0.88,
        a: 1.1, c: i % 3 ? c1 : c2,
        d: type === 'willow' ? 0.015 : 0.028,
        g: type === 'willow' ? 0.025 : 0.014,
        tw: type === 'crackle', big: true,
      });
    }
    skyFlash = Math.min(0.9, skyFlash + 0.5);
    flashRgb = c1.startsWith('#') ? hexToRgb(c1) : [255, 255, 255];
    for (let k = 0; k < 6; k++) flashes.push({ x: Math.floor(Math.random() * W), y: 15 + Math.floor(Math.random() * 42), a: 1 });
  }

  function startShow() {
    const kinds = ny ? ['pyro', 'fireworks', 'fireworks', 'both'] : ['pyro'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    show = { kind, t: 0, len: kind === 'pyro' ? 80 : 120 };
  }

  function moveShow() {
    if (!show) { if (--showNext <= 0) startShow(); }
    else {
      const t = show.t++;
      if (show.kind !== 'pyro' && t < 100 && t % 8 === 0) {
        const extra = t % 24 === 0;
        for (let k = 0; k < (extra ? 2 : 1); k++)
          rockets.push({ x: W * (0.05 + Math.random() * 0.9), y: VP_Y - 2, vx: (Math.random() - 0.5) * 0.4, vy: -(1.4 + Math.random() * 0.7), ty: 2 + Math.random() * 14 });
      }
      if (show.kind !== 'fireworks' && t % 20 === 0 && t <= 60) {
        const xs = cannonXs(), step = t / 20;
        const picks = step === 0 ? [0, 3] : step === 1 ? [1, 2] : step === 2 ? [0, 3] : [0, 1, 2, 3];
        for (const i of picks) flames.push({ x: xs[i], t: 0, len: 15 });
      }
      for (let k = 0; k < Math.ceil(crowd.length / 15); k++) {
        const p = crowd[Math.floor(Math.random() * crowd.length)]; if (p) p.up = true;
      }
      if (show.t >= show.len) {
        show = null;
        showNext = ny ? 180 + Math.floor(Math.random() * 130) : 420 + Math.floor(Math.random() * 240);
      }
    }
    rockets = rockets.filter((r) => {
      r.x += r.vx; r.y += r.vy; r.vy += 0.03;
      sparks.push({ x: r.x, y: r.y + 1, vx: (Math.random() - 0.5) * 0.12, vy: 0.12, a: 0.65, c: '#ffb74d', d: 0.08, g: 0, tw: false, big: false });
      if (r.y <= r.ty || r.vy > -0.3) { burst(r); return false; }
      return true;
    });
    sparks = sparks.filter((s) => {
      s.vx *= 0.96; s.vy = s.vy * 0.96 + s.g; s.x += s.vx; s.y += s.vy; s.a -= s.d;
      return s.a > 0 && s.y < VP_Y + 12;
    });
    skyFlash *= 0.82;
    flames = flames.filter((f) => {
      f.t++;
      if (flameH(f) > 12 && f.t % 2 === 0)
        smoke.push({ x: f.x + (Math.random() - 0.5) * 4, y: H - flameH(f), r: 2, a: 0.25, vx: (Math.random() - 0.5) * 0.35, vy: -0.28 });
      return f.t < f.len;
    });
    smoke = smoke.filter((s) => { s.x += s.vx; s.y += s.vy; s.r += 0.25; s.a -= 0.0055; return s.a > 0; });
    spotT += show ? 0.1 : 0.038;
    if (!waveActive) { if (--waveNext <= 0) { waveActive = true; wavePhase = -0.1; } }
    else if ((wavePhase += 0.025) > 1.1) { waveActive = false; waveNext = 200 + Math.floor(Math.random() * 180); }
  }

  // ---- Santa logic ----
  function moveSanta() {
    trail = trail.map((t) => ({ ...t, a: t.a - 0.02, y: t.y + 0.1, x: t.x + t.vx })).filter((t) => t.a > 0);
    gifts = gifts.filter((g) => {
      g.vy += 0.05; g.vx *= 0.97; g.x += g.vx; g.y += g.vy;
      if (g.y < g.land) return true;
      pops.push({ x: g.x, y: g.y, t: 0, spin: Math.random() });
      for (const p of crowd) if (Math.abs(p.x - g.x) < 7 && Math.abs(p.y - g.y) < 5) p.up = true;
      return false;
    });
    pops = pops.filter((p) => ++p.t < 16);
    if (moon) { moon.a = santa ? Math.min(1, moon.a + 0.03) : moon.a - 0.012; if (moon.a <= 0) moon = null; }
    if (!santa) {
      if (--santaNext <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        santa = { dir, x: dir > 0 ? -100 : W + 100, y: 8 + Math.floor(Math.random() * 7), t: 0, drop: 20 };
        if (Math.random() < 0.4) moon = { x: Math.round(W * (0.28 + Math.random() * 0.44)), y: 10, r: 10, a: 0 };
      }
      return;
    }
    santa.t++;
    santa.x += santa.dir * 2.5;
    const hue = (santa.t * 9) % 360, d = santa.dir;
    for (let k = 0; k < 3; k++)
      trail.push({ x: santa.x - d * (1 + Math.random() * 2), y: santa.y - 5 + Math.random() * 7, a: 0.92, h: (hue + Math.random() * 50) % 360, vx: -d * Math.random() * 0.3, star: Math.random() < 0.1 });
    trail.push({ x: santa.x + d * (34 + Math.random() * 56), y: santa.y - 1, a: 0.55, h: (hue + 180) % 360, vx: -d * 0.18, star: false });
    const sackX = santa.x + d * 5;
    if (--santa.drop <= 0 && sackX > 10 && sackX < W - 10) {
      santa.drop = 18 + Math.floor(Math.random() * 24);
      gifts.push({ x: sackX, y: santa.y - 18, vx: d * (0.5 + Math.random() * 0.8), vy: -0.5, c: GIFTS[Math.floor(Math.random() * GIFTS.length)], land: 28 + Math.random() * 28 });
    }
    if ((d > 0 && santa.x > W + 12) || (d < 0 && santa.x < -12)) {
      santa = null; santaNext = 500 + Math.floor(Math.random() * 500);
    }
  }

  // ---- Tick / resize ----
  function tick() {
    frame++;
    if (snowy || ny) { moveSnow(); moveSanta(); }
    moveShow();
    if (frame % 4 === 0) {
      for (let i = 0; i < crowd.length / 40; i++) {
        const p = crowd[Math.floor(Math.random() * crowd.length)]; if (p) p.up = !p.up;
      }
      flashes = flashes.map((f) => ({ ...f, a: f.a - 0.3 })).filter((f) => f.a > 0);
      if (Math.random() < 0.6) {
        const fc = crowd[Math.floor(Math.random() * crowd.length)];
        if (fc) flashes.push({ x: fc.x, y: fc.y, a: 1 });
      }
    }
    draw();
  }

  function resize() {
    const aspect = Math.max(0.5, Math.min(2.5, window.innerWidth / Math.max(1, window.innerHeight)));
    W = Math.round(H * aspect);
    VP_X = W / 2;
    cv.width = W; cv.height = H;
    ctx.imageSmoothingEnabled = false;
    buildCrowd();
    if (snowy || ny) buildSnow();
    draw();
  }

  resize();
  window.addEventListener('resize', resize);
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) timer = setInterval(tick, 45);
  return () => { clearInterval(timer); window.removeEventListener('resize', resize); cv.remove(); };
}
