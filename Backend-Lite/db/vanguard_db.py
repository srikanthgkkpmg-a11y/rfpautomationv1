"""Read-only PostgreSQL access to the workbook's dedicated schema."""
from __future__ import annotations

import logging
import os
from collections.abc import Iterator, Sequence
from datetime import date
from decimal import Decimal
from typing import Any

import psycopg
from psycopg.adapt import Loader
from psycopg.rows import dict_row
from fastapi import HTTPException

from db.settings import DATABASE_URL, VANGUARD_SCHEMA

Connection = psycopg.Connection[dict[str, Any]]
AS_OF = date.fromisoformat(os.environ.get("VANGUARD_AS_OF", "2026-11-19"))
logger = logging.getLogger("uvicorn.error")


class NumericLoader(Loader):
    """SUM()/AVG() return numeric; hand back int/float (as SQLite did) instead of Decimal."""

    def load(self, data):
        value = Decimal(bytes(data).decode())
        return int(value) if value == value.to_integral_value() else float(value)


def get_db() -> Iterator[Connection]:
    try:
        with psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=8) as conn:
            conn.adapters.register_loader("numeric", NumericLoader)
            conn.execute("SET TRANSACTION READ ONLY")
            # Do not fall back to public: its rfps table belongs to the workflow service.
            conn.execute("SELECT set_config('search_path', %s, true)", (f'"{VANGUARD_SCHEMA}", pg_catalog',))
            yield conn
    except psycopg.OperationalError as exc:
        logger.error("Sales database connection failed (%s): %s", type(exc).__name__, str(exc).strip())
        raise HTTPException(503, "Sales database unavailable. Check the PostgreSQL settings and network access.") from exc
    except (psycopg.errors.UndefinedTable, psycopg.errors.InvalidSchemaName) as exc:
        logger.error("Sales database has not been initialized (%s).", type(exc).__name__)
        raise HTTPException(503, "Sales data has not been imported. Run python -m db.load_data from Backend-Lite.") from exc


def rows(conn: Connection, sql: str, params: Sequence[Any] = ()) -> list[dict[str, Any]]:
    return conn.execute(sql, params).fetchall()


def one(conn: Connection, sql: str, params: Sequence[Any] = ()) -> dict[str, Any] | None:
    return conn.execute(sql, params).fetchone()


def table_names(conn: Connection) -> list[str]:
    return [r["table_name"] for r in rows(conn,
        "SELECT table_name FROM information_schema.tables WHERE table_schema = %s AND table_type = 'BASE TABLE' ORDER BY table_name",
        (VANGUARD_SCHEMA,))]


def column_names(conn: Connection, table: str) -> list[str]:
    return [r["column_name"] for r in rows(conn,
        "SELECT column_name FROM information_schema.columns WHERE table_schema = %s AND table_name = %s ORDER BY ordinal_position",
        (VANGUARD_SCHEMA, table))]
