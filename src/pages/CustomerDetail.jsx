import { VisitTrail, visitStory } from '../components/Visits';
import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { backWords } from '../utils/backTo';
import {
  ArrowLeft, Loader2, IndianRupee, Undo2, Star, Wallet, DoorOpen, Eye, MessageCircle, NotebookPen,
  CircleCheck, CircleAlert, CircleSlash, ExternalLink, UserX, ShieldOff, CalendarClock, ShieldCheck, ChevronRight, ChevronDown,
  Phone, Mail, MapPin, Cake, Heart, Receipt, StickyNote, Trash2, Pencil,
  Scissors
} from 'lucide-react';
import { useCounterCard } from '../hooks/useCounter';
import { useCustomer, useTimeline } from '../hooks/useCustomer';
import { useCustomerShort } from '../hooks/useCustomerShort';
import { usePermission } from '../hooks/usePermission';
import { formatPhone } from '../utils/phone';
import { formatRupees } from '../utils/money';
import { formatDay, since } from '../utils/dates';
import { INVENTORY_URL } from '../lib/config';
import LoadFailed from '../components/LoadFailed';
import CustomerShort from '../components/CustomerShort';
import FollowUpsAndNotes from '../components/FollowUpsAndNotes';
import CustomerGroupsCard from '../components/CustomerGroupsCard';
import ConsentRecord from '../components/ConsentRecord';
import WhatTheyWear, { readStore } from '../components/WhatTheyWear';
import FestivalBuying from '../components/FestivalBuying';
import DatesEditor from '../components/DatesEditor';
import EditDetails, { AddNumber } from '../components/EditDetails';
import DeleteCustomer from '../components/DeleteCustomer';
import SendOne from '../components/SendOne';
import { useOneStatus } from '../hooks/useMessages';
import { useCustomerReviews } from '../hooks/useReviews';
import PastPurchases, { PastOnTimeline, usePast } from '../components/PastPurchases';
import { useMediaQuery } from '../hooks/useMediaQuery';
import Select from '../components/common/Select';
import { FeedbackCard, ReviewCard } from '../components/ReviewCards';
import WinbackOffer from '../components/WinbackOffer';
import BoutiqueWork, { BoutiqueStrip } from '../components/BoutiqueWork';
import CustomerAppointments, { AppointmentStrip } from '../components/CustomerAppointments';
import { LevelCard, MoneyOwedCard, BringAFriendCard, SendPicksCard } from '../components/NextCards';
import { SavedPiecesCard } from '../components/SavedPieces';
import { useUsesServices } from '../hooks/useBoutique';
import { useAuth } from '../context/AuthContext';
import RecordHeader from '../components/common/RecordHeader';
import MoreActions from '../components/common/MoreActions';

/**
 * One customer: who they are and their numbers in one header; below, what they wear, their
 * festivals and the timeline as tabs, with follow-ups and notes beside them (a tab of their own on
 * a phone). The owner approved the shorter page, 28 Oct: it was too long. The first screen staff
 * open before talking to a customer (plan M2 and M3).
 */

const FILTERS = [
  { key: 'all', label: 'Everything' },
  { key: 'bills', label: 'Bills' },
  { key: 'returns', label: 'Returns' },
  { key: 'points', label: 'Points & credit' },
  { key: 'visits', label: 'Visits' },
  { key: 'messages', label: 'Messages & feedback' },
  { key: 'notes', label: 'Notes & follow-ups' }
];

