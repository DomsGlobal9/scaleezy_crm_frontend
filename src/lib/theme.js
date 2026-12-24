import { flushSync } from 'react-dom';

/**
 * Light or dark. CRM opens in light, as Inventory does (the owner, 24 Dec); dark is for whoever presses the button.
 * Only a press is kept. The older key ('scale_easy_theme') was written on every visit whether or not anybody had
 * chosen, so it says nothing about what a person wants and is not read any more.
 * index.html does the same before the first paint: keep the key and the two bar colours the same there.
 */
const KEY = 'crm_theme';
const BAR = { light: '#fafafa', dark: '#000000' };
/** How long the new colours take to spread across the screen; the same as in Inventory. */
const WIPE_MS = 600;

export const currentTheme = () => (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

let wanted = null; // what the last press asked for: two quick presses must end where they began
let wipe = null; // the spreading that is running now, if any

/**
 * Someone pressed the button: remember it, and let the new colours spread out in a circle from that button, as
 * Inventory does (the owner, 25 Dec). The browser photographs the page before and after and uncovers the "after" picture.
 * A browser that cannot, or a device set to less motion, simply switches.
 */
export function switchTheme(button, show) {
  const root = document.documentElement;
  const next = (wanted ?? currentTheme()) === 'dark' ? 'light' : 'dark';
  wanted = next;
  try { localStorage.setItem(KEY, next); } catch { /* private window: it lasts until the page is closed */ }
  const apply = () => {
    root.setAttribute('data-theme', next);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[next]);
    flushSync(() => show(next)); // the "after" picture is taken the moment this returns
  };
  if (typeof document.startViewTransition !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return; }

  const box = button.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
  const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)); // the furthest corner
  root.classList.add('theme-wipe');
  const mine = document.startViewTransition(apply);
  wipe = mine;
  mine.ready.then(() => root.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
    { duration: WIPE_MS, easing: 'cubic-bezier(.65, 0, .35, 1)', pseudoElement: '::view-transition-new(root)' }
  )).catch(() => { /* the switch itself has happened; only the spreading was skipped */ });
  // While the circle grows the browser gives every press to the page as a whole, so nobody's button would hear it.
  // Such a press ends the circle at once and goes to what is under the finger.
  const pressed = e => {
    if (e.target !== root) return;
    mine.skipTransition();
    mine.finished.then(() => {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('a, button, input, select, textarea, label, summary');
      el?.focus({ preventScroll: true });
      el?.click();
    });
  };
  document.addEventListener('click', pressed);
  // A second press starts its own circle and ends this one: only the last may take the class away.
  mine.finished.finally(() => {
    document.removeEventListener('click', pressed);
    if (wipe === mine) { wipe = null; root.classList.remove('theme-wipe'); }
  });
}
