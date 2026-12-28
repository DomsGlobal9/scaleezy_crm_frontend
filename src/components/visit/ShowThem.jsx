import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Heart, Loader2, Store, Undo2, X } from 'lucide-react';
import { useSetPicks } from '../../hooks/useSales';
import Price from './Price';
import SwipeDeck from './SwipeDeck';
import { photoStyle } from './photo';
import { useCustomerScreen } from './useCustomerScreen';

/**
 * The phone turned to the customer: the shop's name, the pieces and their prices, nothing else (no menu, no stock counts,
 * nothing about them). One by one with a swipe, or all together; the same picks in both. What they like stays on this
 * device until it is saved, so a reload or Back loses nothing.
 */
export default function ShowThem({ v, pieces, kept, tryOn, onBack, onBring, onTry }) {
  const { picks, like, pass, put, lookAgain, saved } = kept;
  const setPicks = useSetPicks(v.id);
  const [view, setView] = useState('one');
  const [deck, setDeck] = useState(null);
  const [queue, setQueue] = useState([]);   // still to see, one by one
  const [past, setPast] = useState([]);     // for Undo: the queue and picks before each choice
  const [back, setBack] = useState(0);
  const [say, setSay] = useState('');
  const [going, setGoing] = useState(null);
  const swipe = useRef(null);
  const [hint, setHint] = useState(false);
  useCustomerScreen(onBack);

  const likedIds = new Set(picks.liked.map(p => p.variantId));
  // The pieces are fixed when this screen opens (photos first): a price or stock change elsewhere never swaps the one under a finger.
  useEffect(() => {
    if (deck || !pieces.data || pieces.isPlaceholderData) return;
    const all = pieces.data.pieces, d = [...all.filter(p => p.photo), ...all.filter(p => !p.photo)];
    setHint(!picks.liked.length && !picks.passed.length);
    setDeck(d);
    setQueue(d.filter(p => !likedIds.has(p.variantId) && !picks.passed.includes(p.variantId)));
  }, [deck, pieces.data, pieces.isPlaceholderData]); // eslint-disable-line react-hooks/exhaustive-deps

  const onChoose = useCallback((p, yes) => {
    setPast(x => [...x, { queue, picks }]);
    setQueue(queue.slice(1));
    if (yes) like(p, true); else pass(p.variantId);
    setSay(`${p.title}: ${yes ? 'liked' : 'no'}.`);
  }, [queue, picks, like, pass]);
  const undo = useCallback(() => {
    const was = past.at(-1);
    if (!was || swipe.current?.moving()) return;
    setPast(past.slice(0, -1)); setQueue(was.queue); put(was.picks); setBack(n => n + 1);
    setSay(`${was.queue[0].title} is back.`);
  }, [past, put]);
  const look = (to) => {
    if (swipe.current?.moving()) return;
    if (to === 'one' && view !== 'one') { setQueue(q => q.filter(p => !likedIds.has(p.variantId))); setPast([]); }
    setView(to);
  };
  useEffect(() => {
    const onKey = (e) => {
      if (view !== 'one' || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight') swipe.current?.choose(true);
      else if (e.key === 'ArrowLeft') swipe.current?.choose(false);
      else if (e.key === 'Backspace') { e.preventDefault(); undo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, undo]);
  // The newest one they liked is always in sight.
  const strip = useRef(null);
  useEffect(() => { const s = strip.current; if (s) { s.scrollLeft = s.scrollWidth; s.scrollTop = s.scrollHeight; } }, [picks.liked.length]);

  const save = async (then, name) => {
    setGoing(name);
    try { const now = await setPicks.mutateAsync(picks.liked.map(p => p.variantId)); saved(now.items); then(); }
    catch (err) { toast.error(err?.message || 'The picks could not be saved. Try again.'); setGoing(null); }
  };
  const n = picks.liked.length;
  const canTry = tryOn?.available ? picks.liked.filter(p => p.canTryOn).length : 0;
  const passed = (deck ?? []).filter(p => !likedIds.has(p.variantId));
  const more = !!deck && pieces.data?.count > deck.length;

  return (
    <div className={`sv-her sv-show${view === 'all' ? ' all' : ''}`} role="dialog" aria-modal="true" aria-label="Pieces for the customer" data-testid="sv-her">
      <header className="sv-her-head">
        <div className="sv-her-who"><div className="sv-her-shop"><Store size={14} aria-hidden="true" /> {v.shopName ?? 'Our shop'}</div><h1 className="sv-her-title">{v.customer ? `Picked for you, ${v.customer.firstName}` : 'Picked for you'}</h1></div>
        {deck?.length > 1 && (
          <div className="sv-view" role="group" aria-label="How to look">
            <button type="button" aria-pressed={view === 'one'} onClick={() => look('one')} data-testid="sv-view-one">One by one</button>
            <button type="button" aria-pressed={view === 'all'} onClick={() => look('all')} data-testid="sv-view-all">See all</button>
          </div>
        )}
      </header>

      {!deck?.length ? (
        <div className="sv-stage"><div className="sv-end" data-testid="sv-her-empty">
          {!deck && !pieces.isError ? <p><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Finding the pieces…</p>
            : <p>{pieces.isError ? 'The pieces could not be loaded. Go back and try again.' : 'Nothing in this store fits just now. Go back and take something off.'}</p>}
        </div></div>
      ) : view === 'all' ? (
        <ul className="sv-grid">
          {deck.map(p => {
            const on = likedIds.has(p.variantId);
            return (
              <li key={p.variantId} className={`sv-piece${on ? ' on' : ''}`}>
                <button type="button" className="sv-piece-btn" aria-pressed={on} onClick={() => like(p, !on)} data-testid="sv-piece">
                  <div className="sv-photo" style={photoStyle(p.photo)}>{!p.photo && <span className="sv-nophoto">No photo yet</span>}
                    <span className={`sv-heart${on ? ' on' : ''}`}><Heart size={19} aria-hidden="true" fill={on ? 'currentColor' : 'none'} /></span></div>
                  <div className="sv-piece-name">{p.title}</div>
                  <div className="sv-piece-sub">{[p.colour, p.size].filter(Boolean).join(', ')}</div>
                  <div className="sv-piece-price" data-testid="sv-price"><Price p={p} /></div>
                  {p.priceToday != null && p.offerName && <div className="sv-piece-offer" data-testid="sv-offer">{p.offerName}</div>}
                  {(p.hearted || p.newIn) && <div className="sv-piece-tags">{p.hearted && <span>You liked this online</span>}{p.newIn && <span>New in</span>}</div>}
                </button>
              </li>
            );
          })}
        </ul>
      ) : queue.length > 0 ? (
        <SwipeDeck ref={swipe} queue={queue} back={back} onChoose={onChoose} hint={hint} />
      ) : (
        <div className="sv-stage"><div className="sv-end" data-testid="sv-end">
          <h2>{more ? `Those are the first ${deck.length}` : deck.length === 1 ? 'That is the only one' : `That is all ${deck.length}`}</h2>
          <p>{n ? `You liked ${n}. ${canTry ? `Try ${n === 1 ? 'it' : 'them'} on with your own photo, or we bring ${n === 1 ? 'it' : 'them'} to you.` : `We bring ${n === 1 ? 'it' : 'them'} to you.`}`
            : 'Nothing you liked? Look again, or tell us what to change.'}</p>
          {passed.length > 0 && <button type="button" className="btn-secondary" onClick={() => { lookAgain(passed.map(p => p.variantId)); setQueue(passed); setPast([]); }} data-testid="sv-again">{passed.length === 1 ? 'See the other one again' : passed.length === deck.length ? 'See them again' : `See the other ${passed.length} again`}</button>}
        </div></div>
      )}

      {view === 'one' && deck?.length > 0 && (
        <div className="sv-acts">
          <button type="button" disabled={!queue.length} onClick={() => swipe.current?.choose(false)} data-testid="sv-no"><i><X size={26} aria-hidden="true" /></i>No</button>
          <button type="button" className="undo" disabled={!past.length} onClick={undo} data-testid="sv-undo"><i><Undo2 size={21} aria-hidden="true" /></i>Undo</button>
          <button type="button" className="like" disabled={!queue.length} onClick={() => swipe.current?.choose(true)} data-testid="sv-like"><i><Heart size={27} fill="currentColor" aria-hidden="true" /></i>Like</button>
        </div>
      )}

      <section className="sv-liked" aria-label="What you liked" ref={strip} data-testid="sv-liked">
        <h2>You liked</h2>
        {n ? <ul>{picks.liked.map(p => (
          <li key={p.variantId}><span className="sv-mini" role="img" aria-label={p.title} style={photoStyle(p.photo)} /><span className="sv-mini-words"><b>{p.title}</b><span><Price p={p} /></span></span></li>
        ))}</ul> : <p>What you like stays here.</p>}
      </section>

      <footer className="sv-her-foot">
        <button type="button" className="btn-secondary" onClick={onBack}>Back</button>
        <button type="button" className={canTry ? 'btn-secondary' : 'btn-primary sv-main'} disabled={setPicks.isPending || !n} onClick={() => save(onBring, 'bring')} data-testid="sv-picked">
          {going === 'bring' ? <Loader2 size={16} className="animate-spin" aria-label="Saving" /> : canTry ? `Bring ${n}` : `Done, bring ${n}`}</button>
        {canTry > 0 && <button type="button" className="btn-primary sv-main" disabled={setPicks.isPending} onClick={() => save(onTry, 'try')} data-testid="sv-try">
          {going === 'try' ? <Loader2 size={16} className="animate-spin" aria-label="Saving" /> : `Try on ${canTry}`}</button>}
      </footer>
      <div className="sv-sr" aria-live="polite">{say}</div>
    </div>
  );
}
