---
name: tesla-wrap-forge
description: End-to-end workflow for making a Tesla Paint Shop wrap (custom wrap PNG) from character reference images and a short brief, with panel seams that line up, in this repo. An image model in the user's own web subscription (Gemini in AI Studio or the Gemini app, or ChatGPT; driven in the user's browser or by hand) paints six orthographic clay renders of the real car in one sheet; the scripts bake that sheet into the wrap UV and export the PNG. Use for any request to design, generate, bake, fix, QC or deliver a Tesla wrap, an itasha / anime / character car wrap (痛車, 痛车, 车贴, 车衣), or to debug a defect on a baked wrap.
---

# Tesla wrap forge

**Write every message to the user in the language of the user's request**, from the first status line to the
last ("Now the check:" in English to a Chinese user is a mistake). Write that language into the project notes
(`Language: …`) at the start and keep it; a short reply such as "好", "OK" or "yes" does not change it, only a
user who writes in another language does, and a reply of one letter or one word ("A", "OK") never does. **Every
time you stop to write to the user** (plan, result, question, delivery), first read the `Language:` line of the
notes, then write the whole message in it: a long run of English prompts and tool output pulls you into English
otherwise (seen in test runs). Prompts for the image model stay in English; notes and file names may be English.

One generation of one image paints the whole car; code only decides which part of that image each surface takes
its colour from. Follow the steps in order. Each step names the command, what to check, and what to do if the
check fails. The design rules live in `references/design.md`; read them before writing a prompt or reviewing.

## Hard rules

1. **Code never paints.** No script-chosen colours, hand-picked regions, local warps or inpainting. Every colour on
   the car comes from the generated image. Fix a bad result by regenerating or editing it with the image model, or
   by fixing a generic bake stage that is wrong for every car and design.
2. **Trace, don't mask.** If a baked wrap shows a defect, follow one bad texel through every stage
   (`references/bake.md`, "Debugging") and fix the stage where its value first goes wrong. Never stack a mask, a
   smoothing pass or a nearest-colour copy on top of a defect. Don't blame the image model until the trace shows the
   image itself is wrong at that pixel.
3. **Every image generation needs the user's OK.** Show the prompt and the attachment list first, and get one yes. Don't upgrade a
   plan or link an API key when a quota runs out: tell the user and wait.
4. **QC at full resolution before showing anything**: zoomed renders, not a downscaled whole car.
5. **Personal use.** Tesla's meshes stay on this machine (never commit or publish them, nor a viewer that embeds
   them). Character art belongs to its owner; keep wraps of others' characters personal unless licensed.
6. **Speak the user's language.** Every message to the user, short status lines included, is in the language the
   user wrote in. Only the prompts sent to the image model stay in English.
7. **Every result comes with its 3D viewer.** Whenever you show the user a baked wrap, first or trial bake included,
   give the **absolute** path of `out/<car>/viewer/<WrapName>.html` (as `export` prints it) and say to double-click it. The user
   judges the wrap there; a list of image paths is not a result.

## 0. Setup (once)

```
npm ci            # installs exactly package-lock.json; never edit or commit it
npm run setup     # git submodule update --init (Tesla's templates) + scripts/fetch-meshes.mjs (meshes, gitignored)
```
Skip it if `assets/meshes/` and `vendor/custom-wraps/model3/` already exist.

Pick `<car>` from `CARS` in `src/scene.mjs` and ask the user which model they have if it isn't clear. The model
year matters: Model 3 and Model Y changed body (and template) in 2024 and 2025.

| `<car>` | Car | Notes |
|---|---|---|
| `model3_classic` | Model 3 2017–2023 | reference car, most tested |
| `model3_2024` | Model 3 2024+ Standard/Premium | |
| `model3_2024_performance` | Model 3 2024+ Performance | approximate: standard mesh, Performance template |
| `modely_classic` | Model Y 2020–2024 | |
| `modely_2025_standard` | Model Y 2025+ Standard | |
| `modely_2025_premium` | Model Y 2025+ Premium | |
| `modely_2025_performance` | Model Y 2025+ Performance | approximate: Premium mesh, Performance template |
| `models_2021`, `models_2025_plaid` | Model S | |
| `modelx_2021` | Model X | |
| `cybertruck` | Cybertruck | the "trunk" view is the bed cover; template 1024×768 |

Model Y L has no mesh with its UV and is not supported. For a new car, see "Adding a car" in `references/bake.md`.
Use the car's name from `CARS` (e.g. "Tesla Model Y") for `{{CAR}}` in the prompt.

