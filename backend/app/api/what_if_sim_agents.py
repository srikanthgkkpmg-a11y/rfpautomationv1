import os
from pathlib import Path
from typing import TypedDict, Annotated, List, Any, Dict, Optional, Tuple, AsyncGenerator
import re
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
import operator
from sqlalchemy import create_engine, text
import sqlalchemy
import pg8000
from fastapi import APIRouter, HTTPException, Depends, WebSocket, WebSocketDisconnect
from pydantic import BaseModel
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy.orm import Session
from google.cloud.sql.connector import Connector, IPTypes
from google.cloud import dlp_v2
import json
import asyncio
from .rag import get_rag_answer
from ..model.llm_setup import invoke_llm_json, AI_MODEL
from dotenv import load_dotenv
from ..db.db import engine
from .rag import save_ai_chat_history
from ..db.db import engineSQL as engine

load_dotenv()

router = APIRouter()


def get_user_id(email: str):
    # Dynamically locate users.json relative to this file's directory (3 levels up to project root)
    file_path = Path(__file__).resolve().parents[2] / "users.json"
    print(f"file_path in What_if_Sim::{file_path}")

    with open(file_path) as f:
        users = json.load(f)["users"]

    for user in users:
        if user["email"] == email:
            print("✅ Found user_id:", user["user_id"])
            return {"user_id": user["user_id"]}

    print("❌ User not found for email:", email)
    return {"user_id": None}



# Define the state structure
class AgentState(TypedDict):
    query: str
    plan_id: str
    user_id: str
    agent_interaction_history: Annotated[list, operator.add]
    intent: str
    sql_results: dict
    recommendations: list
    vector_results: dict
    simulation_results: dict
    plan_context: dict
    next_agent: str
    final_response: str
    error: str
    initial_intent: Optional[str]
    api_context: str
    input_tokens: Annotated[int, operator.add]
    output_tokens: Annotated[int, operator.add]

