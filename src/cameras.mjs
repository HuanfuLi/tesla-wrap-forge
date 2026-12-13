// Cameras, in the car frame (front = -Z, left = -X, up = +Y), sized from the car's measured dims (src/scene.mjs).
// The preview cameras were framed on the Model 3 (2017-2023): centre (0, 0.72, 0), length 4.69 m, width 2.094 m with
// mirrors, height 1.445 m. For another car every point is scaled by its own size, so the same shot frames the same
// part of the car.
const REF = { len: 4.69, ht: 1.445, wid: 2.094 };
const C = [0, 0.72, 0.0];
const REF_VIEWS = {
  // Orthographic left side: camera on -X looking +X, so the nose points image-left.
  left: { eye: [-10, C[1], C[2]], target: C, ortho: 1.12, width: 3168, height: 1344 },
  right: { eye: [10, C[1], C[2]], target: C, ortho: 1.12, width: 3168, height: 1344 },
  // Perspective 3/4 views, used for the preview (seams are most visible here).
  front_left_34: { eye: [-5.0, 1.9, -5.0], target: C, fov: 30, width: 1600, height: 1000 },
  rear_left_34: { eye: [-5.0, 1.9, 5.0], target: C, fov: 30, width: 1600, height: 1000 },
  front_right_34: { eye: [5.0, 1.9, -5.0], target: C, fov: 30, width: 1600, height: 1000 },
  rear_right_34: { eye: [5.0, 1.9, 5.0], target: C, fov: 30, width: 1600, height: 1000 },
  // close-ups where surfaces turn: front fender shoulders, rear quarter, bumper corners
  fender_l_zoom: { eye: [-4.0, 2.2, -3.6], target: [-0.8, 0.8, -1.25], fov: 11, width: 1600, height: 1000 },
  fender_r_zoom: { eye: [4.0, 2.2, -3.6], target: [0.8, 0.8, -1.25], fov: 11, width: 1600, height: 1000 },
  quarter_l_zoom: { eye: [-4.0, 2.4, 4.2], target: [-0.7, 0.85, 1.4], fov: 11, width: 1600, height: 1000 },
  rearcorner_l_zoom: { eye: [-3.5, 1.2, 5.0], target: [-0.75, 0.55, 2.1], fov: 11, width: 1600, height: 1000 },
  frontcorner_l_zoom: { eye: [-3.5, 1.2, -5.0], target: [-0.75, 0.5, -2.0], fov: 11, width: 1600, height: 1000 },
  // standing in front of the car, looking down at the hood (how a hood portrait is meant to be seen)
  hood_front: { eye: [0, 2.7, -5.2], target: [0, 0.55, -1.1], fov: 30, width: 1600, height: 1000 },
  // standing in front of the car at eye level
  front_eye: { eye: [0, 1.3, -6.5], target: [0, 0.6, -1.0], fov: 26, width: 1600, height: 1000 },
  // standing behind the car (trunk title)
  trunk_rear: { eye: [0, 2.2, 5.6], target: [0, 0.8, 1.6], fov: 30, width: 1600, height: 1000 },
};
export function viewsFor(d) {
  const kx = d.wid / REF.wid, ky = d.ht / REF.ht, kz = d.len / REF.len, T = p => [d.xc + p[0] * kx, p[1] * ky, d.zc + p[2] * kz];
  const out = {};
  for (const [k, v] of Object.entries(REF_VIEWS)) out[k] = { ...v, eye: T(v.eye), target: T(v.target), ...(v.ortho ? { ortho: v.ortho * Math.max(ky, kz) } : {}) };
  return out;
}

// Six orthographic views at ONE scale, tiled into one 2:3 image (Nano Banana 2K 2:3 = 1696x2544), so the image
// model paints all of them in a single generation and keeps the design consistent. Each view faces a main surface
// head-on (left, right, hood, trunk lid, front, rear), so whatever is drawn flat there lands undistorted. The top is
// split so that its art is upright for the person who looks at it on the car:
//   hood:  seen from above, nose at the BOTTOM -> a portrait stands with its head toward the windshield;
//   trunk: seen from above, tail at the BOTTOM -> text reads correctly for a driver following the car.
// The hood view runs back to the B-pillar (4% of the length behind the centre) and the trunk view takes the rest, so
// the door beltline lips and the window frames, which face up, are seen by a view (an earlier split left the middle
// of the car to no view at all). The scale is the largest that fits the car into the sheet.
function ortho6b(d, pinned) {
  const W = 1696, H = 2544, gap = 16, m = 0.12, { ht, zf, zr, xc, zc } = d, cy = ht / 2, zs = d.zs ?? zc + 0.0426 * d.len, endW = (W - gap) / 2;
  const s = pinned ?? Math.floor(Math.min(W / (d.len + 2 * m), (H - 3 * gap) / (3 * (ht + 2 * m) + Math.max(zs - zf, zr - zs)), endW / (d.wid + 2 * m)));
  const sideH = Math.round((ht + 2 * m) * s), hoodH = Math.round((zs - zf) * s), trunkH = Math.round((zr - zs) * s);
  const cell = (name, x, y, w, h, eye, target, up) => ({ name, x, y, view: { eye, target, up, ortho: h / s / 2, width: w, height: h } });
  const rowH = Math.max(hoodH, trunkH), used = 3 * sideH + rowH + 3 * gap, oy = Math.round((H - used) / 2);
  const r3 = oy + 2 * (sideH + gap), r4 = r3 + rowH + gap, hz = (zf + zs) / 2, tz = (zs + zr) / 2;
  return {
    width: W, height: H, scale: s,
    cells: [
      cell('left', 0, oy, W, sideH, [xc - 10, cy, zc], [xc, cy, zc]),
      cell('right', 0, oy + sideH + gap, W, sideH, [xc + 10, cy, zc], [xc, cy, zc]),
      cell('hood', 0, r3 + Math.round((rowH - hoodH) / 2), endW, hoodH, [xc, 10, hz], [xc, 0, hz], [0, 0, 1]),
      cell('trunk', endW + gap, r3 + Math.round((rowH - trunkH) / 2), endW, trunkH, [xc, 10, tz], [xc, 0, tz], [0, 0, -1]),
      cell('front', 0, r4, endW, sideH, [xc, cy, zc - 10], [xc, cy, zc]),
      cell('rear', endW + gap, r4, endW, sideH, [xc, cy, zc + 10], [xc, cy, zc]),
    ],
  };
}
const LAYOUTS = { ortho6b };
// car: from loadCar (dims measured from the mesh, or pinned in CARS along with its scale)
export function layoutFor(name, car) {
  if (!LAYOUTS[name]) throw new Error(`layout: one of ${Object.keys(LAYOUTS).join(', ')}`);
  return LAYOUTS[name](car.dims, car.scale);
}
