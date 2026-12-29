#!/usr/bin/env python3
"""
test_930_manual_api_table.py — the manual's API tables document live routes.

#930: the hand-maintained API table in tests/build_manual.py kept listing
/api/calibration/mover/:id/{start,status} after #784 deleted them, so the
manual sent integrators to a 404. Every `METHOD | /api/...` row in

  - tests/build_manual.py            (docx manual, hardcoded table)
  - docs/src/en/19-api-reference.md  (chapter 19, EN)
  - docs/src/fr/19-api-reference.md  (chapter 19, FR)

must resolve against the live Flask url_map, method included.

Run: python3 tests/test_930_manual_api_table.py
"""

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _bootstrap  # noqa: F401,E402  SLYLED_DATA isolation (#942)

from parent_server import app  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

results = []


def ok(name, cond, detail=""):
    results.append((name, bool(cond), detail))


PY_ROW = re.compile(r"\['([A-Z/]+)',\s*'(/api/[^']+)'")
MD_ROW = re.compile(r"^\|\s*([A-Z/]+)\s*\|([^|\n]*`/api/[^|\n]*)\|", re.M)

SOURCES = [
    ("tests/build_manual.py", PY_ROW),
    ("docs/src/en/19-api-reference.md", MD_ROW),
    ("docs/src/fr/19-api-reference.md", MD_ROW),
]


def methods_for(path, rules):
    """Union of HTTP methods of every rule the documented path matches.
    `:id` / `<id>` / `{id}` in the doc matches one variable rule segment."""
    path = path.split("?")[0].rstrip("/")
    pat = re.sub(r":\w+|<[^>]+>|\{[^}]+\}", "\x00", path)
    pat = re.escape(pat).replace("\x00", r"<[^>/]+>")
    found = set()
    for rule, methods in rules:
        if re.fullmatch(pat, rule):
            found |= methods
    return found


def main():
    rules = [(str(r), set(r.methods)) for r in app.url_map.iter_rules()
             if str(r).startswith("/api/")]
    ok("self-check: deleted /api/calibration/mover/:id/start does not resolve",
       not methods_for("/api/calibration/mover/:id/start", rules))
    ok("self-check: POST /api/mover/:id/aim resolves",
       "POST" in methods_for("/api/mover/:id/aim", rules))

    for rel, row_re in SOURCES:
        with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
            rows = row_re.findall(fh.read())
        ok(f"{rel}: API rows found", len(rows) >= 20, len(rows))
        bad = []
        for methods, cell in rows:
            # A markdown cell may pair endpoints with the method list
            # ("GET/POST | `/api/x/export`, `/api/x/import`"): every path
            # must exist, and every method must be served by one of them.
            paths = re.findall(r"/api/[^`\s,]+", cell)
            per_path = [methods_for(p, rules) for p in paths]
            have = set().union(*per_path)
            lacking = [m for m in methods.split("/") if m not in have]
            gone = [p for p, ms in zip(paths, per_path) if not ms]
            if lacking or gone:
                bad.append(f"{'/'.join(lacking)} {' '.join(gone or paths)}".strip())
        ok(f"{rel}: every documented endpoint is a registered route", not bad,
           "; ".join(bad))

    passed = sum(1 for _, p, _ in results if p)
    for name, p, detail in results:
        mark = "PASS" if p else "FAIL"
        extra = f"  ({detail})" if (detail and not p) else ""
        print(f"[{mark}] {name}{extra}")
    print(f"\n{passed}/{len(results)} passed")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
