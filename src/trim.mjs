// Trim slots (collapsed UV). Tesla maps some paint surfaces onto a single UV point: one point for the body's trim
// (window frames on both sides, wheel-arch lips, rocker and rear-bumper lower lips) and one per door (its beltline
// lip under the window and its handle). On the car each whole group shows that one texel, so each is one flat colour,
// and if the slots differ the trim differs from door to door and side to side. All slots get ONE trim colour, the
// livery's own: the most common colour of the design next to the visible trim (closed-door jambs are hidden and
// don't vote). Found from the mesh, so it works for any Tesla model and any design; used by bake.mjs.
const triArea = (P, a, b, c) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; };

// prims: the car; T: rasterUV of the paint prims at SS x the template size TW x TH; out: RGBA (TW x TH) to write into;
// colourAt(x, y, z): the design's colour of the nearest well-painted surface, or null; visible(x, y, z): seen by some view
// (depth test), so hidden parts such as closed-door jambs don't vote.
export function trimSlots({ prims, T, SS, TW, TH, out, colourAt, visible, log = console.log }) {
  const HW = TW * SS, slots = new Set(), bins = new Map(), trimA = new Map(); let votes = 0;
  // a texel belongs to a real panel if some primitive with a normal texel density (wrap px per m²) covers it; the
  // collapsed primitives themselves (Body "Exterior": 12 m² on ~120 px²) don't count
  const dens = prims.map(p => { if (p.cat !== 'paint' || !p.UV) return 0; let a3 = 0, a2 = 0; const I = p.I, U = p.UV;
    for (let t = 0; t < I.length; t += 3) { const [d, e, f] = [I[t] * 2, I[t + 1] * 2, I[t + 2] * 2]; a3 += triArea(p.P, I[t], I[t + 1], I[t + 2]);
      a2 += Math.abs((U[e] - U[d]) * (U[f + 1] - U[d + 1]) - (U[f] - U[d]) * (U[e + 1] - U[d + 1])) / 2 * TW * TH; }
    return a3 > 0 ? a2 / a3 : 0; });
  const paintIdx = prims.filter(p => p.cat === 'paint'); // T.prim indexes this list
  const panelAt = (x, y) => { for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) { const k = (y * SS + dy) * HW + x * SS + dx;
    if (T.mask[k] && dens[prims.indexOf(paintIdx[T.prim[k]])] > 5000) return true; } return false; };
  for (const p of paintIdx) { if (!p.UV) continue;
    const I = p.I, Pp = p.P, U = p.UV;
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
      const au = U[a * 2] * TW, av = U[a * 2 + 1] * TH, bu = U[b * 2] * TW, bv = U[b * 2 + 1] * TH, cu = U[c * 2] * TW, cv = U[c * 2 + 1] * TH;
      if (Math.abs((bu - au) * (cv - av) - (bv - av) * (cu - au)) > 0.05) continue; // has real UV area
      for (const [l0, l1] of [[1 / 3, 1 / 3], [0.8, 0.1], [0.1, 0.8], [0.1, 0.1]]) { const l2 = 1 - l0 - l1;
        const x = Math.floor(l0 * au + l1 * bu + l2 * cu), y = Math.floor(l0 * av + l1 * bv + l2 * cv);
        if (x < 0 || y < 0 || x >= TW || y >= TH) continue;
        const X = [0, 1, 2].map(j => l0 * Pp[a * 3 + j] + l1 * Pp[b * 3 + j] + l2 * Pp[c * 3 + j]), vis = visible(...X);
        // bilinear sampling on the car reads the 2x2 block around the point: own the 3x3 around it
        const ta = vis ? triArea(Pp, a, b, c) / 4 / 9 : 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= TW || yy >= TH) continue;
          const kk = yy * TW + xx; slots.add(kk); trimA.set(kk, (trimA.get(kk) || 0) + ta); }
        if (!vis) continue;
        const v = colourAt(...X); if (!v) continue;
        const key = v.map(c => c >> 4).join(), e = bins.get(key); votes++;
        if (e) { e.n++; e.s[0] += v[0]; e.s[1] += v[1]; e.s[2] += v[2]; } else bins.set(key, { n: 1, s: [...v] }); } } }
  let top = null; for (const e of bins.values()) if (!top || e.n > top.n) top = e;
  if (!top) return null;
  const c = top.s.map(v => Math.round(v / top.n));
  // a texel that a real panel also uses goes to whichever shows more on the car: the visible trim mapped to it, or
  // the panel's own area there (one texel ~ 0.28 cm²). The body trim point sits on a 1.5 cm sliver at the base of
  // the right mirror, while the window frames and arch lips reading it are ~1 m².
  let kept = 0; for (const k of slots) { const x = k % TW, y = (k / TW) | 0;
    if (panelAt(x, y) && (trimA.get(k) || 0) < 2 / (TW * TH) * 10.2) { kept++; continue; } out.data.set([...c, 255], k * 4); }
  log(`  trim slots: ${slots.size - kept} texels -> rgb(${c}) (${(100 * top.n / votes).toFixed(0)}% of ${votes} votes), ${kept} left to the panel they share`);
  return c;
}
