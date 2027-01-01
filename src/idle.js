// A tab nobody has looked at for 5 minutes drops its live connections (online list, chat) and gets them
// back the moment you return. Forgotten tabs used to keep receiving, and counting, every live message.
const SLEEP_MS = 5 * 60 * 1000;

export function whenForgotten(onSleep, onWake) {
  let asleep = false, t = null;
  const check = () => {
    clearTimeout(t); t = null;
    if (document.hidden) { if (!asleep) t = setTimeout(() => { asleep = true; onSleep(); }, SLEEP_MS); }
    else if (asleep) { asleep = false; onWake(); }
  };
  document.addEventListener('visibilitychange', check);
  check();
  return () => { clearTimeout(t); document.removeEventListener('visibilitychange', check); };
}
