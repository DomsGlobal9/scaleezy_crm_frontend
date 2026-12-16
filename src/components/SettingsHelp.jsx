import React, { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useLatest } from '../hooks/useLatest';
import { settingsBlock, useSettingsHelp } from '../help/settings';
import HelpLanguages, { useInk } from './common/HelpLanguages';

/**
 * Settings that explain themselves (25 Nov, the mockup mockups/settings-explained.html; then "pages are too long, do
 * it user friendly"). A section opens with three short steps in one compact strip (folded behind "How this works" on
 * a phone). A list of settings shows one plain sentence each; everything about one setting is in a panel that opens
 * on it: how it works, the message as the customer reads it, its options and its switch.
 *
 * Every "How it works" here is in the reader's help language (16 Dec 2026, "also do settings how it works in all
 * langs"): a block names its words in help/settings (`help="feedback"`, with `vars` for the shop's own numbers and
 * `flags` for rows only some shops have). An opened "How it works" has the five languages; a change writes the words in.
 */

/** Inside a panel, "How it works" is the point of opening it: shown at once. */
const InPanel = createContext(false);

/** The three steps a section opens with. A phone keeps them folded until asked. */
export function HowSteps({ help, vars, flags, testid }) {
  const phone = useMediaQuery('(max-width: 760px)');
  const [open, setOpen] = useState(false);
  const id = useId();
  const { lang, words, ui } = useSettingsHelp();
  const ink = useInk(lang);
  const b = settingsBlock(help, words, vars, flags);
  const list = (
    <ol key={ink.key} className={`sh-steps ${ink.className}`.trim()} data-testid={testid} id={id} lang={b.english ? 'en' : lang}>
      {b.text.map(([title, text], i) => (
        <li key={i}><span className="sh-n" aria-hidden="true">{i + 1}</span><span className="sh-step"><b>{title}</b><span>{text}</span></span></li>
      ))}
    </ol>
  );
  if (!phone) return list;
  return (
    <div className="sh-steps-fold">
      <button type="button" className="sh-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)} data-testid={testid ? `${testid}-toggle` : undefined}>
        <ChevronDown size={15} aria-hidden="true" className={open ? 'up' : ''} /> {ui.howSteps}
      </button>
      {open && list}
    </div>
  );
}

/** A section's opening sentence: what this is for, in the owner's words. */
export function Lede({ help, vars }) {
  const { lang, words } = useSettingsHelp();
  const ink = useInk(lang);
  const b = settingsBlock(help, words, vars);
  return <p key={ink.key} className={`sh-lede ${ink.className}`.trim()} lang={b.english ? 'en' : lang}>{b.text}</p>;
}

/**
 * "How it works" under one setting: folded in a list, open in a panel. rows are [label, words]; message is the
 * WhatsApp the customer gets, as they would read it ({ who, text, foot }).
 */
export function HowItWorks({ help, vars, flags, message, testid, children }) {
  const inPanel = useContext(InPanel);
  const [open, setOpen] = useState(false);
  const id = useId();
  const shown = inPanel || open;
  const { lang, setLang, words, ui } = useSettingsHelp();
  const ink = useInk(lang, { onOpen: true });
  const b = settingsBlock(help, words, vars, flags);
  return (
    <div className="sh-how">
      {inPanel ? <h4 className="sh-how-h">{ui.how}</h4> : (
        <button type="button" className="sh-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)} data-testid={testid}>
          <ChevronDown size={15} aria-hidden="true" className={open ? 'up' : ''} /> {ui.how}
        </button>
      )}
      {shown && (
        <div className={`sh-open${message ? '' : ' one'}`} id={id} data-testid={testid ? `${testid}-open` : undefined}>
          <div className="sh-how-langs"><HelpLanguages lang={lang} setLang={setLang} label={ui.language} testid={testid ? `${testid}-help` : 'settings-help'} /></div>
          <dl key={ink.key} className={ink.className} lang={b.english ? 'en' : lang} data-testid={testid ? `${testid}-rows` : undefined}>
            {b.text.map(([label, text], i) => <React.Fragment key={i}><dt>{label}</dt><dd>{text}</dd></React.Fragment>)}
          </dl>
          {message && (
            <div className="sh-wa">
              <small>{message.who ?? ui.whatsapp}</small>
              <div className="sh-bubble">{message.text}{message.foot && <i>{message.foot}</i>}</div>
              {message.note && <small>{message.note}</small>}
            </div>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * Everything about one setting, beside the list on a laptop and the whole screen on a phone. Escape or the cross
 * closes it; focus goes in on open and back to the row on close.
 */
export function SidePanel({ title, onClose, children, testid }) {
  const box = useRef(null);
  const back = useRef(typeof document !== 'undefined' ? document.activeElement : null);
  // The latest onClose, without opening the panel again (focus, scroll lock) each time the page redraws.
  const close = useLatest(onClose);
  useEffect(() => {
    box.current?.focus();
    const k = (e) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', k);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const was = back.current;
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = before; was?.focus?.(); };
  }, [close]);
  return createPortal(
    <div className="sh-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="sh-panel" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box} data-testid={testid}>
        <header className="sh-panel-head">
          <h2>{title}</h2>
          <button type="button" className="crm-iconbtn" onClick={onClose} aria-label="Close" data-testid={testid ? `${testid}-close` : undefined}><X size={18} /></button>
        </header>
        <div className="sh-panel-body"><InPanel.Provider value={true}>{children}</InPanel.Provider></div>
      </aside>
    </div>, document.body);
}

/** The words in a message with the shop's name and an example customer put in. */
export const filled = (text, shop, extra = {}) => Object.entries({ name: 'Meena', shop: shop || 'your shop', link: 'https://…', ...extra })
  .reduce((t, [k, v]) => t.split(`{${k}}`).join(v), text);
