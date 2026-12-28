// NEW YEAR art (original designs): the New Year pass skin, the New Year crate skins, the FIREWORKS FESTIVAL
// event skins, their balls and the cape patterns. Skins are drawn like the Block Mine skins: px(x, y, w, h, color)
// in body coordinates (feet at 0, head around -28), f = facing (1 right, -1 left), armOff = arm swing.

const GOLD = '#ffd23f', GOLD_D = '#c99a10', WHITE = '#ffffff';
const CONF = ['#ff4f9a', '#4fc3ff', '#ffd23f', '#7be36a', '#b388ff', '#ff8a3d'];

// little cross-shaped twinkle
const twinkle = (px, x, y, c = WHITE) => { px(x, y - 1, 1, 3, c); px(x - 1, y, 3, 1, c); };

export function drawNySkin(px, f, h, armOff, t = 0) {
  const skin = h.skin || '#e0b08c';
  const eyes = (c = h.eye || '#111', y = -24) => { px(f > 0 ? -1 : -2, y, 1, 1, c); px(f > 0 ? 2 : 1, y, 1, 1, c); };
  const torso = (c) => px(-6, -19, 12, 11, c);
  const sleeves = (c) => { px(-9, -18 - armOff, 3, 7, c); px(6, -18 + armOff, 3, 7, c); };
  const hands = (c) => { px(-9, -12 - armOff, 3, 1, c); px(6, -12 + armOff, 3, 1, c); };
  const head = (c = skin) => { px(-5, -28, 10, 9, c); };
  const front = (y) => ({ x: f > 0 ? 7 : -8, y: y + (f > 0 ? armOff : -armOff) });   // front hand
  // cone party hat with stripes and a pom on top
  const partyHat = (a, b) => {
    const rows = [[-1, 2], [-1, 2], [-2, 4], [-2, 4], [-3, 6], [-3, 6], [-4, 8]];
    rows.forEach(([x, w], i) => px(x, -36 + i, w, 1, (i >> 1) % 2 ? b : a));
    px(-1, -38, 2, 2, WHITE);
  };
  switch (h.ny) {
    case 'midnight': {
      // MIDNIGHT (pass tier 20): black tux with gold lapels and bow tie, white gloves, a gold masquerade mask,
      // a top hat with a gold band, and gold sparkles twinkling around
      torso('#14141a');
      px(-2, -19, 4, 9, '#f2f2f2'); px(-3, -19, 1, 9, GOLD); px(2, -19, 1, 9, GOLD);      // shirt + gold lapels
      px(-2, -19, 4, 2, GOLD); px(-1, -19, 2, 2, GOLD_D);                                  // bow tie
      px(0, -16, 1, 1, '#14141a'); px(0, -13, 1, 1, '#14141a');                            // buttons
      sleeves('#14141a'); px(-9, -13 - armOff, 3, 1, GOLD); px(6, -13 + armOff, 3, 1, GOLD); hands('#f2f2f2');
      head();
      px(-4, -25, 8, 2, GOLD); px(-5, -26, 1, 2, GOLD); px(4, -26, 1, 2, GOLD);            // mask
      eyes('#14141a', -25);
      px(-2, -21, 3, 1, '#b07e5a');
      px(-6, -29, 12, 2, '#14141a'); px(-4, -36, 8, 7, '#14141a'); px(-4, -31, 8, 1, GOLD); // top hat
      px(-3, -35, 1, 3, '#2a2a34');
      for (let k = 0; k < 3; k++) {
        const ph = (t * 1.3 + k / 3) % 1;
        if (ph < 0.5) twinkle(px, [-9, 8, 6][k], [-32, -27, -36][k], k === 1 ? WHITE : GOLD);
      }
      return;
    }
    case 'confetti': {
      // CONFETTI KID: a white suit covered in confetti and a striped party hat
      torso('#f4f4f4'); sleeves('#f4f4f4'); hands(skin);
      for (const [x, y, c] of [[-5, -18, 0], [-1, -17, 1], [3, -18, 2], [-4, -14, 3], [1, -13, 4], [4, -15, 5], [-2, -11, 2], [3, -10, 0]]) px(x, y, 1, 1, CONF[c]);
      px(-9, -16 - armOff, 1, 1, CONF[1]); px(8, -15 + armOff, 1, 1, CONF[3]); px(-8, -13 - armOff, 1, 1, CONF[4]); px(7, -17 + armOff, 1, 1, CONF[0]);
      head(); eyes(); px(-2, -21, 4, 1, '#c0606a');
      px(-5, -28, 10, 1, '#6b4a2b'); partyHat('#4fc3ff', '#ff4f9a');
      return;
    }
    case 'horn': {
      // PARTY HORN: a purple and yellow striped shirt, a party hat, and a party horn that unrolls and rolls up
      torso('#6a3aa8'); for (let y = -17; y < -8; y += 3) px(-6, y, 12, 1, GOLD);
      sleeves('#6a3aa8'); hands(skin);
      head(); eyes(); px(-5, -28, 10, 1, '#3a2414');
      partyHat(GOLD, '#6a3aa8');
      const out = Math.sin(t * 4) > 0, mx = f > 0 ? 2 : -3;
      if (out) {                                                                       // unrolled: long horn + tassel
        for (let i = 0; i < 6; i++) px(mx + f * i, -22, 1, 1, i % 2 ? GOLD : '#ff4f9a');
        px(mx + f * 6, -23, 1, 3, '#7be36a');
      } else { px(mx, -22, 1, 1, '#ff4f9a'); px(mx + f, -22, 1, 2, GOLD); px(mx + f, -21, 1, 1, '#ff4f9a'); }  // rolled up
      return;
    }
    case 'sparkler': {
      // SPARKLER: a gold sequin jacket that glitters, slick black hair, and a lit sparkler in the front hand
      torso('#d4af37'); sleeves('#d4af37'); hands(skin);
      px(-1, -19, 2, 11, '#14141a');                                                    // black shirt in the middle
      for (let k = 0; k < 6; k++) if (Math.sin(t * 7 + k * 2.3) > 0.6) px([-5, -4, 3, 4, -8, 7][k], [-17, -12, -16, -11, -15, -14][k] + (k > 3 ? (k === 4 ? -armOff : armOff) : 0), 1, 1, WHITE);
      head(); eyes(); px(-2, -21, 4, 1, '#b07e5a');
      px(-5, -29, 10, 2, '#14141a'); px(-5, -27, 1, 3, '#14141a'); px(4, -27, 1, 3, '#14141a'); px(f > 0 ? 2 : -4, -30, 3, 1, '#14141a');
      const p = front(-12);
      px(p.x, p.y - 9, 1, 9, '#8a8a8a');                                                 // the stick
      for (let k = 0; k < 8; k++) {
        const a = k * 0.8 + t * 9, r = 1 + ((k * 7 + Math.floor(t * 20)) % 3);
        px(Math.round(p.x + Math.cos(a) * r), Math.round(p.y - 10 + Math.sin(a) * r), 1, 1, k % 3 === 0 ? WHITE : k % 3 === 1 ? GOLD : '#ff8a3d');
      }
      return;
    }
    case 'disco': {
      // DISCO KING: a purple suit with a big white collar and a gold chain, and a spinning mirror-ball head
      torso('#5b2a8a'); sleeves('#5b2a8a'); hands(skin);
      px(-6, -19, 4, 3, WHITE); px(2, -19, 4, 3, WHITE); px(-2, -19, 4, 5, '#e8d8f8');     // collar + shirt
      px(-2, -15, 1, 1, GOLD); px(-1, -14, 2, 1, GOLD); px(1, -15, 1, 1, GOLD);             // chain
      px(-5, -30, 10, 10, '#b8c0cc');
      px(-4, -31, 8, 1, '#b8c0cc'); px(-4, -20, 8, 1, '#8a929e');
      for (let y = -29; y < -20; y += 2) px(-5, y, 10, 1, '#8a929e');                       // tile rows
      const sh = Math.floor(t * 6);
      for (let x = -4; x < 5; x += 2) px(x + (sh % 2), -30, 1, 10, '#9aa2ae');               // tile columns turn
      for (let k = 0; k < 4; k++) if ((sh + k * 3) % 5 === 0) px(-4 + ((k * 5 + sh) % 9), -29 + ((k * 3) % 8), 1, 1, WHITE);
      px(-3, -28, 2, 2, '#eef2f7');                                                        // highlight
      return;
    }
    case 'clock': {
      // CLOCK STRIKER: a wooden grandfather-clock body with a swinging gold pendulum, and a clock-face head
      // with both hands on 12 and a red second hand ticking around
      torso('#6b4423'); px(-6, -19, 12, 1, '#3a2414'); sleeves('#6b4423'); hands('#d9b36a');
      px(-2, -17, 4, 8, '#2a1a0e');
      const sw = Math.round(Math.sin(t * 3.2) * 1.4);
      px(-0 + Math.round(sw / 2), -17, 1, 5, GOLD); px(-1 + sw, -12, 2, 2, GOLD);
      px(-5, -30, 10, 10, '#3a2414'); px(-4, -29, 8, 8, '#f2ead2');
      for (const [x, y] of [[-1, -29], [-4, -25], [3, -25], [-1, -22]]) px(x, y, 1, 1, '#3a2414');   // 12, 9, 3, 6
      px(-1, -28, 1, 3, '#14141a'); px(0, -27, 1, 2, '#14141a');                            // both hands on 12
      const s8 = [[0, -3], [2, -2], [3, 0], [2, 2], [0, 3], [-2, 2], [-3, 0], [-2, -2]][Math.floor(t * 2) % 8];
      px(-1 + Math.round(s8[0] * 0.8), -25 + Math.round(s8[1] * 0.8), 1, 1, '#e53935');
      px(-1, -32, 2, 2, GOLD);                                                             // little bell
      return;
    }
    case 'rocket': {
      // ROCKET (legendary): a red firework rocket with a white band and a star, gold fins, a porthole face
      // window, a pointed nose cone, and a lit fuse fizzing on top
      torso('#d32f2f'); px(-6, -15, 12, 2, WHITE); px(-1, -15, 2, 2, GOLD);
      sleeves('#d32f2f'); hands('#f2f2f2');
      px(-8, -11, 2, 3, GOLD); px(6, -11, 2, 3, GOLD);                                      // fins
      px(-5, -28, 10, 9, '#d32f2f');
      px(-3, -26, 6, 4, '#7fd6ff'); px(-3, -26, 6, 1, '#bfeaff'); eyes('#14141a', -24);    // porthole
      [[-4, 8], [-3, 6], [-2, 4], [-1, 2]].forEach(([x, w], i) => px(x, -29 - i, w, 1, i % 2 ? WHITE : '#d32f2f'));
      px(0, -35, 1, 2, '#8a6a4a');                                                          // fuse
      for (let k = 0; k < 5; k++) { const a = t * 11 + k * 1.3; px(Math.round(Math.cos(a) * 2), -36 + Math.round(Math.sin(a) * 1.5), 1, 1, k % 2 ? GOLD : '#ff8a3d'); }
      return;
    }
    case 'pyro': {
      // PYRO TECH (Fireworks Festival): an orange jumpsuit with silver safety stripes, a gray hard hat,
      // big blue goggles, and a lighter wand with a little flame
      torso('#e8661a'); px(-6, -14, 12, 1, '#d8dde2'); px(-6, -10, 12, 1, '#d8dde2');
      sleeves('#e8661a'); px(-9, -15 - armOff, 3, 1, '#d8dde2'); px(6, -15 + armOff, 3, 1, '#d8dde2'); hands('#3a3a40');
      head(); px(-4, -25, 8, 2, '#2a2a2a'); px(f > 0 ? -2 : -3, -25, 2, 1, '#7fd6ff'); px(f > 0 ? 1 : 0, -25, 2, 1, '#7fd6ff');
      px(-2, -21, 4, 1, '#b07e5a');
      px(-6, -29, 12, 2, '#55555c'); px(-4, -31, 8, 2, '#55555c'); px(-1, -31, 2, 1, '#ffd23f');
      const p = front(-12);
      px(p.x, p.y - 5, 1, 5, '#3a3a40');
      const fl = Math.sin(t * 18) > 0;
      px(p.x, p.y - 7, 1, 2, fl ? GOLD : '#ff8a3d'); px(p.x, p.y - 8, 1, 1, fl ? '#ff8a3d' : WHITE);
      return;
    }
    case 'lantern': {
      // LANTERN KEEPER (Fireworks Festival): a dark red robe with gold trim and a glowing paper-lantern head
      torso('#7a1a1a'); px(-1, -19, 2, 11, GOLD); px(-6, -11, 12, 1, GOLD);
      sleeves('#7a1a1a'); px(-9, -12 - armOff, 3, 1, GOLD); px(6, -12 + armOff, 3, 1, GOLD); hands(skin);
      const glow = Math.sin(t * 2.5) > 0 ? '#ff7a5a' : '#ff6a4a';
      px(-5, -30, 10, 10, '#e53935'); px(-3, -29, 6, 8, glow);
      for (let y = -29; y < -20; y += 2) { px(-5, y, 1, 1, '#a01818'); px(4, y, 1, 1, '#a01818'); }
      px(-3, -31, 6, 1, GOLD); px(-3, -20, 6, 1, GOLD); px(-1, -33, 2, 2, GOLD);
      px(f > 0 ? -1 : -2, -26, 1, 2, '#fff3a0'); px(f > 0 ? 2 : 1, -26, 1, 2, '#fff3a0');
      return;
    }
    case 'comet': {
      // COMET (Fireworks Festival): a starry navy suit, an icy glowing face and a blue-white comet tail for hair
      torso('#1b2a6b'); sleeves('#1b2a6b'); hands('#bfe8ff');
      for (const [x, y] of [[-4, -17], [2, -15], [-2, -12], [4, -10]]) px(x, y, 1, 1, Math.sin(t * 5 + x) > 0 ? WHITE : '#7fb8ff');
      head('#bfe8ff'); eyes('#1b2a6b'); px(-2, -21, 4, 1, '#7fb8ff');
      px(-5, -30, 10, 2, '#e8f8ff'); px(-5, -28, 1, 4, '#e8f8ff'); px(4, -28, 1, 4, '#e8f8ff');
      for (let i = 0; i < 6; i++) {
        const wob = Math.round(Math.sin(t * 9 + i) * 0.7);
        px(-f * (6 + i) - (f > 0 ? 0 : 1), -31 + Math.floor(i / 2) + wob, 1, 3 - Math.floor(i / 3), i < 2 ? '#e8f8ff' : i < 4 ? '#7fd6ff' : '#3a7bd5');
      }
      return;
    }
    case 'maestro': {
      // SHOW MAESTRO (Fireworks Festival): a purple tailcoat with gold epaulettes and buttons, white gloves,
      // slick dark hair, a curled mustache, and a conductor's baton with a twinkling tip
      torso('#5b2a8a'); px(-1, -19, 2, 11, '#f4f0ff'); px(-2, -19, 1, 4, '#3d1a60'); px(1, -19, 1, 4, '#3d1a60');
      px(-4, -16, 1, 1, GOLD); px(3, -16, 1, 1, GOLD); px(-4, -13, 1, 1, GOLD); px(3, -13, 1, 1, GOLD);
      px(-1, -19, 2, 2, '#d81e5b');                                    // bow tie
      sleeves('#5b2a8a'); px(-9, -19 - armOff, 3, 2, GOLD); px(6, -19 + armOff, 3, 2, GOLD); hands(WHITE);
      px(f > 0 ? -7 : 5, -9, 2, 5, '#5b2a8a');                         // coat tail
      head(); eyes(); px(-5, -29, 10, 3, '#1c1420'); px(f > 0 ? -5 : 4, -27, 1, 3, '#1c1420'); px(-2, -29, 3, 1, '#4a3a55');
      px(-3, -22, 2, 1, '#1c1420'); px(1, -22, 2, 1, '#1c1420'); px(-4, -23, 1, 1, '#1c1420'); px(3, -23, 1, 1, '#1c1420');
      const p = front(-12);
      for (let i = 0; i < 5; i++) px(p.x + f * i, p.y - 2 - i, 1, 1, '#f4f0ff');
      if (Math.sin(t * 7) > -0.3) twinkle(px, p.x + f * 5, p.y - 8, Math.sin(t * 7) > 0.4 ? WHITE : GOLD);
      return;
    }
    case 'nova': {
      // NOVA (Fireworks Festival): a night-sky body with glowing constellation lines and a bright star for a head
      torso('#0e1030'); sleeves('#0e1030'); hands('#fff3a0');
      const lit = Math.sin(t * 3) > 0 ? '#9fd0ff' : '#5f8fe0';
      for (const [x, y] of [[-4, -17], [-1, -15], [3, -16], [1, -12], [-3, -11]]) px(x, y, 1, 1, WHITE);
      px(-3, -16, 2, 1, lit); px(0, -15, 3, 1, lit); px(2, -14, 1, 2, lit); px(-2, -12, 3, 1, lit);
      const g1 = Math.sin(t * 5) > 0 ? WHITE : '#fff3a0';
      px(-3, -28, 6, 7, '#ffd23f'); px(-2, -27, 4, 5, g1);                                   // star core
      px(-1, -33, 2, 5, '#ffd23f'); px(-1, -21, 2, 2, '#ffd23f');                             // top + bottom points
      px(-7, -26, 4, 2, '#ffd23f'); px(3, -26, 4, 2, '#ffd23f');                              // side points
      px(-5, -30, 2, 2, '#ffb300'); px(3, -30, 2, 2, '#ffb300'); px(-5, -22, 2, 1, '#ffb300'); px(3, -22, 2, 1, '#ffb300');
      eyes('#0e1030', -25);
      for (let k = 0; k < 3; k++) { const a = t * 2 + k * 2.1; px(Math.round(Math.cos(a) * 9), -25 + Math.round(Math.sin(a) * 6), 1, 1, k % 2 ? WHITE : '#9fd0ff'); }
      return;
    }
    case 'spark': {
      // SPARK SPIRIT (Fireworks Festival)
      // a body made of light with a flickering white core, flame hair and
      // little sparks floating up around it
      const fl = Math.sin(t * 12) > 0;
      torso('#ffb300'); px(-4, -18, 8, 9, '#ffd54f'); px(-2, -16, 4, 5, fl ? WHITE : '#fff3a0');
      sleeves('#ffb300'); hands('#fff3a0');
      head('#ffd54f'); px(-3, -27, 6, 6, '#fff3a0'); eyes('#e8661a');
      px(-5, -30, 10, 2, '#ff8a3d'); px(-4, -32, 2, 2, '#ffb300'); px(0, -33, 2, 3, fl ? '#ffd54f' : '#ff8a3d'); px(3, -32, 1, 2, '#ffb300');
      for (let k = 0; k < 4; k++) { const ph = (t * 0.9 + k / 4) % 1; px([-9, 8, -7, 6][k], -14 - Math.floor(ph * 20), 1, 1, ph < 0.5 ? GOLD : '#ff8a3d'); }
      return;
    }
  }
}

