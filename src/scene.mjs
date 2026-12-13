// Car scene for rendering/baking: exterior primitives only, tagged by category, in ONE car frame for every model
// (front = -Z, left = -X, up = +Y, ground y = 0), plus stand-in wheels (the in-car meshes ship without wheels; the
// clay render needs them so the image model reads it as a car), plus the car's measured size (dims).
import { loadMesh } from './mesh.mjs';

// file: the mesh (scripts/fetch-meshes.mjs). template: Tesla's template (vendor/custom-wraps). paint: the materials
// whose TEXCOORD_1 is the wrap UV, found by matching each material's UV coverage to the template
// (scripts/uv-verify.mjs; IoU in README). frame 'x': the mesh has its nose on +X and its left on -Z.
// drop: nodes of the other trim level in a shared mesh (the Model S file holds both the standard and the Plaid ('_p3')
// bumpers in the same place; each template matches one set with precision 1.0).
// approx: no mesh with this template's own UV; the named mesh's UV overlaps it (template IoU) and the panels it
// lacks are filled by export. Wheels come from the mesh's Wheel_*_Spatial nodes, else from its wheel arches.
const M = 'assets/meshes/', T = 'vendor/custom-wraps/';
export const CARS = {
  model3_classic: { name: 'Model 3 (2017-2023)', file: M + 'model3_classic/Model3_High.gltf', template: T + 'model3/template.png',
    paint: ['Paint', 'PaintRough', 'Exterior'],
    wheels: { x: 0.79, y: 0.335, front: -1.5, rear: 1.375, r: 0.335, width: 0.235 },
    // pinned: the first verified layout; derived dims would move it by a few mm and existing sheets were painted on it
    dims: { xc: 0, zc: 0, len: 4.69, ht: 1.445, wid: 2.094, zf: -2.45, zs: 0.2, zr: 2.45 }, scale: 320 },
  model3_2024: { name: 'Model 3 (2024+) Standard/Premium', file: M + 'model3_2024/Poppyseed.gltf', template: T + 'model3-2024-base/template.png', paint: ['Paint'] },
  model3_2024_performance: { name: 'Model 3 (2024+) Performance', file: M + 'model3_2024/Poppyseed.gltf', template: T + 'model3-2024-performance/template.png', paint: ['Paint'], approx: 'model3_2024 mesh (template IoU 0.945)' },
  modely_classic: { name: 'Model Y (2020-2024)', file: M + 'modely_classic/ModelY_High.gltf', template: T + 'modely/template.png', paint: ['Paint', 'Exterior', 'ExteriorFade', 'PaintRough'] },
  modely_2025_standard: { name: 'Model Y (2025+) Standard', file: M + 'modely_2025_standard/BayberryE41.gltf', template: T + 'modely-2025-base/template.png', paint: ['Paint'] },
  modely_2025_premium: { name: 'Model Y (2025+) Premium', file: M + 'modely_2025_premium/Bayberry.gltf', template: T + 'modely-2025-premium/template.png', paint: ['Paint'] },
  modely_2025_performance: { name: 'Model Y (2025+) Performance', file: M + 'modely_2025_premium/Bayberry.gltf', template: T + 'modely-2025-performance/template.png', paint: ['Paint'], approx: 'modely_2025_premium mesh (template IoU 0.938)' },
  models_2021: { name: 'Model S (2021+)', file: M + 'models_2021/ModelS_2021.glb', template: T + 'models-2021/template.png', paint: ['Paint', 'PaintRough'], frame: 'x', drop: /_p3$/ },
  models_2025_plaid: { name: 'Model S Plaid (2025+)', file: M + 'models_2025_plaid/ModelS_Plaid_2025.glb', template: T + 'models-2025-plaid/template.png', paint: ['Paint', 'PaintRough'], frame: 'x', drop: /^(Fascia_Front|Fascia_Rear|Lights_Rear_Fascia)$/ },
  modelx_2021: { name: 'Model X (2021+)', file: M + 'modelx_2021/ModelX_2021.glb', template: T + 'modelx-2021/template.png', paint: ['Paint', 'PaintRough'], frame: 'x' },
  cybertruck: { name: 'Cybertruck', file: M + 'cybertruck/Cybertruck.gltf', template: T + 'cybertruck/template.png', paint: ['Paint'] },
};
export const carNames = () => Object.keys(CARS).join(', ');
export function getCar(name) { const c = CARS[name]; if (!c) throw new Error(`car: one of ${carNames()}`); return c; }