## 1. Brief

The user's whole job: drop images into `refs/` (any names, any number, subfolders or not) and say what they want.
Everything else is yours. Ask only for what you cannot work out yourself, in one short message.

**Project notes.** Each design is a project, `out/<car>/<project>/`. Keep `notes.md` there and update it at every step:
the user's language, the car, which reference goes where, the brief, the image site and the **URL of its chat** (edits only work in that
chat), every sheet in `out/<car>/inbox/` with its check result, and every exported wrap. When the user comes back in a
new session ("fix the hood", "make it pinker"), read the notes first and continue the project; don't start over.

1. **The car.** Map what the user said ("my 2023 Model 3", "new Model Y Performance") to a `<car>`. Ask only if it's
   ambiguous: the year matters for Model 3 and Model Y.
2. **Look at every image in `refs/`.** Archives (`.zip`, e.g. a photo-library export) count too: extract them to
   `out/<car>/<project>/refs/src/` (`unzip`, or `tar -xf` on Windows and macOS), never inside `refs/`. Get an
   overview with `node tools/contact-sheet.mjs <folder> out/<car>/<project>/refs/overview` (numbered tiles, Node
   only; it lists WebP/HEIC/GIF files it can't read, so open those directly), then open the candidates at full size.
   Decide what each image is: a pose (full body, waist up, face or
   bust, and which way it faces), key art, a title logo, a colour or style reference, or something to ignore
   (too small, a screenshot, damaged: stripes, cut-off or glitched areas, not the character). Use a damaged image
   only if the part you crop is clean. If `refs/` holds several characters or projects, ask which one.
3. **Cast the images:**
   - a wide pose for each side, different poses for left and right (never mirror one);
   - a face or bust for the hood;
   - the logo or key art for the title.

   Note asymmetric features (heterochromia, a hair streak, an accessory on one side): they are why sides are never
   mirrored. Prefer official, high-resolution images. Never upscale tiny ones, and never use an earlier output of
   the image model as a face reference.
4. **Copy, don't rename.** Copy the chosen images to `out/<car>/<project>/refs/` with names that say what they are
   (`pose_left.png`, `pose_right.png`, `pose_hood.png`, `keyart.jpg`). The prompt refers to the attachments by these
   names. Never rename, move or edit the user's files in `refs/`.
5. **The brief:** take mood, colours, title text and decals from what the user said. Choose the lettering too
   (official logo, or a display style that fits the character; never plain bold sans-serif, `references/design.md` §4). Fill gaps from the art yourself
   (key colour from the character's palette, white or black base) and state your choices when you show the prompt.
   Don't send the user a questionnaire.

Plan the composition with `references/design.md`: one hero per side, a hood portrait, the title as a major
graphic, one key colour in big blocks that follow the panels, lots of clean base colour.

## 2. Clay sheet and zone map

```
node scripts/render-layout.mjs <car> ortho6b
```
Writes `out/<car>/layouts/ortho6b.png` (six orthographic views on one 1696×2544 sheet) and
`ortho6b_zones.png`. In the zone map, each paint surface is **green in exactly one view**: the view the bake will
use for it. Grey marks the same surface seen in another view, and the ring around badges and the licence plate.
Black marks what the wrap does not cover: glass, lights, trim, wheels, the plate, and the badges (and on some cars
the mirror caps) that Tesla's template leaves transparent. All of this comes from the car's own mesh and template,
so it holds for every car in `CARS` and for a car added later.

## 3. Prompt

**Placement rules the art must follow.** Know them before you plan the design; the prompt templates state them to
the model, and `check-output` fails a sheet that breaks the first two:
1. **Nothing on glass.** No character, halo, hair, gear or other motif crosses the window line or a window frame:
   the glass is not wrapped, so the art is cut off at the frame and leaves fragments on the pillars.
2. **Nothing on or around badges and the licence plate.** No text, number, logo, face or motif on the plate, in its
   recess, or over a badge, nor within about 7 cm of them (the grey ring in the zone map). The car's own badge
   and plate cover or split it. Put a rear title on the trunk lid (trunk view) or above the badge, clear of it.
3. **Lights, wheels and black zone-map areas stay as in the clay sheet.** Art there is lost.
   Size each side figure so the top of its head and anything above it (halo, ears, hat) stays **lower than the door
   handles**: a head that touches the window line puts its hair on the glass, and an edit can't move it later. Give
   the model that visible anchor, not a distance: in test runs it ignored every limit written in centimetres, and
   the door-handle anchor passed first time. On a car without visible handles, say "well below the window line". On
   the sides, leave out what sticks up above the head (a halo, tall ears or a hat stays on the hood portrait). The
   door height limits the figure's size: asking for a bigger figure must never drop this margin.
4. Faces, eyes and text only on green, never across a panel gap (`references/design.md` §3).
5. **No plain bold sans-serif lettering** (黑体, Gothic, Arial Black, Impact): fill `{{LETTERING}}` with the
   official logo or a described display style. Check it on the sheet like spelling; plain heavy sans is a defect.
6. **Name every word.** Give the exact text of the title and of each decal (two to four short ones), and say "no
   other decals": asked for "a row of sponsor logos", the model invents names and misspells them. Titles sit on
   flat paint above the wheel arches, with white space between the letters and the arch.

Fill in `prompts/ortho6b.txt` (replace every `{{…}}`). Save it as `out/<car>/prompts/<name>.txt`. Rules:
- Name every attachment by its file name and content. AI Studio attaches files in reverse order, so "image 1"
  is ambiguous.
- Say which reference pose goes on which surface. Say "never mirror" and why.
- Keep the numbered surface list and the "same physical car" rule: base colours and blocks continue unbroken
  wherever two views show the same surface.
- Keep the template's standing rules 6 to 14 as they are. Rules 10 to 14 stop the defects every first sheet used to
  have: hood art spilling onto the fenders and the nose, bands that step at the bumper corners, grey bumpers, and
  surfaces left in clay grey in the views that don't own them, and invented or misspelled decals.
- Don't forbid motifs that cross from one surface onto another. The bake keeps a motif whole from the one view
  that drew it. Don't reserve blank areas for decals either; ask the model to draw the decals.

Show the user, in their language: the design plan, which image goes where, the attachment list and the settings; then
the filled prompt itself (it stays in English). Wait for their OK.

## 4. Generate

Generate in the **user's own signed-in Chrome**; that is where their subscription is. Use AI Studio unless the user
named another site. How to drive it (`references/image-model.md`):
- Claude Code: Claude in Chrome, or Chrome DevTools MCP;
- other agents: Chrome DevTools MCP (`--autoConnect`);
- an agent without either: computer use on the user's desktop.

**Never** use a headless browser, a browser launched by Playwright or Puppeteer, or an agent's built-in browser with
its own profile. They aren't signed in, and nothing generated there uses the user's subscription. If no way to reach
the user's Chrome is set up, tell the user the one setup step for their agent (README, step 3) and wait.

Then follow `references/image-model.md` step by step:
- a new chat, with the site's settings;
- attach the clay sheet, the zone map and the copied references;
- paste the prompt and send;
- bring the result into `out/<car>/inbox/<name>_<n>.<ext>` with the XFER button or the site's download button plus
  `tools/inbox.mjs`;
- write the chat URL and the sheet's file name into the project notes.

## 5. Check the sheet

```
node scripts/check-output.mjs <car> ortho6b <sheet>     # <sheet> = out/<car>/inbox/<name>_0.jpg|.jpeg|.png
```
- **Silhouette IoU ≥ 0.98 per view.** If the model moved or rescaled views, run
  `node scripts/register.mjs <car> ortho6b <sheet>`. It fits a uniform scale and shift per cell, never
  a warp, and writes `<sheet>.reg.png`. If a cell is still below 0.98, regenerate it.
- **Art on glass** (red in the `.check.png` overlay) and **detail on or around a badge or the plate** (magenta)
  FAIL a view. Every FAIL is a real defect, never a false alarm to explain away: tell the user each one as the
  check printed it, and fix all of them in the edit request.
- If a check result looks wrong (a view reported as moved while it plainly hasn't), look at the `.check.png`, tell
  the user what you see, and go on by your own visual check. Don't patch the scripts during a wrap job: suggest
  reporting it upstream instead.
- Redrawn lights and wheels (blue) and detail on grey paint (yellow) are information only; look at them.
- Look at the sheet yourself against the design checklist (`references/design.md` §9): faces and text on green,
  nothing straddling a gap, the hood upright, the trunk title readable from behind, no mirrored text.

Then bake and export the sheet (section 6) and look at it on the car (section 7) before deciding on fixes: some
defects (art on the plate recess, colour breaks at the bumper corners) only show there. Show the user the 3D viewer
and what you found, together with the edit prompt.

A sheet that FAILs may be baked to see the other defects on the car, but it is never the result: the wrap you
deliver comes from a sheet that passes.

Fix problems with **one edit request in the same chat** (`prompts/ortho6b_edit.txt`: keep X exactly, change only
1., 2., …). Collect every fix into one request; each generation costs quota. Show the user the edit prompt first.
**At most two edits per chat.** Test runs showed a third edit in the same chat changing nothing, and edits that
fix one thing and break another (a decal respelled, a block removed). After two edits, deliver the best sheet that
passes, or regenerate in a **new chat** with a prompt that adds what the edits taught (written into the notes);
show the user that choice. Ask an edit only for what edits do reliably: delete, recolour, fill or extend a colour block. Moving or resizing a
figure rarely works in an edit (`references/image-model.md`); delete the offending part or regenerate instead.
After the edit comes back as `<name>_<n+1>`, run steps 5 to 7 again on it, and compare it with the previous sheet:
an edit can break or drop something that was fine.

## 6. Bake and export

```
node scripts/bake.mjs <car> ortho6b <sheet> out/<car>/bake/<name>.png      # ~45 s
node scripts/export.mjs <car> out/<car>/bake/<name>.png <WrapName>
```
- `bake` should report about 100% coverage. It then lists **views that disagree**: a part that two views painted
  differently where the bake uses both, e.g. `Body: left view white vs hood view cyan, 1385 cm²` (the hood view
  painted the fender top cyan, the side view white). On the car each line is a ragged edge or a colour step. Put every
  line of 100 cm² or more into the edit request, said in terms of the car ("in the hood view the fender tops beside
  the hood are cyan; make them white like the side views"); a `light grey` side is paint the model left in clay grey.
  The wrap you deliver should list none above 100 cm²; tell the user about any that remain.
- `export` writes `out/<car>/wrap/<WrapName>.png` at the template's size, ≤ 1 MB, name ≤ 30 chars of `[A-Za-z0-9_ ]`. It must
  print `ok`. It also writes the 3D viewer `out/<car>/viewer/<WrapName>.html` and prints its path.
- **Every time you show the user a baked result, trial bakes included, give them that viewer path with the renders.**
  The renders are for your QC; the viewer is how the user judges the wrap, closest to what the car shows.

## 7. QC on the car

```
node scripts/preview.mjs <car> out/<car>/wrap/<WrapName>.png --base \
  front_left_34 rear_left_34 front_right_34 rear_right_34 left right hood_front trunk_rear \
  fender_l_zoom fender_r_zoom quarter_l_zoom rearcorner_l_zoom frontcorner_l_zoom
```
Look at every render at full size. Check at least: every part edge is clean (no black, white or coloured fringe
along gaps, glass or lights); motifs are whole where surfaces turn (fender shoulders, bumper corners); seams have
no stair steps; the beltline and window strips are one colour on all doors; the hood is upright from the front;
the trunk reads from behind; both sides read correctly; no art is cut off at a window frame (fragments on the
pillars); nothing sits on or around the plate or a badge. For each defect, trace it (`references/bake.md`) before
changing anything.

Then show the user both, every time, without being asked:
- **The 3D viewer** that `export` built: one self-contained page, `out/<car>/viewer/<WrapName>.html` (mesh and wrap
  embedded; three.js from a CDN). Give the user its full path: they open it by double-clicking. To open it in their
  Chrome yourself, use `file://` if your browser tool allows it; if not, run `node tools/serve.mjs out/<car>/viewer`
  in the background and open the URL it prints (it picks a free port). The page embeds Tesla's mesh: never upload,
  publish or attach it, and never put it in a hosted page (Claude Artifacts included).
- **The renders**, as images: display or attach them in the conversation if your agent can; otherwise point to
  `out/<car>/preview/`.

## 8. Deliver

Deliver when the sheet passes `check-output`, your QC found nothing left to fix, and the user is happy with the 3D
viewer. Tell the user, in their language: the absolute path of the final PNG in `out/<car>/wrap/` (Tesla's rules: PNG,
512–1024 px, ≤ 1 MB; `export` enforces them) and its viewer page, and how to put it on the car:
- **USB drive**: put the PNG in a folder called `Wraps` at the top of the drive, plug it into the car.
- **Tesla app** (v4.59.0 or later): Creations → Wrap → Upload. Move the PNG to the phone as a file (USB cable, AirDrop,
  cloud drive, saved to the Files app), not through the photo library or a chat app: those can turn it into a JPEG
  or HEIC, and the app then refuses it as "not a PNG".

Then apply it in the car under Toybox → Paint Shop → Wraps. Keep these menu names (and Creations → Wrap → Upload)
exactly as written, in English, whatever language you write in: a guessed translation may not match the car's
screen. Record the delivered wrap in the project notes.
