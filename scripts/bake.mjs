// Back-project a painted layout (one image, several views) into the wrap UV (TEXCOORD_1).
// usage: node scripts/bake.mjs <car> <layout> <painted.png> [out.png]
// For every UV texel and every view: world position -> camera -> depth test + facing weight -> sample.
//
// - Supersampled (BAKE_SS, default 2): the bake runs at SS x the template resolution and is box-filtered down,
//   so thin lines, view boundaries and vote decisions are antialiased. At 1x, one point sample per texel turned
//   the 337 px/m source into jagged 190 px/m edges.
// - Weight = facing (cos to the view) x edge guard: near a line the image model draws (outline, glass, lights,
//   trim, a panel gap) its strokes are off by a pixel or two, so that view counts a little less there.
// - Part-aware sampling: a texel reads only pixels of its own part, away from any cut (see below).
// - View selection with seams (src/seams.mjs): every 5 mm patch takes ONE view; seams run where the views agree,
//   feathered over 0.8 cm.
// - Surface fill (src/surfacefill.mjs): texels no view sees continue their own part's seen paint.
// - Trim slots (src/trim.mjs): collapsed UV texels get one colour.
// Output RGBA at template resolution; alpha = how squarely the best view faced the texel (0 = no view saw it, 255
// reserved for trim slots). Also writes <out>.views.png (which view each texel took) and <out>.conflict.png: blobs
// where two well-placed views painted clearly different colours (reported, not fatal).
import fs from 'fs'; import path from 'path'; import { PNG } from 'pngjs';
import { loadCar } from '../src/scene.mjs';
import { layoutFor } from '../src/cameras.mjs';
import { makeCamera, rasterize, projector, interp } from '../src/raster.mjs';
import { sample } from '../src/shade.mjs';
import { rasterUV } from '../src/uvraster.mjs';
import { readImage } from '../src/image.mjs';
import { trimSlots } from '../src/trim.mjs';
import { selectViews } from '../src/seams.mjs';
import { surfaceFill } from '../src/surfacefill.mjs';

const [carName, layoutName, paintedPath, outPath = `out/${carName}/bake/${layoutName}.png`] = process.argv.slice(2);
const { car, prims } = await loadCar(carName), layout = layoutFor(layoutName, car);
const tpl = PNG.sync.read(fs.readFileSync(car.template));
const img = readImage(paintedPath);
// Gemini may return another pixel size with the same aspect: uniform scale only, never a warp.
const scale = img.width / layout.width;
if (Math.abs(img.height / layout.height - scale) / scale > 0.01) throw new Error(`aspect mismatch: ${img.width}x${img.height} vs ${layout.width}x${layout.height}`);

const SS = Number(process.env.BAKE_SS || 2), EDGE_PX = Number(process.env.EDGE_PX ?? 6);
const TOL = 0.015, rss = 2;
const T = rasterUV(prims.filter(p => p.cat === 'paint'), tpl.width * SS, tpl.height * SS);
const NV = layout.cells.length, n = T.n;
const wv = new Float32Array(n * NV), pv = new Float32Array(n * NV), cv = new Uint8Array(n * NV * 3); // per texel, per view: weight, colour
const geo = new Float32Array(n); // best plain facing weight (confidence)
const o = [0, 0, 0, 0];

// Multi-source BFS, in G pixels, from every pixel where the image model draws a line: anything that is not paint,
// and every depth step of more than DZ (panel gaps, the hood over the fender, a door over the sill). A gap is paint
// on both sides, so without the depth steps its drawn line went straight into the panel edge as a dark fringe.
const DZ = 0.008;
function edgeDistance(G, lin) {
  const m = G.W * G.H, D = new Float32Array(m).fill(1e9), q = new Int32Array(m); let h = 0, t = 0;
  for (let k = 0; k < m; k++) { const p = G.pid[k];
    let seed = p < 0 || prims[p].cat !== 'paint';
    if (!seed) { const x = k % G.W, z = lin(G.depth[k]);
      for (const j of [x > 0 ? k - 1 : -1, x < G.W - 1 ? k + 1 : -1, k - G.W, k + G.W]) if (j >= 0 && j < m && G.pid[j] >= 0 && Math.abs(lin(G.depth[j]) - z) > DZ) { seed = true; break; } }
    if (seed) { D[k] = 0; q[t++] = k; } }
  while (h < t) { const k = q[h++], x = k % G.W, d = D[k] + 1;
    for (const j of [x > 0 ? k - 1 : -1, x < G.W - 1 ? k + 1 : -1, k - G.W, k + G.W]) if (j >= 0 && j < m && D[j] > d) { D[j] = d; q[t++] = j; } }
  return D;
}

