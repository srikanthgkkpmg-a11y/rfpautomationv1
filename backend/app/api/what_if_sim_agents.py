# import os
# from typing import TypedDict, Annotated, List, Any, Dict, Optional, Tuple, AsyncGenerator
# import re
# from langgraph.graph import StateGraph, END
# from langgraph.checkpoint.memory import MemorySaver
# import psycopg2
# import operator
# from sqlalchemy import create_engine, text
# import sqlalchemy
# import pg8000
# import pandas as pd
# from fastapi import APIRouter, HTTPException, Depends, WebSocket, WebSocketDisconnect
# from pydantic import BaseModel
# from fastapi.responses import JSONResponse, StreamingResponse
# from sqlalchemy.orm import Session
# from google.cloud.sql.connector import Connector, IPTypes
# from google.cloud import dlp_v2
# import json
# import asyncio
# from .rag import get_rag_answer
# from .schema_manager import get_global_db_schema
# from ..model.llm_setup import invoke_llm_json, AI_MODEL
# from dotenv import load_dotenv
# load_dotenv()

# router = APIRouter()

# # Define the state structure
# class AgentState(TypedDict):
#     query: str
#     plan_id: str
#     user_id: str
#     main_session_id: str
#     agent_interaction_history: Annotated[list, operator.add]
#     intent: str
#     sql_results: dict
#     recommendations: list
#     vector_results: dict
#     simulation_results: dict
#     plan_context: dict
#     next_agent: str
#     final_response: str
#     error: str
#     initial_intent: Optional[str]
#     api_context: str
#     input_tokens: Annotated[int, operator.add]
#     output_tokens: Annotated[int, operator.add]
#     db_schema: str
#     reasoning_context: str

# class LangGraphOrchestrator:
#     VALID_ROUTE_KEYS = {"sql", "recommend", "rag", "simulate", "multi"}

#     def __init__(self, config):
#         self.config = config
#         self.project_id = os.getenv("GCP_PROJECT_ID")
#         if self.project_id:
#             self.dlp_client = dlp_v2.DlpServiceClient()
        
#         db_url = os.getenv("DATABASE_URL")
#         instance_connection_name = os.getenv("INSTANCE_CONNECTION_NAME")

#         if db_url:
#             self.engine = create_engine(db_url)
#         elif instance_connection_name:
#             db_user = os.getenv("DB_USER", "postgres")
#             db_pass = os.getenv("DB_PASSWORD", "")
#             db_name = os.getenv("DB_NAME", "postgres")
#             ip_type = IPTypes.PRIVATE if os.getenv("PRIVATE_IP") else IPTypes.PUBLIC
#             self.connector = Connector(refresh_strategy="LAZY")

#             def getconn() -> pg8000.dbapi.Connection:
#                 return self.connector.connect(instance_connection_name, "pg8000", user=db_user, password=db_pass, db=db_name, ip_type=ip_type)

#             self.engine = sqlalchemy.create_engine("postgresql+pg8000://", creator=getconn)
#         else:
#             def get_psycopg2_conn():
#                 return psycopg2.connect(
#                     user=os.getenv("DB_USER", "postgres"),
#                     password=os.getenv("DB_PASSWORD", ""),
#                     host=os.getenv("DB_HOST", "localhost"),
#                     port=os.getenv("DB_PORT", "5432"),
#                     database=os.getenv("DB_NAME", "postgres")
#                 )
#             self.engine = create_engine("postgresql+psycopg2://", creator=get_psycopg2_conn)

#         # Load Reasoning-as-a-Service context (Mocking file load)
#         self.formulas = self._load_formulas()
#         self.few_shot_examples = self._load_few_shots()

#         self.app = self._build_graph()

#     def _build_graph(self):
#         workflow = StateGraph(AgentState)
#         workflow.add_node("router", self.route_query)
#         workflow.add_node("schema_agent", self.schema_agent)
#         workflow.add_node("sql_agent", self.sql_agent)
#         workflow.add_node("recommendation_agent", self.recommendation_agent)
#         workflow.add_node("rag_agent", self.rag_agent)
#         workflow.add_node("simulation_agent", self.simulation_agent)
#         workflow.add_node("synthesizer", self.synthesize_response)
        
#         routing_map = {
#             "sql": "schema_agent",
#             "recommend": "recommendation_agent",
#             "rag": "rag_agent",
#             "simulate": "schema_agent",
#             "simulation_node": "simulation_agent",
#             "synthesize": "synthesizer",
#             "multi": "schema_agent"
#         }

#         workflow.set_entry_point("router")
#         workflow.add_conditional_edges("router", self.determine_next_agent, routing_map)
#         workflow.add_edge("schema_agent", "sql_agent")
#         workflow.add_conditional_edges("sql_agent", self.after_sql, routing_map)
#         workflow.add_conditional_edges("recommendation_agent", self.after_recommendation, routing_map)
#         workflow.add_conditional_edges("rag_agent", self.after_rag, routing_map)
#         workflow.add_edge("simulation_agent", "synthesizer")
#         workflow.add_edge("synthesizer", END)
        
#         return workflow.compile(checkpointer=MemorySaver())

#     async def _invoke_llm_with_guardrails(self, prompt: str) -> Tuple[str, int, int]:
#         redacted_prompt = self._apply_redaction(prompt)
#         payload = {
#             "model": AI_MODEL,
#             "messages": [{"role": "user", "content": redacted_prompt}]
#         }
#         try:
#             data = await invoke_llm_json(payload)
#             if isinstance(data, JSONResponse):
#                 error_body = data.body.decode()
#                 try:
#                     error_json = json.loads(error_body)
#                     err = error_json.get("error", "AI Gateway Error")
#                     detail = error_json.get("detail", "")
#                     # Handle dictionary errors from gateway
#                     if isinstance(err, dict):
#                         err = err.get("message", str(err))
                    
#                     full_err = f"{err}: {detail}" if detail else err
#                     return f"LLM Call Failed: {full_err}", 0, 0
#                 except: 
#                     return f"LLM Call Failed: {error_body}", 0, 0
#         except Exception as e:
#             return f"LLM Call Failed due to exception: {str(e)}", 0, 0
            
#         # Safe extraction from data dictionary
#         if not isinstance(data, dict):
#              return "LLM Call Failed: Unexpected response format from gateway", 0, 0
             
#         content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
#         usage = data.get("usage", {})
#         if content: content = self._apply_redaction(content)
#         return content, usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0)

#     async def route_query(self, state: AgentState) -> AgentState:
#         query = state["query"]
#         if state.get("initial_intent"):
#             raw_intent = state["initial_intent"]
#             in_t, out_t = 0, 0
#             intent = raw_intent
#         else:
#             analysis_prompt = f"""
#             Analyze this query and determine which agents are needed:
#             Query: {query}
            
#             Respond with one of: 'sql', 'recommend', 'rag', 'simulate', 'multi'
#             - sql: The query requires specific data from the database (e.g., participant balances, plan details, contributions).
#             - recommend: The query asks for ML-based recommendations or predictions.
#             - rag: The query is a general knowledge question about benefits, plans, policies, or requires document-grounded answers.
#             - simulate: The query explicitly asks to "simulate", "what-if", "scenario analysis" for plan changes.
#             - multi: The query requires a combination of the above agents.
            
#             If the query asks about:
#             - "Simulate a strategic review", "what-if we change X", "scenario for Y" → simulate
#             - "What are the compliance requirements", "best practices for X", "explain Y" → rag
#             - "Show me participants with low balances", "total contributions for plan Z" → sql
#             - Combination of above → multi
            
#             Also identify if user_id is mentioned.
#             """
#             response, in_t, out_t = await self._invoke_llm_with_guardrails(analysis_prompt)
#             intent = self._normalize_route_intent(response)
        
#         update = {
#             "agent_interaction_history": [{
#                 "agent": "router",
#                 "input": query,
#                 "output": f"Intent identified: {intent}"
#             }], 
#             "next_agent": intent, 
#             "intent": intent,
#             "user_id": state.get("user_id") or "anonymous",
#             "sql_results": {},
#             "main_session_id": state.get("main_session_id"),
#             "vector_results": {},
#             "recommendations": [],
#             "simulation_results": {},
#             "plan_context": state.get("plan_context") or {},
#             "final_response": "",
#             "error": "",
#             "initial_intent": None, 
#             "api_context": state.get("api_context", "chat"),
#             "input_tokens": in_t,
#             "output_tokens": out_t,
#             "db_schema": "",
#             "reasoning_context": ""
#         }
        
#         if "user" in query.lower():
#             user_id = self._extract_user_id(query)
#             if user_id:
#                 update["user_id"] = user_id
        
#         return update
    
#     def determine_next_agent(self, state: AgentState) -> str:
#         return state.get("next_agent", "sql") if state.get("next_agent") in self.VALID_ROUTE_KEYS else "sql"

#     def _normalize_route_intent(self, raw_intent: str) -> str:
#         normalized = raw_intent.strip().lower()
#         if normalized in self.VALID_ROUTE_KEYS:
#             return normalized
#         match = re.search(r"\b(sql|recommend|rag|simulate|multi)\b", normalized)
#         return match.group(1) if match else "rag"
    

#     async def schema_agent(self, state):
#         try:
#             print("\n========== SCHEMA AGENT START ==========")

#             query = state.get("query", "")
#             print(f"[INPUT QUERY]: {query}")

#             db_schema = get_global_db_schema()

#             # =========================================================
#             # ✅ STEP 1: INTENT DETECTION
#             # =========================================================
#             def detect_intent(query):
#                 q = query.lower()

#                 if any(x in q for x in ["raise", "increase", "decrease", "what if", "simulate"]):
#                     return "SIMULATION"
#                 elif any(x in q for x in ["count", "average", "sum", "total"]):
#                     return "AGGREGATE"
#                 return "SELECT"

#             intent = detect_intent(query)
#             print(f"[DETECTED INTENT]: {intent}")

#             # =========================================================
#             # ✅ STEP 2: EXTRACT NUMERIC CHANGE
#             # =========================================================
#             def extract_numeric_change(query):
#                 match = re.findall(r'(\d+)%?', query)
#                 if len(match) >= 2:
#                     return {
#                         "old_value": int(match[0]),
#                         "new_value": int(match[1])
#                     }
#                 return None

#             numeric_change = extract_numeric_change(query)
#             print(f"[NUMERIC CHANGE DETECTED]: {numeric_change}")

#             # =========================================================
#             # ✅ STEP 3: PARSE SCHEMA
#             # =========================================================
#             def parse_schema(schema_text):
#                 tables = []
#                 current = {}

#                 for line in schema_text.split("\n"):
#                     line = line.strip()

#                     if line.startswith("Table:"):
#                         if current:
#                             tables.append(current)
#                         current = {"table_name": line.replace("Table:", "").strip()}

#                     elif line.startswith("Columns:"):
#                         cols = line.replace("Columns:", "").strip()
#                         current["columns"] = [c.split("(")[0].strip() for c in cols.split(",")]

#                 if current:
#                     tables.append(current)

#                 return tables

#             structured_schema = parse_schema(db_schema)
#             print(f"[TOTAL TABLES PARSED]: {len(structured_schema)}")

#             # =========================================================
#             # ✅ STEP 4: SEMANTIC MAP (CRITICAL)
#             # =========================================================
#             SEMANTIC_MAP = {
#                 "auto enroll": ["auto_enrolled"],
#                 "auto-enroll": ["auto_enrolled"],
#                 "auto enrollment": ["auto_enrolled"],
#                 "deferral": ["deferral_pct"],
#                 "contribution rate": ["deferral_pct"],
#                 "percentage": ["deferral_pct"],
#                 "balance": ["balance"],
#                 "loan": ["loan", "principal"],
#             }

