// Automatic checks on a painted sheet before anything is baked or shown (tesla-wrap-forge skill, step 5).
// Every FAIL is a real defect that needs an edit; nothing here fails on harmless differences.
//  1. silhouette: the car must not have moved (IoU vs the clay render, per view). The background is the near-white
//     region flood-filled from the cell border, so a white-based livery with an outline still has a silhouette.
//  2. art on glass (FAIL): livery painted over windows. The glass is not wrapped, so the art is cut off at the frame.
//  3. detail on badges, plate and their ring (FAIL): text, faces or motifs over a badge or the licence plate, or in
//     the ring around them, where the car's own part covers or splits them. Badges are found from Tesla's template.
//  4. lights and wheels redrawn (info only): the model often draws its own lamps and rims; they are not wrapped.
//  5. detail on background-only paint (info): strong detail on grey zone paint; see the overlay.
// Areas are in cm2 on the car (orthographic views).
// usage: node scripts/check-output.mjs <car> <layout> <painted>  -> prints a report, writes <painted>.check.png
import { readImage, writePNG } from '../src/image.mjs';
import { layoutFor } from '../src/cameras.mjs';
import { loadCar } from '../src/scene.mjs';
import { zoneLayout, ZONE, KIND } from '../src/zones.mjs';

const GLASS_CM2 = 40, HW_CM2 = 25, IOU = 0.98; // FAIL thresholds per view
const GLASS_IN_M = 0.02; // art on glass counts from this far inside the glass edge (edges misregister by a few px)

