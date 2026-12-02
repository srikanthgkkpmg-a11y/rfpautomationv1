"""
Pricing Analysis Agent node + HITL node.

Flow:
  pricing_agent → pricing_hitl → [approved → draft_agent | rejected → pricing_agent]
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
from graph.nodes.schemas import PricingOutput
from services.config import AUTO_APPROVE_HITL
from services.llm import llm

_structured_llm = llm.with_structured_output(PricingOutput)
from services.tools.pricing_tools import (
    MARGIN_FLOOR_PCT,
    calculate_margin,
    get_benchmark_fees,
)

_SYSTEM = """You are an expert Pricing Analysis Agent for a retirement plan recordkeeping firm.
Model competitive, profitable fee structures for RFP responses."""


def _build_prompt(state: RfpGraphState, feedback: str = "") -> list:
    research = state.get("research_output", "")
    req_count = len(state.get("requirements", []))

    # Parse participant count from research output
    participants = 2847  # default
    try:
        r = json.loads(research)
        participants = r.get("plan_characteristics", {}).get("participants", participants)
    except Exception:
        pass

    benchmarks = get_benchmark_fees(participants)
    margin_at_mid = calculate_margin(benchmarks["mid"], participants)

    feedback_block = (
        f"\n\nREVISION FEEDBACK:\n{feedback}\nAddress this in your updated pricing model."
        if feedback
        else ""
    )

    user = f"""Build a pricing recommendation for this RFP.

CLIENT: {state["client"]}
ESTIMATED PARTICIPANTS: {participants}
RFP REQUIREMENTS COUNT: {req_count}
MARGIN FLOOR: {MARGIN_FLOOR_PCT}%

BENCHMARK FEES (USD per head):
{json.dumps(benchmarks, indent=2)}

MARGIN AT MID BENCHMARK: {margin_at_mid}%
{feedback_block}

Model a competitive per-participant fee. Set margin_flag=true if margin_pct < {MARGIN_FLOOR_PCT}.
Provide surcharges only for out-of-scope services."""

    return [SystemMessage(content=_SYSTEM), HumanMessage(content=user)]


# ── Agent node ───────────────────────────────────────────────────────────────

async def pricing_agent_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    feedback = state.get("pricing_feedback", "")
    col = "collaboration" if feedback else "working"

    await emit_agent_event(rfp_id, "pricing", col, "Modelling fee structure…", 0)

    async with progress_animation(rfp_id, "pricing", "Calculating margins…", estimated_secs=15, column=col):
        result: PricingOutput = await _structured_llm.ainvoke(_build_prompt(state, feedback))

    pricing = result.model_dump()
    snippet = (
        f"Per-participant: ${result.per_head_fee:.2f} · Margin: {result.margin_pct:.1f}% · "
        f"ARR: ${result.projected_arr:,.0f}{' ⚠ Below floor' if result.margin_flag else ''} — {result.rationale[:120]}"
    )
    output_str = result.model_dump_json()
    audit = [make_audit_entry("pricing", "draft", "Pricing model complete", snippet, output_str)]

    await emit_agent_event(
        rfp_id, "pricing", col, "Pricing analysis complete", 100,
        output_summary=snippet,
        new_audit_entries=audit,
    )

    return {
        "pricing_recommendation": pricing,
        "agent_states": {"pricing": make_agent_state(col, "Pricing complete", 100, output_summary=snippet)},
        "audit_trail": audit,
    }


# ── HITL node ────────────────────────────────────────────────────────────────

async def pricing_hitl_node(state: RfpGraphState) -> dict:
    rfp_id = state["rfp_id"]
    pricing = state.get("pricing_recommendation", {})
    output = json.dumps(pricing, indent=2)
    margin_flag = pricing.get("margin_flag", False)
    task_label = "⚠ Below-floor margin — pricing review required" if margin_flag else "Awaiting pricing review"
    # build snippet early so all branches (auto-approve, human-review, approve) can use it
    projected_arr = pricing.get("projected_arr", 0)
    rationale = pricing.get("rationale", "")
    snippet = (
        f"ARR: ${projected_arr:,.0f}{' ⚠ Below floor' if margin_flag else ''} — {rationale[:120]}"
        if projected_arr else output[:200]
    )

    if AUTO_APPROVE_HITL:
        audit = [make_audit_entry("system", "pricing", "Auto-approved", "HITL bypassed (AUTO_APPROVE_HITL=true)")]
        await emit_agent_event(rfp_id, "pricing", "done", "Pricing auto-approved", 100,
                               output_summary=snippet, new_audit_entries=audit)
        return {
            "pricing_approved": True,
            "pricing_feedback": "",
            "pending_hitl": {"pricing": False},
            "agent_states": {"pricing": make_agent_state("done", "Approved", 100, output_summary=snippet)},
            "audit_trail": audit,
        }

    await emit_agent_event(
        rfp_id, "pricing", "human-review", task_label, 100,
        awaiting="pricing",
        interrupt_payload=output,
        output_summary=snippet,
        pending_hitl_update={"pricing": True},
    )

    decision = interrupt({
        "agent_id": "pricing",
        "output": output,
        "summary": task_label,
    })

    approved = decision.get("approved", False)
    notes = decision.get("notes", "")

    if approved:
        audit = [make_audit_entry("human", "pricing", "HITL approved", "Pricing approved by reviewer.")]
        await emit_agent_event(rfp_id, "pricing", "done", "Pricing approved", 100,
                               output_summary=snippet, pending_hitl_update={"pricing": False}, new_audit_entries=audit)
        return {
            "pricing_approved": True,
            "pricing_feedback": "",
            "pending_hitl": {"pricing": False},
            "agent_states": {"pricing": make_agent_state("done", "Approved", 100, output_summary=snippet)},
            "audit_trail": audit,
        }
    else:
        audit = [make_audit_entry("human", "pricing", "Revision requested", notes[:200])]
        await emit_agent_event(
            rfp_id, "pricing", "collaboration", "Incorporating feedback…", 0,
            pending_hitl_update={"pricing": False},
            new_audit_entries=audit,
        )
        return {
            "pricing_approved": False,
            "pricing_feedback": notes,
            "pending_hitl": {"pricing": False},
            "agent_states": {"pricing": make_agent_state("collaboration", "Incorporating feedback…", 0)},
            "audit_trail": audit,
        }
