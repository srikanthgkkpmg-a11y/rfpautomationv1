"""
Tone & Coverage Review Agent node + HITL node.

Flow:
  tone_agent → tone_hitl → [approved → END | rejected → tone_agent]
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
from graph.nodes.schemas import ToneOutput
from services.config import AUTO_APPROVE_HITL
from services.llm import llm

_structured_llm = llm.with_structured_output(ToneOutput)

_SYSTEM = """You are an expert Tone & Coverage Review Agent for a retirement plan recordkeeping firm.
Review RFP response drafts for tone, coverage completeness, and quality.
Scores are 1-10. Mark ready_to_submit=true only if coverage_score >= 8 and tone_score >= 8."""


def _build_prompt(state: RfpGraphState, feedback: str = "") -> list:
    sections = state.get("draft_sections", {})

    feedback_block = (
        f"\n\nREVISION FEEDBACK:\n{feedback}\nAddress this in your updated review."
        if feedback
        else ""
    )

    user = f"""Review the following RFP response draft for {state["client"]}.

DRAFT SECTIONS:
{json.dumps(sections, indent=2)[:2000]}
{feedback_block}

Evaluate each section for tone, coverage, and quality.
For any section scoring below 8, provide a revised version in revised_sections.
Summarise your findings and recommendation for the human reviewer."""

    return [SystemMessage(content=_SYSTEM), HumanMessage(content=user)]


# ── Agent node ───────────────────────────────────────────────────────────────

async def tone_agent_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    feedback = state.get("tone_feedback", "")
    col = "collaboration" if feedback else "working"

    await emit_agent_event(rfp_id, "tone", col, "Reviewing tone and coverage…", 0)

    async with progress_animation(rfp_id, "tone", "Polishing final draft…", estimated_secs=20, column=col):
        result: ToneOutput = await _structured_llm.ainvoke(_build_prompt(state, feedback))

    final = {**state.get("draft_sections", {}), **result.revised_sections}
    submit_status = "Ready to submit" if result.ready_to_submit else "Needs revision"
    snippet = (
        f"Coverage: {result.coverage_score}/10 · Tone: {result.tone_score}/10 · {submit_status} — "
        f"{result.summary[:150]}"
    )
    output_str = result.model_dump_json()
    audit = [make_audit_entry("tone", "human", "Tone review complete", snippet, output_str)]

    await emit_agent_event(
        rfp_id, "tone", col, "Tone & coverage review complete", 100,
        output_summary=snippet,
        new_audit_entries=audit,
    )

    return {
        "final_draft": json.dumps(final, indent=2),
        "agent_states": {"tone": make_agent_state(col, "Review complete", 100, output_summary=snippet)},
        "audit_trail": audit,
    }


# ── HITL node ────────────────────────────────────────────────────────────────

async def tone_hitl_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    output = state.get("final_draft", "")
    snippet = output[:200] if output else ""   # defined early

    if AUTO_APPROVE_HITL:
        audit = [make_audit_entry("system", "tone", "Auto-approved", "HITL bypassed (AUTO_APPROVE_HITL=true)")]
        await emit_agent_event(rfp_id, "tone", "done", "Final draft auto-approved", 100,
                               output_summary=snippet, new_audit_entries=audit)
        return {
            "tone_approved": True,
            "tone_feedback": "",
            "pending_hitl": {"tone": False},
            "agent_states": {"tone": make_agent_state("done", "Approved — ready to submit", 100, output_summary=snippet)},
            "audit_trail": audit,
        }

    await emit_agent_event(
        rfp_id, "tone", "human-review", "Final draft awaiting approval", 100,
        awaiting="tone",
        interrupt_payload=output,
        output_summary=snippet,
        pending_hitl_update={"tone": True},
    )

    decision = interrupt({
        "agent_id": "tone",
        "output": output,
        "summary": "Final polished draft ready for sign-off before submission.",
    })

    approved = decision.get("approved", False)
    notes = decision.get("notes", "")

    if approved:
        audit = [make_audit_entry("human", "tone", "Final approval", "Draft approved — ready to submit.")]
        await emit_agent_event(rfp_id, "tone", "done", "Approved — ready to submit", 100,
                               output_summary=snippet, pending_hitl_update={"tone": False}, new_audit_entries=audit)
        return {
            "tone_approved": True,
            "tone_feedback": "",
            "pending_hitl": {"tone": False},
            "agent_states": {"tone": make_agent_state("done", "Approved — ready to submit", 100, output_summary=snippet)},
            "audit_trail": audit,
        }
    else:
        audit = [make_audit_entry("human", "tone", "Revision requested", notes[:200])]
        await emit_agent_event(
            rfp_id, "tone", "collaboration", "Incorporating feedback…", 0,
            pending_hitl_update={"tone": False},
            new_audit_entries=audit,
        )
        return {
            "tone_approved": False,
            "tone_feedback": notes,
            "pending_hitl": {"tone": False},
            "agent_states": {"tone": make_agent_state("collaboration", "Incorporating feedback…", 0)},
            "audit_trail": audit,
        }
