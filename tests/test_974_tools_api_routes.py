#!/usr/bin/env python3
"""
test_974_tools_api_routes.py — every orchestrator /api/... a tools/ script
calls is a registered route.

#974: tools/post_cal_confirm.py and tools/live_test_monitor.py kept calling
/api/calibration/mover/<fid>/* after #784 deleted those routes; nothing
noticed because the tools are hand-run against live hardware. This extends
the #927 SPA gate (tests/test_927_spa_api_routes.py) to tools/*.py: each
'/api/...' path in the source (f-string fields become wildcards) must match
a rule in the live Flask url_map, using the same lenient matcher.

Excluded on purpose:
  - tools/devgui/ — its own Flask server with its own /api/ routes.
  - EXTERNAL_PATHS — other services' APIs that tools call (Ollama).

Run: python3 tests/test_974_tools_api_routes.py
"""

import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import _bootstrap  # noqa: F401,E402  SLYLED_DATA isolation (#942)

import test_927_spa_api_routes as g  # noqa: E402  (imports parent_server)

ROOT = os.path.abspath(os.path.join(HERE, ".."))
TOOLS = os.path.join(ROOT, "tools")
SKIP_DIRS = {os.path.join(TOOLS, "devgui")}
EXTERNAL_PATHS = {"/api/generate"}          # Ollama (autotune_*, docs/translate.py)

_PATH = re.compile(r"(?<![\w.])/api/[A-Za-z0-9_\-/{}<>:.]*")
_CONCAT = re.compile(r"""['"]\s*\+""")       # "/api/x/" + fid

results = []


def ok(name, cond, detail=""):
    results.append((name, bool(cond), detail))


def tools_templates():
    found = []
    for dirpath, dirs, files in os.walk(TOOLS):
        dirs[:] = [d for d in dirs if os.path.join(dirpath, d) not in SKIP_DIRS]
        for fn in sorted(files):
            if not fn.endswith(".py"):
                continue
            path = os.path.join(dirpath, fn)
            with open(path, encoding="utf-8", errors="replace") as fh:
                for ln, line in enumerate(fh, 1):
                    for m in _PATH.finditer(line):
                        raw = m.group(0).rstrip(".:")
                        if raw in EXTERNAL_PATHS:
                            continue
                        tpl = re.sub(r"\{[^}]*\}", g.WILD, raw)
                        open_ended = _CONCAT.match(line, m.end()) is not None
                        found.append((os.path.relpath(path, ROOT), ln, tpl,
                                      open_ended))
    return found


def run():
    rules = g.route_rules()
    found = tools_templates()

    ok("tools scan found API paths", len(found) > 20, len(found))
    ok("self-check: f-string field becomes a wildcard",
       g.resolves(re.sub(r"\{[^}]*\}", g.WILD, "/api/mover/{fid}/aim"),
                  False, rules))
    ok("self-check: deleted /api/calibration/mover/{fid}/aim is rejected",
       not g.resolves("/api/calibration/mover/" + g.WILD + "/aim", False, rules))

    dead = [(f, ln, tpl.replace(g.WILD, "{…}") + ("…" if oe else ""))
            for f, ln, tpl, oe in found if not g.resolves(tpl, oe, rules)]
    ok("every tools/ /api/ path resolves to a registered route", not dead,
       "; ".join(f"{f}:{ln} {t}" for f, ln, t in dead[:20])
       + (f" (+{len(dead) - 20} more)" if len(dead) > 20 else ""))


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
