"""Database settings shared by the API and the explicit workbook importer."""
import os
import re
from pathlib import Path
from urllib.parse import quote

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def database_url() -> str:
    if os.getenv("DATABASE_URL"):
        return os.environ["DATABASE_URL"]
    user = quote(os.getenv("POSTGRES_USER", "postgres"), safe="")
    password = quote(os.getenv("POSTGRES_PASSWORD", ""), safe="")
    database = quote(os.getenv("POSTGRES_DB", "postgres"), safe="")
    host = os.getenv("POSTGRES_HOST")
    port = os.getenv("POSTGRES_PORT", "5432")
    if host:
        return f"postgresql://{user}:{password}@{host}:{port}/{database}"
    instance = os.getenv("CLOUD_SQL_INSTANCE")
    if instance:
        socket = quote(f"/cloudsql/{instance}", safe="")
        return f"postgresql://{user}:{password}@/{database}?host={socket}"
    raise ValueError("Set DATABASE_URL, POSTGRES_HOST, or CLOUD_SQL_INSTANCE in Backend-Lite/.env.")


DATABASE_URL = database_url()
VANGUARD_SCHEMA = os.getenv("VANGUARD_SCHEMA", "vanguard")
if not re.fullmatch(r"[a-z_][a-z0-9_]{0,62}", VANGUARD_SCHEMA) or (
    VANGUARD_SCHEMA == "public" or VANGUARD_SCHEMA.startswith("pg_")
    or VANGUARD_SCHEMA == "information_schema"
):
    raise ValueError("VANGUARD_SCHEMA must be a dedicated lowercase PostgreSQL schema, such as vanguard.")
