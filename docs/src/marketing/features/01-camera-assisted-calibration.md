---
slug: camera-assisted-calibration
title: Camera tracking without tracking hardware
icon: target
order: 1
---

# No beacons. No gyros. No wands.

Every pro-tier tracking system that came before SlyLED needed dedicated
sensing hardware — IR wands from BlackTrax, UWB beacons from Zactrack,
trackballs from Follow-Me. Each adds $15 k–$60 k to the rig just to
answer the question "where should that moving head point?"

SlyLED answers it with a $30 USB webcam and a two-step setup per head.

## How it works

1. Place each moving head on the stage layout and click **Calibrate**.
   Drive the beam with two sliders until it points the way the fixture
   faces and save that as its **Home**, then answer two questions about
   which way pan and tilt move. No camera is needed for this step.
2. Put a USB camera where it can see the stage. ArUco markers on the
   floor tie the camera's view to stage coordinates.
3. The camera node finds people on stage and reports their positions;
   the Track action aims the heads at them.
4. **Verify** aims each head at the surveyed markers so the operator
   can confirm the setup by eye.

Aiming is an analytical model anchored at each head's Home
(`desktop/shared/aim/`): no calibration sweep, no model fit, nothing to
re-run when the house lights change. The details are in Appendix B of
the user manual.

## Other ways to aim

The same aim model drives every control surface:

- **Gyro remote or phone** — point the controller and the head follows.
- **Timelines and spatial effects** — aim at stage positions, not DMX values.
- **API** — `POST /api/mover/<fid>/aim` with a stage position or direction.
