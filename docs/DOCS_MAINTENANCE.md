# Docs maintenance — calibration appendices + source split

This file describes how every piece of generated documentation is kept in
sync with the source code. Originally authored for issue
[#662](https://github.com/SlyWombat/SlyLED/issues/662); expanded 2026-04-24
to cover the full docs-overhaul series (#665–#676) and the source-file split.

## Source tree (post-#668)

Edit markdown here; everything downstream is derived.

```
docs/src/
  en/                    English canonical — one file per top-level section
  fr/                    French mirror — same filenames (stubs until #670)
  marketing/             Landing hero, feature cards, press kit (#672)
  diagrams/*.mmd         Mermaid sources — rendered by tools/docs/ (#667)
```

The committed `docs/USER_MANUAL.md` and `_fr.md` files are assembled from
the split by `tools/docs/build.py --format assembled-md` and checked in
so GitHub previews and legacy link anchors keep working. Do not hand-edit
them.

## Scope of this file

- **Appendix A** — Camera calibration pipeline (`docs/src/en/appendix-a-camera-calibration.md`)
- **Appendix B** — Moving-head aim setup: Home, Movement Direction, Verify and the aim model (`docs/src/en/appendix-b-mover-calibration.md`)
- **Appendix C** — Documentation-maintenance reference (`docs/src/en/appendix-c-maintenance.md`)
- **§20 Glossary** — `docs/src/en/20-glossary.md` (issue [#663](https://github.com/SlyWombat/SlyLED/issues/663))
- Diagram sources — `docs/diagrams/*.mmd`

Appendix A still carries a **DRAFT** banner; see "When to bump the DRAFT
banner" below. Appendix B was rewritten for the #784 aim model (#931) and
has no banner.

## Source-of-truth file list

Any PR that touches these files should include an Appendix A or B review in the same PR:

### Mover-calibration surface
- `desktop/shared/aim/` — the IK package (#784): `sphere.py`, `stage_frame.py`, `profile_mechanics.py`, `park.py`, `routes.py`, `_rotmat.py` (replaced the deleted `mover_calibrator.py` / `parametric_mover.py` / `coverage_math.py`)
- `desktop/shared/mover_control.py`
- `desktop/shared/spa/js/calibration.js`
- `desktop/shared/spa/js/fixtures.js` — the Set Home and Movement Direction wizard
- Orchestrator routes `/api/mover/<fid>/aim`, `/api/fixtures/<fid>/home*`, `/api/calibration/fixture/<fid>/verify-pose/*` and `/api/mover-control/*` in `desktop/shared/parent_server.py`
- `CAL_TUNING_SPEC` in `desktop/shared/parent_server.py` (Settings → Advanced → Calibration Timeouts, #680) — any change to keys or defaults MUST update Appendix B §B.8 in both EN and FR

### Camera-calibration surface
- `firmware/orangepi/camera_server.py` — endpoints `/snapshot`, `/scan`, `/point-cloud`, `/beam-detect*`, `/dark-reference`, `/calibrate/intrinsic/*`
- `firmware/orangepi/beam_detector.py`
- `firmware/orangepi/depth_estimator.py`
- `desktop/shared/space_mapper.py`
- `desktop/shared/surface_analyzer.py`
- `desktop/shared/camera_math.py` — rotation schema v2 canonical helpers
- Orchestrator routes `/api/aruco/markers*`, `/api/cameras/<fid>/stage-map`, `/api/cameras/<fid>/aruco/*`, `/api/cameras/<fid>/intrinsic`, `/api/cameras/<fid>/beam-detect`, `/api/space/scan` in `desktop/shared/parent_server.py`

## Reviewer checklist

When reviewing a PR that touches any file above, confirm:

- [ ] The aim formula in Appendix B §B.6 still matches `desktop/shared/aim/sphere.py`, and the error table in §B.7 matches `desktop/shared/aim/routes.py`
- [ ] The Set Home / Movement Direction / Verify steps in Appendix B §B.3–§B.5 match the SPA wizard labels
- [ ] `CAL_TUNING_SPEC` (#680) keys and defaults still match Appendix B §B.8
- [ ] Endpoint paths and request/response shapes in Appendix A match the Flask route signatures
- [ ] Rotation schema v2 (Appendix A §A.9) still matches `camera_math.py::rotation_from_layout` and the SPA mirror helper
- [ ] Mermaid diagrams in `docs/diagrams/*.mmd` render without error (render with `https://kroki.io/mermaid/svg/<base64>` or locally via `mmdc`)
- [ ] `tests/build_manual.py` regenerated the PDF/docx if the appendices changed and are expected to appear in the packaged manual — the docx build is a separate code path that constructs from scratch, it does NOT parse `USER_MANUAL.md`. The canonical markdown stays in sync; PDF/docx parity is a follow-up item tracked in the Appendix A/B "Maintenance" note.

## Automation

- `.github/workflows/docs-drift.yml` (#672): on PRs that touch the source-of-truth files it runs `tools/docs/drift_check.py --mode pr`, which nudges but never blocks; a weekly run opens a drift-report PR.
- CI unit-job gates that do block: `tests/test_931_dead_module_docs.py` (docs citing modules deleted in #784), `tests/test_975_api_md_routes.py` (`docs/API.md` endpoints exist), `tests/test_930_manual_api_table.py` (manual API table) and `tests/test_927_spa_api_routes.py` (SPA calls registered routes).

## When to bump the DRAFT banner

Remove the DRAFT banner on Appendix A once **all** of these items are confirmed:

- Per-camera intrinsic calibration is shipped (currently partially present)
- ArUco stage-map solve is the default extrinsic path and matches §A.4
- Depth-anchor fallback thresholds and cross-cam filter behaviour match §A.6

## Glossary (§20) — maintenance contract

Any PR that introduces a new acronym or domain-jargon term into the manual (body, walkthroughs, appendices, examples, troubleshooting tables) must also add an entry to §20 Glossary in the same PR. Entries stay alphabetised on the **Term** column.

**Quick drift check** (run locally before declaring the glossary complete):

```bash
# Every uppercase token used in the manual
grep -oE '\b[A-Z]{2,}[A-Z0-9]*\b' docs/USER_MANUAL.md | sort -u > /tmp/used.txt

# Every Term column entry in the glossary table (rough heuristic)
awk -F'|' '/^\| \*\*/ {gsub(/\*/,"",$2); print $2}' docs/USER_MANUAL.md \
    | tr -d ' ' | tr '/' '\n' | sort -u > /tmp/defined.txt

comm -23 /tmp/used.txt /tmp/defined.txt
```

The `comm -23` output is the set of acronyms used in the manual but missing from the Glossary. Some tokens (status strings like `OFF`, `ON`, `DOWN`; mermaid-diagram direction tokens like `TD`, `LR`; specific identifiers like `MH1`, `FF0000`) are legitimately skipped — don't blindly add every result.

**French mirror:** `docs/src/fr/20-glossary.md` is a full translation kept row-for-row in sync with the English source. When you add a row to `docs/src/en/20-glossary.md`, add the matching row to `docs/src/fr/20-glossary.md` in the same PR — leaving FR untranslated breaks the spot-check ("every capitalised acronym has an entry"). Term names stay in English (DMX is DMX in French too); the Expansion / Definition / Where-it-shows-up columns are translated.

## Related issues

- #662 — calibration appendices (standing issue; not closed after first draft)
- #663 — glossary (sibling to #662; standing issue)
- #637 — `/help` packaging (affects how the SPA surfaces these appendices)
- #644 — `/help` contextual side-panel redesign
