from __future__ import annotations

from typing import Any
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..db.connect import (
	get_diagnostic_tests,
	get_plan,
	get_recommendations,
	get_test_results,
)
from rag import get_rag_answer
from model.llm_setup import invoke_llm_json
from agents import orchestrator_instance, WhatIfRequest

router = APIRouter()

class SimulationRequest(BaseModel):
	scenario_type: str = "strategic_review"
	focus_area: str | None = None

class SimulationResult(BaseModel):
	plan_id: str
	transcript: str
	grounding_insights: str
	sources: list[dict[str, Any]]

@router.post("/plans/{plan_id}/simulate")
async def generate_simulation(plan_id: str, request: SimulationRequest) -> SimulationResult:
	"""
	Generates a simulated interaction between a benefits consultant and a plan sponsor.
	It combines structured metrics from the DB with grounded context from the RAG pipeline.
	"""
	# 1. Fetch structured data from the database
	plan = get_plan(plan_id)
	if not plan:
		raise HTTPException(status_code=404, detail="Plan not found")

	test_results = get_test_results(plan_id)
	diagnostic_tests = get_diagnostic_tests()

	# Identify the top 3 failing or warning tests to focus the simulation
	critical_issues = [
		diagnostic_tests.get(r.get("test_id"), {}).get("name", "Unknown Test")
		for r in test_results if r.get("status") in ("fail", "warn")
	][:3]

	# 2. Fetch grounded domain expertise from the RAG pipeline
	# We ask the RAG pipeline for regulatory context or best practices related to these issues
	rag_query = f"What are the compliance requirements and industry best practices regarding {', '.join(critical_issues)} for a plan like {plan.get('name')}?"
	rag_info = get_rag_answer(rag_query)

	# 3. Construct the simulation synthesis prompt
	simulation_prompt = (
		f"You are a Senior Benefits Consultant. Generate a realistic meeting transcript.\n\n"
		f"CLIENT CONTEXT:\n"
		f"Plan Name: {plan.get('name')}\n"
		f"Critical Findings: {', '.join(critical_issues)}\n\n"
		f"EXPERT KNOWLEDGE (Grounded in documents):\n"
		f"{rag_info['answer']}\n\n"
		f"SCENARIO:\n"
		f"The scenario is a '{request.scenario_type}'. Discuss the findings, reference the expert knowledge "
		f"from the documents, and suggest next steps based on the data."
	)

	# 4. Generate the simulation using the LLM
	payload = {"messages": [{"role": "user", "content": simulation_prompt}]}
	data = await invoke_llm_json(payload)
	if isinstance(data, JSONResponse):
		raise HTTPException(status_code=500, detail="Gateway error")

	return SimulationResult(
		plan_id=plan_id,
		transcript=data.get("choices", [{}])[0].get("message", {}).get("content", ""),
		grounding_insights=rag_info["answer"],
		sources=rag_info["sources"]
	)

@router.post("/what-if-simulator")
async def what_if_simulator_endpoint(request: WhatIfRequest, plan_id: str = "default"):
	"""Explicit What-if simulator using the orchestrated agent logic."""
	try:
		# We use the same orchestrated logic to ensure tool usage and consistent behavior
		result = await orchestrator_instance.process_query(
			query=request.scenario,
			plan_id=plan_id,
			plan_context=request.planContext,
			thread_id="simulation_session"
		)
		
		if result.get("error"):
			return {"error": result["error"], "response": result.get("final_response", "Simulation failed.")}
			
		return {
			"simulation": result.get("simulation_results"),
			"response": result.get("final_response")
		}
	except Exception as e:
		raise HTTPException(status_code=500, detail=str(e))