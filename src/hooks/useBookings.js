import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { daysAgo } from '../utils/dates.js';

/**
 * A boutique's appointments and leads (the mockup approved 20 Nov). Only a shop that uses Boutique has them: the
 * answers say `using: false` otherwise, and every screen stays hidden. Every change refreshes the diary, the leads and
 * the customer's page together.
 */
export function useAppointments(params, enabled = true) {
  return useQuery({ queryKey: ['appointments', params], queryFn: async () => (await api.get('/appointments', { params })).data, enabled, refetchInterval: 60_000 });
}
export function useCustomerAppointments(customerId, enabled = true) {
  return useQuery({ queryKey: ['customer', customerId, 'appointments'], queryFn: async () => (await api.get(`/customers/${customerId}/appointments`)).data, enabled: !!customerId && enabled });
}
export function useLeads(show, enabled = true) {
  // "visits" is a view across stages: everyone with a visit booked from today on.
  const params = show === 'visits' ? { show: 'all', view: 'visits' } : { show };
  return useQuery({ queryKey: ['leads', show], queryFn: async () => (await api.get('/leads', { params })).data, enabled, refetchInterval: 60_000 });
}
export function useLead(id) {
  return useQuery({ queryKey: ['lead', id], queryFn: async () => (await api.get(`/leads/${id}`)).data, enabled: !!id });
}

function useFresh() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['appointments'] });
    qc.invalidateQueries({ queryKey: ['leads'] });
    qc.invalidateQueries({ queryKey: ['lead'] });
    qc.invalidateQueries({ queryKey: ['customer'] });
    qc.invalidateQueries({ queryKey: ['ezy'] }); // answered, taken off or changed: what Ezy had waiting may be old
  };
}
export function useBook() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async (body) => (await api.post('/appointments', body)).data, onSuccess: fresh });
}
export function useChangeAppointment() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async ({ id, ...body }) => (await api.patch(`/appointments/${id}`, body)).data, onSuccess: fresh });
}
export function useReminderSetting() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async (reminders) => (await api.put('/appointments/settings', { reminders })).data, onSuccess: fresh });
}
export function useAddLead() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async (body) => (await api.post('/leads', body)).data, onSuccess: fresh });
}
export function useChangeLead() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async ({ id, ...body }) => (await api.patch(`/leads/${id}`, body)).data, onSuccess: fresh });
}
/** The inbox: { view?, show?, source?, q? }. */
export function useLeadInbox(params, enabled = true) {
  return useQuery({ queryKey: ['leads', 'inbox', params], queryFn: async () => (await api.get('/leads', { params })).data, enabled, refetchInterval: 30_000, placeholderData: (prev) => prev });
}
export function useLeadTeam(enabled = true) {
  return useQuery({ queryKey: ['leads', 'team'], queryFn: async () => (await api.get('/leads/team')).data, enabled, staleTime: 5 * 60_000 });
}
export function useTakeLead() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async (id) => (await api.post(`/leads/${id}/take`)).data, onSuccess: fresh });
}
/** Off the list (spam, or a mistake), and put back (21 Dec). Nothing is deleted. */
export function useRemoveLead() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async ({ id, reason }) => (await api.post(`/leads/${id}/remove`, { reason })).data, onSuccess: fresh });
}
export function useRestoreLead() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async (id) => (await api.post(`/leads/${id}/restore`)).data, onSuccess: fresh });
}
export function useLogCall() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async ({ id, ...body }) => (await api.post(`/leads/${id}/call`, body)).data, onSuccess: fresh });
}
export function useReadLead() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (id) => (await api.post(`/leads/${id}/read`)).data, onSuccess: () => qc.invalidateQueries({ queryKey: ['leads'] }) });
}
export const CALL_OUTCOMES = [
  { key: 'answered', label: 'Answered' }, { key: 'no-answer', label: 'No answer' }, { key: 'busy', label: 'Busy' },
  { key: 'call-back', label: 'Asked to call back' }, { key: 'wrong-number', label: 'Wrong number' }
];
export function useReplyLead() {
  const fresh = useFresh();
  return useMutation({ mutationFn: async ({ id, text, ref }) => (await api.post(`/leads/${id}/reply`, { text, ref })).data, onSuccess: fresh });
}

export const KINDS = [
  { key: 'visit', label: 'Store visit', minutes: 30 },
  { key: 'consultation', label: 'Consultation', minutes: 60 },
  { key: 'measurement', label: 'Measurement', minutes: 30 },
  { key: 'trial', label: 'Trial', minutes: 30 },
  { key: 'delivery', label: 'Delivery', minutes: 15 },
  { key: 'other', label: 'Other', minutes: 30 }
];
/** Where a lead came from: its badge (short) and the words for "where they asked" (long). */
export const SOURCES = [
  { key: 'whatsapp', label: 'WhatsApp', long: 'WhatsApp message' }, { key: 'instagram', label: 'Instagram', long: 'Instagram' },
  { key: 'facebook', label: 'Facebook', long: 'Facebook' }, { key: 'website', label: 'Website', long: 'Website' },
  { key: 'walk-in', label: 'Shop floor', long: 'Came to the shop' }, { key: 'counter', label: 'Counter', long: 'Asked at the counter' },
  { key: 'door', label: 'Door QR', long: 'Checked in at the door' }, { key: 'call', label: 'Call', long: 'Phone call' },
  { key: 'referral', label: 'Friend', long: 'A friend sent them' }, { key: 'campaign', label: 'Campaign', long: 'A campaign' },
  { key: 'boutique', label: 'Boutique', long: 'Boutique app' }, { key: 'other', label: 'Other', long: 'Somewhere else' }
];
/** Sources a person adds by hand (the others arrive by themselves). */
export const ADD_SOURCES = ['instagram', 'call', 'counter', 'website', 'facebook', 'referral', 'campaign', 'other'];
export const sourceWords = (k) => SOURCES.find(s => s.key === k)?.label ?? k;
export const sourceLong = (k) => SOURCES.find(s => s.key === k)?.long ?? k;
/** Why one is taken off the list, and what happens if they write again. */
export const REMOVE_REASONS = [
  { key: 'spam', label: 'Spam or a wrong number', then: 'More WhatsApp messages from this number will not open a lead again.' },
  { key: 'mistake', label: 'Added by mistake', then: 'If they ask for something, they come back as a lead.' }
];
export const LOST_REASONS = [
  { key: 'price', label: 'Price' }, { key: 'timing', label: 'Timing' }, { key: 'went-elsewhere', label: 'Went elsewhere' },
  { key: 'not-reachable', label: 'Could not reach them' }, { key: 'other', label: 'Something else' }
];

/** "11:00" / "4:30 pm" in the viewer's clock (the shop's, for staff at the shop). */
export const clock = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([AP])M$/i, (_, x) => ` ${x.toLowerCase()}m`);
export const dayName = (iso) => new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
/** "2026-11-21" for a Date, in the viewer's clock. */
export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)); };
export const howLong = (m) => (m >= 60 ? `${m / 60 === Math.floor(m / 60) ? m / 60 : (m / 60).toFixed(1)} hr` : `${m} min`);
export const ago = (iso, now = Date.now()) => {
  const mins = Math.round((now - Date.parse(iso)) / 60_000);
  if (mins < 60) return mins <= 1 ? 'just now' : `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.max(1, daysAgo(iso, now));
  return days === 1 ? 'yesterday' : `${days} days ago`;
};
export const STATUS_WORDS = { booked: 'Booked', confirmed: 'Confirmed', came: 'Came', missed: 'Missed', cancelled: 'Cancelled' };
