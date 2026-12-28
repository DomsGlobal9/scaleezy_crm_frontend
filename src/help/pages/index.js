import { useEffect, useState } from 'react';
import * as en from './en.js';

/**
 * "How it works" for every page (the owner approved mockups/how-it-works.html, 16 Dec 2026: "in all langs"; then, from
 * Inventory's chat, "same pass to all modules"). The same five languages as Inventory's pop-ups and Help Center, and
 * the same saved choice (scaleezy_help_lang), so a shopkeeper reading Telugu there gets Telugu here. Every open pop-up
 * follows a change at once (an event in this tab, 'storage' in others).
 *
 * English is always here; another language is loaded only when it is chosen. A page is shown in that language only
 * when its translation has the same parts as the English (title, line, three steps, the same "good to know" lines);
 * otherwise the whole page is in English: never half one, half the other.
 */
export const HELP_LANGUAGES = [['en', 'English'], ['hi', 'हिन्दी'], ['te', 'తెలుగు'], ['ta', 'தமிழ்'], ['kn', 'ಕನ್ನಡ']];
export const LANG_KEY = 'scaleezy_help_lang';
const CHANGED = 'scaleezy:help-lang';
const known = (l) => HELP_LANGUAGES.some(([k]) => k === l);
const LOADERS = { hi: () => import('./hi.js'), te: () => import('./te.js'), ta: () => import('./ta.js'), kn: () => import('./kn.js') };
const loaded = { en };

export function helpLanguage() {
  try { const l = localStorage.getItem(LANG_KEY); return known(l) ? l : 'en'; } catch { return 'en'; }
}
export function setHelpLanguage(l) {
  if (!known(l)) return;
  try { localStorage.setItem(LANG_KEY, l); } catch { /* private mode: this visit only */ }
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: l }));
}
/** A language's words, loading them the first time (English needs no loading). */
export async function loadHelpLanguage(l) {
  if (loaded[l]) return loaded[l];
  if (!LOADERS[l]) return en;
  loaded[l] = await LOADERS[l]();
  return loaded[l];
}

/**
 * [language, its words, set the language]: one choice for every pop-up, kept in step. Until a language's words have
 * arrived the words are English's (with the language still the one chosen), so nothing ever shows half-loaded.
 */
export function useHelpLanguage() {
  const [lang, setLang] = useState(helpLanguage);
  const [words, setWords] = useState(() => loaded[lang] ?? en);
  useEffect(() => {
    const sync = () => setLang(helpLanguage());
    window.addEventListener(CHANGED, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(CHANGED, sync); window.removeEventListener('storage', sync); };
  }, []);
  useEffect(() => {
    let live = true;
    loadHelpLanguage(lang).then(m => { if (live) setWords(m); }, () => { if (live) setWords(en); });
    return () => { live = false; };
  }, [lang]);
  return [lang, words, setHelpLanguage];
}

const tagsOf = (p) => (p.good ?? []).map(g => (typeof g === 'string' ? '-' : g.only)).join(',');
const filled = (x) => typeof x === 'string' && x.trim().length > 0;
/** Does a translated page have the same parts as the English one, with nothing blank? */
export function sameShape(p, base) {
  if (!p || !filled(p.title) || !filled(p.lede) || p.who !== base.who) return false;
  if (!Array.isArray(p.steps) || p.steps.length !== base.steps.length || p.steps.some(s => !filled(s?.[0]) || !filled(s?.[1]))) return false;
  if (tagsOf(p) !== tagsOf(base)) return false;
  return (p.good ?? []).every(g => filled(typeof g === 'string' ? g : g.text));
}

/**
 * One page's help, ready to show, from a language's words (a module: { UI, WHO, PAGES }). Lines meant only for
 * Boutique or Logistics shops are left out unless the shop has that module, and those about Switch app unless this
 * person can open Inventory too (23 Dec), and those about "In short" unless the owner switched it on, and those about Ezy where it is off (24 Dec). null for a page with no help.
 * `shownIn` says which language the page is really in (English when the translation was not whole).
 */
export function pageHelp(id, words = en, { boutique = false, logistics = false, inventory = false, summary = false, ezyNotes = false, ezyLeads = false, ezySearch = false, ezyCampaigns = false, ezyReviews = false, ezyVoice = false } = {}) {
  const base = en.PAGES[id];
  if (!base) return null;
  const whole = words !== en && sameShape(words.PAGES?.[id], base);
  const p = whole ? words.PAGES[id] : base;
  const w = whole ? words : en;
  const has = { boutique, logistics, inventory, summary, ezyNotes, ezyLeads, ezySearch, ezyCampaigns, ezyReviews, ezyVoice };
  const ui = Object.fromEntries(Object.entries(en.UI).map(([k, v]) => [k, filled(words.UI?.[k]) ? words.UI[k] : v]));
  return {
    title: p.title,
    lede: p.lede,
    steps: p.steps,
    good: (p.good ?? []).filter(g => typeof g === 'string' || has[g.only]).map(g => (typeof g === 'string' ? g : g.text)),
    who: w.WHO[p.who] ?? en.WHO[p.who],
    ui,
    shownIn: whole ? null : 'en'
  };
}

/** Every page id that has help (the screen checks walk these). */
export const HELP_PAGES = Object.keys(en.PAGES);
