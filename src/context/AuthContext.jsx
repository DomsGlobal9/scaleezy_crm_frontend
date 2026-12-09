import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

const AuthContext = createContext(null);

/**
 * Who is signed in, asked of the CRM service, which reads the cookie Inventory set.
 *
 * `status` is one of: 'checking' (first load), 'in' (a person), 'unavailable' (the sign-in could
 * not be checked just now -- Inventory did not answer; NOT the same as signed out), 'out' (nobody, or the sign-in
 * ended). Signing in is pages/SignIn, through Inventory.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('checking');
  const queryClient = useQueryClient();

  // While the sign-in cannot be checked, it is asked again by itself: after 5, 10, 20, then every 30 seconds.
  const retry = useRef({ timer: null, tries: 0 });
  const checkSession = useCallback(async function check() {
    clearTimeout(retry.current.timer);
    try {
      const res = await api.get('/auth/session');
      retry.current.tries = 0;
      if (res?.authenticated && res.user) {
        setUser({ ...res.user, clientId: res.user.clientId ?? res.client?.id ?? null, inventory: res.client?.inventory !== false, logistics: res.client?.logistics === true });
        setStatus('in');
      } else {
        setUser(null);
        setStatus('out');
      }
    } catch (error) {
      setUser(null);
      // Only a real "not signed in" (401) or "not allowed" (403) signs someone out (the owner's rule 14, 9 Dec).
      // No connection, a busy server (429), CRM waking up (502) or Inventory not answering (503) is not that:
      // saying "sign in" would be untrue and would not help, so it waits and asks again by itself.
      const signedOut = error?.statusCode === 401 || error?.statusCode === 403;
      setStatus(signedOut ? 'out' : 'unavailable');
      if (!signedOut) {
        const wait = Math.min(30_000, 5_000 * 2 ** retry.current.tries);
        retry.current.tries += 1;
        retry.current.timer = setTimeout(check, wait);
      }
    }
  }, []);

  useEffect(() => {
    const r = retry.current;
    checkSession();
    return () => clearTimeout(r.timer);
  }, [checkSession]);

  // A 401 from any request means the sign-in ended while the page was open.
  useEffect(() => {
    const out = () => { setUser(null); setStatus('out'); };
    window.addEventListener('scaleezy:signed-out', out);
    return () => window.removeEventListener('scaleezy:signed-out', out);
  }, []);

  /** Sign out of CRM: the cookie goes, and so does everything this person's screens had loaded. */
  const signOut = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* already signed out, or offline: the screen still clears */ }
    queryClient.clear();
    setUser(null);
    setStatus('out');
  }, [queryClient]);

  const value = {
    user,
    status,
    signOut,
    clientId: user?.clientId || null,
    permissions: user?.permissions || [],
    roles: user?.roles || [],
    // Does the shop have ScaleEzy Inventory? Without it, what only Inventory has (points, stock, bills, the door QR) is hidden.
    hasInventory: user ? user.inventory !== false : true,
    // Does the client have ScaleEzy Logistics? Parcel features show only then (the owner, 7 Dec).
    hasLogistics: user ? user.logistics === true : false,
    refresh: checkSession
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
