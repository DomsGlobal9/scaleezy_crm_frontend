import { useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2 } from 'lucide-react';
import { useDuesPreview, useRemindDues } from '../hooks/useNext';
import ConfirmDialog from './common/ConfirmDialog';

/**
 * "Remind", asked first in a pop-up with the very words it sends (21 Dec): on Money owed and on a customer's page. A
 * message to a customer cannot be taken back, so one press never sends it.
 */
export default function RemindOwed({ customerId, name, label = 'Remind', className = 'btn-primary cp-btn', testid = 'dues-remind', onSent }) {
  const [asking, setAsking] = useState(false);
  const preview = useDuesPreview(customerId, asking);
  const remind = useRemindDues(customerId);
  const send = async () => {
    try { const r = await remind.mutateAsync(); toast.success(r?.sent?.links ? 'Reminder sent on WhatsApp, with a link to pay online.' : 'Reminder sent on WhatsApp.'); onSent?.(); }
    catch (e) { toast.error(e?.message || 'It could not be sent.'); }
    setAsking(false);
  };
  const p = preview.data;
  return (
    <>
      <button type="button" className={className} onClick={() => setAsking(true)} data-testid={testid}>{label}</button>
      {asking && (
        <ConfirmDialog title={`Remind ${name || 'them'} on WhatsApp?`} yes="Yes, send it" busy={remind.isPending || preview.isLoading} onYes={send} onClose={() => setAsking(false)} testid="remind-owed">
          {p ? (
            <>
              <p className="mo-words" data-testid="remind-words">{p.text}</p>
              <p>{p.payOnline ? 'A link to pay online is added when your online payments are connected. ' : ''}They can be reminded again after {p.gapDays} days.</p>
            </>
          ) : preview.isError ? <p role="alert">{preview.error?.message || 'The words could not be loaded just now.'}</p>
            : <p className="crm-row"><Loader2 size={14} className="animate-spin" /> Getting the words…</p>}
        </ConfirmDialog>
      )}
    </>
  );
}
