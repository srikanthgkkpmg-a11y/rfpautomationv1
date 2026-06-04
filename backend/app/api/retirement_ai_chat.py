import json
import os
import asyncio
from typing import List, Dict, Any, AsyncGenerator
from pathlib import Path
# from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_google_vertexai import ChatVertexAI
import vertexai
from langchain_core.messages import HumanMessage, SystemMessage, AIMessage
from langchain_core.prompts import ChatPromptTemplate
from .rag import get_rag_answer #, rag_model
from .what_if_sim_agents import orchestrator_instance
from google.cloud import aiplatform


def get_user_id(email: str):
    # Dynamically locate users.json relative to this file's directory (3 levels up to project root)
    file_path = Path(__file__).resolve().parents[2] / "users.json"
    print(f"file_path in Retirement AI::{file_path}")

    with open(file_path) as f:
        users = json.load(f)["users"]

    for user in users:
        if user["email"] == email:
            print("✅ Found user_id:", user["user_id"])
            return {"user_id": user["user_id"]}

    print("❌ User not found for email:", email)
    return {"user_id": None}



async def run_retirement_chat_stream(payload: Dict[str, Any]) -> AsyncGenerator[Dict[str, Any], None]:
    """
    Specialized service for Retirement AI that handles RAG, persona-driven synthesis,
    streaming, and persistence, bypassing the generic graph router.
    """
    try:
        query = payload.get("query", "")
        thread_id = payload.get("thread_id", "default")
        email_id = payload.get("user_id")

        # Resolve user_id with fallback to anonymous
        user_id = "anonymous"
        if email_id and "@" in str(email_id):
            user_lookup = get_user_id(email_id)
            if user_lookup.get("user_id"):
                user_id = user_lookup["user_id"]

        # print("final user_id", user_id)
        plan_id = payload.get("plan_id", "PLAN-2026-0001")
        # print("payload", payload)
        # 0. Initialize the LangChain LLM early to ensure readiness
        plan_id = payload.get("plan_id", "PLAN-2026-0001")

        vertexai.init(project="adv-lighthouse-plnv", location="europe-west1")

        # 0. Initialize the LangChain LLM early to ensure readiness
        model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-pro")
        llm = ChatVertexAI(
            model=model_name,
            # google_api_key=os.getenv("GEMINI_API_KEY"),
            streaming=True,
            temperature=0.7,
            convert_system_message_to_human=True
        )

        # 1. Load history to provide context to the LLM
        history = orchestrator_instance._load_history_from_db(thread_id, user_id)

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

        # 9. Persistence: Save the interaction to the DB
        # Always save even if default, or ensure your frontend passes a unique thread_id
        orchestrator_instance._save_interaction_to_db({
            "user_id": user_id,
            "api_context": "retirement",
            "intent": "rag",
            "query": query,
            "final_response": full_response,
            "input_tokens": input_tokens,
            "output_tokens": llm.get_num_tokens(full_response)
        }, thread_id)

        # 10. Signal completion
        yield {"type": "done"}

    except Exception as e:
        print(f"Retirement AI Chat Service Error: {e}")
        yield {"type": "error", "data": str(e)}