## Appendix B — Moving-Head Aim Setup

> Describes the aim model in `desktop/shared/aim/` (#784, #799). It replaced the
> camera-driven calibration pipeline (beam discovery, BFS mapping, interpolation
> grid, Levenberg–Marquardt fit), which #784 deleted. A moving head no longer
> needs a camera to be aimed: it needs its layout position and rotation, a DMX
> profile with pan/tilt ranges, a saved **Home**, and a **Movement Direction**.

Once a head has those, the orchestrator can turn any stage-space target into
16-bit pan/tilt DMX. That is what the Track action, spatial effects, the gyro
and phone remotes, and `POST /api/mover/<fid>/aim` all use.

### B.1 Overview

```mermaid
%%{init: {'theme':'neutral'}}%%
flowchart TD
    Place[Place the fixture on the Layout tab<br/>position + rotation + DMX profile] --> Home[Set Home<br/>beam along the fixture's rotation-forward]
    Home --> Dir[Movement Direction<br/>90° pan slew: left or right?<br/>90° tilt slew: down or up?]
    Dir --> Verify{Verify<br/>optional}
    Verify -->|aim at each surveyed<br/>ArUco marker, Hit / Miss| Ready
    Dir --> Ready([Ready: Track, spatial effects,<br/>gyro / phone, /api/mover/fid/aim])
```

Both operator steps live behind the **Calibrate** button in the fixture's edit
dialog (Layout tab). The diagram source is `docs/diagrams/mover-calibration-flow.mmd`.

### B.2 What each moving head needs

| Input | Where it comes from | Used for |
|-------|---------------------|----------|
| Position (x, y, z mm) | Layout tab placement | Direction from the fixture to a target |
| Rotation `[rx, ry, rz]` | Fixture edit dialog (rotation convention in CLAUDE.md) | Which stage direction the beam points at Home |
| DMX profile with `panRange` / `tiltRange` > 0 | DMX profile library (§12) | Degrees per DMX step on each axis |
| Home (`homePanDmx16`, `homeTiltDmx16`) | **Set Home** (§B.3) | The DMX pose where the beam points along rotation-forward |
| Movement Direction (`homeSecondary`) | **Movement Direction** (§B.4) | Which way increasing DMX moves the beam, per axis |

The Calibrate dialog shows the state: **⚠ required** (no Home), **◐ secondary
missing** (Home but no Movement Direction), **✓ set** (both).

### B.3 Set Home

1. On the **Layout** tab, double-click the moving head and click **Calibrate**.
2. Choose **Set Home and Movement Direction**.
3. Use the 16-bit **Pan** and **Tilt** sliders (and the nudge buttons) to drive
   the head until the beam points the way the fixture's layout rotation says it
   faces. **Beam ON** lights the lamp while you adjust; **Recentre** returns
   both axes to mid-range.
4. Click **Confirm Home**. The pose is saved with `POST /api/fixtures/<fid>/home`
   and the wizard moves on to Movement Direction.

Home is the anchor for every aim. If the beam is a few degrees off
rotation-forward when you confirm, every aim is off by the same amount. Fix it
by re-running Set Home or by correcting the fixture's rotation. `DELETE
/api/fixtures/<fid>/home` clears Home.

### B.4 Movement Direction

Movement Direction records which way the beam moves when DMX increases. This
differs between fixtures and mountings, so the profile alone can't tell.

1. **Step 1 of 2: pan.** The head returns to Home, pauses for 2 seconds, then
   slews 90° in pan. Answer whether the beam *started* to move **left** or
   **right** across the room.
2. **Step 2 of 2: tilt.** Same again for tilt: did the beam start to move
   **down** (toward the floor) or **up** (toward the ceiling)?
3. Review the two answers and save. The head is back at Home and nothing is
   written until you save (`POST /api/fixtures/<fid>/home/secondary`).

**Show me again** repeats a slew without starting over. **Skip** keeps Home but
leaves the head unable to aim: mover control reports `missing_secondary` and
the aim endpoint returns `400 invalid_fixture`.

### B.5 Verify (optional)

**Calibrate → Verify** is enabled once Home and Movement Direction are both set.
It walks the surveyed ArUco markers (Appendix A) one at a time: **Aim & Lamp On**
sends `POST /api/mover/<fid>/aim` with the marker's stage position, and you
mark **Hit**, **Miss** or **Skip** by eye. No camera detection is involved and
the fixture record is never changed.

The summary reports hits, misses and skips. **Verify PASS** means no misses. A
miss usually means Home was off rotation-forward, a Movement Direction answer
was wrong, or the fixture's position or rotation on the layout doesn't match
the rig.

### B.6 The aim model (slope-from-home)

`desktop/shared/aim/sphere.py` (`AimSphere`) is a linear map from stage angles
to DMX, anchored at Home:

```
slope_pan  = sign_pan  × 65535 / panRange      DMX per stage degree
slope_tilt = sign_tilt × 65535 / tiltRange

pan_dmx16  = homePanDmx16  + slope_pan  × (target_az − home_az)
tilt_dmx16 = homeTiltDmx16 + slope_tilt × (target_el − home_el)
```

- `home_az` / `home_el` are the stage-frame angles of the fixture's
  rotation-forward axis (the angular-aim convention in CLAUDE.md: `az > 0`
  toward stage +X, `el > 0` above the horizon).
- `sign_pan` / `sign_tilt` come from the Movement Direction answers.
- Pan ranges over 360° give more than one way to reach a direction. The model
  tries the candidate angle plus `k × 360°` for `k` from −2 to +2 and keeps
  those inside DMX 0–65535; by default it picks the one closest to the head's
  current pose (`?prefer=closest|A|B`).
- A target outside the reachable range is clamped to the nearest edge, and the
  response says which axes were clamped.
- Reaching a direction by tilting past an extreme ("tilt mirror") is not
  modelled.

### B.7 Aim endpoint

`POST /api/mover/<fid>/aim` is the low-level move. The body is either a stage
target `{x, y, z}` in mm or a stage direction `{azDeg, elDeg}`.

| Response | Meaning |
|----------|---------|
| `200 {ok, panDmx16, tiltDmx16}` | Pose written to DMX. Adds `clamped: true` and `axes` when the target was out of reach |
| `200 {ok, poses, picked}` | With `?return=poses`: every candidate pose, nothing written |
| `400 no_home` | Home not saved |
| `400 invalid_fixture` | Fixture can't be modelled (for example, no Movement Direction) |
| `400 no_profile` / `not_a_mover` | Missing DMX profile, or not a DMX moving head |
| `400 invalid_body` / `degenerate_target` | Malformed body, or a target at the fixture's own position |
| `404 not_found` | No such fixture |
| `503 engine_not_running` | Start the DMX engine first |

`?currentPanDmx16=&currentTiltDmx16=` overrides the current pose used to pick
between candidates; otherwise the last DMX written for the fixture is used.

### B.8 Settings and related features

- **Mover claim TTL** (`moverClaimTtlS`, Settings → Advanced → Calibration Timeouts, default 12 s): a
  gyro or phone claim on a head is released if it isn't refreshed in time. The
  same panel holds **Max scan age** (`maxScanAgeMinutes`, default 10 min) for
  camera scans.
- **Unified mover control** (gyro and phone): uses the same aim model. Without
  Home and Movement Direction the head does not move, and the claim reports
  `missing_home` or `missing_secondary`.
- **Park**: abort, cancel and release paths return the head to Home
  (`desktop/shared/aim/park.py`). Lamps are left as they are.
- **Fixture position from markers** (API only): `POST
  /api/calibration/fixture/<fid>/verify-pose/*` solves a fixture's x/y/z from
  operator-confirmed hits on floor markers. The SPA does not expose it yet.
- **Fixture Orientation Test** (§14): use it first if the physical pan/tilt
  axes don't behave as expected.
- **Track action** (§8): aims through this model at moving subjects.

---

<a id="appendix-c"></a>