const INTERIOR = /^(Interior|Seat|Dashboard|Doorcard|Center_Console|Steering|Screen_Front|Trunk_Card|Trunk_Bracket|Floor|Sport_Seats)/;
// not part of the car: ground/shadow planes, light-projection quads, sensor quads (Model S/X: dark boxes beside and
// above the car that hid the paint from the views)
// Model S/X ship a second copy of many parts for other markets (Trunk_Global, Lights_Rear_Global, Plate_EU, right-
// hand drive): both copies sit in the same place and z-fight, so keep only the default one. A part that exists only
// as a variant (the Model S/X trunk badge is Trunk_Tesla_Global) is kept.
const VARIANT = /(_Global(_|\d|$)|_RHD$|^Plate_EU$)/;
const BASE = n => n.replace(/_Global(?=_|\d|$)/, '').replace(/_RHD$/, '').replace(/^Plate_EU$/, 'Plate_US');
const JUNK = /^(Ground_?Plane\d*|GroundPlane\d*|Ground_Shadow\d*|Sensor|\w*_Projections?)$/;

export function category(p, paintMats) {
  const m = p.material;
  if (paintMats.includes(m) && p.UV) return 'paint';
  if (m.startsWith('Glass')) return 'glass';
  if (m.startsWith('Lights')) return 'light';
  return 'trim';
}

// nose on +X, left on -Z  ->  nose on -Z, left on -X: (x, y, z) -> (z, y, -x)
function toCarFrame(p) {
  for (const A of [p.P, p.N]) if (A) for (let i = 0; i < A.length; i += 3) { const x = A[i], z = A[i + 2]; A[i] = z; A[i + 2] = -x; }
}

export async function loadCar(name) {
  const car = getCar(name), mesh = await loadMesh(car.file);
  const nodes = new Set(mesh.map(p => p.node));
  const prims = mesh.filter(p => !INTERIOR.test(p.node) && !(VARIANT.test(p.node) && nodes.has(BASE(p.node))) && !car.drop?.test(p.node) && !JUNK.test(p.material) && !JUNK.test(p.node));
  if (car.frame === 'x') prims.forEach(toCarFrame);
  for (const p of prims) p.cat = category(p, car.paint);
  car.dims ??= measure(prims);
  car.wheels ??= wheelsFromSpatials(mesh.spatials, car.frame) ?? wheelsFromArches(prims, car.dims);
  for (const side of [-1, 1]) for (const z of [car.wheels.front, car.wheels.rear]) prims.push(...wheel(car.wheels, side, z));
  return { car, prims };
}

// Size of the car from its paint (mirrors included): centre xc/zc, length, height (glass roof included), width, and
// the front/rear ends with a 5 cm margin (zf/zr).
function measure(prims) {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const p of prims) { if (p.cat === 'trim') continue;
    for (let i = 0; i < p.P.length; i += 3) for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], p.P[i + j]); b[j + 3] = Math.max(b[j + 3], p.P[i + j]); } }
  return { xc: (b[0] + b[3]) / 2, zc: (b[2] + b[5]) / 2, len: b[5] - b[2], ht: b[4], wid: b[3] - b[0], zf: b[2] - 0.05, zr: b[5] + 0.05 };
}

function wheelsFromSpatials(sp, frame) {
  const get = re => { const k = Object.keys(sp).find(n => re.test(n)); if (!k) return null; const [x, y, z] = sp[k]; return frame === 'x' ? [z, y, -x] : [x, y, z]; };
  const lf = get(/^Wheel_LF_Spatial/), lr = get(/^Wheel_(LR|RL)_Spatial/);
  if (!lf || !lr) return null;
  return { x: Math.abs(lf[0]), y: lf[1], front: lf[2], rear: lr[2], r: lf[1], width: 0.25 };
}

