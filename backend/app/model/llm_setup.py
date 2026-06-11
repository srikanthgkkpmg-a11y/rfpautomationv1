import os
import json
from typing import Any, AsyncGenerator
from fastapi.responses import JSONResponse, StreamingResponse
from google.cloud import aiplatform
from google.cloud.aiplatform import initializer
from google.auth import default
from google.oauth2 import service_account
import vertexai
from vertexai.generative_models import GenerativeModel, GenerationConfig
import asyncio

# Vertex AI Configuration
PROJECT_ID = os.getenv("GCP_PROJECT_ID", "your-project-id")
LOCATION = os.getenv("VERTEX_AI_LOCATION", "us-central1")
AI_MODEL = os.getenv("VERTEX_AI_MODEL", "gemini-1.5-pro-002")  # Vertex AI model names

# Initialize Vertex AI
def init_vertex_ai():
    """Initialize Vertex AI with proper authentication"""
    try:
        # Try to use Application Default Credentials
        credentials, project = default()
        
        vertexai.init(
            project=PROJECT_ID,
            location=LOCATION,
            credentials=credentials
        )
        
        print(f"✅ Initialized Vertex AI in project: {PROJECT_ID}, location: {LOCATION}")
        
    except Exception as e:
        print(f"❌ Failed to initialize Vertex AI: {e}")
        raise

# Initialize on module load
init_vertex_ai()

def gateway_error(status_code: int, default_message: str, credits_message: str | None = None) -> JSONResponse:
    if status_code == 429:
        return JSONResponse(status_code=429, content={"error": "Rate limits exceeded, please try again later."})
    if status_code == 402:
        return JSONResponse(status_code=402, content={"error": credits_message or "AI credits exhausted."})
    return JSONResponse(status_code=500, content={"error": default_message})

async def invoke_llm_json(payload: dict[str, Any], default_message: str = "AI gateway error", credits_message: str | None = None) -> Any:
    """
    Invoke Vertex AI model and return JSON response.
    Converts OpenAI-style payload to Vertex AI format.
    """
    try:
        # Extract model and messages from payload
        model_name = payload.get("model", AI_MODEL)
        messages = payload.get("messages", [])
        temperature = payload.get("temperature", 0.7)
        max_tokens = payload.get("max_tokens", 4096)
        
        # Initialize the model
        model = GenerativeModel(model_name)
        
        # Convert OpenAI messages to Vertex AI format
        prompt = convert_messages_to_prompt(messages)
        
        # Configure generation parameters
        generation_config = GenerationConfig(
            temperature=temperature,
            max_output_tokens=max_tokens,
            top_p=payload.get("top_p", 0.95),
            top_k=payload.get("top_k", 40),
        )
        
        # Generate response asynchronously
        response = await asyncio.to_thread(
            model.generate_content,
            prompt,
            generation_config=generation_config
        )
        
        # Convert to OpenAI-style response
        return {
            "choices": [{
                "message": {
                    "role": "assistant",
                    "content": response.text
                },
                "finish_reason": "stop"
            }],
            "usage": {
                "prompt_tokens": estimate_tokens(prompt),
                "completion_tokens": estimate_tokens(response.text),
                "total_tokens": estimate_tokens(prompt) + estimate_tokens(response.text)
            },
            "model": model_name
        }
        
    except Exception as e:
        print(f"❌ Vertex AI error: {type(e).__name__}: {str(e)}")
        return JSONResponse(
            status_code=500,
            content={"error": f"Vertex AI error: {str(e)}"}
        )

async def invoke_llm_stream(payload: dict[str, Any], default_message: str = "AI gateway error", credits_message: str | None = None) -> StreamingResponse:
    """
    Invoke Vertex AI model with streaming response.
    """
    try:
        # Extract model and messages from payload
        model_name = payload.get("model", AI_MODEL)
        messages = payload.get("messages", [])
        temperature = payload.get("temperature", 0.7)
        max_tokens = payload.get("max_tokens", 4096)
        
        # Initialize the model
        model = GenerativeModel(model_name)
        
        # Convert OpenAI messages to Vertex AI format
        prompt = convert_messages_to_prompt(messages)
        
        # Configure generation parameters
        generation_config = GenerationConfig(
            temperature=temperature,
            max_output_tokens=max_tokens,
            top_p=payload.get("top_p", 0.95),
            top_k=payload.get("top_k", 40),
        )
        
        async def stream_generator() -> AsyncGenerator[bytes, None]:
            """Generate streaming response"""
            try:
                # Generate content with streaming
                response_stream = await asyncio.to_thread(
                    model.generate_content,
                    prompt,
                    generation_config=generation_config,
                    stream=True
                )
                
                for chunk in response_stream:
                    if chunk.text:
                        # Convert to SSE format like OpenAI
                        sse_data = {
                            "choices": [{
                                "delta": {
                                    "content": chunk.text
                                },
                                "finish_reason": None
                            }]
                        }
                        yield f"{json.dumps(sse_data)}\n\n".encode()
                
                # Send final message
                final_data = {
                    "choices": [{
                        "delta": {},
                        "finish_reason": "stop"
                    }]
                }
                yield f"{json.dumps(final_data)}\n\n".encode()
                yield b"[DONE]\n\n"
                
            except Exception as e:
                print(f"❌ Streaming error: {e}")
                error_data = {"error": str(e)}
                yield f"{json.dumps(error_data)}\n\n".encode()
        
        return StreamingResponse(
            stream_generator(),
            media_type="text/event-stream"
        )
        
    except Exception as e:
        print(f"❌ Vertex AI streaming error: {type(e).__name__}: {str(e)}")
        return JSONResponse(
            status_code=500,
            content={"error": f"Vertex AI streaming error: {str(e)}"}
        )

def convert_messages_to_prompt(messages: list[dict]) -> str:
    """Convert OpenAI-style messages to a single prompt for Vertex AI"""
    prompt_parts = []
    
    for message in messages:
        role = message.get("role", "")
        content = message.get("content", "")
        
        if role == "system":
            prompt_parts.append(f"System: {content}")
        elif role == "user":
            prompt_parts.append(f"User: {content}")
        elif role == "assistant":
            prompt_parts.append(f"Assistant: {content}")
    
    # Add final "Assistant:" to indicate where the model should respond
    prompt = "\n\n".join(prompt_parts)
    if messages and messages[-1].get("role") == "user":
        prompt += "\n\nAssistant:"
    
    return prompt

def estimate_tokens(text: str) -> int:
    """Rough token estimation (4 chars per token average)"""
    return len(text) // 4

# Optional: Direct Vertex AI client for more control
class VertexAIClient:
    """Direct Vertex AI client for cases where you need more control"""
    
    def __init__(self, model_name: str = None):
        self.model_name = model_name or AI_MODEL
        self.model = GenerativeModel(self.model_name)
    
    async def generate(self, prompt: str, **kwargs) -> dict:
        """Generate content with custom parameters"""
        generation_config = GenerationConfig(
            temperature=kwargs.get("temperature", 0.7),
            max_output_tokens=kwargs.get("max_tokens", 4096),
            top_p=kwargs.get("top_p", 0.95),
            top_k=kwargs.get("top_k", 40),
        )
        
        response = await asyncio.to_thread(
            self.model.generate_content,
            prompt,
            generation_config=generation_config
        )
        
        return {
            "content": response.text,
            "usage": {
                "prompt_tokens": estimate_tokens(prompt),
                "completion_tokens": estimate_tokens(response.text)
            }
        }
