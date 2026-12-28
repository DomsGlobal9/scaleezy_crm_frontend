import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, ShieldOff } from 'lucide-react';
import toast from 'react-hot-toast';
import Ezy from '../components/Ezy';
import LoadFailed from '../components/LoadFailed';
import { TitleWithHelp } from '../components/common/PageHelp';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { useEzy, useEzyCounts, useEzySwitch, useEzyWaiting } from '../hooks/useEzy';
import { useCustomerSummarySettings } from '../hooks/useCustomerShort';
import { useNoteSuggestionSettings } from '../hooks/useMessages';
import { dayWords, localToday } from '../utils/days';

/**
 * Ezy, the AI helper: one page for everything it does (the owner, 24 Dec: "all ai features place at one place"; approved
 * drawing). What waits for somebody's yes, and for the owner what Ezy may do, each with where to find it.
 */
const SWITCHES = [
  { key: 'summary', title: 'Customer summary', where: 'On each customer’s page, under their name.' },
  { key: 'notes', title: 'Follow-ups from notes', where: 'Write a note like “call on Monday”, and a follow-up is suggested under it.' },
  { key: 'leads', title: 'Replies to leads', where: 'In Leads and replies, above the reply box.' },
  { key: 'search', title: 'Search in your own words', where: 'In All customers, in the search box.' },
  { key: 'campaigns', title: 'Write campaigns', where: 'In New campaign, “Write it for me”.' },
  { key: 'reviews', title: 'Replies to reviews', where: 'On the customer’s page, under a review that needs a reply.' }
];
/** Shown only where there is a speech service. It is part of the search: that one comes first. */
const VOICE = {
  key: 'voice', title: 'Speak to Ezy', where: 'Staff can speak a search in Telugu, Hindi or English, on the Customers page. Kannada and Tamil come later, when they are heard well enough.',
  credit: 'The recording is turned into words on the ScaleEzy server and is not kept. Speech models: Koyal by Adalat AI and Parakeet by NVIDIA.', needs: 'search', first: 'Switch on “Search in your own words” first.'
};
const things = (n) => `${n} ${n === 1 ? 'thing' : 'things'}`;

export default function EzyPage() {
  const { can, isOwner } = usePermission();
  const may = can('crm:customer:view');
  const ezy = useEzy(may);
  const waiting = useEzyWaiting(may && !!ezy.data?.available);
  // Tapped: it jumps and turns all the way round, then goes back to what it was doing.
  const [turn, setTurn] = useState(0);
  useEffect(() => { if (!turn) return undefined; const t = setTimeout(() => setTurn(0), 1700); return () => clearTimeout(t); }, [turn]);
  // Just switched something on: one happy jump.
  const [glad, setGlad] = useState(0);
  useEffect(() => { if (!glad) return undefined; const t = setTimeout(() => setGlad(0), 6000); return () => clearTimeout(t); }, [glad]);

  if (!may) {
    return <div className="crm-notice"><div className="crm-card"><ShieldOff size={28} style={{ color: 'var(--accent-warning)' }} /><h2>You cannot see customers</h2><p>Your role does not include seeing customers. Ask whoever manages your team if you need this.</p></div></div>;
  }
  const items = waiting.data?.items ?? [];
  const anyOn = Object.values(ezy.data?.on ?? {}).some(Boolean);
  const hero = glad ? ['done', 'Thank you. I will start right away.', 'What I prepare shows here, and where you need it.']
    : items.length ? ['ready', `Ezy has ${things(items.length)} for you`, 'Check each one. Nothing goes out by itself.']
      : waiting.data?.off ? ['sleep', 'Ezy is resting for a moment', 'CRM works as always. It carries on by itself.']
        : anyOn ? ['hello', 'Nothing is waiting', 'When Ezy has something for you, it shows here.']
          : ['sleep', 'Ezy is resting', isOwner ? 'Choose what it may do, and it starts.' : 'The owner can choose what it may do.'];

  return (
    <main className="crm-page ez-page">
      <div className="crm-head"><div style={{ minWidth: 0 }}>
        <TitleWithHelp id="ezy"><h1>Ezy</h1></TitleWithHelp>
        <p>The AI helper in your CRM. It prepares, you decide.</p>
      </div></div>
      {ezy.isLoading ? <div className="crm-card crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Loading…</div>
        : ezy.isError ? <div className="crm-card"><LoadFailed what="Ezy" error={ezy.error} onRetry={() => ezy.refetch()} /></div>
          : !ezy.data.available ? <div className="crm-card ez-hero" data-testid="ezy-none"><Ezy mood="sleep" size={104} /><div><h2>Ezy is not set up yet</h2><p>CRM works as always without it.</p></div></div>
            : (
              <>
                <div className="crm-card ez-hero" data-testid="ezy-hero" data-mood={hero[0]}>
                  <Ezy key={`${glad}:${turn}`} mood={turn ? 'done' : hero[0]} size={104} onTap={() => setTurn(n => n + 1)} />
                  <div aria-live="polite"><h2>{hero[1]}</h2><p>{hero[2]}</p></div>
                </div>
                <div className={`ez-hub${isOwner ? '' : ' one'}`}>
                  <section className="crm-card" aria-labelledby="ez-w">
                    <h2 id="ez-w">Waiting for you</h2>
                    {waiting.isLoading ? <p className="crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Loading…</p>
                      : waiting.isError ? <LoadFailed what="what is waiting" error={waiting.error} onRetry={() => waiting.refetch()} />
                        : items.length === 0 ? <p className="crm-muted" data-testid="ezy-clear">Nothing just now.</p>
                          : <ul className="ez-list">{items.map(i => <Item key={`${i.kind}:${i.id}`} item={i} />)}</ul>}
                  </section>
                  {isOwner && <Switches list={ezy.data.canHear ? [...SWITCHES.slice(0, 4), VOICE, ...SWITCHES.slice(4)] : SWITCHES} on={ezy.data.on} onGlad={() => setGlad(n => n + 1)} onRest={() => setGlad(0)} />}
                </div>
              </>
            )}
    </main>
  );
}

