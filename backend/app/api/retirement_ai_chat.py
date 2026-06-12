import json
import os
import asyncio
from typing import List, Dict, Any, AsyncGenerator
from langchain_google_vertexai import ChatVertexAI
from langchain_core.messages import HumanMessage, SystemMessage, AIMessage
from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel
from sqlalchemy import text
import vertexai
from google.cloud import aiplatform

class Message(BaseModel):
    role: str
    content: str
    sources: List[Dict[str, str]] = []
    simulation: Dict[str, Any] | None = None
    history: List[Dict[str, Any]] | None = None

from .rag import get_rag_answer, _rag_model
from .what_if_sim_agents import orchestrator_instance

# Initialize Vertex AI
PROJECT_ID = os.getenv("GCP_PROJECT_ID", "your-project-id")
LOCATION = os.getenv("VERTEX_AI_LOCATION", "us-central1")

# Initialize Vertex AI once at module level
vertexai.init(project=PROJECT_ID, location=LOCATION)

async def run_retirement_chat_stream(payload: Dict[str, Any]) -> AsyncGenerator[Dict[str, Any], None]:
    """
    Specialized service for Retirement AI that handles RAG, persona-driven synthesis,
    streaming, and persistence, bypassing the generic graph router.
    """
    try:
        query = payload.get("query", "")
        thread_id = payload.get("thread_id", "default_thread")
        user_id = payload.get("user_id", "anonymous")
        main_session_id = payload.get("main_session_id", "default_main_session")
        plan_id = payload.get("plan_id", "PLAN-2026-0001")

        if user_id == "anonymous" or not main_session_id:
            print("Warning: Processing request with incomplete session data.")
        
        # 0. Initialize the Vertex AI LLM
        # Use Vertex AI model names (e.g., gemini-1.5-pro-002, gemini-1.5-flash-002)
        model_name = os.getenv("VERTEX_AI_MODEL", "gemini-1.5-pro-002")
        
        # Initialize ChatVertexAI - no API key needed, uses Application Default Credentials
        llm = ChatVertexAI(
            model_name=model_name,
            project=PROJECT_ID,
            location=LOCATION,
            streaming=True,
            temperature=0.7,
            # convert_system_message_to_human=True,
            max_output_tokens=4096,
        )

        # 1. Load history to provide context to the LLM
        history = orchestrator_instance._load_history_from_db(thread_id, user_id, main_session_id)

        # 2. Signal RAG start for UI progress tracking
        yield {"type": "node_start", "node": "rag_agent"}
        
        # 3. Fetch Grounded Context strictly from the RAG engine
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

        # Build a single comprehensive prompt (Vertex AI compatible approach)
        full_prompt = f"{system_prompt}\n\n"

        # Add conversation history
        if history:
            full_prompt += "Previous conversation:\n"
            for m in history[-10:]:  # Limit to last 10 messages
                if m["role"] == "user":
                    full_prompt += f"User: {m['content']}\n"
                elif m["role"] == "assistant":
                    full_prompt += f"Assistant: {m['content']}\n"
            full_prompt += "\n"

        # Add current query
        full_prompt += f"Current question from user: {query}\n\nPlease provide a helpful response following the instructions above."

        # Create a single HumanMessage
        langchain_messages = [HumanMessage(content=full_prompt)]

        # Debug logging
        print(f"Sending {len(langchain_messages)} messages to Vertex AI")
        print(f"Message content length: {len(langchain_messages[0].content)}")

        # 8. Stream tokens from the model
        full_response = ""
        try:
            async for chunk in llm.astream(langchain_messages):
                if chunk.content:
                    # Handle different response formats
                    if isinstance(chunk.content, str):
                        content = chunk.content
                    elif isinstance(chunk.content, list):
                        # Handle list responses from some models
                        content = "".join([
                            part.get("text", "") if isinstance(part, dict) else str(part) 
                            for part in chunk.content
                        ])
                    else:
                        content = str(chunk.content)
                    
                    full_response += content
                    yield {"type": "chunk", "data": content}
        except Exception as stream_error:
            print(f"Streaming error: {stream_error}")
            # Fallback to non-streaming if streaming fails
            try:
                response = await llm.ainvoke(langchain_messages)
                full_response = response.content if response.content else "I apologize, but I couldn't generate a response."
                yield {"type": "chunk", "data": full_response}
            except Exception as fallback_error:
                print(f"Fallback error: {fallback_error}")
                yield {"type": "error", "data": f"Model invocation failed: {str(fallback_error)}"}
                return


        # 9. Signal completion
        yield {"type": "done"}

    except Exception as e:
        print(f"Retirement AI Chat Service Error: {e}")
        import traceback
        traceback.print_exc()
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
