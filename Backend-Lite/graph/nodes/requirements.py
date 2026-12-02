"""
Requirements Parsing Agent node + HITL node.

Flow:
  requirements_agent → requirements_hitl → [approved → pricing_agent | rejected → requirements_agent]
"""

import json

from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.types import interrupt

from graph.state import RfpGraphState
from graph.nodes.helpers import (
    emit_agent_event,
    make_agent_state,
    make_audit_entry,
    progress_animation,
)
from services.config import AUTO_APPROVE_HITL
from services.llm import llm
from graph.nodes.schemas import RequirementsOutput

_structured_llm = llm.with_structured_output(RequirementsOutput)

_SYSTEM = """You are an expert RFP Requirements Parsing Agent for a retirement plan recordkeeping firm.
Extract and structure all requirements from the RFP document and context provided."""


def _build_prompt(state: RfpGraphState, feedback: str = "") -> list:
    feedback_block = (
        f"\n\nREVISION FEEDBACK:\n{feedback}\nAddress this in your updated extraction."
        if feedback
        else ""
    )

    user = f"""Parse the following RFP and extract all requirements into a structured list.

RFP NAME: {state["rfp_name"]}
CLIENT: {state["client"]}
TYPE: {state["rfp_type"]}

RFP DOCUMENT TEXT (extracted from uploaded file):
{state.get("document_text", "")[:5000] or "(no document provided)"}
{feedback_block}

Extract every distinct question, requirement, and deliverable from the document.
Categorise each by section, priority, and type. Include bespoke=true for any requirement
unique to this client that our standard response library won't cover."""

    return [SystemMessage(content=_SYSTEM), HumanMessage(content=user)]


# ── Agent node ───────────────────────────────────────────────────────────────

async def requirements_agent_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    feedback = state.get("requirements_feedback", "")
    col = "collaboration" if feedback else "working"

    await emit_agent_event(rfp_id, "requirements", col, "Parsing RFP sections…", 0)

    async with progress_animation(rfp_id, "requirements", "Extracting requirements…", estimated_secs=15, column=col):
        result: RequirementsOutput = await _structured_llm.ainvoke(_build_prompt(state, feedback))

    req_list = [r.model_dump() for r in result.requirements]
    snippet = (
        f"{result.total_questions} requirements across {result.total_sections} sections — "
        f"{result.bespoke_count} bespoke. {result.summary}"
    )
    output_str = result.model_dump_json()
    audit = [make_audit_entry("requirements", "pricing", "Requirements extracted", snippet, output_str)]

    await emit_agent_event(
        rfp_id, "requirements", col, f"Extracted {len(req_list)} requirements", 100,
        output_summary=snippet,
        new_audit_entries=audit,
    )

    return {
        "requirements": req_list,
        "agent_states": {"requirements": make_agent_state(col, f"{len(req_list)} requirements extracted", 100, output_summary=snippet)},
        "audit_trail": audit,
    }


# ── HITL node ────────────────────────────────────────────────────────────────

async def requirements_hitl_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    req_list = state.get("requirements", [])
    output = json.dumps(req_list, indent=2)
    snippet = f"{len(req_list)} requirements extracted"   # defined early

    if AUTO_APPROVE_HITL:
        audit = [make_audit_entry("system", "requirements", "Auto-approved", "HITL bypassed (AUTO_APPROVE_HITL=true)")]
        await emit_agent_event(rfp_id, "requirements", "done", "Requirements auto-approved", 100,
                               output_summary=snippet, new_audit_entries=audit)
        return {
            "requirements_approved": True,
            "requirements_feedback": "",
            "pending_hitl": {"requirements": False},
            "agent_states": {"requirements": make_agent_state("done", "Approved", 100, output_summary=snippet)},
            "audit_trail": audit,
        }

    await emit_agent_event(
        rfp_id, "requirements", "human-review", "Awaiting requirements review", 100,
        awaiting="requirements",
        interrupt_payload=output,
        output_summary=snippet,
        pending_hitl_update={"requirements": True},
    )

    decision = interrupt({
        "agent_id": "requirements",
        "output": output,
        "summary": f"{len(req_list)} requirements extracted — approve or request changes.",
    })

    approved = decision.get("approved", False)
    notes = decision.get("notes", "")

    if approved:
        audit = [make_audit_entry("human", "requirements", "HITL approved", "Requirements approved by reviewer.")]
        await emit_agent_event(rfp_id, "requirements", "done", "Requirements approved", 100,
                               output_summary=snippet, pending_hitl_update={"requirements": False}, new_audit_entries=audit)
        return {
            "requirements_approved": True,
            "requirements_feedback": "",
            "pending_hitl": {"requirements": False},
            "agent_states": {"requirements": make_agent_state("done", "Approved", 100, output_summary=snippet)},
            "audit_trail": audit,
        }
    else:
        audit = [make_audit_entry("human", "requirements", "Revision requested", notes[:200])]
        await emit_agent_event(
            rfp_id, "requirements", "collaboration", "Incorporating feedback…", 0,
            pending_hitl_update={"requirements": False},
            new_audit_entries=audit,
        )
        return {
            "requirements_approved": False,
            "requirements_feedback": notes,
            "pending_hitl": {"requirements": False},
            "agent_states": {"requirements": make_agent_state("collaboration", "Incorporating feedback…", 0)},
            "audit_trail": audit,
        }
