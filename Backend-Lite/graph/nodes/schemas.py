"""
Pydantic output schemas for all 5 agent nodes.
Used with llm.with_structured_output() — no manual JSON parsing needed.
"""

from typing import Literal, Optional
from pydantic import BaseModel, Field


# ── Research Agent ────────────────────────────────────────────────────────────

class PlanCharacteristics(BaseModel):
    participants: int = Field(0, description="Number of plan participants")
    assets_mm: float = Field(0.0, description="Plan assets in millions USD")
    current_recordkeeper: str = Field("", description="Name of current recordkeeper")


class ResearchOutput(BaseModel):
    company_profile: str = Field(description="Overview of the prospect company")
    plan_characteristics: PlanCharacteristics
    competitive_landscape: str = Field(description="Analysis of competition for this RFP")
    key_opportunities: list[str] = Field(description="Top opportunities to win the deal")
    risks: list[str] = Field(description="Key risks and concerns")
    summary: str = Field(description="2-3 sentence executive summary")


# ── Requirements Agent ────────────────────────────────────────────────────────

class Requirement(BaseModel):
    section: str = Field(description="RFP section name")
    question_id: str = Field(description="Question ID from the RFP (e.g. Q1)")
    question_text: str = Field(description="Full question text")
    priority: Literal["high", "medium", "low"] = Field(description="Response priority")
    category: Literal[
        "technology", "compliance", "fees", "investments", "service", "reporting", "other"
    ] = Field(description="Requirement category")
    bespoke: bool = Field(False, description="True if this requirement is unique/custom")


class RequirementsOutput(BaseModel):
    total_sections: int = Field(description="Number of distinct RFP sections")
    total_questions: int = Field(description="Total number of questions/requirements")
    requirements: list[Requirement] = Field(description="All extracted requirements")
    bespoke_count: int = Field(0, description="Number of bespoke/custom requirements")
    summary: str = Field(description="Brief summary of key themes across all sections")


# ── Pricing Agent ─────────────────────────────────────────────────────────────

class Surcharge(BaseModel):
    description: str = Field(description="Description of the surcharge")
    amount: float = Field(description="Fee amount in USD")
    waived_y1: bool = Field(False, description="Whether this fee is waived in year 1")


class PricingOutput(BaseModel):
    per_head_fee: float = Field(description="Annual per-participant fee in USD")
    setup_fee: float = Field(0.0, description="One-time setup/conversion fee in USD")
    annual_base_fee: float = Field(0.0, description="Annual base fee in USD (if any)")
    participants: int = Field(description="Participant count used for modelling")
    projected_arr: float = Field(description="Projected annual recurring revenue in USD")
    margin_pct: float = Field(description="Gross margin percentage")
    margin_flag: bool = Field(False, description="True if margin is below the floor")
    surcharges: list[Surcharge] = Field(default_factory=list)
    fee_schedule: str = Field(description="Human-readable description of the fee structure")
    rationale: str = Field(description="Justification for the pricing model")
    notes: str = Field("", description="Any caveats or conditions")


# ── Draft Agent ───────────────────────────────────────────────────────────────

class DraftOutput(BaseModel):
    executive_summary: str = Field(description="Executive summary section")
    firm_overview: str = Field(description="Firm overview and credentials section")
    technology_platform: str = Field(description="Technology platform section")
    service_model: str = Field(description="Service model and support section")
    fee_structure: str = Field(description="Fee structure section")
    compliance_approach: str = Field(description="Compliance and regulatory approach section")
    implementation_plan: str = Field(description="Transition and implementation plan section")


# ── Tone & Coverage Agent ─────────────────────────────────────────────────────

class ToneIssue(BaseModel):
    section: str = Field(description="Section name where issue was found")
    issue: str = Field(description="Description of the tone or coverage issue")
    suggestion: str = Field(description="Suggested improvement")


class ToneOutput(BaseModel):
    overall_assessment: str = Field(description="Overall qualitative assessment of the draft")
    coverage_score: int = Field(description="Coverage completeness score 1-10", ge=1, le=10)
    tone_score: int = Field(description="Tone quality score 1-10", ge=1, le=10)
    issues: list[ToneIssue] = Field(default_factory=list)
    revised_sections: dict[str, str] = Field(
        default_factory=dict,
        description="Improved versions of sections that needed revision (section_id → text)",
    )
    ready_to_submit: bool = Field(description="True only if coverage_score >= 8 and tone_score >= 8")
    summary: str = Field(description="Final assessment summary for the reviewer")
