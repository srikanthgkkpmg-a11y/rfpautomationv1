"""
REST endpoints for RFP management and HITL approvals.
"""

import asyncio
import time
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, HTTPException
from langchain_core.messages import HumanMessage, SystemMessage

from api.models.rfp import CreateRfpRequest, HitlDecisionRequest, RfpMetadataExtract, RfpNameExtract, RfpTextInputRequest
from db.rfp_store import create_rfp, delete_rfp, get_rfp, list_rfps, update_hitl_pending
from graph.rfp_graph import get_graph
from graph.state import RfpGraphState
from langgraph.types import Command
from services.llm import llm

router = APIRouter(prefix="/api")

AGENT_STAGE_MAP = {
    "research": "Research",
    "requirements": "Requirements Parsing",
    "pricing": "Pricing Analysis",
    "draft": "Draft Generation",
    "tone": "Tone & Coverage",
}


def _initial_state(rfp_id: str, data: dict) -> RfpGraphState:
    now_ms = time.time() * 1000
    bench = {"column": "bench", "task": "Idle", "started_at": now_ms, "progress": 0, "awaiting": None, "interrupt_payload": None}
    return {
        "rfp_id": rfp_id,
        "rfp_name": data["name"],
        "client": data["client"],
        "rfp_type": data["rfp_type"],
        "value": data["value"],
        "due_at": data["due_at"],
        "submitted_at": datetime.now(timezone.utc).isoformat(),
        "document_text": data.get("document_text", ""),
        "research_output": "",
        "requirements": [],
        "pricing_recommendation": {},
        "draft_sections": {},
        "final_draft": "",
        "research_feedback": "",
        "requirements_feedback": "",
        "pricing_feedback": "",
        "draft_feedback": "",
        "tone_feedback": "",
        "research_approved": False,
        "requirements_approved": False,
        "pricing_approved": False,
        "draft_approved": False,
        "tone_approved": False,
        "agent_states": {k: dict(bench) for k in ["research", "requirements", "pricing", "draft", "tone"]},
        "audit_trail": [],
        "pending_hitl": {k: False for k in ["research", "requirements", "pricing", "draft", "tone"]},
    }


async def _run_graph(rfp_id: str, state: RfpGraphState) -> None:
    graph = get_graph()
    config = {"configurable": {"thread_id": rfp_id}}
    await graph.ainvoke(state, config)


async def _resume_graph(rfp_id: str, agent_id: str, resume_value: dict) -> None:
    graph = get_graph()
    config = {"configurable": {"thread_id": rfp_id}}

    snapshot = await graph.aget_state(config)
    target_node = f"{agent_id}_hitl"
    pending: list[tuple[str, str]] = []
    target_interrupt_id: str | None = None

    # Always resume by interrupt ID so one approval cannot accidentally consume
    # unrelated pending HITL checkpoints.
    for task in (snapshot.tasks or []):
        for intr in (task.interrupts or []):
            pending.append((task.name, intr.id))
            if task.name == target_node:
                target_interrupt_id = intr.id

    if target_interrupt_id is None and len(pending) == 1:
        # Graceful fallback for graph/task-name drift when only one interrupt exists.
        target_interrupt_id = pending[0][1]

    if target_interrupt_id is None:
        if not pending:
            raise RuntimeError(f"No pending HITL interrupt found for RFP '{rfp_id}'.")
        pending_nodes = ", ".join(name for name, _ in pending)
        raise RuntimeError(
            f"No pending interrupt for agent '{agent_id}'. Pending nodes: {pending_nodes}"
        )

    await graph.ainvoke(Command(resume={target_interrupt_id: resume_value}), config)


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/rfps", status_code=201)
async def create_rfp_endpoint(body: CreateRfpRequest, bg: BackgroundTasks):
    rfp_id = f"rfp-{uuid.uuid4().hex[:8]}"
    data = {
        "id": rfp_id,
        "name": body.name,
        "client": body.client,
        "rfp_type": body.rfp_type,
        "value": body.value,
        "due_at": body.due_at,
        "submitted_at": datetime.now(timezone.utc).isoformat(),
    }
    row = await create_rfp(data)
    bg.add_task(_run_graph, rfp_id, _initial_state(rfp_id, data))
    return row


@router.get("/rfps")
async def list_rfps_endpoint():
    rows = await list_rfps()
    if not rows:
        return rows

    # Enrich each row with live hitl_pending from LangGraph checkpoints so the
    # homepage always reflects the real interrupt state even when the DB is stale.
    graph = get_graph()

    async def _live_hitl(row: dict) -> dict:
        try:
            config = {"configurable": {"thread_id": row["id"]}}
            snapshot = await asyncio.wait_for(graph.aget_state(config), timeout=3.0)
            if not snapshot or not snapshot.tasks:
                return row
            for task in snapshot.tasks:
                if task.name.endswith("_hitl") and task.interrupts:
                    agent_id = task.name[: -len("_hitl")]
                    live_stage = AGENT_STAGE_MAP.get(agent_id, row.get("stage"))
                    # Persist to DB so it doesn't stay stale
                    if row.get("hitl_pending") != agent_id:
                        try:
                            await update_hitl_pending(row["id"], agent_id)
                        except Exception:
                            pass
                    return {**row, "hitl_pending": agent_id, "stage": live_stage}
            # No pending HITL found in graph — clear DB if it was stale
            if row.get("hitl_pending"):
                try:
                    await update_hitl_pending(row["id"], None)
                except Exception:
                    pass
            return {**row, "hitl_pending": None}
        except Exception:
            return row  # on any error, return DB row as-is

    enriched = await asyncio.gather(*[_live_hitl(r) for r in rows])
    return list(enriched)


