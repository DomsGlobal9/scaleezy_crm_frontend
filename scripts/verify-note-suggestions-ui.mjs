/**
 * Follow-ups suggested from notes (approved 24 Dec), in a real browser: CRM (4008, started with AI_URL=http://127.0.0.1:4092),
 * the app (5176) and the stand-in AI (backend src/scripts/support/ai-stub.ts, 4092), on the LOCAL databases.
 *
 *   node scripts/verify-note-suggestions-ui.mjs
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP || 'http://localhost:5176';
const API = process.env.CRM_URL || 'http://localhost:4008';
const AI = 'http://127.0.0.1:4092';
const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'screenshots');
const backend = path.resolve(here, '..', '..', 'backend');
let passed = 0, failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)}`}`); if (ok) passed += 1; else failed += 1; };
const token = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const TOKEN = { owner: token('owner'), sales: token('sales') };
const api = async (method, p, body, who = 'owner') => { const r = await fetch(`${API}/api/v1${p}`, { method, headers: { Authorization: `Bearer ${TOKEN[who]}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, ...(await r.json()) }; };
const stub = (p, body) => fetch(`${AI}/_stub/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });

const day = (n) => { const t = new Date(Date.now() + 5.5 * 3600_000 + n * 86_400_000); return t.toISOString().slice(0, 10); };
const weekday = (d) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${d}T00:00:00Z`).getUTCDay()];
const SOON = weekday(day(3));

async function as(browser, who, viewport, touch = false) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  await ctx.addCookies([{ name: 'token', value: TOKEN[who], domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  page.on('pageerror', e => { check(`no page error (${e.message})`, false); });
  return { ctx, page };
}
/** Write a note on the page as staff do; on a phone the notes are a tab of their own. */
async function write(page, words) {
  const box = page.getByLabel('Write a note for the team');
  if (!(await box.count())) await page.getByRole('button', { name: 'New note' }).first().click();
  await box.fill(words);
  await page.getByRole('button', { name: 'Save note' }).click();
  await page.getByTestId('note').filter({ hasText: words }).first().waitFor({ timeout: 10000 });
}
const under = (page, words) => page.getByTestId('note').filter({ hasText: words }).getByTestId('note-suggestion');

