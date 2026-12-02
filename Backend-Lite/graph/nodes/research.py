"""
Research Agent node + HITL node.

Flow:
  research_agent → research_hitl → [approved → requirements_agent | rejected → research_agent]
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
from graph.nodes.schemas import ResearchOutput
from services.config import AUTO_APPROVE_HITL
from services.llm import llm

_structured_llm = llm.with_structured_output(ResearchOutput)

from services.tools.research_tools import (
    get_prior_rfp_history,
    query_form_5500,
    search_recent_news,
)

_SYSTEM = """You are an expert RFP Research Agent for a retirement plan recordkeeping firm.
Synthesise comprehensive prospect intelligence to support RFP response writing."""


def _build_prompt(state: RfpGraphState, feedback: str = "") -> list:
    f5500 = query_form_5500(state["client"])
    news = search_recent_news(state["client"])
    history = get_prior_rfp_history(state["client"])

    feedback_block = (
        f"\n\nREVISION FEEDBACK:\n{feedback}\nAddress this in your updated analysis."
        if feedback
        else ""
    )

    user = f"""Produce a comprehensive research summary for this RFP prospect.

RFP: {state["rfp_name"]}
CLIENT: {state["client"]}
TYPE: {state["rfp_type"]}
VALUE: {state["value"]}

RFP DOCUMENT TEXT (extracted from uploaded file):
{state.get("document_text", "")[:4000] or "(no document provided)"}

FORM 5500 DATA:
{json.dumps(f5500, indent=2)}

RECENT NEWS:
{json.dumps(news, indent=2)}

PRIOR RFP HISTORY:
{json.dumps(history, indent=2)}
{feedback_block}

Analyse all data above and produce a thorough research report covering company profile,
plan characteristics, competitive landscape, opportunities, risks, and a concise summary."""

    return [SystemMessage(content=_SYSTEM), HumanMessage(content=user)]


# ── Agent node ───────────────────────────────────────────────────────────────

async def research_agent_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    feedback = state.get("research_feedback", "")
    col = "collaboration" if feedback else "working"

    await emit_agent_event(rfp_id, "research", col, "Researching prospect profile…", 0)

    async with progress_animation(rfp_id, "research", "Analysing prospect data…", estimated_secs=20, column=col):
        result: ResearchOutput = await _structured_llm.ainvoke(_build_prompt(state, feedback))

    output = result.model_dump_json()
    snippet = result.summary
    audit = [make_audit_entry("research", "requirements", "Research complete", snippet, output)]

    await emit_agent_event(
        rfp_id, "research", col, "Research analysis complete", 100,
        output_summary=snippet,
        new_audit_entries=audit,
    )

    return {
        "research_output": output,
        "agent_states": {"research": make_agent_state(col, "Research complete", 100, output_summary=snippet)},
        "audit_trail": audit,
    }


# ── HITL node ────────────────────────────────────────────────────────────────

async def research_hitl_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    output = state.get("research_output", "")
    snippet = output[:300] if output else ""   # defined early for both branches

    if AUTO_APPROVE_HITL:
        audit = [make_audit_entry("system", "research", "Auto-approved", "HITL bypassed (AUTO_APPROVE_HITL=true)")]
        await emit_agent_event(
            rfp_id, "research", "done", "Research auto-approved", 100,
            output_summary=snippet,
            new_audit_entries=audit,
        )
        return {
            "research_approved": True,
            "research_feedback": "",
            "pending_hitl": {"research": False},
            "agent_states": {"research": make_agent_state("done", "Approved", 100, output_summary=snippet)},
            "audit_trail": audit,
        }

    # Pause — wait for human decision
    await emit_agent_event(
        rfp_id, "research", "human-review", "Awaiting research review", 100,
        awaiting="research",
        interrupt_payload=output,
        output_summary=snippet,
        pending_hitl_update={"research": True},
    )

    decision = interrupt({
        "agent_id": "research",
        "output": output,
        "summary": f"Research findings for {state['client']} — approve or request changes.",
    })

    approved = decision.get("approved", False)
    notes = decision.get("notes", "")

    if approved:
        audit = [make_audit_entry("human", "research", "HITL approved", "Research approved by reviewer.")]
        await emit_agent_event(rfp_id, "research", "done", "Research approved", 100,
                               output_summary=snippet, pending_hitl_update={"research": False}, new_audit_entries=audit)
        return {
            "research_approved": True,
            "research_feedback": "",
            "pending_hitl": {"research": False},
            "agent_states": {"research": make_agent_state("done", "Approved", 100, output_summary=snippet)},
            "audit_trail": audit,
        }
    else:
        audit = [make_audit_entry("human", "research", "Revision requested", notes[:200])]
        await emit_agent_event(
            rfp_id, "research", "collaboration", "Incorporating feedback…", 0,
            pending_hitl_update={"research": False},
            new_audit_entries=audit,
        )
        return {
            "research_approved": False,
            "research_feedback": notes,
            "pending_hitl": {"research": False},
            "agent_states": {"research": make_agent_state("collaboration", "Incorporating feedback…", 0)},
            "audit_trail": audit,
        }
