// View selection with seams (Lempitsky & Ivanov 2007; Waechter et al. 2014, "Let There Be Color!", MVS-Texturing):
// every surface patch takes its colour from ONE view, chosen by minimising
//   sum over patches of a data cost (how poorly the view sees the patch)
// + sum over neighbouring patches with different views of a seam cost (how differently the two views painted them).
// A seam through flat white costs almost nothing; a seam through a horn, a face or text costs a lot, so the cut
// goes around them and each motif comes whole from the view that drew it. Picking the best-facing view per texel
// instead cut a curved fender along its 45-degree line, half from the hood view and half from the side view.
// Patches are 3D voxels (CELL m), so a seam can run across UV islands and panel gaps like any other place.
// Solved with alpha-expansion (Boykov, Veksler & Zabih 2001); the seam cost is a truncated colour distance, a
// metric, so every expansion move is a graph cut.

const INF_D = 1e3;

// T: rasterUV result (P per texel), NV views, wv[k*NV+i] edge-guarded weight, pv plain facing weight, cv[(k*NV+i)*3] colour (0..255).
// Returns Int8Array label per texel (-1 where no view sees it).
export function selectViews({ T, NV, wv, pv = wv, cv, GUARD = 0.3, CELL = 0.01, LAMBDA = 4, CAP = 1.2, EPS = 0.05, CREASE_MIN = 0.15, CREASE_DOT = 0.05, log = console.log }) {
  const n = T.n, key = (i, j, l) => ((i + 600) * 1200 + (j + 600)) * 1200 + (l + 600);
  const cellOf = new Int32Array(n).fill(-1), ids = new Map(), cells = [];
  for (let k = 0; k < n; k++) {
    if (!T.mask[k]) continue; let any = false; for (let i = 0; i < NV; i++) if (wv[k * NV + i] > 0) { any = true; break; } if (!any) continue;
    const i = Math.floor(T.P[k * 3] / CELL), j = Math.floor(T.P[k * 3 + 1] / CELL), l = Math.floor(T.P[k * 3 + 2] / CELL), h = key(i, j, l);
    let c = ids.get(h); if (c === undefined) { c = cells.length; ids.set(h, c); cells.push([i, j, l]); } cellOf[k] = c;
  }
  const N = cells.length, nrm = new Float32Array(N * 3), cnt = new Float32Array(N), D = new Float32Array(N * NV), col = new Float32Array(N * NV * 3), seen = new Float32Array(N * NV);
  for (let k = 0; k < n; k++) { const c = cellOf[k]; if (c < 0) continue; cnt[c]++; for (let j = 0; j < 3; j++) nrm[c * 3 + j] += T.N[k * 3 + j];
    let best = 0, bestP = 0; for (let i = 0; i < NV; i++) { best = Math.max(best, wv[k * NV + i]); bestP = Math.max(bestP, pv[k * NV + i]); }
    for (let i = 0; i < NV; i++) { const w = wv[k * NV + i], q = c * NV + i;
      if (w <= 0) { D[q] += INF_D; continue; }
      // data cost from how squarely the view faces the surface; the edge guard (outline zone in that view) only
      // adds GUARD, so it breaks ties without handing the edge of a panel to another view's different drawing
      D[q] += 1 - pv[k * NV + i] / bestP + GUARD * (1 - w / best); seen[q]++; const s = (k * NV + i) * 3; col[q * 3] += cv[s]; col[q * 3 + 1] += cv[s + 1]; col[q * 3 + 2] += cv[s + 2]; } }
  for (let c = 0; c < N; c++) for (let i = 0; i < NV; i++) { const q = c * NV + i; D[q] /= cnt[c]; if (seen[q]) for (let j = 0; j < 3; j++) col[q * 3 + j] /= seen[q] * 255; }
  // a view that misses part of a patch only pays for that part (INF_D * share), so patches on a view's outline stay
  // usable; a view that sees none of it is effectively forbidden.
  // neighbours: 26-connected voxels, each pair once
  const ea = [], eb = [];
  for (let c = 0; c < N; c++) { const [i, j, l] = cells[c];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (let dl = -1; dl <= 1; dl++) {
      if (!di && !dj && !dl) continue; const d = ids.get(key(i + di, j + dj, l + dl)); if (d !== undefined && d > c) { ea.push(c); eb.push(d); } } }
  const E = ea.length;
  // a seam along a crease (the corner of a bumper, the edge of a fender) is where a change of colour looks
  // designed; across a smooth panel it looks like a cut. Seam cost drops to CREASE_MIN on creases.
  for (let c = 0; c < N; c++) { const l = Math.hypot(nrm[c * 3], nrm[c * 3 + 1], nrm[c * 3 + 2]) || 1; for (let j = 0; j < 3; j++) nrm[c * 3 + j] /= l; }
  const ef = new Float32Array(E);
  for (let e = 0; e < E; e++) { const a = ea[e] * 3, b = eb[e] * 3, d = nrm[a] * nrm[b] + nrm[a + 1] * nrm[b + 1] + nrm[a + 2] * nrm[b + 2];
    ef[e] = Math.max(CREASE_MIN, 1 - (1 - CREASE_MIN) * Math.min(1, (1 - d) / CREASE_DOT)); }
  // seam cost between labels a, b on the edge (c, d): truncated L1 colour difference of the two views on both cells
  const cdiff = (c, a, b) => { const qa = c * NV + a, qb = c * NV + b; if (!seen[qa] || !seen[qb]) return CAP;
    return Math.min(CAP, Math.abs(col[qa * 3] - col[qb * 3]) + Math.abs(col[qa * 3 + 1] - col[qb * 3 + 1]) + Math.abs(col[qa * 3 + 2] - col[qb * 3 + 2])); };
  const V = (e, a, b) => a === b ? 0 : LAMBDA * ef[e] * (Math.min(CAP, (cdiff(ea[e], a, b) + cdiff(eb[e], a, b)) / 2) + EPS);
  // start: best data cost per patch
  const lab = new Int8Array(N); for (let c = 0; c < N; c++) { let b = 0; for (let i = 1; i < NV; i++) if (D[c * NV + i] < D[c * NV + b]) b = i; lab[c] = b; }
  const energy = () => { let s = 0; for (let c = 0; c < N; c++) s += D[c * NV + lab[c]]; for (let e = 0; e < E; e++) s += V(e, lab[ea[e]], lab[eb[e]]); return s; };
  let en = energy(); log(`  seams: ${N} patches of ${CELL * 100} cm, ${E} neighbour pairs, start energy ${en.toFixed(0)}`);
  const flow = new MaxFlow(N + 2, 2 * N + E);
  for (let round = 0; round < 4; round++) {
    let changed = 0;
    for (let a = 0; a < NV; a++) {
      flow.reset(); const S = N, Tn = N + 1, U0 = new Float64Array(N), U1 = new Float64Array(N);
      for (let c = 0; c < N; c++) { U0[c] = D[c * NV + lab[c]]; U1[c] = lab[c] === a ? U0[c] : D[c * NV + a]; }
      for (let e = 0; e < E; e++) { const p = ea[e], q = eb[e], fp = lab[p], fq = lab[q];
        const A = V(e, fp, fq), B = V(e, fp, a), C = V(e, a, fq), Dd = 0;
        // E = A + (C-A) x_p + (Dd-C) x_q + (B+C-A-Dd)(1-x_p) x_q   (x = 1: switch to a)
        U1[p] += C - A; U1[q] += Dd - C;
        const w = B + C - A - Dd; if (w > 1e-9) flow.add(p, q, w, 0); }
      for (let c = 0; c < N; c++) { const m = Math.min(U0[c], U1[c]); if (U1[c] - m > 0) flow.add(S, c, U1[c] - m, 0); if (U0[c] - m > 0) flow.add(c, Tn, U0[c] - m, 0); }
      flow.run(S, Tn); const inS = flow.sourceSide(S);
      for (let c = 0; c < N; c++) if (!inS[c] && lab[c] !== a) { lab[c] = a; changed++; }
    }
    const e2 = energy(); log(`  seams: round ${round + 1}: ${changed} patches moved, energy ${e2.toFixed(0)}`);
    if (!changed || e2 > en - 1e-3 * en) { en = e2; break; } en = e2;
  }
  const out = new Int8Array(n).fill(-1);
  for (let k = 0; k < n; k++) { const c = cellOf[k]; if (c < 0) continue; let l = lab[c];
    if (wv[k * NV + l] <= 0) { let b = -1, bw = 0; for (let i = 0; i < NV; i++) if (wv[k * NV + i] > bw) { bw = wv[k * NV + i]; b = i; } l = b; }
    out[k] = l; }
  return out;
}

