// The coin toss coin: a pixel-art US quarter (silver, ridged edge, raised designs).
// Heads = a president's profile facing left (hair tied back with a bow), tails = an eagle with spread wings.
const N = 48;            // pixels across the coin
const K = N / 32;        // the designs below are laid out on a 32-pixel grid

// Draw a shape with normal canvas paths at 32x32, then turn it into a pixel mask
function mask(draw) {
  const c = document.createElement('canvas');
  c.width = N; c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.scale(K, K);
  draw(g);
  const d = g.getImageData(0, 0, N, N).data;
  const m = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) m[i] = d[i * 4 + 3] > 110 ? 1 : 0;
  return m;
}

const headMask = () => mask((g) => {
  g.beginPath();
  g.moveTo(21.5, 26);                      // back of the neck (bottom)
  g.lineTo(20.5, 21.5);
  g.bezierCurveTo(24.5, 20, 25, 15, 23.5, 11.5);   // back of the head, hair tied back
  g.bezierCurveTo(22, 7, 17.5, 5.5, 14, 6.5);       // top of the head
  g.bezierCurveTo(11, 7.3, 9.8, 9.5, 10, 11.5);     // forehead
  g.lineTo(9.6, 12.6);                     // brow
  g.lineTo(7.6, 16.2);                     // nose tip
  g.lineTo(9.4, 16.8);                     // under the nose
  g.lineTo(9.0, 18.0);                     // lips
  g.lineTo(9.6, 19.0);
  g.bezierCurveTo(9.2, 20.4, 10.2, 21.4, 12, 21.6); // chin and jaw
  g.lineTo(12.5, 26);                      // front of the neck
  g.closePath();
  g.fill();
});
const eagleMask = () => mask((g) => {
  // body
  g.beginPath(); g.ellipse(16, 17.5, 3.2, 6, 0, 0, Math.PI * 2); g.fill();
  // head + beak (looking left)
  g.beginPath(); g.arc(15.5, 10.5, 2.4, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(13.6, 9.8); g.lineTo(11.4, 11.2); g.lineTo(13.8, 11.8); g.fill();
  // wings spread up and out
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(16 + s * 2, 14);
    g.lineTo(16 + s * 9, 6.5);
    g.lineTo(16 + s * 11.5, 9);
    g.lineTo(16 + s * 10, 13);
    g.lineTo(16 + s * 11, 15.5);
    g.lineTo(16 + s * 8, 18.5);
    g.lineTo(16 + s * 2.5, 19);
    g.closePath(); g.fill();
  }
  // tail fan + feet
  g.beginPath(); g.moveTo(14.6, 22); g.lineTo(12.5, 26.5); g.lineTo(19.5, 26.5); g.lineTo(17.4, 22); g.fill();
  g.fillRect(13, 22, 1.4, 2.4); g.fillRect(17.6, 22, 1.4, 2.4);
});

export function drawQuarter(c, face = 'heads') {
  const g = c.getContext('2d');
  const s = c.width / N;
  g.imageSmoothingEnabled = false;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, c.width, c.height);
  g.setTransform(s, 0, 0, s, 0, 0);
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const dp = (x, y, col) => px(Math.round(x * K), Math.round(y * K), col); // a detail placed on the 32-pixel grid
  const cx = N / 2 - 0.5, cy = N / 2 - 0.5, R = N / 2 - 0.6;
  const inCoin = (x, y) => Math.hypot(x - cx, y - cy) <= R;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!inCoin(x, y)) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (!inCoin(x + 1, y) || !inCoin(x - 1, y) || !inCoin(x, y + 1) || !inCoin(x, y - 1)) {
        // the ridged edge: thin alternating grooves all the way around
        const a = Math.atan2(y - cy, x - cx);
        px(x, y, Math.floor((a + Math.PI) * 10) % 2 ? '#6b737a' : '#9aa2a9');
        continue;
      }
      if (d > R - 2.4 * K) { px(x, y, d > R - 1.2 * K ? '#b7bfc6' : '#7d858c'); continue; }   // raised rim and its inner shadow
      // brushed silver, lighter toward the top-left
      const lit = Math.max(0, Math.min(1, 0.5 - ((x - cx) + (y - cy)) / (36 * K)));
      const v = Math.round(138 + lit * 50);
      px(x, y, `rgb(${v},${v + 4},${v + 9})`);
    }
  }
  // worn lettering around the rim (LIBERTY / UNITED STATES OF AMERICA): dots and dashes
  const ring = (from, to, n, skip) => {
    for (let i = 0; i < n; i++) {
      if (i % skip === skip - 1) continue;
      const a = from + (i / (n - 1)) * (to - from);
      px(Math.round(cx + Math.cos(a) * (R - 3.4 * K)), Math.round(cy + Math.sin(a) * (R - 3.4 * K)), '#7b838a');
    }
  };
  ring(Math.PI * 1.08, Math.PI * 1.92, 34, 5);
  ring(Math.PI * 0.18, Math.PI * 0.82, 26, 6);
  // the raised design: light on top/left edges, shadow on bottom/right, drop shadow on the coin
  const m = face === 'tails' ? eagleMask() : headMask();
  const at = (x, y) => x >= 0 && y >= 0 && x < N && y < N && m[y * N + x];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!at(x, y) && at(x - 1, y - 1)) px(x, y, '#5f676e');                      // drop shadow
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!at(x, y)) continue;
    const top = !at(x, y - 1) || !at(x - 1, y), bot = !at(x, y + 1) || !at(x + 1, y);
    const hair = face !== 'tails' && x / K > 15.5 && y / K < 21 && (x / K - 15.5) + (21 - y / K) > 3;
    const fill = hair ? ((x + y * 2) % 5 === 0 ? '#aeb6bd' : '#cbd1d6') : '#dfe4e8';      // hair has wavy lines
    px(x, y, top && !bot ? '#ffffff' : bot && !top ? '#a4acb3' : fill);
  }
  // details
  if (face === 'tails') {
    [[9, 9], [10, 11], [8, 13], [22, 9], [21, 11], [23, 13]].forEach(([x, y]) => dp(x, y, '#9aa2a9')); // feathers
    dp(15, 10, '#4a5258');                                                                               // eye
    [[15, 16], [16, 18], [15, 20]].forEach(([x, y]) => dp(x, y, '#aab2b9'));                             // chest
  } else {
    dp(12, 13, '#4a5258');                                                     // eye
    [[17, 9], [19, 10], [18, 12], [20, 13], [19, 15], [21, 16]].forEach(([x, y]) => dp(x, y, '#a3abb2')); // hair waves
    dp(22, 19, '#6b737a'); dp(23, 18, '#6b737a'); dp(23, 20, '#6b737a');      // ribbon bow
  }
  g.globalAlpha = 0.55; dp(7, 7, '#ffffff'); dp(8, 6, '#ffffff'); dp(6, 8, '#ffffff'); g.globalAlpha = 1; // shine
}
