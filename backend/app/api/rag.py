# from __future__ import annotations

# from typing import Any

# from fastapi import APIRouter, HTTPException
# from pydantic import BaseModel

# # Router for inclusion in main.py
# router = APIRouter()

# PROJECT_ID = "adv-lighthouse-plnv"
# LOCATION = "europe-west1"
# # CORPUS_ID = "7991637538768945152"
# CORPUS_ID = "8207810320882728960"
# CORPUS_RESOURCE_NAME = f"projects/{PROJECT_ID}/locations/{LOCATION}/ragCorpora/{CORPUS_ID}"

# # Lazily initialised — only created on first request so the server starts
# # even if google-cloud-aiplatform is not yet installed / needs upgrading.
# _rag_model: Any = None


# def _get_model() -> Any:
#     global _rag_model
#     if _rag_model is not None:
#         return _rag_model

#     try:
#         import vertexai
#         from vertexai import rag
#         from vertexai.generative_models import GenerativeModel, Tool
#     except ImportError as exc:
#         raise RuntimeError(
#             "google-cloud-aiplatform>=1.62.0 is required for the RAG endpoint. "
#             "Run: pip install --upgrade 'google-cloud-aiplatform>=1.62.0'"
#         ) from exc

#     vertexai.init(project=PROJECT_ID, location=LOCATION)

#     rag_corpus = rag.get_corpus(name=CORPUS_RESOURCE_NAME)

#     rag_retrieval_config = rag.RagRetrievalConfig(
#         top_k=3,
#         filter=rag.Filter(vector_distance_threshold=0.5),
#     )

#     rag_retrieval_tool = Tool.from_retrieval(
#         retrieval=rag.Retrieval(
#             source=rag.VertexRagStore(
#                 rag_resources=[rag.RagResource(rag_corpus=rag_corpus.name)],
#                 rag_retrieval_config=rag_retrieval_config,
#             ),
#         )
#     )

#     system_instruction = (
#         "You are retrieval-grounded. Use only the content retrieved from the RAG store (the 'nodes'). "
#         "Do not use external knowledge or make assumptions. "
#         "If the retrieved context does not contain the answer, reply exactly: Document not found."
#     )

#     _rag_model = GenerativeModel(
#         model_name="gemini-2.5-pro",
#         tools=[rag_retrieval_tool],
#         system_instruction=system_instruction,
#     )
#     return _rag_model


# class RagQueryRequest(BaseModel):
#     question: str


# def get_rag_answer(question: str) -> dict[str, Any]:
#     model = _get_model()
#     prompt = (
#         f"Answer strictly from the retrieved nodes. If not found, reply exactly: Document not found.\n\n"
#         f"Question: {question}"
#     )
#     response = model.generate_content(prompt)

#     answer = response.text
#     sources: list[dict[str, str]] = []

#     if response.candidates and response.candidates[0].grounding_metadata:
#         metadata = response.candidates[0].grounding_metadata
#         grounding_chunks = getattr(metadata, "grounding_chunks", [])
#         for chunk in grounding_chunks:
#             retrieved_context = getattr(chunk, "retrieved_context", None)
#             if retrieved_context:
#                 source_info = {
#                     "title": getattr(retrieved_context, "title", "Unknown Document"),
#                     "uri": getattr(retrieved_context, "uri", ""),
#                 }
#                 if source_info not in sources:
#                     sources.append(source_info)

#     return {"answer": answer, "sources": sources}


# @router.post("/query")
# async def query_rag(request: RagQueryRequest) -> dict[str, Any]:
#     """API endpoint to answer questions grounded in the RAG corpus."""
#     try:
#         return get_rag_answer(request.question)
#     except RuntimeError as exc:
#         raise HTTPException(status_code=503, detail=str(exc))
#     except Exception as exc:
#         raise HTTPException(status_code=500, detail=str(exc))




from __future__ import annotations
from typing import Any, Dict, AsyncGenerator
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from fastapi.responses import StreamingResponse
import asyncio
import json
from ..db.db import SessionLocal, engine

# Router for inclusion in main.py

