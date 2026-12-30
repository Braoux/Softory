#!/usr/bin/env python3
"""Check coverage and fail-closed classification of this qualification snapshot."""
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def rows(path):
    for line in path.read_text(encoding="utf-8").splitlines():
        if re.match(r"^\| [A-Z]{3}-\d{3} \|", line):
            yield [cell.strip() for cell in line.strip("|").split("|")]

expected = {r[0]: r[3] for r in rows(ROOT / "docs/architecture/mvp-traceability.md")}
actual = list(rows(ROOT / "docs/project/mvp-qualification-ledger.md"))
ids = Counter(r[0] for r in actual)
if len(expected) != 50 or len(actual) != 50 or ids != Counter(expected.keys()):
    raise SystemExit("Ledger qualification: 50 identifiants uniques requis")
if any(len(r) != 5 or expected[r[0]] != r[1] or r[2] not in
       {"O-fixture", "O-SQL", "O-local", "N", "B"} or r[3] not in {"N", "B"} or not r[4]
       for r in actual):
    raise SystemExit("Ledger qualification: oracle/état/limite invalide ou promotion interdite")
print("Qualification : 50/50 oracles répertoriés, aucune promotion opérationnelle.")
