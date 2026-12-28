import { useCallback, useEffect, useState } from 'react';

/**
 * What a customer liked and passed on their screen, kept on this device until it is saved on the visit: a reload, or Back,
 * loses nothing (the owner, 28 Dec). Pieces only (photo, name, price), nothing about the customer. Forgotten when the visit
 * is finished, or after a day.
 */
const PREFIX = 'crm_visit_picks:';
const DAY = 86_400_000;
const slim = (p) => ({ variantId: p.variantId, title: p.title, colour: p.colour, size: p.size, photo: p.photo, price: p.price, priceToday: p.priceToday, per: p.per, canTryOn: !!p.canTryOn });
const read = (id) => { try { const x = JSON.parse(localStorage.getItem(PREFIX + id)); return x && Array.isArray(x.liked) && Array.isArray(x.passed) ? x : null; } catch { return null; } };
const write = (id, x) => { try { localStorage.setItem(PREFIX + id, JSON.stringify({ ...x, at: Date.now() })); } catch { /* private window or full: this visit only */ } };
export const forgetPicks = (id) => { try { localStorage.removeItem(PREFIX + id); } catch { /* fine */ } };
function forgetOld() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && !(Date.now() - (read(k.slice(PREFIX.length))?.at ?? 0) < DAY)) localStorage.removeItem(k);
  } catch { /* fine */ }
}
const picked = (items) => items.filter(i => i.picked).map(slim);

/** { liked: pieces in the order they liked them, passed: ids, unsaved } and how to change them; null until the visit is here. */
export function useVisitPicks(id, items) {
  const [picks, setPicks] = useState(null);
  useEffect(() => { forgetOld(); }, []);
  useEffect(() => {
    if (picks || !items) return;
    const kept = read(id);
    setPicks({ liked: kept?.unsaved ? kept.liked : picked(items), passed: kept?.passed ?? [], unsaved: !!kept?.unsaved });
  }, [id, items, picks]);
  const change = useCallback((fn) => setPicks(p => { const next = { ...fn(p), unsaved: true }; write(id, next); return next; }), [id]);
  const like = useCallback((p, on) => change(s => ({
    liked: on ? [...s.liked.filter(x => x.variantId !== p.variantId), slim(p)] : s.liked.filter(x => x.variantId !== p.variantId),
    passed: s.passed.filter(x => x !== p.variantId)
  })), [change]);
  const pass = useCallback((vid) => change(s => ({ liked: s.liked.filter(x => x.variantId !== vid), passed: [...s.passed.filter(x => x !== vid), vid] })), [change]);
  const put = useCallback((s) => change(() => s), [change]);
  const lookAgain = useCallback((ids) => change(s => ({ ...s, passed: s.passed.filter(x => !ids.includes(x)) })), [change]);
  /** Saved on the visit: the visit's own pieces are what counts from here. */
  const saved = useCallback((now) => setPicks(s => { const next = { liked: picked(now), passed: s?.passed ?? [], unsaved: false }; write(id, next); return next; }), [id]);
  return { picks, like, pass, put, lookAgain, saved };
}
