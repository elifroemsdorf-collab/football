export const JERSEY_COLORS = {
  red: '#e53935',
  orange: '#fb8c00',
  yellow: '#fdd835',
  green: '#2e7d32',
  blue: '#1e88e5',
  indigo: '#3f51b5',
  violet: '#8e24aa',
  black: '#151515',
  white: '#f5f5f5',
};
export const COLOR_ORDER = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet', 'black', 'white'];

// ---- Neon skin pack (shop): the basic colors, but bright and glowing.
// Each one is worn like a color: profiles.jersey_color / helmet_color = 'neon_red' etc.
export const NEON = {
  neon_red: { hex: '#ff1744', glow: '#ff1744' },
  neon_orange: { hex: '#ff9100', glow: '#ff9100' },
  neon_yellow: { hex: '#ffff00', glow: '#ffea00' },
  neon_green: { hex: '#39ff14', glow: '#39ff14' },
  neon_blue: { hex: '#00b3ff', glow: '#00b3ff' },
  neon_indigo: { hex: '#5c6bff', glow: '#7c4dff' },
  neon_violet: { hex: '#e040fb', glow: '#ea00ff' },
  neon_black: { hex: '#141414', glow: '#00e5ff' },  // black suit with a bright cyan glow
  neon_white: { hex: '#ffffff', glow: '#b3f5ff' },
};
export const NEON_ORDER = COLOR_ORDER.map((c) => `neon_${c}`);
for (const k of NEON_ORDER) JERSEY_COLORS[k] = NEON[k].hex;
export const SKIN_PRICE = 20;
export const PACK_PRICE = 100;
export const isNeon = (name) => !!NEON[name];
export const skinLabel = (name) => String(name || '').replace('_', ' ').toUpperCase();
// glow color for a hex value (for drawing), or null
const GLOW_BY_HEX = Object.fromEntries(NEON_ORDER.map((k) => [NEON[k].hex, NEON[k].glow]));
export const glowFor = (hex) => GLOW_BY_HEX[hex] || null;

// ---- Christmas pass rewards ----
// Grinch skin (tier 20): worn as jersey_color 'grinch'; the helmet always matches and can't be changed.
export const GRINCH_HEX = '#4f9a28';
JERSEY_COLORS.grinch = GRINCH_HEX;
export const isGrinch = (hex) => hex === GRINCH_HEX;