// Dinic max-flow on a CSR-free edge list (edges appended in pairs: forward, reverse).
class MaxFlow {
  constructor(nNodes, nEdgesHint) { this.n = nNodes; this.cap0 = nEdgesHint * 2 + 16; this.alloc(this.cap0); this.head = new Int32Array(nNodes); this.reset(); }
  alloc(m) { this.to = new Int32Array(m); this.nx = new Int32Array(m); this.cap = new Float64Array(m); }
  reset() { this.head.fill(-1); this.m = 0; }
  push1(u, v, c) { if (this.m >= this.to.length) { const { to, nx, cap } = this; this.alloc(this.to.length * 2); this.to.set(to); this.nx.set(nx); this.cap.set(cap); }
    const e = this.m++; this.to[e] = v; this.cap[e] = c; this.nx[e] = this.head[u]; this.head[u] = e; }
  add(u, v, c, rc) { this.push1(u, v, c); this.push1(v, u, rc); }
  run(s, t) {
    const n = this.n, lvl = new Int32Array(n), it = new Int32Array(n), q = new Int32Array(n), { to, nx, cap, head } = this;
    const stE = new Int32Array(n), stV = new Int32Array(n); let total = 0;
    for (;;) {
      lvl.fill(-1); lvl[s] = 0; let h = 0, tl = 0; q[tl++] = s;
      while (h < tl) { const u = q[h++]; for (let e = head[u]; e >= 0; e = nx[e]) if (cap[e] > 1e-12 && lvl[to[e]] < 0) { lvl[to[e]] = lvl[u] + 1; q[tl++] = to[e]; } }
      if (lvl[t] < 0) break;
      it.set(head);
      // iterative DFS for blocking flow
      for (;;) {
        let sp = 0, u = s, found = false;
        while (true) {
          if (u === t) { found = true; break; }
          let e = it[u];
          while (e >= 0 && !(cap[e] > 1e-12 && lvl[to[e]] === lvl[u] + 1)) e = nx[e];
          it[u] = e;
          if (e < 0) { if (sp === 0) break; lvl[u] = -1; sp--; u = stV[sp]; it[u] = nx[it[u]]; continue; }
          stE[sp] = e; stV[sp] = u; sp++; u = to[e];
        }
        if (!found) break;
        let f = Infinity; for (let i = 0; i < sp; i++) f = Math.min(f, cap[stE[i]]);
        for (let i = 0; i < sp; i++) { cap[stE[i]] -= f; cap[stE[i] ^ 1] += f; }
        total += f;
      }
    }
    return total;
  }
  sourceSide(s) { const seen = new Uint8Array(this.n), q = [s]; seen[s] = 1; const { to, nx, cap, head } = this;
    while (q.length) { const u = q.pop(); for (let e = head[u]; e >= 0; e = nx[e]) if (cap[e] > 1e-12 && !seen[to[e]]) { seen[to[e]] = 1; q.push(to[e]); } }
    return seen; }
}
