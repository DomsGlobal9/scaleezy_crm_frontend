/** Days are counted by the calendar: "today", "yesterday", "2 days ago". Run by itself in several time zones. No servers. */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

if (!process.env.DAYS_IN) {
  for (const TZ of ['Asia/Kolkata', 'UTC', 'America/New_York', 'Europe/London', 'Pacific/Auckland']) {
    process.stdout.write(execFileSync(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, TZ, DAYS_IN: TZ }, encoding: 'utf8' }));
  }
  console.log('RESULT: all passed'); process.exit(0);
}
const { since, daysAgo } = await import('../src/utils/dates.js');
// ago() lives beside hooks that need a browser: its own lines are taken from the file and run here.
const src = readFileSync(new URL('../src/hooks/useBookings.js', import.meta.url), 'utf8'), at = src.indexOf('export const ago ');
const ago = new Function('daysAgo', `${src.slice(at, src.indexOf('\n};', at) + 3).replace('export ', '')} return ago;`)(daysAgo);
let n = 0; const is = (name, got, want) => { n += 1; if (got !== want) { console.log(`FAIL  ${process.env.DAYS_IN}  ${name}: "${got}", should be "${want}"`); process.exit(1); } };
const t = (y, mo, d, h = 12, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime(), iso = (x) => new Date(x).toISOString();
const now = t(2026, 12, 28, 15, 45);
is('the one that was seen: 26 Dec evening on 28 Dec', since(iso(t(2026, 12, 26, 18)), now), '2 days ago');
is('late last night is yesterday', since(iso(t(2026, 12, 27, 23, 59)), now), 'yesterday');
is('just after midnight is today', since(iso(t(2026, 12, 28, 0, 1)), now), 'today');
is('later today is today', since(iso(t(2026, 12, 28, 20)), now), 'today');
for (const h of [0, 6, 12, 18, 23]) for (const m of [0, 6, 12, 18, 23]) for (let d = 0; d < 29; d += 1) {
  const from = t(2026, 12, 28 - d, h, 30), to = t(2026, 12, 28, m, 45);
  is(`${d} days, from ${h}:30 to ${m}:45`, since(iso(from), to), d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`);
}
is('over a month end', since(iso(t(2026, 2, 28, 20)), t(2026, 3, 1, 9)), 'yesterday');
is('over a leap day', since(iso(t(2028, 2, 28, 20)), t(2028, 3, 1, 9)), '2 days ago');
is('over the new year', since(iso(t(2026, 12, 31, 23)), t(2027, 1, 1, 1)), 'yesterday');
for (let d = 1; d < 800; d += 1) is(`${d} days counted, over the clock changes too`, daysAgo(iso(t(2026, 12, 28 - d, 23)), t(2026, 12, 28, 1)), d);
for (let d = 30; d < 1500; d += 1) if (/^0|NaN|undefined/.test(since(iso(t(2026, 12, 28 - d)), now))) is(`${d} days`, since(iso(t(2026, 12, 28 - d)), now), 'never 0');
is('30 days', since(iso(t(2026, 11, 28)), now), '1 month ago'); is('362 days', since(iso(t(2026, 12, 28 - 362)), now), '1 year ago'); is('two years', since(iso(t(2024, 12, 20)), now), '2 years ago');
is('a lead: minutes', ago(iso(now - 5 * 60_000), now), '5 minutes ago'); is('a lead: hours', ago(iso(now - 5 * 3600_000), now), '5 hours ago');
is('a lead: 26 Dec evening', ago(iso(t(2026, 12, 26, 18)), now), '2 days ago'); is('a lead: 26 hours', ago(iso(now - 26 * 3600_000), now), 'yesterday');
is('a lead: three days ago in the morning', ago(iso(t(2026, 12, 25, 8)), t(2026, 12, 28, 21)), '3 days ago');
is('nothing given', since(null), '');
console.log(`PASS  ${process.env.DAYS_IN}: ${n} checks`);
