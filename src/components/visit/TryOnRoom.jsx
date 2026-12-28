import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { Check, Loader2, Store } from 'lucide-react';
import { useOpenTryOn, useSetPicks, useTryOnNow } from '../../hooks/useSales';
import { photoStyle } from './photo';
import { useCustomerScreen } from './useCustomerScreen';

/**
 * Trying on (the owner, 28 Dec): a QR that opens the pieces they liked in Try-On on their OWN phone. Never on the shop's:
 * their photo would stay there for the next customer. What they try on and love shows here as it happens, then the pieces
 * are brought. The customer looks at this screen to scan, so it says nothing about them, like "Show them".
 */
const WHY = { NO_PHOTO: 'No photo yet, so it cannot be tried on' };
const NOT_NOW = 'It cannot be tried on just now';

export function TriedTag({ i }) {
  if (i.loved) return <span className="sv-tried yes">Loved it</span>;
  return i.triedOn ? <span className="sv-tried">Tried on</span> : null;
}

export default function TryOnRoom({ v, max = 10, fresh, onOpened, onMore, onBring }) {
  const open = useOpenTryOn(v.id);
  const setPicks = useSetPicks(v.id);
  const room = v.tryOn;
  const picked = v.items.filter(i => i.picked);
  // Up to 10 fit on their phone at a time: with more, the salesperson says which. All of them can still be brought.
  const could = picked.filter(i => i.canTryOn);
  const tooMany = picked.length > max && could.length > max;
  const make = !room || room.ended || fresh;
  const [choosing, setChoosing] = useState(make && tooMany);
  const [chosen, setChosen] = useState(() => could.slice(0, max).map(i => i.variantId));
  const [wrong, setWrong] = useState(null);
  const asked = useRef(false);
  useCustomerScreen(onMore);

  const start = async (ids) => {
    setWrong(null); setChoosing(false);
    try { await open.mutateAsync(ids); onOpened(); }
    catch (err) { setWrong(err?.message || 'Try-On could not be opened just now.'); }
  };
  const ids = () => (picked.length > max ? could.slice(0, max) : picked).map(i => i.variantId);
  useEffect(() => {
    if (!make || choosing || asked.current) return;
    asked.current = true;
    start(ids());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !make && !choosing && !open.isPending && !wrong;
  useTryOnNow(v.id, ready);

  const first = v.customer?.firstName;
  const onPhone = new Set(room?.variantIds ?? []);
  const why = new Map((room?.leftOut ?? []).map(x => [x.variantId, WHY[x.why] ?? NOT_NOW]));
  const all = v.items.filter(i => i.picked || onPhone.has(i.variantId));
  const loved = all.filter(i => i.loved);
  const tried = all.some(i => i.triedOn);
  const bring = async (list) => {
    try {
      const same = list.length === picked.length && list.every(i => i.picked);
      const now = same ? v : await setPicks.mutateAsync(list.map(i => i.variantId));
      onBring(now);
    } catch (err) { toast.error(err?.message || 'The picks could not be saved. Try again.'); }
  };
  const every = `Bring ${all.length === 1 ? 'it' : `all ${all.length}`}`;

  return (
    <div className="sv-her sv-room" role="dialog" aria-modal="true" aria-label="Try on" data-testid="sv-room">
      <div className="sv-room-in">
        <header>
          <div className="sv-her-shop"><Store size={14} aria-hidden="true" /> {v.shopName ?? 'Our shop'}</div>
          <h1 data-testid="sv-room-title">{choosing ? `Choose up to ${max} to try on` : tried ? `${first ?? 'They'} ${first ? 'is' : 'are'} trying them on` : first ? `See them on you, ${first}` : 'See them on you'}</h1>
          <p className="crm-muted" role="status">{choosing ? `Try-On shows ${max} pieces at a time. The others can still be brought.`
            : wrong || open.isPending || !room ? ' '
              : room.ended ? 'This link has ended.'
                : tried ? 'What is tried on and loved shows here.'
                  : room.openedAt ? 'It is open on your phone. Take one photo there.'
                    : "Point your phone's camera here. You take the photo on your own phone."}</p>
        </header>

        {!choosing && (
          <div className="sv-qr">
            {open.isPending || (make && !wrong && !room) ? <div className="sv-qr-wait"><Loader2 size={22} className="animate-spin" aria-hidden="true" /> Opening Try-On…</div>
              : wrong ? <div className="sv-qr-wait" role="alert" data-testid="sv-room-wrong"><p>{wrong}</p><button type="button" className="btn-secondary" onClick={() => start(ids())}>Try again</button></div>
                : room.ended ? <div className="sv-qr-wait"><button type="button" className="btn-secondary" onClick={() => start(ids())} data-testid="sv-room-again">Make a new link</button></div>
                  : <div className="sv-qr-card" data-link={room.link} data-testid="sv-qr"><QRCodeSVG value={room.link} size={240} level="M" bgColor="#ffffff" fgColor="#111111" aria-label="QR code that opens these pieces in Try-On on the customer's phone" /></div>}
          </div>
        )}

        <ul className="sv-room-list" data-testid="sv-room-list">
          {(choosing ? could : all).map(i => {
            const on = chosen.includes(i.variantId), full = !on && chosen.length >= max;
            const body = <><span className="sv-mini" style={photoStyle(i.photo)} aria-hidden="true" /><span className="sv-mini-words"><b>{i.title}</b><span>{[i.colour, i.size].filter(Boolean).join(', ')}</span>{!choosing && <TriedTag i={i} />}
              {!choosing && ready && !onPhone.has(i.variantId) && <span className="sv-left-out">{why.get(i.variantId) ?? (i.canTryOn ? `Not on the phone: ${max} at a time` : WHY.NO_PHOTO)}</span>}</span></>;
            return (
              <li key={i.id} data-testid="sv-room-piece">
                {choosing ? (
                  <button type="button" role="checkbox" aria-checked={on} disabled={full} className="sv-room-pick" onClick={() => setChosen(c => (on ? c.filter(x => x !== i.variantId) : [...c, i.variantId]))}>
                    <span className={`sv-box${on ? ' on' : ''}`} aria-hidden="true">{on && <Check size={14} />}</span>{body}</button>
                ) : body}
              </li>
            );
          })}
        </ul>
      </div>

      <footer className="sv-her-foot">
        <button type="button" className="btn-secondary" onClick={onMore} data-testid="sv-more">Choose more</button>
        {choosing ? <button type="button" className="btn-primary sv-main" disabled={!chosen.length} onClick={() => start(chosen)} data-testid="sv-room-start">{`Try on ${chosen.length}`}</button>
          : loved.length > 0 && loved.length < all.length ? <>
            <button type="button" className="btn-secondary" disabled={setPicks.isPending} onClick={() => bring(all)} data-testid="sv-bring-all">{every}</button>
            <button type="button" className="btn-primary sv-main" disabled={setPicks.isPending} onClick={() => bring(loved)} data-testid="sv-bring-loved">{`Bring the ${loved.length} they loved`}</button></>
            : <button type="button" className="btn-primary sv-main" disabled={setPicks.isPending} onClick={() => bring(all)} data-testid="sv-bring-all">{every}</button>}
      </footer>
    </div>
  );
}
