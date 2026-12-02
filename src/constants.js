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

export const HALF_SECONDS = 120; // each half: 2 minutes, clock runs only during plays
export const PLAY_CLOCK = 15;    // seconds to snap before delay of game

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
