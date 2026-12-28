# Crux: QA evidence for a case study

Facts only, taken from this repository (`Hayjorg/Crux`), its pull requests and its GitHub Actions history, checked on 2026-12-27.
Nothing here is a user count, revenue figure or estimate. Where something was not verified, it says so.

**What Crux is:** a climbing logbook and training timer that runs as one vanilla JavaScript file (`crux.html`, no framework, no build step).
All saved data stays in the person's browser.

## 1. Test inventory

There is one automated suite plus a few small dev scripts. There are no separate unit-test files: the suite is a browser page that loads the real app.

| What | File | What it covers | Run it |
|---|---|---|---|
| **Main suite** (343 `test()` blocks) | `dev/tests.html`, driven by `dev/run-tests.js` | Logging (Flash / Send / Fall), Undo, sessions and projects; saved-data migration and backup import / export; locked (encrypted) backup; import safety against hostile files; timer, presets, workouts and per-set log; "Today's plan"; progress over time; add-a-past-session; forgotten-session and backup reminders; CSV, calendar and .FIT export; Bluetooth heart rate (fake sensor); optional account sync (runs the real `server/worker.js` against an in-memory store); installed-app update banner and service worker; sounds; Customize, outfits and climber variants; Home room, pets, perching and the bending wall climber; games; accessibility checks such as 44px tap targets | `node dev/run-tests.js` (Node 22+, Chrome or Edge, nothing to install). Filter: `node dev/run-tests.js "Import safety"`. Or open `http://localhost:8765/dev/tests.html` after `node dev/serve.js` |
| Game balance bots | `dev/dyno-bot.js`, `dev/route-bot-run.js` (model in `dev/route-bot.js`) | Simulated players of different skill run against the shipped game rules, to check rounds stay winnable | `node dev/dyno-bot.js` and `node dev/route-bot-run.js` |
| **Bend Studio** check | `dev/bend-studio.html`, `dev/studio/try.js` | Dev-only tool for the climber's bending rigs. The script opens every rig in `dev/studio/rigs`, runs the motion check on each move and flags pops, folds, over-stretch and joint jumps | `node dev/studio/try.js` (needs Playwright with Chromium) |
| Motion check (Python) | `dev/motion-check.py` | Motion-quality check of climber moves | Not run for this document |

Test groups with the most checks in `dev/tests.html` (by name prefix): Bending climber 23, Games 21, Home perch 18, Home climb 18, Workouts 11, Dyno 11, The Wall 9. Smaller groups cover Import safety (4), Locked backup (2), Account (3), Account server (2), Export (2), Heart rate (3), Saved data (5), Update app / banner (7), Service worker (1) and Publish readiness (1).

How it runs: `dev/run-tests.js` starts a local server, launches headless Chrome / Edge, loads `dev/tests.html` (which gives the app its own in-memory save, so real data is never touched), prints progress and exits non-zero on any failure. The page also puts its result in `document.title` ("Crux tests: PASS ..." or "FAIL ...").

Checked in this session: `node dev/run-tests.js "Import safety"` on Linux headless Chromium returned `Crux tests: PASS (All 6 checks passed)`. The full suite was not re-run here (it takes tens of minutes).

Project rule (from `AGENTS.md`): run the tests before every commit that touches `crux.html`; a FAIL means fix the app, not the test.

## 2. Defect and regression examples

All are merged pull requests on `Hayjorg/Crux`. Each fix shipped with a new test in `dev/tests.html`.

**PR #124: a late save reply re-enabled automatic account saving.**
- *What broke:* if a save to the account was still in flight when a backup was imported or progress was reset, the late reply switched automatic saving back on, so imported data could overwrite the account copy.
- *Root cause:* a stale asynchronous reply was trusted after the app state it belonged to had been replaced (a race condition).
- *Fix:* replies from before an import, reset or sign-out are ignored.
- *Verified by:* new test "Account: delayed saves and restores stay invalidated after import, reset or sign-out and release busy", which loops over import / reset / all-data / sign-out crossed with a delayed save and a delayed restore. PR description states the full suite then passed 346 of 346.

**PR #126: undoing a climb left a workout step ticked as done.**
- *What broke:* in a workout, undoing or deleting the climb that completed a climbing step left the step marked done.
- *Root cause:* the step's status was never recomputed when a counted climb was removed.
- *Fix:* the step reopens (or shows partial / skipped if the person had moved on).
- *Verified by:* new test "Workouts: removing climbs reopens a reached target and corrects a passed step" (logs a fall and a send, confirms the step is done, taps Undo, checks the step state). Same 346 of 346 full-suite result as above.

**PR #135: a headwear button smaller than the 44px tap target (found by CI).**
- *What broke:* on GitHub's Linux machines the existing check "Customize: Climber | Room tabs, a live preview, Shuffle and Reset, swatch colours and names, 44px targets" failed. It failed in the two Tests runs that got as far as running tests (see section 3). It passed on the author's Mac.
- *Root cause:* one outfit button had a minimum height but no minimum width, so it measured under 44px on some machines (the PR gives no deeper cause; likely a rendering difference, not confirmed).
- *Fix:* one CSS rule, a minimum width to match the minimum height (1 line changed in `crux.html`).
- *Verified by:* the Customize checks pass on the Mac. The PR says plainly that the fix was **not** confirmed on GitHub's Linux machines. This section does not claim it was. A later Tests run (on the PR that added this file, 2026-12-27 19:44 UTC) still failed that same Customize check on Linux, so #135 did **not** clear it there. The real cause was found and fixed in #137 (see section 3): a more specific CSS rule was still lowering the wrapped Headlamp chip to 40px.