function Item({ item: i }) {
  const { user } = useAuth();
  const who = i.forId === user?.id ? 'you' : i.forName;
  const [said, to, go] = {
    note: () => [`From a note: ${i.words}, ${dayWords(i.dueOn, localToday())}${who ? `, for ${who}` : ''}.`, `/customers/${i.customerId}?tab=work`, 'See the follow-up'],
    lead: () => [`Wrote “${i.said}”. A reply is ready.`, `/leads?lead=${i.leadId}`, 'See the reply'],
    review: () => [`Left a ${i.rating} of 5 review. A reply is ready.`, i.customerId ? `/customers/${i.customerId}?tab=reviews` : '/reviews', 'See the reply']
  }[i.kind]();
  return (
    <li data-testid="ezy-item" data-kind={i.kind}>
      <div><b>{i.name}</b><p>{said}</p></div>
      <Link className="btn-secondary cp-btn" to={to} aria-label={`${go}: ${i.name}`}>{go}</Link>
    </li>
  );
}

function Switches({ list, on, onGlad, onRest }) {
  const save = useEzySwitch();
  const counts = useEzyCounts(true).data;
  const summary = useCustomerSummarySettings().data?.counts;
  const notes = useNoteSuggestionSettings().data?.counts;
  const [refused, setRefused] = useState(null);
  const all = list.every(s => on[s.key]);
  const flip = async (which, next, words) => {
    setRefused(null);
    try { await save.mutateAsync({ which, on: next }); toast.success(words); if (next) onGlad(); else onRest(); }
    catch (e) { setRefused(e?.message || 'The setting could not be changed. Try again.'); }
  };
  // The owner's way to see whether each is worth it: 30 days.
  const lately = (k) => {
    if (k === 'summary') return summary && summary.added + summary.later + summary.wrong > 0 ? `${summary.added} added from it, ${summary.later} put away, ${summary.wrong} marked wrong` : null;
    if (k === 'notes') return notes?.suggested > 0 ? `${notes.suggested} suggested, ${notes.added} added as they were, ${notes.changed} changed first, ${notes.notUsed} not used${notes.waiting ? `, ${notes.waiting} waiting` : ''}` : null;
    if (k === 'voice') return counts?.voice && counts.voice.heard + counts.voice.nothing > 0 ? `${counts.voice.heard} heard, ${counts.voice.nothing} not heard` : null;
    const c = counts?.[k];
    return c && c.used + c.wrong > 0 ? `${c.used} used, ${c.wrong} not right` : null;
  };
  return (
    <section className="crm-card" aria-labelledby="ez-s" data-testid="ezy-switches">
      <div className="ez-sw-head">
        <h2 id="ez-s">What Ezy may do</h2>
        <button type="button" className="btn-secondary cp-btn" disabled={save.isPending} onClick={() => flip('all', !all, all ? 'Ezy is resting. Everything is off.' : 'Ezy may help everywhere now.')} data-testid="ezy-all">{all ? 'Turn all off' : 'Turn all on'}</button>
      </div>
      <p className="crm-muted ez-only">Only you, the owner, see these.</p>
      {refused && <p className="ms-refused" role="alert" data-testid="ezy-refused">{refused}</p>}
      {list.map(s => {
        const said = lately(s.key), waits = !!s.needs && !on[s.needs];
        return (
          <div key={s.key} className="ez-sw">
            <div>
              <h3 id={`ez-${s.key}`}>{s.title}</h3>
              <p>{s.where}</p>
              {waits && <p data-testid={`${s.key}-waits`}><b>{s.first}</b></p>}
              {s.credit && <p className="ez-credit">{s.credit}</p>}
              {said && <p className="ez-lately" data-testid={`${s.key}-counts`}>Last 30 days: {said}.</p>}
            </div>
            <button type="button" role="switch" aria-checked={on[s.key]} aria-labelledby={`ez-${s.key}`} className={`pe-toggle${on[s.key] ? ' on' : ''}`} disabled={save.isPending || waits}
              onClick={() => flip(s.key, !on[s.key], `${s.title}: ${on[s.key] ? 'off' : 'on'}.`)} data-testid={`${s.key}-switch`} />
          </div>
        );
      })}
    </section>
  );
}
