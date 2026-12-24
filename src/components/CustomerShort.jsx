import { useState } from 'react';
import toast from 'react-hot-toast';
import { Check, ChevronDown, X } from 'lucide-react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { usePermission } from '../hooks/usePermission';
import { useShortAdd, useShortLater, useShortUnadd, useShortWrong } from '../hooks/useCustomerShort';
import { dayWords, daysBetween, localToday } from '../utils/days';
import { formatDay } from '../utils/dates';
import RemindOwed from './RemindOwed';
import SendOne from './SendOne';
import { PicksSheet } from './NextCards';
import Ezy from './Ezy';

/**
 * A customer in short (approved drawing, 24 Dec), straight after their name: who they are, and at most three things to
 * do, the most useful first. It takes the place of the visits line and of the warning cards. Nothing is sent or added
 * until somebody presses; "Not now" puts one away until something new happens.
 */
const MOST = 3;
const idOf = (t) => `${t.key} ${t.about}`;
const plural = (n, one, more) => `${n} ${n === 1 ? one : more}`;

export default function CustomerShort({ data, profile, onWork }) {
  if (!data) return <Waiting />;
  return (
    <section className="crm-card gl" data-testid="short">
      <div className="gl-in">
        <h2>In short</h2>
        {/* What bills say is a plain fact; only the words Ezy read from what was written carry its face. */}
        <div data-testid="short-words">
          <p className="gl-short">{data.short.filter(x => !x.ai).map((x, i) => (x.b ? <strong key={i}>{x.t}</strong> : <span key={i}>{x.t}</span>))}</p>
          {data.short.filter(x => x.ai).map(x => <div key={x.t} className="gl-read" data-testid="short-read"><Ezy mood="ready" size={44} /><p><b>Ezy read this in what was written</b><span>{x.t}</span></p></div>)}
        </div>
        {data.reading && <div className="gl-read" role="status" data-testid="short-reading"><Ezy mood="read" size={44} /><p>Ezy is reading what was written lately.</p></div>}
        <Sources from={data.from} understood={data.understood} customerId={profile.id} />
      </div>
      <div className="gl-next">
        <h2>What you can do</h2>
        <Todo items={data.todo} profile={profile} onWork={onWork} />
      </div>
    </section>
  );
}

/** The card's own size while it loads, so the page under it does not jump. */
function Waiting() {
  return (
    <section className="crm-card gl" aria-busy="true" aria-label="Loading the summary" data-testid="short-loading">
      <div className="gl-in"><h2>In short</h2><span className="gl-wait" /><span className="gl-wait" /></div>
      <div className="gl-next"><h2>What you can do</h2><span className="gl-wait" /><span className="gl-wait" /></div>
    </section>
  );
}

const day = (d) => formatDay(`${d}T12:00`);
const headOf = (s) => (s.kind === 'note' ? ['Note', s.by] : s.kind === 'message' ? ['Their message'] : s.kind === 'review' ? ['Their review'] : ['Their feedback']).concat(day(s.day)).filter(Boolean).join(', ');

/** "From 6 bills, 2 notes and 1 rating": one tap shows the very words, so staff can check before they speak. */
function Sources({ from, understood, customerId }) {
  const { can } = usePermission();
  const wrong = useShortWrong(customerId);
  const count = (...kinds) => from.said.filter(s => kinds.includes(s.kind)).length;
  const [notes, messages, ratings] = [count('note'), count('message'), count('review', 'feedback')];
  const parts = [from.bills && plural(from.bills, 'bill', 'bills'), notes && plural(notes, 'note', 'notes'), messages && plural(messages, 'message', 'messages'), ratings && plural(ratings, 'rating', 'ratings')].filter(Boolean);
  if (!parts.length) return null;
  const words = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  const report = async () => {
    try { await wrong.mutateAsync(); toast.success('Thank you. Those words are gone until something new is written.'); }
    catch (e) { toast.error(e?.message || 'That could not be saved. Try again.'); }
  };
  return (
    <details className="gl-src" data-testid="short-from">
      <summary>From {words} <ChevronDown size={14} aria-hidden="true" /></summary>
      <ul className="gl-from">
        {from.said.map(s => <li key={s.ref}><b>{headOf(s)}</b>{s.text}</li>)}
        {from.bills > 0 && <li><b>Bills</b>{plural(from.bills, 'bill', 'bills')}{from.lastBill ? `, the last on ${day(from.lastBill)}` : ''}</li>}
      </ul>
      {understood && can('crm:customer:update') && <button type="button" className="si-link gl-wrong" disabled={wrong.isPending} onClick={report} data-testid="short-wrong">Something is wrong here</button>}
    </details>
  );
}

