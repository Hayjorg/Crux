# Crux: rules for AI coding assistants

Read this before changing anything. It applies to every assistant (Claude, ChatGPT/Codex, others).
More than one assistant works on this project, so leave things the way you'd want to find them.

## What this is

Crux is a climbing training timer and send log. It has XP, levels and badges, a climber mascot,
and decoratable gym rooms (the Garage, plus Home Wall, The Local, The Mountain Club and The Dream Gym).

- **The whole app is one file:** `crux.html`, which is vanilla JS with no build step and no dependencies.
- **`assets/`** holds the runtime images.
- **`dev/`** holds dev-only pages, such as `jump-lab.html`. They are never published.
- **Art masters** live in a separate git repo, `../art-source`. They are 1024×1536 sources; the runtime
  copies in `assets/` are 640×960.

## Hard rules

1. **Publishing.** The app is published as a Claude Artifact at
   https://claude.ai/code/artifact/1dd25e22-1714-4393-964c-6ec37735a770. Only publish when the
   owner asks, and only to that same link: every image on the live page points at that Artifact's
   file storage. The page declares three capabilities, and all of them must stay:
   - `assets` for photos,
   - `downloads` for backup export,
   - `sample` for the coach (asking Claude), live since version 43.

   The page runs on runtime contract 0.2.67 (version 44). Don't change the contract unless the
   owner asks.
2. **Images.** Every image goes through `asset(file, blobId)` in `crux.html`. Locally it loads
   `assets/<file>`; when published it loads `/_blob/<blobId>`. A new or changed image must be
   uploaded to the Artifact and its blob id filled in before publishing, or it will be broken live.
   Uploading happens from Claude, so an image whose blob id is still missing is fine locally.
   Say so in your handoff notes.
3. **Saved data.** The localStorage key is `crux-app-state-v2`. Never rename it. Any change to
   the saved data's shape must:
   - migrate older saves in `normalizeState()`, which both loading and backup import run, and
   - keep older backup files importing correctly (Settings → Import backup).
   - Never drop or rewrite attempts, notes, photos, grades or session history.
4. **The app is called Crux, and the mascot is the climber.**
   - **The name:** never call the app or the climber "Crimpet". The owner confirmed this on
     2026-10-03, after a rename slipped in. The climber is simply "your climber".
   - **The art:** the old pebble mascot art is retired too (the `mascot/chalkling`,
     `boulderbud`, `crimper` and `summitfriend` folders). The owner was unhappy when a test
     brought it back. Only `mascot/climber/` images belong in the app.
5. **Keep the climber on-model.** `idle-01` is the locked master (see
   `../art-source/mascot/climber/default/LOCKED.md`), so don't redesign the head or face. The owner
   prefers small pixel edits of idle-01 over freshly generated art for subtle motion.
6. **Simple vs Advanced mode.** Simple mode stays fast and minimal. Detailed controls (grades,
   project controls, extra logging fields) only show in Advanced.
7. **Don't touch what you weren't asked to touch.** In particular, leave alone the timer, XP and level
   maths (everything is replayed from attempts in `recomputeProfile()`), session handling and
   mascot motion, unless the task is about them.

## Export to other apps (2026-12-18)

Settings -> Backup has **Spreadsheet** (CSV of every climb in finished sessions) and **Calendar** (.ics, one event per finished
session). Built on the device by `buildCsv()` / `buildIcs()` and offered like a backup (`downloads`, share sheet in the installed app,
copy-text fallback). Read-only: never changes the save. CSV cells starting with = + - @ get a leading ' (no formula injection);
.ics text is escaped and lines folded at 75. Tests: "Export:" in `dev/tests.html` via `window.__cruxExport`.
Not built (need a native app or paid API): Apple Health, Health Connect, Strava/Garmin APIs.

**Workout (.FIT)** (2026-12-19): pick one finished session and get a FIT activity file to upload by hand to Strava or Garmin Connect.
`buildFit(se)` writes it byte by byte (14-byte header, protocol 2.0, profile 21.40, little-endian, FIT CRC-16): file_id (activity,
manufacturer 255 development), sport, timer start/stop events, two timestamp-only records, one lap, one session, activity. Sport rock climbing (31),
sub-sport bouldering (69), or indoor climbing (68) when most graded climbs that session were routes. Start and length only: no heart rate,
no per-climb splits. Binary, so there is no copy-text fallback (a toast says saving isn't available). Tests: "Export: a session's .FIT"
via `window.__cruxExport.fit` / `fitCrc`. Uploads to Strava/Garmin themselves were not tried from here.

**Heart rate** (2026-12-19): a Bluetooth LE heart rate sensor (standard Heart Rate Service 0x180D: chest straps, arm bands, Powerbeats Pro 2
as "Powerbeats HR") connects through Web Bluetooth. Chrome/Edge on Android, Windows, Mac, ChromeOS only; no iPhone/iPad browser has it, so Settings
explains that and hides the controls. Settings -> Heart rate: switch `settings.hrShow` (default off) shows a heart pill (`#hrPill`) in the session top
bar; tapping it opens the browser's device list (`requestDevice` needs a tap). Readings stay on the device: `session.hr = { samples:[[seconds since
start, bpm]], avg, max }`, one sample per 5 s at most, 25..250 bpm, at most 5000; saved every 60 s and on finish. Optional field: `normHr()` cleans it
in both `normalizeState()` and `sanitizeImported()` (junk dropped, avg/max recomputed). Shown on the end summary (`#endHr`) and history detail
(`#detailHr`). `buildFit` writes record messages with heart_rate (field 3) and session/lap avg/max HR. A dropped sensor is retried 5 times, then
"Reconnect". Tests: "Heart rate:" in `dev/tests.html` with a fake Bluetooth through `window.__cruxHrEnv` (false = no Bluetooth; read only under
`__cruxTest`). Not tried with real hardware from here.

## Privacy and safety (2026-12-18)

Crux must never collect or send anyone's data. Keep it that way:
- **No analytics, trackers, ads, cookies, servers or outside fetches.** Saves stay in the person's browser. The only outside
  request is Google Fonts (IP + browser only); self-hosting the fonts is a pending option.
- **Anything from a save or a backup is untrusted** (a backup can come from anyone). `sanitizeImported()` in `normalizeState()`
  makes ids plain tokens and numbers numbers; it never touches real data the app wrote. Every saved string that goes into
  `innerHTML` goes through `escapeHtml()` (escapes `& < > " '`). Prefer `textContent`.
- **Photos and videos load only via `safeMediaUrl()`** (`/_blob/`, `blob:`, `data:` pictures), never another site.
- **Tests:** "Import safety:" in `dev/tests.html`.
- **Optional account (2026-12-20, owner asked; replaces the 2026-12-19 "no accounts" decision).** See "Optional account" below.
  The server must only ever hold data it can't read, and Crux must work fully without an account.
- **Locked backup** (Settings -> Backup, no account needed): the normal backup JSON encrypted on the device with Web Crypto, PBKDF2-SHA-256 600,000 rounds
  (random 16-byte salt) -> AES-256-GCM (random 12-byte iv), file `{ kind:"crux-backup-locked", version:1, exportedAt,
  kdf:{name,hash,iterations,salt}, cipher:{name,iv}, data }` (base64). Passphrase 8+ characters, typed twice, never saved.
  Import backup detects the kind, asks for the passphrase (`#importUnlock`), then goes through `parseBackup()` like any
  backup. Unlock refuses other algorithms and iteration counts outside 100k..5M. Tests: "Locked backup:" via `window.__cruxLock`.

## Optional account (2026-12-20)

Settings -> Account: name + passphrase, to get your climbs back on another phone. Installed web app only (the Artifact may not
call other sites). Live at https://crux-sync.crux-hayjorg.workers.dev (`SYNC_URL`; empty hides the section). Deployed 2026-12-22 with `npx wrangler deploy` from `server/` (`wrangler.toml` has the D1 id; schema applied with `wrangler d1 execute crux-sync --remote --file=schema.sql`).
- **Server:** `server/worker.js` + `server/schema.sql`, a Cloudflare Worker with a D1 database bound as `DB`, **free plan only**
  (never add a paid feature or billing). Deploying: create the D1 database, run the schema, upload the Worker with the binding,
  turn on its workers.dev address, put that address in `SYNC_URL`.
- **Privacy:** PBKDF2 (600,000 rounds, salt from the name) gives an auth key (sent) and an AES-256-GCM key (never sent). The server
  stores hashes of the name and auth key, the gzipped-then-encrypted backup JSON, a revision and a wrong-try counter. No emails,
  IPs, logs or analytics. A forgotten passphrase can't be recovered; don't add a way that lets the server read saves.
- **Never lose data:** restoring is always asked ("Replace my data"). A save names the revision it was based on; a newer copy is
  only replaced by a second tap on "Save now". Automatic saves (after a session, on leaving the app) start only once this device
  has saved or restored, and stop after a file import or Reset progress. Reset all data signs out.
- **Limits:** 100 accounts, about 1.9 MB per scrambled save, 10 wrong tries locks a name for 15 minutes.
- The signed-in keys live in `localStorage["crux-account-v1"]`, never in the save or a backup.
- **Tests:** "Account" in `dev/tests.html` (they run the real `server/worker.js` against an in-memory store).

## The installable app (built 2026-10-06)

