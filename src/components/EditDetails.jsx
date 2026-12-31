import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Loader2, X } from 'lucide-react';
import { usePermission } from '../hooks/usePermission';
import { useCompare, useSaveDetails } from '../hooks/useProfileEdit';
import { useLatest } from '../hooks/useLatest';
import { formatPhone } from '../utils/phone';
import { DayMonth, fromDayMonth, toDayMonth } from './DatesEditor';

/**
 * Edit a customer (the owner, 21 Dec: "everything need to accessible in CRM"; mockups/edit-and-festivals.html): name,
 * number, email, dates, company, GST number and address in one form, or only the number ("Add number", where a missing
 * one stops somebody). Only what was changed is sent, so two people editing different things never undo each other.
 *
 * What cannot simply be saved is asked in the same pop-up, before anything is saved (the server decides, never this
 * screen): the number is somebody else's; it is one digit from somebody's; or it replaces one they already have.
 */
const isPlain = (a) => !a.label && !a.phone && !a.pincode;
const called = (c) => `${c.name}${c.code ? `, ${c.code}` : ''}`;

export default function EditDetails({ customer: p, only, onClose }) {
  const phoneOnly = only === 'phone';
  // Only the name and the number: a lead (only="who"), where the rest of their details are not at hand to show.
  const whoOnly = only === 'who';
  const save = useSaveDetails(p.id);
  const [was] = useState(() => ({
    name: p.name ?? '', phone: p.phone ? formatPhone(p.phone) : '', email: p.email ?? '', birthday: p.birthday ?? null, anniversary: p.anniversary ?? null,
    companyName: p.companyName ?? '', gstNumber: p.gstNumber ?? '', address: (p.addresses ?? []).find(isPlain)?.line ?? ''
  }));
  const savedAddresses = (p.addresses ?? []).filter(a => !isPlain(a) && a.kind !== 'billing').length;
  const billing = (p.addresses ?? []).find(a => a.kind === 'billing')?.line;
  const [f, setF] = useState(() => ({ ...was, birthday: toDayMonth(was.birthday), anniversary: toDayMonth(was.anniversary) }));
  const [error, setError] = useState(null);
  const [ask, setAsk] = useState(null);
  const [offersOnNew, setOffersOnNew] = useState(false);
  // What was already answered in this pop-up, for the number it was about.
  const answered = useRef({});
  const first = useRef(null);
  const closing = useLatest(() => { if (!save.isPending) onClose(); });
  useEffect(() => {
    const back = document.activeElement;
    first.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') closing.current(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); back?.focus?.(); };
  }, [closing]);

  const set = (k) => (e) => { setF(x => ({ ...x, [k]: e.target.value })); setError(null); if (k === 'phone') answered.current = {}; };
  const change = () => {
    const out = {};
    for (const k of phoneOnly ? ['phone'] : whoOnly ? ['name', 'phone'] : ['name', 'phone', 'email', 'companyName', 'gstNumber', 'address']) if (f[k].trim() !== was[k]) out[k] = f[k].trim();
    if (!phoneOnly && !whoOnly) for (const k of ['birthday', 'anniversary']) {
      if (!!f[k].day !== !!f[k].month) throw new Error(`Choose both the day and the month of the ${k}, or press Clear.`);
      const next = fromDayMonth(f[k]);
      if (next !== was[k]) out[k] = next;
    }
    return out;
  };
  const submit = async (e, more = {}) => {
    e?.preventDefault();
    setError(null);
    answered.current = { ...answered.current, ...more };
    try {
      const body = change();
      if (phoneOnly && !f.phone.trim()) { setError('Type their mobile number.'); return; }
      if (!Object.keys(body).length) { onClose(); return; }
      const r = await save.mutateAsync({ ...body, ...answered.current });
      if (!r.saved) { setAsk(r.ask); return; }
      if (r.offersNote) toast.error(r.offersNote, { duration: 8000 });
      else toast.success(r.offersEnded ? 'Saved. Offers on WhatsApp are off until they agree on the new number.' : phoneOnly ? 'Number saved.' : 'Details saved.');
      onClose();
    } catch (err) { setAsk(null); setError(err?.message || 'Their details could not be saved. Try again.'); }
  };
  const again = () => { setAsk(null); setTimeout(() => document.getElementById('ed-phone')?.focus(), 0); };

  const title = ask?.kind === 'taken' ? `This number is ${ask.customer.name}'s`
    : ask?.kind === 'near' ? (ask.near.length === 1 ? `Is this ${ask.near[0].name}?` : 'Is this one of these people?')
    : ask?.kind === 'change' ? `Change ${p.name}'s number?`
    : phoneOnly ? `${p.hasWrongNumber ? 'Correct' : 'Add'} ${p.name}'s number` : `Edit ${p.name}`;
  return createPortal(
    <div className="cr-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) closing.current(); }}>
      <div className={`cr-dialog cfm ed${phoneOnly || whoOnly || ask ? '' : ' ed-wide'}`} role="dialog" aria-modal="true" aria-labelledby="ed-title" data-testid="edit-details" data-ask={ask?.kind}>
        <header className="cr-head">
          <div style={{ minWidth: 0 }}><h2 id="ed-title">{title}</h2></div>
          <button type="button" className="crm-iconbtn" onClick={() => closing.current()} aria-label="Close"><X size={18} /></button>
        </header>
        {ask?.kind === 'taken' ? <Taken ask={ask} mine={p} onAgain={again} onGo={onClose} />
          : ask?.kind === 'near' ? <Near ask={ask} busy={save.isPending} onRight={() => submit(null, { confirmNear: true })} onAgain={again} onGo={onClose} />
          : ask?.kind === 'change' ? (
            <>
              <div className="cfm-body">
                <p>From {formatPhone(ask.from)} to <b>{formatPhone(ask.phone)}</b>. The till will find them, their points and their credit by the new number.</p>
                {ask.agreed && (
                  <label className="gr-check ed-offers"><input type="checkbox" checked={offersOnNew} onChange={(e) => setOffersOnNew(e.target.checked)} data-testid="ed-offers" />
                    <span>They agree to WhatsApp offers on the new number<small>They said yes on the old number. It does not carry over unless you ask them and tick this.</small></span></label>
                )}
                {ask.stopped && <p>They replied STOP to offers, so offers stay off. Only they can start them again.</p>}
              </div>
              <div className="pe-btns">
                <button type="button" className="btn-primary" disabled={save.isPending} onClick={() => submit(null, { confirmPhone: true, offersOnNew })} data-testid="ed-change-yes">{save.isPending && <Loader2 size={14} className="animate-spin" />} Yes, change it</button>
                <button type="button" className="btn-secondary" disabled={save.isPending} onClick={again}>Not now</button>
              </div>
            </>
          ) : (
            <form className="ed-form" onSubmit={submit} noValidate>
              {!phoneOnly && <label className="pe-field"><span>Name</span><input ref={first} className="input-field" value={f.name} onChange={set('name')} maxLength={200} autoComplete="off" data-testid="ed-name" /></label>}
              <div className={phoneOnly || whoOnly ? '' : 'ed-two'}>
                <label className="pe-field"><span>Mobile number</span><input id="ed-phone" ref={phoneOnly ? first : undefined} className="input-field" value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="off" maxLength={24} data-testid="ed-phone" /></label>
                {!phoneOnly && !whoOnly && <label className="pe-field"><span>Email</span><input className="input-field" type="email" value={f.email} onChange={set('email')} maxLength={200} autoComplete="off" data-testid="ed-email" /></label>}
              </div>
              {!phoneOnly && !whoOnly && (
                <>
                  <div className="ed-two">
                    <DayMonth label="Birthday" value={f.birthday} onChange={(v) => { setF(x => ({ ...x, birthday: v })); setError(null); }} />
                    <DayMonth label="Anniversary" value={f.anniversary} onChange={(v) => { setF(x => ({ ...x, anniversary: v })); setError(null); }} />
                  </div>
                  <label className="pe-field"><span>Address</span><textarea className="ms-area" rows={2} value={f.address} onChange={set('address')} maxLength={500} data-testid="ed-address" />
                    {savedAddresses > 0 && <small className="pe-hint">{savedAddresses === 1 ? 'The address saved with their online order stays as it is.' : `The ${savedAddresses} addresses saved with their online orders stay as they are.`}</small>}
                    {billing && <small className="pe-hint">Their billing address stays as it is: {billing}</small>}</label>
                  <div className="ed-two">
                    <label className="pe-field"><span>Company (for a business)</span><input className="input-field" value={f.companyName} onChange={set('companyName')} maxLength={120} autoComplete="off" data-testid="ed-company" /></label>
                    <label className="pe-field"><span>GST number (for a business)</span><input className="input-field" value={f.gstNumber} onChange={set('gstNumber')} maxLength={20} autoComplete="off" data-testid="ed-gst" /></label>
                  </div>
                </>
              )}
              {error && <p className="pe-err" role="alert" data-testid="ed-error">{error}</p>}
              <div className="pe-btns">
                <button type="submit" className="btn-primary" disabled={save.isPending} data-testid="ed-save">{save.isPending && <Loader2 size={14} className="animate-spin" />} {phoneOnly ? 'Save number' : 'Save'}</button>
                <button type="button" className="btn-secondary" disabled={save.isPending} onClick={onClose}>Cancel</button>
              </div>
            </form>
          )}
      </div>
    </div>, document.body);
}

