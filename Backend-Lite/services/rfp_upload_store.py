"""
Persist original RFP uploads (PDF/DOCX) for download in native format.
Pasted-text RFPs have no stored file — download is generated as DOCX.
"""

from __future__ import annotations

import os
from pathlib import Path

UPLOAD_ROOT = Path(os.environ.get("RFP_UPLOAD_DIR", "uploads"))

_MEDIA_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".doc": "application/msword",
}


def save_upload(rfp_id: str, filename: str, content: bytes) -> None:
    safe_name = Path(filename or "upload.bin").name
    dest_dir = UPLOAD_ROOT / rfp_id
    dest_dir.mkdir(parents=True, exist_ok=True)
    (dest_dir / safe_name).write_bytes(content)


def get_upload(rfp_id: str) -> tuple[bytes, str, str] | None:
    """Return (bytes, filename, media_type) for the stored upload, if any."""
    dest_dir = UPLOAD_ROOT / rfp_id
    if not dest_dir.is_dir():
        return None
    files = [p for p in dest_dir.iterdir() if p.is_file()]
    if not files:
        return None
    path = files[0]
    ext = path.suffix.lower()
    media_type = _MEDIA_TYPES.get(ext, "application/octet-stream")
    return path.read_bytes(), path.name, media_type


def delete_upload(rfp_id: str) -> None:
    """Remove stored upload files for an RFP, if any."""
    import shutil

    dest_dir = UPLOAD_ROOT / rfp_id
    if dest_dir.is_dir():
        shutil.rmtree(dest_dir, ignore_errors=True)
