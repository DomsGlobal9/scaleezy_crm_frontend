import { useState } from 'react';
import toast from 'react-hot-toast';
import { cameFrom } from '../utils/backTo';
import { Loader2, Plus, ShieldOff } from 'lucide-react';
import { usePermission } from '../hooks/usePermission';
import { useFestivals, useSetFestivalOn, useSetFestivalDate } from '../hooks/useFestivals';
import LoadFailed from '../components/LoadFailed';
import RecordHeader from '../components/common/RecordHeader';
import FestivalSheet from '../components/FestivalSheet';

/**
 * The shop's festivals (the owner approved the mockup, 28 Oct): which ones count as festival buying
 * on a customer's reading, and each one's next date. Dasara, Diwali, Ugadi and Ramzan move with the
 * moon; their dates come built in and the owner can correct one. Seen by anyone who sees customers;
 * changed by the owner and admins.
 */
const longDay = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export default function Festivals({ embedded = false }) {
  const { can } = usePermission();
  const list = useFestivals();
  const [fromSettings] = useState(() => /^\/settings/.test(cameFrom('/festivals') ?? ''));
  const mayManage = can('crm:shop');
  const [sheet, setSheet] = useState(null); // 'new', or one of the shop's own

  if (!can('crm:customer:view')) {
    return (
      <div className="crm-notice"><div className="crm-card">
        <ShieldOff size={28} style={{ color: 'var(--accent-warning)' }} />
        <h2>You cannot see customers</h2>
        <p>Your role does not include seeing customers. Ask whoever manages your team if you need this.</p>
      </div></div>
    );
  }

  const body = list.isLoading ? (
    <div className="crm-card crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Loading the festivals…</div>
  ) : list.isError ? (
    <div className="crm-card"><LoadFailed what="the festivals" error={list.error} onRetry={() => list.refetch()} /></div>
  ) : (
    <ul className="crm-card fs-list" data-testid="festival-list">
      {list.data.festivals.map(f => <FestivalRow key={f.key} f={f} mayManage={mayManage} onEdit={() => setSheet(f)} />)}
    </ul>
  );
  // Inside Settings (the owner's flows, 18 Dec): the list itself, no page of its own to go to and come back from.
  const add = mayManage && list.data && <button type="button" className="btn-primary" onClick={() => setSheet('new')} data-testid="festival-add"><Plus size={16} aria-hidden="true" /> Add a festival</button>;
  const form = sheet && list.data && <FestivalSheet key={sheet.key ?? 'new'} festival={sheet === 'new' ? null : sheet} today={list.data.today} onClose={() => setSheet(null)} />;
  if (embedded) return <div className="fs-page fs-embedded">{add && <div className="fs-add">{add}</div>}{body}{form}</div>;

  return (
    <main className="crm-page fs-page">
      <RecordHeader help="festivals" back={{ to: fromSettings ? '/settings?section=festivals' : '/customers', label: fromSettings ? 'Settings' : 'All customers', testid: 'fs-back' }}
        title="The shop's festivals" sub={<p>
            A bill in the {list.data?.windowDays ?? 21} days up to a ticked festival counts as buying for it, on each customer's page.
            {mayManage ? ' Dates that move with the moon come built in; correct one if your almanac differs.' : ''}
          </p>} actions={add || undefined} />

      {body}{form}
    </main>
  );
}

function FestivalRow({ f, mayManage, onEdit }) {
  const setOn = useSetFestivalOn();
  const setDate = useSetFestivalDate();
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState(f.next?.date ?? '');
  const save = (e) => {
    e.preventDefault();
    setDate.mutate({ key: f.key, year: f.next.year, date: day }, { onSuccess: () => setEditing(false), onError: (e) => toast.error(e?.message || 'The date was not saved. Try again.') });
  };

  return (
    <li className="fs-row" data-testid="festival-row">
      <label className="fs-on">
        <input type="checkbox" checked={f.on} disabled={!mayManage || setOn.isPending} onChange={(e) => setOn.mutate({ key: f.key, on: e.target.checked }, { onError: (err) => toast.error(err?.message || `${f.name} was not changed. Try again.`) })} aria-label={`${f.name} counts`} />
        <span>
          <span className="fs-name">{f.name}{f.own && <em className="fs-own">yours</em>}</span>
          {f.note && <small>{f.note}</small>}
        </span>
      </label>
      {/* The shop's own (21 Dec): everything about it is changed in one form. No date to come: asked for, never guessed. */}
      {f.own ? (
        <div className="fs-date">
          {f.next ? <span data-testid="festival-date">{longDay(f.next.date)}</span> : <span className="fs-needs" data-testid="festival-needs">No date for {f.needsDate}</span>}
          {f.next && <small>{f.yearly ? 'every year' : 'set each year'}{f.windowDays !== 21 ? ` · counts from ${f.windowDays / 7} ${f.windowDays === 7 ? 'week' : 'weeks'} before` : ''}</small>}
          {mayManage && <span className="fs-links"><button type="button" className="si-link" onClick={onEdit} aria-label={`${f.next ? 'Edit' : 'Set the date of'} ${f.name}`}>{f.next ? 'Edit' : 'Set the date'}</button></span>}
        </div>
      ) : f.next && (editing ? (
        <form className="fs-edit" onSubmit={save}>
          <input type="date" className="input-field" value={day} onChange={(e) => setDay(e.target.value)} aria-label={`${f.name} ${f.next.year} date`} required />
          <button type="submit" className="btn-primary" disabled={setDate.isPending || !day}>{setDate.isPending ? 'Saving…' : 'Save'}</button>
          <button type="button" className="btn-secondary" onClick={() => { setEditing(false); setDay(f.next.date); }}>Cancel</button>
        </form>
      ) : (
        <div className="fs-date">
          <span data-testid="festival-date">{longDay(f.next.date)}</span>
          {f.next.corrected && <small>you changed it{f.next.builtIn ? ` (built in: ${longDay(f.next.builtIn)})` : ''}</small>}
          {mayManage && (
            <span className="fs-links">
              <button type="button" className="si-link" onClick={() => setEditing(true)}>Change date</button>
              {f.next.corrected && <button type="button" className="si-link" disabled={setDate.isPending} onClick={() => setDate.mutate({ key: f.key, year: f.next.year, date: null }, { onError: (e) => toast.error(e?.message || 'The date was not changed. Try again.') })}>Use the built-in date</button>}
            </span>
          )}
        </div>
      ))}
    </li>
  );
}
