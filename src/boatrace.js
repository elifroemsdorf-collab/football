// ACACIA BOAT race (Block Mine event): an ocean course with buoy gates, raced from the village dock.
// Tap-to-row: alternate the LEFT and RIGHT paddle in a steady rhythm to go fast; paddle one side twice
// to turn that way. Solo time trials (other racers show as see-through ghost boats) or live races
// for 2-4 players (lobby at the dock). The time goes to bm_race_finish() in schema.sql.
import { JERSEY_COLORS, RACE_UNLOCK_SECS, raceGems, RACE_WIN_BONUS } from './constants.js';
import { Renderer } from './game/render.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- the course (same for everyone)
export const COURSE = {
  w: 2800, h: 2000,
  start: { x: 300, y: 1000, a: 0 },
  // gate centers, raced in order; the last one is the finish
  gates: [[700, 1000], [1150, 800], [1600, 600], [2100, 700], [2500, 1000], [2300, 1450], [1800, 1600], [1300, 1500], [900, 1350], [500, 1500], [260, 1240]],
  rocks: [[930, 930, 26], [1390, 740, 30], [1860, 610, 24], [2330, 800, 28], [2450, 1260, 30], [2060, 1560, 26], [1550, 1590, 24], [1090, 1400, 28], [700, 1450, 22]],
  gateR: 70,
};
const SHORE = 260;                    // sand outside the water
const PERFECT = [0.3, 0.62];          // seconds between alternating strokes for a full-power stroke

const fmt = (s) => (s == null ? '--' : `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`);

// ---------------------------------------------------------------- live lobby (2-4 players, 20 s countdown)
// Everyone in the lobby says "lobby" every second. The player who joined first is the host: when 2+ are
// in, the host counts down 20 s (3 s once 4 are in) and sends "start" with who's racing.
export function createLobby(net, me, { onUpdate, onStart }) {
  const members = new Map();             // id -> { n, s, at, seen }
  const joinedAt = Date.now();
  let cd = null, cdEnd = 0, alive = true, hostCd = null;
  members.set(me.id, { n: me.n, s: me.s, at: joinedAt, seen: Date.now() });
  const list = () => [...members.entries()].map(([id, m]) => ({ id, ...m })).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const host = () => list()[0];
  const beat = () => {
    if (!alive) return;
    const now = Date.now();
    members.get(me.id).seen = now;
    for (const [id, m] of members) if (id !== me.id && now - m.seen > 3500) members.delete(id);
    const L = list();
    const iHost = L[0].id === me.id;
    if (iHost) {
      if (L.length < 2) cd = null;
      else {
        if (cd == null) cdEnd = now + 20000;
        if (L.length >= 4) cdEnd = Math.min(cdEnd, now + 3000);
        cd = Math.max(0, Math.ceil((cdEnd - now) / 1000));
        if (cd <= 0) {
          const ids = L.slice(0, 4);
          net.send({ t: 'start', race: `${me.id}-${now}`, ids: ids.map((x) => x.id), names: ids.map((x) => x.n), skins: ids.map((x) => x.s) });
          alive = false;
          onStart({ race: `${me.id}-${now}`, ids: ids.map((x) => x.id), names: ids.map((x) => x.n), skins: ids.map((x) => x.s) });
          return;
        }
      }
    }
    net.send({ t: 'lobby', id: me.id, n: me.n, s: me.s, at: joinedAt, cd: iHost ? cd : null });
    onUpdate({ list: L, cd: iHost ? cd : hostCd, iHost });
  };
  const onMsg = (p) => {
    if (!alive || !p) return;
    if (p.t === 'lobby' && p.id !== me.id) {
      members.set(p.id, { n: String(p.n || 'PLAYER').slice(0, 16), s: p.s, at: +p.at || Date.now(), seen: Date.now() });
      const h = host();
      if (h && h.id === p.id) hostCd = p.cd;
    } else if (p.t === 'leave') members.delete(p.id);
    else if (p.t === 'start' && Array.isArray(p.ids) && p.ids.includes(me.id)) {
      alive = false;
      onStart({ race: p.race, ids: p.ids.slice(0, 4), names: (p.names || []).slice(0, 4), skins: (p.skins || []).slice(0, 4) });
    }
  };
  beat();
  const timer = setInterval(beat, 1000);
  return {
    onMsg,
    leave() { if (alive) net.send({ t: 'leave', id: me.id }); alive = false; clearInterval(timer); },
    stop() { alive = false; clearInterval(timer); },
  };
}

