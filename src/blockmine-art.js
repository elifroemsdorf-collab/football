// Block Mine event art: the pickaxe ball, the 3 trader balls, armor worn over any skin,
// and the event skins' details (called from Renderer.heroDetails). All original designs.
import { PICK_LEVELS, ARMOR_LEVELS } from './constants.js';

// The pickaxe ball points along +x like the sword ball: it spins through the air and is held pointing up.
export function drawPickaxeAt(ctx, level, scale = 1) {
  const L = PICK_LEVELS[Math.max(0, Math.min(5, level | 0))];
  const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * scale, y * scale, w * scale, h * scale); };
  r(-9, -1, 13, 2, '#5a3a1a');            // handle
  r(-9, -1, 13, 1, '#8a6232');
  r(-10, -1, 1, 2, '#3b2a14');            // handle end
  // the head: a curved bar across the top of the handle
  r(3, -6, 3, 12, L.dark);
  r(3.5, -5.5, 2, 11, L.blade);
  r(4, -5, 1, 10, L.light);
  r(2, -7, 2, 2, L.dark); r(2, 5, 2, 2, L.dark);   // pointed tips bend back
  r(1, -8, 1, 1, L.dark); r(1, 7, 1, 1, L.dark);
  if (level === 5) { r(4, -2, 1, 1, '#ffffff'); r(4, 3, 1, 1, '#ffffff'); } // diamond sparkle
}

// Trader balls
export function drawBmBall(ctx, k, spin, t = 0) {
  const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const egg = (c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.6, 0, 0, Math.PI * 2); ctx.fill(); };
  ctx.save();
  ctx.rotate(Math.sin(spin) * 0.3);
  if (k === 'boat') {
    // a little acacia-wood rowboat (orange planks) with two paddles
    r(-6, -1, 12, 3, '#c2602c'); r(-5, 2, 10, 1, '#9e4a20'); r(-7, -2, 2, 2, '#c2602c'); r(5, -2, 2, 2, '#c2602c');
    r(-5, -1, 10, 1, '#e08a4e'); r(-2, -1, 1, 3, '#8a3e1a'); r(2, -1, 1, 3, '#8a3e1a');
    const p = Math.sin(t * 6) * 1.5;
    r(-4, -4 + p, 1, 4, '#8a6a4a'); r(-5, -5 + p, 3, 2, '#d9a066'); r(3, -4 - p, 1, 4, '#8a6a4a'); r(2, -5 - p, 3, 2, '#d9a066');
  } else if (k === 'gem') {
    // a football carved out of teal gem, with facets and a twinkle
    egg('#1a9c90');
    ctx.save(); ctx.clip();
    r(-6, -4, 4, 8, '#3fe0d0'); r(-2, -4, 2, 3, '#b8fff6'); r(1, 0, 3, 4, '#24b8aa'); r(3, -4, 3, 3, '#5ff2e8');
    ctx.restore();
    if (Math.sin(t * 5) > 0.4) { r(-3, -2, 1, 1, '#ffffff'); r(2, -1, 1, 1, '#ffffff'); }
  } else if (k === 'dyn') {
    // red dynamite sticks taped together, with a fizzing fuse
    egg('#c0392b');
    ctx.save(); ctx.clip();
    r(-6, -1, 12, 0.6, '#7a1f16'); r(-6, 1, 12, 0.6, '#7a1f16');
    r(-1.5, -4, 3, 8, '#e8dcc0');            // paper band
    ctx.restore();
    r(5, -2, 2, 1, '#3a2a1a'); r(6.5, -3, 1, 1, '#3a2a1a');   // fuse
    r(7, -4.5, 1.5, 1.5, Math.sin(t * 20) > 0 ? '#ffd23f' : '#ff7a1a'); // spark
  } else {
    // magma: black crust with glowing orange cracks
    egg('#4a3026');
    ctx.strokeStyle = '#1a0d08'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.6, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.save(); ctx.clip();
    const glow = Math.sin(t * 4) > 0 ? '#ffb300' : '#ff6a1a';
    r(-5, -1, 4, 1, glow); r(-2, 0, 1, 3, glow); r(1, -3, 1, 3, glow); r(1, -1, 4, 1, glow); r(3, 1, 1, 2, '#ff6a1a');
    ctx.restore();
  }
  ctx.restore();
}

