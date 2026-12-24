/**
 * A customer in short (approved 24 Dec), in a real browser: CRM (4008, started with AI_URL=http://127.0.0.1:4092), the
 * app (5176) and the stand-in AI (backend src/scripts/support/ai-stub.ts, 4092), on the LOCAL databases.
 *
 *   node scripts/verify-customer-short-ui.mjs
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
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 500)}`}`); if (ok) passed += 1; else failed += 1; };
const token = (who) => execFileSync('npm', ['run', '--silent', 'login:test', '--', who], { cwd: backend, encoding: 'utf8', shell: true }).trim();
const TOKEN = { owner: token('owner'), sales: token('sales') };
const api = async (method, p, body, who = 'owner') => { const r = await fetch(`${API}/api/v1${p}`, { method, headers: { Authorization: `Bearer ${TOKEN[who]}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return r.json(); };
const stub = (p, body) => fetch(`${AI}/_stub/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
const wait = (ms) => new Promise(r => setTimeout(r, ms));

async function as(browser, who, viewport, touch = false) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  await ctx.addCookies([{ name: 'token', value: TOKEN[who], domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage();
  page.on('pageerror', e => { check(`no page error (${e.message})`, false); });
  return { ctx, page };
}
const SIZES = [['phone-small', 320, 640, true], ['phone', 390, 844, true], ['phone-side', 844, 390, true], ['tablet', 768, 1024, true], ['laptop', 1366, 900, false]];

async function main() {
  await stub('reset');
  const list = (await api('GET', '/customers?q=Lakshmi')).data;
  const customer = (list.customers ?? list.rows ?? list.items ?? list)[0];
  const id = customer.id, url = `${APP}/customers/${id}`;
  const notesOf = async () => (await api('GET', `/customers/${id}/notes`)).data;
  const had = { notes: new Set((await notesOf()).map(n => n.id)), fu: new Set((await api('GET', `/customers/${id}/followups`)).data.open.map(f => f.id)) };
  const waitBrief = async (ok) => { for (let i = 0; i < 40; i++) { const b = (await api('GET', `/customers/${id}/brief`)).data; if (ok(b)) return b; await wait(250); } return (await api('GET', `/customers/${id}/brief`)).data; };
  await api('PUT', '/shop/customer-summary', { on: false });
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try {
    // ── Off, and the owner's switch ──
    const o = await as(browser, 'owner', { width: 1366, height: 900 });
    await o.page.goto(url); await o.page.getByTestId('numbers').waitFor();
    check('off: the page is as it was (visits line, no card)', (await o.page.getByTestId('short').count()) === 0 && (await o.page.getByTestId('visits-line').count()) === 1);
    await o.page.goto(`${APP}/settings`); await o.page.getByTestId('st-go-summary').click();
    const sw = o.page.getByTestId('summary-switch'); await sw.waitFor();
    check('the switch starts off, with how it works', (await sw.getAttribute('aria-checked')) === 'false' && (await o.page.getByTestId('summary-steps').count()) === 1);
    await sw.click(); await o.page.waitForFunction(() => document.querySelector('[data-testid="summary-switch"]')?.getAttribute('aria-checked') === 'true');
    await o.page.screenshot({ path: path.join(shots, 'short-settings.png') });
    const s = await as(browser, 'sales', { width: 1366, height: 900 });
    await s.page.goto(`${APP}/settings?section=summary`); await wait(1200);
    check('staff have no such setting', (await s.page.getByTestId('summary-switch').count()) === 0);

    // ── On, and something written while the page is open ──
    await o.page.goto(url); await o.page.getByTestId('short').waitFor();
    check('on: the card, straight after the name', await o.page.evaluate(() => document.querySelector('[data-testid="profile"]').nextElementSibling?.dataset.testid === 'short'));
    check('...and not the visits line or a warning card as well', (await o.page.getByTestId('visits-line').count()) === 0 && (await o.page.getByTestId('unhappy').count()) === 0);
    check('in CRM\'s own words, from the bills', /^(Buys|Likes|New customer|Has not|Comes|Came)/.test(await o.page.getByTestId('short-words').innerText()), await o.page.getByTestId('short-words').innerText());
    await api('POST', `/customers/${id}/notes`, { body: 'Wants a green silk saree for her sister\'s wedding' }, 'sales');
    await o.page.getByTestId('short-want').waitFor({ timeout: 15000 });
    const words = await o.page.getByTestId('short-words').innerText();
    check('a note written elsewhere: the card changes by itself', /Wants a green silk saree for their sister's wedding\.$/.test(words), words);
    check('at most three things, and one white button on the card', (await o.page.locator('.gl-row').count()) <= 3 && (await o.page.locator('.gl .btn-primary').count()) === 1);
    check('...and none in the header', (await o.page.locator('[data-testid="profile"] .btn-primary').count()) === 0);
    await o.page.getByTestId('short-from').locator('summary').click();
    const src = await o.page.getByTestId('short-from').innerText();
    check('one tap shows where it came from', /^From .*note/.test(src) && src.includes('Wants a green silk saree for her sister\'s wedding') && /Bills/.test(src), src);
    await o.page.screenshot({ path: path.join(shots, 'short-laptop-open.png') });

    // ── Each device ──
    for (const [name, width, height, touch] of SIZES) {
      const d = await as(browser, 'sales', { width, height }, touch);
      await d.page.goto(url); await d.page.getByTestId('short-want').or(d.page.getByTestId('short-more')).first().waitFor(); await wait(400);
      const m = await d.page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect();
        const card = document.querySelector('.gl'), cut = [...card.querySelectorAll('button, b, span, summary, p')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.innerText.slice(0, 40));
        const small = [...document.querySelectorAll('.gl button, .gl summary, .ph-acts > *, .ph-more summary')].filter(e => e.offsetParent && box(e).height < 43.5).map(e => `${e.innerText || e.title} ${Math.round(box(e).height)}`);
        // Nothing inside a card may stick out of it (the page itself hides that).
        const out = [document.querySelector('[data-testid="profile"]'), card].flatMap(c => [...c.querySelectorAll('*')].filter(e => e.offsetParent && box(e).right > box(c).right - 8).map(e => e.innerText?.slice(0, 30) || e.tagName));
        return { out, wide: document.documentElement.scrollWidth - innerWidth, cut, small, doBottom: box(card.querySelector('.gl-do') ?? card).bottom + scrollY, cols: getComputedStyle(card).gridTemplateColumns.split(' ').length };
      });
      check(`${name}: nothing off the side, nothing cut`, m.wide <= 0 && !m.cut.length && !m.out.length, m);
      check(`${name}: ${width > 1024 ? 'side by side' : 'one under the other'}`, m.cols === (width > 1024 ? 2 : 1), m.cols);
      if (touch && (width <= 640 || height <= 500)) check(`${name}: everything a finger presses is 44 px`, !m.small.length, m.small);
      if (width <= 640) {
        check(`${name}: header is the name, two buttons and three numbers; the rest folded`, (await d.page.getByTestId('call-one').count()) === 1 && !(await d.page.getByTestId('consent').isVisible()));
        if (name === 'phone') check('phone: the first thing to do is on the first screen', m.doBottom <= height, m.doBottom);
        await d.page.screenshot({ path: path.join(shots, `short-${name}.png`) });
        await d.page.getByTestId('head-more').locator('summary').click();
        check(`${name}: one tap shows the number and the offers answer`, await d.page.getByTestId('consent').isVisible());
        if (await d.page.getByTestId('short-more').count()) await d.page.getByTestId('short-more').click();
        await d.page.screenshot({ path: path.join(shots, `short-${name}-open.png`), fullPage: true });
      } else await d.page.screenshot({ path: path.join(shots, `short-${name}.png`) });
      await d.ctx.close();
    }

    // ── Doing something ──
    const row = (t) => o.page.getByTestId(`short-${t}`);
    await o.page.goto(url); await row('want').waitFor();
    await row('want').getByTestId('short-do').click();
    await o.page.getByTestId('short-done').waitFor();
    check('Add follow-up: the row says so, with Undo', /Follow-up added for tomorrow/.test(await o.page.getByTestId('short-done').innerText()) && (await o.page.getByTestId('short-undo').count()) === 1);
    const open = (await api('GET', `/customers/${id}/followups`)).data.open.filter(f => !had.fu.has(f.id));
    check('...and it is a real follow-up', open.length === 1 && open[0].body === 'Green silk saree, as they asked', open);
    await wait(800); await o.page.screenshot({ path: path.join(shots, 'short-done.png') });
    await o.page.getByTestId('short-undo').click(); await row('want').waitFor();
    check('Undo: the row is back and the follow-up is gone', (await api('GET', `/customers/${id}/followups`)).data.open.filter(f => !had.fu.has(f.id)).length === 0);
    await row('want').getByTestId('short-later').click(); await o.page.getByTestId('short-done').waitFor();
    check('Not now: put away, with Undo', /Put away/.test(await o.page.getByTestId('short-done').innerText()));
    await o.page.getByTestId('short-undo').click(); await row('want').waitFor();
    await row('want').getByTestId('short-later').click(); await o.page.getByTestId('short-done').waitFor();
    await o.page.reload(); await o.page.getByTestId('short').waitFor(); await wait(500);
    check('...and it stays away after opening the page again', (await row('want').count()) === 0);
    await o.page.getByTestId('short-from').locator('summary').click();
    await o.page.getByTestId('short-wrong').click();
    await o.page.waitForFunction(() => /wrote on .*“Wants a green silk saree for her sister/.test(document.querySelector('[data-testid="short-words"]')?.innerText ?? ''));
    check('Something is wrong here: those words go, the facts and the note itself stay', (await o.page.getByTestId('short-wrong').count()) === 0 && (await o.page.getByTestId('short-words').innerText()).length > 5);

    // ── The AI no help (it being off is the server test's: CRM then waits 10 minutes, and so would the next run), and the card failing ──
    await stub('mode', { mode: 'nonsense' });
    await api('POST', `/customers/${id}/notes`, { body: 'Likes to come on quiet mornings' }, 'sales');
    await o.page.waitForFunction(() => /quiet mornings/.test(document.querySelector('[data-testid="short-words"]')?.innerText ?? ''), null, { timeout: 15000 });
    check('the AI no help: the note itself, with who and when', /wrote on \d+ \w+: “Likes to come on quiet mornings”$/.test(await o.page.getByTestId('short-words').innerText()), await o.page.getByTestId('short-words').innerText());
    await o.page.route('**/customers/*/brief', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false,"message":"x"}' }));
    await o.page.reload(); await o.page.getByTestId('visits-line').waitFor({ timeout: 15000 });
    check('the card cannot be loaded: the page is as it always was', (await o.page.getByTestId('short').count()) === 0);
    await o.page.unroute('**/customers/*/brief');
    await stub('reset');

    // ── The other buttons open their usual box first (the answer is made up here; nothing is sent) ──
    const picks = (await api('GET', `/loyalty/customers/${id}/picks/choices`)).data?.pieces ?? [];
    const made = { on: true, short: [{ t: 'Buys sarees.' }], understood: false, reading: false, from: { bills: 1, lastBill: null, said: [] }, todo: [
      { key: 'owed', about: '1', what: '₹10 is still owed', why: 'Reminded on 20 Dec.', action: null },
      { key: 'birthday', about: '2026-12-24', what: 'Wish them on their birthday', why: 'It is today.', action: 'message' },
      { key: 'picks', about: 'x', what: 'Show them 2 pieces they may like', why: 'Their colours.', action: 'picks', variantIds: picks.slice(0, 2).map(x => x.variantId) }] };
    await o.page.route('**/customers/*/brief', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: made }) }));
    await o.page.goto(url); await row('owed').waitFor();
    check('reminded lately: said, with no button to press', (await row('owed').locator('.gl-do').count()) === 0);
    await row('birthday').getByTestId('short-do').click();
    check('a birthday: the message is written, to change or send', /^Happy birthday, .+!/.test(await o.page.getByTestId('send-one').locator('textarea').inputValue()));
    await o.page.keyboard.press('Escape');
    if (picks.length) {
      const n = Math.min(2, picks.length);
      await row('picks').getByTestId('short-do').click();
      await o.page.waitForFunction(() => /^[1-9] of 6/.test(document.querySelector('[data-testid="picks-sheet"] header p')?.innerText ?? ''), null, { timeout: 10000 }).catch(() => undefined);
      check('Send picks: the pieces found come ticked, to change or send', new RegExp(`^${n} of 6`).test(await o.page.getByTestId('picks-sheet').locator('header p').innerText()), await o.page.getByTestId('picks-sheet').locator('header p').innerText());
      await o.page.keyboard.press('Escape');
    } else check('Send picks: the test shop has a piece to show', false, picks.length);
    await o.page.unroute('**/customers/*/brief');

    // ── How it works ──
    await o.page.goto(url); await o.page.getByTestId('short').waitFor();
    await o.page.getByTestId('page-help').first().click();
    check('How it works tells about the card', /In short/.test(await o.page.getByTestId('page-help-good').innerText()));
    await waitBrief(b => !b.reading);
    const got = (await api('GET', '/shop/customer-summary')).data;
    check('the owner sees how it is used', got.counts.later >= 1 && got.counts.wrong >= 1, got);
  } finally {
    await stub('reset');
    await browser.close();
    for (const n of await notesOf()) if (!had.notes.has(n.id)) await api('DELETE', `/notes/${n.id}`);
    for (const f of (await api('GET', `/customers/${id}/followups`)).data.open) if (!had.fu.has(f.id)) await api('DELETE', `/followups/${f.id}`);
    await api('PUT', '/shop/customer-summary', { on: false });
  }
}
main().catch(e => { failed += 1; console.error(e); }).finally(() => { console.log(`\nRESULT: ${passed} passed | ${failed} failed`); process.exit(failed ? 1 : 0); });