#             query_lower = query.lower()
#             query_tokens = set(re.findall(r"\w+", query_lower))

#             # =========================================================
#             # ✅ STEP 5: SCORING FUNCTION
#             # =========================================================
#             def score_table(table):
#                 score = 0
#                 reasons = []

#                 # Table name match
#                 if table["table_name"].lower() in query_lower:
#                     score += 5
#                     reasons.append("table_name_match")

#                 # Column keyword match
#                 for col in table.get("columns", []):
#                     if col.lower() in query_tokens:
#                         score += 2
#                         reasons.append(f"column_match:{col}")

#                 # Semantic match
#                 for phrase, mapped_cols in SEMANTIC_MAP.items():
#                     if phrase in query_lower:
#                         for col in mapped_cols:
#                             if col in table.get("columns", []):
#                                 score += 5
#                                 reasons.append(f"semantic:{phrase}->{col}")

#                 return score, reasons

#             scored_tables = []

#             for t in structured_schema:
#                 score, reasons = score_table(t)
#                 if score > 0:
#                     scored_tables.append({
#                         "table": t,
#                         "score": score,
#                         "reasons": reasons
#                     })

#             scored_tables = sorted(scored_tables, key=lambda x: x["score"], reverse=True)

#             print("\n[SCORING RESULTS]")
#             for item in scored_tables[:5]:
#                 print(f"  - {item['table']['table_name']} | score={item['score']} | reasons={item['reasons']}")

#             # =========================================================
#             # ✅ STEP 6: FILTER TOP TABLES
#             # =========================================================
#             TOP_K = 5
#             filtered_tables = [item["table"] for item in scored_tables[:TOP_K]]

#             if not filtered_tables:
#                 filtered_tables = structured_schema[:2]
#                 print("[FALLBACK ACTIVATED]: No strong matches found")

#             selected_table_names = [t["table_name"] for t in filtered_tables]
#             print(f"[SELECTED TABLES]: {selected_table_names}")

#             # =========================================================
#             # ✅ STEP 7: BUILD COMPRESSED SCHEMA
#             # =========================================================
#             compressed_schema = ""
#             for t in filtered_tables:
#                 compressed_schema += f"\nTable: {t['table_name']}\n"
#                 compressed_schema += f"Columns: {', '.join(t.get('columns', []))}\n"

#             print("\n[COMPRESSED SCHEMA SENT TO LLM]")
#             print(compressed_schema[:1000])  # avoid huge logs

#             # =========================================================
#             # ✅ STEP 8: LLM PROMPT
#             # =========================================================
#             prompt = f"""
# You are a database reasoning expert.

# User Query:
# "{query}"

# Intent: {intent}
# Numeric Change: {numeric_change}

# Schema:
# {compressed_schema}

# Rules:
# - This is READ-ONLY system
# - DO NOT generate UPDATE/DELETE queries
# - Identify data required for analysis/simulation only
# - Map business terms to schema accurately

# Return JSON:
# {{
#     "intent": "{intent}",
#     "tables": [
#         {{
#             "table_name": "...",
#             "columns": ["..."]
#         }}
#     ],
#     "joins": [
#         {{
#             "left_table": "...",
#             "right_table": "...",
#             "join_key": "...",
#             "join_type": "INNER|LEFT"
#         }}
#     ],
#     "filters": ["..."],
#     "reasoning": "Explain why these tables/columns were chosen"
# }}
# """

#             # =========================================================
#             # ✅ STEP 9: LLM CALL
#             # =========================================================
#             response = await self._invoke_llm_with_guardrails(prompt)

#             try:
#                 required_schema = json.loads(response.content)
#             except Exception:
#                 required_schema = {
#                     "error": "Failed to parse LLM output",
#                     "raw_output": response.content
#                 }

#             print("\n[LLM OUTPUT]")
#             print(json.dumps(required_schema, indent=2))

#             print("========== SCHEMA AGENT END ==========\n")

#             # =========================================================
#             # ✅ FINAL OUTPUT
#             # =========================================================
#             return {
#                 "intent": intent,
#                 "required_schema": required_schema,
#                 "filtered_tables": selected_table_names,
#                 "agent_interaction_history": [{
#                     "agent": "schema_agent",
#                     "input": query,
#                     "intent": intent,
#                     "filtered_tables": selected_table_names,
#                     "output": required_schema
#                 }]
#             }

#         except Exception as e:
#             print(f"[ERROR]: {str(e)}")

#             return {
#                 "error": f"Schema agent failed: {str(e)}",
#                 "agent_interaction_history": [{
#                     "agent": "schema_agent",
#                     "error": str(e)
#                 }]
#             }

#     def _load_formulas(self):
#         try:
#             # Load equations from CSV as requested
#             df = pd.read_csv("equations.csv")
#             # Convert the dataframe to a text format suitable for LLM context
#             return df.to_string(index=False)
#         except Exception as e:
#             print(f"Warning: Could not load equations.csv ({e}). Using default logic.")
#             return "Participation Rate: Participants/Eligible Population; Employer Match: min(Deferral, Cap) * Rate * Salary"

#     def _load_few_shots(self):
#         try:
#             # Load prompts and reasoning examples from CSV as requested
#             df = pd.read_csv("prompts_reasoning.csv")
#             return df.to_string(index=False)
#         except Exception as e:
#             print(f"Warning: Could not load prompts_reasoning.csv ({e}). Using default logic.")
#             return "Prompt: Raise default 3% to 6% -> Delta Participation: -2pp (Rationale: Higher default friction)."
    
#     async def reasoning_agent(self, state: AgentState) -> AgentState:
#         """Selects relevant formulas and few-shot examples based on the query."""
#         query = state["query"].lower()
#         relevant_logic = []
        
#         # Simple keyword matching to narrow context (Reasoning-as-a-Service)
#         if "default" in query or "enroll" in query:
#             relevant_logic.append(f"RELEVANT FORMULAS: {self.formulas}")
#             relevant_logic.append(f"HISTORICAL EXAMPLES: {self.few_shot_examples}")
            
#         return {
#             "reasoning_context": "\n".join(relevant_logic),
#             "agent_interaction_history": [{"agent": "reasoning_agent", "output": "Reasoning context assembly complete."}]
#         }

#     async def sql_agent(self, state: AgentState) -> AgentState:
#         try:
#             query = state["query"]
#             db_schema = state.get("db_schema", "Schema not available.")
#             sql_prompt = f"""
#             Generate a PostgreSQL query to answer this request: {query}
#             Ignore the columns if it has redacted from the Guardrail.
            
#             Current Database Schema and Sample Records are below, the current format is such that the table name is given after Table :, the columns present in each table are given after Columns :, and then sample records for that particular table are present after Sample Records:
#             {db_schema}
            
#             Instructions:
#             - Use explicit JOINs when data spans tables (e.g., plans and participants join on plan_id).
#             - Do not update any existing tables, and any transformation you do should not affect the existing tables.
#             - NEVER use any Update statements or make alterations in the tables.
#             - Return ONLY the raw SQL query. Do not include markdown fences or explanation.
#             """
#             sql_query, in_t, out_t = await self._invoke_llm_with_guardrails(sql_prompt)
            
#             print("\n" + "="*50 + "SQL PROMPT" + "="*50)
#             print(f"{sql_prompt}")
#             print("="*110 + "\n")
#             # Printing the generated SQL query in the terminal for debugging
#             print("\n" + "="*50)
#             print(f"DEBUG: SQL Agent Generated Query:\n{sql_query}")
#             print("="*50 + "\n")


#             results = self._execute_sql(sql_query)
#             return {
#                 "sql_results": results, "input_tokens": in_t, "output_tokens": out_t,
#                 "agent_interaction_history": [{
#                     "agent": "sql_agent",
#                     "input": query,
#                     "output": {
#                         "generated_sql": sql_query,
#                         "data_preview": self._format_sql_results(results)
#                     }
#                 }]
#             }
#         except Exception as e:
#             return {
#                 "error": str(e), 
#                 "next_agent": "synthesize", 
#                 "agent_interaction_history": [{"agent": "sql_agent", "input": query, "error": str(e)}]
#             }
    
#     async def recommendation_agent(self, state: AgentState) -> AgentState:
#         try:
#             context = {"user_id": state.get("user_id"), "sql_data": (state.get("sql_results") or {}).get("data", [])}
#             recommendations = self._get_recommendations(context)
#             return {
#                 "recommendations": recommendations,
#                 "agent_interaction_history": [{"agent": "recommendation_agent", "input": context, "output": recommendations}]
#             }
#         except Exception as e:
#             return {"error": str(e), "agent_interaction_history": [{"agent": "recommendation_agent", "error": str(e)}]}
    
#     async def simulation_agent(self, state: AgentState) -> AgentState:
#         try:
#             query = state["query"]
#             context = state.get("plan_context")
#             sql_findings = self._format_sql_results(state.get("sql_results") or {})
#             reasoning_logic = state.get("reasoning_context", "Apply standard actuarial logic.")
#             rag_findings = (state.get("vector_results") or {}).get("answer", "No additional document context found.")

#             context_line = (
#                 f"Current plan: participation {context.get('participation', 'N/A')}%, avg deferral {context.get('deferral', 'N/A')}%, total contribution {context.get('totalContribution', 'N/A')}%, "
#                 f"ADP spread {context.get('adpSpread', 'N/A')}, employer match utilization {context.get('matchUtilization', 'N/A')}%, ~{context.get('eligibleEmployees', 'N/A')} eligible employees, avg salary ~${context.get('avgSalary', 'N/A')}."
#                 if context and isinstance(context, dict)
#                 else "Use mid-market 401(k) defaults."
#             )
#             user_prompt = (
#                 f"{context_line}\n\n"
#                 f"RELEVANT DATA FROM DATABASE: {sql_findings}\n\n"
#                 f"GROUNDED POLICY CONTEXT: {rag_findings}\n\n"
#                 f"BUSINESS LOGIC & FORMULAE: {reasoning_logic}\n\n"
#                 f"Scenario: \"{query}\"\n\n"
#                 "You MUST perform a rigorous 'Before vs After' analysis. Additionally, project a 30-year comparison trajectory which is a line chart with 2 lines, where 1 line represents the data without change and the other represents with the change (6 data points: Year 0 to Year 30 at 5 year intervals) for the primary metric. "
#                 "For every metric (Participation Rate, Avg Deferral Rate, ADP Test Spread, Total Annual Plan Cost), identify the Current state vs the Projected state. "
#                 "Use the provided BUSINESS LOGIC & FORMULAE to calculate results. Be realistic - cite the directional logic from historical examples in the rationale."
#             )

