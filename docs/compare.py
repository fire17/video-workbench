#!/usr/bin/env python3
"""Compare two paired, single-condition runs. See QUALITY.md for the schema."""
import json
import math
import sys
from pathlib import Path


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "duplicate JSON field")
        result[key] = value
    return result


def load(path):
    return json.loads(Path(path).read_text(encoding="utf8"), object_pairs_hook=unique)


def validate(run):
    require(type(run) is dict and set(run) == {"build", "condition", "exposure", "trials"},
            "expected build, condition, exposure and trials")
    for key in ("build", "condition"):
        require(type(run[key]) is str and run[key].strip(), f"invalid {key}")
    require(run["exposure"] in ("unseen", "regression"), "unknown exposure")
    require(type(run["trials"]) is list and run["trials"], "empty trial list")
    rows = {}
    for row in run["trials"]:
        require(type(row) is dict and set(row) == {"id", "kind", "ok", "ms"}, "invalid trial fields")
        key, kind, ok, ms = (row[x] for x in ("id", "kind", "ok", "ms"))
        require(type(key) is str and key.strip() and key not in rows, "missing or duplicate trial ID")
        require(kind in ("answer", "cut", "ignore") and type(ok) is bool, "bad kind or outcome")
        if kind == "ignore" or not ok:
            require(ms is None, "use null for failed or untimed trials")
        else:
            require(type(ms) in (float, int) and math.isfinite(ms) and 0 <= ms <= 10000,
                    "success needs measured latency within 10000 ms")
        rows[key] = row
    return rows


def compare(base, new):
    a, b = validate(base), validate(new)
    require(base["build"] != new["build"], "same build IDs")
    for key in ("condition", "exposure"):
        require(base[key] == new[key], f"mismatched {key}")
    require(a.keys() == b.keys() and all(a[k]["kind"] == b[k]["kind"] for k in a),
            "trial IDs or tasks differ")
    report = {"exposure": base["exposure"], "builds": [base["build"], new["build"]],
              "regression": False, "groups": {}}
    for kind in sorted({r["kind"] for r in a.values()}):
        keys = [k for k in a if a[k]["kind"] == kind]
        n = len(keys)
        lost = sum(a[k]["ok"] and not b[k]["ok"] for k in keys)
        summary = {"n": n, "lost": lost,
                   "gained": sum(b[k]["ok"] and not a[k]["ok"] for k in keys),
                   "passed": [sum(run[k]["ok"] for k in keys) for run in (a, b)]}
        report["groups"][kind] = summary
        if lost:
            report["regression"] = True
        if kind == "ignore":
            continue
        timings = [sorted(run[k]["ms"] if run[k]["ok"] else 10000 for k in keys)
                   for run in (a, b)]
        for p in (50, 95):
            i = math.ceil(n * p / 100) - 1
            x, y = (ts[i] for ts in timings)
            summary[f"penalized_p{p}_ms"] = [x, y]
            if y > x:
                report["regression"] = True
    return report


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python3 compare.py baseline.json candidate.json")
    try:
        report = compare(load(sys.argv[1]), load(sys.argv[2]))
    except (OSError, ValueError, OverflowError) as error:
        print(f"Invalid comparison: {error}", file=sys.stderr)
        sys.exit(2)
    print(json.dumps(report, indent=2, allow_nan=False))
    sys.exit(int(report["regression"]))
