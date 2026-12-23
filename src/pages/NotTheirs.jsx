import { useState } from 'react';
import { PowerOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import CrmLogo from '../components/CrmLogo';
import Arrived from '../components/Arrived';
import { appsOf, INVENTORY_APP } from '../lib/switchApp';
import { showSplash } from '../lib/splash';

/** Signed in, but CRM is off for their shop or their role (23 Dec): said plainly, with the way on. */
export default function NotTheirs() {
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const inventory = appsOf(user).includes('inventory');
  return (
    <div className="ad-page">
      <Arrived />
      <main className="ad-card" data-testid="crm-not-theirs">
        <CrmLogo height={34} />
        <PowerOff size={26} aria-hidden="true" className="ad-icon" />
        <h1>CRM is not switched on for you</h1>
        <p>Please ask your shop owner.{inventory ? ' Your other apps work as usual.' : ''}</p>
        <div className="ad-actions">
          {inventory && <a className="btn-primary" href={`${INVENTORY_APP}/open`} onClick={() => showSplash('inventory')}>Open Inventory</a>}
          <button type="button" className={inventory ? 'btn-secondary' : 'btn-primary'} disabled={busy} onClick={async () => { setBusy(true); await signOut(); }}>Sign out</button>
        </div>
      </main>
    </div>
  );
}
