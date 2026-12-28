#!/usr/bin/env python3
"""
test_927_spa_api_routes.py — every /api/... the SPA calls is a registered route.

#927: the mover-calibration wizard kept calling /api/calibration/mover/<fid>/*
for months after #784 deleted those routes. `ra()` swallows the 404, so the
buttons silently did nothing and no test noticed. This is the class gate:
each quoted '/api/...' literal in desktop/shared/spa/ (JS + HTML) is turned
into a path template (string concatenation becomes a wildcard) and must
match at least one rule in the live Flask url_map.

The match is deliberately lenient — a dynamic piece matches any segment and
a template that ends in a dynamic piece matches any longer route — so it
catches a deleted route family, not a single wrong id.

Run: python3 tests/test_927_spa_api_routes.py
"""

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _bootstrap  # noqa: F401,E402  SLYLED_DATA isolation (#942)

from parent_server import app  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SPA = os.path.join(ROOT, "desktop", "shared", "spa")

results = []


def ok(name, cond, detail=""):
    results.append((name, bool(cond), detail))


# ── SPA side: '/api/...' literal → template ─────────────────────────────
WILD = "\x00"          # one dynamic piece
_START = re.compile(r"""(['"`])(?=/api/)""")
_TERMINATORS = ",;)}]:"


def _template(text, i, quote):
    """Parse the string expression whose first literal starts at text[i]
    (just past the opening quote). Returns (template, open_ended)."""
    out = []
    n = len(text)
    while True:
        # literal run up to the closing quote
        while i < n and text[i] != quote:
            c = text[i]
            if c in "?#\n":
                return "".join(out), False       # query string / stray EOL
            if c == "\\":
                return "".join(out), False       # \' inside an onclick string
            if quote == "`" and text.startswith("${", i):
                depth, i = 1, i + 2
                while i < n and depth:
                    depth += text[i] == "{"
                    depth -= text[i] == "}"
                    i += 1
                out.append(WILD)
                continue
            out.append(c)
            i += 1
        i += 1                                   # closing quote
        m = re.match(r"\s*\+\s*", text[i:])
        if not m:
            return "".join(out), False
        i += m.end()
        # dynamic expression: scan to the next top-level '+' or terminator
        depth = 0
        while i < n:
            c = text[i]
            if c in "([{":
                depth += 1
            elif c in ")]}":
                if depth == 0:
                    break
                depth -= 1
            elif depth == 0 and (c in _TERMINATORS or c == "\n"):
                break
            elif depth == 0 and c == "?":
                return "".join(out), True        # ternary — give up, open-ended
            elif depth == 0 and c == "+":
                break
            i += 1
        out.append(WILD)
        if i >= n or text[i] != "+":
            return "".join(out), True
        m = re.match(r"\+\s*(['\"`])", text[i:])
        if not m:
            return "".join(out), True            # '+ expr + expr' — open-ended
        quote = m.group(1)
        i += m.end()


def spa_templates():
    found = []
    for dirpath, _dirs, files in os.walk(SPA):
        if os.sep + "vendor" in dirpath:
            continue
        for fn in sorted(files):
            if not fn.endswith((".js", ".html")):
                continue
            path = os.path.join(dirpath, fn)
            with open(path, encoding="utf-8", errors="replace") as fh:
                text = fh.read()
            for m in _START.finditer(text):
                tpl, open_ended = _template(text, m.end(), m.group(1))
                line = text.count("\n", 0, m.start()) + 1
                found.append((os.path.relpath(path, ROOT), line, tpl, open_ended))
    return found


# ── Flask side ──────────────────────────────────────────────────────────
def route_rules():
    rules = []
    for r in app.url_map.iter_rules():
        s = str(r)
        if s.startswith("/api/"):
            rules.append(s.strip("/").split("/"))
    return rules


def _seg_matches(spa_seg, rule_seg, prefix_only=False):
    if rule_seg.startswith("<"):
        return True
    if spa_seg.startswith(("<", ":")):            # '<fid>' / ':id' placeholder text
        return True
    if prefix_only:
        spa_seg = spa_seg.rstrip(WILD)            # '/api/x' + queryString
    pat = ".+".join(re.escape(p) for p in spa_seg.split(WILD))
    if prefix_only:
        return re.match(pat, rule_seg) is not None
    return re.fullmatch(pat, rule_seg) is not None


def matches(tpl, open_ended, rule):
    segs = tpl.strip("/").split("/")
    trailing_slash = tpl.endswith("/")            # '/api/x/' + id …
    for idx, seg in enumerate(segs):
        if idx >= len(rule):
            return False
        if rule[idx].startswith("<path:"):
            return True
        last = idx == len(segs) - 1
        if not _seg_matches(seg, rule[idx], prefix_only=last and open_ended
                            and not trailing_slash):
            return False
    if open_ended:
        return len(rule) >= len(segs) + (1 if trailing_slash else 0)
    return len(rule) == len(segs)


def resolves(tpl, open_ended, rules):
    return any(matches(tpl, open_ended, r) for r in rules)


def run():
    rules = route_rules()
    found = spa_templates()

    ok("url_map has API routes", len(rules) > 200, len(rules))
    ok("SPA scan found API literals", len(found) > 300, len(found))

    # The gate must be able to fail: the #784-deleted family does not resolve,
    # a live sibling does.
    ok("self-check: deleted /api/calibration/mover/<fid>/status is rejected",
       not resolves("/api/calibration/mover/" + WILD + "/status", False, rules))
    ok("self-check: open-ended deleted family is rejected",
       not resolves("/api/calibration/mover/" + WILD, True, rules))
    ok("self-check: /api/mover/<fid>/aim resolves",
       resolves("/api/mover/" + WILD + "/aim", False, rules))
    ok("self-check: open-ended /api/gyro/<id>… resolves",
       resolves("/api/gyro/" + WILD, True, rules))

    dead = [(f, ln, tpl.replace(WILD, "{…}") + ("…" if oe else ""))
            for f, ln, tpl, oe in found if not resolves(tpl, oe, rules)]
    ok("every SPA /api/ literal resolves to a registered route", not dead,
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