class LangGraphOrchestrator:
    VALID_ROUTE_KEYS = {"sql", "recommend", "rag", "simulate", "multi"}

    def __init__(self, config):
        self.config = config
        self.project_id = os.getenv("GCP_PROJECT_ID")
        if self.project_id:
            self.dlp_client = dlp_v2.DlpServiceClient()
        
        db_url = os.getenv("DATABASE_URL")
        instance_connection_name = os.getenv("INSTANCE_CONNECTION_NAME")

        if db_url:
            self.engine = create_engine(db_url)
            # self.engine = engine
        elif instance_connection_name:
            db_user = os.getenv("DB_USER", "postgres")
            db_pass = os.getenv("DB_PASSWORD", "")
            db_name = os.getenv("DB_NAME", "postgres")
            ip_type = IPTypes.PRIVATE if os.getenv("PRIVATE_IP") else IPTypes.PUBLIC
            self.connector = Connector(refresh_strategy="LAZY")

            def getconn() -> pg8000.dbapi.Connection:
                return self.connector.connect(instance_connection_name, "pg8000", user=db_user, password=db_pass, db=db_name, ip_type=ip_type)

            self.engine = sqlalchemy.create_engine("postgresql+pg8000://", creator=getconn)
        else:
            user = os.getenv("DB_USER", "postgres")
            password = os.getenv("DB_PASSWORD", "")
            host = os.getenv("DB_HOST", "localhost")
            port = os.getenv("DB_PORT", "5432")
            dbname = os.getenv("DB_NAME", "postgres")
            self.engine = create_engine(f"postgresql://{user}:{password}@{host}:{port}/{dbname}")

        self.app = self._build_graph()

    def _build_graph(self):
        workflow = StateGraph(AgentState)
        workflow.add_node("router", self.route_query)
        workflow.add_node("sql_agent", self.sql_agent)
        workflow.add_node("recommendation_agent", self.recommendation_agent)
        workflow.add_node("rag_agent", self.rag_agent)
        workflow.add_node("simulation_agent", self.simulation_agent)
        workflow.add_node("synthesizer", self.synthesize_response)
        
        routing_map = {
            "sql": "sql_agent",
            "recommend": "recommendation_agent",
            "rag": "rag_agent",
            "simulate": "sql_agent",
            "simulation_node": "simulation_agent",
            "synthesize": "synthesizer",
            "multi": "sql_agent"
        }

        workflow.set_entry_point("router")
        workflow.add_conditional_edges("router", self.determine_next_agent, routing_map)
        workflow.add_conditional_edges("sql_agent", self.after_sql, routing_map)
        workflow.add_conditional_edges("recommendation_agent", self.after_recommendation, routing_map)
        workflow.add_conditional_edges("rag_agent", self.after_rag, routing_map)
        workflow.add_edge("simulation_agent", "synthesizer")
        workflow.add_edge("synthesizer", END)
        
        return workflow.compile(checkpointer=MemorySaver())

    async def route_query(self, state: AgentState) -> AgentState:
        query = state["query"]
        if state.get("initial_intent"):
            raw_intent = state["initial_intent"]
            in_t, out_t = 0, 0
            intent = raw_intent
        else:
            analysis_prompt = f"""
            Analyze this query and determine which agents are needed:
            Query: {query}
            
            Respond with one of: 'sql', 'recommend', 'rag', 'simulate', 'multi'
            - sql: The query requires specific data from the database (e.g., participant balances, plan details, contributions).
            - recommend: The query asks for ML-based recommendations or predictions.
            - rag: The query is a general knowledge question about benefits, plans, policies, or requires document-grounded answers.
            - simulate: The query explicitly asks to "simulate", "what-if", "scenario analysis" for plan changes.
            - multi: The query requires a combination of the above agents.
            
            If the query asks about:
            - "Simulate a strategic review", "what-if we change X", "scenario for Y" → simulate
            - "What are the compliance requirements", "best practices for X", "explain Y" → rag
            - "Show me participants with low balances", "total contributions for plan Z" → sql
            - Combination of above → multi
            
            Also identify if user_id is mentioned.
            """
            response, in_t, out_t = await self._invoke_llm_with_guardrails(analysis_prompt)
            intent = self._normalize_route_intent(response)
        
        update = {
            "agent_interaction_history": [{
                "agent": "router",
                "input": query,
                "output": f"Intent identified: {intent}"
            }], 
            "next_agent": intent, 
            "intent": intent,
            "user_id": state.get("user_id") or "anonymous",
            "sql_results": {},
            "vector_results": {},
            "recommendations": [],
            "simulation_results": {},
            "plan_context": state.get("plan_context") or {},
            "final_response": "",
            "error": "",
            "initial_intent": None, 
            "api_context": state.get("api_context", "chat"),
            "input_tokens": in_t,
            "output_tokens": out_t
        }
        
        if "user" in query.lower():
            user_id = self._extract_user_id(query)
            if user_id:
                update["user_id"] = user_id
        
        return update
    
    def determine_next_agent(self, state: AgentState) -> str:
        return state.get("next_agent", "sql") if state.get("next_agent") in self.VALID_ROUTE_KEYS else "sql"

    def _normalize_route_intent(self, raw_intent: str) -> str:
        normalized = raw_intent.strip().lower()
        if normalized in self.VALID_ROUTE_KEYS:
            return normalized
        match = re.search(r"\b(sql|recommend|rag|simulate|multi)\b", normalized)
        return match.group(1) if match else "rag"
    
    async def sql_agent(self, state: AgentState) -> AgentState:
        try:
            query = state["query"]
            sql_prompt = f"""
            Generate a PostgreSQL query to answer this request: {query}
            Ignore the columns if it has redacted from the Guardrail.
            
            Available Schema:
            - ai_chat_history (id, user_id, session_id, feature, rag_query, answer, input_tokens, output_tokens, created_at)
            - ai_interactions (id, user_id, plan_id, feature, prompt, response, input_tokens, output_tokens, cost_usd, created_at)
            - call_center_events (id, plan_id, call_timestamp, reason_code, duration_seconds, wait_seconds, resolved_first_call)
            - compliance_filings (id, plan_id, filing_type, plan_year, due_date, filed_date, status)
            - contributions (id, participant_id, payroll_date, source, amount, deferral_pct)
            - diagnostic_tests (id, name, category, description, benchmark, impact, effort)
            - documents (id, plan_id, name, category, file_url, uploaded_at, plan_year)
            - education_campaigns (id, plan_ids, name, type, topic, target_audience, date_launched, date_ended, participants_reached, engagement_rate, status)
            - investment_options (id, plan_id, ticker, name, asset_class, expense_ratio, is_qdia)
            - loans (id, participant_id, issued_date, principal, outstanding_balance, interest_rate, status)
            - match_formulas (plan_id, formula_type, match_pct, match_cap_pct, true_up)
            - participant_balances (id, participant_id, as_of_date, balance, vested_balance)
            - participant_holdings (id, participant_id, investment_id, as_of_date, balance, allocation_pct)
            - participants (id, plan_id, status, hire_date, birth_date, compensation, is_hce, is_enrolled, auto_enrolled, auto_increase_opt_in)
            - payroll_files (id, plan_id, received_at, processed_at, status, error_count)
            - peer_benchmarks (test_id, peer_set, bottom_quartile, median, top_quartile)
            - plans (plan_id, sponsor_id, name, plan_type, effective_date, record_keeper, eligible_employees, total_participants, last_updated)
            - recommendations (id, plan_id, test_id, title, description, impact, effort, status, potential_improvement)
            - sponsors (id, name, industry, employee_count_band)
            - test_results (id, plan_id, test_id, as_of_date, status, current_value, numeric_value)
            - usage_events (id, user_id, event_type, page, occurred_at)
            - users (id, status, role)
            - withdrawals (id, participant_id, withdrawal_date, type, amount, reason)
            
            Instructions:
            - Use explicit JOINs when data spans tables (e.g., plans and participants join on plan_id).
            - For "401(k)" plan types, filter using plans.plan_type = '401(k)'.
            - Do not update any existing tables, and any transformation you do should not affect the existing tables.
            - NEVER use any Update statements or make alterations in the tables.
            - Return ONLY the raw SQL query. Do not include markdown fences or explanation.
            """
            sql_query, in_t, out_t = await self._invoke_llm_with_guardrails(sql_prompt)
            results = self._execute_sql(sql_query)
            return {
                "sql_results": results, "input_tokens": in_t, "output_tokens": out_t,
                "agent_interaction_history": [{
                    "agent": "sql_agent",
                    "input": query,
                    "output": {
                        "generated_sql": sql_query,
                        "data_preview": self._format_sql_results(results)
                    }
                }]
            }
        except Exception as e:
            return {
                "error": str(e), 
                "next_agent": "synthesize", 
                "agent_interaction_history": [{"agent": "sql_agent", "input": query, "error": str(e)}]
            }
    
    async def recommendation_agent(self, state: AgentState) -> AgentState:
        try:
            context = {"user_id": state.get("user_id"), "sql_data": (state.get("sql_results") or {}).get("data", [])}
            recommendations = self._get_recommendations(context)
            return {
                "recommendations": recommendations,
                "agent_interaction_history": [{"agent": "recommendation_agent", "input": context, "output": recommendations}]
            }
        except Exception as e:
            return {"error": str(e), "agent_interaction_history": [{"agent": "recommendation_agent", "error": str(e)}]}
    
    async def simulation_agent(self, state: AgentState) -> AgentState:
        try:
            query = state["query"]
            context = state.get("plan_context")
            sql_findings = self._format_sql_results(state.get("sql_results") or {})
            rag_findings = (state.get("vector_results") or {}).get("answer", "No additional document context found.")

            context_line = (
                f"Current plan: participation {context.get('participation', 'N/A')}%, avg deferral {context.get('deferral', 'N/A')}%, total contribution {context.get('totalContribution', 'N/A')}%, "
                f"ADP spread {context.get('adpSpread', 'N/A')}, employer match utilization {context.get('matchUtilization', 'N/A')}%, ~{context.get('eligibleEmployees', 'N/A')} eligible employees, avg salary ~${context.get('avgSalary', 'N/A')}."
                if context and isinstance(context, dict)
                else "Use mid-market 401(k) defaults."
            )
            user_prompt = (
                f"{context_line}\n\n"
                f"RELEVANT DATA FROM DATABASE: {sql_findings}\n\n"
                f"GROUNDED POLICY CONTEXT: {rag_findings}\n\n"
                f"Scenario: \"{query}\"\n\n"
                "You MUST perform a rigorous 'Before vs After' analysis. Additionally, project a 30-year comparison trajectory which is a line chart with 2 lines, where 1 line represents the data without change and the other represents with the change (6 data points: Year 0 to Year 30 at 5 year intervals) for the primary metric. "
                "For every metric, identify the Current state vs the Projected state. "
                "Simulate the impact across the four key dimensions below. Be realistic - cite the directional logic in the rationale."
            )

            payload = {
                "model": AI_MODEL,
                "messages": [
                    {
                        "role": "system",
                        "content": "You are a 401(k) plan design simulator. You MUST estimate a 'Before' (current) vs 'After' (projected) quantitative impact of plan design changes. You are data-driven, conservative, and professional.",
                    },
                    {"role": "user", "content": user_prompt},
                ],
                "tools": [
                    {
                        "type": "function",
                        "function": {
                            "name": "return_simulation",
                            "description": "Return the simulated impact of the scenario.",
                            "parameters": {
                                "type": "object",
                                "properties": {
                                    "summary": {"type": "string", "description": "One-sentence headline of net impact."},
                                    "impacts": {
                                        "type": "array",
                                        "items": {
                                            "type": "object",
                                            "properties": {
                                                "metric": {"type": "string"},
                                                "currentValue": {"type": "string"},
                                                "projectedValue": {"type": "string"},
                                                "delta": {"type": "string"},
                                                "direction": {"type": "string"},
                                                "rationale": {"type": "string"},
                                            },
                                            "required": ["metric", "currentValue", "projectedValue", "delta", "direction", "rationale"],
                                        },
                                    },
                                    "assumptions": {"type": "array", "items": {"type": "string"}},
                                    "trajectory": {
                                        "type": "array",
                                        "description": "30-year projected data points (Year 5, Year 10, Year 15, Year 20, Year 25, Year 30) for the primary metric to support line charts.",
                                        "items": {
                                            "type": "object",
                                            "properties": {
                                                "label": {"type": "string"},
                                                "value": {"type": "number"}
                                            }
                                        }
                                    },
                                    "recommendation": {"type": "string"},
                                },
                                "required": ["summary", "impacts", "assumptions", "recommendation"],
                            },
                        },
                    }
                ],
                "tool_choice": {"type": "function", "function": {"name": "return_simulation"}},
            }
            data = await invoke_llm_json(payload)
            tool_call = (((data.get("choices") or [{}])[0]).get("message") or {}).get("tool_calls") or []
            simulation_results = json.loads(tool_call[0]["function"]["arguments"]) if tool_call else {"error": "No simulation returned"}
            return {
                "simulation_results": simulation_results, "input_tokens": data.get("usage", {}).get("prompt_tokens", 0),
                "output_tokens": data.get("usage", {}).get("completion_tokens", 0),
                "agent_interaction_history": [{"agent": "simulation_agent", "input": user_prompt, "output": simulation_results}]
            }
        except Exception as e:
            return {
                "error": f"Simulation agent error: {str(e)}", 
                "simulation_results": {"error": str(e)},
                "agent_interaction_history": [{"agent": "simulation_agent", "error": str(e)}]
            }
    
    async def rag_agent(self, state: AgentState) -> AgentState:
        try:
            enhanced_query = self._enhance_query_with_context(state)
            rag_result = get_rag_answer(enhanced_query)
            vector_results = {
                "answer": rag_result["answer"],
                "sources": [
                    {
                        "id": s.get("id", "N/A"),
                        "source": s.get("source", "N/A"),
                        "relevance": s.get("distance", "N/A"),
                        "preview": s.get("text", "")[:200] + "..." if s.get("text") else ""
                    }
                    for s in rag_result.get("sources", [])
                ],
                "num_sources": len(rag_result.get("sources", []))
            }
            return {
                "vector_results": vector_results,
                "agent_interaction_history": [{"agent": "rag_agent", "input": enhanced_query, "output": vector_results}]
            }
        except Exception as e:
            return {
                "error": f"RAG agent error: {str(e)}",
                "vector_results": {},
                "agent_interaction_history": [{"agent": "rag_agent", "error": str(e)}]
            }

    def _enhance_query_with_context(self, state: AgentState) -> str:
        query = state["query"]
        sql_data = (state.get("sql_results") or {}).get("data")
        if sql_data: query += f"\n\nContext: {json.dumps(sql_data[:2])}"
        recs = state.get("recommendations")
        if recs: query += f"\n\nML recommendations: {recs[:3]}"
        return query

    async def synthesize_response(self, state: AgentState) -> AgentState:
        synthesis_prompt_parts = [
            "Identity: You are a world-class pension advisor. Synthesize the findings below into a professional and actionable response, it should be a chat type response, do not make it a document/mail type response, make it simple, short, crisp and precise. Any text response you  generate should always be in a markdown format and easy to read and understand. If you get context which already has greetings, make sure to remove those so there is no redundancy.",
            f"Original Query: {state['query']}"
        ]

        if state.get("sql_results") and state["sql_results"].get("data"):
            synthesis_prompt_parts.append(f"Database Results: {self._format_sql_results(state['sql_results'])}")
        elif state.get("sql_results") and state["sql_results"].get("error"):
            synthesis_prompt_parts.append(f"Database Error: {state['sql_results']['error']}")

        if state.get("recommendations"):
            synthesis_prompt_parts.append(f"ML Recommendations: {json.dumps(state['recommendations'], indent=2)}")

        if state.get("vector_results") and state["vector_results"].get("answer"):
            synthesis_prompt_parts.append(f"RAG Analysis: {state['vector_results']['answer']}")
            if state["vector_results"].get("sources"):
                synthesis_prompt_parts.append(f"RAG Sources Used: {len(state['vector_results']['sources'])} documents")
        elif state.get("vector_results") and state["vector_results"].get("error"):
            synthesis_prompt_parts.append(f"RAG Error: {state['vector_results']['error']}")
        
        if state.get("simulation_results"):
            simulation_output = state["simulation_results"]
            synthesis_prompt_parts.append("INSTRUCTION: You ARE providing a simulation. You MUST include a '📊 Before vs After' section using a Markdown Table to compare all metrics.")
            synthesis_prompt_parts.append(f"Simulation Summary: {simulation_output.get('summary', 'N/A')}")
            if simulation_output.get('impacts'):
                impact_details = "\n".join([
                    f"- {imp.get('metric')}: Current {imp.get('currentValue')}, Projected {imp.get('projectedValue')} ({imp.get('delta')}, {imp.get('direction')})"
                    for imp in simulation_output['impacts']
                ])
                synthesis_prompt_parts.append(f"Simulation Impacts:\n{impact_details}")
            if simulation_output.get('trajectory'):
                synthesis_prompt_parts.append(f"5-Year Projection Data: {json.dumps(simulation_output['trajectory'])}")
        elif state.get("error"):
            synthesis_prompt_parts.append(f"Processing Error: {state['error']}")
        
        synthesis_prompt = "Combine these results into a comprehensive, coherent, and helpful response:\n\n" + "\n\n".join(synthesis_prompt_parts)
        
        final_response, in_t, out_t = await self._invoke_llm_with_guardrails(synthesis_prompt)
        return {
            "final_response": final_response, "input_tokens": in_t, "output_tokens": out_t,
            "agent_interaction_history": [{"agent": "synthesizer", "input": "Synthesis", "output": final_response}]
        }

    def _format_sql_results(self, sql_results: dict) -> str:
        if not sql_results or "error" in sql_results:
            return "No database results"
        data = sql_results.get("data", [])
        if not data:
            return "Empty result set"
        return f"{len(data)} rows found. Sample: {json.dumps(data[:3], indent=2)}"

    def after_sql(self, state: AgentState) -> str:
        intent = state.get("intent")
        if intent == "simulate": return "rag"
        query = state.get("query", "").lower()
        if any(word in query for word in ["recommend", "predict"]):
            return "recommend"
        if any(word in query for word in ["explain", "policy", "best practices", "document"]):
            return "rag"
        if any(word in query for word in ["simulate", "what-if", "scenario"]):
            return "simulation_node"
        return "synthesize"
    
    def after_recommendation(self, state: AgentState) -> str:
        query = state.get("query", "").lower()
        if any(word in query for word in ["explain", "policy", "best practices", "document"]):
            return "rag"
        if any(word in query for word in ["simulate", "what-if", "scenario"]):
            return "simulation_node"
        return "synthesize"
    
    def after_rag(self, state: AgentState) -> str:
        intent = state.get("intent")
        query = state.get("query", "").lower()
        if intent == "simulate" or any(word in query for word in ["simulate", "what-if", "scenario"]):
            return "simulation_node"
        return "synthesize"

    def _apply_redaction(self, text: str) -> str:
        if not isinstance(text, str) or not text.strip() or not hasattr(self, 'dlp_client') or not self.project_id:
            return text
        parent = f"projects/{self.project_id}/locations/global"
        inspect_config = {"info_types": [{"name": "EMAIL_ADDRESS"}, {"name": "PHONE_NUMBER"}, {"name": "PERSON_NAME"}]}
        deidentify_config = {"info_type_transformations": {"transformations": [{"primitive_transformation": {"replace_with_info_type_config": {}}}]}}
        try:
            response = self.dlp_client.deidentify_content(request={"parent": parent, "deidentify_config": deidentify_config, "inspect_config": inspect_config, "item": {"value": text}})
            return response.item.value
        except: return text

    async def _invoke_llm_with_guardrails(self, prompt: str) -> Tuple[str, int, int]:
        redacted_prompt = self._apply_redaction(prompt)
        payload = {"messages": [{"role": "user", "content": redacted_prompt}]}
        try:
            data = await invoke_llm_json(payload)
            if isinstance(data, JSONResponse):
                error_body = data.body.decode()
                try:
                    error_json = json.loads(error_body)
                    return error_json.get("error", "Error calling AI gateway"), 0, 0
                except: return f"Error calling AI gateway: {error_body}", 0, 0
        except Exception as e:
            return "Error calling AI gateway.", 0, 0
        content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
        usage = data.get("usage", {})
        if content: content = self._apply_redaction(content)
        return content, usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0)

    def _execute_sql(self, query: str) -> dict:
        clean_query = query.strip()
        clean_query = re.sub(r"```sql|```", "", clean_query).strip()
        sql_match = re.search(r"(SELECT|INSERT|UPDATE|DELETE|WITH)\b.*", clean_query, re.IGNORECASE | re.DOTALL)
        if sql_match: clean_query = sql_match.group(0).rstrip(';') + ';'
        try:
            with self.engine.connect() as connection:
                result = connection.execute(text(clean_query))
                rows = [dict(row) for row in result.mappings()]
                return {"data": rows, "count": len(rows)}
        except Exception as e:
            return {"error": str(e)}

    def _get_recommendations(self, context: dict) -> list:
        return [{"title": "Increase Auto-enrollment", "impact": "High"}]

    def _extract_user_id(self, query: str) -> str:
        # match = re.search(r"(?:user|participant|id)\s*(\w+)", query, re.IGNORECASE)
        match = re.search(r"(?:user|participant|id)\s*([a-f0-9\-]{36}|[a-f0-9\-]+|\w+)", query, re.IGNORECASE)

        return match.group(1) if match else None

    def _load_history_from_db(self, session_id: str, user_id: str) -> list:
        history = []
        if session_id == "default": return history
        try:
            query = text("SELECT rag_query, answer FROM ai_chat_history WHERE session_id = :sid AND user_id = :uid ORDER BY created_at ASC LIMIT 5")
            with self.engine.connect() as conn:
                results = conn.execute(query, {"sid": session_id, "uid": user_id})
                for row in results:
                    history.extend([{"role": "user", "content": row[0]}, {"role": "assistant", "content": row[1]}])
        except: pass
        return history

    # def _save_interaction_to_db(self, state: Dict[str, Any], session_id: str):
    #     if session_id == "default": 
    #         return
        
    #     # model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-pro")

    #     try:
    #     #     query = text("INSERT INTO ai_chat_history (user_id, session_id, feature, rag_query, answer, created_at) VALUES (:uid, :sid, :f, :q, :a, NOW())")
    #     #     with self.engine.begin() as conn:
    #     #         conn.execute(query, {"uid": state.get("user_id", "anonymous"), "sid": session_id, "f": "what_if", "q": state["query"], "a": state["final_response"]})
    #     # except: pass

    #         user_id = state.get("user_id") or "anonymous"
    #         # input_tokens = llm.get_num_tokens(system_prompt + query + json.dumps(history))
    #         # output_tokens = llm.get_num_tokens(full_response)
            
    #         input_tokens = state.get("input_tokens", 0)   # ✅ default 0
    #         output_tokens = state.get("output_tokens", 0) # ✅ default 0


    #         print("✅ Saving to DB user_id:", user_id)
    #         print("✅ Tokens:", input_tokens, output_tokens)

    #         query = text("""
    #             INSERT INTO ai_chat_history 
    #             (user_id, session_id, feature, rag_query, answer, input_tokens, output_tokens, created_at) 
    #             VALUES (:uid, :sid, :f, :q, :a, :in_t, :out_t, NOW())
    #         """)

    #         with self.engine.begin() as conn:
    #             conn.execute(query, {
    #                 "uid": user_id,
    #                 "sid": session_id,
    #                 "f": "what_if",
    #                 "q": state.get("query", ""),
    #                 "a": state.get("final_response", ""),
    #                 "in_t": input_tokens,
    #                 "out_t": output_tokens
    #             })

    #     except Exception as e:
    #         print("❌ DB Save Error:", e)

    def _save_interaction_to_db(self, state: Dict[str, Any], session_id: str):
        if session_id == "default":
            return
        try:
            user_id = state.get("user_id") or "anonymous"
            input_tokens = state.get("input_tokens", 0)
            output_tokens = state.get("output_tokens", 0)
 
            save_ai_chat_history(
                user_id=user_id,
                session_id=session_id,
                feature="what_if",
                rag_query=state.get("query", ""),
                answer=state.get("final_response", ""),
                input_tokens=input_tokens,
                output_tokens=output_tokens,
            )
        except Exception as e:
            # keep your non-failing behavior in WS flow
            print("❌ DB Save Error:", e)