// ---- Leaderboard skins ----
// #1 wears a crown on whatever skin they have on; #2 can wear all-silver and #3 all-bronze.
// They only show while the player holds that spot: everyone works it out from the live
// leaderboard, so nothing is stored except the player's on/off choices (crown_on, medal_skin).
export const METAL = {
  msilver: { name: 'SILVER', hex: '#b9c3cd', light: '#ffffff', dark: '#6b7682' },
  mbronze: { name: 'BRONZE', hex: '#b8733a', light: '#ffd0a0', dark: '#6a3a14' },
};
JERSEY_COLORS.msilver = METAL.msilver.hex;
JERSEY_COLORS.mbronze = METAL.mbronze.hex;
const METAL_BY_HEX = Object.fromEntries(Object.values(METAL).map((m) => [m.hex, m]));
export const metalFor = (hex) => METAL_BY_HEX[hex] || null;
// How a player looks right now, given their leaderboard spot (1, 2, 3 or 0)
export function lookOf(p, medal) {
  const metal = p && p.medal_skin ? (medal === 2 ? 'msilver' : medal === 3 ? 'mbronze' : null) : null;
  return {
    color: metal || (p && p.jersey_color) || 'blue',
    helmet: metal ? null : (p && p.helmet_color) || null,
    crown: medal === 1 && !!p && p.crown_on !== false,
  };
}
// ---- Hero skins (shop, 50 gold each): full costumes, helmet included (can't be changed).
// Worn as jersey_color 'hero_web' etc. Each has its own hex so the renderer can spot it.
export const HERO = {
  // WEB SLINGER (original design, FOREVER SKINS): crimson suit with navy sides, a web pattern that light runs along,
  // a glowing web-burst emblem, glowing wrist web-shooters, big glowing lenses and a ragged scarf flapping behind
  hero_web: { name: 'WEB SLINGER', hex: '#d0202e', helmet: '#d0202e', main: '#d0202e', mainL: '#f0484f', mainD: '#8e1019', alt: '#16307a', altL: '#2a52c8', pants: '#16307a', trim: '#0b0d18', eye: '#ffffff', glow: '#7af0ff', scarf: '#101a3a', scarfD: '#0a1024' },
  hero_iron: { name: 'IRON TITAN', hex: '#9e1b1b', helmet: '#e0b030', main: '#a51c1c', alt: '#e0b030', trim: '#6a1010', eye: '#8ff6ff', pants: '#7e1414' },
  hero_claw: { name: 'CLAW', hex: '#f2c21b', helmet: '#f2c21b', main: '#f2c21b', alt: '#1d3e9e', trim: '#111111', eye: '#ffffff' },
  hero_thunder: { name: 'THUNDER GOD', hex: '#3d4a5c', helmet: '#c8d0d8', main: '#3d4a5c', alt: '#c8d0d8', trim: '#b01e1e', eye: '#9fe8ff', pants: '#2b2f3a' },
  hero_merc: { name: 'MERC', hex: '#b3121f', helmet: '#b3121f', main: '#b3121f', alt: '#1a1a1a', trim: '#1a1a1a', eye: '#ffffff', pants: '#8e0e18' },
  // Exclusive: only from a Christmas present (1 in 50) or the admin. Not sold in the shop.
  // Christmas Skin Crate (see CRATES below): full costumes, only from the crate
  xs_candy: { name: 'CANDY CANE', hex: '#f3eef0', helmet: '#f3eef0', main: '#f3eef0', alt: '#d81e2c', trim: '#111111', eye: '#111111', pants: '#d81e2c', crate: true },
  xs_ginger: { name: 'GINGERBREAD', hex: '#b5703a', helmet: '#b5703a', main: '#b5703a', alt: '#ffffff', trim: '#7a4520', eye: '#1a1a1a', pants: '#8a5228', crate: true },
  xs_elf: { name: 'ELF', hex: '#1f8a3b', helmet: '#1f8a3b', main: '#1f8a3b', alt: '#c62828', trim: '#e0b030', eye: '#1a1a1a', pants: '#c62828', crate: true },
  xs_snowman: { name: 'SNOWMAN', hex: '#eef3f8', helmet: '#eef3f8', main: '#eef3f8', alt: '#ff8a1e', trim: '#1a1a1a', eye: '#1a1a1a', pants: '#dfe6ee', crate: true },
  xs_reindeer: { name: 'REINDEER', hex: '#7b4a27', helmet: '#7b4a27', main: '#7b4a27', alt: '#d8b48a', trim: '#c9a06a', eye: '#1a1a1a', pants: '#5e3519', crate: true },
  xs_nutcracker: { name: 'NUTCRACKER', hex: '#c3262a', helmet: '#c3262a', main: '#c3262a', alt: '#f2c21b', trim: '#111111', eye: '#1a1a1a', pants: '#1d3e9e', crate: true },
  // NEW YEAR (Dec 27 2026 - Feb 1 2027): pass skin, New Year Skin Crate and FIREWORKS FESTIVAL star-shop skins.
  // Drawn by drawNySkin() in newyear-art.js (h.ny picks the design).
  ny_midnight: { name: 'MIDNIGHT', hex: '#16161e', helmet: '#16161e', main: '#16161e', alt: '#ffffff', trim: '#ffd23f', eye: '#ffffff', pants: '#101016', ny: 'midnight', pass: true },
  ny_confetti: { name: 'CONFETTI KID', hex: '#f6f2ff', helmet: '#f6f2ff', main: '#f6f2ff', alt: '#ff4f9a', trim: '#4fc3ff', eye: '#111111', pants: '#3a2a6e', ny: 'confetti', crate: true },
  ny_horn: { name: 'PARTY HORN', hex: '#2f7de0', helmet: '#2f7de0', main: '#2f7de0', alt: '#ffd23f', trim: '#ff4f9a', eye: '#111111', pants: '#1d4f94', ny: 'horn', crate: true },
  ny_sparkler: { name: 'SPARKLER', hex: '#3b2e5a', helmet: '#3b2e5a', main: '#3b2e5a', alt: '#ffd23f', trim: '#ff8a3d', eye: '#ffffff', pants: '#231a38', ny: 'sparkler', crate: true },
  ny_disco: { name: 'DISCO BALL', hex: '#b8c2cc', helmet: '#b8c2cc', main: '#7a3cff', alt: '#c0c8d0', trim: '#ffffff', eye: '#111111', pants: '#4a1fa8', ny: 'disco', crate: true },
  ny_clock: { name: 'MIDNIGHT CLOCK', hex: '#e8dcb8', helmet: '#e8dcb8', main: '#5a3a1e', alt: '#e8dcb8', trim: '#c99a10', eye: '#111111', pants: '#3e2712', ny: 'clock', crate: true },
  ny_rocket: { name: 'SKY ROCKET', hex: '#d8262e', helmet: '#d8262e', main: '#d8262e', alt: '#f4f4f4', trim: '#ffd23f', eye: '#111111', pants: '#9c1a20', ny: 'rocket', crate: true },
  fw_pyro: { name: 'PYRO PRO', hex: '#2a2a33', helmet: '#2a2a33', main: '#e85d1a', alt: '#2a2a33', trim: '#ffd23f', eye: '#ffd23f', pants: '#2a2a33', ny: 'pyro', fw: true },
  fw_lantern: { name: 'LANTERN KEEPER', hex: '#b81d24', helmet: '#b81d24', main: '#b81d24', alt: '#ffd23f', trim: '#ffd23f', eye: '#111111', pants: '#7a1217', ny: 'lantern', fw: true },
  fw_comet: { name: 'COMET', hex: '#16224a', helmet: '#16224a', main: '#16224a', alt: '#8fe3ff', trim: '#ffffff', eye: '#8fe3ff', pants: '#0d1530', ny: 'comet', fw: true },
  fw_maestro: { name: 'SHOW MAESTRO', hex: '#5b2a8a', helmet: '#5b2a8a', main: '#5b2a8a', alt: '#ffd23f', trim: '#f4f0ff', eye: '#111111', pants: '#2a1440', ny: 'maestro', fw: true },
  fw_nova: { name: 'NOVA', hex: '#0e1030', helmet: '#0e1030', main: '#0e1030', alt: '#ffd23f', trim: '#9fd0ff', eye: '#0e1030', pants: '#090a22', ny: 'nova', fw: true },
  fw_spark: { name: 'SPARKY', hex: '#ffb01f', helmet: '#ffb01f', main: '#ffb01f', alt: '#ff5a1f', trim: '#ffffff', eye: '#111111', pants: '#c47a0c', ny: 'spark', fw: true },
  // Style collection (shop, 40 gold each): full outfits with a pattern, helmet included
  sk_lava: { name: 'LAVA', hex: '#2a1812', helmet: '#2a1812', main: '#2a1812', alt: '#ff7a1a', trim: '#ffd23f', eye: '#ffb300', pants: '#1c0f0b', style: true },
  sk_ice: { name: 'ICE', hex: '#a9dcf2', helmet: '#a9dcf2', main: '#a9dcf2', alt: '#ffffff', trim: '#5fb3dd', eye: '#1b4e6e', pants: '#7fc3e6', style: true },
  sk_galaxy: { name: 'GALAXY', hex: '#24124a', helmet: '#24124a', main: '#24124a', alt: '#8e44ff', trim: '#ff6ad5', eye: '#ffffff', pants: '#160b30', style: true },
  sk_camo: { name: 'CAMO', hex: '#5b6b3a', helmet: '#5b6b3a', main: '#5b6b3a', alt: '#3a4524', trim: '#8a7a4a', eye: '#111111', pants: '#4a5730', style: true },
  sk_chrome: { name: 'GOLD CHROME', hex: '#d4af38', helmet: '#d4af38', main: '#d4af38', alt: '#fff3b0', trim: '#9c7a17', eye: '#3a2a00', pants: '#b8941f', style: true },
  sk_zebra: { name: 'ZEBRA', hex: '#f4f4f2', helmet: '#f4f4f2', main: '#f4f4f2', alt: '#111111', trim: '#111111', eye: '#111111', pants: '#dcdcdc', style: true },
  // Food Fight (shop, 40 gold each): silly food mascot costumes, head included
  ff_taco: { name: 'TACO', hex: '#f2b633', helmet: '#f2b633', main: '#f2b633', alt: '#4caf3a', trim: '#e53935', eye: '#111111', pants: '#c98a1e', food: true },
  ff_donut: { name: 'DONUT', hex: '#ff7eb7', helmet: '#d9a066', main: '#d9a066', alt: '#ff7eb6', trim: '#5ad1ff', eye: '#111111', pants: '#b97f44', food: true },
  ff_pizza: { name: 'PIZZA', hex: '#ffd56b', helmet: '#ffd56a', main: '#ffd56a', alt: '#c0392b', trim: '#c98a3c', eye: '#111111', pants: '#d9a04a', food: true },
  ff_burger: { name: 'BURGER', hex: '#c98a3d', helmet: '#c98a3c', main: '#c98a3c', alt: '#5a3218', trim: '#4caf50', eye: '#111111', pants: '#7a4a24', food: true },
  ff_hotdog: { name: 'HOT DOG', hex: '#c4472e', helmet: '#e0a25a', main: '#e0a25a', alt: '#c4472d', trim: '#ffd400', eye: '#111111', pants: '#b8803f', food: true },
  ff_icecream: { name: 'ICE CREAM', hex: '#f7c9da', helmet: '#f7c9d9', main: '#d9a15a', alt: '#f7c9d9', trim: '#e0203a', eye: '#111111', pants: '#b8803f', food: true },
  // Buddies (shop, 50 gold each or all 7 for 280): jelly-blob bodies instead of a player.
  // main = top color, mid (optional) = middle, alt = bottom, fx = the specks/bubbles color.
  bd_water: { name: 'WATER BUDDY', hex: '#2fb5d7', helmet: '#2fb5d7', main: '#3d8fe3', alt: '#36dccb', trim: '#1d63a8', eye: '#111111', fx: '#2aa9dc', buddy: true },
  bd_gold: { name: 'GOLDEN BUDDY', hex: '#e6b519', helmet: '#e6b519', main: '#ffe36a', alt: '#d39a0c', trim: '#9c6f05', eye: '#111111', fx: '#f2c53a', buddy: true },
  bd_quack: { name: 'QUACK WATER BUDDY', hex: '#9b6df1', helmet: '#9b6df1', main: '#7e86f5', alt: '#c769e4', trim: '#5a3fb8', eye: '#111111', fx: '#b072f0', buddy: true },
  bd_gummy: { name: 'GUMMY WATER BUDDY', hex: '#ee5b73', helmet: '#ee5b73', main: '#f7956d', mid: '#ea4f70', alt: '#5fd34b', trim: '#b8384f', eye: '#111111', fx: '#f07aa0', buddy: true },
  bd_galaxy: { name: 'GALAXY WATER BUDDY', hex: '#3b2b9b', helmet: '#3b2b9b', main: '#3a2fa6', alt: '#5a1f8e', trim: '#1c1450', eye: '#111111', fx: '#7d5cf0', buddy: true },
  bd_gem: { name: 'GEM WATER BUDDY', hex: '#cfdceb', helmet: '#cfdceb', main: '#eef4fa', alt: '#aebdcf', trim: '#6d7f95', eye: '#111111', fx: '#8fb0dc', buddy: true },
  bd_holo: { name: 'HOLOFOIL WATER BUDDY', hex: '#7fd3c8', helmet: '#7fd3c8', main: '#4fb0f0', mid: '#5fe08f', alt: '#ef77d6', trim: '#8a3fb0', eye: '#111111', fx: '#d070e0', buddy: true },
  // AIRBORNE ATTACK SOLDIER (original design, redrawn Jan 1 2027): look and details are in opDetails() in render.js
  at_soldier: { name: 'AIRBORNE ATTACK SOLDIER', hex: '#6b7a45', helmet: '#4a3626', main: '#6b7a45', mainD: '#4a5630', mainL: '#8a9a5c', alt: '#d9732a', trim: '#d9732a', eye: '#111111', strap: '#4a3826', pants: '#6a7040', pantsD: '#474c2a', pantsL: '#878e58', belt: '#4a3422', buckle: '#c0c0c0', band: '#4a5630', glove: '#3a2c20', gloveD: '#241a12', boot: '#4a3a2a', sole: '#15100b', skin: '#6a4230', skinD: '#482a1e', hair: '#17110e', hairL: '#2a1f1a', hat: '#4a3626', hatL: '#6b5038', hatD: '#2e2017', scarf: '#d8ceb0', scarfD: '#a89e80', gog: '#8fd3f4', gogR: '#2a1e16', lip: '#4a2a20', op: 'air' },
  at_gold: { name: 'AIRBORNE ATTACK SOLDIER – MIDNIGHT GOLD', hex: '#16161a', helmet: '#1f1f24', main: '#1c1c21', mainD: '#101013', mainL: '#35353d', alt: '#d4a72c', trim: '#d4a72c', eye: '#111111', strap: '#d4a72c', pants: '#18181c', pantsD: '#0c0c0f', pantsL: '#2e2e35', belt: '#0e0e11', buckle: '#ffe9a0', band: '#d4a72c', glove: '#121215', gloveD: '#08080a', boot: '#141417', sole: '#d4a72c', skin: '#6a4230', skinD: '#482a1e', hair: '#17110e', hairL: '#2a1f1a', hat: '#1f1f24', hatL: '#3a3a42', hatD: '#101013', scarf: '#3a3a40', scarfD: '#26262b', gog: '#ffd54f', gogR: '#8a6a1a', lip: '#4a2a20', op: 'air' },
  // Daily skins: ROUGE RAIDER (original design: bandana, torn leather vest, skull buckle, fingerless gloves, tall boots)
  // Rouge Raider colors: olive-khaki / rust red with black-and-white checks / black and gold.
  // top = tank top, strap = shoulder harness + belt, cap = scout cap, gog = goggles on the cap, camo = pants spots
  rr_raider: { name: 'ROUGE RAIDER', hex: '#6b6247', helmet: '#7d7158', main: '#6b6247', alt: '#6b6247', trim: '#5a5a60', eye: '#111111', pants: '#7a6b4e', camo: '#665a40', top: '#6b6247', strap: '#5a5a60', cap: '#7d7158', capTrim: '#5a4c36', gog: '#c8552a', gogRim: '#3a3a40', belt: '#4a4a50', buckle: '#a8a8b0', glove: '#4a3526', boot: '#4a3526', knee: '#4a4a50', hair: '#2b2018', raider: true },
  rr_checker: { name: 'ROUGE RAIDER CHECKERED', hex: '#9a3f24', helmet: '#8a3a22', main: '#9a3f24', alt: '#f2f2f2', trim: '#111111', eye: '#111111', pants: '#7d7352', camo: '#5f5a3e', top: '#9a3f24', strap: '#2a2a2e', cap: '#8a3a22', capTrim: '#5e2616', gog: '#d9832e', gogRim: '#2a2a2e', belt: '#3a2a1e', buckle: '#c0c0c8', glove: '#4a3020', boot: '#4a3020', knee: '#5e2616', hair: '#6a4426', raider: true, checker: true },
  rr_gold: { name: 'ROUGE RAIDER – BLACK AND GOLD', hex: '#1d1d20', helmet: '#2a2a2e', main: '#1d1d20', alt: '#1d1d20', trim: '#c9a23a', eye: '#111111', pants: '#18181b', camo: '#18181b', top: '#1d1d20', strap: '#c9a23a', cap: '#2a2a2e', capTrim: '#c9a23a', gog: '#d4a72c', gogRim: '#8a6a1a', belt: '#121214', buckle: '#d4a72c', glove: '#121214', boot: '#121214', knee: '#c9a23a', hair: '#1a1410', raider: true },
  // Daily skin: INITIAL STRIKE SPECIALIST (original design): navy camo sleeveless vest and pants, a gray-and-white
  // camo scarf, dark gray knee and shin armor, blonde hair under a navy camo cap with tinted goggles
  ds_strike: { name: 'INITIAL STRIKE SPECIALIST', hex: '#2c3e5e', helmet: '#2c3e5e', main: '#2c3e5e', alt: '#c9ced4', trim: '#3a3e45', eye: '#1a2433', pants: '#26374f', camo: '#1d2a40', camo2: '#4a6286', scarf: '#c9ced4', scarf2: '#7e858e', armor: '#3a3e45', armorL: '#5a5f68', hair: '#3a2618', cap: '#2c3e5e', gog: '#1a1d22', gogL: '#7fb3d9', strike: true },
  // GRAVE TROOPER (original design, redrawn Jan 1 2027): look and details are in opDetails() in render.js
  gt_trooper: { name: 'GRAVE TROOPER', hex: '#5d6b3a', helmet: '#4a3422', main: '#1f2024', mainD: '#121316', mainL: '#3a3c44', alt: '#55b89a', trim: '#55b89a', eye: '#ffd84a', strap: '#3c3e46', pants: '#2c2d33', pantsD: '#1a1b1f', pantsL: '#484a53', belt: '#3a2c20', buckle: '#9a9a90', band: '#2c2d33', glove: '#26272c', gloveD: '#15161a', boot: '#1e1f23', sole: '#0a0a0c', skin: '#68c9a8', skinD: '#3f9478', hair: '#4a3422', hairL: '#6e5034', gog: '#b8862e', gogR: '#4a3a24', stitch: '#1c3a30', bone: '#e6f0dc', mark: '#d8579b', lip: '#1c3a30', op: 'grave' },
  gt_zombie: { name: 'GRAVE TROOPER ZOMBIE', hex: '#4f3d2a', helmet: '#dfe4ea', main: '#5a4a40', mainD: '#3c3029', mainL: '#776458', alt: '#7cc44a', trim: '#7cc44a', eye: '#ff8a2a', strap: '#332a26', pants: '#4a4038', pantsD: '#2e2722', pantsL: '#65584c', belt: '#2a211a', buckle: '#9a9a90', band: '#332a26', glove: '#332a26', gloveD: '#1e1815', boot: '#2a231e', sole: '#0e0b09', skin: '#8cc04a', skinD: '#5f8a2c', hair: '#dfe4ea', hairL: '#ffffff', stitch: '#33481a', mark: '#4a6a22', lip: '#33481a', op: 'grave' },
  gt_pink: { name: 'GRAVE TROOPER PINK', hex: '#d8579b', helmet: '#2a6a9a', main: '#ece8ee', mainD: '#bdb4c2', mainL: '#ffffff', alt: '#d8579b', trim: '#d8579b', eye: '#5ff6ff', strap: '#8a8492', pants: '#d0c8d6', pantsD: '#9a90a2', pantsL: '#ece6f0', belt: '#6a6272', buckle: '#d8b03a', band: '#8a8492', glove: '#8a8492', gloveD: '#5e5866', boot: '#7a7284', sole: '#2a2630', skin: '#e070b8', skinD: '#ac4488', hair: '#2a6a9a', hairL: '#55a0d0', gog: '#e0b03a', gogR: '#6a5020', stitch: '#5a1f48', bone: '#fbe8f4', mark: '#5fd8d0', lip: '#5a1f48', op: 'grave' },
  // Daily skins (from Dec 19 2026, 4pm): BONE SOLDIER (original design): a skeleton commando in an open tactical
  // vest with a ribcage, bone arms and knee bones, and a cracked skull with GLOWING eyes (pulsing halo + flame wisps).
  // 5 styles: base, PURPLE, GREEN, INVERTED (dark bones, light gear) and GILDED (gold bones).
  bs_bone: { name: 'BONE SOLDIER', hex: '#e9e4d4', helmet: '#e9e4d4', main: '#26262b', alt: '#4a4a52', trim: '#141417', eye: '#ffb347', eyeG: '#ff5a00', pants: '#2e2e34', bone: '#e9e4d4', boneD: '#a9a291', gap: '#0d0d10', bones: true },
  bs_purple: { name: 'BONE SOLDIER PURPLE', hex: '#b48cff', helmet: '#d6c4ff', main: '#3a2366', alt: '#5c3a99', trim: '#1e1236', eye: '#f2a8ff', eyeG: '#c03cff', pants: '#2e1c52', bone: '#d6c4ff', boneD: '#9a7fd9', gap: '#140a26', bones: true },
  bs_green: { name: 'BONE SOLDIER GREEN', hex: '#8fe07a', helmet: '#cdf2bf', main: '#1f3d22', alt: '#335f35', trim: '#0f2211', eye: '#c8ff7a', eyeG: '#3cff3c', pants: '#1a331d', bone: '#cdf2bf', boneD: '#8cbf7a', gap: '#08140a', bones: true },
  bs_invert: { name: 'BONE SOLDIER INVERTED', hex: '#1b1b1f', helmet: '#1b1b1f', main: '#dcdcd6', alt: '#b5b5ad', trim: '#f4f4f0', eye: '#7af7ff', eyeG: '#00a2ff', pants: '#cfcfc8', bone: '#1b1b1f', boneD: '#3c3c44', gap: '#f4f4f0', bones: true },
  bs_gilded: { name: 'GILDED BONE SOLDIER', hex: '#d9a93a', helmet: '#e8c35a', main: '#17171a', alt: '#8a6a1a', trim: '#d9a93a', eye: '#ffe27a', eyeG: '#ff3d00', pants: '#1e1e22', bone: '#e8c35a', boneD: '#a87d1e', gap: '#1a1206', bones: true },
  // SCOUT SPECIALIST (original design, redrawn Jan 1 2027): look and details are in opDetails() in render.js
  sc_scout: { name: 'SCOUT SPECIALIST', hex: '#b39a6b', helmet: '#50534a', main: '#e6e6e0', mainD: '#b4b4ac', mainL: '#ffffff', alt: '#8a8c84', trim: '#8a8c84', eye: '#1a1210', strap: '#a08c68', pants: '#9a8d72', pantsD: '#6e6450', pantsL: '#b8ab8e', belt: '#5a4a36', buckle: '#c0c0b8', band: '#6a6c64', glove: '#4a4a44', gloveD: '#2e2e2a', boot: '#4a4034', sole: '#1c1712', skin: '#80513a', skinD: '#5a3626', hair: '#1f1714', hairL: '#4a3830', hat: '#73766c', hatL: '#92958a', hatD: '#50534a', badge: '#d8b03a', badgeL: '#ffe9a0', lip: '#a0564c', op: 'scout' },
  sc_nohat: { name: 'SCOUT SPECIALIST (NO HAT)', hex: '#b49a6a', helmet: '#1f1714', main: '#e6e6e0', mainD: '#b4b4ac', mainL: '#ffffff', alt: '#8a8c84', trim: '#8a8c84', eye: '#1a1210', strap: '#a08c68', pants: '#9a8d72', pantsD: '#6e6450', pantsL: '#b8ab8e', belt: '#5a4a36', buckle: '#c0c0b8', band: '#6a6c64', glove: '#4a4a44', gloveD: '#2e2e2a', boot: '#4a4034', sole: '#1c1712', skin: '#80513a', skinD: '#5a3626', hair: '#1f1714', hairL: '#4a3830', hat: '#73766c', hatL: '#92958a', hatD: '#50534a', badge: '#d8b03a', badgeL: '#ffe9a0', lip: '#a0564c', op: 'scout', noHat: true },
  // Daily skin (from Dec 20 2026, 4pm): RECON RUNNER (original design): a charcoal sleeveless tactical vest, a bunched
  // olive-yellow scarf, bare arms with dark wrist wraps, a yellow belt, dark cargo pants with a thigh pouch, yellow knee pads
  rc_runner: { name: 'RECON RUNNER', hex: '#3b3f35', helmet: '#16120e', main: '#3b3f35', alt: '#c2bb45', trim: '#25281f', eye: '#111111', pants: '#34372e', pantsD: '#26291f', scarf: '#b8b04a', scarfD: '#8c862e', belt: '#c2bb45', beltD: '#8f8a2c', wrap: '#2a2c30', wrapL: '#4c5a7a', boot: '#1c1c1e', hair: '#16120e', skin: '#6b4430', skinD: '#4e3022', recon: true },
  // Daily skin (from Dec 21 2026, 4pm): TRAIL RANGER (original design, same body as RECON RUNNER): short blonde hair,
  // a teal scarf, a tan sleeveless vest with dark straps, a brown belt, green camo pants, tan knee pads, brown boots
  tr_ranger: { name: 'TRAIL RANGER', hex: '#b39b6e', helmet: '#e3c25e', main: '#b5902f', alt: '#2f6b6b', trim: '#4a3d2a', eye: '#111111', pants: '#5b6b46', pantsD: '#3d4a2e', camo: '#3a4530', camo2: '#8a9470', scarf: '#2f6b6b', scarfD: '#1f4a4a', belt: '#5a4128', beltD: '#3a2a18', knee: '#b89a68', kneeD: '#8a7048', wrap: '#5a4128', wrapL: '#7a5a38', boot: '#4a3320', hair: '#e3c25e', skin: '#e0a882', skinD: '#b8805e', recon: true },
  // Daily skin (from Dec 22 2026, 4pm): FROST SENTRY (original design, same body as RECON RUNNER): a winter-white
  // sleeveless vest with dark stripes, a charcoal hood bunched at the neck, spiky black hair, an arm tattoo,
  // white pants with dark bands, a dark belt with silver buckles and a dark thigh pouch
  fs_sentry: { name: 'FROST SENTRY', hex: '#d9dce2', helmet: '#141418', main: '#d9dce2', alt: '#3a3c44', trim: '#3a3c44', eye: '#111111', pants: '#e4e6ea', pantsD: '#2e3036', scarf: '#3a3c44', scarfD: '#26272c', belt: '#2e3036', beltD: '#b8bcc4', knee: '#e4e6ea', kneeD: '#2e3036', wrap: '#2e3036', wrapL: '#5a5d66', boot: '#2a2b30', hair: '#141418', skin: '#e0b08c', skinD: '#b88866', tat: '#7a5a48', recon: true, frost: true },
  // Daily skin (from Dec 23 2026, 4pm): DUST RUNNER (original design, same body as RECON RUNNER): a dark low ponytail,
  // an olive tank top with a shoulder harness, brown gloves with a blue wrist gadget, a brown belt, olive pants with
  // thigh straps and dark knee pads
  du_runner: { name: 'DUST RUNNER', hex: '#6b6a4a', helmet: '#1d2034', main: '#6b6a4a', alt: '#4a3a28', trim: '#3a2e22', eye: '#111111', pants: '#5e5c40', pantsD: '#3a2e22', scarf: '#6b6a4a', scarfD: '#6b6a4a', belt: '#4a3a28', beltD: '#8a8a80', knee: '#3a3a36', kneeD: '#26262a', wrap: '#5a4128', wrapL: '#4fa8e0', boot: '#2e2a26', hair: '#1d2034', skin: '#c98d6a', skinD: '#a06c4c', recon: true, dust: true },
  // Daily skin (from Dec 24 2026, 4pm): NIGHT OPS (original design, same body as RECON RUNNER): an all-black
  // tactical look with a black beret and badge, a gray scarf, a sleeveless vest with a sling strap and hip pouches,
  // fingerless gloves with a wrist device, an arm tattoo, black pants and knee pads
  nt_ops: { name: 'NIGHT OPS', hex: '#26262b', helmet: '#151518', main: '#26262b', alt: '#151518', trim: '#151518', eye: '#111111', pants: '#1f1f23', pantsD: '#131316', scarf: '#4a4a50', scarfD: '#35353a', belt: '#1a1a1d', beltD: '#6a6a70', knee: '#2c2c30', kneeD: '#151518', wrap: '#1a1a1d', wrapL: '#3a3a40', boot: '#141416', hair: '#141414', skin: '#d9a27a', skinD: '#b07e5a', tat: '#5a4030', beret: '#151518', beretB: '#9a9aa0', recon: true, ops: true },
  // Daily skin (from Dec 25 2026, 4pm): TRAILBLAZER (original design, same body as RECON RUNNER): shoulder-length
  // black hair, a mustache and goatee, a big gray scarf, a mustard-yellow vest with dark straps, an arm tattoo,
  // dark gray pants with knee pads
  pf_finder: { name: 'TRAILBLAZER', hex: '#d49a2a', helmet: '#16161c', main: '#d49a2a', alt: '#3a3530', trim: '#3a3530', eye: '#111111', pants: '#4a4a4e', pantsD: '#2e2e32', scarf: '#6e7270', scarfD: '#4e5250', belt: '#3a3530', beltD: '#8a8a80', knee: '#2e2e32', kneeD: '#1e1e22', wrap: '#3a3530', wrapL: '#5a544c', boot: '#26221e', hair: '#16161c', skin: '#a8714c', skinD: '#82543a', tat: '#3a2618', recon: true, track: true },
  // Daily skin (from Dec 26 2026, 4pm): RIDGE RUNNER (original design, same body as RECON RUNNER): copper hair
  // pulled back into a ponytail, a green knit tank top with dog tags, backpack straps, a dark arm band, a shoulder
  // tattoo, brown cargo pants with knee pads
  rg_runner: { name: 'RIDGE RUNNER', hex: '#3f6a4a', helmet: '#a5532a', main: '#3f6a4a', alt: '#3a3a36', knit: '#34583d', trim: '#3a3a36', eye: '#2a4a3a', pants: '#5a4e3c', pantsD: '#3e3528', scarf: '#3f6a4a', scarfD: '#3f6a4a', belt: '#3e3528', beltD: '#9a9a90', knee: '#33302a', kneeD: '#22201c', wrap: '#2a2a28', wrapL: '#3a3a36', boot: '#2e2a24', hair: '#a5532a', hairD: '#7a3a1c', skin: '#e8b48e', skinD: '#c08c68', tat: '#6a5040', tag: '#c8ccd2', recon: true, ridge: true },
  // Daily skin (from Dec 27 2026, 4pm): LOOKOUT (original design, same body as RECON RUNNER): a teal cap with amber
  // goggles pushed up on it, a headset with a mic, a patterned teal bandana, a dark vest with brown straps, an arm
  // tattoo, gray-green cargo pants with knee pads
  lk_lookout: { name: 'LOOKOUT', hex: '#2f3b3a', helmet: '#45605b', main: '#2f3b3a', alt: '#6a4e32', trim: '#6a4e32', eye: '#1e2a3a', pants: '#4e5a52', pantsD: '#343d37', scarf: '#64908a', scarfD: '#3f625d', belt: '#3a2e22', beltD: '#9a9a90', knee: '#2c3430', kneeD: '#1c2220', wrap: '#2c3430', wrapL: '#3c4642', boot: '#26241f', hair: '#9c7638', cap: '#45605b', capD: '#33474a', gog: '#d88a1a', gogL: '#ffd27a', gogF: '#9aa0a6', phone: '#1c1c20', skin: '#d9a078', skinD: '#b07c58', tat: '#4a3424', recon: true, look: true },
  // HAYMAKER (original design, redrawn Jan 1 2027): look and details are in opDetails() in render.js
  hm_haymaker: { name: 'HAYMAKER', hex: '#2f4272', helmet: '#17181d', main: '#2a2f42', mainD: '#1b1f2d', mainL: '#3f465e', alt: '#b59a2c', trim: '#b59a2c', eye: '#24402f', strap: '#14161c', pants: '#3a3d46', pantsD: '#25272e', pantsL: '#555965', belt: '#2a2018', buckle: '#e8b430', band: '#2f4272', glove: '#f2efe6', gloveD: '#c62a30', boot: '#1b1d24', sole: '#0c0d10', skin: '#e3b08a', skinD: '#b98360', hair: '#4a3022', hairL: '#6b4833', hat: '#17181d', hatL: '#34363f', badge: '#e8b430', badgeL: '#fff0a8', lip: '#b8605a', op: 'hay' },
  // ROAD RIOT (original design, redrawn Jan 1 2027): look and details are in opDetails() in render.js
  rd_riot: { name: 'ROAD RIOT', hex: '#a32a2c', helmet: '#1d1718', main: '#9a2f26', mainD: '#6a1d1a', mainL: '#b9483a', alt: '#e9b23c', trim: '#e9b23c', eye: '#1a1210', strap: '#3a2a26', pants: '#8f3026', pantsD: '#5f1c19', pantsL: '#3a3236', belt: '#4a3a34', buckle: '#b9bfc8', band: '#e9b23c', glove: '#3a3236', gloveD: '#221d20', boot: '#4a2420', sole: '#170d0c', skin: '#7a4a34', skinD: '#563222', hair: '#1d1718', hairL: '#4b3a3a', lip: '#a8524a', op: 'riot' },
  // HIGH NOON (original design, redrawn Jan 1 2027): look and details are in opDetails() in render.js
  hn_noon: { name: 'HIGH NOON', hex: '#2f2d38', helmet: '#17151a', main: '#4a4a52', mainD: '#303036', mainL: '#66666f', alt: '#d8342a', trim: '#d8342a', eye: '#1a1210', strap: '#5a4a3c', pants: '#2c2c32', pantsD: '#1a1a1e', pantsL: '#45454d', belt: '#5a3820', buckle: '#c9d1dc', band: '#d8342a', glove: '#3a2c26', gloveD: '#241a16', boot: '#3a2a22', sole: '#120c09', skin: '#c68a62', skinD: '#945f40', hair: '#17151a', hairL: '#34303a', hat: '#2a282e', hatL: '#46434c', hatD: '#17151a', scarf: '#d8342a', scarfD: '#97201c', badge: '#c9d1dc', badgeL: '#ffffff', rope: '#d8b06a', ropeD: '#9c7638', lip: '#8a5038', op: 'noon' },
  // CAMPFIRE COMMANDO (original design, redrawn Jan 1 2027): look and details are in opDetails() in render.js
  cf_camp: { name: 'CAMPFIRE COMMANDO', hex: '#3d4440', helmet: '#15151a', main: '#1c1c22', mainD: '#101014', mainL: '#33333c', alt: '#ff9a2e', trim: '#ff9a2e', eye: '#1c1a24', strap: '#4a4a52', pants: '#5a5a60', pantsD: '#3a3a40', pantsL: '#7c7c84', camo: true, belt: '#26262c', buckle: '#a8a8b0', band: '#26262c', glove: '#1a1a1f', gloveD: '#0e0e12', boot: '#1e1e22', sole: '#0a0a0c', skin: '#dba47c', skinD: '#ac7654', hair: '#17151c', hairL: '#3a3646', hat: '#1c1c22', hatL: '#3c3c46', badge: '#f2f2f2', badgeL: '#ffb33e', glow: '#ffb33e', glowL: '#fff0b0', lamp: '#2a2624', lip: '#b0605a', op: 'camp' },
  // Daily skin (from Jan 1 2027, 4pm): THUNDERCOAT (original design): a storm hunter in a yellow raincoat with a big hood,
  // round goggles that glow cyan, a navy scarf over the mouth, a lightning rod pack that sparks, and teal rain boots
  tc_coat: { name: 'THUNDERCOAT', hex: '#f0b81c', helmet: '#f0b81c', main: '#f0b81c', mainD: '#b9820f', mainL: '#ffdf6b', alt: '#5ff0ff', trim: '#5ff0ff', eye: '#5ff0ff', eyeL: '#e6fdff', rim: '#3a3f4a', strap: '#22262e', stripe: '#e8eef2', scarf: '#24365e', scarfD: '#16233f', pants: '#2a3142', pantsD: '#1b202c', boot: '#1f8a8a', bootL: '#45b8b2', sole: '#0f4747', pack: '#4a505c', packD: '#2f343d', rod: '#c9d2da', glove: '#22262e', skin: '#8a5a3c', skinD: '#6b432b', storm: true },
  // BLOCK MINE EVENT (original characters): 2 free starter miners + 8 skins from the SKIN TRADER (gems)
  bm_pip: { name: 'PROSPECTOR PIP', hex: '#3a6ea6', helmet: '#f2c21b', main: '#3a6ea6', alt: '#8a5a2b', trim: '#5a3a1b', eye: '#111111', pants: '#8a5a2b', bm: 'pip' },
  bm_dot: { name: 'DIGGER DOT', hex: '#3f8a4a', helmet: '#c2402a', main: '#3f8a4a', alt: '#d9b36a', trim: '#2a2a2a', eye: '#111111', pants: '#4a3a2a', bm: 'dot' },
  bm_drake: { name: 'SHADOW DRAKE', hex: '#2a1839', helmet: '#2a1839', main: '#2a1839', alt: '#4a2a63', trim: '#ff4fd8', eye: '#ff4fd8', pants: '#1c0f27', bm: 'drake' },
  bm_lurker: { name: 'DEEP LURKER', hex: '#0f3b41', helmet: '#0f3b41', main: '#0f3b41', alt: '#1c5a60', trim: '#5ff2ff', eye: '#5ff2ff', pants: '#0a2a2e', bm: 'lurker' },
  bm_boneking: { name: 'BONE KING', hex: '#e8e2cd', helmet: '#e8e2cd', main: '#2a2620', alt: '#e8e2cd', trim: '#f2c21b', eye: '#ff3b3b', pants: '#e8e2cd', bm: 'boneking' },
  bm_golem: { name: 'CRYSTAL GOLEM', hex: '#7d8591', helmet: '#7d8591', main: '#7d8591', alt: '#5d6470', trim: '#8fe3ff', eye: '#8fe3ff', pants: '#5d6470', bm: 'golem' },
  bm_shroom: { name: 'BOOM SHROOM', hex: '#d93a2f', helmet: '#d93a2f', main: '#efe2c2', alt: '#d93a2f', trim: '#ffffff', eye: '#111111', pants: '#d8c9a0', bm: 'shroom' },
  bm_shambler: { name: 'SHAMBLER', hex: '#7a9a6b', helmet: '#7a9a6b', main: '#6a4a8a', alt: '#7a9a6b', trim: '#3a2a4a', eye: '#d9ff4f', pants: '#3a3a5a', bm: 'shambler' },
  bm_cow: { name: 'MOO CRUISER', hex: '#f4f1ea', helmet: '#f4f1ea', main: '#f4f1ea', alt: '#1e1e1e', trim: '#f2a7b5', eye: '#111111', pants: '#f4f1ea', bm: 'cow' },
  bm_sheep: { name: 'WOOLLY', hex: '#efe8d5', helmet: '#3a2e26', main: '#efe8d5', alt: '#d9d0b8', trim: '#3a2e26', eye: '#111111', pants: '#3a2e26', bm: 'sheep' },
  sn_boss: { name: 'BEACH BOSS', hex: '#1fb3a5', helmet: '#2a1a10', main: '#1fb3a5', alt: '#ff6fa3', trim: '#2a1a10', eye: '#111111', pants: '#f2efe6', sunset: true },
  sn_queen: { name: 'SUNSET QUEEN', hex: '#ff7f45', helmet: '#5a2418', main: '#ff9a3d', alt: '#ff4f8b', trim: '#5a2418', eye: '#111111', pants: '#5b2a86', sunset: true },
  // Earth Buddies (shop, 50 gold each or 280 for all 7): blocky buddies with a carved bark mask, a sprout on top and a leaf drifting by.
  // pat = which surface pattern the body uses, mask/maskA = the carved mask's color and how solid it is
  eb_earth: { name: 'EARTH BUDDY', hex: '#5aa83b', helmet: '#5aa83b', main: '#c4c2b8', mid: '#9d9b91', alt: '#4fd13a', trim: '#33502a', mask: '#7a5232', maskA: 0.95, leaf: '#6cc24a', emblem: '#b6f58a', eye: '#111111', fx: '#6cc24a', buddy: true, earth: true, pat: 'earth' },
  eb_gold: { name: 'GOLDEN EARTH BUDDY', hex: '#d9a91d', helmet: '#d9a91d', main: '#ffe066', alt: '#c9930a', trim: '#8a6304', mask: '#b88a12', maskA: 0.45, leaf: '#e6c04a', emblem: '#fff3b8', eye: '#111111', fx: '#e6c04a', buddy: true, earth: true, pat: 'gold' },
  eb_quack: { name: 'QUACK EARTH BUDDY', hex: '#8a7bf1', helmet: '#8a7bf1', main: '#a9c0ff', mid: '#a47cf0', alt: '#7a5ae0', trim: '#4a3aa8', mask: '#5b46c0', maskA: 0.35, leaf: '#6d6fc4', emblem: '#ffffff', eye: '#111111', fx: '#6d6fc4', buddy: true, earth: true, pat: 'quack' },
  eb_gummy: { name: 'GUMMY EARTH BUDDY', hex: '#e8616b', helmet: '#e8616b', main: '#f36d6a', mid: '#e3626a', alt: '#4ccf3c', trim: '#a43a3a', mask: '#c24646', maskA: 0.4, leaf: '#d8465a', emblem: '#f6c2a8', eye: '#111111', fx: '#d8465a', buddy: true, earth: true, pat: 'gummy' },
  eb_galaxy: { name: 'GALAXY EARTH BUDDY', hex: '#2b2b8b', helmet: '#2b2b8b', main: '#3a3ab2', alt: '#4a1f8c', trim: '#14104a', mask: '#1d1666', maskA: 0.45, leaf: '#1c1c3c', emblem: '#ffffff', eye: '#111111', fx: '#1c1c3c', buddy: true, earth: true, pat: 'galaxy' },
  eb_cube: { name: 'CUBE EARTH BUDDY', hex: '#3b3056', helmet: '#3b3056', main: '#4c3f68', alt: '#2c2441', trim: '#17121f', mask: '#281f3e', maskA: 0.55, leaf: '#c25a9c', emblem: '#b86cff', eye: '#111111', fx: '#c25a9c', buddy: true, earth: true, pat: 'cube' },
  eb_gem: { name: 'GEM EARTH BUDDY', hex: '#dfe9f3', helmet: '#dfe9f3', main: '#f4f8fc', alt: '#bccad9', trim: '#7d8ea3', mask: '#9db0c5', maskA: 0.3, leaf: '#cfe0ea', emblem: '#ffffff', eye: '#111111', fx: '#cfe0ea', buddy: true, earth: true, pat: 'gem' },
  // Insane-only: the HACKER skin (beat the Insane computer in a normal game)
  hk_hacker: { name: 'HACKER', hex: '#071a0c', helmet: '#050805', main: '#0b100c', alt: '#00ff41', trim: '#00c832', eye: '#00ff41', pants: '#0b100c', hacker: true },
  // Badge-only: the LEGEND skin (win 10 ranked games)
  bg_legend: { name: 'LEGEND', hex: '#17130a', helmet: '#d4a017', main: '#17130a', alt: '#d4a017', trim: '#d4a017', eye: '#ffffff', pants: '#d4a017', badge: true },
  // Quest-only skins: ALL-STAR and MVP from quest crates, END ZONE and MARATHON from milestones
  qs_allstar: { name: 'ALL-STAR', hex: '#f3f6fd', helmet: '#1e4fbf', main: '#f3f6fd', alt: '#d32f2f', trim: '#1e4fbf', eye: '#111111', pants: '#f3f6fd', quest: true },
  qs_mvp: { name: 'MVP', hex: '#3a1d6e', helmet: '#ffc93c', main: '#3a1d6e', alt: '#ffc93c', trim: '#ffc93c', eye: '#ffffff', pants: '#3a1d6e', quest: true },
  qs_endzone: { name: 'END ZONE', hex: '#0e3b2a', helmet: '#0e3b2a', main: '#0e3b2a', alt: '#ffffff', trim: '#f2f2f2', eye: '#ffffff', pants: '#ffffff', quest: true },
  qs_marathon: { name: 'MARATHON', hex: '#5c6470', helmet: '#5c6470', main: '#5c6470', alt: '#ff8a1f', trim: '#ff8a1f', eye: '#ffffff', pants: '#3e444d', quest: true },
  // More heroes (original designs): a huge green strongman in torn purple shorts, and a hero with a round star shield
  hero_brute: { name: 'GREEN BRUTE', hex: '#4f9a3a', helmet: '#4f9a3a', main: '#4f9a3a', alt: '#5e2f86', trim: '#2f5e22', eye: '#ffffff', pants: '#5e2f86', hair: '#1c1c1c' },
  hero_shield: { name: 'STAR SHIELD', hex: '#1f3a8b', helmet: '#1f3a8b', main: '#1f3a8b', alt: '#d22630', trim: '#f2f2f2', eye: '#ffffff', pants: '#1f3a8b' },
  // ROBO BEASTS (shop, 40 gold each): animal mech suits with a robot beast head and glowing eyes
  rb_shark: { name: 'ROBO SHARK', hex: '#5f7d99', helmet: '#5f7d99', main: '#5f7d99', alt: '#dfe7ee', trim: '#2d3d4d', eye: '#4ff0ff', pants: '#46607a', robo: 'shark' },
  rb_rex: { name: 'ROBO REX', hex: '#3e8a4c', helmet: '#3e8a4c', main: '#3e8a4c', alt: '#c9d2c2', trim: '#1f4a28', eye: '#ff3b3b', pants: '#2f6b3a', robo: 'rex' },
  rb_gorilla: { name: 'ROBO GORILLA', hex: '#45474d', helmet: '#45474d', main: '#45474d', alt: '#7a7d85', trim: '#232428', eye: '#ff9a1f', pants: '#35373c', robo: 'gorilla' },
  rb_eagle: { name: 'ROBO EAGLE', hex: '#eef0f2', helmet: '#eef0f2', main: '#eef0f2', alt: '#d9a628', trim: '#8a8f96', eye: '#ffe14d', pants: '#c9cdd2', robo: 'eagle' },
  rb_bull: { name: 'ROBO BULL', hex: '#b3302a', helmet: '#b3302a', main: '#b3302a', alt: '#d8dde2', trim: '#5e1714', eye: '#ffd23f', pants: '#8e2520', robo: 'bull' },
  rb_wolf: { name: 'ROBO WOLF', hex: '#4b3f6e', helmet: '#4b3f6e', main: '#4b3f6e', alt: '#b8bfcc', trim: '#251e3a', eye: '#6fb8ff', pants: '#3a3157', robo: 'wolf' },
  // SUPER HEROES V2 (shop from Dec 23 2026, 50 gold each): original heroes, drawn in heroDetails()
  hero_mystic: { name: 'MYSTIC MASTER', hex: '#24418f', helmet: '#24418f', main: '#24418f', alt: '#b3201f', trim: '#e0b030', eye: '#4a3020', pants: '#1a2f6a', hair: '#2a2420', fx: '#ff9a1f' },
  hero_panther: { name: 'JUNGLE KING', hex: '#17171c', helmet: '#17171c', main: '#17171c', alt: '#b07dff', trim: '#8a8f99', eye: '#e6e8ff', pants: '#121216' },
  hero_hex: { name: 'CRIMSON HEX', hex: '#b0122b', helmet: '#b0122b', main: '#b0122b', alt: '#7a0c1e', trim: '#ff4d6d', eye: '#3a2420', pants: '#8e0f24', hair: '#8a3a1e', fx: '#ff2a55' },
  hero_blaze: { name: 'BLAZE RIDER', hex: '#2a2020', helmet: '#f2ead8', main: '#2a2020', alt: '#8a8f99', trim: '#141010', eye: '#ff7a1a', pants: '#1c1616', fx: '#ffd23f' },
  hero_justice: { name: 'BLIND JUSTICE', hex: '#7a1019', helmet: '#7a1019', main: '#7a1019', alt: '#4e0a10', trim: '#c0303a', eye: '#2a0a0e', pants: '#5e0c14' },
  hero_surfer: { name: 'COSMIC SURFER', hex: '#c9d1dc', helmet: '#c9d1dc', main: '#c9d1dc', alt: '#eef3f8', trim: '#8a96a6', eye: '#ffffff', pants: '#b5bfcc', fx: '#9fe8ff' },
  hero_tree: { name: 'TREE GUARDIAN', hex: '#6b4a2c', helmet: '#6b4a2c', main: '#6b4a2c', alt: '#4caf50', trim: '#4a3018', eye: '#ffb000', pants: '#5a3d22' },
  // MYTHIC BEASTS (shop from Dec 23 2026, 40 gold each; replaces ROBO BEASTS): fantasy creature costumes, drawn by mythDetails()
  mb_dragon: { name: 'MYTHIC DRAGON', hex: '#b3261e', helmet: '#b3261e', main: '#b3261e', alt: '#e8b04a', trim: '#5a120e', eye: '#ffd23f', pants: '#8e1d17', myth: 'dragon' },
  mb_phoenix: { name: 'MYTHIC PHOENIX', hex: '#e8661a', helmet: '#e8661a', main: '#e8661a', alt: '#ffd23f', trim: '#9a2a0a', eye: '#fff3a0', pants: '#c24e12', myth: 'phoenix' },
  mb_griffin: { name: 'MYTHIC GRIFFIN', hex: '#b8935a', helmet: '#f2efe6', main: '#b8935a', alt: '#f2efe6', trim: '#6b4f2a', eye: '#ffb000', pants: '#9c7a46', myth: 'griffin' },
  mb_kraken: { name: 'MYTHIC KRAKEN', hex: '#2e6b7a', helmet: '#2e6b7a', main: '#2e6b7a', alt: '#7fd6c6', trim: '#163a44', eye: '#ffe14d', pants: '#245663', myth: 'kraken' },
  mb_minotaur: { name: 'MYTHIC MINOTAUR', hex: '#6b3e22', helmet: '#6b3e22', main: '#6b3e22', alt: '#efe4c8', trim: '#3e2210', eye: '#ff3b3b', pants: '#55301a', myth: 'minotaur' },
  mb_yeti: { name: 'MYTHIC YETI', hex: '#eef3f7', helmet: '#eef3f7', main: '#eef3f7', alt: '#8fa6b8', trim: '#b8c8d6', eye: '#5fd0ff', pants: '#d6e0e8', myth: 'yeti' },
  santa: { name: 'SANTA', hex: '#c41e3a', helmet: '#c41e3a', main: '#c41e3a', alt: '#f5f5f5', trim: '#111111', eye: '#222222', pants: '#a3162e', exclusive: true },
};
// SUPER HEROES V1 left the shop on Dec 23 2026 (owners keep them); V2 is what the shop sells now.
// Must match _hero_v1_skins() / _hero_skins() in supabase/schema.sql.
export const HERO_V1_ORDER = ['hero_web', 'hero_iron', 'hero_claw', 'hero_thunder', 'hero_merc', 'hero_brute', 'hero_shield'];
export const HERO_SHOP = ['hero_mystic', 'hero_panther', 'hero_hex', 'hero_blaze', 'hero_justice', 'hero_surfer', 'hero_tree'];
export const HERO_ORDER = [...HERO_SHOP, ...HERO_V1_ORDER];   // every hero (inventory, admin)
export const HERO_PRICE = 50;
// FOREVER SKINS: a shop section that never rotates out. Sold by buy_item() as a hero skin (50 gold).
export const FOREVER_ORDER = ['hero_web'];
// Super heroes on sale? Must match _heroes_on_sale() in supabase/schema.sql.
export const HEROES_ON_SALE = true;
// Earth Buddies and Food Fight are out of the shop (owners keep theirs). Must match
// _earth_buddies_on_sale() and _food_on_sale() in supabase/schema.sql.
export const BUDDIES_ON_SALE = false, FOOD_ON_SALE = false;
export const SUNSET_ORDER = ['sn_boss', 'sn_queen'];
export const SUNSET_PRICE = 50;
// Airborne: original paratrooper skins (flight suit, chest harness, chute pack, flight helmet with goggles)
export const TROOPER_ORDER = ['at_soldier', 'at_gold'];
export const TROOPER_PRICE = 50, TROOPER_PACK_PRICE = 85;
export const RAIDER_ORDER = ['rr_raider', 'rr_checker', 'rr_gold'];
// DAILY SKINS: every midnight (game clock) the shop shows 3 skins from this pool, 50 gold each.
// Same rule as _daily_today() in schema.sql (pool = _daily_pool()): day k shows pool[(3k + i) % n].
// The pool: the 2 SCOUT SPECIALISTs (both are in the shop every day). The GRAVE TROOPERs left the shop (owners keep them).
export const GRAVE_ORDER = ['gt_trooper', 'gt_zombie', 'gt_pink'];
export const SCOUT_ORDER = ['sc_scout', 'sc_nohat'];
export const BONE_ORDER = ['bs_bone', 'bs_purple', 'bs_green', 'bs_invert', 'bs_gilded'];
export const RECON_ORDER = ['rc_runner'];
export const RANGER_ORDER = ['tr_ranger'];
export const FROST_ORDER = ['fs_sentry'];
export const DUST_ORDER = ['du_runner'];
export const OPS_ORDER = ['nt_ops'];
export const PATH_ORDER = ['pf_finder'];
export const RIDGE_ORDER = ['rg_runner'];
export const LOOK_ORDER = ['lk_lookout'];
export const HAY_ORDER = ['hm_haymaker'];
export const RIOT_ORDER = ['rd_riot'];
export const NOON_ORDER = ['hn_noon'];
export const CAMP_ORDER = ['cf_camp'];
export const COAT_ORDER = ['tc_coat'];
// At 4pm Dec 19 2026 (game clock) the SCOUT SPECIALISTs leave and the 5 BONE SOLDIERs take over (owners keep the scouts).
// At 4pm Dec 20 2026 the BONE SOLDIERs leave and RECON RUNNER is the skin of the day (owners keep the bones).
// At 4pm Dec 21 2026 RECON RUNNER leaves and TRAIL RANGER is the skin of the day.
// At 4pm Dec 22 2026 TRAIL RANGER leaves and FROST SENTRY is the skin of the day.
// At 4pm Dec 23 2026 FROST SENTRY leaves and DUST RUNNER is the skin of the day.
// Same switch times as _daily_pool() in schema.sql.
export const BONE_START = Date.parse('2026-12-19T22:00:00Z');   // 4:00pm Central (CST = UTC-6)
export const RECON_START = Date.parse('2026-12-20T22:00:00Z');  // 4:00pm Central
export const RANGER_START = Date.parse('2026-12-21T22:00:00Z'); // 4:00pm Central
export const FROST_START = Date.parse('2026-12-22T22:00:00Z');  // 4:00pm Central
export const DUST_START = Date.parse('2026-12-23T22:00:00Z');   // 4:00pm Central
// At 4pm Dec 24 2026 DUST RUNNER leaves and NIGHT OPS is the skin of the day.
export const OPS_START = Date.parse('2026-12-24T22:00:00Z');    // 4:00pm Central
// At 4pm Dec 25 2026 NIGHT OPS leaves and TRAILBLAZER is the skin of the day.
export const PATH_START = Date.parse('2026-12-25T22:00:00Z');   // 4:00pm Central
// At 4pm Dec 26 2026 TRAILBLAZER leaves and RIDGE RUNNER is the skin of the day.
export const RIDGE_START = Date.parse('2026-12-26T22:00:00Z');  // 4:00pm Central
// At 4pm Dec 27 2026 RIDGE RUNNER leaves and LOOKOUT is the skin of the day.
export const LOOK_START = Date.parse('2026-12-27T22:00:00Z');   // 4:00pm Central
// At 4pm Dec 28 2026 LOOKOUT leaves and HAYMAKER is the skin of the day.
export const HAY_START = Date.parse('2026-12-28T22:00:00Z');    // 4:00pm Central
// At 4pm Dec 29 2026 HAYMAKER leaves and ROAD RIOT is the skin of the day.
export const RIOT_START = Date.parse('2026-12-29T22:00:00Z');   // 4:00pm Central
// At 4pm Dec 30 2026 ROAD RIOT leaves and HIGH NOON is the skin of the day.
export const NOON_START = Date.parse('2026-12-30T22:00:00Z');   // 4:00pm Central
// At midnight Jan 1 2027 HIGH NOON leaves and CAMPFIRE COMMANDO is the skin of the day.
export const CAMP_START = Date.parse('2027-01-01T06:00:00Z');   // midnight Central
// At 4pm Jan 1 2027 CAMPFIRE COMMANDO leaves and THUNDERCOAT is the skin of the day.
export const COAT_START = Date.parse('2027-01-01T22:00:00Z');   // 4:00pm Central
export const dailyPool = (d = new Date()) => (d.getTime() >= COAT_START ? COAT_ORDER : d.getTime() >= CAMP_START ? CAMP_ORDER : d.getTime() >= NOON_START ? NOON_ORDER : d.getTime() >= RIOT_START ? RIOT_ORDER : d.getTime() >= HAY_START ? HAY_ORDER : d.getTime() >= LOOK_START ? LOOK_ORDER : d.getTime() >= RIDGE_START ? RIDGE_ORDER : d.getTime() >= PATH_START ? PATH_ORDER : d.getTime() >= OPS_START ? OPS_ORDER : d.getTime() >= DUST_START ? DUST_ORDER : d.getTime() >= FROST_START ? FROST_ORDER : d.getTime() >= RANGER_START ? RANGER_ORDER : d.getTime() >= RECON_START ? RECON_ORDER : d.getTime() >= BONE_START ? BONE_ORDER : SCOUT_ORDER);
export const DAILY_POOL = COAT_ORDER;
// Every skin that was ever a daily skin (the Airborne ones aren't sold anymore, but owners keep them)
export const DAILY_ALL = [...COAT_ORDER, ...CAMP_ORDER, ...NOON_ORDER, ...RIOT_ORDER, ...HAY_ORDER, ...LOOK_ORDER, ...RIDGE_ORDER, ...PATH_ORDER, ...OPS_ORDER, ...DUST_ORDER, ...FROST_ORDER, ...RANGER_ORDER, ...RECON_ORDER, ...BONE_ORDER, ...SCOUT_ORDER, 'ds_strike', ...GRAVE_ORDER, ...RAIDER_ORDER, ...TROOPER_ORDER];
export const DAILY_PRICE = 50, DAILY_COUNT = 5;
export function dailySkins(d = new Date()) {
  const c = gameClock(d);
  const k = Math.round((Date.UTC(c.y, c.m - 1, c.d) - Date.UTC(2026, 0, 1)) / 86400000);
  const pool = dailyPool(d), n = pool.length;
  return Array.from({ length: Math.min(DAILY_COUNT, n) }, (_, i) => pool[(((DAILY_COUNT * k + i) % n) + n) % n]);
}
// Milliseconds until the next midnight on the game's clock
export function msToGameMidnight(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return Math.max(1000, ((24 - Number(p.hour)) * 3600 - Number(p.minute) * 60 - Number(p.second)) * 1000);
}
// Earth Buddies are sold now; Water Buddies are out of the shop (owners keep theirs)
export const BUDDY_ORDER = ['eb_earth', 'eb_gold', 'eb_quack', 'eb_gummy', 'eb_galaxy', 'eb_cube', 'eb_gem'];
export const WATER_BUDDY_ORDER = ['bd_water', 'bd_gold', 'bd_quack', 'bd_gummy', 'bd_galaxy', 'bd_gem', 'bd_holo'];
export const BUDDY_PRICE = 50;
export const BUDDY_PACK_PRICE = 280; // all 7 Buddies (50 each if you're only missing a few)
export const isBuddy = (name) => !!(HERO[name] && HERO[name].buddy);
for (const k of Object.keys(HERO)) JERSEY_COLORS[k] = HERO[k].hex;
export const isHero = (name) => !!HERO[name];
const HERO_BY_HEX = Object.fromEntries(Object.keys(HERO).map((k) => [HERO[k].hex, { key: k, ...HERO[k] }]));
export const heroFor = (hex) => HERO_BY_HEX[hex] || null;
// Display name for any skin key
export const skinName = (k) => (HERO[k] ? HERO[k].name : skinLabel(k));