// Part-aware sampling. Each texel belongs to one part of the car (Body, Hood, Trunk, a door, a mirror: the mesh
// node). In the painted image the pixels where two parts meet are mixtures of this part, the ink line drawn on the
// gap and the next part or the background; reading them gave every part's outer texels a random black, white or
// pink (traced: the fender texels next to the hood read the hood's line and the hood's pink). So a texel only reads
// pixels of its own part that are at least PART_MARGIN render px away from any boundary in that view (another
// part, not paint, or a depth step: a gap); a texel that projects onto a boundary pixel reads the nearest such
// interior pixel of its own part instead (within SNAP_R px), and the view does not see it if there is none.
const paintPrims = prims.filter(p => p.cat === 'paint'), partIds = new Map(), partOfNode = nd => { if (!partIds.has(nd)) partIds.set(nd, partIds.size); return partIds.get(nd); };
// part = mesh primitive (node + material): the bumper/fender seam inside Body is a boundary between Body/Paint and
// the Body/Exterior gap faces, flush with no depth step, and the image model inks it as a thick line
const partKey = p => `${p.node}/${p.material}/${p.I.length}`;
const texPart = new Int16Array(n).fill(-1); for (let k = 0; k < n; k++) if (T.mask[k]) texPart[k] = partOfNode(partKey(paintPrims[T.prim[k]]));
const PART_MARGIN = Number(process.env.PART_MARGIN ?? 6), SNAP_R = Number(process.env.SNAP_R ?? 16);
// Where the car is really cut, the clay render shows a line and the image model inks it: a change of part, a
// depth step (gap), or a groove (normal turning by more than GROOVE_DEG between neighbouring render pixels, e.g.
// the flush bumper/fender seam inside Body). Soft styling creases are not cuts: art runs across them (the title).
const GROOVE = Math.cos((Number(process.env.GROOVE_DEG || 25)) * Math.PI / 180);
function partMaps(G, lin, cell) {
  const m = G.W * G.H, part = new Int16Array(m).fill(-1);
  for (let k = 0; k < m; k++) { const p = G.pid[k]; if (p >= 0 && prims[p].cat === 'paint') part[k] = partOfNode(partKey(prims[p])); }
  const D = new Float32Array(m).fill(1e9), q = new Int32Array(m); let h = 0, t = 0;
  const nrm = new Float32Array(m * 3), tmp = [0, 0, 0];
  for (let k = 0; k < m; k++) if (part[k] >= 0) { interp(G, prims, k, 'N', 3, tmp); const l = Math.hypot(...tmp) || 1; nrm[k * 3] = tmp[0] / l; nrm[k * 3 + 1] = tmp[1] / l; nrm[k * 3 + 2] = tmp[2] / l; }
  for (let k = 0; k < m; k++) { let seed = part[k] < 0;
    if (!seed) { const x = k % G.W, z = lin(G.depth[k]);
      for (const j of [x > 0 ? k - 1 : -1, x < G.W - 1 ? k + 1 : -1, k - G.W, k + G.W]) if (j >= 0 && j < m && (part[j] !== part[k] || Math.abs(lin(G.depth[j]) - z) > DZ ||
        nrm[j * 3] * nrm[k * 3] + nrm[j * 3 + 1] * nrm[k * 3 + 1] + nrm[j * 3 + 2] * nrm[k * 3 + 2] < GROOVE)) { seed = true; break; } }
    if (seed) { D[k] = 0; q[t++] = k; } }
  while (h < t) { const k = q[h++], x = k % G.W, d = D[k] + 1;
    for (const j of [x > 0 ? k - 1 : -1, x < G.W - 1 ? k + 1 : -1, k - G.W, k + G.W]) if (j >= 0 && j < m && D[j] > d) { D[j] = d; q[t++] = j; } }
  const near = new Map(); // part -> nearest interior pixel of that part (BFS, SNAP_R px)
  const nearest = p => { if (near.has(p)) return near.get(p);
    const N = new Int32Array(m).fill(-1), R = new Uint8Array(m), qq = new Int32Array(m); let hh = 0, tt = 0;
    for (let k = 0; k < m; k++) if (part[k] === p && D[k] >= PART_MARGIN) { N[k] = k; qq[tt++] = k; }
    while (hh < tt) { const k = qq[hh++]; if (R[k] >= SNAP_R) continue; const x = k % G.W;
      for (const j of [x > 0 ? k - 1 : -1, x < G.W - 1 ? k + 1 : -1, k - G.W, k + G.W]) if (j >= 0 && j < m && N[j] < 0) { N[j] = N[k]; R[j] = R[k] + 1; qq[tt++] = j; } }
    near.set(p, N); return N; };
  return { part, D, nearest };
}

