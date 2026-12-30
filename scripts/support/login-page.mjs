import http from 'node:http';

/**
 * A stand-in for the website's one login page (Inventory's PLAN-one-login-page.md), as agreed on 30 Dec: it gets app=crm and
 * c, posts the password to CRM's /auth/login without cookies, shows CRM's words as they are, lets the person choose a shop,
 * and goes back to CRM with the code. `state.mode`: 'up', 'down' (an error page), 'hangs' (no answer).
 */
export async function loginPage({ port, api, app }) {
  const state = { mode: 'up', asked: [] };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const page = `<!doctype html><title>Log in</title><h1>Log in to Scaleezy</h1><form><input id=e aria-label=Email><input id=p type=password aria-label=Password><button>Log in</button></form><p role=alert></p><div id=shops></div>
<script>
const c = new URLSearchParams(location.search).get('c'), say = t => document.querySelector('[role=alert]').textContent = t;
async function go(clientId) {
  const r = await fetch('${api}/auth/login', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: e.value, password: p.value, handover: c, ...(clientId ? { clientId } : {}) }) });
  const b = await r.json();
  if (b.requiresWorkspaceSelection) { shops.replaceChildren(...b.workspaces.map(w => Object.assign(document.createElement('button'), { textContent: w.name || w.clientId, onclick: () => go(w.clientId) }))); return; }
  if (!b.handover) return say(b.message);
  location.assign('${app}/open#h=' + b.handover);
}
document.querySelector('form').onsubmit = ev => { ev.preventDefault(); go(); };
</script>`;
  const server = http.createServer((req, res) => {
    state.asked.push(req.url);
    if (state.mode === 'hangs') return undefined;
    if (state.mode === 'down') { res.writeHead(503, { 'content-type': 'text/html' }); return res.end('Service unavailable'); }
    if (req.url.startsWith('/favicon.png')) { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(png); }
    res.writeHead(200, { 'content-type': 'text/html' }); return res.end(page);
  });
  await new Promise(ok => server.listen(port, '127.0.0.1', ok));
  return { state, stop() { server.close(); server.closeAllConnections(); } };
}
