"""
Shared utilities for all agent nodes.
- make_audit_entry / make_agent_state  → build typed dicts
- emit_agent_event                     → publish WebSocket update via event_bus
- progress_animation                   → async context manager that streams
                                         fake progress while an LLM call runs
"""

import asyncio
import contextlib
import time
import uuid
from typing import Optional

from graph.state import AuditEntry, AgentStateEntry
from services.event_bus import event_bus
from db.rfp_store import update_rfp_progress, update_hitl_pending

# Maps agent_id → (stage label, cumulative overall % when this agent finishes)
_AGENT_DONE_PROGRESS: dict[str, tuple[str, int]] = {
    "research":     ("Research",            20),
    "requirements": ("Requirements Parsing", 40),
    "pricing":      ("Pricing Analysis",     60),
    "draft":        ("Draft Generation",     80),
    "tone":         ("Tone & Coverage",      100),
}


# ── Factories ────────────────────────────────────────────────────────────────

def make_audit_entry(
    from_agent_id: str,
    to_agent_id: str,
    topic: str,
    snippet: str,
    full: Optional[str] = None,
) -> AuditEntry:
    return {
        "id": f"ae-{uuid.uuid4().hex[:8]}",
        "timestamp": time.time() * 1000,
        "from_agent_id": from_agent_id,
        "to_agent_id": to_agent_id,
        "topic": topic,
        "snippet": snippet[:200],
        "full": full,
    }


def make_agent_state(
    column: str,
    task: str,
    progress: int,
    awaiting: Optional[str] = None,
    interrupt_payload: Optional[str] = None,
    output_summary: Optional[str] = None,
) -> AgentStateEntry:
    return {
        "column": column,
        "task": task,
        "started_at": time.time() * 1000,
        "progress": progress,
        "awaiting": awaiting,
        "interrupt_payload": interrupt_payload,
        "output_summary": output_summary,
    }


# ── WebSocket emitter ─────────────────────────────────────────────────────────

async def emit_agent_event(
    rfp_id: str,
    agent_id: str,
    column: str,
    task: str,
    progress: int,
    *,
    awaiting: Optional[str] = None,
    interrupt_payload: Optional[str] = None,
    output_summary: Optional[str] = None,
    pending_hitl_update: Optional[dict] = None,
    new_audit_entries: Optional[list] = None,
) -> None:
    """Publish a partial state-update event to all WebSocket clients for rfp_id."""
    # Persist overall RFP progress to DB when an agent completes its stage
    if column == "done" and agent_id in _AGENT_DONE_PROGRESS:
        stage_label, overall_pct = _AGENT_DONE_PROGRESS[agent_id]
        try:
            await update_rfp_progress(rfp_id, stage_label, overall_pct)
        except Exception:
            pass  # never block the workflow for a DB write

    # Sync hitl_pending to DB so the homepage KPI and row badge stay accurate
    if pending_hitl_update:
        try:
            # If any agent is entering human-review (True) → record it
            # If all are cleared (False) → set to None
            entering = [aid for aid, val in pending_hitl_update.items() if val is True]
            if entering:
                await update_hitl_pending(rfp_id, entering[0])
            else:
                await update_hitl_pending(rfp_id, None)
        except Exception:
            pass  # never block the workflow for a DB write

    await event_bus.publish(rfp_id, {
        "type": "agent_update",
        "agentId": agent_id,
        "agentState": {
            "column": column,
            "task": task,
            "progress": progress,
            "startedAt": int(time.time() * 1000),
            "awaiting": awaiting,
            "interruptPayload": interrupt_payload,
            "outputSummary": output_summary,
        },
        "pendingHitlUpdate": pending_hitl_update or {},
        "newAuditEntries": new_audit_entries or [],
    })


# ── Progress animation ────────────────────────────────────────────────────────

@contextlib.asynccontextmanager
async def progress_animation(
    rfp_id: str,
    agent_id: str,
    task: str,
    estimated_secs: float = 15.0,
    column: str = "working",
):
    """
    Streams fake progress (0 → 90 %) while the wrapped block runs (e.g. LLM call).
    Cancels cleanly when the block exits.

    Usage:
        async with progress_animation(rfp_id, "research", "Analysing prospect…"):
            result = await llm.ainvoke(prompt)
    """
    start = time.time()

    async def _animate() -> None:
        while True:
            elapsed = time.time() - start
            pct = min(90, int(elapsed / estimated_secs * 100))
            await emit_agent_event(rfp_id, agent_id, column, task, pct)
            await asyncio.sleep(2)

    anim_task = asyncio.create_task(_animate())
    try:
        yield
    finally:
        anim_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await anim_task
