# The cheapest-tool-first workflow (Mac now, Windows next)

How to get the most app work out of Claude, Codex and Gemini, including overnight. It was first run on the Mac on
2026-12-26. The Windows steps below have **not** been tried yet.

## Which tool gets the job

Ask in this order, and stop at the first one that can do it well.

| Job | Use | Why |
|---|---|---|
| Run tests, search code, merge checks | Plain scripts | Free, exact, repeatable |
| Second look at a diff, screenshot, README or idea | Free Gemini API (`dev/ask-gemini.js`) | Free. Treat as hints and check each one |
| One bug, or a fix you can describe in a paragraph | Codex (`dev/codex-queue.js`), normal reasoning | Paid plan you already have; saves Claude |
| Broad bug hunt or whole-file review | Gemini: the free API for public code, else your paid Gemini tab | Keeps Codex's limit for fixes |
| Quick current fact (API docs, library choice) | Perplexity, free plan | Light lookups only |
| Art, images, long research | Paid Gemini or ChatGPT apps | Built for it |
| Planning, multi-part builds, tricky bugs, final review | Claude | Best at judgment; keep its usage for this |

Rules that never bend:
- **Free Gemini tier: public code only.** Google may use what you send. No family data, client data, keys or saves.
- **Another AI's answer is a claim, not a fact.** Read the code or run the test before acting.
- **Small PRs, one change each. Nothing merges without your own yes.** Merging Crux publishes it.
- **Ask before installing anything.**

**Spend Codex and Claude carefully.** Give Codex one file section or one bug at normal reasoning effort, never a
high-effort hunt over a whole big file. Give Claude the planning, the tricky fixes and the final review: no long
reruns, no extra subagents, no rereading a whole file. Use a tool's tokens when the job is worth it, and stop and
leave a summary if Claude's weekly usage gets high.

What the first night showed:
- Codex found 8 real-looking bugs in Crux in one read-only pass and wrote most of the fixes.
- That hunt plus about five fixes reached the Codex usage limit, so put the most valuable job first.
- One Codex fix looked right and was wrong. The test caught it. Always run the tests.
- A free Gemini review of the finished fixes raised 6 problems. None held up.
- A new CI check on another app found a typecheck that failed on a fresh copy and never showed on the Mac.

## The loop for one session

1. **Look first.** `git fetch`, check how far behind you are, list open PRs. Don't touch a repo that has
   uncommitted work or another session on it.
2. **Find work.** One Codex read-only hunt: "report only what you verified, with file and line, ranked".
3. **Check the findings** yourself or with Claude. Drop the doubtful ones. Questions of taste go to you.
4. **Queue the fixes** with `codex-queue.js`, one file per job.
5. **Review each diff**, run its tests, commit.
6. **Merge all branches into a throwaway copy** and run the full tests once.
7. **Push, one PR per fix.** Write what the user will notice, the test counts, and what was not tried.
8. **Morning summary:** PRs in merge order, questions, anything that failed.

## The tools

All three live in Crux's `dev/` folder. Merge their pull requests before following the Windows steps.

| Tool | What it does |
|---|---|
| `node dev/run-tests.js` | Crux's whole test page in headless Chrome or Edge. Add text to run a subset |
| `node dev/ask-gemini.js "question" files...` | Free Gemini answer; falls back to another model when busy |
| `node dev/codex-queue.js <jobs> --repo <path>` | One branch and worktree per job, runs Codex, writes `summary.md`, stops at the limit |

The last two work on any project. A job file is just a description, for example `jobs/fix-undo.md`:

```text
Undoing the last climb leaves a workout step ticked as done. It should reopen. Add a test.
```

## Set up the Windows desktop (about an hour)

Run these yourself in PowerShell. Skip anything already installed.

```powershell
winget install Git.Git GitHub.cli OpenJS.NodeJS.LTS Google.Chrome
```

Close and reopen PowerShell, then:

```powershell
npm install -g @openai/codex
```

```powershell
irm https://claude.ai/install.ps1 | iex
```

Sign in (each opens a browser):

```powershell
gh auth login
```

```powershell
codex login
```

Then run `claude` once and sign in.

Free Gemini key: get one at https://aistudio.google.com with **no billing account attached**, then save it.
The guide never needs the Gemini CLI. If you set the CLI up earlier and `GEMINI_API_KEY` is already a user
environment variable, you're done. Otherwise:

```powershell
New-Item -ItemType Directory -Force "$HOME\.gemini" | Out-Null; notepad "$HOME\.gemini\.env"
```

Put one line in the file: `GEMINI_API_KEY=your-key`. Never commit it or paste it into a chat.

Get the code and check that everything works:

```powershell
git clone https://github.com/Hayjorg/Crux; cd Crux
```

```powershell
node dev/ask-gemini.js "Reply with OK"
```

```powershell
node dev/run-tests.js
```

**Keep the PC awake overnight** (plugged in). This changes a Windows power setting; set it back afterwards
with the same command and your old number of minutes.

```powershell
powercfg /change standby-timeout-ac 0
```

**Claude plugins:** turn on the same skills you use here (cheapest-tool-first, overnight-build-queue,
ship-small-prs) in Claude's settings.

## Paste this into Claude to start a night

```text
Work overnight on my apps. Keep the computer awake. Follow docs/AI-WORKFLOW.md in the Crux repo:
cheapest tool first, small separate PRs, nothing merged, nothing published or deployed, ask before
installing anything. Don't touch a repo with uncommitted work or another session on it.
Leave a short morning summary: PRs in merge order, questions for me, what failed or wasn't tried.
```

## Things to watch on Windows

- Codex's sandbox behaves differently on Windows. Try the queue with one small job first.
- If `codex` or `npm` is blocked by script rules, use `codex.cmd` / `npm.cmd`, or set `CODEX=codex.cmd`.
- The Crux installed-app build (`dev/build-site.ps1`) is Windows PowerShell, so it can be run there and not on the Mac.
