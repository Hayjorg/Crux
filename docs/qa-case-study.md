# QA case study: making Crux's test suite trustworthy on CI

Crux is a climbing logbook and training timer: one vanilla JavaScript file (`crux.html`), no framework, published to GitHub Pages.
It's built with AI coding assistants under the rules in [`AGENTS.md`](../AGENTS.md). This page covers one day of QA work,
December 27, 2026. Every number links to a pull request or a file in this repo; the raw evidence is in
[`qa-case-study-evidence.md`](qa-case-study-evidence.md).

## The situation

- The suite is a browser page, [`dev/tests.html`](../dev/tests.html), that loads the real app with its own in-memory save,
  so a test can never touch someone's climbs. It has 343 `test()` blocks: logging, old-save migration, backup import safety,
  encrypted backups, timers, account sync against the real server code, and 44 px tap targets.
- Until December 27 it only ran by hand, on one Mac.

## 1. One command, then CI on every pull request (PR #132)

[`dev/run-tests.js`](../dev/run-tests.js) runs the page in headless Chrome or Edge with nothing to install and exits non-zero on any failure.
[`tests.yml`](../.github/workflows/tests.yml) runs it on every pull request, with read-only permissions and a 60-minute timeout.

The first runs on GitHub's Linux machines failed: 4 of 340 checks in the clearest run, while the same suite passed 339 of 339 on the Mac.
PR #132 merged with the check red, and its description says so. Being honest about a red check beat pretending it was green.

## 2. CI caught a real bug, and the first fix was wrong (PRs #135, #137)

- **Symptom:** "Customize ... 44px targets" failed on Linux and passed on the Mac.
- **First fix (PR #135):** added a minimum width to the button. It still failed on the next Linux run, and the evidence doc records that.
- **Real cause (PR #137):** a more specific CSS rule, `#customizeOverlay .chip:not(.selected){min-height:40px}`, beat the chip's own
  44 px rule. When the chips wrap onto a second row (wider fonts or a narrow phone), the Headlamp chip sat alone at 40 px tall.
  A more specific rule now keeps every Customize chip at 44 px.
- **Lesson:** a check that fails on one machine and passes on another is a lead, not noise. The fix that matched the symptom wasn't the fix.

## 3. Flaky motion tests: the environment, not the app (PR #137)

- **Symptom:** a different handful of motion and timing checks failed on each Linux run (3, then 1, then 4).
- **Root cause:** with no graphics card, Chrome composited the whole page in software. A probe on the build machine measured
  the app at 27 frames a second, with gaps up to 67 ms. With `--disable-gpu-compositing` it held a steady 60.
- **Fix:** one flag in the test runner, added only when `CI` is set, so local runs don't change.
- **What wasn't done:** no test was skipped or loosened. Earlier commits on that branch had loosened three timing checks; the last
  commit put `dev/tests.html` back exactly as it was on main.
- **Result:** the Tests check passed on PR #137 and on the next two pull requests (#138, #139).

## 4. The bug-to-test loop (PRs #124 to #130)

Each fix the same day shipped with a new test that fails without it. Two examples:

- **PR #124, a race condition:** a save reply that arrived after a backup import could switch automatic account saving back on,
  so old data could overwrite the account copy. Replies from before an import, reset or sign-out are now ignored. The new test
  crosses every one of those actions with a delayed save and a delayed restore.
- **PR #126:** undoing the climb that finished a workout step left the step ticked. The step now reopens, with a test that logs, undoes and checks.

## Limits

- No real-phone or Safari runs are recorded. The suite runs in Chrome or Edge.
- Three green CI runs is a good sign, not proof the motion tests can never flake again.
- Nothing here measures users or defect rates.
