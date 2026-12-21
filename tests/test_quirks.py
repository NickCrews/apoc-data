"""Checks that every documented quirk of the data is still true.

Each file in `skills/apoc-data/quirks/` states a claim about the data in its
header comment and ends in a query whose rows carry a `holds` column. This runs
them all, so the claims the skill, `llms.txt` and the "Ask an AI" prompt make
are checked against every release.

Runs against the published Parquet by default. Set APOC_DATA_DIR to a directory
of Parquet files (the output of `apoc-data convert`) to check those instead.
"""

from __future__ import annotations

import os
from pathlib import Path

import duckdb
import pytest

SKILL_DIR = Path(__file__).parent.parent / "skills" / "apoc-data"
QUIRKS = sorted((SKILL_DIR / "quirks").glob("*.sql"))
PUBLIC_DATA_URL = "https://nickcrews.github.io/apoc-data/data/"


@pytest.fixture(scope="session")
def con() -> duckdb.DuckDBPyConnection:
    views = (SKILL_DIR / "views.sql").read_text()
    assert PUBLIC_DATA_URL in views
    data_dir = os.environ.get("APOC_DATA_DIR")
    if data_dir:
        views = views.replace(PUBLIC_DATA_URL, str(Path(data_dir).resolve()) + "/")
    con = duckdb.connect()
    con.execute(views)
    return con


def test_quirks_found():
    assert QUIRKS


@pytest.mark.parametrize("path", QUIRKS, ids=lambda p: p.stem)
def test_quirk_documented(path: Path):
    header = []
    for line in path.read_text().splitlines():
        if not line.startswith("--"):
            break
        header.append(line)
    assert len(header) >= 3, f"{path.name} should open with a comment stating its claim"
    assert any("Workaround" in line for line in header), (
        f"{path.name} should say how to cope"
    )


@pytest.mark.parametrize("path", QUIRKS, ids=lambda p: p.stem)
def test_quirk_holds(con: duckdb.DuckDBPyConnection, path: Path):
    rel = con.sql(path.read_text())
    assert "holds" in rel.columns, f"{path.name} must return a `holds` column"
    rows = [dict(zip(rel.columns, row)) for row in rel.fetchall()]
    assert rows, f"{path.name} returned no rows"
    for row in rows:
        assert row["holds"] is True, f"{path.name} no longer holds: {row}"
