import EzySays, { inLineWords } from './EzySays';

/** Three words or more, and not a phone number: somebody may be describing people, not typing a name. */
export const isSentence = (typed) => { const w = typed.trim().split(/\s+/); return w.length >= 3 && /\p{L}{2}/u.test(typed) && typed.trim().length <= 300; };

/**
 * Finding customers in your own words (approved drawing, 24 Dec), under the search box: the offer to ask, the wait, and
 * what Ezy looked for. What it understood is shown as the filters themselves, so a wrong one is seen and taken off.
 */
const quoted = (l) => l.map(u => `“${u.word}”`).join(l.length > 2 ? ', ' : ' and ');
/** What they asked for and the filters do not say (28 Dec): without this, every saree looked like a Kanjivaram buyer's. */
function NotUsed({ words }) {
  if (!words?.length) return null;
  const of = (why) => words.filter(u => u.why === why), many = (l) => l.length > 1;
  const [here, filter, used] = [of('not_here'), of('no_filter'), of('not_used')];
  return (
    <div className="ez-left" data-testid="ezy-unused">
      {here.length > 0 && <p>{quoted(here)} {many(here) ? 'are' : 'is'} not in your shop’s lists, so {many(here) ? 'they were' : 'it was'} not used.</p>}
      {filter.length > 0 && <p>There is no filter for {quoted(filter)}, so {many(filter) ? 'they were' : 'it was'} not used.</p>}
      {used.length > 0 && <p>{quoted(used)} {many(used) ? 'were' : 'was'} left out. Use Filters to add {many(used) ? 'them' : 'it'}.</p>}
    </div>
  );
}

export default function EzySearch({ ezy, words, typed, filtered, onAsk, onWrong, onClose }) {
  if (words === null) {
    if (!isSentence(typed)) return null;
    return (
      <EzySays testid="ezy-search" mood="idle" title={<>Looking for a kind of customer? <b>Ezy</b> can set the filters from your words.</>}>
        <div className="ez-acts"><button type="button" className="btn-secondary cp-btn" onClick={() => onAsk(typed.trim())} data-testid="ezy-ask">Ask Ezy</button></div>
      </EzySays>
    );
  }
  if (ezy.state === 'waiting') return ezy.off
    ? <EzySays testid="ezy-search" mood="sleep" title="Ezy is resting just now. Please use Filters."><Close onClose={onClose} /></EzySays>
    : <EzySays testid="ezy-search" mood="read" title={`Ezy is reading your words.${inLineWords(ezy.line) || ' It usually takes a few seconds.'}`} words={`“${words}”`}><Close onClose={onClose} label="Stop" /></EzySays>;
  const byCrm = ezy.draft?.answer?.by === 'crm';
  if (ezy.state === 'ready' || ezy.state === 'used') return filtered ? (
    <EzySays testid="ezy-search" mood="ready" plain={byCrm} title={byCrm ? 'Filters set from your words' : <><b>Ezy</b> looked for</>} words={`“${words}”`}>
      <NotUsed words={ezy.draft?.answer?.unused} />
      <p className="ez-hint">Take off any filter below that is not what you meant.</p>
      <div className="ez-acts"><button type="button" className="btn-secondary cp-btn" onClick={onWrong} data-testid="ezy-wrong">Not right</button></div>
    </EzySays>
  ) : null;
  if (ezy.state === 'wrong') return <EzySays testid="ezy-search" mood="sorry" title="Sorry about that. Say it another way, or use Filters."><Close onClose={onClose} /></EzySays>;
  return ezy.state ? (
    <EzySays testid="ezy-search" mood="unsure" title={ezy.said ?? 'Ezy could not turn that into filters. Say it another way, or use Filters.'} words={`“${words}”`}>
      {ezy.state === 'nothing' && <NotUsed words={ezy.draft?.answer?.unused} />}
      <Close onClose={onClose} />
    </EzySays>
  ) : null;
}

const Close = ({ onClose, label = 'Close' }) => <div className="ez-acts"><button type="button" className="btn-secondary cp-btn" onClick={onClose} data-testid="ezy-close">{label}</button></div>;
