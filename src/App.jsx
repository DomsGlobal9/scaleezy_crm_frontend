import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Loader2, CloudOff, RotateCw } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import AppShell from './components/AppShell';
import SignIn from './pages/SignIn';
import Customers from './pages/Customers';
import CustomerDetail from './pages/CustomerDetail';
import ShopSettings from './pages/ShopSettings';
import Messages from './pages/Messages';
import MessageEditor from './pages/MessageEditor';
import MessageDetail from './pages/MessageDetail';
import Today from './pages/Today';
import Duplicates from './pages/Duplicates';
import Segments from './pages/Segments';
import SegmentEditor from './pages/SegmentEditor';
import SegmentView from './pages/SegmentView';
import CustomerFrom from './pages/CustomerFrom';
import Counter from './pages/Counter';
import DueAndReady from './pages/DueAndReady';
import Appointments from './pages/Appointments';
import Leads from './pages/Leads';
import SalesDashboard from './pages/SalesDashboard';
import DoorQr from './pages/DoorQr';
import SalesVisit from './pages/SalesVisit';
import Week from './pages/Week';
import Festivals from './pages/Festivals';
import Groups from './pages/Groups';
import GroupView from './pages/GroupView';
import Reviews from './pages/Reviews';
import RatedLow from './pages/RatedLow';
import BoutiqueOnly from './components/BoutiqueOnly';

/** /messages/... (the screen's name until 19 Nov) opens the same place under /campaigns, with its ?tab= kept. */
function OldMessagesAddress() {
  const { pathname, search } = useLocation();
  return <Navigate to={`${pathname.replace(/^\/messages/, '/campaigns')}${search}`} replace />;
}

export default function App() {
  const { status, refresh } = useAuth();

  if (status === 'checking') {
    return (
      <div className="crm-notice" aria-busy="true">
        <div className="crm-row crm-muted"><Loader2 size={18} className="animate-spin" /> Checking your sign-in…</div>
      </div>
    );
  }
  if (status === 'out') return <SignIn />;
  if (status === 'unavailable') {
    return (
      <div className="crm-notice">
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
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/today" element={<Today />} />
          <Route path="/week" element={<Week />} />
          <Route path="/counter" element={<Counter />} />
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
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/reviews/rated-low" element={<RatedLow />} />
          <Route path="/festivals" element={<Festivals />} />
          <Route path="/groups" element={<Groups />} />
          <Route path="/groups/:key" element={<GroupView />} />
          <Route path="/segments" element={<Segments />} />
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
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
