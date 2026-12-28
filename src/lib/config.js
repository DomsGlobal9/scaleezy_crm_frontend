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
 * app's site. Everyone else keeps the direct, shorter way. With the app on the server's own domain this is false for all.
 */
const siteOf = (host) => host.split('.').slice(-2).join('.');
export function throughOwnAddress(apiUrl, pageHost, vendor) {
  if (!/^https?:/i.test(apiUrl)) return false; // already the app's own address
  return /^Apple/i.test(vendor) && siteOf(new URL(apiUrl).hostname) !== siteOf(pageHost);
}

/** The server's own address: where a password is sent, always (lib/signIn.js says why). */
export const DIRECT_API_URL = configuredApiUrl || 'http://localhost:4008/api/v1';
export const OWN_ADDRESS = import.meta.env.PROD && throughOwnAddress(DIRECT_API_URL, window.location.hostname, navigator.vendor ?? '');
export const API_BASE_URL = OWN_ADDRESS ? '/api/v1' : DIRECT_API_URL;

/** Where somebody who is not signed in goes: Inventory's sign-in sets the cookie both apps read. */
export const INVENTORY_URL = import.meta.env.VITE_INVENTORY_URL || 'http://localhost:5173';
