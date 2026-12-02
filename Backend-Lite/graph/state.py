"""
Shared TypedDicts for the LangGraph state.
All graph nodes read from and write to RfpGraphState.
"""

from typing import TypedDict, Optional, Annotated
import operator


class AgentStateEntry(TypedDict):
    column: str            # bench | working | collaboration | human-review | done
    task: str
    started_at: float      # epoch milliseconds
    progress: int          # 0–100
    awaiting: Optional[str]           # agent_id when in human-review
    interrupt_payload: Optional[str]  # agent output serialised for drawer
    output_summary: Optional[str]     # human-readable snippet shown on card click


class AuditEntry(TypedDict):
    id: str
    timestamp: float       # epoch milliseconds
    from_agent_id: str
    to_agent_id: str
    topic: str
    snippet: str
    full: Optional[str]


class RfpGraphState(TypedDict):
    # ── RFP metadata ──────────────────────────────
    rfp_id: str
    rfp_name: str
    client: str
    rfp_type: str          # prospect | rebid
    value: str
    due_at: str
    submitted_at: str
    document_text: str     # full text extracted from the uploaded RFP document

    # ── Agent outputs ─────────────────────────────
    research_output: str
    requirements: list
    pricing_recommendation: dict
    draft_sections: dict
    final_draft: str

    # ── Revision feedback (set on HITL rejection) ─
    research_feedback: str
    requirements_feedback: str
    pricing_feedback: str
    draft_feedback: str
    tone_feedback: str

    # ── Approval flags (drive conditional routing) ─
    research_approved: bool
    requirements_approved: bool
    pricing_approved: bool
    draft_approved: bool
    tone_approved: bool

    # ── UI state (broadcast via WebSocket) ────────
    agent_states: Annotated[dict, lambda a, b: {**a, **b}]  # merge parallel writes
    audit_trail: Annotated[list, operator.add]   # append-only reducer
    pending_hitl: Annotated[dict, lambda a, b: {**a, **b}]  # merge parallel writes
