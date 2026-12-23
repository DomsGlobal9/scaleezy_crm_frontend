import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import { useLatest } from '../../hooks/useLatest';

/**
 * A yes-or-no question in a pop-up (the owner's rule: a step that cannot be undone is asked in a pop-up, never as
 * text that appears inside the page). Escape, the cross, the backdrop and the "no" button all close it unchanged.
 */
export default function ConfirmDialog({ title, children, yes, no = 'Not now', danger = false, busy = false, yesDisabled = false, onYes, onClose, testid }) {
  const closing = useLatest(onClose);
  const yesRef = useRef(null);
  const noRef = useRef(null);
  const opener = useRef(document.activeElement);
  useEffect(() => {
    // A step that deletes or stops starts on the safe answer; anything else on yes.
    (danger ? noRef : yesRef).current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') closing.current(); };
    window.addEventListener('keydown', onKey);
    const back = opener.current;
    return () => { window.removeEventListener('keydown', onKey); back?.focus?.(); };
  }, [closing, danger]);

  return createPortal(
    <div className="cr-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="cr-dialog cfm" role="alertdialog" aria-modal="true" aria-labelledby="cfm-title" aria-describedby="cfm-body" data-testid={testid}>
        <header className="cr-head">
          <div style={{ minWidth: 0 }}><h2 id="cfm-title">{title}</h2></div>
          <button type="button" className="crm-iconbtn" onClick={onClose} disabled={busy} aria-label="Close"><X size={18} /></button>
        </header>
        <div id="cfm-body" className="cfm-body">{children}</div>
        <div className="pe-btns">
          <button ref={yesRef} type="button" className={danger ? 'pe-danger' : 'btn-primary'} disabled={busy || yesDisabled} onClick={onYes} data-testid={testid ? `${testid}-yes` : undefined}>
            {busy && <Loader2 size={14} className="animate-spin" />} {yes}
          </button>
          {no && <button ref={noRef} type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{no}</button>}
        </div>
      </div>
    </div>,
    document.body
  );
}
