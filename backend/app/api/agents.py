import os
from typing import TypedDict, Annotated, List, Any, Dict, Optional
import re
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
import operator
from sqlalchemy import create_engine, text
import sqlalchemy
import pg8000
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from fastapi.responses import JSONResponse
from google.cloud.sql.connector import Connector, IPTypes
from google.cloud import dlp_v2
import json
from rag import get_rag_answer
from model.llm_setup import invoke_llm_json
from dotenv import load_dotenv
load_dotenv()

router = APIRouter()

# Define the state structure
class AgentState(TypedDict):
    query: str
    plan_id: str  # Required for plan-specific logic
    user_id: str
    messages: Annotated[list, operator.add]
    intent: str # Added to track router's high-level intent across nodes
    sql_results: dict
    recommendations: list
    vector_results: dict
    simulation_results: dict  # New field for simulation output
    plan_context: dict # Added for structured simulation context
    next_agent: str
    final_response: str
    error: str

class LangGraphOrchestrator:
    VALID_ROUTE_KEYS = {"sql", "recommend", "rag", "simulate", "multi"}

    def __init__(self, config):
        self.config = config
        # Initialize DLP Client
        self.project_id = os.getenv("GCP_PROJECT_ID")
        if self.project_id:
            self.dlp_client = dlp_v2.DlpServiceClient()
        else:
            # Log a critical warning or raise an exception if PII protection is mandatory
            print("CRITICAL: GCP_PROJECT_ID not set. DLP guardrails are currently BYPASSED.")

        # Database connection setup (supports Cloud SQL Connector via INSTANCE_CONNECTION_NAME)
        db_url = os.getenv("DATABASE_URL")
        instance_connection_name = os.getenv("INSTANCE_CONNECTION_NAME")

        if db_url:
            # Standard URL connection (local/dev, or any reachable host)
            self.engine = create_engine(db_url)

        elif instance_connection_name:
            # Cloud SQL Python Connector (recommended for Cloud Run/GCP)
            db_user = os.getenv("DB_USER", "postgres")
            db_pass = os.getenv("DB_PASSWORD", "")
            db_name = os.getenv("DB_NAME", "postgres")

            # Choose IP type: PUBLIC if private IP not enabled; PRIVATE if you enable it later
            ip_type = IPTypes.PRIVATE if os.getenv("PRIVATE_IP") else IPTypes.PUBLIC

            # Create the connector once and reuse it
            self.connector = Connector(refresh_strategy="LAZY")

            def getconn() -> pg8000.dbapi.Connection:
                return self.connector.connect(
                    instance_connection_name,   # "project:region:instance"
                    "pg8000",
                    user=db_user,
                    password=db_pass,
                    db=db_name,
                    ip_type=ip_type,
                )

            # SQLAlchemy engine using connector-provided connections (pooling handled by SQLAlchemy)
            self.engine = sqlalchemy.create_engine(
                "postgresql+pg8000://",
                creator=getconn,
                pool_size=int(os.getenv("DB_POOL_SIZE", "5")),
                max_overflow=int(os.getenv("DB_MAX_OVERFLOW", "2")),
                pool_timeout=int(os.getenv("DB_POOL_TIMEOUT", "30")),
                pool_recycle=int(os.getenv("DB_POOL_RECYCLE", "1800")),
            )

        else:
            # Fallback: manual host/port (requires network access + allowlisting if public IP)
            user = os.getenv("DB_USER", "postgres")
            password = os.getenv("DB_PASSWORD", "")
            host = os.getenv("DB_HOST", "localhost")
            port = os.getenv("DB_PORT", "5432")
            dbname = os.getenv("DB_NAME", "postgres")
            db_url = f"postgresql://{user}:{password}@{host}:{port}/{dbname}"
            self.engine = create_engine(db_url)

        # Build the graph
        self.app = self._build_graph()

    def _build_graph(self):
        """Defines the LangGraph workflow and agent connectivity."""
        workflow = StateGraph(AgentState)
        
        # Add Nodes
        workflow.add_node("router", self.route_query)
        workflow.add_node("sql_agent", self.sql_agent)
        workflow.add_node("recommendation_agent", self.recommendation_agent)
        workflow.add_node("rag_agent", self.rag_agent)
        workflow.add_node("simulation_agent", self.simulation_agent)
        workflow.add_node("synthesizer", self.synthesize_response)
        
        # Define Edge Logic
        workflow.set_entry_point("router")
        
        # Router determines the first step
        workflow.add_conditional_edges(
            "router",
            self.determine_next_agent,
            {
                "sql": "sql_agent",
                "recommend": "recommendation_agent",
                "rag": "rag_agent",
                "simulate": "simulation_agent",
                "multi": "sql_agent"  # Start with SQL for complex multi-agent queries
            }
        )
        
        # Sequential/Conditional transitions between specialized agents
        workflow.add_conditional_edges("sql_agent", self.after_sql)
        workflow.add_conditional_edges("recommendation_agent", self.after_recommendation)
        
        # Specialized agents always output to the synthesizer
        workflow.add_edge("rag_agent", "synthesizer")
        workflow.add_edge("simulation_agent", "synthesizer")
        
        # Synthesizer provides the final answer
        workflow.add_edge("synthesizer", END)
        
        # Compile with memory checkpointer
        memory = MemorySaver()
        return workflow.compile(checkpointer=memory)

    async def route_query(self, state: AgentState) -> AgentState:
        """Analyze query and determine routing - enhanced for RAG"""
        query = state["query"]
        
        # Use LLM to analyze query intent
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
        
        response = await self._invoke_llm_with_guardrails(analysis_prompt)
        intent = self._normalize_route_intent(response)
        
        print(f"Routing intent: {intent}")
        
        # Initialize optional state fields to avoid attribute errors in later nodes
        update = {
            "messages": [f"Query analyzed. Intent: {intent}"], 
            "next_agent": intent, 
            "intent": intent,
            "sql_results": {},
            "vector_results": {},
            "recommendations": [],
            "simulation_results": {},
            "plan_context": state.get("plan_context") or {},
            "final_response": "",
            "error": ""
        }
        
        # Extract user_id if mentioned
        if "user" in query.lower():
            user_id = self._extract_user_id(query)
            if user_id:
                update["user_id"] = user_id
        
        return update
    
    def determine_next_agent(self, state: AgentState) -> str:
        """Determine which agent to run based on router analysis"""
        next_agent = state.get("next_agent", "sql")
        if next_agent not in self.VALID_ROUTE_KEYS:
            return "sql"
        return next_agent

    def _normalize_route_intent(self, raw_intent: str) -> str:
        """Coerce LLM routing output to one of the graph's valid branch keys."""
        normalized = raw_intent.strip().lower()
        if normalized in self.VALID_ROUTE_KEYS:
            return normalized

        match = re.search(r"\b(sql|recommend|rag|simulate|multi)\b", normalized)
        if match:
            return match.group(1)

        return "rag" # Default to RAG for general questions
    
    async def sql_agent(self, state: AgentState) -> AgentState:
        """Executes SQL queries against the database."""
        try:
            query = state["query"]
            
            # Generate SQL query using LLM
            sql_prompt = f"""
            Generate a PostgreSQL query to answer this request: {query}
            Ignore the columns if it has redacted from the Guardrail.
            
            Available Schema:
            - plans (plan_id, name, sponsor_id, plan_type)
            - sponsors (id, industry)
            - participants (id, plan_id, compensation, status, birth_date, hire_date)
            - participant_balances (participant_id, balance_amount, as_of_date)
            - contributions (participant_id, amount, contribution_date, type)
            - investment_options (plan_id, option_name, asset_class)
            
            Instructions:
            - Use explicit JOINs when data spans tables (e.g., plans and participants join on plan_id).
            - For "401(k)" plan types, filter using plans.plan_type = '401(k)'.
            - Return ONLY the raw SQL query. Do not include markdown fences or explanation.
            """
            
            sql_query = await self._invoke_llm_with_guardrails(sql_prompt)

            print(f"Generated SQL: {sql_query}")
            
            # Execute query
            results = self._execute_sql(sql_query)
            
            update = {
                "sql_results": results,
                "messages": [f"SQL executed: {sql_query}"]
            }
            
            # Determine if we need recommendation agent (only if not already in a multi-flow baton)
            if state.get("intent") != "multi" and any(word in query.lower() for word in ["recommend", "predict"]) and results.get("data"):
                update["next_agent"] = "recommend"
            else:
                update["next_agent"] = "synthesize"
            
            return update
                
        except Exception as e:
            return {"error": str(e), "next_agent": "synthesize", "messages": [f"SQL Error: {str(e)}"]}
    
    async def recommendation_agent(self, state: AgentState) -> AgentState:
        """Generates ML-based recommendations."""
        try:
            # Use SQL results if available
            context = {
                "user_id": state.get("user_id"),
                "sql_data": state.get("sql_results", {})
            }
            
            recommendations = self._get_recommendations(context)
            
            update = {
                "recommendations": recommendations,
                "messages": ["ML recommendations generated"]
            }
            
            # Check if we need vector search (only if not already in a multi-flow baton)
            if state.get("intent") != "multi" and "similar" in state["query"].lower():
                update["next_agent"] = "simulate"
            else:
                update["next_agent"] = "synthesize"
            
            return update
                
        except Exception as e:
            return {"error": str(e), "next_agent": "synthesize", "messages": ["ML recommendation failure"]}
    
    async def simulation_agent(self, state: AgentState) -> AgentState:
        """Generates LLM simulations based on the query and plan context."""
        # This logic was previously in the old simulator_agent, now moved to a dedicated simulation_agent
        try:
            plan_id = state["plan_id"]
            query = state["query"]
            context = state.get("plan_context")

            # Gather findings from previous steps (SQL and RAG) for a comprehensive simulation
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
                "Simulate the impact across the four key dimensions below. Be realistic - cite the directional logic in the rationale."
            )

            payload = {
                "messages": [
                    {
                        "role": "system",
                        "content": "You are a 401(k) plan design simulator. You estimate the directional and quantitative impact of plan design changes on participation, deferral, ADP test results, and total annual employer cost.",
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
            
            # Safety check: if helper returns a JSONResponse instead of a dict, it's an error
            if isinstance(data, JSONResponse):
                print(f"LLM Error in simulation: {data.body}")
                return {"error": "AI Gateway returned an error", "messages": state["messages"] + ["Simulation failed."]}

            tool_call = (((data.get("choices") or [{}])[0]).get("message") or {}).get("tool_calls") or []
            simulation_results = json.loads(tool_call[0]["function"]["arguments"]) if tool_call else {"error": "No simulation returned"}

            return {
                "simulation_results": simulation_results,
                "messages": [f"Simulation generated for plan {plan_id}."]
            
            }

        except Exception as e:
            return {
                "error": f"Simulation agent error: {str(e)}",
                "messages": [f"Error in simulation agent: {str(e)}"]
            }
    
    async def rag_agent(self, state: AgentState) -> AgentState:
        """Performs RAG search and generates comprehensive answers."""
        try:
            query = state["query"]
            
            # Enhance query with context from previous agents if available
            enhanced_query = self._enhance_query_with_context(state)
            
            # Use RAG helper from api/rag.py
            rag_result = get_rag_answer(enhanced_query)
            
            # Extract relevant information for state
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
                "messages": [f"RAG search completed with {vector_results['num_sources']} sources."]
            }
            
        except Exception as e:
            return {
                "error": f"RAG agent error: {str(e)}",
                "vector_results": {},
                "messages": [f"Error in RAG agent: {str(e)}"]
            }

    def _enhance_query_with_context(self, state: AgentState) -> str:
        """Enhance the query with context from previous agents"""
        query = state["query"]
        
        # Add context from SQL results if available
        sql_data = (state.get("sql_results") or {}).get("data")
        if sql_data:
            query += f"\n\nAdditional context from database: {json.dumps(sql_data[:3])}"
        
        # Add context from recommendations if available
        recs = state.get("recommendations")
        if recs:
            query += f"\n\nML recommendations: {recs[:3]}"
        
        return query
    async def synthesize_response(self, state: AgentState) -> AgentState:
        """Synthesize final response from all agent outputs including RAG and Simulation."""
        
        synthesis_prompt_parts = [
            f"Original Query: {state['query']}"
        ]

        if state.get("sql_results") and state["sql_results"].get("data"):
            synthesis_prompt_parts.append(f"Database Results: {self._format_sql_results(state['sql_results'])}")
        elif state.get("sql_results") and state["sql_results"].get("error"):
            synthesis_prompt_parts.append(f"Database Error: {state['sql_results']['error']}")

        if state.get("recommendations"):
            synthesis_prompt_parts.append(f"ML Recommendations: {json.dumps(state['recommendations'], indent=2)}")

        # Check for vector_results (from rag_agent)
        if state.get("vector_results") and state["vector_results"].get("answer"):
            synthesis_prompt_parts.append(f"RAG Analysis: {state['vector_results']['answer']}")
            if state["vector_results"].get("sources"):
                synthesis_prompt_parts.append(f"RAG Sources Used: {len(state['vector_results']['sources'])} documents")
        elif state.get("vector_results") and state["vector_results"].get("error"):
            synthesis_prompt_parts.append(f"RAG Error: {state['vector_results']['error']}")
        
        # Check for simulation_results (from simulation_agent)
        if state.get("simulation_results"):
            simulation_output = state["simulation_results"]
            # Assuming simulation_results is already a dict with summary, impacts, etc.
            synthesis_prompt_parts.append(f"Simulation Summary: {simulation_output.get('summary', 'N/A')}")
            if simulation_output.get('impacts'):
                impact_details = "\n".join([
                    f"- {imp.get('metric')}: Current {imp.get('currentValue')}, Projected {imp.get('projectedValue')} ({imp.get('delta')}, {imp.get('direction')})"
                    for imp in simulation_output['impacts']
                ])
                synthesis_prompt_parts.append(f"Simulation Impacts:\n{impact_details}")
            if simulation_output.get('sources'):
                synthesis_prompt_parts.append(f"Simulation Sources: {len(simulation_output.get('sources', []))} documents")
        elif state.get("error"): # General error from any agent
            synthesis_prompt_parts.append(f"Processing Error: {state['error']}")
        
        synthesis_prompt = "Combine these results into a comprehensive, coherent, and helpful response:\n\n" + "\n\n".join(synthesis_prompt_parts)
        
        final_response = await self._invoke_llm_with_guardrails(synthesis_prompt)
        return {"final_response": final_response}

    def _format_sql_results(self, sql_results: dict) -> str:
        """Format SQL results for synthesis"""
        if not sql_results or "error" in sql_results:
            return "No database results"
        
        data = sql_results.get("data", [])
        if not data:
            return "Empty result set"
        
        # Show first few rows
        return f"{len(data)} rows found. Sample: {json.dumps(data[:3], indent=2)}"

    
    def after_sql(self, state: AgentState) -> str:
        """Determine next step after SQL agent"""
        # If the query was 'multi', we might need to go to other agents
        if state.get("intent") == "multi":
            # Example: if multi, and we have SQL results, check if RAG or recommend is also needed
            # This logic can be more sophisticated based on initial query analysis
            if any(word in state["query"].lower() for word in ["recommend", "predict"]):
                return "recommend"
            elif any(word in state["query"].lower() for word in ["explain", "policy", "best practices"]):
                return "rag"
            elif any(word in state["query"].lower() for word in ["simulate", "what-if", "scenario"]):
                return "simulate"
            else:
                return "synthesize"
        return state.get("next_agent", "synthesize") # Default to synthesize if no specific next agent is set
    
    def after_recommendation(self, state: AgentState) -> str:
        """Determine next step after recommendation agent"""
        # If the query was 'multi', we might need to go to other agents
        if state.get("intent") == "multi":
            # Example: if multi, and we have recommendations, check if RAG or simulate is also needed
            if any(word in state["query"].lower() for word in ["explain", "policy", "best practices"]):
                return "rag"
            elif any(word in state["query"].lower() for word in ["simulate", "what-if", "scenario"]):
                return "simulate"
            else:
                return "synthesize"
        return state.get("next_agent", "synthesize") # Default to synthesize if no specific next agent is set
    
    def after_rag(self, state: AgentState) -> str:
        """Determine next step after RAG agent"""
        # If the original intent was multi, check if we still need a simulation
        if state.get("intent") == "multi":
            if any(word in state["query"].lower() for word in ["simulate", "what-if", "scenario"]):
                return "simulate"
        return "synthesize"

    def _apply_redaction(self, text: str) -> str:
        """Redact PII from text using Google Cloud DLP."""
        if not isinstance(text, str) or not text.strip():
            return text

        if not hasattr(self, 'dlp_client') or not self.project_id:
            return text

        parent = f"projects/{self.project_id}/locations/global"
        
        # Configure the types of info to detect
        info_types = [{"name": "EMAIL_ADDRESS"}, {"name": "PHONE_NUMBER"}, {"name": "PERSON_NAME"}]#, {"name": "DATE_OF_BIRTH"}]
        
        inspect_config = {"info_types": info_types}
        
        # Configure the de-identification transformation (replacement)
        deidentify_config = {
            "info_type_transformations": {
                "transformations": [
                    {
                        "primitive_transformation": {
                            "replace_with_info_type_config": {}
                        }
                    }
                ]
            }
        }
        
        try:
            response = self.dlp_client.deidentify_content(
                request={
                    "parent": parent,
                    "deidentify_config": deidentify_config,
                    "inspect_config": inspect_config,
                    "item": {"value": text},
                }
            )
            return response.item.value
        except Exception as e:
            print(f"DLP Redaction failed: {e}")
            return text

    async def _invoke_llm_with_guardrails(self, prompt: str) -> str:
        """Invoke LLM with redaction guardrails on input and output."""
        redacted_prompt = self._apply_redaction(prompt)
        
        payload = {
            "messages": [{"role": "user", "content": redacted_prompt}]
        }
        
        try:
            data = await invoke_llm_json(payload)
            if isinstance(data, JSONResponse):
                return "Error calling AI gateway."
        except Exception as e:
            print(f"CRITICAL: Gemini Invocation failed. Ensure GEMINI_API_KEY is valid and stripped of whitespace. Error: {e}")
            return "Error calling AI gateway."
            
        content = (data.get("choices", [{}])[0].get("message", {}).get("content", ""))
        if content:
            content = self._apply_redaction(content)
        return content

    # Tool implementations
    def _execute_sql(self, query: str) -> dict:
        """Execute SQL query against PostgreSQL"""
        # Improved extraction: strip markdown and conversational text
        clean_query = query.strip()
        clean_query = re.sub(r"```sql|```", "", clean_query).strip()
        
        # Isolate the core query keywords if the model included preamble text
        sql_match = re.search(r"(SELECT|INSERT|UPDATE|DELETE|WITH)\b.*", clean_query, re.IGNORECASE | re.DOTALL)
        if sql_match:
            clean_query = sql_match.group(0).rstrip(';') + ';'
        
        try:
            with self.engine.connect() as connection:
                result = connection.execute(text(clean_query))
                # Convert ResultProxy to list of dicts using mappings()
                rows = [dict(row) for row in result.mappings()]
                return {"data": rows, "count": len(rows)}
        except Exception as e:
            return {"error": str(e), "query": clean_query}
    
    def _get_recommendations(self, context: dict) -> list:
        """Get ML-based recommendations"""
        # Implementation here
        pass
    def _extract_user_id(self, query: str) -> str:
        """Extract user ID from query"""
        # Implementation here
        pass
    
    async def process_query(self, query: str, plan_id: str, plan_context: dict = None, thread_id: str = "default"):
        """Process a query through the graph"""
        # Minimal input allowing LangGraph to merge with historical state from the checkpointer
        input_data = {
            "query": query,
            "plan_id": plan_id,
            "plan_context": plan_context,
            "messages": [{"role": "user", "content": query}]
        }
        
        # Run the graph with conversation memory using the correct thread_id
        config = {"configurable": {"thread_id": thread_id}}
        result = await self.app.ainvoke(input_data, config)
        
        return result

# --- API Integration ---

class ChatMessage(BaseModel):
    role: str
    content: str

class WhatIfRequest(BaseModel):
    scenario: str
    planContext: Optional[Dict[str, Any]] = None

class ChatRequest(BaseModel):
    query: Optional[str] = None
    plan_id: Optional[str] = None
    messages: Optional[List[ChatMessage]] = None
    thread_id: Optional[str] = "default"

class ExplainRequest(BaseModel):
    test: Dict[str, Any]

class ForecastRequest(BaseModel):
    test: Dict[str, Any]

# Initialize a global orchestrator instance
# In production, you might want to use a dependency injection pattern
orchestrator_instance = LangGraphOrchestrator({})

@router.post("/retirementiq-chat")
async def chat_endpoint(request: ChatRequest):
    """Orchestrated chat endpoint using LangGraph."""
    try:
        query = request.query
        if not query and request.messages:
            user_messages = [m for m in request.messages if m.role == "user"]
            if user_messages:
                query = user_messages[-1].content
        
        if not query:
            raise HTTPException(status_code=400, detail="No query provided")

        result = await orchestrator_instance.process_query(
            query=query,
            plan_id=request.plan_id or "default",
            thread_id=request.thread_id or "default"
        )
        return {
            "response": result.get("final_response"),
            "simulation": result.get("simulation_results"),
            "history": result.get("messages")
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# Advanced LangGraph with parallel execution
class AdvancedLangGraphOrchestrator(LangGraphOrchestrator):
    pass