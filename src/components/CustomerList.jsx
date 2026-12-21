import { Phone, Mail } from 'lucide-react';
import { rowLink } from './common/rowLink';
import { AddNumber } from './EditDetails';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { formatPhone } from '../utils/phone';
import { formatRupees } from '../utils/money';
import { formatDay, since } from '../utils/dates';
import { isRepeat, VisitTrail, visitsNote, awayWord } from './Visits';

/**
 * A list of customers as the Customers screen shows them: a table on a laptop, a card each on a
 * phone (the table needs about 760px for every column). Segments show their people with it too,
 * so a person reads the same wherever they are listed.
 */
const bandWords = (b) => (!b ? null : b.from === b.to ? `About ${formatRupees(b.from)}` : `Usually ${formatRupees(b.from)} to ${formatRupees(b.to)}`);

export default function CustomerList({ rows, onOpen }) {
  const narrow = useMediaQuery('(max-width: 760px)');
  const anyBuys = rows.some(c => c.topKind);
  const open = onOpen;
  return narrow ? (
    <div className="crm-cards" data-testid="customer-cards">
      {rows.map(c => <CustomerCard key={c.id} customer={c} onOpen={() => open(c)} />)}
    </div>
  ) : (
    <div className="crm-card" style={{ padding: 0, overflow: 'hidden' }}>
      <table className="crm-table" data-testid="customer-table">
        <thead>
          <tr>
            <th>Customer</th>
            <th>Phone</th>
            <th>Email</th>
            <th>Groups</th>
            {anyBuys && <th>Buys</th>}
            <th className="num">Total spent</th>
            <th>{rows.some(c => isRepeat(c.visits)) ? 'Visits' : 'Last visit'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(c => (
            <tr key={c.id} data-testid="customer-row" {...rowLink(() => open(c), { label: `Open ${c.name}` })}>
              <td>
                <div className="crm-name">{c.name}</div>
                <div className="crm-sub">{[c.matched, c.code, c.companyName, c.customerType === 'WALK_IN' ? 'Walk-in' : null].filter(Boolean).join(' · ')}</div>
              </td>
              <td style={{ whiteSpace: 'nowrap' }}><PhoneOf c={c} /></td>
              <td style={{ wordBreak: 'break-all' }}>{c.email || <span className="crm-muted">—</span>}</td>
              <td><Tags tags={c.tags} /></td>
              {anyBuys && <td data-testid="customer-buys">{c.topKind ? <><div>{c.topKind}</div>{c.band && <div className="crm-sub">{bandWords(c.band)}</div>}</> : <span className="crm-muted">—</span>}</td>}
              <td className="num">
                <div style={{ fontWeight: 600 }}>{formatRupees(c.totalSpent)}</div>
                {c.orders > 0 && <div className="crm-sub">{c.orders} {c.orders === 1 ? 'bill' : 'bills'}</div>}
              </td>
              <td style={{ whiteSpace: 'nowrap' }} data-testid="customer-visits">
                {isRepeat(c.visits) ? <VisitTrail v={c.visits} /> : c.lastVisit ? <><div>{formatDay(c.lastVisit)}</div><div className="crm-sub">{since(c.lastVisit)}</div></> : c.hasPast ? <><div>Not known</div><div className="crm-sub">past purchases</div></> : <span className="crm-muted">Not yet</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Their number, or the way to add it (21 Dec). One that was typed wrongly long ago is shown as it is, to be corrected.
 * What is pressed inside the pop-up must not open the customer: the pop-up belongs to this row.
 */
function PhoneOf({ c }) {
  if (c.phone?.startsWith('+')) return <span>{formatPhone(c.phone)}</span>;
  if (c.customerType === 'WALK_IN') return <span className="crm-muted">{c.phone || '—'}</span>;
  return (
    <span className="crm-row" style={{ gap: 6 }} role="presentation" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {c.phone && <span className="crm-muted">{c.phone}</span>}
      <AddNumber customer={{ id: c.id, name: c.name }} label={c.phone ? 'Correct it' : 'Add number'} fallback={<span className="crm-muted">—</span>} />
    </span>
  );
}

function Tags({ tags }) {
  if (!tags || tags.length === 0) return <span className="crm-muted">—</span>;
  return (
    <span className="crm-row" style={{ gap: 6, flexWrap: 'wrap' }}>
      {tags.map(t => <span key={t} className="crm-tag">{t}</span>)}
    </span>
  );
}

function CustomerCard({ customer: c, onOpen }) {
  return (
    <article data-testid="customer-row" {...rowLink(onOpen, { label: `Open ${c.name}` })} className="crm-card crm-cust row-link">
      <div className="crm-cust-top">
        <div style={{ minWidth: 0 }}>
          <div className="crm-name" style={{ fontSize: 16 }}>{c.name}</div>
          <div className="crm-sub">{[c.matched, c.code, c.companyName, c.customerType === 'WALK_IN' ? 'Walk-in' : null].filter(Boolean).join(' · ')}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="crm-cust-spent">{formatRupees(c.totalSpent)}</div>
          <div className="crm-sub">{c.orders > 0 ? `${c.orders} ${c.orders === 1 ? 'bill' : 'bills'}` : c.hasPast ? 'past purchases' : 'no bills yet'}</div>
        </div>
      </div>
      {(c.phone || c.email || c.customerType !== 'WALK_IN') && (
        <div style={{ display: 'grid', gap: 4 }}>
          {(c.phone || c.customerType !== 'WALK_IN') && <div className="crm-cust-line"><Phone size={14} /> <PhoneOf c={c} /></div>}
          {c.email && <div className="crm-cust-line"><Mail size={14} /> <span>{c.email}</span></div>}
        </div>
      )}
      <div className="crm-cust-foot">
        <Tags tags={c.tags} />
        <span className="crm-muted" data-testid="customer-visits">{isRepeat(c.visits)
          ? <>{c.visits.total} visits{c.visits.lastDay ? ` · last ${formatDay(`${c.visits.lastDay}T12:00:00`)}` : ''}{visitsNote(c.visits) && !c.visits.notBack ? ` · ${visitsNote(c.visits).replace(/ · last .*$/, '')}` : ''}{c.visits.notBack && <span className="vt-away"> · not back in {awayWord(c.visits.daysSince)}</span>}</>
          : c.lastVisit ? `Last visit ${formatDay(c.lastVisit)} · ${since(c.lastVisit)}` : c.hasPast ? 'Last visit not known' : 'No visit yet'}</span>
      </div>
    </article>
  );
}
