import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

/** The Shop floor (the owner's OK, 11 Nov): who is in the shop, finding and adding a customer, serving them. */
export function useSalesDashboard(store) {
  return useQuery({
    queryKey: ['sales', 'dashboard', store || ''],
    queryFn: async () => (await api.get('/sales/dashboard', { params: store ? { store } : {} })).data,
    refetchInterval: 20_000,
    placeholderData: keepPreviousData
  });
}
export function useFindCustomer(q) {
  return useQuery({
    queryKey: ['sales', 'find', q],
    queryFn: async () => (await api.get('/sales/find', { params: { q } })).data,
    enabled: (q ?? '').trim().length >= 2,
    retry: false,
    meta: { quiet: true }
  });
}
export function useAddCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body) => (await api.post('/sales/customers', body)).data,
    // A new customer is on All customers (and its counts) straight away, not after a refresh.
    onSuccess: (r) => { if (r?.customerId) qc.invalidateQueries({ queryKey: ['customers'] }); }
  });
}
export function useStartVisit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body) => (await api.post('/sales/visits', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sales', 'dashboard'] })
  });
}
export function useVisit(id) {
  return useQuery({ queryKey: ['sales', 'visit', id], queryFn: async () => (await api.get(`/sales/visits/${id}`)).data, enabled: !!id });
}
const askParams = (ask) => Object.fromEntries(Object.entries(ask ?? {}).filter(([, v]) => (Array.isArray(v) ? v.length : !!v)).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : v]));
export function usePieces(id, ask, locationId, enabled = true) {
  return useQuery({
    queryKey: ['sales', 'pieces', id, askParams(ask), locationId || ''],
    queryFn: async () => (await api.get(`/sales/visits/${id}/pieces`, { params: { ...askParams(ask), ...(locationId ? { locationId } : {}) } })).data,
    enabled: !!id && enabled,
    placeholderData: keepPreviousData,
    retry: false,
    meta: { quiet: true }
  });
}
function useVisitWrite(fn) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => { if (data?.id) qc.setQueryData(['sales', 'visit', data.id], data); qc.invalidateQueries({ queryKey: ['sales', 'dashboard'] }); }
  });
}
export const useSetPicks = (id) => useVisitWrite(async (variantIds) => (await api.put(`/sales/visits/${id}/picks`, { variantIds })).data);
export const useSetItem = (id) => useVisitWrite(async ({ itemId, ...body }) => (await api.patch(`/sales/visits/${id}/items/${itemId}`, body)).data);
/** Try-On for a visit (28 Dec): whether it is offered, opening their pieces in it, and what has happened there since. */
export function useTryOnOffered(id, enabled) {
  return useQuery({ queryKey: ['sales', 'try-on', id], queryFn: async () => (await api.get(`/sales/visits/${id}/try-on`)).data, enabled: !!id && enabled, staleTime: 5 * 60_000, retry: false, meta: { quiet: true } });
}
export const useOpenTryOn = (id) => useVisitWrite(async (variantIds) => (await api.post(`/sales/visits/${id}/try-on`, { variantIds })).data);
/** Asked every 4 seconds, only while the screen is open and in front; it stops when the link ends. Written onto the visit. */
export function useTryOnNow(id, enabled, every = 4_000) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['sales', 'try-on', id, 'now'],
    queryFn: async () => {
      const now = (await api.get(`/sales/visits/${id}/try-on/now`)).data;
      qc.setQueryData(['sales', 'visit', id], (v) => {
        // An answer about another set of pieces (they chose more in the meantime) waits for the next one.
        if (!v?.tryOn || v.tryOn.variantIds.join() !== now.tryOn.variantIds.join()) return v;
        const by = new Map(now.items.map(i => [i.id, i]));
        return { ...v, tryOn: now.tryOn, items: v.items.map(i => ({ ...i, ...by.get(i.id) })) };
      });
      return now;
    },
    enabled: !!id && enabled, refetchInterval: every, retry: false, staleTime: 0, gcTime: 0, meta: { quiet: true }
  });
}
export const useFinishVisit = (id) => useVisitWrite(async () => (await api.post(`/sales/visits/${id}/finish`)).data);

/** Closing a card in In the shop now (the owner, 12 Nov): "She left", or "Started by mistake". */
export function useCloseVisit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ visitId, how }) => (await api.post(`/sales/visits/${visitId}/close`, { how })).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sales', 'dashboard'] }); qc.invalidateQueries({ queryKey: ['customers'] }); }
  });
}
/** "Not here": a walk-in nobody has taken left, or the scan was a mistake. */
export function useNotHere() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (arrivalId) => (await api.post(`/sales/arrivals/${arrivalId}/not-here`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['sales', 'dashboard'] })
  });
}
/** Undo "Not here" (2 minutes). */
export function useNotHereUndo() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (arrivalId) => (await api.post(`/sales/arrivals/${arrivalId}/back`)).data, onSuccess: () => qc.invalidateQueries({ queryKey: ['sales', 'dashboard'] }) });
}
/** Undo "Left the shop" (2 minutes): the visit is open again. */
export function useReopenVisit() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (visitId) => (await api.post(`/sales/visits/${visitId}/reopen`)).data, onSuccess: () => qc.invalidateQueries({ queryKey: ['sales', 'dashboard'] }) });
}
