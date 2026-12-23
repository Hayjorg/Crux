# 3D clay climber (test, dev only)

A first try at the climber as a 3D figure in Blender instead of a cut-up painting. Not used by the app.

- `pip install bpy numpy` (Blender as a Python module, free).
- `python3 climb.py` works out the climb: hips, hands, feet, springs, and cloth for the shorts and shirt. About a minute.
- `python3 draw.py wall "range(0,172)" 480 720 14 out/f%03d.png side` renders it (views: `side`, `back`, `front`). About 5 s a frame on 4 cores.
  Use `cut` instead of `wall` for a see-through background.

A move is: the foot steps, the hips go over it, that leg pushes, then the opposite hand reaches (`pose_raw`).
Hold positions (`hold_h`, `hold_f`, `UP`) are written in both files and must match.

Still rough: simple hands and shoes, no cuffs on the shorts, specks of belt through the shirt hem.

`CLAY_MOVES=climb.json` makes `climb.py` follow a real climb from `../climb-track/` instead of the planned one.
