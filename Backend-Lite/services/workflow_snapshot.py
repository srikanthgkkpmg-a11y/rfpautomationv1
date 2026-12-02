"""
Build a workflow UI snapshot from the LangGraph checkpoint.
Used by the WebSocket connect handshake and GET /workflow-state.
"""

from __future__ import annotations

import json
from typing import Any

from graph.rfp_graph import get_graph
from db.rfp_store import update_hitl_pending


_APPROVAL_FLAG: dict[str, str] = {
    "research": "research_approved",
    "requirements": "requirements_approved",
    "pricing": "pricing_approved",
    "draft": "draft_approved",
}


def _agent_is_approved(agent_id: str, sv: dict) -> bool:
    flag = _APPROVAL_FLAG.get(agent_id)
    return bool(flag and sv.get(flag))


def _normalize_approved_agent(agent_id: str, agent_state: dict, sv: dict) -> dict:
    """Keep approved agents in done column even if checkpoint UI state is stale."""
    if not _agent_is_approved(agent_id, sv):
        return agent_state

    payload = _approved_output_payload(agent_id, sv)
    normalized = {
        **agent_state,
        "column": "done",
        "task": agent_state.get("task") or "Approved",
        "progress": 100,
        "awaiting": None,
    }
    if payload.strip() and not str(agent_state.get("interrupt_payload") or "").strip():
        normalized["interrupt_payload"] = payload
    return normalized


def _agent_is_actively_revising(agent_state: dict | None) -> bool:
    """True while an agent is mid-revision (collaboration, progress still below 90)."""
    if not agent_state:
        return False
    if str(agent_state.get("column", "bench")) != "collaboration":
        return False
    progress = int(agent_state.get("progress", 0) or 0)
    return progress < 90


def _approved_output_payload(agent_id: str, sv: dict) -> str:
    """Serialised approved output for agent detail drawers after HITL."""
    if agent_id == "research":
        return str(sv.get("research_output") or "")
    if agent_id == "requirements":
        packet = sv.get("requirements_packet")
        if isinstance(packet, dict) and packet:
            return json.dumps(packet, indent=2)
        items = sv.get("requirements") or []
        return json.dumps({"line_items": items}, indent=2)
    if agent_id == "pricing":
        pricing = sv.get("pricing_recommendation")
        if isinstance(pricing, dict) and pricing:
            return json.dumps(pricing, indent=2)
        return ""
    if agent_id == "draft":
        review_packet = sv.get("draft_review_packet")
        if isinstance(review_packet, dict) and review_packet:
            return json.dumps(review_packet, indent=2)
        sections = sv.get("draft_sections") or {}
        return json.dumps({"draft_sections": sections}, indent=2)
    return ""


def _hydrate_done_agent_state(agent_id: str, agent_state: dict, sv: dict) -> dict:
    """Ensure completed agents retain the full approved payload for UI detail views."""
    if str(agent_state.get("column", "")) != "done":
        return agent_state
    if str(agent_state.get("interrupt_payload") or "").strip():
        return agent_state
    payload = _approved_output_payload(agent_id, sv)
    if not payload.strip():
        return agent_state
    return {**agent_state, "interrupt_payload": payload}


async def build_workflow_snapshot(rfp_id: str) -> dict[str, Any] | None:
    """Return a snapshot payload for WebSocket / REST, or None if no checkpoint."""
    graph = get_graph()
    config = {"configurable": {"thread_id": rfp_id}}
    snapshot = await graph.aget_state(config)
    if not snapshot or not snapshot.values:
        return None

    sv = snapshot.values
    agent_states = dict(sv.get("agent_states", {}))
    pending_hitl = dict(sv.get("pending_hitl", {}))

    # HITL nodes call interrupt() before returning, so the checkpoint may still
    # show "working" even though the agent is waiting for human review.
    hitl_agents: list[str] = []
    for task in (snapshot.tasks or []):
        if not (task.name.endswith("_hitl") and task.interrupts):
            continue

        agent_id = task.name[: -len("_hitl")]

        if _agent_is_approved(agent_id, sv):
            pending_hitl[agent_id] = False
            continue

        current = dict(agent_states.get(agent_id, {}))

        if str(current.get("column", "")) == "done":
            pending_hitl[agent_id] = False
            continue

        # Reject already moved this agent to collaboration — trust the checkpoint.
        if _agent_is_actively_revising(current):
            pending_hitl[agent_id] = False
            continue

        interrupt_value = task.interrupts[0].value or {}
        agent_states[agent_id] = {
            **current,
            "column": "human-review",
            "task": current.get("task") or "Awaiting review",
            "progress": 100,
            "awaiting": agent_id,
            "interrupt_payload": (
                interrupt_value.get("output", "")
                if isinstance(interrupt_value, dict) else ""
            ) or current.get("interrupt_payload") or "",
            "output_summary": current.get("output_summary"),
        }
        pending_hitl[agent_id] = True
        hitl_agents.append(agent_id)

    try:
        await update_hitl_pending(rfp_id, hitl_agents[0] if hitl_agents else None)
    except Exception:
        pass

    for agent_id, state in list(agent_states.items()):
        normalized = _normalize_approved_agent(agent_id, dict(state), sv)
        agent_states[agent_id] = _hydrate_done_agent_state(agent_id, normalized, sv)
        if _agent_is_approved(agent_id, sv):
            pending_hitl[agent_id] = False

    return {
        "type": "snapshot",
        "agentStates": agent_states,
        "pendingHitl": pending_hitl,
        "auditTrail": sv.get("audit_trail", []),
    }
