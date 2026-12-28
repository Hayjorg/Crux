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

## Feature notes

Design decisions and history for each feature (Pets, The Wall, Games, Timer presets, Climber moves, Home perch
and the rest) are in `docs/feature-notes.md`, under the same headings they had here. Before you change a feature,
read its section there; there's no need to read the whole file. Code comments that say `see AGENTS.md "<name>"`
mean that section. When you add or change a feature, add or update its section there, not here.

## Privacy and safety (2026-12-18)

Crux must never collect or send anyone's data. Keep it that way:
- **No analytics, trackers, ads, cookies, servers or outside fetches.** Saves stay in the person's browser. The only outside
  request is Google Fonts (IP + browser only); self-hosting the fonts is a pending option.
- **Anything from a save or a backup is untrusted** (a backup can come from anyone). `sanitizeImported()` in `normalizeState()`
  makes ids plain tokens and numbers numbers; it never touches real data the app wrote. Every saved string that goes into
  `innerHTML` goes through `escapeHtml()` (escapes `& < > " '`). Prefer `textContent`.
- **Photos and videos load only via `safeMediaUrl()`** (`/_blob/`, `blob:`, `data:` pictures), never another site.
- **Tests:** "Import safety:" in `dev/tests.html`.
- **Optional account (2026-12-20, owner asked; replaces the 2026-12-19 "no accounts" decision).** See "Optional account" in `docs/feature-notes.md`.
  The server must only ever hold data it can't read, and Crux must work fully without an account.
- **Locked backup** (Settings -> Backup, no account needed): the normal backup JSON encrypted on the device with Web Crypto, PBKDF2-SHA-256 600,000 rounds
  (random 16-byte salt) -> AES-256-GCM (random 12-byte iv), file `{ kind:"crux-backup-locked", version:1, exportedAt,
  kdf:{name,hash,iterations,salt}, cipher:{name,iv}, data }` (base64). Passphrase 8+ characters, typed twice, never saved.
  Import backup detects the kind, asks for the passphrase (`#importUnlock`), then goes through `parseBackup()` like any
  backup. Unlock refuses other algorithms and iteration counts outside 100k..5M. Tests: "Locked backup:" via `window.__cruxLock`.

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