const VIS = []; // per view depth buffer, to tell visible from hidden points (door jambs)
const visible = (x, y, z) => VIS.some(({ G, proj, lin }) => { proj(x, y, z, o); const px = Math.floor(o[0]), py = Math.floor(o[1]);
  return px >= 0 && py >= 0 && px < G.W && py < G.H && lin(o[2]) <= lin(G.depth[py * G.W + px]) + 0.01; });
layout.cells.forEach((cell, ci) => {
  const cam = makeCamera(cell.view), G = rasterize(prims, cam, rss), proj = projector(cam, G.W, G.H);
  const lin = cam.isOrtho ? z => (z + 1) / 2 * 49.95 + 0.05 : z => 2 * 0.05 * 50 / (50.05 - z * 49.95);
  const ED = EDGE_PX > 0 ? edgeDistance(G, lin) : null, PM = partMaps(G, lin, cell);
  VIS.push({ G, proj, lin });
  let seen = 0, snapped = 0;
  for (let k = 0; k < n; k++) {
    if (!T.mask[k]) continue;
    const x = T.P[k * 3], y = T.P[k * 3 + 1], z = T.P[k * 3 + 2];
    proj(x, y, z, o);
    const px = Math.floor(o[0]), py = Math.floor(o[1]);
    if (px < 0 || py < 0 || px >= G.W || py >= G.H) continue;
    if (lin(o[2]) > lin(G.depth[py * G.W + px]) + TOL) continue; // occluded
    let vx = cam.dir[0], vy = cam.dir[1], vz = cam.dir[2];
    if (!cam.isOrtho) { vx = x - cam.eye[0]; vy = y - cam.eye[1]; vz = z - cam.eye[2]; const l = Math.hypot(vx, vy, vz); vx /= l; vy /= l; vz /= l; }
    // facing weight keeps growing with cos: a plain smoothstep saturates at cos 0.45, so a 45-degree surface (the
    // fender top) weighed 1.0 in both the side and the hood view and the texels flipped between them.
    const cs = -(T.N[k * 3] * vx + T.N[k * 3 + 1] * vy + T.N[k * 3 + 2] * vz), wg = smooth(0.08, 0.45, cs) * cs;
    if (wg <= 0) continue;
    const w = ED ? wg * Math.max(0.05, smooth(EDGE_PX * 0.25, EDGE_PX, ED[py * G.W + px] / rss)) : wg;
    let sx = o[0], sy = o[1]; const m0 = py * G.W + px, tp = texPart[k];
    if (PM.part[m0] !== tp || PM.D[m0] < PART_MARGIN) { const j = PM.nearest(tp)[m0]; if (j < 0) continue; sx = (j % G.W) + 0.5; sy = Math.floor(j / G.W) + 0.5; snapped++; }
    const c = sample(img, ((cell.x + sx / rss) * scale) / img.width, ((cell.y + sy / rss) * scale) / img.height);
    const q = k * NV + ci; wv[q] = w; pv[q] = wg; cv[q * 3] = c[0] * 255; cv[q * 3 + 1] = c[1] * 255; cv[q * 3 + 2] = c[2] * 255;
    if (wg > geo[k]) geo[k] = wg;
    seen++;
  }
  console.log(`  ${cell.name.padEnd(12)} saw ${seen} texels, ${snapped} read from their own part's nearest interior pixel`);
});

