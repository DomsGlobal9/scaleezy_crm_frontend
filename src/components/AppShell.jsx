import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, CalendarCheck2, TrendingUp, Users, ListFilter, Megaphone, PartyPopper, Wallet, Moon, Sun, LogOut, Menu, X, Search, Star, Scissors, CalendarDays, Inbox, MoreHorizontal, Rabbit, Settings as SettingsIcon } from 'lucide-react';
import CustomerSearch from './CustomerSearch';
import NotificationsBell from './NotificationsBell';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { useTodayCount } from '../hooks/useWork';
import { useOpenWork, useUsesServices } from '../hooks/useBoutique';
import { useAppointments, useLeads, dayKey } from '../hooks/useBookings';
import { useLiveUpdates } from '../hooks/useLiveUpdates';
import { notePage } from '../utils/backTo';
import { useReviewStats } from '../hooks/useReviews';
import { useOwedCount } from '../hooks/useNext';
import { useEzy, useEzyWaiting } from '../hooks/useEzy';
import SwitchApp from './SwitchApp';
import ConfirmDialog from './common/ConfirmDialog';
import { appsOf } from '../lib/switchApp';
import CrmLogo from './CrmLogo';

const THEME_KEY = 'scale_easy_theme'; // Inventory's key, so the two apps share one setting

function readTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* storage unavailable */ }
  return document.documentElement.getAttribute('data-theme') || 'dark';
}

/**
 * Every CRM screen sits beside this sidebar, as Inventory's do: the brand, the places, and at the
 * foot who is signed in, light or dark, sign out. Same width, same links, same slide-in below 1024px
 * (a tablet in portrait gets the whole width back), so moving between the two apps feels like one.
 *
 * The places: Today (with my follow-ups due), In the store, Customers, Groups, Segments, Duplicates (only for those who may merge,
 * with the pairs waiting). Only places that exist are listed: no "coming soon".
 */
