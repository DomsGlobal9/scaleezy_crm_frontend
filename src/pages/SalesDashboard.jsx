import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { enoughToSuggest, useSettled } from '../utils/suggest';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LayoutDashboard, Loader2, MapPin, Search, ShieldOff, UserPlus, DoorOpen, ListChecks, Hand, X, ChevronDown, QrCode } from 'lucide-react';
import { usePermission } from '../hooks/usePermission';
import { useStores } from '../hooks/useCounter';
import { useAddCustomer, useCloseVisit, useFindCustomer, useNotHere, useNotHereUndo, useReopenVisit, useSalesDashboard, useStartVisit } from '../hooks/useSales';
import { readStore, STORE_KEY } from '../components/WhatTheyWear';
import { formatPhone } from '../utils/phone';
import { formatRupees } from '../utils/money';
import { minutesAgo } from '../utils/dates';
import Select from '../components/common/Select';
import LoadFailed from '../components/LoadFailed';
import SalesCues from '../components/SalesCues';
import { useLatest } from '../hooks/useLatest';

import { TitleWithHelp } from '../components/common/PageHelp';
/** One empty list for every render, so effects that watch the list run only when it really changes. */
const NONE = [];

/**
 * Shop floor (the owner's OK, 11 Nov): the salesperson's own screen. The customer in front of them
 * comes first: who is in the shop (door QR, or started here by phone), what to know before saying hello,
 * and one tap to look after them. Then who to talk to today, and their own week.
 */
