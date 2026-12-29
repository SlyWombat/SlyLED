## Appendix C — Documentation Maintenance

> This appendix describes the contract between the calibration appendices above and the source code that implements them. It exists for issue #662 and is kept short — full details are in `docs/DOCS_MAINTENANCE.md`.

### C.1 Source-of-truth files

Any PR that changes calibration behaviour in one of these files is expected to include an Appendix A or B review in the same PR:

**Mover calibration:** the `desktop/shared/aim/` package (`sphere.py`, `stage_frame.py`, `profile_mechanics.py`, `park.py`, `routes.py`, `_rotmat.py`), `mover_control.py`, `dmx_profiles.py` (pan/tilt mechanics metadata), `desktop/shared/spa/js/calibration.js`, `desktop/shared/parent_server.py` (routes `/api/mover/<fid>/aim`, `/api/fixtures/<fid>/home*`, `/api/calibration/fixture/<fid>/verify-pose/*`, `/api/mover-control/*`).

**Camera calibration:** `firmware/orangepi/camera_server.py`, `beam_detector.py`, `depth_estimator.py`, `desktop/shared/space_mapper.py`, `surface_analyzer.py`, `camera_math.py`, `desktop/shared/parent_server.py` (routes `/api/aruco/markers*`, `/api/cameras/<fid>/stage-map`, `/api/cameras/<fid>/aruco/*`, `/api/cameras/<fid>/intrinsic*`, `/api/cameras/<fid>/beam-detect`, `/api/space/scan`).

### C.2 Reviewer checklist (short form)

On a calibration-touching PR, confirm:

- The aim formula in Appendix B §B.6 still matches `desktop/shared/aim/sphere.py`, and the §B.7 error table matches `desktop/shared/aim/routes.py`
- The Set Home / Movement Direction / Verify steps (§B.3–§B.5) match the SPA wizard, and the §B.8 settings match `CAL_TUNING_SPEC`
- Endpoint paths + request/response shapes in Appendix A match Flask route signatures
- Rotation-schema v2 (§A.9) still matches `camera_math.py::rotation_from_layout`

The full checklist, including render verification for the Mermaid diagrams under `docs/diagrams/` and the DRAFT-banner removal criteria, is in `docs/DOCS_MAINTENANCE.md`.

### C.3 Regenerating the manual

- Canonical source: `docs/USER_MANUAL.md` (this file).
- `docs/SlyLED_User_Manual.docx` + `.pdf` are **built separately** by `tests/build_manual.py`, which constructs the document from scratch rather than parsing this markdown. The docx/PDF path does not yet include these appendices — follow-up work.
- Diagram sources live in `docs/diagrams/*.mmd`. Mermaid blocks are embedded inline in the markdown so Markdown viewers render them directly; external renderers like Kroki can generate SVG/PNG from the standalone files for PDF inclusion.

### C.4 Enforcement

- `.github/workflows/docs-drift.yml` (#672) runs `tools/docs/drift_check.py` on PRs that touch the source-of-truth files (a nudge, never a block) and weekly (opens a drift-report PR).
- Blocking CI unit gates: `tests/test_931_dead_module_docs.py` fails when a doc cites a module deleted in #784 as current; `tests/test_975_api_md_routes.py` and `tests/test_930_manual_api_table.py` fail when the API references name routes that don't exist.

### C.5 DRAFT banner removal

Appendix A keeps its DRAFT banner until the items listed in `docs/DOCS_MAINTENANCE.md §"When to bump the DRAFT banner"` are confirmed. Appendix B was rewritten for the #784 aim model (#931) and has no banner.
