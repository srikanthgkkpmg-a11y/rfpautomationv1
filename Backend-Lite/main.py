"""
FastAPI application entry point.

Serves two feature sets from one app:
  * RFP orchestrator  (/api/rfps, /ws/rfps)        - LangGraph + PostgreSQL
  * Sales hub data    (/api/auth, /api/vanguard…)  - PostgreSQL workbook schema
"""

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.routes import auth, rfps, scorecard, vanguard, websocket
from db.rfp_store import init_db
from db.vanguard_db import AS_OF, Connection, get_db, table_names
from db.settings import VANGUARD_SCHEMA
from graph.rfp_graph import init_graph
from persistence.checkpointer import init_checkpointer
from services.config import FRONTEND_URL

logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # ── Startup ───────────────────────────────────
    # The RFP features need PostgreSQL. If it is unreachable (e.g. local dev without
    # Cloud SQL) log the failure; sales reads report their own database failures as 503.
    app.state.rfp_ready = False
    try:
        await init_db()
        checkpointer = await init_checkpointer()
        init_graph(checkpointer)
        app.state.rfp_ready = True
    except Exception as exc:  # noqa: BLE001
        logger.warning("RFP backend (PostgreSQL) not available, /api/rfps is disabled: %s", exc)
    yield
    # ── Shutdown (add cleanup here if needed) ─────


app = FastAPI(title="RFP Orchestrator & Sales Hub API", version="1.0.0", lifespan=lifespan)

allowed_origins = [
    FRONTEND_URL,
    "http://localhost:8080",
    "http://localhost:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"https://.*\.run\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(rfps.router)
app.include_router(websocket.router)
app.include_router(auth.router)
app.include_router(scorecard.router)
app.include_router(vanguard.router)


# @app.get("/api/health")
# def health(conn: Connection = Depends(get_db)):
#     conn.execute("SELECT 1 FROM sales_reps LIMIT 1")
#     return {
#         "status": "ok",
#         "rfp": app.state.rfp_ready,
#         "vanguardDb": True,
#         "storage": "postgresql",
#         "schema": VANGUARD_SCHEMA,
#         "tables": len(table_names(conn)),
#         "asOf": AS_OF.isoformat(),
#     }


@app.get("/api/health")
async def health():
    return {"status": "ok"}