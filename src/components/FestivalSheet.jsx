import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import Select from './common/Select';
import ConfirmDialog from './common/ConfirmDialog';
import { useRemoveFestival, useSaveFestival } from '../hooks/useFestivals';
import { useLatest } from '../hooks/useLatest';

/**
 * The shop's own festival, added or changed (the owner, 21 Dec: "adding festivals is not there"): a jatara, a temple
 * festival, the shop's anniversary sale. The same day every year, or a date set each year; a missing one is asked for,
 * never guessed. The server checks the name (no doubles) and the date, and its words are shown as they come.
 */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WINDOWS = [[7, '1 week before'], [14, '2 weeks before'], [21, '3 weeks before'], [28, '4 weeks before'], [42, '6 weeks before']];
const pad = (n) => String(n).padStart(2, '0');
const isLeap = (y) => new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1;

export default function FestivalSheet({ festival: f, today, onClose }) {
  const save = useSaveFestival();
  const remove = useRemoveFestival();
  const thisYear = Number(today.slice(0, 4));
  const start = f?.next?.date ?? null;
  const [name, setName] = useState(f?.name ?? '');
  const [yearly, setYearly] = useState(f ? !!f.yearly : null);
  const [d, setD] = useState({
    day: f?.yearly ? String(Number(f.yearly.slice(3))) : start ? String(Number(start.slice(8))) : '',
    month: f?.yearly ? String(Number(f.yearly.slice(0, 2))) : start ? String(Number(start.slice(5, 7))) : '',
    year: start ? start.slice(0, 4) : f?.needsDate ? String(f.needsDate) : ''
  });
  const [windowDays, setWindow] = useState(String(f?.windowDays ?? 21));
  const [error, setError] = useState(null);
  const [removing, setRemoving] = useState(false);
  const first = useRef(null);
  const closing = useLatest(() => { if (!save.isPending && !removing) onClose(); });
  useEffect(() => {
    const back = document.activeElement;
    first.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') closing.current(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); back?.focus?.(); };
  }, [closing]);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) { setError('Give the festival a name.'); return; }
    if (yearly === null) { setError('Choose: the same date every year, or you will set it each year.'); return; }
    if (!d.day || !d.month || (!yearly && !d.year)) { setError(yearly ? 'Choose its day and month.' : 'Choose its next date: day, month and year.'); return; }
    const md = `${pad(d.month)}-${pad(d.day)}`;
    // The same day every year is sent as that day; the server works out the next one, 29 February included.
    const body = yearly ? { yearly: true, day: md } : { yearly: false, date: `${d.year}-${md}` };
    if (!yearly && md === '02-29' && !isLeap(Number(d.year))) { setError(`There is no 29 February in ${d.year}. Choose another day.`); return; }
    try { await save.mutateAsync({ key: f?.key ?? null, name: name.trim(), windowDays: Number(windowDays), ...body }); onClose(); }
    catch (err) { setError(err?.message || 'The festival could not be saved. Try again.'); }
  };
  const pick = (k) => (e) => { setD(x => ({ ...x, [k]: e.target.value })); setError(null); };

  if (removing) {
    return (
      <ConfirmDialog title={`Remove ${f.name}?`} yes="Yes, remove it" no="Keep it" danger busy={remove.isPending} testid="festival-remove"
        onYes={() => remove.mutate(f.key, { onSuccess: onClose, onError: (e) => { setRemoving(false); setError(e?.message || 'It could not be removed. Try again.'); } })} onClose={() => setRemoving(false)}>
        <p>It goes from the list, and customers' pages no longer count buying for it. No bill is changed. To pause it instead, untick it.</p>
      </ConfirmDialog>
    );
  }
  return createPortal(
    <div className="cr-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) closing.current(); }}>
      <div className="cr-dialog cfm ed" role="dialog" aria-modal="true" aria-labelledby="fsn-title" data-testid="festival-sheet">
        <header className="cr-head">
          <div style={{ minWidth: 0 }}><h2 id="fsn-title">{f ? `Edit ${f.name}` : 'Add a festival'}</h2></div>
          <button type="button" className="crm-iconbtn" onClick={() => closing.current()} aria-label="Close"><X size={18} /></button>
        </header>
        <form className="ed-form" onSubmit={submit} noValidate>
          <label className="pe-field"><span>Name</span><input ref={first} className="input-field" value={name} onChange={(e) => { setName(e.target.value); setError(null); }} maxLength={40} placeholder="Gangamma Jatara" autoComplete="off" data-testid="fsn-name" /></label>
          <div className="cp-chips" role="radiogroup" aria-label="How often its date changes">
            {[[true, 'Same date every year'], [false, "I'll set it each year"]].map(([v, l]) => (
              <button key={l} type="button" role="radio" aria-checked={yearly === v} className={`cp-chip${yearly === v ? ' on' : ''}`} onClick={() => { setYearly(v); setError(null); }}>{l}</button>
            ))}
          </div>
          <div className="pe-field" role="group" aria-label={yearly ? 'Date' : 'Next date'}><span>{yearly ? 'Date' : 'Next date'}</span>
            <div className={`fsn-date${yearly ? '' : ' y'}`}>
              <Select value={d.day} onChange={pick('day')} aria-label="Day"><option value="">Day</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={String(i + 1)}>{i + 1}</option>)}</Select>
              <Select value={d.month} onChange={pick('month')} aria-label="Month"><option value="">Month</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}</Select>
              {!yearly && <Select value={d.year} onChange={pick('year')} aria-label="Year"><option value="">Year</option>{[0, 1, 2].map(i => <option key={i} value={String(thisYear + i)}>{thisYear + i}</option>)}</Select>}
            </div>
          </div>
          <div className="pe-field" role="group" aria-label="Bills count from"><span>Bills count from</span>
            <Select value={windowDays} onChange={(e) => setWindow(e.target.value)} aria-label="Bills count from">{WINDOWS.map(([v, l]) => <option key={v} value={String(v)}>{l}</option>)}</Select>
          </div>
          {yearly === false && <p className="pe-hint">When its next date is missing, the owner is reminded. CRM never guesses one.</p>}
          {error && <p className="pe-err" role="alert" data-testid="fsn-error">{error}</p>}
          <div className="pe-btns">
            <button type="submit" className="btn-primary" disabled={save.isPending} data-testid="fsn-save">{save.isPending && <Loader2 size={14} className="animate-spin" />} {f ? 'Save' : 'Add festival'}</button>
            <button type="button" className="btn-secondary" disabled={save.isPending} onClick={onClose}>Cancel</button>
            {f && <button type="button" className="pe-danger fsn-remove" disabled={save.isPending} onClick={() => setRemoving(true)} data-testid="fsn-remove">Remove</button>}
          </div>
        </form>
      </div>
    </div>, document.body);
}
