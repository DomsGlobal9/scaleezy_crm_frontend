import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

/**
 * Ezy, the AI helper (24 Dec). Its words are written in the background, 10 seconds to a minute each, so every screen
 * shows what is there and looks again only while something is being written. If Ezy cannot be asked, a screen is simply
 * as it was before Ezy: no errors for something nobody pressed (quiet).
 */
const get = (path) => async () => (await api.get(path)).data;
const LOOK_AGAIN = 3000;
const whileWaiting = (q) => (q.state.data?.state === 'waiting' ? LOOK_AGAIN : false);
const quiet = { meta: { quiet: true }, retry: 1 };

/** { available, canHear, on: { summary, notes, leads, search, campaigns, reviews, voice? } } */
export function useEzy(enabled = true) {
  return useQuery({ queryKey: ['ezy', 'state'], queryFn: get('/ezy'), enabled, staleTime: 60_000, ...quiet });
}
export function useEzyOn(which, enabled = true) {
  return !!useEzy(enabled).data?.on?.[which];
}
export function useEzyWaiting(enabled = true) {
  return useQuery({ queryKey: ['ezy', 'waiting'], queryFn: get('/ezy/waiting'), enabled, refetchInterval: 60_000, ...quiet });
}
export function useEzyCounts(enabled) {
  return useQuery({ queryKey: ['ezy', 'counts'], queryFn: get('/ezy/counts'), enabled, ...quiet });
}
export function useEzySwitch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body) => (await api.put('/ezy/switches', body)).data,
    onSuccess: (data) => {
      qc.setQueryData(['ezy', 'state'], data);
      for (const queryKey of [['ezy'], ['shop'], ['customer'], ['notes']]) qc.invalidateQueries({ queryKey });
    }
  });
}

/** The reply for a lead. `last` is the newest line of their history: when they write again, Ezy is asked again. */
export function useLeadDraft(leadId, last) {
  const on = useEzyOn('leads');
  return useQuery({ queryKey: ['ezy', 'lead', leadId, last ?? ''], queryFn: get(`/ezy/leads/${leadId}`), enabled: on && !!leadId, refetchInterval: whileWaiting, ...quiet }).data ?? null;
}
/** The replies ready under the reviews that wait for one: { reviewId: draft }. */
export function useReviewDrafts(enabled = true) {
  const on = useEzyOn('reviews', enabled);
  return useQuery({
    queryKey: ['ezy', 'reviews'], queryFn: get('/ezy/reviews'), enabled: enabled && on, ...quiet,
    refetchInterval: (q) => (Object.values(q.state.data ?? {}).some(d => d.state === 'waiting') ? LOOK_AGAIN : false)
  }).data ?? {};
}

/** Used, or not right. It changes nothing for the customer: it is how the owner sees whether Ezy helps. */
export function useEzyDecide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, what }) => (await api.post(`/ezy/drafts/${id}`, { what })).data,
    onSettled: () => qc.invalidateQueries({ queryKey: ['ezy'] })
  });
}

/** One's own question ("search" or "campaign") and its answer, when it comes. */
export function useAskEzy(kind) {
  const qc = useQueryClient();
  const [id, setId] = useState(null);
  const send = useMutation({
    mutationFn: async (body) => (await api.post(`/ezy/${kind}`, body)).data,
    onSuccess: (d) => { qc.setQueryData(['ezy', 'asked', d.id], d); setId(d.id); }
  });
  const answer = useQuery({ queryKey: ['ezy', 'asked', id], queryFn: get(`/ezy/asked/${id}`), enabled: !!id, refetchInterval: whileWaiting, ...quiet });
  const draft = id && !send.isPending ? answer.data ?? null : null;
  return {
    ask: (body) => send.mutateAsync(body), draft,
    state: send.isPending ? 'waiting' : send.isError ? 'failed' : answer.isError ? 'failed' : draft?.state ?? null,
    off: !!draft?.off, line: draft?.line ?? null, said: send.error?.message ?? null,
    clear: () => { setId(null); send.reset(); }
  };
}
