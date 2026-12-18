// Sound: every sound and the music are made in code with the Web Audio API (no audio files).
// Browsers only allow sound after the first click or key press, so everything waits for that.
//   sound.music('menu' | null)   menu playlist on/off (10 songs, src/music.js)
//   sound.song() / skip() / songs   now playing, skip to the next song, the list (Settings favorite)
//   songChip()                   menu chip: song name + skip button
//   sound.click()                menu button click
//   gameSounds()                 { update(snap, me), stop() }: turns game snapshots into sounds + crowd
//   soundButton()                speaker button that mutes / unmutes everything

import { SONGS } from './music.js';

const KEY = 'sbr_audio';
const prefs = (() => {
  try { return { on: true, music: 0.5, sfx: 0.8, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) { return { on: true, music: 0.5, sfx: 0.8 }; }
})();
const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (_) { /* ignore */ } };

let ac = null;          // AudioContext
let master, musicBus, sfxBus, crowdBus, noiseBuf, nesBuf;
const waves = {}; // 8-bit pulse waves (12.5% and 25% duty): cleaner than a plain square
let wantMusic = null;   // what should be playing once sound is allowed
const listeners = new Set();

function init() {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  master = ac.createGain();
  // a gentle limiter so a big touchdown roar never clips
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -10; comp.ratio.value = 6; comp.attack.value = 0.005; comp.release.value = 0.2;
  master.connect(comp).connect(ac.destination);
  musicBus = ac.createGain(); musicBus.connect(master);
  sfxBus = ac.createGain(); sfxBus.connect(master);
  crowdBus = ac.createGain(); crowdBus.connect(sfxBus);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // NES-style noise: random +1/-1 held for a few samples (crunchy, not hissy)
  nesBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const n = nesBuf.getChannelData(0);
  for (let i = 0, v = 1; i < n.length; i++) { if (i % 6 === 0) v = Math.random() < 0.5 ? -1 : 1; n[i] = v * 0.8; }
  for (const [k, duty] of [['p12', 0.125], ['p25', 0.25]]) {
    const N = 48, re = new Float32Array(N), im = new Float32Array(N);
    for (let h = 1; h < N; h++) re[h] = (2 / (h * Math.PI)) * Math.sin(h * Math.PI * duty);
    waves[k] = ac.createPeriodicWave(re, im);
  }
  applyPrefs();
  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) ac.suspend().catch(() => {}); else ac.resume().catch(() => {});
  });
  return ac;
}
function applyPrefs() {
  if (!ac) return;
  const t = ac.currentTime;
  master.gain.setTargetAtTime(prefs.on ? 1 : 0, t, 0.02);
  musicBus.gain.setTargetAtTime(prefs.music * 0.55, t, 0.05);
  sfxBus.gain.setTargetAtTime(prefs.sfx, t, 0.05);
}
const ready = () => !!ac && ac.state === 'running' && prefs.on;

