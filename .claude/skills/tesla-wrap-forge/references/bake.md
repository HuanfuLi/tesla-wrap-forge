# How the bake works, and how to debug it

`scripts/bake.mjs <car> <layout> <sheet> [out.png]` takes the painted sheet into the wrap UV (`TEXCOORD_1` of the paint
materials, which matches Tesla's template). Each stage below fixes one traced failure. Don't remove one without
re-tracing the failure it fixes.

## Stages

1. **UV raster** (`src/uvraster.mjs`): every texel of the template, at 2× supersampling, gets its triangle, its 3D
   position and its normal.
2. **Projection, per view.** The texel's 3D point goes into each of the six cameras.
   - A depth test keeps only views where the point is visible.
   - The weight is the facing (cos to the view) times an edge guard. Near a line the image model draws (outline,
     glass, lights, a gap deeper than 8 mm) its strokes are off by a pixel or two, so the view weighs less there.
3. **Part-aware sampling** (root cause of the "random mosaic on every part edge", traced).
   - Each texel belongs to a part: a mesh primitive such as Body, Hood, a door or a mirror.
   - In the painted image, the pixels where two parts meet are mixtures of this part, the ink line on the gap, and
     the next part or the background. Plain projection read them.
   - So a texel reads only pixels of its own part that are at least `PART_MARGIN` = 6 render px (3 sheet px) from a
     cut in that view. A cut is a change of part, a depth step, or a groove where the normal turns more than 25°.
   - A texel that lands on a cut reads its own part's nearest interior pixel instead (within 16 px).
   - Soft styling creases are not cuts: text runs across them. A version that cut at image edges broke the title.
   - 3 sheet px is the margin needed: the model's ink line sits 1–2 px off the true cut and is 2 px wide.
4. **View selection with seams** (`src/seams.mjs`; Lempitsky & Ivanov 2007, Waechter et al. 2014).
   - Every 5 mm patch takes ONE view, chosen by alpha-expansion graph cuts.
   - The data cost is facing. The seam cost is the colour difference between the two views, cheaper on creases.
   - Seams therefore run where the views agree, and a motif that crosses a curved surface (horns over a fender
     shoulder) comes whole from the view that drew it. Picking the best view per texel cut it along the 45° line.
   - Seams cross-fade over 0.8 cm.
   - 5 mm, not 1 cm: where two views genuinely disagree (a bumper corner drawn pink in the side view and white in the
     front view) a seam must exist, and at 1 cm it ran as a visible staircase.
5. **Surface fill** (`src/surfacefill.mjs`). Texels that no view sees well (rolled edges under a panel, jambs)
   become the smooth continuation of their own part's seen paint, from a confidence-weighted solve over UV
   neighbours. It only covers unseen surfaces. It is not a fix for wrong colours that a view did see.
6. **Trim slots** (`src/trim.mjs`). Tesla's mesh maps some trim onto single texels:
   - each door's beltline lip and handle;
   - the body's window frames and wheel-arch lips.

   Each slot gets one colour: the commonest design colour next to its visible parts. Alpha 255 marks them for
   export, so the bake's alpha stops at 254.
7. **Export** (`scripts/export.mjs`):
   - fills the template texels the mesh UV doesn't reach (5–12% depending on the car) from their neighbours;
   - copies the template alpha;
   - pads colour 8 texels into the transparent gutter. Black gutters darken every edge under texture filtering.

Outputs next to the bake:
- `<out>.views.png`: which view each texel took, as colours in cell order (red, blue, green, yellow, purple, cyan).
- `<out>.conflict.png`: surfaces two views painted clearly differently.

## Debugging a defect: trace it, don't mask it

1. Find the bad spot in a preview render and get its template texel. One way is to look at the same spot in
   `out/<car>/wrap/<name>.png`. Another is `node tools/debug/find-seam-clash.mjs <bake.png> x0,x1 y0,y1 z0,z1`, which
   lists hard seams inside a 3D box (metres; front = −Z, left = −X, up = +Y).
2. `node tools/debug/trace-texel.mjs <sheet> x,y [x,y …]` prints:
   - the texel's part, its 3D position and its normal;
   - for every view that faces it: the facing, the depth test, the exact sheet pixel the plain projection reads, and
     its colour.

   It also writes an 8× crop of the sheet with those pixels marked (`out/<car>/debug/trace_crop.png`).
3. Compare with the clay render (`out/<car>/layouts/ortho6b.png`) at the same pixel. The question is whether the
   image is right there, and whether the bake is reading the right pixel.
4. `BAKE_PROBE=x,y node scripts/bake.mjs …` prints each view's facing, guard and colour for that texel as the bake
   sees them (after part-aware sampling).
5. Fix the first stage where the value goes wrong, re-bake, re-render the same close-up, and compare crop by crop
   with the previous version.

Causes found this way (all fixed):

| Symptom | Cause | Fix |
|---|---|---|
| Random black, white or pink mosaic along every part edge | projection read across part boundaries | part-aware sampling |
| Grey rim on the bumper top under the hood | margin of 1.5 sheet px still read the ink line | `PART_MARGIN` 6 render px |
| Horns cut in half on the fender shoulders | best view chosen per texel | seam-based view selection |
| Staircase at a bumper corner | 1 cm seam patches | 5 mm patches |
| Beltline strips a different colour on each door | collapsed UV trim slots | trim-slot rule |
| Dark rims along all edges in the 3D viewer | black gutter under texture filtering | gutter padding |
| Pale pink rear bumper | views averaged across a disagreement | one view per patch (seams) |

Patches that were tried and removed because they hid causes and added artifacts:
- a 3D nearest-colour copy;
- an edge band;
- regrowing borders in export;
- global smoothing;
- confidence from mesh distance.

## Adding or checking a car

A car entry in `src/scene.mjs` (`CARS`) names:
- the mesh and Tesla's template;
- the paint materials: the materials whose `TEXCOORD_1` coverage matches the template. Find them per material with
  `scripts/uv-verify.mjs`; aim for IoU ≥ 0.8 and precision ≈ 1;
- `frame: 'x'` if the mesh has its nose on +X.

Everything else is derived from the mesh:
- size and centre, from the paint, glass and lights;
- wheels, from the `Wheel_*_Spatial` nodes, or else from the wheel arches;
- the six-view layout and the preview cameras, from that size.

Geometry that is not this car is dropped by name in `src/scene.mjs`:
- `JUNK`: ground and shadow planes, light-projection quads, sensor quads. On the Model X they showed as dark boxes
  that hid paint from the views.
- `VARIANT`: other-market copies (`*_Global`, `*_RHD`, `Plate_EU`), which sit in the same place and z-fight. A
  variant with no default copy (the Model S/X trunk badge, `Trunk_Tesla_Global`) is kept.
- `drop`, per car: the other trim level's parts in a shared mesh. Model S and Plaid share one file that holds both
  bumpers; each template matches one set with precision 1.0.

If a clay render shows a dark box, a plane, or z-fighting noise (a moiré on a panel), find the parts there, then
decide with `uv-verify` which set the template matches.

Then run `node tools/test-pattern.mjs <car>`. It paints a pattern that is continuous in 3D onto the sheet, bakes it
and renders the car. The car passes when:
- coverage is 100%;
- view conflicts are about 0 cm²;
- in every render the bands and grid run across each panel gap and corner without a step.

All cars in `CARS` passed this on 2026-12-11.

Also look at the zone map (`render-layout`): it needs no per-car setting either. Badges come from the template's
transparent texels, and the grey ring goes around any trim part set into paint (plate, badges, handles, charge port:
smaller than 0.1 m², outline at least 60% paint, not touching glass or a light). Check the rear and front views: the
plate and badges should be black with a grey ring, window frames and grilles without one.

## Parameters (env vars, defaults tuned on model3_classic)

`BAKE_SS` 2 · `EDGE_PX` 6 · `PART_MARGIN` 6 · `SNAP_R` 16 · `GROOVE_DEG` 25 · `SEAM_CELL` 0.005 · `SEAM_LAMBDA` 4 ·
`SEAM_FEATHER` 0.008 · `CONF0` 0.25. Change one only after a trace says so, and re-check every close-up.