/** Never two people with one number: whose it is, and the ways on. */
function Taken({ ask, mine, onAgain, onGo }) {
  const { can } = usePermission();
  const navigate = useNavigate();
  const compare = useCompare();
  const go = async () => {
    try { const r = await compare.mutateAsync({ a: mine.id, b: ask.customer.id }); onGo(); navigate(`/duplicates?pair=${r.id}`); }
    catch (e) { toast.error(e?.message || 'They could not be put side by side just now.'); }
  };
  const merges = can('crm:customer:merge');
  return (
    <>
      <div className="cfm-body">
        <p>{formatPhone(ask.phone)} is on <b>{called(ask.customer)}</b>. Nothing was changed on {mine.name}.</p>
        {merges && <p>If they are one person, compare the two and merge them. Merging asks first.</p>}
      </div>
      <div className="pe-btns">
        {merges && <button type="button" className="btn-primary" disabled={compare.isPending} onClick={go} data-testid="ed-compare">{compare.isPending && <Loader2 size={14} className="animate-spin" />} Compare the two</button>}
        <Link className="btn-secondary" to={`/customers/${ask.customer.id}`} onClick={onGo}>Open {ask.customer.name}</Link>
        <button type="button" className="btn-secondary" onClick={onAgain} data-testid="ed-again">Use another number</button>
      </div>
    </>
  );
}

