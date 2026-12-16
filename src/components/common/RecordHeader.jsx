import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

import PageHelp from './PageHelp';
/**
 * The top of a page that shows one thing (a customer, a group, a saved list, a message) or a page reached from
 * another (the owner's rule 10, 9 Dec; the same layout as Inventory's product page):
 *   [←] Title                                   [main action] [More]
 *       ● Status · code · kind · [amber warning · Action] · [How it works]
 *       The page's one sentence, if it has one.
 * The back button sits beside the title; where it goes is its spoken name and tooltip ("Back to Shop floor").
 * On a phone the actions go under the title, and "How it works" is just its "?" (styles/record-header.css).
 *
 *   back:     { to | onClick, label, testid }        where it goes back to, in words ("All customers")
 *   lead:     something before the title, such as the customer's initials
 *   status:   a status pill, already drawn (it has its dot)
 *   meta:     quiet words after the status (falsy ones are left out)
 *   badges:   anything else on that line: warning pills, the consent pill, "How it works" (keep that last)
 *   help:     the page's id in help/pages: its "How it works" goes last on the line
 *   sub:      the page's sentence under the line
 *   actions:  the buttons (one main one; the rest through MoreActions)
 */
export default function RecordHeader({ back, lead, title, titleTestid, status, meta = [], badges, help, sub, actions, className = '', testid }) {
  const words = meta.filter(Boolean);
  const line = status || words.length > 0 || badges || help;
  return (
    <header className={`rh ${className}`.trim()} data-testid={testid}>
      <div className="rh-main">
        <div className="rh-top">
          {back && <Back {...back} />}
          {lead}
          <h1 className="rh-title" data-testid={titleTestid}>{title}</h1>
        </div>
        {line && (
          <div className="rh-line">
            {status}
            {words.map((w, i) => <span key={i} className="rh-meta">{w}</span>)}
            {badges}
            {help && <PageHelp id={help} />}
          </div>
        )}
        {sub && <div className="rh-sub">{sub}</div>}
      </div>
      {actions && <div className="rh-actions">{actions}</div>}
    </header>
  );
}

function Back({ to, onClick, label, testid }) {
  const name = `Back to ${label}`;
  const arrow = <ArrowLeft size={18} aria-hidden="true" />;
  return to
    ? <Link to={to} className="rh-back" aria-label={name} title={name} data-testid={testid}>{arrow}</Link>
    : <button type="button" className="rh-back" onClick={onClick} aria-label={name} title={name} data-testid={testid}>{arrow}</button>;
}

/** An amber pill on the header's line: what needs doing, and the word that does it ("1 without a phone · Add"). */
export function WarnPill({ children, action, onClick, to, testid }) {
  const body = <><span>{children}</span>{action && <b>{action}</b>}</>;
  if (to) return <Link to={to} className="rh-warn" data-testid={testid}>{body}</Link>;
  if (onClick) return <button type="button" className="rh-warn" onClick={onClick} data-testid={testid}>{body}</button>;
  return <span className="rh-warn" data-testid={testid}>{body}</span>;
}
