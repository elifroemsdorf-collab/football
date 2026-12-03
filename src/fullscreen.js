// Fullscreen button for computers, Android, and iPad.
// iPhone Safari doesn't allow web pages to go fullscreen, so there the button explains
// how to add the game to the Home Screen, which opens it without Safari's bars.

const doc = document;
const el = () => doc.documentElement;
const isFull = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
const canFull = () => !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
const standalone = () =>
  (window.matchMedia && window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) || navigator.standalone === true;
const isIPhone = () => /iPhone|iPod/.test(navigator.userAgent);

async function enter() {
  const e = el();
  try {
    if (e.requestFullscreen) await e.requestFullscreen({ navigationUI: 'hide' });
    else if (e.webkitRequestFullscreen) e.webkitRequestFullscreen();
    // Phones: keep it sideways while playing (Android Chrome supports this)
    if (screen.orientation && screen.orientation.lock && doc.querySelector('.game-wrap.touch')) {
      screen.orientation.lock('landscape').catch(() => {});
    }
  } catch (_) { /* the browser said no; nothing else to do */ }
}
function leave() {
  if (doc.exitFullscreen) doc.exitFullscreen().catch(() => {});
  else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
}

export function toggleFullscreen() {
  if (isFull()) return leave();
  if (canFull()) return enter();
  showHomeScreenTip();
}

function showHomeScreenTip() {
  if (doc.querySelector('.fs-tip')) return;
  const tip = doc.createElement('div');
  tip.className = 'duel-pop fs-tip';
  tip.innerHTML = `
    <div class="duel-card">
      <div class="duel-title">FULL SCREEN</div>
      <p class="small">${isIPhone() ? 'IPHONES DON\'T LET WEBSITES GO FULL SCREEN.' : 'THIS BROWSER DOESN\'T LET WEBSITES GO FULL SCREEN.'}</p>
      <p class="small">TO PLAY WITHOUT THE BROWSER BARS:<br>1. TAP THE <b>SHARE</b> BUTTON <span aria-hidden="true">⬆</span><br>2. TAP <b>ADD TO HOME SCREEN</b><br>3. OPEN SUPERBOWL RIVALS FROM YOUR HOME SCREEN</p>
      <div class="row"><button type="button" class="btn ok-btn">GOT IT</button></div>
    </div>`;
  doc.body.appendChild(tip);
  tip.querySelector('.ok-btn').onclick = () => tip.remove();
  tip.addEventListener('click', (e) => { if (e.target === tip) tip.remove(); });
}

/** A FULLSCREEN / EXIT FULLSCREEN button that keeps its label up to date. Hidden when already running as a home-screen app. */
export function fullscreenButton(cls = 'btn small ghost') {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = `${cls} fs-btn`;
  const label = () => {
    const on = isFull();
    b.innerHTML = `<span class="fs-icon" aria-hidden="true">${on ? '⤡' : '⛶'}</span> ${on ? 'EXIT FULL' : 'FULLSCREEN'}`;
    b.title = on ? 'Exit fullscreen' : 'Fullscreen (hide tabs and browser bars)';
  };
  label();
  b.addEventListener('click', (e) => { e.stopPropagation(); toggleFullscreen(); b.blur(); });
  const onChange = () => { if (b.isConnected) label(); else { doc.removeEventListener('fullscreenchange', onChange); doc.removeEventListener('webkitfullscreenchange', onChange); } };
  doc.addEventListener('fullscreenchange', onChange);
  doc.addEventListener('webkitfullscreenchange', onChange);
  if (standalone() && !canFull()) b.classList.add('hidden'); // already "fullscreen" as a home-screen app
  return b;
}
