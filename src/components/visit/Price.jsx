import { formatRupees } from '../../utils/money';

/** A price: today's after its running offer with the full one crossed out, the same on every step of a visit. */
export default function Price({ p }) {
  if (p.price == null) return null;
  const per = p.per ? ` / ${p.per}` : '';
  if (p.priceToday == null) return <>{formatRupees(p.price)}{per}</>;
  return <><span className="sv-now">{formatRupees(p.priceToday)}{per}</span> <s className="sv-was" aria-label={`was ${formatRupees(p.price)}`}>{formatRupees(p.price)}</s></>;
}
