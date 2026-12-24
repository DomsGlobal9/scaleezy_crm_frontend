import { useRef, useState } from 'react';
import EzySays from './EzySays';
import { useAskEzy, useEzyDecide, useEzyOn } from '../hooks/useEzy';

/**
 * "What is it about?" and "Write it for me", above a campaign's message (approved drawing, 24 Dec). Ezy uses only what
 * the shop typed here: no price, day or offer of its own. Use this puts it in the box; it is still a draft.
 */
export default function EzyWriter({ onUse }) {
  const on = useEzyOn('campaigns');
  const ezy = useAskEzy('campaign');
  const decide = useEzyDecide();
  const [about, setAbout] = useState('');
  const [used, setUsed] = useState(false);
  const before = useRef(null);
  if (!on) return null;
  const answer = ezy.draft?.answer;
  const busy = ezy.state === 'waiting';
  const ask = (not) => { setUsed(false); ezy.ask({ words: about.trim(), ...(not ? { not } : {}) }).catch(() => { /* said in the box */ }); };
  const use = () => {
    onUse(answer, before.current);
    before.current = answer.text;
    setUsed(true);
    decide.mutate({ id: ezy.draft.id, what: 'used' });
  };
  return (
    <div className="ez-write" data-testid="ezy-writer">
      <label className="pe-field"><span>What is it about?</span>
        <textarea className="ms-area" rows={2} maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="New Kanchi silks from Friday, 10% off till Sunday" data-testid="ezy-about" />
      </label>
      <div className="ez-acts">
        <button type="button" className="btn-secondary ms-small" disabled={about.trim().length < 3 || busy} onClick={() => ask()} data-testid="ezy-write">Write it for me</button>
        <span className="ez-hint">Ezy writes it in up to a minute.</span>
      </div>
      {used ? <EzySays testid="ezy-campaign" mood="done" title="It is in the message box below. Change what you like." />
        : busy ? (ezy.off ? <EzySays testid="ezy-campaign" mood="sleep" title="Ezy is resting just now. Please write this one yourself." />
          : <EzySays testid="ezy-campaign" mood="write" title="Ezy is writing. You can carry on with the rest." />)
          : ezy.state === 'ready' && answer?.text ? (
            <EzySays testid="ezy-campaign" mood="ready" label="A message suggested by Ezy" title={<>Suggested by <b>Ezy</b></>} words={answer.text}>
              <div className="ez-acts">
                <button type="button" className="btn-primary cp-btn" onClick={use} data-testid="ezy-use">Use this</button>
                <button type="button" className="btn-secondary cp-btn" disabled={about.trim().length < 3} onClick={() => ask(answer.text)} data-testid="ezy-another">Another one</button>
              </div>
            </EzySays>
          ) : ezy.state ? <EzySays testid="ezy-campaign" mood="unsure" title={ezy.said ?? 'Ezy could not write this one. Say a little more, or write it yourself.'} /> : null}
    </div>
  );
}
