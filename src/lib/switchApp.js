import { INVENTORY_URL } from './config';
import { newSecret, sha256 } from './secret';
import { showSplash } from './splash';

/**
 * Going from one Scaleezy app to another without typing the password again (23 Dec, Inventory's PLAN-one-login.md; the
 * same words and rules as Inventory's lib/switchApp.js).
 *
 * The app being opened starts it: its /open page makes a secret, keeps it in this tab, and asks the other app's /connect
 * page for a ticket that only works with that secret. So a link made by somebody else opens nothing. The addresses are
 * settings of this build, never read from a link.
 */
const clean = (v) => String(v ?? '').trim().replace(/\/+$/, '');
export const INVENTORY_APP = clean(INVENTORY_URL);
export const POS_APP = clean(import.meta.env.VITE_POS_APP_URL ?? 'https://pos.scaleezy.com');

export const APP_INFO = {
  inventory: { name: 'Inventory', line: 'Products, stock and orders', short: 'Your stock' },
  crm: { name: 'CRM', line: 'Customers, follow-ups and offers', short: 'Your customers' },
  pos: { name: 'POS', line: 'Billing, with its own login', short: 'Billing counter' }
};

/** The apps this person may open, as the server says. None listed (a Boutique sign-in, an older Inventory): no switching. */
export const appsOf = (user) => (Array.isArray(user?.apps) ? user.apps.filter(a => Object.hasOwn(APP_INFO, a)) : []);

/** A page inside CRM, or null: never another site's address however it is written, and never these two pages themselves. */
export const ownPath = (p) => (typeof p === 'string' && /^\/(?![/\\])/.test(p) && !/[\\\s]/.test(p) && p.length < 500 && !/^\/(open|connect)([/?#]|$)/.test(p) ? p : null);

/*
 * The POS does not run on phones: a phone opening it gets only a notice. The same test as the till's own isPhone()
 * (pos frontend PhoneGate.jsx): a touch screen whose short side is under 600 px, measured on the screen, not the window.
 */
export function isPhone() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen?.width ?? Infinity, window.screen?.height ?? Infinity) < 600;
}

const KEEP = 'scaleezy:opening';
export const SECRET = /^[A-Za-z0-9_-]{43}$/;

/** Who is asking, so a shared counter never lands on somebody else's sign-in. Not a secret, and proves nothing by itself. */
export async function whoIs(user) {
  if (!user?.clientId || !user?.id) return null;
  return [...await sha256(`${user.clientId}:${user.id}`)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

/*
 * The quick way into Inventory: it was already opened (or opened CRM) in this browser BY THIS SIGN-IN, so it opens straight
 * away with no ticket. The two then share one sign-in and "Sign out" ends both. Forgotten at every sign-in and sign-out: an
 * Inventory left open from an earlier sign-in must be replaced, never reused, or it would stay open on a shared counter.
 */
const JOINED = 'scaleezy:inventory-joined';
export const joinedInventory = (userId) => { try { if (userId) localStorage.setItem(JOINED, userId); } catch { /* private window: always the long way */ } };
export const forgetInventory = () => { try { localStorage.removeItem(JOINED); } catch { /* the same */ } };
const isJoined = (userId) => { try { return !!userId && localStorage.getItem(JOINED) === userId; } catch { return false; } };
/** Open Inventory, under the moving screen. */
export async function openInventory(user) {
  showSplash('inventory');
  const who = isJoined(user?.id) ? await whoIs(user).catch(() => null) : null;
  window.location.assign(`${INVENTORY_APP}/open${who ? `?soft=1&who=${who}` : ''}`);
}

const NOTHING_KEPT = 'This browser keeps nothing for this page, so CRM cannot open. Allow cookies for this page in the browser’s settings, or open CRM in another browser.';
/** CRM's /open: make the secret and go to ask Inventory, where the person is signed in. */
export async function askForCrm(next, again = false) {
  const { verifier, challenge } = await newSecret();
  // The secret must still be here when Inventory sends the person back: a browser that keeps nothing cannot switch, and is told why.
  try { sessionStorage.setItem(KEEP, JSON.stringify({ verifier, next: ownPath(next), again })); } catch { throw new Error(NOTHING_KEPT); }
  window.location.replace(`${INVENTORY_APP}/connect?app=crm&c=${challenge}`);
}
/** The secret kept for the ticket that just came back, once. */
export function keptSecret() {
  try { const k = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null'); sessionStorage.removeItem(KEEP); return k; } catch { return null; }
}