const KIND = {
  bill: { icon: IndianRupee, tone: 'bill' },
  return: { icon: Undo2, tone: 'ret' },
  points: { icon: Star, tone: 'pts' },
  credit: { icon: Wallet, tone: 'pts' },
  visit: { icon: DoorOpen, tone: '' },
  online: { icon: Eye, tone: '' },
  message: { icon: MessageCircle, tone: 'msg' },
  review: { icon: Star, tone: 'msg' },
  feedback: { icon: Star, tone: 'msg' },
  consent: { icon: ShieldCheck, tone: 'consent' },
  note: { icon: NotebookPen, tone: '' },
  followup: { icon: CalendarClock, tone: 'fu' },
  // Work a module did for them (Boutique): stitching taken, ready to collect…
  service: { icon: Scissors, tone: 'fu' }
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "08-14" -> "14 Aug": a day without a year, as Inventory stores birthdays. */
function dayOfYear(mmdd) {
  const m = /^(\d{2})-(\d{2})$/.exec(mmdd || '');
  if (!m || !MONTHS[Number(m[1]) - 1]) return null;
  return `${Number(m[2])} ${MONTHS[Number(m[1]) - 1]}`;
}

/** A bill kept with its date only comes as midnight UTC: no "5:30 am" for it (18 Dec). */
const dateOnly = (iso) => /T00:00:00(\.000)?Z$/.test(String(iso));
const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
const dayKey = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
function dayHeading(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  const label = formatDay(iso);
  if (dayKey(d) === dayKey(today)) return `Today, ${label}`;
  if (dayKey(d) === dayKey(yesterday)) return `Yesterday, ${label}`;
  return label;
}

function amountText(e) {
  if (e.amount === null || e.amount === undefined || e.unit === 'stars') return null;
  if (e.unit === 'points') return `${e.amount > 0 ? '+' : e.amount < 0 ? '−' : ''}${Math.abs(e.amount).toLocaleString('en-IN')}`;
  const r = formatRupees(Math.abs(e.amount));
  if (e.kind === 'credit') return `${e.amount >= 0 ? '+' : '−'}${r}`;
  return e.amount < 0 ? `−${r}` : r;
}

// `short` is the label on a phone, where every tab sits on one row (the owner's rule 5, 9 Dec).
const TABS = [
  { key: 'wear', label: 'What they wear', short: 'Wear' },
  { key: 'festivals', label: 'Festivals', short: 'Festivals' },
  { key: 'timeline', label: 'Timeline', short: 'Timeline' },
  { key: 'reviews', label: 'Reviews and feedback', short: 'Reviews' },
  { key: 'work', label: 'Follow-ups and more', short: 'More', phoneOnly: true }
];

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();
  const customer = useCustomer(id);
  const [params, setParams] = useSearchParams();
  // "In short" and "What you can do" (24 Dec), in a shop that switched them on. They take the place of the visits line and
  // the warning cards; should they not load, the page is as it always was.
  const brief = useCustomerShort(customer.data?.profile.id, !!customer.data?.summary);
  const short = !!customer.data?.summary && !brief.isError && brief.data?.on !== false;
  // An old link to someone since merged into another customer: open the one they are now.
  const movedTo = customer.data?.mergedInto;
  const deleted = customer.data?.profile?.removedAt;
  React.useEffect(() => { if (movedTo) navigate(`/customers/${movedTo}`, { replace: true }); }, [movedTo, navigate]);

  // The open tab is in the address, so Back and a shared link keep it. Arriving to add a follow-up
  // (?followup=1) opens Follow-ups on a phone; on a laptop they are always beside the tabs.
  // Boutique work is a tab only in a shop that uses Boutique (the owner, 19 Nov: never confuse a retail shop).
  const boutique = useUsesServices(can('crm:customer:view'));
  // Money owed, picks from stock and bring-a-friend points all live in Inventory: a shop without it has none.
  const { hasInventory } = useAuth();
  const tabs = boutique ? [...TABS.slice(0, 4), { key: 'boutique', label: 'Boutique work', short: 'Boutique' }, ...TABS.slice(4)] : TABS;
  const asked = params.get('tab');
  const tab = tabs.some(t => t.key === asked) ? asked : params.get('followup') ? 'work' : 'wear';
  const reviews = useCustomerReviews(id, can('crm:customer:view'));
  const waiting = (reviews.data?.reviews ?? []).filter(r => r.needsReply).length + (reviews.data?.feedback ?? []).filter(f => !f.handledAt).length;
  const narrow = useMediaQuery('(max-width: 860px)');
  // The warning's "Add follow-up": opens the box, each time; on a phone that is a tab of its own.
  const askFollowUp = () => setParams(prev => {
    const next = new URLSearchParams(prev);
    next.set('followup', String(Date.now()));
    if (narrow) next.set('tab', 'work');
    return next;
  }, { replace: true });
  // The phone's Note button (24 Dec: the notes were hidden in the last tab, and nobody found them).
  const writeNote = () => setParams(prev => { const next = new URLSearchParams(prev); next.set('note', String(Date.now())); next.set('tab', 'work'); return next; }, { replace: true });
  const show = (key) => setParams(prev => { const next = new URLSearchParams(prev); next.set('tab', key); return next; }, { replace: true });

  // On a phone the tabs scroll sideways: the open one is brought into view, so arriving on it shows it.
  React.useEffect(() => {
    const open = document.querySelector('.cp-tab.on');
    if (open?.parentElement) open.parentElement.scrollLeft = Math.max(0, open.offsetLeft - open.parentElement.offsetLeft - 16);
  }, [tab, customer.isLoading]);

  // "← All customers" goes back to the list as it was left (search and page are in its address).
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/customers'));
  // Named for where it goes: "← Shop floor" from Shop floor, "← To do today" from Today.
  const [backLabel] = React.useState(() => (window.history.state?.idx > 0 ? backWords(window.location.pathname, 'Back') : 'All customers'));

  if (!can('crm:customer:view')) {
    return (
      <div className="crm-notice">
        <div className="crm-card">
          <ShieldOff size={28} style={{ color: 'var(--accent-warning)' }} />
          <h2>You cannot see customers</h2>
          <p>Your role does not include seeing customers. Ask whoever manages your team if you need this.</p>
        </div>
      </div>
    );
  }

  return (
    <main className="crm-page cp-page">
      {!(customer.data && !movedTo && !deleted && !customer.isLoading) && (
        <button type="button" className="cp-back" onClick={back} data-testid="cp-back" aria-label={`Back to ${backLabel}`}><ArrowLeft size={14} /> {backLabel}</button>
      )}

      {customer.isLoading || movedTo ? (
        <div className="crm-card crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Loading the customer…</div>
      ) : customer.isError && customer.error?.statusCode === 404 ? (
        <div className="crm-card">
          <div className="crm-empty">
            <UserX size={26} />
            <h3>This customer could not be found</h3>
            <p>They may have been removed, or the link is from another shop.</p>
            <Link className="btn-secondary" to="/customers">Back to customers</Link>
          </div>
        </div>
      ) : customer.isError ? (
        <div className="crm-card"><LoadFailed what="this customer" error={customer.error} onRetry={() => customer.refetch()} /></div>
      ) : deleted ? (
        <DeletedCustomer id={customer.data.profile.id} at={deleted} numbers={customer.data.numbers} />
      ) : (
        <>
          <Header profile={customer.data.profile} numbers={customer.data.numbers} short={short} onNote={narrow && can('crm:customer:update') ? writeNote : null} back={{ onClick: back, label: backLabel, testid: 'cp-back' }} />
          {short && <CustomerShort key={customer.data.profile.id} data={brief.data} profile={customer.data.profile} onWork={() => show('boutique')} />}
          {boutique && <AppointmentStrip customerId={customer.data.profile.id} onOpen={() => show('boutique')} />}
          {boutique && <BoutiqueStrip customerId={customer.data.profile.id} onOpen={() => show('boutique')} readyShown={short && !!brief.data?.todo.some(t => t.key === 'ready')} />}
          <WinbackOffer customerId={id} />
          {/* A phone or tablet: only what matters before saying hello sits above the tabs (the owner's flows, 18 Dec:
              at most two cards): money they owe. Their level, saved pieces, picks and bring a friend are in the
              "Follow-ups and more" tab, with their follow-ups, notes and groups. */}
          {hasInventory && !short && <div className="nx-phone"><MoneyOwedCard customerId={customer.data.profile.id} name={customer.data.profile.name} /></div>}
          {!short && reviews.data?.unhappy && <Unhappy unhappy={reviews.data.unhappy} profile={customer.data.profile} onFollowUp={askFollowUp} />}
          <section className={`cp-body${tab === 'work' ? ' on-work' : ''}`}>
            <div className="crm-card cp-main">
              <div className="cp-tabs" role="tablist" aria-label="About this customer">
                {tabs.map(t => (
                  <button key={t.key} type="button" role="tab" id={`cp-tab-${t.key}`} aria-selected={tab === t.key}
                    className={`cp-tab${tab === t.key ? ' on' : ''}${t.phoneOnly ? ' phone-only' : ''}`} onClick={() => show(t.key)}
                    aria-label={t.key === 'reviews' && waiting > 0 ? `${t.label}, ${waiting} waiting` : t.label}>
                    <span className="cp-tab-long">{t.label}</span><span className="cp-tab-short" aria-hidden="true">{t.short}</span>
                    {t.key === 'reviews' && waiting > 0 && <span className="rv-tabcount" aria-label={`${waiting} waiting`} data-testid="reviews-tab-count">{waiting}</span>}
                  </button>
                ))}
              </div>
              {/* Follow-ups are a tab on a phone only; on a laptop that tab shows What they wear. */}
              <div className="cp-pane" role="tabpanel" aria-labelledby={`cp-tab-${tab === 'work' ? 'wear' : tab}`}>
                {tab === 'timeline' ? <Timeline id={id} />
                  : tab === 'festivals' ? <FestivalsTab customerId={customer.data.profile.id} />
                  : tab === 'reviews' ? <ReviewsTab reviews={reviews} />
                  : tab === 'boutique' ? <><CustomerAppointments customerId={customer.data.profile.id} name={customer.data.profile.name} /><BoutiqueWork customerId={customer.data.profile.id} phone={customer.data.profile.phone} firstName={(customer.data.profile.name || '').trim().split(/\s+/)[0]} /></>
                  : <><PastPurchases customerId={customer.data.profile.id} /><WhatTheyWear customerId={customer.data.profile.id} onFestivals={() => show('festivals')} saved={false} /></>}
              </div>
            </div>
            <FollowUpsAndNotes customerId={customer.data.profile.id} after={<>
                <LevelCard customerId={customer.data.profile.id} />
              {hasInventory && <MoneyOwedCard customerId={customer.data.profile.id} name={customer.data.profile.name} quiet={short} />}
              <CustomerGroupsCard customerId={customer.data.profile.id} firstName={(customer.data.profile.name || '').trim().split(/\s+/)[0]} />
              {hasInventory && <SavedPiecesCard customerId={customer.data.profile.id} />}
              {hasInventory && <SendPicksCard customerId={customer.data.profile.id} name={customer.data.profile.name} phone={customer.data.profile.phone} consent={customer.data.profile.consent} />}
              {hasInventory && <BringAFriendCard customerId={customer.data.profile.id} name={customer.data.profile.name} />}
            </>} />
          </section>
        </>
      )}
    </main>
  );
}

