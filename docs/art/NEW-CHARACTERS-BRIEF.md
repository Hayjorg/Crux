# Crux art brief: new playable characters

Written 2026-10-10 for ChatGPT image generation. Earlier briefs (Wall round 2, round 3) worked because
they were strict about margins, canvas and "same character, only the pose changes". This one applies
the same discipline to a whole new character: 40 poses that must drop into the existing animation,
Wall and outfit pipeline with no code changes.

## Paste this to ChatGPT

> I'm making a new playable character for my climbing app, Crux. Read the whole brief below, then do
> it in the order given: first only the character master (Step 1), and stop for my approval. Do not
> make any pose until I say "locked". Always attach/refer to the locked master and the Crux reference
> image I upload (idle-01). Never redesign the head, face or outfit. Only the pose changes.

Upload with it: `mascot/climber/default/idle/idle-01.png` (the existing climber, the style and
layout reference) and, for pose work, `climb-reach-left.png` and `summit-flag-1.png`.

## What the existing climber looks like (describe-to-match)

- **Style:** soft, painted 3D render like a cosy mobile game. Rich warm colours, not neon. Strong
  soft key light from the upper left, gentle ambient shadow, subtle rim light. No outline, no glow,
  no halo, no drop shadow, no floor.
- **Head:** one big smooth rounded stone-like egg/dome, no hair, no ears, no nose, no mouth.
  Surface is a fine chiselled-mosaic stone texture in warm sandstone peach and orange. A single dark
  brown textured vertical band runs over the top, front to back. Eyes are two tall dark vertical
  ovals (holes), one each side of the band; in happy poses they become closed smiling arcs, in
  tired/rest poses sleepy half-lids. Head width is roughly half the character's height-to-feet.
- **Body:** small, chubby, short limbs, mitten-like hands with stubby fingers, same stone texture as
  the head. Cream t-shirt, dark charcoal shorts, brown leather belt with a metal buckle, dark
  shoulder straps.