orchestrator_instance = LangGraphOrchestrator({})

@router.websocket("/ws/plan-design-what-if")
async def websocket_what_if_simulator(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_text()
            payload = json.loads(data)
            query = payload.get("query")
            thread_id = payload.get("thread_id", "simulation_session")
            # user_id = payload.get("user_id", "anonymous")
            user_identifier = payload.get("user_id")  # email or uuid

            if user_identifier and "@" in user_identifier:
                # ✅ Convert email → UUID
                user_lookup = get_user_id(user_identifier)
                user_id = user_lookup.get("user_id") or "anonymous"
            else:
                user_id = user_identifier or "anonymous"

            print("✅ Final user_id used:", user_id)
            plan_context = payload.get("plan_context", {})

            history = orchestrator_instance._load_history_from_db(thread_id, user_id)
            input_data = {
                "query": query, "plan_id": "default", "user_id": user_id, 
                "plan_context": plan_context, "initial_intent": "simulate",
                "agent_interaction_history": history + [{"role": "user", "content": query}]
            }

            config = {"configurable": {"thread_id": thread_id}}
            
            await websocket.send_text(json.dumps({"type": "status", "message": "Analyzing scenario..."}))

            async for event in orchestrator_instance.app.astream(input_data, config, stream_mode="updates"):
                for node_name, output in event.items():
                    # 1. Update status based on node
                    status_map = {
                        "router": "Planning steps...", "sql_agent": "Fetching plan data...",
                        "rag_agent": "Reviewing policies...", "simulation_agent": "Calculating impact...",
                        "synthesizer": "Finalizing synthesis..."
                    }
                    if node_name in status_map:
                        await websocket.send_text(json.dumps({"type": "status", "message": status_map[node_name]}))

                    # 2. Update history drawer immediately
                    if "agent_interaction_history" in output:
                        for step in output["agent_interaction_history"]:
                            await websocket.send_text(json.dumps({"type": "history_step", "step": step}))

                    # 3. Stream synthesizer chunks char by char
                    if node_name == "synthesizer" and "final_response" in output:
                        full_text = output["final_response"]
                        # Simulate typing field for smoother UI interaction
                        for i in range(0, len(full_text), 2): 
                            chunk = full_text[i:i+2]
                            await websocket.send_text(json.dumps({"type": "chunk", "data": chunk}))
                            await asyncio.sleep(0.005)
            
            # Final data state for chart/persistence
            final_state = await orchestrator_instance.app.aget_state(config)
            res = final_state.values
            if res.get("final_response"):
                orchestrator_instance._save_interaction_to_db(res, thread_id)
                await websocket.send_text(json.dumps({"type": "final_result", "data": res}))
            
            await websocket.send_text(json.dumps({"type": "done"}))

    except WebSocketDisconnect: pass
    except Exception as e:
        await websocket.send_text(json.dumps({"type": "error", "message": str(e)}))
        await websocket.close()