if (process.env.BAKE_PROBE) { // debug: BAKE_PROBE="x,y" in template texels -> per-view weight, facing, colour
  const [px, py] = process.env.BAKE_PROBE.split(',').map(Number);
  for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) { const k = (py * SS + dy) * tpl.width * SS + px * SS + dx; if (!T.mask[k]) continue;
    console.log(`probe ${px},${py} sub ${dx},${dy} P=${[0, 1, 2].map(i => T.P[k * 3 + i].toFixed(3))} N=${[0, 1, 2].map(i => T.N[k * 3 + i].toFixed(2))}`);
    for (let i = 0; i < NV; i++) { const q = k * NV + i; if (pv[q] > 0) console.log(`   ${layout.cells[i].name.padEnd(6)} facing ${pv[q].toFixed(2)} guard ${(wv[q] / pv[q]).toFixed(2)} rgb ${cv[q * 3]},${cv[q * 3 + 1]},${cv[q * 3 + 2]}`); } }
}
// conflict flag per hi-res texel: the two best views see it well and painted clearly different colours
const rgb = new Float32Array(n * 3), win = new Int8Array(n).fill(-1), clash = new Uint8Array(n), clashGroups = new Map(), clashGid = new Int32Array(n).fill(-1);
const dist = (a, b) => (Math.abs(cv[a * 3] - cv[b * 3]) + Math.abs(cv[a * 3 + 1] - cv[b * 3 + 1]) + Math.abs(cv[a * 3 + 2] - cv[b * 3 + 2])) / 255;
for (let k = 0; k < n; k++) {
  if (!T.mask[k]) continue;
  let best = 0, bi = -1, sw = 0, si = -1;
  for (let i = 0; i < NV; i++) { const w = wv[k * NV + i];
    if (w > best) { sw = best; si = bi; best = w; bi = i; } else if (w > sw) { sw = w; si = i; } }
  if (bi >= 0 && si >= 0 && sw >= 0.4 * best && geo[k] > 0.3 && dist(k * NV + bi, k * NV + si) > 0.45) {
    clash[k] = 1;
    const [a, b] = bi < si ? [bi, si] : [si, bi], key = `${paintPrims[T.prim[k]].node}|${a}|${b}`;
    const g = clashGroups.get(key) ?? { id: clashGroups.size, node: paintPrims[T.prim[k]].node, a, b, n: 0, ca: [0, 0, 0], cb: [0, 0, 0], wa: 0, wb: 0 }; g.n++; clashGid[k] = g.id;
    for (let c = 0; c < 3; c++) { g.ca[c] += cv[(k * NV + a) * 3 + c]; g.cb[c] += cv[(k * NV + b) * 3 + c]; }
    clashGroups.set(key, g);
  }
}

// View selection with seams: every patch takes ONE view, chosen so that seams run where the views agree
// (src/seams.mjs). Picking the best view per texel cut motifs that cross a curved surface (horns over the fender).
{
  const lab = selectViews({ T, NV, wv, pv, cv, LAMBDA: Number(process.env.SEAM_LAMBDA || 4), CELL: Number(process.env.SEAM_CELL || 0.005) });
  for (let k = 0; k < n; k++) win[k] = lab[k];
  // Feather: near a seam each texel mixes the views by how much of its 3D neighbourhood (FEATHER m) each one owns,
  // so a seam is a short cross-fade instead of a patch staircase.
  const FE = Number(process.env.SEAM_FEATHER || 0.008), VX = FE / 2, vkey = (i, j, l) => ((i + 2000) * 4000 + (j + 2000)) * 4000 + (l + 2000);
  const vc = new Map(); // voxel -> counts per view
  for (let k = 0; k < n; k++) { const l = lab[k]; if (l < 0) continue;
    const h = vkey(Math.floor(T.P[k * 3] / VX), Math.floor(T.P[k * 3 + 1] / VX), Math.floor(T.P[k * 3 + 2] / VX));
    let a = vc.get(h); if (!a) vc.set(h, a = new Float32Array(NV)); a[l]++; }
  const s = new Float32Array(NV); let mixed = 0;
  for (let k = 0; k < n; k++) { const l = lab[k]; if (l < 0) continue;
    const ci = Math.floor(T.P[k * 3] / VX), cj = Math.floor(T.P[k * 3 + 1] / VX), cl = Math.floor(T.P[k * 3 + 2] / VX); s.fill(0);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let m = -2; m <= 2; m++) {
      const a = vc.get(vkey(ci + i, cj + j, cl + m)); if (!a) continue; const g = Math.exp(-(i * i + j * j + m * m) / 4);
      for (let v = 0; v < NV; v++) if (a[v]) s[v] += g * a[v]; }
    let W = 0, r = 0, g = 0, b = 0, other = false;
    for (let v = 0; v < NV; v++) { if (!s[v] || wv[k * NV + v] <= 0) continue; if (v !== l) other = true; const q = (k * NV + v) * 3;
      r += s[v] * cv[q]; g += s[v] * cv[q + 1]; b += s[v] * cv[q + 2]; W += s[v]; }
    if (!W) { const q = (k * NV + l) * 3; r = cv[q]; g = cv[q + 1]; b = cv[q + 2]; W = 1; }
    rgb[k * 3] = r / W; rgb[k * 3 + 1] = g / W; rgb[k * 3 + 2] = b / W; if (other) mixed++; }
  console.log(`  seams: feathered ${(100 * mixed / n).toFixed(1)}% of texels over ${FE * 100} cm`);
}