// Armor over any skin: helmet cap, chestplate with shoulder pads, and boots. lvl 0 wooden .. 6 dark steel.
export function drawArmor(ctx, sx, sy, facing, lvl, armOff) {
  const L = ARMOR_LEVELS[Math.max(0, Math.min(6, lvl | 0))];
  const f = facing > 0 ? 1 : -1;
  const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(sx + x, sy + y, w, h); };
  // chestplate
  px(-6, -19, 12, 7, L.blade);
  px(-6, -19, 12, 1, L.light); px(-6, -13, 12, 1, L.dark);
  px(-1, -18, 2, 4, L.dark);                            // center ridge
  if (lvl === 0) { px(-5, -17, 3, 1, L.dark); px(2, -15, 3, 1, L.dark); }   // wood grain
  // shoulder pads
  px(-9, -19 - armOff, 4, 3, L.dark); px(-9, -19 - armOff, 4, 1, L.light);
  px(5, -19 + armOff, 4, 3, L.dark); px(5, -19 + armOff, 4, 1, L.light);
  // helmet cap over the head
  px(-6, -30, 12, 4, L.dark); px(-5, -30, 10, 3, L.blade); px(-4, -30, 6, 1, L.light);
  px(f > 0 ? -6 : 4, -27, 2, 5, L.dark);               // back guard
  // boots
  px(-5, -3, 4, 3, L.dark); px(1, -3, 4, 3, L.dark);
  px(-5, -3, 4, 1, L.blade); px(1, -3, 4, 1, L.blade);
  if (lvl === 5) { px(-3, -17, 1, 1, '#ffffff'); px(2, -29, 1, 1, '#ffffff'); }            // diamond glints
  if (lvl === 6) { px(-4, -16, 2, 1, '#9b5de5'); px(2, -18, 2, 1, '#ff7a2f'); px(-2, -29, 2, 1, '#9b5de5'); } // dark steel veins
}