@router.get("/rfps/{rfp_id}")
async def get_rfp_endpoint(rfp_id: str):
    row = await get_rfp(rfp_id)
    if not row:
        raise HTTPException(status_code=404, detail="RFP not found")
    return row


@router.get("/rfps/{rfp_id}/audit")
async def get_audit_trail(rfp_id: str):
    graph = get_graph()
    config = {"configurable": {"thread_id": rfp_id}}
    state = graph.get_state(config)
    if state is None:
        return []
    return state.values.get("audit_trail", [])


@router.post("/rfps/{rfp_id}/hitl/{agent_id}/approve")
async def approve_hitl(rfp_id: str, agent_id: str, body: HitlDecisionRequest):
    try:
        await _resume_graph(rfp_id, agent_id, {"approved": True, "notes": body.notes})
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {"status": "resuming", "rfp_id": rfp_id, "agent_id": agent_id, "decision": "approved"}


@router.post("/rfps/{rfp_id}/hitl/{agent_id}/reject")
async def reject_hitl(rfp_id: str, agent_id: str, body: HitlDecisionRequest):
    if not body.notes.strip():
        raise HTTPException(status_code=422, detail="Revision notes are required when rejecting.")
    try:
        await _resume_graph(rfp_id, agent_id, {"approved": False, "notes": body.notes})
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {"status": "resuming", "rfp_id": rfp_id, "agent_id": agent_id, "decision": "rejected"}


# ── Text input (extract metadata + create RFP) ───────────────────────────────

_EXTRACT_SYSTEM = """You are a document analysis assistant. Extract structured metadata from an RFP document.
Read the full document carefully — do not skip any section."""

_EXTRACT_USER_TMPL = """Extract the RFP metadata fields from the document below.

Today's date for deadline fallback: {today}

DOCUMENT TEXT:
{text}"""

_NAME_SYSTEM = """You extract accurate RFP titles.
Return a concise, specific opportunity title (6-120 chars).
Avoid generic names like 'RFP', 'Request for Proposal', 'Document', or 'Unknown'."""

_NAME_USER_TMPL = """Extract the best RFP title from this document text.
If uncertain, return an empty string.

DOCUMENT TEXT:
{text}"""

_extract_llm = llm.with_structured_output(RfpMetadataExtract)
_name_llm = llm.with_structured_output(RfpNameExtract)

_INVALID_RFP_NAMES = {
    "rfp",
    "request for proposal",
    "request for proposals",
    "proposal",
    "document",
    "unknown",
    "na",
    "n/a",
    "untitled",
    "pasted rfp text",
}


def _is_valid_rfp_name(name: str) -> bool:
    candidate = name.strip()
    if len(candidate) < 6 or len(candidate) > 120:
        return False
    if candidate.lower() in _INVALID_RFP_NAMES:
        return False
    has_alpha = any(ch.isalpha() for ch in candidate)
    has_digit = any(ch.isdigit() for ch in candidate)
    if not has_alpha:
        return False
    if len(candidate.split()) < 2 and not has_digit:
        return False
    return True



@router.post("/rfps/text", status_code=201)
async def create_rfp_from_text(body: RfpTextInputRequest, bg: BackgroundTasks):
    """Accept pasted RFP text, extract metadata via Gemini, create the RFP and start agents."""
    source_name = body.source_name.strip()
    document_text = body.document_text

    if not document_text.strip():
        raise HTTPException(status_code=422, detail="Document text is empty. Please paste the RFP content.")

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    extraction_prompt = [
        SystemMessage(content=_EXTRACT_SYSTEM),
        HumanMessage(content=_EXTRACT_USER_TMPL.format(text=document_text, today=today)),
    ]

    try:
        extracted: RfpMetadataExtract = await _extract_llm.ainvoke(extraction_prompt)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"LLM metadata extraction failed: {exc}")

    resolved_name = source_name
    if not resolved_name:
        first_try_name = (extracted.name or "").strip()
        if _is_valid_rfp_name(first_try_name):
            resolved_name = first_try_name
        else:
            name_prompt = [
                SystemMessage(content=_NAME_SYSTEM),
                HumanMessage(content=_NAME_USER_TMPL.format(text=document_text[:10000])),
            ]
            try:
                fallback_name: RfpNameExtract = await _name_llm.ainvoke(name_prompt)
                second_try_name = (fallback_name.name or "").strip()
            except Exception:
                second_try_name = ""

            if _is_valid_rfp_name(second_try_name):
                resolved_name = second_try_name
            else:
                raise HTTPException(
                    status_code=422,
                    detail="Could not confidently extract a reliable RFP name. Please provide the RFP name manually.",
                )

    rfp_id = f"rfp-{uuid.uuid4().hex[:8]}"
    data = {
        "id": rfp_id,
        "name": resolved_name,
        "client": extracted.client or "Unknown",
        "rfp_type": extracted.rfp_type or "prospect",
        "value": extracted.value or "",
        "due_at": extracted.due_at or "",
        "submitted_at": datetime.now(timezone.utc).isoformat(),
        "document_text": document_text,
    }

    row = await create_rfp(data)
    bg.add_task(_run_graph, rfp_id, _initial_state(rfp_id, data))
    return row


# ── Delete RFP ────────────────────────────────────────────────────────────────

@router.delete("/rfps/{rfp_id}", status_code=204)
async def delete_rfp_endpoint(rfp_id: str):
    await delete_rfp(rfp_id)
