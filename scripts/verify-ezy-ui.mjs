/**
 * Ezy, the AI helper (approved drawing mockups/ai-more.html, 24 Dec), in a real browser: CRM (4008, started with
 * AI_URL=http://127.0.0.1:4092), the app (5176), the stand-in AI (4092) and WhatsApp (4099), on the LOCAL databases.
 *
 *   node scripts/verify-ezy-ui.mjs            what it does, on a laptop and a phone
 *   node scripts/verify-ezy-ui.mjs sizes      every place it stands, on seven sizes: nothing covered, cut or too small
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP || 'http://localhost:5176', API = process.env.CRM_URL || 'http://localhost:4008', AI = 'http://127.0.0.1:4092';
const here = path.dirname(fileURLToPath(import.meta.url)), shots = path.join(here, 'screenshots'), backend = path.resolve(here, '..', '..', 'backend');
const sizesOnly = process.argv[2] === 'sizes';
let passed = 0, failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 600)}`}`); if (ok) passed += 1; else failed += 1; };
const run = (cmd, args) => execFileSync(cmd, args, { cwd: backend, encoding: 'utf8', shell: true }).trim();
const people = (...a) => run('npx', ['ts-node', '--transpile-only', 'src/scripts/support/ezy-ui-fixture.ts', ...a]);
const TOKEN = Object.fromEntries(['owner', 'sales'].map(w => [w, run('npm', ['run', '--silent', 'login:test', '--', w])]));
const api = async (method, p, body, who = 'owner') => { const r = await fetch(`${API}/api/v1${p}`, { method, headers: { Authorization: `Bearer ${TOKEN[who]}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, ...(await r.json()) }; };
const stub = (p, body) => fetch(`${AI}/_stub/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function as(browser, who, width, height, touch = false, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, ...extra });
  await ctx.addCookies([{ name: 'token', value: TOKEN[who], domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  const page = await ctx.newPage(); page.setDefaultTimeout(15_000); page.setDefaultNavigationTimeout(45_000);
  page.on('pageerror', e => check(`no page error (${e.message})`, false));
  return { ctx, page };
}
const shot = (page, name, o) => page.screenshot({ path: path.join(shots, `ezy-${name}.png`), ...o });
const mood = (loc) => loc.locator('canvas').first().getAttribute('data-ezy');
/** Drawn, not an empty square. */
const drawn = (loc) => loc.locator('canvas').first().evaluate(async c => { for (let i = 0; i < 40; i++) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let j = 3; j < d.length; j += 4) if (d[j] > 200) n++; if (n > d.length / 4 * 0.1) return true; await new Promise(r => setTimeout(r, 100)); } return false; });

