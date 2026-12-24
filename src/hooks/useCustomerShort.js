import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

/**
 * "In short" and "What you can do" for one customer (24 Dec). Under the customer's own key, so a note, a bill, a review
 * or a follow-up from anywhere refreshes it by itself.
 */
export function useCustomerShort(customerId, enabled) {
  return useQuery({
    queryKey: ['customer', customerId, 'brief'], enabled: !!customerId && enabled, retry: 1,
    queryFn: async () => (await api.get(`/customers/${customerId}/brief`)).data
  });
}

function useDo(customerId, run) {
  const qc = useQueryClient();
  // Refused too: somebody else may have done it, so what is on screen is old.
  const refresh = () => { for (const key of [['customer', customerId], ['followups', customerId], ['today'], ['todayCount'], ['reviews', 'customer']]) qc.invalidateQueries({ queryKey: key }); };
  return useMutation({ mutationFn: run, onSettled: refresh });
}
const which = (t) => ({ key: t.key, about: t.about });
export const useShortAdd = (id) => useDo(id, async (t) => (await api.post(`/customers/${id}/brief/add`, which(t))).data);
export const useShortLater = (id) => useDo(id, async ({ item, undo }) => (await api.post(`/customers/${id}/brief/later`, { ...which(item), ...(undo ? { undo: true } : {}) })).data);
export const useShortWrong = (id) => useDo(id, async () => (await api.post(`/customers/${id}/brief/wrong`)).data);
export const useShortUnadd = (id) => useDo(id, async (followUpId) => (await api.delete(`/followups/${followUpId}`)).data);

const SETTINGS = ['shop', 'customer-summary'];
export function useCustomerSummarySettings() {
  return useQuery({ queryKey: SETTINGS, queryFn: async () => (await api.get('/shop/customer-summary')).data });
}
export function useSetCustomerSummary() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (on) => (await api.put('/shop/customer-summary', { on })).data,
    onSuccess: (data) => { qc.setQueryData(SETTINGS, data); qc.invalidateQueries({ queryKey: ['customer'] }); }
  });
}
