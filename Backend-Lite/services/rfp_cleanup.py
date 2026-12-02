"""Remove auxiliary resources when an RFP is deleted."""

from __future__ import annotations

import asyncio
import logging

from services.rfp_upload_store import delete_upload

log = logging.getLogger(__name__)


async def cleanup_rfp_resources(rfp_id: str) -> None:
    """Delete uploads and LangGraph checkpoint thread for one RFP."""
    delete_upload(rfp_id)

    try:
        from persistence.checkpointer import get_checkpointer

        checkpointer = get_checkpointer()
        if hasattr(checkpointer, "adelete_thread"):
            await checkpointer.adelete_thread(rfp_id)
    except Exception:
        log.debug("Checkpoint cleanup skipped for %s", rfp_id, exc_info=True)


async def cleanup_rfp_resources_bulk(rfp_ids: list[str]) -> None:
    if not rfp_ids:
        return
    await asyncio.gather(*(cleanup_rfp_resources(rfp_id) for rfp_id in rfp_ids))
