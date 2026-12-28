import { useEffect, useRef, useState } from 'react';
import { DoorOpen, Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import CrmLogo from '../components/CrmLogo';
import SignIn from './SignIn';
import { askForCrm, INVENTORY_APP, joinedInventory, keptSecret, ownPath, SECRET, whoIs } from '../lib/switchApp';
import { hideSplash, keepSplash, showSplash } from '../lib/splash';
import { settleRoad } from '../lib/road';

/**
 * The two pages between the apps (23 Dec; lib/switchApp.js says how it works). Nobody stops here: the moving screen
 * (lib/splash.js) covers them, and only when it did not work do they show, saying plainly what to do.
 */
function Door({ title, error, children }) {
  useEffect(() => { if (error) hideSplash(); }, [error]);
  return (
    <div className="ad-page">
      <main className="ad-card" aria-busy={!error}>
        <CrmLogo height={34} />
        {error ? <>
          <DoorOpen size={26} aria-hidden="true" className="ad-icon" />
          <h1>{title}</h1>
          <p role="alert" data-testid="door-error">{error}</p>
          <div className="ad-actions">{children}</div>
        </> : <p className="ad-wait" role="status"><Loader2 size={18} className="animate-spin" aria-hidden="true" /> {title}</p>}
      </main>
    </div>
  );
}

const LATER = 'CRM could not be opened just now. Please try again.';
const AGAIN = 'scaleezy:again';
const triedAgain = () => { try { return !!sessionStorage.getItem(AGAIN); } catch { return false; } };
const forgetTry = () => { try { sessionStorage.removeItem(AGAIN); } catch { /* storage blocked: nothing was kept */ } };
// A ticket works once: React's double run in development, or a quick reload, must not spend it twice.
const opening = new Map();
const openWith = (ticket, verifier) => {
  if (!opening.has(ticket)) opening.set(ticket, settleRoad().then(() => api.post('/auth/open', { ticket, verifier })));
  return opening.get(ticket);
};

/** /open: CRM opened from Inventory. Without a ticket it goes to fetch one; with one, the person is signed in here. */
export function OpenPage({ onArrive }) {
  const { status, user } = useAuth();
  const [said, setSaid] = useState(null);
  const began = useRef(false);
  // Read once: the ticket is taken out of the address at once.
  const [from] = useState(() => {
    const ticket = new URLSearchParams(window.location.hash.slice(1)).get('t');
    const q = new URLSearchParams(window.location.search);
    if (ticket) window.history.replaceState(null, '', '/open');
    return { ticket, kept: ticket ? keptSecret() : null, next: ownPath(q.get('next')), soft: q.get('soft') === '1', who: q.get('who') };
  });

  useEffect(() => {
    // Only the way in without a ticket needs to know who is here already.
    if (began.current || (!from.ticket && from.soft && status === 'checking')) return;
    began.current = true;
    const fail = (e) => setSaid({ message: e?.message || LATER, notTheirs: e?.reason === 'app_not_allowed' });
    (async () => {
      if (!from.ticket) {
        // Already signed in as the very person asking: straight there. Anyone else's sign-in is replaced, never used.
        if (from.soft && from.who && status === 'in' && from.who === await whoIs(user)) { onArrive(from.next ?? '/'); return; }
        await askForCrm(from.next);
        return;
      }
      if (!from.kept?.verifier || !SECRET.test(from.ticket)) {
        // The secret is not in this tab (another tab, a copied link): once from the start, then said, never round and round.
        if (triedAgain()) { forgetTry(); setSaid({ message: LATER }); return; }
        try { sessionStorage.setItem(AGAIN, '1'); } catch { /* storage blocked: askForCrm says so */ }
        await askForCrm(null);
        return;
      }
      const here = await openWith(from.ticket, from.kept.verifier);
      joinedInventory(here?.user?.id);
      forgetTry();
      try { new BroadcastChannel('scaleezy-crm-signin').postMessage('changed'); } catch { /* an old browser: its other tabs ask again by themselves */ }
      // A fresh page: nothing the person before had on this screen stays.
      keepSplash('crm');
      window.location.replace(ownPath(from.kept.next) ?? '/');
    })().catch(fail);
  }, [from, status, user, onArrive]);

  if (!said) return <Door title="Opening CRM…" />;
  return (
    <Door title={said.notTheirs ? 'CRM is not switched on for you' : 'CRM did not open'} error={said.message}>
      {!said.notTheirs && <button type="button" className="btn-primary" onClick={() => { setSaid(null); showSplash('crm'); askForCrm(from.kept?.next ?? from.next).catch(e => setSaid({ message: e?.message || LATER })); }} data-testid="door-again">Try again</button>}
      <a className="btn-secondary" href={INVENTORY_APP}>Back to Inventory</a>
    </Door>
  );
}

const asking = new Map();
/** /connect: another app asks for a ticket for the person signed in here. Not signed in: CRM's own sign-in first, then on. */
export function ConnectPage() {
  const { status, user, refresh } = useAuth();
  const [error, setError] = useState(null);
  const [to] = useState(() => { const q = new URLSearchParams(window.location.search); return { app: q.get('app'), challenge: q.get('c') }; });
  const good = to.app === 'inventory' && SECRET.test(to.challenge ?? '');
  const signedIn = status === 'in' || status === 'not_theirs';

  useEffect(() => {
    if (!good || !signedIn || error) return;
    showSplash('inventory'); // after CRM's own sign-in page, or Try again
    if (!asking.has(to.challenge)) asking.set(to.challenge, api.post('/auth/ticket', { challenge: to.challenge }));
    asking.get(to.challenge).then(
      ({ ticket }) => { joinedInventory(user?.id); window.location.replace(`${INVENTORY_APP}/open#t=${ticket}`); },
      (e) => { asking.delete(to.challenge); if (e?.statusCode !== 401) setError(e?.message || 'Inventory could not be opened just now. Please try again.'); }
    );
  }, [good, signedIn, error, to, user?.id]);

  if (!good) return <Door title="This page could not be opened" error="Please go back to the app you came from and try again."><a className="btn-primary" href="/">Open CRM</a></Door>;
  if (status === 'out') return <SignIn />;
  if (error || status === 'unavailable') {
    return (
      <Door title="Inventory did not open" error={error ?? 'Your sign-in could not be checked just now. Please try again in a moment.'}>
        <button type="button" className="btn-primary" onClick={() => { setError(null); if (!signedIn) refresh(); }} data-testid="door-again">Try again</button>
        <a className="btn-secondary" href="/">Back to CRM</a>
      </Door>
    );
  }
  return <Door title="Opening Inventory…" />;
}
