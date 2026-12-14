# tesla-wrap-forge

Turn character art and a one-line brief into a **Tesla Paint Shop wrap** (the custom wrap PNG your car shows in Toybox
→ Paint Shop), with art that runs across panel gaps and around the car without breaking at the seams.

[中文说明](README.zh-CN.md)

![A Model 3 turning, wrapped with an anime character design that runs across the doors and hood](docs/images/turntable.webp)

**Watch the 2-minute demo: [YouTube](https://youtu.be/PD8IhxaD1EI) · [Bilibili (Chinese)](https://www.bilibili.com/video/BV1pTCQzrEPW/)**

Made with this repo on a 2017–2023 Model 3, from three images of an original AI-generated character and a one-line
request. The agent ran six generation rounds until every check passed.

- **Your own subscriptions.** The image is generated in the web app you already pay for (Google AI Studio, the Gemini
  app or ChatGPT). No API keys.
- **Your own agent.** Claude Code, Codex, Antigravity or OpenCode. You drop in images and say what you want; the
  agent does the rest.
- **Every Tesla model** that has a matching 3D mesh (see [Supported cars](#supported-cars)).

![Clay sheet and zone map](docs/images/ortho6b_clay_and_zones.png)

## Why this exists

A Paint Shop wrap is a 1024×1024 PNG laid out in the car's UV template: dozens of separate panel islands. Most
generators ask an image model to paint straight into that template, so each panel is painted on its own. A character
then comes out cut, doubled or misaligned at every door gap.

This project designs **on the car** instead:

1. It renders the real car as six orthographic clay views on one sheet (above, left): left, right, hood from above,
   trunk from above, front, rear. It adds a zone map (above, right) that shows where faces and text may go.
2. The image model repaints that one sheet with the whole livery, so all six views agree.
3. The scripts bake the painted sheet back onto the 3D car and into Tesla's UV template, then export the PNG.

**Code never paints.** Every colour on the car comes from the generated image. The code only decides which view each
surface takes its colour from, using the car's geometry.

## How you use it

**Clone the repo, then open your AI agent inside the repo folder and ask for a wrap.**

The repo is a workspace, not a plugin. The agent reads the project instructions (`AGENTS.md` / `CLAUDE.md`) and the
workflow skill (`.agents/skills/tesla-wrap-forge/`) from the folder. It runs the repo's Node scripts and writes into
`out/`.

It isn't distributed through a plugin or skill marketplace, because the skill alone can't do the work. It needs:
- the scripts;
- the car meshes, downloaded locally by the setup step;
- your reference images, in `refs/`;
- an output folder.

## What you need

- Windows, macOS or Linux. Tested end to end so far: Linux, Claude Code, AI Studio, Model 3 2017–2023. Windows and
  macOS, the Gemini app, ChatGPT and the other cars have not had a full run with a real design yet; reports welcome.
- Node.js 20 or newer and git. Nothing else: every script is Node.
- **One agent:**

  | Agent | Finds the skill in | Browser driver for the image site | Tested |
  |---|---|---|---|
  | [Claude Code](https://claude.com/claude-code) | `.claude/skills/` (a synced copy) + `CLAUDE.md` | Claude in Chrome, or Chrome DevTools MCP | full workflow |
  | [Codex](https://developers.openai.com/codex) | `.agents/skills/` + `AGENTS.md` | Chrome DevTools MCP | skill + rules load |
  | [Antigravity](https://antigravity.google) | `.agents/skills/` + `AGENTS.md` | Chrome DevTools MCP | skill + rules load |
  | [OpenCode](https://opencode.ai) | `.agents/skills/` / `.claude/skills/` + `AGENTS.md` | Chrome DevTools MCP | skill + rules load |

  The agent always works the image site in **your own Chrome, where you are signed in**: that is what uses your
  subscription. An agent without Chrome DevTools MCP uses computer use. Never a headless or built-in browser.
- **One image site** you are signed in to:

  | Site | Notes |
  |---|---|
  | Google AI Studio | best: Gemini Nano Banana with a 2:3 setting; a few free images a day |
  | Gemini app | the same model, under a Google AI subscription |
  | ChatGPT | fallback: it tends to redraw the top views and reshape the car |

## Supported cars

| `<car>` | Car | Template (`vendor/custom-wraps/`) |
|---|---|---|
| `model3_classic` | Model 3 2017–2023 | `model3` |
| `model3_2024` | Model 3 2024+ Standard / Premium | `model3-2024-base` |
| `model3_2024_performance` | Model 3 2024+ Performance (approximate*) | `model3-2024-performance` |
| `modely_classic` | Model Y 2020–2024 | `modely` |
| `modely_2025_standard` | Model Y 2025+ Standard | `modely-2025-base` |
| `modely_2025_premium` | Model Y 2025+ Premium | `modely-2025-premium` |
| `modely_2025_performance` | Model Y 2025+ Performance (approximate*) | `modely-2025-performance` |
| `models_2021` / `models_2025_plaid` | Model S 2021+ / Plaid 2025+ | `models-2021` / `models-2025-plaid` |
| `modelx_2021` | Model X 2021+ | `modelx-2021` |
| `cybertruck` | Cybertruck | `cybertruck` |

Every car passes `tools/test-pattern.mjs`. A pattern that is continuous in 3D is painted onto the six views, baked,
and rendered on the car. It reaches 100% coverage and runs across every panel gap without a step. The full design
workflow has been run end to end on `model3_classic`.

\* No mesh with the Performance UV exists. The Standard or Premium mesh is used with the Performance template
(templates overlap 94%); panels that exist only on the Performance car are filled from their neighbours. Model Y L
is not supported (no matching mesh).

## Tutorial: your first wrap

### 1. Install (once)

```sh
git clone --recursive https://github.com/HuanfuLi/tesla-wrap-forge.git
cd tesla-wrap-forge
npm ci
npm run setup        # Tesla's templates (git submodule) + the car meshes (~80 MB, scripts/fetch-meshes.mjs)
```

The meshes come from the [starbadboy/tesla](https://github.com/starbadboy/tesla) project, pinned to one commit. They
appear to be Tesla's own visualization assets. They stay in `assets/meshes/` (gitignored): use them personally and
don't redistribute them.

### 2. Drop in your reference images

Put the character art into `refs/`: any file names, any number. The agent looks at every image and decides which
pose goes where; it works on copies and never renames your files. Official art at full resolution gives the best
result.

### 3. Connect the agent to your Chrome (once)

The image is generated in your signed-in Chrome, so the agent needs to reach it:

- **Claude Code:** install the Claude in Chrome extension and enable it for Claude Code (see the Claude in Chrome
  docs).
- **Codex, OpenCode, Antigravity** (or Claude Code without the extension): use Chrome DevTools MCP.
  1. In Chrome 144 or newer, open `chrome://inspect/#remote-debugging` and enable remote debugging.
  2. Add the MCP server `npx -y chrome-devtools-mcp@latest --autoConnect`:
     - Codex: `codex mcp add chrome-devtools -- npx -y chrome-devtools-mcp@latest --autoConnect`
     - OpenCode, in `opencode.json`:
       `"mcp": {"chrome-devtools": {"type": "local", "command": ["npx", "-y", "chrome-devtools-mcp@latest", "--autoConnect"]}}`
     - Antigravity: add the same command as an MCP server in its MCP settings.
  3. Chrome asks you to allow each session.

  This gives the agent your browser profile; enable it while you use it.
- **An agent without either:** let it use computer use on your desktop.

### 4. Ask for a wrap

Open the agent in the repo folder (`claude`, `codex`, `agy`, `opencode`, or the IDE on that folder) and say what you
want, for example:

> Make a Paint Shop wrap for my 2023 Model 3 from the images in refs. Pink and white, title "MY TITLE".

The agent follows the skill:

1. It works out the car, looks at your images, picks a pose for each side and the hood, and plans the composition:
   one hero per side, a portrait on the hood, the title as a big graphic. It asks only if something is ambiguous
   (for example, the model year).
2. It renders the clay sheet and zone map for your car.
3. It fills in the prompt template and **shows you the prompt and the files to attach. Nothing is generated until you
   say yes.**
4. It generates the image in your Chrome (AI Studio by default; say so if you prefer the Gemini app or ChatGPT) and
   saves the result.
5. It checks the sheet: the car didn't move, no art landed on glass or lights, and the faces and text sit where they
   should.
6. It bakes (about 45 s) and exports the PNG, then renders the car from every side and up close at the corners, and
   reviews the renders itself. It shows you the renders and gives you a 3D viewer page to open.

Each generation costs one image from your plan. A good first sheet usually needs at most one edit request.

### 5. Review and fix

With every result the agent gives you the renders and a 3D viewer, `out/<car>/viewer/<Name>.html`: double-click
it to open it in Chrome, drag to orbit, switch between wraps. It is one file with the car mesh inside, so keep it to
yourself. To build one for any wrap yourself:

```sh
node scripts/build-viewer.mjs <car> out/<car>/wrap/MyWrap.png   # -> out/<car>/viewer/MyWrap.html
```

To change something, say what to change ("make the hood portrait bigger", "the title on the trunk is misspelled").
The agent sends one edit request in the same chat ("keep everything else exactly, change only …"), then re-bakes.

### 6. Put it on the car

Your wrap is `out/<car>/wrap/<Name>.png`: PNG, 512–1024 px, at most 1 MB, name up to 30 characters of
`[A-Za-z0-9_ ]`. Get it into the car with either:
- a USB drive, with the PNG in a folder named `Wraps`;
- the Tesla app (v4.59+): Creations → Wrap → Upload. Copy the PNG to the phone as a file (cable, AirDrop, cloud
  drive, Files app), not through the photo library or a chat app, which can turn it into a JPEG.

Then apply it in the car under **Toybox → Paint Shop → Wraps**.

## Commands the agent runs

```sh
CAR=model3_classic
node scripts/render-layout.mjs $CAR ortho6b            # -> out/$CAR/layouts/ortho6b.png + ortho6b_zones.png
# prompt from prompts/ortho6b.txt -> generated in your Chrome -> saved by the XFER button, or:
node tools/inbox.mjs $CAR mywrap_0                     # newest download -> out/$CAR/inbox/mywrap_0.jpg
node scripts/check-output.mjs $CAR ortho6b out/$CAR/inbox/mywrap_0.jpg
node scripts/register.mjs $CAR ortho6b out/$CAR/inbox/mywrap_0.jpg     # only if a view drifted
node scripts/bake.mjs $CAR ortho6b out/$CAR/inbox/mywrap_0.jpg out/$CAR/bake/mywrap.png
node scripts/export.mjs $CAR out/$CAR/bake/mywrap.png MyWrap
node scripts/preview.mjs $CAR out/$CAR/wrap/MyWrap.png --base front_left_34 rear_right_34 hood_front trunk_rear
```

The design rules (what goes on which panel, keep-out zones, text) are in
[`.agents/skills/tesla-wrap-forge/references/design.md`](.agents/skills/tesla-wrap-forge/references/design.md).

## Troubleshooting

- **`check-output` says FAIL.**
  - *Silhouette IoU below 0.98:* the model moved or rescaled a view. Run `register.mjs`; if a view is still off,
    regenerate.
  - *Art on glass* or *detail on or around a badge or the licence plate:* real defects; the agent fixes them with an
    edit. Redrawn lights and wheels are reported for information only. See the `.check.png` overlay.
- **`bake` says "aspect mismatch".** The site returned a sheet that isn't 2:3. Regenerate it with 2:3 set or asked
  for. Never crop or pad it.
- **A fringe, seam or smear on the car.** Don't paint over it. Trace it:
  `node tools/debug/trace-texel.mjs <sheet> x,y` shows which image pixel each view read for that texel. See
  [`references/bake.md`](.agents/skills/tesla-wrap-forge/references/bake.md).
- **Quota gone.** Wait, or switch to another site you're signed in to.
- **Checking a car without spending a generation:** `node tools/test-pattern.mjs <car>`.

## Repository layout

| Path | What |
|---|---|
| `AGENTS.md`, `CLAUDE.md` | project instructions for agents (`CLAUDE.md` imports `AGENTS.md`) |
| `.agents/skills/tesla-wrap-forge/` | the workflow skill: steps, design rules, image sites, bake internals |
| `refs/` | drop your reference images here (gitignored) |
| `prompts/` | prompt templates: first generation and edit |
| `scripts/render-layout.mjs` | clay sheet + zone map for a car |
| `scripts/check-output.mjs` | checks on a painted sheet (silhouette, art off the paint, detail on background) |
| `scripts/register.mjs` | per-view uniform scale + shift if the model moved a view (never a warp) |
| `scripts/bake.mjs` | painted sheet → wrap UV (part-aware sampling, seam view selection, surface fill, trim slots) |
| `scripts/export.mjs` | baked texture → Paint Shop PNG |
| `scripts/preview.mjs`, `scripts/build-viewer.mjs` | renders of the wrapped car; local three.js viewer |
| `scripts/fetch-meshes.mjs`, `scripts/uv-verify.mjs` | download the meshes; check a mesh's UV against a template |
| `src/` | glTF loading and car entries, rasterizer, cameras and layout, zones, seams, surface fill, trim slots |
| `tools/` | `recv.mjs` + `xfer_inject.js` (image transfer), `inbox.mjs` (from Downloads), `contact-sheet.mjs` (reference overview), `serve.mjs` (viewer), `test-pattern.mjs`, `debug/` |
| `vendor/custom-wraps` | Tesla's official templates (submodule) |

## How the bake avoids seams

- **Part-aware sampling.** In each view, the pixels where two body parts meet mix both parts and the drawn gap line.
  Each texel reads only its own part's pixels, at least 3 px inside.
- **Seam view selection** (after Lempitsky & Ivanov 2007, Waechter et al. 2014). Each 5 mm patch takes one view. A
  graph cut puts the seams where the views agree, so a motif crossing a curved surface comes whole from the view
  that drew it.
- **Surface fill.** Rolled edges and jambs that no view sees continue their own part's paint.
- **Trim slots.** Tesla's mesh maps the beltline lips, handles and window frames onto single texels; each slot gets
  the design's dominant nearby colour.
- **Gutter padding.** Texture filtering doesn't darken the panel edges.

## Legal

- The code and docs here are MIT-licensed (`LICENSE`).
- The license does not cover:
  - Tesla's templates (`vendor/custom-wraps`, a submodule, under Tesla's terms);
  - the car meshes, which are downloaded and not part of this repo; don't redistribute them or anything that embeds
    them, such as a built viewer;
  - character art, which belongs to its owners. Keep wraps of others' characters for personal use unless you have a
    licence;
  - the demo render `docs/images/turntable.webp`, which shows Tesla's vehicle shape and our demo character.
- Not affiliated with or endorsed by Tesla, Inc., Google, OpenAI or Anthropic.
