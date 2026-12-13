// Zone map per layout pixel (tesla-wrap-forge skill, references/design.md sec. 3 and references/image-model.md):
//   0 background, 1 not paint (glass, lights, trim, wheels), 2 paint: background art only,
//   3 paint: detail-safe (faces, eyes, text may go here).
// Detail-safe = paint that faces this view within SAFE_DEG (gentle curves are fine; a ~90 deg turn such as
// trunk lid -> rear face is seen edge-on in the view of either face, so it falls out by itself), and lies at least
// EDGE_M from anything that is not paint. Creases and panel gaps do NOT cut safe areas (a version that did left
// under a third of the car usable): art may cross them; only eyes and text must avoid sitting on a gap (a prompt
// rule). Computed per view.
// Hardware the wrap does not cover: paint whose wrap texel is transparent in Tesla's template (badges and emblems
// the car draws itself) is marked not-paint. Hardware = holes and trim parts set into paint (licence plate, badges,
// handles, charge port; not light or window surrounds, not a big grille). Paint within HW_M of hardware is background-only, so no face
// or text is planned on or around it.
// Z.kind gives, per pixel, what the not-paint is (KIND); Z.hw marks hardware (2) and its ring (1). Both for the sheet check.
import { makeCamera, rasterize, interp, projector } from './raster.mjs';

export const ZONE = { BG: 0, OFF: 1, PAINT: 2, SAFE: 3 };
export const ZONE_RGB = [[255, 255, 255], [20, 20, 24], [175, 175, 180], [70, 200, 110]];
export const KIND = { NONE: 0, GLASS: 1, LIGHT: 2, TRIM: 3, WHEEL: 4, HOLE: 5 };
const KIND_OF = { glass: KIND.GLASS, light: KIND.LIGHT, trim: KIND.TRIM, tyre: KIND.WHEEL, rim: KIND.WHEEL };

// Ownership (OWN, on by default): the bake takes each surface from the view that faces it best, so a surface that
// several views see is detail-safe only in the view that will actually be used. Otherwise the model draws a horn or
// a logo across the fender top in two views, the bake takes half from each and the halves do not line up. The
// owner test mirrors bake.mjs: facing weight x edge guard, with a depth test in every other view.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function viewer(prims, cell, EDGE_PX) {
  const cam = makeCamera(cell.view), G = rasterize(prims, cam, 1), proj = projector(cam, G.W, G.H);
  const lin = cam.isOrtho ? z => (z + 1) / 2 * 49.95 + 0.05 : z => 2 * 0.05 * 50 / (50.05 - z * 49.95);
  const m = G.W * G.H, D = new Float32Array(m).fill(1e9), q = new Int32Array(m); let h = 0, t = 0;
  for (let k = 0; k < m; k++) { const p = G.pid[k]; if (p < 0 || prims[p].cat !== 'paint') { D[k] = 0; q[t++] = k; } }
  while (h < t) { const k = q[h++], x = k % G.W, d = D[k] + 1;
    for (const j of [x > 0 ? k - 1 : -1, x < G.W - 1 ? k + 1 : -1, k - G.W, k + G.W]) if (j >= 0 && j < m && D[j] > d) { D[j] = d; q[t++] = j; } }
  const o = [0, 0, 0, 0];
  return (P, N) => { // bake weight of this view for a surface point
    proj(P[0], P[1], P[2], o);
    const px = Math.floor(o[0]), py = Math.floor(o[1]);
    if (px < 0 || py < 0 || px >= G.W || py >= G.H || lin(o[2]) > lin(G.depth[py * G.W + px]) + 0.015) return 0;
    let v = cam.dir;
    if (!cam.isOrtho) { const d = [P[0] - cam.eye[0], P[1] - cam.eye[1], P[2] - cam.eye[2]], l = Math.hypot(...d); v = d.map(x => x / l); }
    const cs = -(N[0] * v[0] + N[1] * v[1] + N[2] * v[2]);
    return smooth(0.08, 0.45, cs) * cs * Math.max(0.05, smooth(EDGE_PX * 0.25, EDGE_PX, D[py * G.W + px]));
  };
}

