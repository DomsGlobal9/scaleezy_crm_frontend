import { useSearchParams } from 'react-router-dom';
import { ListFilter, ShieldOff } from 'lucide-react';
import { usePermission } from '../hooks/usePermission';
import { TitleWithHelp } from '../components/common/PageHelp';
import Groups from './Groups';
import Segments from './Segments';

/**
 * Lists (the owner's F3, 18 Dec; mockups/clearer-flows.html): Customer groups and Saved lists on one page, as two
 * kinds of list. Picked by hand: groups the shop fills itself (VIP, Wholesale; offers and the till use them). Fill
 * themselves: saved lists that update from what people do. Every list can be messaged from here.
 * /groups and /segments open this page on their kind; a group or a list still has its own page.
 */
const KINDS = [['all', 'All'], ['hand', 'Picked by hand'], ['auto', 'Fill themselves']];

export default function Lists() {
  const { can } = usePermission();
  const [params, setParams] = useSearchParams();
  const kind = KINDS.some(([k]) => k === params.get('kind')) ? params.get('kind') : 'all';
  if (!can('crm:customer:view')) {
    return (
      <div className="crm-notice"><div className="crm-card">
        <ShieldOff size={28} style={{ color: 'var(--accent-warning)' }} />
        <h2>You cannot see customers</h2>
        <p>Your role does not include seeing customers. Ask whoever manages your team if you need this.</p>
      </div></div>
    );
  }
  return (
    <main className="crm-page ls-page">
      <div className="crm-head">
        <div style={{ minWidth: 0 }}>
          <TitleWithHelp id="lists"><h1><ListFilter size={24} aria-hidden="true" /> Lists</h1></TitleWithHelp>
          <p>People you group by hand, and lists that fill themselves from what they do.</p>
        </div>
      </div>
      <div className="ls-kinds" role="tablist" aria-label="Which lists">
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} className={`ls-kind${kind === k ? ' on' : ''}`}
            onClick={() => setParams(k === 'all' ? {} : { kind: k }, { replace: true })} data-testid={`lists-${k}`}>{label}</button>
        ))}
      </div>
      {kind !== 'auto' && <Groups embedded />}
      {kind !== 'hand' && <Segments embedded />}
    </main>
  );
}
