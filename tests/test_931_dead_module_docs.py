#!/usr/bin/env python3
"""
test_931_dead_module_docs.py — docs must not present #784-deleted modules
as current.

#784 deleted mover_calibrator.py, parametric_mover.py (ParametricFixtureModel),
coverage_math.py, structured_light.py and sphere_model.py. #931 found 25
documents still citing them as live code, including the shipped manuals:
docs-drift.yml only nudges when a watched source changes in the same PR, so
nothing re-scans doc bodies after a deletion lands. This gate does.

A mention is allowed when:
  - the file is a dated record under docs/live-test-sessions/, or
  - the file carries the "superseded by #784" historical-record banner, or
  - the line itself frames the name as gone ("#784" or "deleted").

PENDING lists files #931 leaves for an owner decision (Appendix B describes
the whole deleted pipeline; marketing copy needs a product call). Each entry
must still contain a dead name, so fixing one forces its removal here.

Run: python3 tests/test_931_dead_module_docs.py
"""

import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

DEAD = re.compile(r"mover_calibrator|parametric_mover|ParametricFixtureModel|"
                  r"coverage_math|structured_light|sphere_model")
LINE_OK = re.compile(r"#784|\bdeleted\b")
BANNER = "superseded by #784"
SCAN = ["docs", os.path.join("website", "src")]
EXTS = (".md", ".mdx", ".mmd")
EXEMPT_DIRS = [os.path.join("docs", "live-test-sessions")]

PENDING = {   # #931 — awaiting owner decision; remove an entry once fixed
    "docs/src/en/appendix-b-mover-calibration.md",
    "docs/src/fr/appendix-b-mover-calibration.md",
    "docs/diagrams/mover-calibration-sequence.mmd",
    "docs/src/marketing/features/01-camera-assisted-calibration.md",
    "docs/src/marketing/press-kit/boilerplate.md",
    "docs/USER_MANUAL.md",          # assembled from docs/src/en (Appendix B)
    "docs/USER_MANUAL_fr.md",       # assembled from docs/src/fr (Appendix B)
}

results = []


def ok(name, cond, detail=""):
    results.append((name, bool(cond), detail))


def doc_files():
    for top in SCAN:
        base = os.path.join(ROOT, top)
        for dirpath, dirs, files in os.walk(base):
            rel_dir = os.path.relpath(dirpath, ROOT)
            if any(rel_dir == d or rel_dir.startswith(d + os.sep)
                   for d in EXEMPT_DIRS):
                dirs[:] = []
                continue
            dirs[:] = [d for d in dirs if d != "node_modules"]
            for fn in sorted(files):
                if fn.endswith(EXTS):
                    yield os.path.relpath(os.path.join(dirpath, fn),
                                          ROOT).replace(os.sep, "/")


def offending_lines(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8", errors="replace") as fh:
        text = fh.read()
    if BANNER in text[:4000]:
        return []
    return [ln for ln, line in enumerate(text.splitlines(), 1)
            if DEAD.search(line) and not LINE_OK.search(line)]


def run():
    files = list(doc_files())
    ok("scan found docs", len(files) > 50, len(files))

    hits = {rel: offending_lines(rel) for rel in files}
    bad = [f"{rel}:{lines[0]}" + (f" (+{len(lines) - 1})" if len(lines) > 1 else "")
           for rel, lines in sorted(hits.items())
           if lines and rel not in PENDING]
    ok("no doc presents a #784-deleted module as current", not bad,
       "; ".join(bad[:20]))

    stale = sorted(p for p in PENDING if not hits.get(p))
    ok("every PENDING entry still needs fixing (drop fixed ones)", not stale,
       "; ".join(stale))

    ok("self-check: a bare dead name is caught",
       DEAD.search("see `mover_calibrator.py`") and
       not LINE_OK.search("see `mover_calibrator.py`"))
    ok("self-check: a line framing it as deleted is allowed",
       LINE_OK.search("replaced the deleted `coverage_math.py`"))


def main():
    run()
    passed = sum(1 for _, p, _ in results if p)
    for name, p, detail in results:
        mark = "PASS" if p else "FAIL"
        extra = f"  ({detail})" if (detail and not p) else ""
        print(f"[{mark}] {name}{extra}")
    print(f"\n{passed}/{len(results)} passed")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
