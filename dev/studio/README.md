# Bend studio

A free, home-made tool that turns one painting into parts that bend. Dev only: nothing here is loaded by `crux.html` or copied by `dev/build-site.ps1`. Everything runs in the browser and nothing is sent anywhere.

Run `node dev/serve.js`, then open http://localhost:8765/dev/bend-studio.html (`?rig=cat` or `?rig=slate` for the examples).

1. **Cut.** Open a picture, add a part, click round it. Parts at the top of the list are in front. Go a little under the neighbour at a joint: whatever was hidden is painted in.
2. **Joints.** Click where the part hangs on, each bend, then the tip, and choose what it hangs on. *Hangs loose* makes it lag and swing (chalk bag, tail). *Foot stays on the floor* is for legs: hip, knee, ankle, toe.
3. **Move.** Pick a time and drag a joint; that saves a pose there. In-between poses are worked out smoothly. Breathe, Swing, Nod and Bounce give a start.
4. **Check.** Follows the skin 60 times a second and reports jumps, folded or over-stretched skin, and loops that don't join. It can't tell whether a move looks natural: watch it.

**Saving:** the rig (`.json`, put it in `dev/studio/rigs/` to keep it), this pose as a `.png`, or the move as a 48-frame sheet (8 x 6), the kind the app plays for pets and climber moves.
A sheet used in the app needs its `asset()` row, its cell size (`PET_ANIM` / `CM_ANIM`) and an upload before an Artifact publish.

`node dev/studio/try.js` runs the check on every rig in `rigs/`.

**Limits:** it can't invent a view that isn't painted (a front view can't turn its back), and short thick limbs fold if bent hard.
The wall climber in the app has its own code (`BEND CLIMBER` in `crux.html`); this doesn't touch it.