// ---- Super hero footballs (shop, 30 gold each; 70 in a pack with the hero's skin).
// Worn as profiles.ball_skin 'web' etc.; owned as 'ball_web' etc.
// Web and Iron leave a trail from the quarterback until the play ends.
export const HERO_BALLS = {
  web: { name: 'WEB BALL', hero: 'hero_web', trail: 'WEB LINE' },
  iron: { name: 'REPULSOR BALL', hero: 'hero_iron', trail: 'REPULSOR BEAM' },
  claw: { name: 'CLAW BALL', hero: 'hero_claw' },
  thunder: { name: 'THUNDER HAMMER', hero: 'hero_thunder' },
  merc: { name: 'TWIN KATANAS', hero: 'hero_merc' },
  brute: { name: 'BRUTE FIST', hero: 'hero_brute' },
  shield: { name: 'STAR SHIELD BALL', hero: 'hero_shield' },
  // SUPER HEROES V2
  mystic: { name: 'MYSTIC SIGIL BALL', hero: 'hero_mystic' },
  panther: { name: 'PANTHER CLAW BALL', hero: 'hero_panther' },
  hex: { name: 'HEX ORB', hero: 'hero_hex' },
  blaze: { name: 'HELLFIRE BALL', hero: 'hero_blaze' },
  justice: { name: 'JUSTICE CLUB', hero: 'hero_justice' },
  surfer: { name: 'COSMIC BOARD', hero: 'hero_surfer' },
  tree: { name: 'SAPLING BALL', hero: 'hero_tree' },
};
export const HERO_BALL_SHOP = ['mystic', 'panther', 'hex', 'blaze', 'justice', 'surfer', 'tree'];
export const HERO_BALL_ORDER = [...HERO_BALL_SHOP, 'web', 'iron', 'claw', 'thunder', 'merc', 'brute', 'shield'];
export const HERO_BALL_PRICE = 30;
export const HERO_PACK_PRICE = 70;
export const heroBallOf = (hero) => HERO_BALL_ORDER.find((k) => HERO_BALLS[k].hero === hero);