Besides the Artifact, Crux can be hosted as plain files and installed to a phone's home screen (full screen, its
own icon, works offline). `dev/build-site.ps1` builds it into `site/` (git-ignored, regenerate it any time):
`index.html` is `crux.html` plus install tags and `window.__CRUX_STANDALONE`, with the images the app uses
(each loaded as `assets/...?v=<hash>`), `manifest.webmanifest`, `icons/` (from `pwa/app-icon-source.png`) and a
generated `sw.js` (service worker: page network-first, pictures and fonts cached after first use).
- **`crux.html` stays the one source.** Never edit `site/`. The Artifact and the installed app run the same code;
  the standalone flag only changes where images load from and how files are saved (`saveFileLocal()` shares or
  downloads, since the Artifact `downloads` capability isn't there).
- **Hosting is the owner's call** (Netlify Drop, Cloudflare Pages or GitHub Pages: any static host). Don't put the app on
  a public site without the owner saying so; hard rule 1 about publishing still covers the Artifact.
- **Its saved data is separate** from the Artifact's (a different address), so people move data with Export /
  Import backup. Photos and videos aren't available in the installed app yet (no `assets` capability).
- **Quick log from the home-screen icon (2026-10-08):** the manifest has `shortcuts` (Send, Flash, Fall; Chrome on Android
  shows the first three) that open `./?log=send|flash|fall`. `quickLogFromLaunch()` in `crux.html` logs one attempt through
  `logAttempt()`, starting a session if none is running, then cleans the address so a reload can't log twice. It logs nothing
  until the first-run safety notice is acknowledged. A real home-screen widget isn't possible for an installed web app
  (that needs a native Android wrapper), so this is the one-tap route. The test hook is `window.__cruxLaunch`, set only by `dev/tests.html`.
- **After changing `crux.html` or any image,** rebuild `site/` and re-host it for the installed app to update.
- **GitHub Pages (set up 2026-10-08, at the owner's request):** `.github/workflows/pages.yml` runs `dev/build-site.ps1` on a Windows runner and deploys `site/` to https://hayjorg.github.io/Crux/ on every push to `main`. So pushing `crux.html` or image changes to `main` updates the public installed app.

- **Update app + new-version banner (2026-10-17):** the installed app keeps its page in memory, so a deploy can go unseen. Settings -> "About & legal"
  has a Version line (build id parsed from the live `sw.js` comment "build xxxxxxxxxx", fetched no-store; "dev" under file:// or localhost) and an
  **Update app** button (`updateApp()`): it first checks the network (no-store fetch of the page); offline it changes nothing (caches stay, so offline
  use works) and says so. Online it unregisters service workers, deletes every Cache Storage entry, then `location.replace(path + "?v=<timestamp>")`
  (the app ignores `?v=`; it is stripped again at launch). It never reads, renames or clears localStorage/IndexedDB (the save) and degrades with a
  message when there is no service worker / Cache API. `updCheck()` runs at launch and on `visibilitychange` to visible, at most once per 5 min: it
  fetches the scope's page with `cache:"no-store"`, compares ETag (else Last-Modified, else length+hash of the text) with the value recorded at first
  check **in memory only**, and shows a small "New version available - Update" banner (`#updateBanner`, dismissible). The banner never reloads by
  itself and is held back while a timer is running or paused mid-phase, a workout is open, or a game is open (`updAppBusy()`); it appears once idle.
  Off under file:// and localhost. No saved field, no new localStorage key. Tests: "Update app:" / "Update banner:" in `dev/tests.html`, which
  stub fetch/caches/serviceWorker through `window.__cruxUpdEnv` (only under `__cruxTest`). Not verifiable without a real phone: iOS standalone
  behaviour, GitHub Pages' real ETag/caching headers, and `location.replace` bypassing the HTTP cache there. The first-load baseline is taken when the
  page first checks, so a page already stale in memory at that moment would not see itself as old (it only notices later deploys).

## Climber variants (palette recolours, 2026-10-10)

`state.character.variant` ("default" | "nopack" | "slate" | "sandstone" | "moss") picks a full recolour of every body frame, art in
`assets/mascot/climber/variants/<id>/<folder>/<name>.png` (same 40 frames as `default/`, minus `face/` and `px/`; web-weight 256-colour PNGs).
- **One resolver:** `climberFrame(src)` / `climberFrameFor(src, id)` maps a default body-frame address to the variant's. Every place that
  draws the climber goes through it (Home stage and clips, avatar chip, Wall via `wallShow()`, celebration, share card, pickers). Never
  put a raw `IMG.mascot.*` / `IMG.wall.cl_*` / `IMG.ui.cheer` address on screen.
- **Face overlays are per-variant (v3, 2026-10-11):** `assets/mascot/climber/variants/<id>/face/face-{neutral,stoked,focused,tired,sheepish,surprised}.png`.
  `mascotFace(mood)` / `mascotFaceFor(mood, id)` is the resolver (Home idle overlay and the session/summary buddy go through it);
  default / locked / unknown variant falls back to `default/face/`. Outfit layers stack on variants (frame key is the same).
- **v3 recolour method:** OKLab frequency separation on the default frames (hue/chroma remapped on the low-frequency layer, the
  luminance detail kept), so shading, line art and texture survive. Source in `dev/outfit/out/variants3_assets/`; `dev/build-site.ps1`
  picks up `variants/**` recursively, so `face/` ships too.
- **Desert (id `sandstone`, 2026-12-19):** a painted set that replaced the sandstone recolour; the id is kept so old saves get the new look. 43 frames
  (the same names as nopack, incl. `climb-mid-reach-{left,right}-v2`, `midFrames:true`), full-colour RGBA. Masters: `art-source/generated/sandstone/frames/`;
  `land-01`, `rest-day`, `summit-flag-2`, `move-wave-2` and `climb-chalk-up` were moved as whole pictures (no repainting) to line up with the default frames.
  `outfitSkip`: no shirt at all; no shorts on `climb-hang-two`, `climb-reach-right`, `climb-chalk-up`.
- **Unlocks** are derived from `state.level` (`CLIMBER_VARIANTS[id].unlock`), never stored; a saved-but-locked choice draws as default.
- **Blob ids** for the variant art go in `CLIMBER_VARIANT_BLOB` ("<id>/<folder>/<name>"); empty until Claude uploads them (rule 2).
  `night` exists in dev/outfit but is off-model and held back.
- **No backpack (`nopack`, 2026-12-18, owner-approved):** the default climber without his pack, "No backpack" in Customize > Character,
  right after Default and always unlocked (`unlock:{}`). 43 frames in `variants/nopack/` (the 40 + `climb/climb-hang-two` + its own
  `climb-mid-reach-{left,right}-v2`), all with blob ids. Masters: `art-source/generated/no-pack/frames/` (in the `New folder (3)/Crux` copy). The frames are
  full-colour RGBA (~20 MB, about 4x a recolour variant), kept byte-identical to the uploaded copies. Row flags (any variant may use them):
  - `defaultFaces:true`: the head is the default one, so `mascotFaceFor` returns `default/face/` (no `face/` folder ships).
  - `midFrames:true` (default and nopack): Home climb's in-between frames play for this variant (`climbMidOn`), resolved to its own copy.
  - `outfitSkip:{ slot: [frame keys] | true }`, checked in `outfitLayersFor`: nopack never draws the **shirt** (its masks were cut where the pack
    covers the back and straps, so cream tee strips show on every frame) and skips **shorts** on `climb-hang-two`, `climb-reach-right`, `climb-chalk-up`
    (brown patch where the pack hung). On `climb-reach-left` and `climb-pull` nopack uses its own shorts layers (`outfitOwn`, files in
    `assets/outfit/shorts/nopack/climb/`, made by `dev/shorts-mask/make-nopack.ps1`; blob ids `shorts/nopack/climb/*` empty until uploaded). A worn shirt stays in the save; Customize > Shirt shows "Not shown on No backpack" (the pick stays selected); a never-drawn slot doesn't count as an outfit for the mid frames. Headwear, chalk bag and shoes fit as they are.
    Review sheets: `art-source/generated/no-pack/review/outfits-*.png`. Tests: "No backpack:" and "Home climb: the no-backpack climber ...".

## Customize sheet layout (2026-12-19, owner-approved: less scrolling, fewer choices on screen)

- **Two tabs:** Climber | Room (`customizeTab`, view state only). Room holds the Gym picker, Arrange room, Decorate and (dev switch) Room Lab, unchanged.
- **Climber tab:** a live preview (`#czPreviewStage`, the variant's idle-01 with outfit layers via `outfitFollow`), Shuffle (random unlocked
  character + Plain or an unlocked item per part; parts the character never shows are left alone) and Reset (Default, no outfit).
  Then part tabs Character / Head / Shirt / Shorts / Bag / Shoes (`customizePart`); only the open part's options are on screen.
- **Character:** every unlocked variant in `CLIMBER_VARIANT_ORDER` as a picture tile. **Head:** type chips (None + each `OUTFIT_HEAD_KINDS` type with
  an unlocked item; labels in `CZ_HEAD_LABEL`), then colour swatches. **Other parts:** "Plain (original)" swatch, then unlocked colours.
  Swatch colour = `tint.color`, else `OUTFIT_SWATCH[id]` (hue-tinted and untinted rows; a new such row needs an entry there).
- **Locked items are hidden:** one dashed lock plus "Next: <name> at level N (or X Wall holds)" and "K more after that" (`czNextHTML`).
- Same items, unlock rules and save fields (`state.character.variant`, `state.character.outfit.*`). Tests: "Customize:" and the Outfit/Hats/Accessories/
  Character variant/No backpack blocks in `dev/tests.html` (helpers `czTab`, `czPart`, `wear`).

## Parked hats (2026-10-11)

Caps, bandanas, bucket hats and berets were taken out of the app (3D-rendered hats looked off to Hayden/Max). Their rows are
**removed from `OUTFIT_ITEMS`** and their chips from `OUTFIT_HEAD_KINDS`. Their ids (`cap-*`, `bandana-*`, `bucket-*`, `beret-*`, and
`beanie-navy`) are reserved: a saved selection of one is kept in the save but inert (draws nothing, picker shows Plain; same path as any
unknown id) and never throws. **Art is kept** in `assets/outfit/{beanie,cap,bandana,bucket,beret}/` and `dev/outfit/`; **the build excludes nothing**
(`build-site.ps1` ships `assets/outfit/**`, so the parked art is in the installed app, ~unused weight). To revive: restore the rows from git history (c1d530e) and the chips.
**The 3D beanie is replaced by the painted beanie below** (the old `assets/outfit/beanie/` art is no longer referenced).

## Painted beanie (2026-10-11, live: Headwear > Hats)

One ChatGPT-painted hat, fitted to the climber by script. Source: `Desktop/Crux-previews/ChatGPT-work/hat-objects/hat-beanie-q3left-simple-v2.png`
(1254px, 3/4 left view, pom, chunky cuff). Pipeline: `dev/outfit/painted_beanie_v5.py` (v4 = `painted_beanie_v4.py`, v3 = `painted_beanie_v3.py`, v2 = `painted_beanie_pilot.py`; `dev/outfit/` is local and untracked), outputs `dev/outfit/out/painted_v5/`. v5 reshapes the hat before fitting, gently: the source crown dome is kept (parabola apex fill, so the original pom can be removed), the pom is re-pasted at 0.88x, crown x0.97 / cuff x0.94 vertically (total about -7%), ribs converge only slightly (CONV 0.10). v4 cut much harder (pom 0.62, crown 0.90) and lost the beanie shape (flat tam, nub pom): do not go there. Calmer mottle from a mostly-vertical rib blur, stray specks dropped, blink frames shadow-masked by their own eye pixels (no light patch).
- **Cleaning:** alpha eroded 1px, edge colour replaced by the nearest interior colour (no light/dark fringe), grey luminance only, cuff re-cut along a hand-read contour (everything below is the opening).
- **Tone:** form (blur 24) and rib/groove structure (blur 6) are kept, **grooves (valleys) amplified x1.9** so the cuff stays chunky; the hat's own fine grain is damped to 0.35.
  Normalised by gain only (soft knee above 158, never lift the darks) to **mean 148 (`OUTFIT_GREY`), peak <= 170** (shipped 164).
- **Texture blend:** the climber's own mosaic (high-pass of the idle-01 cheek, blur 5, std 0.07) is multiplied on at **high frequency only**, so ribs are not washed out.
- **Fit:** head ellipse + roll from `lib/headmodel.py`; hat rotated by the roll, scaled by head radius, cuff lower edge re-contoured to a bowl that wraps the dome (sag 46).
  Rolled heads (|roll| > 1.5) get a small per-frame search (angle +-3, shift) minimising exposed skin above the cuff; horns at the cuff ends are shaved by a 5px alpha opening;
  the hat is erased where something is held in front of the head (flag pole, fists). Eye pixels are never covered or shadowed (shadow masked 3px around them).
- **Export:** a DELTA layer = hat over its own contact shadow (neutral grey 34, alpha), 128-colour RGBA palette PNG, palette rescaled so the mean stays 148. 36 frames, ~0.4 MB.
  `assets/outfit/painted-beanie/<folder>/<name>.png`.
- **Back views (2026-12-17, owner-approved):** `climb/climb-pull`, `climb/climb-chalk-up`, `climb/climb-reach-left`, `climb/climb-reach-right`, `climb/climb-hang-two`
  are not fitted by the pipeline; each is the shipped `idle/idle-01` hat layer moved onto that frame's back-view head (640x960 RGBA). **`BEANIE_SKIP` is empty**
  (kept so the rows still reference it): the beanie draws on all frames, Home, the Wall and the two-hand hang included. QA: `dev/outfit/tools/outfit_check.py --item headband --dir dev/outfit/out/painted_v3/check --naming folder-name`
  (hard gates pass: canvas, alpha, outside; the box-based `zone`/`eyes` flags are expected for a hat that rises above the head).
- **App:** 9 rows in `OUTFIT_ITEMS`, slot `headband`, `kind:"hats"` (chip "Hats"), `art:"painted-beanie"`, `tint:{color}` colourways (Plain grey = untinted, red, mustard, orange, forest, purple, pink, charcoal, cream),
  unlocks by level (and holds for the last two) like the knit headbands. **Ids reuse the old parked `beanie-*` ids**, so an old save wearing `beanie-red` now wears the painted red one.
- **Blob ids:** `OUTFIT_BLOB["painted-beanie/..."]` covers every frame, the 5 back-view climb layers included.

## Head items: 3D beanies, caps, bandanas (2026-10-10, PARKED; method reference)

They live in the existing `headband` slot (one head item at a time), as 24 rows in `OUTFIT_ITEMS` (`beanie-red`, `cap-navy`, ...).
- **Art** is three neutral-grey delta-layer folders, `assets/outfit/<beanie|cap|bandana>/<folder>/<name>.png` (40 frames each, 128-colour
  palette PNGs made by `dev/outfit/compress_hats.py` from `dev/outfit/export/headwear-*`). Rows share a folder via `art:`.
- **Colour** comes from `tint:{ color:"#rrggbb" }`: each pixel is multiplied per channel by `color / OUTFIT_GREY` (148, the art's mean grey).
  DOM layers use an inline SVG `feColorMatrix` filter (`outfitFilterCSS()`), the share card the same numbers in `outfitTintCanvas()`.
  Hue-rotate alone cannot colour a grey, so never use `{hue,sat,bri}` on this art.
- **Two tint kinds, one path** (`outfitFilterCSS` / `outfitTintMatrix` / `outfitTintCanvas`, merged 2026-10-10 with the colourways): `{hue,sat,bri}` re-hues coloured art (the 23 knit/bag/shoe colourways); `{color}` colourises grey art (hats).
- **Picker**: Customize > Climber > Head shows type chips by `kind`, earliest unlock first (see "Customize sheet layout").
- **Blob ids** (`OUTFIT_BLOB["beanie/idle/idle-01"]` etc.) are empty until Claude uploads the three folders (rule 2).

## Accessories: buckets, headlamps, berets, shirts, shorts (2026-10-11; buckets and berets PARKED, headlamps/shirts/shorts live)

Same neutral-grey delta-layer + `tint:{color}` method as the hats above (`OUTFIT_GREY` 148).
- **Headwear** (slot `headband`): new `kind`s `bucket`, `headlamp`, `beret` (6 colours each, `art:` = the kind). The picker chips scroll sideways. `visor` is held back.
- **New slots `shirt` and `shorts`** (`state.character.outfit` gains both, old saves/backups -> `null` in `normalizeState()`). `OUTFIT_SLOTS` draw order is
  shoes, chalkbag, shirt, shorts, headband. A layer REPLACES the cream tee / dark shorts by alpha-over (masks come from the default frames; variant frames
  have the same alpha, so it works on variants too). Picker order is `OUTFIT_PICKER_ORDER`.
- **Skips:** shirt skips `move/move-chalk-clap-1..3` (dust patches); shorts skips `rest/rest-day`. Skipped frames show the original art and the file is not shipped.
- **Shorts `climb-reach-left` / `climb-pull` (remade 2026-12-19 on the Windows PC):** the old masks missed the far leg, so those two frames were skipped and the
  climber's shorts went back to dark mid-climb. New masks come from a PowerShell + C# pixel tool (no Python): shorts colour learned from the other
  shorts layers, limited to a hand-drawn region per frame, chalk bag / belt / backpack / skin excluded by colour, luminance mapped to grey with the
  same curve as the existing layers. Rebuild with `dev/shorts-mask/make.ps1` (writes to `dev/shorts-mask/out/`, git-ignored there).
  No backpack (`nopack`) still skips these two, because the masks come from the default frames where the pack hides part of the shorts.
- **Art** in `assets/outfit/{bucket,headlamp,beret,shirt,shorts}/` (web copies from `dev/outfit/out/{hats_more,shirt_shorts}_assets`); `build-site.ps1` covers `assets/outfit/**`.
- **Blob ids** for all five folders are empty in `OUTFIT_BLOB` until Claude uploads them (rule 2).

## Games: Play (2026-10-11)

A small, optional play area for rest times, using the player's own climber. Removable: delete the `GAMES` blocks in `crux.html`
(CSS, `#gamesOverlay`, the dock's `#openGamesBtn`, the timer card's `#playRestBtn`, the JS block, the `// GAMES hook` line in `renderTimer`,
`gamesNormalize`/`state.games`) and the "Games:" tests. Design and research notes: `docs/GAMES-DESIGN.md`.
- **Entry point:** only "Play while you rest" in the session's timer card, shown while `timer.phase==="rest"`. Home has no Play button (2026-12-21). Tests open the menu through `window.__cruxGames.open()`.
- **It is a sheet, not a view:** `#gamesOverlay` sits over whatever is on screen, so the session timer, its beeps and the wake lock keep
  running untouched. Opened from the rest button, it shows the rest clock; when rest ends the round closes itself (the score still counts
  if it had an action), says "Back to work" with no buttons and closes after 1.8 s. In the last 10 s of a rest an end screen has no "Play again" / "Games"
  ("Rest is almost over."), and buttons already on screen are removed when the clock crosses 10 s. A hidden page pauses the round ("Paused. Tap to resume"); a paused round never resumed records nothing.
- **Shell conveniences:** `gmHud` leaves the clock alone while a round runs; `gmSetSrc` does a 100 ms opacity settle on pose swaps (skipped for reduced motion and rapid cycling; its animationend never bubbles to a host); a game may set `gmSheetTap` to make the whole sheet (minus header/HUD/rest strip/buttons) a tap target (Summit Stack does); in a game the sheet hugs its content (`:has(.gm-play:not([hidden]))`).
- **The two games** (2026-12-21, owner asked to trim; calm, best score only, no XP/streaks/rewards, hardest reaction window >= 400 ms):
  1. **Dyno** `dyno`, 45 s (replaced Chalk Rhythm, cut: "not a climbing action"). Hold anywhere (finger or Space) to charge; a meter
     rises and falls; release with the bar inside the band shown for the target hold to latch it (+1 height, next hold farther, band narrower,
     never under 400 ms of release time). Short/over drops one ledge and retries the same hold (peak kept; no fail state). Score = peak height.
     Reduced motion: flat bar, no wobble or scroll. `games.dyno = {best, plays, cleanBest}`. Bot: `node dev/dyno-bot.js`.
  2. **Route Read** `routeRead`, 60 s, a spray wall. 5 x 5 irregular wall (holds only where the generator puts them), two interleaved routes in
     different colour + shape; one is called, tap its holds in order from memory (N 4 to 10, start 5; N+1 on a clean route, N-1 after a loss).
     A wrong tap loses that route (it is re-shown for 1.8 s, then the next route). +N per route. `{best, plays, longest}`.
     **Twist rounds (2026-12-18, owner asked for a twist):** routes 1 and 2 of a round are plain, then every 3rd route (index 2, 5, 8 ...) is a twist worth x2 points,
     announced for 1 s (banner with icon, name, plain rule, "Worth x2") before its show; the label keeps a pill (icon + name + x2) and one line of rule while playing. Each block of three twists has each kind once in an order fixed by the round seed (`routeTwistAt(seed, idx)`).
     **Down-climb** (tap from the last hold back to the first, numbers shown as usual), **Mirror** (after the show the wall flips left-right and you tap the flipped route; `routeMirror`), **Flash** (show is 60 % of the time, min 1.8 s). A wrong tap still just loses that route. Pure rules (`routeTwistAt/ShowMs`, `routePoints`, `routeMirror`, `routeTapOrder`) sit in the ROUTE-PURE block; reduced motion keeps every rule (instant flip, no pop). No saved field added (`{best, plays, longest}`).
     Bot: `node dev/route-bot-run.js` (`dev/route-bot.js` is its model).
     The bot models twist rounds too (twist recall x1.35 down / x1.5 mirror / x1.45 flash, x2 points) and prints pass rate per twist and mean scores with and without twists.
  Cut: Summit Stack and Wall Run (and their music); their code is in git history before this change, and saved `summitStack` / `wallRun` scores are kept by `gamesNormalize`.
  Retired earlier: Reach Timer (code removed), Hold Hop, Chalk Rhythm; their saved data is kept.
  The `dev/*-bot.js` scripts are dev-only; `stack-bot.js` and `wallrun-bot.js` went with their games.
- **Registry:** `GAMES` / `gmRegister(def)`; the menu (`renderGamesMenu`) is built from it, sorted by `order`. A def is
  `{ id, title, blurb, order, icon, intro:{title,text}, start(), stop?, pause?, resume?, state(), rest:{closeScore()}, hud0? }`.
  A game ends with `gmOver(id, score, {title, note, actions, extra})`, which records through `recordRound` and draws the end screen.
- **Shell:** `gmBegin` (seeded RNG, `gm.seed`), `gamesRecordRound`/`recordRound` (a round counts only with >= 1 action; extras merge with
  Math.max), `gmBeep`/`gmBuzz` (setting `settings.gameSound`, silent in the last 3 s of a rest), `gmPause`/`gmResume`, `gamesWatch` (rest
  hand-off), `GAME_ART` slots with `gmArt`/`gmArtRegister`.
- **GAME_ART slots** (each draws as a plain shape with `src:null`; set `src` through `gmArtRegister(slot, file, blobId)` to swap in a PNG
  without touching game logic): `ss.ledge ss.block ss.flag`, `rr.hold rr.ring`, `dy.ledge dy.hold`, `wr.hold` (`wr.hold0..4` are registered painted holds), `rt.hold rt.ghost` (retired),
  `ui.perfect ui.good ui.best ui.summit`, `card.dyno card.routeRead card.summitStack card.wallRun` (`card.reachTimer` kept).
- **Adding a game:** (1) add a region `/* ==== myGame BEGIN/END ==== */` after the last one inside the GAMES block, with its pure rules
  between `/*MYGAME-PURE-BEGIN*/` and `-END*/`; (2) CSS under its own prefix after `.gm-art-img`; (3) `gmRegister({...})` with a fresh
  `order`; (4) extend the hook with `if(window.__cruxTest) Object.assign(window.__cruxGames, {...})` (the object is created before the
  regions); (5) add its slots to `GAME_ART` and its id to `gamesNormalize` and the default `state.games`; (6) always end through
  `gmOver`, make the intro/end screens obey the last-10-s rule, honour `prefers-reduced-motion`, keep every target >= 56 px; (7) tests below.
- **Art:** existing frames only, always through `climberFrame()` and `outfitFollow()` (variant, outfit layers and skip lists work);
  no shipped game art. Holds, blocks and rings are drawn defaults that a `GAME_ART` file can override.
- **Saved data:** only `state.games` (`chalkUp`, `holdHop`, `chalkRhythm` legacy; the four ids; `_meta`) and `settings.gameSound`, normalised by
  `gamesNormalize()` in `normalizeState()`. Games never write XP, levels, streaks, holds, sessions or attempts.
- **Tests** (`dev/tests.html`, "Games:" and per-game blocks `// ---- dyno tests ----` etc.): pure rules through
  `window.__cruxGames` (only with `window.__cruxTest`; `dyno*`, `route*`, `stack*`, `wall*`, `reach*`, `mulberry32`, `recordRound`, `normalize`),
  each with a 500-seed property test (routes solvable, no side repeated > 3, stack window >= 400 ms, dyno band >= 400 ms and a human-like bot that misses), plus browser runs
  for the rest hand-off, hidden-page pause, sound off, reduced motion and the registry/menu.
- **Shell polish (2026-10-12):** the sheet is a bottom sheet <= 520 px wide (centered above) that slides up and fades down (~110 ms close, then `hidden`;
  `__cruxGames.close()` and reduced motion hide at once); body scroll is locked while it is open. Cards show best / plays and have a spoken aria-label;
  the intro is one line (`GM_HOWTO`, falls back to `intro.text`) and a 56 px Start; Escape steps back (round or intro -> menu -> closed), Back returns
  focus to the game's card, Tab is trapped inside the sheet; the whole sound row toggles and states On/Off in words. The end screen puts Play again first.
- **Reduced motion:** every game has a still variant (Dyno: flat bar, no wobble; Wall Run: fixed rows and fuse bar; bar instead of ring scale elsewhere, no scroll, crossfades <= 120 ms).

## Sounds (2026-12-17)

Every sound is made in code with Web Audio (the `SOUNDS BEGIN/END` block next to `beep()` in `crux.html`): no audio files, nothing
to upload before publishing, works offline, no licence. They were designed and play-tested in a separate page, the "Crux sound lab"
(a private Artifact the owner listens to; source kept outside this repo), and the owner picked which to keep. The `SFX` ids match the lab's cards.
- **Groups:** `timerTone(kind)` (work bell, rest gong, wood 3-2-1, skip; follows `timerVolume`, 0 = no sound, marks `lastTimerBeepAt`);
  `sfx(id)` app sounds (logging, celebrations, Home, Customize; `settings.appSound`, default on); `gmSfx(id)` game sounds
  (`settings.gameSound` via `gmSoundOk`, counts as one beep for the tests); music `musicSync()` (`settings.music`, default off, only while
  Play or Customize is open, ducked near timer beeps). One compressor and a small reverb; levels in `SFX_LEVEL`.
- **Timer meaning:** the work bell plays when work starts, the rest gong when rest starts (the old beeps were 440 Hz for work and 880 Hz for rest).
  The cue follows the phase that comes next (`timerPhaseCue`), because work can follow work when the rest between reps is 0. At the end of a program
  a work phase ends on the gong and a lone rest on the bell. `beep()` is unchanged and still used by the retired Reach Timer and `gmBeep`.
- **Audio clock:** browsers start audio only from a tap or key press. While the clock is stopped nothing is scheduled: `sfxWhenRunning` holds a sound for
  at most 400 ms (the tap that woke the audio still gets its sound) and drops older ones, so a launch from a shortcut or a restored timer can't pile them up.
- **Delayed app sounds** (`sfx(id, step, delayMs)`: the level and badge after a log) are checked again when due, and dropped when App sounds goes off (`sfxAppMute`).
- **Rules:** app sounds never play within 350 ms of a timer sound or in the last 3.5 s of a running phase (`timerQuietNow`). Game notes sit in
  C major pentatonic from C6 up, away from the timer's pitches. Every new gain node starts with `.value` set low (`sfxEnv`), or it clicks.
- **Adding a sound:** add it to `SFX`, call `sfx("id")` (or `gmSfx`), and try it in the lab first if the owner wants to hear options.
- **Tests:** "Sounds:" block in `dev/tests.html` (defaults and migration, every id plays, logging sounds, App sounds off, timer volume 0, cue by next phase, stopped audio clock, delayed badge, music schedule, music only in Play/Customize).
  They need a browser that lets audio start: click the page first, or run Chrome with `--autoplay-policy=no-user-gesture-required`.

## Home perch (2026-10-16)

Press and hold the Home climber, drag to a decoration, let go: he travels there and perches. All in the `HOME PERCH` block in `crux.html`.
- **Targets:** ACCESSORIES rows with `perch:"hang"|"sit"|"stand"` plus the two level-8 gear holds (`gearHoldA/B`, hang). `perchTargets(envId, sceneBox)` returns
  them with `valid` / `why` (`top` head above the visible stage, `floor` feet lower than the floor line, `side` cropped) and `geo` (sprite box, resting spot, floor limit `maxX`);
  invalid ones are returned flagged, not dropped. `perchPlacement(target, kind, boxW, boxH)` is pure (frame anchors and the measured hand points are in the comment above `PERCH_FRAME`).
- **How to add a perch to a new decoration:** add `perch:"hang"|"sit"|"stand"` to its ACCESSORIES row. For `sit` / `stand` also measure the first picture row that is
  the seat or rim (first row whose opaque width is >= half the widest row, as a fraction of the picture height) and add it to `PERCH_SURFACE`; without an entry it uses `PERCH_SINK`.
  A `ar` (picture height / width) on the row, or the loaded picture, gives its height. Nothing else: the gesture, fallbacks and tests pick it up (the "Home perch:" tests loop over every target).
- **Fallbacks (a drop is almost never refused):** `perchResolve(target)` returns `{kind, frame, left, top, dx, dy, facing}`. Order: the target's own kind if it fits (`hang` / `sit` / `stand`);
  else for a `hang` the floor `reach` (feet on the floor, fist at the hold, if the hand anchor lands within 3% of the scene of the hold); else `beside` (standing on the floor next to it, facing it,
  clamped to the floor range). `beside` is always valid and leaves no perch (`homePerch` stays null); `reach` is a perch with `dy` 0. A drop that is not near any target is just a tap.
  Since Home polish (below) only the holds low on the wall (`holdpurple`, `holdgray`) are `beside` at 375 px; sits and stands on floor objects take a smaller climber instead.
- **Gesture** (pointer events on `#characterStage`, beside the click): idle, pressed, armed, aiming, travelling, perched. Armed after 350 ms hold, or as soon as a mouse (8 px) or finger (10 px) moves.
  A touch on the climber never scrolls the page (`touch-action:none` on `#characterStage`, 2026-12-24, owner asked; Chrome ignored the `preventDefault` that was meant to do this). While aiming,
  `#perchRing` (the Arrange dashed look) marks the nearest target within 12% of the scene width. Release over it travels; release elsewhere answers like a tap. A short tap still runs `playHop` (or dismounts);
  an armed gesture swallows the click that follows (250 ms, cleared by the next press); armed but released over nothing still plays the tap's step (or hops down off a perch); Escape / pointercancel / blur / a hidden tab abort. Off in Arrange (the climber is `pointer-events:none` there).
- **Travel** (point-and-travel, not following the finger): the jump clip with sideways progress and a rise to the target (`PERCH_JUMP_PROG`), then by kind: hang = chalk (`cl_chalk`), reach, pull (`cl_pull`) tween
  to the hold (the `wallHop` pattern, rAF plus a timer fallback); sit = the arc lands in `ledge-sit`; stand = lands on the object; reach / beside = lands alongside. Frames are preloaded first.
  Every wait is in `perchRun.timers`. Reduced motion = `perchTo`, instant, no timers. Interruptions always end valid: a hidden tab or a second press finish the final pose at once (`perchFinishRun`);
  leaving Home, a room change, Arrange and level-up put him on the floor where he is (`perchCancelRun`, called from `dismountHome` and `perchSync`).
- **Frames:** existing art only, through `climberFrame()`: hang = `climb-reach-left/right`, sit = `ledge-sit` / `ledge-sit-look`, stand = `idle-01`. Without `IMG.wall` hang/sit fall back to stand.
- **State is memory only** (`homePerch`, `wanderOffsetY`, `perchRun`): never saved, no state-shape change. A reload shows the floor. The climber's transform is `translate(x,y) scaleX(f)`; `playMotion` keeps Y.
- **Dismounts:** tap while perched, Arrange on, any view away from Home, a room change, a removed or no-longer-fitting target (`perchSync` at the end of `renderSceneEnvironment`), level-up jump.
  While perched `mascotTick` plays the perch idle and `autoHopOnce` skips.
- **Resize:** `homeRelayout` calls `perchSync` first, so a perch is re-seated even when the visible-window key is unchanged. **Tests:** "Home perch:" in `dev/tests.html`, through `window.__cruxPerch` (only with `window.__cruxTest`). `dev/tests.html?only=Home%20perch` runs just those. Not verified on a real phone: long-press and scroll behaviour on iOS.

## Home climb (2026-10-17)

In the Home Wall room, press and hold the climber, drag onto the painted leaning board and let go: he jumps on and climbs hold to hold as you drag him up or down
(one hold per 48 px). All in the `HOME CLIMB` block in `crux.html`, ported from the dev prototype `dev/climb-lab.html` (frames in `dev/climb-frames/`).
- **Entry:** the Home perch gesture (`perchAim` / `perchRelease`). A drop that is within 4% of the scene width of a decoration or gear hold still perches there (hooks marked `// HOME CLIMB hook`);
  a drop on the board (`climbHit`, polygon `climbBoard` on the `homewall` row of `ENVIRONMENTS`, in painting px) mounts. Off the board it is a tap, as before. The ring while aiming is the board's visible box.
- **Frames** (all through `climberFrame()`, drawn on `#characterStage`, so variants and outfit layers follow): stances `climb/climb-reach-left` (RL) and `climb-reach-right` (RR) alternating; `climb-chalk-up` for the chalk rest
  (3 s idle; mirrored when the high hand is the left, so gear can flip sides there); `jump/jump-01..03` to mount, `jump-02` then `land/land-01..02` to fall; `idle-01` once back on the floor.
  **Two in-between frames, runtime assets** `assets/mascot/climber/default/climb/climb-mid-reach-right-v2.png` and `climb-mid-reach-left-v2.png` (640x960 RGBA; `IMG.wall.cl_mid_r2` / `cl_mid_l2`, blob ids empty until Claude uploads them, rule 2;
  the build ships every `asset()` address, so they are in the installed app's file list). **Default colours with no outfit only** (`climbMidOn()`): any other variant or any equipped outfit takes the no-mid path (the stance frame of the next hold,
  pinned about the same fist and swung to put the torso where it was: a visible pose swap at the start of each move, then smooth). Never mirrored (except the chalk frame).
- **Scale:** `CLIMB_REL = 0.075` (px per 1024-frame unit on a 375 px wide scene; was 0.09, the lab 0.11), about a third of the floor climber. See Home polish below.
- **Placement:** one CSS transform on `#characterWander` (`translate rotate scale`, `transform-origin` = the pinned frame point) pins a frame point to a scene point (`climbDraw`); the measured frame points are in `CLIMB_A` (1024 units).
  The route (`climbBuildRoute`) is built per scene size in scene px and now follows the board's own outline (Home polish below): as many holds as fit (3-8), every hold, sole and the head at least 7 px inside the board and the visible window below the top chips; the start hold and footholds are drawn
  as `.climb-holds` images. Resize / re-render re-fits it (`climbRelayout`, via `perchSync`) and keeps him on the same hold.
- **Moves:** `climbPreviewSpec` (mid frame or swung next stance) tweens 120 ms; the pinned fist stays on its hold (drift < 0.6 px in the tests). A fling down (> 1.2 px/ms over >= 16 ms) or dragging 40 px off the board is a fall
  (`climbFall`: gravity arc, scale up to the floor climber, land frames). A tap on the board does nothing. The release after a fall swallows the click that follows (no stray hop); a stale drag (lost pointerup) is cleared by a hidden tab and replaced by the next press; a resize mid-step drops the in-flight move and re-seats him on the hold he was on. Hidden tab, leaving Home, Arrange, a room change and a level-up all end it on the floor at once (`dismountHome` -> `climbEnd`).
- **Reduced motion:** no mount / fall animation, no swing or mid frames, no chalk rest, no timers: stances are placed directly.
- **In memory only:** `homeClimb`; no saved field, no new localStorage key (the "Home climb:" tests check the save and a backup round trip are untouched). Test hook `window.__cruxClimb`, only under `__cruxTest`.
- **Honest looks (phone 375x740):** the mid-move pose swings far (up to about 60-70 degrees, near horizontal at the end of a move) and the legs can swing past the board's right edge for a moment; the no-mid swap pops the head by about
  a quarter of the body width; the figure is a little wider than the board at its lowest stance. Not verified on a real phone (touch drag, `touch-action:none` while on the board).
- **To remove:** delete the `HOME CLIMB` block, the `climbBoard` row of the `homewall` environment, the `.climb-holds` / `.character-wander.climbing` CSS, the `cl_mid_r2` / `cl_mid_l2` rows and the two `climb-mid-reach-*-v2.png` files,
  every `// HOME CLIMB hook` line (`playHop`, `dismountHome`, `perchSync`, `perchAim`, `perchRelease`, the perch `pointerdown`, `perchTravel`, `perchTo`, `PERCH_NEAR_BOARD`), and the "Home climb:" tests. `dev/climb-lab.html` can stay.

## Home polish (2026-10-17: scale, climb zone, hangboard)

Fixes to the existing Home Wall room (no new screen), after trying Home climb on a phone. Still in the `HOME PERCH` / `HOME CLIMB` blocks.
- **Per-target scale:** every perch target has a scale against the floor climber (`perchScale(id, kind)`: row in `PERCH_SCALE`, else `PERCH_SCALE_KIND` hang 0.36 / sit 0.40 / stand 0.34). `perchPlacement(target, kind, boxW, boxH, scale)` draws the climber's box at that
  fraction; the transform is `translate(dx,dy) scale(f*s, s)` about the box centre (`perchXform`), and `dx` / `dy` are the box CENTRE's move, so scaled and floor poses share one formula. A travel eases the size on the jump arc and the pull. The floor poses (`reach`, `beside`) stay at 1.
  Sizes were judged by screenshot: the seated climber is about the width of the beanbag, a stand about the width of what he stands on, a hang about the wall-climb size. A sit or stand at scale < 1 may stand lower than the floor line (a nearer object): `perchCheck` allows feet down to 97% of the stage for those, so floor objects (beanbag, stool, toolbox, bench, boots, trophy...) are real perches now.
  To add a target: add its id to `PERCH_SCALE` if the kind default is wrong. Tests: "Home polish: every perch target has its own scale".
- **Climb zone = the board.** `climbBoard` (polygon in painting px, `homewall` row) is the only place a climb starts (`climbHit`: inside the polygon AND the visible window, no slack) and the only place holds are put.
  The route follows it: `climbSpan(poly, limits, y)` gives the board's visible width at a height, `climbPathLean` the lean of its middle line, and `climbBuildRoute` walks up that middle line, rotating each stance by the board's lean there (+- `CLIMB_FOLLOW` 12 degrees, whatever puts the next hold
  back on the middle). It starts at the bottom edge and takes the lowest start where every contact (hold, soles, head) is >= 7 px inside; 8 holds down to 3 (4 on a 360x640 phone; 3 on a 320x568). Hold pictures are rotated with their stance. The mount jump still leaves from where he stands on the floor.
- **Hangboard:** the `hangboard` decoration is global (no `from`), so it is a hang target in **all five rooms** (Garage, Home Wall, The Local, The Mountain Club, The Dream Gym); no room painting contains a hangboard. Home Wall also has Campus Rungs, the Dream Gym Gym Rings and the Mountain Club Ice Axes (hang targets too).
  **Two-hand hang** (added the same day): `climb/climb-hang-two.png` (`IMG.wall.cl_hang_two`, blob id empty until Claude uploads it, rule 2; `PERCH_FRAME.hangTwo` has both fist anchors, their midpoint and its own feet line 0.941). `PERCH_TWOHAND` lists the targets that use it (hangboard, campus rungs, gym rings; the ice axes read worse and keep the one-fist reach). Grip row `PERCH_HANG_Y`, scale `PERCH_SCALE_TWO` (hangboard 0.46), fist gap about 55% of the board, feet well off the floor.
  **Every colour and every outfit** (since Home perch fixes, below; it was default colours with no outfit only): `perchTwoOn()` is only false when the picture is missing or `HANGBOARD_FALLBACK = true` (one-fist reach for everyone). Details of the frame itself: `docs/art/HANGBOARD-HANG-BRIEF-NOTES.md`.
- **(Sizes in this section are the first pass, against the old 60% floor box; the Home perch fixes below re-tuned them.)**
- **Honest looks (375x740, 390x844):** the beanbag sit reads right. The wall climb is clearly inside the board and leans with it; mid-move poses still swing and the legs poke past the left screen edge on 375 because the board runs off screen there. The two-hand hangboard hang reads right (both fists on the board, feet off the floor); the fists are open knuckles on the edge, not wrapped fingers.
  Not verified on a real phone.

## Home perch fixes (2026-10-17: floor size, gradual scale, sitting IN the beanbag, two hands with outfits)

After Hayden tried Home polish on a phone: the climber was huge on the floor then shrank too fast, sat on top of the beanbag, and the two-hand hang never showed (his climber wears an outfit, which took the one-fist fallback). All in the `HOME PERCH` / `HOME CLIMB` blocks.
- **Floor climber 18% smaller:** `.character-wander` is `width:49%` (was 60%; JS `WANDER_W = 0.49`, `WANDER_LIFT`). `margin-bottom:2.06%` (a % of the scene WIDTH: `0.125 x 1.5 x 0.11`) keeps his feet on the same floor line at every aspect, so nothing placed on the floor moved. `perchTargets`, `perchCheck` and `climbGeo` use the constants. The box is still `~193 px` wide at 375, the sprite a fine tap target. Other screens (avatar, Wall, share card, Arrange thumbnails) draw the sprite their own way and are unchanged.
- **Smaller again (2026-12-24, Hayden: "the change in size is too much"):** the floor box is now **42%** (`WANDER_W = 0.42`, `margin-bottom:3.375%`) and every `PERCH_SCALE*` number was multiplied by 0.49/0.42, so perched and climbing sizes in px did not change. The 49% numbers below are history.
- **Scales re-tuned** (`PERCH_SCALE*` are now fractions of the 49% box; each is the old number x about 1.27, so the perched pixel size grew about 4% while the floor size shrank 18%: the step down is 1 -> 0.56 (beanbag, hangboard), 0.58 two-hand hangboard, kind defaults hang 0.46 / sit 0.51 / stand 0.43). `CLIMB_REL` is unchanged (0.075 px per frame unit), now a bit under half the floor climber (was a third).
- **Gradual size change** (nothing shrinks "at the end" any more):
  - sit / stand: the jump arc's size follows the clock of the whole clip (smoothstep), re-applied every display frame by an rAF loop in `arc()` (the clip itself changes frames in 40-120 ms steps; timers back it up in a hidden tab). The loop is `run.raf`, so `perchClearRun` and the timer count still cover it.
  - hang: half the step comes on the jump arc and the chalk / reach rests (`sMid`), the other half on a 760 ms pull (was 560 ms, 0 -> all at the end). `feet(sc)` keeps the soles on the floor while he is scaled about his box centre.
  - dismount by a tap (`playHop` -> `dismountHome(true)`): `.character-wander.dismounting` (a 0.5 s CSS transition on transform) eases size and place back to the floor, same `translate scale` function list so the browser interpolates both. Every other dismount (leaving Home, room change, Arrange, level-up, `dismountHome()` with no argument) stays instant.
  - Home Wall board: the mount's size eases (smoothstep) over 540 ms (was a linear 430); a fall runs size and drop on one clock (t squared drop, smoothstep size, at least 430 ms, `yEnd` = feet on the floor at floor size), so a fall from the bottom hold is a gentle step down instead of a one-frame jump and there is no pop on landing.
- **Sitting IN the beanbag:** `PERCH_SEAT_SINK` (fraction of his box height the seat line goes BELOW the seat surface; default 0.01): beanbag 0.09, hay bale 0.05, crash pad 0.035. `PERCH_LIP` (beanbag only): a copy of the beanbag's picture clipped from `top` 0.37 down and across to `right` 0.34 of its width (`#perchLip`, `.perch-lip`, inserted after `#characterWander` so it draws over him) covers his seat and the back of his hips; his legs and shoes stay in front. Made by `perchLipShow(target)` from `perchCommit`, removed by `perchSetTransform`, `begin()` and the smooth dismount. The beanbag art is a lumpy bag with a dimple, which is why a band clipped across the whole width cut his shoe (tried: a feathered mask looked dirty over the shoe). Other sits (stool, bench, toolbox, shelf, volume) are hard seats: no lip, sink 0.01.
- **Two-hand hang with every outfit and colour:** all built by script by `dev/hang-two-layers.py` (needs the local `dev/outfit` toolchain; `--write` puts the PNGs in `assets/`) for `climb/climb-hang-two`:
  - **Colour variants** `assets/mascot/climber/variants/{slate,sandstone,moss}/climb/climb-hang-two.png` (variants3 + compress3; per-frame fixes in `dev/outfit/variants/overrides3.json` under `climb/climb-hang-two`: head / arm / sleeve / shorts polygons).
  - **Outfit layers** `assets/outfit/{blue,teal,shirt,shorts,teal-knit,headlamp}/climb/climb-hang-two.png`: shoes and chalk bag are delta layers (`shoes.py recolor`, `chalkbag.py`, plus a pink-rim pass), tee and shorts are the neutral grey layers (seg3 masks, `shirt_shorts/build.py` with the existing per-item gain), the knit band and the headlamp are rendered by the 3D head-band code with a pose override (upright head, `POSE` in the script). Everything the colourways need follows, because the tint is applied by the app as for every other frame.
  - **Painted beanie:** since 2026-12-17 the hang frame has a beanie layer (the idle hat moved onto the back-view head) and `BEANIE_SKIP` is empty, so every item shows on this pose. (The parked caps, buckets, berets are not in the app.)
  - `perchTwoOn()` no longer looks at the variant or the outfit. Tests: "Home perch fixes:" in `dev/tests.html` (layers on the frame for 8 outfit / colour cases, art checks for every layer and variant).
- **Honest looks (375x740, 390x844):** the beanbag sit reads as sitting in the bag (shorts and back of the hips behind its front lip, legs over it); the lip is a hard-edged copy of the picture, so a beanbag rotated in Arrange would not matter (it follows the decoration box) but a very different picture would need new `PERCH_LIP` numbers. The knit band and the headlamp sit a little high on this back view and the headlamp strap pokes a few px past the head on each side; the shirt / shorts layers are a hair darker (shorts mean grey 120 against 129-151 on the other climb frames). The tee layer is the masks' work: look at a red or white tee on the arms when art changes.
  Not verified on a real phone. Needs new art: none (the painted beanie's back view is the idle hat moved onto the head, 2026-12-17).

## Home perch polish 2 (2026-10-17: shadows and light, smoother size, climb to another hold)

After Hayden tried the perch fixes: the beanbag sit looked pasted on, the size change still read as abrupt, and he could not be sent to another hold while he was climbing. All in the `HOME PERCH` / `HOME CLIMB` blocks (branch `feat/perch-polish2`).
- **Shadows and light, one recipe for every perch** (`perchShadeShow`, `perchLipShow`, `perchLipClear`; numbers in `PERCH_SHADE`, `SHADOW_RGB`): the floor climber's contact shadow colour (`rgba(20,14,8)`, the same 0 / 55 / 78 % falloff as `.character-shadow`) is laid on what he is on.
  - **sit / stand:** `#perchShadow` is a div the size of the target's box, one or two radial ellipses at his seat / feet line, clipped to the target's own picture by a CSS `mask-image` of that picture (so it never spills over the rim). Soft seats (`PERCH_SOFT_SEAT`: beanbag, hay bale, crash pad) get two ellipses (under the hips, and lower where the legs rest on it) and stronger light; hard seats and stands one thin ellipse. It sits under the climber in the DOM.
  - **light on him:** `#perchBodyShade` (inside `#characterBody`, `mix-blend-mode:multiply`, a warm brown gradient over his lower 50%, 0.12-0.38 alpha by kind), masked by the sprite he is drawn in (a `MutationObserver` on the stage's `src` keeps the mask on the current frame, e.g. the sit glance). Multiply keeps the outfit hues.
  - **hang:** `.character-wander.perch-wall` (and `.climbing`) swap the sprite's drop shadow for a tight one (3px, 3px) as on a wall behind him; a hang whose feet are well above the floor also gets a faint small `#perchFloorShadow` on the floor line. `reach` / `beside` keep the ordinary floor shadow.
  - **beanbag lip, no seam:** the lip copy no longer ends in straight edges. `PERCH_LIP.beanbag` is now an outer clip (`top`, `right`) plus a `fade` (quarter ellipse from the picture's bottom-left, `rx`, `ry`, `hold`) used as a radial `mask-image` on the lip: a curved soft contour (the chalk bag tucks into the bag). The same contact shadow is repeated inside the lip (`.lip-shade`, same clip, same mask), and the sprite's own drop shadow is off while he sits in it (`.perch-nodrop`): both were hidden under the opaque lip copy, which showed as a lighter rectangle.
  - Fade in (0.35 s) when he lands; a tap dismount fades them out (`perchLipClear(true)`); every other removal is instant. Pure DOM, nothing saved.
- **Smoother size** (`perchSmoother` = smootherstep, 6u^5-15u^4+10u^3, zero speed and acceleration at both ends):
  - `perchTravel` has ONE size clock for the whole trip (`run.clock`: size from where he starts to the perch's size, smootherstep over the whole trip), re-applied every display frame by one rAF loop (`tick`). Hang: jump + chalk + reach + pull = about 2.5 s (the pull's own easing only moves him, not his size). Sit / stand / reach: at least 780 ms + 800 ms x the size step (about 1.1 s for the beanbag), so the size keeps easing for a moment after the landing frame.
  - He is scaled about his CONTACT point (feet line) instead of the box centre (`contactOf` / `boxOf`: `T = W - C - s * (feet - 0.5) * boxH`), so the contact path (arc, rests, pull) is independent of the size and the feet do not creep while the size changes after landing. `perchFinishRun` commits the same final numbers, so there is no step at the end. A pick-up from another perch starts from that perch's size; a jump off the Home Wall board starts from the wall size (`climbHandover`) instead of snapping to the floor size.
  - Tap dismount: the CSS transition is 1 s `cubic-bezier(.45,0,.55,1)` (was 0.5 s). Board: mount `CLIMB_MOUNT_MS` 1100 ms (was 540), smootherstep; fall at least `CLIMB_FALL_MIN_MS` 1000 ms (was 430), smootherstep size, t-squared drop as before.
  - Tests: "Home perch polish 2: the size changes smoothly ..." samples the size every display frame for sit, stand, hang, perch-to-perch, tap dismount, mount and fall: no step larger than `0.012 + 2.6 x change x dt / observed duration` (and 0.07 per ~50 ms, growing with a longer frame gap so a slow build machine is not read as a jump), monotone, minimum durations (sit / stand 900 ms, hang 2 s, mount 700, fall 600, dismount 700). **Intentionally changed:** "Home perch fixes: the size changes along the whole travel" no longer expects about half the shrink at the start of the pull (30-70 %) but 55-95 % (one smootherstep over the trip puts it near 85 %).
- **Climb to another hold** (`climbGoTo`, `climbTap`, `climbWallTarget`; the `// HOME CLIMB hook` lines in `perchWire` / `perchArm` / `perchAbort` / `perchRelease`):
  - **Wall target** = a one-fist `hang` target (not the two-hand ones: hangboard, rungs, rings) whose middle is on the board polygon and inside the visible window. The tapped / dropped target picks the stance whose route hold is nearest its middle (`climbNearest`); he ends with the pinned fist on THAT route hold, which is near the decoration, not exactly on it (the route is fixed per scene size; the nearest hold can be 40-100 px away). `c.desired` is set, and the existing `climbPump` makes the moves one at a time (`CLIMB_STEP_GAP` apart, same swing / mid frames, chalk rest after). He never falls, mounts or dismounts for this; `c.goal` is only for the tests.
  - **Taps:** a tap (< 320 ms, < 8 px) anywhere on `#characterScene` while he is on the board takes the nearest wall hold within `max(16, 5% of the width)` px of the box (also when the press started on his big sprite box). A tap on anything else does nothing, as before.
  - **Long-press and drop:** a still press on him for 350 ms on the wall turns into the normal pick-up (ring on the nearest target within 12 % of the width); moving before that is the climb drag as before. Dropping on a wall hold climbs there; dropping on any other target (beanbag, hangboard, floor objects) takes him off the wall and he jumps there, as before (now starting from his wall size); dropping on nothing puts him back on his hold.
  - **Cancels:** another tap re-aims (the move in flight lands first); a press on him (`climbDown`) sets `desired = idx` (during a move it counts too: the move lands and the press goes on from that hold, `c.to`); a resize (`climbShowStance` / `climbClear`), leaving Home, Arrange, a room change, level-up and a hidden tab end it as they end a climb. Reduced motion places him on the nearest stance at once (no swing, no timers).
  - Tests: "Home perch polish 2: tapping a lower or a higher hold ...", "... long-press and drop on a wall hold ...", "... cancelled cleanly ...", "... reduced motion climbs ...". Hook additions: `__cruxClimb.goTo / tap / wallTarget / nearest`, `__cruxPerch.shade / smoother`. The old "Home climb:" tests are unchanged.
- **Honest looks / caveats:** shadows are subtle by design (on a hard seat seen from the side the ellipse is thin); the body light darkens his lower body 12-38 %, check a very dark outfit; the bag is a lumpy picture and the lip numbers are tuned for it only. The lip's soft contour lets the chalk bag show through in a diagonal band instead of being cut. In the climb to a hold the fist ends on the nearest route hold (near, not on, the decoration). Not verified on a real phone (touch press-and-hold on the wall, scroll behaviour on iOS).
- **To remove the shadows:** delete `PERCH_SHADE` ... `perchShadeShow`, the `perchShadeShow` call in `perchCommit`, the `.perch-shadow` / `.perch-bodyshade` / `.perch-wall` / `.perch-nodrop` CSS and the "Home perch polish 2" shadow tests; the lip works without them.

## Wall moves (2026-10-18: the fist ends ON the tapped hold; wall to hangboard is a jump up)

After Hayden tried "climb to another hold" (Home perch polish 2) on a phone ("the wall to wall doesn't quite work right", and going from the wall to the hangboard or campus rungs should be a jump up, not a drop to the floor then a jump). Branch `feat/wall-moves`. All in the `HOME CLIMB` / `HOME PERCH` blocks.
- **What was wrong (reproduced headless at 375x740 and 390x844 with every wall hold):** he ended on the NEAREST fixed route hold, which was 2 to 179 px from the hold he tapped (24 / 32 / 85 / 102 px at 375, up to 154 / 179 px at 390), so he never visibly went to it; a tap during the mount did nothing; low holds near the board's foot were accepted although his soles would have been below the floor; a tap on the hangboard / rungs while on the wall did nothing, and a drop on them dismounted to the floor, then jumped, then chalked and pulled up.
- **The tapped hold is built into the route** (`climbPlan`, `climbSolveChain`, `climbSplice`; constants `CLIMB_TOL`, `CLIMB_PLAN_PASS`, `CLIMB_PLAN_MAXN`, `CLIMB_EXTEND`): from the stance he is on, a small search finds the cheapest chain of stances (fixed fist spacing from the frame anchors, hands alternate, each body turned at most 55 degrees (80 in a second pass), soles above the floor, kept inside the board where possible) that goes UP from his fist, or DOWN through the hold his low fist is on, and closes exactly on the target's middle (the last two stances are two circles meeting at the hold). The new stances replace the part of the route above (or below) him; default stances are added past the target; `R.st` / `R.hold` / `R.foot` / `R.S` / `R.n` are rebuilt and `c.idx` shifted. Every stance's low fist is on the hold below it (the pin of each move), so moves are the existing swing / mid-frame moves, one stance at a time, `c.desired` = the target's stance, no snapping. A route hold within 4.5 px of the target (`CLIMB_TOL`) is moved exactly onto it (`climbBend`: the hold before it gives way, the ones past it shift, same number of moves) instead of a splice; when that isn't possible the search runs as usual. Only a fist within 0.5 px (`CLIMB_ON`) counts as already there. Stance records now carry `real` (the target's own decoration is the hold: no hold picture), `hk`, `hrot`.
  `climbDrawHolds(c, soft)`: after a splice holds that stay stay, new ones fade in, gone ones fade out (hold and foothold rotations are a function of position now, so a hold does not turn when redrawn). The route is rebuilt on resize (a splice is not kept; he re-seats on the same index). A fall starts from his current turn (`c.cur.th`), not the route's first lean.
- **Taps:** wall hold = one-fist hang target on the board whose soles would stay above the floor (`climbWallTarget`, also checked by the drop path; a drop that cannot be planned still jumps there). A tap during the mount or a move waits (`c.pend`, run by `climbPump` / `climbShowStance`) and is planned from the stance he lands on; another tap re-aims; where boxes overlap the nearer middle wins.
- **Wall to hang target = a jump UP** (`climbJumpTarget`, `perchTravel` with `run.fromWall`, `direct`): any `hang` target that is not a wall hold and not the `iceaxes` (hangboard, campus rungs, gym rings, one-fist holds off the board) takes a tap (or a drop) and he jumps from his wall pose (the handover keeps his wall size) along the existing jump arc straight to the hang pose, landing in `climb-hang-two` (or the one-fist reach) with no floor leg (no chalk / reach / pull), the floor shadow stays off, the size follows the same smootherstep clock (about 0.9 s). Holds too low for his soles on the wall still take the old floor route (reach / beside). Reduced motion: `perchTo`, placed at once. Interruptions are the existing ones (a press lands him, leaving Home puts him on the floor, no timers left).
- **Tests:** "Wall moves:" (fist within 1.5 px of every wall hold in a mixed up / down order, hands alternate and the low fist is on the hold below every stance, only climb frames; a tap right after mounting and a burst of taps; wall to hangboard and campus rungs never reach the floor line and end perched with both hands; a press mid-jump, leaving Home, reduced motion). Three "Home perch polish 2" tests were updated: the fist must be ON the hold (was "nearest route hold"), a tap on a non-wall hang target now jumps (the "does nothing" probe uses the beanbag). Hook additions: `__cruxClimb.jumpTarget / act`, `state().pend`.
- **Honest looks:** a hold far to the side of him is reached by zigzag stances with the body turned up to 55 (rarely 80) degrees; the mid-move swing is the old one (near horizontal at the end of some moves); a small distance (5 to 20 px) is an excursion of two moves away and back because the fist spacing is fixed; the old holds above / below him disappear when he is re-routed. At the grab the jump frame swaps to the hang frame in one step (position and size continuous, the pose changes); the hang pose is larger than the jump frame at that moment. Not verified on a real phone.
- **To remove:** replace `climbPlan` / `climbSplice` use in `climbGoTo` with the old nearest-stance goal, delete `climbJumpTarget` / `climbAct` / `c.pend`, and the `direct` / `fromWall` lines in `perchTravel`.

## Pets (2026-12-20; on for everyone, owner asked)

`settings.pets` (Settings -> Pets, default on; a new save shows only the two dogs) adds the owner's two Shih Tzus (Maggie, pink bow; Pablo, red bow,
darker), a cat, two parrots and a flying squirrel to Home. (A parked van was removed at the owner's request on 2026-12-20; don't bring it back.)
All in the `PETS` blocks in `crux.html` (`// PETS hook` lines, `IMG.pets`).
Gestures (`petTouch`): tap = a turn of its reaction clips (a bird or the squirrel flies somewhere else), double tap = its tricks,
long press = curls up asleep (a tap wakes it), swipe = petting with a heart. The red ball can be flicked to the back of the gym
(`petThrow`); a dog or the cat walks to it, picks it up and carries it home. Customize > Room > "Pets out" (only with pets
on) picks which pets show; saved as `settings.petsHidden` (normalised in `normalizeState()`). Walk time follows the
distance, so feet don't skate.
**Art:** each clip is a sprite sheet `assets/pets/<art>-<clip>.sheet.webp` (8 x 6 = 48 frames), played by `petPlay`/`petFrames`
so a tap always starts at frame 0; reduced motion shows frame 0. Cell sizes are `PET_ANIM`. Made on the owner's PC with Wan 2.2
image-to-video (`art-source/generated/local-ai-test/pets/night.py`, `night2.py`), cut out by `export_sheets.py`, wired in by
`wire_sheets.py` with `pet-anim.json`. Some picks are frame subsets (`SPEC`): the dogs' petting takes drew a human hand and the
birds fell over instead of sleeping.
Blob ids are filled in when uploaded (rule 2).

**Empty screens, bests, refused input (2026-12-21):** `emptyPetHTML()` puts your pet (rest buddy, else the first pet out) on the empty history, projects and
workouts lists. Picking a grade harder than every earlier send of its kind shows a "Personal best" card (`celebrateBest()`; never on the first graded send,
nothing saved). `shake(el)` marks a refused entry (passphrases, account form, workout editor). The second overnight batch added wave, rollover, yawn, preen,
acorn and more to `PET_DEFS` taps/tricks; their blob ids are empty until uploaded to the Artifact (rule 2).

## Climber moves (2026-12-22)

Four short moves for the Home climber and one rest buddy, painted locally (Wan 2.2 image-to-video from the app's own `idle-01`, free), in the `CLIMBER MOVES` block of `crux.html`.
- **Moves:** `stretch`, `headshake`, `slump`, `chalkblow` are 8 x 6 sprite sheets (48 frames, 16 fps) in `assets/moves/`, played over the resting climber by `cmPlay(name)` in `#climberMove`
  (same 640 x 960 canvas as the sprite; `CM_ANIM[name].box` is the sheet's place on it, in percent). The slow clap was left out (too subtle).
- **Only the default look with no outfit** (`cmLookOK()`): another character or any worn outfit never plays them and keeps the old art (blink, step, hop). Also not while perched, climbing the board, in Arrange, with reduced motion or a hidden page; a tap ends one at once.
- **Triggers:** after a session whose last climb was a fall = head-shake; a session of 90+ minutes = slump (`cmAfterSession` from `showEndSummary`, played when Home shows, `cmPlayPending`); now and then on Home when nothing else is going on (every 35-70 s) = stretch (`cmAmbient`; chalk blow parked 2026-12-23, its dust cloud washes out the face, sheet kept). Memory only: no saved field.
- **On the floor by himself** (2026-12-24): `groundOnce` / `groundPick` choose among steps, a hop, a glance, a wonder and the sheets above, never the same twice running, every 9 to 17 s (replaces `cmAmbient`).
- **Crash pad rest buddy:** `settings.petBuddy = "climber"` ("Your climber" in Customize > Room > Pets out; the chip shows only for the default look with no outfit) puts the climber on a crash pad on the timer card, drawn from `IMG.pets.climber_idle` (`assets/moves/crashpad.sheet.webp`, 204 x 210 cells, `PET_ANIM.climber`).
  Other looks and outfits show no buddy. It has only an idle loop, so the pet-specific reactions fall back to it.
- **Fixed on the way:** the rest buddy chips (`#petBuddyPicker`) had no click handler, so picking a buddy in Customize did nothing; both pickers now listen.
- **Pets (same pass):** nine new clips: Maggie cheer + jumpjoy, Pablo cheer + sneeze, cat pounce + loaf, green parrot, blue parrot and squirrel cheer (taps/tricks lists in `PET_DEFS`). Left out after watching them: cat cheer (a pink smudge on a paw), squirrel scratch (a human finger), Pablo beg / jumpjoy (clipped paws, teal patch), the parrots' hop/snack (pink smear under the feet), sneezes for Maggie, and the stretches and shake-offs (odd poses).
- **Art made by** `art-source/generated/local-ai-test/pets/export_climber.py` (white backdrop cut by flood fill, so cream highlights stay) and `export_new.py` (pet clips into each pet's existing cell). Blob ids are empty until the sheets are uploaded to the Artifact (rule 2): 4 move sheets, the crash pad and the 9 pet clips (about 3 MB more download in total).
- **Tests:** "Climber moves:" in `dev/tests.html` via `window.__cruxMoves` (only under `__cruxTest`). A background test tab skips the playing checks on purpose: run them in a visible tab. Not verified on a real phone.

## Smooth motion (2026-12-16)

The Home climber's jump, tap / ambient step, in-place react and breathing move on every display frame, with no new art (branch `feat/smooth-motion`).
- **How:** a clip in `mascotClip()` may carry `play { total, at(ms) }` (`jumpCurve`, `stepCurve`, `reactCurve`). `playMotion` draws it with rAF from the clock (a timer ends it in a hidden tab).
  The drawn frames still swap cleanly. **Never cross-fade two poses:** the owner saw the see-through double head as "odd extra frames".
- **One continuous head path:** `MOTION_H` is each drawing's height (soles to head top, master px, measured from the art). Squash / stretch = target height / drawn height, so a pose swap barely moves his head
  (the old jump popped up to 156 px). New art for these frames needs new `MOTION_H` numbers.
- **The step's `prog` still jumps with the drawing** because the planted foot is drawn in (STEP-SPEC.md); a lean about the soles (`skewX`, under 3 degrees) carries the head smoothly instead.
- **Transforms:** all on `#characterBody` (origin = the soles), so variants, outfit layers and the face follow. Breathing uses the CSS `scale` property (about 1%), synced to the drawn chest frames by `mascotTick`;
  it is off on a perch, on the climbing board and in any clip, because hands and seats are pinned there.
- **Unchanged:** reduced motion (old small blink / react), `perchTravel` (it still reads the stepped `frames` of the jump clip), the climbing board, the Wall, games.
- **Tests:** "Smooth motion:" in `dev/tests.html`, through `window.__cruxMotion`. Not verified on a real phone.

## Motion polish (2026-12-17)

App-wide motion in one CSS block (`MOTION POLISH` ... `END MOTION POLISH`) plus small helpers in the script (branch `feat/motion-polish`). The timer, XP maths and mascot motion are untouched.
- **Screens:** `switchView` calls `playViewIn`; the screen fades in and its blocks rise in one after another. The mascot card and the Wall only fade (they measure their own position).
- **Pop-ups:** backdrops fade in. On close, each `.modal-overlay` (except Games, which has its own `gm-closing` exit) eases out through its own `hidden` property (reads true at once, so Escape and "is anything open?" checks behave as before; setting it false mid-exit cancels). Celebration and Wall sheets leave through `removeSheet(box)`.
- **Loading:** `setBusy(btn, on)` shows a spinner on the upload and coach buttons; the coach box shimmers while it thinks; photos fade in.
- **Reduced motion:** none of this moves; content appears instantly.
- Built on the desktop and rebuilt from that session's recorded edits on top of Smooth motion; not verified on a real phone.

## Hold to hold (2026-12-18)

Hayden: "I want it to always be on holds. And not jump off and go back up when you switch the hold he's on", and the headwear "dropping off and stuff disappears" during the climb. Branch `fix/climb-stay-on-holds`. Replaces the "Wall to hang target = a jump UP" rule above.
- **From a hold he hangs on** (a `hang` perch, `run.fromHang`) or from the board (`run.fromWall`), a `hang` target (not the `iceaxes`) is now `direct`: no floor leg and no jump clip. He climbs across hand over hand: the leading hand's reach frame first (toward the target), then one move per half a body height (1 to 4 moves, 420 ms each, `LEAD` 140 ms), the hands taking turns (`climb-reach-right` / `-left`), each move eased in and out with a slight sag, ending in the target's hang frame. The size keeps the one smootherstep clock. Before, a hang perch to another hang target dropped to the floor, chalked, reached and pulled up again.
- **Hang perch onto the board** (`climbMount` with `hung`): he stays drawn on his hold while the climb frames load, then the frame's middle eases from the perch pose to the nearest board hold's stance (640 to 1100 ms, by distance); before, he was put on the floor and did the mount jump.
- **Outfit layers are loaded with the body frames** (`outfitWarm`, called from `perchPreload` and `climbPreload`, plus the jump clip): before, a layer file loaded only when the body changed pose, so the hat showed in the old pose or not at all for a moment.
- **Still missing art (not code):** the shorts skip `climb-reach-left` / `climb-pull` (the dark body shorts show there; their colour can't be split from the backpack by colour alone, so this needs new art); the parked cap/bandana/bucket/beret art lacks `climb-hang-two`; no outfit item has the two mid frames, so an outfitted climber takes the no-mid path on the board. The headlamp's `climb-pull` layer (2026-12-18) is its `climb-hang-two` layer moved (+10, +87) px, the offset at which the knit band's hang-two layer best matches its pull layer (IoU 0.95), clipped to the body's outline; its skip is gone.
- **Tests:** "Hold to hold:" (hang to hang and back never reaches the floor line, only hang frames). The "Wall moves:" hangboard test still holds (its allowed frames include the reach frames). Not verified on a real phone.

## Climbing flow (2026-12-22)

- **Log dock** (`#logDock`, `syncLogDock()`): Flash / Send / Fall fixed at the bottom of a session while the log card's own buttons are off screen
  (IntersectionObserver). Hidden when those buttons or Finish are in view, under any sheet, in the full-screen timer and while typing. It calls the same
  `logAttempt()`; in Advanced it scrolls to the details form, and names the picked project ("Logging to ...").
- **Forgotten session** (`checkStaleSession()`, on launch and when the app comes back): 4 quiet hours (8 with a running timer) since `lastActivity()`
  asks "Still climbing?". Finishing sets `endedAt` to the last sign of life, not now. "Keep it going" and timer taps set `session.activeAt`, an optional
  field that exists only on a running session. A home-screen quick log finishes a forgotten session quietly and starts a new one.
- **Keep climbing** on the end summary (`reopenSession()`) takes back a mistaken Finish. Not offered after a workout or a forgotten session.
- **Backup reminder** (`backupNudgeDue()`): one line on the summary after 5+ finished sessions with no backup in 30 days and no account saving by itself,
  at most every 30 days (`settings.backupAt`, `settings.backupAskedAt`). `keepStorage()` asks the browser not to clear the save.
- **Grade row** opens at the project's last grade, else your last one (`likelyGrade()`); nothing is ever filled in without a tap.
- **Attempts are stored newest first.** The after-session head-shake read the oldest climb by mistake; `cmAfterSession` now reads `attempts[0]`.
- Tests: "Log dock", "Forgotten session", "Keep climbing", "Backup reminder", "Grade row". Not verified on a real phone.

## Progress over time (2026-12-23)

"Over time" at the top of the Progress sheet (`renderTrends()`): hardest boulder and route with the first date you sent that grade, sessions per week for 12 weeks
(Monday to Sunday, local time), and graded sends and flashes by grade and month for 6 months. Worked out from the log each time it opens; nothing is saved. Tests: "Progress over time:".

## Projects (climb tracking)

A project is **one named climb at one gym or crag**, and attempts link to it by `projectId`.
- **Same name at different gyms means separate projects.**
- **A typed name only auto-joins a project with the same name and the same gym.**
- **When either gym is unknown,** the app asks ("Use …" / "Keep separate") instead of linking.
- **Older entries with no location** get their own "Location not set" project and are never merged
  automatically.

See `linkProjects()` and `projectChoicesFor()` in `crux.html`.

## Add a past session (2026-12-23)

Home -> Session History -> "Add a past session" (`#pastOverlay`, `savePast()`): date, start time, length, gym, and climbs by tapping Flash / Send / Fall (Advanced also picks a
grade first). It opens the new session, where names, notes and effort are edited as usual.
- **`session.added = true`** (optional field, cleaned in `sanitizeImported()`): the climb times are spread evenly, not real, so history and the CSV don't show them.
- **Order:** the session goes into `state.sessions` by its start, and its climbs get `seq` numbers between the neighbours' (`pastSeqs()`, fractions are fine), so streaks and badges
  replay in the order you climbed. No existing record is changed.
- It can't end in the future or hold no climbs. XP, projects and the Wall's days count it like any session. Tests: "Past session:".

## Today's plan

At the top of each session, `planFor()` in `crux.html` picks a warm-up, a main workout from
the timer drills, and a finish.
- **It runs on plain rules,** with no Claude involved: days since the last session, sessions
  this week, the hardest boulder send, and recent fall reasons.
- **Never auto-suggest the hangboard protocols** (Max Hangs, Repeaters) because of their
  finger-injury risk.
- **Keep the advice conservative** and the copy short.
- **Its tests** are the "Today's plan" checks in `dev/tests.html`.

## Workouts (Phase 0, built 2026-10-04)

There's a local workout library (`state.workouts`), built-in examples, an editor (Advanced
only), and a runner that steps through a workout inside a normal session. The code is in
`/* ---- workouts (Phase 0: local) ---- */` in `crux.html`.
- **The format** is Workout document v1 (`docs/coaching/DESIGN.md` section 5), checked by
  `validateWorkout()`.
- **Timed parts** run on the existing timer through `loadTimerProgram()`, a list of phases.
  With no program loaded, the timer must behave exactly as it always has, and the tests check
  this.
- **A climbing step** counts the normal Flash/Send/Fall logs. **Undo and deleting an attempt**
  call `workoutOnRemove()`.
- **The result** is saved on the session as `session.workout`: per-step status, plus
  `result: {rpe, note}`.
- **No hangboard protocols** among the built-in examples.
- **Per-set log (optional):** Advanced + `settings.timerSetLog` (default off). After a program's WORK phase a small strip (kg, RPE 6-10) can append `{ts,label,tag,load,rpe}` to `session.setLog` (separate from `session.workout`, so the v1 format is unchanged; migrated in `normalizeState()`). Never read by `recomputeProfile()`/XP.

## Workout timer (2026-10-16)

Built on the timestamp engine and `loadTimerProgram()`; free mode (no program) is unchanged apart from the small "Next:" line.
- **Builder:** `compileTimerConfig(cfg)` turns `{work,reps,repRest,sets,setRest,leadIn}` into a phase list (GET READY lead-in is phase 0, set rest replaces rep rest, no trailing rest, tags "REP r/R · SET s/S"). Loaded with `meta {kind:"custom"}`; `timerProgramDoneHook` ignores custom. Only the Reset *button* keeps a custom program (`resetTimer({keepCustom:true})`); every other caller clears it.
- **Controls:** `timerSkip(dir)` and `timerAddMs(15000)` work on programs only (custom and workout steps); `timer.extraMs` tracks +15s so Back and the progress bar stay right. Skipping past the end uses the same `finishTimerProgram()` as a natural end.
- **Rest that starts itself** (2026-12-23): `settings.autoRest` (Settings -> Rest, default on). `startAutoRest()` from `logAttempt()` loads one REST phase of your rest length
  as `meta {kind:"autorest", attemptId}` and starts it; it ends on the work bell and goes straight back to a free timer (`finishTimerProgram`). Only on a free timer: a running
  or loaded timer, or an open workout step, is left alone. Logging again restarts it, Undo / delete of that climb clears it, and presets, lengths and the plan's timer stay usable
  during it (`autoRestOn()`). The log dock shows the rest left. Tests: "Auto rest:".
- **Sound:** `settings.timerVolume` (70 = original loudness), `timerVibrate`, `timerVoice`. Timer-only: games use `gmSfx`/`gmBuzz` and are not affected. The tones themselves are `timerTone()` (see Sounds). Beeps stay the source of truth; speech is additive.
- **Full screen:** `timer-full` CSS overlay on `#timerCard` (no Fullscreen API). Escape/Exit leaves; it also leaves when the session view hides.
- **Saved timers:** `state.customTimers` (cap 30, normalised by `normCustomTimers()`); pinned ones are chips at the start of `#presets` in Simple and Advanced, the builder and save/rename/delete are Advanced only. Reset progress keeps them; Reset all data clears them. `planFor()` never reads them.
- **Per-set log:** see the Workouts section above. Off by default, Advanced only.
- **Tests:** `dev/tests.html`, sections "timer builder", "skip", "sound", "full screen", "saved custom timers", "Set log".

## Home, calm and fluid (2026-12-23)

Owner: Home was "getting busier but looking messier"; climbing should be "natural and smooth", "no glitching between poses", and removing things is fine. No new art.
- **Pets are smaller** (dogs `w` 14, cat 11.5, birds 7, squirrel 8.5) and sit on real things. `petPerches()` lists every edge on screen: the top of a hold, hangboard or picture (`PET_TOPS`,
  fractions of the picture) plus ledges painted in each room (`PET_LEDGES`, scene fractions; **a new room needs a row**). Spots under the top buttons, at the crop or by his head are dropped.
  Floor pets take the clearest floor (`petFloorSpot`), away from decorations, his legs and each other. `.character-scene` is isolated, so pets sort by depth and never cover the buttons.
- **Birds make room:** a bird sitting on the climbing board, or on the piece he is hanging from, flies elsewhere (`petLeaveClimber`), and those spots are not offered while he is there.
- **One thing at a time** (`petAmbient`): by themselves only one pet acts, 4 to 8 s after the last thing that moved, never while the climber moves.
- **Pet motion** (`petMove`): walks ease in and out and the legs follow the ground covered (`PET_STRIDE`), flights are an arc with a bank, pose changes go through a dip (`petPose`), a reaction by itself starts where the idle
  loop ends (`p.next`). Sleep holds the curl-up clip's own last frames (no swap to the `asleep` sheet on Home) and waking plays it backwards. The ball bounces, rolls and has a shadow.
- **Pet art cleaned:** `dev/pet-despill.py` took the teal backdrop tint off the dogs, cat and squirrel and pink scraps off `green-fly`. File names are the same, so the blob ids in `IMG.pets` still
  point at the OLD pictures: **re-upload the sheets of maggie, pablo, cat and squirrel and `green-fly` and update their ids before the next Artifact publish** (rule 2). The installed app has the new ones.
- **Light:** each room tints its pets (`--pet-light`), contact shadows, and `.scene-layers::after` dims the room's edges.
- **Dock:** Start and Customize share one row (`.dock-main`), which gives the room about 50 px.
- **Climbing** (replaces the "swing" in Home climb): `climbMoveDrawings` / `climbPreviewSpec` play let go, pull up, reach, catch. His body follows one cubic about the holding hand through all the drawings and each drawing shows only
  near its own place on it; both mid frames are used in every move. The holding hand is exact at both ends and may give up to about 7 px mid-move, so the body never hops. Moves are 440 ms, faster after a finger.
  With an outfit (no mid frames) it is stance to stance, up to about 40 degrees of turn. Hanging sways about the hand (`hangSettle` / `hangStill`, the `rotate` property on `#characterBody`).
- **Floor climber:** he steps the way he faces and turns only at the end of his floor. A breath is 3.4 s and one movement: `mascotFadeTo` fades the next chest drawing in over the current one. That is only for these
  near-identical drawings; never cross-fade two poses.
- **Tests:** "Pets on Home:", "Home climb: a move ...", "Home: a breath ...", "Home: the climber keeps walking ...". Not verified on a real phone.

## Steady light and the hangboard's mount (2026-12-23)

Owner: "glitchy lighting on the character", rarer ones on the pets, and hangboards that "look like they are floating".
- **Climber art:** `dev/climber-light.py` evens the painted light on the head (one cheek was bluer, and jumped sides when he was mirrored) and matches skin, shirt and shorts between poses.
  Done for `default/` and `variants/nopack/`, their faces and the five move sheets; run it **once** on any new frame of those looks. Desert, slate and moss are untouched. Outlines (alpha) never change.
- **Pet art:** `dev/pet-steady.py` holds each clip to the light of its first frame, so a loop doesn't blink when it restarts. Run it on any new sheet (`--report` measures).
- **Pet clips:** `petPlay` keeps the old picture until the new sheet has loaded (`p.wait`, `PET_SHEETS`), instead of going blank.
- **Lamps** swell slowly (`lampFlicker`, 11 s, 7%): a quick dip reads as a glitch on him.
- **Hangboard:** `mount:` on its `ACCESSORIES` row draws `assets/decor/hangboard-mount.webp` (posts from the ceiling and a plank, made by `dev/hangboard-mount.py`) behind it; the mount follows it in Arrange.
  It may hang in a room's `rig` area (`ROOM_ZONES`), which only the hangboard uses, and stays clear of the climbing wall. `--mount-light` tones it per room.
- **Before the next Artifact publish** (rule 2; file names did not change, so nothing warns): re-upload every `default/` and `nopack/` climber frame, the default faces, the five move sheets
  and all pet sheets, and update their blob ids. `IMG.decor.hangboardMount` has no blob id yet. The installed app has the new ones.
- **Tests:** "Steady light:" and "Hangboard:". Not verified on a real phone.

## No buckle on his back (2026-12-23)

Seen from behind, the climber has a plain belt: no buckle, no fly (Hayden). `dev/buckle-off.py` painted it out of 7 drawings (once; the originals are in git before that commit):
`climb-chalk-up` in all five looks, and `climb-hang-two` and `climb-mid-reach-left-v2` in No backpack (the pack hides it elsewhere). Outlines didn't change.
File names didn't change either, so before the next Artifact publish re-upload them; that adds `climb-chalk-up` of `sandstone`, `slate` and `moss` to the list above. The recoloured `outfit/shorts` `climb-chalk-up` layer lost a sliver that covered the buckle (re-upload it too). New back views must follow this.

## Small touches on Home (2026-12-23)

Joins between moments, no new art, nothing extra happening by itself.
- **Pets change pose cleanly:** every clip starts and ends sitting, so `petMidway` says when a cut would jump; then the change goes through the dip (`petPose`). `petWake(p, then)` gets a pet up
  from however far it has lain down (the curl-up clip backwards), also before it fetches or flies. An awake pet is picked to fetch first.
- **Birds:** one turning in the air bends its path from the way it was going (`trip.turned`). On the climber's head it follows his breath every frame and leaves the moment he moves; he takes no step by himself while one sits there.
- **Ball:** let go in the air, it falls, bounces and rolls home (`petBallDrop`). Pets don't sit on it.
- **A changed layout** (room, decorations, size) stops trips and any ball in flight (`petBall.go`) and re-seats everyone.
- **The climber notices** (`petDelight`, existing faces): surprised then pleased when a bird lands on him, pleased when the ball comes back. Pets fade in instead of popping in, also after Arrange.
- **Tests:** "Small touches:". Not verified on a real phone.

## Bending climber (the climb in every room, approved 2026-12-24)

On the wall the climber is painted pieces that bend, not a set of drawings. Hayden approved the plain climb ("much better!") after rejecting PR 89's version (knees pressed together, odd legs). **Every room**:
the Home Wall uses its `climbBoard`, the others their `ROOM_ZONES` board, each with its own light (`BEND_LIGHTS`). All in the `BEND CLIMBER` block in `crux.html` (inside Home climb), plus `if(c.b)` branches in the Home climb functions.
Judge any change by stills beside the painted `climb-reach-left/right` and real climbers. `dev/motion-check.py` passed the rejected climb, so it proves nothing about looks.
- **One source:** the movement is `dev/rig/climb.js`, the drawing and the cloth `dev/rig/climb-draw.js`. `python3 dev/rig/into-app.py` copies both, and the table of pieces, between the `CLIMB-RIG` marks (`--check` compares). Never edit
  them inside `crux.html`. The dev page is `dev/climb-rework.html`. The painting guides in `dev/keyposes/` are made from climb.js: remake them if its numbers change.
- **Pieces:** `dev/rig/cut_back.py`, then `dev/rig/cut_climb.py`, cut them into `assets/mascot/climber/bend/back.webp` and write the table. **No blob id yet: upload the sheet before the next Artifact publish** (rule 2).
- **Looks and clothes (2026-12-24):** every climber and every outfit. `dev/rig/cut_looks.py` (run after `cut_climb.py`, before `into-app.py`) makes `look-<variant>.webp` (that climber's own paintings through the same cuts; the shirt and shorts
  his pack hides are the default's cloth in his colours), `wear-<art>.webp` (greys for shirt and shorts, dyed shoes and bag; tinted in the app like the floor layers) and `hat-<art>.webp` (back, front, side; table `BEND_HATS`). All sheets but the hats
  share the layout of `back.webp`. `bendLook()` says what he wears, `bendDress()` paints it; only what is worn is downloaded. A new outfit **art** or climber needs a sheet here, else he climbs in drawn frames (Home Wall only), as in a browser
  without WebGL2. A slot the floor climber never shows (`outfitSkip:{slot:true}`) isn't shown on the wall either. No blob ids yet (rule 2). `BEND_LIVE = false` switches it all off.
- **How a move goes** (2026-12-24, Hayden: "looks a little odd still ... dialed in more and more"): compare stills with a real climber, most noticeable fault first. The free foot stays in its own lane (`DROP`, `LANE` in climb.js), trails long while
  the other leg pushes, then the knee comes up and out: never both feet together under him. The hand goes out wide and lands as the body tops out; the trunk leans in, twists and stretches. `BEND_BEAT` is the speed through one move; pauses, holds and pace differ from move to move.
- **Painted cloth** (`dev/rig/painted/`, `cut_painted.py`): his shirt's back, sleeves, belt and shorts are paintings made for these pieces. Tried and left out: the painted arm (its cracks are far bigger than the rest of him) and the shoes from behind (they can't stand on a hold side on).
- **By himself** (`bendAutoGo`, about 35 s after opening, then every 80 s or so; when he is busy it asks again 15 s later): on a quiet Home he goes up, rests, leaps or tries a reach, climbs down another way or hops off. Any touch makes it your climb (`c.auto = null`). Never with reduced motion, a sheet open, a pet busy or on him.
- **A new room:** give it a `ROOM_ZONES` entry whose first `board` polygon (percent of the scene, convex) is the climbing wall, and a `BEND_LIGHTS` entry (`dir` towards the light, `key` its colour, `pow`, `amb`, `shadow`). He climbs on the holds
  people place there; a natural wall can list its own features in `BEND_ROCK`. In the painting: the wall on the LEFT (he turns left to face it), at least 60 px of it on screen near its foot at 375 px, tall enough for a few moves, and no big painted holds in its middle. Add the room to the per-room "Bending climber:" test.
- **The body** is solved in three dimensions (knees turn out over the foot, limbs keep one length) and drawn flat. In a move: hips over the high foot, that leg pushes, the hand goes as he comes up, the free foot follows last.
  A pose is a function of `s` (2.35 = a third of the way into the move that leaves stance 2), so a finger can stop or reverse a move.
- **Route: only holds that are there** (2026-12-24, Hayden: "I want the holds that are customized to be there to be the holds that are used"). Never draw a hold for him. `bendWall` lists what is on the wall: the holds placed in Customize that sit on
  the board, the two level-8 gear holds, and rock features (`BEND_ROCK`, percent of the painting; only the Crag has any). `bendSearch` finds a way over them that his arms and legs really reach (`bendTry` checks every move), so few holds make a
  short climb: with one he hangs there, with none he can't start (`bendRoute` is null) and slides down if he is dropped on the wall (`bendSlip`). Feet use a hold when one is close enough, else they press on the wall.
  A hold moved, added or removed changes his way at once (`R.sig`, `bendRehang`); a tapped hold gets a new way there (`bendPlan`).
- **Kinds of moves** (`STYLE` in climb.js, picked by `bendKind` from the spacing of the holds): reach, flag, snatch, twist, cross, match, jump, long. A far hold is a leap, a long slow reach (`long`, feet stay on) or a twist, by chance (`bendNames`). His head leads (`P.peek`, `gaze`): the back of the head slides round inside its own outline, never a real turn, which showed a seam. `fit` puts hips and chest where every holding hand and foot reaches; `flow` averages the fits just before and
  after, which is what keeps the body from jerking (test: under 9 rig units of change per 1/60 move). A limb about to land or let go counts as holding a little early (`handSlack`, `footSlack`). A foot that passes close to his hip, or a hand close to his shoulder, keeps its knee or elbow out to the side (`tuck`, `fold` in `solve`): worked out exactly, the joint whips round there.
- **Pace and rests:** `BEND_PACE` 0.87 moves a second, times the kind's own pace. Resting, he shakes out an arm, chalks, looks up, shifts his weight or tries for a hold out of reach (`bendRestGo`), never the same twice running. At the top of his way he may leap for a hold (`bendLeap`). So does a finger that pulls him more than 0.8 of a move past his last hold and lets go (`bendUp`; not when the drag is cancelled). A leap keeps the mode `"wall"` and marks itself `act.leap`, which is how `bendInAir` lets a press catch him in the middle of it.
- **On and off** (`bendMount`, `bendFall`, `bendAcross` to and from a hang): `bendTo` blends two poses with each hand and foot on its own clock, and an arm never stretches: a hold too far away is reached for.
- **The turn** between facing us and facing the wall is real, not a flat flip: `P.yh / yc / yp` say how far head, chest and hips are turned (0 or 360 = his back, 160 = the front drawings' angle), head first and hips last
  (`bendTurn`). climb-draw.js lays the back and front paintings on round shapes (`wrap`, `skull`) and hides what faces away. The front pieces come from `dev/rig/cut_front.py` (run by `cut_climb.py`). The side of his head, which no painting shows, is `skin`: pieces of the clay on the back of his head laid together (`quilt`), lit from crown to chin like it. Never cross-fade front and back.
  **In mid-turn nothing may cut through anything (2026-12-25, Hayden: "things tuck and clip", the arm most):** the pack is one box (`packs`: painted face, one side, straps on the shoulders; the painted front rope slides in behind it). The sleeve is as long as the upper arm looks and its end
  rounds off when we look into it. A forearm nearer to us than the elbow is drawn over the sleeve, and over his head when it is that near (`late`). Behind the front shirt's strap is cloth, not the arm that was painted there (`cut_front.py`). Judge it by a film of one full turn on every climber and outfit.
- **Carried by the finger** (`bendCarry` ... `bendCatch`, mode `"carry"`; 2026-12-24, Hayden's idea): picked up on the floor, off a perch, by a long press on the wall or by pulling him sideways off it (`bendPluck`), he hangs from the
  finger by the back of his shirt. Body and legs are two damped pendulums driven by the finger; the point is `BEND_FINGER_UP` px above a fingertip. Over the wall he turns to it and shrinks to climbing size. Let go on the wall
  he takes the nearest holds (or the hold he is dropped on, exactly); near a hold too low for his hands he takes the nearest one he can hang on instead of leaving the climb to dangle from the low one (`bendTooLow`), and after a breath climbs up to 3 moves on by himself (`b.onward`); on another target he goes there (`bendLeave`, `bendSettle`); anywhere else he drops to
  the floor. Escape, a lost window, a resize and leaving Home end it. Reduced motion, other looks and outfits keep the ring gesture.
- **Loop:** one `requestAnimationFrame` loop, only while he is on the wall. Reduced motion places poses with no loop. Nothing is saved.
- **Tests:** "Bending climber:" in `dev/tests.html`, which turn it on with `__cruxClimb.bend(true, cb)`; the older Home climb tests run on the drawn frames (`bendUse` is off under `__cruxTest`). Not verified on a real phone.
- **Bend studio** (`dev/bend-studio.html`, how-to in `dev/studio/README.md`): the dev-only tool for making other paintings bend (cut, joints, poses, motion check, save a rig, a still pose or a 48-frame sheet).
  Never shipped, not used by the app. After changing it or a rig, run `node dev/studio/try.js`.

## Pet sizes and Pluto (2026-12-24)
Hayden: Maggie and Pablo are 5 lb, Pluto (Hayden's nephew's cane corso) is 140 lb. Maggie and Pablo `w` is 9.5 (was 14; the 44 px tap box stays); Pluto `w` 22, the biggest pet.
- **Pluto** (`PET_DEFS`, art `pluto`, last in the list): hidden in a new save (`petsHidden` default has `"pluto"`; shown under Customize > Room > Pets out). Sheets so far: `idle` (256x240 cells), `curlup` and `asleep` (288x200, `PET_ANIM.pluto.lie`). Painted from Hayden's photos (refs and brief: project files `pluto/`, not in the repo). Blob ids empty until uploaded (rule 2).
- **No walk, pickup or carry sheet yet** (needs the PC, from 12-30): `petWalk` and `petFetcher` skip a pet with no `walk` sheet, so he stays where he sits and never fetches; ambient sleep only if he has `curlup`. Missing clips fall back to `idle` in `petPlay`.
- **Lying cell:** a pet may have `lie:[w,h]` in `PET_ANIM`; `petPlay` uses it for `curlup`/`asleep`, `petFloorSpot` keeps room for the wider shape at both edges. His curlup clip only breathes (no lie-down motion), so sleeping and waking go through the `petPose` dip, not a backwards play.
- Floor pets are placed biggest first (`petsSync`), so the small dogs make room for him. Tests: "Pets on Home: Pluto ...".

## Pet rest buddy (2026-12-21)

`settings.petBuddy` (default "maggie", "" = none; picker under Pets out in Customize) puts one pet on the timer card while `settings.pets` is on. It naps in a rest, a parrot counts the last 10 s, and it reacts to Flash / Send / Fall, pause, and a tap. `restBuddySync()` (from `renderTimer`) sets the mood; small CSS `data-fx` moves add the rest (ranked list from Gemini). New painted pet poses can replace those later. Tests: "Rest buddy:".

## Timer presets (2026-12-21)

Quick-start chips sit under Start/Reset (one scrolling row, no need to open Timer settings). Max Hangs and Repeaters load a whole program; the others set the free work/rest timer. Times are practitioner guidance, not firm standards, and stay editable:
- Reset (2026-12-23): Start/Pause is the big button; Reset needs a second tap within 3 s while a free timer is in a work phase or any loaded program is running (not a free rest, auto rest or a paused clock). Play while you rest is hidden during a program's 10 s GET READY.
- Max Hangs: 10 s hang, 3 min rest, 5 sets ([Performance Monastery](https://theperformancemonastery.substack.com/p/max-hangs-protocol); long rest for maximal efforts: [review](https://pubmed.ncbi.nlm.nih.gov/17194236/)).
- Repeaters: 7:3 x 6, 3 sets, 3 min between sets ([forum summary](https://www.mountainproject.com/forum/message/109394192), which says 2 to 3 min).
- 4x4s (2026-12-23): loads a program, 4 rounds of 4:00 work / 4:00 rest (no trailing rest), so it ends itself; 4 problems back to back per round, about 4 min between sets ([Gripped](https://gripped.com/?p=46491)). The 4:00 work time is a cap, not from a source. Limit bouldering: 3 min or more between attempts. ARC: 20 min blocks (the ARC example workout).
- No campus preset (injury risk). Hangboard protocols are never auto-suggested.

## The Wall (beta, removable)

The Wall is a streak ladder, added 2026-10-04. Each day you log something, your climber moves
up one hold:
- **What counts:** a session with climbs, a finished workout step, or a rest day.
- **Unlocks:** every hold unlocks something, and every 7th hold is a ledge with a bigger prize.
- **Where it lives:** a card on Home, and its own view (`view-wall`).

**How it works:**
- **Holds aren't stored.** `wallDayMap()` works them out from sessions plus `state.restDays`.
- **Saved data** is only `state.restDays` (local day numbers from `planDayNum`) and
  `state.wallSeen` (how far the climber animation has played).
- **Unlocks are display-only for now,** except the four climber moves and the Home Wall gym
  (hold 21). Other unlocks don't give Garage items yet, and the copy says so. Moves are real: your climber does the newest one after
  each unlock card closes, and tapping your climber cycles through the ones you have
  (`WALL_MOVES`, `wallPlayMove()`).
- **The climber on the Wall** chalks up, reaches, pulls up and catches the next hold (`wallHop()`),
  sits on a ledge (now and then glancing at the prize), stands on the summit lip waving the flag at
  hold 42 (`wallIdleTick()`), and a rest day's unlock card shows the tea pose. The two summit-flag
  frames are wider than the standard canvas (`PadX` in `HeadFit.cs`), so `wallShow()` draws them at
  141% width.
- **The art** is in `assets/wall/`, made by `dev/build-wall-art.ps1` from ChatGPT's sources
  (the originals are in `../art-source/wall/incoming/` for round 1 and `incoming-2/` for round 2,
  which uses the `r2_` names). The ceiling texture comes from `dev/build-room-art.ps1`. It's
  uploaded, with blob ids in `IMG.wall`. The prototype page is `dev/wall-prototype.html`.
- **The climber poses** are in `assets/mascot/climber/default/{climb,sit,rest,move}/`. They're
  made by `../art-source/tools/normalize-wall-climber.ps1`, which locks each head to idle-01
  (`HeadFit.cs`) and removes the soft glow ChatGPT left around some frames. A new pose goes
  through that script, never straight from the generator. The snow summit and autumn ledge
  sources are unused, kept for seasons.
- **Some round-1 cutouts were clipped at their edges** (shoes, string lights, shelf, gear bag and the
  purple, grey, blue and red holds). Round 2 redrew them cleanly, and the old versions are out of
  use. The hold rotation is `WALL_HOLD_ART`: 21 whole pieces, picked with a stride of 5.
- **Seasons:** autumn leaves on the shelves (Sep-Nov) and snow on the summit (Dec-Feb), from the real date
  (`wallSeason()`; Developer tools can force one). The seasonal pictures are cropped to overhang the plain ones by
  known amounts (numbers in `dev/build-wall-art.ps1`); do not re-export one without the other.
- **Streak rescue:** if yesterday is missing but the day before was logged, Home offers "Log it as a rest day"
  (`wallRescueBtn`, in `renderWallCard()`).
- **Hold sizes** come from each picture's proportions (`WALL_HOLD_SHAPE`, `wallHoldSize()`), so every hold
  has about the same visual weight; thin holds stay nearly level. A new hold picture needs its proportion
  added there (short side over long side), and the Garage decoration holds in `ACCESSORIES` are sized the same way.
- **The Wall** also has Me / Top jump buttons, and the end-of-session summary offers "Climb a hold on the
  Wall" when the session earned a hold you haven't watched (`wallEndSummary()`, the sixth `// THE WALL hook`).
- **Painted icons** (`r2_icon_*`) are on the Climb / Workout / Rest day buttons and the unlocks
  pill. Prizes stand on `r2_plinth` in the unlock card (a gym shows as a tilted photo instead).
  Above the top-out is a CSS ceiling using `r2_ceiling.jpg`.
- **The summit's lip is the last ledge** (hold 42), with a CSS ceiling above it. The next-unlock
  tag is placed beside or above the next hold, away from your climber (`wallPlaceTag()`).

## Rooms (the gyms)

Five painted rooms: The Garage, Home Wall (level 8), The Local (15), The Mountain Club (24) and
The Dream Gym (40). Home Wall also unlocks at Wall hold 21.
- **Each room** is an entry in `ENVIRONMENTS` in `crux.html`: `bg` (the painting and its `floor`
  line), `thumb`, and `fx` (lamp glows and drifting motes). `paintedRoomSVG()` scales every painting
  so its floor line lands on `ROOM_FLOOR_Y`, the same line the Garage uses, so the climber, gear and
  decorations stand on the floor in every room. To add a room, add an entry, its images in
  `IMG.rooms`, and its five decorations in `ACCESSORIES` (with `from`).
- **Decorations** work in any room; the ones that belong to a room (`from`) appear in Customize once
  that room is unlocked. They're placed with `foot` (the bottom edge) or `y`, and `ar` (height over
  width of the trimmed picture). Arrange mode lets people move any of them.
- **Decoration zones (2026-12-19):** `ROOM_ZONES` lists, per room and in % of the scene, where the climbing wall (`board`), back wall (`wall`),
  beams / headers (`beam`) and floor line are in the painting (convex polygons). `DECOR_ZONE` says which of those suit a piece: holds = `board` only,
  hangboard and campus rungs = `wall` or `beam`, rings = `beam`, print / map / ice axes / shelf = `wall`, anything not listed = floor.
  `decorSnap` moves a piece to the nearest allowed spot; `decorPosition` uses it for presets and old saved layouts (display only, the save isn't rewritten)
  and Arrange uses it while dragging. `showDecorZones` lights the allowed places while a piece is held.
  **Angles:** `decorTransform` lays a hold in the climbing wall's plane (per room, per spot: `lean`, `tilt`). Back walls face the viewer, so pieces there stay square.
  A tap on a floor piece in Arrange mirrors it (`flip:true` next to x/y in `decorPositionsByEnv`; not the beanbag). These are angles made in code, not new pictures.
  A new room needs a `ROOM_ZONES` entry; a new hanging piece or hold needs a `DECOR_ZONE` entry. Don't reuse `climbBoard` for this: it switches on the Home climb.
- The `r2_hold_{red,grey,mint,sand,navy,yellow,wood}` and `r2_icon_{workout,unlocks,rest}` pictures (local image generator, picked by the owner 2026-12-19) are uploaded; the red and yellow ids are also in `WR_HOLD_ART`.
- **The art** is made by `dev/build-room-art.ps1` from ChatGPT's sources in
  `../art-source/rooms/incoming/` (backgrounds and thumbnails are JPEGs, decorations are trimmed
  PNGs). Backgrounds load only when their room is on screen.
- **Developer tools** are hidden until you tap the Settings title five times (or open the page with `?dev=1`).
  They hold "Pretend level" (raises the level that gates rooms, gear and badges; it never changes XP or
  history, see `recomputeProfile()`), "Pretend Wall streak" (fake days for the Wall, never saved as
  history, see `wallDayMap()`) and "Preview every gym".
- **The celebration card** (`celebrate()`) shows when a new gym or new gear unlocks, one at a time,
  and on every 5th level that unlocks nothing else (`celebrateLevel()`, with the level badge and the
  cheering climber). A pretend level shows them too, which is how to test them.
- **A room's painting rules** (floor line, empty middle, calm bottom-right corner) are in
  `docs/art/ROOMS-BRIEF.md`.

## The Crag (2026-12-24)

Sixth room, outdoors: a sandstone boulder at sunset (`crag` in `ENVIRONMENTS`, open from the start (`noAuto`: Auto never picks it), art in `assets/rooms/crag/`, blob ids empty until uploaded, rule 2).
- **Own short add-on list:** `decorOnly` on the room limits Customize > Decorate (and what is drawn) to Rope Beam (`hangbeam`, two-hand hang, `rig` zone), Crash Pad, Desk Fan, Cooler (stand perch) and Camp Chair.
  The three new pieces carry `only:"crag"` so no other room offers them; a piece's `inRoom:{crag:{x,foot}}` sets where it starts there. Saved decorations are not touched: pieces outside the list are just hidden in the Crag.
- **Climbing:** the boulder face is `ROOM_ZONES.crag.board`, light is `BEND_LIGHTS.crag`; the bending climber finds his own route. The painting's grass line (930) is above the climber's floor line, so the room is pinned to the top and `floor` is 76.
- Tests: "Rooms:" (the Crag test).

## Art briefs for ChatGPT

- **`docs/art/WALL-ART-BRIEF.md`** is round 1 and **`WALL-ART-BRIEF-2.md`** is round 2: both done and
  in the app (round 2 skipped the optional extra climber poses).
- **`docs/art/ROOMS-BRIEF.md`**: done and in the app (four rooms, 28 images).
- **`docs/art/ART-BRIEF-3.md`**: made and mostly in the app (originals in `../art-source/round3/`).
  In use: the seven painted Home icons, level badge, empty-logbook picture, the clean hangboard and
  mountain print, and the climber poses (summit flag, cheer, chalk-up, ledge look). Not used yet: the
  app icon (a home-screen icon needs the page installed as an app), the mono app icon (rough edges, needs
  a redraw) and the streak banner. Home art lives in `assets/ui/` so it survives removing the Wall.

ChatGPT makes the images in its own folder; Claude copies them to `../art-source/.../incoming*/`,
exports them, uploads them and wires them in.

**Rooms use the Wall in one place:** a gym can have `wallHold`, and `unlockedEnvironments()` then also
unlocks it at that Wall hold. That is the fourth `// THE WALL hook` line.

**The owner may remove it if the art doesn't come together. To remove it:**
1. Delete every block between `THE WALL` and `END THE WALL` markers in `crux.html` (CSS, Home
   card markup, the view markup, `IMG.wall`, and the JS block).
2. Delete the six `// THE WALL hook` lines (in `switchView`, `renderHome`, `unlockedEnvironments`,
   `renderSettingsModal` and `showEndSummary`), the summary's Wall button, the "THE WALL dev tools" block in the Developer settings, and the
   `devWallDays` and `devSeason` settings.
   Keep `assets/wall/` files `rays`, `sparkle`, `r2_plinth`, `r2_lights`, `r2_hold_*`, `r2_shelf`,
   `r2_shoes` and `r2_gearbag`: the celebration card and Garage decorations also use them.
3. Delete the Wall tests in `dev/tests.html`, the `assets/wall/` folder, and the climber's
   `climb`, `sit`, `rest` and `move` folders. **Home perch uses `IMG.wall.cl_reach_l/r`, `cl_pull`, `cl_chalk`, `cl_sit` and `cl_sit_look`**
   (the climb and sit frames). If any of those six is missing, `perchWallArt()` is false and the perch falls back to `stand` / `beside`;
   that clean fallback only holds for a partial removal of the climb / sit frames. Removing the whole `IMG.wall` breaks the existing ACCESSORIES lines
   that use `IMG.wall.*` pictures (the Garage decorations), so keep those regardless.
4. `restDays` and `wallSeen` can stay in saves: they're harmless. Or remove them from
   `defaultState`/`normalizeState`.

To switch it off without deleting anything, set `WALL_ENABLED = false`.

## Real coaches (planned, not built)

The design for linking athletes to real coaches is in `docs/coaching/DESIGN.md`, with a draft
database schema in `docs/coaching/schema.sql`.
- **Hard limits:** no messaging, chat, comments, feeds or followers. The only text allowed is a
  coach note on a workout and an athlete note on a result.
- **Don't start a phase without the owner's go-ahead,** and say which phase you're working on
  in commit messages.
- **The workout format** in DESIGN.md section 5 is the shared contract. Don't change it in one
  place only.
  - It has six primitives: instruction, timed, intervals, climbing, setsReps and rest.
  - Templates are frozen into assignments.
  - Training blocks are real objects.
- **The model was approved on 2026-10-04,** with all three open questions answered as proposed.
  Phase 0 is built (see Workouts above). Phases 1+ need the owner's go-ahead.

## Log sheet and sharing

- **Recent climb names:** the log sheet's climb-name box shows up to three recent names as chips (this gym's
  first), filtered as you type (`recentClimbNames()`), instead of the browser's long dropdown. The attempt editor
  still uses the old dropdown.
- **Share a send:** the end summary ("Share your best send") and the attempt editor ("Share this send") draw a
  1080x1350 picture on a canvas (`drawShareCard()`): the current room, your cheering climber, the climb, grade,
  gym, date. Nothing is uploaded: it is saved with the `downloads` capability (the iPhone Claude app opens its
  share sheet; elsewhere it downloads). If a picture fails to load, the card is still made without it.

## Coach (AI, being phased out)

The AI coach writes a short debrief of a finished session, and a "what to try next" tip for a
project. It uses the published page's `sample` capability (see `/* ---- coach ---- */` in
`crux.html`).
- **Only on a tap, never automatically.** Each answer uses the viewer's own Claude usage, and the
  first asks permission.
- **Fully hidden where Claude isn't available,** including local testing. Use the fake Claude in
  `dev/tests.html` to see it locally.
- **Session debriefs are saved** on the session as `coach: {text, ts}`.
- **Keep the privacy note** in the Safety, privacy & terms sheet accurate if what's sent changes.

## Tests: run them before every commit that touches `crux.html`

Open http://localhost:8765/dev/tests.html (any static server pointed at this folder works). It
loads the real `crux.html` with its own private, in-memory save, so it never touches real data.
On a server with no `/_blob` route the tests make the app load `assets/` (`window.__cruxAssets`, test-only); `dev/serve.js` answers `/_blob`.
It runs about 40 checks in roughly 2 minutes:
- logging, Undo, sessions and reloads
- the save key
- old-save migration and backup import/export
- every project rule
- Today's plan, and every workout step type on the real timer
- that only the climber art is used
- publish readiness

**From a terminal or CI (2026-12-26):** `node dev/run-tests.js` runs the same page in headless Chrome or Edge and exits
non-zero on a failure; `node dev/run-tests.js "Home perch"` runs a subset. No packages needed (Node 22+). GitHub runs it on
every pull request (`.github/workflows/tests.yml`).

- **All checks must pass before you commit.** A FAIL means you broke something the owner relies
  on. Fix the app, not the test. Change a test only when the owner has explicitly changed the
  behaviour it checks, and say so in the commit message.
- **A WARN isn't a blocker for local work,** but it must be cleared before publishing. Right now
  it lists images with no uploaded copy.
- **New behaviour the owner cares about gets a test** in `dev/tests.html`.
- **Results** are on the page, in `document.title` ("Crux tests: PASS …" or "FAIL …"), and in
  `window.cruxTestResults` for scripts.

**`node dev/ask-gemini.js "question" [files]` (2026-12-26):** the same free-tier second opinion through the API, with no CLI to
install (Node 18+, Mac or Windows). Reads `GEMINI_API_KEY` or `~/.gemini/.env`, falls back to another model when one is busy,
and refuses files that look like secrets or save files. The free-tier warning above still applies.

## Working practice

- **Git is the safety net.**
  - Commit before you start and when you finish, with a clear message.
  - Don't leave work uncommitted, and don't make `*.before-x.html` backup copies; use a commit instead.
  - The `art-source` repo is separate and needs its own commits.
- **One assistant at a time on `crux.html`.** It's one large file, and parallel edits clobber each
  other. Check `git status` and `git log` first, so you know what changed since you last looked.
- **Testing locally.**
  - On this machine (Windows), Python and Node are not installed. The local server is a
    PowerShell HttpListener defined in `.claude/launch.json` and served at
    http://localhost:8765/crux.html. Any static file server works too.
  - Before testing, back up the save (`localStorage["crux-app-state-v2"]`), and restore it when done.
  - Fake test climbs are fine.
  - Check both desktop and phone widths (375 px), with no horizontal scroll and no console errors.
- **Match the existing design.** Use the CSS variables on `:root` (they already handle dark mode),
  the existing `.btn`, `.chip`, `.link-btn` and `.composer` styles, and plain-English UI copy.
- **Report back plainly:** what changed, how to try it, what you tested, and anything you skipped
  or weren't sure about.

## Gemini CLI (second opinions, 2026-12-19)

The Gemini CLI (`gemini`, installed globally with npm) is on the Windows PC. It runs on a free
Google AI Studio API key read from the user env var `GEMINI_API_KEY`.

- **Never commit the key.** It lives only in the Windows user env var (or a local `.env`, which
  `.gitignore` excludes). Don't print it in logs or replies.
- **Free tier only.** The key's Google Cloud project has no billing account. Free-tier prompts may
  be used by Google to improve its products, so don't send private code or personal data you
  wouldn't want shared. Gemini image generation needs paid billing, so it is not used for assets;
  art stays with the existing art tools.
- **When to use it:** a second look at a UI screenshot or art asset, or a second opinion on a
  tricky state or architecture bug. Claude stays the one that edits the code; treat Gemini's answer
  as advice to check, not as instructions.
- **How:** headless, one prompt per call, from PowerShell. Call `gemini.cmd` (script execution is
  off on this PC, so plain `gemini` hits the blocked `.ps1` shim) and pass `--skip-trust` for headless runs.
  `~/.gemini/settings.json` must have auth `selectedType` set to `gemini-api-key` (the Google login is
  blocked for personal accounts).
  - `gemini.cmd --skip-trust -p "Reply with OK if you can read this"` to check it works.
  - `gemini.cmd --skip-trust -p "Review @shots/home-375.png for layout bugs at 375 px"` to include a file (the
    `@path` form attaches a file from the current folder).
  - Keep prompts short, and send only the files the question needs.

## Polish 2: motion and small Home touches (2026-12-24)

`POLISH 2` CSS block after MOTION POLISH, and a JS block next to the Home menu handlers. Nothing saved, no art.
- Home menu springs open from its button (items rise in).
- `xpFloat(xp, result)` (hook line after `announceOutcome` in `logAttempt`): "+N XP" floats up off the log button that was pressed (card or dock); skipped under reduced motion.
- `decorReact(el)`: a tap on a piece in the Home room (hit-tested from `#characterScene`, middle 70% of each picture; not in Arrange, not while he is perched or climbing, not on him or a pet) swings hung pieces (`wall`/`beam` zones, with their mount), presses holds in, squashes and hops floor pieces. Uses the individual `rotate`/`scale`/`translate` properties so inline decoration transforms are untouched.
- Tests: "Polish 2:". Not tried on a real phone.

## Polish 3: number bump and calmer celebration card (2026-12-24)
`numBump(id, value)` (hook in `render()` and the Home level chip) gives a changed XP / level number one small bump (`.num-bump`), not on first draw or under reduced motion. The celebration card eases up (`celEase`) and its kicker, title, tag, text and buttons rise in one after another; rays fade in. CSS block `POLISH 3`. Tests: "Polish 3:".

## Living Home (2026-12-24)
`LIVING HOME` JS block next to the Polish 2 helpers. Floor pieces (`roomPieces()`: any decoration whose zone is the floor) react when touched, always settling back (nothing is moved for good, nothing saved):
`soft` (crash pad, beanbag, hay bale) squash, `tip` (ids with "plant") is knocked over about 22 degrees and rocks back up, everything else slides a few px and settles. `roomReact(piece, dir, power)` uses the individual
`rotate`/`scale`/`translate` properties, has a 1.5 s cool-down per piece and does nothing under reduced motion.
- **Pet bump run** (`roomBumpRun`, from `petAmbient`, about 1 ambient turn in 8 for a free pet): trots to the near edge of a non-soft piece and runs into it. Dog power 1, others 0.6. Not birds, not Pluto (he doesn't walk yet).
- **Ball** (`roomBallHit`, hook in `petBallAt`): a flying or rolling ball (busy, not held, moving or in the air) that passes through a piece's middle sets it off in the ball's direction.
- Tests: "Living Home:" (via `__cruxPets.roomPieces/roomReact/roomBumpRun`). Not tried on a real phone.

**Living Home 2 (2026-12-24):** `roomBob(id, power, who)`: a bird or the squirrel landing on a piece (hook in `petFly`'s `done`, perch key minus its digit = decoration id) makes it dip under the weight, or sway if it is hung (wall / beam zones, mount too); the one sitting on it goes along (translate on the pet).
A ball that hits a hard floor piece (the `nudge` kind, e.g. the duffel bag) is bounced back: `petBall.kick` offsets x against its direction and adds a short hop for 480 ms inside `petBallAt` (the real path is untouched). Tests: "Living Home: a bird landing ...".

## Overnight restyle (2026-12-25)

PRs 113-120: wood-plank sheet headers (Settings, Progress, Workouts, Customize, Add a past session, workout editor; Training Drills uses the same plank) and cream/brown panels, one `.btn` construction (2px frame, 12px, 46px tall), 44px taps in the session, toast under the header while the log dock is hidden. All CSS; the plank is `assets/ui/wood-plank.webp` (`IMG.ui.woodPlank`, read by CSS as `--wood-plank`). **Blob id empty until uploaded: upload it before the next Artifact publish** (rule 2). Checklist used: project files `ux-review/ux-checklist.md`.