// New Year balls, drawn centered on (0,0) in a translated context. A football is about 12 x 7.
export function drawNyBall(ctx, k, spin, t = 0, flying = false) {
  const r = (x, y, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, hh); };
  const oval = (c, rx = 6, ry = 3.5) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
  const laces = (c = WHITE) => { r(-2.5, -0.5, 5, 1, c); for (const x of [-2, 0, 2]) r(x - 0.25, -1.3, 0.5, 2.6, c); };
  // trails behind a thrown ball
  if (flying && (k === 'firework' || k === 'sparkler' || k === 'yr27')) {
    for (let i = 1; i < 7; i++) {
      ctx.globalAlpha = Math.max(0, 0.8 - i * 0.12);
      r(-6 - i * 2.2, -1 + Math.sin(t * 25 + i * 1.7) * 1.4, 1.6, 1.6, k === 'yr27' ? GOLD : CONF[(i + Math.floor(t * 10)) % CONF.length]);
    }
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.rotate(Math.sin(spin) * 0.3);
  switch (k) {
    case 'firework': {   // FIREWORK BALL (pass tier 10): a red rocket ball with a gold spiral and a fizzing fuse
      oval('#d32f2f');
      for (let x = -5; x < 6; x += 2) r(x, Math.round(Math.sin(x + t * 4) * 1.5) - 0.5, 1, 1, GOLD);
      r(5.5, -0.5, 2, 1, '#8a6a4a');
      if (!flying) for (let i = 0; i < 3; i++) { const a = t * 12 + i * 2; r(8 + Math.cos(a) * 1.2, Math.sin(a) * 1.2 - 0.5, 1, 1, i ? GOLD : WHITE); }
      break;
    }
    case 'confetti': {   // CONFETTI BALL: a white ball with colored confetti dots
      oval('#f4f4f4');
      [[-4, -1], [-2, 1], [0, -2], [2, 1], [4, -1], [-1, 0], [3, -2], [-3, 2]].forEach(([x, y], i) => r(x, y, 1, 1, CONF[i % CONF.length]));
      break;
    }
    case 'streamer': {   // STREAMER BALL: a blue ball wrapped in pink and yellow streamers with curly ends
      oval('#2f6fd6');
      for (let x = -5; x < 5; x += 3) { r(x, -2, 1, 1, '#ff4f9a'); r(x + 1, -1, 1, 1, '#ff4f9a'); r(x + 1, 0, 1, 1, GOLD); r(x + 2, 1, 1, 1, GOLD); }
      const c = Math.sin(t * 6) > 0 ? 1 : 0; r(-7, -1 + c, 1, 1, '#ff4f9a'); r(-8, c, 1, 1, GOLD);
      break;
    }
    case 'glitter': {    // GLITTER BALL: a gold ball that twinkles
      oval('#d4af37'); oval('#e8c65a', 4.5, 2.2); laces('#8a6a10');
      for (let i = 0; i < 5; i++) if (Math.sin(t * 8 + i * 2.1) > 0.5) r(-4 + i * 2, (i % 2 ? -2 : 1), 1, 1, WHITE);
      break;
    }
    case 'disco': {      // DISCO BALL: mirror tiles with glints
      oval('#aeb6c2');
      for (let y = -3; y < 4; y += 2) r(-6, y, 12, 0.5, '#7e8692');
      for (let x = -5 + (Math.floor(t * 6) % 2); x < 6; x += 2) r(x, -3, 0.5, 7, '#8e96a2');
      for (let i = 0; i < 3; i++) if ((Math.floor(t * 6) + i * 2) % 4 === 0) r(-4 + i * 3, -1 + (i % 2) * 2, 1, 1, WHITE);
      break;
    }
    case 'clockball': {  // CLOCK BALL: a clock face with both hands on 12
      oval('#5a3a1e'); oval('#f2ead2', 5, 2.8);
      r(-0.5, -2.5, 1, 2.5, '#14141a'); r(0, -2, 1, 2, '#14141a');
      const a = t * 2; r(Math.cos(a) * 3 - 0.5, Math.sin(a) * 1.6 - 0.5, 1, 1, '#e53935');
      break;
    }
    case 'yr27': {       // 2027 BALL (legendary): a black ball with glowing gold "27"
      ctx.shadowColor = GOLD; ctx.shadowBlur = 4; oval('#14141a'); ctx.shadowBlur = 0;
      const d2 = ['111', '001', '111', '100', '111'], d7 = ['111', '001', '010', '010', '010'];
      const glow = Math.sin(t * 4) > 0 ? GOLD : '#fff3a0';
      [d2, d7].forEach((d, n) => d.forEach((row, y) => [...row].forEach((v, x) => { if (v === '1') r(-3.5 + n * 4 + x, -2.5 + y, 1, 1, glow); })));
      break;
    }
    case 'sparkler': {   // SPARKLER BALL (Fireworks Festival, free): a dark ball with a sparkler fizzing on the tip
      oval('#3a3a40'); laces('#8a8a90');
      for (let i = 0; i < 5; i++) { const a = t * 13 + i * 1.25, rr = 1 + (i % 2); r(6.5 + Math.cos(a) * rr, Math.sin(a) * rr - 0.5, 1, 1, i % 2 ? GOLD : WHITE); }
      break;
    }
    case 'lantern': {    // LANTERN BALL (Fireworks Festival): a glowing red paper lantern with gold bands
      ctx.shadowColor = '#ff6a4a'; ctx.shadowBlur = 3; oval('#e53935'); ctx.shadowBlur = 0;
      oval(Math.sin(t * 2.5) > 0 ? '#ff7a5a' : '#ff6a4a', 3.5, 2);
      r(-4.5, -3, 1, 6, GOLD); r(3.5, -3, 1, 6, GOLD);
      break;
    }
    case 'comet': {      // COMET BALL (Fireworks Festival): an icy blue-white ball with a bright core and a frosty tail
      ctx.shadowColor = '#7fd6ff'; ctx.shadowBlur = 4; oval('#3a7bd5'); ctx.shadowBlur = 0;
      oval('#bfe8ff', 4.5, 2.6); oval(Math.sin(t * 6) > 0 ? WHITE : '#e8f8ff', 2.2, 1.3);
      r(-7.5, -0.5, 2, 1, '#7fd6ff'); r(-9.5, 0, 2, 1, '#3a7bd5');
      break;
    }
    default: oval('#8a5a2b'); laces();
  }
  ctx.restore();
}

