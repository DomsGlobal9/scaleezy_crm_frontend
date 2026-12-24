import { useEffect, useRef, useState } from 'react';
import Ezy from './Ezy';
import { useEzyDecide } from '../hooks/useEzy';

/**
 * Ezy with its words (approved drawing, 24 Dec): the bunny, a line saying who wrote this, the words, and what a person
 * can press. Nothing Ezy writes is sent or saved by itself.
 */
/** `plain`: CRM itself did it, not the AI, so no bunny (the owner: the bunny shows where the AI wrote). */
export default function EzySays({ mood, title, words, children, testid, label = 'Ezy', plain }) {
  return (
    <div className={`ez${plain ? ' plain' : ''}`} role="group" aria-label={label} data-testid={testid} data-mood={mood}>
      {!plain && <Ezy mood={mood} />}
      <div className="ez-in">
        <p className="ez-by" aria-live="polite">{title}</p>
        {words && <p className="ez-words" data-testid="ezy-words">{words}</p>}
        {children}
      </div>
    </div>
  );
}

/** How long the wait is when others asked first (25 Dec): it answers one after another. Nothing when nobody is before them. */
export function inLineWords(line) {
  if (!line?.before) return '';
  const how = line.seconds > 90 ? `${Math.round(line.seconds / 60)} minutes` : `${Math.ceil(line.seconds / 5) * 5} seconds`;
  return ` ${line.before === 1 ? '1 other question is' : `${line.before} other questions are`} first, so about ${how}.`;
}
/** What Ezy could not know, left for staff: "[open or closed?]". */
export const gapsIn = (reply) => reply?.match(/\[[^\]]+\]/g) ?? [];
/** Its words put into a box: instead of what it put there before, and after anything a person typed. */
export function putIn(typed, before, words) {
  const now = typed.trim();
  return !now || now === before?.trim() ? words : `${now} ${words}`;
}

/**
 * A reply suggested for a lead or a review: being written, ready, used, or not right. `then` says what is left to do
 * ("then press Send"). Used but not sent, it is here again when the person comes back: nobody has answered yet.
 * When it has nothing, it says so once, with a way to try again; the box below works as always.
 */
export function SuggestedReply({ draft, onUse, then, testid }) {
  const decide = useEzyDecide();
  const [pressed, setPressed] = useState(null);
  const of = useRef(null);
  const reply = draft?.state === 'ready' || draft?.state === 'used' ? draft.answer?.reply : null;
  // They wrote again, so there is a new reply: what was pressed was for the one before.
  useEffect(() => { if (reply && reply !== of.current) setPressed(null); }, [reply]);
  const again = () => { of.current = null; setPressed(null); decide.mutate({ id: draft.id, what: 'again' }); };
  const askAgain = (label) => <div className="ez-acts"><button type="button" className="btn-secondary cp-btn" disabled={decide.isPending} onClick={again} data-testid="ezy-again">{label}</button></div>;
  const press = (what) => {
    of.current = reply;
    setPressed(what);
    if (what === 'used') onUse(reply);
    decide.mutate({ id: draft.id, what });
  };

  if (pressed === 'wrong' || (!pressed && draft?.state === 'wrong')) return <EzySays testid={testid} mood="sorry" title={pressed ? 'Sorry about that. Write it yourself, or ask for another one.' : 'You said this one was not right. Write it yourself, or ask for another one.'}>{askAgain('Another one')}</EzySays>;
  if (pressed === 'used') return <EzySays testid={testid} mood="done" title={`It is in the box below. Change what you like, ${then}.`} />;
  if (!draft) return null;
  if (draft.state === 'waiting') return draft.off
    ? <EzySays testid={testid} mood="sleep" title="Ezy is resting just now. Please write this one yourself." />
    : <EzySays testid={testid} mood="write" title="Ezy is writing a reply. It usually takes a few seconds, and you can type your own." />;
  if (draft.state === 'cannot') return <EzySays testid={testid} mood="unsure" title={`They sent ${draft.sent}. Ezy cannot see or hear those, so please answer this one yourself.`} />;
  if (draft.state === 'failed') return <EzySays testid={testid} mood="unsure" title="Ezy could not write this one.">{askAgain('Try again')}</EzySays>;
  if (draft.state === 'nothing') return <EzySays testid={testid} mood="unsure" title="Ezy has no good reply for this one. Please write it yourself." />;
  if (!reply) return null;
  return (
    <EzySays testid={testid} mood="ready" label="A reply suggested by Ezy" title={<>Suggested by <b>Ezy</b></>} words={reply}>
      {gapsIn(reply).length > 0 && <p className="ez-hint">Ezy does not know what is in [ ]. Fill it in before you send.</p>}
      <div className="ez-acts">
        <button type="button" className="btn-primary cp-btn" onClick={() => press('used')} data-testid="ezy-use">Use this</button>
        <button type="button" className="btn-secondary cp-btn" onClick={() => press('wrong')} data-testid="ezy-wrong">Not right</button>
      </div>
    </EzySays>
  );
}