// ---- Christmas crates (shop, until the pass ends; open_crate() in schema.sql rolls them)
// Common 60% (3 items), rare 30% (2), legendary 10% (1). A duplicate gives back half the price.
export const XMAS_BALLS = {
  snow: { name: 'SNOWBALL' },
  ginger: { name: 'GINGERBREAD BALL' },
  present: { name: 'PRESENT BALL' },
  ornament: { name: 'ORNAMENT BALL' },
  star: { name: 'STAR BALL' },
  lights: { name: 'TWINKLE LIGHTS BALL', trail: true },
};
export const RARITY = { common: { name: 'COMMON', color: '#cfd8dc', odds: '60%' }, rare: { name: 'RARE', color: '#40c4ff', odds: '30%' }, legendary: { name: 'LEGENDARY', color: '#ffb300', odds: '10%' } };
const tiers = ['common', 'common', 'common', 'rare', 'rare', 'legendary'];
export const CRATES = {
  skin: { name: 'CHRISTMAS SKIN CRATE', price: 40, items: ['xs_candy', 'xs_ginger', 'xs_elf', 'xs_snowman', 'xs_reindeer', 'xs_nutcracker'].map((id, i) => ({ id, rarity: tiers[i] })) },
  ball: { name: 'CHRISTMAS BALL CRATE', price: 25, items: ['snow', 'ginger', 'present', 'ornament', 'star', 'lights'].map((k, i) => ({ id: 'ball_' + k, rarity: tiers[i] })) },
};
// NEW YEAR crates (from Dec 27 2026 until Feb 1 2027; open_crate() in schema.sql rolls 'ny_skin' / 'ny_ball' / 'ny_cape')
export const NY_BALLS = {
  firework: { name: 'FIREWORK BALL', trail: true },   // New Year pass tier 10
  confetti: { name: 'CONFETTI BALL' },
  streamer: { name: 'STREAMER BALL' },
  glitter: { name: 'GLITTER BALL' },
  disco: { name: 'DISCO BALL' },
  clockball: { name: 'CLOCK BALL' },
  yr27: { name: '2027 BALL', trail: true },
  sparkler: { name: 'SPARKLER BALL', trail: true },     // Fireworks Festival (free when you join)
  lantern: { name: 'LANTERN BALL' },                   // Fireworks Festival star shop
  comet: { name: 'COMET BALL', trail: true },          // Fireworks Festival star shop
};
export const NY_CRATES = {
  ny_skin: { name: 'NEW YEAR SKIN CRATE', price: 40, items: ['ny_confetti', 'ny_horn', 'ny_sparkler', 'ny_disco', 'ny_clock', 'ny_rocket'].map((id, i) => ({ id, rarity: tiers[i] })) },
  ny_ball: { name: 'NEW YEAR BALL CRATE', price: 25, items: ['confetti', 'streamer', 'glitter', 'disco', 'clockball', 'yr27'].map((k, i) => ({ id: 'ball_' + k, rarity: tiers[i] })) },
  ny_cape: { name: 'NEW YEAR CAPE CRATE', price: 30, items: ['streamer', 'sequin', 'balloon', 'mirror', 'nightsky', 'fireworks'].map((k, i) => ({ id: 'cape_' + k, rarity: tiers[i] })) },
};
export const ALL_CRATES = { ...CRATES, ...NY_CRATES };
export const crateItemName = (id) => {
  if (HERO[id]) return HERO[id].name;
  const b = id.replace(/^ball_/, ''), c = id.replace(/^cape_/, '');
  if (id.startsWith('ball_') && (XMAS_BALLS[b] || NY_BALLS[b])) return (XMAS_BALLS[b] || NY_BALLS[b]).name;
  if (id.startsWith('cape_') && CAPES[c]) return CAPES[c].name;
  return id;
};
export const NY_SKIN_ORDER = NY_CRATES.ny_skin.items.map((i) => i.id);
export const NY_CAPE_ORDER = NY_CRATES.ny_cape.items.map((i) => i.id.slice(5));
export const NY_BALL_ORDER = Object.keys(NY_BALLS);
// FIREWORKS FESTIVAL star shop (replaces Block Mine; ff_buy() in schema.sql has the same prices)
export const FW_SHOP = [
  { id: 'fw_maestro', price: 200 }, { id: 'fw_nova', price: 170 },
  { id: 'fw_pyro', price: 150 }, { id: 'fw_lantern', price: 120 }, { id: 'fw_comet', price: 90 }, { id: 'fw_spark', price: 60 },
  { id: 'cape_starfall', price: 80 }, { id: 'cape_rocket', price: 70 }, { id: 'cape_aurora', price: 45 },
  { id: 'ball_comet', price: 55 }, { id: 'ball_lantern', price: 40 }, { id: 'em_sparklers', price: 60 },
];
// FIREWORKS FESTIVAL upgrades (fw_upgrade() in schema.sql has the same prices): 3 levels each
export const FW_UPGRADES = {
  shoes: { name: 'ROCKET SHOES', note: 'RUN FASTER', cost: [20, 45, 80] },
  net: { name: 'WIDE TUBE', note: 'CATCH SPARKS FROM FARTHER AWAY', cost: [20, 45, 80] },
  fuse: { name: 'QUICK FUSE', note: 'ONE FEWER SPARK PER FIREWORK', cost: [30, 60, 100] },
  shield: { name: 'DUD SHIELD', note: 'BLOCKS ONE MORE DUD EVERY SHOW', cost: [25, 50, 90] },
};
export const XMAS_SKIN_ORDER = CRATES.skin.items.map((i) => i.id);
export const XMAS_BALL_ORDER = Object.keys(XMAS_BALLS);

