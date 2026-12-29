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
        if len(row) != 5:
            errors.append(f"{ident}: cinq colonnes attendues")
            continue
        _, owner, associated, test, oracle = row
        if owner not in known:
            errors.append(f"{ident}: responsable principal unique inconnu ou absent")
        dependencies = associated.split("/") if associated else []
        if (not set(dependencies) <= known or owner in dependencies
                or len(dependencies) != len(set(dependencies))):
            errors.append(f"{ident}: association inconnue, répétée ou identique au responsable")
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


def validate_domain(requirements, matrix, domain):
    """Check individual links, not the semantic correctness of mappings."""
    errors = []
    expected = {row[0]: row[1] for row in requirements}
    oracles = {row[0]: row[3:] for row in matrix if len(row) == 5}
    actual = Counter()
    for row in domain:
        ident = row[0]
        actual[ident] += 1
        if expected.get(ident) == "M":
            if (len(row) != 4 or not all(row[1:]) or ident not in oracles
                    or row[3] != f"[{oracles[ident][0]}](../architecture/mvp-traceability.md) : {oracles[ident][1]}"):
                errors.append(f"{ident}: correspondance domaine MVP ou oracle absent/invalide")
        elif expected.get(ident) == "C":
            if len(row) != 2 or not row[1]:
                errors.append(f"{ident}: correspondance cible absente/invalide")
        else:
            errors.append(f"{ident}: exigence domaine inconnue")
    for ident in sorted(expected.keys() - actual.keys()):
        errors.append(f"{ident}: correspondance domaine manquante")
    for ident, count in sorted(actual.items()):
        if count != 1:
            errors.append(f"{ident}: correspondance domaine dupliquée")
    return errors


def main():
    requirements = list(rows(ROOT / "docs/specifications/requirements.md"))
    matrix = list(rows(ROOT / "docs/architecture/mvp-traceability.md"))
    errors = validate(
        requirements, matrix,
        (ROOT / "docs/architecture/architecture.md").read_text(encoding="utf-8"),
    )
    errors.extend(validate_domain(requirements, matrix, rows(ROOT / "docs/domain/traceability.md")))
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print("Matrice : 50/50 exigences MVP, 50 responsables uniques, 50 tests nommés, aucun doublon.")
    print("Domaine : 50/50 M reliées aux oracles exacts, 23/23 C distinctes.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
