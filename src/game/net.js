// Fewer Realtime messages. Every message counts twice or more (once sent, once per person who gets it)
// toward the Supabase plan, so the host only sends the game state when there is something new to see:
//  - a play is running: every LIVE_MS
//  - something else is still moving (players slowing down, a ball bouncing, the ball battle): every MOVE_MS
//  - something changed (new phase, a vote, the score, a picked player...): right away
//  - nothing is happening (waiting for the snap, menus, the final screen): every IDLE_MS, as a "still here"
// The clocks keep counting on the other screens in between (see runClocks).
export const LIVE_MS = 150;
export const MOVE_MS = 250;
export const IDLE_MS = 1000;
const MIN_MS = 60;   // never faster than this, even when things change

// Values that change by themselves while nothing happens: not worth a message
const TIMERS = new Set(['pt', 'c', 'pc', 'st', 'wd', 'p', 'b', 'aim', 't', 'gs']);

function signature(s) {
  return JSON.stringify(Object.keys(s).filter((k) => !TIMERS.has(k) && !(k === 'sp' && s.ph === 'live')).map((k) => {
    if (k === 'cel' && s.cel) return [s.cel.i, s.cel.s, s.cel.em];
    if (k === 'bt' && s.bt) return [s.bt.rec, s.bt.def, s.bt.t >= s.bt.cd, s.bt.t >= s.bt.cd + s.bt.len];
    return s[k];
  }));
}
const place = (s) => s.p.map((p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)},${p[4]},${p[5]}`).join(';')
  + `|${s.b.st},${s.b.c},${Math.round(s.b.x * 2)},${Math.round(s.b.y * 2)},${Math.round(s.b.h * 2)}|${s.bt ? `${s.bt.o},${s.bt.d}` : ''}`;

// One per sender: due(snapshot, now) says if it should go out now
export function createSendGate() {
  let at = -1e9, sig = '', pos = '';
  return {
    due(s, now) {
      const gap = now - at;
      if (gap < MIN_MS) return false;
      const sg = signature(s), ps = place(s);
      const wait = sg !== sig ? MIN_MS : s.ph === 'live' ? LIVE_MS : ps !== pos ? MOVE_MS : IDLE_MS;
      if (gap < wait - 8) return false;      // (8 ms: half a frame, so it doesn't slip to the next one)
      at = now; sig = sg; pos = ps;
      return true;
    },
  };
}

// Between updates, the guest and the watchers keep the timers of the last state counting
export function runClocks(s, dt) {
  if (!s || s.over) return;
  s.pt += dt;
  if (s.c > 0 && !s.cv && (s.ph === 'live' || (s.rc && (s.ph === 'dead' || s.ph === 'presnap')))) s.c = Math.max(0.1, s.c - dt);
  if (s.ph === 'presnap') {
    if (s.pcf == null) s.pcf = s.pc;
    s.pcf = Math.max(0, s.pcf - dt); s.pc = Math.ceil(s.pcf);
  }
  if (s.cel && s.cel.em) s.cel.t += dt;
  if (s.bt) s.bt.t += dt;
}
