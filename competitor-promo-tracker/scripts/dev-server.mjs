// Local preview: `npm run dev`, then open http://localhost:3000
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const api = { '/api/check': (await import('../api/check.mjs')).default, '/api/repo': (await import('../api/repo.mjs')).default };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (api[u.pathname]) {
    req.query = Object.fromEntries(u.searchParams);
    res.status = c => { res.statusCode = c; return res; };
    res.json = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    return api[u.pathname](req, res);
  }
  const p = new URL('../public' + (u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname), import.meta.url);
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': types[extname(p.pathname)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end('Not found'); }
}).listen(process.env.PORT || 3000, () => console.log('Preview on http://localhost:' + (process.env.PORT || 3000)));
