// Receives images sent by the XFER button (tools/xfer_inject.js) from the image model's tab, into the folder given.
// Listens on 127.0.0.1:8765 only. Stop it with Ctrl+C when done.
// usage: node tools/recv.mjs <folder>      e.g. node tools/recv.mjs out/model3_classic/inbox
// How: the button opens this page as a popup; the page tells its opener it is ready; the opener posts the image
// blob to it; the page POSTs the blob here (same origin, so no CORS) and reports back.
import http from 'http'; import fs from 'fs'; import path from 'path';

const out = process.argv[2];
if (!out) throw new Error('usage: node tools/recv.mjs <folder>');
fs.mkdirSync(out, { recursive: true });
const PAGE = `<!doctype html><title>recv</title><body>ready<script>
window.addEventListener('message', async e => {
  const { name, blob } = e.data || {}; if (!name) return;
  const r = await fetch('/' + encodeURIComponent(name), { method: 'POST', body: blob });
  document.body.append(' | ' + name + ': ' + await r.text());
  e.source.postMessage({ done: name }, '*');
});
if (window.opener) window.opener.postMessage({ ready: 1 }, '*');
</script>`;
http.createServer((req, res) => {
  if (req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(PAGE); }
  if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
  const name = path.basename(decodeURIComponent(new URL(req.url, 'http://x').pathname)) || 'upload.bin';
  const parts = []; req.on('data', d => parts.push(d));
  req.on('end', () => { const buf = Buffer.concat(parts); fs.writeFileSync(path.join(out, name), buf);
    console.log(`${path.join(out, name)} ${buf.length} bytes`); res.writeHead(200); res.end(`ok ${buf.length}`); });
}).listen(8765, '127.0.0.1', () => console.log(`receiving into ${out} on http://127.0.0.1:8765`));
