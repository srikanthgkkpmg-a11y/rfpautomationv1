"""Explicitly import Project Echo Mock Data_v2.xlsx into the configured PostgreSQL database.

Run from Backend-Lite: python -m db.load_data (or python db/load_data.py)
Creates tables in VANGUARD_SCHEMA and upserts workbook rows by primary key.
All writes are transactional; use --replace to remove rows absent from the workbook.
Importing this module or starting the API never triggers an upload.
"""
from __future__ import annotations

import argparse
import re
import sys
from contextlib import contextmanager
from pathlib import Path

import openpyxl
from psycopg import sql
from sqlalchemy import create_engine

# Running "python db/load_data.py" puts only db/ on sys.path; add Backend-Lite so "db" resolves.
# __file__ is undefined in notebooks, where the working directory (Backend-Lite or db/) is used instead.
try:
    BACKEND_DIR = Path(__file__).resolve().parent.parent
except NameError:
    cwd = Path.cwd().resolve()
    BACKEND_DIR = cwd.parent if cwd.name == "db" else cwd
sys.path.insert(0, str(BACKEND_DIR))

from db.settings import DATABASE_URL, VANGUARD_SCHEMA

# Backend-Lite's parent folder holds the workbook.
ROOT = BACKEND_DIR.parent
DEFAULT_EXCEL = ROOT / "Project Echo Mock Data_v2.xlsx"

# Frontend ClientId -> Excel client name. Chosen by closest profile match
# (status, industry, tier, consultant and risk/propensity).
CLIENT_MAP = {
    "apex": "Glenbrook Industrial Group",
    "meridian": "Brightgate Health System",
    "horizon": "Summitwood Technologies",
    "cascade": "Larkford Energy",
}

# rep_client_map is a convenience view of clients.rep_id, not a model table.
SKIP_SHEETS = {"README", "rep_client_map"}
_IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def _is_int(v: str) -> bool:
    return bool(re.fullmatch(r"-?\d+", v))


def _is_float(v: str) -> bool:
    try:
        float(v)
        return True
    except ValueError:
        return False


def infer_type(values: list) -> str:
    present = [str(v).strip() for v in values if v is not None and str(v).strip() != ""]
    if not present:
        return "TEXT"
    if all(v in ("True", "False") for v in present):
        return "BOOLEAN"
    if all(_is_int(v) for v in present):
        return "BIGINT"
    if all(_is_float(v) for v in present):
        return "DOUBLE PRECISION"
    return "TEXT"


def convert(value, col_type: str):
    if value is None or (isinstance(value, str) and value.strip() == ""):
        return None
    s = str(value).strip()
    if col_type == "BOOLEAN":
        return s == "True"
    if col_type == "BIGINT":
        return int(s)
    if col_type == "DOUBLE PRECISION":
        return float(s)
    return s


@contextmanager
def _transaction():
    """Connect like db/rfp_store.py (SQLAlchemy engine, postgresql+psycopg URL); one transaction."""
    url = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)
    engine = create_engine(url, pool_pre_ping=True, connect_args={"connect_timeout": 8})
    raw = engine.raw_connection()
    conn = raw.driver_connection
    try:
        yield conn
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        raw.close()
        engine.dispose()


def load(excel: Path, *, replace: bool = False) -> dict[str, int]:
    wb = openpyxl.load_workbook(excel, read_only=True, data_only=True)
    counts: dict[str, int] = {}
    imported_ids: dict[str, list] = {}
    workbook_clients: dict[str, str] = {}
    try:
        with _transaction() as conn:
            conn.execute(sql.SQL("CREATE SCHEMA IF NOT EXISTS {}").format(sql.Identifier(VANGUARD_SCHEMA)))
            conn.execute("SELECT set_config('search_path', %s, true)", (f'"{VANGUARD_SCHEMA}", pg_catalog',))
            for ws in wb.worksheets:
                if ws.title in SKIP_SHEETS:
                    continue
                sheet_rows = [r for r in ws.iter_rows(values_only=True) if any(c is not None for c in r)]
                if not sheet_rows:
                    continue
                headers = [str(h).strip() for h in sheet_rows[0]]
                for name in [ws.title, *headers]:
                    if not _IDENT.fullmatch(name):
                        raise ValueError(f"Unsafe identifier in sheet {ws.title!r}: {name!r}")
                if "id" not in headers:
                    raise ValueError(f"Sheet {ws.title!r} must have an id column for repeatable imports.")
                data = sheet_rows[1:]
                id_index = headers.index("id")
                imported_ids[ws.title] = [r[id_index] for r in data]
                if ws.title == "clients":
                    workbook_clients = {r[headers.index("name")]: r[id_index] for r in data}
                types = [infer_type([r[i] for r in data]) for i in range(len(headers))]
                columns = sql.SQL(", ").join(
                    sql.SQL("{} {}{}").format(sql.Identifier(h), sql.SQL(t), sql.SQL(" PRIMARY KEY" if h == "id" else ""))
                    for h, t in zip(headers, types)
                )
                conn.execute(sql.SQL("CREATE TABLE IF NOT EXISTS {} ({})").format(sql.Identifier(ws.title), columns))
                updates = sql.SQL(", ").join(
                    sql.SQL("{} = EXCLUDED.{}").format(sql.Identifier(h), sql.Identifier(h))
                    for h in headers if h != "id"
                )
                statement = sql.SQL("INSERT INTO {} ({}) VALUES ({}) ON CONFLICT (id) DO UPDATE SET {}").format(
                    sql.Identifier(ws.title), sql.SQL(", ").join(map(sql.Identifier, headers)),
                    sql.SQL(", ").join(sql.Placeholder() for _ in headers), updates,
                )
                with conn.cursor() as cursor:
                    cursor.executemany(statement, [[convert(r[i], types[i]) for i in range(len(headers))] for r in data])
                for h in headers:
                    if h.endswith("_id"):
                        conn.execute(sql.SQL("CREATE INDEX IF NOT EXISTS {} ON {} ({})").format(
                            sql.Identifier(f"ix_{ws.title}_{h}"), sql.Identifier(ws.title), sql.Identifier(h)))
                counts[ws.title] = len(data)
            conn.execute("CREATE TABLE IF NOT EXISTS client_map (frontend_id TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id))")
            for fid, name in CLIENT_MAP.items():
                client_id = workbook_clients.get(name)
                if not client_id:
                    raise ValueError(f"Mapped client {name!r} not found in clients sheet")
                conn.execute("INSERT INTO client_map VALUES (%s, %s) ON CONFLICT (frontend_id) DO UPDATE SET client_id = EXCLUDED.client_id", (fid, client_id))
            counts["client_map"] = len(CLIENT_MAP)
            if replace:
                conn.execute("DELETE FROM client_map WHERE NOT (frontend_id = ANY(%s))", (list(CLIENT_MAP),))
                for table, ids in imported_ids.items():
                    conn.execute(sql.SQL("DELETE FROM {} WHERE NOT (id = ANY(%s))").format(sql.Identifier(table)), (ids,))
    finally:
        wb.close()
    return counts


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--excel", type=Path, default=DEFAULT_EXCEL)
    p.add_argument("--replace", action="store_true", help="Remove obsolete rows from imported sales tables in the same transaction.")
    args, _ = p.parse_known_args()  # notebooks inject extra argv such as -f kernel.json
    counts = load(args.excel, replace=args.replace)
    for table, n in counts.items():
        print(f"{table:<24} {n:>5} rows")
    print(f"Imported {sum(counts.values())} workbook rows into PostgreSQL schema {VANGUARD_SCHEMA}.")


if __name__ == "__main__":
    main()
