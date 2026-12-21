import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { MoreHorizontal, X } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';

/** A phone, held either way (the same test as styles/sheets.css). */
export const PHONE = '(max-width: 640px), (max-height: 500px)';

/**
 * A screen's other buttons, after its one main action (the owner's rule 3, 9 Dec; Inventory's MoreActions).
 * On a computer they sit in the row as before. On a phone they are one "More · N" button that opens them as big
 * tiles in a sheet from the bottom; a dangerous one is red and last. One action alone is shown as itself.
 *   items: [{ key, label, icon: Icon, onClick, to, href, disabled, hint, danger, testid }]  (href: another app, in a new tab)  (leave out what this person may not do)
 *   foldAt: when a header has many buttons beside a long name, a wider screen folds too (a media query)
 */
export default function MoreActions({ items, title = 'More', label = 'More', buttonClass = 'btn-secondary', foldAt = PHONE }) {
  const phone = useMediaQuery(foldAt);
  const [open, setOpen] = useState(false);
  const closeRef = useRef(null);
  const list = items.filter(Boolean).sort((a, b) => Number(!!a.danger) - Number(!!b.danger));

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);

  if (!list.length) return null;
  if (!phone || list.length === 1) {
    return list.map(({ key, label: words, icon: Icon, onClick, to, href, disabled, hint, danger, testid }) => (href
      ? <a key={key} href={href} target="_blank" rel="noreferrer" className={buttonClass} title={hint} data-testid={testid}>{Icon && <Icon size={14} />}{words}</a>
      : to
      ? <Link key={key} to={to} className={buttonClass} data-testid={testid}>{Icon && <Icon size={14} />}{words}</Link>
      : <button key={key} type="button" className={danger ? `${buttonClass} ma-danger` : buttonClass} onClick={onClick} disabled={disabled} data-testid={testid}>{Icon && <Icon size={14} />}{words}</button>));
  }
  const tile = ({ key, label: words, icon: Icon, onClick, to, href, disabled, hint, danger, testid }) => {
    const body = <>{Icon && <Icon size={20} aria-hidden="true" />}<span>{words}</span>{hint && <small>{hint}</small>}</>;
    const cls = `ma-tile${danger ? ' danger' : ''}`;
    if (href) return <a key={key} href={href} target="_blank" rel="noreferrer" className={cls} onClick={() => setOpen(false)} data-testid={testid}>{body}</a>;
    return to
      ? <Link key={key} to={to} className={cls} onClick={() => setOpen(false)} data-testid={testid}>{body}</Link>
      : <button key={key} type="button" className={cls} disabled={disabled} data-testid={testid} onClick={() => { setOpen(false); onClick?.(); }}>{body}</button>;
  };
  return (
    <>
      <button type="button" className={`${buttonClass} ma-btn`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} data-testid="more-open">
        <MoreHorizontal size={16} aria-hidden="true" /> {label} · {list.length}
      </button>
      {open && createPortal(
        <div className="cr-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="cr-dialog ma-sheet" role="dialog" aria-modal="true" aria-label={title} data-testid="more-sheet">
            <header className="cr-head">
              <h2>{title}</h2>
              <button ref={closeRef} type="button" className="crm-iconbtn" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
            </header>
            <div className="ma-tiles">{list.map(tile)}</div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