Other fixes merged the same day with the same pattern (new test per fix): #125 (typed notes lost when a chip was tapped), #127 (a correct 10th sign-in try left the account locked for 15 minutes; server code, needs a Worker deploy to take effect), #128 (installed app showed a host error page instead of its saved copy), #129 (keyboard focus could escape the Settings sheet), #130 (the Auto room tile showed a room Auto never picks).

## 3. CI setup

Two GitHub Actions workflows in `.github/workflows/`:

- **`tests.yml` ("Tests")**: on every pull request (and by hand), on `ubuntu-latest` with Node 24, runs `node dev/run-tests.js` in headless Chrome. It uses read-only permissions, cancels superseded runs, and has a 60-minute timeout. On CI the runner passes `--no-sandbox` and software WebGL, because build machines have no graphics card.
- **`pages.yml` ("Publish installable app")**: on every push to `main` (and by hand), builds the installable app with `dev/build-site.ps1` on a Windows runner and deploys it to GitHub Pages.

**What the Actions history actually shows (queried via the GitHub API):**
- The Tests workflow ran **3 times on PR #132 (the PR that added it), and all 3 failed**; see also the fourth run below.
  - Run 1 (2026-12-27 05:02 UTC): the Customize 44px check plus at least 6 "Bending climber" failures (the log was read only up to its first dozen failures).
  - Run 2 (05:24 UTC), after the runner was changed to allow audio and use software WebGL: `Crux tests: FAIL (4 FAILED of 340)`. The 4 were the Customize 44px check, "Smooth motion: a jump moves on every display frame...", "Bending climber: let go anywhere on the wall...", and "Home perch polish 2: the size changes smoothly...". The last three are motion tests that depend on drawing speed.
  - Run 3 (06:30 UTC): the browser did not start in time ("timed out waiting for the browser").
- PR #132 was **merged anyway** (2026-12-27 15:04 UTC) with the check red. Its description says so: 336 of 340 pass on GitHub's Linux machines, 4 fail, a run takes about 24 minutes, and the same suite passed 339 of 339 on the author's Mac.
- So the CI run **did catch a real cross-platform issue before merge** (the 44px button; #135 did not fully fix it, #137 did). The other 3 failures were environment-related (slow software rendering on the build machine), fixed in the runner by #137, as described below.
- **No Tests run exists after that.** Pull requests #124 to #131, #133, #134 and #135 were opened before the workflow reached `main`, so none of them has a Tests check. The "caught before merge" example is therefore just the three runs on #132.
- A fourth Tests run, on the PR that added this file (docs only), ended `FAIL (3 FAILED of 347)`: the Customize 44px check, "Smooth motion: a jump moves on every display frame..." and "Home perch polish 2: the size changes smoothly...". The same failures on a docs-only change show they came from the CI environment and open bugs, not from that PR.
- **Fixed in PR #137 (merged 2026-12-27 21:25 UTC).** The Tests run on that PR's branch ended `Crux tests: PASS (All 346 checks passed · 1 warning)` on GitHub's Linux machine, the first green Tests run in the history. Two causes:
  - *Test runner (the motion checks):* with no graphics card, Chrome on the build machine also composited the whole page through the software GPU. A probe on `ubuntu-latest` measured the app at about 27 frames a second; adding `--disable-gpu-compositing` (only when `CI` is set) measured a steady 60. Different motion and timing checks failed on each run (3, then 1, then 4 of 347) because of that. No test was skipped or loosened: `dev/tests.html` is unchanged from `main`.
  - *App (the 44px check, a real bug):* the rule `#customizeOverlay .chip:not(.selected){min-height:40px}` outranked `.cz-chip{min-height:44px}`, so a chip that wrapped onto its own row (Headlamp) was 40px tall. One more specific CSS rule restores 44px. #135's `min-width` was not the cause.
  - Caveat: this is one green run after a series of red ones, not a long record. The workflow runs on pull requests only, so there is no Tests run on `main` itself.
- `pages.yml` has no failed runs in the history.
- Run totals for the whole repository (136 runs, counted before #137): 67 success, 30 cancelled, 3 failure (all the Tests runs above).

## 4. Screenshot checklist (to pair with the case study)

1. **The Actions tab, Tests workflow, PR #132 runs**: shows the three red runs and the `FAIL (4 FAILED of 340)` line from run 2's log. It shows the check catching problems. Be ready to explain, honestly, that the PR merged red and why.
2. **Terminal: `node dev/run-tests.js "Import safety"`** ending in `Crux tests: PASS (All 6 checks passed)`. A short, clean output that shows the one-command, no-install test run. (Or a full-suite run, if you have time to capture one.)
3. **PR #124 (or #126) "Files changed"** showing the fix in `crux.html` and the new test in `dev/tests.html`, with the PR description's what / why text. It shows the bug-to-fix-to-test loop.

Optional: the test page `http://localhost:8765/dev/tests.html` (after `node dev/serve.js`) with the green summary at the top, and the Bend Studio page `dev/bend-studio.html` for the motion-check tool.

## Not verified / limits

- No real-phone, Safari or Windows test runs are recorded; the PRs say so themselves.
- The 343 test count is a count of `test(` blocks in `dev/tests.html` on this branch; PR descriptions quote 346 checks for a later merged state, so quote one source and say which.
- Nothing here measures users, usage or defect rates.
