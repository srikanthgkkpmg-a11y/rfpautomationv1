import json
import os
from datetime import timedelta, datetime
from pathlib import Path
from typing import Any
import asyncio
import httpx
from dotenv import load_dotenv
from sqlalchemy.exc import OperationalError

# Load environment variables before any local imports that initialize the database
load_dotenv(Path(__file__).parent.parent / ".env")

from sqlalchemy.orm import Session
from .db.db import get_db
from fastapi import FastAPI, Depends, HTTPException, status, Header, WebSocket, WebSocketDisconnect, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from sqlalchemy import text

from .auth import (
    UserCreate,
    UserLogin,
    TokenResponse,
    register_user,
    authenticate_user,
    create_access_token,
    verify_token,
    get_user_session_info,
    ACCESS_TOKEN_EXPIRE_MINUTES, # Assuming this is for JWT, not session timeout
)
from .api.data import router as data_router
from .api.rag import (
    router as rag_router, 
    CORPUS_RESOURCE_NAME, 
    # rag_retrieval_config,
    # rag_retrieval,
    get_rag_answer,
    stream_rag_answer,
)
from .api.schema_manager import router as schema_router, discover_schema
from .api.what_if_sim_agents import router as agents_router
from .api.retirement_ai_chat import run_retirement_chat_stream

AI_GATEWAY_URL = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
AI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-pro")


def get_allowed_origins() -> list[str]:
    raw_origins = os.getenv("ALLOWED_ORIGINS", "*")
    if raw_origins.strip() == "*":
        return ["*"]
    origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]
    return origins or ["*"]


def get_api_key() -> str:
    api_key = os.getenv("GEMINI_API_KEY")
    return api_key or ""


def build_gateway_headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {get_api_key()}",
        "Content-Type": "application/json",
    }


def gateway_error(status_code: int, default_message: str, credits_message: str | None = None, detail: Any = None) -> JSONResponse:
    # Log the error details to the terminal for debugging
    print(f"ERROR: AI Gateway call failed. status={status_code}, message={default_message}, detail={detail}")
    content = {"error": default_message}
    if detail:
        content["detail"] = detail

    if status_code == 429:
        content["error"] = "Rate limits exceeded, please try again later."
    if status_code == 402:
        content["error"] = credits_message or "AI credits exhausted."
    return JSONResponse(status_code=status_code if status_code in range(100, 600) else 500, content=content)


async def post_gateway_json(payload: dict[str, Any], default_message: str, credits_message: str | None = None) -> JSONResponse | dict[str, Any]:
    async with httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0)) as client:
        response = await client.post(AI_GATEWAY_URL, headers=build_gateway_headers(), json=payload)

    if response.status_code != 200:
        try:
            detail = response.json()
        except Exception:
            detail = response.text

        return gateway_error(response.status_code, default_message, credits_message, detail=detail)

    return response.json()


async def post_gateway_stream(payload: dict[str, Any], default_message: str, credits_message: str | None = None) -> JSONResponse | StreamingResponse:
    client = httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=10.0))
    request = client.build_request("POST", AI_GATEWAY_URL, headers=build_gateway_headers(), json=payload)
    response = await client.send(request, stream=True)

    if response.status_code != 200:
        body = await response.aread()
        try:
            detail = json.loads(body)
        except Exception:
            detail = body.decode() or response.reason_phrase

        await response.aclose()
        await client.aclose()
        return gateway_error(response.status_code, default_message, credits_message, detail=detail)

    async def iterate() -> Any:
        try:
            async for chunk in response.aiter_bytes():
                yield chunk
        finally:
            await response.aclose()
            await client.aclose()

    return StreamingResponse(iterate(), media_type="text/event-stream")


class ExplainRequest(BaseModel):
    test: dict[str, Any]


class ForecastRequest(BaseModel):
    test: dict[str, Any]


class WhatIfRequest(BaseModel):
    scenario: str
    planContext: dict[str, Any] | None = None


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]


app = FastAPI(title="Plan Navigator API", version="1.0.0")

app.include_router(schema_router, prefix="/api")
app.include_router(agents_router, prefix="/api")
app.include_router(data_router, prefix="/api")
app.include_router(rag_router, prefix="/api/rag")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def log_cors_origins():
    """Log allowed CORS origins on startup for debugging"""
    origins = get_allowed_origins()
    print("\n" + "=" * 60)
    print("CORS Configuration:")
    if origins == ["*"]:
        print("  ALLOWED_ORIGINS: * (All origins allowed)")
    else:
        print("  ALLOWED_ORIGINS:")
        for origin in origins:
            print(f"    - {origin}")
    print("=" * 60 + "\n")


