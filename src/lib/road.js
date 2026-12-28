import { apiBase, mayNeedOwnAddress, onOwnAddress, takeOwnAddress } from './config';

/**
 * Will this browser keep the sign-in cookie? (28 Dec; the same as Inventory's lib/road.ts.) Asked just before a sign-in, so
 * nobody goes the long way without need: the server sets a cookie, and is asked again whether it came back. If not, and the
 * app's own address does reach the server, that address is used from then on. No answer changes nothing: the sign-in says so.
 */
const kept = async (base) => {
  const ask = async () => {
    const res = await fetch(`${base}/auth/cookie-check`, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(6000) });
    return res.ok ? (await res.json()).kept === true : null;
  };
  try { return (await ask()) || (await ask()); } catch { return null; }
};

let asking = null;
export function settleRoad() {
  if (!mayNeedOwnAddress || onOwnAddress()) return Promise.resolve();
  asking ??= (async () => {
    if ((await kept(apiBase())) === false && (await kept('/api/v1')) === true) takeOwnAddress();
  })().finally(() => { asking = null; });
  return asking;
}
