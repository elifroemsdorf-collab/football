// New-player tutorial. Part 1: a practice game vs the Easy bot with a coach card that teaches every
// control (it waits for you to try each one, and pauses the game while you read). Part 2: a tour of
// the main menu that points at every button. SKIP TUTORIAL is always there.
// Progress is kept per account in localStorage: 'start' (show the welcome), 'menu' (menu tour left).

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'sbr-tutorial';

function readAll() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) { return {}; } }
export function tutorialStage(uid) { return uid ? readAll()[uid] || null : null; }
export function setTutorialStage(uid, stage) {
  if (!uid) return;
  const all = readAll();
  if (stage) all[uid] = stage; else delete all[uid];
  localStorage.setItem(KEY, JSON.stringify(all));
}

// ------------------------------------------------------------------ part 1: the coach (in game)
/**
 * Returns the hooks startMatch() uses (opts.tutorial): paused(), see(intents, keys, snap),
 * update(snap) and destroy(). Call mount(stageEl) once the game is on screen.
 * cb.onSkip()  = leave the tutorial for good. cb.onMenuTour() = go to the menu tour now.
 */
export function createCoach({ touch = false, onSkip, onMenuTour }) {
  const T = (desk, tap) => (touch ? tap : desk);
  const offPre = (s) => s && s.ph === 'presnap' && s.o === 'A' && !s.cv;
  const it = (type) => (its) => its.some((i) => i.type === type);
  const steps = [
    { info: true, title: 'WELCOME TO PRACTICE!', text: `THIS IS A REAL GAME VS THE EASY BOT, SO NOTHING HERE COUNTS. I'LL SHOW YOU EVERYTHING YOU CAN DO. THE GAME PAUSES WHILE YOU READ CARDS LIKE THIS ONE.` },
    { info: true, title: 'COIN TOSS + KICKS', text: `FIRST, CALL THE COIN TOSS. ON EVERY KICK (KICKOFFS, PUNTS, FIELD GOALS) A MARKER SLIDES ACROSS THE KICK BAR: ${T('CLICK', 'TAP')} WHEN IT'S IN THE GREEN FOR A GREAT KICK.` },
    { when: offPre, wait: 'WAITING FOR YOUR OFFENSE...', title: 'CHANGE THE PLAY', text: `BEFORE THE SNAP, PRESS ${T('R (OR THE NEW PLAY BUTTON)', 'THE NEW PLAY BUTTON')} TO GET DIFFERENT ROUTES FOR YOUR RECEIVERS. YOU GET A FEW EACH DRIVE. TRY IT!`, done: it('newplay') },
    { when: offPre, wait: 'WAITING FOR YOUR OFFENSE...', title: 'RUN THE BALL', text: `${T('CLICK', 'TAP')} YOUR RUNNING BACK (RIGHT BEHIND THE QB) TO HAND HIM THE BALL, THEN RUN WITH ${T('W A S D OR THE ARROW KEYS', 'THE JOYSTICK')}. TRY A RUN!`, done: it('handoff') },
    { when: (s) => s && s.ph === 'live' && s.o === 'A', wait: 'WAITING FOR YOUR NEXT PLAY...', title: 'SPRINT', text: `HOLD ${T('SHIFT', 'THE SPRINT BUTTON')} WHILE YOU RUN TO GO FASTER. SPRINTING USES STAMINA, SO SAVE IT FOR WHEN YOU BREAK FREE. ${T('PRESS E', 'TAP DIVE')} TO DIVE FOR EXTRA YARDS.`, done: (its, k) => k.sh && (k.w || k.a || k.s || k.d) },
    { when: offPre, wait: 'WAITING FOR YOUR OFFENSE...', title: 'PASS THE BALL', text: `${T('CLICK AND DRAG', 'DRAG')} BACK ANYWHERE ON THE FIELD LIKE A SLINGSHOT: PULL FARTHER FOR MORE POWER, MOVE UP OR DOWN TO AIM, AND LET GO TO THROW. AVOID RECEIVERS WITH A RED "DOUBLE COVERED" TAG: THOSE PASSES ARE USUALLY KNOCKED DOWN OR INTERCEPTED.`, done: it('throw') },
    { when: (s) => s && s.rc && s.to && s.to.A > 0 && ['dead', 'presnap', 'fourth'].includes(s.ph), wait: 'WAITING FOR THE CLOCK TO RUN BETWEEN PLAYS...', title: 'CALL A TIMEOUT', text: `PRESS ${T('T (OR THE TIMEOUT BUTTON)', 'THE TIMEOUT BUTTON')} TO STOP THE CLOCK BETWEEN PLAYS. YOU ONLY GET A FEW EACH HALF, SO SAVE THEM FOR THE END OF A CLOSE GAME. TRY ONE NOW!`, done: it('timeout') },
    { info: true, title: 'TWO-POINT CONVERSIONS', text: `AFTER A TOUCHDOWN (6 POINTS) YOU PICK: EXTRA POINT (AN EASY KICK FOR 1) OR GO FOR 2: ONE MORE PLAY FROM CLOSE. SCORE AGAIN AND YOU GET 2 POINTS, BUT IF YOU'RE STOPPED YOU GET NOTHING.` },
    { info: true, title: 'FUMBLES + INTERCEPTIONS', text: `A BIG HIT CAN KNOCK THE BALL LOOSE (A FUMBLE): RUN OVER IT TO GRAB IT. A PASS THE DEFENSE CATCHES IS AN INTERCEPTION. EITHER WAY THE TEAM THAT GETS IT CAN RUN IT BACK, EVEN FOR A TOUCHDOWN! ${T('PRESS E', 'TAP JUMP')} WHILE A PASS IS IN THE AIR TO JUMP FOR IT.` },
    { info: true, title: 'ONSIDE KICKS', text: `IN THE 2ND HALF, AFTER YOU SCORE, YOU CAN TRY AN ONSIDE KICK INSTEAD OF A NORMAL KICKOFF: A SHORT KICK YOU MIGHT GET BACK (ABOUT 1 IN 20). IF IT WORKS YOU KEEP THE BALL; IF NOT, THEY GET IT WHERE IT STOPS. A POWER BAR SETS HOW FAR IT GOES: IT MUST GO 10 YARDS.` },
    { float: true, when: (s) => offPre(s) && !!s.fg, wait: 'WAITING UNTIL YOU\'RE CLOSE ENOUGH TO KICK...', title: 'KICK A FIELD GOAL', text: `YOU'RE IN RANGE! BEFORE THE SNAP, ON ANY DOWN, PRESS ${T('THE FIELD GOAL BUTTON (OR G)', 'THE FIELD GOAL BUTTON')} TO KICK FOR 3 POINTS. ${T('CLICK', 'TAP')} WHEN THE MARKER IS IN THE GREEN. ON 4TH DOWN YOU'LL ALSO GET TO CHOOSE GO FOR IT, PUNT OR KICK.`, done: it('fgnow') },
    { float: true, when: (s) => s && s.o === 'B' && ['presnap', 'live'].includes(s.ph) && !s.ko, wait: 'WAITING FOR YOU TO PLAY DEFENSE...', title: 'PLAY DEFENSE', text: `ON DEFENSE YOU CONTROL ONE DEFENDER. PRESS ${T('Q', 'SWITCH')} TO SWITCH TO ANOTHER ONE, LIKE THE ONE CLOSEST TO THE BALL. RUN INTO THE BALL CARRIER TO TACKLE, AND ${T('PRESS E', 'TAP DIVE')} TO DIVE AT HIM. TRY SWITCHING!`, done: it('cycle') },
    { final: true, title: "YOU'RE READY!", text: `THAT'S EVERYTHING YOU DO IN A GAME. ${T('KNEEL (F) RUNS OUT THE CLOCK WHEN YOU\'RE WINNING. ', '')}FINISH THIS GAME FOR PRACTICE, OR GO SEE WHAT EVERYTHING ON THE MENU DOES. (AFTER THIS GAME THE MENU TOUR STARTS BY ITSELF.)` },
  ];
  const done = steps.map(() => false);
  let el = null, cur = -1, shownKey = '', nice = 0, finished = false, snapNow = null;
  // Cards wait for the weather wheel + vote to finish so they never hold those up
  const calm = (s) => !s || !['live', 'kick', 'battle', 'weather', 'wx_vote', 'fum_vote', 'celebrate'].includes(s.ph);

  function pick(s) {
    if (finished) return -1;
    const first = done.indexOf(false);
    if (first < 0) return -1;
    // A "float" step jumps ahead the moment it can be done (defense, being in field goal range)
    if (!steps[first].info && !steps[first].final) {
      for (let i = 0; i < steps.length; i++) if (!done[i] && steps[i].float && steps[i].when(s)) return i;
    }
    return first;
  }
  const isPaused = () => {
    if (!el || finished || cur < 0) return false;
    const st = steps[cur];
    // Only pause while a reading card is actually on screen (never during the wheel or a play)
    return (st.info || st.final) && !nice && calm(snapNow);
  };

  function render() {
    if (!el) return;
    const s = snapNow;
    cur = pick(s);
    if (cur < 0) { el.classList.add('hidden'); return; }
    const st = steps[cur];
    // Reading cards only show between plays (they pause the game)
    const hold = (st.info || st.final) && !calm(s);
    const waiting = !st.info && !st.final && !st.when(s);
    const key = `${cur}|${hold}|${waiting}|${nice}`;
    if (key === shownKey) return;
    shownKey = key;
    if (hold) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const n = steps.filter((x) => !x.final).length;
    el.innerHTML = `
      <div class="coach-top"><span class="coach-n">TUTORIAL${st.final ? '' : ` · ${Math.min(cur + 1, n)}/${n}`}</span>
        <button type="button" class="coach-skip">SKIP TUTORIAL</button></div>
      <h3>${esc(st.title)}</h3>
      ${nice ? '<p class="coach-nice">NICE! ✓</p>' : `<p>${esc(st.text)}</p>`}
      ${waiting && !nice ? `<p class="coach-wait">${esc(st.wait || 'WAITING...')}</p>` : ''}
      <div class="coach-btns">${st.final
        ? '<button type="button" class="btn small c-finish">FINISH THIS GAME</button><button type="button" class="btn small alt c-menu">MENU TUTORIAL</button>'
        : nice ? '' : st.info ? '<button type="button" class="btn small c-next">NEXT</button>'
          : '<button type="button" class="btn small ghost c-next">SKIP THIS STEP</button>'}</div>`;
    const stop = (b) => b && b.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.querySelectorAll('button').forEach(stop);
    el.querySelector('.coach-skip').onclick = () => onSkip && onSkip();
    const next = el.querySelector('.c-next');
    if (next) next.onclick = () => { done[cur] = true; shownKey = ''; render(); };
    const fin = el.querySelector('.c-finish');
    if (fin) fin.onclick = () => { finished = true; el.classList.add('hidden'); };
    const menu = el.querySelector('.c-menu');
    if (menu) menu.onclick = () => onMenuTour && onMenuTour();
  }

  return {
    mount(stage) {
      el = document.createElement('div');
      el.className = 'coach';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Tutorial');
      stage.appendChild(el);
      render();
    },
    paused: isPaused,
    // The player's inputs this frame: tick off the step they just did
    see(intents, keys, snap) {
      if (finished || cur < 0 || nice) return;
      const st = steps[cur];
      if (st.info || st.final || !st.done) return;
      if (st.done(intents || [], keys || {}, snap)) {
        const i = cur;
        nice = 1; shownKey = ''; render();
        setTimeout(() => { done[i] = true; nice = 0; shownKey = ''; render(); }, 1300);
      }
    },
    update(snap) { snapNow = snap; render(); },
    isFinished: () => finished,
    destroy() { if (el) el.remove(); el = null; },
  };
}