async function does(browser, P) {
  const SHOP_NAME = (await api('GET', '/messages/overview')).data.shopName; check('the shop has a real name here', !!SHOP_NAME, SHOP_NAME);
  // ── The page and the switches ──
  const o = await as(browser, 'owner', 1366, 900), p = o.page;
  await p.goto(`${APP}/settings`); await p.getByTestId('st-go-ezy').waitFor();
  check('Settings has one line for it, not two', (await p.getByTestId('st-go-ezy').count()) === 1 && !(await p.getByTestId('st-go-notes').count()) && !(await p.getByTestId('st-go-summary').count()));
  await p.getByTestId('st-go-ezy').click(); await p.waitForURL('**/ezy');
  await p.goto(`${APP}/settings?section=notes`); await p.waitForURL('**/ezy');
  check('an old link to the notes setting opens it too', true);
  await p.getByTestId('ezy-switches').waitFor();
  check('all six switches, off; Ezy sleeps', (await p.getByRole('switch').count()) === 6 && (await p.locator('[role=switch][aria-checked=true]').count()) === 0 && (await mood(p.getByTestId('ezy-hero'))) === 'sleep');
  check('Ezy is drawn', await drawn(p.getByTestId('ezy-hero')));
  await p.getByTestId('leads-switch').click(); await p.locator('[data-testid=leads-switch][aria-checked=true]').waitFor();
  check('one switch: only that one on, and Ezy jumps', (await p.locator('[role=switch][aria-checked=true]').count()) === 1 && (await mood(p.getByTestId('ezy-hero'))) === 'done');
  await p.getByTestId('ezy-all').click(); await p.waitForFunction(() => document.querySelectorAll('[role=switch][aria-checked=true]').length === 6);
  check('Turn all on: all six, and the button turns to Turn all off', (await p.getByTestId('ezy-all').innerText()) === 'Turn all off');
  // The two that CRM made ready in the background.
  await api('GET', `/ezy/leads/${P.lead}`); await api('GET', '/ezy/reviews');
  await p.locator('[data-testid=ezy-item][data-kind=lead]').filter({ hasText: 'Kavya Ezycheck' }).waitFor({ timeout: 40_000 });
  await p.locator('[data-testid=ezy-item][data-kind=review]').filter({ hasText: 'Divya Ezycheck' }).first().waitFor({ timeout: 40_000 });
  check('what is ready comes by itself, with no refresh', true);
  // All three (one lead, two reviews) before counting.
  await p.locator('[data-testid=ezy-item]').nth(2).waitFor({ timeout: 40_000 }); const n = await p.getByTestId('ezy-item').count();
  await p.waitForFunction(() => document.querySelector('[data-testid=ezy-hero]').dataset.mood === 'ready', null, { timeout: 9000 });
  check('it says how many, and so does the menu', (await p.getByTestId('ezy-hero').innerText()).includes(`Ezy has ${n} thing`) && (await p.getByTestId('nav-ezy').innerText()).includes(String(n)), [n, await p.getByTestId('ezy-hero').innerText(), await p.getByTestId('nav-ezy').innerText()]);
  await shot(p, 'page-laptop');
  // Tapped: a full turn. Every picture of it is seen, its back too (no dark eyes or apron pocket in the middle of the turn), then back to the card.
  const cv = p.getByTestId('ezy-hero').locator('canvas');
  const seen = cv.evaluate(() => new Promise(done => { const out = new Set(), t0 = performance.now(); const look = () => { const c = document.querySelector('[data-testid=ezy-hero] canvas'); if (c?.dataset.ezy === 'done') out.add(+c.dataset.frame); if (performance.now() - t0 > 4500) done([...out]); else requestAnimationFrame(look); }; look(); }));
  await cv.click(); const f = await seen;
  check('tapped on its own page: it turns all the way round', f.length >= 30 && f.includes(16) && Math.max(...f) >= 38, f);
  check('...and goes back to what it was doing', (await mood(p.getByTestId('ezy-hero'))) === 'ready');
  for (const l of ['hi', 'te', 'ta', 'kn', 'en']) { await p.evaluate(x => localStorage.setItem('scaleezy_help_lang', x), l); await p.reload(); await p.getByTestId('page-help').click(); await wait(500); const t = await p.getByTestId('page-help-body').innerText(); check(`How it works, ${l}`, l === 'en' ? /It prepares, you decide/.test(t) : !/It prepares/.test(t) && t.length > 200, t.slice(0, 80)); await p.keyboard.press('Escape'); }

  // ── A lead ──
  await p.locator('[data-testid=ezy-item][data-kind=lead]').filter({ hasText: 'Kavya Ezycheck' }).getByRole('link').click();
  const box = p.getByTestId('ezy-lead'); await box.getByTestId('ezy-use').waitFor();
  const words = await box.getByTestId('ezy-words').innerText();
  check('the lead opens with a reply ready, and its gap', /green kanchi saree/.test(words) && /\[open or closed\?\]/.test(words) && /We \[have or do not have\?\] it\./.test(words) && (await mood(box)) === 'ready', words);
  const side = p.locator('.lp-side'), field = (l) => side.locator('label.lp-field').filter({ hasText: l }).locator('input');
  check('the reply begins with the customer\'s name; no {name} or {shop} to be seen', /^Hi Kavya! /.test(words) && !/[{}]/.test(await box.innerText()), words);
  check('What they want is filled in from their words, not saved', (await field('Budget').inputValue()) === '₹15,000' && /wedding/.test(await field('Occasion').inputValue()) && (await p.getByTestId('ezy-filled').count()) === 1 && !(await api('GET', `/leads/${P.lead}`)).data.lead.interest?.budget);
  check('nothing is in the reply box by itself', (await p.getByTestId('lead-text').inputValue()) === '' && await p.getByTestId('lead-send').isDisabled());
  check('laptop: the reply box and Send are in view under it', await p.evaluate(() => { const lp = document.querySelector('.lp').getBoundingClientRect(); return ['lead-text', 'lead-send', 'ezy-use'].every(t => { const r = document.querySelector(`[data-testid=${t}]`).getBoundingClientRect(); return r.top >= lp.top && r.bottom <= Math.min(lp.bottom, innerHeight); }); }));
  await shot(p, 'lead-laptop');
  await p.getByTestId('lead-text').fill('Hello Kavya.');
  await box.getByTestId('ezy-use').click();
  check('Use this: after what was typed; Ezy jumps', (await p.getByTestId('lead-text').inputValue()) === `Hello Kavya. ${words}` && (await mood(box)) === 'done');
  check('Send waits for the gap, and says so', await p.getByTestId('lead-send').isDisabled() && /\[open or closed\?\]/.test(await p.getByTestId('ezy-gap').innerText()));
  await wait(1200); await p.reload(); await box.getByTestId('ezy-use').waitFor();
  check('used but not sent, and the page opened again: the reply is still offered', (await box.getByTestId('ezy-words').innerText()) === words && (await p.getByTestId('lead-text').inputValue()) === '');
  await p.getByTestId('lead-text').fill(words);
  check('...also after opening the page again', await p.getByTestId('lead-send').isDisabled());
  await p.getByTestId('lead-text').fill(words.replace('[open or closed?]', 'open [till 8]'));
  check('one of the two is still not filled in: Send waits', await p.getByTestId('lead-send').isDisabled() && /have or do not have/.test(await p.getByTestId('ezy-gap').innerText()));
  await p.getByTestId('lead-text').fill(words.replace('[open or closed?]', 'open [till 8]').replace('[have or do not have?]', 'have'));
  check('filled in (their own brackets are fine): Send works', await p.getByTestId('lead-send').isEnabled() && !(await p.getByTestId('ezy-gap').count()));
  await p.getByTestId('wants-save').click(); await p.getByTestId('ezy-filled').waitFor({ state: 'detached' });
  check('Save keeps what they want', (await api('GET', `/leads/${P.lead}`)).data.lead.interest?.budget === '₹15,000');
  await p.getByTestId('lead-send').click(); await p.locator('.rp-bubble.me').filter({ hasText: 'open [till 8]' }).waitFor();
  check('sent only by the person', (await p.getByTestId('ezy-lead').count()) === 0);
  // They write again: a new reply; Not right.
  people('say', P.lead, '"And a red saree?"');
  await p.reload(); await box.getByTestId('ezy-use').waitFor({ timeout: 40_000 });
  check('they wrote again: a new reply', /red saree/.test(await box.getByTestId('ezy-words').innerText()));
  await box.getByTestId('ezy-wrong').click();
  check('Not right: sorry, and the box is empty', (await mood(box)) === 'sorry' && (await p.getByTestId('lead-text').inputValue()) === '');
  await wait(800); await p.reload(); await box.getByTestId('ezy-again').waitFor();
  check('...the wrong words do not come back; another one can be asked for', !(await box.getByTestId('ezy-words').count()) && /not right/.test(await box.innerText()));
  await box.getByTestId('ezy-again').click(); await box.getByTestId('ezy-use').waitFor({ timeout: 20_000 });
  check('Another one: a different reply', /to us today/.test(await box.getByTestId('ezy-words').innerText()), await box.innerText());
  await box.getByTestId('ezy-wrong').click(); await wait(400);
  // A photo alone, and a reply that could not be written.
  people('photo', P.lead); await p.reload(); await box.waitFor();
  check('only a photo: it says it cannot see it', /They sent a photo\. Ezy cannot see/.test(await box.innerText()) && !(await box.getByTestId('ezy-use').count()), await box.innerText());
  // The reviews first: one still waiting would get the nonsense meant for the lead.
  for (let i = 0; i < 60; i++) { const { asked } = await (await fetch(`${AI}/_stub/asked`)).json(); if (asked.filter(x => x.system.startsWith('You help an Indian')).length >= P.reviews.length) break; await new Promise(r => setTimeout(r, 1000)); }
  await stub('mode', { mode: 'nonsense' }); people('say', P.lead, '"Do you have a white kurta?"'); await p.reload(); await box.getByTestId('ezy-again').waitFor({ timeout: 60_000 });
  check('it could not be written: it says so, with Try again', /could not write/.test(await box.innerText()) && /Try again/.test(await box.innerText()));
  await stub('mode', { mode: 'normal' }); await box.getByTestId('ezy-again').click(); await box.getByTestId('ezy-use').waitFor({ timeout: 20_000 });
  check('...and Try again works', /white kurta/.test(await box.getByTestId('ezy-words').innerText()));
  await box.getByTestId('ezy-wrong').click(); await wait(400);

  // ── A review, by a salesperson on a phone if they may, else the owner ──
  const ph = await as(browser, 'owner', 390, 844, true), q = ph.page;
  await q.goto(`${APP}/customers/${P.reviewer}?tab=reviews`);
  const card = q.locator(`[data-review="${P.reviews[0]}"]`), rv = card.getByTestId('ezy-review');
  await rv.getByTestId('ezy-use').waitFor({ timeout: 40_000 });
  const said = await rv.getByTestId('ezy-words').innerText();
  await rv.scrollIntoViewIfNeeded(); await shot(q, 'review-phone');
  await rv.getByTestId('ezy-use').click();
  check('a review: Use this opens the reply box with it, saved by nobody yet', (await card.getByTestId('reply-box').inputValue()) === said && (await mood(rv)) === 'done' && !(await api('GET', `/reviews/customer/${P.reviewer}`)).data.reviews.some(r => r.reply));
  const second = q.locator(`[data-review="${P.reviews[1]}"]`).getByTestId('ezy-review');
  await second.getByTestId('ezy-wrong').click();
  check('the other one: Not right says sorry', (await mood(second)) === 'sorry');

  // ── The Note button on a phone ──
  await q.goto(`${APP}/customers/${P.reviewer}`); await q.getByTestId('note-one').click();
  const note = q.getByLabel('Write a note for the team'); await note.waitFor(); await wait(300);
  check('phone: Note, next to Call, opens the box ready to type', await note.evaluate(e => e === document.activeElement) && await note.evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
  await note.fill('Wants a blue saree, call tomorrow'); await q.getByRole('button', { name: 'Save note' }).click();
  const ns = q.getByTestId('note-suggestion'); await ns.waitFor({ timeout: 20_000 });
  check('the follow-up from it has Ezy beside it', (await mood(ns)) === 'ready' && /Ezy found a follow-up/.test(await ns.innerText()) && await drawn(ns));
  await ns.scrollIntoViewIfNeeded(); await shot(q, 'note-phone');

  // ── A campaign ──
  await p.goto(`${APP}/campaigns/new`); await p.getByTestId('ezy-about').fill('New Kanchi silks from Friday, 10% off till Sunday');
  await stub('mode', { mode: 'slow', ms: 1500 });
  await p.getByTestId('ezy-write').click(); const cp = p.getByTestId('ezy-campaign');
  await p.locator('[data-testid=ezy-campaign][data-mood=write]').waitFor();
  check('while it writes, the rest of the form works', await p.getByLabel('Message', { exact: true }).isEnabled());
  await cp.getByTestId('ezy-use').waitFor(); const first = await cp.getByTestId('ezy-words').innerText();
  await stub('mode', { mode: 'normal' });
  await cp.getByTestId('ezy-another').click(); await p.waitForFunction((w) => { const e = document.querySelector('[data-testid=ezy-campaign] [data-testid=ezy-words]'); return e && e.innerText !== w; }, first);
  check('the words show the shop\'s real name and no {name} or {shop}', !/[{}]/.test(await cp.innerText()) && (await cp.innerText()).includes(SHOP_NAME), await cp.innerText());
  await cp.getByTestId('ezy-use').click(); const msg = await p.getByLabel('Message', { exact: true }).inputValue();
  check('Another one, then Use this: in the message box, with a name', msg !== first && /^Hi \{name\}/.test(msg) && msg.includes(SHOP_NAME) && !/\{shop\}/.test(msg) && (await p.getByLabel('Name (only the shop sees it)').inputValue()) !== '', msg);
  check('the phone picture names nobody who is not real', !/Meena/.test(await p.locator('main').innerText()) && !/[{}]/.test(await p.locator('.ms-phone').innerText()), await p.locator('.ms-phone').innerText());
  await shot(p, 'campaign-laptop');
  // Many staff at once (25 Dec): somebody who asks while three others wait is told how many are first, and it counts down.
  await stub('mode', { mode: 'slow', ms: 2500 });
  execFileSync('docker', ['exec', '-i', 'inventory-local-db', 'psql', '-q', '-U', 'postgres', '-d', 'inventory'], { input: `insert into crm.ezy_drafts (id, client_id, kind, about, asked_by_id, asked_at, next_try_at) select 'line-' || g, 'verify-suites-tenant', 'campaign', '{"about":"New silks from Friday"}', 'line-staff-' || g, (now() at time zone 'utc') - interval '5 seconds', (now() at time zone 'utc') - interval '5 seconds' from generate_series(1, 3) g on conflict (id) do update set state = 'waiting', about = excluded.about, tries = 0, asked_at = excluded.asked_at, next_try_at = excluded.next_try_at;` });
  await p.getByTestId('ezy-about').fill('Lehengas for weddings from Friday'); await p.getByTestId('ezy-write').click();
  const ahead3 = p.getByText(/Ezy is writing\. 3 other questions are first, so about 25 seconds\. You can carry on/), fewer = p.getByText(/Ezy is writing\. (2 other questions are|1 other question is) first, so about (20|15) seconds\./);
  check('others asked first: how many, and about how long', await ahead3.waitFor({ timeout: 6000 }).then(() => true, () => false), await cp.innerText().catch(() => ''));
  check('...it counts down', await fewer.waitFor({ timeout: 9000 }).then(() => true, () => false), await cp.innerText().catch(() => ''));
  await p.locator('[data-testid=ezy-campaign][data-mood=ready]').waitFor({ timeout: 25_000 }); check('...and the answer comes', true);
  execFileSync('docker', ['exec', '-i', 'inventory-local-db', 'psql', '-q', '-U', 'postgres', '-d', 'inventory'], { input: "delete from crm.ezy_drafts where id like 'line-%' and client_id = 'verify-suites-tenant';" });
  await stub('mode', { mode: 'normal' });
  await p.getByTestId('ezy-about').fill('Visit www.other.com'); await stub('answer', { has: 'Visit www', json: { name: 'x', text: 'See www.other.com' } });
  await p.getByTestId('ezy-write').click(); await p.locator('[data-testid=ezy-campaign][data-mood=unsure]').waitFor();
  check('nothing usable: it says so, what was written stays', (await p.getByLabel('Message', { exact: true }).inputValue()) === msg);

  // ── Search in your own words ──
  await p.goto(`${APP}/customers`); const search = p.getByRole('searchbox', { name: 'Search customers' }); const es = p.getByTestId('ezy-search');
  await search.fill('Lakshmi'); await wait(600); check('a name is a name: no Ezy', (await es.count()) === 0);
  await search.fill('spent over 1000 and have not come for 2 months'); await es.getByTestId('ezy-ask').waitFor(); await wait(900); await search.press('Enter');
  await p.getByTestId('filters-on').waitFor({ timeout: 20_000 });
  const chips = (await p.getByTestId('filter-chip').allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim());
  check('a sentence becomes filters, every one shown', chips.length === 2 && chips.some(c => /Spent from ₹1,000/.test(c)) && chips.some(c => /Not back in 2 months/.test(c)), chips);
  check('...at once, by CRM itself: no bunny, and it says so', /Filters set from your words/.test(await es.innerText()) && !(await es.locator('canvas').count()), await es.innerText());
  check('...with the words it read', /have not come for 2 months/.test(await es.innerText()) && (await search.inputValue()) === '');
  await shot(p, 'search-laptop');
  await es.getByTestId('ezy-wrong').click(); await p.locator('[data-testid=ezy-search][data-mood=sorry]').waitFor(); await p.getByTestId('filters-on').waitFor({ state: 'detached' }); await wait(700);
  check('Not right: the filters go, the words come back, Ezy is sorry', !(await p.getByTestId('filters-on').count()) && /not come for 2 months/.test(await search.inputValue()));
  // Typed, and a filter taken off before the search box has saved what was typed: the filter stays off.
  await p.goto(`${APP}/customers?rules=${encodeURIComponent(JSON.stringify({ spentAtLeast: 1000 }))}`); await p.getByTestId('filters-on').waitFor();
  await search.fill('Gay'); await p.getByRole('button', { name: 'Clear all' }).click(); await wait(900);
  check('a filter taken off while typing stays off, and the words stay', !(await p.getByTestId('filters-on').count()) && (await search.inputValue()) === 'Gay' && /q=Gay/.test(p.url()) && !/rules=/.test(p.url()), p.url());
  // Asked for and not used: said, never a longer list without a word about it (28 Dec: Kanjivaram in a shop without it).
  await p.goto(`${APP}/customers`); const left = p.getByTestId('ezy-unused');
  await search.fill('regular customers who bought Kanjivaram and spent over 1,000'); await wait(900); await es.getByTestId('ezy-ask').click(); await p.getByTestId('filters-on').waitFor({ timeout: 20_000 });
  const lines = await left.innerText().catch(() => '');
  check('a cloth the shop does not have, and a word with no filter: both said', /“Kanjivaram” is not in your shop’s lists, so it was not used\./.test(lines) && /There is no filter for “regular”, so it was not used\./.test(lines), lines);
  await shot(p, 'search-unused-laptop');
  await es.getByTestId('ezy-wrong').click(); await p.getByTestId('filters-on').waitFor({ state: 'detached' }); await search.fill('spent over 1000 and have not come for 2 months'); await wait(900); await es.getByTestId('ezy-ask').click(); await p.getByTestId('filters-on').waitFor({ timeout: 20_000 });
  check('everything used: nothing extra is said', !(await left.count())); await es.getByTestId('ezy-wrong').click(); await p.getByTestId('filters-on').waitFor({ state: 'detached' });
  await search.fill('who has a Kanjivaram please'); await wait(900); await es.getByTestId('ezy-ask').click(); await p.locator('[data-testid=ezy-search][data-mood=unsure]').waitFor({ timeout: 20_000 });
  check('nothing to filter by: which word it was', /“Kanjivaram” is not in your shop’s lists/.test(await left.innerText().catch(() => ''))); await es.getByTestId('ezy-close').click();
  await search.fill('people who like rainy days'); await wait(900); await es.getByTestId('ezy-ask').click(); await p.locator('[data-testid=ezy-search][data-mood=unsure]').waitFor({ timeout: 20_000 });
  check('words that are no filter: it is not sure, nothing is cut', !(await p.getByTestId('filters-on').count()));
  await es.getByTestId('ezy-close').click(); check('Close puts it away', (await es.count()) === 0);

  // ── Counts, staff, less motion, not answering, off ──
  await p.goto(`${APP}/ezy`); await p.getByTestId('leads-counts').waitFor();
  check('the owner sees how often it helped', /[1-9]\d* used, [1-9]\d* not right/.test(await p.getByTestId('leads-counts').innerText()) && (await p.getByTestId('campaigns-counts').count()) === 1);
  const s = await as(browser, 'sales', 1366, 900);
  await s.page.goto(`${APP}/ezy`); await s.page.getByTestId('ezy-hero').waitFor(); await wait(500);
  check('staff see what waits, never the switches', !(await s.page.getByTestId('ezy-switches').count()) && !(await s.page.getByRole('switch').count()));
  const calm = await as(browser, 'owner', 1366, 900, false, { reducedMotion: 'reduce' });
  await calm.page.goto(`${APP}/ezy`); await calm.page.getByTestId('ezy-hero').waitFor(); await drawn(calm.page.getByTestId('ezy-hero'));
  const at = () => calm.page.getByTestId('ezy-hero').locator('canvas').getAttribute('data-frame'); const f1 = await at(); await wait(500);
  check('less motion asked for: it stands still', f1 !== null && f1 === await at());
  await p.route('**/api/v1/ezy**', r => r.abort()); await p.goto(`${APP}/leads?lead=${P.lead}`); await p.getByTestId('lead-text').waitFor();
  check('Ezy cannot be asked: the lead works as before, no error shown', !(await p.getByTestId('ezy-lead').count()) && !(await p.locator('[role=status]').filter({ hasText: /could not/i }).count()));
  await p.unroute('**/api/v1/ezy**');
  await p.goto(`${APP}/ezy`); await p.getByTestId('ezy-all').click(); await p.waitForFunction(() => !document.querySelector('[role=switch][aria-checked=true]'));
  await p.goto(`${APP}/customers`); await search.fill('silk buyers who came once'); await wait(900);
  check('all off: every screen as before', !(await es.count()) && (await search.getAttribute('placeholder')) === 'Name, phone, code, email or bill number');
  await s.page.goto(`${APP}/today`); await wait(1200); check('all off: staff do not have it in the menu; the owner does', !(await s.page.getByTestId('nav-ezy').count()) && (await p.getByTestId('nav-ezy').count()) === 1);
}

const SIZES = [['phone-small', 320, 640, true], ['phone', 390, 844, true], ['phone-side', 844, 390, true], ['tablet', 768, 1024, true], ['tablet-side', 1024, 768, true], ['laptop', 1366, 768, false], ['big', 1920, 1080, false]];
async function sizes(browser, P) {
  await api('PUT', '/ezy/switches', { which: 'all', on: true });
  await api('POST', `/customers/${P.customer}/notes`, { body: 'Wants a blue saree, call tomorrow' });
  for (let i = 0; i < 40; i++) { await api('GET', `/ezy/leads/${P.lead}`); await api('GET', '/ezy/reviews'); const { items } = (await api('GET', '/ezy/waiting')).data; if (items.filter(x => /Ezycheck/.test(x.name)).length >= 4) break; await wait(1000); }
  // One question at a time for each person: asking again takes the place of the one before, so these take turns.
  let turn = Promise.resolve();
  const alone = (f) => { const mine = turn.then(f); turn = mine.catch(() => {}); return mine; };
  const one = async ([name, w, h, touch]) => {
    const { ctx, page: p } = await as(browser, 'owner', w, h, touch);
    const PLACES = [
      ['page', '/ezy', '.ez-page', async () => { await p.getByTestId('ezy-item').first().waitFor(); }],
      ['lead', `/leads?lead=${P.lead}`, '[data-testid=ezy-lead], .ez-filled', async () => { await p.getByTestId('ezy-lead').getByTestId('ezy-use').waitFor(); }],
      ['review', `/customers/${P.reviewer}?tab=reviews`, '[data-testid=ezy-review]', async () => { await p.getByTestId('ezy-use').first().waitFor(); }],
      ['note', `/customers/${P.customer}?tab=work`, '.ph-acts, .cp-rh, .gl, [data-testid=note-suggestion]', async () => { await p.getByTestId('note-suggestion').waitFor(); }],
      ['campaign', '/campaigns/new', '[data-testid=ezy-writer]', () => alone(async () => { await p.getByTestId('ezy-about').fill('New silks from Friday'); await p.getByTestId('ezy-write').click(); await p.getByTestId('ezy-use').waitFor(); })],
      ['search', '/customers', '[data-testid=ezy-search], .cf-on', () => alone(async () => { await p.getByRole('searchbox', { name: 'Search customers' }).fill('spent over 1000 and not come for 2 months'); await p.getByTestId('ezy-ask').click(); await p.getByTestId('ezy-wrong').waitFor({ timeout: 30_000 }); })]
    ];
    for (const [place, url, scope, ready] of PLACES) {
      await p.goto(APP + url); await ready(); await wait(300);
      const bad = await p.evaluate(({ scope, phone }) => {
        const out = [], seen = (e) => e.offsetParent && e.getBoundingClientRect().width > 0;
        const cut = document.documentElement.scrollWidth - innerWidth; if (cut > 0) out.push(`page ${cut} px too wide`);
        for (const root of [...document.querySelectorAll(scope)].filter(seen)) {
          const R = root.getBoundingClientRect(); if (R.right > innerWidth + 1 || R.left < -1) out.push('off the side');
          const bunnies = [...root.querySelectorAll('canvas')].filter(seen).map(c => c.getBoundingClientRect());
          for (const e of [...root.querySelectorAll('button, a, p, h2, h3, b, textarea, input')].filter(seen)) {
            const r = e.getBoundingClientRect(), t = (e.innerText || e.getAttribute('aria-label') || e.tagName).slice(0, 30);
            if (r.right > R.right + 1) out.push(`sticks out: ${t}`);
            if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && !e.matches('input, textarea, [role=switch]')) out.push(`cut: ${t}`);
            if (bunnies.some(b => r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1)) out.push(`Ezy covers: ${t}`);
            if (phone && e.matches('.ez button, .ez-page button:not([role=switch]):not(.ph-how), .ez-list a, .ez-write button, .ph-acts > *, .ns-acts .cp-btn') && r.height < 43.5) out.push(`small: ${t} ${Math.round(r.height)}`);
          }
        }
        return [...new Set(out)];
      }, { scope, phone: touch && (w <= 640 || h <= 500) });
      check(`${name}, ${place}: nothing covered, cut, off the side or too small`, bad.length === 0, bad);
      if (['phone-small', 'phone', 'tablet'].includes(name)) { if (place !== 'page') await p.locator(scope.split(',')[0]).first().scrollIntoViewIfNeeded().catch(() => {}); await shot(p, `${place}-${name}`, { fullPage: place === 'page' }); }
    }
    await ctx.close();
  };
  // Three at a time: the stand-in answers one question at a time.
  const todo = [...SIZES]; await Promise.all([0, 1, 2].map(async () => { while (todo.length) await one(todo.shift()); }));
}

const P = JSON.parse(people('add').split('\n').at(-1));
const was = (await api('GET', '/ezy')).data;
try {
  if (!was?.available) throw new Error('Start CRM with AI_URL=http://127.0.0.1:4092.');
  await stub('reset'); await api('PUT', '/ezy/switches', { which: 'all', on: false });
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
  try { await (sizesOnly ? sizes : does)(browser, P); } finally { await browser.close(); }
} catch (e) { failed += 1; console.error(String(e.message).slice(0, 900)); }
finally {
  await stub('reset'); await api('PUT', '/ezy/switches', { which: 'all', on: false });
  for (const [k, on] of Object.entries(was?.on ?? {})) if (on) await api('PUT', '/ezy/switches', { which: k, on: true });
  people('remove');
}
console.log(`\nRESULT: ${passed} passed | ${failed} failed`);
process.exit(failed ? 1 : 0);