router = APIRouter()
PROJECT_ID = "adv-lighthouse-plnv"
LOCATION = "europe-west1" ##0604
CORPUS_ID = "8207810320882728960" ##0604
CORPUS_RESOURCE_NAME = f"projects/{PROJECT_ID}/locations/{LOCATION}/ragCorpora/{CORPUS_ID}"
import vertexai
vertexai.init(project=PROJECT_ID, location=LOCATION)


_rag_model: Any = None

def _get_model() -> Any:
    global _rag_model
    if _rag_model is not None:
        return _rag_model

    try:
        import vertexai
        from vertexai import rag
        from vertexai.generative_models import GenerativeModel, Tool
    except ImportError as exc:
        raise RuntimeError(
            "google-cloud-aiplatform>=1.62.0 is required for the RAG endpoint. "
            "Run: pip install --upgrade 'google-cloud-aiplatform>=1.62.0'"
        ) from exc

    vertexai.init(project=PROJECT_ID, location=LOCATION)

    rag_corpus = rag.get_corpus(name=CORPUS_RESOURCE_NAME)

    rag_retrieval_config = rag.RagRetrievalConfig(
        top_k=3,
        filter=rag.Filter(vector_distance_threshold=0.5),
    )

    rag_retrieval_tool = Tool.from_retrieval(
        retrieval=rag.Retrieval(
            source=rag.VertexRagStore(
                rag_resources=[rag.RagResource(rag_corpus=rag_corpus.name)],
                rag_retrieval_config=rag_retrieval_config,
            ),
        )
    )

    system_instruction = (
        "You are retrieval-grounded. Use only the content retrieved from the RAG store (the 'nodes'). "
        "Do not use external knowledge or make assumptions. "
        "If the retrieved context does not contain the answer, reply exactly: Document not found."
    )

    # Re-initialize for model in us-central1 where Gemini is available
    vertexai.init(project=PROJECT_ID, location="us-central1")

    try:
        _rag_model = GenerativeModel(
            model_name="gemini-2.5-pro",
            tools=[rag_retrieval_tool],
            system_instruction=system_instruction,
        )
        print("✅ Successfully initialized Gemini model in us-central1")
    except Exception as e:
        print(f"❌ Failed with gemini-2.5-pro: {e}")
        # Try older model
        _rag_model = GenerativeModel(
            model_name="gemini-1.0-pro",
            tools=[rag_retrieval_tool],
            system_instruction=system_instruction,
        )
        print("✅ Using gemini-1.0-pro as fallback")
    
    return _rag_model


class RagQueryRequest(BaseModel):
    question: str
    user_id: str
    session_id: str
    feature_name: str


def get_rag_answer(question: str) -> dict[str, Any]:
    model = _get_model()
    prompt = (
        f"Answer strictly from the retrieved nodes. If not found, reply exactly: Document not found.\n\n"
        f"Question: {question}"
    )
    response = model.generate_content(prompt)

    answer = response.text
    sources: list[dict[str, str]] = []

    if response.candidates and response.candidates[0].grounding_metadata:
        metadata = response.candidates[0].grounding_metadata
        grounding_chunks = getattr(metadata, "grounding_chunks", [])
        for chunk in grounding_chunks:
            retrieved_context = getattr(chunk, "retrieved_context", None)
            if retrieved_context:
                source_info = {
                    "title": getattr(retrieved_context, "title", "Unknown Document"),
                    "uri": getattr(retrieved_context, "uri", ""),
                }
                if source_info not in sources:
                    sources.append(source_info)

    return {"answer": answer, "sources": sources}


@router.post("/query")
async def query_rag(request: RagQueryRequest) -> StreamingResponse:
    """API endpoint to answer questions grounded in the RAG corpus."""
    try:
        # NEW: pass user_id and session_id so we can log on the final chunk
        return stream_endpoint(
            query=request.question,
            user_id=request.user_id,
            session_id=request.session_id,
            feature_name=request.feature_name,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))



