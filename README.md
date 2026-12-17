# Crux

Crux is a climbing logbook, training timer and game in one installable web app. You log each climb with one tap, run timed workouts, and a small climber named Crimpet celebrates your progress in a gym that grows with you.

**Try it:** https://hayjorg.github.io/Crux/

The first screen shows a safety notice. Tap through it to reach the app. Crux works in any modern browser and can be installed to a phone's home screen.

## What it does

- **One-tap climb logging:** start a session, then log each climb as a Flash, a Send or a Fall with a single tap. Finished sessions show up in Session History.
- **Home-screen shortcuts:** once installed, the app icon offers Send, Flash and Fall shortcuts that open Crux straight to logging that result. (Long-pressing the icon on a real phone hasn't been tested yet.)
- **Projects:** track the routes you're working on across sessions.
- **Training timer:** build workouts and run them on a step-by-step timer, with a plan for today.
- **Progress and unlocks:** XP, levels, gym rooms and gear to unlock, plus small climbing games.
- **Optional coach:** in the copy of Crux published on Claude, a coach button asks Claude for tips on a session, using your own Claude account, and only when you tap it. The GitHub Pages copy doesn't show it.

## Your data

There's no account, no ads and no analytics. Sessions, notes and progress are saved only in the browser on your device. Use **Export backup** in Settings to keep a copy. The in-app "Safety, privacy & terms" page has the details.

## How it's built

Crux is a single HTML file (`crux.html`) with its art in `assets/`, published to GitHub Pages by the workflow in `.github/workflows/pages.yml`. The test page is `dev/tests.html`: serve the folder with any static server and open it.

Crux is made by Hayjorg and built with Claude.