// Everything below the seams is ONE step (src/surfacefill.mjs): each texel keeps its view's colour in proportion to
// how well that view sees it (facing x distance from a drawn edge, continuous, no thresholds), and is otherwise the
// smooth continuation of the paint around it on the surface. The per-texel switches this replaces (3D nearest
// copy, edge band, regrow in export) each picked a different source for neighbouring texels: the mosaic along every
// part's edge.
const MINW = 0.15, C3 = 0.01, R3 = 12, key3 = (i, j, l) => (i * 73856093) ^ (j * 19349663) ^ (l * 83492791), H3 = new Map();
function nearestSeen(x, y, z) { // nearest confident texel in 3D (or -1 within R3 cells): starting values and trim slots
  const ci = Math.floor(x / C3), cj = Math.floor(y / C3), cl = Math.floor(z / C3); let bd = Infinity, bk = -1;
  for (let r = 0; r <= R3 && (bk < 0 || (r - 1) * C3 < Math.sqrt(bd)); r++)
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let l = -r; l <= r; l++) {
      if (Math.max(Math.abs(i), Math.abs(j), Math.abs(l)) !== r) continue;
      const a = H3.get(key3(ci + i, cj + j, cl + l)); if (!a) continue;
      for (const q of a) { const d = (T.P[q * 3] - x) ** 2 + (T.P[q * 3 + 1] - y) ** 2 + (T.P[q * 3 + 2] - z) ** 2; if (d < bd) { bd = d; bk = q; } } }
  return bk;
}
{ const conf = new Float32Array(n), C0 = Number(process.env.CONF0 || 0.25);
  for (let k = 0; k < n; k++) { if (!T.mask[k] || win[k] < 0) continue; const q = k * NV + win[k];
    const c = pv[q] > 0 ? pv[q] * (wv[q] / pv[q]) : 0; conf[k] = Math.pow(c / C0, 6); }
  for (let k = 0; k < n; k++) if (conf[k] >= 50) { const h = key3(Math.floor(T.P[k * 3] / C3), Math.floor(T.P[k * 3 + 1] / C3), Math.floor(T.P[k * 3 + 2] / C3));
    let a = H3.get(h); if (!a) H3.set(h, a = []); a.push(k); }
  const init = Float32Array.from(rgb); let none = 0;
  for (let k = 0; k < n; k++) { if (!T.mask[k] || conf[k] >= 1) continue; const q = nearestSeen(T.P[k * 3], T.P[k * 3 + 1], T.P[k * 3 + 2]);
    if (q < 0) { none++; continue; } init[k * 3] = rgb[q * 3]; init[k * 3 + 1] = rgb[q * 3 + 1]; init[k * 3 + 2] = rgb[q * 3 + 2]; if (win[k] < 0) win[k] = win[q]; }
  const x = surfaceFill({ T, HW: tpl.width * SS, s: rgb, conf, init });
  rgb.set(x); for (let k = 0; k < n; k++) if (T.mask[k]) geo[k] = Math.max(geo[k], 0.2);
  if (none) console.log(`  surface fill: ${none} texels with no confident paint within ${R3} cm`); }
