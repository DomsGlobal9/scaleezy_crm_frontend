import { useState } from 'react';
import toast from 'react-hot-toast';
import ConfirmDialog from './common/ConfirmDialog';
import { api } from '../lib/api';

/**
 * "Download the list" (the owner's alone, 21 Dec): everyone, or whoever the search and the filters leave. The pop-up
 * says what the file is before it is made: customers' numbers, on a computer CRM no longer looks after.
 */
export default function DownloadCustomers({ total, filtered, query, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const how = `${total.toLocaleString('en-IN')} ${total === 1 ? 'customer' : 'customers'}`;
  const go = async () => {
    setBusy(true); setError(null);
    try {
      const csv = await api.post('/customers/download', query, { responseType: 'blob' });
      const url = URL.createObjectURL(csv);
      const a = document.createElement('a');
      a.href = url; a.download = `customers-${new Date().toLocaleDateString('en-CA')}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      toast.success('The list is downloaded. Open it in Excel or Google Sheets.');
      onClose();
    } catch (e) {
      // A refusal comes back as a file too, because a file was asked for: read its words.
      let words = e?.message;
      if (e instanceof Blob) words = await e.text().then(t => JSON.parse(t).message).catch(() => null);
      setError(words || 'The list could not be downloaded. Try again in a minute.');
      setBusy(false);
    }
  };
  return (
    <ConfirmDialog title={filtered ? `Download these ${how}?` : `Download all ${how}?`} yes="Yes, download" no="Not now" busy={busy} onYes={go} onClose={onClose} testid="download-customers">
      <p>The file has their names, phone numbers, addresses and what they spent. Anyone who has the file can read it, so keep it safe and do not send it on.</p>
      <p>CRM keeps a record that you downloaded it.</p>
      {error && <p className="pe-err" role="alert">{error}</p>}
    </ConfirmDialog>
  );
}
