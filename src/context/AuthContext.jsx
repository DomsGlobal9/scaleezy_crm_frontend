import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { appsOf, forgetInventory } from '../lib/switchApp';
import { hideSplash } from '../lib/splash';
import { LOGIN_PAGE } from '../lib/loginPage';

const AuthContext = createContext(null);

/**
 * Who is signed in, asked of the CRM service, which reads the cookie Inventory set.
 *
 * `status` is one of: 'checking' (first load), 'in' (a person), 'unavailable' (the sign-in could
 * not be checked just now -- Inventory did not answer; NOT the same as signed out), 'out' (nobody, or the sign-in
 * ended), 'not_theirs' (signed in, but CRM is off for the shop or this person: 23 Dec). Signing in is pages/SignIn, through Inventory.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('checking');
  const queryClient = useQueryClient();

  // While the sign-in cannot be checked, it is asked again by itself: after 5, 10, 20, then every 30 seconds.
  const retry = useRef({ timer: null, tries: 0 });
  // How the sign-in ended, for pages/SignedOut: 'ended' (while this page was in use), 'by_hand' (Sign out was pressed),
  // 'inventory_not_told' (the same, but it still has to be done there too), or null: nobody was signed in here.
  const [left, setLeft] = useState(null);
  const wasIn = useRef(false);
  const checkSession = useCallback(async function check() {
    clearTimeout(retry.current.timer);
    try {
      const res = await api.get('/auth/session');
      retry.current.tries = 0;
      if (res?.authenticated && res.user) {
        setUser({ ...res.user, clientId: res.user.clientId ?? res.client?.id ?? null, inventory: res.client?.inventory !== false, logistics: res.client?.logistics === true, apps: res.apps ?? null, shopName: res.client?.name ?? null });
        wasIn.current = true;
        setLeft(null);
        setStatus('in');
        return 'in';
      }
      setUser(null);
      setStatus('out');
      return 'out';
    } catch (error) {
      if (error?.reason === 'app_not_allowed') {
        retry.current.tries = 0;
        setUser({ apps: error.apps ?? null, permissions: [], roles: [] });
        setStatus('not_theirs');
        return 'not_theirs';
      }
      setUser(null);
      // Only a real "not signed in" (401) or "not allowed" (403) signs someone out (the owner's rule 14, 9 Dec).
      // No connection, a busy server (429), CRM waking up (502) or Inventory not answering (503) is not that:
      // saying "sign in" would be untrue and would not help, so it waits and asks again by itself.
      const signedOut = error?.statusCode === 401 || error?.statusCode === 403;
      if (signedOut) { forgetInventory(); setLeft(l => l ?? (wasIn.current ? 'ended' : null)); }
      setStatus(signedOut ? 'out' : 'unavailable');
      if (!signedOut) {
        const wait = Math.min(30_000, 5_000 * 2 ** retry.current.tries);
        retry.current.tries += 1;
        retry.current.timer = setTimeout(check, wait);
      }
      return signedOut ? 'out' : 'unavailable';
    }
  }, []);

  useEffect(() => {
    const r = retry.current;
    checkSession();
    return () => clearTimeout(r.timer);
  }, [checkSession]);

  // A 401 from any request means the sign-in ended while the page was open.
  useEffect(() => {
    const out = () => { forgetInventory(); setLeft(l => l ?? (wasIn.current ? 'ended' : null)); setUser(null); setStatus('out'); };
    window.addEventListener('scaleezy:signed-out', out);
    return () => window.removeEventListener('scaleezy:signed-out', out);
  }, []);

  // Somebody signed in or out in another tab of this browser (23 Dec: Switch app, a shared counter): this tab drops what it
  // had loaded and asks who is here now, so nothing is ever saved under the name of the person before.
  const others = useRef(null);
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    others.current = new BroadcastChannel('scaleezy-crm-signin');
    others.current.onmessage = () => { queryClient.clear(); checkSession(); };
    return () => others.current?.close();
  }, [checkSession, queryClient]);
  useEffect(() => {
    window.addEventListener('scaleezy:not-theirs', checkSession);
    return () => window.removeEventListener('scaleezy:not-theirs', checkSession);
  }, [checkSession]);
  // Come back with the browser's Back button: the page is shown as it was left, so the moving screen may not still be up.
  useEffect(() => {
    const back = (e) => { if (e.persisted) hideSplash(); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);
  const tellOtherTabs = useCallback(() => { try { others.current?.postMessage('changed'); } catch { /* closing */ } }, []);
  const signedIn = useCallback(async () => { forgetInventory(); queryClient.clear(); const now = await checkSession(); tellOtherTabs(); return now; }, [checkSession, queryClient, tellOtherTabs]);

  /** Sign out on this device, of Inventory too (23 Dec): the cookie goes, and so does everything this person's screens had loaded. */
  const signOut = useCallback(async () => {
    forgetInventory();
    let told = null;
    try { told = (await api.post('/auth/logout')).everywhere; } catch { /* already signed out, or offline: the screen still clears */ }
    // Only when there is something to do about it.
    const tell = told === false && appsOf(user).includes('inventory');
    // The card says it where the one login page is used (pages/SignedOut); CRM's own page has no place for it.
    if (tell && !LOGIN_PAGE) toast.error('You are signed out of CRM, but Inventory could not be reached. Please sign out there too.', { duration: 10_000 });
    setLeft(tell ? 'inventory_not_told' : 'by_hand');
    wasIn.current = false;
    tellOtherTabs();
    queryClient.clear();
    setUser(null);
    setStatus('out');
  }, [queryClient, tellOtherTabs, user]);

  const value = {
    user,
    status,
    left,
    signOut,
    signedIn,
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
