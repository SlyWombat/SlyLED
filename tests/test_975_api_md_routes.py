#!/usr/bin/env python3
"""
test_975_api_md_routes.py — every endpoint docs/API.md documents exists.

#975: docs/API.md kept documenting /api/runners, /api/flights, /api/shows
and POST /api/action for months after #118 deleted them. This gate checks
each `### METHOD /path` heading and each `curl` example against the live
Flask url_map, method included. `:id`-style segments match any converter.

It checks what API.md claims, not what it omits: API.md is a partial
reference and this test does not require every route to be documented.

Run: python3 tests/test_975_api_md_routes.py
"""

import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import _bootstrap  # noqa: F401,E402  SLYLED_DATA isolation (#942)

from parent_server import app  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, ".."))
API_MD = os.path.join(ROOT, "docs", "API.md")

_HEADING = re.compile(r"^###\s+(GET|POST|PUT|DELETE|PATCH)\s+(/\S*)")
_CURL = re.compile(r"curl\b.*?https?://localhost:8080(/[^\s'\"?]*)")
_CURL_METHOD = re.compile(r"-X\s+(GET|POST|PUT|DELETE|PATCH)\b")

results = []


def ok(name, cond, detail=""):
    results.append((name, bool(cond), detail))


def route_table():
    """{tuple(segments): set(methods)} with every <converter> as '*'."""
    table = {}
    for r in app.url_map.iter_rules():
        s = str(r)
        if s.startswith("/<path:"):
            continue                      # SPA catch-all would match anything
        key = tuple(re.sub(r"<[^>]+>", "*", s).strip("/").split("/"))
        table.setdefault(key, set()).update(r.methods)
    return table


def documented():
    found = []
    with open(API_MD, encoding="utf-8") as fh:
        for ln, line in enumerate(fh, 1):
            m = _HEADING.match(line)
            if m:
                found.append((ln, m.group(1), m.group(2)))
                continue
            m = _CURL.search(line)
            if m:
                mm = _CURL_METHOD.search(line)
                meth = mm.group(1) if mm else ("POST" if " -d " in line else "GET")
                found.append((ln, meth, m.group(1)))
    return found


def exists(method, path, table):
    segs = tuple(re.sub(r":\w+", "*", path).strip("/").split("/"))
    for key, methods in table.items():
        if len(key) == len(segs) and all(
                k == "*" or s == "*" or k == s for k, s in zip(key, segs)):
            if method in methods:
                return True
    return False


def run():
    table = route_table()
    found = documented()

    ok("API.md scan found endpoints", len(found) > 30, len(found))
    ok("self-check: GET /api/children/:id/status exists",
       exists("GET", "/api/children/:id/status", table))
    ok("self-check: deleted GET /api/runners is rejected",
       not exists("GET", "/api/runners", table))
    ok("self-check: wrong method is rejected (DELETE /api/settings)",
       not exists("DELETE", "/api/settings", table))

    dead = [f"API.md:{ln} {m} {p}" for ln, m, p in found
            if not exists(m, p, table)]
    ok("every documented endpoint is a registered route", not dead,
       "; ".join(dead[:20]) + (f" (+{len(dead) - 20} more)" if len(dead) > 20 else ""))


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
