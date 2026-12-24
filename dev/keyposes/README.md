# Key poses for the painted climber (dev only)

The look stays painted. A rough 3D figure only shows ChatGPT which pose to paint, then the bending climb (`dev/rig/climb.js`) moves between the paintings.
Not used by the app.

## Paint (Mac or Windows, uses the Codex command line signed in with ChatGPT, never an API key)

```
bash run.sh test                                          # Mac: the first two pictures
powershell -ExecutionPolicy Bypass -File run.ps1 test     # Windows, the same
```

`all` paints the rest in order, a name such as `pose-m130` paints one. Pictures land in `painted/` (never committed), one that exists is skipped, and
it stops at the first failure, such as a used-up limit. Each picture is one ChatGPT image from the weekly allowance: 2 for the test, 7 in all.

## Check

`python3 check.py painted` (needs `numpy opencv-python-headless`; the PC has no Python, so bring the pictures to a cloud session).
It checks canvas, background, pose and size against the guide, head size, colors and clay texture against the current art, and that no gold buckle shows on his back, then writes
cut-out copies and `painted/fitted/check.jpg`. It can't see a sixth finger or a wrong fold, so always look at `check.jpg`.

We only ever see his back, so no buckle, fly or button (Hayden, 2026-12-23). `climb-hang-two`, `climb-mid-reach-left-v2` and `climb-chalk-up` have a buckle there by mistake:
don't use older copies of them as look pictures (`dev/buckle-off.py` fixed the app's). A silver buckle or a fly without gold isn't caught, so look.

Tried on: the current painted pieces drawn in three of these poses (everything passes but the buckle they still have, also on a white background); and the same picture at 90% size, mirrored, moved,
bluer, blurred, with a 12% bigger head, at the wrong moment, another pose, the slate climber and the 3D guide itself (all fail).

## The pictures (`poses.json`, in painting order)

| Name | What |
|---|---|
| `pose-m145`, `pose-m130` | The test: both hands level mid-move, and hips low with one leg trailing |
| `piece-torso` | Shirt and shorts alone, painted where head and bag cover them |
| `piece-shoes`, `piece-arm` | Planted shoes from behind (2.6 times size), a bent raised arm with its sleeve (1.8 times) |
| `pose-m045`, `pose-m030` | The same two moments on the other side (never mirrored: stripe light and chalk bag) |

`jobs/<name>/pose.json` has every joint in picture pixels (640 x 960), the offset and zoom from `climb.js` coordinates, and the body values from `pose()`.
Masters are 1024 x 1536. Poses are upright: the page adds the wall's lean.

## Make the guides again (after `climb.js` or the poses change)

```
pip install bpy numpy pillow
node joints.js path/to/dev/rig/climb.js joints.json
python3 body.py joints.json body.pkl && python3 guide.py joints.json body.pkl guides && python3 build.py guides
```

`climb.js` is on branch `claude/project-thread-01o47m` (made from commit 3fa85ca). `guide.py` also draws `cal-*`, his two rest poses, to hold beside `climb-reach-left/right`.