// ---- Style collection (shop; replaces the neon skins, which are no longer sold)
// Skins 40, balls 20, capes 30, or a full set (skin + ball + cape) for 80. Same rules in buy_item().
export const STYLE_ORDER = ['lava', 'ice', 'galaxy', 'camo', 'chrome', 'zebra'];
export const STYLE_SKIN_PRICE = 40, STYLE_BALL_PRICE = 20, STYLE_CAPE_PRICE = 30, STYLE_SET_PRICE = 80;
export const STYLE_BALLS = {
  lava: { name: 'LAVA BALL' }, ice: { name: 'ICE BALL' }, galaxy: { name: 'GALAXY BALL' },
  camo: { name: 'CAMO BALL' }, chrome: { name: 'GOLD CHROME BALL' }, zebra: { name: 'ZEBRA BALL' },
};
// ---- Food Fight (shop; replaces the Style collection, which is no longer sold: owners keep theirs)
// Skins 40, balls 20, capes 30, or a full set (skin + ball + cape) for 80. Same rules in buy_item().
// Owned as 'ff_taco', 'ball_taco', 'cape_taco'; the set is 'pack_food_taco'.
export const FOOD_ORDER = ['taco', 'donut', 'pizza', 'burger', 'hotdog', 'icecream'];
export const FOOD_SKIN_PRICE = 40, FOOD_BALL_PRICE = 20, FOOD_CAPE_PRICE = 30, FOOD_SET_PRICE = 80;
export const FOOD_BALLS = {
  taco: { name: 'TACO BALL' }, donut: { name: 'DONUT BALL' }, pizza: { name: 'PIZZA BALL' },
  burger: { name: 'BURGER BALL' }, hotdog: { name: 'HOT DOG BALL' }, icecream: { name: 'ICE CREAM BALL' },
};
// ---- MYTHIC BEASTS (shop from Dec 23 2026; replaces ROBO BEASTS, which are no longer sold: owners keep theirs)
// Skins 40, balls 20, capes 30, or a full set (skin + ball + cape) for 80. Same rules in buy_item().
// Owned as 'mb_dragon', 'ball_dragon', 'cape_dragon'; the set is 'pack_myth_dragon'.
export const MYTH_ORDER = ['dragon', 'phoenix', 'griffin', 'kraken', 'minotaur', 'yeti'];
export const MYTH_SKIN_PRICE = 40, MYTH_BALL_PRICE = 20, MYTH_CAPE_PRICE = 30, MYTH_SET_PRICE = 80;
export const MYTH_BALLS = {
  dragon: { name: 'DRAGON EGG BALL' }, phoenix: { name: 'PHOENIX FLAME BALL' }, griffin: { name: 'GRIFFIN WING BALL' },
  kraken: { name: 'KRAKEN BALL' }, minotaur: { name: 'MINOTAUR HORN BALL' }, yeti: { name: 'YETI FUR BALL' },
};
// ROBO BEASTS on sale? Must match _robo_on_sale() in supabase/schema.sql.
export const ROBO_ON_SALE = false;
// ---- ROBO BEASTS (out of the shop since Dec 23 2026; owners keep theirs)
// Skins 40, balls 20, capes 30, or a full set (skin + ball + cape) for 80. Same rules in buy_item().
// Owned as 'rb_shark', 'ball_shark', 'cape_shark'; the set is 'pack_robo_shark'.
export const ROBO_ORDER = ['shark', 'rex', 'gorilla', 'eagle', 'bull', 'wolf'];
export const ROBO_SKIN_PRICE = 40, ROBO_BALL_PRICE = 20, ROBO_CAPE_PRICE = 30, ROBO_SET_PRICE = 80;
export const ROBO_BALLS = {
  shark: { name: 'ROBO SHARK BALL' }, rex: { name: 'ROBO REX BALL' }, gorilla: { name: 'ROBO GORILLA BALL' },
  eagle: { name: 'ROBO EAGLE BALL' }, bull: { name: 'ROBO BULL BALL' }, wolf: { name: 'ROBO WOLF BALL' },
};
// Capes: pick one in the inventory (profiles.cape_skin; null = the Christmas cape)
export const CAPES = {
  xmas: { name: 'CHRISTMAS CAPE' },
  lava: { name: 'LAVA CAPE', main: '#3a1f17', dark: '#22120c', trim: '#ff7a1a', spot: '#ffb300' },
  ice: { name: 'ICE CAPE', main: '#8fd3f4', dark: '#5fb3dd', trim: '#ffffff', spot: '#e8f8ff' },
  galaxy: { name: 'GALAXY CAPE', main: '#2b1660', dark: '#1a0c3d', trim: '#c77dff', spot: '#ffffff' },
  camo: { name: 'CAMO CAPE', main: '#5b6b3a', dark: '#3e4a26', trim: '#2c3320', spot: '#8a7a4a' },
  chrome: { name: 'GOLD CHROME CAPE', main: '#d4af37', dark: '#a8861f', trim: '#fff6c2', spot: '#fffbe0' },
  zebra: { name: 'ZEBRA CAPE', main: '#f4f4f4', dark: '#d0d0d0', trim: '#111111', spot: '#111111' },
  taco: { name: 'TACO CAPE', main: '#f2b632', dark: '#c98a1e', trim: '#4caf3a', spot: '#e53935', food: true },
  donut: { name: 'DONUT CAPE', main: '#ff7eb6', dark: '#d9a066', trim: '#d9a066', spot: '#5ad1ff', food: true },
  pizza: { name: 'PIZZA CAPE', main: '#ffd56a', dark: '#e8b84a', trim: '#c98a3c', spot: '#c0392b', food: true },
  burger: { name: 'BURGER CAPE', main: '#c98a3c', dark: '#5a3218', trim: '#4caf50', spot: '#fff1c2', food: true },
  hotdog: { name: 'HOT DOG CAPE', main: '#e0a25a', dark: '#c4472d', trim: '#ffd400', spot: '#ffd400', food: true },
  icecream: { name: 'ICE CREAM CAPE', main: '#f7c9d9', dark: '#d9a15a', trim: '#d9a15a', spot: '#e0203a', food: true },
  hof: { name: 'HALL OF FAME CAPE', main: '#1c160a', dark: '#0d0a04', trim: '#ffd23f', spot: '#ffd23f' }, // badge: 99-yard touchdown
  // quest-only capes
  allstar: { name: 'ALL-STAR CAPE', main: '#1e4fbf', dark: '#163a8f', trim: '#d32f2f', spot: '#ffffff' },
  mvp: { name: 'MVP CAPE', main: '#3a1d6e', dark: '#26124a', trim: '#ffc93c', spot: '#ffc93c' },
  champ: { name: 'CHAMPION CAPE', main: '#b71c1c', dark: '#7f1010', trim: '#ffd23f', spot: '#ffffff' },
  hawk: { name: 'BALLHAWK CAPE', main: '#5d4037', dark: '#3e2723', trim: '#f5f5f5', spot: '#ffb300' },
  // Block Mine event capes (gems)
  drake: { name: 'SHADOW DRAKE CAPE', main: '#2a1838', dark: '#170c20', trim: '#ff4fd8', spot: '#9b5cff' },
  ore: { name: 'ORE CAPE', main: '#5d5d66', dark: '#3c3c44', trim: '#2fd6c8', spot: '#ffd23f' },
  cave: { name: 'CAVE CAPE', main: '#6e5a44', dark: '#4a3b2b', trim: '#9a9a9a', spot: '#2a2a2a' },
  // ROBO BEASTS capes: metal panels with rivets and a glowing circuit line
  shark: { name: 'ROBO SHARK CAPE', main: '#5f7d99', dark: '#46607a', trim: '#4ff0ff', spot: '#dfe7ee', robo: true },
  rex: { name: 'ROBO REX CAPE', main: '#3e8a4c', dark: '#2f6b3a', trim: '#ff3b3b', spot: '#c9d2c2', robo: true },
  gorilla: { name: 'ROBO GORILLA CAPE', main: '#45474d', dark: '#35373c', trim: '#ff9a1f', spot: '#7a7d85', robo: true },
  eagle: { name: 'ROBO EAGLE CAPE', main: '#eef0f2', dark: '#c9cdd2', trim: '#ffe14d', spot: '#d9a628', robo: true },
  bull: { name: 'ROBO BULL CAPE', main: '#b3302a', dark: '#8e2520', trim: '#ffd23f', spot: '#d8dde2', robo: true },
  wolf: { name: 'ROBO WOLF CAPE', main: '#4b3f6e', dark: '#3a3157', trim: '#6fb8ff', spot: '#b8bfcc', robo: true },
  // MYTHIC BEASTS capes: scales / feathers / fur with a shimmer
  dragon: { name: 'DRAGON WING CAPE', main: '#b3261e', dark: '#7a1712', trim: '#e8b04a', spot: '#ffd23f', myth: 'scale' },
  phoenix: { name: 'PHOENIX FIRE CAPE', main: '#e8661a', dark: '#b8400c', trim: '#ffd23f', spot: '#fff3a0', myth: 'fire' },
  griffin: { name: 'GRIFFIN FEATHER CAPE', main: '#b8935a', dark: '#8a6a3a', trim: '#f2efe6', spot: '#6b4f2a', myth: 'feather' },
  kraken: { name: 'KRAKEN CAPE', main: '#2e6b7a', dark: '#1d4a55', trim: '#7fd6c6', spot: '#ffe14d', myth: 'scale' },
  minotaur: { name: 'MINOTAUR HIDE CAPE', main: '#6b3e22', dark: '#4a2814', trim: '#efe4c8', spot: '#3e2210', myth: 'fur' },
  yeti: { name: 'YETI FUR CAPE', main: '#eef3f7', dark: '#c9d6e0', trim: '#5fd0ff', spot: '#ffffff', myth: 'fur' },
  // NEW YEAR capes (newyear-art.js drawNyCape): pass tier 15, the New Year Cape Crate, Fireworks Festival
  confetti: { name: 'GOLDEN CONFETTI CAPE', main: '#17171f', dark: '#0c0c12', trim: '#ffd23f', spot: '#e8e8f0', ny: 'confetti' },
  streamer: { name: 'STREAMER CAPE', main: '#2a2350', dark: '#1a1535', trim: '#ff4f9a', spot: '#ffd23f', ny: 'streamer' },
  sequin: { name: 'SEQUIN CAPE', main: '#7a1f6e', dark: '#561550', trim: '#c2449f', spot: '#ffffff', ny: 'sequin' },
  balloon: { name: 'BALLOON CAPE', main: '#8fd0ff', dark: '#5fb0e8', trim: '#ffffff', spot: '#ff4f9a', ny: 'balloon' },
  mirror: { name: 'MIRROR BALL CAPE', main: '#c4ccd4', dark: '#9aa4ae', trim: '#ffffff', spot: '#ffffff', ny: 'mirror' },
  nightsky: { name: 'MIDNIGHT SKY CAPE', main: '#141a3c', dark: '#0b0f26', trim: '#fff3b0', spot: '#ffffff', ny: 'nightsky' },
  fireworks: { name: 'FIREWORKS CAPE', main: '#0d0d18', dark: '#06060c', trim: '#ffd23f', spot: '#ffffff', ny: 'fireworks' },
  rocket: { name: 'ROCKET TRAIL CAPE', main: '#2c2c36', dark: '#1c1c24', trim: '#ff6a1a', spot: '#ffd23f', ny: 'rocket' },
  aurora: { name: 'AURORA CAPE', main: '#0f1d2e', dark: '#08121e', trim: '#4fffa8', spot: '#b46bff', ny: 'aurora' },
  starfall: { name: 'STARFALL CAPE', main: '#10143a', dark: '#1c2258', trim: '#7fd6ff', spot: '#fff3a0', ny: 'starfall' },
};
export const NY_CAPES = ['confetti', 'streamer', 'sequin', 'balloon', 'mirror', 'nightsky', 'fireworks', 'rocket', 'aurora', 'starfall'];
export const BM_CAPES = ['drake', 'ore', 'cave'];
export const QUEST_CAPES = ['allstar', 'mvp', 'champ', 'hawk'];
export const QUEST_SKINS = ['qs_allstar', 'qs_mvp', 'qs_endzone', 'qs_marathon'];
export const CAPE_ORDER = ['xmas', ...STYLE_ORDER, ...FOOD_ORDER, ...ROBO_ORDER, ...MYTH_ORDER, 'hof', ...QUEST_CAPES, ...BM_CAPES, ...NY_CAPES];

