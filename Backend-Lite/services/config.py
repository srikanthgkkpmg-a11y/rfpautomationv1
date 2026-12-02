# import os
# from urllib.parse import quote_plus
# from dotenv import load_dotenv

# load_dotenv()

# GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
# GCP_PROJECT: str = os.getenv("GCP_PROJECT", "")
# GCP_LOCATION: str = os.getenv("GCP_LOCATION", "us-central1")

# # Build DATABASE_URL from individual Cloud SQL connection variables.
# # quote_plus encodes special characters (%, $, ), etc.) in the password
# # so they don't break the URL parser.
# _pg_host: str = os.getenv("POSTGRES_HOST", "localhost")
# _pg_port: str = os.getenv("POSTGRES_PORT", "5432")
# _pg_db: str = os.getenv("POSTGRES_DB", "postgres")
# _pg_user: str = quote_plus(os.getenv("POSTGRES_USER", "postgres"))
# _pg_password: str = quote_plus(os.getenv("POSTGRES_PASSWORD", ""))
# DATABASE_URL: str = (
#     os.getenv("DATABASE_URL")
#     or f"postgresql://{_pg_user}:{_pg_password}@{_pg_host}:{_pg_port}/{_pg_db}"
# )

# AUTO_APPROVE_HITL: bool = os.getenv("AUTO_APPROVE_HITL", "true").lower() == "true"
# PORT: int = int(os.getenv("PORT", "8000"))
# FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:8080")

import os
from db.settings import DATABASE_URL
from dotenv import load_dotenv
 
load_dotenv()


def _project_from_adc() -> str:
    """Best-effort project discovery from Application Default Credentials."""
    try:
        import google.auth  # type: ignore

        _, project_id = google.auth.default()
        return (project_id or "").strip()
    except Exception:
        return ""


def _clean_project(raw: str | None) -> str:
    """Normalize project env values to a plain project ID."""
    value = (raw or "").strip()
    if not value:
        return ""
    if value.startswith("projects/"):
        # Accept resource-form values like "projects/my-project".
        value = value.split("/", 2)[1] if "/" in value else value
    if "/" in value:
        # If a full resource path is provided, keep only the first segment after projects.
        value = value.split("/")[0]
    return value


def _clean_location(raw: str | None) -> str:
    """Normalize location env values to a plain region (e.g. us-central1)."""
    value = (raw or "").strip()
    if not value:
        return "us-central1"
    if value.startswith("locations/"):
        parts = value.split("/", 1)
        if len(parts) == 2 and parts[1].strip():
            return parts[1].strip()
    if "/" in value:
        # Handle resource-form values like "projects/x/locations/us-central1".
        tail = value.rsplit("/", 1)[-1].strip()
        return tail or "us-central1"
    return value
 
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
GCP_PROJECT: str = _clean_project(
    os.getenv("GCP_PROJECT")
    or os.getenv("GOOGLE_CLOUD_PROJECT")
    or os.getenv("GCLOUD_PROJECT")
    or os.getenv("PROJECT_ID")
    or _project_from_adc()
)
GCP_LOCATION: str = _clean_location(os.getenv("GCP_LOCATION") or os.getenv("GOOGLE_CLOUD_LOCATION"))
 
 
AUTO_APPROVE_HITL: bool = os.getenv("AUTO_APPROVE_HITL", "false").lower() == "true"
PORT: int = int(os.getenv("PORT", "8000"))
FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:8080")