async def stream_rag_answer(
    rag_query: str,
    user_id: str,
    session_id: str,
    feature_name: str
) -> AsyncGenerator[Dict[str, Any], None]:

    """Streaming RAG response generator."""
    model = _get_model()

    formatted_query = (
        "Answer strictly from the retrieved nodes. If not found, reply exactly: Document not found.\n\n"
        f"Question: {rag_query}"
    )

    full_answer = ""
    sources: list[dict[str, str]] = []
    input_tokens = 0
    output_tokens = 0

    loop = asyncio.get_event_loop()
    queue: asyncio.Queue = asyncio.Queue()

    def _produce():
        try:
            for chunk in model.generate_content(formatted_query, stream=True):
                loop.call_soon_threadsafe(queue.put_nowait, chunk)
        finally:
            loop.call_soon_threadsafe(queue.put_nowait, None)  # sentinel

    loop.run_in_executor(None, _produce)

    while True:
        chunk = await queue.get()
        if chunk is None:
            break

        try:
            chunk_text = chunk.text
        except (ValueError, AttributeError):
            chunk_text = ""

        if chunk_text:
            full_answer += chunk_text
            yield {"type": "chunk", "data": chunk_text}
            await asyncio.sleep(0)

        if hasattr(chunk, "candidates") and chunk.candidates:
            candidate = chunk.candidates[0]
            metadata = getattr(candidate, "grounding_metadata", None)
            if metadata:
                for gc in getattr(metadata, "grounding_chunks", []):
                    retrieved_context = getattr(gc, "retrieved_context", None)
                    if retrieved_context:
                        source_info = {
                            "title": getattr(retrieved_context, "title", "Unknown Document"),
                            "uri": getattr(retrieved_context, "uri", ""),
                        }
                        if source_info not in sources:
                            sources.append(source_info)

        usage = getattr(chunk, "usage_metadata", None)
        if usage:
            input_tokens = getattr(usage, "prompt_token_count", input_tokens)
            output_tokens = getattr(usage, "candidates_token_count", output_tokens)

    
    final_payload = {
        "type": "final",
        "answer": full_answer,
        "sources": sources,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
    }
    print("✅ About to save to DB")
    # ✅ SAVE HERE (always executes)
    try:
        await asyncio.to_thread(
            save_ai_chat_history,
            user_id,
            session_id,
            feature_name,
            rag_query,
            full_answer,
            input_tokens,
            output_tokens,
        )
        print("✅ DB SAVE SUCCESS")
    except Exception as e:
        print("DB ERROR:", str(e))

    yield final_payload



def stream_endpoint(
    query: str,
    user_id: str | None = None,
    session_id: str | None = None,
    feature_name: str | None = None,
) -> StreamingResponse:

    async def event_stream():
        async for chunk in stream_rag_answer(
            query,
            user_id,
            session_id,
            feature_name,
        ):
            yield f"data: {json.dumps(chunk)}\n\n"
            await asyncio.sleep(0)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


from sqlalchemy import text
# import os
def save_ai_chat_history(
    user_id: str,
    session_id: str,
    feature: str,
    rag_query: str,
    answer: str,
    input_tokens: int,
    output_tokens: int,
) -> None:
    """Save an AI interaction record for analytics."""
    sql = """
        INSERT INTO ai_chat_history (
            user_id, session_id, feature, rag_query, answer, input_tokens, output_tokens
        )
        VALUES (
            :user_id, :session_id, :feature, :rag_query, :answer, :input_tokens, :output_tokens
        )
    """
    params = {
        "user_id": user_id,
        "session_id": session_id,
        "feature": feature,
        "rag_query": rag_query,
        "answer": answer,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
    }
    with SessionLocal() as db:
        try:
            db.execute(text(sql), params)
            db.commit()
        except Exception as e:
            db.rollback()
            # log error as needed
            raise
 


# @router.get("/api/get-user-id")
# def get_user_id(email: str):
#     with open("user.json") as f:
#         users = json.load(f)["users"]

#     for user in users:
#         if user["email"] == email:
#             print(user["user_id"])
#             return {"user_id": user["user_id"]}

#     return {"user_id": None}
