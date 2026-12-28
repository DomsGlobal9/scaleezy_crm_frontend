/** "12 Oct 2026", or "12 Oct" when it is this year: the day a customer was last here. */
export function formatDay(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(thisYear ? {} : { year: 'numeric' }) });
}

/**
 * How many days on the calendar from one moment to now: 6 in the evening on the 26th is 2 days before the afternoon of the
 * 28th, though not yet 48 hours. Counted in whole 24 hours it said "yesterday" (28 Dec). Below 0 for a day to come.
 */
export function daysAgo(iso, now = Date.now()) {
  const day = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  return Math.round((day(now) - day(iso)) / 86_400_000);
}

/** "today", "yesterday", "3 days ago", "2 months ago" -- how long since the last visit. */
export function since(iso, now = Date.now()) {
  if (!iso) return '';
  const days = daysAgo(iso, now);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.max(1, Math.floor(days / 365)); // 360 to 364 days: twelve months of 30, not yet 365
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

/** "just now", "5 min ago", "1 hr 20 min ago": how long since someone walked in (was on the At the door page). */
export function minutesAgo(iso, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60), r = m % 60;
  return `${h} hr${r ? ` ${r} min` : ''} ago`;
}
