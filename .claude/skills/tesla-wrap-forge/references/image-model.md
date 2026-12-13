# Driving the image model

## Why one sheet of orthographic views

- Each view faces a main surface head-on: left, right, hood from above, trunk from above, front, rear. Whatever the
  model draws flat in such a view lands undistorted on that surface. Oblique views stretch detail.
- Each top view is oriented the way its art is read on the car:
  - **hood**: seen from above with the nose at the bottom, so a portrait stands with its head toward the windshield
    and is upright for someone standing in front of the car;
  - **trunk**: seen from above with the tail at the bottom, so text reads correctly for a following driver.

  Models draw rotated figures and rotated text badly.
- All views go in **one image**, so one generation keeps the design consistent between them.
- The **zone map** has the same layout. Each paint surface is green in exactly one view, the one the bake uses for
  it, so the model puts each detail in the view that will actually be used.

## Which image model, which browser

The image is generated in the user's own web subscription. There is no API key, so no extra cost beyond that plan.

| Site | Model | Sheet output | Status |
|---|---|---|---|
| **AI Studio** (aistudio.google.com) | Nano Banana (newest Gemini image model) | 2:3 is selectable; JPEG at ~1696×2544 | **best**; tested end to end |
| **Gemini app** (gemini.google.com) | Nano Banana via "Create image" | follows the input's aspect (ask for 2:3 portrait); PNG via download | same model; not yet tested end to end |
| **ChatGPT** (chatgpt.com) | GPT Image | ask for a 1024×1536 portrait (2:3); check the size | fallback; used per view (generation and XFER tested), whole sheet not yet |

Use AI Studio when the user has it; the Gemini app is the same model behind a consumer subscription. Use ChatGPT
only when both Gemini quotas are gone, and check every view against the clay render.

How the agent works the site: always in the **user's own Chrome, where they are signed in**.

| Agent | Driver | Setup (once, by the user) |
|---|---|---|
| Claude Code | **Claude in Chrome** (tested), or Chrome DevTools MCP | the Claude in Chrome extension; or the MCP below |
| Codex, OpenCode, Antigravity, any MCP client | **Chrome DevTools MCP** with `--autoConnect` | enable remote debugging at chrome://inspect/#remote-debugging (Chrome 144+), add `npx -y chrome-devtools-mcp@latest --autoConnect` as an MCP server; Chrome asks to allow each session |
| an agent with neither | **computer use** on the user's desktop | the agent's computer-use feature |

**Never** use:
- a headless browser;
- a browser that Playwright or Puppeteer launches;
- an agent's own built-in browser or a separate profile.

None of them is signed in, and none uses the user's subscription. If the site shows a sign-in page in the user's
Chrome, the user signs in; never type a password.

DevTools MCP clicks are trusted input events, so the XFER button works with it as it does with Claude in Chrome.
With computer use, use the site's download button and `tools/inbox.mjs`.

## Step by step (any site, any driver)

1. Find the files to attach:
   - `out/<car>/layouts/ortho6b.png` (clay sheet);
   - `out/<car>/layouts/ortho6b_zones.png` (zone map);
   - the references copied to `out/<car>/<project>/refs/` in step 1 of SKILL.md.

   The prompt names them by these file names.
2. Open the site in a **new** chat. Keep that chat for the whole design: follow-up edits only work in the same chat.
3. Settings:
   - **AI Studio:** the Nano Banana image model, aspect ratio **2:3**, background **Opaque**, Grounding with Google
     Search **off**.
   - **Gemini app:** choose the image tool ("Create image") or a Nano Banana model if the picker offers one.
     Nothing else is set; the prompt asks for a 2:3 portrait sheet.
   - **ChatGPT:** use the image tool and ask for a portrait 2:3 (1024×1536) image.
4. Attach the files with the driver's file upload, or with computer use through the site's attach dialog. Check that
   every thumbnail appears.
5. Paste the prompt, check it in a screenshot, send.
6. Wait for the image (1–3 minutes) with short waits and screenshots. Don't reload the page.
7. Bring the image into `out/<car>/inbox/<name>_<n>.<ext>`:
   - **XFER button** (AI Studio, ChatGPT):
     - start `node tools/recv.mjs out/<car>/inbox` (background; 127.0.0.1:8765 only; stop it when done);
     - set `window.__xferName = '<name>_<n>.jpeg'` (`.png` on ChatGPT) and run `tools/xfer_inject.js` in the page;
     - make a **real click** on the magenta XFER button;
     - check `window.__xferDone`, or read `window.__xferError`.
   - **Download** (any site, any driver): the site's own download button, then
     `node tools/inbox.mjs <car> <name>_<n>`. It copies the newest image in ~/Downloads into the inbox.
8. Run `scripts/check-output.mjs` on it (SKILL.md step 5). The bake needs the 2:3 aspect within 1%. If the site
   returned another aspect, regenerate it with the aspect stated, or set it in the site's settings. Never crop or pad
   it to fit.

### Quota

Every generation counts against the user's plan. The free AI Studio quota is a few images a day ("You've reached
your daily quota" / 您已达到当日配额). So:
- collect all fixes into one edit request;
- never regenerate to "see if it improves";
- when a quota is gone, stop and tell the user; they may switch sites. Don't upgrade, and don't link an API key.

## What the model does well and badly

- **Nano Banana keeps the given geometry.** Silhouette IoU is ≥ 0.99 on a clay sheet it painted. After a layout
  change in the same chat, it can fall back to the previous sheet's cell positions. `register.mjs` fixes that
  (uniform scale and shift per cell); otherwise, redo the drifted cells in a fresh chat.
- **What an edit can and can't do** (seen in test runs): it reliably deletes things, recolours areas and fills or
  extends colour blocks. It rarely moves or resizes a figure: asked to make a side figure bigger and lower, it
  left it unchanged twice. Plan placement in the first prompt (a side figure's head and halo a hand's width below
  the window line); if a figure is still wrong, delete the part that breaks a rule (a halo on the glass) or
  regenerate in a new chat. An edit can also drop or respell something it was told to keep: compare every edit with the
  sheet before it. A third edit in one chat changed nothing at all; after two, start a new chat.
- **Edits in the same chat** ("keep X exactly, change only 1., 2.") keep the rest of the sheet nearly
  pixel-identical. That is the cheapest way to fix a few surfaces.
- Text and logos come out right most of the time when the reference shows them. Check the spelling, and
  regenerate if it is wrong.
- **ChatGPT (GPT Image)** returned 1536×1024 for landscape inputs; for the sheet, ask for portrait 2:3. Painting
  single views, it kept side, front and rear
  views but **redrew top views** (the trunk failed three times), and it sometimes reshaped the car. Open a fresh chat
  rather than arguing in the same one. Check every cell against the clay render, and run `register.mjs`.

## Dead ends (tried, measured, don't repeat)

- **Painting views one by one** (TEXTure-style relay, each view continuing the last): it cost 2–3× the generations
  and came out blurrier, and the continuation drifted.
- **Extra 45° views to fix a motif that crosses surfaces**: they add a third, different version and blur the
  result. Seam-based view selection in the bake fixed it instead: the one view that drew the motif whole supplies
  all of it.
- **Painting straight into the UV template**: placement was right, but the art was weaker, and the model put the
  trunk logo on the licence-plate recess.
- **Decals drawn by our script in stock fonts**: they looked cheap next to the art. Let the model draw all text and
  decals.
- **Reserving blank areas in the zone map for decals**: the model painted around them badly. Don't reserve areas.
- **A conservative zone map that also cut creases and panel gaps**: it left under a third of the car usable.
