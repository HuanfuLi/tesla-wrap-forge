# Wrap design rules (itasha / character wraps)

An itasha (痛車) is read as a **3D object seen from moving viewpoints**, not as a flat poster. Most failures come
from designing one flat side and then discovering what the body does to it. These rules combine published practice
from wrap shops and itasha designers (`sources.md`) with lessons from baking wraps onto real Tesla meshes.

## 1. Hierarchy first

- **One hero.** Choose one main character and one main pose per side. Several competing characters leave no focal
  point.
- Then the order of importance is: hero → secondary art (props, effects, a second pose) → title text → background
  pattern → small details.
- **Palette of 2–3 colours** taken from the character, plus the base. It must contrast with the car's base paint.
  On a virtual wrap, transparent template areas show the base paint.
- **Three reading distances.**
  - About 10 m: silhouette and colour blocks must read.
  - About 3 m: the face, the pose and the title must read.
  - Close up: details and texture.

  If it only works close up, it fails on the road.

## 2. What each panel is for

| Panel | Role | Notes |
|---|---|---|
| **Doors + rear quarter (each side)** | Main stage: the hero, full-height | The largest and flattest area. Centre the face on a door's flat middle, below the beltline. |
| **Hood** | Second stage: a face, bust or symbol of the hero | Faces go in the central ~70%, on the flattest part. The hood is short front-to-back, so use all of it. Keep it visually tied to the sides through colour and flowing shapes. |
| **Front bumper, fenders above the wheels** | Background and flow | Strong compound curves stretch art: colour fields, splashes, lines only. |
| **Rear face (between the tail lights) / trunk lid** | Title, logo or a small emblem | One element on ONE surface. Keep it simple: following drivers see it longest. |
| **Rear bumper, sills, mirrors, pillars, roof rails** | Background only | Continue the base colour and pattern. Never put a focal element here. |
| **Glass, lights, grille, plate, wheels** | Not wrap | Nothing important may depend on them. Anything drawn there is lost. |

## 3. Keep-out zones for faces, eyes, text and logos

1. **Off paint.** Never let a focal element overlap glass, lights or trim. Part of a head on a side window disappears
   on the car.
2. **Surface transitions.** Places where the surface turns: trunk lid → rear face → spoiler, hood → fender crease,
   door → sill, any bumper corner. Art spanning two faces is stretched differently on each, and text there is
   unreadable.
3. **Strong curves.** Fender bulges, wheel arches and bumper corners: graphics compress or stretch there. Near a
   wheel arch, keep text short and follow the arch's curve. Don't run a straight line of text across it.
4. **Hardware.** Keep solid colour around door handles, the fuel or charge flap, badges, mirrors and lights. No eye
   or mouth on a handle. **No text, number, logo or motif on the licence plate, in its recess or over a badge, nor
   within about 7 cm of them:** the plate and the badge cover or split it (a test design put its title over the
   trunk badge, another put its number on the plate). The zone map marks them black with a grey ring.
5. **Panel gaps.** Hair, bodies, splashes and background may flow across door gaps; that continuity is the point.
   **Eyes, mouths and text must not straddle a gap.** The gap line cuts straight through them.
6. **Edges.** Keep fine detail about 5–8 cm (2–3 in) inside panel edges.
7. **Glass.** Nothing crosses the window line, not even a halo, hair or a background motif: the glass is not
   wrapped, so the art ends at the frame and leaves fragments on the pillars.

## 4. Text

- Short: a title or a name. Large and high-contrast against its background.
- **Lettering is designed, never a plain bold sans-serif (黑体 / Gothic / Arial Black / Impact look).** Users find
  that ugly, and a test design's "SHIGURE" in heavy sans looked like a sticker from a shop, not a livery. In order
  of preference: the official logo copied exactly (key art, title card); else custom display lettering in the
  character's or series' style (brush, hand-lettered, calligraphic or script, decorative serif, stylised pop
  letters with an outline and a drop shadow, Japanese brush or mincho for kana and kanji); small decals look like
  real sponsor logos, each with its own typeface. Describe the lettering in the prompt; never leave it to default.
