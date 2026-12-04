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

export function mountStadium(host, teamColor = 'blue', helmetColor = null, { cape = false, crown = false } = {}) {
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
      if (cape) { ctx.save(); ctx.shadowBlur = 0; drawCapeBack(ctx, x, y - hgt + 1, 10, hgt - 4, now, x); ctx.restore(); }
      if (grinch || cape) {
        if (!grinch) { ctx.fillStyle = '#e8e8e8'; ctx.fillRect(x - 3, y - 3, 2, 3); ctx.fillRect(x + 1, y - 3, 2, 3); }
        if (!grinch) { ctx.fillStyle = helmet === team ? out : shade(helmet, 0.55); ctx.fillRect(x - 3, y - hgt - 6, 6, 6); ctx.fillStyle = helmet; ctx.fillRect(x - 2, y - hgt - 5, 4, 4); }
        continue;
      }
      ctx.fillStyle = hero ? (hero.key === 'hero_iron' ? '#7e1414' : hero.alt) : '#e8e8e8'; ctx.fillRect(x - 3, y - 6, 2, 6); ctx.fillRect(x + 1, y - 6, 2, 6); // pants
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

  function tick() {
    frame++;
    if (snowy) moveSnow();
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