@app.exception_handler(OperationalError)
async def database_operational_error_handler(request: Request, exc: OperationalError):
    print(f"❌ DATABASE_OPERATIONAL_ERROR: {exc}")
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "Database connection error. Please try again later or contact support."},
    )
async def get_current_user(authorization: str = Header(None)) -> str:
    """Dependency to get current user from JWT token"""
    if not authorization:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing authorization header")
    
    try:
        scheme, token = authorization.split()
        if scheme.lower() != "bearer":
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication scheme")
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authorization header")
    
    user_id = verify_token(token)
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    
    return user_id


@app.post("/api/auth/register", response_model=TokenResponse)
async def register(user: UserCreate, db: Session = Depends(get_db)):
    """Register a new user"""
    success, message, main_session_id, user_id = register_user(db, user.email, user.password)
    
    if not success:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=message)
    
    # Discover and cache database schema on successful registration
    await discover_schema(db)
    
    # Create token after successful registration
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        user_id=user_id or "",
        email=user.email,
        expires_delta=access_token_expires
    )
    
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        email=user.email,
        user_id=user_id or "",
        main_session_id=main_session_id or ""
    )


@app.post("/api/auth/login", response_model=TokenResponse)
async def login(user: UserLogin, db: Session = Depends(get_db)):
    """Login user with email and password"""
    success, message, main_session_id, user_id = authenticate_user(db, user.email, user.password)
    
    if not success:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=message)
    
    # Discover and cache database schema on successful login
    await discover_schema(db)
    
    # Create token after successful authentication
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        user_id=user_id or "",
        email=user.email,
        expires_delta=access_token_expires
    )
    
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        email=user.email,
        user_id=user_id or "",
        main_session_id=main_session_id or ""
    )


@app.get("/api/auth/me")
async def get_me(current_user: str = Depends(get_current_user), db: Session = Depends(get_db)):
    """Get current user info"""
    info = get_user_session_info(db, current_user)
    if not info:
         raise HTTPException(status_code=404, detail="User not found")
    return info


@app.post("/api/auth/logout")
async def logout():
    """Logout endpoint (frontend should discard token)"""
    return {"message": "Logged out successfully"}


# The SSE endpoint is not used by the current frontend logic, which uses WebSockets.
# Keeping it commented out or removing it if not needed.
# @app.post("/api/retirement-ai", response_model=None)
# async def retirement_ai(request: ChatRequest):
#     """
#     Retirement AI assistant endpoint with specialized RAG prompt and persona.
#     """
#     print(f"Retirement AI hit: processing request with {len(request.messages)} messages")
    
#     payload = {
#         "query": request.messages[-1].content if request.messages else "",
#         "thread_id": "default", # SSE endpoint typically doesn't track sessions like WS
#         "user_id": "anonymous"
#     }

#     async def event_stream():
#         async for event in run_retirement_chat_stream(payload):
#             if event["type"] == "sources":
#                 # Convert to the key structure expected by the SSE frontend
#                 yield f"data: {json.dumps({'sources': event['data']})}\n\n"
#             elif event["type"] == "chunk":
#                 yield f"data: {json.dumps({'type': 'chunk', 'data': event['data']})}\n\n"
#             elif event["type"] == "done":
#                 break
#             await asyncio.sleep(0.01)

#     return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.get("/health")
async def healthcheck(db: Session = Depends(get_db)) -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/explain-test", response_model=None)
async def explain_test(request: ExplainRequest):
    test = request.test
    peer_line = (
        f"Peer percentile: {test['peerBenchmark']['percentile']} (peer set: {test['peerBenchmark']['peerSet']}). "
        f"Bottom quartile {test['peerBenchmark']['bottomQuartile']}, median {test['peerBenchmark']['median']}, "
        f"top quartile {test['peerBenchmark']['topQuartile']}."
        if test.get("peerBenchmark")
        else "No peer benchmark available."
    )

    user_prompt = (
        f"Diagnostic test: \"{test['name']}\" ({test['category']})\n"
        f"Status: {str(test['status']).upper()}\n"
        f"Current value: {test['currentValue']}\n"
        f"Internal benchmark: {test['benchmark']}\n"
        f"{peer_line}\n"
        f"Description: {test['description']}\n"
        f"Existing recommendation: {test['recommendation']}\n\n"
        f"Write a plain-English explanation in 3 short sections using markdown:\n"
        f"**Why this is {'failing' if test['status'] == 'fail' else 'concerning'}**: 1-2 sentences explaining what the number means and why it triggers this status.\n"
        f"**How you compare**: 1-2 sentences interpreting the peer percentile in plain English (e.g., \"you trail 7 out of 10 similar plans\").\n"
        f"**What this plan should do**: 2-3 specific, prioritized actions for THIS plan based on its current value, peer position, and root cause. Be concrete - name programs, thresholds, or campaigns. Avoid generic advice.\n\n"
        "Total response under 180 words. No preamble, no closing summary."
    )

    payload = {
        "model": AI_MODEL,
        "messages": [
            {
                "role": "system",
                "content": "You are a 401(k) plan diagnostic interpreter. You explain test results to plan sponsors clearly, specifically, and without jargon. Always be concrete and actionable.",
            },
            {"role": "user", "content": user_prompt},
        ],
        "stream": True,
    }

    return await post_gateway_stream(
        payload,
        default_message="AI gateway error",
        credits_message="AI quota exhausted. Please check your Gemini API quota.",
    )


