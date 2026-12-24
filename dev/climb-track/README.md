# Movement from a climbing video (dev only)

Turns a clip of someone climbing into the climb itself: the path of the hips, which hand or foot moves when, how long
each move takes, and where the holds are. Nothing in it belongs to the painted or the 3D climber, so it can drive either.

**Footage never goes in this repository**, and neither do the joints or pictures made from it. Work in a folder outside it.

## Run it

```
pip install mediapipe opencv-python-headless scipy      # free; on Linux also: apt-get install -y libegl1 libgles2
curl -O https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task
python3 track.py clip.mp4 joints.json --model pose_landmarker_heavy.task --check check.mp4 --start 3 --end 12
python3 moves.py joints.json climb.json
```

Watch `check.mp4` (the found skeleton over the clip) before trusting anything. Then, for the 3D climber:

```
CLAY_MOVES=climb.json CLAY_SIM=sim.pkl python3 ../clay3d/climb.py
CLAY_SIM=sim.pkl python3 ../clay3d/draw.py wall "range(0,120)" 270 480 8 out/%03d.png back
```

Good clips: one climber, whole body in view, filmed from behind, a few seconds, camera fairly still (small shake is removed).

## climb.json

One unit is his torso, shoulder line to hip line. x is right, z is up, 0,0 is the hips at the start. Times are seconds.

- `moves`, in order: `limb`, `lift`, `land`, `start`, `end`, `sure` (0 to 1), `fastest_at` (where in the move the speed peaks). Hands also get
  `hips_fastest` (when the legs drive) and `hips_rise`. `kind` is `move` or `back_to_same_hold`.
  `lift_guessed`: the body hid the hand, so the start is his usual reach time before the landing.
  `check`: both hands off at once, which is a dyno or a tracking slip. The 3D climber skips it until the flag is removed.
- `holds`: per limb, where it rested and from when to when.
- `hips`, `shoulders`, `lean_deg`: one entry per frame, at `fps`.

A character has other proportions than a person, so the 3D climber slides all hand holds and all foot holds by one amount each. Step sizes, order and timing stay.

## Tested so far

Only on a computer-made practice climber with known answers (11 s, slight camera shake): all 12 moves found in the right order,
plus one false move at the end, which was flagged. Landings were 0.02 to 0.19 s early and starts up to 0.13 s off, so moves come out a bit short.
A hand hidden in front of the body is the weak spot. Not tried on a real person yet. How far he leans out from the wall isn't measured.
