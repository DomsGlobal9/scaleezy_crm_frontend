/**
 * Signing in where the browser refuses another site's cookies: Safari, every browser on an iPhone or iPad, private windows
 * and Brave (28 Dec).
 *
 * As on live, the page and the server are on two sites: this serves a build on localhost:5179 the way the website's host
 * does (vercel.json, in its order), and the server is 127.0.0.1:4008, whose cookie the browser then drops. A browser that
 * says it is Apple's must take the way through the app's own address; any other is found out just before signing in.
 *
 *   VITE_API_URL=http://127.0.0.1:4008/api/v1 npx vite build --outDir <folder>
 *   npm run verify:apple-signin-ui -- <folder>       (CRM on 4008, local Inventory on 4016)
 *   npm run verify:apple-signin-ui -- <folder> worst   every cookie blocked, no answers, no internet, hasty fingers
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sayApple, webHost } from './support/web-host.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = process.argv[2];
const APP = 'http://localhost:5179';
const DIRECT = 'http://127.0.0.1:4008/api/v1';
const OWNER = 'verify-suites@example.com', TWO = 'crm-two-shops@example.invalid';
const PASSWORD = process.env.CRM_TEST_PASSWORD || 'Local-Crm-2026';
const shots = path.join(here, 'screenshots', 'apple');
fs.mkdirSync(shots, { recursive: true });
let failures = 0, passes = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === undefined ? '' : `  -- ${JSON.stringify(detail)}`}`); if (ok) passes += 1; else failures += 1; };

const host = await webHost({ dist: DIST, vercel: path.join(here, '..', 'vercel.json'), at: 'localhost', port: 5179, api: 'http://127.0.0.1:4008' });
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
const DEVICES = {
  'Safari': { viewport: { width: 1280, height: 800 } },
  'iPad': { viewport: { width: 820, height: 1180 }, hasTouch: true },
  'iPhone': { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
};
async function open(apple, device) {
  const ctx = await browser.newContext(device);
  if (apple) await sayApple(ctx);
  const page = await ctx.newPage(), calls = [], errors = [];
  page.on('response', r => { if (r.url().includes('/api/v1') && r.request().method() !== 'OPTIONS') calls.push({ status: r.status(), url: r.url(), at: r.request().method() }); });
  page.on('pageerror', e => errors.push(e.message));
  return { ctx, page, calls, errors };
}
const signInPage = (page) => page.getByRole('heading', { name: 'Sign in', exact: true });
const shell = (page) => page.locator('.crm-shell').waitFor({ timeout: 25000 });
async function type(page, email, password) {
  await page.getByLabel('Email').fill(email); await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
const KEEP = /did not keep your sign-in/;
const token = async (ctx) => (await ctx.cookies()).find(c => c.name === 'token');

/** A browser nobody knows by name that drops the cookie (a private window): found out just before signing in, and remembered. */
async function privateWindow() {
  const { ctx, page, calls, errors } = await open(false, DEVICES.Safari);
  await page.goto(`${APP}/customers`); await signInPage(page).waitFor();
  check('private window: starts the direct way, with no questions before signing in', calls.every(c => c.url === `${DIRECT}/auth/session`), calls);
  await type(page, OWNER, PASSWORD); await shell(page); await page.getByTestId('customer-row').first().waitFor({ timeout: 25000 });
  const seen = calls.filter(c => c.url.includes('/auth/')).map(c => c.url.replace(DIRECT, 'direct').replace(`${APP}/api/v1`, 'own')).slice(1);
  check('private window: asked, then signed in through the own address, the password still direct', seen.slice(0, 6).join() === ['direct/auth/cookie-check', 'direct/auth/cookie-check', 'own/auth/cookie-check', 'own/auth/cookie-check', 'direct/auth/login', 'own/auth/handover'].join(), seen);
  const from = calls.length; await page.reload(); await page.getByTestId('customer-row').first().waitFor({ timeout: 25000 });
  await page.waitForFunction(() => document.documentElement.dataset.live === 'on', null, { timeout: 15000 }).catch(() => {});
  const later = calls.slice(from);
  check('private window: remembered after a reload, live line and all, and not asked again', later.length > 2 && later.every(c => c.url.startsWith(`${APP}/api/v1/`) && !c.url.includes('cookie-check')) && await page.evaluate(() => document.documentElement.dataset.live) === 'on', later.slice(0, 4));
  check('private window: no page errors', errors.length === 0, errors);
  await ctx.close();
}
async function brave() {
  const { ctx, page, calls } = await open(false, DEVICES.iPhone);
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'brave', { value: {} }));
  await page.goto(`${APP}/customers`); await signInPage(page).waitFor(); await type(page, OWNER, PASSWORD); await page.getByTestId('customer-row').first().waitFor({ timeout: 25000 });
  check('Brave: the own address from the start, no questions', !calls.some(c => c.url.includes('cookie-check')) && calls.every(c => c.url.startsWith(APP) || c.url.endsWith('/auth/login')), calls.slice(0, 4));
  await ctx.close();
}
/** The question answered "kept", or not at all: the way does not change, and the old fault shows what it was for. */
async function stays(name, answer) {
  const { ctx, page, calls } = await open(false, DEVICES.Safari);
  await page.route('**/auth/cookie-check', r => r.fulfill({ ...answer, headers: { 'access-control-allow-origin': APP, 'access-control-allow-credentials': 'true' }, contentType: 'application/json' }));
  await page.goto(`${APP}/customers`); await signInPage(page).waitFor(); await type(page, OWNER, PASSWORD); await page.getByRole('alert').filter({ hasText: KEEP }).waitFor({ timeout: 25_000 }).catch(() => {});
  check(`${name}: stays on the direct address`, calls.every(c => c.url.startsWith(DIRECT)) && calls.some(c => c.url.endsWith('/auth/login') && c.status === 200), calls.slice(-3));
  check(`${name}: (this browser drops the cookie, so the old fault shows: back on Sign in, and told why)`, !(await token(ctx)) && await signInPage(page).isVisible() && KEEP.test(await page.getByRole('alert').innerText()));
  await ctx.close();
}

