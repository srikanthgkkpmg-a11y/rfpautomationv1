"""
PostgreSQL checkpointer for LangGraph.
Uses AsyncPostgresSaver so the async graph and async FastAPI share the same event loop.
"""

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from services.config import DATABASE_URL

_checkpointer: AsyncPostgresSaver | None = None


async def init_checkpointer() -> AsyncPostgresSaver:
    global _checkpointer
    import psycopg
    # autocommit=True is required because LangGraph's setup() runs
    # CREATE INDEX CONCURRENTLY, which cannot run inside a transaction block.
    conn = await psycopg.AsyncConnection.connect(DATABASE_URL, autocommit=True)
    _checkpointer = AsyncPostgresSaver(conn)
    await _checkpointer.setup()   # creates checkpoint tables (idempotent)
    return _checkpointer


def get_checkpointer() -> AsyncPostgresSaver:
    if _checkpointer is None:
        raise RuntimeError("Checkpointer not initialised — call init_checkpointer() at startup.")
    return _checkpointer
