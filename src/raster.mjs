// Tiny deterministic CPU rasterizer: one geometry pass (z-buffer + per-pixel primitive/triangle/barycentrics),
// shared by the clay renders sent to Gemini, the visibility test of the bake, and the textured preview.
// Using the same code and camera for all three is what keeps the back-projection exact.
import { mat4, vec3 } from 'gl-matrix';

// cam spec (JSON-serialisable): { eye, target, up?, ortho?: halfHeight, fov?: degrees (vertical), width, height }
export function makeCamera(spec) {
  const { eye, target, up = [0, 1, 0], width, height } = spec;
  const aspect = width / height, near = 0.05, far = 50;
  const view = mat4.lookAt(mat4.create(), eye, target, up);
  const proj = mat4.create();
  if (spec.ortho) { const h = spec.ortho, w = h * aspect; mat4.orthoNO(proj, -w, w, -h, h, near, far); }
  else mat4.perspectiveNO(proj, (spec.fov ?? 30) * Math.PI / 180, aspect, near, far);
  const vp = mat4.multiply(mat4.create(), proj, view);
  const dir = vec3.normalize(vec3.create(), vec3.sub(vec3.create(), target, eye));
  return { ...spec, view, proj, vp, dir, isOrtho: !!spec.ortho };
}

// world -> [px, py, ndcZ, 1/w] in pixel units of a width*height image (y down)
export function projector(cam, W = cam.width, H = cam.height) {
  const m = cam.vp;
  return (x, y, z, out) => {
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cz = m[2] * x + m[6] * y + m[10] * z + m[14], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    const iw = 1 / cw;
    out[0] = (cx * iw * 0.5 + 0.5) * W; out[1] = (0.5 - cy * iw * 0.5) * H; out[2] = cz * iw; out[3] = iw;
    return out;
  };
}

// Geometry pass at (width*ss) x (height*ss). Two-sided, no culling.
export function rasterize(prims, cam, ss = 1) {
  const W = cam.width * ss, H = cam.height * ss, n = W * H;
  const depth = new Float32Array(n).fill(Infinity);
  const pid = new Int32Array(n).fill(-1), tid = new Int32Array(n), b1 = new Float32Array(n), b2 = new Float32Array(n);
  const proj = projector(cam, W, H), o = [0, 0, 0, 0];
  prims.forEach((p, pi) => {
    const nv = p.P.length / 3, S = new Float32Array(nv * 4);
    for (let i = 0; i < nv; i++) { proj(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2], o); S.set(o, i * 4); }
    const I = p.I;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 4, b = I[t + 1] * 4, c = I[t + 2] * 4;
      if (S[a + 3] <= 0 || S[b + 3] <= 0 || S[c + 3] <= 0) continue;
      const ax = S[a], ay = S[a + 1], bx = S[b], by = S[b + 1], cx = S[c], cy = S[c + 1];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-12) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      if (x0 > x1 || y0 > y1) continue;
      const ia = 1 / area;
      for (let y = y0; y <= y1; y++) {
        const py = y + 0.5;
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const l0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * ia;
          const l1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * ia;
          const l2 = 1 - l0 - l1;
          if (l0 < 0 || l1 < 0 || l2 < 0) continue;
          const z = l0 * S[a + 2] + l1 * S[b + 2] + l2 * S[c + 2];
          const k = y * W + x;
          if (z >= depth[k]) continue;
          depth[k] = z; pid[k] = pi; tid[k] = t;
          const w0 = l0 * S[a + 3], w1 = l1 * S[b + 3], w2 = l2 * S[c + 3], s = 1 / (w0 + w1 + w2);
          b1[k] = w1 * s; b2[k] = w2 * s;
        }
      }
    }
  });
  return { W, H, ss, depth, pid, tid, b1, b2 };
}

// Interpolate a per-vertex attribute (stride k) at pixel index.
export function interp(G, prims, k, attr, stride, out) {
  const p = prims[G.pid[k]], A = p[attr], I = p.I, t = G.tid[k];
  const i0 = I[t] * stride, i1 = I[t + 1] * stride, i2 = I[t + 2] * stride, u = G.b1[k], v = G.b2[k], w = 1 - u - v;
  for (let j = 0; j < stride; j++) out[j] = w * A[i0 + j] + u * A[i1 + j] + v * A[i2 + j];
  return out;
}

// Box-downsample an RGB float buffer (W*H*3, values 0..1) by ss into an RGBA8 PNG buffer.
export function downsample(rgb, W, H, ss, bg = [1, 1, 1]) {
  const w = W / ss, h = H / ss, out = Buffer.alloc(w * h * 4), s2 = ss * ss;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const k = ((y * ss + j) * W + x * ss + i) * 3; r += rgb[k]; g += rgb[k + 1]; b += rgb[k + 2]; }
    const o = (y * w + x) * 4;
    out[o] = Math.round(Math.min(1, r / s2) * 255); out[o + 1] = Math.round(Math.min(1, g / s2) * 255);
    out[o + 2] = Math.round(Math.min(1, b / s2) * 255); out[o + 3] = 255;
  }
  return { width: w, height: h, data: out };
}
