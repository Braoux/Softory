"""Contrôle structurel de la matrice. N'exécute pas les épreuves du MVP."""
from collections import Counter
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
ID = re.compile(r"[A-Z]{3}-\d{3}")


def rows(path):
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("| ") and line.endswith("|"):
            cols = [value.strip() for value in line[1:-1].split("|")]
            if ID.fullmatch(cols[0]):
                yield cols


def validate(requirements, matrix, architecture):
    errors = []
    requirements = list(requirements)
    all_ids = Counter(row[0] for row in requirements)
    valid = [row for row in requirements if len(row) == 5 and row[1] in {"M", "C"}]
    expected = {row[0] for row in valid if row[1] == "M"}
    known = set(re.findall(r"^\| ([A-Z]+) \|", architecture, re.M))
    actual = Counter()
    for row in matrix:
        ident = row[0]
        actual[ident] += 1
        if len(row) != 4:
            errors.append(f"{ident}: quatre colonnes attendues")
            continue
        _, modules, test, oracle = row
        if not modules or not set(modules.split("/")) <= known:
            errors.append(f"{ident}: module inconnu ou absent")
        if test != f"T-{ident}" or not oracle:
            errors.append(f"{ident}: test ou oracle invalide")
    if len(all_ids) != 73 or len(valid) != 73 or len(expected) != 50:
        errors.append("Référence adoptée : 73 identifiants uniques valides dont 50 M attendus")
    for ident, count in sorted(actual.items()):
        if count != 1:
            errors.append(f"{ident}: entrée dupliquée")
    for ident in sorted(expected.difference(actual)):
        errors.append(f"{ident}: entrée manquante")
    for ident in sorted(actual.keys() - expected):
        errors.append(f"{ident}: hors MVP ou inconnu")
    return errors


def main():
    errors = validate(
        rows(ROOT / "docs/specifications/requirements.md"),
        rows(ROOT / "docs/architecture/mvp-traceability.md"),
        (ROOT / "docs/architecture/architecture.md").read_text(encoding="utf-8"),
    )
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print("Matrice : 50/50 exigences MVP, 50 tests nommés, aucun doublon.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
