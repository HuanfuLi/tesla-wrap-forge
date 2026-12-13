// Copy the newest image from the Downloads folder into the inbox, for images saved with the site's own download
// button (any image model, any agent, or by hand).
// usage: node tools/inbox.mjs <car> <name> [downloads dir]   -> out/<car>/inbox/<name>.<ext of the download>
//   downloads dir: default $DOWNLOADS, else ~/Downloads. Only files from the last 60 minutes count.
import fs from 'fs'; import path from 'path'; import os from 'os';
import { readImage } from '../src/image.mjs';

const [car, name, dir = process.env.DOWNLOADS || path.join(os.homedir(), 'Downloads')] = process.argv.slice(2);
if (!car || !name) throw new Error('usage: node tools/inbox.mjs <car> <name> [downloads dir]');
const recent = fs.readdirSync(dir).filter(f => /\.(png|jpe?g|webp)$/i.test(f))
  .map(f => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).filter(x => Date.now() - x.t < 3600e3).sort((a, b) => b.t - a.t);
if (!recent.length) throw new Error(`no image downloaded to ${dir} in the last hour`);
const src = path.join(dir, recent[0].f), ext = path.extname(src).toLowerCase().replace('.jpeg', '.jpg');
const out = `out/${car}/inbox/${name.replace(/\.[a-z]+$/i, '')}${ext}`;
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.copyFileSync(src, out);
let size = '';
try { const im = readImage(out); size = `${im.width}x${im.height}`; } catch { size = '(not decodable as PNG/JPEG: convert it first)'; }
console.log(`${src} -> ${out} ${size}`);