#             payload = {
#                 "model": AI_MODEL,
#                 "messages": [
#                     {
#                         "role": "system",
#                         "content": "You are a 401(k) plan design simulator. You MUST estimate a 'Before' (current) vs 'After' (projected) quantitative impact of plan design changes. You are data-driven, conservative, and professional.",
#                     },
#                     {"role": "user", "content": user_prompt},
#                 ],
#                 "tools": [
#                     {
#                         "type": "function",
#                         "function": {
#                             "name": "return_simulation",
#                             "description": "Return the simulated impact of the scenario.",
#                             "parameters": {
#                                 "type": "object",
#                                 "properties": {
#                                     "summary": {"type": "string", "description": "One-sentence headline of net impact."},
#                                     "impacts": {
#                                         "type": "array",
#                                         "items": {
#                                             "type": "object",
#                                             "properties": {
#                                                 "metric": {"type": "string"},
#                                                 "currentValue": {"type": "string"},
#                                                 "projectedValue": {"type": "string"},
#                                                 "delta": {"type": "string"},
#                                                 "direction": {"type": "string"},
#                                                 "rationale": {"type": "string"},
#                                             },
#                                             "required": ["metric", "currentValue", "projectedValue", "delta", "direction", "rationale"],
#                                         },
#                                     },
#                                     "assumptions": {"type": "array", "items": {"type": "string"}},
#                                     "trajectory": {
#                                         "type": "array",
#                                         "description": "30-year projected data points (Year 5, Year 10, Year 15, Year 20, Year 25, Year 30) for the primary metric to support line charts.",
#                                         "items": {
#                                             "type": "object",
#                                             "properties": {
#                                                 "label": {"type": "string"},
#                                                 "value": {"type": "number"}
#                                             }
#                                         }
#                                     },
#                                     "recommendation": {"type": "string"},
#                                 },
#                                 "required": ["summary", "impacts", "assumptions", "recommendation"],
#                             },
#                         },
#                     }
#                 ],
#                 "tool_choice": {"type": "function", "function": {"name": "return_simulation"}},
#             }
#             data = await invoke_llm_json(payload)
            
#             if isinstance(data, JSONResponse):
#                 error_data = json.loads(data.body.decode())
#                 err_msg = error_data.get("error", "AI Gateway Error")
#                 detail = error_data.get("detail", "")
#                 msg = f"{err_msg}: {detail}" if detail else err_msg
#                 raise Exception(f"LLM Call Failed: {msg}")

#             tool_call = (((data.get("choices") or [{}])[0]).get("message") or {}).get("tool_calls") or []
#             simulation_results = json.loads(tool_call[0]["function"]["arguments"]) if tool_call else {"error": "No simulation returned"}
            
#             # Ensure data is a dictionary before calling .get() to prevent 'JSONResponse' attribute errors
#             usage = data.get("usage", {}) if isinstance(data, dict) else {}
            
#             return {
#                 "simulation_results": simulation_results, "input_tokens": data.get("usage", {}).get("prompt_tokens", 0),
#                 "output_tokens": data.get("usage", {}).get("completion_tokens", 0),
#                 "simulation_results": simulation_results, 
#                 "input_tokens": usage.get("prompt_tokens", 0),
#                 "output_tokens": usage.get("completion_tokens", 0),
#                 "agent_interaction_history": [{"agent": "simulation_agent", "input": user_prompt, "output": simulation_results}]
#             }
#         except Exception as e:
#             return {
#                 "error": f"Simulation agent error: {str(e)}", 
#                 "simulation_results": {"error": str(e)},
#                 "agent_interaction_history": [{"agent": "simulation_agent", "error": str(e)}]
#             }
    
#     async def rag_agent(self, state: AgentState) -> AgentState:
#         try:
#             enhanced_query = self._enhance_query_with_context(state)
#             rag_result = get_rag_answer(enhanced_query)
#             vector_results = {
#                 "answer": rag_result["answer"],
#                 "sources": [
#                     {
#                         "id": s.get("id", "N/A"),
#                         "source": s.get("source", "N/A"),
#                         "relevance": s.get("distance", "N/A"),
#                         "preview": s.get("text", "")[:200] + "..." if s.get("text") else ""
#                     }
#                     for s in rag_result.get("sources", [])
#                 ],
#                 "num_sources": len(rag_result.get("sources", []))
#             }
#             return {
#                 "vector_results": vector_results,
#                 "agent_interaction_history": [{"agent": "rag_agent", "input": enhanced_query, "output": vector_results}]
#             }
#         except Exception as e:
#             return {
#                 "error": f"RAG agent error: {str(e)}",
#                 "vector_results": {},
#                 "agent_interaction_history": [{"agent": "rag_agent", "error": str(e)}]
#             }

#     def _enhance_query_with_context(self, state: AgentState) -> str:
#         query = state["query"]
#         sql_data = (state.get("sql_results") or {}).get("data")
#         if sql_data: query += f"\n\nContext: {json.dumps(sql_data[:2])}"
#         recs = state.get("recommendations")
#         if recs: query += f"\n\nML recommendations: {recs[:3]}"
#         return query

#     async def synthesize_response(self, state: AgentState) -> AgentState:
#         try:
#             synthesis_prompt_parts = [
#                 "You are a world-class pension advisor.",
#                 "Respond in markdown, concise, structured, and actionable.",
#                 f"Original Query: {state.get('query', '')}",
#             ]

#             # -----------------------------
#             # SQL
#             # -----------------------------
#             if state.get("sql_results") and state["sql_results"].get("data"):
#                 db_text = self._format_sql_results(state["sql_results"])[:1000]
#                 synthesis_prompt_parts.append(f"Database Results:\n{db_text}")
#             elif state.get("sql_results", {}).get("error"):
#                 synthesis_prompt_parts.append(f"Database Error: {state['sql_results']['error']}")

#             # -----------------------------
#             # ML recommendations
#             # -----------------------------
#             if state.get("recommendations"):
#                 synthesis_prompt_parts.append(
#                     f"ML Recommendations:\n{json.dumps(state['recommendations'][:3], indent=2)}"
#                 )

#             # -----------------------------
#             # RAG
#             # -----------------------------
#             if state.get("vector_results", {}).get("answer"):
#                 rag_text = state["vector_results"]["answer"][:800]
#                 synthesis_prompt_parts.append(f"RAG Analysis:\n{rag_text}")
#             elif state.get("vector_results", {}).get("error"):
#                 synthesis_prompt_parts.append(f"RAG Error: {state['vector_results']['error']}")

#             # -----------------------------
#             # SIMULATION
#             # -----------------------------
#             sim = state.get("simulation_results")

#             if sim and not sim.get("error"):
#                 synthesis_prompt_parts.append("You MUST include a structured comparison table.")

#                 synthesis_prompt_parts.append(f"Simulation Summary: {sim.get('summary', 'N/A')}")

#                 if sim.get("impacts"):
#                     impact_details = "\n".join([
#                         f"- {i.get('metric')}: {i.get('currentValue')} → {i.get('projectedValue')} ({i.get('delta')})"
#                         for i in sim["impacts"]
#                     ])
#                     synthesis_prompt_parts.append(f"Impacts:\n{impact_details}")

#                 if sim.get("trajectory"):
#                     synthesis_prompt_parts.append(
#                         f"Trajectory: {json.dumps(sim['trajectory'][:6])}"
#                     )
#             else:
#                 synthesis_prompt_parts.append("⚠️ Simulation unavailable — generate best effort advisory.")

#             # -----------------------------
#             # FINAL STRUCTURE ENFORCEMENT
#             # -----------------------------
#             synthesis_prompt_parts.append("""
#     STRICT OUTPUT FORMAT:
#     Greetings / A friendly salutation such as "That's a great question, Let me simulate it for you!"
#     ### 📊 Before vs After
#     | Metric | Current | Projected | Delta |
#     |--------|--------|-----------|-------|

#     ### 📈 Key Insights
#     - Bullet points

#     ### ✅ Recommendation
#     - Clear next steps
#     """)

#             synthesis_prompt = "\n\n".join(synthesis_prompt_parts)

#             # -----------------------------
#             # LLM CALL
#             # -----------------------------
#             final_response, in_t, out_t = await self._invoke_llm_with_guardrails(synthesis_prompt)

#             if not final_response:
#                 final_response = "⚠️ No response generated."

#             return {
#                 "final_response": final_response,
#                 "input_tokens": in_t,
#                 "output_tokens": out_t,
#                 "agent_interaction_history": [
#                     {"agent": "synthesizer", "output": final_response}
#                 ],
#             }

#         except Exception as e:
#             return {
#                 "error": f"Synthesizer error: {str(e)}",
#                 "final_response": "⚠️ Failed to generate response.",
#                 "agent_interaction_history": [
#                     {"agent": "synthesizer", "error": str(e)}
#                 ],
#             }

#     def _format_sql_results(self, sql_results: dict) -> str:
#         if not sql_results or "error" in sql_results:
#             return "No database results"
#         data = sql_results.get("data", [])
#         if not data:
#             return "Empty result set"
#         return f"{len(data)} rows found. Sample: {json.dumps(data[:3], indent=2)}"

#     def after_sql(self, state: AgentState) -> str:
#         intent = state.get("intent")
#         if intent == "simulate": return "rag"
#         query = state.get("query", "").lower()
#         if any(word in query for word in ["recommend", "predict"]):
#             return "recommend"
#         if any(word in query for word in ["explain", "policy", "best practices", "document"]):
#             return "rag"
#         if any(word in query for word in ["simulate", "what-if", "scenario"]):
#             return "simulation_node"
#         return "synthesize"
    
#     def after_recommendation(self, state: AgentState) -> str:
#         query = state.get("query", "").lower()
#         if any(word in query for word in ["explain", "policy", "best practices", "document"]):
#             return "rag"
#         if any(word in query for word in ["simulate", "what-if", "scenario"]):
#             return "simulation_node"
#         return "synthesize"
    
#     def after_rag(self, state: AgentState) -> str:
#         intent = state.get("intent")
#         query = state.get("query", "").lower()
#         if intent == "simulate" or any(word in query for word in ["simulate", "what-if", "scenario"]):
#             return "simulation_node"
#         return "synthesize"

#     def _apply_redaction(self, text: str) -> str:
#         if not isinstance(text, str) or not text.strip() or not hasattr(self, 'dlp_client') or not self.project_id:
#             return text
#         parent = f"projects/{self.project_id}/locations/global"
#         inspect_config = {"info_types": [{"name": "EMAIL_ADDRESS"}, {"name": "PHONE_NUMBER"}, {"name": "PERSON_NAME"}]}
#         deidentify_config = {"info_type_transformations": {"transformations": [{"primitive_transformation": {"replace_with_info_type_config": {}}}]}}
#         try:
#             response = self.dlp_client.deidentify_content(request={"parent": parent, "deidentify_config": deidentify_config, "inspect_config": inspect_config, "item": {"value": text}})
#             return response.item.value
#         except: return text


#     def _execute_sql(self, query: str) -> dict:
#         clean_query = query.strip()
#         clean_query = re.sub(r"```sql|```", "", clean_query).strip()
#         sql_match = re.search(r"(SELECT|INSERT|UPDATE|DELETE|WITH)\b.*", clean_query, re.IGNORECASE | re.DOTALL)
#         if sql_match: clean_query = sql_match.group(0).rstrip(';') + ';'
#         try:
#             with self.engine.connect() as connection:
#                 result = connection.execute(text(clean_query))
#                 rows = [dict(row) for row in result.mappings()]
#                 return {"data": rows, "count": len(rows)}
#         except Exception as e:
#             return {"error": str(e)}

#     def _get_recommendations(self, context: dict) -> list:
#         return [{"title": "Increase Auto-enrollment", "impact": "High"}]

#     def _extract_user_id(self, query: str) -> str:
#         match = re.search(r"(?:user|participant|id)\s*(\w+)", query, re.IGNORECASE)
#         return match.group(1) if match else None

#     def _load_history_from_db(self, session_id: str, user_id: str, main_session_id: Optional[str] = None) -> list:
#         history = []
#         if session_id == "default": return history
#         try:
#             if main_session_id:
#                 query = text("SELECT rag_query, answer FROM ai_chat_history WHERE session_id = :sid AND user_id = :uid AND main_session_id = :msid AND is_deleted = FALSE ORDER BY created_at ASC LIMIT 5")
#                 params = {"sid": session_id, "uid": user_id, "msid": main_session_id}
#             else:
#                 query = text("SELECT rag_query, answer FROM ai_chat_history WHERE session_id = :sid AND user_id = :uid AND is_deleted = FALSE ORDER BY created_at ASC LIMIT 5")
#                 params = {"sid": session_id, "uid": user_id}
            
