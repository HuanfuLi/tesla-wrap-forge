# tesla-wrap-forge

Talk to the user in the language of their request, in every message including short status lines; a one-word reply
("好", "OK") does not change that language.

Character reference images and a one-line brief go to an image model in the user's own web subscription: Gemini
(AI Studio or the Gemini app) or ChatGPT, driven in the user's browser or by hand, with no API. It paints six
orthographic clay renders of the real car mesh in one sheet. The scripts bake that
sheet into Tesla's wrap UV and export a Paint Shop wrap PNG whose panel seams line up.

**For any wrap work, read and follow the `tesla-wrap-forge` skill: `.agents/skills/tesla-wrap-forge/SKILL.md`.**
It holds the workflow, the design rules, the image-model procedure, and how the bake works and is debugged. Codex,
Antigravity and OpenCode find it in `.agents/skills/`; Claude Code finds it through `.claude/skills/tesla-wrap-forge/`, a
full copy (not a symlink, so it works on Windows). Edit the `.agents` copy, then run `node tools/sync-skill.mjs`; `--check`
fails if the two differ.
If your agent doesn't list it as a skill, open the file directly.

The user only drops reference images into `refs/` (any names) and says what they want; the agent does everything
else, working on copies (never renaming the user's files). Results go in `out/<car>/` (gitignored).
The image model always runs in the user's own signed-in Chrome (Claude in Chrome, Chrome DevTools MCP with
`--autoConnect`, or computer use), never in a headless or agent-owned browser.

## Hard rules
- **Code never paints.** No script-chosen colours, hand-picked regions, local warps or inpainting. Code only decides
  which generated image a surface takes its colour from, and derives rules from mesh data. Anything else must be
  generic enough to work on another car and another design.
- **Trace, don't mask.** Debug a defect by tracing one texel through every stage (`tools/debug/trace-texel.mjs`),
  and fix the stage where it first goes wrong. Never layer masks or smoothing over it.
- **QC at full resolution** (zoomed renders) before showing anything. Every baked result goes to the user with its
  3D viewer page (`out/<car>/viewer/<WrapName>.html`, written by `export`), not as a list of image paths.
- **Speak the user's language** in every message, status lines included; only image-model prompts stay in English.
- **Every image generation needs the user's OK.** Don't upgrade plans or link API keys when a quota runs out.
- **Never commit or publish** Tesla's meshes (`assets/meshes`), anything built from them (`out/*/viewer`), or
  character art. `out/` is gitignored.

## Key finding (verified 2026-12-10)

The car meshes from starbadboy/tesla (they look like Tesla's in-car visualization assets: exterior and interior, no
real wheels; our wheels are stand-in cylinders) carry the wrap UV in **`TEXCOORD_1` of the `Paint` material**. It
matches Tesla's official template pixel for pixel. Car entries, paint materials, frames and approximations are
in `src/scene.mjs` (`CARS`); every entry passes `tools/test-pattern.mjs`. Overlays in `docs/uv-verification/` (yellow = mesh UV ∩ template; green = template only):

| mesh (assets/meshes/…) | template (vendor/custom-wraps/…) | IoU |
|---|---|---|
| modely_2025_standard | modely-2025-base | 0.91 |
| model3_2024 | model3-2024-base | 0.90 |
| modely_2025_premium | modely-2025-premium | 0.88 |
| models_2021 / modelx_2021 | models-2021 / modelx-2021 | 0.84 |
| models_2025_plaid | models-2025-plaid | 0.80 |
| cybertruck (1024×768) | cybertruck | 0.79 |
| model3_classic | model3 | 0.90 as the union of `Paint` + `PaintRough` + `Exterior` (hood, trunk and rear doors sit on `Exterior`); precision 1.0. The only car with a full pipeline so far. |
| modely_classic | modely | 0.84 as the union of `Paint` + `Exterior` + `ExteriorFade` + `PaintRough` (re-checked 2026-12-11) |
| model3_2024_performance | model3-2024-performance | third-party mesh with its own UV, **not** Tesla's: unused. The car entry `model3_2024_performance` uses the model3_2024 mesh (template IoU 0.945) |

No mesh for modely-2025-performance (the car entry uses the modely_2025_premium mesh, template IoU 0.938) or for
modely-l (unsupported).

Re-check with: `node scripts/uv-verify.mjs <plain.gltf> <template.png> <overlay.png>` (decompress Draco first:
`npx @gltf-transform/cli copy in.gltf plain.gltf`).

## Why other wrap tools get the seams wrong

They ask the image model to paint straight into the 2D UV template and then mask the result. Each panel island is
painted on its own, so nothing ties a door to the fender beside it. This repo designs in 3D and bakes into the UV.

## Repo map
- `scripts/`: the pipeline. `render-layout`, `check-output`, `register`, `bake`, `export` and `preview` are its
  stages; `build-viewer` makes a one-file three.js 3D viewer (opens by double-click); `fetch-meshes` and `uv-verify` are for setup. Everything runs on Node + git
  (Windows, macOS, Linux); no shell scripts, no Python.
- `src/`: mesh loading, rasterizer, cameras and layout, zone map, seams, surface fill, trim slots.
- `tools/`: `recv.mjs` and `xfer_inject.js` move images from the image site to disk; `serve.mjs` serves it to browser tools that can't open `file://`; `debug/` holds the trace tools.
- `tools/inbox.mjs`: move a downloaded image from the Downloads folder into the inbox.
- `tools/contact-sheet.mjs`: numbered overview of the reference images (Node only).
- `refs/`: the user's reference images (gitignored except its README).
- `prompts/`: prompt templates (`ortho6b.txt` for the first generation, `ortho6b_edit.txt` for edits).
- `viewer/index.html`: page template for `build-viewer`.
- `.agents/skills/tesla-wrap-forge/`: the workflow skill (`.claude/skills/tesla-wrap-forge` points to it).
- `docs/uv-verification/`: overlays that prove the mesh UV matches the template.

## What we reuse (don't rebuild)

- `vendor/custom-wraps`: Tesla's official templates and examples (submodule; no license, subject to Tesla terms).
- `assets/meshes`: Tesla meshes via `scripts/fetch-meshes.mjs` (pinned to starbadboy/tesla, MIT code). Gitignored:
  these are Tesla's own visualization assets, so use them personally and do not redistribute.
- Read, don't copy (these have no license): alicenir/tesla-wrap-studio `src/lib/panelMask.ts` (flood-fill mask and
  refill for blank panels) and `src/data/viewAngles.ts`; tyleraspencer/tesla-wrap-skill
  `references/seam-adjacency.md` (Model Y 2025 panel IDs, orientation and seams, checked on the car).
- MIT, OK to lift: starbadboy/tesla three.js preview and shader; pMertDogan/Tesla-custom-wraps `export_service.dart`
  (Paint Shop export rules).