// box-filter down to the template resolution
const TW = tpl.width, TH = tpl.height, HW = TW * SS;
const out = new PNG({ width: TW, height: TH }), who = new PNG({ width: TW, height: TH });
const PAL = [[230, 60, 60], [60, 120, 230], [60, 190, 90], [240, 180, 40], [160, 80, 200], [40, 200, 200]];
const rawLo = new Uint8Array(TW * TH), maskLo = new Uint8Array(TW * TH);
let total = 0, seenT = 0, weak = 0;
for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
  let r = 0, g = 0, b = 0, m = 0, a = 0, cnt = 0, cl = 0; const votes = new Array(NV).fill(0);
  for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
    const k = (y * SS + dy) * HW + x * SS + dx; if (!T.mask[k]) continue; cnt++;
    a = Math.max(a, geo[k]); cl += clash[k];
    if (win[k] < 0) continue;
    r += rgb[k * 3]; g += rgb[k * 3 + 1]; b += rgb[k * 3 + 2]; m++; votes[win[k]]++;
  }
  if (!cnt) continue;
  const q = (y * TW + x) * 4; maskLo[y * TW + x] = 1; total++;
  if (a > 0) seenT++; if (a > 0 && a < 0.3) weak++;
  if (cl * 2 >= cnt) rawLo[y * TW + x] = 1;
  if (!m) continue;
  out.data[q] = r / m; out.data[q + 1] = g / m; out.data[q + 2] = b / m; out.data[q + 3] = Math.min(254, Math.round(a * 255)); // 255 is reserved for trim slots (export keeps them)
  const c = PAL[votes.indexOf(Math.max(...votes))]; who.data[q] = c[0]; who.data[q + 1] = c[1]; who.data[q + 2] = c[2]; who.data[q + 3] = 255;
}
// trim slots: see src/trim.mjs
trimSlots({ prims, T, SS, TW, TH, out, visible, colourAt: (x, y, z) => { const q = nearestSeen(x, y, z); return q < 0 ? null : [rgb[q * 3], rgb[q * 3 + 1], rgb[q * 3 + 2]]; } });
// conflict blobs: >= 60% of a 9x9 window, so thin outline mismatches along edges don't count
const R = 4, conf = new PNG({ width: TW, height: TH });
let blob = 0;
for (let y = R; y < TH - R; y++) for (let x = R; x < TW - R; x++) {
  const k = y * TW + x; if (!rawLo[k]) continue;
  let s = 0, m = 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const j = k + dy * TW + dx; if (maskLo[j]) { m++; s += rawLo[j]; } }
  if (s >= 0.6 * m) { blob++; conf.data[k * 4] = 255; conf.data[k * 4 + 3] = 255; }
}
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, PNG.sync.write(out));
fs.writeFileSync(outPath.replace(/\.png$/, '.views.png'), PNG.sync.write(who));
fs.writeFileSync(outPath.replace(/\.png$/, '.conflict.png'), PNG.sync.write(conf));
console.log(outPath, `covered ${(100 * seenT / total).toFixed(1)}% of paint texels, weak (<0.3) ${(100 * weak / total).toFixed(1)}%, supersampled ${SS}x`);
console.log(`view conflicts: ${(blob * 0.0053 ** 2 * 1e4).toFixed(0)} cm² where two views painted the same surface differently (see .conflict.png)`);
// The same, by part and pair of views: what the sheet must make consistent. A part seen in two views must look the
// same in both (a band at the same height, a fender top the same colour), or the bake shows a ragged edge there.
// Only where the bake used both views on that part: there the difference shows on the car as an edge.
const byId = [...clashGroups.values()];
for (let k = 0; k < n; k++) { const id = clashGid[k]; if (id < 0) continue; const g = byId[id]; if (win[k] === g.a) g.wa++; else if (win[k] === g.b) g.wb++; }
const groups = byId.map(g => ({ ...g, cm2: g.n / (SS * SS) * 0.0053 ** 2 * 1e4 }))
  .filter(g => g.cm2 >= 40 && Math.min(g.wa, g.wb) >= 0.1 * g.n).sort((x, y) => y.cm2 - x.cm2);
if (groups.length) {
  console.log('views that disagree (part: view A colour vs view B colour, area); fix each in the edit request, larger first:');
  for (const g of groups.slice(0, 12)) {
    const ma = g.ca.map(v => v / g.n), mb = g.cb.map(v => v / g.n);
    console.log(`  ${g.node}: ${layout.cells[g.a].name} view ${colourName(ma)} vs ${layout.cells[g.b].name} view ${colourName(mb)}, ${g.cm2.toFixed(0)} cm²`);
  }
}

// rough colour name for a report (sRGB 0..255)
function colourName([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, s = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255));
  const hex = '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  if (s < 0.15 || mx - mn < 25) return `${l > 0.9 ? 'white' : l > 0.6 ? 'light grey' : l > 0.3 ? 'grey' : 'black'} ${hex}`;
  let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h = (h * 60 + 360) % 360;
  const names = [[15, 'red'], [40, 'orange'], [65, 'yellow'], [160, 'green'], [200, 'cyan'], [255, 'blue'], [290, 'purple'], [335, 'pink'], [360, 'red']];
  return `${(l > 0.75 ? 'light ' : l < 0.3 ? 'dark ' : '')}${names.find(([e]) => h < e)[1]} ${hex}`;
}

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
