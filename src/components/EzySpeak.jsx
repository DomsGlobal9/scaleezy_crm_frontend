import { useEffect, useRef } from 'react';
import EzySays from './EzySays';
import { LANGUAGES } from '../hooks/useSpeak';
import { numbersIn } from '../lib/numbersIn';

/** What each trouble says, and whether saying it again can help. */
const SAYS = {
  quiet: ['unsure', 'I did not hear anything. Hold the phone a little closer and say it again.', 'Say it again'],
  blocked: ['unsure', 'This browser is not letting CRM use the microphone. Tap the lock next to the web address, allow Microphone, then try again.', 'Try again'],
  none: ['unsure', 'No microphone was found on this device. Please type it instead.', null],
  taken: ['unsure', 'The microphone could not be opened. Close other apps that use it, then try again.', 'Try again'],
  again: ['unsure', 'I could not hear that. Please say it again.', 'Say it again'],
  off: ['sleep', 'I cannot listen just now. Please type it instead.', null]
};
const BARS = [5, 1, 7, 3, 9, 4, 8, 2, 6, 3, 8, 1, 7, 4, 9, 2];

/** Speaking a search, under the search box (approved drawing, 28 Dec): Ezy asks, listens, writes it down, and waits for a yes. */
export default function EzySpeak({ speak, onFind }) {
  const { at, lang, words, trouble, changes, also, wave, choose, again, stop, close, putBack, spelt } = speak;
  const main = useRef(null);
  // The next thing to press has the focus, so Enter works and a screen reader is there. Not the words: a phone would open its keyboard over them.
  useEffect(() => {
    if (!['hear', 'check', 'trouble'].includes(at) || !main.current) return;
    main.current.focus({ preventScroll: true });
    // Its buttons are seen without scrolling, also on a small laptop.
    main.current.closest('.ez')?.scrollIntoView({ block: 'nearest' });
  }, [at]);
  useEffect(() => {
    if (!at) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [at, close]);
  const says = (mood, title, body) => <EzySays testid="ezy-speak" mood={mood} title={title}>{body}</EzySays>;
  const cancel = <button type="button" className="btn-secondary cp-btn" onClick={close} data-testid="speak-cancel">Cancel</button>;

  if (at === 'lang') return says('hello', <b>Which language will you speak?</b>, <>
    <div className="es-langs">
      {LANGUAGES.map(l => (
        <button key={l.key} type="button" className="btn-secondary" lang={l.key} onClick={() => choose(l.key)} data-testid={`speak-lang-${l.key}`}>
          {l.name}{l.key !== 'en' && <small lang="en">{l.english}</small>}
        </button>
      ))}
    </div>
    <p className="ez-hint">Mixing in English words is fine. Your browser then asks to use the microphone: press Allow.</p>
    <div className="ez-acts">{cancel}</div>
  </>);
  if (at === 'asking') return says('idle', 'If your browser asks to use the microphone, press Allow.', <div className="ez-acts">{cancel}</div>);
  if (at === 'hear') return says('idle', <><b>Listening.</b> Say who you are looking for.</>, <>
    <div className="es-wave" ref={wave} aria-hidden="true">{BARS.map((n, i) => <i key={i} style={{ '--n': n / 9 }} />)}</div>
    <p className="ez-hint">For example: <span lang={lang}>{LANGUAGES.find(l => l.key === lang).like}</span></p>
    <div className="es-seg" role="group" aria-label="Language you are speaking">
      {LANGUAGES.map(l => <button key={l.key} type="button" lang={l.key} aria-pressed={l.key === lang} onClick={() => choose(l.key)} data-testid={`speak-seg-${l.key}`}>{l.name}</button>)}
    </div>
    <div className="ez-acts"><button ref={main} type="button" className="btn-primary cp-btn" onClick={stop} data-testid="speak-stop">Stop</button>{cancel}</div>
  </>);
  if (at === 'write') return says('write', 'Writing down what you said…', <div className="ez-acts">{cancel}</div>);
  const numbers = at === 'check' && speak.asks ? numbersIn(words) : [];
  if (at === 'check') return says('ready', <><b>Is this what you said?</b> Change any word in the box above.</>, <>
    {changes.map((c, i) => (
      <div key={`${c.heard}:${i}`} className="es-fix" data-testid="speak-fix">
        <span>Heard “{c.heard}”, written as <b>{c.written}</b>.</span>
        <button type="button" onClick={() => putBack(c)} aria-label={`Put back ${c.heard}`}>Put back</button>
      </div>
    ))}
    {numbers.length > 0 && (
      <p className="es-numbers" data-testid="speak-numbers">
        {numbers.map(n => <span key={n.says}>{n.kind === 'time' ? 'Time' : 'Amount'}: <b>{n.says}</b></span>)}
        {numbers.some(n => n.odd) && <span className="es-odd">{numbers.find(n => n.odd).kind === 'time' ? 'That is a long time. Is it right?' : 'That is a small amount. Is it right?'}</span>}
      </p>
    )}
    {also.length > 0 && (
      <div className="es-fix" data-testid="speak-also">
        <span>Some customers spell it another way.</span>
        {also.map(n => <button key={n} type="button" onClick={() => spelt(n)}>Use {n}</button>)}
      </div>
    )}
    <div className="ez-acts">
      <button ref={main} type="button" className="btn-primary cp-btn" disabled={words.trim().length < 2} onClick={onFind} data-testid="speak-find">Find customers</button>
      <button type="button" className="btn-secondary cp-btn" onClick={again} data-testid="speak-again">Say it again</button>
    </div>
  </>);
  if (at !== 'trouble') return null;
  const [mood, what, once] = SAYS[trouble.kind];
  return says(mood, trouble.message ?? what, (
    <div className="ez-acts">
      {once && <button ref={main} type="button" className="btn-primary cp-btn" onClick={again} data-testid="speak-again">{once}</button>}
      <button ref={once ? undefined : main} type="button" className="btn-secondary cp-btn" onClick={close} data-testid="speak-close">Close</button>
    </div>
  ));
}

/** The words as heard, all of them to be seen: it grows with what is in it. Enter finds. */
export function SpokenWords({ value, onChange, onFind }) {
  const box = useRef(null);
  useEffect(() => { const t = box.current; if (t) { t.style.height = '48px'; t.style.height = `${Math.max(48, t.scrollHeight + 2)}px`; } }, [value]);
  return (
    <textarea ref={box} className="input-field es-words" rows={1} maxLength={300} value={value} onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onFind(); } }} aria-label="What you said" enterKeyHint="search" data-testid="speak-words" />
  );
}
