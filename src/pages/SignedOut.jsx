import { useEffect, useState } from 'react';
import { Loader2, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import CrmLogo from '../components/CrmLogo';
import Arrived from '../components/Arrived';
import SignIn from './SignIn';
import { goToLoginPage, LOGIN_PAGE } from '../lib/loginPage';

const here = () => window.location.pathname + window.location.search;

/**
 * Nobody is signed in (30 Dec). A page just opened goes on to the one login page by itself, and so does pressing Sign out.
 * A page that was in use stays, with a card: otherwise every open tab would jump to the website and none would come back
 * when the person signs in again in one of them (here they do: AuthContext hears it from the other tab).
 */
export default function SignedOut() {
  const { left } = useAuth();
  const stays = left === 'ended' || left === 'inventory_not_told';
  const [own, setOwn] = useState(!LOGIN_PAGE);
  const [going, setGoing] = useState(false);

  useEffect(() => {
    if (own || stays) return undefined;
    let gone = false;
    // After Sign out the next person starts at the beginning, not on the page of the person before.
    goToLoginPage(left === 'by_hand' ? null : here()).then(ok => { if (!ok && !gone) setOwn(true); });
    return () => { gone = true; };
  }, [own, stays, left]);

  // Come back with the Back button: the card is ready to be pressed again.
  useEffect(() => {
    const back = (e) => { if (e.persisted) setGoing(false); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  if (own) return <SignIn />;
  if (!stays) {
    return (
      <div className="crm-notice" aria-busy="true">
        <div className="crm-row crm-muted" role="status"><Loader2 size={18} className="animate-spin" aria-hidden="true" /> Opening the sign-in page…</div>
      </div>
    );
  }
  const press = async () => { setGoing(true); if (!await goToLoginPage(left === 'ended' ? here() : null, { back: true })) setOwn(true); };
  return (
    <div className="ad-page">
      <Arrived />
      <main className="ad-card" data-testid="signed-out">
        <CrmLogo height={34} />
        <LogOut size={26} aria-hidden="true" className="ad-icon" />
        <h1>You are signed out</h1>
        {left === 'ended'
          ? <p>Sign in again and you will come back to this page.</p>
          : <p role="alert">You are signed out of CRM, but Inventory could not be reached. Please sign out there too.</p>}
        <div className="ad-actions">
          <button type="button" className="btn-primary" disabled={going} onClick={press}>{going ? 'Opening…' : 'Sign in'}</button>
        </div>
      </main>
    </div>
  );
}
