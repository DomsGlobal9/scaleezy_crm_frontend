import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import Price from './Price';
import { photoStyle } from './photo';

/**
 * One piece at a time, big (the owner, 28 Dec: "add scroll or swipe option and choosing"). Right is like, left is no: the
 * card follows the finger, and far enough or fast enough is a choice; anything less springs back. Up and down never choose.
 * The finger moves the card itself, never React, so it stays smooth on a small phone.
 */
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const OUT_MS = 210;
const stamps = (el, dx) => {
  const k = Math.min(1, Math.abs(dx) / 90);
  el.querySelector('.sv-stamp.yes').style.opacity = dx > 0 ? k : 0;
  el.querySelector('.sv-stamp.no').style.opacity = dx < 0 ? k : 0;
};

export default function SwipeDeck({ ref, queue, back, onChoose, hint }) {
  const stage = useRef(null), busy = useRef(false), timer = useRef(null), touched = useRef(false);
  const [leaving, setLeaving] = useState(null);
  const top = () => stage.current?.querySelector('[data-top]');

  const choose = useCallback((yes) => {
    const p = queue[0];
    if (busy.current || !p) return; // a second tap while a card is moving does nothing
    busy.current = true; touched.current = true;
    setLeaving({ id: p.variantId, yes });
    timer.current = setTimeout(() => { busy.current = false; setLeaving(null); onChoose(p, yes); }, calm() ? 110 : OUT_MS);
  }, [queue, onChoose]);
  useImperativeHandle(ref, () => ({ choose, moving: () => busy.current }), [choose]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // The chosen card goes out on its side, from wherever the finger left it.
  useLayoutEffect(() => {
    if (!leaving) return;
    const el = top();
    el.querySelector(leaving.yes ? '.sv-stamp.yes' : '.sv-stamp.no').style.opacity = 1;
    void el.offsetWidth;
    if (calm()) { el.style.opacity = 0; return; }
    el.style.transform = `translateX(${(leaving.yes ? 1 : -1) * (window.innerWidth * 0.75 + 300)}px) rotate(${leaving.yes ? 14 : -14}deg)`;
    el.style.opacity = 0.4;
  }, [leaving]);
  // Undo: the card comes back from above.
  useEffect(() => {
    if (back && !calm()) top()?.animate([{ transform: 'translateY(-24px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
  }, [back]);
  // Once, at the start: the first card leans a little, to show that it moves.
  useEffect(() => {
    if (!hint) return undefined;
    const t = setTimeout(() => {
      if (touched.current || calm()) return;
      top()?.animate([{ transform: 'none' }, { transform: 'translateX(34px) rotate(1.6deg)' }, { transform: 'none' }, { transform: 'translateX(-22px) rotate(-1deg)' }, { transform: 'none' }], { duration: 1100, easing: 'ease-in-out' });
    }, 700);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The next two photos are fetched before they are needed.
  useEffect(() => { for (const p of queue.slice(1, 3)) if (p.photo) new Image().src = p.photo; }, [queue]);

  const drag = useRef(null);
  const down = (e) => {
    if (busy.current || (e.pointerType === 'mouse' && e.button)) return;
    const el = e.currentTarget;
    touched.current = true;
    drag.current = { x: e.clientX, t: e.timeStamp, id: e.pointerId, dx: 0 };
    try { el.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    el.getAnimations().forEach(a => a.cancel());
    el.classList.remove('moving'); el.classList.add('held');
  };
  const move = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dx = e.clientX - d.x;
    e.currentTarget.style.transform = `translateX(${d.dx}px) rotate(${d.dx / 26}deg)`;
    stamps(e.currentTarget, d.dx);
  };
  const up = (e, ok) => {
    const d = drag.current, el = e.currentTarget;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    el.classList.remove('held');
    const speed = Math.abs(d.dx) / Math.max(1, e.timeStamp - d.t);
    if (ok && (Math.abs(d.dx) > Math.min(130, el.offsetWidth * 0.28) || (Math.abs(d.dx) > 40 && speed > 0.45))) { choose(d.dx > 0); return; }
    el.classList.add('moving'); el.style.transform = ''; stamps(el, 0);
  };

  return (
    <section className="sv-stage" ref={stage} aria-label="Pieces, one by one" data-testid="sv-stage">
      {[queue[1], queue[0]].filter(Boolean).map((p) => {
        const isTop = p === queue[0];
        return (
          <article key={p.variantId} className={`sv-card${isTop || leaving ? '' : ' next'}${leaving ? ' moving' : ''}`} data-top={isTop ? '' : undefined} data-testid={isTop ? 'sv-card' : undefined} aria-hidden={isTop ? undefined : true}
            {...(isTop ? { onPointerDown: down, onPointerMove: move, onPointerUp: (e) => up(e, true), onPointerCancel: (e) => up(e, false) } : {})}>
            <div className="sv-card-pic" style={photoStyle(p.photo)}>{!p.photo && 'No photo yet'}</div>
            <div className="sv-card-info">
              {(p.hearted || p.newIn) && <span className="sv-card-tag">{p.hearted ? 'You liked this online' : 'New in'}</span>}
              <b>{p.title}</b><span className="sv-card-price" data-testid="sv-price"><Price p={p} /></span>
              <span className="sv-card-sub">{[p.colour, p.size].filter(Boolean).join(', ')}</span>
              {p.priceToday != null && p.offerName && <span className="sv-card-offer">{p.offerName}</span>}
            </div>
            <span className="sv-stamp yes" aria-hidden="true">Like</span><span className="sv-stamp no" aria-hidden="true">No</span>
          </article>
        );
      })}
    </section>
  );
}
