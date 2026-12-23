import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, ChevronsUpDown, LayoutGrid, Loader2, Package, ReceiptText, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ConfirmDialog from './common/ConfirmDialog';
import { APP_INFO, appsOf, INVENTORY_APP, isPhone, POS_APP } from '../lib/switchApp';

const ICON = { inventory: Package, crm: Users, pos: ReceiptText };

/**
 * "Switch app" (23 Dec, the owner's one sign-in; Inventory's mockups-23dec-one-login.html). Only for a person with two or
 * more apps. Made for each device: a block under the logo with a menu beside it on a computer, a button in the top bar
 * with a menu under it on a tablet, and a grid button that opens a sheet from the bottom on a phone.
 */
export default function SwitchApp({ place }) {
  const { user } = useAuth();
  const apps = appsOf(user);
  const [at, setAt] = useState(null);
  const [going, setGoing] = useState(null);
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
      const rows = [...panel.current.querySelectorAll('.sa-row:not([disabled])')];
      const i = rows.indexOf(document.activeElement);
      rows[(i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
    };
    const away = () => setAt(null);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', away);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', away); };
  }, [open]);
  // Come back with the browser's Back button: the page is shown as it was left, so nothing may still say "Opening".
  useEffect(() => {
    const shown = () => { setGoing(null); setAt(null); };
    window.addEventListener('pageshow', shown);
    return () => window.removeEventListener('pageshow', shown);
  }, []);

  if (apps.length < 2) return null;

  const show = () => { const r = trigger.current.getBoundingClientRect(); setAt({ '--sa-top': `${Math.round(r.bottom + 6)}px`, '--sa-left': `${Math.round(r.left)}px`, '--sa-right': `${Math.round(window.innerWidth - r.right)}px` }); };
  const go = (app) => {
    if (app === 'crm') { close(); return; }
    if (app === 'pos') { setAt(null); setPos(true); return; }
    setGoing(app);
    window.location.assign(`${INVENTORY_APP}/open`);
  };
  const lineOf = (a) => (a === 'crm' ? 'You are here' : a === 'pos' && isPhone() ? 'Open it on the counter computer or tablet' : APP_INFO[a].line);

  return (
    <>
      <button ref={trigger} type="button" className={`sa-btn sa-${place}`} aria-haspopup="dialog" aria-expanded={open} aria-label="Switch app. You are in CRM" onClick={() => (open ? close() : show())} data-testid={`switch-app-${place}`}>
        {place === 'side' ? <>
          <Users size={19} aria-hidden="true" />
          <span className="sa-words"><b>CRM</b><small>Switch app</small></span>
          <ChevronsUpDown size={16} aria-hidden="true" />
        </> : <><LayoutGrid size={18} aria-hidden="true" /><span className="sa-word">Switch app</span></>}
      </button>
      {open && createPortal(
        <div className="sa-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div ref={panel} className={`sa-panel sa-panel-${place}`} style={at} role="dialog" aria-modal="true" aria-label="Switch app" data-testid="switch-app-panel">
            <div className="sa-head"><h2>Switch app</h2><button type="button" className="crm-iconbtn" onClick={() => close()} aria-label="Close"><X size={18} /></button></div>
            {apps.map(a => {
              const Icon = ICON[a];
              return (
                <button key={a} type="button" className="sa-row" aria-current={a === 'crm' ? 'true' : undefined} disabled={going !== null} onClick={() => go(a)} data-testid={`switch-to-${a}`}>
                  <Icon size={20} aria-hidden="true" />
                  <span className="sa-words"><b>{APP_INFO[a].name}</b><small>{going === a ? `Opening ${APP_INFO[a].name}…` : lineOf(a)}</small></span>
                  {going === a ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : a === 'crm' ? <Check size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>,
        document.body
      )}
      {pos && (isPhone()
        ? <ConfirmDialog title="Open POS on the counter" yes="OK, got it" no={null} onYes={() => setPos(false)} onClose={() => setPos(false)} testid="pos-phone"><p>POS works on the counter computer or tablet, not on a phone.</p></ConfirmDialog>
        : <ConfirmDialog title="POS opens in a new tab" yes="Open POS" onYes={() => { window.open(POS_APP, '_blank', 'noopener'); setPos(false); }} onClose={() => setPos(false)} testid="pos-open"><p>Sign in there with your POS login. Staff at the counter still use their PIN.</p></ConfirmDialog>)}
    </>
  );
}
