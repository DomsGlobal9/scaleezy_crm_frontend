import { apiBase, mayNeedOwnAddress, onOwnAddress, takeOwnAddress } from './config';

/**
 * Will this browser keep the sign-in cookie? (28 Dec; the same as Inventory's lib/road.ts.) Asked when the password
 * is about to be typed, so that Sign in does not wait for it: the server sets a cookie, and is asked again whether it came back. If not, and the
 * app's own address does reach the server, that address is used from then on. No answer changes nothing: the sign-in says so.
 */
const kept = async (base) => {
  const ask = async () => {
    const res = await fetch(`${base}/auth/cookie-check`, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(3000) });
    return res.ok ? (await res.json()).kept === true : null;
  };
  try { return (await ask()) || (await ask()); } catch { return null; }
};

let asking = null, until = 0;
export function settleRoad() {
  // The answer of a minute ago still holds: typing the password and pressing Sign in ask once between them.
  if (!mayNeedOwnAddress || onOwnAddress() || (!asking && Date.now() < until)) return Promise.resolve();
  asking ??= (async () => {
    const direct = await kept(apiBase());
    if (direct === false && (await kept('/api/v1')) === true) takeOwnAddress();
    // No answer is not asked again at once either: Sign in does not wait for it twice.
    until = Date.now() + (direct === null ? 15_000 : 60_000);
  })().finally(() => { asking = null; });
  return asking;
}
/** The sign-in was not kept after all: the next one asks anew. */
export const askAgain = () => { until = 0; };
