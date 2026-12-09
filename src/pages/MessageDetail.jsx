import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Loader2, Copy, Pencil, Send, Trash2 } from 'lucide-react';
import { usePermission } from '../hooks/usePermission';
import { useCopyMessage, useDeleteDraft, useMessage, useMessageAction, useMessagesOverview } from '../hooks/useMessages';
import { formatRupees } from '../utils/money';
import { formatDay } from '../utils/dates';
import MessageBubble from '../components/MessageBubble';
import LoadFailed from '../components/LoadFailed';
import MoreActions from '../components/common/MoreActions';
import { StatusPill } from './Messages';

/**
 * One message (Phase 3): as Inventory's campaign page -- who gets it, how it is going, why some were
 * not sent -- plus what CRM can add: who came in and bought afterwards. A draft is tested and started
 * here; one going out can be paused or stopped.
 */
const n = (x) => (x ?? 0).toLocaleString('en-IN');
const DONE_WORDS = { start: 'Started. It goes out slowly, from 10 am to 8 pm.', pause: 'Paused. Nobody else gets it until you carry on.', resume: 'Carrying on.', stop: 'Stopped. Nobody else gets it.' };

export default function MessageDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();
  const m = useMessage(id);
  const overview = useMessagesOverview();
  const act = useMessageAction(id);
  const del = useDeleteDraft(id);
  const copy = useCopyMessage();
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState(null);
  const mayAct = can('crm:messages:send');

  if (m.isLoading) return <main className="crm-page"><div className="crm-card crm-row crm-muted" aria-busy="true"><Loader2 size={16} className="animate-spin" /> Loading the message…</div></main>;
  if (m.isError) return <main className="crm-page"><Link to="/campaigns" className="cp-back"><ArrowLeft size={14} /> All campaigns</Link><div className="crm-card"><LoadFailed what="the message" error={m.error} onRetry={() => m.refetch()} /></div></main>;
  const d = m.data;
  const num = d.numbers ?? { total: 0, handed: 0, read: 0, tapped: 0, cameIn: 0, cameInAmount: 0 };

  const run = async (action) => {
    setError(null); setConfirm(null);
    try {
      if (action === 'test') {
        const r = await act.mutateAsync('test');
        toast.success(`Test sent to ${r.sentTo}.`);
      } else {
        await act.mutateAsync(action);
        toast.success(DONE_WORDS[action]);
      }
    } catch (err) { setError(err?.message || 'That did not work. Try again.'); }
  };
  const remove = async () => {
    try { await del.mutateAsync(); toast.success('Draft deleted.'); navigate('/campaigns', { replace: true }); }
    catch (err) { setError(err?.message || 'The draft could not be deleted. Try again.'); }
  };
  const busy = act.isPending || del.isPending;
  const kind = { manual: null, birthday: 'Automatic birthday wishes', anniversary: 'Automatic anniversary wishes', feedback: 'Automatic: how was the visit?', arrival: 'Automatic: new in their size and colour', winback: 'Automatic: win back a regular', bag: 'Automatic: a reminder about their bag', one: 'A note to one customer' }[d.kind] ?? null;

  return (
    <main className="crm-page ms-page">
      <Link to={d.kind === 'manual' ? '/campaigns' : '/campaigns?tab=automatic'} className="cp-back"><ArrowLeft size={14} /> All campaigns</Link>
      <section className="crm-card ms-detail" data-testid="message-detail">
        <div className="ms-detail-head">
          <div style={{ minWidth: 0 }}>
            <h1>{d.name}</h1>
            <p>{[kind, d.startedAt ? `Started ${formatDay(d.startedAt)}${d.createdBy ? ` by ${d.createdBy}` : ''}` : `Draft${d.createdBy ? ` by ${d.createdBy}` : ''}`, d.audienceText].filter(Boolean).join(' · ')}</p>
          </div>
          <StatusPill status={d.status} />
        </div>

        {mayAct && d.kind === 'manual' && (
          <div className="pe-btns" data-testid="actions">
            {d.status === 'draft' && !confirm && (
              <>
                <button type="button" className="btn-primary" disabled={busy} onClick={() => setConfirm('start')}>Start</button>
                {/* Start is the one main action; the rest sit in the row on a computer, behind "More · 3" on a phone. */}
                <MoreActions title="This draft" items={[
                  { key: 'change', label: 'Change', icon: Pencil, to: `/campaigns/${id}/edit` },
                  { key: 'test', label: act.isPending && act.variables === 'test' ? 'Sending a test…' : 'Send me a test', icon: Send, disabled: busy || !overview.data?.sendingSetUp, hint: overview.data?.sendingSetUp ? 'To your own WhatsApp' : 'WhatsApp is not set up yet', onClick: () => run('test') },
                  { key: 'delete', label: 'Delete draft', icon: Trash2, danger: true, disabled: busy, onClick: () => setConfirm('delete') }
                ]} />
              </>
            )}
            {confirm === 'delete' && (
              <div className="ms-confirm" role="group" aria-label="Delete this draft">
                <p>Delete this draft? Its words and who it was for go, and it cannot be brought back.</p>
                <div className="pe-btns">
                  <button type="button" className="pe-danger" disabled={busy} onClick={remove} data-testid="draft-delete-yes">{del.isPending && <Loader2 size={14} className="animate-spin" />} Yes, delete it</button>
                  <button type="button" className="btn-secondary" onClick={() => setConfirm(null)}>Keep it</button>
                </div>
              </div>
            )}
            {confirm === 'start' && (
              <div className="ms-confirm" role="group" aria-label="Start sending">
                <p>Send it to everyone who may get it now? It goes out slowly, up to {overview.data?.perDay ?? 20} a day, and cannot be changed once started.</p>
                <div className="pe-btns">
                  <button type="button" className="btn-primary" disabled={busy} onClick={() => run('start')}>{act.isPending && <Loader2 size={14} className="animate-spin" />} Yes, start sending</button>
                  <button type="button" className="btn-secondary" onClick={() => setConfirm(null)}>Not yet</button>
                </div>
              </div>
            )}
            {d.status === 'sending' && confirm !== 'stop' && <button type="button" className="btn-secondary" disabled={busy} onClick={() => run('pause')}>Pause</button>}
            {d.status === 'paused' && confirm !== 'stop' && <button type="button" className="btn-primary" disabled={busy} onClick={() => run('resume')}>Carry on</button>}
            {['sending', 'paused'].includes(d.status) && confirm !== 'stop' && <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirm('stop')}>Stop</button>}
            {confirm === 'stop' && (
              <div className="ms-confirm" role="group" aria-label="Stop for good">
                <p>Stop for good? Those still waiting do not get it, and it cannot be started again.</p>
                <div className="pe-btns">
                  <button type="button" className="pe-danger" disabled={busy} onClick={() => run('stop')}>Yes, stop it</button>
                  <button type="button" className="btn-secondary" onClick={() => setConfirm(null)}>Keep sending</button>
                </div>
              </div>
            )}
          </div>
        )}
        {mayAct && d.kind === 'manual' && !confirm && (
          <div className="ms-row-end"><button type="button" className="btn-secondary ms-small" disabled={copy.isPending} data-testid="detail-copy"
            onClick={async () => { try { const c = await copy.mutateAsync(id); toast.success(`Copied as a new draft: "${c.name}"`); navigate(`/campaigns/${c.id}`); } catch (err) { setError(err?.message || 'The message could not be copied.'); } }}>
            {copy.isPending ? <Loader2 size={14} className="animate-spin" /> : <Copy size={14} />} Copy as a new draft</button></div>
        )}
        {error && <p className="pe-err" role="alert">{error}</p>}

        {d.status !== 'draft' && (
          <>
            <div className="ms-stats" data-testid="stats">
              <div className="ms-stat"><b>{n(num.handed)}</b><span>sent of {n(num.total)}</span></div>
              <div className="ms-stat"><b>{n(num.read)}</b><span>read</span></div>
              {d.link && <div className="ms-stat"><b>{n(num.tapped)}</b><span>tapped the link</span></div>}
              <div className="ms-stat"><b>{n(num.cameIn)}</b><span>came in and bought</span></div>
              <div className="ms-stat"><b>{formatRupees(num.cameInAmount)}</b><span>those bills</span></div>
            </div>
            {d.waitingTurn > 0 && <p className="pe-hint">{n(d.waitingTurn)} {d.waitingTurn === 1 ? 'is' : 'are'} waiting out the 3 days since their last offer, and get it after.</p>}
            {d.notSent.length > 0 && (
              <div>
                <div className="ms-sub">Why some were not sent</div>
                <ul className="ms-skips">{d.notSent.map(r => <li key={r.reason}>{n(r.count)}: {r.reason}</li>)}</ul>
              </div>
            )}
            <p className="pe-hint">"Came in and bought": a bill within 14 days of their message, from Inventory or the till. Each is on that customer's timeline.</p>
          </>
        )}
      </section>
      <section className="ms-side">
        <MessageBubble text={d.text} media={d.media} link={!!d.link} shop={overview.data?.shopName} />
      </section>
    </main>
  );
}