const [carName, layoutName, paintedPath] = process.argv.slice(2);
const { car, prims } = await loadCar(carName), layout = layoutFor(layoutName, car);
const clay = readImage(`out/${carName}/layouts/${layoutName}.png`), raw = readImage(paintedPath);
const W = layout.width, H = layout.height, n = W * H, sc = raw.width / W;
// painted image resampled (nearest) to the layout grid
const img = new Uint8Array(n * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (Math.min(raw.height - 1, Math.round(y * sc)) * raw.width + Math.min(raw.width - 1, Math.round(x * sc))) * 4;
  img[(y * W + x) * 3] = raw.data[o]; img[(y * W + x) * 3 + 1] = raw.data[o + 1]; img[(y * W + x) * 3 + 2] = raw.data[o + 2];
}
const Z = zoneLayout(prims, layout, { tpl: readImage(car.template) });
const lum = (a, k, s) => 0.3 * a[k * s] + 0.59 * a[k * s + 1] + 0.11 * a[k * s + 2];
const grad = (a, s) => { const g = new Float32Array(n); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x; g[k] = Math.abs(lum(a, k + 1, s) - lum(a, k - 1, s)) + Math.abs(lum(a, k + W, s) - lum(a, k - W, s)); } return g; };
const gI = grad(img, 3), gC = grad(clay.data, 4);
// near a clay edge (within 3 px): a model's redrawn panel line or plate frame lands a few px off the clay's own line
const nearEdge = new Uint8Array(n);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (gC[y * W + x] >= 20)
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < H && xx >= 0 && xx < W) nearEdge[yy * W + xx] = 1; }
// distance (px, 4-connected BFS) from the nearest pixel that is not glass
const glassD = new Float32Array(n).fill(1e9); {
  const q = new Int32Array(n); let h = 0, t = 0;
  for (let k = 0; k < n; k++) if (Z.kind[k] !== KIND.GLASS) { glassD[k] = 0; q[t++] = k; }
  while (h < t) { const k = q[h++], x = k % W, d = glassD[k] + 1;
    for (const j of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (j >= 0 && j < n && glassD[j] > d) { glassD[j] = d; q[t++] = j; } }
}
// background = near-white pixels connected to the cell border (4-connected flood fill). `wall` blocks the fill: where
// a view cuts through the car (the roof at the edge of the hood and trunk views), the car runs into the cell border,
// and a white-painted strip there (a roof rail) must not let the fill leak into the white body.
const bgMask = (a, s, c, thr, wall = null) => {
  const m = new Uint8Array(n), st = [];
  const white = k => !(wall && wall[k]) && Math.min(a[k * s], a[k * s + 1], a[k * s + 2]) >= thr;
  const push = (x, y) => { const k = y * W + x; if (!m[k] && white(k)) { m[k] = 1; st.push(k); } };
  const x0 = c.x, x1 = c.x + c.view.width - 1, y0 = c.y, y1 = c.y + c.view.height - 1;
  for (let x = x0; x <= x1; x++) { push(x, y0); push(x, y1); }
  for (let y = y0; y <= y1; y++) { push(x0, y); push(x1, y); }
  while (st.length) { const k = st.pop(), x = k % W, y = (k / W) | 0;
    if (x > x0) push(x - 1, y); if (x < x1) push(x + 1, y); if (y > y0) push(x, y - 1); if (y < y1) push(x, y + 1); }
  return m;
};
// mark: 1 art on glass, 2 detail on badge/plate ring, 3 redrawn light/wheel, 4 detail on background-only paint
const mark = new Uint8Array(n), fails = [];
for (const c of layout.cells) {
  const bgC = bgMask(clay.data, 4, c, 235), cut = new Uint8Array(n);
  for (let y = c.y; y < c.y + c.view.height; y++) for (let x = c.x; x < c.x + c.view.width; x++)
    if ((x === c.x || y === c.y || x === c.x + c.view.width - 1 || y === c.y + c.view.height - 1) && !bgC[y * W + x]) cut[y * W + x] = 1;
  const bgI = bgMask(img, 3, c, 248, cut), mpp = 2 * c.view.ortho / c.view.height, a2 = (mpp * 100) ** 2;
  let I = 0, U = 0, glass = 0, hw = 0, lw = 0, det = 0, detT = 0;
  for (let y = c.y; y < c.y + c.view.height; y++) for (let x = c.x; x < c.x + c.view.width; x++) {
    const k = y * W + x, a = !bgC[k], b = !bgI[k];
    I += a && b; U += a || b;
    const diff = Math.abs(img[k * 3] - clay.data[k * 4]) + Math.abs(img[k * 3 + 1] - clay.data[k * 4 + 1]) + Math.abs(img[k * 3 + 2] - clay.data[k * 4 + 2]);
    const detail = gI[k] > 60 && !nearEdge[k], kind = Z.kind[k];
    if (kind === KIND.GLASS && diff > 150 && glassD[k] * mpp > GLASS_IN_M) { mark[k] = 1; glass++; }
    // the ring around badges and the plate, and the plate itself (a model may redraw a badge in its hole, not text on a plate)
    else if ((Z.hw[k] === 1 || (Z.hw[k] && kind === KIND.TRIM)) && detail) { mark[k] = 2; hw++; }
    else if ((kind === KIND.LIGHT || kind === KIND.WHEEL) && diff > 150) { mark[k] = 3; lw++; }
    else if (Z[k] === ZONE.PAINT) { detT++; if (detail) { mark[k] = 4; det++; } }
  }
  const iou = I / U, gl = glass * a2, hwA = hw * a2, why = [];
  if (iou < IOU) why.push(`silhouette moved (IoU ${iou.toFixed(3)} < ${IOU}): register, else regenerate`);
  if (gl > GLASS_CM2) why.push(`art on glass ${gl.toFixed(0)} cm2: it is cut off at the window frame`);
  if (hwA > HW_CM2) why.push(`detail on/around a badge or the plate ${hwA.toFixed(0)} cm2: keep text and motifs off them`);
  for (const w of why) fails.push(`${c.name}: ${w}`);
  console.log(`${c.name.padEnd(6)} IoU ${iou.toFixed(3)}  glass ${gl.toFixed(0).padStart(4)} cm2  badge/plate ${hwA.toFixed(0).padStart(4)} cm2  ` +
    `(info: lights/wheels redrawn ${(lw * a2).toFixed(0)} cm2, detail on grey paint ${(100 * det / Math.max(1, detT)).toFixed(1)}%)  ${why.length ? 'FAIL' : 'ok'}`);
}
// overlay: dimmed sheet; red = art on glass, magenta = detail on badge/plate ring, blue = redrawn lights/wheels,
// yellow = detail on background-only paint, green tint = detail-safe zone, cyan outline = badge/plate ring
const COL = [null, [255, 0, 0], [255, 0, 255], [60, 120, 255], [255, 220, 0]];
const out = { width: W, height: H, data: Buffer.alloc(n * 4) };
for (let k = 0; k < n; k++) {
  let r = img[k * 3] * 0.45, g = img[k * 3 + 1] * 0.45, b = img[k * 3 + 2] * 0.45;
  if (Z[k] === ZONE.SAFE) g += 40;
  if (Z.hw[k] === 1 && !(Z.hw[k - 1] && Z.hw[k + 1] && Z.hw[k - W] && Z.hw[k + W])) { r = 0; g = 230; b = 230; }
  if (mark[k]) [r, g, b] = COL[mark[k]];
  out.data[k * 4] = r; out.data[k * 4 + 1] = g; out.data[k * 4 + 2] = b; out.data[k * 4 + 3] = 255;
}
const f = paintedPath.replace(/\.[a-z]+$/, '') + '.check.png';
writePNG(f, out);
console.log(f);
if (fails.length) { console.log('RESULT: FAIL. Each item is a real defect: tell the user, and fix all of them in one edit request.'); for (const x of fails) console.log('  - ' + x); process.exitCode = 1; }
else console.log('RESULT: pass. Still review the overlay and the sheet against the design checklist.');