#             with self.engine.connect() as conn:
#                 results = conn.execute(query, params)
#                 for row in results:
#                     history.extend([{"role": "user", "content": row[0]}, {"role": "assistant", "content": row[1]}])
#         except: pass
#         return history

#     def _save_interaction_to_db(self, state: Dict[str, Any], session_id: str):
#         if session_id == "default": return
#         try:
#             query = text("""
#                 INSERT INTO ai_chat_history (user_id, session_id, feature, rag_query, input_tokens, output_tokens, answer, main_session_id, created_at) 
#                 VALUES (:uid, :sid, :f, :q, :in_t, :out_t :a, :msid, NOW())
#             """)
#             with self.engine.begin() as conn:
#                 conn.execute(query, {
#                     "uid": state.get("user_id", "anonymous"), 
#                     "sid": session_id, 
#                     "f": "what_if", 
#                     "q": state.get("query"), 
#                     "a": state.get("final_response"), 
#                     "msid": state.get("main_session_id")
#                 })
#         except Exception as e:
#             print(f"Error saving interaction: {e}")

#     def _save_interactions_batch(self, payloads: list):
#         """Saves a batch of chat interactions to the database."""
#         try:
#             query = text("""
#                 INSERT INTO ai_chat_history (
#                     user_id, session_id, feature, rag_query, answer, 
#                     main_session_id, thread_id, chatbot_type, sources, 
#                     simulation_results, interaction_trace, is_deleted, created_at
#                 ) 
#                 VALUES (
#                     :user_id, :thread_id, :api_context, :query, :final_response, 
#                     :main_session_id, :thread_id, :api_context, :sources, 
#                     :simulation_results, :interaction_trace, :is_deleted, NOW()
#                 )
#             """)
#             with self.engine.begin() as conn:
#                 conn.execute(query, payloads)
#         except Exception as e:
#             print(f"Error saving chat batch: {e}")

# orchestrator_instance = LangGraphOrchestrator({})

# @router.websocket("/ws/plan-design-what-if")
# async def websocket_what_if_simulator(websocket: WebSocket):
#     await websocket.accept()
#     try:
#         while True:
#             data = await websocket.receive_text()
#             payload = json.loads(data)
#             query = payload.get("query")
#             thread_id = payload.get("thread_id", "simulation_session")
#             user_id = payload.get("user_id", "anonymous")
#             main_session_id = payload.get("main_session_id")
#             plan_context = payload.get("plan_context", {})

#             history = orchestrator_instance._load_history_from_db(thread_id, user_id, main_session_id)
#             input_data = {
#                 "query": query, "plan_id": "default", "user_id": user_id, "main_session_id": main_session_id,
#                 "plan_context": plan_context, "initial_intent": "simulate",
#                 "agent_interaction_history": history + [{"role": "user", "content": query}]
#             }

#             config = {"configurable": {"thread_id": thread_id}}
            
#             await websocket.send_text(json.dumps({"type": "status", "message": "Analyzing scenario..."}))

#             async for event in orchestrator_instance.app.astream(input_data, config, stream_mode="updates"):
#                 for node_name, output in event.items():
#                     # 1. Update status based on node
#                     status_map = {
#                         "schema_agent": "Introspecting database structure...",
#                         "router": "Planning steps...", "sql_agent": "Fetching plan data...",
#                         "rag_agent": "Reviewing policies...", "simulation_agent": "Calculating impact...",
#                         "synthesizer": "Finalizing synthesis..."
#                     }
#                     if node_name in status_map:
#                         await websocket.send_text(json.dumps({"type": "status", "message": status_map[node_name]}))

#                     # 2. Update history drawer immediately
#                     if "agent_interaction_history" in output:
#                         for step in output["agent_interaction_history"]:
#                             await websocket.send_text(json.dumps({"type": "history_step", "step": step}))

#                     # 3. Stream synthesizer chunks char by char
#                     if node_name == "synthesizer" and "final_response" in output:
#                         full_text = output["final_response"]
#                         # Simulate typing field for smoother UI interaction
#                         for i in range(0, len(full_text), 2): 
#                             chunk = full_text[i:i+2]
#                             await websocket.send_text(json.dumps({"type": "chunk", "data": chunk}))
#                             await asyncio.sleep(0.005)
            
#             # Final data state for chart/persistence
#             final_state = await orchestrator_instance.app.aget_state(config)
#             res = final_state.values
#             if res.get("final_response"):
#                 orchestrator_instance._save_interaction_to_db(res, thread_id)
#                 await websocket.send_text(json.dumps({"type": "final_result", "data": res}))
            
#             await websocket.send_text(json.dumps({"type": "done"}))
#             break

#     except WebSocketDisconnect: pass
#     except Exception as e:
#         await websocket.send_text(json.dumps({"type": "error", "message": str(e)}))
#         await websocket.close()

# ############################################## New Code for simulation #################################################

import os
import asyncio
from typing import TypedDict, Annotated, List, Any, Dict, Optional, Tuple, AsyncGenerator
import re
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
import psycopg2
import operator
from sqlalchemy import create_engine, text
import sqlalchemy
import pg8000
import pandas as pd
import traceback
from fastapi import APIRouter, HTTPException, Depends, WebSocket, WebSocketDisconnect
from pydantic import BaseModel
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy.orm import Session
from google.cloud.sql.connector import Connector, IPTypes
from google.cloud import dlp_v2
import json
import asyncio
import random
import asyncio
import json
from .formula_engine import load_formula_definitions, FormulaRegistry
from .scenario_engine import ScenarioEngine
from fastapi.responses import JSONResponse
from .rag import get_rag_answer
from .schema_manager import get_global_db_schema
from ..model.llm_setup import invoke_llm_json, AI_MODEL
from dotenv import load_dotenv
load_dotenv()


router = APIRouter()

# Define the state structure
class AgentState(TypedDict):
    query: str
    plan_id: str
    user_id: str
    main_session_id: str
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
    db_schema: str
    reasoning_context: str

class LangGraphOrchestrator:
    VALID_ROUTE_KEYS = {"sql", "recommend", "rag", "simulate", "multi"}

    # async def _llm_call_with_retry(self, payload: dict, max_retries: int = 5):
    #     """
    #     Robust retry wrapper for LLM calls with exponential backoff + jitter.
    #     Handles rate limits, transient failures, and gateway errors.
    #     """

    #     base_delay = 1  # seconds

    #     for attempt in range(max_retries):
    #         try:
    #             async with self.llm_semaphore:
    #                 await asyncio.sleep(0.2)  # small smoothing delay
    #                 print(f"🔍 LLM Request Attempt {attempt + 1}:")
    #                 print(f"   Model: {payload.get('model', 'NOT SET')}")
    #                 print(f"   Messages length: {len(payload.get('messages', []))}")
                    
    #                 data = await invoke_llm_json(payload)

    #             # ✅ Handle API gateway returning JSONResponse (error)
    #             if isinstance(data, JSONResponse):
    #                 error_body = json.loads(data.body.decode())
    #                 print(f"❌ Gateway Error Response:")
    #                 print(f"   Status Code: {getattr(data, 'status_code', 'Unknown')}")
    #                 print(f"   Error Body: {json.dumps(error_body, indent=2)}")
                    
    #                 error_msg = str(error_body)

    #                 # Detect retryable errors
    #                 if "rate limit" in error_msg.lower() or "timeout" in error_msg.lower():
    #                     raise Exception(error_msg)
    #                 else:
    #                     # Non-retryable error → fail fast
    #                     return data

    #             return data  # ✅ success

    #         except Exception as e:
    #             err_str = str(e).lower()

    #             is_retryable = any(word in err_str for word in [
    #                 "rate limit",
    #                 "timeout",
    #                 "temporarily unavailable",
    #                 "connection",
    #                 "server error"
    #             ])

    #             if not is_retryable:
    #                 print(f"❌ Non-retryable LLM error: {e}")
    #                 raise

    #             # ✅ Compute exponential backoff with jitter
    #             delay = base_delay * (2 ** attempt)
    #             jitter = random.uniform(0, 0.5)
    #             sleep_time = delay + jitter

    #             print(f"⚠️ Retry {attempt+1}/{max_retries} in {sleep_time:.2f}s due to: {e}")

    #             await asyncio.sleep(sleep_time)

    #     raise Exception("❌ Max retries exceeded for LLM call")

    async def _llm_call_with_retry(self, payload: dict, max_retries: int = 5):
        """
        Robust retry wrapper for LLM calls with exponential backoff + jitter.
        Handles rate limits, transient failures, and gateway errors.
        """
        base_delay = 1  # seconds

        for attempt in range(max_retries):
            try:
                async with self.llm_semaphore:
                    await asyncio.sleep(0.2)
                    print(f"🔍 LLM Request Attempt {attempt + 1}:")
                    print(f"   Model: {payload.get('model', 'NOT SET')}")
                    print(f"   Messages length: {len(payload.get('messages', []))}")
                    
                    data = await invoke_llm_json(payload)
                    
                    # ✅ FIX: Check if data is None first
                    if data is None:
                        print("❌ Gateway returned None")
                        raise Exception("Gateway returned None response")
                    
                    # Handle dict error responses
                    if isinstance(data, dict) and 'error' in data:
                        error_msg = str(data.get('error', 'Unknown error'))
                        print(f"❌ Gateway Error (dict):")
                        print(f"   Error: {error_msg}")
                        print(f"   Full response: {json.dumps(data, indent=2)}")
                        
                        # Check if it's retryable
                        if any(word in error_msg.lower() for word in ["rate limit", "timeout", "temporarily unavailable"]):
                            raise Exception(f"Retryable gateway error: {error_msg}")
                        else:
                            # Convert dict error to JSONResponse for consistent handling
                            return JSONResponse(
                                content=json.dumps(data),
                                status_code=500
                            )

                    # Handle API gateway returning JSONResponse (error)
                    if isinstance(data, JSONResponse):
                        error_body = json.loads(data.body.decode())
                        print(f"❌ Gateway Error Response:")
                        print(f"   Status Code: {getattr(data, 'status_code', 'Unknown')}")
                        print(f"   Error Body: {json.dumps(error_body, indent=2)}")
                        
                        error_msg = str(error_body)

                        # Detect retryable errors
                        if any(word in error_msg.lower() for word in ["rate limit", "timeout", "503", "504"]):
                            raise Exception(f"Retryable error: {error_msg}")
                        else:
                            return data

                    # Success - validate response structure
                    if not isinstance(data, dict) or 'choices' not in data:
                        print(f"❌ Invalid response structure: {type(data)}")
                        print(f"   Response: {data}")
                        raise Exception("Invalid LLM response structure")

                    return data  # ✅ success

            except Exception as e:
                err_str = str(e).lower()

                is_retryable = any(word in err_str for word in [
                    "rate limit",
                    "timeout",
                    "temporarily unavailable",
                    "connection",
                    "server error",
                    "retryable"
                ])

                if not is_retryable:
                    print(f"❌ Non-retryable LLM error: {e}")
                    raise

                # ✅ Compute exponential backoff with jitter
                delay = base_delay * (2 ** attempt)
                jitter = random.uniform(0, 0.5)
                sleep_time = delay + jitter

                print(f"⚠️ Retry {attempt+1}/{max_retries} in {sleep_time:.2f}s due to: {e}")
                await asyncio.sleep(sleep_time)

        raise Exception("❌ Max retries exceeded for LLM call")



    def __init__(self, config):
        self.config = config
        self.project_id = os.getenv("GCP_PROJECT_ID")
        if self.project_id:
            self.dlp_client = dlp_v2.DlpServiceClient()
        
        db_url = os.getenv("DATABASE_URL")
        instance_connection_name = os.getenv("INSTANCE_CONNECTION_NAME")

        if db_url:
            self.engine = create_engine(db_url)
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
            def get_psycopg2_conn():
                return psycopg2.connect(
                    user=os.getenv("DB_USER", "postgres"),
                    password=os.getenv("DB_PASSWORD", ""),
                    host=os.getenv("DB_HOST", "localhost"),
                    port=os.getenv("DB_PORT", "5432"),
                    database=os.getenv("DB_NAME", "postgres")
                )
            self.engine = create_engine("postgresql+psycopg2://", creator=get_psycopg2_conn)

        # ✅ Formula Engine
        self.formula_defs = load_formula_definitions("equations.csv")
        print("\n🔍 FINAL DEP CHECK:")
        # print(self.formula_defs["ADP Spread"])
        self.formula_registry = FormulaRegistry(self.formula_defs)

        # ✅ Scenario Engine
        self.scenario_engine = ScenarioEngine("prompts_reasoning.csv")

        self.llm_semaphore = asyncio.Semaphore(2)
        self.app = self._build_graph()

        # Test AI Gateway
        print(f"\n🔧 Testing AI Gateway Configuration...")
        print(f"   AI_MODEL: {AI_MODEL}")
        
        # Run a quick test
        asyncio.create_task(self._test_gateway())
        
    async def _test_gateway(self):
        """Test the AI gateway with a simple request"""
        try:
            test_payload = {
                "model": AI_MODEL,
                "messages": [{"role": "user", "content": "Respond with 'OK'"}],
                "max_tokens": 10
            }
            
            result = await invoke_llm_json(test_payload)
            
            if isinstance(result, dict) and 'error' in result:
                print(f"❌ Gateway test failed: {result['error']}")
                print(f"   Consider checking AI_MODEL configuration: {AI_MODEL}")
            elif isinstance(result, JSONResponse):
                print(f"❌ Gateway test failed with status: {result.status_code}")
            else:
                print(f"✅ Gateway test successful")
                
        except Exception as e:
            print(f"❌ Gateway test exception: {type(e).__name__}: {str(e)}")