// ---- Touchdown celebrations (emotes). Spike and Flex are free; 67 and the Griddy are in the shop;
// Robot and Backflip only come from badges. Equip up to 4 (profiles.emotes); owned as 'em_67' etc.
export const EMOTES = {
  spike: { name: 'SPIKE', free: true },
  flex: { name: 'FLEX', free: true },
  67: { name: '67', price: 30 },
  griddy: { name: 'THE GRIDDY', price: 40 },
  takel: { name: 'TAKE THE L', price: 30 },
  reindeer: { name: 'REINDEER RIDE', price: 50 },
  shuffle: { name: 'NEON SHUFFLE', price: 30 },
  worm: { name: 'THE WORM', price: 30 },
  robot: { name: 'ROBOT', badge: true },
  backflip: { name: 'BACKFLIP', badge: true },
  countdown: { name: 'COUNTDOWN', pass: true },   // New Year pass tier 5
  sparklers: { name: 'SPARKLER SPIN', event: true },   // Fireworks Festival star shop
};
export const EMOTE_ORDER = ['spike', 'flex', '67', 'griddy', 'takel', 'reindeer', 'shuffle', 'worm', 'robot', 'backflip', 'countdown', 'sparklers'];
export const EMOTE_SHOP = ['67', 'griddy', 'takel', 'reindeer', 'shuffle', 'worm'];
export const MAX_EMOTES = 4;
export const emotesOf = (p) => {
  const e = (p && Array.isArray(p.emotes) ? p.emotes : null) || ['spike', 'flex'];
  return e.filter((k) => EMOTES[k]).slice(0, MAX_EMOTES);
};