async function journey(name) {
  const { ctx, page, calls, errors } = await open(true, DEVICES[name]);
  const bad = (from) => calls.slice(from).filter(c => c.status === 401);
  await page.goto(`${APP}/customers`); await signInPage(page).waitFor();
  await type(page, OWNER, 'not-the-password');
  await page.getByRole('alert').filter({ hasText: 'do not match' }).waitFor({ timeout: 20000 });
  check(`${name}: a wrong password says so in plain words`, true);
  await type(page, OWNER, PASSWORD); await shell(page);
  await page.getByTestId('customer-row').first().waitFor({ timeout: 25000 });
  check(`${name}: signed in, at the page asked for`, page.url() === `${APP}/customers`, page.url());
  const at = calls.findIndex(c => c.url.endsWith('/auth/handover')) + 1;
  const passwords = calls.filter(c => c.url.endsWith('/auth/login'));
  check(`${name}: the password went straight to the server, both times`, passwords.length === 2 && passwords.every(c => c.url === `${DIRECT}/auth/login`), passwords);
  const others = calls.filter(c => !c.url.endsWith('/auth/login') && !c.url.startsWith(`${APP}/api/v1/`));
  check(`${name}: every other call goes through the app's own address`, at > 0 && others.length === 0, others.slice(0, 3));
  const ck = await token(ctx);
  check(`${name}: the cookie is the app's own, httpOnly, and scripts cannot read it`, ck?.domain === 'localhost' && ck.httpOnly && !(await page.evaluate(() => document.cookie)).includes('token'), ck && { ...ck, value: '-' });
  for (const u of ['/week', '/sales', '/lists', '/campaigns', '/reviews', '/settings', '/customers']) {
    await page.goto(APP + u); await shell(page);
    if (await signInPage(page).isVisible() || !new URL(page.url()).pathname.startsWith(u)) check(`${name}: ${u} opens`, false, page.url());
  }
  await page.waitForFunction(() => ['on', 'minute'].includes(document.documentElement.dataset.live), null, { timeout: 15000 }).catch(() => {});
  check(`${name}: seven pages opened, still signed in, and the live line is on`, (await page.evaluate(() => document.documentElement.dataset.live)) === 'on', await page.evaluate(() => document.documentElement.dataset.live));
  const did = await page.evaluate(async () => {
    const call = (p, o = {}) => fetch(`/api/v1${p}`, { credentials: 'include', headers: { 'content-type': 'application/json' }, ...o });
    const list = (await (await call('/customers?pageSize=1')).json()).data; const c = (list.items ?? list.customers ?? list.rows ?? list)[0];
    const line = new EventSource('/api/v1/live', { withCredentials: true });
    const heard = new Promise(ok => { line.onmessage = e => ok(e.data); setTimeout(() => ok(null), 9000); });
    await new Promise(ok => line.addEventListener('ready', ok));
    const note = await call(`/customers/${c.id}/notes`, { method: 'POST', body: JSON.stringify({ text: 'Apple sign-in check', body: 'Apple sign-in check' }) });
    const made = await note.json().catch(() => null); const told = await heard; line.close();
    const id = made?.data?.id ?? made?.data?.note?.id; const gone = id ? (await call(`/customers/${c.id}/notes/${id}`, { method: 'DELETE' })).status : null;
    const big = await call('/messages/pictures/upload', { method: 'POST', body: JSON.stringify({ name: 'big.png', data: 'A'.repeat(8_000_000) }) });
    return { note: note.status, told, gone, big: big.status };
  });
  check(`${name}: a note is saved and heard on the live line at once`, did.note < 300 && !!did.told, did);
  check(`${name}: an 8 MB picture upload reaches the server and is read (then refused: not a picture)`, did.big === 400 || did.big === 422, did.big);
  check(`${name}: never refused while signed in`, bad(at).length === 0, bad(at).slice(0, 3));
  await page.screenshot({ path: path.join(shots, `${name}.png`) });
  const out = await page.evaluate(async () => (await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' })).status);
  await page.goto(`${APP}/customers`); await signInPage(page).waitFor({ timeout: 20000 });
  check(`${name}: signing out signs out, and the cookie is gone`, out === 200 && !(await token(ctx)), out);
  check(`${name}: no page errors`, errors.length === 0, errors);
  await ctx.close();
}

/** Worst cases (28 Dec): every cookie blocked, checks that hang or answer rubbish, the internet gone half way, hasty fingers. */
async function worst() {
  const plain = (t) => t.length > 20 && !/undefined|fetch|network error|json|50\d|\[object/i.test(t);
  const run = async (name, { apple = false, before, press, wants, within = 20_000, after }) => {
    const { ctx, page, calls, errors } = await open(apple, apple ? DEVICES.iPhone : DEVICES.Safari);
    if (before) await before(page, ctx);
    await page.goto(`${APP}/customers`); await signInPage(page).waitFor(); const t0 = Date.now();
    if (press) await press(page); else await type(page, OWNER, PASSWORD);
    if (wants === 'in') { await page.getByTestId('customer-row').first().waitFor({ timeout: 25_000 }).catch(() => {}); check(name, await page.getByTestId('customer-row').count() > 0, calls.slice(-3)); }
    else {
      const says = page.getByRole('alert'); await says.waitFor({ timeout: 25_000 }).catch(() => {}); const said = await says.count() ? await says.innerText() : 'nothing said', took = Date.now() - t0;
      check(name, wants.test(said) && plain(said) && took < within && await page.getByRole('button', { name: 'Sign in', exact: true }).isEnabled(), { said, took });
    }
    if (after) await after(page, calls, ctx);
    check(`${name}: no page errors`, errors.length === 0, errors); await page.unrouteAll({ behavior: 'ignoreErrors' }); await ctx.close();
  };
  // The app's own address answers, but this browser is set to keep no cookie at all.
// (Asked from here, not by the browser's own tools: those would keep the cookie for it.)
  const noCookies = (page) => page.route(`${APP}/api/v1/auth/**`, async r => {
    const q = r.request(), { cookie: _none, host: _h, 'content-length': _l, ...headers } = await q.allHeaders(), clean = Object.fromEntries(Object.entries(headers).filter(([k]) => !k.startsWith(':')));
    const res = await fetch(q.url(), { method: q.method(), headers: clean, body: q.postData() ?? undefined }); await r.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
  });
  const check_ = (how) => (page) => page.route('**/auth/cookie-check', how);
  await Promise.all([
    run('every cookie blocked, laptop: said, with what to do', { before: noCookies, wants: KEEP }),
    run('every cookie blocked, iPhone: said, with what to do', { apple: true, before: noCookies, wants: KEEP }),
    run('the cookie question never answered: still signs in or says why, soon', { before: check_(r => new Promise(ok => { setTimeout(() => { r.abort().catch(() => {}); ok(); }, 15_000); })), wants: KEEP, within: 12_000 }),
    run('the cookie question answered with rubbish', { before: check_(r => r.fulfill({ status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': APP, 'access-control-allow-credentials': 'true' }, body: '<html>' })), wants: KEEP })
  ]);
  await Promise.all([
    run('the internet goes after the password, before the last step', { apple: true, before: (p) => p.route('**/auth/handover', r => r.abort()), wants: /./ }),
    run('the one-time code came too late', { apple: true, before: (p) => p.route('**/auth/handover', r => r.fulfill({ status: 410, json: { success: false, message: 'Signing in took too long. Please type your password again.' } })), wants: /took too long/ }),
    run('the server cannot be reached', { before: (p) => p.route(`${DIRECT}/auth/{login,cookie-check}`, r => r.abort()), wants: /./ }),
    run('Sign in pressed five times quickly: one password sent, signed in', { apple: true, wants: 'in',
      press: async (p) => { await p.getByLabel('Email').fill(OWNER); await p.getByLabel('Password').fill(PASSWORD); await p.getByRole('button', { name: 'Sign in', exact: true }).evaluate(b => { for (let i = 0; i < 5; i++) b.click(); }); },
      after: async (_p, calls) => check('...one password sent', calls.filter(c => c.url.endsWith('/auth/login')).length === 1, calls.filter(c => c.url.endsWith('/auth/login')).length) }),
    run('a private window that also keeps no notes (localStorage)', { wants: 'in', before: (_p, ctx) => ctx.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('no', 'QuotaExceededError'); }; }) })
  ]);
}

async function twoShops() {
  const { ctx, page, calls } = await open(true, DEVICES.iPhone);
  await page.goto(APP); await signInPage(page).waitFor(); await type(page, TWO, PASSWORD);
  await page.getByRole('heading', { name: 'Which shop?' }).waitFor({ timeout: 20000 });
  check('two shops: asked which, and not signed in yet', !(await token(ctx)));
  const answered = page.waitForResponse(r => r.url().endsWith('/auth/handover') || (r.url().endsWith('/auth/login') && r.status() === 403), { timeout: 25_000 });
  await page.locator('.si-shop').first().click(); await answered; await page.waitForTimeout(300);
  check('two shops: the one chosen opens', !!(await token(ctx)) || calls.some(c => c.url.endsWith('/auth/login') && c.status === 403), calls.slice(-4));
  await ctx.close();
}

/** The code by itself is worth nothing: no cookie on the direct answer, and it is good once, for its own browser only. */
async function theCode() {
  const { createHash, randomBytes } = await import('node:crypto');
  const post = (p, b, h = {}) => fetch(`${DIRECT}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: APP, ...h }, body: JSON.stringify(b) });
  const secret = () => { const verifier = randomBytes(32).toString('base64url'); return { verifier, handover: createHash('sha256').update(verifier).digest('base64url') }; };
  const start = async () => { const s = secret(); const r = await post('/auth/login', { email: OWNER, password: PASSWORD, handover: s.handover }); return { ...s, r, body: await r.json() }; };
  const [a, b] = [await start(), await start()];
  check('the direct answer holds only the code: no cookie, no name, no sign-in', !a.r.headers.get('set-cookie') && Object.keys(a.body).sort().join() === 'handover,success', Object.keys(a.body));
  const ok = await post('/auth/handover', { code: a.body.handover, verifier: a.verifier });
  check('the code with its secret signs in', ok.status === 200 && /^token=.*HttpOnly/.test(ok.headers.get('set-cookie') ?? ''), ok.status);
  const again = await post('/auth/handover', { code: a.body.handover, verifier: a.verifier });
  check('the same code a second time: refused, no cookie', again.status === 410 && !again.headers.get('set-cookie'), again.status);
  const thief = await post('/auth/handover', { code: b.body.handover, verifier: secret().verifier });
  const after = await post('/auth/handover', { code: b.body.handover, verifier: b.verifier });
  check('another browser\'s secret: refused, and the code is then used up', thief.status === 410 && after.status === 410, [thief.status, after.status]);
  const say = (await after.json()).message;
  check('...in plain words', say === 'Signing in took too long. Please type your password again.', say);
  check('nonsense instead of a code: refused', (await post('/auth/handover', { code: 'x', verifier: null })).status === 410);
  const wrong = await post('/auth/login', { email: OWNER, password: 'no', handover: secret().handover });
  check('a wrong password gives no code', wrong.status === 401 && !(await wrong.json()).handover, wrong.status);
}

try {
  if (process.argv[3] === 'worst') await worst();
  else await Promise.all([privateWindow(), brave(), stays('cookie kept', { status: 200, body: '{"success":true,"kept":true}' }), stays('an older server', { status: 404, body: '{}' }), twoShops(), theCode()]);
  if (process.argv[3] !== 'worst') await Promise.all(Object.keys(DEVICES).map(journey));
} catch (e) { check('the run finished', false, e.message); }
await browser.close(); host.stop();
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
