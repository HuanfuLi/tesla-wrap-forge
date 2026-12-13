// Shading pass over a geometry buffer: clay (for Gemini) or textured (for preview).
import { interp } from './raster.mjs';

const ALBEDO = { paint: [0.8, 0.8, 0.8], glass: [0.1, 0.12, 0.15], light: [0.28, 0.24, 0.24], trim: [0.18, 0.18, 0.19], tyre: [0.06, 0.06, 0.06], rim: [0.42, 0.43, 0.45] };

// tex: { width, height, data (RGBA8) } sampled at TEXCOORD_1 on paint; texel alpha 0 shows as `hole` colour (green).
// paintFn(pos) -> [r,g,b]: albedo for paint from its world position (the 3D test pattern, tools/test-pattern.mjs).
export function shade(G, prims, cam, { tex = null, paintFn = null, hole = [0.1, 0.95, 0.3], bg = [1, 1, 1] } = {}) {
  const rgb = new Float32Array(G.W * G.H * 3);
  const n = [0, 0, 0], pos = [0, 0, 0], uv = [0, 0];
  // key light: from the camera, raised and swung to the front of the car
  const L = norm([-cam.dir[0] * 0.8, 0.9, -cam.dir[2] * 0.8 - 0.35]);
  for (let k = 0; k < G.W * G.H; k++) {
    const o = k * 3;
    if (G.pid[k] < 0) { rgb[o] = bg[0]; rgb[o + 1] = bg[1]; rgb[o + 2] = bg[2]; continue; }
    const p = prims[G.pid[k]];
    let vd = cam.dir;
    if (!cam.isOrtho || paintFn) interp(G, prims, k, 'P', 3, pos);
    if (!cam.isOrtho) { vd = norm([pos[0] - cam.eye[0], pos[1] - cam.eye[1], pos[2] - cam.eye[2]]); }
    if (p.N) { interp(G, prims, k, 'N', 3, n); norm(n, n); } else { n[0] = -vd[0]; n[1] = -vd[1]; n[2] = -vd[2]; }
    if (n[0] * vd[0] + n[1] * vd[1] + n[2] * vd[2] > 0) { n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
    const lam = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
    let a = ALBEDO[p.cat] ?? ALBEDO.trim, light = 0.3 + 0.55 * lam + 0.15 * (0.5 + 0.5 * n[1]);
    if (paintFn && p.cat === 'paint') { a = paintFn(pos); light = 1; } // unlit, like a printed livery
    if (tex && p.cat === 'paint') {
      interp(G, prims, k, 'UV', 2, uv);
      // alpha-weighted bilinear, then blend over `hole`: island edges stay smooth, as on the car's GPU
      const c = sample(tex, uv[0], uv[1], true), t = c[3];
      a = [c[0] * t + hole[0] * (1 - t), c[1] * t + hole[1] * (1 - t), c[2] * t + hole[2] * (1 - t)];
      light = 0.6 + 0.4 * light; // keep the wrap readable
    }
    rgb[o] = a[0] * light; rgb[o + 1] = a[1] * light; rgb[o + 2] = a[2] * light;
  }
  return rgb;
}

// bilinear, UV origin top-left (glTF convention), returns [r,g,b,a] in 0..1.
// alphaWeighted: colour averaged by alpha (so transparent texels don't bleed their colour in), alpha as usual.
export function sample(img, u, v, alphaWeighted = false) {
  const x = u * img.width - 0.5, y = v * img.height - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, r = [0, 0, 0, 0]; let sw = 0;
  for (const [dx, dy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
    const xx = Math.min(img.width - 1, Math.max(0, x0 + dx)), yy = Math.min(img.height - 1, Math.max(0, y0 + dy)), o = (yy * img.width + xx) * 4;
    const wa = alphaWeighted ? w * img.data[o + 3] / 255 : w;
    for (let c = 0; c < 3; c++) r[c] += wa * img.data[o + c] / 255;
    r[3] += w * img.data[o + 3] / 255; sw += wa;
  }
  if (alphaWeighted && sw > 0) for (let c = 0; c < 3; c++) r[c] /= sw;
  return r;
}

function norm(v, out = v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; out[0] = v[0] / l; out[1] = v[1] / l; out[2] = v[2] / l; return out; }
