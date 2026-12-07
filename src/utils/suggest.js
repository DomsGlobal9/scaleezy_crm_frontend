import { useEffect, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api } from '../lib/api';

/**
 * Search that suggests as you type (approved 7 Dec; the same rule in every ScaleEzy module):
 * from 2 letters or 4 digits, about 250 ms after the last key, at most 8, each saying what it is.
 */
export const SUGGEST_DELAY_MS = 250;
export const isNumberLike = (q) => /^[+\d\s\-.()]+$/.test(String(q || '').trim());
/** The digits a number search compares: spaces, dashes and + gone, a leading 0 dropped. */
export const searchDigits = (q) => { let d = String(q || '').replace(/\D/g, ''); if (/^0[6-9]/.test(d)) d = d.slice(1); return d; };
export function enoughToSuggest(raw) {
  const q = String(raw || '').trim();
  if (!q) return false;
  if (isNumberLike(q)) return searchDigits(q).length >= 4;
  return q.replace(/\s/g, '').length >= 2;
}

/** What the box holds, settled: changes only after the typing pauses. */
export function useSettled(value, ms = SUGGEST_DELAY_MS) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const t = setTimeout(() => setSettled(String(value || '').trim()), ms); return () => clearTimeout(t); }, [value, ms]);
  return settled;
}

/** CRM's suggestions for what was typed: { query, items: [{ kind, customerId, title, line, phone }] }. */
export function useSuggestions(query) {
  return useQuery({
    queryKey: ['customers', 'suggest', query],
    queryFn: async () => (await api.get('/customers/suggest', { params: { q: query } })).data,
    enabled: enoughToSuggest(query),
    placeholderData: keepPreviousData,
    staleTime: 30_000
  });
}

export const KIND_WORDS = { customer: 'Customer', lead: 'Lead', bill: 'Bill' };

/**
 * Where the typed digits sit in a stored phone (+919876543210), as character positions in its formatted form,
 * so the screen can mark them: "+91 98765 43210" with "43210" marked. Null when they are not in it.
 */
export function markDigits(formatted, typed) {
  const want = searchDigits(typed);
  if (!formatted || want.length < 4) return null;
  const chars = [...formatted];
  const digitAt = chars.map((c, i) => (/\d/.test(c) ? i : -1)).filter(i => i >= 0);
  const digits = digitAt.map(i => chars[i]).join('');
  const k = digits.indexOf(want);
  if (k < 0) return null;
  return { from: digitAt[k], to: digitAt[k + want.length - 1] + 1 };
}
