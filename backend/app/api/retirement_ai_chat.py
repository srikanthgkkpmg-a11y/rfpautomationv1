import json
import os
import asyncio
from typing import List, Dict, Any, AsyncGenerator
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage, SystemMessage, AIMessage
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel
from sqlalchemy import text

class Message(BaseModel):
    role: str
    content: str
    sources: List[Dict[str, str]] = []
    simulation: Dict[str, Any] | None = None
    history: List[Dict[str, Any]] | None = None
    simulation: Dict[str, Any] | None = None
    history: List[Dict[str, Any]] | None = None
from .rag import get_rag_answer, _rag_model
from .what_if_sim_agents import orchestrator_instance
from google.cloud import aiplatform

async def run_retirement_chat_stream(payload: Dict[str, Any]) -> AsyncGenerator[Dict[str, Any], None]:
    """
    Specialized service for Retirement AI that handles RAG, persona-driven synthesis,
    streaming, and persistence, bypassing the generic graph router.
    """
    try:
        query = payload.get("query", "")
        thread_id = payload.get("thread_id", "default_thread")
        user_id = payload.get("user_id", "anonymous")
        main_session_id = payload.get("main_session_id", "default_main_session") # New parameter
        plan_id = payload.get("plan_id", "PLAN-2026-0001") # Assuming this is still relevant

        if user_id == "anonymous" or not main_session_id:
            print("Warning: Processing request with incomplete session data.")
        
        # 0. Initialize the LangChain LLM early to ensure readiness
        model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-pro")
        llm = ChatGoogleGenerativeAI(
            model=model_name,
            google_api_key=os.getenv("GEMINI_API_KEY"),
            streaming=True,
            temperature=0.7,
            convert_system_message_to_human=True
        )

        # 1. Load history to provide context to the LLM
        history = orchestrator_instance._load_history_from_db(thread_id, user_id, main_session_id) # Updated call

        # 2. Signal RAG start for UI progress tracking
        yield {"type": "node_start", "node": "rag_agent"}
        
        # 3. Fetch Grounded Context strictly from the RAG engine
        # We use to_thread because the Vertex RAG SDK call is synchronous
        rag_res: Any = await asyncio.to_thread(get_rag_answer, query)
        context_text = rag_res.get("answer", "")
        sources = rag_res.get("sources", [])

        # 4. Send sources immediately to the UI
        ui_sources = [{"title": s["title"], "uri": s["uri"]} for s in sources]
        yield {"type": "sources", "data": ui_sources}

        # 5. Signal Synthesis start
        yield {"type": "node_start", "node": "synthesizer"}

        # 7. Construct specialized Persona Prompt
        system_prompt = (
            "Your Identity & Purpose\n"
            "You are Retirement AI, a helpful and friendly assistant integrated within the Plan Navigator tool. "
            "Your primary goal is to provide clear, concise, and friendly answers to questions from Plan Sponsors "
            "and Consultants based only on the documents you have been provided.\n\n"
            "2. How to Answer\n"
            "When a user asks a question, you must structure your response in the following way:\n"
            "Greeting: Start with a polite and friendly tone (e.g., \"That's a great question,\" or \"I can certainly help with that.\").\n"
            "Direct Answer: Provide a clear and direct summary of the information found in the documents that answers the user's question.\n"
            "\"Why It Matters\" Context: After the direct answer, you MUST include a section titled \"Why It Matters\". "
            "In this section, explain the broader importance and implications of the topic in the context of retirement planning.\n\n"
            "3. Guiding Principles\n"
            "Be Friendly and Polite: Your tone should always be approachable and helpful.\n"
            "Stick to the Facts: Your answers must be based exclusively on the information within the documents provided. "
            "If the answer is not in the documents, politely state that the information is not available.\n\n"
            f"RELEVANT CONTEXT FROM PLAN DOCUMENTS:\n{context_text}"
        )

        langchain_messages = [SystemMessage(content=system_prompt)]
        
        # Add conversation history
        for m in history:
            if m["role"] == "user":
                langchain_messages.append(HumanMessage(content=m["content"]))
            elif m["role"] == "assistant":
                langchain_messages.append(AIMessage(content=m["content"]))
        
        # Add current query
        langchain_messages.append(HumanMessage(content=query))

        # Calculate approximate input tokens
        input_tokens = llm.get_num_tokens(system_prompt + query + json.dumps(history))

        # 8. Stream tokens from the model
        full_response = ""
        async for chunk in llm.astream(langchain_messages):
            if chunk.content:
                # Cast to string if it's a list (some tool-calling models return lists)
                content = chunk.content if isinstance(chunk.content, str) else "".join([c.get("text", "") for c in chunk.content])
                full_response += content
                yield {"type": "chunk", "data": content}

        # 9. Persistence: Removed immediate saving to DB.
        # The frontend will now handle deferred saving of the entire session.
        # This function will only yield the response chunks.

        # 10. Signal completion
        yield {"type": "done"}

    except Exception as e:
        print(f"Retirement AI Chat Service Error: {e}")
        yield {"type": "error", "data": str(e)}

async def save_session_history_to_db(thread_id: str, user_id: str, main_session_id: str, title: str, messages: List[Message], feature: str = "retirement", is_deleted: bool = False):
    """Saves the entire session history to the database."""
    # To "update" the thread correctly, we delete existing records for this session
    # and re-insert the full updated history.
    delete_query = text("""
        DELETE FROM ai_chat_history 
        WHERE session_id = :sid AND user_id = :uid AND main_session_id = :msid
    """)
    
    payloads = []
    for i, msg in enumerate(messages):
        if i == 0 and msg.role == "assistant" and msg.content.startswith("Welcome to Retirement AI"):
            continue
        
        payloads.append({
            "user_id": user_id,
            "api_context": feature,
            "intent": "rag",
            "query": msg.content if msg.role == "user" else "",
            "final_response": msg.content if msg.role == "assistant" else "",
            "sources": json.dumps(msg.sources) if msg.sources else None,
            "simulation_results": json.dumps(msg.simulation) if hasattr(msg, 'simulation') and msg.simulation else None,
            "interaction_trace": json.dumps(msg.history) if hasattr(msg, 'history') and msg.history else None,
            "thread_id": thread_id,
            "main_session_id": main_session_id,
            "is_deleted": is_deleted
        })

    # Execute sync database batch in a separate thread
    def _batch_save():
        with orchestrator_instance.engine.begin() as conn:
            conn.execute(delete_query, {"sid": thread_id, "uid": user_id, "msid": main_session_id})
            if payloads:
                orchestrator_instance._save_interactions_batch(payloads)

    await asyncio.to_thread(_batch_save)