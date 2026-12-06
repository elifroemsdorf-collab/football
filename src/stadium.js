// Main-menu background: the view from the near sideline of a night game —
// your team on the bench in front, the field stretching away, and packed stands
// across the field under the lights. Drawn as low-res pixel art, scaled up.
import { JERSEY_COLORS, HELMET_COLORS, glowFor, metalFor, heroFor } from './constants.js';
import { drawCapeBack, drawGrinchBack } from './xmas-art.js';

const H = 180; // virtual pixel height; width follows the window's shape

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
const shade = (hex, f) => { const [r, g, b] = hexToRgb(hex); return rgb(r * f, g * f, b * f); };

// Small deterministic random so the crowd doesn't reshuffle on every redraw
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Holiday season: it snows on the menu from Nov 25 through Jan 10 (by the player's clock)
export function holidaySeason(d = new Date()) {
  const m = d.getMonth(), day = d.getDate();
  return (m === 10 && day >= 25) || m === 11 || (m === 0 && day <= 10);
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

export function mountStadium(host, teamColor = 'blue', helmetColor = null, { cape = null, crown = false } = {}) {
  const grinch = teamColor === 'grinch';
  const cv = document.createElement('canvas');
  cv.className = 'stadium-bg';
  cv.setAttribute('aria-hidden', 'true');
  host.prepend(cv);
  const ctx = cv.getContext('2d');
  const team = JERSEY_COLORS[teamColor] || JERSEY_COLORS.blue;
  const hero = heroFor(team); // hero costume (shop)
  const helmet = hero ? hero.helmet : HELMET_COLORS[helmetColor] || team;
  const metal = metalFor(team); // #2 silver / #3 bronze leaderboard skin
  let W = 320, crowd = [], flashes = [], timer = null, flakes = [], frame = 0;
  const snowy = holidaySeason();
  // Santa flies across the sky every so often during the holidays (first one soon after you open the menu)
  let santa = null, santaNext = 90 + Math.floor(Math.random() * 90), trail = [];
  let moon = null, gifts = [], pops = []; // some flights pass a big moon; presents he drops; confetti where they land

  // Horizon layout (virtual pixels)
  const SKY_END = 46, UPPER_TOP = 34, UPPER_END = 60, BAND_END = 65, LOWER_END = 92, WALL_END = 98;
  const NEAR_LINE = 160;

  function buildCrowd() {
    const r = rng(1234 + W);
    const palette = [team, team, '#f5f5f5', '#e53935', '#fdd835', '#1e88e5', '#151515', '#fb8c00', '#8e24aa', '#2e7d32'];
    crowd = [];
    for (const [y0, y1, rows] of [[UPPER_TOP + 2, UPPER_END - 1, 0], [BAND_END + 1, LOWER_END - 1, 1]]) {
      for (let y = y0; y < y1; y += 2) {
        // Upper deck is drawn smaller/denser to feel farther away
        const step = rows === 0 ? 2 : 3;
        for (let x = (y % 4 === 0 ? 0 : 1); x < W; x += step) {
          if (r() < 0.08) continue; // empty seat
          crowd.push({ x, y, c: palette[Math.floor(r() * palette.length)], up: false, big: rows === 1 });
        }
      }
    }
  }

  function resize() {
    const aspect = Math.max(0.5, window.innerWidth / Math.max(1, window.innerHeight));
    W = Math.round(H * aspect);
    cv.width = W; cv.height = H;
    ctx.imageSmoothingEnabled = false;
    buildCrowd();
    if (snowy) buildSnow();
    draw();
  }

  // Falling snow: a few hundred flakes; bigger ones are closer and fall faster
  function buildSnow() {
    flakes = [];
    const count = Math.round(W * 0.55);
    for (let i = 0; i < count; i++) {
      const near = Math.random() < 0.25;
      flakes.push({
        x: Math.random() * W, y: Math.random() * H,
        vy: near ? 0.9 + Math.random() * 0.6 : 0.35 + Math.random() * 0.35,
        sway: Math.random() * Math.PI * 2, size: near ? 2 : 1, a: near ? 0.95 : 0.55 + Math.random() * 0.3,
      });
    }
  }
  function moveSnow() {
    const wind = Math.sin(frame / 90) * 0.25;
    for (const f of flakes) {
      f.sway += 0.06;
      f.y += f.vy;
      f.x += wind + Math.sin(f.sway) * 0.25;
      if (f.y > H) { f.y = -2; f.x = Math.random() * W; }
      if (f.x < -2) f.x += W + 4; else if (f.x > W + 2) f.x -= W + 4;
    }
  }
  // Snow settled on the roof, the wall and the grass
  function drawSnowCover(top) {
    ctx.fillStyle = 'rgba(240,246,255,0.9)';
    ctx.fillRect(0, UPPER_TOP - 3, W, 1);
    ctx.fillRect(0, LOWER_END - 1, W, 1);
    const r = rng(4242 + W);
    for (let i = 0; i < W * 2.2; i++) {
      const y = top + 1 + Math.floor(r() * (H - top - 1));
      const x = Math.floor(r() * W);
      ctx.fillStyle = `rgba(240,246,255,${0.35 + r() * 0.45})`;
      ctx.fillRect(x, y, 1 + Math.floor(r() * 3), 1);
    }
    // Drifts along the near sideline
    ctx.fillStyle = 'rgba(236,243,255,0.85)';
    for (let x = 0; x < W; x += 9) ctx.fillRect(x, NEAR_LINE + 2, 5 + ((x * 7) % 5), 1 + ((x * 3) % 2));
  }
  function drawFlakes() {
    for (const f of flakes) {
      ctx.fillStyle = `rgba(255,255,255,${f.a})`;
      ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
    }
  }

  function draw() {
    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, SKY_END);
    sky.addColorStop(0, '#02040c');
    sky.addColorStop(1, '#0e1838');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, SKY_END);
    const sr = rng(77);
    ctx.fillStyle = '#9fb3ff';
    for (let i = 0; i < W / 12; i++) ctx.fillRect(Math.floor(sr() * W), Math.floor(sr() * 22), 1, 1);
    if (moon && moon.a > 0) drawMoon();

    // Light towers with glowing banks of lights
    for (const fx of [0.12, 0.88]) {
      const x = Math.round(W * fx);
      ctx.fillStyle = '#2a2f3d'; ctx.fillRect(x - 1, 8, 2, UPPER_TOP - 6);
      const glow = ctx.createRadialGradient(x, 7, 1, x, 7, 34);
      glow.addColorStop(0, 'rgba(255,250,220,0.55)'); glow.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = glow; ctx.fillRect(x - 36, 0, 72, 44);
      ctx.fillStyle = '#3b4152'; ctx.fillRect(x - 9, 2, 18, 9);
      ctx.fillStyle = '#fffbe0';
      for (let lx = -8; lx < 8; lx += 3) for (let ly = 3; ly < 10; ly += 3) ctx.fillRect(x + lx, ly, 2, 2);
    }

    // Santa's sleigh and its glowing rainbow trail of stardust
    for (const s of trail) {
      const x = Math.round(s.x), y = Math.round(s.y), tw = s.a * (0.65 + 0.35 * Math.sin(frame * 0.7 + s.h));
      ctx.fillStyle = `hsla(${s.h},100%,65%,${tw * 0.3})`; ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = `hsla(${s.h},100%,85%,${tw})`; ctx.fillRect(x, y, 1, 1);
      if (s.star && tw > 0.5) { ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x, y - 2, 1, 5); }
    }
    if (santa) {
      const sy = santa.y + Math.sin(santa.t / 5) * 1.5, sf = Math.floor(santa.t / 3);
      drawSanta(ctx, santa.x, sy, santa.dir, sf);
      if (moon && moon.a > 0.05) { // in front of the moon he's a dark silhouette
        ctx.save(); ctx.beginPath(); ctx.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2); ctx.clip();
        ctx.globalAlpha = moon.a; drawSanta(ctx, santa.x, sy, santa.dir, sf, true); ctx.restore();
      }
    }

    // Stands: upper deck, team-colored facade band, lower deck
    ctx.fillStyle = '#1a1d27'; ctx.fillRect(0, UPPER_TOP, W, UPPER_END - UPPER_TOP);
    ctx.fillStyle = '#11131a'; ctx.fillRect(0, UPPER_TOP - 2, W, 2); // roof edge
    ctx.fillStyle = shade(team, 0.55); ctx.fillRect(0, UPPER_END, W, BAND_END - UPPER_END);
    ctx.fillStyle = shade(team, 0.8);
    for (let x = 4; x < W; x += 26) ctx.fillRect(x, UPPER_END + 1, 14, 3); // ribbon boards
    ctx.fillStyle = '#20232e'; ctx.fillRect(0, BAND_END, W, LOWER_END - BAND_END);
    // Aisles
    ctx.fillStyle = '#2b2f3b';
    for (let x = 18; x < W; x += 40) { ctx.fillRect(x, UPPER_TOP, 2, UPPER_END - UPPER_TOP); ctx.fillRect(x + 6, BAND_END, 3, LOWER_END - BAND_END); }
    // Crowd
    for (const p of crowd) {
      ctx.fillStyle = p.c;
      const lift = p.up ? 1 : 0;
      ctx.fillRect(p.x, p.y - lift, 1, p.big ? 2 : 1);
      if (p.big) { ctx.fillStyle = '#e0b48a'; ctx.fillRect(p.x, p.y - 1 - lift, 1, 1); } // heads
    }
    // Camera flashes
    for (const f of flashes) { ctx.fillStyle = `rgba(255,255,255,${f.a})`; ctx.fillRect(f.x - 1, f.y - 1, 3, 3); }
    // Presents from Santa falling into the crowd, and a pop of confetti where each one is caught
    for (const g of gifts) drawGift(ctx, g.x - 2, g.y - 2, g.c);
    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / 16);
      for (let i = 0; i < 8; i++) {
        const ang = i * Math.PI / 4 + p.spin, d = 1 + p.t * 0.5;
        ctx.fillStyle = GIFTS[i % GIFTS.length][i % 2];
        ctx.fillRect(Math.round(p.x + Math.cos(ang) * d), Math.round(p.y + Math.sin(ang) * d - p.t * 0.15), 1, 1);
      }
      ctx.globalAlpha = 1;
    }

    // Wall padding + sideline ad boards
    ctx.fillStyle = '#0d2a4a'; ctx.fillRect(0, LOWER_END, W, WALL_END - LOWER_END);
    ctx.fillStyle = '#163c66';
    for (let x = 6; x < W; x += 44) ctx.fillRect(x, LOWER_END + 1, 30, 4);
    ctx.fillStyle = '#e8eefc';
    for (let x = 10; x < W; x += 44) for (let i = 0; i < 5; i++) ctx.fillRect(x + i * 5, LOWER_END + 2, 3, 2);

    // Field: mowing stripes and yard lines converge toward a point far above
    const vy = -260, cx = W / 2;
    const top = WALL_END, bot = H;
    const sTop = (top - vy) / (bot - vy);
    const spacing = 34; // pixels between 5-yard lines at the bottom
    const n = Math.ceil(W / spacing) + 6;
    for (let k = -n; k < n; k++) {
      const xb0 = cx + k * spacing, xb1 = xb0 + spacing;
      const xt0 = cx + (xb0 - cx) * sTop, xt1 = cx + (xb1 - cx) * sTop;
      ctx.fillStyle = (k & 1) ? '#2f7d33' : '#378c3b';
      ctx.beginPath(); ctx.moveTo(xt0, top); ctx.lineTo(xt1, top); ctx.lineTo(xb1, bot); ctx.lineTo(xb0, bot); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1;
    for (let k = -n; k < n; k++) {
      const xb = cx + k * spacing, xt = cx + (xb - cx) * sTop;
      ctx.beginPath(); ctx.moveTo(xt + 0.5, top); ctx.lineTo(xb + 0.5, bot); ctx.stroke();
    }
    // Far sideline, hash marks, and a midfield logo ring
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, top, W, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (const hy of [118, 134]) {
      const s = (hy - vy) / (bot - vy);
      for (let k = -n * 5; k < n * 5; k++) { const x = cx + k * (spacing / 5) * s; ctx.fillRect(Math.round(x), hy, 1, 2); }
    }
    ctx.strokeStyle = shade(team, 0.9); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, 126, 22, 6, 0, 0, Math.PI * 2); ctx.stroke();

    // Near sideline and the bench area in front of us
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, NEAR_LINE, W, 2);
    ctx.fillStyle = '#245a28'; ctx.fillRect(0, NEAR_LINE + 2, W, H - NEAR_LINE - 2);
    ctx.fillStyle = '#1c4720'; for (let x = 0; x < W; x += 6) ctx.fillRect(x, NEAR_LINE + 6 + (x % 12 ? 0 : 4), 3, 1);
    if (snowy) drawSnowCover(top);
    // Teammates on the sideline, backs to us, wearing your jersey color
    const tr = rng(999 + W);
    const out = shade(team, 0.55);
    const glow = glowFor(team) || glowFor(helmet); // neon skins glow on the sideline too
    ctx.save();
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 5; }
    const now = performance.now() / 1000;
    const heads = []; // top of each helmet, for the crown
    for (let x = 8; x < W - 8; x += 22 + Math.floor(tr() * 26)) {
      if (Math.abs(x - cx) < W * 0.18) continue; // keep the middle clear for the rank number
      const y = H - 2, hgt = 15 + Math.floor(tr() * 4);
      heads.push([x, y - hgt - 6]);
      if (grinch) drawGrinchBack(ctx, x, y, hgt, out);
      if (cape) { ctx.save(); ctx.shadowBlur = 0; drawCapeBack(ctx, x, y - hgt + 1, 10, hgt - 4, now, x, cape === true ? 'xmas' : cape); ctx.restore(); }
      if (grinch || cape) {
        if (!grinch) { ctx.fillStyle = '#e8e8e8'; ctx.fillRect(x - 3, y - 3, 2, 3); ctx.fillRect(x + 1, y - 3, 2, 3); }
        if (!grinch) { ctx.fillStyle = helmet === team ? out : shade(helmet, 0.55); ctx.fillRect(x - 3, y - hgt - 6, 6, 6); ctx.fillStyle = helmet; ctx.fillRect(x - 2, y - hgt - 5, 4, 4); }
        continue;
      }
      ctx.fillStyle = hero ? (hero.pants || hero.alt) : '#e8e8e8'; ctx.fillRect(x - 3, y - 6, 2, 6); ctx.fillRect(x + 1, y - 6, 2, 6); // pants
      ctx.fillStyle = out; ctx.fillRect(x - 5, y - hgt, 10, hgt - 5);                                   // jersey outline
      ctx.fillStyle = team; ctx.fillRect(x - 4, y - hgt + 1, 8, hgt - 7);                               // jersey
      if (!hero) { ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y - hgt + 3, 2, 4); }                     // number
      ctx.fillStyle = helmet === team ? out : shade(helmet, 0.55); ctx.fillRect(x - 3, y - hgt - 6, 6, 6); // helmet
      ctx.fillStyle = helmet; ctx.fillRect(x - 2, y - hgt - 5, 4, 4);
      if (hero) {
        const top = y - hgt + 1, h2 = hgt - 7;
        if (hero.key === 'hero_web') {
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 4, top, 2, h2); ctx.fillRect(x + 2, top, 2, h2);
          ctx.fillStyle = hero.trim; ctx.fillRect(x - 2, top + 2, 4, 1); ctx.fillRect(x - 2, top + 5, 4, 1); ctx.fillRect(x, top, 1, h2);
          ctx.fillRect(x - 2, y - hgt - 3, 4, 1);
        } else if (hero.key === 'hero_iron') {
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 4, top, 8, 2); ctx.fillRect(x - 4, top + h2 - 2, 8, 2);
          ctx.fillStyle = hero.trim; ctx.fillRect(x - 2, y - hgt - 5, 4, 2);
        } else if (hero.key === 'hero_thunder') {
          ctx.fillStyle = hero.trim; ctx.fillRect(x - 4, top + 1, 8, h2 + 1);                // red cape on his back
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 4, top, 2, 2); ctx.fillRect(x + 2, top, 2, 2);
          ctx.fillStyle = '#e2c25a'; ctx.fillRect(x - 2, y - hgt - 2, 4, 2);                 // hair
          ctx.fillStyle = '#eef2f6'; ctx.fillRect(x - 4, y - hgt - 7, 1, 3); ctx.fillRect(x + 3, y - hgt - 7, 1, 3); // wings
        } else if (hero.style) {
          // style collection: a few pattern pixels on the back and helmet
          const c = hero.key === 'sk_lava' ? (Math.sin(now * 4 + x) > 0 ? hero.trim : hero.alt) : hero.key === 'sk_camo' ? hero.alt : hero.key === 'sk_galaxy' ? (Math.sin(now * 5 + x) > 0 ? '#fff' : hero.trim) : hero.alt;
          if (hero.key === 'sk_zebra') { ctx.fillStyle = hero.alt; for (let k = 1; k < h2; k += 3) ctx.fillRect(x - 4, top + k, 8, 1); ctx.fillRect(x - 2, y - hgt - 4, 4, 1); }
          else { ctx.fillStyle = c; ctx.fillRect(x - 3, top + 1, 2, 2); ctx.fillRect(x + 1, top + 4, 2, 2); ctx.fillRect(x - 2, top + h2 - 3, 2, 1); ctx.fillRect(x, y - hgt - 4, 2, 1); }
        } else if (hero.key === 'xs_candy') {
          ctx.fillStyle = hero.alt; for (let k = 0; k < h2; k += 3) ctx.fillRect(x - 4, top + k, 8, 1);
          ctx.fillRect(x - 2, y - hgt - 4, 4, 1);
        } else if (hero.key === 'xs_ginger') {
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 4, top, 8, 1); ctx.fillRect(x - 4, top + h2 - 1, 8, 1);
        } else if (hero.key === 'xs_elf') {
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 4, top, 8, 2);
          ctx.fillStyle = '#111'; ctx.fillRect(x - 4, top + h2 - 3, 8, 1);
          ctx.fillStyle = hero.main; ctx.fillRect(x - 1, y - hgt - 9, 2, 3);
          ctx.fillStyle = '#f2cc2f'; ctx.fillRect(x - 1, y - hgt - 10, 2, 1);
        } else if (hero.key === 'xs_snowman') {
          ctx.fillStyle = '#c62828'; ctx.fillRect(x - 4, top, 8, 2);
          ctx.fillStyle = hero.trim; ctx.fillRect(x - 3, y - hgt - 10, 6, 4); ctx.fillRect(x - 4, y - hgt - 6, 8, 1);
        } else if (hero.key === 'xs_reindeer') {
          ctx.fillStyle = hero.trim; ctx.fillRect(x - 4, y - hgt - 10, 1, 4); ctx.fillRect(x + 3, y - hgt - 10, 1, 4);
          ctx.fillRect(x - 5, y - hgt - 10, 2, 1); ctx.fillRect(x + 3, y - hgt - 10, 2, 1);
        } else if (hero.key === 'xs_nutcracker') {
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 4, top, 1, h2); ctx.fillRect(x + 3, top, 1, h2);
          ctx.fillStyle = hero.trim; ctx.fillRect(x - 3, y - hgt - 11, 6, 6);
          ctx.fillStyle = '#c62828'; ctx.fillRect(x - 1, y - hgt - 12, 2, 1);
        } else if (hero.key === 'santa') {
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 4, top + h2 - 1, 8, 1);                 // fur hem
          ctx.fillStyle = hero.trim; ctx.fillRect(x - 4, top + h2 - 4, 8, 1);                // belt
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 3, y - hgt - 2, 6, 1);                  // hat brim
          ctx.fillRect(x - 1, y - hgt - 8, 2, 2);                                           // pompom
        } else if (hero.key === 'hero_merc') {
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 4, top, 2, h2); ctx.fillRect(x + 2, top, 2, h2);
          ctx.fillStyle = '#2c2c2c'; ctx.fillRect(x - 3, top - 3, 1, 6); ctx.fillRect(x + 2, top - 3, 1, 6); // sword handles (crossed)
        } else {
          ctx.fillStyle = hero.alt; ctx.fillRect(x - 4, top, 2, h2); ctx.fillRect(x + 2, top, 2, h2);
          ctx.fillStyle = hero.trim; ctx.fillRect(x - 2, y - hgt - 5, 4, 2);
          ctx.fillRect(x - 4, y - hgt - 9, 1, 4); ctx.fillRect(x + 3, y - hgt - 9, 1, 4); // mask fins
        }
      }
      if (metal) {
        ctx.save(); ctx.shadowBlur = 0;
        ctx.fillStyle = metal.light; ctx.fillRect(x - 4, y - hgt + 1, 1, hgt - 7); ctx.fillRect(x - 2, y - hgt - 5, 1, 2);
        // a shine sliding across the jersey
        const sweep = Math.floor(((now * 6 + x * 0.3) % 30)) - 4;
        if (sweep >= -4 && sweep <= 3) { ctx.globalAlpha = 0.8; ctx.fillStyle = '#fff'; ctx.fillRect(x + sweep, y - hgt + 1, 1, hgt - 7); }
        ctx.restore();
      }
    }
    // #1 on the leaderboard: every player on the sideline wears a tiny crown
    if (crown) {
      ctx.save(); ctx.shadowBlur = 0;
      for (const [x, top] of heads) {
        ctx.fillStyle = '#6b4e00'; ctx.fillRect(x - 4, top - 3, 8, 3);
        ctx.fillStyle = '#ffd700'; ctx.fillRect(x - 3, top - 2, 6, 2);
        ctx.fillRect(x - 3, top - 4, 1, 2); ctx.fillRect(x - 1, top - 5, 2, 3); ctx.fillRect(x + 2, top - 4, 1, 2);
        ctx.fillStyle = '#e53935'; ctx.fillRect(x - 1, top - 2, 1, 1);
      }
      ctx.restore();
    }
    ctx.restore();
    if (snowy) drawFlakes();
  }

  // A big glowing full moon, sitting just above the stadium roof
  function drawMoon() {
    const { x, y, r, a } = moon;
    ctx.save();
    ctx.globalAlpha = a;
    const halo = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.8);
    halo.addColorStop(0, 'rgba(255,240,190,0.4)'); halo.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = halo; ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
    ctx.fillStyle = '#fff4d0'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(214,196,150,0.55)';
    for (const [cx, cy, cr] of [[-5, -4, 3], [4, 2, 4], [-2, 7, 2], [6, -6, 1.5], [-8, 3, 1.5]]) { ctx.beginPath(); ctx.arc(x + cx, y + cy, cr, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  function moveSanta() {
    trail = trail.map((s) => ({ ...s, a: s.a - 0.022, y: s.y + 0.12, x: s.x + s.vx })).filter((s) => s.a > 0);
    gifts = gifts.filter((g) => {
      g.vy += 0.05; g.vx *= 0.97; g.x += g.vx; g.y += g.vy;
      if (g.y < g.land) return true;
      pops.push({ x: g.x, y: g.y, t: 0, spin: Math.random() });
      for (const p of crowd) if (Math.abs(p.x - g.x) < 7 && Math.abs(p.y - g.y) < 5) p.up = true; // the crowd jumps up to catch it
      return false;
    });
    pops = pops.filter((p) => ++p.t < 16);
    if (moon) {
      moon.a = santa ? Math.min(1, moon.a + 0.03) : moon.a - 0.01;
      if (moon.a <= 0) moon = null;
    }
    if (!santa) {
      if (--santaNext <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        santa = { dir, x: dir > 0 ? -95 : W + 95, y: 22 + Math.floor(Math.random() * 6), t: 0, drop: 20 };
        // about 2 flights in 5 pass in front of a big full moon
        if (Math.random() < 0.4) moon = { x: Math.round(W * (0.3 + Math.random() * 0.4)), y: 17, r: 14, a: 0 };
      }
      return;
    }
    santa.t++;
    santa.x += santa.dir * 2.6;
    // magic stardust streams from behind the sleigh and from the reindeer's hooves
    const hue = (santa.t * 9) % 360, d = santa.dir;
    for (let k = 0; k < 3; k++) {
      trail.push({ x: santa.x - d * (1 + Math.random() * 2), y: santa.y - 6 + Math.random() * 7, a: 0.95, h: (hue + Math.random() * 50) % 360, vx: -d * Math.random() * 0.3, star: Math.random() < 0.12 });
    }
    trail.push({ x: santa.x + d * (34 + Math.random() * 58), y: santa.y - 1, a: 0.6, h: (hue + 180) % 360, vx: -d * 0.2, star: false });
    // every so often he tosses a present from the sack down to the crowd
    const sackX = santa.x + d * 5;
    if (--santa.drop <= 0 && sackX > 10 && sackX < W - 10) {
      santa.drop = 18 + Math.floor(Math.random() * 24);
      gifts.push({ x: sackX, y: santa.y - 18, vx: d * (0.6 + Math.random() * 0.8), vy: -0.6, c: GIFTS[Math.floor(Math.random() * GIFTS.length)], land: UPPER_TOP + 4 + Math.random() * (LOWER_END - UPPER_TOP - 8) });
    }
    if ((d > 0 && santa.x > W + 10) || (d < 0 && santa.x < -10)) {
      santa = null;
      santaNext = 520 + Math.floor(Math.random() * 480); // next flight in about 25-45 seconds
    }
  }

  function tick() {
    frame++;
    if (snowy) { moveSnow(); moveSanta(); }
    // Crowd stands up and sits down, and phones flash in the stands (about every 180 ms)
    if (!snowy || frame % 4 === 0) {
      for (let i = 0; i < crowd.length / 40; i++) { const p = crowd[Math.floor(Math.random() * crowd.length)]; if (p) p.up = !p.up; }
      flashes = flashes.map((f) => ({ ...f, a: f.a - 0.35 })).filter((f) => f.a > 0);
      if (Math.random() < 0.6) flashes.push({ x: Math.floor(Math.random() * W), y: UPPER_TOP + 3 + Math.floor(Math.random() * (LOWER_END - UPPER_TOP - 6)), a: 1 });
    }
    draw();
  }

  resize();
  window.addEventListener('resize', resize);
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) timer = setInterval(tick, snowy ? 45 : 180);
  return () => { clearInterval(timer); window.removeEventListener('resize', resize); cv.remove(); };
}