function Todo({ items, profile, onWork }) {
  const phone = useMediaQuery('(max-width: 640px)');
  // What was just done stays in its place, with Undo, until the page is opened again.
  const [done, setDone] = useState([]);
  const [open, setOpen] = useState(false);
  const isDone = new Set(done.map(d => d.id));
  const rows = items.filter(t => !isDone.has(idOf(t))).map(item => ({ item }));
  for (const d of [...done].sort((a, b) => a.at - b.at)) rows.splice(Math.min(d.at, rows.length), 0, d);
  rows.length = Math.min(rows.length, Math.max(MOST, done.length));
  if (!rows.length) return <p className="gl-none" data-testid="short-nothing">Nothing for now.</p>;
  const first = rows.findIndex(r => !r.words);
  const row = (r, i) => (r.words
    ? <Done key={r.id} row={r} customerId={profile.id} onUndone={() => setDone(list => list.filter(x => x.id !== r.id))} />
    : <Row key={idOf(r.item)} item={r.item} main={i === first} profile={profile} onWork={onWork} onDone={(what) => setDone(list => [...list, { ...what, id: idOf(r.item), item: r.item, at: i }])} />);
  // A phone shows the first one; the rest are a tap away.
  const cut = phone && first >= 0 ? first + 1 : rows.length;
  const more = rows.length - cut;
  return (
    <>
      <ul className="gl-list">{rows.slice(0, cut).map(row)}</ul>
      {more > 0 && (
        <div className="gl-more">
          {open && <ul className="gl-list">{rows.slice(cut).map((r, i) => row(r, cut + i))}</ul>}
          <button type="button" className="gl-morebtn" aria-expanded={open} onClick={() => setOpen(o => !o)} data-testid="short-more">{open ? 'Show less' : `${more} more`} <ChevronDown size={14} aria-hidden="true" /></button>
        </div>
      )}
    </>
  );
}

function Row({ item: t, main, profile: p, onWork, onDone }) {
  const { can } = usePermission();
  const add = useShortAdd(p.id);
  const later = useShortLater(p.id);
  const [box, setBox] = useState(false);
  const may = can('crm:customer:update');
  const look = `${main ? 'btn-primary' : 'btn-secondary'} cp-btn gl-do`;
  const first = (p.name || '').trim().split(/\s+/)[0] || 'there';
  const followUp = async () => {
    try {
      const f = await add.mutateAsync(t);
      const today = localToday(), n = daysBetween(today, f.dueOn);
      onDone({ words: `Follow-up added for ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : dayWords(f.dueOn, today)}`, followUpId: f.followUpId });
    } catch (e) { toast.error(e?.message || 'The follow-up could not be saved. Try again.'); }
  };
  const away = async () => {
    try { await later.mutateAsync({ item: t }); onDone({ words: 'Put away until something new happens', away: true }); }
    catch (e) { toast.error(e?.message || 'That could not be saved. Try again.'); }
  };
  const act = {
    followup: ['Add follow-up', followUp], picks: ['Send pieces', () => setBox(true)], message: ['Message', () => setBox(true)], work: ['See the work', onWork]
  }[t.action];
  return (
    <li className={`gl-row${may && (act || t.action === 'remind') ? '' : ' no-do'}`} data-testid={`short-${t.key}`}>
      <div className="gl-say"><b>{t.what}</b>{t.why && <span>{t.why}</span>}</div>
      {may && t.action === 'remind' && <RemindOwed customerId={p.id} name={p.name} className={look} testid="short-remind" onSent={() => onDone({ words: 'Reminder sent on WhatsApp' })} />}
      {may && act && <button type="button" className={look} disabled={add.isPending} onClick={act[1]} aria-label={`${act[0]}: ${t.what}`} data-testid="short-do">{add.isPending ? 'Saving…' : act[0]}</button>}
      {may && <button type="button" className="gl-x" disabled={later.isPending} onClick={away} aria-label={`Not now: ${t.what}`} title="Not now" data-testid="short-later"><X size={16} aria-hidden="true" /></button>}
      {box && t.action === 'picks' && <PicksSheet customerId={p.id} name={p.name} first={t.variantIds} onSent={() => onDone({ words: 'Pieces sent on WhatsApp' })} onClose={() => setBox(false)} />}
      {box && t.action === 'message' && <SendOne customerId={p.id} name={p.name} start={`Happy ${t.key}, ${first}! Warm wishes from all of us.`} onSent={() => onDone({ words: 'Message sent on WhatsApp' })} onClose={() => setBox(false)} />}
    </li>
  );
}

function Done({ row: r, customerId, onUndone }) {
  const unadd = useShortUnadd(customerId);
  const later = useShortLater(customerId);
  const busy = unadd.isPending || later.isPending;
  const undo = async () => {
    try { if (r.away) await later.mutateAsync({ item: r.item, undo: true }); else await unadd.mutateAsync(r.followUpId); onUndone(); }
    catch (e) { toast.error(e?.message || 'That could not be undone. Try again.'); }
  };
  return (
    <li className={`gl-row is-done${r.away ? ' is-away' : ''}`} role="status" data-testid="short-done">
      <div className="gl-say"><b>{!r.away && <Check size={16} strokeWidth={2.5} aria-hidden="true" />} {r.words}</b></div>
      {(r.away || r.followUpId) && <button type="button" className="si-link" disabled={busy} onClick={undo} aria-label={`Undo: ${r.item.what}`} data-testid="short-undo">Undo</button>}
    </li>
  );
}
