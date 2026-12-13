// Build a 3D viewer for one car and its wraps: ONE self-contained HTML file (mesh and wraps embedded) that opens by
// double-click, no server. Drag to orbit, switch wraps, open any wrap PNG. three.js loads from a CDN.
// usage: node scripts/build-viewer.mjs <car> <wrap.png> [wrap.png ...]   -> out/<car>/viewer/<first wrap>.html
// The page embeds Tesla's visualization mesh: keep it on this machine; never commit, upload or publish it.
import fs from 'fs'; import path from 'path';
import { Document, NodeIO } from '@gltf-transform/core';
import { loadCar } from '../src/scene.mjs';

const [carName, ...wraps] = process.argv.slice(2);
if (!carName) throw new Error('usage: node scripts/build-viewer.mjs <car> <wrap.png> [wrap.png ...]');
const dir = `out/${carName}/viewer`; fs.mkdirSync(dir, { recursive: true });
const { car, prims } = await loadCar(carName);
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('car'), groups = {};
for (const p of prims) (groups[p.cat] ??= []).push(p);
for (const [cat, list] of Object.entries(groups)) {
  let nv = 0, ni = 0; for (const p of list) { nv += p.P.length / 3; ni += p.I.length; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = cat === 'paint' ? new Float32Array(nv * 2) : null, I = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const p of list) {
    P.set(p.P, ov * 3); if (p.N) N.set(p.N, ov * 3); if (UV) UV.set(p.UV, ov * 2);
    for (let k = 0; k < p.I.length; k++) I[oi + k] = p.I[k] + ov;
    ov += p.P.length / 3; oi += p.I.length;
  }
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(I).setBuffer(buf))
    .setMaterial(doc.createMaterial(cat));
  if (UV) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(UV).setBuffer(buf));
  scene.addChild(doc.createNode(cat).setMesh(doc.createMesh(cat).addPrimitive(prim)));
}
const glb = await new NodeIO().writeBinary(doc);
const list = wraps.map(w => ({ label: path.basename(w).replace(/\.png$/i, ''), file: 'data:image/png;base64,' + fs.readFileSync(w).toString('base64') }));
const data = `<script>window.CAR=${JSON.stringify({ dims: car.dims, glb: Buffer.from(glb).toString('base64') })};window.WRAPS=${JSON.stringify(list)};</script>`;
const page = fs.readFileSync(new URL('../viewer/index.html', import.meta.url), 'utf8');
if (!page.includes('<!--DATA-->')) throw new Error('viewer/index.html lacks the <!--DATA--> marker');
const out = path.resolve(dir, (list[0]?.label ?? carName) + '.html');
fs.writeFileSync(out, page.replace('<!--DATA-->', () => data));
console.log(`${out}  ${(fs.statSync(out).size / 1048576).toFixed(1)} MB, ${list.length} wrap(s): open it in Chrome (double-click)`);
