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

export const HALF_SECONDS = 180; // each half: 3 minutes; the clock keeps running after in-bounds tackles
export const PLAY_CLOCK = 15;    // seconds to snap before delay of game
export const TIMEOUTS = 3;       // per team, per half

// Gold / silver / bronze for the top 3 ranks
export const MEDAL_COLORS = { 1: '#ffd700', 2: '#c9d1d9', 3: '#cd7f32' };

export function formatRank(r) {
  const n = Number(r) || 0;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/\.?0+$/, '');
}

// If both teams picked the same color, the away team (B) wears an alternate.
export function resolveColors(a, b) {
  if (a !== b) return [a, b];
  const alt = a === 'white' ? 'black' : 'white';
  return [a, alt];
}
