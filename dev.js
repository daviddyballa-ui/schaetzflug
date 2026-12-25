// Lokal spielen und testen: npm start. Gleiche Seiten wie online, die Datenbank läuft im Speicher.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { openDb } from './tools/db.mjs';
const PORT = Number(process.env.PORT) || 4173, ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
const lan = Object.entries(os.networkInterfaces()).flatMap(([n, l]) => l.map(a => ({ n, ...a }))).find(a => a.family === 'IPv4' && !a.internal && /^(en|eth|wl)/.test(a.n))?.address || 'localhost';
const { call } = await openDb();
http.createServer(async (req, res) => {
  const p = req.url.split('?')[0];
  const out = (code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-cache' }); res.end(body); };
  try {
    if (req.method === 'POST' && p === '/rest/v1/rpc/schaetzflug') {
      let b = ''; for await (const c of req) if ((b += c).length > 1e5) return out(413, 'text/plain', '');
      return out(200, 'application/json', JSON.stringify(await call(JSON.parse(b).m)));
    }
    if (p === '/config.js') return out(200, TYPES['.js'], `export const URL_DB = '', KEY = 'lokal', BASE = 'http://${lan}:${PORT}/';`);
    const f = path.join(ROOT, p === '/' ? 'index.html' : path.normalize(decodeURIComponent(p)));
    if (!f.startsWith(ROOT + path.sep)) throw 0;
    out(200, TYPES[path.extname(f)] || 'text/plain', await readFile(f));
  } catch (e) { if (e?.code !== 'ENOENT' && e !== 0) console.error(e); out(404, 'text/plain; charset=utf-8', 'Nicht gefunden'); }
}).listen(PORT, () => console.log(`Großer Bildschirm: http://localhost:${PORT}/host.html\nHandys im WLAN:    http://${lan}:${PORT}/`));
