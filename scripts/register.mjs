// Register a painted layout to its clay render, view by view (pipeline step 4).
// The image model sometimes draws a view at another scale or position than the clay sheet (after a layout change it
// can fall back to the previous sheet's cell positions). For each cell, find the uniform scale + shift that best
// lays the painted car's silhouette on the clay one (IoU), and resample that cell. Scale and shift only, never a
// warp: if the best IoU is still low, the view was drawn wrong and has to be regenerated.
// usage: node scripts/register.mjs <car> <layout> <painted> [out.png]   -> prints per-view scale/shift/IoU
import { readImage, writePNG } from '../src/image.mjs';
import { layoutFor } from '../src/cameras.mjs';
import { loadCar } from '../src/scene.mjs';
import { sample } from '../src/shade.mjs';

const [carName, layoutName, paintedPath, outPath = paintedPath.replace(/\.[a-z]+$/, '.reg.png')] = process.argv.slice(2);
const layout = layoutFor(layoutName, (await loadCar(carName)).car), W = layout.width, H = layout.height;
const clay = readImage(`out/${carName}/layouts/${layoutName}.png`), raw = readImage(paintedPath), sc = raw.width / W;

// foreground = not near-white connected to the image border (the cells are separated by white gaps)
// `wall` blocks the fill where a view cuts through the car at its cell border (the roof in the hood and trunk views),
// so a white-painted strip that runs into the cut edge doesn't let the fill leak into a white body.
function fg(get, w, h, thr, wall = null) {
  const bg = new Uint8Array(w * h), st = [];
  const push = k => { if (!bg[k] && !(wall && wall[k]) && get(k) >= thr) { bg[k] = 1; st.push(k); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (st.length) { const k = st.pop(), x = k % w; if (x > 0) push(k - 1); if (x < w - 1) push(k + 1); if (k >= w) push(k - w); if (k < w * (h - 1)) push(k + w); }
  return bg.map(v => 1 - v);
}
const minC = (d, s) => k => Math.min(d[k * s], d[k * s + 1], d[k * s + 2]);
// painted foreground at layout resolution
const P = new Uint8Array(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (Math.min(raw.height - 1, Math.round(y * sc)) * raw.width + Math.min(raw.width - 1, Math.round(x * sc))) * 4;
  P.set([raw.data[o], raw.data[o + 1], raw.data[o + 2]], (y * W + x) * 3);
}
const cut = new Uint8Array(W * H), clayMin = minC(clay.data, 4);
for (const c of layout.cells) for (let y = c.y; y < c.y + c.view.height; y++) for (let x = c.x; x < c.x + c.view.width; x++)
  if ((x === c.x || y === c.y || x === c.x + c.view.width - 1 || y === c.y + c.view.height - 1) && clayMin(y * W + x) < 235) cut[y * W + x] = 1;
const FP = fg(minC(P, 3), W, H, 248, cut);
const out = { width: W, height: H, data: new Uint8Array(W * H * 4).fill(255) };
let worst = 1;
for (const c of layout.cells) {
  const cw = c.view.width, ch = c.view.height;
  // clay foreground inside the cell
  const FC = fg(k => { const x = k % cw, y = (k / cw) | 0, q = ((c.y + y) * W + c.x + x) * 4; return Math.min(clay.data[q], clay.data[q + 1], clay.data[q + 2]); }, cw, ch, 235);
  // IoU of clay cell vs painted foreground mapped by p = centre + s*(q - centre) + t  (q in cell coords)
  const cx = cw / 2, cy = ch / 2, step = 4;
  const iou = (s, tx, ty) => { let I = 0, U = 0;
    for (let y = 0; y < ch; y += step) for (let x = 0; x < cw; x += step) {
      const px = Math.round(c.x + cx + s * (x - cx) + tx), py = Math.round(c.y + cy + s * (y - cy) + ty);
      const b = px >= 0 && py >= 0 && px < W && py < H ? FP[py * W + px] : 0, a = FC[y * cw + x];
      if (a && b) I++; if (a || b) U++; }
    return U ? I / U : 0; };
  let best = { v: iou(1, 0, 0), s: 1, tx: 0, ty: 0 };
  const id = best.v;
  for (let s = 0.9; s <= 1.12; s += 0.01) for (let ty = -160; ty <= 160; ty += 8) for (let tx = -120; tx <= 120; tx += 8) {
    const v = iou(s, tx, ty); if (v > best.v) best = { v, s, tx, ty }; }
  for (let r = 0; r < 2; r++) { const b0 = { ...best }, ds = r ? 0.0015 : 0.004, dt = r ? 1 : 3;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let l = -3; l <= 3; l++) {
      const v = iou(b0.s + i * ds, b0.tx + j * dt, b0.ty + l * dt); if (v > best.v) best = { v, s: b0.s + i * ds, tx: b0.tx + j * dt, ty: b0.ty + l * dt }; } }
  worst = Math.min(worst, best.v);
  console.log(`${c.name.padEnd(6)} IoU ${id.toFixed(3)} -> ${best.v.toFixed(3)}  scale ${best.s.toFixed(4)}  shift ${best.tx.toFixed(0)},${best.ty.toFixed(0)} px${best.v < 0.98 ? '  !! still off: regenerate this view' : ''}`);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const px = c.x + cx + best.s * (x + 0.5 - cx) + best.tx, py = c.y + cy + best.s * (y + 0.5 - cy) + best.ty;
    const v = sample(raw, px * sc / raw.width, py * sc / raw.height), q = ((c.y + y) * W + c.x + x) * 4;
    out.data[q] = v[0] * 255; out.data[q + 1] = v[1] * 255; out.data[q + 2] = v[2] * 255; out.data[q + 3] = 255;
  }
}
writePNG(outPath, out);
console.log(outPath, worst >= 0.98 ? 'ok' : 'SOME VIEWS STILL OFF');