// First click / key / touch: turn sound on
function unlock() {
  if (!init()) return;
  if (ac.state !== 'running') ac.resume().then(() => { if (wantMusic) startMusic(wantMusic); }).catch(() => {});
  else if (wantMusic && !seq) startMusic(wantMusic);
}
['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.addEventListener(e, unlock, { capture: true, passive: true }));

// ---------------------------------------------------------------- building blocks
function env(g, t, a, peak, hold, rel) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
}
function tone(type, f0, f1, t, dur, vol, bus = sfxBus, a = 0.004) {
  const o = ac.createOscillator(), g = ac.createGain();
  if (waves[type]) o.setPeriodicWave(waves[type]); else o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, a, vol, 0, dur);
  o.connect(g).connect(bus);
  o.start(t); o.stop(t + a + dur + 0.05);
  return o;
}
function noise(t, dur, vol, { type = 'lowpass', f = 1000, f1 = null, q = 0.7, bus = sfxBus, a = 0.003, buf = null, rate = 1, rate1 = null } = {}) {
  const src = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buf === 'nes' ? nesBuf : noiseBuf; src.loop = true;
  src.playbackRate.setValueAtTime(rate, t);
  if (rate1) src.playbackRate.exponentialRampToValueAtTime(rate1, t + dur);
  flt.type = type; flt.frequency.setValueAtTime(f, t); flt.Q.value = q;
  if (f1) flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, a, vol, 0, dur);
  src.connect(flt).connect(g).connect(bus);
  src.start(t, Math.random()); src.stop(t + a + dur + 0.05);
}
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// ---------------------------------------------------------------- music: the menu playlist (src/music.js)
// 10 original songs. Shuffle plays them all in a random order (a new order each round), one after the other;
// a favorite (Settings) loops one song. The ⏭ chip on the menu skips. Coming back from a game starts the next song.
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
function parseLead(str) {
  return str.replace(/\|/g, ' ').trim().split(/\s+/).map((t) => {
    if (t === '.') return 0;
    if (t === '-') return -1;
    const m = /^([a-g])(#|b)?(\d)$/.exec(t);
    return m ? 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : 0;
  });
}
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6] };
function parseChord(s) {
  const m = /^([A-G])(#|b)?(.*)$/.exec(s);
  const pc = (NOTE[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  return { pc, iv: QUAL[m[3]] || QUAL[''] };
}
const compiled = SONGS.map((s) => ({
  ...s,
  secs: Object.fromEntries(Object.entries(s.sections).map(([k, v]) => {
    const chords = v.chords.map(parseChord), lead = parseLead(v.lead);
    while (lead.length < chords.length * 8) lead.push(0);
    return [k, { chords, lead }];
  })),
}));

let seq = null;            // setInterval id while a song is playing
let leadBus, echoSend, echoDelay;
let order = [], orderAt = -1, curSong = null, played = false;
const songListeners = new Set();
const notifySong = () => songListeners.forEach((f) => f());
function nextIndex() {
  const fav = compiled.findIndex((s) => s.id === prefs.song);
  if (fav >= 0) return fav;
  if (++orderAt >= order.length) {
    const last = order[order.length - 1];
    order = compiled.map((_, i) => i).sort(() => Math.random() - 0.5);
    if (order.length > 1 && order[0] === last) order.push(order.shift()); // no repeat across rounds
    orderAt = 0;
  }
  return order[orderAt];
}
function pickSong() { curSong = compiled[nextIndex()]; notifySong(); }
curSong = compiled[nextIndex()]; // shown on the menu before sound is allowed

function leadNote(song, n, t, dur) {
  const v = song.vol || 0.07;
  switch (song.lead) {
    case 'bell':
      tone('sine', midi(n), null, t, Math.max(dur, 0.6), v * 1.3, leadBus, 0.003);
      tone('sine', midi(n) * 2, null, t, 0.25, v * 0.45, leadBus, 0.002);
      break;
    case 'sine': tone('sine', midi(n), null, t, dur * 0.95, v * 1.2, leadBus, 0.02); tone('triangle', midi(n), null, t, dur * 0.6, v * 0.5, leadBus, 0.01); break;
    case 'triangle': tone('triangle', midi(n), null, t, dur * 0.9, v * 1.6, leadBus, 0.006); break;
    default:
      tone(song.lead === 'square' ? 'square' : song.lead, midi(n), null, t, dur * 0.85, v, leadBus, 0.005);
      if (song.chorus) tone(song.lead === 'square' ? 'square' : song.lead, midi(n) * 1.004, null, t, dur * 0.6, v * 0.35, leadBus, 0.005);
  }
}
function holdLen(arr, i, end) { let n = 1; while (i + n < end && arr[i + n] === -1) n++; return n; }

function startMusic(name) {
  stopMusic();
  if (!ac || name !== 'menu') return;
  if (!leadBus) {
    leadBus = ac.createGain(); leadBus.connect(musicBus);
    echoSend = ac.createGain(); echoDelay = ac.createDelay(1.5);
    const fb = ac.createGain(); fb.gain.value = 0.35;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    leadBus.connect(echoSend).connect(echoDelay).connect(lp).connect(musicBus);
    lp.connect(fb).connect(echoDelay);
  }
  if (played) pickSong(); // a song that was cut off (game, skip) gives way to the next one
  played = true;
  let song = curSong, sec = 0, step = 0, songStart = ac.currentTime + 0.1, next = songStart, gapUntil = 0;
  const setup = () => {
    const six = 60 / song.bpm / 4;
    echoSend.gain.setValueAtTime(song.echo || 0, ac.currentTime);
    echoDelay.delayTime.setValueAtTime(six * 3, ac.currentTime);
  };
  setup();
  const tick = () => {
    if (!ac) return;
    const horizon = ac.currentTime + 0.2;
    while (next < horizon) {
      if (gapUntil) { // between songs
        if (next < gapUntil) { next = gapUntil; continue; }
        gapUntil = 0; pickSong(); song = curSong; sec = 0; step = 0; songStart = next; setup();
      }
      const six = 60 / song.bpm / 4;
      const S = song.secs[song.order[sec]];
      const bars = S.chords.length;
      const bar = Math.floor(step / 16), pos = step % 16;
      const ch = S.chords[bar];
      const sw = song.swing || 0;
      const t = next + (pos % 4 === 2 ? sw * six * 2 : pos % 2 ? sw * six : 0);
      // lead (8th notes)
      if (pos % 2 === 0) {
        const k = step / 2, n = S.lead[k];
        if (n > 0) leadNote(song, n, t, holdLen(S.lead, k, bars * 8) * six * 2);
      }
      // bass
      const bc = song.bass[pos];
      if (bc && bc !== '.' && bc !== '-') {
        const root = 36 + ch.pc - (ch.pc > 7 ? 12 : 0);
        const off = { r: 0, o: 12, 3: ch.iv[1], 5: ch.iv[2], 7: ch.iv[3] || 10, 6: 9 }[bc] || 0;
        let len = 1; while (pos + len < 16 && song.bass[pos + len] === '-') len++;
        tone('triangle', midi(root + off), null, t, len * six * 0.9, 0.16, musicBus, 0.004);
      }
      // arpeggio
      if (song.arp && song.arp[pos] !== '.') {
        const i = +song.arp[pos], iv = ch.iv;
        const n = 60 + ch.pc + iv[i % iv.length] + 12 * Math.floor(i / iv.length);
        tone('p12', midi(n + (n < 64 ? 12 : 0)), null, t, six * 0.8, 0.025, musicBus, 0.003);
      }
      // pad: soft chord at the start of each bar
      if (song.pad && pos === 0) {
        for (const iv of ch.iv.slice(0, 3)) tone('triangle', midi(60 + ch.pc + iv - (ch.pc > 6 ? 12 : 0)), null, t, six * 15, 0.03, musicBus, 0.15);
      }
      // drums
      const d = song.drums, hit = (p) => (p[pos] === 'x' ? 1 : p[pos] === 'o' ? 0.45 : 0);
      let h;
      if ((h = hit(d.k))) tone('sine', 140, 45, t, 0.12, 0.3 * h, musicBus);
      if ((h = hit(d.s))) noise(t, 0.09, 0.08 * h, { type: 'highpass', f: 1800, bus: musicBus });
      if ((h = hit(d.h))) noise(t, 0.025, 0.025 * h, { type: 'highpass', f: 7000, bus: musicBus });
      step++; next += six;
      if (step >= bars * 16) { // end of a section
        step = 0; sec = (sec + 1) % song.order.length;
        if (next - songStart >= (song.len || 80) && sec === 0) {
          tone('triangle', midi(48 + ch.pc), null, next, 1.2, 0.14, musicBus, 0.004); // final note
          gapUntil = next + 2.2;
        }
      }
    }
  };
  tick();
  seq = setInterval(tick, 40);
}
function stopMusic() { if (seq) { clearInterval(seq); seq = null; } }

// short music cues
function jingle(notes, len, vol = 0.09, type = 'square') {
  if (!ready()) return;
  let t = ac.currentTime + 0.02;
  for (const n of notes) {
    if (n) { tone(type, midi(n), null, t, len * 0.9, vol); tone('triangle', midi(n - 12), null, t, len * 0.9, vol * 1.4); }
    t += len;
  }
}

// ---------------------------------------------------------------- crowd
let crowd = null; // { src, flt, flt2, g, lfo, base }
function crowdStart() {
  if (!ac || crowd) return;
  const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const flt = ac.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 700; flt.Q.value = 0.6;
  const flt2 = ac.createBiquadFilter(); flt2.type = 'lowpass'; flt2.frequency.value = 2200;
  const g = ac.createGain(); g.gain.value = 0.0001;
  // slow random swell so it sounds like many people, not static
  const lfo = ac.createOscillator(), lg = ac.createGain();
  lfo.frequency.value = 0.37; lg.gain.value = 0.012;
  lfo.connect(lg).connect(g.gain);
  src.connect(flt).connect(flt2).connect(g).connect(crowdBus);
  src.start(); lfo.start();
  crowd = { src, flt, flt2, g, lfo, base: 0.045 };
  g.gain.setTargetAtTime(crowd.base, ac.currentTime, 0.8);
}
function crowdStop() {
  if (!crowd) return;
  const c = crowd; crowd = null;
  c.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.3);
  setTimeout(() => { try { c.src.stop(); c.lfo.stop(); } catch (_) { /* already stopped */ } }, 1500);
}
// The crowd swells to `level`, holds, then settles back down
function crowdSwell(level, hold = 0.6, fall = 1.5, bright = 1) {
  if (!crowd || !ac) return;
  const t = ac.currentTime, g = crowd.g.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(Math.max(g.value, 0.0001), t);
  g.linearRampToValueAtTime(level, t + 0.25);
  g.setValueAtTime(level, t + 0.25 + hold);
  g.setTargetAtTime(crowd.base, t + 0.25 + hold, fall / 3);
  crowd.flt.frequency.cancelScheduledValues(t);
  crowd.flt.frequency.setTargetAtTime(700 * bright, t, 0.1);
  crowd.flt.frequency.setTargetAtTime(700, t + 0.25 + hold, fall / 3);
}
// fans yelling "WOOO": a few voices sliding up
function woos(n, t0, vol = 0.03) {
  for (let i = 0; i < n; i++) {
    const t = t0 + Math.random() * 2.2, f = 260 + Math.random() * 380;
    const o = ac.createOscillator(), flt = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.5, t + 0.25); o.frequency.linearRampToValueAtTime(f * 1.3, t + 0.7);
    flt.type = 'bandpass'; flt.frequency.value = 900; flt.Q.value = 3;
    env(g, t, 0.06, vol, 0.3, 0.4);
    o.connect(flt).connect(g).connect(crowdBus);
    o.start(t); o.stop(t + 0.9);
  }
}
// clapping: lots of tiny noise ticks
function applause(t0, dur, vol = 0.05) {
  const n = Math.floor(dur * 60);
  for (let i = 0; i < n; i++) {
    const t = t0 + Math.random() * dur * (0.4 + 0.6 * Math.random());
    noise(t, 0.012 + Math.random() * 0.01, vol * (0.4 + Math.random() * 0.6), { type: 'bandpass', f: 1200 + Math.random() * 1800, q: 1.2, bus: crowdBus, a: 0.001 });
  }
}

// ---------------------------------------------------------------- sound effects
const sfx = {
  click() { if (!ready()) return; const t = ac.currentTime; tone('p12', 2600, 2200, t, 0.018, 0.06); noise(t, 0.01, 0.03, { type: 'highpass', f: 5000 }); },
  blip(f = 880) { if (!ready()) return; tone('triangle', f, f * 1.5, ac.currentTime, 0.05, 0.08); },
  // snap: a short low "hut" blip
  hut() { if (!ready()) return; const t = ac.currentTime; tone('p25', 220, 150, t, 0.07, 0.07); },
  // tackle: a crunchy 8-bit noise hit with a dropping kick drum under it
  tackle(big) {
    if (!ready()) return;
    const t = ac.currentTime;
    tone('triangle', big ? 190 : 160, 45, t, big ? 0.2 : 0.13, big ? 0.5 : 0.38);
    noise(t, big ? 0.2 : 0.12, big ? 0.32 : 0.22, { buf: 'nes', rate: big ? 0.55 : 0.8, rate1: 0.25, f: 4000, type: 'lowpass' });
    if (big) { tone('p25', 110, 55, t + 0.01, 0.1, 0.08); crowdSwell(0.12, 0.2, 1, 1.1); }
  },
  // throw: a quick rising "fwip"
  throw() { if (!ready()) return; const t = ac.currentTime; tone('p12', 300, 1300, t, 0.12, 0.05); noise(t, 0.1, 0.04, { buf: 'nes', rate: 1.4, type: 'highpass', f: 2000 }); },
  // kick: a punchy thump + leather "tok"
  kick() {
    if (!ready()) return;
    const t = ac.currentTime;
    tone('triangle', 220, 50, t, 0.16, 0.55);
    tone('p25', 880, 440, t, 0.04, 0.06);
    noise(t, 0.05, 0.18, { buf: 'nes', rate: 1.2, type: 'highpass', f: 1500 });
    crowdSwell(0.1, 0.3, 1.2);
  },
  // catch: two bright rising notes
  catch() { if (!ready()) return; const t = ac.currentTime; tone('p12', midi(84), null, t, 0.06, 0.07); tone('p12', midi(91), null, t + 0.065, 0.12, 0.07); crowdSwell(0.1, 0.2, 1, 1.05); },
  // incomplete: a falling "bwomp" and the crowd groans
  incomplete() {
    if (!ready()) return;
    const t = ac.currentTime;
    tone('p25', midi(64), midi(58), t, 0.12, 0.05); tone('p25', midi(57), midi(50), t + 0.13, 0.2, 0.05);
    if (crowd) { crowd.flt.frequency.setTargetAtTime(450, t, 0.1); crowd.flt.frequency.setTargetAtTime(700, t + 0.8, 0.4); crowdSwell(0.08, 0.3, 1, 0.7); }
  },
  fumble() { if (!ready()) return; const t = ac.currentTime; crowdSwell(0.16, 0.5, 1.5, 1.2); tone('p25', midi(76), midi(64), t, 0.08, 0.05); tone('p25', midi(76), midi(64), t + 0.1, 0.08, 0.05); },
  // referee whistle: an 8-bit trill, "tweet-TWEEEET"
  whistle() {
    if (!ready()) return;
    const t = ac.currentTime;
    const blow = (t0, d, vol) => {
      const o = ac.createOscillator(), g = ac.createGain(), flt = ac.createBiquadFilter();
      o.setPeriodicWave(waves.p25);
      o.frequency.setValueAtTime(2050, t0);
      // fast trill between two notes, like the pea rattling in a whistle
      const l = ac.createOscillator(), lg = ac.createGain();
      l.type = 'square'; l.frequency.value = 26; lg.gain.value = 140;
      l.connect(lg).connect(o.frequency);
      flt.type = 'lowpass'; flt.frequency.value = 5200;
      env(g, t0, 0.012, vol, d, 0.05);
      o.connect(flt).connect(g).connect(sfxBus);
      o.start(t0); l.start(t0); o.stop(t0 + d + 0.12); l.stop(t0 + d + 0.12);
    };
    blow(t, 0.07, 0.035); blow(t + 0.13, 0.32, 0.045);
  },
  // stadium horn: a big honking chord of pulse waves, short then long
  horn(t0) {
    const blast = (t, d) => {
      for (const [f, w] of [[155.6, 'p25'], [196, 'p25'], [233.1, 'p12'], [311.1, 'p12']]) {
        const o = ac.createOscillator(), g = ac.createGain(), flt = ac.createBiquadFilter();
        o.setPeriodicWave(waves[w]);
        o.frequency.setValueAtTime(f * 0.9, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
        o.detune.setValueAtTime((Math.random() - 0.5) * 14, t);
        flt.type = 'lowpass'; flt.frequency.value = 3200; flt.Q.value = 1.5;
        env(g, t, 0.02, 0.06, d, 0.12);
        // a little honk pulse in the volume, like a real air horn
        const l = ac.createOscillator(), lg = ac.createGain();
        l.frequency.value = 11; lg.gain.value = 0.012;
        l.connect(lg).connect(g.gain);
        o.connect(flt).connect(g).connect(sfxBus);
        o.start(t); l.start(t); o.stop(t + d + 0.25); l.stop(t + d + 0.25);
      }
    };
    blast(t0, 0.22); blast(t0 + 0.38, 1.0);
  },
  // TOUCHDOWN: horn + the crowd goes wild (much louder when it's your team)
  touchdown(mine) {
    if (!ready()) return;
    const t = ac.currentTime;
    sfx.horn(t);
    crowdSwell(mine ? 0.55 : 0.28, mine ? 3.2 : 1.6, 3.5, mine ? 1.5 : 1.2);
    applause(t + 0.3, mine ? 4 : 2.5, mine ? 0.07 : 0.045);
    woos(mine ? 9 : 4, t + 0.2, mine ? 0.035 : 0.025);
    if (mine) jingle([72, 76, 79, 84, 0, 79, 84], 0.11, 0.06);
  },
  score(mine, pts) { // field goal, extra point, 2-point try, safety
    if (!ready()) return;
    const t = ac.currentTime;
    crowdSwell(mine ? (pts >= 3 ? 0.32 : 0.22) : 0.14, pts >= 3 ? 1.4 : 0.8, 2, 1.25);
    applause(t + 0.1, pts >= 3 ? 2.2 : 1.4, mine ? 0.05 : 0.03);
    if (mine && pts >= 3) woos(4, t, 0.03);
  },
  turnover() { if (!ready()) return; crowdSwell(0.3, 1, 2, 1.3); applause(ac.currentTime, 1.5, 0.04); },
  halftime() { jingle([67, 72, 76, 72, 79, 0, 84], 0.13); },
  win() { jingle([72, 76, 79, 84, 0, 84, 86, 88], 0.12, 0.08); if (ready()) { crowdSwell(0.4, 2, 3, 1.4); applause(ac.currentTime, 3, 0.06); } },
  lose() { jingle([67, 65, 64, 62, 60, 0, 48], 0.16, 0.07, 'triangle'); },
};

// ---------------------------------------------------------------- public API
export const sound = {
  get prefs() { return { ...prefs }; },
  set(p) {
    const favChanged = 'song' in p && p.song !== prefs.song;
    Object.assign(prefs, p); savePrefs(); applyPrefs(); listeners.forEach((f) => f());
    if (favChanged) { orderAt = order.length; sound.skip(); return; } // start the favorite (or a shuffle) now
    if (prefs.on && wantMusic && ac && ac.state === 'running' && !seq) startMusic(wantMusic);
  },
  songs: SONGS.map(({ id, name }) => ({ id, name })),
  song() { return curSong ? { id: curSong.id, name: curSong.name } : null; },
  onSong(f) { songListeners.add(f); return () => songListeners.delete(f); },
  skip() {
    if (wantMusic && ac && ac.state === 'running') { played = true; startMusic(wantMusic); }
    else { pickSong(); played = false; }
  },
  toggle() { sound.set({ on: !prefs.on }); },
  music(name) {
    if (wantMusic === name) return;
    wantMusic = name;
    if (!name) { stopMusic(); return; }
    if (ac && ac.state === 'running') startMusic(name);
  },
  click: () => sfx.click(),
  blip: (f) => sfx.blip(f),
  reward: () => sfx.score(true, 3),
};

// Game sounds from snapshots (works the same for the host, the guest and spectators)
// Training (Pocket Presence): ring hits ding, the crowd goes quiet in the slow-motion moment,
// a heartbeat thumps in the all-out blitz and you hear breathing in sudden death
let beatAt = 0, breathAt = 0, muffled = false;
function drillSounds(s, p, now) {
  const d = s.dr, pd = p.dr || {};
  if (d.sc > (pd.sc || 0)) jingle(d.sc - (pd.sc || 0) >= 3 ? [76, 79, 84, 88] : [79, 84], 0.07, 0.07);
  if (s.over && !p.over) jingle([72, 76, 79, 84], 0.12, 0.08);
  const fx = d.fx || 0, live = s.ph === 'live';
  if (crowd) {
    const want = fx > 0.05;
    if (want !== muffled) {
      muffled = want;
      crowd.flt2.frequency.setTargetAtTime(want ? 320 : 2200, now, 0.08);
      crowd.g.gain.setTargetAtTime(want ? crowd.base * (d.m === 'sd' ? 0.15 : 0.35) : crowd.base, now, 0.1);
    }
  }
  if (d.m === 'blitz' && live && (d.pr > 45 || fx > 0)) {
    const gap = fx > 0 ? 0.42 : 0.62;
    if (now - beatAt > gap) {
      beatAt = now;
      tone('sine', 70, 40, now, 0.12, 0.22); tone('sine', 62, 38, now + 0.16, 0.1, 0.16);
    }
  }
  if (d.m === 'sd' && fx > 0.2 && now - breathAt > 0.9) {
    breathAt = now;
    noise(now, 0.55, 0.05, { type: 'bandpass', f: 900, q: 0.8, a: 0.2 });
  }
}

export function gameSounds() {
  let prev = null, lastHit = 0, started = false;
  return {
    update(s, me) {
      if (!s) return;
      if (!started && ac) { crowdStart(); started = true; }
      if (!prev) { prev = s; return; }
      const p = prev; prev = s;
      if (!ready()) return;
      const now = ac.currentTime;
      // points
      for (const side of ['A', 'B']) {
        const d = (s.s[side] || 0) - (p.s[side] || 0);
        if (d <= 0) continue;
        const mine = me === side || me === 'S';
        if (d >= 6) sfx.touchdown(mine); else sfx.score(mine, d);
      }
      // snap, whistle, halftime, final
      if (p.ph === 'presnap' && s.ph === 'live') sfx.hut();
      if (p.ph === 'live' && s.ph === 'dead') sfx.whistle();
      if (p.ph !== 'halftime' && s.ph === 'halftime') sfx.halftime();
      if (p.ph !== 'final' && s.ph === 'final' && (me === 'A' || me === 'B')) {
        const them = me === 'A' ? 'B' : 'A';
        if (s.s[me] > s.s[them]) sfx.win(); else if (s.s[me] < s.s[them]) sfx.lose();
      }
      // the ball
      const pb = p.b, b = s.b;
      if (pb.st !== b.st) {
        if (b.st === 'air' && (pb.st === 'tee' || pb.st === 'onside' || p.ph === 'kick' || s.ko)) sfx.kick();
        else if (b.st === 'air' && pb.st === 'held') sfx.throw();
        else if (pb.st === 'air' && b.st === 'held') sfx.catch();
        else if (pb.st === 'air' && (b.st === 'bounce' || b.st === 'dead' || b.st === 'roll') && !s.ko && p.ph !== 'kick') sfx.incomplete();
        else if (pb.st === 'held' && b.st === 'loose') sfx.fumble();
      }
      if (s.dr) drillSounds(s, p, now);
      if (s.m && s.m !== p.m && /INTERCEPTED|RECOVER|TURNOVER ON DOWNS|BLOCKED|KICK RETURN/.test(s.m)) sfx.turnover();
      if (s.m && s.m !== p.m && /FIRST DOWN|BROKEN TACKLE|SPIN MOVE|HURDLE!/.test(s.m) && !/BAD/.test(s.m)) crowdSwell(0.14, 0.4, 1.2, 1.15);
      // tackles: someone just started falling
      if (now - lastHit > 0.2) {
        let fell = false, big = false;
        for (let i = 0; i < s.p.length; i++) {
          if (s.p[i][5] === 3 && p.p[i] && p.p[i][5] !== 3) fell = true;
          if (p.p[i] && p.p[i][5] === 1) big = true; // someone was diving
        }
        if (fell) { lastHit = now; sfx.tackle(big || /SACK/.test(s.m || '')); }
      }
    },
    stop() { crowdStop(); prev = null; muffled = false; },
  };
}

// Menu chip: ♪ SONG NAME + ⏭ skip
export function songChip() {
  const el = document.createElement('div');
  el.className = 'song-chip';
  el.innerHTML = '<span class="song-name" title="Now playing"></span><button type="button" class="song-skip" title="Next song" aria-label="Next song">⏭</button>';
  const name = el.querySelector('.song-name');
  const paint = () => {
    if (!el.isConnected && el.dataset.mounted) { songListeners.delete(paint); listeners.delete(paint); return; }
    el.dataset.mounted = '1';
    const s = sound.song();
    name.textContent = s ? '♪ ' + s.name : '';
    el.classList.toggle('off', !prefs.on || prefs.music <= 0);
  };
  paint();
  songListeners.add(paint); listeners.add(paint);
  el.querySelector('.song-skip').addEventListener('click', (e) => { e.stopPropagation(); unlock(); sound.skip(); });
  return el;
}

// Speaker button (next to the fullscreen button)
export function soundButton(cls = 'btn small ghost') {
  const b = document.createElement('button');
  b.className = `${cls} snd-btn`;
  b.type = 'button';
  const paint = () => { if (!b.isConnected && b.dataset.mounted) { listeners.delete(paint); return; } b.dataset.mounted = '1'; b.textContent = prefs.on ? '🔊' : '🔇'; b.title = prefs.on ? 'Sound on (click to mute)' : 'Sound off (click to turn on)'; };
  paint();
  listeners.add(paint);
  b.addEventListener('click', (e) => { e.stopPropagation(); sound.toggle(); unlock(); });
  return b;
}
