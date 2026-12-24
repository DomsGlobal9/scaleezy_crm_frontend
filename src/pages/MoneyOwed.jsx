import { Link } from 'react-router-dom';
import { Loader2, ShieldOff, Wallet } from 'lucide-react';
import { usePermission } from '../hooks/usePermission';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useEveryoneOwes, rupeesFromPaise } from '../hooks/useNext';
import { formatPhone } from '../utils/phone';
import { formatDay } from '../utils/dates';
import LoadFailed from '../components/LoadFailed';
import RemindOwed from '../components/RemindOwed';
import { AddNumber } from '../components/EditDetails';
import { TitleWithHelp } from '../components/common/PageHelp';

/**
 * Money owed (the owner's choice in mockups/owner-test-gaps.html, 21 Dec): everyone who owes the shop in one place,
 * oldest first, by the bill number they hold. Before, it showed only on each customer's own page. Inventory says who
 * and how much; a reminder is asked in a pop-up first.
 */
const days = (n) => (n === 0 ? 'Today' : `${n} ${n === 1 ? 'day' : 'days'}`);
const plural = (n, one, many) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
const CANNOT = { no_phone: 'No phone number', just_reminded: 'Reminded in the last 3 days', not_set_up: 'WhatsApp is not set up yet' };
const SHOWN = 2;

function Bills({ items }) {
  const rest = items.length - SHOWN;
  return (
    <>
      {items.slice(0, SHOWN).map(i => <span key={i.orderId} className="mo-bill">{i.orderNumber ?? 'Bill'} · {i.kind === 'kept' ? 'kept order' : 'pay later'}{i.payAt === 'till' ? ' · at the counter' : ''}</span>)}
      {rest > 0 && <span className="mo-bill crm-muted">and {plural(rest, 'more bill', 'more bills')}</span>}
    </>
  );
}

/** A phone's one line: how many, of what kind, and the numbers they hold. A mixed list says the kind beside each. */
function billsLine(items) {
  const kind = (i) => `${i.kind === 'kept' ? 'kept order' : 'pay later'}${i.payAt === 'till' ? ', at the counter' : ''}`;
  const same = items.every(i => kind(i) === kind(items[0]));
  const named = items.slice(0, SHOWN).map(i => `${i.orderNumber ?? 'Bill'}${same ? '' : ` (${kind(i)})`}`);
  const rest = items.length - named.length;
  const list = rest > 0 ? `${named.join(', ')} and ${rest.toLocaleString('en-IN')} more` : named.join(' and ');
  return `${plural(items.length, 'bill', 'bills')}${same ? `, ${kind(items[0])}` : ''}: ${list}`;
}

const reminded = (p) => `${p.remindedAt ? formatDay(p.remindedAt) : 'Not yet'}${p.stopped ? ' · by-itself reminders stopped' : ''}`;
function Acts({ p, mayRemind }) {
  return (
    <div className="mo-acts">
      {mayRemind && (p.cannotRemind === 'no_phone' ? <AddNumber customer={{ id: p.customerId, name: p.name }} className="btn-secondary cp-btn" /> : p.cannotRemind ? <span className="crm-muted mo-cannot">{CANNOT[p.cannotRemind]}</span> : <RemindOwed customerId={p.customerId} name={p.name} />)}
      <Link className="btn-secondary cp-btn" to={`/customers/${p.customerId}`} aria-label={`Open ${p.name}`}>Open</Link>
    </div>
  );
}

export default function MoneyOwed() {
  const { can } = usePermission();
  const sees = can('crm:customer:view');
  const mayRemind = can('crm:customer:update');
  const owes = useEveryoneOwes(sees);
  const narrow = useMediaQuery('(max-width: 860px)');
  const d = owes.data;

  if (!sees) {
    return (
      <div className="crm-notice"><div className="crm-card">
        <ShieldOff size={28} style={{ color: 'var(--accent-warning)' }} />
        <h2>You cannot see customers</h2>
        <p>Your role does not include seeing customers. Ask whoever manages your team if you need this.</p>
      </div></div>
    );
  }

  const total = d?.available ? d.people.length + d.notInCrm.people : 0;
  return (
    <main className="crm-page mo-page">
      <div className="crm-head">
        <div style={{ minWidth: 0 }}>
          <TitleWithHelp id="owed"><h1><Wallet size={24} aria-hidden="true" /> Money owed</h1></TitleWithHelp>
          <p data-testid="owed-line">{total > 0 ? <><strong>{rupeesFromPaise(d.totalPaise)}</strong> owed by {plural(total, 'customer', 'customers')}. The oldest is first.</> : 'Everyone who still has to pay for a bill.'}</p>
        </div>
      </div>

      {owes.isLoading ? (
        <div className="crm-card crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Asking who owes the shop…</div>
      ) : owes.isError ? (
        <div className="crm-card"><LoadFailed what="who owes the shop" error={owes.error} onRetry={() => owes.refetch()} /></div>
      ) : total === 0 ? (
        <div className="crm-card crm-empty" data-testid="owed-none"><Wallet size={22} aria-hidden="true" />
          <h3>Nobody owes the shop</h3>
          <p>A bill marked "pay later", or an order kept with money left to pay, shows here until it is paid.</p>
        </div>
      ) : (
        <>
          {d.people.length > 0 && (narrow ? (
            <ul className="mo-cards" data-testid="owed-list">
              {d.people.map(p => (
                <li key={p.customerId} className="crm-card mo-card" data-testid="owed-row">
                  <div className="mo-top"><b>{p.name}</b><b>{rupeesFromPaise(p.totalPaise)}</b></div>
                  <div className="mo-top crm-sub"><span>{p.phone ? formatPhone(p.phone) : 'No phone number'}</span><span>oldest {days(p.oldestDays).toLowerCase()}</span></div>
                  {p.items.length > 0 && <div className="crm-sub">{billsLine(p.items)}</div>}
                  <div className="crm-sub">Reminded: {reminded(p)}</div>
                  <Acts p={p} mayRemind={mayRemind} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="crm-card mo-table">
              <table className="crm-table" data-testid="owed-list">
                <thead><tr><th>Customer</th><th>Bills</th><th className="num">Owed</th><th>Oldest</th><th>Reminded</th><th><span className="sr-only">What you can do</span></th></tr></thead>
                <tbody>
                  {d.people.map(p => (
                    <tr key={p.customerId} data-testid="owed-row">
                      <td><div className="crm-name">{p.name}</div><div className="crm-sub">{p.phone ? formatPhone(p.phone) : 'No phone number'}</div></td>
                      <td><div className="mo-bills"><Bills items={p.items} /></div></td>
                      <td className="num"><b>{rupeesFromPaise(p.totalPaise)}</b></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{days(p.oldestDays)}</td>
                      <td>{reminded(p)}</td>
                      <td><Acts p={p} mayRemind={mayRemind} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {d.notInCrm.people > 0 && <p className="crm-muted" data-testid="owed-elsewhere">{rupeesFromPaise(d.notInCrm.totalPaise)} more is owed by {plural(d.notInCrm.people, 'customer', 'customers')} CRM does not have. See them in Inventory.</p>}
        </>
      )}
    </main>
  );
}
