/**
 * Swipe, choose, try on (28 Dec) in a real browser (installed Edge), signed in for real; local database and local Inventory
 * only (its fitting room answers; what the customer does on their phone is written into its local tables).
 *
 *   - one by one: a real finger; far or fast is a choice, a little springs back, up and down never choose; No, Undo, Like,
 *     the keys; a second tap while a card moves does nothing; See all has the same picks
 *   - what they liked survives a reload and Back; the end of the pieces; again
 *   - Try on: the QR's own link, what is tried on and loved appears by itself, Choose more, Bring the loved ones or all;
 *     more than 10; no Try-On; none left; one piece; no photo; a link that ended
 *   - six sizes: nothing cut, covered or off the screen, buttons big enough; dark; reduced motion
 *
 *   node scripts/verify-visit-swipe-ui.mjs [flow|different|sizes]     (CRM 4008, the app 5176, Inventory 4016)
 *   WIDTHS=320,390 checks only those sizes.
 *   PHOTOS=<folder of .jpg> uses those pictures instead of drawn ones.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = process.env.CRM_APP_URL || 'http://localhost:5176';
const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'screenshots');
const backend = path.resolve(here, '..', '..', 'backend');
const SHOP = 'verify-suites-tenant';
const MARK = `verify-swipe-${Date.now()}-`;
const only = process.argv[2];
let good = 0, bad = 0;
const check = (name, ok, detail) => { ok ? good++ : bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)?.slice(0, 500)}`}`); };
const sql = (q) => execFileSync('docker', ['exec', 'inventory-local-db', 'psql', '-U', 'postgres', '-d', 'inventory', '-tAc', q], { encoding: 'utf8' }).trim();
const pics = process.env.PHOTOS ? fs.readdirSync(process.env.PHOTOS).filter(f => f.endsWith('.jpg')).map(f => path.join(process.env.PHOTOS, f)) : [];
const COL = ['#a33b52', '#2f6f73', '#c38a2e', '#4b5aa3', '#6a8f3c', '#8d4a86'];

async function main() {
  const token = execFileSync('npm', ['run', '--silent', 'login:test', '--', 'sales'], { cwd: backend, encoding: 'utf8', shell: true }).trim();
  const [storeId, storeName] = sql(`select l.id || '|' || l.name from inventory_locations l join inventory_stocks s on s.location_id = l.id where l.client_id = '${SHOP}' and l.type::text = 'STORE' and s.quantity > 0 group by l.id, l.name order by count(*) desc limit 1`).split('|');
  // sql() stops everything while it runs, so a connection the server closed meanwhile is only noticed after a moment.
  const api = async (method, p, body) => { await new Promise(ok => setTimeout(ok, 30)); const r = await fetch(`http://localhost:4008/api/v1${p}`, { method, headers: { Cookie: `token=${token}`, Origin: APP, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, data: (await r.json().catch(() => null))?.data }; };
  const made = [];
  const visitFor = async (customerId) => { const r = await api('POST', '/sales/visits', { storeName, locationId: storeId, ...(customerId ? { customerId } : {}) }); made.push(r.data.id); return r.data.id; };
  const [cid, cname] = sql(`select id || '|' || name from crm.customers c where client_id = '${SHOP}' and merged_into_id is null and removed_at is null and phone like '+91%' and not exists (select 1 from crm.sales_visits v where v.customer_id = c.id and v.ended_at is null) order by created_at limit 1`).split('|');
  const first = cname.split(' ')[0];
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true, args: ['--disable-gpu', '--renderer-process-limit=1'] });
  const errors = [];
  // Too long is a failure that still cleans up after itself, never a run stopped from outside.
  const late = setTimeout(() => { console.log('FAIL  it took too long'); bad++; browser.close(); }, Number(process.env.LIMIT_MS || 300_000));
  const open = async (w, h, o = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, reducedMotion: o.calm ? 'reduce' : 'no-preference' });
    await ctx.addCookies([{ name: 'token', value: token, domain: 'localhost', path: '/', httpOnly: true, sameSite: 'Lax' }]);
    await ctx.addInitScript(([id, theme]) => { try { localStorage.setItem('crm_counter_store', id); localStorage.setItem('crm_theme', theme); } catch { /* fine */ } }, [storeId, o.dark ? 'dark' : 'light']);
    await ctx.route('https://pictures.example.invalid/**', (route) => {
      const n = Number(/(\d+)\.jpg/.exec(route.request().url())?.[1] ?? 0);
      return pics.length ? route.fulfill({ body: fs.readFileSync(pics[n % pics.length]), contentType: 'image/webp' })
        : route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="${COL[n % 6]}"/><circle cx="300" cy="130" r="70" fill="#f0d9c0"/><path d="M190 230h220l70 540H120z" fill="#fff" opacity=".35"/></svg>` });
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.cdp = await ctx.newCDPSession(page);
    return page;
  };
  /** A real finger, from the middle of the card. */
  const swipe = async (page, dx, dy = 0, { steps = 8, wait = 16 } = {}) => {
    const b = await page.getByTestId('sv-card').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    const send = (type, pts) => page.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    await send('touchStart', [{ x, y }]);
    for (let i = 1; i <= steps; i++) { await send('touchMove', [{ x: x + dx * i / steps, y: y + dy * i / steps }]); await page.waitForTimeout(wait); }
    if (wait > 16) await page.waitForTimeout(60);
    await send('touchEnd', []);
    await page.waitForTimeout(420);
  };
  const title = (page) => page.getByTestId('sv-card').locator('b').innerText();
  const likedN = (page) => page.getByTestId('sv-liked').locator('li').count();
  const show = async (page, id) => { await page.goto(`${APP}/sales/visit/${id}?step=show`); await page.getByTestId('sv-her').waitFor({ timeout: 25000 }); await page.getByTestId('sv-card').or(page.getByTestId('sv-end')).waitFor({ timeout: 25000 }); };
  const onPhone = (id, vid, what) => sql(`update fitting_room_pieces set ${what} = now() where variant_id = '${vid}' and room_code = (select code from fitting_rooms where ref = '${id}')`);

  try {
    // Most of the test shop's pieces have no photo: 14 of the first shown get a pretend one, for this run only.
    const looked = await visitFor();
    const bare = [...new Map((await api('GET', `/sales/visits/${looked}/pieces`)).data.pieces.filter(p => !p.photo).map(p => [p.productId, p])).values()];
    const active = new Set(sql(`select id from inventory_products where client_id = '${SHOP}' and status::text = 'ACTIVE' and trashed_at is null and sell_in_shop`).split(/\s+/));
    const give = bare.filter(p => active.has(p.productId)).slice(0, 14);
    sql(`insert into inventory_product_images (id, product_id, variant_id, url, image_type) values ${give.map((p, n) => `('${MARK}${n}', '${p.productId}', '${p.variantId}', 'https://pictures.example.invalid/${n}.jpg', 'GALLERY')`).join(',')}`);

    if (!only || only === 'flow') {
      console.log('\nOne by one');
      const page = await open(390, 844);
      const visit = await visitFor(cid);
      await show(page, visit);
      check('it opens one by one, with their name and the shop\'s', (await page.locator('.sv-her-title').innerText()) === `Picked for you, ${first}` && (await page.getByTestId('sv-view-one').getAttribute('aria-pressed')) === 'true');
      const words = await page.getByTestId('sv-her').innerText();
      check('nothing of the staff app on their screen: no tag, stock count or cue', !/Tag |in stock|Shop floor|Full story|\+91/.test(words), words.slice(0, 200));
      check('the pieces with a photo come first', !/No photo yet/.test(await page.getByTestId('sv-card').innerText()));
      const all = [await title(page)];
      await swipe(page, 34, 0, { wait: 40 });
      check('a small, slow move springs back', (await title(page)) === all[0] && (await likedN(page)) === 0 && await page.getByTestId('sv-card').evaluate(e => getComputedStyle(e).transform === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(getComputedStyle(e).transform)));
      await swipe(page, 6, 300);
      check('up and down never choose', (await title(page)) === all[0] && (await likedN(page)) === 0);
      await swipe(page, 230, 10);
      all.push(await title(page));
      check('right: liked, and the next one is there', all[1] !== all[0] && (await likedN(page)) === 1, all);
      await swipe(page, -230);
      all.push(await title(page));
      check('left: no', all[2] !== all[1] && (await likedN(page)) === 1);
      await swipe(page, 75, 0, { steps: 3, wait: 8 });
      check('a quick flick is a choice too', (await likedN(page)) === 2);
      await page.getByTestId('sv-undo').click(); await page.waitForTimeout(300);
      check('Undo: that one is back, and no longer liked', (await title(page)) === all[2] && (await likedN(page)) === 1);
      await page.getByTestId('sv-undo').click(); await page.waitForTimeout(300);
      check('...and the one before', (await title(page)) === all[1] && (await likedN(page)) === 1);
      await page.getByTestId('sv-no').click(); await page.waitForTimeout(350);
      await page.evaluate(() => { const b = document.querySelector('[data-testid="sv-like"]'); b.click(); b.click(); b.click(); });
      await page.waitForTimeout(450);
      check('three taps at once: one choice', (await likedN(page)) === 2, await likedN(page));
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(350);
      check('the right key likes', (await likedN(page)) === 3);
      const t = await title(page);
      await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(350);
      await page.keyboard.press('Backspace'); await page.waitForTimeout(350);
      check('the left key says no, Backspace undoes, and the page stays', (await title(page)) === t && (await likedN(page)) === 3);
      await page.screenshot({ path: path.join(shots, 'visit-swipe.png') });

      await page.getByTestId('sv-view-all').click();
      check('See all: the same three have a heart', (await page.locator('.sv-piece.on').count()) === 3 && (await page.getByTestId('sv-piece').count()) > 20);
      await page.locator('.sv-piece:not(.on) button').first().click();
      check('...a heart there counts at once', (await likedN(page)) === 4 && /Try on 4/.test(await page.getByTestId('sv-try').innerText()));
      await page.screenshot({ path: path.join(shots, 'visit-see-all.png') });
      const liked = await page.getByTestId('sv-liked').locator('.sv-mini').evaluateAll(x => x.map(e => e.getAttribute('aria-label')));
      await page.getByTestId('sv-view-one').click();
      check('back to one by one: nothing already liked is shown again', !liked.includes(await title(page)));

      console.log('\nNothing is lost');
      const at = await title(page);
      await page.reload();
      await page.getByTestId('sv-card').waitFor({ timeout: 25000 });
      check('reload: the same screen, the same 4, and the same next piece', (await likedN(page)) === 4 && (await title(page)) === at, [await likedN(page), at, await title(page)]);
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await page.getByTestId('sv-ask').waitFor();
      await page.goto(`${APP}/sales`);
      await page.goto(`${APP}/sales/visit/${visit}`);
      await page.getByTestId('sv-show').click({ timeout: 25000 });
      await page.getByTestId('sv-card').waitFor({ timeout: 25000 });
      check('Back, away to Shop floor and in again: still 4', (await likedN(page)) === 4);

      console.log('\nTry on');
      await page.getByTestId('sv-try').click();
      await page.getByTestId('sv-qr').waitFor({ timeout: 25000 });
      const link = await page.getByTestId('sv-qr').getAttribute('data-link');
      const code = sql(`select code from fitting_rooms where ref = '${visit}'`);
      check('a QR with this visit\'s own link', !!code && link.endsWith(`/list?room=${code}`), link);
      check(`"See them on you, ${first}", and it is their own phone`, (await page.getByTestId('sv-room-title').innerText()) === `See them on you, ${first}` && /your own phone/.test(await page.getByTestId('sv-room').innerText()));
      check('nothing about them there either', !/\+91|Full story|Tag /.test(await page.getByTestId('sv-room').innerText()));
      check('no way to open it on the shop\'s phone', (await page.getByTestId('sv-room').locator('a').count()) === 0);
      check('4 pieces, in the order they liked them', (await page.getByTestId('sv-room-piece').locator('b').allInnerTexts()).join() === liked.join());
      await page.screenshot({ path: path.join(shots, 'visit-try-on.png') });
      const vids = sql(`select variant_id from fitting_room_pieces where room_code = '${code}' order by position`).split(/\s+/);
      sql(`update fitting_rooms set opened_at = now() where code = '${code}'`);
      check('their phone opens it: the screen says so by itself', await page.getByText('It is open on your phone').waitFor({ timeout: 9000 }).then(() => true).catch(() => false));
      onPhone(visit, vids[0], 'tried_at'); onPhone(visit, vids[1], 'tried_at'); onPhone(visit, vids[1], 'liked_at');
      check('tried on and loved appear by themselves', await page.getByText('Loved it').waitFor({ timeout: 9000 }).then(() => true).catch(() => false) && (await page.getByText('Tried on', { exact: true }).count()) === 1);
      check('...with their name, and "Bring the 1 they loved" or all 4', new RegExp(`${first} is trying them on`).test(await page.getByTestId('sv-room-title').innerText()) && /Bring the 1 they loved/.test(await page.getByTestId('sv-bring-loved').innerText()) && /Bring all 4/.test(await page.getByTestId('sv-bring-all').innerText()));
      await page.screenshot({ path: path.join(shots, 'visit-try-on-loved.png') });
      let asks = 0; page.on('request', r => { if (/try-on\/now/.test(r.url())) asks++; });
      await page.waitForTimeout(8500);
      check('it asks every 4 seconds, no more', asks >= 1 && asks <= 3, asks);

      await page.getByTestId('sv-more').click();
      await page.getByTestId('sv-card').waitFor({ timeout: 25000 });
      await swipe(page, 230);
      check('Choose more: 5 now', /Try on 5/.test(await page.getByTestId('sv-try').innerText()));
      asks = 0; await page.waitForTimeout(5000);
      check('...and nothing is asked while that screen is away', asks === 0, asks);
      await page.getByTestId('sv-try').click();
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="sv-room-piece"]').length === 5 && document.querySelector('[data-testid="sv-qr"]'), null, { timeout: 25000 });
      check('the QR they already scanned is the same, with 5 pieces, and what they loved is kept', (await page.getByTestId('sv-qr').getAttribute('data-link')) === link && (await page.getByText('Loved it').count()) === 1);
      await page.reload();
      await page.getByTestId('sv-qr').waitFor({ timeout: 25000 });
      check('reload here: the same QR, still in Try on', (await page.getByTestId('sv-qr').getAttribute('data-link')) === link);
      await page.getByTestId('sv-bring-loved').click();

      console.log('\nBring them');
      await page.getByTestId('sv-bring').waitFor({ timeout: 25000 });
      const bring = await page.getByTestId('sv-bring').innerText();
      check('only the loved one to bring, marked "Loved it"', new RegExp(`Bring 1 for ${first}`).test(bring) && /Loved it/.test(bring), bring);
      check('the other they tried on is kept beside it', /Also tried on/.test(bring) && (await page.getByTestId('sv-also').locator('li').count()) === 1);
      check('it fits a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: path.join(shots, 'visit-bring-loved.png'), fullPage: true });
      await page.getByTestId('sv-bring-too').click();
      await page.waitForFunction(() => /Bring 2 for/.test(document.querySelector('[data-testid="sv-bring"]').innerText), null, { timeout: 25000 });
      check('"Bring too": 2 now', (await page.getByTestId('sv-also').count()) === 0);
      await page.getByTestId('sv-to-how').click();
      check('How did they go: "Loved it" and "Tried on" beside the pieces', /Loved it/.test(await page.getByTestId('sv-how').innerText()) && /Tried on/.test(await page.getByTestId('sv-how').innerText()));
      // A slow shop phone: every answer takes 1.5 seconds to save.
      let fail = false, order = [];
      await page.route(`**/sales/visits/${visit}/**`, async (route) => {
        const m = route.request().method();
        if (m === 'GET') return route.continue();
        order.push(m === 'PATCH' ? route.request().postDataJSON().outcome ?? 'reason' : route.request().url().split('/').pop());
        await new Promise(ok => setTimeout(ok, 1500));
        return fail ? route.fulfill({ status: 500, json: { success: false, message: 'That could not be saved just now.' } }) : route.continue();
      });
      const on = (id, n) => page.getByTestId(id).nth(n).getAttribute('aria-checked');
      const shown = async () => { await page.waitForTimeout(120); return [await on('sv-bought', 0), await on('sv-not_tried', 1), await on('sv-not_for_her', 1)].join(); };
      fail = true;
      await page.getByTestId('sv-not_tried').nth(1).click();
      const early = await shown();
      check('an answer that cannot be saved: shown, then put back and said', early === 'false,true,false' && await page.getByText('That could not be saved just now.').waitFor({ timeout: 9000 }).then(() => true).catch(() => false) && (await shown()) === 'false,false,false', early);
      fail = false; order = [];
      await page.getByTestId('sv-bought').first().click();
      const one = await shown();
      check('slow to save: Bought looks pressed at once', one === 'true,false,false', one);
      await page.getByTestId('sv-not_for_her').nth(1).click();
      const seen = [await shown()];
      for (let i = 0; i < 16; i++) { await page.waitForTimeout(200); seen.push([await on('sv-bought', 0), await on('sv-not_tried', 1), await on('sv-not_for_her', 1)].join()); }
      check('...a second answer meanwhile: both stay, no flicker while they save', seen.every(x => x === 'true,false,true'), [...new Set(seen)]);
      await page.getByTestId('sv-not_tried').nth(1).click();
      await page.getByTestId('sv-finish').click();
      await page.waitForURL(/\/sales$/, { timeout: 25000 });
      check('Finish straight after a tap waits its turn, and all is saved', order.join() === 'bought,not_for_her,not_tried,finish' && sql(`select string_agg(outcome, ',' order by outcome) from crm.sales_visit_items where visit_id = '${visit}' and picked`) === 'bought,not_tried', order);
      await page.unroute(`**/sales/visits/${visit}/**`);
      const line = sql(`select title from crm.timeline_events where ref = 'visit:${visit}'`);
      check('their timeline: saw 2 on their photo, loved 1', /saw 2 on their photo, loved 1/.test(line), line);
      check('nothing of the visit is left on this device', await page.evaluate((id) => localStorage.getItem(`crm_visit_picks:${id}`) === null, visit));

      await page.context().close();
    }

    if (!only || only === 'different') {
      console.log('\nWhen it is different');
      const page = await open(390, 844);
      // Several answers are changed on their way, as Inventory would give them.
      const other = await visitFor();
      const change = async (match, fn) => page.route(match, async (route) => { const r = await route.fetch().catch(() => null); if (!r) return; const j = await r.json(); await fn(j); await route.fulfill({ response: r, json: j }).catch(() => {}); });
      const small = async (n, photo = true) => change(`**/sales/visits/${other}/pieces*`, (j) => { j.data.pieces = j.data.pieces.filter(p => !!p.photo === photo).slice(0, n); j.data.count = n; });
      await small(1);
      await show(page, other);
      check('one piece only: no "One by one / See all" to choose', (await page.getByTestId('sv-view-one').count()) === 0 && (await page.locator('.sv-her-title').innerText()) === 'Picked for you');
      await page.getByTestId('sv-no').click(); await page.getByTestId('sv-end').waitFor();
      check('...none liked at the end: look again, plainly', /That is the only one/.test(await page.getByTestId('sv-end').innerText()) && /Nothing you liked/.test(await page.getByTestId('sv-end').innerText()) && await page.getByTestId('sv-picked').isDisabled());
      await page.getByTestId('sv-again').click(); await page.getByTestId('sv-like').click(); await page.getByTestId('sv-end').waitFor();
      check('...liked the second time', /You liked 1\. Try it on with your own photo/.test(await page.getByTestId('sv-end').innerText()), await page.getByTestId('sv-end').innerText());
      await page.getByTestId('sv-try').click(); await page.getByTestId('sv-qr').waitFor({ timeout: 25000 });
      check('no phone, one piece: a QR, "See them on you", "Bring it"', (await page.getByTestId('sv-room-title').innerText()) === 'See them on you' && (await page.getByTestId('sv-bring-all').innerText()) === 'Bring it');
      sql(`update fitting_rooms set expires_at = now() - interval '1 minute' where ref = '${other}'`);
      check('the link ends while it is on screen: said, with a new one to make', await page.getByTestId('sv-room-again').waitFor({ timeout: 9000 }).then(() => true).catch(() => false) && /This link has ended/.test(await page.getByTestId('sv-room').innerText()));
      await page.getByTestId('sv-room-again').click();
      check('...made', await page.getByTestId('sv-qr').waitFor({ timeout: 25000 }).then(() => true).catch(() => false));

      await page.unroute(`**/sales/visits/${other}/pieces*`); await small(3, false);
      await page.evaluate((id) => localStorage.removeItem(`crm_visit_picks:${id}`), other);
      await api('PUT', `/sales/visits/${other}/picks`, { variantIds: [] });
      await show(page, other);
      check('a piece with no photo says so', /No photo yet/.test(await page.getByTestId('sv-card').innerText()));
      await page.getByTestId('sv-like').click(); await page.waitForTimeout(350);
      check('...liked: it can be brought, and Try on is not offered for it', (await page.getByTestId('sv-try').count()) === 0 && (await page.getByTestId('sv-picked').innerText()) === 'Done, bring 1');
      await page.getByTestId('sv-picked').click(); await page.getByTestId('sv-bring').waitFor({ timeout: 25000 });
      check('...and the salesperson reads why, on their own step', /has no photo, so it cannot be tried on their phone/.test(await page.getByTestId('sv-no-photo').innerText().catch(() => '')));
      await page.unroute(`**/sales/visits/${other}/pieces*`);

      // More than 10.
      const many = await visitFor(), ps = (await api('GET', `/sales/visits/${many}/pieces`)).data.pieces, photo = ps.filter(p => p.canTryOn).slice(0, 12);
      await api('PUT', `/sales/visits/${many}/picks`, { variantIds: photo.map(p => p.variantId) });
      await page.goto(`${APP}/sales/visit/${many}?step=try`);
      await page.getByTestId('sv-room-start').waitFor({ timeout: 25000 });
      check('12 liked: which 10 go on the phone, 10 ticked, the others wait', /Choose up to 10 to try on/.test(await page.getByTestId('sv-room').innerText()) && (await page.locator('.sv-room-pick[aria-checked="true"]').count()) === 10 && (await page.locator('.sv-room-pick:disabled').count()) === 2);
      await page.locator('.sv-room-pick').first().click(); await page.locator('.sv-room-pick').last().click();
      await page.screenshot({ path: path.join(shots, 'visit-choose-10.png') });
      await page.getByTestId('sv-room-start').click(); await page.getByTestId('sv-qr').waitFor({ timeout: 25000 });
      const inRoom = sql(`select variant_id from fitting_room_pieces p join fitting_rooms r on r.code = p.room_code where r.ref = '${many}'`).split(/\s+/);
      check('...the 10 chosen went, and all 12 can still be brought', inRoom.length === 10 && !inRoom.includes(photo[0].variantId) && inRoom.includes(photo[11].variantId) && /Bring all 12/.test(await page.getByTestId('sv-bring-all').innerText()) && (await page.getByText('Not on the phone: 10 at a time').count()) === 2);

      // No Try-On at all, and none left this month.
      const plain = await visitFor();
      await page.route(`**/sales/visits/${plain}/try-on`, r => r.fulfill({ json: { success: true, data: { available: false, message: null, max: 10 } } }));
      await show(page, plain);
      await page.getByTestId('sv-like').click(); await page.waitForTimeout(350);
      check('no Try-On: Back and "Done, bring 1", as before', (await page.locator('.sv-her-foot button').allInnerTexts()).join('|') === 'Back|Done, bring 1', await page.locator('.sv-her-foot button').allInnerTexts());
      await page.getByTestId('sv-picked').click(); await page.getByTestId('sv-bring').waitFor({ timeout: 25000 });
      check('...four steps, no word of trying on or of photos', (await page.getByTestId('sv-no-photo').count()) === 0 && (await page.locator('.sv-step').count()) === 4 && !/Try/.test(await page.locator('.sv-steps').innerText()));
      await page.unroute(`**/sales/visits/${plain}/try-on`);
      const used = "This month's try-ons are used up.";
      await page.route(`**/sales/visits/${plain}/try-on`, r => r.fulfill({ json: { success: true, data: { available: false, message: used, max: 10 } } }));
      await page.goto(`${APP}/sales/visit/${plain}?step=ask`);
      check('none left: the salesperson reads it on their own step', await page.getByTestId('sv-try-note').waitFor({ timeout: 25000 }).then(() => true).catch(() => false));
      await page.goto(`${APP}/sales/visit/${plain}?step=show`); await page.getByTestId('sv-her').waitFor({ timeout: 25000 }); await page.waitForTimeout(500);
      check('...the customer never does', !(await page.getByTestId('sv-her').innerText()).includes('try-ons'));
      await page.unroute(`**/sales/visits/${plain}/try-on`);
      await page.route(`**/sales/visits/${plain}/try-on`, r => (r.request().method() === 'POST' ? r.fulfill({ status: 409, json: { success: false, message: used } }) : r.continue()));
      await page.goto(`${APP}/sales/visit/${plain}?step=try`);
      check('used up at that very moment: said, and the pieces can be brought', await page.getByTestId('sv-room-wrong').waitFor({ timeout: 25000 }).then(() => true).catch(() => false) && (await page.getByTestId('sv-bring-all').innerText()) === 'Bring it');
      await page.getByTestId('sv-bring-all').click();
      check('...brought', await page.getByTestId('sv-bring').waitFor({ timeout: 25000 }).then(() => true).catch(() => false));
      await page.keyboard.press('Escape');
      await page.context().close();
    }

    if (!only || only === 'sizes') {
      console.log('\nEvery size');
      const v1 = await visitFor(), ps = (await api('GET', `/sales/visits/${v1}/pieces`)).data.pieces;
      const four = [...ps.filter(p => p.canTryOn).slice(0, 3), ps.find(p => !p.photo)].map(p => p.variantId);
      await api('PUT', `/sales/visits/${v1}/picks`, { variantIds: four });
      await api('POST', `/sales/visits/${v1}/try-on`, {});
      onPhone(v1, four[0], 'tried_at'); onPhone(v1, four[1], 'tried_at'); onPhone(v1, four[1], 'liked_at');
      await api('GET', `/sales/visits/${v1}/try-on/now`);
      // Names as shops write them: long, and one without a space to break at.
      sql(`update crm.sales_visit_items set title = 'Kanchipuram Pure Silk Saree with Contrast Zari Border and Blouse Piece' where visit_id = '${v1}' and variant_id = '${four[0]}'`);
      sql(`update crm.sales_visit_items set title = 'Banarasi-Georgette-Embroidered-Partywear' where visit_id = '${v1}' and variant_id = '${four[1]}'`);
      /** Everything a person needs is on the screen, not cut, not covered, and big enough for a finger. */
      const fits = (page) => page.evaluate(() => {
        const out = [], W = innerWidth, H = innerHeight;
        const seen = (sel, must = true) => [...document.querySelectorAll(sel)].map(e => ({ e, r: e.getBoundingClientRect() })).filter(x => x.r.width || must);
        if (document.documentElement.scrollWidth > W) out.push('page wider than the screen');
        for (const { e, r } of seen('.sv-her-foot button, .sv-acts button, .sv-view button, .sv-her-title, .sv-qr-card, .sv-room h1')) {
          const n = `${e.className || e.tagName} "${e.textContent.slice(0, 20)}"`;
          if (r.left < -0.5 || r.right > W + 0.5 || r.top < -0.5 || r.bottom > H + 0.5) out.push(`off the screen: ${n} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
          if (e.tagName === 'BUTTON' && (r.height < 40 || r.width < 40)) out.push(`too small: ${n} ${Math.round(r.width)}x${Math.round(r.height)}`);
          if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1) out.push(`words cut: ${n}`);
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (e.tagName === 'BUTTON' && top && !e.contains(top) && !top.contains(e)) out.push(`covered: ${n} by ${top.className}`);
        }
        const c = document.querySelector('[data-testid="sv-card"]');
        if (c) {
          const r = c.getBoundingClientRect(), p = c.querySelector('.sv-card-pic').getBoundingClientRect();
          if (r.top < 0 || r.bottom > H || r.left < 0 || r.right > W) out.push('the card runs off the screen');
          if (p.height < 170) out.push(`the photo is only ${Math.round(p.height)} high`);
          for (const x of document.querySelectorAll('.sv-acts, .sv-liked, .sv-her-foot, .sv-her-head')) { const q = x.getBoundingClientRect(); if (q.left < r.right - 1 && q.right > r.left + 1 && q.top < r.bottom - 1 && q.bottom > r.top + 1) out.push(`${x.className} is over the card`); }
          for (const x of c.querySelectorAll('.sv-card-info > *')) if (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline') out.push('words cut on the card');
        }
        return out;
      });
      for (const [w, h, name, o] of [[320, 568, 'smallest phone'], [390, 844, 'phone'], [844, 390, 'phone on its side'], [768, 1024, 'tablet'], [1180, 820, 'tablet lying down', { dark: true }], [1366, 768, 'computer', { calm: true }]]) {
        if (process.env.WIDTHS && !process.env.WIDTHS.split(',').includes(String(w))) continue;
        const page = await open(w, h, o);
        await show(page, v1);
        const bits = [];
        bits.push(...(await fits(page)).map(x => `one by one: ${x}`));
        await page.waitForTimeout(150);
        await page.screenshot({ path: path.join(shots, `visit-${w}-one.png`) });
        if (o?.calm) {
          const seen = await page.evaluate(async () => { document.querySelector('[data-testid="sv-like"]').click(); await new Promise(r => setTimeout(r, 60)); return document.querySelector('[data-testid="sv-card"]').style.transform; });
          await page.waitForTimeout(250);
          check('reduced motion: the card fades, it does not fly', seen === '', seen);
        }
        await page.getByTestId('sv-view-all').click(); await page.waitForTimeout(150);
        bits.push(...(await fits(page)).map(x => `see all: ${x}`));
        await page.screenshot({ path: path.join(shots, `visit-${w}-all.png`) });
        await page.goto(`${APP}/sales/visit/${v1}?step=try`);
        await page.getByTestId('sv-qr').waitFor({ timeout: 25000 }); await page.waitForTimeout(200);
        bits.push(...(await fits(page)).map(x => `try on: ${x}`));
        await page.screenshot({ path: path.join(shots, `visit-${w}-try.png`) });
        await page.goto(`${APP}/sales/visit/${v1}?step=bring`);
        await page.getByTestId('sv-bring').waitFor({ timeout: 25000 });
        bits.push(...(await page.evaluate(() => { const o = []; if (document.documentElement.scrollWidth > innerWidth) o.push('bring: wider than the screen'); const s = [...document.querySelectorAll('.sv-step')]; if (s.at(-1).getBoundingClientRect().right > innerWidth + 1) o.push('bring: the steps run off the screen'); for (const w of document.querySelectorAll('.sv-words')) { const box = w.closest('li').getBoundingClientRect(), r = w.getBoundingClientRect(), n = w.querySelector('strong').textContent.slice(0, 20); if (r.width < box.width * 0.55) o.push(`bring: only ${Math.round(100 * r.width / box.width)}% of the row for "${n}"`); if (w.scrollWidth > w.clientWidth + 1 || r.right > box.right + 1) o.push(`bring: "${n}" is cut`); const p = w.querySelector('.sv-price'); if (p && p.getBoundingClientRect().height > 30) o.push(`bring: the price of "${n}" is broken`); } for (const b of document.querySelectorAll('.sv-list .sv-box')) { const r = b.getBoundingClientRect(); if (Math.abs(r.width - r.height) > 1) { o.push(`bring: a tick box is ${Math.round(r.width)}x${Math.round(r.height)}, ${getComputedStyle(b).minHeight} ${getComputedStyle(b).padding}`); break; } } if (new Set(s.map(x => Math.round(x.getBoundingClientRect().top))).size > 1) o.push('bring: the steps are not on one row'); return o; })));
        await page.screenshot({ path: path.join(shots, `visit-${w}-bring.png`), fullPage: true });
        await page.goto(`${APP}/sales/visit/${v1}?step=how`);
        await page.getByTestId('sv-how').waitFor({ timeout: 25000 });
        if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) bits.push('how: wider than the screen');
        await page.screenshot({ path: path.join(shots, `visit-${w}-how.png`), fullPage: true });
        check(`${name} (${w}x${h}): everything is in place`, bits.length === 0, bits);
        await page.context().close();
      }
    }
    check('no page error anywhere', errors.length === 0, errors);
  } finally {
    clearTimeout(late);
    await Promise.race([browser.close().catch(() => {}), new Promise(ok => setTimeout(ok, 5000))]);
    const refs = made.map(x => `'${x}'`).join(',') || "''";
    try { sql('select 1'); } catch { /* the first call after a stop can be cut short */ }
    sql(`delete from inventory_product_images where id like '${MARK}%'`);
    sql(`delete from fitting_room_pieces where room_code in (select code from fitting_rooms where ref in (${refs}))`);
    sql(`delete from fitting_rooms where ref in (${refs})`);
    sql(`delete from crm.timeline_events where ref in (${made.map(x => `'visit:${x}'`).join(',') || "''"})`);
    sql(`delete from crm.sales_visits where id in (${refs})`);
  }
  console.log(`\n${good} passed, ${bad} failed`);
  process.exitCode = bad ? 1 : 0;
}
// Edge can hang on closing when the computer is short of memory: the run is over, so leave.
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => process.exit());