// No wheel nodes (Model S/X): the arches are the two runs along the car where the lowest paint is high above the
// ground; a wheel sits centred under each, its top ~4 cm below the arch lip, its centre 13 cm inside the widest point of the body below the mirrors (calibrated on the
// Model 3, whose wheel positions are known; gives the published track of the Model S and X within ~2 cm).
function wheelsFromArches(prims, d) {
  // lowest paint per 2 cm along the car; a min filter over +-4 cm fills bins the sparse mesh left empty and drops
  // lone high vertices
  const step = 0.02, n = Math.ceil(d.len / step) + 1, z0 = d.zc - d.len / 2, raw = new Float32Array(n).fill(9), half = new Float32Array(n);
  for (const p of prims) { if (p.cat !== 'paint') continue;
    for (let i = 0; i < p.P.length; i += 3) { const k = Math.round((p.P[i + 2] - z0) / step); if (k < 0 || k >= n) continue;
      raw[k] = Math.min(raw[k], p.P[i + 1]); if (p.P[i + 1] > 0.3 && p.P[i + 1] < 0.8) half[k] = Math.max(half[k], Math.abs(p.P[i] - d.xc)); } }
  const low = raw.map((_, k) => Math.min(...raw.slice(Math.max(0, k - 2), k + 3)));
  const runs = []; let s = -1;
  for (let k = 0; k <= n; k++) { const hi = k < n && low[k] > 0.45 && low[k] < 9; if (hi && s < 0) s = k; if (!hi && s >= 0) { runs.push([s, k - 1]); s = -1; } }
  const arches = runs.filter(([a, b]) => (b - a) * step > 0.3).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 2).sort((a, b) => a[0] - b[0]);
  if (arches.length < 2) throw new Error('wheel arches not found: add wheels to the car entry');
  const at = ([a, b]) => { let lip = 0; for (let k = a; k <= b; k++) lip = Math.max(lip, low[k]);
    return { z: z0 + (a + b) / 2 * step, r: Math.min(0.42, Math.max(0.3, (lip - 0.04) / 2)) }; };
  const f = at(arches[0]), r = at(arches[1]);
  return { x: Math.max(...half) - 0.13, y: f.r, front: f.z, rear: r.z, r: f.r, width: 0.25 };
}

// Tyre (closed cylinder along X) + a slightly proud rim disc on the outer face.
function wheel({ x, y, r, width }, side, z, seg = 64) {
  const cx = side * x, outer = cx + side * width / 2, inner = cx - side * width / 2;
  const tyre = cyl(inner, outer, y, z, r, seg), rim = disc(outer + side * 0.004, y, z, r * 0.7, seg, side);
  tyre.cat = 'tyre'; rim.cat = 'rim';
  return [tyre, rim];
}
function cyl(x0, x1, cy, cz, r, seg) {
  const P = [], N = [], I = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    P.push(x0, cy + r * s, cz + r * c, x1, cy + r * s, cz + r * c); N.push(0, s, c, 0, s, c);
    const j = (i + 1) % seg; I.push(2 * i, 2 * j, 2 * i + 1, 2 * j, 2 * j + 1, 2 * i + 1);
  }
  const base = P.length / 3; P.push(x0, cy, cz, x1, cy, cz); N.push(-1, 0, 0, 1, 0, 0);
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; I.push(base, 2 * i, 2 * j, base + 1, 2 * j + 1, 2 * i + 1); }
  return { node: 'wheel', material: 'wheel', P: Float32Array.from(P), N: Float32Array.from(N), UV: null, I: Uint32Array.from(I) };
}
function disc(x, cy, cz, r, seg, side) {
  const P = [x, cy, cz], N = [side, 0, 0], I = [];
  for (let i = 0; i < seg; i++) { const a = (i / seg) * 2 * Math.PI; P.push(x, cy + r * Math.sin(a), cz + r * Math.cos(a)); N.push(side, 0, 0); }
  for (let i = 0; i < seg; i++) I.push(0, 1 + i, 1 + ((i + 1) % seg));
  return { node: 'wheel', material: 'rim', P: Float32Array.from(P), N: Float32Array.from(N), UV: null, I: Uint32Array.from(I) };
}