// ---- Badges: each gives gold, or (hard ones) an item you can only get there. Same list as _badge_list() in schema.sql.
export const BADGES = [
  { id: 'tutorial', name: 'ROOKIE', desc: 'FINISH THE TUTORIAL', tier: 'easy', gold: 25 },
  { id: 'first_td', name: 'FIRST TOUCHDOWN', desc: 'SCORE A TOUCHDOWN', tier: 'easy', gold: 15 },
  { id: 'celebrate', name: 'SHOWBOAT', desc: 'CELEBRATE A TOUCHDOWN WITH AN EMOTE', tier: 'easy', gold: 15 },
  { id: 'two_pt', name: 'GO FOR TWO', desc: 'MAKE A 2-POINT CONVERSION', tier: 'easy', gold: 20 },
  { id: 'hurdle', name: 'HURDLER', desc: 'HURDLE OVER A DEFENDER (I)', tier: 'easy', gold: 20 },
  { id: 'first_win', name: 'FIRST VICTORY', desc: 'WIN A RANKED GAME (ONLINE OR VS THE HARD COMPUTER)', tier: 'easy', gold: 30 },
  { id: 'pick6', name: 'PICK SIX', desc: 'RETURN AN INTERCEPTION FOR A TOUCHDOWN', tier: 'medium', gold: 40 },
  { id: 'chaos_win', name: 'STORM CHASER', desc: 'WIN A WEATHER CHAOS GAME', tier: 'medium', gold: 40 },
  { id: 'long_fg', name: 'BIG LEG', desc: 'MAKE A 50+ YARD FIELD GOAL', tier: 'medium', gold: 50 },
  { id: 'hat_trick', name: 'HAT TRICK', desc: 'SCORE 3 TOUCHDOWNS IN ONE GAME', tier: 'medium', item: 'em_robot' },
  { id: 'shutout', name: 'BRICK WALL', desc: "WIN WITHOUT LETTING THE OTHER TEAM SCORE", tier: 'medium', gold: 60 },
  { id: 'comeback', name: 'COMEBACK KID', desc: 'WIN AFTER BEING DOWN BY 14 OR MORE', tier: 'hard', item: 'em_backflip' },
  { id: 'td99', name: '99 YARDS', desc: 'SCORE A 99-YARD TOUCHDOWN', tier: 'hard', item: 'cape_hof' },
  { id: 'ten_wins', name: 'LEGEND', desc: 'WIN 10 RANKED GAMES', tier: 'hard', item: 'bg_legend' },
  { id: 'nail_biter', name: 'NAIL BITER', desc: 'WIN BY 3 POINTS OR LESS', tier: 'easy', gold: 30 },
  { id: 'spin_cycle', name: 'SPIN CYCLE', desc: 'DO 3 SPIN MOVES IN ONE GAME', tier: 'medium', gold: 30 },
  { id: 'leapfrog', name: 'LEAPFROG', desc: 'HURDLE 3 DEFENDERS IN ONE GAME', tier: 'medium', gold: 30 },
  { id: 'ballhawk', name: 'BALLHAWK', desc: 'INTERCEPT 2 PASSES IN ONE GAME', tier: 'medium', gold: 40 },
  { id: 'automatic', name: 'AUTOMATIC', desc: 'MAKE 3 FIELD GOALS IN ONE GAME', tier: 'medium', gold: 40 },
  { id: 'blowout', name: 'BLOWOUT', desc: 'WIN BY 28 OR MORE', tier: 'medium', gold: 40 },
  { id: 'fifty', name: 'FIFTY BURGER', desc: 'SCORE 50 OR MORE POINTS IN ONE GAME', tier: 'medium', gold: 50 },
  { id: 'five_tds', name: 'TOUCHDOWN MACHINE', desc: 'SCORE 5 TOUCHDOWNS IN ONE GAME', tier: 'hard', crates: 2 },
  { id: 'quest_first', name: 'ON A MISSION', desc: 'FINISH YOUR FIRST QUEST', tier: 'easy', gold: 20, quest: true },
  { id: 'daily_sweep', name: 'CLEAN SWEEP', desc: 'FINISH ALL 3 DAILY QUESTS IN ONE DAY', tier: 'medium', crates: 1, quest: true },
  { id: 'weekly_done', name: 'WEEK WARRIOR', desc: 'FINISH A WEEKLY QUEST', tier: 'medium', crates: 1, quest: true },
  { id: 'lucky', name: 'LUCKY', desc: 'GET A LEGENDARY FROM A QUEST CRATE', tier: 'hard', gold: 60, quest: true },
  { id: 'milestone_max', name: 'MAXED OUT', desc: 'FINISH EVERY TIER OF ONE MILESTONE', tier: 'hard', crates: 3, quest: true },
  // Training badges: given by submit_drill() in schema.sql (goals = DRILL_GOALS in src/game/drill.js)
  { id: 'pp_1', name: 'POCKET PRESENCE BRONZE', desc: 'SCORE 10 IN POCKET PRESENCE (TRAINING)', tier: 'easy', gold: 20, training: true },
  { id: 'pp_2', name: 'POCKET PRESENCE SILVER', desc: 'SCORE 20 IN POCKET PRESENCE (TRAINING)', tier: 'medium', gold: 40, training: true },
  { id: 'pp_3', name: 'POCKET PRESENCE GOLD', desc: 'SCORE 30 IN POCKET PRESENCE (TRAINING)', tier: 'hard', crates: 1, training: true },
  { id: 'blitz_1', name: 'ALL-OUT BLITZ BRONZE', desc: 'SCORE 8 IN POCKET PRESENCE - ALL-OUT BLITZ', tier: 'easy', gold: 20, training: true },
  { id: 'blitz_2', name: 'ALL-OUT BLITZ SILVER', desc: 'SCORE 16 IN POCKET PRESENCE - ALL-OUT BLITZ', tier: 'medium', gold: 40, training: true },
  { id: 'blitz_3', name: 'ALL-OUT BLITZ GOLD', desc: 'SCORE 25 IN POCKET PRESENCE - ALL-OUT BLITZ', tier: 'hard', crates: 1, training: true },
  { id: 'sd_1', name: 'SUDDEN DEATH BRONZE', desc: 'SCORE 6 IN POCKET PRESENCE - SUDDEN DEATH', tier: 'easy', gold: 20, training: true },
  { id: 'sd_2', name: 'SUDDEN DEATH SILVER', desc: 'SCORE 15 IN POCKET PRESENCE - SUDDEN DEATH', tier: 'medium', gold: 40, training: true },
  { id: 'sd_3', name: 'SUDDEN DEATH GOLD', desc: 'SCORE 30 IN POCKET PRESENCE - SUDDEN DEATH', tier: 'hard', crates: 1, training: true },
];
// ---- Quests: the same lists as _quest_pool() and _milestones() in schema.sql
export const QUESTS = {
  d_play3: 'PLAY 3 GAMES', d_win1: 'WIN A GAME', d_td3: 'SCORE 3 TOUCHDOWNS', d_pts30: 'SCORE 30 POINTS',
  d_hurdle2: 'HURDLE 2 DEFENDERS', d_spin2: 'DO 2 SPIN MOVES', d_dance3: 'CELEBRATE 3 TOUCHDOWNS',
  d_fg2: 'MAKE 2 FIELD GOALS', d_int1: 'INTERCEPT A PASS', d_two1: 'MAKE A 2-POINT CONVERSION',
  w_win10: 'WIN 10 GAMES', w_play20: 'PLAY 20 GAMES', w_td25: 'SCORE 25 TOUCHDOWNS', w_int5: 'INTERCEPT 5 PASSES',
  w_fg8: 'MAKE 8 FIELD GOALS', w_hurdle12: 'HURDLE 12 DEFENDERS', w_pts200: 'SCORE 200 POINTS',
  w_shut2: 'WIN 2 GAMES WITHOUT LETTING THE OTHER TEAM SCORE',
};
// Milestones: lifetime goals. Each tier pays gold, quest crates or a quest-only item.
export const MILESTONES = [
  { track: 'tds', name: 'TOUCHDOWNS', tiers: [{ goal: 10, gold: 50 }, { goal: 50, crates: 1 }, { goal: 150, gold: 150 }, { goal: 300, item: 'qs_endzone' }] },
  { track: 'wins', name: 'WINS', tiers: [{ goal: 5, gold: 50 }, { goal: 25, crates: 1 }, { goal: 50, gold: 150 }, { goal: 100, item: 'cape_champ' }] },
  { track: 'games', name: 'GAMES PLAYED', tiers: [{ goal: 10, gold: 40 }, { goal: 50, crates: 1 }, { goal: 100, gold: 120 }, { goal: 200, item: 'qs_marathon' }] },
  { track: 'ints', name: 'INTERCEPTIONS', tiers: [{ goal: 5, gold: 50 }, { goal: 20, crates: 1 }, { goal: 40, gold: 150 }, { goal: 75, item: 'cape_hawk' }] },
  { track: 'hurdled', name: 'HURDLES', tiers: [{ goal: 10, gold: 40 }, { goal: 40, crates: 1 }, { goal: 100, gold: 150 }, { goal: 200, crates: 2 }] },
];
// Quest crate: only earned. Common = 40-80 gold, rare = ALL-STAR skin or cape, legendary = MVP skin or cape.
export const QUEST_CRATE = { name: 'QUEST CRATE', items: [{ id: 'gold', rarity: 'common' }, { id: 'qs_allstar', rarity: 'rare' }, { id: 'cape_allstar', rarity: 'rare' }, { id: 'qs_mvp', rarity: 'legendary' }, { id: 'cape_mvp', rarity: 'legendary' }] };
export const QUEST_ODDS = { common: '55%', rare: '33%', legendary: '12%' };
export const BEGINNER_BADGES = ['first_td', 'celebrate', 'two_pt', 'hurdle'];
export const badgeItemName = (it) => (!it ? '' : it === 'gold' ? 'GOLD' : it.startsWith('em_') ? `${EMOTES[it.slice(3)].name} EMOTE` : it.startsWith('cape_') ? CAPES[it.slice(5)].name : `${HERO[it].name} SKIN`);
// A team's cape value: 0 = none, otherwise the cape key (old clients sent 1 = Christmas cape)
export const capeKind = (c) => (!c ? null : typeof c === 'string' && CAPES[c] ? c : 'xmas');
export const capeOf = (p) => (p && p.cape_on ? capeKind(p.cape_skin || 'xmas') : null);

// The game's clock: every day, weekend and season rule runs on this time zone (US Central),
// no matter where the player is. The game never shows the zone's name.
export const GAME_TZ = 'America/Chicago';
// Date parts on the game's clock: { y, m (1-12), d, h, wd ('Mon'...) }
export function gameClock(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: GAME_TZ, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', hourCycle: 'h23' })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), wd: p.weekday };
}
// Show a date / date + time on the game's clock
export const gameDateText = (t) => new Date(t).toLocaleDateString('en-US', { timeZone: GAME_TZ });
export const gameTimeText = (t) => new Date(t).toLocaleString('en-US', { timeZone: GAME_TZ });

