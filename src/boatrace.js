// ACACIA BOAT race (Block Mine event): an ocean course with buoy gates, raced from the village dock.
// Tap-to-row: alternate the LEFT and RIGHT paddle in a steady rhythm to go fast; paddle one side twice
// to turn that way. Solo time trials (other racers show as see-through ghost boats) or live races
// for 2-4 players (lobby at the dock, always ACACIA BAY). The time goes to bm_race_finish() in schema.sql.
// 3 courses (COURSES): each has buoy gates, rocks, islands, seaweed that slows you, boost rings and
// currents that push your boat. Solo races also show a ghost of your best run on that course (saved in
// this browser).
import { JERSEY_COLORS, RACE_UNLOCK_SECS, raceGems, RACE_WIN_BONUS } from './constants.js';
import { Renderer } from './game/render.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- the courses (same for everyone)
// gates: centers, raced in order (the last one is the finish). rocks / islands: solid [x, y, r].
// kelp: seaweed patches [x, y, r] that slow you down. boosts: rings [x, y] that shoot you forward (once each).
// currents: { x, y, w, h, vx, vy } push your boat while you're inside. pal: the colors.
export const COURSES = {
  bay: {
    id: 'bay', name: 'ACACIA BAY', tag: 'THE CLASSIC: ROCKS, A LIGHTHOUSE AND A WHALE',
    w: 2800, h: 2000,
    start: { x: 300, y: 1000, a: 0 },
    gates: [[700, 1000], [1150, 800], [1600, 600], [2100, 700], [2500, 1000], [2300, 1450], [1800, 1600], [1300, 1500], [900, 1350], [500, 1500], [260, 1240]],
    rocks: [[930, 930, 26], [1390, 740, 30], [1860, 610, 24], [2330, 800, 28], [2450, 1260, 30], [2060, 1560, 26], [1550, 1590, 24], [1090, 1400, 28], [700, 1450, 22]],
    islands: [],
    kelp: [[1380, 1190, 70], [2050, 1150, 60]],
    boosts: [[1270, 747], [2150, 1495]],
    currents: [],
    gateR: 70,
    lighthouse: { x: 1850, y: 420, r: 40 },
    whale: { cx: 1450, cy: 1080, rx: 520, ry: 260 },
    pal: { water: '#1f6fb5', w1: '#3b8fd6', w2: '#2a7cc4', sand: '#d9bd76', bg: '#e8cf8a', rock: ['#6e6e73', '#8c8c91'], deep: '#195d99' },
  },
  reef: {
    id: 'reef', name: 'CORAL REEF', tag: 'CLEAR WATER, CORAL, SEAWEED AND SEA TURTLES. LOTS OF BOOSTS.',
    w: 2600, h: 2100,
    start: { x: 300, y: 320, a: 0.2 },
    gates: [[700, 420], [1150, 300], [1600, 450], [2050, 330], [2300, 750], [1900, 1000], [1400, 900], [950, 1080], [620, 1400], [1000, 1720], [1550, 1800]],
    rocks: [[930, 330, 24], [1380, 410, 26], [1830, 360, 22], [2230, 520, 26], [2120, 900, 24], [1650, 960, 28], [1180, 1010, 24], [760, 1230, 26], [780, 1600, 24], [1280, 1800, 26]],
    islands: [[1600, 1400, 150]],
    kelp: [[1150, 640, 90], [1950, 640, 80], [400, 1100, 110], [2050, 1450, 120], [1250, 1450, 70]],
    boosts: [[480, 370], [1750, 410], [2190, 900], [1280, 948], [900, 1636], [1290, 1720]],
    currents: [],
    gateR: 66,
    turtles: true,
    pal: { water: '#18a8b0', w1: '#6fe3da', w2: '#139aa1', sand: '#f0dca0', bg: '#f6e7b5', rock: ['#e0705a', '#f4a259'], coral: true, deep: '#118c96' },
  },
  sunset: {
    id: 'sunset', name: 'SUNSET ISLES', tag: 'PALM ISLANDS AND OCEAN CURRENTS. RIDE THEM, OR FIGHT THEM.',
    w: 3000, h: 1900,
    start: { x: 260, y: 950, a: 0 },
    gates: [[650, 950], [1050, 620], [1500, 450], [1950, 600], [2400, 480], [2750, 880], [2450, 1320], [2000, 1500], [1500, 1400], [1050, 1520], [620, 1380], [330, 1150]],
    rocks: [[860, 760, 24], [1720, 520, 26], [2580, 650, 24], [2240, 1440, 26], [1280, 1470, 24], [830, 1460, 22]],
    islands: [[1250, 1000, 130], [1800, 1000, 150], [2350, 950, 120], [700, 1700, 90]],
    kelp: [[2650, 1150, 80], [500, 1250, 70]],
    boosts: [[850, 960], [2650, 766], [1500, 1600]],
    currents: [
      { x: 1100, y: 330, w: 1300, h: 300, vx: 55, vy: 0 },       // with you on the way out
      { x: 1150, y: 1330, w: 1100, h: 260, vx: 50, vy: 0 },      // against you on the way back: hug the islands or the far edge
      { x: 2600, y: 950, w: 260, h: 350, vx: 0, vy: 45 },
    ],
    gateR: 70,
    pal: { water: '#2b5d8c', w1: '#f2a35c', w2: '#244f78', sand: '#e7b872', bg: '#f0c27a', rock: ['#5a4a52', '#7a6670'], deep: '#234d75', tint: true },
  },
};
export const COURSE_IDS = ['bay', 'reef', 'sunset'];
// A little map of a course for the dock's course picker
export function drawCourseMap(cv, C) {
  const x = cv.getContext('2d'), k = Math.min(cv.width / C.w, cv.height / C.h);
  const ox = (cv.width - C.w * k) / 2, oy = (cv.height - C.h * k) / 2;
  x.fillStyle = C.pal.sand; x.fillRect(0, 0, cv.width, cv.height);
  x.fillStyle = C.pal.water; x.fillRect(ox, oy, C.w * k, C.h * k);
  const dot = (px, py, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(ox + px * k, oy + py * k, Math.max(1.5, r * k), 0, Math.PI * 2); x.fill(); };
  for (const c of C.currents) { x.fillStyle = '#bfe9ff44'; x.fillRect(ox + c.x * k, oy + c.y * k, c.w * k, c.h * k); }
  for (const [a, b, r] of C.kelp) dot(a, b, r, '#1d5a3aaa');
  for (const [a, b, r] of C.islands) { dot(a, b, r, C.pal.sand); dot(a, b, r * 0.7, '#4f9a3f'); }
  for (const [a, b, r] of C.rocks) dot(a, b, r, C.pal.rock[0]);
  x.strokeStyle = '#ffffffaa'; x.lineWidth = 1.5; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(ox + C.start.x * k, oy + C.start.y * k);
  for (const [a, b] of C.gates) x.lineTo(ox + a * k, oy + b * k);
  x.stroke(); x.setLineDash([]);
  for (const [a, b] of C.boosts) dot(a, b, 30, '#ffd23f');
  C.gates.forEach(([a, b], i) => dot(a, b, 30, i === C.gates.length - 1 ? '#ffffff' : '#e53935'));
  dot(C.start.x, C.start.y, 34, '#c2602c');
}
export const COURSE = COURSES.bay;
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
// The ghost of your best run on a course: [x, y, angle*100] every GHOST_DT seconds, saved in this browser
const GHOST_DT = 0.1;
const ghostKey = (uid, course) => `br-ghost-${uid || 'local'}-${course}`;
function loadGhost(uid, course) { try { const g = JSON.parse(localStorage.getItem(ghostKey(uid, course)) || 'null'); return g && Array.isArray(g.p) && g.p.length > 10 ? g : null; } catch (_) { return null; } }
function saveGhost(uid, course, g) { try { localStorage.setItem(ghostKey(uid, course), JSON.stringify(g)); } catch (_) { /* full storage */ } }

