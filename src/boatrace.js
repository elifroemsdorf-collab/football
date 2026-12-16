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
  // sea life + effects: jumping fish, a whale that surfaces and spouts, seagulls overhead, a lighthouse, screen shake
  const fish = [], LIGHTHOUSE = { x: 1850, y: 420, r: 40 };   // on a rocky island between gates 3 and 4 (solid, like a rock)
  const whale = { x: 1500, y: 1100, a: 0.4, t: 0, up: 0 };
  const gulls = Array.from({ length: 9 }, (_, i) => ({ x: 250 + i * 290, y: 200 + (i * 373) % 1600, a: i * 1.3, s: 38 + (i % 3) * 10, ph: i * 0.7 }));
  let shake = 0, fishT = 1.5;
  const splash = (x, y, n, spd, life = 0.45, big = false) => { for (let i = 0; i < n; i++) splashes.push({ x, y, vx: (Math.random() - 0.5) * spd, vy: (Math.random() - 0.5) * spd, life: life * (0.7 + Math.random() * 0.6), big: big && Math.random() < 0.5 }); };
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
    const strong = push >= 30;
    splash(sx, sy, strong ? 12 : 7, strong ? 90 : 60, 0.55, strong);   // bigger spray on good strokes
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
    for (const [rx, ry, rr] of [...COURSE.rocks, [LIGHTHOUSE.x, LIGHTHOUSE.y, LIGHTHOUSE.r]]) {
      const d = Math.hypot(nx - rx, ny - ry);
      if (d < rr + 9) {
        const ux = (nx - rx) / d, uy = (ny - ry) / d;
        nx = rx + ux * (rr + 9); ny = ry + uy * (rr + 9);
        if (boat.v > 40) { flash('BONK!', 'bad'); shake = Math.min(1, boat.v / 150); for (let i = 0; i < 14; i++) splashes.push({ x: nx, y: ny, vx: ux * 80 + (Math.random() - 0.5) * 70, vy: uy * 80 + (Math.random() - 0.5) * 70, life: 0.6, big: i % 2 === 0 }); }
        boat.v *= 0.3; boat.combo = 0;
      }
    }
    // the shore
    if (nx < 20 || nx > COURSE.w - 20 || ny < 20 || ny > COURSE.h - 20) { if (boat.v > 60) shake = Math.max(shake, 0.4); boat.v *= 0.4; nx = Math.max(20, Math.min(COURSE.w - 20, nx)); ny = Math.max(20, Math.min(COURSE.h - 20, ny)); }
    boat.x = nx; boat.y = ny;
    if (boat.v > 30 && Math.random() < dt * 30) wake.push({ x: boat.x - Math.cos(boat.a) * 14, y: boat.y - Math.sin(boat.a) * 14, life: 1.2 });
    for (const w of wake) w.life -= dt;
    shake = Math.max(0, shake - dt * 2.5);
    // fish jump out of the water near you now and then
    fishT -= dt;
    if (fishT <= 0) {
      fishT = 1.2 + Math.random() * 2.2;
      const ang = boat.a + (Math.random() - 0.5) * 2.4, d = 120 + Math.random() * 160;
      const fx = boat.x + Math.cos(ang) * d, fy = boat.y + Math.sin(ang) * d;
      if (fx > 40 && fy > 40 && fx < COURSE.w - 40 && fy < COURSE.h - 40) {
        fish.push({ x: fx, y: fy, dir: Math.random() < 0.5 ? -1 : 1, t: 0, dur: 0.9 + Math.random() * 0.4, c: ['#ffb347', '#9fd8ff', '#c0c8d0'][Math.floor(Math.random() * 3)] });
        splash(fx, fy, 6, 50);
      }
    }
    for (let i = fish.length - 1; i >= 0; i--) {
      const f = fish[i]; f.t += dt;
      if (f.t >= f.dur) { splash(f.x + f.dir * 34, f.y, 7, 55); fish.splice(i, 1); }
    }
    // the whale cruises in a slow loop and surfaces every few seconds
    whale.t += dt; whale.a += dt * 0.08;
    whale.x = 1450 + Math.cos(whale.a) * 520; whale.y = 1080 + Math.sin(whale.a * 1.3) * 260;
    whale.up = Math.max(0, Math.sin(whale.t * 0.7));
    if (whale.up > 0.95 && Math.random() < dt * 4) splash(whale.x, whale.y - 6, 3, 30, 0.9);
    // gulls glide in circles
    for (const g of gulls) { g.a += dt * 0.35; g.x += Math.cos(g.a) * g.s * dt; g.y += Math.sin(g.a) * g.s * dt; }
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
    if (shake > 0) { camX += (Math.random() - 0.5) * 14 * shake; camY += (Math.random() - 0.5) * 14 * shake; }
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
    // the lighthouse on its rocky island, with a sweeping beam
    {
      const L = LIGHTHOUSE;
      ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.arc(L.x, L.y, L.r + 6 + Math.sin(t * 2) * 2, 0, Math.PI * 2); ctx.fill();   // surf
      ctx.fillStyle = '#7d7368'; ctx.beginPath(); ctx.arc(L.x, L.y, L.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#958a7d'; ctx.beginPath(); ctx.arc(L.x - 10, L.y - 8, L.r * 0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e2cf8f'; ctx.beginPath(); ctx.arc(L.x + 14, L.y + 14, 12, 0, Math.PI * 2); ctx.fill();   // a little beach
      r(L.x - 9, L.y - 50, 18, 56, '#f4f1ea');
      for (let k = 0; k < 3; k++) r(L.x - 9, L.y - 42 + k * 17, 18, 7, '#d33a2c');
      r(L.x - 11, L.y - 56, 22, 6, '#2b2b30'); r(L.x - 7, L.y - 66, 14, 10, '#ffe9a0'); r(L.x - 8, L.y - 70, 16, 4, '#2b2b30');
      const ba = t * 0.9;
      ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#fff6c2';
      ctx.beginPath(); ctx.moveTo(L.x, L.y - 61); ctx.arc(L.x, L.y - 61, 520, ba - 0.14, ba + 0.14); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // the whale: a dark shape under the water, its back breaks the surface and it spouts
    {
      const W = whale, ca = Math.cos(W.a * 1.1), sa = Math.sin(W.a * 1.1);
      ctx.save(); ctx.translate(W.x, W.y); ctx.rotate(Math.atan2(sa, ca) + Math.PI / 2);
      ctx.globalAlpha = 0.28 + W.up * 0.6;
      ctx.fillStyle = '#20384f'; ctx.beginPath(); ctx.ellipse(0, 0, 70, 24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-62, 0); ctx.lineTo(-92, -16); ctx.lineTo(-84, 0); ctx.lineTo(-92, 16); ctx.closePath(); ctx.fill();   // tail
      if (W.up > 0.6) { ctx.fillStyle = '#4a6b8a'; ctx.beginPath(); ctx.ellipse(10, -4, 40, 9, 0, 0, Math.PI * 2); ctx.fill(); r(36, -5, 3, 3, '#0d1a26'); }
      ctx.restore();
      if (W.up > 0.85) {                                            // the spout
        const sp = (W.up - 0.85) / 0.15;
        ctx.save(); ctx.globalAlpha = 0.75 * sp;
        for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.22, d = 18 + sp * 26; r(W.x + Math.cos(a) * d - 2, W.y - 10 + Math.sin(a) * d - 2, 4, 4, '#e6f4ff'); }
        r(W.x - 2, W.y - 34 * sp - 6, 4, 28 * sp, '#e6f4ff');
        ctx.restore();
      }
    }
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
    // jumping fish: an arc out of the water with a shadow underneath
    for (const f of fish) {
      const q = f.t / f.dur, hgt = Math.sin(q * Math.PI) * 26, fx = f.x + f.dir * 34 * q;
      ctx.globalAlpha = 0.25; ctx.fillStyle = '#0c3a66'; ctx.beginPath(); ctx.ellipse(fx, f.y, 6, 2.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      ctx.save(); ctx.translate(fx, f.y - hgt); ctx.rotate(Math.cos(q * Math.PI) * -0.9 * f.dir); ctx.scale(f.dir, 1);
      r(-6, -2, 10, 4, f.c); r(-9, -3, 3, 6, f.c); r(2, -1, 1, 1, '#111'); r(-5, -2, 8, 1, '#ffffff66');
      ctx.restore();
    }
    // splashes
    for (const s of splashes) { ctx.globalAlpha = Math.max(0, s.life * 2); r(s.x - 1, s.y - 1, s.big ? 4 : 3, s.big ? 4 : 3, '#e6f4ff'); }
    ctx.globalAlpha = 1;
    // other boats (ghosts see-through, live rivals solid) and yours
    for (const o of others.values()) {
      drawBoat(o.dx, o.dy, o.da, JERSEY_COLORS[o.s] || '#4fc3f7', 9, 9, !o.rival);
      ctx.globalAlpha = o.rival ? 1 : 0.6; painter.text(o.n, o.dx, o.dy - 24, 8, o.rival ? '#ffffff' : '#cfe8ff', true); ctx.globalAlpha = 1;
    }
    drawBoat(boat.x, boat.y, boat.a, jersey, boat.strokeT.L, boat.strokeT.R, false);
    painter.text('YOU', boat.x, boat.y - 24, 8, '#ffe14d', true);
    // seagulls up high: shadows on the water, birds a bit offset so they look like they're above
    for (const g of gulls) {
      const flap = Math.sin(t * 7 + g.ph), dir = Math.cos(g.a) > 0 ? 1 : -1;
      ctx.globalAlpha = 0.2; r(g.x + 30, g.y + 40, 10, 2, '#0c3a66'); ctx.globalAlpha = 1;
      ctx.save(); ctx.translate(g.x, g.y); ctx.scale(dir, 1);
      r(-2, -1, 5, 3, '#ffffff'); r(3, -1, 2, 1, '#f2a33a');                    // body + beak
      r(-8, -1 - flap * 3, 6, 2, '#e8edf2'); r(2, -1 - flap * 3, 6, 2, '#e8edf2'); // wings
      r(-9, -1 - flap * 4, 2, 1, '#555'); r(7, -1 - flap * 4, 2, 1, '#555');       // wing tips
      ctx.restore();
    }
    // arrow to the next gate when it's off screen
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // speed lines when you're flying along
    if (boat.v > 65) {
      const k = Math.min(1, (boat.v - 65) / 45), bx = cv.width / 2, by = cv.height / 2;
      ctx.strokeStyle = `rgba(255,255,255,${0.35 * k})`; ctx.lineWidth = 2 * dpr;
      for (let i = 0; i < 14; i++) {
        const a = boat.a + Math.PI + ((i * 2.399) % (Math.PI * 2)) * 0.5 - 0.8 + Math.sin(t * 3 + i) * 0.05;
        const R0 = Math.min(cv.width, cv.height) * (0.32 + ((i * 0.37 + t * 1.7) % 1) * 0.25), len = 40 * dpr * k;
        ctx.beginPath(); ctx.moveTo(bx + Math.cos(a) * R0, by + Math.sin(a) * R0); ctx.lineTo(bx + Math.cos(a) * (R0 + len), by + Math.sin(a) * (R0 + len)); ctx.stroke();
      }
    }
    if (shake > 0.3) { ctx.fillStyle = `rgba(255,255,255,${(shake - 0.3) * 0.35})`; ctx.fillRect(0, 0, cv.width, cv.height); }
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