// Mirrors are always background-only; safe islands smaller than MIN_M2 are dropped.
// tpl: Tesla's template image ({ width, height, data RGBA }); without it no holes are marked.
export function zoneLayout(prims, layout, { tpl = null, SAFE_DEG = 55, EDGE_M = 0.03, HW_M = 0.07, HW_IN_M = 0.015, HW_MAX_M2 = 0.1, HOLE_MIN_M2 = 0.0004, MIN_M2 = 0.03, OWN = true, OWN_MARGIN = 1 } = {}) {
  const Z = new Uint8Array(layout.width * layout.height), ZK = new Uint8Array(Z.length), ZH = new Uint8Array(Z.length);
  const weights = OWN ? layout.cells.map(c => viewer(prims, c, 6)) : null;
  const cosMin = Math.cos(SAFE_DEG * Math.PI / 180);
  for (const cell of layout.cells) {
    const cam = makeCamera(cell.view), G = rasterize(prims, cam, 1), W = G.W, H = G.H, n = W * H;
    const lab = new Uint8Array(n), kind = new Uint8Array(n), hole = new Uint8Array(n), N = [0, 0, 0], P = [0, 0, 0], uv = [0, 0];
    const mpp = cam.isOrtho ? 2 * cell.view.ortho / H : 0.005; // metres per pixel
    for (let k = 0; k < n; k++) {
      if (G.pid[k] < 0) continue;
      const p = prims[G.pid[k]];
      if (p.cat !== 'paint') { lab[k] = ZONE.OFF; kind[k] = KIND_OF[p.cat] ?? KIND.TRIM; continue; }
      if (tpl && p.UV) { // wrap texel transparent in the template: the car shows its own part here (badge, emblem)
        interp(G, prims, k, 'UV', 2, uv);
        const tx = Math.min(tpl.width - 1, Math.max(0, Math.floor(uv[0] * tpl.width))), ty = Math.min(tpl.height - 1, Math.max(0, Math.floor(uv[1] * tpl.height)));
        if (tpl.data[(ty * tpl.width + tx) * 4 + 3] === 0) hole[k] = 1;
      }
      let vd = cam.dir;
      if (!cam.isOrtho) { interp(G, prims, k, 'P', 3, P); const d = [P[0] - cam.eye[0], P[1] - cam.eye[1], P[2] - cam.eye[2]], l = Math.hypot(...d); vd = d.map(v => v / l); }
      interp(G, prims, k, 'N', 3, N); const l = Math.hypot(N[0], N[1], N[2]) || 1;
      const cos = Math.abs(N[0] * vd[0] + N[1] * vd[1] + N[2] * vd[2]) / l;
      lab[k] = cos >= cosMin && !/Mirror/.test(p.node) ? ZONE.SAFE : ZONE.PAINT;
      if (lab[k] === ZONE.SAFE && weights) { // another view takes this surface in the bake: not safe here
        interp(G, prims, k, 'P', 3, P); const Nn = [N[0] / l, N[1] / l, N[2] / l];
        const ci = layout.cells.indexOf(cell), mine = weights[ci](P, Nn);
        for (let j = 0; j < weights.length; j++) if (j !== ci && weights[j](P, Nn) * OWN_MARGIN > mine) { lab[k] = ZONE.PAINT; break; }
      }
    }
    // Tiny non-paint bits inside paint (clips, sensors, badges, pin-holes in the mesh; under ~30 cm^2) would leave
    // halos and dots that a model copies as pattern: treat them as safe paint.
    {
      const seen = new Uint8Array(n), maxPx = 0.003 / (mpp * mpp);
      for (let k0 = 0; k0 < n; k0++) {
        if (lab[k0] > ZONE.OFF || seen[k0]) continue;
        const t = lab[k0];
        const comp = [k0]; seen[k0] = 1;
        for (let i = 0; i < comp.length; i++) {
          const k = comp[i], x = k % W;
          for (const j of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (j >= 0 && j < n && !seen[j] && lab[j] === t) { seen[j] = 1; comp.push(j); }
        }
        if (comp.length <= maxPx && !comp.some(k => k % W === 0 || k % W === W - 1 || k < W || k >= n - W)) for (const k of comp) lab[k] = ZONE.SAFE;
      }
    }
    // Template holes: keep components of at least HOLE_MIN_M2 (smaller ones are UV-edge specks).
    {
      const seen = new Uint8Array(n), minPx = HOLE_MIN_M2 / (mpp * mpp);
      for (let k0 = 0; k0 < n; k0++) {
        if (!hole[k0] || seen[k0]) continue;
        const comp = [k0]; seen[k0] = 1;
        for (let i = 0; i < comp.length; i++) {
          const k = comp[i], x = k % W;
          for (const j of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (j >= 0 && j < n && !seen[j] && hole[j]) { seen[j] = 1; comp.push(j); }
        }
        if (comp.length >= minPx) for (const k of comp) { lab[k] = ZONE.OFF; kind[k] = KIND.HOLE; }
      }
    }
    // Distance (px, chamfer 3-4) from a set of pixels.
    const dist = isSrc => {
      const D = new Float32Array(n).fill(1e9);
      for (let k = 0; k < n; k++) if (isSrc(k)) D[k] = 0;
      const relax = (k, j, c) => { if (D[j] + c < D[k]) D[k] = D[j] + c; };
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x; if (!D[k]) continue; if (x > 0) relax(k, k - 1, 3); if (y > 0) { relax(k, k - W, 3); if (x > 0) relax(k, k - W - 1, 4); if (x < W - 1) relax(k, k - W + 1, 4); } }
      for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const k = y * W + x; if (!D[k]) continue; if (x < W - 1) relax(k, k + 1, 3); if (y < H - 1) { relax(k, k + W, 3); if (x < W - 1) relax(k, k + W + 1, 4); if (x > 0) relax(k, k + W - 1, 4); } }
      return D;
    };
    // metres per pixel for an orthographic cell = 2 * halfHeight / height
    // hardware: connected trim/hole parts set into paint: smaller than HW_MAX_M2, outline at least 60% paint and never
    // touching glass or a light (that excludes window frames, lamp surrounds and big grilles). A plate set into black
    // trim (Model Y 2025, Cybertruck) needs no ring: the trim around it is not wrapped anyway.
    const isHw = new Uint8Array(n);
    {
      const part = k => kind[k] === KIND.TRIM || kind[k] === KIND.HOLE, seen = new Uint8Array(n);
      for (let k0 = 0; k0 < n; k0++) {
        if (!part(k0) || seen[k0]) continue;
        const comp = [k0]; seen[k0] = 1; let paintN = 0, otherN = 0, lit = false;
        for (let i = 0; i < comp.length; i++) {
          const k = comp[i], x = k % W;
          for (const j of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) {
            if (j < 0 || j >= n) { otherN++; continue; }
            if (part(j)) { if (!seen[j]) { seen[j] = 1; comp.push(j); } }
            else if (lab[j] >= ZONE.PAINT) paintN++; else { otherN++; if (kind[j] === KIND.GLASS || kind[j] === KIND.LIGHT) lit = true; }
          }
        }
        if (!lit && paintN >= 0.6 * (paintN + otherN) && comp.length * mpp * mpp < HW_MAX_M2) for (const k of comp) isHw[k] = 1;
      }
    }
    const D = dist(k => lab[k] < ZONE.PAINT), Dh = dist(k => isHw[k]);
    // hw: 2 = the hardware and the first HW_IN_M around it (a model may redraw the badge or the plate frame there),
    //     1 = the rest of the ring out to HW_M, where any text or motif is a defect
    const hw = new Uint8Array(n);
    for (let k = 0; k < n; k++) { const d = Dh[k] / 3 * mpp; hw[k] = G.pid[k] < 0 || d >= HW_M ? 0 : d < HW_IN_M ? 2 : 1; if (lab[k] === ZONE.SAFE && (D[k] / 3 < EDGE_M / mpp || hw[k])) lab[k] = ZONE.PAINT; }
    // drop small safe islands
    const minPx = MIN_M2 / (mpp * mpp), seen = new Uint8Array(n);
    for (let k0 = 0; k0 < n; k0++) {
      if (lab[k0] !== ZONE.SAFE || seen[k0]) continue;
      const comp = [k0]; seen[k0] = 1;
      for (let i = 0; i < comp.length; i++) {
        const k = comp[i], x = k % W;
        for (const j of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (j >= 0 && j < n && !seen[j] && lab[j] === ZONE.SAFE) { seen[j] = 1; comp.push(j); }
      }
      if (comp.length < minPx) for (const k of comp) lab[k] = ZONE.PAINT;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (cell.y + y) * layout.width + cell.x + x; Z[o] = lab[y * W + x]; ZK[o] = kind[y * W + x]; ZH[o] = hw[y * W + x]; }
  }
  Z.kind = ZK; Z.hw = ZH;
  return Z;
}

export function zoneImage(Z, layout) {
  const data = Buffer.alloc(Z.length * 4);
  for (let k = 0; k < Z.length; k++) { const c = ZONE_RGB[Z[k]]; data[k * 4] = c[0]; data[k * 4 + 1] = c[1]; data[k * 4 + 2] = c[2]; data[k * 4 + 3] = 255; }
  return { width: layout.width, height: layout.height, data };
}