// ------------------------------------------------------------------ part 2: the menu tour
/**
 * Walks through steps [{ sel, title, text }]: dims the screen, outlines the element and explains it.
 * Steps whose element isn't on screen are skipped. A step without sel is a centered card.
 */
export function runMenuTour(allSteps, { onDone }) {
  const steps = allSteps.filter((s) => !s.sel || document.querySelector(s.sel));
  let i = 0;
  const wrap = document.createElement('div');
  wrap.className = 'tour';
  wrap.innerHTML = '<div class="tour-hole hidden"></div><div class="tour-card" role="dialog" aria-modal="true" aria-label="Menu tutorial"></div>';
  document.body.appendChild(wrap);
  const hole = wrap.querySelector('.tour-hole');
  const card = wrap.querySelector('.tour-card');
  const end = () => { window.removeEventListener('resize', place); document.removeEventListener('keydown', onKey); wrap.remove(); onDone && onDone(); };
  const onKey = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'Escape') end();
  };
  function go(d) { i += d; if (i >= steps.length) return end(); if (i < 0) i = 0; show(); }
  function place() {
    const st = steps[i];
    const target = st.sel && document.querySelector(st.sel);
    if (!target) {
      hole.classList.add('hidden');
      wrap.classList.add('dim');
      card.style.left = '50%'; card.style.top = '50%'; card.style.transform = 'translate(-50%, -50%)';
      return;
    }
    wrap.classList.remove('dim');
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = target.getBoundingClientRect(), pad = 6;
    hole.classList.remove('hidden');
    Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    // Card goes below the element if there's room, otherwise above; kept on screen
    const cw = Math.min(360, window.innerWidth - 24), ch = card.offsetHeight || 180;
    let top = r.bottom + 14;
    if (top + ch > window.innerHeight - 8) top = Math.max(8, r.top - ch - 14);
    const left = Math.max(12, Math.min(window.innerWidth - cw - 12, r.left + r.width / 2 - cw / 2));
    Object.assign(card.style, { left: `${left}px`, top: `${top}px`, transform: 'none', width: `${cw}px` });
  }
  function show() {
    const st = steps[i];
    card.innerHTML = `
      <div class="coach-top"><span class="coach-n">MENU TUTORIAL · ${i + 1}/${steps.length}</span>
        <button type="button" class="coach-skip">SKIP TUTORIAL</button></div>
      <h3>${esc(st.title)}</h3>
      ${st.text.split('\n').map((p) => `<p>${esc(p)}</p>`).join('')}
      <div class="coach-btns">
        ${i > 0 ? '<button type="button" class="btn small ghost t-back">BACK</button>' : ''}
        <button type="button" class="btn small t-next">${i === steps.length - 1 ? "LET'S PLAY!" : 'NEXT'}</button>
      </div>`;
    card.querySelector('.coach-skip').onclick = end;
    card.querySelector('.t-next').onclick = () => go(1);
    const back = card.querySelector('.t-back');
    if (back) back.onclick = () => go(-1);
    place();
    requestAnimationFrame(place); // again once the card has its real height
    card.querySelector('.t-next').focus();
  }
  window.addEventListener('resize', place);
  document.addEventListener('keydown', onKey);
  show();
  return { stop: () => { window.removeEventListener('resize', place); document.removeEventListener('keydown', onKey); wrap.remove(); } };
}