async function main() {
  await stub('reset');
  const c = (await api('GET', '/customers?q=Lakshmi')).data;
  const customer = (c.customers ?? c.rows ?? c.items ?? c)[0];
  const url = `${APP}/customers/${customer.id}?tab=work`;
  const had = { notes: new Set((await api('GET', `/customers/${customer.id}/notes`)).data.map(n => n.id)), fu: new Set((await api('GET', `/customers/${customer.id}/followups`)).data.open.map(f => f.id)) };
  await api('PUT', '/shop/note-suggestions', { on: false });
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    // ── The owner's switch ──
    const o = await as(browser, 'owner', { width: 1280, height: 900 });
    await o.page.goto(`${APP}/settings`);
    await o.page.getByTestId('st-go-notes').click();
    const sw = o.page.getByTestId('notes-switch');
    await sw.waitFor();
    check('Settings has "Follow-ups from notes", off at the start', (await sw.getAttribute('aria-checked')) === 'false');
    check('"How it works" is there', (await o.page.getByTestId('notes-steps').count()) === 1);
    await sw.click();
    await o.page.waitForFunction(() => document.querySelector('[data-testid="notes-switch"]')?.getAttribute('aria-checked') === 'true');
    check('one tap switches it on', true);

    // ── A salesperson, on a phone: note, suggestion, follow-up, with no refresh ──
    const s = await as(browser, 'sales', { width: 390, height: 844 }, true);
    await s.page.goto(url);
    await stub('mode', { mode: 'slow', ms: 1200 });
    const N1 = `CHECK-ns1 wants a green silk saree under 8000, call ${SOON}`;
    await write(s.page, N1);
    check('phone: the note is saved while the model is still reading', (await under(s.page, N1).count()) === 0);
    await under(s.page, N1).waitFor({ timeout: 15000 });
    await stub('mode', { mode: 'normal' });
    const text = (await under(s.page, N1).innerText()).replace(/\s+/g, ' ');
    check('phone: the suggestion comes by itself, under its note', /Follow-up from this note\? Green silk saree, up to ₹8,000/.test(text) && text.includes(`${weekday(day(3)).slice(0, 3)} ${Number(day(3).slice(8))}`) && /for you/.test(text), text);
    await s.page.getByRole('button', { name: 'Close' }).first().click().catch(() => {});
    await under(s.page, N1).scrollIntoViewIfNeeded();
    await s.page.screenshot({ path: path.join(shots, 'ns-phone.png') });
    await under(s.page, N1).getByTestId('ns-add').click();
    const tag = s.page.getByTestId('followup').filter({ hasText: 'Green silk saree, up to ₹8,000' });
    await tag.first().waitFor({ timeout: 10000 });
    await under(s.page, N1).waitFor({ state: 'detached', timeout: 10000 });
    check('phone: Add follow-up makes a follow-up, and the suggestion goes', true);

    // ── Change first ──
    const N2 = 'CHECK-ns2 blue lehenga, call tomorrow';
    await write(s.page, N2);
    await under(s.page, N2).waitFor({ timeout: 15000 });
    check('tomorrow is said as Tomorrow', /Tomorrow, /.test(await under(s.page, N2).innerText()));
    await under(s.page, N2).getByTestId('ns-change').click();
    const form = s.page.getByTestId('ns-form');
    await form.waitFor();
    check('Change: the usual box, filled in', (await form.locator('textarea').inputValue()) === 'Blue lehenga' && (await form.getByRole('radio', { name: 'Tomorrow' }).getAttribute('aria-checked')) === 'true' && (await under(s.page, N2).count()) === 0, await form.locator('textarea').inputValue());
    await s.page.screenshot({ path: path.join(shots, 'ns-change-phone.png') });
    await form.getByRole('button', { name: 'Close' }).click();
    await under(s.page, N2).waitFor();
    check('closing it adds nothing, and the suggestion is back', (await s.page.getByTestId('followup').filter({ hasText: 'Blue lehenga' }).count()) === 0);
    await under(s.page, N2).getByTestId('ns-change').click();
    await form.locator('textarea').fill('Blue lehenga, size M');
    await form.getByRole('radio', { name: 'In a week' }).click();
    await form.getByRole('button', { name: 'Save follow-up' }).click();
    await s.page.getByTestId('followup').filter({ hasText: 'Blue lehenga, size M' }).first().waitFor({ timeout: 10000 });
    await form.waitFor({ state: 'detached' });
    check('...changed and added in their words', true);

    // ── No, thanks; no day; somebody else first ──
    const N3 = 'CHECK-ns3 red kurta, call tomorrow';
    await write(s.page, N3); await under(s.page, N3).waitFor({ timeout: 15000 });
    await under(s.page, N3).getByTestId('ns-no').click();
    await under(s.page, N3).waitFor({ state: 'detached', timeout: 10000 });
    check('No, thanks: gone, the note stays', (await s.page.getByTestId('note').filter({ hasText: N3 }).count()) === 1);
    const N4 = 'CHECK-ns4 did not like the price';
    await write(s.page, N4); await s.page.waitForTimeout(1200);
    check('a note with no day: nothing is asked', (await under(s.page, N4).count()) === 0);
    const N5 = 'CHECK-ns5 white shirt, call tomorrow';
    await write(s.page, N5); await under(s.page, N5).waitFor({ timeout: 15000 });
    await o.page.goto(url); await under(o.page, N5).waitFor({ timeout: 15000 });
    check('the owner sees who it is for', !/for you/.test(await under(o.page, N5).innerText()) && /, for /.test(await under(o.page, N5).innerText()), await under(o.page, N5).innerText());
    await under(o.page, N5).scrollIntoViewIfNeeded();
    await o.page.screenshot({ path: path.join(shots, 'ns-laptop.png') });
    const sid = (await api('GET', `/customers/${customer.id}/notes`)).data.find(n => n.body === N5).suggestion.id;
    // Decided elsewhere, on a screen that has not heard yet.
    await s.page.route('**/api/v1/live', r => r.abort()); await s.page.route(`**/customers/${customer.id}/notes`, r => r.abort());
    await api('POST', `/note-suggestions/${sid}/add`);
    if (await under(s.page, N5).count()) {
      await under(s.page, N5).getByTestId('ns-add').click();
      check('somebody else added it first: said plainly, not twice', await s.page.getByText(/already added this follow-up/).first().waitFor({ timeout: 8000 }).then(() => true, () => false));
    } else check('somebody else added it first: it goes from this screen by itself', true);
    check('...one follow-up only', (await api('GET', `/customers/${customer.id}/followups`)).data.open.filter(f => f.body === 'White shirt').length === 1);
    await s.page.unroute(`**/customers/${customer.id}/notes`);

    // ── Every size ──
    const N6 = `CHECK-ns6 wants a green silk saree under 8000, call ${SOON}`;
    await api('POST', `/customers/${customer.id}/notes`, { body: N6 });
    // Phones: 44 px, the owner's rule. A tablet's are as tall as all of CRM's there (36).
    for (const [name, w, h, touch] of [['small phone', 320, 640, true], ['phone', 390, 844, true], ['phone sideways', 844, 390, true], ['tablet', 768, 1024, true], ['laptop', 1366, 768, false]]) {
      const v = await as(browser, 'owner', { width: w, height: h }, touch);
      await v.page.goto(url); const box = under(v.page, N6); await box.waitFor({ timeout: 15000 }); await box.scrollIntoViewIfNeeded();
      const m = await box.evaluate(el => ({ wide: document.documentElement.scrollWidth > innerWidth, out: el.scrollWidth > el.clientWidth, buttons: [...el.querySelectorAll('button')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), r.right <= el.getBoundingClientRect().right]; }) }));
      check(`${name}: it fits, and every button is in reach${touch ? ' of a finger' : ''}`, !m.wide && !m.out && m.buttons.every(b => b[2] && (!touch || b[1] >= (name === 'tablet' ? 36 : 44))), m);
      await v.page.screenshot({ path: path.join(shots, `ns-${name.replace(/ /g, '-')}.png`) });
      await v.ctx.close();
    }

    // ── The counts, the languages, off again, and a shop where it is not set up ──
    await o.page.goto(`${APP}/settings?section=notes`);
    const counts = await o.page.getByTestId('notes-counts').innerText();
    const n = counts.match(/(\d+) suggested, (\d+) added as they were, (\d+) changed first, (\d+) not used(?:, (\d+) waiting)?/)?.slice(1).map(x => Number(x ?? 0));
    check('the owner sees how many were used, and they add up', !!n && n[0] === n[1] + n[2] + n[3] + n[4] && n[2] >= 1, counts);
    await o.page.screenshot({ path: path.join(shots, 'ns-settings.png') });
    const first = new Set();
    for (const l of ['en', 'hi', 'te', 'ta', 'kn']) { await o.page.evaluate(x => localStorage.setItem('scaleezy_help_lang', x), l); await o.page.reload(); const b = o.page.getByTestId('notes-steps'); await b.waitFor(); await o.page.waitForTimeout(400); if (await b.getByRole('button').count() && !(await b.locator('li').count())) await b.getByRole('button').first().click(); await o.page.waitForTimeout(500); first.add((await o.page.locator('body').innerText()).match(/(Write notes as you do now|नोट वैसे ही लिखें|ఇప్పుడు రాసినట్లే|இப்போது எழுதுவது|ಈಗ ಬರೆಯುವಂತೆಯೇ)/)?.[0]); }
    check('"How it works" in all five languages', first.size === 5 && !first.has(undefined), [...first]);
    await o.page.evaluate(() => localStorage.removeItem('scaleezy_help_lang')); await o.page.reload();
    await o.page.getByTestId('notes-switch').click();
    await o.page.waitForFunction(() => document.querySelector('[data-testid="notes-switch"]')?.getAttribute('aria-checked') === 'false');
    await o.page.goto(url); await o.page.getByTestId('note').filter({ hasText: N6 }).waitFor();
    check('switched off: notes as before, no suggestions', (await o.page.getByTestId('note-suggestion').count()) === 0);
    await o.page.route('**/shop/note-suggestions', r => r.fulfill({ json: { success: true, data: { available: false, on: false, counts: { suggested: 0, added: 0, changed: 0, notUsed: 0, waiting: 0 } } } }));
    await o.page.goto(`${APP}/settings`); await o.page.getByTestId('st-go-prices').waitFor(); await o.page.waitForTimeout(800);
    check('where no model is set up, Settings does not offer it', (await o.page.getByTestId('st-go-notes').count()) === 0);
  } finally {
    await browser.close();
    await stub('reset');
    await api('PUT', '/shop/note-suggestions', { on: false });
    for (const f of (await api('GET', `/customers/${customer.id}/followups`)).data.open) if (!had.fu.has(f.id)) await api('DELETE', `/followups/${f.id}`);
    for (const x of (await api('GET', `/customers/${customer.id}/notes`)).data) if (!had.notes.has(x.id) && x.body.startsWith('CHECK-ns')) await api('DELETE', `/notes/${x.id}`);
  }
}
main().catch(e => { console.error(String(e.message).slice(0, 700)); failed += 1; }).finally(() => { console.log(`\nRESULT: ${passed} passed | ${failed} failed`); process.exit(failed ? 1 : 0); });
