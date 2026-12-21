import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Loader2, X } from 'lucide-react';
import { useAddCustomer } from '../hooks/useSales';
import { formatPhone } from '../utils/phone';

/**
 * Add one customer from All customers (18 Dec, the owner's flows: before, one person could only be added on Shop
 * floor). Their phone and name; the same check as Shop floor's (a number one digit off asks "Is this …?"). The new
 * customer's page opens; the till finds them by the number.
 */
export default function AddCustomerSheet({ onClose }) {
  const add = useAddCustomer();
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [near, setNear] = useState([]);
  // The number is already someone's, under another name (owner's test, 18 Dec): said before anything opens, and
  // what was typed is never put over their name without a word.
  const [taken, setTaken] = useState(null);
  const [error, setError] = useState(null);
  const first = useRef(null);
  useEffect(() => {
    first.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape' && !add.isPending) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, add.isPending]);

  const save = async (e, confirmNew = false) => {
    e?.preventDefault();
    setError(null);
    try {
      const r = await add.mutateAsync({ phone, name, confirmNew });
      if (!r.customerId && r.near?.length) { setNear(r.near); return; }
      const same = (a, b) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
      if (r.existing && !same(r.name, name)) { setTaken({ id: r.customerId, name: r.name }); return; }
      toast.success(r.existing ? `${r.name} already has this number: opening their page.` : `${r.name} is added. The till finds them by this number.`);
      navigate(`/customers/${r.customerId}`);
    } catch (err) { setError(err?.message || 'The customer could not be added just now. Try again.'); }
  };

  return createPortal(
    <div className="cr-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !add.isPending) onClose(); }}>
      <div className="cr-dialog" role="dialog" aria-modal="true" aria-labelledby="ac-title" data-testid="add-customer">
        <header className="cr-head">
          <div style={{ minWidth: 0 }}><h2 id="ac-title">Add a customer</h2><p>Their mobile number is how the till finds them.</p></div>
          <button type="button" className="crm-iconbtn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        <form className="pe-delete" onSubmit={save}>
          <label className="pe-field"><span>Mobile number</span>
            <input ref={first} className="input-field" value={phone} onChange={(e) => { setPhone(e.target.value); setNear([]); setTaken(null); }} inputMode="tel" autoComplete="off" maxLength={20} data-testid="add-phone" />
          </label>
          <label className="pe-field"><span>Name</span>
            <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" data-testid="add-name" />
          </label>
          {near.length > 0 && (
            <div className="sd-near" role="status" data-testid="add-near">
              {near.map(n => (
                <div key={n.id} className="sd-near-row"><span><b>Is this {n.name}?</b> {formatPhone(n.phone)} differs by one digit.</span>
                  <button type="button" className="btn-secondary" onClick={() => navigate(`/customers/${n.id}`)}>Yes, open them</button></div>
              ))}
              <button type="button" className="btn-secondary" onClick={() => save(null, true)} disabled={add.isPending}>No, add a new customer</button>
            </div>
          )}
          {taken && (
            <div className="sd-near" role="status" data-testid="add-taken">
              <div className="sd-near-row"><span><b>This number is {taken.name}'s.</b> Their name stays {taken.name}; if {name.trim() || 'the new name'} is right, change it with "Edit details" on their page.</span>
                <button type="button" className="btn-primary" onClick={() => navigate(`/customers/${taken.id}`)} data-testid="add-taken-open">Open {taken.name}</button></div>
            </div>
          )}
          {error && <p className="pe-err" role="alert">{error}</p>}
          <div className="pe-btns">
            <button type="submit" className="btn-primary" disabled={!phone.trim() || add.isPending} data-testid="add-go">
              {add.isPending && <Loader2 size={14} className="animate-spin" />} Add customer
            </button>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
