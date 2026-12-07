import React, { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Search } from 'lucide-react';
import { enoughToSuggest, isNumberLike, KIND_WORDS, markDigits, useSettled, useSuggestions } from '../utils/suggest';
import { formatPhone } from '../utils/phone';

/**
 * The top bar's search (29 Oct; suggests as you type since 7 Dec, the rule every module follows): from 2 letters
 * or 4 digits, a name, any part of a phone number (spaces, +91 and a leading 0 ignored), a code, or part of an
 * order, invoice or old bill number. Up to 8, each saying what it is (a customer, a lead, a bill); "Nothing
 * matches" when nothing does. Arrows and Enter open the one highlighted; Enter with none opens All customers
 * (?q=). "/" jumps here from anywhere that is not already a text box.
 *
 * `onDone` closes the phone's search when something is opened.
 */
const initials = (name) => (name || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const isTyping = (el) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

/** The name with what was typed shown, as plain text pieces (never HTML). */
function Marked({ text, query }) {
  const q = query.trim().toLowerCase();
  const i = q ? text.toLowerCase().indexOf(q) : -1;
  if (i < 0) return text;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

export default function CustomerSearch({ autoFocus = false, onDone, shortcut = false }) {
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef(null);
  const wrap = useRef(null);
  const listId = useId();

  // Asked when typing pauses: a phone number is ten keystrokes.
  const query = useSettled(typed);
  useEffect(() => { setActive(-1); }, [query]);
  const found = useSuggestions(query);

  // "/" from anywhere, unless they are already typing somewhere.
  useEffect(() => {
    if (!shortcut) return undefined;
    const onKey = (e) => { if (e.key === '/' && !isTyping(document.activeElement)) { e.preventDefault(); input.current?.focus(); setOpen(true); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcut]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const enough = enoughToSuggest(query);
  const rows = enough ? (found.data?.items ?? []) : [];
  const digits = isNumberLike(query);
  // Nothing stays highlighted for the next search (typed again within the pause, the list would not change).
  const finish = (to) => { setOpen(false); setTyped(''); setActive(-1); input.current?.blur(); navigate(to); onDone?.(); };
  // What is in the box now, not what was settled a moment ago (Enter straight after typing).
  const openAll = () => { const q = typed.trim(); if (q) finish(`/customers?q=${encodeURIComponent(q)}`); };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(rows.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(-1, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (active >= 0 && rows[active]) finish(`/customers/${rows[active].customerId}`); else openAll(); }
    else if (e.key === 'Escape') { setOpen(false); input.current?.blur(); onDone?.(); }
  };

  const showList = open && enough;
  return (
    <div className="tb-search" ref={wrap}>
      <div className={`tb-field${open ? ' on' : ''}`}>
        <Search size={16} aria-hidden="true" />
        <input ref={input} type="search" value={typed} autoFocus={autoFocus} placeholder="Search: name, phone, code or bill number"
          onChange={(e) => { setTyped(e.target.value); setActive(-1); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKeyDown}
          role="combobox" aria-label="Find a customer" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined} data-testid="top-search" />
        {found.isFetching && enough ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : shortcut && !typed && <kbd aria-hidden="true">/</kbd>}
      </div>
      {showList && (
        <div className="tb-drop" role="listbox" id={listId} aria-label="Found" data-testid="top-search-results">
          {found.isError ? <p className="tb-empty">The search did not work just now. Try again in a moment.</p>
            : !found.isLoading && rows.length === 0 ? <p className="tb-empty" data-testid="top-search-none">Nothing matches "{query}".</p>
            : rows.map((c, i) => (
              <button key={`${c.kind}-${c.customerId}-${i}`} id={`${listId}-${i}`} type="button" role="option" aria-selected={i === active} className={`tb-hit${i === active ? ' on' : ''}`}
                onMouseEnter={() => setActive(i)} onClick={() => finish(`/customers/${c.customerId}`)} data-kind={c.kind}>
                <span className={`tb-av tb-av-${c.kind}`} aria-hidden="true">{c.kind === 'bill' ? '₹' : initials(c.title)}</span>
                <span className="tb-who">
                  <b>{c.kind === 'bill' ? <Marked text={c.title} query={query} /> : <Marked text={c.title} query={digits ? '' : query} />}</b>
                  <small>{c.phone && digits ? <><PhoneMarked phone={formatPhone(c.phone)} typed={query} /> · </> : null}{c.line}</small>
                </span>
                <span className="tb-kind">{KIND_WORDS[c.kind] ?? 'Customer'}</span>
              </button>
            ))}
          {rows.length > 0 && <button type="button" className="tb-all" onClick={openAll}>All customers for "{query}" ›</button>}
          {rows.length > 0 && <p className="tb-keys" aria-hidden="true">↑ ↓ to move · Enter to open · Esc to close</p>}
        </div>
      )}
    </div>
  );
}

/** A phone with the typed digits marked, wherever they sit in it. */
function PhoneMarked({ phone, typed }) {
  const at = markDigits(phone, typed);
  if (!at) return phone;
  return <>{phone.slice(0, at.from)}<mark>{phone.slice(at.from, at.to)}</mark>{phone.slice(at.to)}</>;
}
