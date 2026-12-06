import csv


def rows_not_yet_stored(rows: list[dict], store: list[dict]) -> list[dict]:
    """Return the rows whose id the store does not hold yet."""
    stored = {row["id"] for row in store}
    return [row for row in rows if row["id"] not in stored]


def run_import(path: str, store: list[dict]) -> None:
    """Read the CSV at `path` and append each row the store does not hold yet."""
    with open(path, newline="") as f:
        rows = list(csv.DictReader(f))
    new_rows = rows_not_yet_stored(rows, store)
    store.extend(new_rows)