/** An old link to someone since deleted (25 Dec): it says so, with nothing to press on them. Their bills stay for GST. */
function DeletedCustomer({ id, at, numbers: n }) {
  const bills = n.bills > 0 || n.returns > 0 || n.hasPast;
  return (
    <>
      <div className="crm-card">
        <div className="crm-empty" data-testid="customer-deleted">
          <UserX size={26} aria-hidden="true" />
          <h3>This customer was deleted</h3>
          <p>Deleted on {formatDay(at)}. Their name, number and notes are gone.{bills ? ' The shop keeps their bills for GST.' : ''} If they come back, add them as a new customer.</p>
          <Link className="btn-secondary" to="/customers">All customers</Link>
        </div>
      </div>
      {bills && <div className="crm-card" data-testid="deleted-bills"><div className="wk-head"><h2>Bills kept for GST</h2></div><Timeline id={id} filters={false} /></div>}
    </>
  );
}

/** "Unhappy 2 days ago. No follow-up yet." On every tab: it is the first thing to know before talking to them. */
function Unhappy({ unhappy: u, profile: p, onFollowUp }) {
  const { can } = usePermission();
  const [messaging, setMessaging] = useState(false);
  const mayWrite = can('crm:customer:update');
  const oneStatus = useOneStatus(mayWrite);
  const mayMessage = mayWrite && !!oneStatus.data?.available && !!p.phone && !!p.consent?.whatsappOffers && !p.consent?.stoppedAt;
  return (
    <div className="rv-warn" role="status" data-testid="unhappy">
      <span><b>Unhappy {since(u.at)}. No follow-up yet.</b>{u.about ? `Rated ${u.about} ${u.rating} of 5.` : `Rated their visit ${u.rating} of 5.`}</span>
      {mayWrite && (
        <span className="rv-acts">
          <button type="button" className="btn-primary cp-btn" onClick={onFollowUp} data-testid="unhappy-followup">Add follow-up</button>
          {mayMessage && <button type="button" className="btn-secondary cp-btn" onClick={() => setMessaging(true)} data-testid="unhappy-message">Message</button>}
        </span>
      )}
      {messaging && <SendOne customerId={p.id} name={p.name} onClose={() => setMessaging(false)} />}
    </div>
  );
}