- **Kit (fixed positions):** orange zig-zag chalk bag clipped at the belt (left hip, viewer's left),
  olive-green backpack with a teal coiled rope strapped on its side, orange-and-charcoal climbing
  shoes with velcro straps.
- **Background:** fully transparent.

## Hard constraints (apply to every single image)

1. **Fully transparent background.** No floor, no scene, no shadow, no glow or haze around the edge.
   Crisp edge, opaque inside. Do not leave a checkerboard drawn into the picture.
2. **Same canvas and framing as the existing climber.** Generate at **1024 x 1536** (portrait).
   Runtime copies are 640 x 960, so keep 2:3. Body centred at x = 512, **feet on the line y = 1344**
   (standing/idle poses), head width about **515 px**, at least 32 px empty border. Nothing cropped.
   Full body in every frame, including hands, feet and anything held.
3. **Summit-flag frames are the one exception:** the canvas is wider (the runtime frames are
   902 x 960, i.e. about 141% width) because the flag sticks out. Draw them on a **1448 x 1536**
   canvas, character at the same scale and foot line as every other pose, flag to the upper left.
4. **Same head size, head position and eye layout style as idle-01.** Two tall dark oval eyes, one
   either side of a vertical band. The outfit pieces (headband, hats) are fitted by script to the
   head and brow band, so the head must stay in the same place and the same size. Changing head
   *shape*, texture colour and band colour is fine (see concepts); moving or resizing the head is not.
5. **No text, letters, numbers or logos anywhere**, except the existing small zig-zag mark on the
   chalk bag.
6. **No new props that collide with outfit slots.** The shop will let players swap: **headband**
   (on the head above the eyes), **chalk bag** (at the belt) and **shoes**. So: nothing on or around
   the head (no hat, goggles, helmet, hair, glasses, ears, horns, antennae), no second bag at the
   belt, no different footwear shape. The character keeps the same backpack + rope and the same
   chalk-bag and shoe *shapes* (recolouring them slightly to suit the character is fine).
7. **Allowed existing props only where the pose needs them:** the teal pennant flag (summit), a teal
   water bottle (ledge sit), a tea cup and blue crash-pad cushion (rest day), chalk dust (chalk clap).
   Nothing else.
8. **One character per image, one pose per image.** No sheets, no panels, no turnaround in pose
   files. (The Step 1 master sheet is the one exception and is never used in the app.)
9. **Do not redraw the locked parts.** The backpack, rope, belt, buckle and shirt cut should be
   identical frame to frame, apart from perspective.

## Workflow (avoids drift)

**Step 0. Pick a concept** from the list at the bottom (or describe your own in the same style).
Write it as the *Character sentence*: one fixed paragraph you paste into every prompt.

**Step 1. Master turnaround (one image, a sheet).** Prompt:

> Using the attached Crux climber idle-01 as the exact style, proportion, pose-scale and kit
> reference, create a **character master sheet** for a new character: **[CHARACTER SENTENCE]**.
> One image, transparent background, three views side by side at the same scale: front
> three-quarter (like idle-01), side, and back. Same head size and proportion to the body as
> idle-01, same two-oval-eye layout and vertical band, same backpack with teal rope, same chalk bag
> at the belt, same shoes. No text. No glow. No floor.

Iterate until the front view is right. Check it against the checklist at the bottom.

**Step 2. Lock the idle.** Ask for the front view alone as a full 1024 x 1536 idle (standing, arms
relaxed, feet on y = 1344), matching idle-01's stance. Call it `idle-01.png`. Say to ChatGPT:
"This is now LOCKED. From now on, this image and idle-01 of the original are the only references."
Save it. Do not move on until Hayden approves.

**Step 3. Poses, one at a time, same skeleton prompt.** New chat message per pose (or fresh chat
with the locked idle attached, if drift appears after ~8 images). Use exactly:

> Attach: LOCKED idle-01 (new character) and the original Crux idle-01 for style.
> Same character, same proportions, same outfit, same texture, same lighting. **Only the pose
> changes.** Pose: **[POSE LINE FROM THE TABLE]**. Canvas 1024 x 1536, transparent background,
> character centred at x = 512, feet on y = 1344, head width about 515 px, 32 px empty border,
> no glow, no halo, no shadow, no floor, no text. Do not redesign the head or face. Do not add
> props. File name: **[file name]**.

**Step 4. Order.** Do the 6 pilot poses first (table A) and show Hayden before doing the rest.
If those pass the checklist, continue A to E. Re-roll any frame that fails rather than editing
the prompt skeleton, so the prompt stays constant.

**Step 5. Hand-off.** Save with exactly the file names in the table in a folder `newchar-<name>/`.
Write `HANDOFF.md` listing each file, size, and anything you weren't happy with. Don't edit
`crux.html` or anything in `app/`; Claude wires the art in.

**Pipeline note (for Claude).** Every frame goes through `../art-source/tools/normalize-wall-climber.ps1`
(uses `HeadFit.cs`): it locks the head to idle-01, strips ChatGPT's soft glow, trims, scales
1024 x 1536 down to 640 x 960 (summit frames to 902 x 960 via `PadX`). So inputs should be: clean
PNG with real alpha, head recognisably the same, nothing touching the edges. These scripts are not
present on the machine this brief was written on; confirm them in the `art-source` repo before
running. The six `face/` overlays are made from idle-01 by script (not by ChatGPT), so they are not
in the 40.

## The 40 poses

Ordered by priority. Sizes: 1024 x 1536 unless marked. "Back view" means we see the climber's back
and the pack, with the head turned to the wall.

### A. Pilot (6), do these first and stop for review

| File | Pose |
|---|---|
| `idle-01.png` | Standing, front three-quarter, arms relaxed, hands near the shoulder straps, feet apart, eyes open. The locked master. |
| `cheer-1.png` | Both arms thrown up in fists, wide stance, eyes open. |
| `jump-02.png` | Mid-air at the peak, knees bent, one hand out to the side, feet off the ground (no shadow). |
| `climb-reach-left.png` | Back view, left arm stretched up and out to a hold, one knee up, other foot on the wall. |
| `summit-flag-1.png` | 1448 x 1536. Standing tall, one fist at the chest, other arm up holding the teal pennant on a wooden pole, eyes as happy closed arcs. Flag to upper left. |
| `ledge-sit.png` | Sitting on an invisible ledge (no ledge drawn), legs dangling, holding a teal water bottle in one hand, other hand resting beside; feet at the same bottom line. |

### B. Core motion (10)

| File | Pose |
|---|---|
| `idle-02.png`, `idle-03.png`, `idle-04.png` | Breathing cycle: same as idle-01 with 2 to 4 px of chest/shoulder rise and fall, arms slightly shifting. Very small changes only. |
| `blink-01.png`, `blink-02.png` | idle-01 with the eyes half closed, then fully closed (thin horizontal lines). Nothing else changes. |
| `step-01.png`, `step-02.png`, `step-03.png` | Walking step: one foot lifting, then passing, then planting; arms swing slightly. Same height. |
| `land-01.png` | Just landed: knees slightly bent, one hand holding the chalk bag, other hand out for balance. |

### C. Jump and landing (4)

| File | Pose |
|---|---|
| `jump-01.png` | Crouched, about to leap, arms back. |
| `jump-03.png` | Falling after the peak, arms up and out, knees slightly bent. |
| `land-02.png` | Settled after landing, standing up from the crouch, relieved. |
| `cheer-2.png` | Small hop, big smile (eyes as closed arcs), arms up. |

### D. Climbing and wall (8)

| File | Pose |
|---|---|
| `cheer-3.png` | Landing with a fist pump, one arm bent and clenched. |
| `climb-reach-right.png` | Mirror idea of reach-left: back view, right arm stretched up to a hold. |
| `climb-pull.png` | Back view, crouched tight, both fists tucked to the chest, soles of both shoes visible, pulling up. |
| `climb-chalk-up.png` | Back view, one hand raised to a hold, other hand dipping into the chalk bag at the hip. |
| `summit-flag-2.png` | 1448 x 1536. Same as summit-flag-1 but the flag swung to the right side. |
| `ledge-sit-look.png` | Sitting as in ledge-sit, head turned slightly to look curiously at something beside them. |
| `rest-day.png` | Sitting cross-legged on a blue crash-pad cushion holding a steaming cup of tea in both hands, eyes sleepy half-lids. (Cushion and cup are part of the pose.) |
| `move-chalk-clap-1.png` | Standing, hands together at the chest rubbing chalk, light chalk puff. |

### E. Wall moves, unlockable (12)

| File | Pose |
|---|---|
| `move-chalk-clap-2.png` | Hands pressed together at the chest, a bigger chalk cloud around the hands. |
| `move-chalk-clap-3.png` | Hands pulling apart, chalk dust fading. |
| `move-wave-1.png`, `move-wave-2.png`, `move-wave-3.png`, `move-wave-4.png` | One hand raised and waving: hand to the side, up with open palm, tilted left, tilted right. Other hand on the shoulder strap. |
| `move-fist-pump-1.png`, `move-fist-pump-2.png`, `move-fist-pump-3.png` | One arm cocked, then punched up, then held high with a big grin. |
| `move-dance-1.png`, `move-dance-2.png`, `move-dance-3.png`, `move-dance-4.png` | Cheeky dance: weight on one leg and hip out with arms bent, then the other side, then arms up, then a little bounce. Stays inside the canvas and the foot line. |

Total: 6 + 10 + 4 + 8 + 12 = 40. (Check the real frame in
`assets/mascot/climber/default/` for any pose line that is unclear. The existing frame is the
authority, not these one-liners.)

## Judge outputs: checklist for Hayden

Run this on the Step 1 sheet, the idle, and every pose.

- [ ] Background is truly transparent (open it on a dark and a light background; no white box, no
      checkerboard, no halo or fuzzy outline).
- [ ] Nothing touches or is cut off by the edges; feet on the same line as idle-01 when overlaid.
- [ ] Head: same size, same position, same two-oval-eye layout, band still vertical, no hair, ears,
      mouth or nose that was not in idle-01.
- [ ] Texture matches: chiselled stone-mosaic surface, warm top-left light, soft shading, same
      level of detail. Not flat, not cartoon-outlined, not glossy plastic.
- [ ] Kit is intact: backpack with teal rope, chalk bag at the belt, shoes with straps, belt and
      buckle all in the right places and the same shapes.
- [ ] No text, logos, extra bags, hats, headbands, glasses or other props in the outfit slots.
- [ ] Pose reads at 100 px: silhouette is clear, limbs not merged into the body.
- [ ] Proportions did not drift (limb length, head-to-body ratio) from the locked idle.
- [ ] Colours stay in the same palette family; skin does not shift hue between poses.
- [ ] Overlaying the new idle-01 over the original in a layer view, the head, brow band, and eyes
      line up closely (within a few percent). If not, redo before making more poses.
- [ ] Hands have mitten-like stubby fingers, no extra or missing digits.
- [ ] Re-roll, do not repair: if a frame fails twice, go back to the locked idle and the prompt
      skeleton in a fresh chat.

## Five concept suggestions (same world, same head and kit)

Each keeps the dome head, the vertical band, the two oval eyes, and the backpack/rope/chalk
bag/shoe shapes. Only colour, texture, build and a few body details differ. Paste the one-line
description as the Character sentence.

1. **Granite Veteran.** Cool grey speckled granite head with a faded charcoal band and a few
   chipped edges; slightly broader shoulders, a worn patched shirt (still cream/grey), scuffed
   belt, sun-bleached chalk bag, older darker shoes. Calm, slightly sleepy eyes (still two ovals).
2. **Pebble Kid.** Smooth pale river-stone head, slightly rounder; a shorter, chubbier body and
   shorter limbs (the head stays the same size, so it reads as a kid), a too-big t-shirt with one
   shoulder sagging, bright mint chalk bag, oversized shoes. Wide-eyed.
3. **Sandstone Sprinter.** Warm red-orange sandstone head with a layered strata texture and a deep
   rust band; tall and lean with long arms and legs, fitted dark vest instead of a loose shirt,
   lime-green chalk bag, lighter shoes. Eyes slightly narrower ovals.
4. **Slate Boulderer.** Blue-grey layered slate head with a near-black band; stocky, wide, strong
   build with big forearms and shorter legs, rolled sleeves, taped wrists (simple cream bands, no
   gloves), teal chalk bag. Slightly heavy-lidded eyes.
5. **Moss Wanderer.** Weathered limestone head, creamy pale, with a few tiny patches of soft green
   moss low on the sides (never on the top or near the eyes, so headbands fit); olive-green
   light olive jacket tied at the waist, earthy brown chalk bag, scuffed brown-and-orange shoes.
   Gentle, curious eyes.

Make sure a "Veteran" or "Kid" still has the same head width in px; the only thing allowed to change
is body build, surface colour and clothing colour.
