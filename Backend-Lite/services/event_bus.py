"""
Simple in-process pub/sub bus.
Graph nodes publish state-change events; the WebSocket route subscribes and
forwards them to connected browser clients.
"""

import asyncio
from collections import defaultdict
from typing import Any


class EventBus:
    def __init__(self) -> None:
        self._queues: dict[str, list[asyncio.Queue]] = defaultdict(list)

    async def publish(self, rfp_id: str, event: dict[str, Any]) -> None:
        """Broadcast an event to all subscribers for this RFP."""
        for q in list(self._queues.get(rfp_id, [])):
            await q.put(event)

    def subscribe(self, rfp_id: str) -> asyncio.Queue:
        """Return a new queue that will receive all events for rfp_id."""
        q: asyncio.Queue = asyncio.Queue()
        self._queues[rfp_id].append(q)
        return q

    def unsubscribe(self, rfp_id: str, q: asyncio.Queue) -> None:
        queues = self._queues.get(rfp_id, [])
        if q in queues:
            queues.remove(q)


# Module-level singleton imported by nodes and the WS route.
event_bus = EventBus()
