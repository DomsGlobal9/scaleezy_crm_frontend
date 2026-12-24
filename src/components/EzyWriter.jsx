import { useRef, useState } from 'react';
import EzySays, { inLineWords } from './EzySays';
import { FilledWords, withShop } from './MessageBubble';
import { useAskEzy, useEzyDecide, useEzyOn } from '../hooks/useEzy';

/**
 * "What is it about?" and "Write it for me", above a campaign's message (approved drawing, 24 Dec). Ezy uses only what
 * the shop typed here: no price, day or offer of its own. Use this puts it in the box; it is still a draft. It is read with
 * the shop's name and one real customer's name in it (`name`: somebody who gets it), as they will get it.
 */
export default function EzyWriter({ onUse, shop, name }) {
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
    const text = withShop(answer.text, shop);
    onUse({ ...answer, text }, before.current);
    before.current = text;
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
        <span className="ez-hint">Ezy usually writes it in a few seconds.</span>
      </div>
      {used ? <EzySays testid="ezy-campaign" mood="done" title="It is in the message box below. Change what you like." />
        : busy ? (ezy.off ? <EzySays testid="ezy-campaign" mood="sleep" title="Ezy is resting just now. Please write this one yourself." />
          : <EzySays testid="ezy-campaign" mood="write" title={`Ezy is writing.${inLineWords(ezy.line)} You can carry on with the rest.`} />)
          : ezy.state === 'ready' && answer?.text ? (
            <EzySays testid="ezy-campaign" mood="ready" label="A message suggested by Ezy" title={<>Suggested by <b>Ezy</b></>} words={<FilledWords text={answer.text} name={name} shop={shop} />}>
              {/\{name\}/.test(answer.text) && <p className="ez-hint">{name ? `This is what ${name} gets. Each customer sees their own name.` : 'Each customer sees their own name.'}</p>}
              <div className="ez-acts">
                <button type="button" className="btn-primary cp-btn" onClick={use} data-testid="ezy-use">Use this</button>
                <button type="button" className="btn-secondary cp-btn" disabled={about.trim().length < 3} onClick={() => ask(answer.text)} data-testid="ezy-another">Another one</button>
              </div>
            </EzySays>
          ) : ezy.state ? <EzySays testid="ezy-campaign" mood="unsure" title={ezy.said ?? 'Ezy could not write this one. Say a little more, or write it yourself.'} /> : null}
    </div>
  );
}
