from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime, timezone


class CreateRfpRequest(BaseModel):
    name: str
    client: str
    rfp_type: str          # prospect | rebid
    value: str
    due_at: str            # ISO date string


class HitlDecisionRequest(BaseModel):
    notes: str = ""


class RfpResponse(BaseModel):
    id: str
    name: str
    client: str
    rfp_type: str
    value: Optional[str]
    due_at: str
    submitted_at: str
    stage: str
    progress: int
    hitl_pending: Optional[str]
    status: str


class RfpMetadataExtract(BaseModel):
    """Structured output schema used by the LLM to extract RFP metadata from an uploaded document."""
    name: str = Field(description="Short descriptive title of the RFP opportunity (e.g. 'Acme Industries 401(k) Recordkeeping')")
    client: str = Field(description="Full legal name of the issuing organisation")
    rfp_type: str = Field(description="'prospect' if new business opportunity, 'rebid' if an existing client is re-tendering")
    value: str = Field(default="", description="Estimated contract value or AUM if mentioned (e.g. '$1.4M ARR'), empty string if not found")
    due_at: str = Field(description="Response submission deadline in YYYY-MM-DD format")


class RfpTextInputRequest(BaseModel):
    document_text: str = Field(description="Full RFP text pasted by the user")
    source_name: str = Field(default="", description="Optional label used as preferred RFP name")


class RfpNameExtract(BaseModel):
    name: str = Field(description="Best-fit RFP title, concise and specific to the client opportunity")
