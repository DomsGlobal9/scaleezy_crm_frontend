import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { HELP_LANGUAGES } from '../../help/pages';

/**
 * The five help languages, as in every ScaleEzy module (16 Dec 2026, "same pass to all modules"). One bead sits under
 * the chosen language and glides to a new choice (300 ms); on opening it is simply there. The buttons are see-through
 * above it. Used by every "How it works" in CRM: the page pop-ups and Settings.
 */
export default function HelpLanguages({ lang, setLang, label, testid = 'page-help' }) {
  const row = useRef(null);
  const [moved, setMoved] = useState(false);
  const [bead, setBead] = useState(null);
  useLayoutEffect(() => {
    const btn = row.current?.querySelector(`[data-lang="${lang}"]`);
    if (!btn) return;
    setBead({ x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight });
    if (moved) btn.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [lang, moved]);
  const pick = (l) => { if (l !== lang) { setMoved(true); setLang(l); } };
  return (
    <div ref={row} className="ph-langs" role="radiogroup" aria-label={label}>
      {bead && <span aria-hidden="true" className={`ph-bead${moved ? ' glide' : ''}`} data-testid={`${testid}-bead`}
        style={{ width: bead.w, height: bead.h, transform: `translate(${bead.x}px, ${bead.y}px)` }} />}
      {HELP_LANGUAGES.map(([k, name]) => (
        <button key={k} type="button" role="radio" aria-checked={k === lang} lang={k} data-lang={k}
          className={`ph-lang${k === lang ? ' on' : ''}${bead ? ' beaded' : ''}`} onClick={() => pick(k)}
          data-testid={`${testid}-lang-${k}`}>{name}</button>
      ))}
    </div>
  );
}

/**
 * The words "write themselves in": after a language change (a new key per language draws the text afresh, which starts
 * the reveal in page-help.css), and with `onOpen` also when the help first appears, a moment after its box has landed
 * (16 Dec 2026: "add animation for help popups also while opening"). Once changed it stays on.
 */
export function useInk(lang, { onOpen = false } = {}) {
  const [first] = useState(lang);
  const [changed, setChanged] = useState(false);
  if (!changed && lang !== first) setChanged(true);
  if (changed || lang !== first) return { key: `ink-${lang}`, className: 'ph-ink' };
  return onOpen ? { key: 'ink-open', className: 'ph-ink ph-ink-open' } : { key: 'ink', className: '' };
}

/**
 * A help pop-up's opening and closing (16 Dec 2026, as Inventory's): on a laptop it grows out of the button that opened
 * it and shrinks back into it; on a phone the sheet rises and sinks. The browser fixes an animation's var() values when
 * it starts, so the box is measured first (kept unseen, "wait"), and only then is the grow switched on: both before the
 * first paint. Every way of closing goes through close(); with less motion asked for it closes at once.
 */
export function usePop(boxRef, from, onClose) {
  const [armed, setArmed] = useState(false);
  const [closing, setClosing] = useState(false);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (box && from) {
      const r = box.getBoundingClientRect();
      box.style.setProperty('--ph-fx', `${Math.round(from.x - (r.left + r.width / 2))}px`);
      box.style.setProperty('--ph-fy', `${Math.round(from.y - (r.top + r.height / 2))}px`);
    }
    setArmed(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef(onClose);
  useLayoutEffect(() => { latest.current = onClose; });
  const close = useCallback(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { latest.current(); return; }
    setClosing(true);
    setTimeout(() => latest.current(), 150);
  }, []);
  return {
    close, closing,
    boxClass: !armed ? 'ph-pop-wait' : closing ? 'ph-pop closing' : 'ph-pop',
    scrimClass: closing ? 'ph-scrim closing' : 'ph-scrim'
  };
}

/** The middle of what was clicked: where the pop-up grows from. */
export const centreOf = (el) => {
  const r = el?.getBoundingClientRect?.();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
};
