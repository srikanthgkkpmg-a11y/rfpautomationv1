"""
SQLAlchemy 2.0 async ORM for the rfps table.
Driver: psycopg3  (postgresql+psycopg)
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import String, Integer, select, update, delete
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from services.config import DATABASE_URL

# SQLAlchemy async requires the postgresql+psycopg dialect (psycopg v3)
_async_url = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)
_engine = create_async_engine(_async_url, pool_pre_ping=True, echo=False)
_Session: async_sessionmaker[AsyncSession] = async_sessionmaker(
    _engine, expire_on_commit=False
)


# ── ORM model ─────────────────────────────────────────────────────────────────

class Base(DeclarativeBase):
    pass


class RfpRow(Base):
    __tablename__ = "rfps"

    id:             Mapped[str]           = mapped_column(String, primary_key=True)
    name:           Mapped[str]           = mapped_column(String, nullable=False)
    client:         Mapped[str]           = mapped_column(String, nullable=False)
    rfp_type:       Mapped[str]           = mapped_column(String, nullable=False)
    value:          Mapped[Optional[str]] = mapped_column(String)
    due_at:         Mapped[str]           = mapped_column(String, nullable=False)
    submitted_at:   Mapped[str]           = mapped_column(String, nullable=False)
    stage:          Mapped[str]           = mapped_column(String, nullable=False, default="Research")
    progress:       Mapped[int]           = mapped_column(Integer, nullable=False, default=0)
    hitl_pending:   Mapped[Optional[str]] = mapped_column(String)
    status:         Mapped[str]           = mapped_column(String, nullable=False, default="active")
    created_at:     Mapped[str]           = mapped_column(String, nullable=False)

    def to_dict(self) -> dict:
        return {
            "id":             self.id,
            "name":           self.name,
            "client":         self.client,
            "rfp_type":       self.rfp_type,
            "value":          self.value,
            "due_at":         self.due_at,
            "submitted_at":   self.submitted_at,
            "stage":          self.stage,
            "progress":       self.progress,
            "hitl_pending":   self.hitl_pending,
            "status":         self.status,
            "created_at":     self.created_at,
        }


# ── DB initialisation ─────────────────────────────────────────────────────────

async def init_db() -> None:
    async with _engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


# ── CRUD ──────────────────────────────────────────────────────────────────────

async def create_rfp(data: dict) -> dict:
    row = RfpRow(
        id=data["id"],
        name=data["name"],
        client=data["client"],
        rfp_type=data["rfp_type"],
        value=data.get("value"),
        due_at=data["due_at"],
        submitted_at=data["submitted_at"],
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    async with _Session() as session:
        session.add(row)
        await session.commit()
        await session.refresh(row)
        return row.to_dict()


async def list_rfps() -> list[dict]:
    async with _Session() as session:
        result = await session.execute(select(RfpRow).order_by(RfpRow.due_at))
        return [r.to_dict() for r in result.scalars()]


async def get_rfp(rfp_id: str) -> dict | None:
    async with _Session() as session:
        row = await session.get(RfpRow, rfp_id)
        return row.to_dict() if row else None


async def update_rfp_progress(rfp_id: str, stage: str, progress: int) -> None:
    async with _Session() as session:
        await session.execute(
            update(RfpRow)
            .where(RfpRow.id == rfp_id)
            .values(stage=stage, progress=progress)
        )
        await session.commit()


async def update_hitl_pending(rfp_id: str, agent_id: str | None) -> None:
    """Set or clear the hitl_pending column independently of stage/progress."""
    async with _Session() as session:
        await session.execute(
            update(RfpRow)
            .where(RfpRow.id == rfp_id)
            .values(hitl_pending=agent_id)
        )
        await session.commit()


async def delete_rfp(rfp_id: str) -> None:
    async with _Session() as session:
        await session.execute(delete(RfpRow).where(RfpRow.id == rfp_id))
        await session.commit()