// Cape patterns for the New Year capes (CAPES entries with ny: true). dot(row, frac, color, size) draws a pixel
// on the cape; rows[row] = [x0, width]; fill(row, color) paints a whole row.
export function drawNyCape(kind, { dot, fill, len, t, phase, C }) {
  if (kind === 'confetti') {          // GOLDEN CONFETTI (pass tier 15): gold and silver confetti drifting down
    for (let k = 0; k < 10; k++) { const ph = (t * 0.35 + k / 10 + phase * 0.1) % 1, row = 1 + Math.floor(ph * (len - 2)); dot(row, ((k * 37) % 90) / 100 + 0.05, k % 3 ? C.trim : C.spot, k % 4 ? 1 : 2); }
  } else if (kind === 'streamer') {   // STREAMER: colorful diagonal stripes
    for (let row = 1; row < len - 1; row++) for (let s = 0; s < 3; s++) dot(row, (((row * 0.06) + s / 3 + t * 0.05) % 1), CONF[(s + Math.floor(row / 6)) % CONF.length], 2);
  } else if (kind === 'sequin') {     // SEQUIN: rows of sequins that sparkle
    for (let row = 1; row < len - 1; row += 2) for (let s = 0; s < 4; s++) { const on = Math.sin(t * 6 + row + s * 2 + phase) > 0.4; dot(row, 0.12 + s * 0.25 + (row % 4 ? 0.1 : 0), on ? C.spot : C.trim); }
  } else if (kind === 'balloon') {    // BALLOON: balloons on strings, bobbing
    for (let k = 0; k < 4; k++) {
      const row = 2 + ((k * 5) % Math.max(1, len - 8)) + Math.round(Math.sin(t * 2 + k) * 0.6), fr = 0.15 + k * 0.22, c = CONF[k % CONF.length];
      dot(row, fr, c, 2); dot(row + 2, fr + 0.02, c); for (let s = 3; s < 6; s++) dot(row + s, fr + 0.03, '#ffffff');
    }
  } else if (kind === 'mirror') {     // MIRROR BALL: silver tiles with moving glints
    for (let row = 2; row < len - 1; row += 3) fill(row, C.dark);
    for (let k = 0; k < 4; k++) { const row = 1 + ((k * 7 + Math.floor(t * 5)) % Math.max(1, len - 2)); dot(row, ((k * 29 + Math.floor(t * 5) * 13) % 90) / 100 + 0.05, '#ffffff'); }
  } else if (kind === 'nightsky') {   // MIDNIGHT SKY: twinkling stars and a crescent moon
    for (let k = 0; k < 9; k++) { const row = 1 + ((k * 7) % (len - 2)); dot(row, ((k * 41) % 90) / 100 + 0.05, Math.sin(t * 4 + k * 1.9 + phase) > 0 ? C.spot : C.main); }
    const mr = Math.max(2, Math.floor(len * 0.25)); dot(mr, 0.62, C.trim, 3); dot(mr, 0.66, C.main, 2);
  } else if (kind === 'fireworks') {  // FIREWORKS (legendary): bursts that grow and fade
    for (let b = 0; b < 2; b++) {
      const ph = (t * 0.7 + b * 0.5 + phase * 0.1) % 1, cr = Math.floor(len * (b ? 0.62 : 0.32)), cf = b ? 0.66 : 0.34, rad = ph * 5;
      const c = ph < 0.7 ? CONF[(b * 3 + Math.floor(t * 0.7 + b * 0.5)) % CONF.length] : C.dark;
      for (let a = 0; a < 8; a++) { const ang = (a / 8) * Math.PI * 2; dot(cr + Math.round(Math.sin(ang) * rad), cf + Math.cos(ang) * rad * 0.06, c); }
      dot(cr, cf, ph < 0.3 ? '#ffffff' : c);
    }
  } else if (kind === 'rocket') {     // ROCKET TRAIL (Fireworks Festival): flames flickering up from the bottom
    const n = Math.floor(len * 0.4);
    for (let row = len - n; row < len - 1; row++) { const v = (row - (len - n)) / n; fill(row, v > 0.6 ? C.spot : C.trim); }
    for (let k = 0; k < 6; k++) { const ph = (t * 2 + k / 6) % 1, row = len - 2 - Math.floor(ph * n * 1.4); dot(row, ((k * 37) % 80) / 100 + 0.1, k % 2 ? C.spot : '#ffffff'); }
  } else if (kind === 'starfall') {   // STARFALL (Fireworks Festival): shooting stars streak down across a night sky
    for (let k = 0; k < 6; k++) { const row = 1 + ((k * 7) % (len - 2)); dot(row, ((k * 43) % 90) / 100 + 0.05, Math.sin(t * 3 + k * 1.7) > 0.2 ? C.spot : C.dark); }
    for (let s = 0; s < 3; s++) {
      const ph = (t * 0.8 + s / 3 + phase * 0.07) % 1, row = 1 + Math.floor(ph * (len + 4)), fr = 0.85 - ph * 0.7 - s * 0.04;
      dot(row, fr, '#ffffff', 2); dot(row - 1, fr + 0.07, C.trim); dot(row - 2, fr + 0.14, C.trim); dot(row - 3, fr + 0.2, C.dark);
    }
  } else if (kind === 'aurora') {     // AURORA (Fireworks Festival): green and purple light bands that shift
    for (let row = 1; row < len - 1; row++) { const w = Math.sin(row * 0.5 + t * 1.6 + phase); if (w > 0.3) dot(row, 0.25 + w * 0.15, C.trim, 3); else if (w < -0.4) dot(row, 0.6 - w * 0.1, C.spot, 3); }
  }
}
