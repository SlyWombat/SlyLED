#!/usr/bin/env python3
"""
test_928_review_rosters.py — tools/gemini_review.py rosters name real files.

#928: the hardcoded review rosters kept listing modules #784 deleted
(mover_calibrator.py, structured_light.py). load_files() skipped them
quietly, so a review ran on an incomplete file set with a zero exit.
load_files() now exits non-zero on a missing path; this is the offline
half — every path in every roster exists in the tree. Static (ast) check:
the tool itself needs the Gemini SDK and an API key to import.

Run: python3 tests/test_928_review_rosters.py
"""

import ast
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TOOL = os.path.join(ROOT, "tools", "gemini_review.py")

results = []


def ok(name, cond, detail=""):
    results.append((name, bool(cond), detail))


def rosters():
    with open(TOOL, encoding="utf-8") as fh:
        tree = ast.parse(fh.read())
    out = {}
    for node in tree.body:
        if (isinstance(node, ast.Assign) and isinstance(node.value, ast.List)
                and len(node.targets) == 1
                and isinstance(node.targets[0], ast.Name)
                and node.targets[0].id.endswith("_FILES")):
            out[node.targets[0].id] = [
                e.value for e in node.value.elts
                if isinstance(e, ast.Constant) and isinstance(e.value, str)]
    return out


def main():
    found = rosters()
    ok("rosters parsed", len(found) >= 5, sorted(found))
    for name, paths in sorted(found.items()):
        missing = [p for p in paths if not os.path.exists(os.path.join(ROOT, p))]
        ok(f"{name}: all {len(paths)} paths exist", paths and not missing, missing)

    with open(TOOL, encoding="utf-8") as fh:
        src = fh.read()
    for gone in ("mover_calibrator.py", "structured_light.py"):
        ok(f"no reference to #784-deleted {gone}", gone not in src)

    passed = sum(1 for _, p, _ in results if p)
    for name, p, detail in results:
        mark = "PASS" if p else "FAIL"
        extra = f"  ({detail})" if (detail and not p) else ""
        print(f"[{mark}] {name}{extra}")
    print(f"\n{passed}/{len(results)} passed")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
