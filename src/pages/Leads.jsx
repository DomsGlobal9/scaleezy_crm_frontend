import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Inbox, Loader2, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { useShopServices } from '../hooks/useBoutique';
import { useLeadInbox, useAddLead, SOURCES, ADD_SOURCES, sourceWords, ago, clock, dayName } from '../hooks/useBookings';
import { usePermission } from '../hooks/usePermission';
import { useMediaQuery } from '../hooks/useMediaQuery';
import Select from '../components/common/Select';
import LeadPanel from '../components/LeadPanel';
import LoadFailed from '../components/LoadFailed';

import { TitleWithHelp } from '../components/common/PageHelp';
/**
 * Leads and replies (renamed 21 Dec, the owner: replies always landed here, and the name hid it). The inbox mockup
 * approved 25 Nov: one place for everyone who showed interest and has not bought, wherever
 * they came from: WhatsApp messages, Shop floor visits and door check-ins that ended without a bill (all by
 * themselves), Instagram, calls, the website, a friend, a campaign, the Boutique app. Views for what needs the team now
 * (waiting for a reply, follow up today, mine, not taken, hot), each lead's source, and the open lead beside the list
 * on a laptop (on its own on a phone). Every shop; a boutique also sees its visits.
 */
const VIEWS = [
  { key: 'replies', label: 'Replies' }, { key: '', label: 'All open' }, { key: 'waiting', label: 'Waiting for a reply' }, { key: 'follow-up', label: 'Follow up today' },
  { key: 'mine', label: 'Mine' }, { key: 'unassigned', label: 'Not taken' }, { key: 'hot', label: 'Hot' }, { key: 'visits', label: 'Visits', boutique: true }
];
const STAGES = [
  { key: 'open', label: 'Open' }, { key: 'new', label: 'New' }, { key: 'talking', label: 'Talking' }, { key: 'booked', label: 'Booked', boutique: true },
  { key: 'won', label: 'Became customers' }, { key: 'lost', label: 'Not now' }, { key: 'all', label: 'All' }, { key: 'removed', label: 'Removed' }
];
const nameOf = (l) => (l.customer?.name && !/^\+?\d[\d\s]+$/.test(l.customer.name) ? l.customer.name : l.customer?.phone ?? 'Someone');
const waited = (iso) => { const m = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60_000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} hr` : `${Math.round(m / 1440)} d`; };

function AddLead({ onClose, onAdded }) {
  const add = useAddLead();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [source, setSource] = useState('instagram');
  const [detail, setDetail] = useState('');
  const [ask, setAsk] = useState('');
  const [error, setError] = useState(null);
  const box = useRef(null);
  useEffect(() => { box.current?.focus(); const k = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const save = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const r = await add.mutateAsync({ phone, name: name.trim() || undefined, source, sourceDetail: detail.trim() || undefined, ask: ask.trim() || undefined });
      toast.success(r.created ? 'Lead added.' : r.reopened ? 'They asked before: their lead is open again.' : 'Already a lead: their question is added.');
      onAdded?.(r.lead);
      onClose();
    } catch (err) { setError(err?.message || 'It could not be saved.'); }
  };
  return createPortal(
    <div className="cr-backdrop bk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !add.isPending) onClose(); }}>
      <form className="cr-dialog bk-sheet" role="dialog" aria-modal="true" aria-labelledby="al-title" onSubmit={save} data-testid="add-lead">
        <header className="cr-head"><div style={{ minWidth: 0 }}><h2 id="al-title">Add a lead</h2><p>Someone who asked on Instagram, on a call, at the counter… WhatsApp messages and walk-ins who left come in by themselves.</p></div><button type="button" className="crm-iconbtn" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
        <div className="bk-two">
          <label className="pe-field"><span>Phone</span><input ref={box} className="input-field" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="98480 22338" required data-testid="lead-phone" /></label>
          <label className="pe-field"><span>Name</span><input className="input-field" value={name} maxLength={200} onChange={e => setName(e.target.value)} placeholder="Kavya" data-testid="lead-name" /></label>
        </div>
        <div className="bk-two">
          <label className="pe-field"><span>Where they asked</span>
            <Select value={source} onChange={e => setSource(e.target.value)} aria-label="Where they asked">{SOURCES.filter(s => ADD_SOURCES.includes(s.key)).map(s => <option key={s.key} value={s.key}>{s.long}</option>)}</Select>
          </label>
          <label className="pe-field"><span>Which one (optional)</span><input className="input-field" value={detail} maxLength={120} onChange={e => setDetail(e.target.value)} placeholder="Reel: Kanchi silk launch" data-testid="lead-detail" /></label>
        </div>
        <label className="pe-field"><span>What they asked (optional)</span><textarea className="ms-area" rows={2} maxLength={1000} value={ask} onChange={e => setAsk(e.target.value)} placeholder="Bridal lehenga for a February wedding" data-testid="lead-ask" /></label>
        {error && <p className="pe-err" role="alert">{error}</p>}
        <div className="pe-btns"><button type="submit" className="btn-primary" disabled={add.isPending || !phone.trim()} data-testid="lead-save">{add.isPending && <Loader2 size={14} className="animate-spin" />} Add lead</button><button type="button" className="btn-secondary" onClick={onClose}>Close</button></div>
      </form>
    </div>, document.body);
}

function Row({ l, on, onOpen }) {
  return (
    <button type="button" className={`ld-row${on ? ' on' : ''}${l.unread ? ' unread' : ''}`} onClick={() => onOpen(l.id)} data-testid="lead" aria-current={on ? 'true' : undefined}>
      <span className="ld-row-top">
        <b>{nameOf(l)}</b>
        {l.waiting ? <span className="ld-wait" title="Waiting for a reply">{waited(l.waitingSince)}</span>
          : l.followUpDue ? <span className="ld-due">Follow up today</span>
            : l.nextVisit ? <span className="crm-muted">{dayName(l.nextVisit.at)}, {clock(l.nextVisit.at)}</span>
              : <span className="crm-muted">{ago(l.lastContactAt ?? l.askedAt)}</span>}
      </span>
      <span className="ld-row-meta">
        <span className={`ld-src s-${l.source}`}>{sourceWords(l.source)}</span>
        {l.unread > 0 && <span className="ld-unread" aria-label={`${l.unread} unread`}>{l.unread}</span>}
        <span className="crm-muted ld-owner">{l.owner ? l.owner.name : 'Not taken'}</span>
        {l.temperature && <span className={`ld-temp t-${l.temperature}`}>{l.temperature[0].toUpperCase() + l.temperature.slice(1)}</span>}
        {l.stage === 'won' && <span className="ap-pill came">Customer</span>}
        {l.stage === 'lost' && <span className="ap-pill cancelled">{l.removed ? 'Removed' : 'Not now'}</span>}
      </span>
      {l.ask && <span className="ld-row-text">“{l.ask}”</span>}
    </button>
  );
}

export default function Leads() {
  const services = useShopServices();
  const boutique = !!services.data?.using;
  const { can } = usePermission();
  const wide = useMediaQuery('(min-width: 1024px)');
  // A phone, held either way (the same test as sheets.css): the views are one picker, not a row that scrolls aside.
  const phone = useMediaQuery('(max-width: 640px), (max-height: 500px)');
  const [params, setParams] = useSearchParams();
  // An old link (?show=visits, from a customer's page) still opens the visits.
  const rawView = params.get('show') === 'visits' ? 'visits' : params.get('view') ?? '';
  const view = VIEWS.some(v => v.key === rawView && (!v.boutique || boutique)) ? rawView : '';
  const stage = STAGES.some(s => s.key === params.get('show')) ? params.get('show') : 'open';
  const source = SOURCES.some(s => s.key === params.get('source')) ? params.get('source') : '';
  const open = params.get('lead');
  const [typed, setTyped] = useState(params.get('q') ?? '');
  const [q, setQ] = useState(typed.trim());
  useEffect(() => { const t = setTimeout(() => setQ(typed.trim()), 250); return () => clearTimeout(t); }, [typed]);

  const leads = useLeadInbox({ show: view ? 'all' : stage, ...(view ? { view } : {}), ...(source ? { source } : {}), ...(q ? { q } : {}) });
  const [adding, setAdding] = useState(false);
  const [filtering, setFiltering] = useState(false);

  const set = (next) => {
    // From the address as it is NOW, not as this render saw it: two quick presses (All open, then a lead) used to put
    // the first one back (found 21 Dec).
    const now = Object.fromEntries(new URLSearchParams(window.location.search));
    const old = now.show === 'visits' ? { view: 'visits', show: '' } : {};
    const merged = { view: '', show: '', source: '', q: '', lead: '', ...now, ...old, ...next };
    if (merged.view) merged.show = '';
    setParams(Object.fromEntries(Object.entries(merged).filter(([, v]) => v)), { replace: true });
  };
  // Only while this page is still the address: written after a press on somebody's page, it would bring the person back (25 Dec).
  useEffect(() => { if (window.location.pathname.endsWith('/leads') && q !== (params.get('q') ?? '')) set({ q }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from the menu with something unread: Replies first (the owner's choice A, 21 Dec). Once a visit, and never
  // over a view, a lead or a search the address asks for.
  const arrived = useRef(params.toString() === '');
  const unread = leads.data?.unread ?? 0;
  const items = leads.data?.items ?? [];
  // Beside Replies: how many people wrote something nobody has read; the other views count everyone in them.
  const views = { ...(leads.data?.views ?? {}), replies: unread };
  const sources = leads.data?.sources ?? {};

  // A laptop opens the first lead by itself; a phone shows the list until one is tapped. One effect with the switch to
  // Replies: as two, opening the first lead put the old view back.
  useEffect(() => {
    if (!leads.isSuccess || leads.isPlaceholderData) return;
    if (arrived.current) {
      arrived.current = false;
      if (unread > 0) { set({ view: 'replies', show: '', lead: '' }); return; }
    }
    if (wide && !open && items[0]) set({ lead: items[0].id });
  }, [leads.isSuccess, leads.isPlaceholderData, wide, open, view, items[0]?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const empty = view === 'replies' ? 'No replies' : view === 'waiting' ? 'Nobody is waiting for a reply' : view === 'follow-up' ? 'No follow-ups today' : view === 'mine' ? 'No leads of yours'
    : view === 'unassigned' ? 'Every lead is taken' : view === 'hot' ? 'No hot leads' : view === 'visits' ? 'No visits booked' : 'No leads here';
  // A shop that has never had a lead: one welcome, not two empty panes.
  const none = leads.isSuccess && Object.values(leads.data?.counts ?? {}).reduce((a, b) => a + b, 0) === 0 && !q && !source;
  const filtered = !view && stage === 'open' && !source && !q ? null : true;

  const bar = (
    <div className="ld-bar">
      {phone ? (
        <div className="ld-views-pick">
          <Select value={view} onChange={(e) => set({ view: e.target.value, show: '', lead: '' })} aria-label="Show">
            {VIEWS.filter(v => !v.boutique || boutique).map(v => (
              <option key={v.key || 'all'} value={v.key}>{v.label}{v.key && views[v.key] > 0 ? ` (${views[v.key]}${v.key === 'replies' ? ' unread' : ''})` : ''}</option>
            ))}
          </Select>
        </div>
      ) : (
      <div className="ld-tabs" role="group" aria-label="Show">
        {VIEWS.filter(v => !v.boutique || boutique).map(v => (
          <button key={v.key || 'all'} type="button" aria-pressed={view === v.key} className={`ld-tab${view === v.key ? ' on' : ''}${(v.key === 'waiting' || v.key === 'replies') && views[v.key] ? ' warn' : ''}`} onClick={() => set({ view: v.key, show: '', lead: '' })} data-testid={`lead-view-${v.key || 'all'}`}>
            {v.label}{v.key && views[v.key] > 0 && <i>{views[v.key]}{v.key === 'replies' ? ' unread' : ''}</i>}
          </button>
        ))}
      </div>
      )}
      <div className="ld-filters">
        <label className="ld-search"><Search size={15} aria-hidden="true" /><input className="input-field" type="search" value={typed} onChange={e => setTyped(e.target.value)} placeholder="Name, number or what they asked" aria-label="Search leads" data-testid="lead-search" /></label>
        {/* On a phone the stage and where they came from are one "Filter" button opening a sheet (the owner's rule 2 and
            the flows of 18 Dec: never a row of chips that scrolls aside, never two pickers that contradict each other). */}
        {phone && (
          <button type="button" className={`btn-secondary ld-filter-btn${(stage !== 'open' && !view) || source ? ' on' : ''}`} onClick={() => setFiltering(true)} data-testid="lead-filter-open">
            <SlidersHorizontal size={15} aria-hidden="true" /> Filter{((stage !== 'open' && !view) ? 1 : 0) + (source ? 1 : 0) > 0 ? ` · ${((stage !== 'open' && !view) ? 1 : 0) + (source ? 1 : 0)}` : ''}
          </button>
        )}
        {!phone && !view && (
          <div className="ld-stage">
            <Select value={stage} onChange={(e) => set({ show: e.target.value === 'open' ? '' : e.target.value, lead: '' })} aria-label="Stage">
              {STAGES.filter(s => !s.boutique || boutique).map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
            </Select>
          </div>
        )}
        {!phone && (Object.keys(sources).length > 0 || source) && (
          <div className="bk-chips ld-sources" role="group" aria-label="Where they came from">
            <button type="button" className={`bk-chip${!source ? ' on' : ''}`} aria-pressed={!source} onClick={() => set({ source: '', lead: '' })} data-testid="lead-source-all">Every source</button>
            {SOURCES.filter(s => sources[s.key] || source === s.key).map(s => (
              <button key={s.key} type="button" className={`bk-chip${source === s.key ? ' on' : ''}`} aria-pressed={source === s.key} onClick={() => set({ source: source === s.key ? '' : s.key, lead: '' })} data-testid={`lead-source-${s.key}`}>
                <span className={`ld-dot s-${s.key}`} aria-hidden="true" />{s.label}{sources[s.key] > 0 && <i>{sources[s.key]}</i>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const sheet = filtering && createPortal(
    <div className="cr-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setFiltering(false); }} onKeyDown={(e) => { if (e.key === 'Escape') setFiltering(false); }}>
      <div className="cr-dialog ld-filter-sheet" role="dialog" aria-modal="true" aria-labelledby="ld-f-title" data-testid="lead-filter-sheet">
        <header className="cr-head">
          <div style={{ minWidth: 0 }}><h2 id="ld-f-title">Filter leads</h2></div>
          <button type="button" className="crm-iconbtn" onClick={() => setFiltering(false)} aria-label="Close" autoFocus><X size={18} /></button>
        </header>
        {!view && (
          <fieldset className="ld-f-group"><legend>Stage</legend>
            <div className="ld-f-tiles">
              {STAGES.filter(s => !s.boutique || boutique).map(s => (
                <button key={s.key} type="button" aria-pressed={stage === s.key} className={`ld-f-tile${stage === s.key ? ' on' : ''}`} onClick={() => set({ show: s.key === 'open' ? '' : s.key, lead: '' })}>{s.label}</button>
              ))}
            </div>
          </fieldset>
        )}
        {(Object.keys(sources).length > 0 || source) && (
          <fieldset className="ld-f-group"><legend>Where they came from</legend>
            <div className="ld-f-tiles">
              <button type="button" aria-pressed={!source} className={`ld-f-tile${!source ? ' on' : ''}`} onClick={() => set({ source: '', lead: '' })}>Every source</button>
              {SOURCES.filter(s => sources[s.key] || source === s.key).map(s => (
                <button key={s.key} type="button" aria-pressed={source === s.key} className={`ld-f-tile${source === s.key ? ' on' : ''}`} onClick={() => set({ source: s.key, lead: '' })} data-testid={`lead-source-${s.key}`}>
                  <span className={`ld-dot s-${s.key}`} aria-hidden="true" />{s.label}{sources[s.key] > 0 ? ` · ${sources[s.key]}` : ''}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <div className="ld-f-foot">
          <button type="button" className="btn-secondary" onClick={() => set({ show: '', source: '', lead: '' })}>Clear</button>
          <button type="button" className="btn-primary" onClick={() => setFiltering(false)} data-testid="lead-filter-done">Show {items.length} {items.length === 1 ? 'lead' : 'leads'}</button>
        </div>
      </div>
    </div>,
    document.body
  );

  const nothing = (
    <div className="crm-empty ld-pad" data-testid="lead-empty"><Inbox size={22} aria-hidden="true" />
      <h3>{q ? `Nobody matches “${q}”` : empty}</h3>
      {!q && !filtered && <p>Leads arrive from WhatsApp messages, Shop floor visits and the door QR. Someone who asked another way: Add lead.</p>}
      {filtered && <button type="button" className="pe-chg" onClick={() => { setTyped(''); setQ(''); set({ view: '', show: '', source: '', q: '', lead: '' }); }}>Show all open leads</button>}
    </div>
  );

  const rows = <div className="ld-rows">{items.map(l => <Row key={l.id} l={l} on={open === l.id} onOpen={(id) => set({ lead: id })} />)}</div>;

  const welcome = (
    <div className="crm-card ld-welcome" data-testid="lead-empty">
      <Inbox size={28} aria-hidden="true" />
      <h2>No leads yet</h2>
      <p>Everyone who shows interest and leaves without buying lands here, with where they came from:</p>
      <ul>
        <li><span className="ld-dot s-whatsapp" aria-hidden="true" />A WhatsApp message to the shop's number</li>
        <li><span className="ld-dot s-walk-in" aria-hidden="true" />A Shop floor visit that ended without a bill</li>
        <li><span className="ld-dot s-door" aria-hidden="true" />A door check-in that ended without a bill</li>
        {boutique && <li><span className="ld-dot s-website" aria-hidden="true" />The website enquiry form and the Boutique app</li>}
        <li><span className="ld-dot s-instagram" aria-hidden="true" />Someone who asked on Instagram, a call or at the counter: add them yourself</li>
      </ul>
      {can('crm:customer:create') && <button type="button" className="btn-primary" onClick={() => setAdding(true)} data-testid="lead-add"><Plus size={16} /> Add lead</button>}
    </div>
  );

  // A link straight to a lead that this list does not hold (a finished one): it still opens, beside the empty list, as it
  // does on a phone (25 Dec: a wide screen said "No leads here" and showed nothing).
  const opened = wide && !!open && !q && leads.isSuccess && items.length === 0;
  const body = opened ? null : leads.isLoading ? <p className="crm-muted ld-pad" aria-busy="true"><Loader2 size={14} className="animate-spin" /> Loading the leads…</p>
    : leads.isError ? <div className="ld-pad"><LoadFailed what="the leads" error={leads.error} onRetry={() => leads.refetch()} /></div>
      : items.length === 0 ? nothing
        : null;

  return (
    <main className="crm-page ld-page">
      {!(open && !wide) && (
        <div className="crm-head">
          <div style={{ minWidth: 0 }}>
            <TitleWithHelp id="leads"><h1><Inbox size={24} aria-hidden="true" /> Leads and replies</h1></TitleWithHelp>
            <p>People who asked about something, and customers who wrote back to the shop's WhatsApp.</p>
          </div>
          {!none && can('crm:customer:create') && <button type="button" className="btn-primary ap-book" onClick={() => setAdding(true)} data-testid="lead-add"><Plus size={16} /> Add lead</button>}
        </div>
      )}
      {none ? welcome
        : open && !wide ? <div className="crm-card ld-phone-open"><LeadPanel key={open} id={open} boutique={boutique} onBack={() => set({ lead: '' })} /></div>
          : (
            <div className={`crm-card ld-inbox${wide && !body ? ' split' : ''}`}>
              {bar}{sheet}
              {body ?? (wide ? (
                <div className="ld-split">
                  <section className="ld-list-pane" aria-label="Leads">{opened ? nothing : rows}</section>
                  <section className="ld-open-pane" aria-label="The open lead">{open ? <LeadPanel key={open} id={open} boutique={boutique} /> : null}</section>
                </div>
              ) : rows)}
            </div>
          )}
      {adding && <AddLead onClose={() => setAdding(false)} onAdded={(l) => l?.id && set({ lead: l.id })} />}
    </main>
  );
}
