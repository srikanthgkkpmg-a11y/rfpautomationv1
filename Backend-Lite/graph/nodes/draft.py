"""
Draft Generation Agent node + HITL node.

Flow:
  draft_agent → draft_hitl → [approved → tone_agent | rejected → draft_agent]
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
from graph.nodes.schemas import DraftOutput
from services.config import AUTO_APPROVE_HITL
from services.llm import llm

_structured_llm = llm.with_structured_output(DraftOutput)

_SYSTEM = """You are an expert RFP Draft Generation Agent for a retirement plan recordkeeping firm.
Write compelling, accurate, and compliant RFP response sections."""


def _build_prompt(state: RfpGraphState, feedback: str = "") -> list:
    research = state.get("research_output", "")
    pricing = state.get("pricing_recommendation", {})
    requirements = state.get("requirements", [])

    top_reqs = requirements[:5]  # send top 5 to keep prompt size manageable
    pricing_summary = json.dumps({
        k: pricing.get(k) for k in ["per_head_fee", "margin_pct", "fee_schedule", "rationale"]
    }, indent=2) if pricing else "Not yet available"

    feedback_block = (
        f"\n\nREVISION FEEDBACK:\n{feedback}\nAddress this in your updated draft."
        if feedback
        else ""
    )

    user = f"""Draft RFP response sections for the following prospect.

CLIENT: {state["client"]}
RFP: {state["rfp_name"]}
TYPE: {state["rfp_type"]}

RESEARCH SUMMARY:
{research[:800]}

PRICING SUMMARY:
{pricing_summary}

KEY REQUIREMENTS (sample):
{json.dumps(top_reqs, indent=2)}
{feedback_block}

Write 3-5 sentences per section — professional, specific to this client, and compelling.
Cover: executive_summary, firm_overview, technology_platform, service_model,
fee_structure, compliance_approach, implementation_plan."""

    return [SystemMessage(content=_SYSTEM), HumanMessage(content=user)]


# ── Agent node ───────────────────────────────────────────────────────────────

async def draft_agent_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    feedback = state.get("draft_feedback", "")
    col = "collaboration" if feedback else "working"

    await emit_agent_event(rfp_id, "draft", col, "Drafting RFP response sections…", 0)

    async with progress_animation(rfp_id, "draft", "Writing response sections…", estimated_secs=25, column=col):
        result: DraftOutput = await _structured_llm.ainvoke(_build_prompt(state, feedback))

    sections = result.model_dump()
    section_names = ", ".join(k.replace("_", " ").title() for k in sections)
    snippet = f"Drafted {len(sections)} sections: {section_names}"
    output_str = result.model_dump_json()
    audit = [make_audit_entry("draft", "tone", "Draft complete", snippet, output_str)]

    await emit_agent_event(
        rfp_id, "draft", col, f"Drafted {len(sections)} sections", 100,
        output_summary=snippet,
        new_audit_entries=audit,
    )

    return {
        "draft_sections": sections,
        "agent_states": {"draft": make_agent_state(col, f"{len(sections)} sections drafted", 100, output_summary=snippet)},
        "audit_trail": audit,
    }


# ── HITL node ────────────────────────────────────────────────────────────────

async def draft_hitl_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    sections = state.get("draft_sections", {})
    output = json.dumps(sections, indent=2)
    snippet = f"{len(sections)} sections drafted"   # defined early

    if AUTO_APPROVE_HITL:
        audit = [make_audit_entry("system", "draft", "Auto-approved", "HITL bypassed (AUTO_APPROVE_HITL=true)")]
        await emit_agent_event(rfp_id, "draft", "done", "Draft auto-approved", 100,
                               output_summary=snippet, new_audit_entries=audit)
        return {
            "draft_approved": True,
            "draft_feedback": "",
            "pending_hitl": {"draft": False},
            "agent_states": {"draft": make_agent_state("done", "Approved", 100, output_summary=snippet)},
            "audit_trail": audit,
        }

    await emit_agent_event(
        rfp_id, "draft", "human-review", "Awaiting draft review", 100,
        awaiting="draft",
        interrupt_payload=output,
        output_summary=snippet,
        pending_hitl_update={"draft": True},
    )

    decision = interrupt({
        "agent_id": "draft",
        "output": output,
        "summary": f"{len(sections)} draft sections ready for review.",
    })

    approved = decision.get("approved", False)
    notes = decision.get("notes", "")

    if approved:
        audit = [make_audit_entry("human", "draft", "HITL approved", "Draft approved by reviewer.")]
        await emit_agent_event(rfp_id, "draft", "done", "Draft approved", 100,
                               output_summary=snippet, pending_hitl_update={"draft": False}, new_audit_entries=audit)
        return {
            "draft_approved": True,
            "draft_feedback": "",
            "pending_hitl": {"draft": False},
            "agent_states": {"draft": make_agent_state("done", "Approved", 100, output_summary=snippet)},
            "audit_trail": audit,
        }
    else:
        audit = [make_audit_entry("human", "draft", "Revision requested", notes[:200])]
        await emit_agent_event(
            rfp_id, "draft", "collaboration", "Incorporating feedback…", 0,
            pending_hitl_update={"draft": False},
            new_audit_entries=audit,
        )
        return {
            "draft_approved": False,
            "draft_feedback": notes,
            "pending_hitl": {"draft": False},
            "agent_states": {"draft": make_agent_state("collaboration", "Incorporating feedback…", 0)},
            "audit_trail": audit,
        }