// opts: { profile, skin, course, net (or null), live ({ race, ids, names } or null), finish(secs, place, racers) -> Promise, onExit, onAgain }
export function mountBoatRace(host, opts) {
  const { profile, skin, net, live } = opts;
  const C = live ? COURSES.bay : (COURSES[opts.course] || COURSES.bay);   // live races are always ACACIA BAY
  const meId = profile.id || 'me';
  const ghost = live ? null : loadGhost(profile.id, C.id);
  const rec = [];                       // this run, for a new ghost
  let recT = 0;
  const usedBoost = new Set();
  let boostT = 0, inKelp = false;
  const bursts = [], confetti = [];     // gate rings + fireworks, finish confetti
  const clouds = Array.from({ length: 6 }, (_, i) => ({ x: (i * 911) % C.w, y: (i * 577) % C.h, r: 140 + (i % 3) * 60, s: 14 + (i % 4) * 4 }));
  const turtles = C.turtles ? [{ cx: 1000, cy: 700, rx: 260, ry: 160, a: 0, s: 0.18 }, { cx: 1900, cy: 1300, rx: 220, ry: 140, a: 2, s: -0.15 }] : [];
  const el = document.createElement('div');
  el.className = 'br-wrap';
  el.innerHTML = `
    <canvas class="br-cv"></canvas>
    <div class="br-hud">
      <div class="br-box"><span class="dim">TIME</span><b class="br-time">0:00.00</b></div>
      <div class="br-box"><span class="dim">GATE</span><b class="br-gate">0/${C.gates.length}</b></div>
      <div class="br-box"><span class="dim">${live ? 'LIVE RACE' : esc(C.name)}</span><b class="br-target">${ghost ? `GHOST: YOUR BEST ${fmt(ghost.t)}` : `UNDER ${RACE_UNLOCK_SECS}s = BOAT BALL`}</b></div>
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

  const boat = { x: C.start.x, y: C.start.y, a: C.start.a, v: 0, w: 0, lastSide: null, lastAt: 0, combo: 0, strokeT: { L: 9, R: 9 } };
  let gate = 0, phase = 'count', countT = 3.4, raceT = 0, alive = true, finished = false;
  const wake = [], splashes = [];
  // sea life + effects: jumping fish, a whale that surfaces and spouts, seagulls overhead, a lighthouse, screen shake
  const fish = [], LIGHTHOUSE = C.lighthouse || null;   // bay: on a rocky island between gates 3 and 4 (solid, like a rock)
  const whale = C.whale ? { x: C.whale.cx, y: C.whale.cy, a: 0.4, t: 0, up: 0 } : null;
  const solids = [...C.rocks, ...C.islands, ...(LIGHTHOUSE ? [[LIGHTHOUSE.x, LIGHTHOUSE.y, LIGHTHOUSE.r]] : [])];
  const gulls = Array.from({ length: 9 }, (_, i) => ({ x: 250 + i * 290, y: 200 + (i * 373) % 1600, a: i * 1.3, s: 38 + (i % 3) * 10, ph: i * 0.7 }));
  let shake = 0, fishT = 1.5;
  const splash = (x, y, n, spd, life = 0.45, big = false) => { for (let i = 0; i < n; i++) splashes.push({ x, y, vx: (Math.random() - 0.5) * spd, vy: (Math.random() - 0.5) * spd, life: life * (0.7 + Math.random() * 0.6), big: big && Math.random() < 0.5 }); };
  const others = new Map();     // id -> { n, s, x, y, a, dx, dy, da, at, rival }
  const rivalFins = [];         // live race: rivals' finish times
  const rivals = live ? new Set(live.ids.filter((id) => id !== meId)) : new Set();
  if (live) live.ids.forEach((id, i) => { if (id !== meId) others.set(id, { n: live.names[i] || 'PLAYER', s: live.skins && live.skins[i], x: C.start.x, y: C.start.y, a: 0, dx: C.start.x, dy: C.start.y, da: 0, at: Date.now(), rival: true }); });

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
    boat.v = Math.max(boat.v, Math.min(boostT > 0 ? 270 : 200, boat.v + push));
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
    } else if (phase === 'race') {
      raceT += dt;
      // record this run for the ghost
      recT += dt;
      while (recT >= GHOST_DT) { recT -= GHOST_DT; rec.push([Math.round(boat.x), Math.round(boat.y), Math.round(boat.a * 100)]); }
    }
    boat.a += boat.w * dt;
    boat.w *= Math.exp(-4 * dt);
    boat.v *= Math.exp(-0.9 * dt);
    boostT = Math.max(0, boostT - dt);
    // seaweed: drags you down while you're in it
    const kelpNow = C.kelp.some(([kx, ky, kr]) => Math.hypot(boat.x - kx, boat.y - ky) < kr);
    if (kelpNow) { boat.v *= Math.exp(-1.8 * dt); if (!inKelp && phase === 'race') flash('SEAWEED!', 'bad'); }
    inKelp = kelpNow;
    let nx = boat.x + Math.cos(boat.a) * boat.v * dt, ny = boat.y + Math.sin(boat.a) * boat.v * dt;
    // currents push you along
    if (phase !== 'count') for (const c of C.currents) if (boat.x > c.x && boat.x < c.x + c.w && boat.y > c.y && boat.y < c.y + c.h) { nx += c.vx * dt; ny += c.vy * dt; }
    // boost rings: once each per race
    if (phase === 'race') C.boosts.forEach(([bx, by], i) => {
      if (usedBoost.has(i) || Math.hypot(boat.x - bx, boat.y - by) > 34) return;
      usedBoost.add(i); boostT = 1.4;
      boat.v = Math.min(270, boat.v + 95);
      flash('BOOST!', 'good'); shake = Math.max(shake, 0.25);
      bursts.push({ x: bx, y: by, t: 0, c: '#ffe14d' });
      splash(bx, by, 16, 120, 0.6, true);
    });
    // rocks and islands: bounce off and lose most of your speed
    for (const [rx, ry, rr] of solids) {
      const d = Math.hypot(nx - rx, ny - ry);
      if (d < rr + 9) {
        const ux = (nx - rx) / d, uy = (ny - ry) / d;
        nx = rx + ux * (rr + 9); ny = ry + uy * (rr + 9);
        if (boat.v > 40) { flash('BONK!', 'bad'); shake = Math.min(1, boat.v / 150); for (let i = 0; i < 14; i++) splashes.push({ x: nx, y: ny, vx: ux * 80 + (Math.random() - 0.5) * 70, vy: uy * 80 + (Math.random() - 0.5) * 70, life: 0.6, big: i % 2 === 0 }); }
        boat.v *= 0.3; boat.combo = 0;
      }
    }
    // the shore
    if (nx < 20 || nx > C.w - 20 || ny < 20 || ny > C.h - 20) { if (boat.v > 60) shake = Math.max(shake, 0.4); boat.v *= 0.4; nx = Math.max(20, Math.min(C.w - 20, nx)); ny = Math.max(20, Math.min(C.h - 20, ny)); }
    boat.x = nx; boat.y = ny;
    // the wake: foam behind the boat plus a V spreading out from the bow
    if (boat.v > 30 && Math.random() < dt * 30) wake.push({ x: boat.x - Math.cos(boat.a) * 14, y: boat.y - Math.sin(boat.a) * 14, life: 1.2, vx: 0, vy: 0 });
    if (boat.v > 50 && Math.random() < dt * 24) for (const s of [-1, 1]) {
      const pa = boat.a + s * Math.PI / 2;
      wake.push({ x: boat.x + Math.cos(boat.a) * 10 + Math.cos(pa) * 6, y: boat.y + Math.sin(boat.a) * 10 + Math.sin(pa) * 6, life: 1.4, vx: Math.cos(pa) * 22, vy: Math.sin(pa) * 22, v: true });
    }
    for (const w of wake) { w.life -= dt; w.x += w.vx * dt; w.y += w.vy * dt; }
    for (const b of bursts) b.t += dt;
    for (let i = bursts.length - 1; i >= 0; i--) if (bursts[i].t > 1.2) bursts.splice(i, 1);
    for (const c of confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 0.35 * dt; c.vx *= Math.exp(-0.6 * dt); c.r += c.vr * dt; c.life -= dt; }
    for (let i = confetti.length - 1; i >= 0; i--) if (confetti[i].life <= 0) confetti.splice(i, 1);
    for (const c of clouds) { c.x += c.s * dt; if (c.x - c.r > C.w) c.x = -c.r; }
    for (const tu of turtles) tu.a += tu.s * dt;
    shake = Math.max(0, shake - dt * 2.5);
    // fish jump out of the water near you now and then
    fishT -= dt;
    if (fishT <= 0) {
      fishT = 1.2 + Math.random() * 2.2;
      const ang = boat.a + (Math.random() - 0.5) * 2.4, d = 120 + Math.random() * 160;
      const fx = boat.x + Math.cos(ang) * d, fy = boat.y + Math.sin(ang) * d;
      if (fx > 40 && fy > 40 && fx < C.w - 40 && fy < C.h - 40) {
        fish.push({ x: fx, y: fy, dir: Math.random() < 0.5 ? -1 : 1, t: 0, dur: 0.9 + Math.random() * 0.4, c: ['#ffb347', '#9fd8ff', '#c0c8d0'][Math.floor(Math.random() * 3)] });
        splash(fx, fy, 6, 50);
      }
    }
    for (let i = fish.length - 1; i >= 0; i--) {
      const f = fish[i]; f.t += dt;
      if (f.t >= f.dur) { splash(f.x + f.dir * 34, f.y, 7, 55); fish.splice(i, 1); }
    }
    // the whale cruises in a slow loop and surfaces every few seconds
    if (whale) {
      whale.t += dt; whale.a += dt * 0.08;
      whale.x = C.whale.cx + Math.cos(whale.a) * C.whale.rx; whale.y = C.whale.cy + Math.sin(whale.a * 1.3) * C.whale.ry;
      whale.up = Math.max(0, Math.sin(whale.t * 0.7));
      if (whale.up > 0.95 && Math.random() < dt * 4) splash(whale.x, whale.y - 6, 3, 30, 0.9);
    }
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
    if (phase === 'race' && gate < C.gates.length) {
      const [gx, gy] = C.gates[gate];
      if (Math.hypot(boat.x - gx, boat.y - gy) < C.gateR) {
        gate++;
        bursts.push({ x: gx, y: gy, t: 0, c: gate >= C.gates.length ? '#ffffff' : '#69f0ae' });
        gateEl.textContent = `${gate}/${C.gates.length}`;
        if (gate >= C.gates.length) finish();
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
    // fireworks over the finish + confetti on screen
    const [fx, fy] = C.gates[C.gates.length - 1];
    for (let k = 0; k < 5; k++) setTimeout(() => { if (alive) bursts.push({ x: fx + (Math.random() - 0.5) * 260, y: fy + (Math.random() - 0.5) * 200, t: 0, c: ['#ffe14d', '#ff6b9a', '#69f0ae', '#6fd3ff', '#ffffff'][k], fw: true }); }, k * 260);
    for (let k = 0; k < 120; k++) confetti.push({ x: Math.random(), y: -0.05 - Math.random() * 0.3, vx: (Math.random() - 0.5) * 0.25, vy: Math.random() * 0.1, r: Math.random() * 6, vr: (Math.random() - 0.5) * 10, life: 3 + Math.random() * 1.5, c: ['#ffe14d', '#ff6b9a', '#69f0ae', '#6fd3ff', '#ff9f43', '#ffffff'][k % 6] });
    // a new best on this course becomes your ghost
    let newGhost = false;
    if (!live && rec.length > 10 && (!ghost || secs < ghost.t)) { saveGhost(profile.id, C.id, { t: secs, p: rec }); newGhost = true; }
    bigEl.textContent = live ? (place === 1 ? '1ST PLACE!' : `${place}${['', 'ST', 'ND', 'RD', 'TH'][Math.min(4, place)]} PLACE`) : 'FINISH!';
    bigEl.className = 'br-big on';
    let res = null, err = '';
    try { res = await opts.finish(secs, place, racers); } catch (e) { err = e.message || String(e); }
    if (!alive) return;
    const gems = res ? res.gems : 0;
    resEl.innerHTML = `<div class="bm-box">
      <h2 class="bm-h">${live ? (place === 1 ? 'YOU WON THE RACE!' : `YOU FINISHED ${place}${['', 'ST', 'ND', 'RD', 'TH'][Math.min(4, place)]}`) : 'FINISH!'}</h2>
      <p class="br-final">${fmt(secs)}</p>
      ${!live ? `<p class="bm-p dim">${esc(C.name)}${newGhost ? ' · <span class="ok">NEW COURSE BEST! THIS RUN IS YOUR NEW GHOST</span>' : ghost ? ` · GHOST ${fmt(ghost.t)} (${secs < ghost.t ? 'BEATEN' : `+${(secs - ghost.t).toFixed(2)}s`})` : ''}</p>` : ''}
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
  // a palm tree seen from above: trunk shadow + a star of fronds
  const palm = (x, y, s) => {
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x + 10 * s, y + 8 * s, 16 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + 0.3;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      r(0, -2 * s, 18 * s, 4 * s, k % 2 ? '#3f8f3a' : '#2f7a30'); r(12 * s, -3 * s, 6 * s, 6 * s, '#4ea845');
      ctx.restore();
    }
    r(x - 3 * s, y - 3 * s, 6 * s, 6 * s, '#8a5a32');
  };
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
    const P = C.pal;
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(zoom, 0, 0, zoom, -camX * zoom, -camY * zoom);
    // water: deeper patches, shallows near the shore, waves and sparkles
    r(0, 0, C.w, C.h, P.water);
    {
      const cell = 160, cx0 = Math.max(0, Math.floor(camX / cell) * cell), cy0 = Math.max(0, Math.floor(camY / cell) * cell);
      for (let y = cy0; y < Math.min(C.h, camY + vh + cell); y += cell) for (let x = cx0; x < Math.min(C.w, camX + vw + cell); x += cell) {
        const n = Math.sin(x * 0.0031 + y * 0.0047) + Math.sin(x * 0.0057 - y * 0.0023);
        // soft round blobs (deep water; pale sandy spots on the reef)
        if (n > 0.6) { ctx.globalAlpha = Math.min(0.35, (n - 0.6) * 0.45); ctx.fillStyle = P.deep; ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell * 0.78, 0, Math.PI * 2); ctx.fill(); }
        else if (P.coral && n < -1) { ctx.globalAlpha = Math.min(0.3, (-1 - n) * 0.4); ctx.fillStyle = '#bff3e6'; ctx.beginPath(); ctx.ellipse(x + cell / 2, y + cell / 2, cell * 0.55, cell * 0.4, n, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    }
    // shallows + surf along the shore
    for (const [x, y, w, h] of [[0, 0, C.w, 34], [0, C.h - 34, C.w, 34], [0, 0, 34, C.h], [C.w - 34, 0, 34, C.h]]) { ctx.globalAlpha = 0.25; r(x, y, w, h, '#bff3ff'); }
    ctx.globalAlpha = 0.6 + Math.sin(t * 2) * 0.2;
    r(0, 6 + Math.sin(t * 1.7) * 3, C.w, 3, '#ffffff'); r(0, C.h - 9 + Math.sin(t * 1.7) * 3, C.w, 3, '#ffffff');
    r(6 + Math.sin(t * 1.7) * 3, 0, 3, C.h, '#ffffff'); r(C.w - 9 + Math.sin(t * 1.7) * 3, 0, 3, C.h, '#ffffff');
    ctx.globalAlpha = 1;
    r(-40, -40, C.w + 80, 40, P.sand); r(-40, C.h, C.w + 80, 40, P.sand); r(-40, 0, 40, C.h, P.sand); r(C.w, 0, 40, C.h, P.sand);
    const g = 48, x0 = Math.floor(camX / g) * g, y0 = Math.floor(camY / g) * g;
    for (let y = y0; y < camY + vh + g; y += g) for (let x = x0; x < camX + vw + g; x += g) {
      if (x < 0 || y < 0 || x > C.w || y > C.h) continue;
      const h = Math.sin(x * 0.013 + y * 0.021) * 0.5 + 0.5;
      const off = Math.sin(t * 1.5 + x * 0.05 + y * 0.03) * 6;
      r(x + 8 + off, y + 12 + h * 18, 14, 2, h > 0.5 ? P.w1 : P.w2);
      // sun sparkles that blink on and off
      const sp = Math.sin(t * 3 + x * 0.7 + y * 1.3);
      if (sp > 0.93) { ctx.globalAlpha = (sp - 0.93) * 12; r(x + 30, y + 30, 3, 3, '#ffffff'); r(x + 29, y + 31, 5, 1, '#ffffff'); ctx.globalAlpha = 1; }
    }
    // palm trees on the beach (decoration)
    for (let i = 0; i < Math.ceil(C.w / 240); i++) { const px = 120 + i * 240, py = i % 2 ? C.h + 26 : -26; palm(px, py, 0.8); }
    // currents: lighter water with streaks flowing the way they push
    for (const c of C.currents) {
      ctx.save(); ctx.beginPath(); ctx.rect(c.x, c.y, c.w, c.h); ctx.clip();
      ctx.globalAlpha = 0.16; r(c.x, c.y, c.w, c.h, '#bfe9ff');
      const sp = Math.hypot(c.vx, c.vy) || 1, ux = c.vx / sp, uy = c.vy / sp, L = c.w + c.h;
      ctx.globalAlpha = 0.5; ctx.strokeStyle = '#e6f7ff'; ctx.lineWidth = 2;
      for (let k = 0; k < 26; k++) {
        const o = ((k * 97.3 + t * sp * 1.6) % L), q = (k * 0.618) % 1;
        const sx = uy === 0 ? c.x + o : c.x + q * c.w, sy = uy === 0 ? c.y + q * c.h : c.y + o;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + ux * 26, sy + uy * 26); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx + ux * 26, sy + uy * 26); ctx.lineTo(sx + ux * 20 - uy * 5, sy + uy * 20 + ux * 5); ctx.stroke();
      }
      ctx.restore();
    }
    // seaweed patches: swaying strands
    for (const [kx, ky, kr] of C.kelp) {
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#1d5a3a'; ctx.beginPath(); ctx.arc(kx, ky, kr, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      for (let k = 0; k < kr / 6; k++) {
        const a = k * 2.4, d = ((k * 37) % kr) * 0.9, sx = kx + Math.cos(a) * d, sy = ky + Math.sin(a) * d, sw = Math.sin(t * 2 + k) * 4;
        r(sx + sw * 0.3, sy - 8, 2, 4, '#3f9a4a'); r(sx + sw * 0.6, sy - 4, 2, 4, '#2f7d3c'); r(sx, sy, 2, 4, '#26663a');
      }
    }
    // islands: sand, grass, palm trees and a hut on the big ones
    for (const [ix, iy, ir] of C.islands) {
      ctx.fillStyle = '#ffffff66'; ctx.beginPath(); ctx.arc(ix, iy, ir + 8 + Math.sin(t * 2 + ix) * 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = P.sand; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4f9a3f'; ctx.beginPath(); ctx.arc(ix - ir * 0.08, iy - ir * 0.08, ir * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#63b04c'; ctx.beginPath(); ctx.arc(ix - ir * 0.25, iy - ir * 0.25, ir * 0.35, 0, Math.PI * 2); ctx.fill();
      if (ir >= 120) { r(ix + ir * 0.2 - 14, iy + ir * 0.15 - 10, 28, 20, '#8a5a32'); r(ix + ir * 0.2 - 18, iy + ir * 0.15 - 16, 36, 8, '#d8b15a'); r(ix + ir * 0.2 - 4, iy + ir * 0.15, 8, 10, '#3a2410'); }
      for (let k = 0; k < Math.round(ir / 35); k++) { const a = k * 2.2 + 0.5, d = ir * 0.5; palm(ix + Math.cos(a) * d, iy + Math.sin(a) * d, 1); }
    }
    // sea turtles paddling slow loops (coral reef)
    for (const tu of turtles) {
      const x = tu.cx + Math.cos(tu.a) * tu.rx, y = tu.cy + Math.sin(tu.a) * tu.ry, dir = Math.atan2(Math.cos(tu.a) * tu.ry * Math.sign(tu.s), -Math.sin(tu.a) * tu.rx * Math.sign(tu.s));
      ctx.save(); ctx.translate(x, y); ctx.rotate(dir); ctx.globalAlpha = 0.85;
      const fl = Math.sin(t * 4) * 3;
      r(4, -9 - fl, 6, 4, '#5b8f4e'); r(4, 5 + fl, 6, 4, '#5b8f4e'); r(-10, -6 + fl, 4, 3, '#5b8f4e'); r(-10, 3 - fl, 4, 3, '#5b8f4e');
      ctx.fillStyle = '#6a4b2a'; ctx.beginPath(); ctx.ellipse(0, 0, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
      r(-5, -3, 4, 3, '#8a6a3a'); r(1, -3, 4, 3, '#8a6a3a'); r(-2, 1, 4, 3, '#8a6a3a');
      r(10, -3, 6, 6, '#6f9f5e'); r(14, -2, 1, 1, '#111');
      ctx.restore();
    }
    // the lighthouse on its rocky island, with a sweeping beam
    if (LIGHTHOUSE) {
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
    if (whale) {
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
    for (const w of wake) { ctx.globalAlpha = Math.max(0, w.life) * (w.v ? 0.4 : 0.5); r(w.x - (w.v ? 2 : 3), w.y - 1, w.v ? 4 : 6, 2, '#ffffff'); }
    ctx.globalAlpha = 1;
    // rocks (coral heads on the reef)
    for (const [rx, ry, rr] of C.rocks) {
      ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.arc(rx, ry, rr + 4 + Math.sin(t * 2 + rx) * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = P.rock[0]; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = P.rock[1]; ctx.beginPath(); ctx.arc(rx - rr * 0.3, ry - rr * 0.3, rr * 0.5, 0, Math.PI * 2); ctx.fill();
      if (P.coral) for (let k = 0; k < 6; k++) { const a = k * 1.05 + rx; r(rx + Math.cos(a) * rr * 0.6 - 2, ry + Math.sin(a) * rr * 0.6 - 2, 4, 4, k % 2 ? '#ff8fb1' : '#fff0a8'); }
    }
    // boost rings: spinning gold rings with arrows (grey once used)
    C.boosts.forEach(([bx, by], i) => {
      const used = usedBoost.has(i), pulse = used ? 0 : Math.sin(t * 6 + i) * 3;
      ctx.lineWidth = 5; ctx.strokeStyle = used ? '#ffffff33' : '#ffd23f';
      ctx.beginPath(); ctx.arc(bx, by, 26 + pulse, 0, Math.PI * 2); ctx.stroke();
      if (!used) {
        ctx.lineWidth = 2; ctx.strokeStyle = '#fff6c2'; ctx.beginPath(); ctx.arc(bx, by, 26 + pulse, t * 3, t * 3 + 1.2); ctx.stroke();
        for (let k = -1; k <= 1; k++) { const ax = bx + k * 9 - 3 + ((t * 30) % 6); r(ax, by - 1, 6, 2, '#ffe14d'); r(ax + 3, by - 4, 2, 8, '#ffe14d'); }
      }
    });
    // gates: two buoys each; the next one glows, the finish is checkered
    C.gates.forEach(([gx, gy], i) => {
      const nxt = C.gates[i + 1] || C.gates[i - 1];
      const ang = Math.atan2(nxt[1] - gy, nxt[0] - gx) + (C.gates[i + 1] ? 0 : Math.PI);
      const px = -Math.sin(ang) * C.gateR, py = Math.cos(ang) * C.gateR;
      const done = i < gate, next = i === gate, fin = i === C.gates.length - 1;
      if (next) { ctx.strokeStyle = `rgba(255,225,77,${0.5 + Math.sin(t * 6) * 0.3})`; ctx.lineWidth = 3; ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.moveTo(gx - px, gy - py); ctx.lineTo(gx + px, gy + py); ctx.stroke(); ctx.setLineDash([]); }
      if (fin) for (let k = -6; k < 6; k++) r(gx + px * k / 6 - 3, gy + py * k / 6 - 3, 6, 6, (k & 1) ? '#ffffff' : '#111111');
      for (const s of [-1, 1]) {
        const bx = gx + px * s, by = gy + py * s, bob = Math.sin(t * 3 + i + s) * 1.5;
        ctx.fillStyle = done ? '#6a6a6a' : '#e53935'; ctx.beginPath(); ctx.arc(bx, by + bob, 8, 0, Math.PI * 2); ctx.fill();
        r(bx - 8, by - 2 + bob, 16, 4, done ? '#9a9a9a' : '#ffffff');
        if (next) { ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, by + bob, 11, 0, Math.PI * 2); ctx.stroke(); }
      }
      if (next || fin) painter.text(fin ? 'FINISH' : String(i + 1), gx, gy - C.gateR - 14, 10, fin ? '#ffffff' : '#ffe14d', true);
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
    // gate rings and fireworks
    for (const b of bursts) {
      const q = b.t / 1.2;
      ctx.globalAlpha = Math.max(0, 1 - q);
      if (b.fw) {
        for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, d = 20 + q * 140; r(b.x + Math.cos(a) * d - 2, b.y + Math.sin(a) * d - 2 + q * q * 40, 4, 4, b.c); }
      } else {
        ctx.strokeStyle = b.c; ctx.lineWidth = 4 * (1 - q) + 1; ctx.beginPath(); ctx.arc(b.x, b.y, 30 + q * 90, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // your ghost: where your best run was at this time
    if (ghost && phase !== 'count') {
      const f = raceT / GHOST_DT, i = Math.min(ghost.p.length - 1, Math.floor(f)), j = Math.min(ghost.p.length - 1, i + 1), u = Math.min(1, f - i);
      const [ax, ay, aa] = ghost.p[i], [bx, by, ba] = ghost.p[j];
      const gx = ax + (bx - ax) * u, gy = ay + (by - ay) * u;
      drawBoat(gx, gy, (aa + (ba - aa) * u) / 100, '#ffffff', 9, 9, true);
      ctx.globalAlpha = 0.7; painter.text('BEST', gx, gy - 24, 8, '#e6f4ff', true); ctx.globalAlpha = 1;
    }
    // other boats (ghosts see-through, live rivals solid) and yours
    for (const o of others.values()) {
      drawBoat(o.dx, o.dy, o.da, JERSEY_COLORS[o.s] || '#4fc3f7', 9, 9, !o.rival);
      ctx.globalAlpha = o.rival ? 1 : 0.6; painter.text(o.n, o.dx, o.dy - 24, 8, o.rival ? '#ffffff' : '#cfe8ff', true); ctx.globalAlpha = 1;
    }
    // your boat: a ripple ring, a soft shadow and a glow while boosting
    ctx.globalAlpha = 0.25; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(boat.x, boat.y, 22 + Math.sin(t * 4) * 2, 14 + Math.sin(t * 4) * 1.5, boat.a, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#00000055'; ctx.beginPath(); ctx.ellipse(boat.x + 3, boat.y + 4, 18, 8, boat.a, 0, Math.PI * 2); ctx.fill();
    if (boostT > 0) { ctx.globalAlpha = Math.min(0.6, boostT); ctx.fillStyle = '#ffe14d'; ctx.beginPath(); ctx.ellipse(boat.x, boat.y, 28, 16, boat.a, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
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
    // cloud shadows drifting over everything
    for (const c of clouds) { ctx.globalAlpha = 0.1; ctx.fillStyle = '#0a2440'; ctx.beginPath(); ctx.ellipse(c.x, c.y, c.r, c.r * 0.55, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(c.x + c.r * 0.5, c.y - c.r * 0.2, c.r * 0.6, c.r * 0.4, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    // arrow to the next gate when it's off screen
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // sunset: a warm glow over the whole screen
    if (P.tint) {
      const gr = ctx.createLinearGradient(0, 0, 0, cv.height);
      gr.addColorStop(0, 'rgba(255,140,60,0.28)'); gr.addColorStop(0.6, 'rgba(255,120,90,0.08)'); gr.addColorStop(1, 'rgba(120,40,120,0.18)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, cv.width, cv.height);
    }
    // boost: speed glow at the screen edges
    if (boostT > 0) { ctx.globalAlpha = Math.min(0.5, boostT * 0.4); ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 10 * dpr; ctx.strokeRect(0, 0, cv.width, cv.height); ctx.globalAlpha = 1; }
    // confetti after the finish
    for (const c of confetti) {
      ctx.save(); ctx.globalAlpha = Math.min(1, c.life); ctx.translate(c.x * cv.width, c.y * cv.height); ctx.rotate(c.r);
      ctx.fillStyle = c.c; ctx.fillRect(-4 * dpr, -2 * dpr, 8 * dpr, 4 * dpr); ctx.restore();
    }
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
    if (gate < C.gates.length) {
      const [gx, gy] = C.gates[gate];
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
    const mw = (cw < 560 ? 120 : 150) * dpr, mh = mw * C.h / C.w, mx = cv.width - mw - 10 * dpr, my = (cw < 560 ? 108 : 54) * dpr;
    const k = mw / C.w;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
    ctx.fillStyle = P.water + 'aa'; ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = '#e7c47a'; for (const [ix, iy, ir] of C.islands) { ctx.beginPath(); ctx.arc(mx + ix * k, my + iy * k, Math.max(2, ir * k), 0, Math.PI * 2); ctx.fill(); }
    C.boosts.forEach(([bx, by], i) => { if (!usedBoost.has(i)) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(mx + bx * k - 1.5 * dpr, my + by * k - 1.5 * dpr, 3 * dpr, 3 * dpr); } });
    if (ghost && phase !== 'count') { const gp = ghost.p[Math.min(ghost.p.length - 1, Math.floor(raceT / GHOST_DT))]; ctx.fillStyle = '#ffffffaa'; ctx.fillRect(mx + gp[0] * k - 2 * dpr, my + gp[1] * k - 2 * dpr, 4 * dpr, 4 * dpr); }
    C.gates.forEach(([gx, gy], i) => { ctx.fillStyle = i < gate ? '#777' : i === gate ? '#ffe14d' : '#e53935'; ctx.fillRect(mx + gx * k - 2 * dpr, my + gy * k - 2 * dpr, 4 * dpr, 4 * dpr); });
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