// ---------------------------------------------------------------- the race
// opts: { profile, skin, net (or null), live ({ race, ids, names } or null), finish(secs, place, racers) -> Promise, onExit, onAgain }
export function mountBoatRace(host, opts) {
  const { profile, skin, net, live } = opts;
  const meId = profile.id || 'me';
  const el = document.createElement('div');
  el.className = 'br-wrap';
  el.innerHTML = `
    <canvas class="br-cv"></canvas>
    <div class="br-hud">
      <div class="br-box"><span class="dim">TIME</span><b class="br-time">0:00.00</b></div>
      <div class="br-box"><span class="dim">GATE</span><b class="br-gate">0/${COURSE.gates.length}</b></div>
      <div class="br-box"><span class="dim">${live ? 'LIVE RACE' : 'TIME TRIAL'}</span><b class="br-target">UNDER ${RACE_UNLOCK_SECS}s = BOAT BALL</b></div>
      <button class="btn small br-quit">QUIT</button>
    </div>
    <div class="br-rhythm"></div>
    <div class="br-big"></div>
    <div class="br-pads">
      <button class="br-pad" data-side="L" aria-label="Left paddle">◀ LEFT<span>PADDLE</span></button>
      <button class="br-pad" data-side="R" aria-label="Right paddle">RIGHT ▶<span>PADDLE</span></button>
    </div>
    <div class="br-help dim tiny">ALTERNATE LEFT + RIGHT IN A STEADY RHYTHM TO GO FAST · PADDLE ONE SIDE TWICE TO TURN · KEYS: A / ◀ AND D / ▶</div>
    <div class="br-result hidden"></div>`;
  host.appendChild(el);
  const cv = el.querySelector('.br-cv'), ctx = cv.getContext('2d');
  const painter = Object.assign(Object.create(Renderer.prototype), { x: ctx });
  const bigEl = el.querySelector('.br-big'), rhyEl = el.querySelector('.br-rhythm'), resEl = el.querySelector('.br-result');
  const timeEl = el.querySelector('.br-time'), gateEl = el.querySelector('.br-gate');
  const jersey = JERSEY_COLORS[skin] || '#c0392b';

  const boat = { x: COURSE.start.x, y: COURSE.start.y, a: COURSE.start.a, v: 0, w: 0, lastSide: null, lastAt: 0, combo: 0, strokeT: { L: 9, R: 9 } };
  let gate = 0, phase = 'count', countT = 3.4, raceT = 0, alive = true, finished = false;
  const wake = [], splashes = [];
  const others = new Map();     // id -> { n, s, x, y, a, dx, dy, da, at, rival }
  const rivalFins = [];         // live race: rivals' finish times
  const rivals = live ? new Set(live.ids.filter((id) => id !== meId)) : new Set();
  if (live) live.ids.forEach((id, i) => { if (id !== meId) others.set(id, { n: live.names[i] || 'PLAYER', s: live.skins && live.skins[i], x: COURSE.start.x, y: COURSE.start.y, a: 0, dx: COURSE.start.x, dy: COURSE.start.y, da: 0, at: Date.now(), rival: true }); });

  const flash = (text, cls = '') => { rhyEl.textContent = text; rhyEl.className = `br-rhythm on ${cls}`; clearTimeout(flash.t); flash.t = setTimeout(() => { rhyEl.className = 'br-rhythm'; }, 650); };

  // ---- rowing
  const stroke = (side) => {
    if (phase !== 'race') return;
    const now = performance.now() / 1000, gap = now - boat.lastAt;
    const turn = side === 'L' ? -1 : 1;
    let push;
    if (boat.lastSide && boat.lastSide !== side) {
      if (gap < PERFECT[0]) { push = 10; boat.combo = 0; flash('TOO FAST!', 'bad'); }
      else if (gap <= PERFECT[1]) { boat.combo = Math.min(6, boat.combo + 1); push = 30 * (1 + boat.combo * 0.05); flash(boat.combo >= 3 ? `PERFECT ×${boat.combo}` : 'GOOD', 'good'); }
      else { push = 24; boat.combo = 0; }
      boat.w += turn * 0.25;
    } else if (!boat.lastSide || now - boat.lastAt > 1.5) {
      push = 24; boat.combo = 0;                // first stroke (or after a long rest): straight push
    } else {
      push = 12; boat.combo = 0;                // same side again = a turning stroke
      boat.w += turn * 1.6;
    }
    boat.v = Math.min(200, boat.v + push);
    boat.lastSide = side; boat.lastAt = now; boat.strokeT[side] = 0;
    const sx = boat.x + Math.cos(boat.a + turn * Math.PI / 2) * 10, sy = boat.y + Math.sin(boat.a + turn * Math.PI / 2) * 10;
    for (let i = 0; i < 5; i++) splashes.push({ x: sx, y: sy, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50, life: 0.45 });
  };
  const KEYS = { a: 'L', A: 'L', ArrowLeft: 'L', d: 'R', D: 'R', ArrowRight: 'R' };
  const onKey = (e) => {
    if (e.key === 'Escape') { quit(); return; }
    const s = KEYS[e.key];
    if (!s) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) stroke(s);
  };
  window.addEventListener('keydown', onKey, true);
  el.querySelectorAll('.br-pad').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 120); stroke(b.dataset.side); }));
  el.querySelector('.br-quit').onclick = () => quit();

  // ---- network: send my boat, see everyone else's
  let sendT = null;
  if (net) {
    net.listen((p) => {
      if (!p || p.id === meId) return;
      if (p.t === 'boat') {
        if (live && p.race !== live.race && rivals.has(p.id)) return;
        const o = others.get(p.id);
        const rival = !!live && p.race === live.race;
        if (o) Object.assign(o, { x: p.x, y: p.y, a: p.a, at: Date.now(), n: p.n || o.n, s: p.s || o.s });
        else others.set(p.id, { n: p.n || 'PLAYER', s: p.s, x: p.x, y: p.y, a: p.a, dx: p.x, dy: p.y, da: p.a, at: Date.now(), rival });
      } else if (p.t === 'fin' && live && p.race === live.race) {
        rivalFins.push({ id: p.id, n: p.n, time: +p.time });
      } else if (p.t === 'leave' || p.t === 'quit') others.delete(p.id);
    });
    sendT = setInterval(() => {
      if (phase === 'count' && !live) return;
      net.send({ t: 'boat', id: meId, n: profile.display_name, s: skin, race: live ? live.race : null, x: Math.round(boat.x), y: Math.round(boat.y), a: Math.round(boat.a * 100) / 100 });
    }, 140);
  }

  // ---- physics
  const step = (dt) => {
    for (const k of ['L', 'R']) boat.strokeT[k] += dt;
    if (phase === 'count') {
      countT -= dt;
      const n = Math.ceil(countT - 0.4);
      bigEl.textContent = n > 0 ? String(n) : 'GO!';
      bigEl.className = 'br-big on';
      if (countT <= 0.4 && phase === 'count') { phase = 'race'; setTimeout(() => { if (phase === 'race') bigEl.className = 'br-big'; }, 600); }
    } else if (phase === 'race') raceT += dt;
    boat.a += boat.w * dt;
    boat.w *= Math.exp(-4 * dt);
    boat.v *= Math.exp(-0.9 * dt);
    let nx = boat.x + Math.cos(boat.a) * boat.v * dt, ny = boat.y + Math.sin(boat.a) * boat.v * dt;
    // rocks: bounce off and lose most of your speed
    for (const [rx, ry, rr] of COURSE.rocks) {
      const d = Math.hypot(nx - rx, ny - ry);
      if (d < rr + 9) {
        const ux = (nx - rx) / d, uy = (ny - ry) / d;
        nx = rx + ux * (rr + 9); ny = ry + uy * (rr + 9);
        if (boat.v > 40) { flash('BONK!', 'bad'); for (let i = 0; i < 6; i++) splashes.push({ x: nx, y: ny, vx: ux * 60 + (Math.random() - 0.5) * 40, vy: uy * 60 + (Math.random() - 0.5) * 40, life: 0.5 }); }
        boat.v *= 0.3; boat.combo = 0;
      }
    }
    // the shore
    if (nx < 20 || nx > COURSE.w - 20 || ny < 20 || ny > COURSE.h - 20) { boat.v *= 0.4; nx = Math.max(20, Math.min(COURSE.w - 20, nx)); ny = Math.max(20, Math.min(COURSE.h - 20, ny)); }
    boat.x = nx; boat.y = ny;
    if (boat.v > 30 && Math.random() < dt * 30) wake.push({ x: boat.x - Math.cos(boat.a) * 14, y: boat.y - Math.sin(boat.a) * 14, life: 1.2 });
    for (const w of wake) w.life -= dt;
    for (const s of splashes) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
    for (let i = wake.length - 1; i >= 0; i--) if (wake[i].life <= 0) wake.splice(i, 1);
    for (let i = splashes.length - 1; i >= 0; i--) if (splashes[i].life <= 0) splashes.splice(i, 1);
    for (const [id, o] of others) {
      if (Date.now() - o.at > 5000 && !o.rival) { others.delete(id); continue; }
      o.dx += (o.x - o.dx) * Math.min(1, dt * 8); o.dy += (o.y - o.dy) * Math.min(1, dt * 8); o.da += (o.a - o.da) * Math.min(1, dt * 8);
    }
    // gates
    if (phase === 'race' && gate < COURSE.gates.length) {
      const [gx, gy] = COURSE.gates[gate];
      if (Math.hypot(boat.x - gx, boat.y - gy) < COURSE.gateR) {
        gate++;
        gateEl.textContent = `${gate}/${COURSE.gates.length}`;
        if (gate >= COURSE.gates.length) finish();
        else flash(`GATE ${gate}`, 'good');
      }
    }
    timeEl.textContent = fmt(raceT);
  };

  // ---- finish + result
  async function finish() {
    if (finished) return;
    finished = true; phase = 'done';
    const secs = Math.round(raceT * 100) / 100;
    const place = live ? 1 + rivalFins.filter((f) => f.time < secs).length : 1;
    const racers = live ? live.ids.length : 1;
    if (net && live) net.send({ t: 'fin', id: meId, n: profile.display_name, race: live.race, time: secs });
    bigEl.textContent = live ? (place === 1 ? '1ST PLACE!' : `${place}${['', 'ST', 'ND', 'RD', 'TH'][Math.min(4, place)]} PLACE`) : 'FINISH!';
    bigEl.className = 'br-big on';
    let res = null, err = '';
    try { res = await opts.finish(secs, place, racers); } catch (e) { err = e.message || String(e); }
    if (!alive) return;
    const gems = res ? res.gems : 0;
    resEl.innerHTML = `<div class="bm-box">
      <h2 class="bm-h">${live ? (place === 1 ? 'YOU WON THE RACE!' : `YOU FINISHED ${place}${['', 'ST', 'ND', 'RD', 'TH'][Math.min(4, place)]}`) : 'FINISH!'}</h2>
      <p class="br-final">${fmt(secs)}</p>
      ${res ? `<p class="bm-p">${res.paid ? `+${gems} GEMS${res.won ? ` (INCLUDES +${RACE_WIN_BONUS} WINNER BONUS)` : ''}` : 'NO GEMS: YOU ALREADY RACED 10 TIMES TODAY'}</p>
        <p class="bm-p">BEST TIME: ${fmt(res.state && res.state.race_best != null ? Number(res.state.race_best) : secs)}</p>
        ${res.unlocked ? '<p class="ok">UNDER 60 SECONDS! YOU UNLOCKED THE ACACIA BOAT BALL. IT\'S IN YOUR INVENTORY.</p>' : ''}` : `<p class="err">${esc(err)}</p>`}
      ${live ? `<p class="dim tiny">${rivalFins.length ? rivalFins.map((f) => `${esc(f.n || 'PLAYER')} ${fmt(f.time)}`).join(' · ') : 'WAITING FOR THE OTHERS TO FINISH...'}</p>` : ''}
      <div class="row"><button class="btn alt br-again">${live ? 'BACK TO THE DOCK' : 'RACE AGAIN'}</button><button class="btn ghost br-out">LEAVE</button></div></div>`;
    resEl.classList.remove('hidden');
    resEl.querySelector('.br-again').onclick = () => { cleanup(); live ? opts.onExit(res && res.state) : opts.onAgain(res && res.state); };
    resEl.querySelector('.br-out').onclick = () => { cleanup(); opts.onExit(res && res.state); };
  }
  function quit() {
    if (net) net.send({ t: 'quit', id: meId });
    cleanup(); opts.onExit(null);
  }

  // ---- drawing
  let zoom = 1, camX = 0, camY = 0, t0 = performance.now(), last = t0;
  const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const drawBoat = (x, y, a, col, strokeL, strokeR, ghost) => {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a);
    if (ghost) ctx.globalAlpha = 0.4;
    // paddles (swing back right after a stroke)
    const sw = (t) => (t < 0.3 ? Math.sin((t / 0.3) * Math.PI) * 0.9 : 0);
    for (const [side, tt] of [[-1, strokeL], [1, strokeR]]) {
      ctx.save(); ctx.translate(0, side * 5); ctx.rotate(side * (Math.PI / 2 - 0.35 + sw(tt)));
      r(0, -1, 15, 2, '#8a6a4a'); r(12, -2.5, 6, 5, '#d9a066');
      ctx.restore();
    }
    // hull: orange acacia planks with a pointed bow
    ctx.fillStyle = '#9e4a20';
    ctx.beginPath(); ctx.moveTo(-15, -7); ctx.lineTo(9, -7); ctx.lineTo(18, 0); ctx.lineTo(9, 7); ctx.lineTo(-15, 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c2602c';
    ctx.beginPath(); ctx.moveTo(-13, -5); ctx.lineTo(8, -5); ctx.lineTo(15, 0); ctx.lineTo(8, 5); ctx.lineTo(-13, 5); ctx.closePath(); ctx.fill();
    r(-13, -2, 26, 1, '#a9531f'); r(-13, 2, 26, 1, '#a9531f');
    r(-9, -5, 2, 10, '#8a3e1a'); r(5, -5, 2, 10, '#8a3e1a');            // seats
    r(-12, -5, 20, 1, '#e08a4e');                                       // shine
    // the rower: shoulders in your jersey color + head
    r(-4, -4, 6, 8, col); r(-3, -2, 4, 4, '#c68e64'); r(-3, -2, 2, 4, '#2a1a10');
    ctx.restore();
  };
  const frame = (now) => {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = (now - t0) / 1000;
    step(dt);
    const cw = cv.clientWidth, ch = cv.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cw * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    zoom = Math.max(1, Math.min(Math.max(cw, ch) / 700, Math.min(cw, ch) / 330)) * dpr;
    const vw = cv.width / zoom, vh = cv.height / zoom;
    camX = boat.x + Math.cos(boat.a) * Math.min(80, boat.v * 0.5) - vw / 2;
    camY = boat.y + Math.sin(boat.a) * Math.min(80, boat.v * 0.5) - vh / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#e8cf8a'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(zoom, 0, 0, zoom, -camX * zoom, -camY * zoom);
    // water + waves
    r(0, 0, COURSE.w, COURSE.h, '#1f6fb5');
    r(-8, -8, COURSE.w + 16, 8, '#d9bd76'); r(-8, COURSE.h, COURSE.w + 16, 8, '#d9bd76'); r(-8, 0, 8, COURSE.h, '#d9bd76'); r(COURSE.w, 0, 8, COURSE.h, '#d9bd76');
    const g = 48, x0 = Math.floor(camX / g) * g, y0 = Math.floor(camY / g) * g;
    for (let y = y0; y < camY + vh + g; y += g) for (let x = x0; x < camX + vw + g; x += g) {
      if (x < 0 || y < 0 || x > COURSE.w || y > COURSE.h) continue;
      const h = Math.sin(x * 0.013 + y * 0.021) * 0.5 + 0.5;
      const off = Math.sin(t * 1.5 + x * 0.05 + y * 0.03) * 6;
      r(x + 8 + off, y + 12 + h * 18, 14, 2, h > 0.5 ? '#3b8fd6' : '#2a7cc4');
    }
    // palm islands on the shore (decoration)
    for (let i = 0; i < 12; i++) { const px = 120 + i * 240, py = i % 2 ? COURSE.h + 40 : -40; r(px - 3, py - 20, 6, 30, '#8a5a32'); r(px - 18, py - 30, 36, 10, '#3f8f3a'); }
    // wake
    for (const w of wake) { ctx.globalAlpha = Math.max(0, w.life) * 0.5; r(w.x - 3, w.y - 1, 6, 2, '#ffffff'); }
    ctx.globalAlpha = 1;
    // rocks
    for (const [rx, ry, rr] of COURSE.rocks) {
      ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.arc(rx, ry, rr + 4 + Math.sin(t * 2 + rx) * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6e6e73'; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8c8c91'; ctx.beginPath(); ctx.arc(rx - rr * 0.3, ry - rr * 0.3, rr * 0.5, 0, Math.PI * 2); ctx.fill();
    }
    // gates: two buoys each; the next one glows, the finish is checkered
    COURSE.gates.forEach(([gx, gy], i) => {
      const nxt = COURSE.gates[i + 1] || COURSE.gates[i - 1];
      const ang = Math.atan2(nxt[1] - gy, nxt[0] - gx) + (COURSE.gates[i + 1] ? 0 : Math.PI);
      const px = -Math.sin(ang) * COURSE.gateR, py = Math.cos(ang) * COURSE.gateR;
      const done = i < gate, next = i === gate, fin = i === COURSE.gates.length - 1;
      if (next) { ctx.strokeStyle = `rgba(255,225,77,${0.5 + Math.sin(t * 6) * 0.3})`; ctx.lineWidth = 3; ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.moveTo(gx - px, gy - py); ctx.lineTo(gx + px, gy + py); ctx.stroke(); ctx.setLineDash([]); }
      if (fin) for (let k = -6; k < 6; k++) r(gx + px * k / 6 - 3, gy + py * k / 6 - 3, 6, 6, (k & 1) ? '#ffffff' : '#111111');
      for (const s of [-1, 1]) {
        const bx = gx + px * s, by = gy + py * s, bob = Math.sin(t * 3 + i + s) * 1.5;
        ctx.fillStyle = done ? '#6a6a6a' : '#e53935'; ctx.beginPath(); ctx.arc(bx, by + bob, 8, 0, Math.PI * 2); ctx.fill();
        r(bx - 8, by - 2 + bob, 16, 4, done ? '#9a9a9a' : '#ffffff');
        if (next) { ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, by + bob, 11, 0, Math.PI * 2); ctx.stroke(); }
      }
      if (next || fin) painter.text(fin ? 'FINISH' : String(i + 1), gx, gy - COURSE.gateR - 14, 10, fin ? '#ffffff' : '#ffe14d', true);
    });
    // splashes
    for (const s of splashes) { ctx.globalAlpha = Math.max(0, s.life * 2); r(s.x - 1, s.y - 1, 3, 3, '#e6f4ff'); }
    ctx.globalAlpha = 1;
    // other boats (ghosts see-through, live rivals solid) and yours
    for (const o of others.values()) {
      drawBoat(o.dx, o.dy, o.da, JERSEY_COLORS[o.s] || '#4fc3f7', 9, 9, !o.rival);
      ctx.globalAlpha = o.rival ? 1 : 0.6; painter.text(o.n, o.dx, o.dy - 24, 8, o.rival ? '#ffffff' : '#cfe8ff', true); ctx.globalAlpha = 1;
    }
    drawBoat(boat.x, boat.y, boat.a, jersey, boat.strokeT.L, boat.strokeT.R, false);
    painter.text('YOU', boat.x, boat.y - 24, 8, '#ffe14d', true);
    // arrow to the next gate when it's off screen
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (gate < COURSE.gates.length) {
      const [gx, gy] = COURSE.gates[gate];
      const sx = (gx - camX) * zoom, sy = (gy - camY) * zoom;
      if (sx < 0 || sy < 0 || sx > cv.width || sy > cv.height) {
        const cx = cv.width / 2, cy = cv.height / 2, ang = Math.atan2(sy - cy, sx - cx);
        const R = Math.min(cv.width, cv.height) * 0.4;
        ctx.save(); ctx.translate(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R); ctx.rotate(ang);
        ctx.fillStyle = '#ffe14d'; ctx.beginPath(); ctx.moveTo(14 * dpr, 0); ctx.lineTo(-8 * dpr, -9 * dpr); ctx.lineTo(-8 * dpr, 9 * dpr); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    // mini map (bottom right)
    const mw = (cw < 560 ? 120 : 150) * dpr, mh = mw * COURSE.h / COURSE.w, mx = cv.width - mw - 10 * dpr, my = (cw < 560 ? 108 : 54) * dpr;
    const k = mw / COURSE.w;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
    ctx.fillStyle = '#1f6fb5aa'; ctx.fillRect(mx, my, mw, mh);
    COURSE.gates.forEach(([gx, gy], i) => { ctx.fillStyle = i < gate ? '#777' : i === gate ? '#ffe14d' : '#e53935'; ctx.fillRect(mx + gx * k - 2 * dpr, my + gy * k - 2 * dpr, 4 * dpr, 4 * dpr); });
    for (const o of others.values()) { ctx.fillStyle = o.rival ? '#ffffff' : '#cfe8ff88'; ctx.fillRect(mx + o.dx * k - 2 * dpr, my + o.dy * k - 2 * dpr, 4 * dpr, 4 * dpr); }
    ctx.fillStyle = '#ffe14d'; ctx.fillRect(mx + boat.x * k - 3 * dpr, my + boat.y * k - 3 * dpr, 6 * dpr, 6 * dpr);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  function cleanup() {
    if (!alive) return;
    alive = false;
    window.removeEventListener('keydown', onKey, true);
    clearInterval(sendT);
    if (net) net.listen(null);
    el.remove();
  }
  return { cleanup, _debug: () => ({ boat, gate, phase, raceT }) };
}

export { fmt as raceTime };
export const gemsFor = raceGems;
