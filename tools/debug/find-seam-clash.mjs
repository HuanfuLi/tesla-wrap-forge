// List texels inside a 3D box (metres, car frame: front = -Z, left = -X, up = +Y) where two neighbouring texels took
// different views in the bake and have very different colours: hard seams worth tracing with trace-texel.mjs.
// ANY=1 also lists strong colour steps inside one view.
// usage: [CAR=model3_classic] [ANY=1] node tools/debug/find-seam-clash.mjs <bake.png> x0,x1 y0,y1 z0,z1
import fs from 'fs'; import { PNG } from 'pngjs';
import { loadCar } from '../../src/scene.mjs'; import { rasterUV } from '../../src/uvraster.mjs';
const [bakePath, bx, by, bz] = process.argv.slice(2), [x0, x1] = bx.split(',').map(Number), [y0, y1] = by.split(',').map(Number), [z0, z1] = bz.split(',').map(Number);
const { car, prims } = await loadCar(process.env.CAR || 'model3_classic'), tpl = PNG.sync.read(fs.readFileSync(car.template)), W = tpl.width;
const T = rasterUV(prims.filter(p => p.cat === 'paint'), W, tpl.height);
const b = PNG.sync.read(fs.readFileSync(bakePath)), v = PNG.sync.read(fs.readFileSync(bakePath.replace(/\.png$/, '.views.png')));
const out = [];
for (let k = 0; k < T.n; k++) { if (!T.mask[k]) continue; const P = [0, 1, 2].map(i => T.P[k * 3 + i]);
  if (P[0] < x0 || P[0] > x1 || P[1] < y0 || P[1] > y1 || P[2] < z0 || P[2] > z1) continue;
  for (const j of [k + 1, k + W]) { if (!T.mask[j]) continue;
    const dv = process.env.ANY ? true : [0, 1, 2].some(c => v.data[k * 4 + c] !== v.data[j * 4 + c]), dc = [0, 1, 2].reduce((s, c) => s + Math.abs(b.data[k * 4 + c] - b.data[j * 4 + c]), 0);
    if (dv && dc > 150) out.push([k % W, Math.floor(k / W), dc, P.map(x => x.toFixed(3))]); } }
console.log(out.length, 'clashing view boundaries'); for (const o of out.slice(0, 12)) console.log(JSON.stringify(o));
