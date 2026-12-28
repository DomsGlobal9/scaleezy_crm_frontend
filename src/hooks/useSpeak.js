import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { canRecord, record } from '../lib/recorder';

/**
 * Speaking a search (approved drawing mockups/speak-to-ezy.html, 28 Dec): choose a language once, speak, read the words,
 * then search. at: null | lang | asking | hear | write | check | trouble. Nothing is searched until they press Find customers.
 */
export const LANGUAGES = [
  { key: 'te', name: 'తెలుగు', english: 'Telugu', like: '“20 వేల కన్నా ఎక్కువ కొన్న silk customers”' },
  { key: 'hi', name: 'हिन्दी', english: 'Hindi', like: '“3 महीने से जो customers नहीं आए”' },
  { key: 'en', name: 'English', english: 'English', like: '“Silk customers who spent over 20,000”' }
];
const kept = (who) => { try { const l = localStorage.getItem(`crm_speaks:${who}`); return LANGUAGES.some(x => x.key === l) ? l : null; } catch { return null; } };
const TROUBLE = {
  NotAllowedError: 'blocked', SecurityError: 'blocked', NotFoundError: 'none', OverconstrainedError: 'none', NotReadableError: 'taken', AbortError: 'taken'
};

export function useSpeak(who, allowed) {
  const [at, setAt] = useState(null);
  const [lang, setLang] = useState(() => kept(who));
  const [words, setWords] = useState('');
  const [heard, setHeard] = useState(null);
  const [trouble, setTrouble] = useState(null);
  const bars = useRef(null), mic = useRef(null), turn = useRef(0), sending = useRef(null), said = useRef(lang);

  /** The moving bars, which follow the voice without drawing the page again. */
  const wave = useCallback((el) => { bars.current = el; }, []);
  const letGo = useCallback(() => { turn.current += 1; mic.current?.cancel(); mic.current = null; sending.current?.abort(); sending.current = null; }, []);
  const close = useCallback(() => { letGo(); setAt(null); setHeard(null); setTrouble(null); }, [letGo]);
  // Leaving the page, or the app going behind another one: the microphone does not stay on.
  useEffect(() => {
    const hidden = () => { if (document.hidden && mic.current) close(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { document.removeEventListener('visibilitychange', hidden); letGo(); };
  }, [close, letGo]);

  // The owner switched it off meanwhile: nobody listens on behind a box that is gone.
  useEffect(() => { if (!allowed) close(); }, [allowed, close]);

  const fail = (kind, message) => { setTrouble({ kind, message }); setAt('trouble'); };

  const listen = async (l) => {
    letGo();
    const mine = turn.current, gone = () => turn.current !== mine;
    said.current = l; setHeard(null); setTrouble(null); setAt('asking');
    let it;
    try { it = await record({ gone, onLevel: (v) => bars.current?.style.setProperty('--loud', v.toFixed(3)) }); }
    catch (e) { if (!gone()) fail(TROUBLE[e?.name] ?? 'taken'); return; }
    if (!it || gone()) { it?.cancel(); return; }
    // Allowed only after they had gone to another app: not started behind their back.
    if (document.hidden) { it.cancel(); close(); return; }
    mic.current = it; setAt('hear');
    const recording = await it.done;
    if (gone()) return;
    mic.current = null;
    if (!recording?.size) { fail('quiet'); return; }
    setAt('write');
    const ask = new AbortController(); sending.current = ask;
    try {
      const { data } = await api.post(`/ezy/hear?lang=${said.current}`, recording, { headers: { 'Content-Type': recording.type }, timeout: 20_000, signal: ask.signal });
      if (gone()) return;
      if (!data.text) { fail('quiet'); return; }
      setHeard(data); setWords(data.text); setAt('check');
    } catch (e) { if (!gone()) fail(e?.statusCode === 413 || e?.statusCode === 422 || e?.statusCode === 429 ? 'again' : 'off', e?.statusCode ? e.message : null); }
  };

  return {
    at, lang, words, setWords, trouble, edited: !!heard && words !== heard.text, wave, able: canRecord(), changes: heard?.changes ?? [], also: heard?.also ?? [], asks: !!heard?.asks,
    /** The microphone in the box: starts, or stops and writes down what was said. */
    press: () => { if (at === 'hear') mic.current?.stop(); else if (at === 'asking' || at === 'write') close(); else if (lang) listen(lang); else { letGo(); setAt('lang'); } },
    choose: (l) => {
      setLang(l); said.current = l;
      try { localStorage.setItem(`crm_speaks:${who}`, l); } catch { /* asked again next time */ }
      // While listening it is the same recording, only read in the other language.
      if (at !== 'hear') listen(l);
    },
    again: () => listen(lang), stop: () => mic.current?.stop(), close,
    /** Laxmi for Lakshmi: the same name, as other customers write it. The one that stood there is offered in its place. */
    spelt: (n) => { setWords(n); setHeard(h => ({ ...h, text: n, changes: h.changes.map(c => ({ ...c, written: n })), also: h.also.map(x => (x === n ? h.text : x)) })); },
    putBack: (c) => { setWords(w => w.replace(c.written, () => c.heard)); setHeard(h => ({ ...h, text: h.text.replace(c.written, () => c.heard), changes: h.changes.filter(x => x !== c), also: [] })); }
  };
}
