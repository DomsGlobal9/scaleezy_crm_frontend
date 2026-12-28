import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { appsOf } from '../../lib/switchApp';
import { useUsesServices } from '../../hooks/useBoutique';
import { useLatest } from '../../hooks/useLatest';
import { useEzy } from '../../hooks/useEzy';
import { pageHelp, useHelpLanguage } from '../../help/pages';
import HelpLanguages, { centreOf, useInk, usePop } from './HelpLanguages';

/**
 * "How it works" for a whole page (the owner approved mockups/how-it-works.html, 16 Dec 2026, "in all langs"). A
 * small button after the page's title (on a phone just its "?"); it opens the page's three steps, what is good to
 * know and who can use it in a popup in the middle of the screen (the owner, 16 Dec: "no side opening"), which on a
 * phone slides up from the bottom like every popup (sheets.css). It never opens by itself. Opening, it grows out of
 * its button and the words write themselves in; closing, it shrinks back (HelpLanguages usePop).
 *
 * Languages work as in every ScaleEzy module ("same pass to all modules", 16 Dec): one saved choice for all pop-ups;
 * changing it glides a bead to the language picked and the words write themselves in (only on a change, never on
 * opening; a fade only when the reader asks for less motion). Lines about Boutique or parcels show only to shops that
 * have those modules.
 */
export default function PageHelp({ id, has }) {
  const [open, setOpen] = useState(null);
  const [lang, words, setLang] = useHelpLanguage();
  const { hasLogistics, user } = useAuth();
  const apps = appsOf(user);
  const boutique = useUsesServices();
  const ezy = useEzy().data?.on ?? {};
  const h = pageHelp(id, words, { ezyNotes: ezy.notes, ezyLeads: ezy.leads, ezySearch: ezy.search, ezyCampaigns: ezy.campaigns, ezyReviews: ezy.reviews, ezyVoice: ezy.voice, boutique, logistics: hasLogistics, inventory: apps.length > 1 && apps.includes('inventory'), ...has });
  if (!h) return null;
  return (
    <>
      <button type="button" className="ph-how" onClick={(e) => setOpen({ from: centreOf(e.currentTarget) })} aria-haspopup="dialog" aria-label={h.ui.button}
        title={h.ui.button} data-testid="page-help">
        <span className="ph-q" aria-hidden="true">?</span><span className="ph-how-words" aria-hidden="true">{h.ui.button}</span>
      </button>
      {open && <HelpPopup h={h} lang={lang} setLang={setLang} from={open.from} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The popup: focus goes in on open and back to the button on close; Escape, the cross or a tap outside closes it. */
function HelpPopup({ h, lang, setLang, from, onClose }) {
  const box = useRef(null);
  const pop = usePop(box, from, onClose);
  const closing = useLatest(pop.close);
  const ink = useInk(lang, { onOpen: true });
  useEffect(() => {
    const back = document.activeElement;
    box.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') closing.current(); };
    window.addEventListener('keydown', onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = before; back?.focus?.(); };
  }, [closing]);
  return createPortal(
    <div className={`cr-backdrop ${pop.scrimClass}`} onMouseDown={(e) => { if (e.target === e.currentTarget) pop.close(); }}>
      <section className={`cr-dialog ph-dialog ${pop.boxClass}`} role="dialog" aria-modal="true" aria-label={h.title}
        tabIndex={-1} ref={box} data-testid="page-help-panel">
        <header className="cr-head">
          <h2 key={ink.key} className={ink.className}>{h.title}</h2>
          <button type="button" className="crm-iconbtn" onClick={pop.close} aria-label={h.ui.close} data-testid="page-help-close"><X size={18} /></button>
        </header>
        <HelpLanguages lang={lang} setLang={setLang} label={h.ui.language} />
        <div key={ink.key} className={`ph-body ${ink.className}`.trim()} lang={h.shownIn ?? lang} data-testid="page-help-body">
          <p className="ph-lede">{h.lede}</p>
          <ol className="ph-steps" data-testid="page-help-steps">
            {h.steps.map(([b, t], i) => (
              <li key={i}><span className="ph-n" aria-hidden="true">{i + 1}</span><span><b>{b}</b><span>{t}</span></span></li>
            ))}
          </ol>
          {h.good.length > 0 && (
            <div className="ph-good">
              <h3>{h.ui.good}</h3>
              <ul data-testid="page-help-good">{h.good.map((g, i) => <li key={i}>{g}</li>)}</ul>
            </div>
          )}
          <p className="ph-who" data-testid="page-help-who"><b>{h.ui.who}:</b> {h.who}</p>
        </div>
      </section>
    </div>, document.body);
}

/** A list page's title with its "How it works" beside it. */
export function TitleWithHelp({ id, children }) {
  return <div className="ph-title">{children}<PageHelp id={id} /></div>;
}
