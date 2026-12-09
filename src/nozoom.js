// Phones and iPads: stop double-taps from zooming the page or highlighting text.
// (The viewport tag and CSS do most of this; iPhone Safari needs these extra guards.)
const typing = (el) => !!(el && el.closest && el.closest('input, textarea, select, [contenteditable="true"]'));

// iPhone pinch-zoom gestures
['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) =>
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }));

// Two taps in a row: iPhone Safari zooms in even when zoom is turned off
let lastTap = 0;
document.addEventListener('touchend', (e) => {
  const now = Date.now();
  if (now - lastTap < 350 && e.changedTouches.length === 1 && !typing(e.target)) {
    e.preventDefault();
    // preventDefault also eats the click, so send it ourselves (fast taps on buttons still work)
    const t = e.target.closest && e.target.closest('button, a, [data-go], label, .tile');
    if (t && typeof t.click === 'function') t.click();
  }
  lastTap = now;
}, { passive: false });

// Double-click / long-press text selection (but typing in boxes still works)
document.addEventListener('dblclick', (e) => { if (!typing(e.target)) e.preventDefault(); });
document.addEventListener('selectstart', (e) => { if (!typing(e.target)) e.preventDefault(); });

