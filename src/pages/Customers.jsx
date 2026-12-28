import { useCallback, useEffect, useState, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, Mic, Users, Search, X, Loader2, ShieldOff, UserX, DownloadCloud, GitMerge, SlidersHorizontal, Upload, Download, UserPlus } from 'lucide-react';
import MoreActions from '../components/common/MoreActions';
import AddCustomerSheet from '../components/AddCustomerSheet';
import DownloadCustomers from '../components/DownloadCustomers';
import { INVENTORY_URL } from '../lib/config';
import { useShop } from '../hooks/useShop';
import { useCustomerOverview, useCustomers } from '../hooks/useCustomers';
import CustomerFilters from '../components/CustomerFilters';
import Select from '../components/common/Select';
import { chipsOf, rangeWord, readRules, shareWord } from '../utils/customerFilters';
import { useMerges } from '../hooks/useWork';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { usePermission } from '../hooks/usePermission';
import LoadFailed from '../components/LoadFailed';
import CustomerList from '../components/CustomerList';
import EzySearch, { isSentence } from '../components/EzySearch';
import { useAskEzy, useEzyDecide, useEzyOn } from '../hooks/useEzy';
import EzySpeak, { SpokenWords } from '../components/EzySpeak';
import { useSpeak } from '../hooks/useSpeak';
import { useAuth } from '../context/AuthContext';

import { TitleWithHelp } from '../components/common/PageHelp';
/** The search as the address bar has it this moment, which can be ahead of what is drawn. */
const onThisPage = () => window.location.pathname.replace(/\/+$/, '').endsWith('/customers');
const searchInAddress = () => (new URLSearchParams(window.location.search).get('q') || '').trim();

/**
 * Customers: everyone the shop knows, across every channel, with what they spent and when they were
 * last here. Search by name, phone (written any way), code or email. The first CRM screen.
 */
