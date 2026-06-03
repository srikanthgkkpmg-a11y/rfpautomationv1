import os
import httpx
import json
from typing import Any
from fastapi.responses import JSONResponse, StreamingResponse

AI_GATEWAY_URL = os.getenv("AI_GATEWAY_URL", "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions")
AI_MODEL = os.getenv("AI_GATEWAY_MODEL", "gemini-2.5-flash")

def get_api_key() -> str:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured or is empty.")
    return api_key.strip() # Crucial: remove any leading/trailing whitespace or newlines

def build_gateway_headers() -> dict[str, str]:
    api_key = get_api_key()
    return {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

def gateway_error(status_code: int, default_message: str, credits_message: str | None = None) -> JSONResponse:
    if status_code == 429:
        return JSONResponse(status_code=429, content={"error": "Rate limits exceeded, please try again later."})
    if status_code == 402:
        return JSONResponse(status_code=402, content={"error": credits_message or "AI credits exhausted."})
    return JSONResponse(status_code=500, content={"error": default_message})

async def invoke_llm_json(payload: dict[str, Any], default_message: str = "AI gateway error", credits_message: str | None = None) -> Any:
    if "model" not in payload:
        payload["model"] = AI_MODEL
        
    async with httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0)) as client:
        response = await client.post(AI_GATEWAY_URL, headers=build_gateway_headers(), json=payload)

    if response.status_code != 200:
        return gateway_error(response.status_code, default_message, credits_message)

    return response.json()

async def invoke_llm_stream(payload: dict[str, Any], default_message: str = "AI gateway error", credits_message: str | None = None) -> StreamingResponse:
    if "model" not in payload:
        payload["model"] = AI_MODEL

    client = httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=10.0))
    request = client.build_request("POST", AI_GATEWAY_URL, headers=build_gateway_headers(), json=payload)
    response = await client.send(request, stream=True)

    if response.status_code != 200:
        await response.aread()
        await response.aclose()
        await client.aclose()
        return gateway_error(response.status_code, default_message, credits_message)

    async def iterate() -> Any:
        try:
            async for chunk in response.aiter_bytes():
                yield chunk
        finally:
            await response.aclose()
            await client.aclose()

    return StreamingResponse(iterate(), media_type="text/event-stream")