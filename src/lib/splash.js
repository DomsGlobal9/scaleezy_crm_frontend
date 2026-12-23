/**
 * The one screen between the Scaleezy apps (23 Dec, the owner: "too many checking messages"): the app's colour, its picture
 * and its name, moving without a stop from page to page. It is plain HTML in index.html, the same as Inventory's, there
 * before any code has loaded. Whatever page the person ends on takes it away.
 */
const ARRIVING = 'scaleezy:arriving';
export const showSplash = (app) => { if (!document.documentElement.matches('[data-opening]:not(.opening-done)')) window.scaleezySplash?.show(app, true); };
export const hideSplash = () => window.scaleezySplash?.hide();
/** The next page of this tab is still the same journey: it starts with the screen up (index.html reads this once). */
export const keepSplash = (app) => { try { sessionStorage.setItem(ARRIVING, app); } catch { /* private window: a plain load */ } };
