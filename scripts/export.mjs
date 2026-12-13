// Turn a baked UV texture into a Paint Shop wrap:
//  1. texels no view saw well (alpha < MIN) are filled from their neighbours (grow inwards, island by island);
//  2. alpha = the official template's alpha; colour is padded PAD texels into the transparent gutter;
//  3. PNG, 512..1024 px, <= 1 MB, filename <= 30 chars of [A-Za-z0-9_ ];
//  4. builds the 3D viewer for it (scripts/build-viewer.mjs), so every exported wrap has one to show the user.
// usage: node scripts/export.mjs <car> <baked.png> <Name>   -> out/<car>/wrap/<Name>.png
import fs from 'fs'; import { PNG } from 'pngjs'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
import { getCar } from '../src/scene.mjs';
import { readImage, writePNG } from '../src/image.mjs';

const [carName, bakedPath, name] = process.argv.slice(2);
if (!/^[A-Za-z0-9_ ]{1,26}$/.test(name)) throw new Error('name: 1-26 chars of [A-Za-z0-9_ ] (".png" makes 30)');
const tpl = PNG.sync.read(fs.readFileSync(getCar(carName).template)), bake = readImage(bakedPath);
const W = tpl.width, H = tpl.height, n = W * H, MIN = 0.15 * 255;
if (bake.width !== W || bake.height !== H) throw new Error('baked texture must be at template resolution');
const inside = k => tpl.data[k * 4 + 3] > 0;
const rgb = new Float32Array(n * 3), known = new Uint8Array(n);
let holes = 0;
for (let k = 0; k < n; k++) {
  if (!inside(k)) continue;
  const a = bake.data[k * 4 + 3];
  if (a >= MIN) { known[k] = 1; for (let c = 0; c < 3; c++) rgb[k * 3 + c] = bake.data[k * 4 + c]; } else holes++;
}
// Grow known colour into holes, one ring per pass, only through texels inside the template.
let left = holes, pass = 0;
while (left > 0 && pass < 400) {
  const add = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x; if (known[k] || !inside(k)) continue;
    let r = 0, g = 0, b = 0, m = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = yy * W + xx; if (known[j]) { r += rgb[j * 3]; g += rgb[j * 3 + 1]; b += rgb[j * 3 + 2]; m++; }
    }
    if (m) add.push([k, r / m, g / m, b / m]);
  }
  if (!add.length) break;
  for (const [k, r, g, b] of add) { rgb[k * 3] = r; rgb[k * 3 + 1] = g; rgb[k * 3 + 2] = b; known[k] = 1; }
  left -= add.length; pass++;
}
// Edge padding: carry each island's colour PAD texels out into the transparent gutter (alpha stays 0). The official
// examples leave the gutter black; any renderer that filters or mipmaps the texture then mixes that black into
// every panel edge, which showed as dark jagged rims along all edges in the viewer.
// whatever no growth reached (a strip island with no interior, e.g. the beltline lips) keeps the bake's colour
let kept = 0; for (let k = 0; k < n; k++) if (inside(k) && !known[k] && bake.data[k * 4 + 3] > 0) { for (let c = 0; c < 3; c++) rgb[k * 3 + c] = bake.data[k * 4 + c]; known[k] = 1; kept++; }
const PAD = 8; let padded = 0;
for (let pass2 = 0; pass2 < PAD; pass2++) {
  const add = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x; if (known[k]) continue;
    let r = 0, g = 0, b = 0, m = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = yy * W + xx; if (known[j]) { r += rgb[j * 3]; g += rgb[j * 3 + 1]; b += rgb[j * 3 + 2]; m++; } }
    if (m) add.push([k, r / m, g / m, b / m]);
  }
  for (const [k, r, g, b] of add) { rgb[k * 3] = r; rgb[k * 3 + 1] = g; rgb[k * 3 + 2] = b; known[k] = 1; }
  padded += add.length;
}
const out = { width: W, height: H, data: Buffer.alloc(n * 4) };
for (let k = 0; k < n; k++) {
  for (let c = 0; c < 3; c++) out.data[k * 4 + c] = Math.round(rgb[k * 3 + c]);
  out.data[k * 4 + 3] = tpl.data[k * 4 + 3];
}
fs.mkdirSync(`out/${carName}/wrap`, { recursive: true });
const file = `out/${carName}/wrap/${name}.png`;
writePNG(file, out);
const size = fs.statSync(file).size;
console.log(file, `${W}x${H}`, `${(size / 1024).toFixed(0)} KB`, `filled ${holes} texels in ${pass} passes, ${left - kept} left (${kept} strip texels kept), padded ${padded} gutter texels`, size > 1048576 ? '!! OVER 1 MB' : 'ok');
const viewer = spawnSync(process.execPath, [fileURLToPath(new URL('./build-viewer.mjs', import.meta.url)), carName, file], { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
if (viewer.status !== 0) throw new Error('build-viewer failed');
const page = viewer.stdout.trim().split(/\s+/)[0];
console.log(`3D viewer: ${page}\n  -> give the user this path with the renders, every time (they double-click it to open it in Chrome)`);
