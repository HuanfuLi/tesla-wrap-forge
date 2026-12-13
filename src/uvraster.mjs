// Rasterize primitives in TEXCOORD_1 space: per texel, the interpolated world position and normal, and which
// primitive (index into prims) covers it.
// Texel (x, y) covers u = (x+.5)/W, v = (y+.5)/H (glTF UV, origin top-left), same as uv-verify.mjs.
export function rasterUV(prims, W, H) {
  const n = W * H, P = new Float32Array(n * 3), N = new Float32Array(n * 3), mask = new Uint8Array(n), prim = new Int16Array(n).fill(-1);
  for (const [pi, p] of prims.entries()) {
    const { UV, I } = p;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2];
      const ax = UV[a * 2] * W, ay = UV[a * 2 + 1] * H, bx = UV[b * 2] * W, by = UV[b * 2 + 1] * H, cx = UV[c * 2] * W, cy = UV[c * 2 + 1] * H;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-12) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      if ((x1 - x0) * (y1 - y0) > n / 4) continue; // wrap-around junk triangles
      const ia = 1 / area;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const l0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * ia;
        const l1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * ia;
        const l2 = 1 - l0 - l1;
        if (l0 < 0 || l1 < 0 || l2 < 0) continue;
        const k = y * W + x; mask[k] = 1; prim[k] = pi;
        for (let j = 0; j < 3; j++) {
          P[k * 3 + j] = l0 * p.P[a * 3 + j] + l1 * p.P[b * 3 + j] + l2 * p.P[c * 3 + j];
          if (p.N) N[k * 3 + j] = l0 * p.N[a * 3 + j] + l1 * p.N[b * 3 + j] + l2 * p.N[c * 3 + j];
        }
        const l = Math.hypot(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]) || 1;
        N[k * 3] /= l; N[k * 3 + 1] /= l; N[k * 3 + 2] /= l;
      }
    }
  }
  return { W, H, n, P, N, mask, prim };
}
