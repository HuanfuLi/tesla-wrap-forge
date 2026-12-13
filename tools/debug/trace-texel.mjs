// Trace template texels through the bake, stage by stage (read-only). For each texel: its primitive (part), 3D
// position and normal; then for every view that faces it: the facing, how far it is behind the visible surface
// (depth test), and the exact sheet pixel the plain projection reads, with its colour. Also writes an 8x crop of the
// sheet around those pixels (marked green). Compare with the clay render at the same pixel to see which stage first
// goes wrong. Texel coordinates are in the wrap template (e.g. 1024x1024).
// usage: [CAR=model3_classic] [LAYOUT=ortho6b] node tools/debug/trace-texel.mjs <painted sheet> x,y [x,y ...]
//   -> prints the trace, writes out/<car>/debug/trace_crop.png
import fs from 'fs'; import { PNG } from 'pngjs';
import { loadCar } from '../../src/scene.mjs';
import { layoutFor } from '../../src/cameras.mjs';
import { makeCamera, rasterize, projector } from '../../src/raster.mjs';
import { sample } from '../../src/shade.mjs';
import { rasterUV } from '../../src/uvraster.mjs';
import { readImage, writePNG } from '../../src/image.mjs';
const [sheet, ...pts] = process.argv.slice(2), CAR = process.env.CAR || 'model3_classic';
const { car, prims } = await loadCar(CAR), layout = layoutFor(process.env.LAYOUT || 'ortho6b', car), img = readImage(sheet), scale = img.width / layout.width;
const tpl = PNG.sync.read(fs.readFileSync(car.template)), SS = 2, HW = tpl.width * SS;
const T = rasterUV(prims.filter(p => p.cat === 'paint'), HW, tpl.height * SS);
const cams = layout.cells.map(cell => { const cam = makeCamera(cell.view), G = rasterize(prims, cam, 2), proj = projector(cam, G.W, G.H);
  const lin = cam.isOrtho ? z => (z + 1) / 2 * 49.95 + 0.05 : z => 2 * 0.05 * 50 / (50.05 - z * 49.95); return { cell, cam, G, proj, lin }; });
const o = [0, 0, 0, 0], marks = [];
for (const s of pts) { const [tx, ty] = s.split(',').map(Number);
  for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) { const k = (ty * SS + dy) * HW + tx * SS + dx;
    if (!T.mask[k]) { console.log(`${tx},${ty} sub${dx}${dy}: not covered by mesh UV`); continue; }
    const P = [0, 1, 2].map(i => T.P[k * 3 + i]), N = [0, 1, 2].map(i => T.N[k * 3 + i]);
    const pr = prims.filter(p => p.cat === 'paint')[T.prim[k]] || {};
    let line = `${tx},${ty} sub${dx}${dy}: prim ${T.prim[k]} ${pr.node || ''}/${pr.material || ''} P=${P.map(v => v.toFixed(3))} N=${N.map(v => v.toFixed(2))}`;
    for (const { cell, cam, G, proj, lin } of cams) { proj(P[0], P[1], P[2], o); const px = Math.floor(o[0]), py = Math.floor(o[1]);
      if (px < 0 || py < 0 || px >= G.W || py >= G.H) continue;
      const dz = lin(o[2]) - lin(G.depth[py * G.W + px]), cs = -(N[0] * cam.dir[0] + N[1] * cam.dir[1] + N[2] * cam.dir[2]);
      if (cs <= 0.08) continue;
      const sx = (cell.x + o[0] / 2) * scale, sy = (cell.y + o[1] / 2) * scale, c = sample(img, sx / img.width, sy / img.height).map(v => Math.round(v * 255));
      const hitPrim = G.pid[py * G.W + px]; marks.push([sx, sy]);
      line += `\n     ${cell.name.padEnd(6)} cos ${cs.toFixed(2)} depth-behind ${(dz * 1000).toFixed(1)}mm (front prim ${hitPrim} ${prims[hitPrim]?.node || '-'}) sheet px ${sx.toFixed(1)},${sy.toFixed(1)} rgb ${c}`; }
    console.log(line); } }
// crop of the sheet around the marks, 8x, marks in green
if (marks.length) { const xs = marks.map(m => m[0]), ys = marks.map(m => m[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 12), y0 = Math.max(0, Math.floor(Math.min(...ys)) - 12), x1 = Math.min(img.width, Math.ceil(Math.max(...xs)) + 12), y1 = Math.min(img.height, Math.ceil(Math.max(...ys)) + 12), Z = 8;
  const out = { width: (x1 - x0) * Z, height: (y1 - y0) * Z, data: Buffer.alloc((x1 - x0) * Z * (y1 - y0) * Z * 4) };
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) { const sx = x0 + Math.floor(x / Z), sy = y0 + Math.floor(y / Z), q = (sy * img.width + sx) * 4, d = (y * out.width + x) * 4;
    out.data[d] = img.data[q]; out.data[d + 1] = img.data[q + 1]; out.data[d + 2] = img.data[q + 2]; out.data[d + 3] = 255; }
  for (const [mx, my] of marks) { const cx = Math.round((mx - x0) * Z), cy = Math.round((my - y0) * Z); for (let t = -3; t <= 3; t++) for (const [ax, ay] of [[cx + t, cy], [cx, cy + t]]) if (ax >= 0 && ay >= 0 && ax < out.width && ay < out.height) out.data.set([0, 255, 0, 255], (ay * out.width + ax) * 4); }
  const f = `out/${CAR}/debug/trace_crop.png`; fs.mkdirSync(`out/${CAR}/debug`, { recursive: true }); writePNG(f, out); console.log(`${f}: sheet ${x0},${y0}-${x1},${y1} x${Z}`); }
