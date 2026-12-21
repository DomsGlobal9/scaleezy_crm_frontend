import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

/**
 * The next five (the mockups approved 19 Nov): levels (C9), money owed (C7), bring a friend (C8), send picks (A3),
 * and the owner's switches for parcel updates (C10), money owed and bring a friend.
 */
export const useLevel = (customerId) => useQuery({ queryKey: ['customer', customerId, 'level'], queryFn: async () => (await api.get(`/groups/customer/${customerId}/level`)).data, enabled: !!customerId });
export const useLevels = (enabled = true) => useQuery({ queryKey: ['levels'], queryFn: async () => (await api.get('/groups/levels')).data, enabled });
export function useSaveLevels() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (levels) => (await api.put('/groups/levels', { levels })).data, onSuccess: (d) => { qc.setQueryData(['levels'], d); qc.invalidateQueries({ queryKey: ['customer'] }); } });
}

export const useDues = (customerId) => useQuery({ queryKey: ['customer', customerId, 'dues'], queryFn: async () => (await api.get(`/loyalty/customers/${customerId}/dues`)).data, enabled: !!customerId, retry: false });
/** Everyone who owes the shop (21 Dec), and how many for the menu. */
export const useEveryoneOwes = (enabled = true) => useQuery({ queryKey: ['dues', 'everyone'], queryFn: async () => (await api.get('/loyalty/dues')).data, enabled, retry: false });
export const useOwedCount = (enabled = true) => useQuery({ queryKey: ['dues', 'count'], queryFn: async () => (await api.get('/loyalty/dues/count')).data, enabled, retry: false, staleTime: 5 * 60_000 });
/** The words a reminder would send, read afresh each time the pop-up opens. */
export const useDuesPreview = (customerId, enabled) => useQuery({ queryKey: ['customer', customerId, 'dues-preview'], queryFn: async () => (await api.get(`/loyalty/customers/${customerId}/dues/preview`)).data, enabled: !!customerId && enabled, retry: false, staleTime: 0, gcTime: 0 });
export function useRemindDues(customerId) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async () => (await api.post(`/loyalty/customers/${customerId}/dues/remind`)).data, onSuccess: (d) => { qc.setQueryData(['customer', customerId, 'dues'], d); qc.invalidateQueries({ queryKey: ['dues', 'everyone'] }); } });
}
export function useStopDues(customerId) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (on) => (await api.put(`/loyalty/customers/${customerId}/dues/stop`, { on })).data, onSuccess: (d) => qc.setQueryData(['customer', customerId, 'dues'], d) });
}

export const useReferral = (customerId) => useQuery({ queryKey: ['customer', customerId, 'referral'], queryFn: async () => (await api.get(`/loyalty/customers/${customerId}/referral`)).data, enabled: !!customerId });
export function useMakeCode(customerId) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async () => (await api.post(`/loyalty/customers/${customerId}/referral/code`)).data, onSuccess: () => qc.invalidateQueries({ queryKey: ['customer', customerId, 'referral'] }) });
}
export const lookupCode = async (code) => (await api.get(`/loyalty/referral-codes/${encodeURIComponent(code)}`)).data;
export function useUseCode(customerId) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (code) => (await api.post('/loyalty/referrals', { friendId: customerId, code })).data, onSuccess: (d) => qc.setQueryData(['customer', customerId, 'referral'], d) });
}

export const usePickChoices = (customerId, params, enabled) => useQuery({ queryKey: ['customer', customerId, 'picks', params], queryFn: async () => (await api.get(`/loyalty/customers/${customerId}/picks/choices`, { params })).data, enabled: !!customerId && enabled, retry: false });
/** What they saved (hearts), in the shop or online: Inventory's, through CRM (15 Dec). Hidden until Inventory has it. */
export const useSavedPieces = (customerId) => useQuery({ queryKey: ['customer', customerId, 'saved-pieces'], queryFn: async () => (await api.get(`/customers/${customerId}/saved-pieces`)).data, enabled: !!customerId, retry: false, staleTime: 60_000 });
export const usePicksSent = (customerId) => useQuery({ queryKey: ['customer', customerId, 'picks-sent'], queryFn: async () => (await api.get(`/loyalty/customers/${customerId}/picks`)).data, enabled: !!customerId });
export function useSendPicks(customerId) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (variantIds) => (await api.post(`/loyalty/customers/${customerId}/picks`, { variantIds })).data, onSuccess: () => { qc.invalidateQueries({ queryKey: ['customer', customerId, 'picks-sent'] }); qc.invalidateQueries({ queryKey: ['lead'] }); qc.invalidateQueries({ queryKey: ['leads'] }); } });
}

const setting = (key) => ({
  use: (enabled = true) => useQuery({ queryKey: ['shop', key], queryFn: async () => (await api.get(`/shop/${key}`)).data, enabled }),
  useSave: () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: async (body) => (await api.put(`/shop/${key}`, body)).data, onSuccess: (d) => qc.setQueryData(['shop', key], d) });
  }
});
export const parcelSetting = setting('parcel');
export const duesSetting = setting('dues');
export const referralSetting = setting('referral');
/** Bag reminders and kept-order reminders (approved 7 Dec). */
export const bagSetting = setting('bags');
export const keptSetting = setting('kept');
/** The email back-up for the main messages (approved 15 Dec). */
export const emailSetting = setting('email');

export const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const rupeesFromPaise = (p) => rupees((p ?? 0) / 100);