# =============================================
# ✅ GRAPH BUILD (PARALLEL EXECUTION)
# =============================================
    def _build_graph(self):
        workflow = StateGraph(AgentState)

        workflow.add_node("router", self.route_query)
        workflow.add_node("schema_agent", self.schema_agent)
        workflow.add_node("sql_agent", self.sql_agent)
        workflow.add_node("rag_agent", self.rag_agent)
        workflow.add_node("reasoning_agent", self.reasoning_agent)
        workflow.add_node("simulation_agent", self.simulation_agent)
        workflow.add_node("synthesizer", self.synthesize_response)
        
        workflow.set_entry_point("router")

        workflow.add_conditional_edges("router", self.determine_next_agent, {
            "simulate": "schema_agent",
            "sql": "schema_agent",
            "multi": "schema_agent",
            "rag": "rag_agent"
        })

        # ✅ SEQUENTIAL EXECUTION (Prevents Rate Limiting)
        workflow.add_edge("schema_agent", "sql_agent")
        workflow.add_edge("sql_agent", "rag_agent")

        workflow.add_edge("rag_agent", "reasoning_agent")
        workflow.add_edge("reasoning_agent", "simulation_agent")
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
            "main_session_id": state.get("main_session_id"),
            "vector_results": {},
            "recommendations": [],
            "simulation_results": {},
            "plan_context": state.get("plan_context") or {},
            "final_response": "",
            "error": "",
            "initial_intent": None, 
            "api_context": state.get("api_context", "chat"),
            "input_tokens": in_t,
            "output_tokens": out_t,
            "db_schema": "",
            "reasoning_context": ""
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
    
    async def schema_agent(self, state: AgentState) -> AgentState:
        try:
            db_schema = get_global_db_schema()

            print("\n📦 RAW SCHEMA:\n", db_schema)

            # ✅ Strict validation
            if not db_schema:
                raise Exception("Schema is empty")

            if isinstance(db_schema, str) and (
                "synchronized" in db_schema.lower() or
                "not available" in db_schema.lower()
            ):
                raise Exception(f"Schema not ready: {db_schema}")

            return {
                "db_schema": db_schema,
                "agent_interaction_history": [{
                    "agent": "schema_agent",
                    "output": "Database schema introspection successful."
                }]
            }

        except Exception as e:
            print("❌ SCHEMA ERROR:", e)
            return {
                "db_schema": "",
                "error": str(e)
            }
    def _parse_delta(self, val):
        if isinstance(val, (int, float)):
            return float(val) # Already a number, ensure it's float
        if isinstance(val, str):
            val = val.replace("pp", "").replace("%", "").replace("+", "").strip()
            try:
                return float(val) / 100
            except ValueError:
                # Log a warning if parsing fails for a string
                print(f"Warning: Could not parse delta string '{val}' to float. Returning 0.0.")
                return 0.0
        # If val is neither a string nor a number, return 0.0
        return 0.0

    def _load_formulas(self):
        try:
            # Load equations from CSV as requested
            df = pd.read_csv("equations.csv")
            # Convert the dataframe to a text format suitable for LLM context
            return df.to_string(index=False)
        except Exception as e:
            print(f"Warning: Could not load equations.csv ({e}). Using default logic.")
            return "Participation Rate: Participants/Eligible Population; Employer Match: min(Deferral, Cap) * Rate * Salary"

    def _load_few_shots(self):
        try:
            # Load prompts and reasoning examples from CSV as requested
            df = pd.read_csv("prompts_reasoning.csv")
            return df.to_string(index=False)
        except Exception as e:
            print(f"Warning: Could not load prompts_reasoning.csv ({e}). Using default logic.")
            return "Prompt: Raise default 3% to 6% -> Delta Participation: -2pp (Rationale: Higher default friction)."

    async def reasoning_agent(self, state: AgentState) -> AgentState:
        """Selects relevant formulas and few-shot examples based on the query."""
        query = state["query"].lower()
        relevant_logic = []
        
        # ✅ Assemble relevant reasoning context
        if any(kw in query for kw in ["default", "enroll", "match", "escalation", "eligibility"]):
            relevant_logic.append(f"RELEVANT FORMULAS: {json.dumps(self.formula_defs)}")

        return {
            "reasoning_context": "\n".join(relevant_logic),
            "agent_interaction_history": [{"agent": "reasoning_agent", "output": "Reasoning context assembly complete."}]
        }

    def _default_context(self):
        return {
            "Total Employees": 1000,
            "Eligibility Rate": 0.7,
            "Participants": 500,
            "Default Rate": 0.03,
            "Escalation Rate": 0.01,
            "Escalation Cap": 0.1,
            "Years": 1,
            "Match Rate": 0.5,
            "Match Cap": 0.06,
            "Salary": 80000,
            "NHCE Deferrals": [0.05, 0.06, 0.04],
            "HCE Deferrals": [0.07, 0.08]
        }

    async def sql_agent(self, state: AgentState) -> AgentState:
        try:
            query = state.get("query", "")
            schema = state.get("db_schema", "")

            if not schema:
                raise Exception("Missing DB schema")

            payload = {
                "model": AI_MODEL,
                "messages": [{
                    "role": "user",
                    "content": f"""
            You are a World-Class PostgreSQL expert and Data Scientist specializing in Retirement Plan data.

            Return ONLY a valid SQL query.
            No explanation, no formatting, no markdown.

            STRICT RULES:
            - ONLY SELECT or WITH queries allowed
            - NEVER use UPDATE, INSERT, DELETE, ALTER, DROP
            - DO NOT simulate changes in SQL
            - ONLY fetch existing data from database
            - If exact match not found, return closest relevant data

            If exact condition does not exist:
            - Relax filters
            - Return similar plans
            - Prefer broader dataset over empty result

            GOAL:
            Fetch detailed employee and contribution data required for a design simulation.

            REQUIRED COLUMNS:
            - compensation as salary (Numeric)
            - deferral_pct as deferral_rate (Numeric percentage)
            - is_hce (boolean)
            - is_enrolled as is_participant (boolean)

            Join participants with contributions if necessary to get deferral rates.
            Return as many rows as possible for realistic simulation.
            User Query:
            {query}

            Database Schema:
            {schema}
            """
                }]
            }

            data = await self._llm_call_with_retry(payload)

            if isinstance(data, JSONResponse):
                error_body = json.loads(data.body.decode())
                raise Exception(f"LLM Error: {error_body}")

            sql_query = (
                data.get("choices", [{}])[0]
                .get("message", {})
                .get("content", "")
                .strip()
            )

            print("\n✅ TOOL SQL RAW:\n", sql_query)
            if re.search(r"\b(UPDATE|INSERT|DELETE|ALTER|DROP)\b", sql_query, re.IGNORECASE):
                raise Exception(f"❌ Dangerous SQL blocked: {sql_query}")   
            # ✅ ✅ VALIDATE SQL (CRITICAL FIX)
            if not sql_query or not re.search(r"\b(SELECT|WITH)\b", sql_query, re.IGNORECASE):
                raise Exception(f"LLM did not generate valid SQL: {sql_query}")

            results = self._execute_sql(sql_query)

            return {
                "sql_results": results,
                "agent_interaction_history": [{
                    "agent": "sql_agent",
                    "input": query,
                    "output": {
                        "sql": sql_query,
                        "row_count": results.get("count", 0),
                        "data_preview": results.get("data", [])[:3] if "data" in results else "No data"
                    }
                }]
            }

        except Exception as e:
            print("❌ SQL AGENT ERROR:", e)
            return {
                "sql_results": {"error": str(e)},
                "error": str(e)
            }
    
    # async def simulation_agent(self, state: AgentState) -> AgentState:
    #     # TOP of simulation_agent
        
    #     try:
    #         print("\n" + "="*60)
    #         print("🚀 SIMULATION AGENT STARTED")
    #         await asyncio.sleep(1.5)
    #         # -----------------------------
    #         # ✅ Validation
    #         # -----------------------------
    #         if state.get("sql_results", {}).get("error"):
    #             print("⚠️ Proceeding with simulation despite SQL issue")

    #         if not state.get("vector_results", {}).get("answer"):
    #             raise Exception("Simulation stopped: Missing RAG data")

    #         # -----------------------------
    #         # ✅ Inputs
    #         # -----------------------------
    #         query = state["query"]
    #         context = state.get("plan_context")

    #         print(f"📥 QUERY:\n{query}\n")

    #         sql_findings = self._format_sql_results(state.get("sql_results") or {})
    #         rag_findings = state.get("vector_results", {}).get("answer", "No context")

    #         print(f"📊 SQL SUMMARY:\n{sql_findings[:500]}...\n")
    #         print(f"📚 RAG CONTEXT:\n{rag_findings[:500]}...\n")

    #         reasoning_logic = self._load_formulas()
    #         print("🧠 REASONING CONTEXT LOADED\n")

    #         # -----------------------------
    #         # ✅ Context Line
    #         # -----------------------------
    #         context_line = (
    #             f"Current plan: participation {context.get('participation', 'N/A')}%, "
    #             f"avg deferral {context.get('deferral', 'N/A')}%, "
    #             f"total contribution {context.get('totalContribution', 'N/A')}%, "
    #             f"ADP spread {context.get('adpSpread', 'N/A')}, "
    #             f"employer match utilization {context.get('matchUtilization', 'N/A')}%, "
    #             f"~{context.get('eligibleEmployees', 'N/A')} eligible employees, "
    #             f"avg salary ~${context.get('avgSalary', 'N/A')}."
    #             if context and isinstance(context, dict)
    #             else "Using default plan assumptions."
    #         )

    #         # -----------------------------
    #         # ✅ Payload
    #         # -----------------------------
    #         payload = {
    #             "model": AI_MODEL,
    #             "messages": [
    #                 {
    #                     "role": "system",
    #                     "content": "You are a 401(k) plan simulation expert. Be data-driven and structured."
    #                 },
    #                 {
    #                     "role": "user",
    #                     "content": f"""
    # {context_line}

    # SQL DATA:
    # {sql_findings}
    # IMPORTANT:
    # - Do NOT assume database already reflects the change
    # - Use SQL data as CURRENT state (BEFORE)
    # - Apply the user change hypothetically (AFTER)
    # - If no exact match exists, extrapolate based on similar plans
    # RAG CONTEXT:
    # {rag_findings}

    # BUSINESS LOGIC:
    # {reasoning_logic}

    # SCENARIO:
    # "{query}"

    # TASK:
    # Perform a BEFORE vs AFTER simulation.

    # OUTPUT FORMAT (STRICT JSON):
    # {{
    # "summary": "...",
    # "impacts": [...],
    # "trajectory": [...],
    # "assumptions": [...],
    # "recommendation": "..."
    # }}
    # """
    #                 }
    #             ],
    #         }

    #         # -----------------------------
    #         # ✅ LLM CALL
    #         # -----------------------------
    #         print("📡 CALLING LLM...\n")

    #         data = await self._llm_call_with_retry(payload)

    #         # -----------------------------
    #         # ✅ Error Handling
    #         # -----------------------------
    #         if isinstance(data, JSONResponse):
    #             error_body = json.loads(data.body.decode())
    #             print("❌ LLM ERROR:", error_body)
    #             raise Exception(error_body)

    #         print("✅ LLM RESPONSE RECEIVED\n")

    #         # -----------------------------
    #         # ✅ Parse Output
    #         # -----------------------------
    #         content = (
    #             data.get("choices", [{}])[0]
    #             .get("message", {})
    #             .get("content", "")
    #         )

    #         print(f"📝 RAW LLM OUTPUT:\n{content[:500]}...\n")

    #         try:
    #             simulation_results = json.loads(content)
    #             print("✅ JSON PARSED SUCCESSFULLY\n")
    #         except Exception:
    #             print("⚠️ JSON PARSE FAILED, TRYING FALLBACK...\n")
    #             match = re.search(r"\{.*\}", content, re.DOTALL)
    #             simulation_results = json.loads(match.group()) if match else {"error": "Invalid JSON"}
    #             print("✅ FALLBACK PARSE COMPLETE\n")

    #         usage = data.get("usage", {})

    #         print(f"📈 TOKENS USED → input: {usage.get('prompt_tokens', 0)}, output: {usage.get('completion_tokens', 0)}")
    #         print("✅ SIMULATION COMPLETED")
    #         print("="*60 + "\n")

    #         return {
    #             "simulation_results": simulation_results,
    #             "input_tokens": usage.get("prompt_tokens", 0),
    #             "output_tokens": usage.get("completion_tokens", 0),
    #             "agent_interaction_history": [{
    #                 "agent": "simulation_agent",
    #                 "output": simulation_results
    #             }]
    #         }
    # except Exception as e:
    #     print("\n" + "="*60)
    #     print("❌ SIMULATION AGENT ERROR")
    #     print("ERROR:", str(e))
    #     print("="*60 + "\n")

    #     return {
    #         "error": f"Simulation agent error: {str(e)}",
    #         "simulation_results": {"error": str(e)},
    #         "agent_interaction_history": [{
    #             "agent": "simulation_agent",
    #             "error": str(e)
    #         }]
    #     }

    def _build_context_from_sql(self, sql_results: dict) -> dict:
        """
        Convert SQL results into simulation-ready context.
        """

        data = sql_results.get("data", [])

        if not data:
            print("⚠️ No SQL data → falling back to defaults")
            return self._default_context()

        # ✅ Initialize
        total_employees = len(data)
        participants = 0
        total_salary = 0

        nhce_deferrals = []
        hce_deferrals = []

        for row in data:
            salary = row.get("salary", 0) or 0
            deferral = row.get("deferral_rate", 0) or 0
            is_hce = row.get("is_hce", False)
            is_participant = row.get("is_participant", True)

            # Ensure numeric values are floats to prevent "int + str" errors
            # This happens when DB Numeric types are stringified during serialization
            try:
                salary_val = float(salary)
                deferral_val = float(deferral)
            except (ValueError, TypeError):
                salary_val = 0.0
                deferral_val = 0.0

            total_salary += salary_val

            if is_participant:
                participants += 1

            if is_hce:
                hce_deferrals.append(deferral_val)
            else:
                nhce_deferrals.append(deferral_val)

        avg_salary = total_salary / max(total_employees, 1)

        context = {
            "Total Employees": total_employees,
            "Eligibility Rate": 0.7,  # fallback unless DB has it
            "Participants": participants,
            "Default Rate": 0.03,
            "Escalation Rate": 0.01,
            "Escalation Cap": 0.1,
            "Years": 1,
            "Match Rate": 0.5,
            "Match Cap": 0.06,
            "Salary": avg_salary,
            "NHCE Deferrals": nhce_deferrals or [0.04],
            "HCE Deferrals": hce_deferrals or [0.07],
        }

        print("\n✅ BUILT CONTEXT FROM SQL:")
        for k, v in context.items():
            print(f"{k}: {v}")

        return context

    def _apply_scenario_to_context(self, context, scenario):
        if scenario.get("type") != "predefined":
            return context

        prompt = scenario.get("prompt", "").lower()

        # ✅ Auto-escalation
        if "auto-escalation" in prompt:
            context["Escalation Rate"] = 0.01

        # ✅ Match increase
        if "match" in prompt and "100%" in prompt:
            context["Match Rate"] = 1.0

        # ✅ Eligibility
        if "eligibility" in prompt:
            context["Eligibility Rate"] = min(1.0, context.get("Eligibility Rate", 0.7) + 0.1)

        return context

    async def simulation_agent(self, state: AgentState) -> AgentState:
        try:
            print("\n🚀 SIMULATION ENGINE (DETERMINISTIC) STARTED")
            if state.get("sql_results", {}).get("error"):
                print("⚠️ Using default context due to SQL failure")
                base_context = self._default_context()
            else:
                print("DEBUG: Building base context from SQL results.")
                base_context = self._build_context_from_sql(state["sql_results"])
            query = state["query"]

            # ---------------------------------
            # ✅ Extract Scenario
            # ---------------------------------
            print(f"DEBUG: Extracting scenario from query: '{query}'")
            scenario = self._extract_scenario(query)
            print(f"🎯 Scenario Matched: {scenario}")

            # ---------------------------------
            # ✅ Prepare Base Context
            # (TEMP: replace later with SQL-driven)
            # ---------------------------------
            sql_results = state.get("sql_results", {})

            print("DEBUG: Re-building base context for clarity before scenario application.")
            base_context = self._build_context_from_sql(sql_results)

            print(f"DEBUG: Context BEFORE scenario application: {base_context}")
            ctx_before = base_context.copy()
            ctx_after = self._apply_scenario_to_context(base_context.copy(), scenario)
            print(f"DEBUG: Context AFTER scenario application: {ctx_after}")
            # ---------------------------------
            # ✅ Run Simulation Engine
            # ---------------------------------
            from .formula_engine import simulate_metrics
            print(f"DEBUG: Calling simulate_metrics with base_context: {base_context}, scenario: {scenario}")
            trajectory = simulate_metrics(
                self.formula_registry,
                ctx_after,
                scenario,
                years=5
            )

            # ---------------------------------
            # ✅ Override using Scenario CSV (IMPORTANT)
            # ---------------------------------
            if scenario.get("type") == "predefined":
                print("⚡ Applying scenario CSV overrides")

                print(f"DEBUG: Scenario data for overrides: {scenario['data']}")
                scenario_metrics = scenario["data"]["metrics"]

                for metric, values in scenario_metrics.items():
                    print(f"DEBUG: Processing metric for override: {metric}, values: {values}")
                    if "Participation" in metric:
                        delta = self._parse_delta(values["delta"])
                        print(f"DEBUG: Participation delta parsed: {delta} (type: {type(delta)})")
                        for year in trajectory.get("participation", []):
                            print(f"DEBUG: Before update - Participation year: {year['year']}, 'after': {year['after']} (type: {type(year['after'])})")
                            year["after"] += delta
                            print(f"DEBUG: After update - Participation year: {year['year']}, 'after': {year['after']} (type: {type(year['after'])})")
                    if "Deferral" in metric or "Contribution" in metric:
                        delta = self._parse_delta(values["delta"])
                        print(f"DEBUG: Deferral/Contribution delta parsed: {delta} (type: {type(delta)})")
                        for year in trajectory.get("deferral", []):
                            print(f"DEBUG: Before update - Deferral year: {year['year']}, 'after': {year['after']} (type: {type(year['after'])})")
                            year["after"] += delta
                            print(f"DEBUG: After update - Deferral year: {year['year']}, 'after': {year['after']} (type: {type(year['after'])})")

                    # 06JUNE26 <SGK>
                    # if "ADP" in metric:
                    #     delta = self._parse_delta(values["delta"])
                    #     print(f"DEBUG: ADP delta parsed: {delta} (type: {type(delta)})")
                    #     for year in trajectory.get("adp", []):
                    #         print(f"DEBUG: Before update - ADP year: {year['year']}, 'after': {year['after']} (type: {type(year['after'])})")
                    #         year["after"] += delta
                    #         print(f"DEBUG: After update - ADP year: {year['year']}, 'after': {year['after']} (type: {type(year['after'])})")

                    if "Cost" in metric:
                    # if "Cost" in metric or "Budget" in metric:
                        delta_val = values["delta"]
                        delta = self._parse_money(delta_val)
                        print(f"DEBUG: Cost delta_val (raw): {delta_val}")
                        print(f"DEBUG: Cost delta parsed: {delta} (type: {type(delta)})")
                        for year in trajectory.get("cost", []):
                            print(f"DEBUG: Before update - Cost year: {year['year']}, 'after': {year['after']} (type: {type(year['after'])})")
                            year["after"] += delta
                            print(f"DEBUG: After update - Cost year: {year['year']}, 'after': {year['after']} (type: {type(year['after'])})")

            # ---------------------------------
            # ✅ Return Structured Output
            # ---------------------------------
            print("DEBUG: Simulation agent returning results.")
            return {
                "simulation_results": {
                    "trajectory": trajectory,
                    "scenario": scenario
                },
                "agent_interaction_history": [{
                    "agent": "simulation_agent",
                    "output": "Deterministic simulation complete"
                }]
            }

        except Exception as e:
            print("❌ SIMULATION ERROR: An unexpected error occurred during simulation.")
            print(f"Error type: {type(e)}")
            print(f"Error message: {e}")
            print("Traceback:")
            traceback.print_exc()  # This will print the full traceback
            print("❌ SIMULATION ERROR:", e)
            return {
                "error": str(e),
                "simulation_results": {"error": str(e)}
            }

    def _parse_money(self, val):
        print(f"DEBUG: _parse_money received val: {val} (type: {type(val)})")
        if isinstance(val, str):
            original_val_str = val  # Keep original string for logging
            val = original_val_str.replace("$", "").replace(",", "").strip()
            try:
                # Check for 'M' (million) or 'k' (thousand) suffixes
                if "M" in val.upper(): # Use .upper() for case-insensitivity
                    parsed_float = float(val.upper().replace("M", "")) * 1_000_000
                    print(f"DEBUG: _parse_money successfully parsed '{original_val_str}' with 'M' to {parsed_float}")
                    return parsed_float
                if "k" in val.lower(): # Use .lower() for case-insensitivity
                    parsed_float = float(val.lower().replace("k", "")) * 1_000
                    print(f"DEBUG: _parse_money successfully parsed '{original_val_str}' with 'k' to {parsed_float}")
                    return parsed_float
                # If no suffix, try direct conversion
                parsed_float = float(val)
                print(f"DEBUG: _parse_money successfully parsed '{original_val_str}' to {parsed_float}")
                return parsed_float
            except ValueError:
                # Log a warning if parsing fails for a string
                print(f"Warning: Could not parse money string '{val}' to float. Returning 0.0.")
                return 0.0
        elif isinstance(val, (int, float)):
            return float(val) # Already a number, ensure it's float
        # If val is neither a string nor a number, return 0.0
        print(f"Warning: _parse_money received unexpected type for val: {type(val)}. Returning 0.0.")
        return 0.0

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

    # async def synthesize_response(self, state: AgentState) -> AgentState:
    #     try:
            
    #         if state.get("simulation_results", {}).get("error"):
    #             print("⚠️ Skipping synthesizer due to simulation failure")

    #             return {
    #                         "final_response": "⚠️ Simulation failed due to high system load. Please retry in a few seconds.",
    #                         "input_tokens": state.get("input_tokens", 0),
    #                         "output_tokens": state.get("output_tokens", 0),
    #                         "agent_interaction_history": [{"agent": "synthesizer", "skipped": True}]
    #                     }

    #         synthesis_prompt_parts = [
    #             "You are a world-class pension advisor.",
    #             "Respond in markdown, concise, structured, and actionable.",
    #             "In case any data is missing, make your best judgement to respond correctly.",
    #             f"Original Query: {state.get('query', '')}",
    #         ]

    #         # -----------------------------
    #         # SQL
    #         # -----------------------------
    #         if state.get("sql_results") and state["sql_results"].get("data"):
    #             db_text = self._format_sql_results(state["sql_results"])
    #             synthesis_prompt_parts.append(f"Summarize the following database results relevant to the query:\n{db_text}")
    #         elif state.get("sql_results", {}).get("error"):
    #             synthesis_prompt_parts.append(f"Database Error: {state['sql_results']['error']}")

    #         # -----------------------------
    #         # ML recommendations
    #         # -----------------------------
    #         if state.get("recommendations"):
    #             synthesis_prompt_parts.append(
    #                 f"ML Recommendations:\n{json.dumps(state['recommendations'][:3], indent=2)}"
    #             )

    #         # -----------------------------
    #         # RAG
    #         # -----------------------------
    #         if state.get("vector_results", {}).get("answer"):
    #             rag_text = state["vector_results"]["answer"]
    #             synthesis_prompt_parts.append(f"Summarize the following RAG Analysis (grounded in plan documents/policies) to support your recommendation:\n{rag_text}")
    #         elif state.get("vector_results", {}).get("error"):
    #             synthesis_prompt_parts.append(f"RAG Error: {state['vector_results']['error']}")

    #         # -----------------------------
    #         # SIMULATION
    #         # -----------------------------
    #         sim = state.get("simulation_results", {})
    #         scenario_data = sim.get("scenario", {}).get("data", {})

    #         if sim and not sim.get("error") and scenario_data:
    #             synthesis_prompt_parts.append("You MUST include a structured comparison table based on the deterministic simulation results provided.")

    #             synthesis_prompt_parts.append(f"Simulation Summary: {scenario_data.get('summary', 'N/A')}")

    #             metrics = scenario_data.get("metrics", {})
    #             if metrics:
    #                 impact_details = "\n".join([
    #                     f"- {name}: {m.get('current')} → {m.get('projected')} (Delta: {m.get('delta')})"
    #                     for name, m in metrics.items()
    #                 ])
    #                 synthesis_prompt_parts.append(f"Impacts:\n{impact_details}")

    #             if sim.get("trajectory"):
    #                 # Fix: trajectory is a dict, cannot slice. Pass full data to LLM context.
    #                 synthesis_prompt_parts.append(
    #                     f"Projected Trajectory Data:\n{json.dumps(sim['trajectory'])}"
    #                 )
    #         else:
    #             synthesis_prompt_parts.append("⚠️ Simulation unavailable — generate best effort advisory.")

    #         # -----------------------------
    #         # FINAL STRUCTURE ENFORCEMENT
    #         # -----------------------------
    #         synthesis_prompt_parts.append("""
    # STRICT OUTPUT FORMAT:
    # Greetings / A friendly salutation such as "That's a great question, Let me simulate it for you!"
    # ### 📊 Before vs After
    # | Metric | Current | Projected | Delta |
    # |--------|--------|-----------|-------|

    # ### 📈 Key Insights
    # - Bullet points

    # ### ✅ Recommendation
    # - Clear next steps
    # """)

    #         synthesis_prompt = "\n\n".join(synthesis_prompt_parts)

    #         # -----------------------------
    #         # LLM CALL
    #         # -----------------------------
    #         final_response, in_t, out_t = await self._invoke_llm_with_guardrails(synthesis_prompt)

    #         if not final_response:
    #             final_response = "⚠️ No response generated."

    #         return {
    #             "final_response": final_response,
    #             "input_tokens": in_t,
    #             "output_tokens": out_t,
    #             "agent_interaction_history": [
    #                 {"agent": "synthesizer", "output": final_response}
    #             ],
    #         }

    #     except Exception as e:
    #         return {
    #             "error": f"Synthesizer error: {str(e)}",
    #             "final_response": "⚠️ Failed to generate response.",
    #             "agent_interaction_history": [
    #                 {"agent": "synthesizer", "error": str(e)}
    #             ],
    #         }

    async def synthesize_response(self, state: AgentState) -> AgentState:
        try:
            print("Start of synthesize_response")
            # Check if we have simulation results to work with
            sim = state.get("simulation_results", {})
            if state.get("sql_results", {}).get("error") and not sim:
                # If both SQL and simulation failed, provide a basic response
                return {
                    "final_response": self._generate_fallback_response(state),
                    "input_tokens": 0,
                    "output_tokens": 0,
                    "agent_interaction_history": [{"agent": "synthesizer", "fallback": True}]
                }
            
            # Your existing synthesis logic...
            try:
            
                if state.get("simulation_results", {}).get("error"):
                    print("⚠️ Skipping synthesizer due to simulation failure")

                    return {
                                "final_response": "⚠️ Simulation failed due to high system load. Please retry in a few seconds.",
                                "input_tokens": state.get("input_tokens", 0),
                                "output_tokens": state.get("output_tokens", 0),
                                "agent_interaction_history": [{"agent": "synthesizer", "skipped": True}]
                            }

                synthesis_prompt_parts = [
                    "You are a world-class pension advisor.",
                    "Respond in markdown, concise, structured, and actionable.",
                    "In case any data is missing, make your best judgement to respond correctly.",
                    f"Original Query: {state.get('query', '')}",
                ]

                # -----------------------------
                # SQL
                # -----------------------------
                if state.get("sql_results") and state["sql_results"].get("data"):
                    db_text = self._format_sql_results(state["sql_results"])
                    synthesis_prompt_parts.append(f"Summarize the following database results relevant to the query:\n{db_text}")
                elif state.get("sql_results", {}).get("error"):
                    synthesis_prompt_parts.append(f"Database Error: {state['sql_results']['error']}")

                # -----------------------------
                # ML recommendations
                # -----------------------------
                if state.get("recommendations"):
                    synthesis_prompt_parts.append(
                        f"ML Recommendations:\n{json.dumps(state['recommendations'][:3], indent=2)}"
                    )

                # -----------------------------
                # RAG
                # -----------------------------
                if state.get("vector_results", {}).get("answer"):
                    rag_text = state["vector_results"]["answer"]
                    synthesis_prompt_parts.append(f"Summarize the following RAG Analysis (grounded in plan documents/policies) to support your recommendation:\n{rag_text}")
                elif state.get("vector_results", {}).get("error"):
                    synthesis_prompt_parts.append(f"RAG Error: {state['vector_results']['error']}")

                # -----------------------------
                # SIMULATION
                # -----------------------------
                sim = state.get("simulation_results", {})
                scenario_data = sim.get("scenario", {}).get("data", {})

                if sim and not sim.get("error") and scenario_data:
                    synthesis_prompt_parts.append("You MUST include a structured comparison table based on the deterministic simulation results provided.")

                    synthesis_prompt_parts.append(f"Simulation Summary: {scenario_data.get('summary', 'N/A')}")

                    metrics = scenario_data.get("metrics", {})
                    if metrics:
                        impact_details = "\n".join([
                            f"- {name}: {m.get('current')} → {m.get('projected')} (Delta: {m.get('delta')})"
                            for name, m in metrics.items() if "ADP" not in name.upper()
                        ])
                        synthesis_prompt_parts.append(f"Impacts:\n{impact_details}")

                    if sim.get("trajectory"):
                        # Fix: trajectory is a dict, cannot slice. Pass full data to LLM context.
                        synthesis_prompt_parts.append(
                            f"Projected Trajectory Data:\n{json.dumps(sim['trajectory'])}"
                        )
                else:
                    synthesis_prompt_parts.append("⚠️ Simulation unavailable — generate best effort advisory.")

                # -----------------------------
                # FINAL STRUCTURE ENFORCEMENT
                # -----------------------------
                synthesis_prompt_parts.append("""
        STRICT OUTPUT FORMAT:
        Greetings / A friendly salutation such as "That's a great question, Let me simulate it for you!"
        ### 📊 Before vs After
        | Metric | Current | Projected | Delta |
        |--------|--------|-----------|-------|

        ### 📈 Key Insights
        - Bullet points

        ### ✅ Recommendation
        - Clear next steps
        """)

                synthesis_prompt = "\n\n".join(synthesis_prompt_parts)

                # -----------------------------
                # LLM CALL
                # -----------------------------
                final_response, in_t, out_t = await self._invoke_llm_with_guardrails(synthesis_prompt)

                if not final_response:
                    final_response = "⚠️ No response generated."

                return {
                    "final_response": final_response,
                    "input_tokens": in_t,
                    "output_tokens": out_t,
                    "agent_interaction_history": [
                        {"agent": "synthesizer", "output": final_response}
                    ],
                }

            except Exception as e:
                return {
                    "error": f"Synthesizer error: {str(e)}",
                    "final_response": "⚠️ Failed to generate response.",
                    "agent_interaction_history": [
                        {"agent": "synthesizer", "error": str(e)}
                    ],
                }
            
        except Exception as e:
            print(f"❌ Synthesizer error: {e}")
            # Generate a fallback response based on available data
            return {
                "final_response": self._generate_fallback_response(state),
                "input_tokens": 0,
                "output_tokens": 0,
                "agent_interaction_history": [{"agent": "synthesizer", "error": str(e), "fallback": True}]
            }

    def _generate_fallback_response(self, state: AgentState) -> str:
        """Generate a structured response without LLM when gateway fails"""
        query = state.get("query", "")
        sim = state.get("simulation_results", {})
        
        response_parts = [
            f"**Analysis for:** {query}\n",
        ]
        
        # If we have simulation results from the deterministic engine
        if sim and sim.get("scenario"):
            scenario_data = sim["scenario"].get("data", {})
            if scenario_data:
                response_parts.append("### 📊 Simulation Results\n")
                
                # Add metrics table
                if scenario_data.get("metrics"):
                    response_parts.append("| Metric | Current | Projected | Delta |")
                    response_parts.append("|--------|---------|-----------|-------|")
                    for name, values in scenario_data["metrics"].items():
                        current = values.get("current", "N/A")
                        projected = values.get("projected", "N/A")
                        delta = values.get("delta", "N/A")
                        response_parts.append(f"| {name} | {current} | {projected} | {delta} |")
                
                # Add summary
                if scenario_data.get("summary"):
                    response_parts.append(f"\n### 📈 Summary\n{scenario_data['summary']}")
                
                # Add recommendation
                if scenario_data.get("recommendation"):
                    response_parts.append(f"\n### ✅ Recommendation\n{scenario_data['recommendation']}")
        else:
            response_parts.append("\n⚠️ *Note: Detailed analysis temporarily unavailable due to system limitations.*")
        
        return "\n".join(response_parts)


    def _format_sql_results(self, sql_results: dict) -> str:
        if not sql_results or "error" in sql_results:
            return "No database results"
        data = sql_results.get("data", [])
        if not data:
            return "Empty result set"
        
        # Provide a sample of records so the LLM can understand the underlying data as requested
        sample = data[:10]
        return f"Database Records: {len(data)} rows found.\nData Sample (first {len(sample)} rows):\n{json.dumps(sample, indent=2)}"

    def after_sql(self, state: AgentState) -> str:
        intent = state.get("intent")
        query = state.get("query", "").lower()

        # ✅ FIX: do NOT go to RAG first
        if intent == "simulate":
            return "simulation_node"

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

    # async def _invoke_llm_with_guardrails(self, prompt: str) -> Tuple[str, int, int]:
    #     redacted_prompt = self._apply_redaction(prompt)

    #     if len(redacted_prompt) > 100000:  # Example limit
    #         print(f"⚠️ Prompt too long: {len(redacted_prompt)} chars")
    #         redacted_prompt = redacted_prompt[:100000]
    
    #     payload = {
    #         "model": AI_MODEL,  # Use instance variable instead of global
    #         "messages": [{"role": "user", "content": redacted_prompt}],
    #         "temperature": 0.7,  # Add default parameters
    #         "max_tokens": 4096
    #     }
        
    #     # Log payload structure (without content)
    #     print(f"📤 LLM Payload structure: {list(payload.keys())}")
        
    #     # payload = {
    #     #     "model": AI_MODEL,
    #     #     "messages": [{"role": "user", "content": redacted_prompt}]
    #     # }
    #     try:
    #         data = await self._llm_call_with_retry(payload)

    #         if isinstance(data, JSONResponse):
    #             error_body = data.body.decode()
    #             try:
    #                 error_json = json.loads(error_body)
    #                 err = error_json.get("error", "AI Gateway Error")
    #                 detail = error_json.get("detail", "")
    #                 # Handle dictionary errors from gateway
    #                 if isinstance(err, dict):
    #                     err = err.get("message", str(err))
                    
    #                 full_err = f"{err}: {detail}" if detail else err
    #                 return f"LLM Call Failed: {full_err}", 0, 0
    #                 full_err = f"{err}: {json.dumps(detail)}" if detail else str(err)
    #                 return f"LLM Call Failed: {err}: {json.dumps(detail) if detail else ''}", 0, 0
    #             except: 
    #                 return f"LLM Call Failed: {error_body}", 0, 0
    #     except Exception as e:
    #         return f"LLM Call Failed: {str(e)}", 0, 0
            
    #     # Safe extraction from data dictionary
    #     if not isinstance(data, dict):
    #          return "LLM Call Failed: Unexpected response format from gateway", 0, 0
             
    #     content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
    #     usage = data.get("usage", {})
    #     if content: content = self._apply_redaction(content)
    #     return content, usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0)

    async def _invoke_llm_with_guardrails(self, prompt: str) -> Tuple[str, int, int]:
        redacted_prompt = self._apply_redaction(prompt)

        if len(redacted_prompt) > 100000:  # Example limit
            print(f"⚠️ Prompt too long: {len(redacted_prompt)} chars")
            redacted_prompt = redacted_prompt[:100000]

        payload = {
            "model": AI_MODEL,
            "messages": [{"role": "user", "content": redacted_prompt}],
            "temperature": 0.7,
            "max_tokens": 4096
        }
        
        # Log payload structure (without content)
        print(f"📤 LLM Payload structure: {list(payload.keys())}")
        
        try:
            data = await self._llm_call_with_retry(payload)

            if isinstance(data, JSONResponse):
                error_body = data.body.decode()
                try:
                    error_json = json.loads(error_body)
                    err = error_json.get("error", "AI Gateway Error")
                    detail = error_json.get("detail", "")
                    
                    # Handle dictionary errors from gateway
                    if isinstance(err, dict):
                        err = err.get("message", str(err))
                    
                    full_err = f"{err}: {detail}" if detail else err
                    return f"LLM Call Failed: {full_err}", 0, 0
                except: 
                    return f"LLM Call Failed: {error_body}", 0, 0
                    
        except Exception as e:
            return f"LLM Call Failed: {str(e)}", 0, 0
            
        # Safe extraction from data dictionary
        if not isinstance(data, dict):
            return "LLM Call Failed: Unexpected response format from gateway", 0, 0
            
        content = data.get("choices", [{}])[0].get("message", {}).get("content", "")
        usage = data.get("usage", {})
        if content: 
            content = self._apply_redaction(content)
        return content, usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0)

    
    def _serialize_row(self, row: dict) -> dict:
            serialized = {}
            for k, v in row.items():
                if isinstance(v, (str, int, float, bool)) or v is None:
                    serialized[k] = v
                elif hasattr(v, "isoformat"):  # date, datetime
                    serialized[k] = v.isoformat()
                else:
                    try:
                        # Try to handle Decimal or other numeric types that aren't float/int
                        # but can be represented as float for numeric processing.
                        serialized[k] = float(v)
                    except (TypeError, ValueError):
                        serialized[k] = str(v)  # Fallback to string for UUID, etc.
            return serialized

    def _execute_sql(self, query: str) -> dict:
        try:
            # Clean the query of markdown code blocks often returned by LLMs
            clean_query = re.sub(r"```sql\n?|```", "", query).strip()

            if not clean_query or not re.search(r"\b(SELECT|WITH)\b", clean_query, re.IGNORECASE):
                raise Exception(f"Refusing to execute non-SQL query: {clean_query}")

            with self.engine.connect() as conn:
                result = conn.execute(text(clean_query))
                rows = [self._serialize_row(dict(r)) for r in result.mappings()]

                if not rows:
                    return {"error": "Query executed but no data returned"}

                return {"data": rows, "count": len(rows)}

        except Exception as e:
            print("❌ SQL EXEC ERROR:", e)
            return {"error": str(e)}

    def _get_recommendations(self, context: dict) -> list:
        return [{"title": "Increase Auto-enrollment", "impact": "High"}]

    def _extract_scenario(self, query: str):
        match = self.scenario_engine.match_scenario(query)

        if not match or match["confidence"] < 0.3:
            return {
                "type": "unknown",
                "raw_query": query
            }

        return {
            "type": "predefined",
            "prompt": match["matched_prompt"],
            "confidence": match["confidence"],
            "data": match["data"]
        }

    def _extract_user_id(self, query: str) -> str:
        match = re.search(r"(?:user|participant|id)\s*(\w+)", query, re.IGNORECASE)
        return match.group(1) if match else None

    def _load_history_from_db(self, session_id: str, user_id: str, main_session_id: Optional[str] = None) -> list:
        history = []
        if session_id == "default": return history
        try:
            if main_session_id:
                query = text("SELECT rag_query, answer FROM ai_chat_history WHERE session_id = :sid AND user_id = :uid AND main_session_id = :msid AND is_deleted = FALSE ORDER BY created_at ASC LIMIT 5")
                params = {"sid": session_id, "uid": user_id, "msid": main_session_id}
            else:
                query = text("SELECT rag_query, answer FROM ai_chat_history WHERE session_id = :sid AND user_id = :uid AND is_deleted = FALSE ORDER BY created_at ASC LIMIT 5")
                params = {"sid": session_id, "uid": user_id}
            
            with self.engine.connect() as conn:
                results = conn.execute(query, params)
                for row in results:
                    history.extend([{"role": "user", "content": row[0]}, {"role": "assistant", "content": row[1]}])
        except: pass
        return history

    def _save_interaction_to_db(self, state: Dict[str, Any], session_id: str):
        if session_id == "default": return
        try:
            query = text("""
                            INSERT INTO ai_chat_history (
                                user_id, session_id, feature, rag_query, answer,
                                input_tokens, output_tokens,
                                main_session_id, created_at
                            ) 
                            VALUES (
                                :uid, :sid, :f, :q, :a,
                                :input_tokens, :output_tokens,
                                :msid, NOW()
                            )
                        """)
            with self.engine.begin() as conn:
                conn.execute(query, {
                    "uid": state.get("user_id"),
                    "sid": session_id,
                    "f": "what_if",
                    "q": state.get("query"),
                    "a": state.get("final_response"),
                    "input_tokens": state.get("input_tokens", 0),
                    "output_tokens": state.get("output_tokens", 0),
                    "msid": state.get("main_session_id")
                })
        except Exception as e:
            print(f"Error saving interaction: {e}")

    def _save_interactions_batch(self, payloads: list):
        """Saves a batch of chat interactions to the database."""
        try:
            query = text("""
                INSERT INTO ai_chat_history (
                    user_id, session_id, feature, rag_query, answer, 
                    main_session_id, thread_id, chatbot_type, sources, 
                    simulation_results, interaction_trace, is_deleted, created_at, input_tokens, output_tokens
                ) 
                VALUES (
                    :user_id, :thread_id, :api_context, :query, :final_response, 
                    :main_session_id, :thread_id, :api_context, :sources, 
                    :simulation_results, :interaction_trace, :is_deleted, NOW(), 10,10
                )
            """)
            with self.engine.begin() as conn:
                conn.execute(query, payloads)
        except Exception as e:
            print(f"Error saving chat batch: {e}")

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
            user_id = payload.get("user_id", "anonymous")
            main_session_id = payload.get("main_session_id")
            plan_context = payload.get("plan_context", {})

            history = orchestrator_instance._load_history_from_db(thread_id, user_id, main_session_id)
            input_data = {
                "query": query, "plan_id": "default", "user_id": user_id, "main_session_id": main_session_id,
                "plan_context": plan_context, "initial_intent": "simulate",
                "agent_interaction_history": history + [{"role": "user", "content": query}]
            }

            config = {"configurable": {"thread_id": thread_id}}
            
            await websocket.send_text(json.dumps({"type": "status", "message": "Analyzing scenario..."}))

            async for event in orchestrator_instance.app.astream(input_data, config, stream_mode="updates"):
                for node_name, output in event.items():
                    # 1. Update status based on node
                    status_map = {
                        "schema_agent": "Introspecting database structure...",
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
            break

    except WebSocketDisconnect: pass
    except Exception as e:
        await websocket.send_text(json.dumps({"type": "error", "message": str(e)}))
        await websocket.close()