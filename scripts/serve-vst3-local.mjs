// Standalone Toolbox server for an explicitly configured local VST3 host. Loopback-only.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { createVst3Launcher } = require('../native-vst3-launcher.cjs');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function localToolboxServer({ launcher = createVst3Launcher({ python: process.env.TOOLBOX_VST3_PYTHON, host: process.env.TOOLBOX_VST3_HOST }) } = {}) {
  const files = { '/': ['index.html', 'text/html; charset=utf-8'], '/index.html': ['index.html','text/html; charset=utf-8'], '/icon.png': ['icon.png','image/png'] };
  const send = (res, code, payload) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(payload)); };
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader('Permissions-Policy', 'midi=(self), microphone=(self), camera=()');
    const host = `127.0.0.1:${server.address().port}`;
    if (req.headers.host !== host) return send(res, 403, { ok: false });
    if (req.url === '/vst3/host' && req.method === 'POST') {
      if (req.headers.origin !== `http://${host}` || req.headers['sec-fetch-site'] !== 'same-origin' || req.headers['content-type'] !== 'application/json') return send(res, 403, {ok:false});
      let body = '', tooLarge = false;
      req.on('data', chunk => { if (!tooLarge) { body += chunk; if (body.length > 32) { tooLarge = true; body = ''; } } });
      req.on('end', async () => {
        if (tooLarge || body !== '{}') return send(res, 400, {ok:false});
        try { const result = await launcher.open(); send(res, result.ok ? 200 : 503, result); }
        catch (_) { send(res, 503, {ok:false,error:'Native VST3 host unavailable'}); }
      });
      return;
    }
    if (!['GET','HEAD'].includes(req.method) || !files[req.url]) return send(res, 404, {ok:false});
    const [file,type] = files[req.url]; res.setHeader('Content-Type',type);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(path.join(root,file)).on('error', () => res.destroy()).pipe(res);
  });
  return server;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 5307);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local port');
  localToolboxServer().listen(port, '127.0.0.1', () => console.log(`Toolbox local-only: http://127.0.0.1:${port}/`));
}
