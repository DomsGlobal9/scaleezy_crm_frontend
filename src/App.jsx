import { useCallback, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Loader2, CloudOff, RotateCw } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import AppShell, { homeOf } from './components/AppShell';
import { usePermission } from './hooks/usePermission';
import SignIn from './pages/SignIn';
import SignedOut from './pages/SignedOut';
import { OWN_PAGE } from './lib/loginPage';
import { ComeInPage, ConnectPage, OpenPage } from './pages/AppDoor';
import NotTheirs from './pages/NotTheirs';
import Arrived from './components/Arrived';
import Customers from './pages/Customers';
import MoneyOwed from './pages/MoneyOwed';
import CustomerDetail from './pages/CustomerDetail';
import ShopSettings from './pages/ShopSettings';
import Messages from './pages/Messages';
import MessageEditor from './pages/MessageEditor';
import MessageDetail from './pages/MessageDetail';
import Today from './pages/Today';
import Duplicates from './pages/Duplicates';
import SegmentEditor from './pages/SegmentEditor';
import SegmentView from './pages/SegmentView';
import CustomerFrom from './pages/CustomerFrom';
import DueAndReady from './pages/DueAndReady';
import Appointments from './pages/Appointments';
import Leads from './pages/Leads';
import SalesDashboard from './pages/SalesDashboard';
import DoorQr from './pages/DoorQr';
import SalesVisit from './pages/SalesVisit';
import Week from './pages/Week';
import Festivals from './pages/Festivals';
import Lists from './pages/Lists';
import GroupView from './pages/GroupView';
import Reviews from './pages/Reviews';
import EzyPage from './pages/EzyPage';
import RatedLow from './pages/RatedLow';
import BoutiqueOnly from './components/BoutiqueOnly';

/** /messages/... (the screen's name until 19 Nov) opens the same place under /campaigns, with its ?tab= kept. */
function OldMessagesAddress() {
  const { pathname, search } = useLocation();
  return <Navigate to={`${pathname.replace(/^\/messages/, '/campaigns')}${search}`} replace />;
}

export default function App() {
  const { status, refresh } = useAuth();

  // Between the apps (23 Dec): these two work signed in or not. Already here as the same person: on into CRM with no new load.
  const [door, setDoor] = useState(window.location.pathname);
  const arrive = useCallback((path) => { window.history.replaceState(null, '', path); setDoor(path); }, []);
  const [code] = useState(() => (window.location.pathname === '/open' ? new URLSearchParams(window.location.hash.slice(1)).get('h') : null));
  if (door === '/open') return code ? <ComeInPage code={code} /> : <OpenPage onArrive={arrive} />;
  if (status === 'checking') {
    return (
      <div className="crm-notice" aria-busy="true">
        <div className="crm-row crm-muted"><Loader2 size={18} className="animate-spin" /> Checking your sign-in…</div>
      </div>
    );
  }
  if (door === '/connect') return <ConnectPage />;
  if (status === 'out') return window.location.pathname === OWN_PAGE ? <SignIn /> : <SignedOut />;
  if (status === 'not_theirs') return <NotTheirs />;
  if (status === 'unavailable') {
    return (
      <div className="crm-notice">
        <Arrived />
        <div className="crm-card">
          <CloudOff size={28} style={{ color: 'var(--accent-warning)' }} />
          <h2>We could not check your sign-in</h2>
          <p>The server is busy or out of reach just now. CRM is trying again by itself, so there is no need to sign in again.</p>
          <button type="button" className="btn-primary" onClick={refresh} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <RotateCw size={14} /> Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Arrived settle />
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/today" element={<Today />} />
          <Route path="/week" element={<Week />} />
          {/* At the door joined Shop floor (the owner's F2, 18 Dec): old links open Shop floor. */}
          <Route path="/counter" element={<Navigate to="/sales" replace />} />
          <Route path="/due" element={<BoutiqueOnly><DueAndReady /></BoutiqueOnly>} />
          <Route path="/appointments" element={<BoutiqueOnly><Appointments /></BoutiqueOnly>} />
          <Route path="/leads" element={<Leads />} />
          <Route path="/sales" element={<SalesDashboard />} />
          <Route path="/sales/visit/:id" element={<SalesVisit />} />
          <Route path="/door-qr" element={<DoorQr />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/duplicates" element={<Duplicates />} />
          <Route path="/customers/from/:source/:externalId" element={<CustomerFrom />} />
          <Route path="/customers/:id" element={<CustomerDetail />} />
          <Route path="/money-owed" element={<MoneyOwed />} />
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/ezy" element={<EzyPage />} />
          <Route path="/reviews/rated-low" element={<RatedLow />} />
          <Route path="/festivals" element={<Festivals />} />
          {/* Customer groups and Saved lists are one Lists page (F3, 18 Dec); a group or a list still opens on its own. */}
          <Route path="/lists" element={<Lists />} />
          <Route path="/groups" element={<Navigate to="/lists?kind=hand" replace />} />
          <Route path="/groups/:key" element={<GroupView />} />
          <Route path="/segments" element={<Navigate to="/lists?kind=auto" replace />} />
          <Route path="/segments/new" element={<SegmentEditor />} />
          <Route path="/segments/:id" element={<SegmentView />} />
          <Route path="/segments/:id/edit" element={<SegmentEditor />} />
          <Route path="/campaigns" element={<Messages />} />
          <Route path="/campaigns/new" element={<MessageEditor />} />
          <Route path="/campaigns/:id" element={<MessageDetail />} />
          <Route path="/campaigns/:id/edit" element={<MessageEditor />} />
          {/* The screen was called Messages until 19 Nov: old links and bookmarks still open it. */}
          <Route path="/messages/*" element={<OldMessagesAddress />} />
          <Route path="/settings" element={<ShopSettings />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

/** Where a person starts (the owner's F6, 18 Dec): sales staff on Shop floor, everyone else on To do today. */
function Home() {
  const { can, isOwner } = usePermission();
  return <Navigate to={homeOf(isOwner, can)} replace />;
}