/** The Reviews and feedback tab: everything of theirs, newest first. Reply and Hide are right here. */
function ReviewsTab({ reviews }) {
  if (reviews.isLoading) return <div className="crm-row crm-muted rv-empty" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Loading their reviews…</div>;
  if (reviews.isError) return <div className="rv-empty"><LoadFailed what="their reviews" error={reviews.error} onRetry={() => reviews.refetch()} /></div>;
  const items = [
    ...reviews.data.reviews.map(r => ({ at: r.at, key: `r${r.id}`, node: <ReviewCard review={r} /> })),
    ...reviews.data.feedback.map(f => ({ at: f.at, key: `f${f.id}`, node: <FeedbackCard feedback={f} /> }))
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  if (items.length === 0) {
    return <div className="crm-empty rv-empty" data-testid="reviews-tab-empty"><h3>No reviews or feedback yet</h3><p>They appear here when this customer writes one in the online shop.</p></div>;
  }
  return <div className="rv-stack" data-testid="reviews-tab">{items.map(i => <React.Fragment key={i.key}>{i.node}</React.Fragment>)}</div>;
}

const initials = (name) => (name || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const monthYear = (iso) => new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

/** Only what is known: an empty field is left out rather than shown as a dash. */
function Reach({ icon: Icon, label, children }) {
  if (!children) return null;
  return (
    <span className="cp-reach-item" title={label}>
      <Icon size={14} aria-hidden="true" /><span className="sr-only">{label}: </span><span>{children}</span>
    </span>
  );
}

/**
 * How CRM uses their email (15 Dec): a back-up for the main messages when WhatsApp can't reach them, stopped by them,
 * or an address that came back. Nothing when the shop has no email back-up.
 */
const EMAIL_USE = {
  main: { tone: 'ok', words: 'Main messages', why: 'Messages about their own orders go here when WhatsApp can\'t reach them.' },
  stopped: { tone: 'quiet', words: 'Emails stopped', why: 'They pressed "Stop these emails".' },
  bad: { tone: 'bad', words: 'Doesn\'t work', why: 'An email to this address came back. CRM won\'t use it until the address is changed.' }
};
function EmailUse({ use }) {
  const u = use && EMAIL_USE[use.state];
  if (!u) return null;
  const since = use.since ? ` (${new Date(use.since).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })})` : '';
  return <span className={`cp-email-use ${u.tone}`} title={u.why + since} data-testid="email-use">{u.words}</span>;
}

/** A birthday or anniversary, with "Change" (or "Add") for whoever may change it. */
function DateReach({ icon: Icon, label, value, onChange }) {
  if (!value && !onChange) return null;
  return (
    <span className="cp-reach-item" title={label}>
      <Icon size={14} aria-hidden="true" />
      <span>{value ? `${label} ${value}` : label}</span>
      {onChange && <button type="button" className="pe-chg" onClick={onChange} aria-label={`${value ? 'Change' : 'Add'} ${label.toLowerCase()}`}>{value ? 'Change' : 'Add'}</button>}
    </span>
  );
}

/**
 * Who they are, how to reach them, and their numbers: one card (the owner, 28 Oct: the page was too
 * long). Points, credit and returns show only when there are some. For a customer Inventory knows,
 * their offers answer and dates can be changed here (customer:update), and the owner can delete them;
 * each is done in Inventory (services/customers/profile-edit there and here).
 */
function Header({ profile: p, numbers: n, back, short, onNote }) {
  const { can, isOwner } = usePermission();
  // A shop without Inventory keeps its customers in CRM: their answer, dates and deleting are done here.
  const { hasInventory } = useAuth();
  const [editingDates, setEditingDates] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [messaging, setMessaging] = useState(false);
  // A note on WhatsApp: for whoever may change customers, once messages are sent from CRM, to a
  // customer who agreed and did not reply STOP (the service checks every rule again).
  const oneStatus = useOneStatus(can('crm:customer:update'));
  const mayMessage = can('crm:customer:update') && !!oneStatus.data?.available && !!p.phone && !!p.consent?.whatsappOffers && !p.consent?.stoppedAt;
  const address = p.addresses[0]
    ? `${p.addresses[0].line}${p.addresses[0].pincode ? ` ${p.addresses[0].pincode}` : ''}`
    : (p.shippingAddress || p.billingAddress || null);
  const moreAddresses = Math.max(0, p.addresses.length - 1);
  const inventoryLink = (p.links ?? []).find(l => l.source === 'inventory');
  const inventoryHref = inventoryLink ? `${INVENTORY_URL}/customers/${encodeURIComponent(inventoryLink.externalId)}` : null;
  const editable = (!!inventoryLink || !hasInventory) && can('crm:customer:update');
  // Their details (21 Dec) are CRM's to change for everyone but the counter's own walk-in record, which is not a person.
  const mayEdit = can('crm:customer:update') && p.customerType !== 'WALK_IN';
  const [editing, setEditing] = useState(false);
  // A phone's header is the name, the buttons and three numbers; the rest is one tap away. Without "In short" under it
  // (24 Dec), their answer about offers and their visits stay in view too.
  const folded = useMediaQuery('(max-width: 640px)');
  const code = [p.code, p.companyName, p.customerType === 'WALK_IN' ? 'Walk-in' : null, p.fromRecords ? 'from earlier records' : `customer since ${monthYear(p.createdAt)}`];
  const consent = <Consent consent={p.consent} customerId={p.id} name={p.name} inventoryHref={inventoryHref} editable={editable} hasPhone={!!p.phone} />;
  const message = mayMessage && <button type="button" className={`${short ? 'btn-secondary' : 'btn-primary'} cp-btn`} onClick={() => setMessaging(true)} data-testid="message-one"><MessageCircle size={14} /> Message</button>;

  const note = onNote && <button type="button" className="btn-secondary cp-btn" onClick={onNote} data-testid="note-one"><StickyNote size={14} aria-hidden="true" /> Note</button>;

  // Open in Inventory only for a person Inventory knows: CRM's own id is not Inventory's (plan §14).
  const more = (
    <MoreActions title={p.name} buttonClass="btn-secondary cp-btn" foldAt="(max-width: 1024px), (max-height: 500px)" items={[
      mayEdit && { key: 'edit', label: 'Edit details', icon: Pencil, onClick: () => setEditing(true), testid: 'edit-open' },
      inventoryHref && { key: 'inventory', label: 'Open in Inventory', icon: ExternalLink, href: inventoryHref },
      // Every customer can be deleted by the owner: through Inventory when it has them, by CRM itself when not (18 Dec).
      isOwner && { key: 'delete', label: 'Delete customer…', icon: Trash2, danger: true, hint: 'Only the owner sees this.', onClick: () => setDeleting(true), testid: 'delete-open' }
    ]} />
  );
  const reach = (
    <div className="cp-reach">
      <Reach icon={Phone} label="Phone">{p.phone ? formatPhone(p.phone) : mayEdit ? <>No number <AddNumber customer={p} /></> : null}</Reach>
      <Reach icon={Mail} label="Email">{p.email ? <>{p.email}<EmailUse use={p.emailUse} /></> : mayEdit ? <>Email <button type="button" className="pe-chg" onClick={() => setEditing(true)} aria-label="Add email">Add</button></> : null}</Reach>
      <Reach icon={MapPin} label="Address">{address ? `${address}${moreAddresses ? ` (+${moreAddresses} more)` : ''}` : mayEdit ? <>Address <button type="button" className="pe-chg" onClick={() => setEditing(true)} aria-label="Add address">Add</button></> : null}</Reach>
      <DateReach icon={Cake} label="Birthday" value={dayOfYear(p.birthday)} onChange={editable && !editingDates ? () => setEditingDates(true) : null} />
      <DateReach icon={Heart} label="Anniversary" value={dayOfYear(p.anniversary)} onChange={editable && !editingDates ? () => setEditingDates(true) : null} />
      <Reach icon={Receipt} label="GSTIN">{p.gstNumber}</Reach>
    </div>
  );

  return (
    <section className={`crm-card cp-head${short ? ' is-short' : ''}`} data-testid="profile">
      <RecordHeader help="customer" helpHas={{ summary: short }} className="cp-rh" back={back}
        lead={<span className="cp-av" aria-hidden="true">{initials(p.name)}</span>}
        title={<>{p.name}{p.tags.map(t => <span key={t} className="crm-tag">{t}</span>)}</>}
        meta={folded ? [!short && p.phone && formatPhone(p.phone)] : code}
        badges={folded ? null : consent}
        actions={folded ? null : <>{message}{note}{more}</>} />
      {folded && <div className="ph-acts">{message}{p.phone && <a className="btn-secondary cp-btn" href={`tel:${p.phone}`} data-testid="call-one"><Phone size={14} aria-hidden="true" /> Call</a>}{!p.phone && mayEdit && <AddNumber customer={p} className="btn-secondary cp-btn" />}{note}{more}</div>}
      {folded && !short && consent}
      {!folded && reach}
      {editingDates && <DatesEditor customerId={p.id} birthday={p.birthday} anniversary={p.anniversary} onClose={() => setEditingDates(false)} />}
      {editing && <EditDetails customer={p} onClose={() => setEditing(false)} />}
      {deleting && <DeleteCustomer customerId={p.id} onClose={() => setDeleting(false)} />}
      {messaging && <SendOne customerId={p.id} name={p.name} onClose={() => setMessaging(false)} />}
      {!short && <VisitsLine v={n.visits} name={p.name} show={folded ? 3 : 6} />}
      <div className="cp-nums" data-testid="numbers">
        <Num testid="num-spend" value={formatRupees(n.lifetimeSpend)}
          note={`${n.bills === 1 ? '1 bill' : `${n.bills} bills`}${n.online > 0 ? ` · ${n.online} online` : ''}`} />
        <Num testid="num-average" value={n.averageBill === null ? '—' : formatRupees(n.averageBill)} note={n.averageBillOver === 'year' ? 'a bill, last 12 months' : 'a bill'} />
        <Num testid="num-last" value={n.lastVisit ? formatDay(n.lastVisit) : n.hasPast ? 'Not known' : 'Not yet'} note={n.lastVisit ? `last visit, ${since(n.lastVisit)}` : n.hasPast ? 'last visit' : 'no visit yet'} />
        {n.loyaltyPoints > 0 && <Num testid="num-points" value={n.loyaltyPoints.toLocaleString('en-IN')} note="points" />}
        {n.storeCredit > 0 && <Num testid="num-credit" value={formatRupees(n.storeCredit)} note="store credit" />}
        {n.returns > 0 && <Num testid="num-returns" value={n.returns.toLocaleString('en-IN')} note={`${n.returns === 1 ? 'return' : 'returns'}, ${formatRupees(n.refunded)} refunded`} />}
      </div>
      {folded && (
        <details className="ph-more" data-testid="head-more">
          <summary>{short ? 'Number, address, birthday and offers' : 'Number, email, address and birthday'} <ChevronDown size={14} aria-hidden="true" /></summary>
          <div className="cp-reach"><span className="cp-reach-item">{code.filter(Boolean).join(', ')}</span></div>
          {reach}
          {short && consent}
        </details>
      )}
    </section>
  );
}

/** When she came, in words, with the dots: so whoever serves her knows (the owner, 12 Nov). */
function VisitsLine({ v, name, show }) {
  const story = visitStory(v, name);
  if (!story) return null;
  return (
    <div className="cp-visits" data-testid="visits-line">
      <p>{story.text}{story.away && <span className="vt-away" data-testid="visit-away"> {story.away}</span>}</p>
      {v.total >= 2 && v.datedCount > 0 && <VisitTrail v={v} show={show} note={false} />}
    </div>
  );
}

/**
 * WhatsApp consent, with the proof the DPDP Act asks for: who recorded it, and when. A button: it
 * opens the whole record (every yes, no and STOP, and where each came from).
 */
function Consent({ consent: c, customerId, name, inventoryHref, editable, hasPhone }) {
  const [open, setOpen] = useState(false);
  let tone = 'no';
  let icon = <CircleAlert size={15} />;
  let words = 'WhatsApp offers: not agreed yet';
  if (c.stoppedAt) {
    icon = <CircleSlash size={15} />;
    words = `Replied STOP on ${formatDay(c.stoppedAt)}: no offers on WhatsApp`;
  } else if (c.whatsappOffers) {
    const proof = [c.by ? `taken by ${c.by}` : null, c.at ? `on ${formatDay(c.at)}` : null].filter(Boolean).join(' ');
    tone = '';
    icon = <CircleCheck size={15} />;
    words = `WhatsApp offers: yes${proof ? ` · ${proof}` : ''}`;
  }
  return (
    <>
      <button type="button" className={`cp-consent${tone ? ` ${tone}` : ''}`} data-testid="consent" onClick={() => setOpen(true)} aria-haspopup="dialog">
        {icon} <span>{words}</span> <span className="cp-consent-more">{editable ? 'Change' : 'Record'} <ChevronRight size={14} /></span>
      </button>
      {open && <ConsentRecord customerId={customerId} name={name} inventoryHref={inventoryHref} editable={editable} hasPhone={hasPhone} onClose={() => setOpen(false)} />}
    </>
  );
}

function Num({ value, note, testid }) {
  return (
    <div className="cp-num" data-testid={testid}>
      <strong>{value}</strong>
      {note && <span>{note}</span>}
    </div>
  );
}

/** The Festivals tab: the same reading as What they wear, its festival part in full. */
function FestivalsTab({ customerId }) {
  const card = useCounterCard(customerId, readStore());
  if (card.isLoading) return <div className="crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Reading their festivals…</div>;
  if (card.isError) return <LoadFailed what="their festivals" error={card.error} onRetry={() => card.refetch()} />;
  return <FestivalBuying data={card.data.festivals} />;
}

function Timeline({ id, filters = true }) {
  const [kind, setKind] = useState('all');
  const phone = useMediaQuery('(max-width: 640px), (max-height: 500px)');
  const timeline = useTimeline(id, kind);
  const events = useMemo(() => (timeline.data?.pages ?? []).flatMap(p => p.events), [timeline.data]);
  // Past purchases are bills: they show under Everything and Bills, kept apart because they have no date.
  const past = usePast(id);
  const showPast = (kind === 'all' || kind === 'bills') && (past.data?.bills?.length ?? 0) > 0;

  // Grouped by day, in the order they came.
  const days = useMemo(() => {
    const out = [];
    for (const e of events) {
      const key = dayKey(e.at);
      if (!out.length || out[out.length - 1].key !== key) out.push({ key, heading: dayHeading(e.at), events: [] });
      out[out.length - 1].events.push(e);
    }
    return out;
  }, [events]);

  return (
    <section className="cp-timeline" data-testid="timeline">
      {filters && <div className="cp-tl-head">
        {/* On a phone one "Show" choice, never a row that scrolls aside (the owner's rule 2); on a computer the chips wrap. */}
        {phone ? (
          <label className="cp-tl-show"><span>Show</span>
            <Select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Show" data-testid="timeline-show">
              {FILTERS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
            </Select>
          </label>
        ) : (
          <div className="cp-chips cp-chips-wrap" role="group" aria-label="Show">
            {FILTERS.map(f => (
              <button key={f.key} type="button" aria-pressed={kind === f.key}
                className={`cp-chip${kind === f.key ? ' on' : ''}`} onClick={() => setKind(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>}

      {timeline.isLoading ? (
        <div className="crm-row crm-muted" aria-busy="true" style={{ padding: '12px 0' }}><Loader2 size={16} className="animate-spin" /> Loading the timeline…</div>
      ) : timeline.isError ? (
        <LoadFailed what="the timeline" error={timeline.error} onRetry={() => timeline.refetch()} />
      ) : events.length === 0 && showPast ? null : events.length === 0 ? (
        <div className="crm-empty" data-testid="timeline-empty">
          <h3>{kind === 'all' ? 'Nothing here yet' : 'None of these yet'}</h3>
          <p>{kind === 'all' ? 'Bills, returns, visits and messages appear here as they happen.' : 'Choose Everything to see all that happened with this customer.'}</p>
        </div>
      ) : (
        <div>
          {days.map(d => (
            <div key={d.key}>
              <div className="cp-day">{d.heading}</div>
              {d.events.map(e => <Event key={e.id} event={e} />)}
            </div>
          ))}
        </div>
      )}

      {timeline.hasNextPage && (
        <div className="crm-row" style={{ justifyContent: 'center', paddingTop: 6 }}>
          <button type="button" className="btn-secondary" disabled={timeline.isFetchingNextPage} onClick={() => timeline.fetchNextPage()}>
            {timeline.isFetchingNextPage ? 'Loading…' : 'Show earlier'}
          </button>
        </div>
      )}
      {showPast && !timeline.hasNextPage && <PastOnTimeline customerId={id} />}
    </section>
  );
}

function Event({ event: e }) {
  const k = KIND[e.kind] ?? KIND.note;
  const Icon = k.icon;
  const amount = amountText(e);
  return (
    <div className={`cp-ev${e.flag ? ` ${e.flag}` : ''}`} data-testid="event" data-kind={e.kind} data-id={e.id}>
      <div className={`cp-ico ${k.tone}`} aria-hidden="true"><Icon size={16} /></div>
      <div style={{ minWidth: 0 }}>
        <div className="cp-ev-title">{e.title}</div>
        {e.detail && (e.kind === 'note' ? <div className="cp-note">{e.detail}</div> : <div className="cp-ev-detail">{e.detail}</div>)}
      </div>
      <div className="cp-ev-end">
        {amount && <div className={`cp-amt${e.flag === 'cancelled' ? ' struck' : ''}`}>{amount}</div>}
        {/* A note carries a day, not a moment, so it has no time of its own. */}
        {!e.dayOnly && !dateOnly(e.at) && <div className="cp-when">{timeOf(e.at)}</div>}
      </div>
    </div>
  );
}