// The event skins (h.bm says which). px(x, y, w, h, color) draws relative to the player's feet.
export function drawBmSkin(px, f, h, armOff, t = 0) {
  const skin = '#c68e64';
  const eyes = (c = h.eye, y = -24) => { px(f > 0 ? -1 : -2, y, 1, 1, c); px(f > 0 ? 2 : 1, y, 1, 1, c); };
  const sleeves = (c) => { px(-9, -18 - armOff, 3, 7, c); px(6, -18 + armOff, 3, 7, c); };
  const hands = (c) => { px(-9, -12 - armOff, 3, 1, c); px(6, -12 + armOff, 3, 1, c); };
  switch (h.bm) {
    case 'pip': {
      // Prospector Pip: blue work shirt, brown overalls with a pocket, yellow hard hat with a lamp, big mustache
      px(-6, -19, 12, 11, h.main);
      px(-4, -16, 8, 8, h.alt); px(-4, -19, 1, 3, h.alt); px(3, -19, 1, 3, h.alt); // bib + straps
      px(-2, -14, 4, 2, h.trim); px(-4, -19, 1, 1, '#ffd23f'); px(3, -19, 1, 1, '#ffd23f'); // pocket, buttons
      sleeves(h.main); hands('#d9b36a');
      px(-4, -26, 8, 6, skin); eyes();
      px(-3, -22, 6, 1, '#6b4a2b'); px(-4, -21, 2, 1, '#6b4a2b'); px(2, -21, 2, 1, '#6b4a2b'); // mustache
      px(-6, -29, 12, 3, h.helmet); px(-4, -30, 8, 1, h.helmet); px(-6, -26, 12, 1, '#c99a10'); // hard hat + brim
      px(f > 0 ? 1 : -3, -29, 2, 2, '#fff7c2');                                    // lamp
      break;
    }
    case 'dot': {
      // Digger Dot: green vest over a tan shirt, tool belt, red braids, goggles on her forehead
      px(-6, -19, 12, 11, h.alt);
      px(-6, -19, 4, 8, h.main); px(2, -19, 4, 8, h.main);                       // vest panels
      px(-6, -11, 12, 2, '#6b4a2b'); px(-4, -11, 2, 2, '#c0c0c0'); px(2, -11, 1, 2, '#c0c0c0'); // tool belt + tools
      sleeves(h.alt); hands(skin);
      px(-5, -29, 10, 10, h.helmet); px(-4, -26, 8, 6, skin); eyes();
      px(f > 0 ? -6 : 4, -24, 2, 7, h.helmet); px(f > 0 ? -6 : 4, -18, 2, 1, '#ffd23f');  // braid + tie
      px(-4, -28, 3, 2, '#5ff2e8'); px(1, -28, 3, 2, '#5ff2e8'); px(-1, -28, 2, 1, h.trim); // goggles
      px(-1, -21, 2, 1, '#a0402a');                                                // smile
      break;
    }
    case 'drake': {
      // Shadow Drake: dark scales, small wings, horns, a long snout and glowing eyes
      const wing = Math.sin(t * 6) > 0 ? 0 : 1;
      px(f > 0 ? -12 : 6, -22 + wing, 6, 3, h.alt); px(f > 0 ? -13 : 9, -25 + wing, 4, 3, h.alt); // wing
      px(-6, -19, 12, 11, h.main);
      for (let y = -18; y < -9; y += 3) px(-4, y, 8, 1, h.alt);                     // belly scales
      sleeves(h.main); hands(h.trim);
      px(-5, -29, 10, 10, h.main);
      px(f > 0 ? 3 : -8, -25, 5, 4, h.main);                                       // snout
      px(f > 0 ? 6 : -8, -25, 1, 1, h.trim);                                        // nostril glow
      px(-4, -31, 2, 3, h.alt); px(2, -31, 2, 3, h.alt);                           // horns
      eyes(h.eye, -26);
      px(f > 0 ? -1 : -2, -26, 4, 1, h.eye);
      break;
    }
    case 'lurker': {
      // Deep Lurker: a blind cave guardian with a glowing core in its chest and ear stalks
      const pulse = Math.sin(t * 3) > 0 ? h.trim : '#2fb8c4';
      px(-6, -19, 12, 11, h.main); px(-6, -19, 12, 2, h.alt);
      px(-2, -17, 4, 4, pulse); px(-1, -18, 2, 6, pulse);                         // glowing core
      sleeves(h.alt); hands(h.main);
      px(-5, -29, 10, 10, h.main); px(-4, -26, 8, 1, h.alt);                       // no eyes, just a brow
      px(-3, -22, 6, 1, '#071c1f');                                                // mouth
      px(-7, -31, 2, 4, h.alt); px(5, -31, 2, 4, h.alt); px(-7, -31, 2, 1, pulse); px(5, -31, 2, 1, pulse); // ear stalks
      break;
    }
    case 'boneking': {
      // Bone King: a skeleton in a dark robe with a gold crown and red eyes
      px(-6, -19, 12, 11, h.main);
      for (let y = -18; y < -11; y += 2) px(-3, y, 6, 1, h.alt);                   // ribs
      px(-1, -19, 2, 9, h.alt);                                                    // spine
      sleeves(h.main); px(-8, -18 - armOff, 1, 7, h.alt); px(7, -18 + armOff, 1, 7, h.alt); hands(h.alt); // bony arms
      px(-5, -29, 10, 10, h.alt);
      px(-3, -25, 2, 2, '#111111'); px(1, -25, 2, 2, '#111111'); eyes(h.eye, -25);    // sockets + red eyes
      px(-3, -21, 6, 1, '#111111'); px(-2, -21, 1, 1, h.alt); px(1, -21, 1, 1, h.alt); // teeth
      px(-5, -31, 10, 2, h.trim); px(-5, -33, 2, 2, h.trim); px(-1, -33, 2, 2, h.trim); px(3, -33, 2, 2, h.trim); // crown
      px(-1, -31, 2, 1, '#d93a2f');                                                // crown jewel
      break;
    }
    case 'golem': {
      // Crystal Golem: blocky stone body with glowing crystal shards
      px(-7, -20, 14, 12, h.main); px(-7, -14, 14, 1, h.alt); px(-3, -20, 1, 6, h.alt); px(3, -14, 1, 6, h.alt); // stone blocks
      px(-5, -18, 2, 2, h.trim); px(3, -17, 2, 3, h.trim); px(-1, -11, 2, 2, h.trim);  // crystals
      px(-10, -19 - armOff, 4, 9, h.main); px(6, -19 + armOff, 4, 9, h.main);        // big arms
      px(-10, -13 - armOff, 4, 1, h.alt); px(6, -13 + armOff, 4, 1, h.alt);
      px(-5, -29, 10, 9, h.main); px(-5, -24, 10, 1, h.alt);
      eyes(h.eye, -26); px(f > 0 ? -2 : -3, -26, 6, 1, h.eye);
      px(-3, -31, 2, 2, h.trim); px(2, -32, 2, 3, h.trim);                         // crystals on top
      break;
    }
    case 'shroom': {
      // Boom Shroom: a walking mushroom with a spotted red cap and a fizzing fuse on top
      px(-6, -19, 12, 11, h.main);
      sleeves(h.main); hands('#d8c9a0');
      px(-4, -24, 8, 5, h.main); eyes('#111111', -23); px(-1, -21, 2, 1, '#7a3b2a');   // face on the stem
      px(-8, -30, 16, 6, h.alt); px(-6, -32, 12, 2, h.alt);                        // big cap
      px(-5, -29, 2, 2, h.trim); px(2, -31, 2, 2, h.trim); px(4, -28, 2, 2, h.trim); px(-1, -27, 2, 1, h.trim); // spots
      px(0, -35, 1, 3, '#3a2a1a');                                                 // fuse
      px(Math.sin(t * 18) > 0 ? 0 : 1, -36, 1, 1, Math.sin(t * 25) > 0 ? '#ffd23f' : '#ff7a1a'); // spark
      break;
    }
    case 'shambler': {
      // Shambler: a slow walker in a torn purple shirt with arms out in front
      px(-6, -19, 12, 11, h.main); px(-5, -11, 1, 2, h.alt); px(-1, -10, 2, 1, h.alt); px(3, -11, 1, 2, h.alt); // torn hem
      px(-4, -16, 2, 2, h.trim);                                                   // patch
      const fx = f > 0 ? 6 : -12;
      px(fx, -18, 6, 3, h.alt);                                                    // arm reaching forward
      px(f > 0 ? -9 : 6, -18 + armOff, 3, 7, h.alt);
      px(-5, -29, 10, 10, h.alt); px(-5, -29, 10, 2, '#4a6a3b');                   // head + messy hair
      eyes(h.eye); px(-2, -21, 4, 1, '#3a4a2a');
      px(f > 0 ? -3 : 1, -27, 2, 1, '#5a7a4b');                                    // scar
      break;
    }
    case 'cow': {
      // Moo Cruiser: a cow costume with black patches, a pink snout and little horns
      px(-6, -19, 12, 11, h.main);
      px(-5, -18, 4, 3, h.alt); px(2, -14, 3, 4, h.alt); px(-3, -11, 2, 2, h.alt);   // patches
      sleeves(h.main); px(-9, -16 - armOff, 3, 2, h.alt); hands(h.alt);
      px(-5, -29, 10, 10, h.main); px(f > 0 ? -5 : 2, -29, 3, 4, h.alt);           // head + patch
      px(-3, -23, 6, 3, h.trim); px(-2, -22, 1, 1, '#a05a6a'); px(1, -22, 1, 1, '#a05a6a'); // snout
      eyes(h.eye, -26);
      px(-6, -31, 2, 2, '#d9d0b8'); px(4, -31, 2, 2, '#d9d0b8');                   // horns
      px(-7, -27, 2, 2, h.main); px(5, -27, 2, 2, h.main);                         // ears
      break;
    }
    case 'sheep': {
      // Woolly: a big fluffy wool body with a dark face and dark legs
      px(-7, -20, 14, 13, h.main);
      for (let i = 0; i < 6; i++) px(-7 + ((i * 5) % 13), -19 + ((i * 3) % 10), 2, 2, h.alt); // fluffy bumps
      px(-9, -18 - armOff, 3, 6, h.main); px(6, -18 + armOff, 3, 6, h.main); hands(h.trim);
      px(-6, -30, 12, 4, h.main);                                                  // wool on top of the head
      px(-4, -27, 8, 7, h.trim); eyes('#ffffff', -24);                             // dark face, light eyes
      px(-1, -21, 2, 1, '#1e1814');
      px(-6, -26, 2, 2, h.trim); px(4, -26, 2, 2, h.trim);                         // ears
      break;
    }
    default:
  }
}
