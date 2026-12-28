import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };

/**
 * The website's host (Vercel) on this computer: serves a build and does what its vercel.json says, in its order. What is
 * passed on to the live server there goes to `api` here, and comes from the host's address (203.0.113.7), as on live.
 */
export async function webHost({ dist, vercel, at, port, api }) {
  const { rewrites } = JSON.parse(fs.readFileSync(vercel, 'utf8'));
  const to = new URL(api);
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]), file = path.join(dist, p);
    if (p !== '/' && fs.existsSync(file) && fs.statSync(file).isFile()) { res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }); return fs.createReadStream(file).pipe(res); }
    const rule = rewrites.find(r => new RegExp(`^${r.source.replace('/:path*', '(?:/.*)?')}$`).test(p));
    if (/^https:/.test(rule.destination)) {
      const up = http.request({ hostname: to.hostname, port: to.port, method: req.method, path: req.url, headers: { ...req.headers, host: to.host, 'x-forwarded-for': '203.0.113.7' } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
      res.on('close', () => up.destroy());
      return req.pipe(up);
    }
    res.writeHead(200, { 'content-type': 'text/html' }); return fs.createReadStream(path.join(dist, 'index.html')).pipe(res);
  });
  await new Promise(ok => server.listen(port, at, ok));
  return { stop() { server.close(); server.closeAllConnections(); } };
}

/** The browser says it is Apple's, as Safari and every iPhone browser do. */
export const sayApple = (ctx) => ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'vendor', { get: () => 'Apple Computer, Inc.' }));
