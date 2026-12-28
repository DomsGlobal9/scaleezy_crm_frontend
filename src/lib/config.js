/**
 * Runtime configuration, in one place. VITE_* values are inlined at BUILD time, so a production
 * build without them is simply wrong; failing loudly names the reason instead of leaving forty
 * failed requests to be reverse-engineered. The localhost defaults are for development only.
 */
const configuredApiUrl = import.meta.env.VITE_API_URL;

if (!configuredApiUrl && import.meta.env.PROD) {
  const message = 'VITE_API_URL is not set. This build cannot reach the CRM service. Set it (with the /api/v1 path, no trailing slash) and rebuild.';
  console.error(`[config] ${message}`);
  throw new Error(message);
}

/**
 * Safari, and every browser on an iPhone or iPad, refuses a cookie set by another site (28 Dec). This app and its server are
 * on two sites, so there a right password was accepted, its cookie dropped, and the next call said "not signed in".
 *
 * Those browsers call the server through the app's own address: vercel.json passes /api/v1 on, and the cookie belongs to the
 * app's site. Everyone else keeps the direct, shorter way. Brave is known by name too; a private window is found out just
 * before signing in (lib/road.js) and remembered. With the app on the server's own domain this is false for all.
 */
const siteOf = (host) => host.split('.').slice(-2).join('.');
const anotherSite = (apiUrl, pageHost) => /^https?:/i.test(apiUrl) && siteOf(new URL(apiUrl).hostname) !== siteOf(pageHost);

/** The server's own address: where a password is sent, always (lib/signIn.js says why). */
export const DIRECT_API_URL = configuredApiUrl || 'http://localhost:4008/api/v1';
const OWN = '/api/v1', KEPT = 'scaleezy:own-address';
const foundOut = () => { try { return localStorage.getItem(KEPT) === '1'; } catch { return false; } };
/** Whether the way can be in doubt at all: a built app whose server is another site. */
export const mayNeedOwnAddress = import.meta.env.PROD && anotherSite(DIRECT_API_URL, window.location.hostname);
let base = mayNeedOwnAddress && (/^Apple/i.test(navigator.vendor ?? '') || 'brave' in navigator || foundOut()) ? OWN : DIRECT_API_URL;

/** Where the server is called now. Ask each time: signing in can change it. */
export const apiBase = () => base;
export const onOwnAddress = () => base === OWN;
export function takeOwnAddress() {
  base = OWN;
  try { localStorage.setItem(KEPT, '1'); } catch { /* found out again next time */ }
}

/** Where somebody who is not signed in goes: Inventory's sign-in sets the cookie both apps read. */
export const INVENTORY_URL = import.meta.env.VITE_INVENTORY_URL || 'http://localhost:5173';