// 2x rank weekends: Friday 4 PM to Sunday midnight on the game's clock (same rule as _boost() in schema.sql).
// Rank won, rank lost and gold are all doubled.
export function doubleWeekend(d = new Date()) {
  const c = gameClock(d);
  return c.wd === 'Sat' || c.wd === 'Sun' || (c.wd === 'Fri' && c.h >= 16);
}

// Sword ball (tier 15): every win after getting it unlocks the next upgrade in the inventory.
export const SWORD_LEVELS = [
  { name: 'WOODEN', blade: '#a8783e', light: '#c99a5c', dark: '#6b4a22' },
  { name: 'STONE', blade: '#8c8c8c', light: '#b0b0b0', dark: '#555' },
  { name: 'COPPER', blade: '#d6763f', light: '#f0a070', dark: '#8a4520' },
  { name: 'IRON', blade: '#d9d9d9', light: '#ffffff', dark: '#8f8f8f' },
  { name: 'GOLD', blade: '#f2cc2f', light: '#fff27a', dark: '#b08a10' },
  { name: 'DIAMOND', blade: '#3fe0d0', light: '#b8fff6', dark: '#1a9c90' },
  { name: 'NETHERITE', blade: '#4b4148', light: '#76666f', dark: '#271f24' },
];
// What ball a player shows when their team has the ball: null = the normal football
export function ballSkinOf(p) {
  if (!p) return null;
  if (p.ball_skin === 'neon' && NEON[p.neon_ball]) return { k: 'neon', c: p.neon_ball };
  if (p.ball_skin === 'sword') return { k: 'sword', l: Math.max(0, Math.min(6, p.sword_level | 0)) };
  if (p.ball_skin === 'pickaxe') return { k: 'pickaxe', l: Math.max(0, Math.min(5, p.pick_level | 0)) };
  if (BM_BALLS[p.ball_skin]) return { k: p.ball_skin };
  if (HERO_BALLS[p.ball_skin]) return { k: p.ball_skin };
  if (p.ball_skin === 'xmas') return { k: 'xmas' }; // candy-cane Christmas ball (from a present)
  if (XMAS_BALLS[p.ball_skin]) return { k: p.ball_skin }; // Christmas Ball Crate
  if (STYLE_BALLS[p.ball_skin]) return { k: p.ball_skin }; // style collection
  if (FOOD_BALLS[p.ball_skin]) return { k: p.ball_skin };  // Food Fight
  if (ROBO_BALLS[p.ball_skin]) return { k: p.ball_skin };  // ROBO BEASTS
  if (MYTH_BALLS[p.ball_skin]) return { k: p.ball_skin };  // MYTHIC BEASTS
  if (NY_BALLS[p.ball_skin]) return { k: p.ball_skin };    // NEW YEAR
  return null;
}
// NEW YEAR: everything limited (look, pass, crates, Fireworks Festival) runs until Feb 1 2027 (midnight game clock).
export const NY_START = new Date('2026-12-27T03:00:00Z');
export const NY_END = new Date('2027-02-01T06:00:00Z');
export const nyActive = (d = new Date()) => d >= NY_START && d < NY_END;
// The Christmas pass and crates ended when the New Year update came out; rewards you earned stay forever.
export const PASS_END = NY_START;
export const passActive = (d = new Date()) => d < PASS_END;
export const PASS_ITEMS = { 5: 'ball_neon', 10: 'cape_xmas', 15: 'ball_sword', 20: 'grinch' };
export const NY_PASS_ITEMS = { 5: 'em_countdown', 10: 'ball_firework', 15: 'cape_confetti', 20: 'ny_midnight' };
// whichever pass is running right now (null when none)
export const currentPass = (d = new Date()) => (passActive(d) ? 'xmas' : nyActive(d) ? 'ny' : null);
export const passGold = (tier) => (tier % 5 === 0 ? 0 : tier < 5 ? 10 : tier < 10 ? 15 : tier < 15 ? 20 : 25);

// Helmets can be any jersey color, plus gold and silver.
// profiles.helmet_color = null means the helmet matches the jersey.
export const HELMET_COLORS = { ...JERSEY_COLORS, gold: '#d4a017', silver: '#a9b4c2' }; // includes neon skins
export const HELMET_ORDER = [...COLOR_ORDER, 'gold', 'silver'];
export function helmetHex(team) {
  return HELMET_COLORS[team && team.helmet] || JERSEY_COLORS[team && team.color] || JERSEY_COLORS.blue;
}

export const HALF_SECONDS = 180; // each half: 3 minutes; the clock keeps running after in-bounds tackles
export const PLAY_CLOCK = 15;    // seconds to snap before delay of game
export const OT_SECONDS = 120;  // each overtime period: 2 minutes (playoff rules: keep playing until someone wins)
export const OT_TIMEOUTS = 2;    // per team, refreshed every two overtime periods
export const TIMEOUTS = 3;       // per team, per half

// Gold / silver / bronze for the top 3 ranks
export const MEDAL_COLORS = { 1: '#ffd700', 2: '#c9d1d9', 3: '#cd7f32' };

export const GAME_TITLE = 'SuperBowl Rivals';
export const ADMIN_USERNAME = 'acaciaboat_'; // compared case-insensitively

// The menu's big rank number changes style as you climb:
// white for 1-5, then solid colors, neon glows, gradients and animated styles.
export const RANK_TIERS = [
  { min: 1, name: 'ROOKIE', cls: 't-white' },
  { min: 6, name: 'GREEN', cls: 't-green' },
  { min: 10, name: 'SKY BLUE', cls: 't-sky' },
  { min: 15, name: 'ROYAL PURPLE', cls: 't-purple' },
  { min: 25, name: 'NEON LIME', cls: 't-neon-lime' },
  { min: 40, name: 'NEON PINK', cls: 't-neon-pink' },
  { min: 60, name: 'NEON CYAN', cls: 't-neon-cyan' },
  { min: 80, name: 'SUNSET', cls: 't-grad-sunset' },
  { min: 100, name: 'OCEAN', cls: 't-grad-ocean' },
  { min: 150, name: 'GOLD', cls: 't-grad-gold' },
  { min: 250, name: 'INFERNO', cls: 't-fire' },
  { min: 500, name: 'RAINBOW', cls: 't-rainbow' },
  // 500 to 5,000: metals + gems (moving shine), elements, holo/glitch, then LEGENDARY (3,000+: glowing aura + sparkles)
  { min: 600, name: 'PLATINUM', cls: 't-platinum g shine' },
  { min: 700, name: 'RUBY', cls: 't-ruby g shine' },
  { min: 800, name: 'EMERALD', cls: 't-emerald g shine' },
  { min: 900, name: 'SAPPHIRE', cls: 't-sapphire g shine' },
  { min: 1000, name: 'DIAMOND', cls: 't-diamond g shine' },
  { min: 1150, name: 'OBSIDIAN', cls: 't-obsidian g shine' },
  { min: 1300, name: 'FROSTBITE', cls: 't-ice g' },
  { min: 1500, name: 'LIGHTNING', cls: 't-lightning g' },
  { min: 1700, name: 'TOXIC', cls: 't-toxic g' },
  { min: 1900, name: 'LAVA', cls: 't-lava g' },
  { min: 2100, name: 'HOLOGRAM', cls: 't-holo g' },
  { min: 2300, name: 'GLITCH', cls: 't-glitch' },
  { min: 2500, name: 'GALAXY', cls: 't-galaxy g' },
  { min: 2750, name: 'AURORA', cls: 't-aurora g' },
  { min: 3000, name: 'LEGENDARY VOID', cls: 't-void g t-legend' },
  { min: 3300, name: 'LEGENDARY PHOENIX', cls: 't-phoenix g t-legend' },
  { min: 3600, name: 'LEGENDARY CELESTIAL', cls: 't-celestial g shine t-legend' },
  { min: 4000, name: 'LEGENDARY SUPERNOVA', cls: 't-supernova g t-legend' },
  { min: 4500, name: 'LEGENDARY PRISMATIC', cls: 't-prismatic g shine t-legend' },
  { min: 5000, name: 'ETERNAL', cls: 't-eternal g shine t-legend', crown: true },
];
export function rankTier(rank) {
  const r = Math.round(Number(rank) || 1);
  let i = 0;
  while (i + 1 < RANK_TIERS.length && r >= RANK_TIERS[i + 1].min) i++;
  return { ...RANK_TIERS[i], next: RANK_TIERS[i + 1] || null };
}

// Ranks are whole numbers
export function formatRank(r) {
  return String(Math.round(Number(r) || 0));
}

// If both teams picked the same color, the away team (B) wears an alternate.
// Bot opponents get a random look every game: any skin in the game (never the same as yours),
// a random cape about 1 game in 3, and a random ball (or the plain one).
export function randomBotLook(mine) {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const skins = Object.keys(JERSEY_COLORS).filter((k) => k !== mine);
  const balls = [null, { k: 'xmas' }, ...Object.keys(NEON).map((c) => ({ k: 'neon', c })),
    { k: 'sword', l: Math.floor(Math.random() * 7) }, { k: 'pickaxe', l: Math.floor(Math.random() * 6) },
    ...[HERO_BALLS, XMAS_BALLS, STYLE_BALLS, FOOD_BALLS, ROBO_BALLS, MYTH_BALLS, NY_BALLS].flatMap((o) => Object.keys(o)),
    ...Object.keys(BM_BALLS).filter((k) => k !== 'pickaxe')].map((b) => (typeof b === 'string' ? { k: b } : b));
  return { color: pick(skins), cape: Math.random() < 1 / 3 ? pick(CAPE_ORDER) : 0, ball: pick(balls) };
}
export function resolveColors(a, b) {
  if (a !== b) return [a, b];
  const alt = a === 'white' || a === 'neon_white' ? 'black' : 'white';
  return [a, alt];
}

// ------------------------------------------------------------------ BLOCK MINE EVENT
// Until Jan 31 at midnight (game clock). Items stay forever. Same numbers as schema.sql.
export const BM_END = NY_START;   // Block Mine closed for the Fireworks Festival (gems turned into gold, 2 gems = 1 gold)
export const bmActive = (d = new Date()) => d < BM_END;
export const BM_STARTERS = ['bm_pip', 'bm_dot'];
export const BM_SKINS = ['bm_pip', 'bm_dot', 'bm_drake', 'bm_lurker', 'bm_boneking', 'bm_golem', 'bm_shroom', 'bm_shambler', 'bm_cow', 'bm_sheep'];
export const BM_BALLS = { pickaxe: { name: 'PICKAXE' }, gem: { name: 'GEM BALL' }, dyn: { name: 'DYNAMITE BALL' }, magma: { name: 'MAGMA BALL' }, boat: { name: 'ACACIA BOAT BALL' } };
// ACACIA BOAT race at the village dock (same numbers as bm_race_finish() in schema.sql)
export const RACE_UNLOCK_SECS = 60, RACE_DAILY = 10, RACE_WIN_BONUS = 5;
export const raceGems = (secs) => Math.max(3, Math.min(10, Math.round(10 - (secs - 40) * 7 / 50)));
// SKIN TRADER: [item, gems], most expensive first
export const BM_TRADES = [
  ['bm_drake', 100, 'LEGENDARY'], ['bm_lurker', 90, 'EPIC'], ['bm_boneking', 80, 'EPIC'], ['bm_golem', 70, 'RARE'],
  ['cape_drake', 60, 'RARE'], ['bm_shroom', 50, 'RARE'], ['ball_gem', 45, 'RARE'], ['cape_ore', 40, 'UNCOMMON'],
  ['bm_shambler', 35, 'UNCOMMON'], ['ball_dyn', 30, 'UNCOMMON'], ['cape_cave', 30, 'UNCOMMON'], ['bm_cow', 25, 'COMMON'],
  ['ball_magma', 20, 'COMMON'], ['bm_sheep', 15, 'COMMON'],
];
export const ARMOR_PRICE = 25;
// Pickaxe tiers: upgrade with gems in the event; better = faster mining
export const PICK_LEVELS = SWORD_LEVELS.slice(0, 6).map((L) => ({ ...L }));
export const PICK_COSTS = [10, 20, 35, 55, 80];   // to reach stone, copper, iron, gold, diamond
export const PICK_SPEED = [1, 1.4, 1.8, 2.3, 2.9, 3.6];
// Armor tiers: every online win after buying it unlocks the next one (like the sword)
export const ARMOR_LEVELS = SWORD_LEVELS.map((L, i) => ({ ...L, name: i === 6 ? 'DARK STEEL' : L.name }));
// 0 = no armor, otherwise the armor tier + 1
export const armorOf = (p) => (p && p.armor_on ? 1 + Math.max(0, Math.min(6, p.armor_level | 0)) : 0);
// Ores: gems each and seconds a wooden pickaxe takes to break them
export const ORES = {
  coal: { name: 'COAL', gems: 1, secs: 1.6, fleck: '#1b1b1b' },
  copper: { name: 'COPPER', gems: 2, secs: 2.4, fleck: '#e07a3f' },
  iron: { name: 'IRON', gems: 3, secs: 3.2, fleck: '#e3c9a8' },
  gold: { name: 'GOLD', gems: 4, secs: 4.2, fleck: '#ffd23f' },
  diamond: { name: 'DIAMOND', gems: 5, secs: 5.5, fleck: '#5ff2e8' },
};
export const BM_DAILY_CAP = 300;
export const bmItemName = (it) => (it.startsWith('ball_') ? BM_BALLS[it.slice(5)].name : it.startsWith('cape_') ? CAPES[it.slice(5)].name : it === 'armor_wood' ? 'WOODEN ARMOR' : HERO[it].name);