export default function Customers() {
  const [adding, setAdding] = useState(false);
  const phone = useMediaQuery('(max-width: 640px)');
  const [downloading, setDownloading] = useState(false);
  const { can, isOwner } = usePermission();
  const mayMerge = can('crm:customer:merge');
  const mayAdd = can('crm:customer:create');
  const merges = useMerges('open', mayMerge);
  const openPairs = merges.data?.open ?? 0;
  const navigate = useNavigate();
  // The search and the page live in the address (?q=…&page=…), so coming back from a customer
  // lands on the same list, and a list can be shared or bookmarked.
  const [params, writeParams] = useSearchParams();
  // Every change is made to the address as it is now, not as it was when the page was last drawn: a press just after
  // typing used to bring a cleared filter back, or lose the words (25 Dec).
  const setParams = (change, how) => writeParams(() => change(new URLSearchParams(window.location.search)), how);
  const search = (params.get('q') || '').trim();
  const page = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1);
  const [typed, setTyped] = useState(search);
  // The filters and the order live there too.
  const rules = readRules(params.get('rules'));
  const sort = ['spend', 'last'].includes(params.get('sort')) ? params.get('sort') : 'newest';
  const [filtering, setFiltering] = useState(false);
  const closeFilters = useCallback(() => setFiltering(false), []);
  const setRules = (next) => setParams(p => {
    if (Object.keys(next).length) p.set('rules', JSON.stringify(next)); else p.delete('rules');
    p.delete('page');
    return p;
  });
  const setSort = (next) => setParams(p => {
    if (next === 'newest') p.delete('sort'); else p.set('sort', next);
    p.delete('page');
    return p;
  });
  const without = (keys) => setRules(Object.fromEntries(Object.entries(rules).filter(([k]) => !keys.includes(k))));
  const chips = chipsOf(rules);
  const filtered = chips.length > 0;
  // A search started elsewhere (the top bar) while this page is open fills the box too.
  // Not what the box itself wrote there: a slow phone draws that after the next letter is typed, and would take it away.
  const wrote = useRef(search);
  useEffect(() => {
    if (onThisPage() && search !== wrote.current && search === searchInAddress()) { wrote.current = search; setTyped(search); }
  }, [search]);

  // In your own words (24 Dec): Ezy turns a sentence into the filters below, each shown and easy to take off.
  const byWords = useEzyOn('search', can('crm:customer:view'));
  const ezy = useAskEzy('search');
  const decide = useEzyDecide();
  const [words, setWords] = useState(null);
  const askEzy = (said) => { setWords(said); setTyped(''); ezy.ask({ words: said }).catch(() => { /* said in its box */ }); };
  const found = ezy.state === 'ready' ? ezy.draft : null;
  useEffect(() => {
    if (!found) return;
    setTyped('');
    setParams(p => { p.set('rules', JSON.stringify(found.answer.rules)); p.delete('q'); p.delete('page'); return p; });
    decide.mutate({ id: found.id, what: 'used' });
  }, [found?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const notRight = () => { setRules({}); setTyped(words); decide.mutate({ id: ezy.draft.id, what: 'wrong' }); };
  const closeEzy = () => { ezy.clear(); setWords(null); };
  const offersEzy = byWords && words === null && isSentence(typed);
  // Speak to Ezy (28 Dec): the words come into the box, and are searched only when they press Find customers.
  const { user } = useAuth();
  const mayPress = useEzyOn('voice', can('crm:customer:view'));
  const speak = useSpeak(user?.id, byWords && mayPress);
  const maySpeak = byWords && mayPress && speak.able;
  const pressMic = () => { if (!speak.at) { closeEzy(); setTyped(''); } speak.press(); };
  const findSpoken = () => {
    const said = speak.words.trim().replace(/[.?!।]+$/, '');
    if (said.length < 2) return;
    speak.close();
    // The server knows the shop's names: "Lakshmi Narayana Rao" is one. Changed by hand, it is judged like anything typed.
    if (speak.edited ? speak.asks || isSentence(said) : speak.asks) askEzy(said); else setTyped(said);
  };

  const setPage = (next) => setParams(p => {
    const n = typeof next === 'function' ? next(page) : next;
    if (n <= 1) p.delete('page'); else p.set('page', String(n));
    return p;
  });

  // The search sent to the server waits for typing to pause: a phone number is ten keystrokes.
  // A new search starts at page 1; arriving with the same search keeps the page.
  useEffect(() => {
    const t = setTimeout(() => {
      // A customer was just tapped: the address is already theirs while their page loads. Writing the search there would
      // bring the person back to the list.
      if (!onThisPage()) return;
      wrote.current = typed.trim();
      if (typed.trim() === searchInAddress()) return;
      setParams(p => {
        if (typed.trim()) p.set('q', typed.trim()); else p.delete('q');
        p.delete('page');
        return p;
      }, { replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [typed]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (c) => navigate(`/customers/${c.id}`);

  // The shop's first copy from Inventory: until it is done, an empty list is "on its way", not "none".
  const shop = useShop();
  const copying = !!shop.data && shop.data.on && !shop.data.firstCopyDone;
  const notOn = !!shop.data && !shop.data.on;
  const result = useCustomers({ search, page, rules, sort, refetchInterval: copying ? 5000 : false });
  const overview = useCustomerOverview();
  const data = result.data;
  const rows = data?.customers ?? [];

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

  // On a phone the search and the list come first; the overview is one line under them that opens (24 Dec).
  const glance = overview.data?.show && !filtered && !search && <Overview data={overview.data} onPick={setRules} folded={phone} />;
  const total = data?.total ?? 0;
  const first = total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const last = total === 0 ? 0 : Math.min(total, data.page * data.pageSize);

  return (
    <main className="crm-page">
      <div className="crm-head">
        <div style={{ minWidth: 0 }}>
          <TitleWithHelp id="customers"><h1><Users size={26} /> All customers</h1></TitleWithHelp>
          <p>Everyone who has bought from you, from the till, the online shop and Shopify, in one list.</p>
        </div>
        <div className="cu-head-end">
          {data && !filtered && (
            <span className="crm-muted" data-testid="count">
              {total === 0 ? 'No customers' : total === 1 ? '1 customer' : `${total.toLocaleString('en-IN')} customers`}
              {search ? ' match' : ''}
            </span>
          )}
          {/* One main action, the rest under More (the owner's rule 3; Add customer since 18 Dec). One import for both
              apps: Inventory's checks the file first and adds nobody without a tick. */}
          {mayAdd && <button type="button" className="btn-primary" onClick={() => setAdding(true)} data-testid="add-customer-open"><UserPlus size={15} aria-hidden="true" /> Add customer</button>}
          <MoreActions title="More for customers" items={[
            mayAdd && { key: 'import', label: 'Import', hint: 'Opens Inventory', icon: Upload, href: `${INVENTORY_URL}/customers?import=1`, testid: 'import-customers' },
            isOwner && total > 0 && { key: 'download', label: filtered || search ? 'Download these' : 'Download', icon: Download, onClick: () => setDownloading(true), testid: 'download-open' },
            mayMerge && { key: 'dupes', label: openPairs > 0 ? `Check duplicates · ${openPairs}` : 'Check duplicates', icon: GitMerge, to: '/duplicates', testid: 'check-duplicates' }
          ]} />
        </div>
      </div>

      {downloading && <DownloadCustomers total={total} filtered={filtered || !!search} query={{ search, rules: Object.keys(rules).length ? JSON.stringify(rules) : '', sort }} onClose={() => setDownloading(false)} />}
      {!phone && glance}

      <div className="cf-bar">
      <div className={`crm-search${maySpeak ? ' can-speak' : ''}${typed ? ' has-more' : ''}${speak.at === 'check' ? ' checking' : ''}`}>
        <Search size={20} className="crm-search-icon" />
        {speak.at === 'check' ? <SpokenWords value={speak.words} onChange={speak.setWords} onFind={findSpoken} /> : <input
          className="input-field"
          type="search"
          value={typed}
          onChange={(e) => { setTyped(e.target.value); if (speak.at) speak.close(); if (words !== null && ezy.state !== 'waiting') closeEzy(); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && offersEzy && total === 0 && !result.isFetching) askEzy(typed.trim()); }}
          placeholder={byWords ? 'Name, phone, or ask Ezy' : phone ? 'Name, phone or bill number' : 'Name, phone, code, email or bill number'}
          aria-label="Search customers"
          autoComplete="off"
          enterKeyHint="search"
        />}
        <div className="crm-search-end">
          {result.isFetching && <Loader2 size={18} className="animate-spin" aria-label="Searching" />}
          {typed && (
            <button type="button" className="crm-iconbtn" aria-label="Clear search" onClick={() => setTyped('')}>
              <X size={16} />
            </button>
          )}
          {speak.at === 'check' && <button type="button" className="crm-iconbtn" aria-label="Clear search" onClick={speak.close}><X size={16} /></button>}
          {maySpeak && (
            <button type="button" className={`es-mic${speak.at === 'hear' ? ' on' : ''}`} onClick={pressMic} title={speak.at === 'hear' ? 'Stop listening' : 'Speak'}
              aria-label={speak.at === 'hear' ? 'Stop listening' : 'Speak'} data-testid="speak-mic"><Mic size={20} aria-hidden="true" /></button>
          )}
        </div>
      </div>
      <button type="button" className="btn-secondary cf-open" onClick={() => setFiltering(true)} data-testid="filters-open">
        <SlidersHorizontal size={15} aria-hidden="true" /> Filters{filtered && <span className="crm-badge" aria-label={`${chips.length} on`}>{chips.length}</span>}
      </button>
      <span className="cf-sort">
        <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort customers">
          <option value="newest">Sort: Newest</option>
          <option value="spend">Sort: Highest spend</option>
          <option value="last">Sort: Last visit</option>
        </Select>
      </span>
      </div>
      {maySpeak && speak.at && <EzySpeak speak={speak} onFind={findSpoken} />}
      {byWords && !speak.at && <EzySearch ezy={ezy} words={words} typed={typed} filtered={filtered} onAsk={askEzy} onWrong={notRight} onClose={closeEzy} />}
      {phone && glance}

      {filtered && (
        <>
          <div className="cf-on" data-testid="filters-on">
            {chips.map(c => (
              <span key={c.id} className="cf-tag" data-testid="filter-chip">
                <span>{c.group}</span> <b>{c.value}</b>
                <button type="button" className="crm-iconbtn" style={{ width: 22, height: 22 }} aria-label={`Take off ${c.group} ${c.value}`} onClick={() => without(c.keys)}><X size={13} /></button>
              </span>
            ))}
            <button type="button" className="si-link" onClick={() => setRules({})} data-testid="filters-clear-all">Clear all</button>
          </div>
          {data && (
            <div className="cf-result">
              <span><strong>{total.toLocaleString('en-IN')}</strong> {total === 1 ? 'customer matches' : 'customers match'}</span>
              {can('crm:lists') && total > 0 && <Link className="si-link" to={`/segments/new?rules=${encodeURIComponent(JSON.stringify(rules))}`} data-testid="filters-save">Save as a list</Link>}
            </div>
          )}
        </>
      )}
      {filtering && <CustomerFilters rules={rules} search={search} onClose={closeFilters} onApply={(next) => { setRules(next); setFiltering(false); }} />}

      {copying && rows.length > 0 && (
        <div className="cu-copying" role="status" data-testid="copying-banner">
          <DownloadCloud size={16} /> Still bringing customers over from Inventory: {shop.data.customersSoFar.toLocaleString('en-IN')} so far. The list fills in by itself.
        </div>
      )}

      {result.isLoading ? (
        <div className="crm-card crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Loading customers…</div>
      ) : result.isError ? (
        <div className="crm-card"><LoadFailed what="the customers" error={result.error} onRetry={() => result.refetch()} /></div>
      ) : rows.length === 0 && copying && !search ? (
        <div className="crm-card" data-testid="copying">
          <div className="crm-empty">
            <Loader2 size={26} className="animate-spin" style={{ color: 'var(--brand-ink)' }} />
            <h3>Bringing your customers over from Inventory…</h3>
            <p>This happens once, the first time your shop opens CRM. They will appear here by themselves; you can leave this page open.</p>
          </div>
        </div>
      ) : rows.length === 0 && filtered ? (
        <div className="crm-card">
          <div className="crm-empty" data-testid="filters-none">
            <UserX size={26} />
            <h3>Nobody matches these filters</h3>
            <p>{rules.crafts || rules.colours || rules.sizes
              ? 'Earlier records do not always have a craft, colour or size, so those customers appear under these only once they buy again. Try a kind or a budget instead.'
              : 'Take a filter off to see more customers.'}</p>
            <button type="button" className="btn-secondary" onClick={() => setRules({})}>Clear all</button>
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="crm-card">
          <div className="crm-empty">
            <UserX size={26} />
            <h3>{search ? 'Nobody matches that' : notOn ? (shop.data.paused ? 'Copying is paused for your shop' : 'CRM is not switched on for your shop yet') : 'No customers yet'}</h3>
            <p>{search ? 'Try fewer letters, or the phone number written differently.'
              : notOn ? 'Your customers stay safe in Inventory.'
              : 'Customers appear here as soon as a sale is made, an order arrives, or one is added in Inventory.'}</p>
          </div>
        </div>
      ) : (
        <CustomerList rows={rows} onOpen={open} />
      )}

      {data && data.pages > 1 && (
        <nav className="crm-pager" aria-label="Pages">
          <button type="button" className="btn-secondary" disabled={page <= 1 || result.isFetching} onClick={() => setPage(p => p - 1)}>Previous</button>
          <span className="crm-muted" data-testid="page-info">{first}–{last} of {total.toLocaleString('en-IN')} · Page {data.page} of {data.pages}</span>
          <button type="button" className="btn-secondary" disabled={page >= data.pages || result.isFetching} onClick={() => setPage(p => p + 1)}>Next</button>
        </nav>
      )}
      {adding && <AddCustomerSheet onClose={() => setAdding(false)} />}
    </main>
  );
}

/** The small overview: how many customers at each budget, by what they buy and how often. A number opens that filter. */
const REPEAT_WORDS = { '1': 'Once', '2-4': '2 to 4 times', '5-': '5 times or more' };
function Overview({ data, onPick, folded }) {
  const bars = (rows, words, rulesOf, title, note, id, extra) => {
    const most = Math.max(1, ...rows.map(r => r.count));
    return (
      <section className="crm-card" aria-label={title} data-testid={id}>
        <h2>{title}</h2>
        {note && <p className="crm-muted cf-note">{note}</p>}
        {rows.map(r => (
          <button key={r.key} type="button" className="cf-bar-row" onClick={() => onPick(rulesOf(r))} data-testid={`overview-${r.key}`}>
            <span>{words ? words(r.key) : r.key}</span>
            <span className="cf-track" aria-hidden="true"><i style={{ width: `${Math.max(r.count ? 2 : 0, (r.count / most) * 100)}%` }} /></span>
            <b>{r.count.toLocaleString('en-IN')}</b>
          </button>
        ))}
        {extra}
      </section>
    );
  };
  const LATELY_WORDS = { back30: 'came back in the last 30 days', firstBack30: 'came back for the first time in the last 30 days' };
  const lately = (data.lately ?? []).filter(r => r.count > 0);
  const repeat = data.repeat ?? [];
  const bought = repeat.reduce((n, r) => n + r.count, 0);
  const again = repeat.filter(r => r.key !== '1').reduce((n, r) => n + r.count, 0);
  const shareWords = shareWord(again, bought);
  const cards = (
    <div className="cf-overview" data-testid="customer-overview">
      {data.budget.some(b => b.count > 0) && bars(data.budget, rangeWord, r => ({ budget: [r.key] }), 'By budget')}
      {data.kinds.length > 0 && bars(data.kinds, null, r => ({ boughtKinds: [r.key] }), 'By what they buy')}
      {bought > 0 && bars(repeat, k => REPEAT_WORDS[k] ?? k, r => r.rules, 'Repeat customers',
        `${shareWords} bought more than once (${again.toLocaleString('en-IN')} of ${bought.toLocaleString('en-IN')} with bills).`, 'overview-repeat',
        lately.length > 0 && (
          <div className="cf-lately" data-testid="overview-lately">
            {lately.map(r => (
              <button key={r.key} type="button" onClick={() => onPick(r.rules)} data-testid={`overview-${r.key}`}>
                <b>{r.count.toLocaleString('en-IN')}</b><span>{LATELY_WORDS[r.key] ?? r.key}</span>
              </button>
            ))}
          </div>
        ))}
    </div>
  );
  if (!folded) return cards;
  return (
    <details className="cf-glance" data-testid="overview-fold">
      <summary>By budget, what they buy, repeat <ChevronDown size={16} aria-hidden="true" /></summary>
      {cards}
    </details>
  );
}
