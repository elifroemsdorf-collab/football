// The field lobby: your party standing on the field (big pixel players over the stadium).
// Slot 0 = left, 1 = middle (you), 2 = right. Each slot is null (empty: a + spot) or
// { color, helmet, cape, crown, armor, leader, ready } (color / helmet are hex colors).
import { Renderer } from './game/render.js';
import { drawCrown } from './crown.js';

export function mountLobbyChars(host, getSlots, onLayout, floorY = null) {
  const cv = document.createElement('canvas');
  cv.className = 'lobby-chars';
  cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  const ctx = cv.getContext('2d');
  const p = Object.assign(Object.create(Renderer.prototype), { x: ctx, time: 0, capeWind: true, toScreen: (x, y) => ({ sx: x, sy: y }) });
  let W = 0, H = 0, dpr = 1, spots = [], raf = 0, alive = true, last = '';

  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    // size: about a quarter of the screen tall (the sprite is ~32 pixels from feet to helmet)
    // stand above the PLAY button, with room over the heads for the name tags (under the top bar)
    // The camera man stands on the field, just a little taller than the players: the whole stadium is in view
    // and the bottom of the stands (the horizon, 98/180 of the stadium picture) is just over their heads.
    // (in the lobby the stadium picture is drawn 106% tall starting 6% above the screen, see .menu.lobby .stadium-bg)
    const horizon = H * (-0.06 + 1.06 * (98 / 180));
    const headY = horizon + H * 0.025;                              // tops of the helmets, a bit under the horizon
    let S = Math.max(2, Math.min(10, (H * 0.2) / 32, (W * 0.2) / 18));
    let feet = headY + 31 * S;
    const floor = Math.min(H * 0.8, floorY ? floorY() - 6 : H);    // never under the PLAY button
    if (feet > floor) { feet = floor; S = Math.max(2, (feet - headY) / 31); }
    const back = feet - H * 0.03;
    const S2 = S * 0.86;
    const gap = Math.max(W * 0.17, 26 * S);
    spots = [
      { x: W / 2 - gap, y: back, s: S2, facing: 1 },
      { x: W / 2, y: feet, s: S, facing: 1 },
      { x: W / 2 + gap, y: back, s: S2, facing: -1 },
    ];
    const key = spots.map((q) => `${q.x | 0},${q.y | 0},${q.s.toFixed(2)}`).join('|');
    if (key !== last) { last = key; onLayout && onLayout(spots.map((q) => ({ x: q.x, feet: q.y, head: q.y - 31 * q.s, s: q.s }))); }
  }

  function ellipse(x, y, rx, ry, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }

  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const t = performance.now() / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingEnabled = false;
    const slots = getSlots() || [];
    spots.forEach((q, i) => {
      const who = slots[i];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!who) {
        // empty spot: a dashed ring on the grass
        ctx.save();
        ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.15 * Math.sin(t * 2 + i)})`;
        ctx.lineWidth = Math.max(2, q.s * 0.5);
        ctx.setLineDash([q.s * 2, q.s * 1.5]);
        ctx.beginPath(); ctx.ellipse(q.x, q.y, 10 * q.s, 1.8 * q.s, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        return;
      }
      ellipse(q.x, q.y + q.s * 0.3, 8 * q.s, 1.3 * q.s, 'rgba(0,0,0,0.45)');
      // READY: a green glow under the feet (and a bright ring)
      if (who.ready) {
        const pulse = 0.75 + 0.25 * Math.sin(t * 4);
        const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 16 * q.s);
        g.addColorStop(0, `rgba(120,255,150,${0.85 * pulse})`);
        g.addColorStop(0.55, `rgba(40,230,90,${0.55 * pulse})`);
        g.addColorStop(1, 'rgba(40,220,90,0)');
        ctx.save(); ctx.translate(q.x, q.y); ctx.scale(1, 0.32); ctx.translate(-q.x, -q.y);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, 16 * q.s, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = `rgba(110,255,140,${0.9 * pulse})`; ctx.lineWidth = Math.max(2, q.s * 0.6);
        ctx.beginPath(); ctx.ellipse(q.x, q.y, 10 * q.s, 1.8 * q.s, 0, 0, Math.PI * 2); ctx.stroke();
      }
      // the player, drawn at 1x then scaled up (pixel art stays sharp)
      ctx.setTransform(dpr * q.s, 0, 0, dpr * q.s, dpr * q.x, dpr * q.y);
      p.time = t + i * 0.7;
      p.cape = who.cape || false; p.crown = !!who.crown; p.armor = who.armor || 0;
      p.drawPlayer(0, 0, who.color, q.facing, false, t + i * 0.7, 0, 0, 0, 0, 1, who.helmet || null);
      p.cape = false; p.crown = false; p.armor = 0;
      // party leader: a big gold crown floating over his head (lobby only)
      if (who.leader) drawCrown(ctx, 0, -34 + Math.sin(t * 2.2) * 1.2, 1.5);
    });
  }

  layout();
  window.addEventListener('resize', layout);
  raf = requestAnimationFrame(frame);
  return {
    relayout: () => { last = ''; layout(); },
    stop() { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', layout); cv.remove(); },
  };
}
