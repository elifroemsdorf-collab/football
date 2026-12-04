// The #1 leaderboard crown: a little pixel-art gold crown that sits on top of the helmet.
// (cx, top) = middle of the top edge of the helmet. s = pixel size.
export function drawCrown(ctx, cx, top, s = 1) {
  const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(cx + x * s), Math.round(top + y * s), w * s, h * s); };
  const OUT = '#6b4e00', GOLD = '#ffd700', LIGHT = '#fff3a0', DARK = '#c99a00';
  // outline
  px(-6, -3, 12, 4, OUT);
  px(-6, -7, 2, 4, OUT); px(-1, -8, 2, 5, OUT); px(4, -7, 2, 4, OUT);
  // band and three points
  px(-5, -3, 10, 2, GOLD);
  px(-5, -1, 10, 1, DARK);
  px(-5, -6, 1, 3, GOLD); px(0, -7, 1, 4, GOLD); px(4, -6, 1, 3, GOLD);
  px(-4, -4, 8, 1, GOLD);
  px(-5, -3, 3, 1, LIGHT); // shine
  // jewels
  px(-3, -2, 1, 1, '#e53935'); px(0, -2, 1, 1, '#1e88e5'); px(2, -2, 1, 1, '#e53935');
  // a twinkle on the tallest point
  const tw = (performance.now() / 1000) % 3;
  if (tw < 0.25) px(0, -9, 1, 1, '#fff');
}
