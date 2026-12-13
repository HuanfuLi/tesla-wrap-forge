// Overview of reference images: tiles every PNG/JPEG under a folder into numbered contact sheets, so the agent can
// look at all of them at once (Node only; no ffmpeg or ImageMagick needed). Prints which file is which tile, and lists
// files it cannot read (WebP, HEIC, GIF...) to open one by one.
// usage: node tools/contact-sheet.mjs <folder> <out-prefix>   -> <out-prefix>_1.png, _2.png ... (12 tiles each)
import fs from 'fs'; import path from 'path';
import { readImage, writePNG } from '../src/image.mjs';

const [dir, prefix] = process.argv.slice(2);
if (!dir || !prefix) throw new Error('usage: node tools/contact-sheet.mjs <folder> <out-prefix>');
const files = fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, String(f)))
  .filter(f => fs.statSync(f).isFile() && !/(^|[\\/])(\.|__MACOSX)/.test(f)).sort();
const TW = 360, TH = 480, COLS = 4, ROWS = 3, PER = COLS * ROWS, PAD = 8;
const ok = [], skipped = [];
for (const f of files) {
  if (!/\.(png|jpe?g)$/i.test(f)) { if (!/\.(txt|md|json|zip)$/i.test(f)) skipped.push(f); continue; }
  try { const im = readImage(f); ok.push({ f, im }); } catch { skipped.push(f); }
}
// tile number n is drawn as n small squares in the tile's top-left corner row (1-based), and listed below
for (let s = 0; s * PER < ok.length; s++) {
  const batch = ok.slice(s * PER, (s + 1) * PER), W = COLS * (TW + PAD) + PAD, H = ROWS * (TH + PAD) + PAD;
  const data = Buffer.alloc(W * H * 4, 255);
  batch.forEach(({ im }, i) => {
    const ox = PAD + (i % COLS) * (TW + PAD), oy = PAD + Math.floor(i / COLS) * (TH + PAD);
    const sc = Math.min(TW / im.width, TH / im.height), w = Math.floor(im.width * sc), h = Math.floor(im.height * sc);
    const x0 = ox + Math.floor((TW - w) / 2), y0 = oy + Math.floor((TH - h) / 2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = Math.min(im.width - 1, Math.floor(x / sc)), sy = Math.min(im.height - 1, Math.floor(y / sc));
      const si = (sy * im.width + sx) * 4, di = ((y0 + y) * W + x0 + x) * 4;
      data[di] = im.data[si]; data[di + 1] = im.data[si + 1]; data[di + 2] = im.data[si + 2]; data[di + 3] = 255;
    }
    const n = s * PER + i + 1; // n dots in rows of 10, red on white
    for (let d = 0; d < n; d++) for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
      const px = ox + 4 + (d % 10) * 13 + x, py = oy + 4 + Math.floor(d / 10) * 13 + y, o = (py * W + px) * 4;
      data[o] = 230; data[o + 1] = 20; data[o + 2] = 40; data[o + 3] = 255;
    }
  });
  const out = `${prefix}_${s + 1}.png`; fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  writePNG(out, { width: W, height: H, data });
  console.log(out);
  batch.forEach(({ f, im }, i) => console.log(`  ${s * PER + i + 1}. ${f} (${im.width}x${im.height})`));
}
if (!ok.length) console.log('no PNG or JPEG images found');
if (skipped.length) console.log('not readable here, open each directly:\n' + skipped.map(f => '  ' + f).join('\n'));
