from langchain_google_vertexai import ChatVertexAI
from services.config import GEMINI_MODEL, GCP_PROJECT, GCP_LOCATION

# temperature=0 → deterministic outputs so re-execution after interrupt returns
# the same content the human reviewed.
# ADC (Application Default Credentials) is used automatically in GCP Cloud Shell.
llm = ChatVertexAI(
    model=GEMINI_MODEL,
    project=GCP_PROJECT,
    location=GCP_LOCATION,
    temperature=0,
)