function Near({ ask, busy, onRight, onAgain, onGo }) {
  return (
    <>
      <div className="cfm-body">
        <p>{formatPhone(ask.phone)} is one digit away from a number you already have:</p>
        <ul className="ed-near">{ask.near.map(n => <li key={n.id}><span><b>{called(n)}</b> {formatPhone(n.phone)}</span><Link className="btn-secondary" to={`/customers/${n.id}`} onClick={onGo}>Yes, open them</Link></li>)}</ul>
      </div>
      <div className="pe-btns">
        <button type="button" className="btn-primary" disabled={busy} onClick={onRight} data-testid="ed-right">{busy && <Loader2 size={14} className="animate-spin" />} No, the number is right</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={onAgain}>Change the number</button>
      </div>
    </>
  );
}

/** "Add number", wherever a missing number stops somebody: the customer's page, a wish, money owed, a lead. */
export function AddNumber({ customer, className = 'pe-chg', label = 'Add number', fallback = null }) {
  const { can } = usePermission();
  const [open, setOpen] = useState(false);
  if (!can('crm:customer:update')) return fallback;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label={`${label}: ${customer.name}`} data-testid="add-number">{label}</button>
      {open && <EditDetails customer={{ id: customer.id, name: customer.name, phone: null, hasWrongNumber: !!customer.phone }} only="phone" onClose={() => setOpen(false)} />}
    </>
  );
}
