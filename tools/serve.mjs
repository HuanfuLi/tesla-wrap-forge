// Serve a folder on http://127.0.0.1:<port>/, local only. For browser tools that can't open file:// pages (the 3D
// viewer from scripts/build-viewer.mjs opens by double-click otherwise).
// usage: node tools/serve.mjs <folder> [port]   (no port: a free one is picked and printed)
import http from 'http'; import fs from 'fs'; import path from 'path';

const [dir, port = 0] = process.argv.slice(2);
if (!dir) throw new Error('usage: node tools/serve.mjs <folder> [port]');
const root = path.resolve(dir), TYPES = { '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.js': 'text/javascript' };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': fs.statSync(f).size });
  fs.createReadStream(f).pipe(res);
}).listen(Number(port), '127.0.0.1', function () { console.log(`serving ${root} on http://127.0.0.1:${this.address().port}/`); });
