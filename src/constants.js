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

// Helmets can be any jersey color, plus gold and silver.
// profiles.helmet_color = null means the helmet matches the jersey.
export const HELMET_COLORS = { ...JERSEY_COLORS, gold: '#d4a017', silver: '#a9b4c2' }; // includes neon skins
export const HELMET_ORDER = [...COLOR_ORDER, 'gold', 'silver'];
export function helmetHex(team) {
  return HELMET_COLORS[team && team.helmet] || JERSEY_COLORS[team && team.color] || JERSEY_COLORS.blue;
}

export const HALF_SECONDS = 180; // each half: 3 minutes; the clock keeps running after in-bounds tackles
export const PLAY_CLOCK = 15;    // seconds to snap before delay of game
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
export function resolveColors(a, b) {
  if (a !== b) return [a, b];
  const alt = a === 'white' || a === 'neon_white' ? 'black' : 'white';
  return [a, alt];
}
