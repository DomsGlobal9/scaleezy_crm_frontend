import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider, QueryCache } from '@tanstack/react-query';
import toast, { Toaster } from 'react-hot-toast';
import './index.css';
import './styles/work.css';
import './styles/shell.css';
import './styles/segments.css';
import './styles/consent.css';
import './styles/counter.css';
import './styles/groups.css';
import './styles/today.css';
import './styles/week.css';
import './styles/festivals.css';
import './styles/profile-edit.css';
import './styles/messages.css';
import './styles/reviews.css';
import './styles/winback.css';
import './styles/sales.css';
import './styles/visit.css';
import './styles/filters.css';
import './styles/door-qr.css';
import './styles/settings.css';
import './styles/topbar.css';
import './styles/customer-page.css';
import './styles/sign-in.css';
import './styles/boutique.css';
import './styles/bookings.css';
import './styles/next.css';
import './styles/record-header.css'; // the record header (9 Dec)
import './styles/page-help.css'; // "How it works" on every page (16 Dec)
import './styles/responsive.css'; // every device (19 Nov)
import './styles/sheets.css'; // popups as sheets on phones (9 Dec)
import './styles/phone-rows.css'; // rows and tabs on phones (9 Dec)
import './styles/ezy.css'; // Ezy, the AI helper (24 Dec)
import './styles/customer-short.css'; // over the customer header's phone rules (24 Dec)
import './styles/phones.css'; // every page on a phone, one block (24 Dec)
import './styles/switch-app.css'; // last: Switch app, over the top bar's columns (23 Dec)
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';

/**
 * A request that failed must not look like an empty list: one handler here says so for every
 * screen, keyed on the message so a dropped connection is reported once. A 401 is drawn as the
 * sign-in notice, a 403 as the no-access notice and a 404 as a not-found card, so none needs a toast.
 */
const queryCache = new QueryCache({
  onError: (error, query) => {
    // A screen that shows its own error in place (the segment builder's "nobody can be in it") asks
    // for no toast as well: the same sentence twice, one of them left behind after it is fixed.
    if (query?.meta?.quiet) return;
    const status = error?.statusCode;
    // 404 too: the screen says what was not found, in context.
    if (status === 401 || status === 403 || status === 404) return;
    const message = error?.message || 'Something did not load. Check your connection and try again.';
    toast.error(message, { id: `query:${message}` });
  }
});

const queryClient = new QueryClient({
  queryCache,
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      // A refusal is not a blip: retrying a 401 or 403 only delays the honest screen.
      retry: (count, error) => ![401, 403, 404].includes(error?.statusCode) && count < 2,
      staleTime: 30_000,
      gcTime: 5 * 60_000
    }
  }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
        {/* Bottom centre: a confirmation never covers a header, a switch or a panel's close (25 Nov). */}
        <Toaster position="bottom-center" toastOptions={{ style: { background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-light)' } }} />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>
);
