// Confidence-weighted smoothing on the car surface (screened Poisson / weighted Laplacian inpainting).
//
// Why: every part's UV island includes its rolled edge, the strip where the panel turns into the gap. Every view
// sees that strip edge-on (a pixel or two stretched over several texels) or right on the outline the image model
// draws there, so the image has no real colour for it. Deciding per texel with thresholds (best view, edge band,
// nearest-colour copy, regrow) gave neighbouring texels colours from different sources: the mosaic along every
// part's edge. Here no texel is decided by a threshold. Each texel has a target colour s (from the chosen view) and
// a continuous confidence c (how squarely, and how far from a drawn edge, that view sees it); the result minimises
//   sum_k c_k |x_k - s_k|^2 + sum_{k~j} |x_k - x_j|^2
// over the surface graph. Well-seen texels keep their image colour; weakly seen ones become the smooth
// continuation of the paint around them, the way film carries over an edge.
//
// Graph: UV 4-neighbours inside an island. An island with seen paint is filled from its own paint only: the rolled
// edge under a panel is part of that panel, and borrowing from the part next to it in 3D (bumper white, headlight
// black) mixed every colour into the hood's edge. Only islands no view sees at all link to the nearest other island.

export function surfaceFill({ T, HW, s, conf, init: init0, LINK = 0.008, ITERS = 400, log = console.log }) {
  const n = T.n, mask = T.mask; let init = init0;
  // island id per texel (UV 4-connectivity)
  const isl = new Int32Array(n).fill(-1); let nIsl = 0; const st = [];
  for (let k = 0; k < n; k++) { if (!mask[k] || isl[k] >= 0) continue; isl[k] = nIsl; st.push(k);
    while (st.length) { const u = st.pop(), x = u % HW;
      for (const v of [x > 0 ? u - 1 : -1, x < HW - 1 ? u + 1 : -1, u - HW, u + HW]) if (v >= 0 && v < n && mask[v] && isl[v] < 0) { isl[v] = nIsl; st.push(v); } }
    nIsl++; }
  // cross-island links from border texels
  const border = [];
  for (let k = 0; k < n; k++) { if (!mask[k]) continue; const x = k % HW;
    for (const v of [x > 0 ? k - 1 : -1, x < HW - 1 ? k + 1 : -1, k - HW, k + HW]) if (v < 0 || v >= n || !mask[v]) { border.push(k); break; } }
  const C = LINK, key = (i, j, l) => (i * 73856093) ^ (j * 19349663) ^ (l * 83492791), H = new Map();
  for (const k of border) { const h = key(Math.floor(T.P[k * 3] / C), Math.floor(T.P[k * 3 + 1] / C), Math.floor(T.P[k * 3 + 2] / C)); let a = H.get(h); if (!a) H.set(h, a = []); a.push(k); }
  // pinned texels per island: an island that has any seen paint is filled from its own paint only (the rolled edge
  // continues the panel it belongs to, like film wrapping over the edge); only islands with none (strips no view
  // sees) borrow colour from the nearest other island
  const pinned = new Int32Array(nIsl); for (let k = 0; k < n; k++) if (mask[k] && conf[k] >= 50) pinned[isl[k]]++;
  const link = new Int32Array(n).fill(-1); let nLink = 0;
  for (const k of border) { if (pinned[isl[k]]) continue;
    const x = T.P[k * 3], y = T.P[k * 3 + 1], z = T.P[k * 3 + 2], ci = Math.floor(x / C), cj = Math.floor(y / C), cl = Math.floor(z / C);
    let bd = C * C, bk = -1;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) { const a = H.get(key(ci + i, cj + j, cl + l)); if (!a) continue;
      for (const q of a) { if (isl[q] === isl[k]) continue; const d = (T.P[q * 3] - x) ** 2 + (T.P[q * 3 + 1] - y) ** 2 + (T.P[q * 3 + 2] - z) ** 2; if (d < bd) { bd = d; bk = q; } } }
    if (bk >= 0) { link[k] = bk; nLink++; }
  }
  // links are made symmetric during the sweep: a texel uses its own link and the reverse links pointing at it
  const rev = new Map(); for (let k = 0; k < n; k++) if (link[k] >= 0) { const a = rev.get(link[k]); if (a) a.push(k); else rev.set(link[k], [k]); }
  // start each free texel from the nearest pinned texel of its own island (BFS in UV), so the solve starts from the
  // panel's own colour instead of whatever lies nearest in 3D
  const x0 = Float32Array.from(init), seen = new Uint8Array(n), q = [];
  for (let k = 0; k < n; k++) if (mask[k] && conf[k] >= 50) { seen[k] = 1; q.push(k); x0[k * 3] = s[k * 3]; x0[k * 3 + 1] = s[k * 3 + 1]; x0[k * 3 + 2] = s[k * 3 + 2]; }
  for (let h = 0; h < q.length; h++) { const u = q[h], xx = u % HW;
    for (const v of [xx > 0 ? u - 1 : -1, xx < HW - 1 ? u + 1 : -1, u - HW, u + HW]) if (v >= 0 && v < n && mask[v] && !seen[v] && isl[v] === isl[u]) {
      seen[v] = 1; x0[v * 3] = x0[u * 3]; x0[v * 3 + 1] = x0[u * 3 + 1]; x0[v * 3 + 2] = x0[u * 3 + 2]; q.push(v); } }
  init = x0;
  // solve with Gauss-Seidel, only over texels that are not pinned by a high confidence (others stay at s)
  const x = Float32Array.from(init), act = [];
  for (let k = 0; k < n; k++) if (mask[k] && conf[k] < 50) act.push(k);
  for (let k = 0; k < n; k++) if (mask[k] && conf[k] >= 50) { x[k * 3] = s[k * 3]; x[k * 3 + 1] = s[k * 3 + 1]; x[k * 3 + 2] = s[k * 3 + 2]; }
  log(`  surface fill: ${nIsl} islands, ${nLink} cross-island links, ${act.length} texels free (${(100 * act.length / mask.reduce((a, b) => a + b, 0)).toFixed(1)}%)`);
  for (let it = 0; it < ITERS; it++) {
    for (const k of act) {
      const c = conf[k], xx = k % HW; let r = c * s[k * 3], g = c * s[k * 3 + 1], b = c * s[k * 3 + 2], w = c;
      for (const v of [xx > 0 ? k - 1 : -1, xx < HW - 1 ? k + 1 : -1, k - HW, k + HW]) if (v >= 0 && v < n && mask[v] && isl[v] === isl[k]) { r += x[v * 3]; g += x[v * 3 + 1]; b += x[v * 3 + 2]; w++; }
      const L = link[k]; if (L >= 0) { r += x[L * 3]; g += x[L * 3 + 1]; b += x[L * 3 + 2]; w++; }
      const R = rev.get(k); if (R) for (const v of R) { r += x[v * 3]; g += x[v * 3 + 1]; b += x[v * 3 + 2]; w++; }
      if (w > 0) { x[k * 3] = r / w; x[k * 3 + 1] = g / w; x[k * 3 + 2] = b / w; }
    }
  }
  return x;
}
