/**
 * The one screen between the Scaleezy apps (23 Dec, the owner: "too many checking messages"): the app's colour, its picture
 * and its name, moving without a stop from page to page. It is plain HTML in index.html, the same as Inventory's, there
 * before any code has loaded. Whatever page the person ends on takes it away.
 */
const ARRIVING = 'scaleezy:arriving';
export const showSplash = (app) => { if (!document.documentElement.matches('[data-opening]:not(.opening-done)')) window.scaleezySplash?.show(app, true); };
export const hideSplash = () => window.scaleezySplash?.hide();

/*
 * Lifted only from a finished page (23 Dec, the owner: "flickering too many times"; the same as Inventory's): it used to lift
 * with the frame of the page, and the lists, counts and cards then came in one by one. Finished: for a moment no answer on
 * its way (lib/api.js counts them) and nothing on the page still loading. Never longer than MOST.
 */
let waiting = 0;
export const callBegan = () => { waiting += 1; };
export const callEnded = () => { waiting = Math.max(0, waiting - 1); };
const MOST = 3500, LOADING = '#root [aria-busy="true"], #root .animate-spin';
export function hideSplashWhenReady() {
  const html = document.documentElement, from = performance.now();
  let quiet = 0;
  const look = () => {
    if (!html.matches('[data-opening]:not(.opening-done)')) return;
    quiet = waiting || document.querySelector(LOADING) ? 0 : quiet + 1;
    if (quiet > 3 || performance.now() - from > MOST) hideSplash();
    else setTimeout(look, 40);
  };
  look();
}
/** The next page of this tab is still the same journey: it starts with the screen up (index.html reads this once). */
export const keepSplash = (app) => { try { sessionStorage.setItem(ARRIVING, app); } catch { /* private window: a plain load */ } };