@app.post("/api/forecast-test", response_model=None)
async def forecast_test(request: ForecastRequest):
    test = request.test
    peer_line = f"Peer percentile {test['peerBenchmark']['percentile']}. " if test.get("peerBenchmark") else ""
    user_prompt = (
        f"Test \"{test['name']}\" ({test['category']}). Current {test['currentValue']}, benchmark {test['benchmark']}, status {test['status']}. "
        f"{peer_line}\n\n"
        "Project a plausible 12-month trajectory if no action is taken. Return 6 monthly data points (current + 5 forward) plus a one-sentence narrative."
    )

    payload = {
        "model": AI_MODEL,
        "messages": [
            {
                "role": "system",
                "content": "You are a 401(k) diagnostic forecaster. Project realistic short-term trajectories for plan health metrics based on current value and trend pressure. Be conservative - avoid dramatic swings unless status is failing.",
            },
            {"role": "user", "content": user_prompt},
        ],
        "tools": [
            {
                "type": "function",
                "function": {
                    "name": "return_forecast",
                    "description": "Return a 6-point trajectory and projected outlook.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "points": {
                                "type": "array",
                                "items": {
                                    "type": "object",
                                    "properties": {
                                        "label": {"type": "string", "description": "e.g. 'Now', '+1mo', '+3mo', '+6mo', '+9mo', '+12mo'"},
                                        "value": {"type": "number", "description": "Numeric value of the metric (no unit)"},
                                    },
                                    "required": ["label", "value"],
                                    "additionalProperties": False,
                                },
                            },
                            "unit": {"type": "string", "description": "Unit suffix, e.g. '%', 'pp', '' "},
                            "projectedValue": {"type": "string", "description": "Display string for 12-month projected value, e.g. '71%'"},
                            "trend": {"type": "string", "enum": ["improving", "stable", "declining", "at_risk"]},
                            "willFail": {"type": "boolean", "description": "True if test is projected to move from pass->warn or warn->fail within 12 months"},
                            "narrative": {"type": "string", "description": "One sentence explaining the projection."},
                        },
                        "required": ["points", "unit", "projectedValue", "trend", "willFail", "narrative"],
                        "additionalProperties": False,
                    },
                },
            }
        ],
        "tool_choice": {"type": "function", "function": {"name": "return_forecast"}},
    }

    data = await post_gateway_json(payload, default_message="AI gateway error")
    if isinstance(data, JSONResponse):
        return data

    tool_call = (((data.get("choices") or [{}])[0]).get("message") or {}).get("tool_calls") or []
    args = json.loads(tool_call[0]["function"]["arguments"]) if tool_call else {"error": "No forecast returned"}
    return JSONResponse(content=args)


@app.post("/api/retirement-ai", response_model=None)
async def retirement_ai(request: ChatRequest):
    """
    Retirement AI assistant endpoint (SSE Version).
    """
    print(f"📡 API_HIT: POST /api/retirement-ai (User: anonymous)")
    
    payload = {
        "query": request.messages[-1].content if request.messages else "",
        "thread_id": "default", # SSE endpoint typically doesn't track sessions like WS
        "user_id": "anonymous"
    }

    async def event_stream():
        async for event in run_retirement_chat_stream(payload):
            if event["type"] == "sources":
                # Convert to the key structure expected by the SSE frontend
                yield f"data: {json.dumps({'sources': event['data']})}\n\n"
            elif event["type"] == "chunk":
                yield f"data: {json.dumps({'type': 'chunk', 'data': event['data']})}\n\n"
            elif event["type"] == "done":
                break
            await asyncio.sleep(0.01)

    return StreamingResponse(event_stream(), media_type="text/event-stream")


class SessionHistoryMessage(BaseModel):
    role: str
    content: str
    sources: list[dict[str, str]] = []
    simulation: dict[str, Any] | None = None
    simulation: dict[str, Any] | None = None
    history: list[dict[str, Any]] | None = None


