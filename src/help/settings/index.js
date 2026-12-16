import { useEffect, useState } from 'react';
import * as en from './en.js';
import { useHelpLanguage } from '../pages/index.js';

/**
 * Settings' "How it works", in the reader's help language (the owner, 16 Dec 2026: "also do settings how it works in
 * all langs"): the same saved choice as every pop-up (scaleezy_help_lang). English is always here; another language
 * loads only when chosen. A block is shown in that language only when its translation has the same parts as the
 * English (rows, their order and module tags, the same {placeholders}, nothing blank); otherwise that block is English.
 */
const LOADERS = { hi: () => import('./hi.js'), te: () => import('./te.js'), ta: () => import('./ta.js'), kn: () => import('./kn.js') };
const loaded = { en };
async function load(l) {
  if (loaded[l]) return loaded[l];
  if (!LOADERS[l]) return en;
  loaded[l] = await LOADERS[l]();
  return loaded[l];
}

const filled = (x) => typeof x === 'string' && x.trim().length > 0;
// English's grammar helpers (like {hoursS}, the "s" of "hours") need not appear in another language.
const holes = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).filter(n => !/S$/.test(n)).sort().join(',');
const itemOf = (x) => (Array.isArray(x) ? { only: null, row: x } : x);

/** Does a translated block have the same parts as the English one? */
export function sameBlock(t, e) {
  if (typeof e === 'string') return filled(t) && holes(t) === holes(e);
  if (!Array.isArray(t) || t.length !== e.length) return false;
  return t.every((x, i) => {
    const a = itemOf(x); const b = itemOf(e[i]);
    return a && a.only === b.only && Array.isArray(a.row) && a.row.length === 2
      && a.row.every((c, k) => filled(c) && holes(c) === holes(b.row[k]));
  });
}

const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? vars[k] === 0 ? String(vars[k]) : m));
const shows = (only, flags) => !only || (only.startsWith('!') ? !flags[only.slice(1)] : !!flags[only]);

/**
 * A block ready to show, from a language's words: a sentence, or [a, b] rows (only those whose flag is on),
 * with {placeholders} filled. `lang` says which language it is really in.
 */
export function settingsBlock(key, words = en, vars = {}, flags = {}) {
  const e = en.BLOCKS[key];
  if (e === undefined) return null;
  const whole = words !== en && sameBlock(words.BLOCKS?.[key], e);
  const b = whole ? words.BLOCKS[key] : e;
  const text = typeof b === 'string' ? fill(b, vars)
    : b.map(itemOf).filter(x => shows(x.only, flags)).map(x => x.row.map(c => fill(c, vars)));
  return { text, english: !whole };
}

/** The language, its Settings words (English until they arrive), the panel's own words, and set the language. */
export function useSettingsHelp() {
  const [lang, , setLang] = useHelpLanguage();
  const [words, setWords] = useState(() => loaded[lang] ?? en);
  useEffect(() => {
    let live = true;
    load(lang).then(m => { if (live) setWords(m); }, () => { if (live) setWords(en); });
    return () => { live = false; };
  }, [lang]);
  const ui = Object.fromEntries(Object.entries(en.UI).map(([k, v]) => [k, filled(words.UI?.[k]) ? words.UI[k] : v]));
  return { lang, setLang, words, ui };
}

export const SETTINGS_BLOCKS = Object.keys(en.BLOCKS);
