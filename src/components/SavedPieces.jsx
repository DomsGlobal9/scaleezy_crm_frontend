import { Heart, ShoppingBag } from 'lucide-react';
import { useSavedPieces, rupeesFromPaise } from '../hooks/useNext';

/**
 * What a customer saved (approved 15 Dec, mockups/qr-wishlist.html): hearts from a tag scanned in the shop or in the
 * online shop, as Inventory keeps them. Knowledge for staff; nothing is sent by itself (the no-spam rule). A sold-out piece
 * back in stock is marked here and put on To do today for staff to tell them (18 Dec, mockups/back-in-stock.html). Shows
 * nothing until Inventory can say (its route is being built), and nothing when they saved nothing.
 */
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const where = (p) => (p.savedFrom === 'shop' ? 'In the shop' : p.savedFrom === 'online' ? 'Online' : 'Saved');
/** A saved piece back in stock lately (18 Dec): "Back in stock today", "… yesterday", "… 5 days ago". */
const backWords = (iso) => {
  const days = Math.max(0, Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000));
  return `Back in stock ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}`;
};
const extra = (p) => [p.tryOns > 0 ? (p.tryOns === 1 ? 'tried on' : `tried on ${p.tryOns} times`) : null, p.askedToBeTold ? 'asked to be told' : null].filter(Boolean);

function Piece({ p }) {
  return (
    <li className="sp-piece">
      <span className="sp-photo">{p.photoUrl ? <img src={p.photoUrl} alt="" loading="lazy" /> : <ShoppingBag size={18} aria-hidden="true" />}</span>
      <span className="sp-text">
        <b>{[p.name, p.colour].filter(Boolean).join(', ')}</b>
        <small>{[where(p), day(p.savedAt), ...extra(p), p.pricePaise ? rupeesFromPaise(p.pricePaise) : null].filter(Boolean).join(' · ')}</small>
        {/* Inventory sends no photo rather than another colour's (owner's test, 18 Dec): said, so nobody sends the wrong one. */}
        {!p.photoUrl && <small className="sp-nophoto" data-testid="sp-nophoto">No photo{p.colour ? ` for ${p.colour.toLowerCase()}` : ''} yet</small>}
      </span>
      <span className={`sp-stock${p.inStock ? ' in' : ''}${p.backAt ? ' back' : ''}`} data-testid="sp-stock">{p.backAt ? backWords(p.backAt) : p.inStock ? 'In stock' : 'Sold out'}</span>
    </li>
  );
}

/** On the Counter card: what they saved on their last visit to the shop (or lately online), three at most. */
export function SavedOnCard({ customerId }) {
  const s = useSavedPieces(customerId);
  const pieces = s.data?.available ? s.data.pieces : [];
  if (!pieces.length) return null;
  const lastShopDay = pieces.find(p => p.savedFrom === 'shop')?.savedAt?.slice(0, 10);
  const fromVisit = lastShopDay ? pieces.filter(p => p.savedFrom === 'shop' && p.savedAt.slice(0, 10) === lastShopDay) : [];
  const shown = (fromVisit.length ? fromVisit : pieces).slice(0, 3);
  const n = fromVisit.length || pieces.length;
  return (
    <div className="ct-block" data-testid="saved-on-card">
      <div className="ct-block-head"><h3><Heart size={15} aria-hidden="true" /> {fromVisit.length ? `Saved ${n} piece${n === 1 ? '' : 's'} on their last visit` : 'Saved lately'}</h3></div>
      <ul className="sp-list">{shown.map(p => <Piece key={`${p.variantCode ?? p.productCode}-${p.savedAt}`} p={p} />)}</ul>
    </div>
  );
}

/** On the customer page: every piece they saved, newest first. */
export function SavedPiecesCard({ customerId }) {
  const s = useSavedPieces(customerId);
  const pieces = s.data?.available ? s.data.pieces : [];
  if (!pieces.length) return null;
  return (
    <section className="crm-card wk-card nx-card" aria-labelledby="sp-h" data-testid="saved-pieces-card">
      <div className="wk-head"><h2 id="sp-h"><Heart size={15} aria-hidden="true" /> Saved pieces <span className="crm-muted">{pieces.length}</span></h2></div>
      <ul className="sp-list">{pieces.map(p => <Piece key={`${p.variantCode ?? p.productCode}-${p.savedAt}`} p={p} />)}</ul>
      <p className="pe-hint">Saved in the shop from a tag, or online. Nothing is sent by itself: when a sold-out piece is back, it shows on To do today for you to tell them.</p>
    </section>
  );
}
