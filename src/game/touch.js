// On-screen controls for phones and iPads: a thumb joystick on the left to run,
// and buttons on the right for sprint, dive/jump, switching defenders and snapping.
// They press the same keys and send the same actions as the keyboard does.

export const isTouchDevice = () =>
  (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;

const DEAD = 0.35; // how far the stick has to move before you run that way

export function mountTouchControls(host, input, getSnap, getMe) {
  const el = document.createElement('div');
  el.className = 'touch-controls';
  el.innerHTML = `
    <div class="stick" aria-label="Joystick: drag to run">
      <div class="stick-knob"></div>
    </div>
    <div class="jukes hidden" aria-label="Jukes">
      <button type="button" class="jbtn j-up" data-juke="up" title="Hurdle">HURDLE</button>
      <button type="button" class="jbtn j-left" data-juke="left" title="Spin left">SPIN</button>
      <button type="button" class="jbtn j-right" data-juke="right" title="Spin right">SPIN</button>
      <button type="button" class="jbtn j-down" data-juke="down" title="Slide">SLIDE</button>
    </div>
    <div class="tbtns">
      <button type="button" class="tbtn t-switch hidden" data-act="cycle">SWITCH</button>
      <button type="button" class="tbtn t-snap hidden" data-act="snap">SNAP</button>
      <button type="button" class="tbtn t-dive" data-act="e">DIVE</button>
      <button type="button" class="tbtn t-sprint" data-hold="sh">SPRINT</button>
    </div>`;
  host.appendChild(el);

  const stick = el.querySelector('.stick');
  const knob = el.querySelector('.stick-knob');
  let stickId = null;

  const setStick = (dx, dy) => {
    knob.style.transform = `translate(${dx * 50}%, ${dy * 50}%)`;
    input.setKeys({ w: dy < -DEAD, s: dy > DEAD, a: dx < -DEAD, d: dx > DEAD });
  };
  const stickMove = (e) => {
    const r = stick.getBoundingClientRect();
    const rad = r.width / 2;
    let dx = (e.clientX - (r.left + rad)) / rad;
    let dy = (e.clientY - (r.top + rad)) / rad;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    setStick(dx, dy);
  };
  const stickDown = (e) => {
    e.preventDefault();
    stickId = e.pointerId;
    try { stick.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    stick.classList.add('on');
    stickMove(e);
  };
  const stickUp = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    stick.classList.remove('on');
    setStick(0, 0);
  };
  stick.addEventListener('pointerdown', stickDown);
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) stickMove(e); });
  stick.addEventListener('pointerup', stickUp);
  stick.addEventListener('pointercancel', stickUp);
  stick.addEventListener('lostpointercapture', stickUp);

  // Tap buttons send one action; SPRINT is held down
  el.querySelectorAll('.tbtn').forEach((b) => {
    const hold = b.dataset.hold;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.classList.add('down');
      if (hold) { try { b.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } input.setKeys({ [hold]: true }); }
      else input.push({ type: b.dataset.act });
    });
    const release = () => { b.classList.remove('down'); if (hold) input.setKeys({ [hold]: false }); };
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  el.querySelectorAll('.jbtn').forEach((b) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('down'); input.push({ type: 'juke', v: b.dataset.juke }); });
    const up = () => b.classList.remove('down');
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  const jk = el.querySelector('.jukes');

  const sw = el.querySelector('.t-switch');
  const sn = el.querySelector('.t-snap');
  const dv = el.querySelector('.t-dive');
  let last = '';
  function update() {
    const s = getSnap();
    const me = getMe();
    if (!s) return;
    const offense = s.o === me;
    const inAir = s.b && s.b.st === 'air';
    // Juke buttons only while your team carries the ball (not the QB in the pocket before the snap)
    const carrying = !!(s.b && s.b.st === 'held' && s.ph !== 'presnap' && (s.b.c < 7) === offense && s.b.c !== 0);
    const chasing = !!(offense && s.ret && s.ph === 'live');   // your pass got picked: chase the returner
    const key = `${offense}|${s.ph}|${inAir}|${carrying}|${chasing}`;
    if (key === last) return;
    last = key;
    const passInAir = offense && inAir && s.ph === 'live' && !s.ko && !s.ret && !s.dr; // Q mid-throw: take over the receiver
    sw.classList.toggle('hidden', (offense && !chasing && !passInAir) || !!s.dr);
    el.querySelector('.t-sprint').classList.remove('hidden');
    sn.classList.toggle('hidden', !(offense && s.ph === 'presnap'));
    dv.textContent = inAir ? 'JUMP' : 'DIVE';
    jk.classList.toggle('hidden', !carrying);
  }

  return {
    update,
    destroy() { input.setKeys({ w: false, a: false, s: false, d: false, sh: false }); el.remove(); },
  };
}
