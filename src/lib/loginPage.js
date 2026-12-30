import { newSecret } from './secret';
import { ownPath, SECRET } from './switchApp';

/**
 * One login page for all Scaleezy apps, on the website (30 Dec; Inventory's PLAN-one-login-page.md). Somebody not signed in
 * goes there and comes back to /open with a code, good once, for a minute, and only with the secret this tab keeps. So the
 * website never holds a sign-in, a copied link opens nothing, and the page the person wanted stays in here.
 *
 * CRM's own sign-in page (pages/SignIn) is still the way in on every other address (this computer, previews), at /signin,
 * and wherever the website does not answer or the browser keeps nothing: nobody is ever left without a way in.
 */
export const LOGIN_PAGE = import.meta.env.VITE_LOGIN_PAGE_URL ?? (window.location.hostname === 'crm.scaleezy.com' ? 'https://www.scaleezy.com/login' : '');
/** CRM's own page by its address, for whoever cannot use the other one. */
export const OWN_PAGE = '/signin';

const KEEP = 'scaleezy:signing-in', ANSWER_MS = 3000;
const CONNECT = /^\/connect\?app=inventory&c=[A-Za-z0-9_-]{43}$/;
/** Where to go on: a page of CRM, or another app asking for this sign-in. Never the sign-in page itself. */
const goOnTo = (p) => (typeof p === 'string' && CONNECT.test(p) ? p : p === OWN_PAGE ? null : ownPath(p));

const kept = () => { try { const k = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null'); return SECRET.test(k?.verifier ?? '') ? k : null; } catch { return null; } };

/** Does the website answer? Its own picture is asked for: an error page is not a picture, and says no at once. */
const answers = () => new Promise(done => {
  const img = new Image(), end = (ok) => { clearTimeout(timer); img.onload = img.onerror = null; done(ok); };
  const timer = setTimeout(() => end(false), ANSWER_MS);
  img.onload = () => end(true);
  img.onerror = () => end(false);
  img.src = `${new URL(LOGIN_PAGE).origin}/favicon.png?up=${Date.now()}`;
});

/** Go to the login page. False: it cannot be used now, and CRM's own page is to be shown. Asked twice at once, it goes once. */
let going = null;
export const goToLoginPage = (next, options) => (going ??= go(next, options).finally(() => { going = null; }));
async function go(next, { back = false } = {}) {
  if (!LOGIN_PAGE) return false;
  try {
    // Gone there before and come back with the Back button: the same secret, so an answer already on its way still fits.
    const secret = kept()?.challenge ? kept() : await newSecret();
    sessionStorage.setItem(KEEP, JSON.stringify({ verifier: secret.verifier, challenge: secret.challenge, next: goOnTo(next) }));
    if (!await answers()) return false;
    const to = `${LOGIN_PAGE}?app=crm&c=${secret.challenge}`;
    // From a page of its own (the signed-out card) Back comes back to it; from one nobody stops at, Back skips it.
    if (back) window.location.assign(to); else window.location.replace(to);
    return true;
  } catch { return false; } // a browser that keeps nothing
}

/** The secret for the code that just came back, once, and where the person was going. */
export function takeSignIn() {
  const k = kept();
  try { sessionStorage.removeItem(KEEP); } catch { /* nothing was kept */ }
  return k ? { verifier: k.verifier, next: goOnTo(k.next) } : null;
}
