import { useAddSuggestion, useDismissSuggestion } from '../hooks/useWork';
import { dayWords, daysBetween } from '../utils/days';
import Ezy from './Ezy';

/**
 * A follow-up CRM suggests from the note above it (approved drawing, 24 Dec): read in the background by the AI model on
 * the owner's server. Nothing is added until somebody presses Add follow-up; the note stays in view, so a wrong one is seen.
 */
export default function NoteSuggestion({ customerId, suggestion: s, today, me, onChange }) {
  const add = useAddSuggestion(customerId);
  const no = useDismissSuggestion(customerId);
  const busy = add.isPending || no.isPending;
  const n = daysBetween(today, s.dueOn);
  const day = `${n === 0 ? 'Today, ' : n === 1 ? 'Tomorrow, ' : ''}${dayWords(s.dueOn, today)}`;
  const who = s.forId && s.forId === me?.id ? 'you' : s.forName;
  return (
    <div className="ns-box" role="group" aria-label="Ezy found a follow-up in this note" data-testid="note-suggestion">
      <Ezy mood="ready" size={44} />
      <span className="ns-ask">Ezy found a follow-up in this note</span>
      <b className="ns-what">{s.body}</b>
      <span className="ns-day">{day}{who ? `, for ${who}` : ''}</span>
      <div className="ns-acts">
        <button type="button" className="btn-primary cp-btn" disabled={busy} onClick={() => add.mutate({ id: s.id })} data-testid="ns-add">{add.isPending ? 'Saving…' : 'Add follow-up'}</button>
        <button type="button" className="btn-secondary cp-btn" disabled={busy} onClick={onChange} aria-label={`Change this suggestion first: ${s.body}`} data-testid="ns-change">Change</button>
        <button type="button" className="si-link" disabled={busy} onClick={() => no.mutate(s.id)} aria-label={`No, thanks: ${s.body}`} data-testid="ns-no">No, thanks</button>
      </div>
    </div>
  );
}