export default function AppShell() {
  const { user, signOut, hasInventory } = useAuth();
  const { can, isOwner } = usePermission();
  const location = useLocation();
  const [theme, setTheme] = useState(readTheme);
  const [open, setOpen] = useState(false);
  // The phone's search, opened across the bar.
  const [searching, setSearching] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const firstLink = useRef(null);
  const menuButton = useRef(null);
  const seesCustomers = can('crm:customer:view');
  const due = useTodayCount(seesCustomers);
  // Every screen of this tab updates at once when something changes in the shop (12 Nov): one line, here.
  useLiveUpdates(!!user);
  const dueCount = due.data?.mine ?? 0;
  // Due and ready is only a boutique shop's (it uses Boutique); a retail shop never sees it.
  const boutique = useUsesServices(seesCustomers);
  const openWork = useOpenWork(seesCustomers && boutique);
  const lateCount = (openWork.data ?? []).filter(w => w.overdue).length;
  // The menu says how many leads are new or wrote something nobody has read, and in a boutique how many appointments today.
  const todayKey = dayKey(new Date());
  const diary = useAppointments({ from: todayKey, to: todayKey }, seesCustomers && boutique);
  const todayCount = (diary.data?.items ?? []).filter(a => a.status !== 'cancelled').length;
  const leadsNew = useLeads('new', seesCustomers);
  const newLeads = leadsNew.data?.attention ?? leadsNew.data?.counts?.new ?? 0;
  const reviewStats = useReviewStats(seesCustomers);
  const waiting = (reviewStats.data?.needsReply ?? 0) + (reviewStats.data?.feedbackOpen ?? 0);

  // Money owed is on Inventory's bills: a shop without Inventory has none, and no such place in its menu.
  const owed = useOwedCount(seesCustomers && hasInventory);
  const owing = owed.data?.people ?? 0;

  // Ezy, the AI helper (24 Dec): the owner always finds it; the team only once something is switched on.
  const ezy = useEzy(seesCustomers).data;
  const seesEzy = !!ezy?.available && (isOwner || Object.values(ezy.on).some(Boolean));
  const ezyWaiting = useEzyWaiting(seesCustomers && seesEzy).data?.items.length ?? 0;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* fine */ }
  }, [theme]);

  // A slid-in menu gets out of the way by itself: on every new page, and on Escape.
  useEffect(() => { setOpen(false); setSearching(false); }, [location.pathname]);
  // For back links: "← Shop floor" when that is where you came from.
  useEffect(() => { notePage(`${location.pathname}${location.search}`); }, [location.pathname, location.search]);
  useEffect(() => {
    if (!open) return undefined;
    firstLink.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); menuButton.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // The menu under four headings (the owner's F1, 18 Dec; mockups/clearer-flows.html): what you do today, your
  // customers, what the shop sends, and the owner's own. At the door joined Shop floor (F2); Customer groups and Saved
  // lists became Lists (F3). Leads (and replies, 21 Dec) in every shop; appointments and stitching due are a boutique's only.
  const today = { to: '/today', label: 'To do today', icon: CalendarCheck2, count: dueCount, countLabel: `${dueCount} due` };
  const floor = can('crm:sales') ? { to: '/sales', label: 'Shop floor', icon: LayoutDashboard } : null;
  const groups = seesCustomers ? [
    { name: 'Work', items: [today, floor,
      { to: '/leads', label: 'Leads and replies', icon: Inbox, count: newLeads, countLabel: `${newLeads} new` },
      boutique && { to: '/appointments', label: 'Appointments', icon: CalendarDays, count: todayCount, countLabel: `${todayCount} today` },
      boutique && { to: '/due', label: 'Due and ready', icon: Scissors, count: lateCount, countLabel: `${lateCount} overdue` },
      seesEzy && { to: '/ezy', label: 'Ezy', icon: Rabbit, count: ezyWaiting, countLabel: `${ezyWaiting} waiting for you`, testid: 'nav-ezy' }] },
    { name: 'Customers', items: [
      { to: '/customers', label: 'All customers', icon: Users },
      { to: '/lists', label: 'Lists', icon: ListFilter },
      hasInventory && { to: '/money-owed', label: 'Money owed', icon: Wallet, count: owing, countLabel: `${owing} ${owing === 1 ? 'owes' : 'owe'}` },
      { to: '/reviews', label: 'Reviews', icon: Star, count: waiting, countLabel: `${waiting} waiting` },
      isOwner && { to: '/festivals', label: 'Festivals', icon: PartyPopper }] },
    { name: 'Messages', items: [can('crm:messages:view') && { to: '/campaigns', label: 'Campaigns', icon: Megaphone }] },
    { name: 'Owner', items: [can('crm:team:view') && { to: '/week', label: 'This week', icon: TrendingUp },
      isOwner && { to: '/settings', label: 'Settings', icon: SettingsIcon, testid: 'nav-settings' }] }
  ].map(g => ({ ...g, items: g.items.filter(Boolean) })).filter(g => g.items.length > 0) : [];
  // Where this person starts (F6): sales staff on Shop floor, everyone else on To do today.
  const home = homeOf(isOwner, can);
  // The phone's bottom bar (F5): the three places used most, and More for the rest of the menu.
  const tabs = seesCustomers ? [today, floor ?? { to: '/leads', label: 'Leads', icon: Inbox, count: newLeads, countLabel: `${newLeads} new` }, { to: '/customers', label: 'Customers', icon: Users }] : [];

  const initials = (user?.name || user?.email || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const themeButton = (
    <button type="button" className="crm-iconbtn tb-ib" onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}
      aria-label={theme === 'dark' ? 'Switch to light' : 'Switch to dark'} title={theme === 'dark' ? 'Light' : 'Dark'} data-testid="theme">
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );

  return (
    <div className="crm-shell">
      {/* Phones, held either way: the menu, a wide search and the bell, nothing else (the owner, 23 Dec: with the logo it was clumsy); the
          logo, Switch app and light/dark are in the menu. Tablets have the room, and keep them in the bar too. */}
      <header className={`crm-mobilebar${seesCustomers ? '' : ' no-search'}`}>
        {searching ? (
          <div className="tb-msearch">
            <CustomerSearch autoFocus onDone={() => setSearching(false)} />
            <button type="button" className="tb-cancel" onClick={() => setSearching(false)}>Cancel</button>
          </div>
        ) : (
          <>
            <button ref={menuButton} type="button" className="crm-iconbtn" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} aria-controls="crm-sidebar">
              <Menu size={22} />
            </button>
            <Link className="crm-brand" to={home} aria-label={`Scaleezy CRM, go to ${home === '/sales' ? 'Shop floor' : 'Today'}`}>
              <CrmLogo height={22} />
            </Link>
            {seesCustomers ? (
              <button type="button" className="tb-mfield" onClick={() => setSearching(true)} data-testid="top-search-open"><Search size={17} aria-hidden="true" /> Search customers</button>
            ) : <span className="tb-gap" />}
            <SwitchApp place="bar" />
            {seesCustomers && <NotificationsBell />}
            {themeButton}
          </>
        )}
      </header>

      {open && <div className="crm-sidebar-overlay" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside id="crm-sidebar" className={`crm-sidebar${open ? ' open' : ''}`} aria-label="CRM">
        <div className="crm-sidebar-brand">
          <Link className="crm-brand" to={home} aria-label={`Scaleezy CRM, go to ${home === '/sales' ? 'Shop floor' : 'Today'}`}>
            <CrmLogo height={30} />
          </Link>
          <button type="button" className="crm-iconbtn crm-sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>

        <SwitchApp place="side" />
        <SwitchApp place="menu" onGo={() => setOpen(false)} />

        <nav className="crm-nav" aria-label="CRM places">
          {groups.map((g, gi) => (
            <div key={g.name} className="crm-nav-group">
              {/* A heading to the eye only: as a label it would be read as "Messages" for every box called "Message". */}
              <div className="crm-nav-head" aria-hidden="true">{g.name}</div>
              {g.items.map((p, i) => {
                const Icon = p.icon;
                return (
                  <NavLink key={p.to} ref={gi === 0 && i === 0 ? firstLink : undefined} to={p.to} className={({ isActive }) => `crm-tab${isActive ? ' on' : ''}`} data-testid={p.testid}>
                    <Icon size={19} aria-hidden="true" />
                    <span className="crm-tab-label">{p.label}</span>
                    {p.count > 0 && <span className={`crm-badge${p.quiet ? ' quiet' : ''}`} aria-label={p.countLabel}>{p.count > 99 ? '99+' : p.count}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="crm-sidebar-foot">
          {/* The owner's name opens Settings too (theirs alone); for everyone else it is just who is signed in. */}
          {isOwner ? (
            <Link to="/settings" className="crm-me crm-me-link" title="Settings" onClick={() => setOpen(false)}>
              <span className="crm-me-initials" aria-hidden="true">{initials}</span>
              <span className="crm-me-who">
                <span className="crm-me-name">{user?.name || 'Signed in'}</span>
                <span className="crm-me-email">Owner</span>
              </span>
            </Link>
          ) : (
            <div className="crm-me">
              <span className="crm-me-initials" aria-hidden="true">{initials}</span>
              <span className="crm-me-who">
                <span className="crm-me-name">{user?.name || 'Signed in'}</span>
                {user?.email && <span className="crm-me-email">{user.email}</span>}
              </span>
            </div>
          )}
          <div className="crm-me-actions">
            <span className="crm-foot-theme">{themeButton}</span>
            <button type="button" className="crm-signout" onClick={() => setLeaving(true)} title="Sign out">
              <LogOut size={17} aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>
      </aside>

      {leaving && (
        <ConfirmDialog title="Sign out?" yes="Sign out" no="Stay" busy={signingOut} onClose={() => setLeaving(false)} testid="sign-out"
          onYes={async () => { setSigningOut(true); await signOut(); }}>
          <p>{appsOf(user).includes('inventory') ? 'This signs you out of Inventory and CRM on this device. An open POS till stays open.' : 'You will need your email and password to sign in again.'}</p>
        </ConfirmDialog>
      )}

      <div className="crm-main">
        {/* Laptops: customer search in the middle; the bell and light/dark on the right. */}
        <header className="crm-topbar">
          <span />
          {seesCustomers ? <CustomerSearch shortcut /> : <span />}
          <div className="tb-right">{seesCustomers && <NotificationsBell />}{themeButton}</div>
        </header>
        <Outlet />
      </div>

      {tabs.length > 0 && (
        <nav className="crm-tabbar" aria-label="Main places" data-testid="tabbar">
          {tabs.map(p => {
            const Icon = p.icon;
            return (
              <NavLink key={p.to} to={p.to} className={({ isActive }) => `crm-tabbar-item${isActive ? ' on' : ''}`}>
                <span className="crm-tabbar-icon"><Icon size={20} aria-hidden="true" />{p.count > 0 && <span className="crm-tabbar-badge" aria-label={p.countLabel}>{p.count > 99 ? '99+' : p.count}</span>}</span>
                <span>{p.label === 'To do today' ? 'Today' : p.label}</span>
              </NavLink>
            );
          })}
          <button type="button" className="crm-tabbar-item" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="crm-sidebar" data-testid="tabbar-more">
            <span className="crm-tabbar-icon"><MoreHorizontal size={20} aria-hidden="true" /></span><span>More</span>
          </button>
        </nav>
      )}
    </div>
  );
}

/** Where a person starts (the owner's F6, 18 Dec): sales staff on Shop floor, the owner and everyone else on To do today. */
export function homeOf(isOwner, can) {
  return !isOwner && can('crm:sales') ? '/sales' : '/today';
}
