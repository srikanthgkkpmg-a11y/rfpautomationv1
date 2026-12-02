"""
WebSocket endpoint — streams graph state events to the browser.
Each browser tab that opens an RFP workflow page connects here.
"""

import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from graph.rfp_graph import get_graph
from services.event_bus import event_bus
from db.rfp_store import update_hitl_pending

router = APIRouter()

HEARTBEAT_INTERVAL = 25  # seconds


@router.websocket("/ws/rfps/{rfp_id}")
async def rfp_websocket(ws: WebSocket, rfp_id: str):
    await ws.accept()
    q = event_bus.subscribe(rfp_id)
    try:
        # ── Replay current checkpoint so late-joining clients catch up ────────
        try:
            graph = get_graph()
            config = {"configurable": {"thread_id": rfp_id}}
            snapshot = await graph.aget_state(config)
            if snapshot and snapshot.values:
                sv = snapshot.values
                # agent_states in the checkpoint only reflect what agent *nodes*
                # returned.  HITL nodes call interrupt() before returning, so the
                # checkpoint still shows "working" even though the agent is actually
                # in human-review.  Detect this by inspecting snapshot.tasks for any
                # *_hitl node that has a pending interrupt and synthesise the correct
                # human-review state so the UI is accurate after a page reload.
                agent_states = dict(sv.get("agent_states", {}))
                pending_hitl  = dict(sv.get("pending_hitl", {}))

                hitl_agents: list[str] = []
                for task in (snapshot.tasks or []):
                    if task.name.endswith("_hitl") and task.interrupts:
                        agent_id = task.name[: -len("_hitl")]
                        interrupt_value = task.interrupts[0].value or {}
                        current = dict(agent_states.get(agent_id, {}))
                        agent_states[agent_id] = {
                            **current,
                            "column": "human-review",
                            "task": "Awaiting review",
                            "progress": 100,
                            "awaiting": agent_id,
                            # surface the raw agent output so the HITL drawer works
                            "interrupt_payload": (
                                interrupt_value.get("output", "")
                                if isinstance(interrupt_value, dict) else ""
                            ),
                        }
                        pending_hitl[agent_id] = True
                        hitl_agents.append(agent_id)

                # Sync DB so homepage KPI / row badge stays accurate
                try:
                    await update_hitl_pending(rfp_id, hitl_agents[0] if hitl_agents else None)
                except Exception:
                    pass

                await ws.send_json({
                    "type": "snapshot",
                    "agentStates": agent_states,
                    "pendingHitl": pending_hitl,
                    "auditTrail": sv.get("audit_trail", []),
                })
        except Exception:
            pass  # no checkpoint yet — client starts with default idle state

        # ── Stream live events ───────────────────────────────────────────────
        while True:
            try:
                event = await asyncio.wait_for(q.get(), timeout=HEARTBEAT_INTERVAL)
                await ws.send_json(event)
            except asyncio.TimeoutError:
                await ws.send_json({"type": "ping"})
    except (WebSocketDisconnect, Exception):
        pass
    finally:
        event_bus.unsubscribe(rfp_id, q)