export default function SalesDashboard() {
  const { can, isOwner } = usePermission();
  const navigate = useNavigate();
  const [storeId, setStoreId] = useState(readStore);
  const stores = useStores();
  const storeList = stores.data ?? NONE;
  const store = storeList.find(s => s.id === storeId) ?? null;
  const dash = useSalesDashboard(store?.name);
  const start = useStartVisit();
  const d = dash.data;
  // Several stores and none chosen yet (owner's test, 18 Dec): asked in a pop-up when it matters (serving someone, or
  // "Choose your store"), never as orange text in the page. What they pressed carries on once a store is chosen.
  const [asking, setAsking] = useState(null);
  const needsStore = !store && storeList.length > 1;

  useEffect(() => { try { storeId ? localStorage.setItem(STORE_KEY, storeId) : localStorage.removeItem(STORE_KEY); } catch { /* fine */ } }, [storeId]);
  // Only one store to work in (the shop's only store, or the only one Team members gives them): that one.
  // A remembered store that is not one of theirs any more is dropped.
  useEffect(() => {
    if (!storeList.length) return;
    if (storeId && !storeList.some(s => s.id === storeId)) setStoreId(storeList.length === 1 ? storeList[0].id : '');
    else if (!storeId && storeList.length === 1) setStoreId(storeList[0].id);
  }, [storeList, storeId]);

  const [finding, setFinding] = useState(false);
  const serve = async (body, picked = store) => {
    let chosen = picked;
    let list = storeList;
    // Pressed before the stores have arrived (sphl, 23 Dec): "not known yet" is not "no stores". Wait for them, or the
    // visit would start in no store and never show below.
    if (!chosen && !stores.data) {
      setFinding(true);
      const got = await stores.refetch();
      setFinding(false);
      if (!got.data) { toast.error('Your stores could not be loaded just now. Please try again.'); return; }
      list = got.data;
      chosen = list.find(s => s.id === storeId) ?? (list.length === 1 ? list[0] : null);
    }
    // Someone who came in by a store's door QR is already in that store: nothing to ask.
    if (!chosen && list.length > 1 && !body.arrivalId) { setAsking({ then: body }); return; }
    try {
      const v = await start.mutateAsync({ ...body, storeName: chosen?.name ?? null, locationId: chosen?.id ?? null });
      navigate(`/sales/visit/${v.id}`);
    } catch (err) { toast.error(err?.message || 'Could not start serving this customer.'); }
  };

  if (!can('crm:sales')) {
    return (
      <div className="crm-notice"><div className="crm-card">
        <ShieldOff size={28} style={{ color: 'var(--accent-warning)' }} />
        <h2>Shop floor is not part of your role</h2>
        <p>Serving customers on Shop floor needs the Sales access in CRM. Ask whoever manages your team if you need it.</p>
      </div></div>
    );
  }
  const hello = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const first = (d?.me?.name ?? '').trim().split(/\s+/)[0];

  return (
    <main className="crm-page sd-page">
      <div className="crm-head">
        <div style={{ minWidth: 0 }}>
          <TitleWithHelp id="sales"><h1><LayoutDashboard size={24} aria-hidden="true" /> Shop floor</h1></TitleWithHelp>
          <p>{hello}{first ? `, ${first}` : ''}. The customer in front of you first.</p>
        </div>
        {storeList.length > 0 && (
          <div className="sd-head-tools">
            <div className="ct-store">
              <MapPin size={15} aria-hidden="true" />
              <Select value={storeId} onChange={(e) => setStoreId(e.target.value)} aria-label="Your store">
                <option value="">Choose your store</option>
                {storeList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </div>
            {/* The standee for the store chosen: a button of its own, never squeezed into the picker. */}
            {store && (
              <Link className="btn-secondary sd-qr-btn" to={`/door-qr?locationId=${encodeURIComponent(store.id)}`} data-testid="sd-door-qr" title={`Print the door QR for ${store.name}`}>
                <QrCode size={16} aria-hidden="true" /> Door QR
              </Link>
            )}
          </div>
        )}
      </div>

      {d && (
        <div className="sd-stats" data-testid="sd-stats">
          <div className="crm-card sd-stat"><b>{d.stats.inShop}</b><span>in the shop</span></div>
          <div className="crm-card sd-stat"><b>{d.stats.toTalk}</b><span>to talk to today</span></div>
          <div className="crm-card sd-stat"><b>{formatRupees(d.stats.broughtBack)}</b><span>brought back this week</span></div>
        </div>
      )}

      {asking && <StorePick stores={storeList} onLater={() => setAsking(null)}
        onPick={(id) => { const s = storeList.find(x => x.id === id); setStoreId(id); const then = asking.then; setAsking(null); if (then && s) serve(then, s); }} />}
      <FindCustomer onServe={(body) => serve(body)} busy={start.isPending || finding} mayAdd={can('crm:customer:create')} needsStore={needsStore} onChooseStore={() => setAsking({ then: null })} />

      <section aria-labelledby="sd-in-h">
        <div className="td-sec-head"><h2 id="sd-in-h"><DoorOpen size={17} aria-hidden="true" /> In the shop now</h2><span className="crm-muted">From the door QR, and customers started here</span></div>
        {dash.isLoading ? (
          <div className="crm-card crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Checking the shop…</div>
        ) : dash.isError ? (
          <div className="crm-card"><LoadFailed what="the Shop floor" error={dash.error} onRetry={() => dash.refetch()} /></div>
        ) : d.inShop.length === 0 ? (
          <div className="crm-card ct-quiet" data-testid="sd-nobody">Nobody in the shop yet. When a customer comes to you, type their number above.</div>
        ) : (
          <ul className="sd-people">
            {d.inShop.map(p => (
              <li key={p.key} className={`crm-card sd-person${!p.taken ? ' free' : ''}${p.taken?.byMe ? ' mine' : ''}`} data-testid="sd-person">
                <div className="sd-person-top">
                  <div style={{ minWidth: 0 }}>
                    <strong>{p.name || (p.phone ? formatPhone(p.phone) : 'Someone')}</strong>
                    <span className="crm-muted"> · {p.via === 'door' ? `came in ${minutesAgo(p.since)}` : `started ${minutesAgo(p.since)}`}</span>
                  </div>
                  <span className={`sd-tag${!p.taken ? ' warn' : p.taken.byMe ? ' good' : ''}`} data-testid="sd-taken">
                    {!p.taken ? 'Nobody yet' : p.taken.byMe ? 'With you' : <><Hand size={12} aria-hidden="true" /> With {p.taken.byName || 'someone'}</>}
                  </span>
                </div>
                {p.customerId ? <SalesCues cues={p.cues} max={4} /> : <p className="crm-muted sd-small">Not a customer yet. Add their name when you take them.</p>}
                <div className="sd-actions">
                  {p.taken?.byMe && p.taken.visitId && <Link className="btn-primary" to={`/sales/visit/${p.taken.visitId}`}>Continue</Link>}
                  {!p.taken && <button type="button" className="btn-primary" disabled={start.isPending || finding} onClick={() => serve({ arrivalId: p.arrivalId, customerId: p.customerId })} data-testid="sd-take">I'll take this</button>}
                  {p.customerId && <Link className="btn-secondary" to={`/customers/${p.customerId}`}>Full story</Link>}
                  <CloseCard person={p} isOwner={isOwner} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {d && d.toTalk.length > 0 && (
        <section aria-labelledby="sd-talk-h">
          <div className="td-sec-head"><h2 id="sd-talk-h"><ListChecks size={17} aria-hidden="true" /> To do today</h2><Link to="/today" className="si-link">See all {d.stats.toTalk}</Link></div>
          <ul className="crm-card sd-talk">
            {d.toTalk.map(t => (
              <li key={t.key}><Link to={`/customers/${t.customerId}`}><strong>{t.name}</strong></Link> <span className="crm-muted">· {TALK_WHY[t.kind] ?? 'to talk to'}</span></li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

const TALK_WHY = { promise: 'you promised to get back to them', stock: 'asked to be told when something comes in', notseen: 'a regular you have not seen lately' };

/** "Customer with you?": their number (or name, or a bill), then one tap to look after them, or add them. */
/** Which store they are in, once: remembered on this phone after that. */
function StorePick({ stores, onPick, onLater }) {
  const first = useRef(null);
  const opener = useRef(document.activeElement);
  const later = useLatest(onLater);
  useEffect(() => {
    first.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') later.current(); };
    window.addEventListener('keydown', onKey);
    const back = opener.current;
    return () => { window.removeEventListener('keydown', onKey); back?.focus?.(); };
  }, [later]);
  return createPortal(
    <div className="cr-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onLater(); }}>
      <div className="cr-dialog cfm" role="dialog" aria-modal="true" aria-labelledby="sp-title" data-testid="store-pick">
        <header className="cr-head">
          <div style={{ minWidth: 0 }}><h2 id="sp-title">Which store are you in?</h2><p>The pieces you show are the ones in stock there. This phone remembers it.</p></div>
          <button type="button" className="crm-iconbtn" onClick={onLater} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="sp-stores">
          {stores.map((s, i) => (
            <button key={s.id} ref={i === 0 ? first : undefined} type="button" className="sp-store" onClick={() => onPick(s.id)} data-testid="store-pick-one">
              <MapPin size={16} aria-hidden="true" /> {s.name}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}

function FindCustomer({ onServe, busy, mayAdd, needsStore, onChooseStore }) {
  const [typed, setTyped] = useState('');
  // The rule every search box follows (7 Dec): about 250 ms after the last key, from 2 letters or 4 digits.
  const settled = useSettled(typed);
  const q = enoughToSuggest(settled) ? settled : '';
  const found = useFindCustomer(q);
  const f = found.data;
  const isPhone = !!f?.phone;
  return (
    <section className="crm-card sd-find" aria-labelledby="sd-find-h">
      <h2 id="sd-find-h">Customer with you?</h2>
      <div className="ct-phone">
        <Search size={18} aria-hidden="true" />
        <input className="input-field" type="search" autoComplete="off" placeholder="Mobile, name or bill no." aria-label="Their mobile number, name or a bill number"
          value={typed} onChange={(e) => setTyped(e.target.value)} data-testid="sd-find" />
      </div>
      {needsStore && <p className="sd-small">No store chosen yet. <button type="button" className="sd-link" onClick={onChooseStore} data-testid="store-choose">Choose your store</button></p>}
      {found.isError && <p className="si-error" role="alert">{found.error?.message}</p>}
      {f && f.people.length > 0 && (
        <ul className="sd-found" data-testid="sd-found">
          {f.people.map(p => (
            <li key={p.id}>
              <div style={{ minWidth: 0 }}><strong>{p.name}</strong> <span className="crm-muted">{p.phone ? formatPhone(p.phone) : ''}{p.matched ? ` · ${p.matched}` : ''}</span></div>
              <button type="button" className="btn-primary" disabled={busy} onClick={() => onServe({ customerId: p.id })} data-testid="sd-serve">I'll take this</button>
            </li>
          ))}
        </ul>
      )}
      {f && isPhone && f.people.length === 0 && (
        mayAdd ? <AddCustomer phone={f.phone} near={f.near} onServe={onServe} busy={busy} />
          : <p className="sd-small" data-testid="sd-not-customer">Nobody has {formatPhone(f.phone)} yet. Adding customers is not part of your role.</p>
      )}
      {f && !isPhone && q && f.people.length === 0 && <p className="crm-muted sd-small" data-testid="sd-none">Nothing matches "{q}". For a new customer, type their mobile number.</p>}
      <button type="button" className="si-link sd-nophone" disabled={busy} onClick={() => onServe({})} data-testid="sd-no-phone">No phone? Continue without one</button>
    </section>
  );
}

const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A new customer: their name, their answer about WhatsApp offers (asked, never assumed), a birthday if they like. */
/**
 * Closing a card (the owner, 12 Nov; the sales session's review). A walk-in nobody is serving: "Not here",
 * at once, with Undo for 10 seconds (a mis-tap would otherwise hide someone still waiting). A visit:
 * "Left the shop" (ends it as Finish does, no sale; Undo for 10 seconds) or "Remove: started by mistake"
 * (deletes it, so it asks once more). Visits only for the person serving them and the owner.
 */
const UNDO_SHOWN_MS = 10_000;
function undoToast(text, onUndo) {
  toast((t) => (
    <span className="sd-undo" data-testid="sd-undo-toast">
      {text}
      <button type="button" className="si-link" onClick={() => { toast.dismiss(t.id); onUndo(); }} data-testid="sd-undo">Undo</button>
    </span>
  ), { duration: UNDO_SHOWN_MS });
}

function CloseCard({ person: p, isOwner }) {
  const [open, setOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const close = useCloseVisit();
  const notHere = useNotHere();
  const notHereUndo = useNotHereUndo();
  const reopen = useReopenVisit();
  const who = (p.name ?? '').trim().split(/\s+/)[0] || 'them';
  const visitId = p.taken?.visitId;
  const mayClose = !!visitId && (p.taken.byMe || isOwner);
  const mayNotHere = !!p.arrivalId && !visitId;
  if (!mayClose && !mayNotHere) return null;
  const failed = (err) => toast.error(err?.message || 'That could not be done just now. Try again.');
  const undo = async (fn) => { try { await fn(); toast.success('Back on the list.'); } catch (err) { failed(err); } };

  const goneNow = async () => {
    try {
      await notHere.mutateAsync(p.arrivalId);
      undoToast(`${p.name ? who : 'The walk-in'} is off the list.`, () => undo(() => notHereUndo.mutateAsync(p.arrivalId)));
    } catch (err) { failed(err); }
  };
  const leftShop = async () => {
    try {
      await close.mutateAsync({ visitId, how: 'left' });
      setOpen(false);
      undoToast(`Visit closed${p.customerId ? `, saved on ${who}'s timeline` : ''}.`, () => undo(() => reopen.mutateAsync(visitId)));
    } catch (err) { failed(err); }
  };
  const remove = async () => {
    try { await close.mutateAsync({ visitId, how: 'mistake' }); setOpen(false); toast.success('Visit removed.'); } catch (err) { failed(err); }
  };

  if (mayNotHere) {
    return (
      <button type="button" className="si-link sd-close" disabled={notHere.isPending} onClick={goneNow} data-testid="sd-not-here">
        <X size={13} aria-hidden="true" /> Not here
      </button>
    );
  }
  return (
    <>
      <button type="button" className="si-link sd-close" onClick={() => { setOpen(o => !o); setConfirmRemove(false); }} aria-expanded={open} data-testid="sd-close">
        Close <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className="sd-close-box" role="group" aria-label={`Close the card for ${who}`} data-testid="sd-close-box">
          {!confirmRemove ? (
            <>
              <button type="button" className="sd-close-choice" disabled={close.isPending} onClick={leftShop} data-testid="sd-close-left">
                <b>Left the shop</b><span>Ends the visit with no sale. What they tried is saved on their timeline. You can undo it for a few seconds.</span>
              </button>
              <button type="button" className="sd-close-choice danger" disabled={close.isPending} onClick={() => setConfirmRemove(true)} data-testid="sd-close-mistake">
                <b>Remove: started by mistake</b><span>Deletes this visit. Nothing is saved{p.arrivalId ? ', and the walk-in is back to "Nobody yet"' : ''}.</span>
              </button>
              <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Keep</button>
            </>
          ) : (
            <>
              <p className="sd-small" style={{ margin: 0 }}>Remove this visit? It cannot be undone.</p>
              <div className="sd-actions">
                <button type="button" className="btn-danger" disabled={close.isPending} onClick={remove} data-testid="sd-remove-yes">Yes, remove it</button>
                <button type="button" className="btn-secondary" onClick={() => setConfirmRemove(false)}>Keep</button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

function AddCustomer({ phone, near, onServe, busy }) {
  const add = useAddCustomer();
  const [name, setName] = useState('');
  const [offers, setOffers] = useState(null);
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [error, setError] = useState(null);
  const [suggest, setSuggest] = useState(near ?? []);
  useEffect(() => { setSuggest(near ?? []); }, [phone]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (confirmNew = false) => {
    setError(null);
    try {
      const r = await add.mutateAsync({ name, phone, offers: offers === 'yes' ? true : offers === 'no' ? false : undefined, birthday: day && month ? `${month}-${day}` : undefined, confirmNew });
      if (!r.customerId && r.near?.length) { setSuggest(r.near); return; }
      if (offers && !r.existing && r.offers !== 'saved' && r.offers !== 'not_asked') toast(`${r.name} is added. Their answer about offers was not saved: ask again on their page.`);
      else toast.success(r.existing ? `${r.name} already has this number: opening their page.` : `${r.name} is added. The till finds them by this number.`);
      onServe({ customerId: r.customerId });
    } catch (err) { setError(err?.message || 'The customer could not be added just now. Try again.'); }
  };
  return (
    <div className="sd-add" data-testid="sd-add">
      <p className="sd-small"><UserPlus size={15} aria-hidden="true" /> <strong>Not a customer yet.</strong> Nobody has {formatPhone(phone)}.</p>
      {suggest.length > 0 && (
        <div className="sd-near" role="status" data-testid="sd-near">
          {suggest.map(n => (
            <div key={n.id} className="sd-near-row"><span><b>Is this {n.name}?</b> {formatPhone(n.phone)} differs by one digit.</span>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => onServe({ customerId: n.id })}>Yes, that's them</button></div>
          ))}
        </div>
      )}
      <label className="sd-field"><span>Name</span><input className="input-field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label="Their name" data-testid="sd-name" /></label>
      <div className="sd-field"><span>May we send them offers on WhatsApp? Ask them.</span>
        <div className="sd-chips" role="radiogroup" aria-label="Offers on WhatsApp">
          {[['yes', 'Said yes'], ['no', 'Said no'], [null, "Didn't ask"]].map(([k, l]) => (
            <button key={l} type="button" role="radio" aria-checked={offers === k} className={`sd-chip${offers === k ? ' on' : ''}`} onClick={() => setOffers(k)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="sd-field"><span>Birthday (optional)</span>
        <div className="sd-bday">
          <Select value={day} onChange={(e) => setDay(e.target.value)} aria-label="Birthday day"><option value="">Day</option>{DAYS.map(x => <option key={x} value={x}>{Number(x)}</option>)}</Select>
          <Select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Birthday month"><option value="">Month</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}</Select>
        </div>
      </div>
      {error && <p className="si-error" role="alert" data-testid="sd-add-error">{error}</p>}
      <div className="sd-actions">
        <button type="button" className="btn-primary" disabled={add.isPending || busy || !name.trim()} onClick={() => save(false)} data-testid="sd-add-save">{add.isPending ? <Loader2 size={14} className="animate-spin" /> : `Add ${name.trim().split(/\s+/)[0] || 'them'} and start`}</button>
        {suggest.length > 0 && <button type="button" className="btn-secondary" disabled={add.isPending || !name.trim()} onClick={() => save(true)} data-testid="sd-add-anyway">Add as new anyway</button>}
      </div>
    </div>
  );
}