@app.websocket("/api/ws/retirement-ai")
async def websocket_retirement_ai(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_text()
            payload = json.loads(data)

            async for event in run_retirement_chat_stream(payload):
                await websocket.send_text(json.dumps(event))
                if event["type"] == "done":
                    break
            break
        await websocket.close()

    except WebSocketDisconnect:
        print("Client disconnected from Retirement AI WebSocket")
    except Exception as e:
        print(f"WebSocket Error: {e}")
        await websocket.close()


class SaveSessionRequest(BaseModel):
    thread_id: str
    user_id: str
    main_session_id: str # New field
    title: str # New field for session title
    feature: str = "retirement"
    is_deleted: bool = False # New field
    messages: list[SessionHistoryMessage]


@app.post("/api/chat/save-session")
async def save_session(request: SaveSessionRequest):
    """
    Endpoint to save a specific chat thread's history to the database.
    This is typically called on page unload or logout.
    """
    from .api.retirement_ai_chat import save_session_history_to_db

    await save_session_history_to_db(request.thread_id, request.user_id, request.main_session_id, request.title, request.messages, request.feature, request.is_deleted)
    return {"message": "Session history saved successfully"}


@app.get("/api/chat/sessions")
async def get_chat_sessions(user_id: str = Depends(get_current_user), main_session_id: str = Query(...), feature: str = Query("retirement"), db: Session = Depends(get_db)):
    """
    Retrieves a list of chat sessions (threads) for a given user and main session. 
    Updated for SQLite compatibility (replaces PostgreSQL DISTINCT ON).
    """
    query = text("""
        SELECT session_id, rag_query, created_at
        FROM ai_chat_history
        WHERE id IN (
            SELECT MAX(id)
            FROM ai_chat_history
            WHERE user_id = :user_id AND main_session_id = :main_session_id AND feature = :feature AND is_deleted = FALSE
            GROUP BY session_id
        )
        ORDER BY created_at DESC
    """)

    result = db.execute(query, {"user_id": user_id, "main_session_id": main_session_id, "feature": feature})
    sessions = []
    for row in result:
        # Clean up the title to be the first line and max 50 chars
        full_query = row[1] or "Untitled Chat"
        first_line = full_query.split('\n')[0].strip()
        title = (first_line[:50] + '...') if len(first_line) > 50 else first_line
        sessions.append({
            "id": row[0],
            "session_id": row[0],
            "title": title,
            "created_at": row[2]
        })

    # Sort by created_at DESC (most recent first)
    sessions.sort(key=lambda x: x['created_at'] if x['created_at'] else datetime.min, reverse=True)

    # Convert datetime to string for JSON serialization
    for s in sessions:
        if s['created_at']:
            s['created_at'] = s['created_at'].isoformat()

    return sessions

@app.get("/api/chat/history/{thread_id}")
async def get_chat_history(thread_id: str, user_id: str = Depends(get_current_user), main_session_id: str = Query(...), feature: str = Query("retirement"), db: Session = Depends(get_db)):
    """
    Retrieves the chat history for a specific thread within a user's main session.
    """
    query = text("""
        SELECT rag_query, answer, sources, simulation_results, interaction_trace FROM ai_chat_history 
        WHERE session_id = :sid AND user_id = :uid AND main_session_id = :msid AND feature = :feature AND is_deleted = FALSE
        ORDER BY created_at ASC
    """)
    result = db.execute(query, {"sid": thread_id, "uid": user_id, "msid": main_session_id, "feature": feature})
    history = []
    for row in result:
        if row[0]: history.append({"role": "user", "content": row[0]})
        if row[1]: history.append({
            "role": "assistant", 
            "content": row[1], 
            "sources": json.loads(row[2]) if isinstance(row[2], str) else row[2],
            "simulation": json.loads(row[3]) if isinstance(row[3], str) else row[3],
            "history": json.loads(row[4]) if isinstance(row[4], str) else row[4]
        })
    return history

@app.delete("/api/chat/session/{thread_id}")
async def delete_chat_session(thread_id: str, user_id: str = Depends(get_current_user), main_session_id: str = Query(...), db: Session = Depends(get_db)):
    """
    Deletes a specific chat thread history from the database.
    """
    query = text("""
        UPDATE ai_chat_history 
        SET is_deleted = TRUE
        WHERE session_id = :session_id AND user_id = :user_id AND main_session_id = :main_session_id
    """)
    db.execute(query, {"session_id": thread_id, "user_id": user_id, "main_session_id": main_session_id})
    db.commit()
    return {"message": "Session deleted successfully"}