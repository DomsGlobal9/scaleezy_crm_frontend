import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, ChevronsUpDown, LayoutGrid, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ConfirmDialog from './common/ConfirmDialog';
import { APP_INFO, appsOf, isPhone, openInventory, POS_APP } from '../lib/switchApp';

/** The app's picture on its own colour (public/apps, the same files as Inventory). Decoration: the name is beside it. */
const Picture = ({ app }) => <span className={`sa-chip sa-app-${app}`} aria-hidden="true"><img src={`/apps/${app}-small.webp`} alt="" width="42" height="42" draggable="false" /></span>;

/**
 * "Switch app" (23 Dec, the owner's one sign-in; Inventory's mockups-23dec-one-login.html). Only for a person with two or
 * more apps. It lists only the other apps: the one you are in is no choice (the owner, 23 Dec). Made for each device:
 *   side  computer: a block under the logo, with a list beside it
 *   menu  phone and tablet: the other apps as pictures at the top of the slide-out menu, one tap to open. The owner looked
 *         for it there; four squares without words in a phone's top bar were not found
 *   bar   tablet as well: a button with its words in the top bar
 * `shown`: the slide-out menu is open. `onGo`: another app is opening, so the menu closes behind it.
 */
export default function SwitchApp({ place, shown = false, onGo }) {
  const { user } = useAuth();
  const apps = appsOf(user);
  const [at, setAt] = useState(null);
  const [pos, setPos] = useState(false);
  const trigger = useRef(null);
  const panel = useRef(null);
  const open = at !== null;

  const close = (back = true) => { setAt(null); if (back) trigger.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    panel.current?.querySelector('.sa-row')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); setAt(null); trigger.current?.focus(); }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const rows = [...panel.current.querySelectorAll('.sa-row')];
      const i = rows.indexOf(document.activeElement);
      rows[(i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
    };
    const away = () => setAt(null);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', away);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', away); };
  }, [open]);

  const some = apps.length > 1;
  // The big picture, ready for the moving screen.
  useEffect(() => { if (some && (open || shown)) new Image().src = '/apps/inventory.webp'; }, [some, open, shown]);
  if (!some) return null;

  const show = () => { const r = trigger.current.getBoundingClientRect(); setAt({ '--sa-top': `${Math.round(r.bottom + 6)}px`, '--sa-left': `${Math.round(r.left)}px`, '--sa-right': `${Math.round(window.innerWidth - r.right)}px` }); };
  const go = (app) => {
    setAt(null);
    if (app === 'pos') setPos(true); else { onGo?.(); openInventory(user); }
  };
  const others = apps.filter(a => a !== 'crm');
  const lineOf = (a) => (a === 'pos' && isPhone() ? 'Open it on the counter computer or tablet' : APP_INFO[a].line);

  const posBox = pos && (isPhone()
    ? <ConfirmDialog title="Open POS on the counter" yes="OK, got it" no={null} onYes={() => setPos(false)} onClose={() => setPos(false)} testid="pos-phone"><p>POS works on the counter computer or tablet, not on a phone.</p></ConfirmDialog>
    : <ConfirmDialog title="POS opens in a new tab" yes="Open POS" onYes={() => { window.open(POS_APP, '_blank', 'noopener'); setPos(false); }} onClose={() => setPos(false)} testid="pos-open"><p>Sign in there with your POS login. Staff at the counter still use their PIN.</p></ConfirmDialog>);

  if (place === 'menu') {
    return (
      <section className="sa-menu" aria-label="Switch app" data-testid="switch-app-menu">
        <h2>Switch app</h2>
        <div className={`sa-tiles${others.length === 1 ? ' sa-one' : ''}`}>
          {others.map(a => (
            <button key={a} type="button" className="sa-tile" onClick={() => go(a)} aria-label={`Open ${APP_INFO[a].name}`} data-testid={`menu-to-${a}`}>
              <Picture app={a} /><b>{APP_INFO[a].name}</b>
            </button>
          ))}
        </div>
        {posBox}
      </section>
    );
  }

  return (
    <>
      <button ref={trigger} type="button" className={`sa-btn sa-${place}`} aria-haspopup="dialog" aria-expanded={open} aria-label="Switch app. You are in CRM" onClick={() => (open ? close() : show())} data-testid={`switch-app-${place}`}>
        {place === 'side' ? <>
          <Picture app="crm" />
          <span className="sa-words"><b>CRM</b><small>Switch app</small></span>
          <ChevronsUpDown size={16} aria-hidden="true" />
        </> : <><LayoutGrid size={18} aria-hidden="true" />Switch app</>}
      </button>
      {open && createPortal(
        <div className="sa-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div ref={panel} className={`sa-panel sa-panel-${place}`} style={at} role="dialog" aria-modal="true" aria-label="Switch app" data-testid="switch-app-panel">
            <div className="sa-head"><h2>Switch app</h2><button type="button" className="crm-iconbtn" onClick={() => close()} aria-label="Close"><X size={18} /></button></div>
            {others.map(a => (
              <button key={a} type="button" className="sa-row" onClick={() => go(a)} data-testid={`switch-to-${a}`}>
                <Picture app={a} />
                <span className="sa-words"><b>{APP_INFO[a].name}</b><small>{lineOf(a)}</small></span>
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>,
        document.body
      )}
      {posBox}
    </>
  );
}