- It sits on **one flat surface** and is drawn in that surface's own perspective. Never lay text flat across a tilted
  or folded area, such as across a trunk lid seen from above and behind.
- **Left and right sides:** text must read correctly on both. Never mirror a side to make the other one, because
  text flips.

## 5. Left and right sides

- The two sides may differ in pose or character. Keep palette, style and layout rhythm the same so it is one car.
- **Do not mirror character art.** Many characters are asymmetric: heterochromia, a hair streak, an accessory on one
  side. Mirroring swaps them. Use a different official pose instead.

## 6. Flow across the car

- The eye should travel front → rear along each side: let hair, effects and stripes run with the body lines, not
  against them.
- Tie the hood, sides and rear together with shared colour fields and a recurring motif. Use the same motif, but do
  not repeat the hero pose.
- Leave negative space. A wrap with no rest area reads as noise.

## 7. Source art

- Use official, licensed or commissioned art at high resolution. Never upscale small web images.
- Pick poses that suit the panel: a wide pose for long sides, a face or bust for the hood.
- Character rights belong to their owners. Keep wraps of others' characters for personal use unless licensed.

## 8. Polish: what the best racing-game itasha do

Observed on top community liveries in Forza Horizon 5/6 (for example zutessu's Evangelion, Fate, Steins;Gate,
Chainsaw Man, Destiny and Touhou cars), compared with early designs of this project that passed every placement
rule and still looked amateur:

- **The character is huge and bleeds off the panel.** A head-to-waist crop fills the door height or the whole hood
  and runs off the edges. A small figure centred on the door with a white die-cut border looks like a sticker
  slapped on.
- **One key colour block from the character or series**, on white, plus black. The block follows a panel's shape:
  a solid hood panel in the key colour, a skirt band along the rocker, the character's dress or suit spilling into
  the block. Generic sawtooth "racing blades" tie to nothing.
- **Typography is a main graphic.** The official logo large, plus oversized Japanese text (kanji or katakana, often
  vertical, white on the key colour or black on white), and a line or two of small text (a URL, credits). Draw the
  title in the series' own lettering style.
- **Sponsor decals in tight, aligned stacks.** A vertical column on one hood corner, or one row along the rocker
  under the character: monochrome, equal heights, left-aligned. Never scattered one by one.
  Name the exact text of each (two to four short ones) and say "no other decals": a row asked for loosely comes
  back filled with invented, misspelled sponsor names.
- **A themed motif instead of a pattern.** Clock gears for Steins;Gate, the dress for Destiny. Use one motif from
  the character's own world, kept inside the colour block.
- **Lots of clean white.** The front bumper, the rear and the upper body stay mostly plain.
- **Let the image model draw all of it**, text and decals included, in one consistent style. Decals drawn by our
  own script in stock fonts looked cheap next to the art (v4). Check spelling and regenerate if wrong.

## 9. Checklist before showing a wrap to anyone

- [ ] Nothing overlaps glass, lights or trim, and no motif is cut off at a window frame (`check-output`: glass 0).
- [ ] Nothing on or around the licence plate or a badge (`check-output`: badge/plate 0).
- [ ] No face, eye, mouth or text straddles a panel gap, handle or flap.
- [ ] No detail or text in transition or curve zones. Text sits on one surface with the right perspective.
- [ ] The hood carries hero art if the brief asks for it; the rear has at most one simple element.
- [ ] Both sides read correctly: text not mirrored, asymmetric features on the correct side.
- [ ] Every title and decal is designed lettering (official logo or a styled display face), spelled right; no plain
      bold sans-serif.
- [ ] Viewed at 3/4 front, 3/4 rear, side and top on the actual car mesh: the silhouette reads at a glance.
- [ ] Holes and filled areas are only background.
- [ ] Zoom in where surfaces turn (fender shoulders, bumper corners, beltline): every motif is whole, nothing is
      doubled or cut, and seams have no stair steps or fringes. Compare with the previous version crop by crop.
- [ ] The hero is large and bleeds off the panel; one key colour block; the title is a major graphic; decals sit in
      aligned stacks; large calm white areas.
