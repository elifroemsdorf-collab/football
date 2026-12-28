// FIREWORKS FESTIVAL art: the three show stages (city rooftop, harbor pier, snowy peak) and the firework shapes.
// Each stage is drawn in layers so fireworks burst BEHIND the near buildings / mountains and in front of the sky:
//   back (canvas, made once) -> sky(t) -> fireworks -> near (canvas, made once) -> mid(t) -> player -> fore(t)
export const VW = 400, VH = 225, GROUND = 190;
export const COLS = ['#ff4f9a', '#4fc3ff', '#ffd23f', '#7be36a', '#b388ff', '#ff8a3d', '#ffffff'];

const seeded = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const layer = () => { const c = document.createElement('canvas'); c.width = VW; c.height = VH; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; };
const sky = (g, stops, h = GROUND) => { const gr = g.createLinearGradient(0, 0, 0, h); for (const [o, c] of stops) gr.addColorStop(o, c); g.fillStyle = gr; g.fillRect(0, 0, VW, VH); };
const dimStars = (g, R, n, maxY, c = '#6d72a8') => { g.fillStyle = c; for (let i = 0; i < n; i++) g.fillRect((R() * VW) | 0, (R() * maxY) | 0, 1, 1); };
const moon = (g, x, y, r) => {
  for (let k = 3; k > 0; k--) { g.fillStyle = `rgba(255,243,196,${0.05 * (4 - k)})`; g.beginPath(); g.arc(x, y, r + k * 5, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e6d9a8'; g.fillRect(x - 6, y - 5, 4, 3); g.fillRect(x + 2, y + 2, 3, 3); g.fillRect(x + 4, y - 7, 2, 2); g.fillRect(x - 4, y + 5, 2, 2);
  g.fillStyle = '#fffbe6'; g.fillRect(x - 8, y - 2, 1, 4); g.fillRect(x - 5, y - 9, 4, 1);
};
const twinkles = (n, maxY, seed) => { const R = seeded(seed); return Array.from({ length: n }, () => ({ x: (R() * VW) | 0, y: (R() * maxY) | 0, p: R() * 6.28, s: 1.5 + R() * 3 })); };
const drawTwinkles = (x, list, t) => {
  for (const s of list) {
    const v = Math.sin(t * s.s + s.p);
    if (v < 0.2) continue;
    x.fillStyle = v > 0.85 ? '#ffffff' : '#aab4ff'; x.fillRect(s.x, s.y, 1, 1);
    if (v > 0.93) { x.fillRect(s.x - 1, s.y, 3, 1); x.fillRect(s.x, s.y - 1, 1, 3); }
  }
};
const clouds = (seed, n, y0, y1) => { const R = seeded(seed); return Array.from({ length: n }, () => ({ x: R() * VW, y: y0 + R() * (y1 - y0), w: 30 + R() * 40, v: 2 + R() * 4 })); };
const drawClouds = (x, list, t, c) => {
  x.fillStyle = c;
  for (const k of list) {
    const cx = ((k.x + t * k.v) % (VW + 100)) - 50, w = k.w | 0, y = k.y | 0;
    x.fillRect(cx | 0, y, w, 3); x.fillRect((cx + 5) | 0, y - 2, w - 14, 2); x.fillRect((cx + w * 0.3) | 0, y - 4, (w * 0.35) | 0, 2); x.fillRect((cx + 8) | 0, y + 3, w - 18, 1);
  }
};
// A jagged mountain range filled down to the ground, with snow on the high parts
const range = (g, R, base, amp, rock, snow, snowLine) => {
  const p1 = R() * 6, p2 = R() * 6, p3 = R() * 6; let j = 0;
  for (let x = 0; x < VW; x++) {
    if (x % 3 === 0) j = (R() * 3) | 0;
    const y = Math.round(base - Math.abs(Math.sin(x * 0.021 + p1)) * amp - Math.sin(x * 0.057 + p2) * amp * 0.22 - Math.sin(x * 0.13 + p3) * 3 + j);
    g.fillStyle = rock; g.fillRect(x, y, 1, VH - y);
    if (snow && y < snowLine) { g.fillStyle = snow; g.fillRect(x, y, 1, Math.max(1, Math.round((snowLine - y) * 0.45 + ((x * 7) % 5) - 2))); }
  }
};
const pine = (g, x, base, h, c, snow) => {
  g.fillStyle = '#1a0f08'; g.fillRect(x, base - 3, 1, 3);
  for (let i = 0; i < h; i++) { const w = 1 + ((i % 5) + Math.floor(i / 5) * 1.6) | 0; g.fillStyle = c; g.fillRect(x - w, base - 3 - h + i, w * 2 + 1, 1); if (snow && i % 5 === 0) { g.fillStyle = snow; g.fillRect(x - Math.min(w, 2), base - 3 - h + i, Math.min(w, 2) * 2, 1); } }
};

// The crowd along the bottom of the screen: they hop and throw their arms up when a firework bursts
const makeCrowd = (seed, hats) => {
  const R = seeded(seed); const list = [];
  for (let x = 4; x < VW; x += 7 + ((R() * 6) | 0)) list.push({ x, h: 7 + ((R() * 6) | 0), p: R() * 6.28, stick: R() < 0.3 ? COLS[(R() * 6) | 0] : null, hat: hats && R() < 0.6 ? hats[(R() * hats.length) | 0] : null });
  return list;
};
const drawCrowd = (x, list, t, fx, body = '#05050f') => {
  for (const p of list) {
    const up = fx.cheer > 0.15, hop = up ? Math.round(Math.abs(Math.sin(t * 9 + p.p)) * 2 * fx.cheer) : 0, y = VH - p.h - hop;
    x.fillStyle = body; x.fillRect(p.x - 2, y + 4, 5, p.h + 4); x.fillRect(p.x - 1, y, 3, 4);
    if (p.hat) { x.fillStyle = p.hat; x.fillRect(p.x - 1, y - 1, 3, 2); x.fillStyle = '#ffffff'; x.fillRect(p.x, y - 2, 1, 1); x.fillStyle = body; }
    if (up) { x.fillRect(p.x - 4, y - 1, 1, 6); x.fillRect(p.x + 4, y - 1, 1, 6); } else { x.fillRect(p.x - 3, y + 5, 1, 5); x.fillRect(p.x + 3, y + 5, 1, 5); }
    if (p.stick) { x.fillStyle = p.stick; const sy = up ? y - 4 : y + 2; x.fillRect(p.x + 4, sy, 1, 3); x.globalAlpha = 0.35; x.fillRect(p.x + 3, sy - 1, 3, 5); x.globalAlpha = 1; }
  }
  if (fx.light.a > 0.05) { x.globalAlpha = fx.light.a * 0.5; x.fillStyle = fx.light.c; for (const p of list) x.fillRect(p.x - 1, VH - p.h - 1, 3, 1); x.globalAlpha = 1; }
};

// ------------------------------------------------------------------ CITY ROOFTOP
function cityStage() {
  const [back, b] = layer(), [near, n] = layer();
  let R = seeded(11);
  sky(b, [[0, '#03041a'], [0.45, '#15124a'], [0.8, '#3a1f63'], [1, '#8a3f78']]);
  dimStars(b, R, 110, GROUND - 60);
  moon(b, 332, 36, 13);
  for (let x = -4; x < VW;) {                                   // far skyline
    const w = 10 + ((R() * 16) | 0), h = 30 + ((R() * 52) | 0);
    b.fillStyle = '#1e1a55'; b.fillRect(x, GROUND - h, w, h);
    b.fillStyle = '#4a4496'; for (let y = GROUND - h + 3; y < GROUND - 8; y += 4) for (let wx = x + 2; wx < x + w - 1; wx += 3) if (R() < 0.3) b.fillRect(wx, y, 1, 1);
    x += w + ((R() * 3) | 0);
  }
  R = seeded(23);
  const flick = [];                                             // windows that switch on and off
  const building = (x, w, h) => {
    const top = GROUND - h;
    n.fillStyle = '#090a1e'; n.fillRect(x, top, w, h);
    n.fillStyle = '#1a1b48'; n.fillRect(x, top, w, 1); n.fillRect(x, top, 1, h);
    for (let y = top + 4; y < GROUND - 12; y += 6) for (let wx = x + 3; wx < x + w - 3; wx += 5) {
      const r = R();
      if (r < 0.36) { n.fillStyle = r < 0.05 ? '#9fd0ff' : r < 0.2 ? '#ffcf6b' : '#d99a45'; n.fillRect(wx, y, 2, 3); } else if (r > 0.96) flick.push({ x: wx, y, p: R() * 20 });
    }
  };
  for (let x = -6; x < VW;) {
    const w = 18 + ((R() * 22) | 0), h = 24 + ((R() * 50) | 0);
    building(x, w, h);
    const r = R();
    if (r < 0.25) { n.fillStyle = '#090a1e'; n.fillRect(x + 4, GROUND - h - 9, 8, 7); n.fillRect(x + 5, GROUND - h - 11, 6, 2); n.fillRect(x + 5, GROUND - h - 2, 1, 2); n.fillRect(x + 10, GROUND - h - 2, 1, 2); }   // water tank
    else if (r < 0.45) { n.fillStyle = '#090a1e'; n.fillRect(x + (w >> 1), GROUND - h - 12, 1, 12); }                                                                                                                   // antenna
    x += w + ((R() * 4) | 0);
  }
  // clock tower
  n.fillStyle = '#0c0d28'; n.fillRect(58, GROUND - 110, 24, 110);
  for (let i = 0; i < 12; i++) n.fillRect(58 + i, GROUND - 111 - i, 24 - i * 2, 1);
  n.fillRect(69, GROUND - 130, 2, 8);
  n.fillStyle = '#1e2058'; n.fillRect(58, GROUND - 110, 24, 1); n.fillRect(58, GROUND - 110, 1, 110);
  n.fillStyle = '#fff3c4'; n.beginPath(); n.arc(70, GROUND - 96, 8, 0, Math.PI * 2); n.fill();
  n.fillStyle = '#c9b77a'; n.fillRect(70, GROUND - 103, 1, 2); n.fillRect(70, GROUND - 91, 1, 2); n.fillRect(63, GROUND - 96, 2, 1); n.fillRect(76, GROUND - 96, 2, 1);
  for (let y = GROUND - 80; y < GROUND - 14; y += 9) { n.fillStyle = '#ffcf6b'; n.fillRect(64, y, 2, 4); n.fillRect(74, y, 2, 4); }
  // billboard building
  building(246, 50, 62);
  n.fillStyle = '#090a1e'; n.fillRect(252, GROUND - 68, 1, 6); n.fillRect(299, GROUND - 68, 1, 6);
  n.fillStyle = '#14153a'; n.fillRect(248, GROUND - 86, 56, 19); n.fillStyle = '#ffd23f'; n.fillRect(248, GROUND - 86, 56, 1); n.fillRect(248, GROUND - 68, 56, 1); n.fillRect(248, GROUND - 86, 1, 19); n.fillRect(303, GROUND - 86, 1, 19);
  // the rooftop: a brick ledge behind, then the roof with a water tank, vents and light poles
  n.fillStyle = '#3a3646'; n.fillRect(0, GROUND - 8, VW, 8); n.fillStyle = '#524d63'; n.fillRect(0, GROUND - 9, VW, 2);
  n.fillStyle = '#2a2734'; for (let x = 0; x < VW; x += 10) { n.fillRect(x, GROUND - 6, 1, 2); n.fillRect(x + 5, GROUND - 3, 1, 3); } n.fillRect(0, GROUND - 4, VW, 1);
  n.fillStyle = '#2b2936'; n.fillRect(0, GROUND, VW, VH - GROUND); n.fillStyle = '#464358'; n.fillRect(0, GROUND, VW, 2);
  n.fillStyle = '#211f2a'; for (let x = 0; x < VW; x += 20) n.fillRect(x, GROUND + 2, 1, VH); for (let y = GROUND + 9; y < VH; y += 9) n.fillRect(0, y, VW, 1);
  n.fillStyle = '#5a3d24'; n.fillRect(24, GROUND - 40, 26, 22); n.fillStyle = '#7a5634'; for (let x = 24; x < 50; x += 4) n.fillRect(x, GROUND - 40, 1, 22);     // water tank
  n.fillStyle = '#3c3a47'; n.fillRect(22, GROUND - 42, 30, 3); n.fillRect(24, GROUND - 31, 26, 1);
  for (let i = 0; i < 7; i++) n.fillRect(26 + i, GROUND - 43 - i, 22 - i * 2, 1);
  n.fillStyle = '#17161d'; n.fillRect(26, GROUND - 18, 2, 18); n.fillRect(46, GROUND - 18, 2, 18); n.fillRect(26, GROUND - 10, 22, 1);
  n.fillStyle = '#6d7180'; n.fillRect(338, GROUND - 14, 26, 14); n.fillStyle = '#4a4d59'; n.fillRect(338, GROUND - 14, 26, 2); for (let x = 341; x < 362; x += 3) n.fillRect(x, GROUND - 10, 1, 8);   // AC unit
  n.fillStyle = '#8a8f9f'; n.fillRect(120, GROUND - 9, 6, 9); n.fillRect(118, GROUND - 11, 10, 3);                                                                                                  // vent
  n.fillStyle = '#17161d'; n.fillRect(5, GROUND - 54, 2, 54); n.fillRect(393, GROUND - 54, 2, 54);
  const bulbs = Array.from({ length: 25 }, (_, i) => ({ x: Math.round(6 + i * 16.16), y: Math.round(GROUND - 53 + Math.sin((Math.PI * i) / 24) * 13) }));
  n.fillStyle = '#17161d'; for (let i = 0; i < 97; i++) n.fillRect(Math.round(6 + i * 4.04), Math.round(GROUND - 54 + Math.sin((Math.PI * i) / 96) * 13), 2, 1);
  const tw = twinkles(40, GROUND - 70, 5), cl = clouds(8, 4, 40, 95), crowd = makeCrowd(31);
  return {
    back, near,
    sky(x, t) { drawTwinkles(x, tw, t); drawClouds(x, cl, t, 'rgba(70,60,130,0.45)'); },
    mid(x, t) {
      for (const f of flick) if (Math.sin(t * 0.4 + f.p) > 0.2) { x.fillStyle = '#ffcf6b'; x.fillRect(f.x, f.y, 2, 3); }
      x.fillStyle = '#1b1430'; x.fillRect(70, GROUND - 102, 1, 6); const a = t * 0.35; x.fillRect(Math.round(70 + Math.sin(a) * 2), Math.round(GROUND - 96 - Math.cos(a) * 3), 1, 1); x.fillRect(Math.round(70 + Math.sin(a) * 4), Math.round(GROUND - 96 - Math.cos(a) * 5), 1, 1);
      x.fillStyle = Math.sin(t * 3) > 0 ? '#ff3b3b' : '#5a1010'; x.fillRect(69, GROUND - 132, 2, 2);
      const on = Math.sin(t * 1.3) > -0.85 && Math.sin(t * 17) > -0.97;                      // the neon sign flickers
      x.font = 'bold 14px monospace'; x.textAlign = 'center';
      if (on) { x.fillStyle = 'rgba(255,79,154,0.35)'; x.fillText('2027', 277, GROUND - 71); x.fillText('2027', 275, GROUND - 71); }
      x.fillStyle = on ? '#ffd9ec' : '#5a2a45'; x.fillText('2027', 276, GROUND - 72);
      for (let i = 0; i < bulbs.length; i++) { const c = COLS[(i + Math.floor(t * 2)) % 6]; x.fillStyle = c; x.fillRect(bulbs[i].x, bulbs[i].y + 1, 2, 2); x.globalAlpha = 0.3; x.fillRect(bulbs[i].x - 1, bulbs[i].y, 4, 4); x.globalAlpha = 1; }
    },
    fore(x, t, fx) { drawCrowd(x, crowd, t, fx); },
  };
}

// ------------------------------------------------------------------ HARBOR PIER
const SEA = 142;
function harborStage() {
  const [back, b] = layer(), [near, n] = layer();
  const R = seeded(41);
  sky(b, [[0, '#020a1c'], [0.5, '#0b2545'], [0.86, '#1f4d73'], [1, '#e08a5a']], SEA + 6);
  dimStars(b, R, 100, SEA - 40, '#7f93c8');
  moon(b, 70, 44, 15);
  b.fillStyle = '#0a1c33';                                      // far shore hills with town lights
  for (let x = 0; x < VW; x++) { const h = 6 + Math.sin(x * 0.03 + 1) * 4 + Math.sin(x * 0.011) * 5; b.fillRect(x, Math.round(SEA - h), 1, Math.ceil(h)); }
  for (let i = 0; i < 60; i++) { b.fillStyle = R() < 0.25 ? '#9fd0ff' : '#ffcf6b'; b.fillRect((R() * VW) | 0, SEA - 1 - ((R() * 6) | 0), 1, 1); }
  b.fillStyle = '#0d2240';                                      // suspension bridge
  b.fillRect(150, SEA - 14, 130, 1); b.fillRect(180, SEA - 34, 2, 34); b.fillRect(250, SEA - 34, 2, 34);
  for (let x = 150; x <= 280; x += 2) { const d = x < 181 ? (181 - x) / 31 : x > 251 ? (x - 251) / 29 : Math.abs(x - 216) / 35 - 1; const y = x < 181 || x > 251 ? SEA - 34 + d * 20 : SEA - 16 - d * d * 18 + 0; b.fillRect(x, Math.round(x >= 181 && x <= 251 ? SEA - 34 + (1 - (Math.abs(x - 216) / 35) ** 2) * 18 : y), 1, 1); }
  for (let x = 152; x < 280; x += 8) { b.fillStyle = '#ffe9a8'; b.fillRect(x, SEA - 15, 1, 1); }
  const wg = b.createLinearGradient(0, SEA, 0, GROUND + 6); wg.addColorStop(0, '#153e63'); wg.addColorStop(0.3, '#0c2a4a'); wg.addColorStop(1, '#051628');
  b.fillStyle = wg; b.fillRect(0, SEA, VW, VH - SEA);
  b.fillStyle = 'rgba(224,138,90,0.35)'; b.fillRect(0, SEA, VW, 1);
  // lighthouse on a rock (right)
  n.fillStyle = '#0a1420'; for (let i = 0; i < 12; i++) n.fillRect(352 - i * 2, GROUND - 12 + i, 40 + i * 3, 1);
  for (let i = 0; i < 56; i++) { const w = 6 + i / 14; n.fillStyle = Math.floor(i / 11) % 2 ? '#c9362e' : '#e9edf2'; n.fillRect(Math.round(372 - w), GROUND - 68 + i, Math.round(w * 2), 1); }
  n.fillStyle = 'rgba(0,0,0,0.3)'; n.fillRect(374, GROUND - 68, 6, 56);
  n.fillStyle = '#1d2733'; n.fillRect(363, GROUND - 70, 18, 2); n.fillRect(366, GROUND - 78, 12, 8); for (let i = 0; i < 5; i++) n.fillRect(366 + i, GROUND - 79 - i, 12 - i * 2, 1);
  n.fillStyle = '#fff3a0'; n.fillRect(368, GROUND - 77, 8, 6);
  // the pier
  n.fillStyle = '#6b4a2b'; n.fillRect(0, GROUND, VW, VH - GROUND); n.fillStyle = '#8a6239'; n.fillRect(0, GROUND, VW, 2);
  n.fillStyle = '#4a321c'; for (let x = 0; x < VW; x += 14) n.fillRect(x, GROUND + 2, 1, VH); n.fillRect(0, GROUND + 12, VW, 2);
  n.fillStyle = '#7d5833'; for (let x = 5; x < VW; x += 14) { n.fillRect(x, GROUND + 4, 1, 1); n.fillRect(x + 6, GROUND + 4, 1, 1); }
  for (const px of [14, 110, 206, 302]) { n.fillStyle = '#3b2715'; n.fillRect(px, GROUND - 12, 5, 12); n.fillStyle = '#8a6239'; n.fillRect(px, GROUND - 13, 5, 2); }
  n.fillStyle = '#c8b68a'; for (let x = 19; x < 302; x++) { const k = ((x - 19) % 96) / 96; n.fillRect(x, Math.round(GROUND - 10 + Math.sin(k * Math.PI) * 5), 1, 1); }   // rope
  n.fillStyle = '#5a3d24'; n.fillRect(60, GROUND - 12, 13, 12); n.fillStyle = '#7a5634'; n.fillRect(60, GROUND - 12, 13, 1); n.fillRect(60, GROUND - 6, 13, 1); n.fillRect(66, GROUND - 12, 1, 12);    // crate
  n.fillStyle = '#7a3b22'; n.fillRect(76, GROUND - 10, 8, 10); n.fillStyle = '#b9bcc4'; n.fillRect(76, GROUND - 8, 8, 1); n.fillRect(76, GROUND - 3, 8, 1);                                         // barrel
  n.fillStyle = '#10161f'; n.fillRect(322, GROUND - 44, 2, 44); n.fillRect(320, GROUND - 46, 6, 2);                                                                                               // lamp post
  n.fillStyle = '#10161f'; n.fillRect(38, GROUND - 60, 1, 60);                                                                                                                                    // flag pole
  const tw = twinkles(36, SEA - 50, 7), cl = clouds(12, 3, 30, 80), crowd = makeCrowd(57);
  const boats = [{ x: 60, y: SEA + 9, v: 3, s: 1 }, { x: 250, y: SEA + 20, v: -4.5, s: 1.3 }];
  return {
    back, near, sea: SEA,
    sky(x, t) {
      drawTwinkles(x, tw, t); drawClouds(x, cl, t, 'rgba(40,80,120,0.5)');
      for (let i = 0; i < 46; i++) {                              // shimmer on the water
        const y = SEA + 2 + ((i * 37) % (GROUND - SEA)), sx = ((i * 71 + Math.sin(t * 0.8 + i) * 6) % VW + VW) % VW;
        x.fillStyle = (i + Math.floor(t * 2)) % 3 ? 'rgba(120,180,230,0.22)' : 'rgba(200,230,255,0.35)'; x.fillRect(sx | 0, y, 3 + (i % 4), 1);
      }
      for (let i = 0; i < 12; i++) { if ((i + Math.floor(t * 3)) % 3 === 0) continue; x.fillStyle = `rgba(255,243,196,${0.5 - i * 0.035})`; const w = 10 - (i % 3) * 3 + i * 0.6; x.fillRect(Math.round(70 - w / 2 + Math.sin(t * 2 + i) * 2), SEA + 2 + i * 3, Math.round(w), 1); }   // moon path
      const beam = Math.sin(t * 0.7);                             // the lighthouse beam sweeps the sky
      x.fillStyle = `rgba(255,243,160,${0.07 + Math.abs(beam) * 0.07})`; x.beginPath(); x.moveTo(372, GROUND - 74); x.lineTo(372 - 240, GROUND - 74 - 40 - beam * 60); x.lineTo(372 - 240, GROUND - 74 + 12 - beam * 60); x.fill();
      for (const bt of boats) {
        const bx = (((bt.x + t * bt.v) % (VW + 60)) + VW + 60) % (VW + 60) - 30, by = Math.round(bt.y + Math.sin(t * 1.4 + bt.x) * 1), s = bt.s;
        x.fillStyle = '#07111d'; x.fillRect(Math.round(bx - 9 * s), by, Math.round(18 * s), 3); x.fillRect(Math.round(bx - 7 * s), by + 3, Math.round(14 * s), 1); x.fillRect(Math.round(bx), Math.round(by - 16 * s), 1, Math.round(16 * s));
        x.fillStyle = '#d9e4f0'; for (let i = 0; i < 13 * s; i++) x.fillRect(Math.round(bx + 2), Math.round(by - 15 * s + i), Math.round(i * 0.6), 1);
        x.fillStyle = '#ffcf6b'; x.fillRect(Math.round(bx - 6 * s), by - 2, 2, 2); x.fillStyle = 'rgba(255,207,107,0.4)'; x.fillRect(Math.round(bx - 6 * s), by + 5, 2, 4);
      }
    },
    // Fireworks mirrored on the water (called by the game with the live particles)
    reflect(x, parts) {
      for (let i = 0; i < parts.length; i += 2) { const p = parts[i]; if (p.y > SEA - 2) continue; x.globalAlpha = Math.min(0.3, (p.life / p.max) * 0.35); x.fillStyle = p.c; x.fillRect(Math.round(p.x + Math.sin(p.y * 0.3) * 1.5), Math.round(SEA + 3 + (SEA - p.y) * 0.32), 2, 1); }
      x.globalAlpha = 1;
    },
    mid(x, t, fx) {
      x.fillStyle = Math.sin(t * 6) > -0.8 ? '#fff9d0' : '#fff3a0'; x.fillRect(368, GROUND - 77, 8, 6); x.fillStyle = 'rgba(255,243,160,0.25)'; x.fillRect(364, GROUND - 81, 16, 14);
      x.fillStyle = '#ffcf6b'; x.fillRect(321, GROUND - 44, 4, 4); x.fillStyle = 'rgba(255,207,107,0.22)'; x.fillRect(316, GROUND - 49, 14, 14); x.fillStyle = 'rgba(255,207,107,0.08)'; x.fillRect(308, GROUND - 40, 30, 40);
      const w = fx.wind || 0, dir = w < 0 ? -1 : 1, len = 5 + Math.round(Math.abs(w) * 9);     // the flag shows the wind
      for (let i = 0; i < len; i++) { const fy = GROUND - 60 + Math.round(Math.sin(t * 8 - i * 0.7) * (0.5 + Math.abs(w)) + (1 - Math.abs(w)) * i * 0.5); x.fillStyle = i % 4 < 2 ? '#ff4f9a' : '#ffd23f'; x.fillRect(38 + dir * (i + 1), fy, 1, 6); }
    },
    fore(x, t, fx) {
      const w = fx.wind || 0;
      if (Math.abs(w) > 0.25) { x.fillStyle = `rgba(220,240,255,${Math.min(0.5, Math.abs(w) * 0.5)})`; for (let i = 0; i < 14; i++) { const sx = (((i * 97 + t * w * 260) % VW) + VW) % VW, sy = 20 + ((i * 53) % (GROUND - 40)); x.fillRect(sx | 0, sy, 6 + (i % 5) * 2, 1); } }
      drawCrowd(x, crowd, t, fx, '#04080f');
    },
  };
}

// ------------------------------------------------------------------ SNOWY PEAK
function peakStage() {
  const [back, b] = layer(), [near, n] = layer();
  let R = seeded(77);
  sky(b, [[0, '#01040f'], [0.5, '#071a38'], [1, '#12405a']]);
  dimStars(b, R, 170, GROUND - 50, '#8fa3d8');
  moon(b, 318, 30, 9);
  range(b, R, GROUND - 28, 78, '#16264f', '#b9cbe8', GROUND - 62);
  R = seeded(91);
  range(n, R, GROUND - 6, 40, '#0c1632', '#dfe9f7', GROUND - 26);
  for (let x = 4; x < VW; x += 9 + ((R() * 9) | 0)) { if (x > 44 && x < 92) continue; pine(n, x, GROUND + 1, 14 + ((R() * 16) | 0), '#06121c', '#cfdcf0'); }
  // the cabin
  n.fillStyle = '#4a2f1c'; n.fillRect(50, GROUND - 22, 36, 22); n.fillStyle = '#35200f'; for (let y = GROUND - 19; y < GROUND; y += 4) n.fillRect(50, y, 36, 1);
  for (let i = 0; i < 12; i++) { n.fillStyle = '#eef4fc'; n.fillRect(46 + i * 2, GROUND - 23 - i, 44 - i * 4, 1); n.fillStyle = '#b7c8e2'; n.fillRect(46 + i * 2, GROUND - 23 - i, 2, 1); }
  n.fillStyle = '#5a5a66'; n.fillRect(74, GROUND - 38, 5, 10); n.fillStyle = '#eef4fc'; n.fillRect(73, GROUND - 39, 7, 2);
  n.fillStyle = '#2a1a0d'; n.fillRect(56, GROUND - 13, 8, 13); n.fillStyle = '#ffd23f'; n.fillRect(62, GROUND - 7, 1, 1);
  // snow ground
  n.fillStyle = '#e9f1fb'; n.fillRect(0, GROUND, VW, VH - GROUND); n.fillStyle = '#ffffff'; n.fillRect(0, GROUND, VW, 2);
  n.fillStyle = '#c3d3ea'; for (let i = 0; i < 40; i++) { const x = (R() * VW) | 0, y = GROUND + 4 + ((R() * 28) | 0); n.fillRect(x, y, 6 + ((R() * 14) | 0), 1); }
  for (let x = 0; x < VW; x++) { const h = Math.round(Math.sin(x * 0.05) * 1.5 + Math.sin(x * 0.17) * 1); if (h > 0) { n.fillStyle = '#ffffff'; n.fillRect(x, GROUND - h, 1, h); } }
  // snowman
  n.fillStyle = '#f7fbff'; n.beginPath(); n.arc(346, GROUND - 7, 8, 0, Math.PI * 2); n.fill(); n.beginPath(); n.arc(346, GROUND - 19, 6, 0, Math.PI * 2); n.fill(); n.beginPath(); n.arc(346, GROUND - 28, 4, 0, Math.PI * 2); n.fill();
  n.fillStyle = '#c3d3ea'; n.fillRect(349, GROUND - 12, 4, 9); n.fillRect(349, GROUND - 22, 3, 6);
  n.fillStyle = '#16161c'; n.fillRect(344, GROUND - 30, 1, 1); n.fillRect(347, GROUND - 30, 1, 1); n.fillRect(345, GROUND - 20, 1, 1); n.fillRect(345, GROUND - 16, 1, 1); n.fillRect(342, GROUND - 36, 8, 5); n.fillRect(340, GROUND - 32, 12, 1);
  n.fillStyle = '#ff8a3d'; n.fillRect(345, GROUND - 28, 3, 1); n.fillStyle = '#d81e5b'; n.fillRect(342, GROUND - 25, 8, 2); n.fillRect(349, GROUND - 24, 2, 5);
  n.fillStyle = '#4a2f1c'; n.fillRect(336, GROUND - 22, 5, 1); n.fillRect(352, GROUND - 23, 6, 1);
  // flags on poles
  for (const fx of [130, 270]) { n.fillStyle = '#3a2a1c'; n.fillRect(fx, GROUND - 26, 1, 26); n.fillStyle = fx === 130 ? '#ff4f9a' : '#4fc3ff'; n.fillRect(fx + 1, GROUND - 26, 6, 4); n.fillRect(fx + 1, GROUND - 22, 3, 1); }
  const tw = twinkles(60, GROUND - 90, 9), crowd = makeCrowd(83, ['#d81e5b', '#4fc3ff', '#ffd23f', '#7be36a']);
  const flakes = Array.from({ length: 70 }, (_, i) => ({ x: (i * 53.7) % VW, y: (i * 31.3) % VH, v: 14 + (i % 5) * 5, p: i }));
  return {
    back, near,
    sky(x, t) {
      drawTwinkles(x, tw, t);
      x.globalCompositeOperation = 'lighter';                     // the aurora
      for (let px = 0; px < VW; px += 2) {
        const y0 = 34 + Math.sin(px * 0.018 + t * 0.35) * 16 + Math.sin(px * 0.047 - t * 0.5) * 7, h = 26 + Math.sin(px * 0.031 + t * 0.6) * 12;
        const k = (Math.sin(px * 0.012 + t * 0.2) + 1) / 2, c = `${Math.round(60 + k * 120)},${Math.round(255 - k * 120)},${Math.round(150 + k * 100)}`;
        const a = 0.17 + 0.1 * Math.sin(px * 0.09 + t * 1.3);
        x.fillStyle = `rgba(${c},${a + 0.1})`; x.fillRect(px, Math.round(y0), 2, 3);
        x.fillStyle = `rgba(${c},${a})`; x.fillRect(px, Math.round(y0 + 3), 2, Math.round(h * 0.4));
        x.fillStyle = `rgba(${c},${a * 0.45})`; x.fillRect(px, Math.round(y0 + 3 + h * 0.4), 2, Math.round(h * 0.6));
      }
      x.globalCompositeOperation = 'source-over';
    },
    mid(x, t) {
      x.fillStyle = Math.sin(t * 9) > -0.6 ? '#ffcf6b' : '#ffb84a'; x.fillRect(70, GROUND - 15, 9, 8); x.fillStyle = '#4a2f1c'; x.fillRect(74, GROUND - 15, 1, 8); x.fillRect(70, GROUND - 11, 9, 1);
      x.fillStyle = 'rgba(255,207,107,0.18)'; x.fillRect(66, GROUND - 19, 17, 16); x.fillStyle = 'rgba(255,207,107,0.3)'; x.fillRect(68, GROUND, 14, 3);
      for (let i = 0; i < 5; i++) { const k = (t * 0.35 + i / 5) % 1; x.fillStyle = `rgba(210,220,235,${0.5 * (1 - k)})`; const s = 2 + Math.round(k * 4); x.fillRect(Math.round(76 + Math.sin(k * 5 + i) * 3 + k * 8), Math.round(GROUND - 42 - k * 34), s, s); }
      for (let i = 0; i < 12; i++) if (Math.sin(t * 4 + i * 2.3) > 0.75) { x.fillStyle = '#ffffff'; x.fillRect((i * 67 + 13) % VW, GROUND + 5 + ((i * 11) % 26), 1, 1); }
    },
    fore(x, t, fx) {
      x.fillStyle = '#ffffff';
      for (const f of flakes) { const fy = (f.y + t * f.v) % VH, fx2 = (((f.x + Math.sin(t * 0.9 + f.p) * 8 - t * 9) % VW) + VW) % VW; x.globalAlpha = f.v > 24 ? 0.95 : 0.55; x.fillRect(fx2 | 0, fy | 0, f.v > 28 ? 2 : 1, f.v > 28 ? 2 : 1); }
      x.globalAlpha = 1;
      drawCrowd(x, crowd, t, fx, '#060b18');
    },
  };
}

const BUILD = { city: cityStage, harbor: harborStage, peak: peakStage };
const built = {};
export const getStage = (id) => built[id] || (built[id] = BUILD[id]());
// A small still picture of a stage (for the stage-select cards)
export function drawStageThumb(c, id, t) {
  const s = getStage(id), g = c.getContext('2d'), fx = { cheer: 0, light: { a: 0, c: '#fff' }, wind: 0.5 };
  if (!drawStageThumb.tmp) drawStageThumb.tmp = layer();
  const [tc, tg] = drawStageThumb.tmp;
  tg.drawImage(s.back, 0, 0); s.sky(tg, t, fx); tg.drawImage(s.near, 0, 0); s.mid(tg, t, fx);
  g.imageSmoothingEnabled = false; g.drawImage(tc, 0, 0, c.width, c.height);
}

// ------------------------------------------------------------------ fireworks
// A particle: { x, y, vx, vy, c, life, max, grav, drag, trail, pop }
export const SHAPES = ['peony', 'ring', 'willow', 'heart', 'star', 'palm', 'crackle', 'double'];
const HEART = (a) => [16 * Math.sin(a) ** 3 / 17, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17];
export function makeBurst(P, x, y, kind, c, c2, radius = 44) {
  const S = radius * 3.3, r = Math.random;
  const add = (vx, vy, col, o = {}) => { if (P.length > 1500) return; const life = (o.life || 1.25) * (0.8 + r() * 0.4); P.push({ x, y, vx, vy, c: col, life, max: life, grav: o.grav == null ? 26 : o.grav, drag: o.drag || 0.945, trail: !!o.trail, pop: !!o.pop }); };
  const ringOf = (n, sp, col, o) => { const off = r() * 6.28; for (let i = 0; i < n; i++) { const a = off + (i / n) * 6.283; add(Math.cos(a) * sp, Math.sin(a) * sp, col, o); } };
  if (kind === 'peony') { ringOf(34, S, c); ringOf(24, S * 0.68, c2); ringOf(14, S * 0.36, '#ffffff'); for (let i = 0; i < 16; i++) { const a = r() * 6.28, sp = S * Math.sqrt(r()); add(Math.cos(a) * sp, Math.sin(a) * sp, c); } }
  else if (kind === 'ring') { ringOf(44, S, c, { grav: 12 }); ringOf(10, S * 0.2, '#ffffff', { life: 0.7 }); }
  else if (kind === 'double') { ringOf(40, S, c, { grav: 12 }); ringOf(28, S * 0.55, c2, { grav: 12 }); }
  else if (kind === 'willow') { for (let i = 0; i < 40; i++) { const a = r() * 6.28, sp = S * (0.55 + r() * 0.45); add(Math.cos(a) * sp, Math.sin(a) * sp - 20, i % 4 ? '#ffd23f' : '#fff3a0', { grav: 62, drag: 0.955, life: 2.3, trail: true }); } }
  else if (kind === 'heart') { for (let i = 0; i < 54; i++) { const [hx, hy] = HEART((i / 54) * 6.283); add(hx * S, hy * S, i % 6 ? c : '#ffffff', { grav: 10, life: 1.5 }); } for (let i = 0; i < 20; i++) { const [hx, hy] = HEART((i / 20) * 6.283); add(hx * S * 0.5, hy * S * 0.5, c2, { grav: 10 }); } }
  else if (kind === 'star') {
    const off = -Math.PI / 2;
    for (let v = 0; v < 10; v++) {
      const a1 = off + (v / 10) * 6.283, a2 = off + ((v + 1) / 10) * 6.283, r1 = v % 2 ? 0.42 : 1, r2 = v % 2 ? 1 : 0.42;
      for (let k = 0; k < 6; k++) { const m = k / 6, px = Math.cos(a1) * r1 * (1 - m) + Math.cos(a2) * r2 * m, py = Math.sin(a1) * r1 * (1 - m) + Math.sin(a2) * r2 * m; add(px * S, py * S, k === 0 && v % 2 === 0 ? '#ffffff' : c, { grav: 8, life: 1.5 }); }
    }
    ringOf(10, S * 0.18, c2, { life: 0.8 });
  }
  else if (kind === 'palm') { const off = r() * 6.28; for (let arm = 0; arm < 9; arm++) { const a = off + (arm / 9) * 6.283 + (r() - 0.5) * 0.2; for (let k = 0; k < 6; k++) { const sp = S * (0.45 + k * 0.11); add(Math.cos(a) * sp, Math.sin(a) * sp - 14, k > 3 ? '#ffffff' : c, { grav: 46, drag: 0.95, life: 1.8, trail: k === 5 }); } } ringOf(12, S * 0.2, c2, { life: 0.7 }); }
  else { ringOf(26, S * 0.9, c, { pop: true, life: 0.9 }); ringOf(16, S * 0.5, c2, { pop: true, life: 0.7 }); }    // crackle
}
// Move the particles: trails leave embers, crackle sparks pop into little white flashes
export function stepParticles(P, dt, wind = 0) {
  const k = Math.pow(0.945, dt * 60);
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i];
    const d = p.drag === 0.945 ? k : Math.pow(p.drag, dt * 60);
    p.vx = p.vx * d + wind * dt; p.vy = p.vy * d + p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.trail && P.length < 1500 && Math.random() < dt * 26) P.push({ x: p.x, y: p.y, vx: 0, vy: 6, c: p.c, life: 0.4, max: 0.4, grav: 10, drag: 0.945, ember: true });
    if (p.life <= 0) {
      if (p.pop && P.length < 1500) for (let j = 0; j < 4; j++) P.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, c: j % 2 ? '#ffffff' : '#fff3a0', life: 0.3, max: 0.3, grav: 20, drag: 0.9, ember: true });
      P[i] = P[P.length - 1]; P.pop();
    }
  }
}
export function drawParticles(x, P) {
  x.globalCompositeOperation = 'lighter';
  for (const p of P) {
    const k = p.life / p.max;
    if (k < 0.35 && !p.ember && Math.random() < 0.35) continue;        // they twinkle as they fade
    const px = Math.round(p.x), py = Math.round(p.y);
    x.fillStyle = p.c;
    if (p.ember) { x.globalAlpha = k * 0.7; x.fillRect(px, py, 1, 1); continue; }
    x.globalAlpha = Math.min(1, k * 1.7);
    if (k > 0.55) { x.fillRect(px, py, 2, 2); x.globalAlpha = 0.22; x.fillRect(px - 1, py - 1, 4, 4); if (k > 0.85) { x.globalAlpha = 0.8; x.fillStyle = '#ffffff'; x.fillRect(px, py, 1, 1); } }
    else x.fillRect(px, py, 1, 1);
  }
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
}
