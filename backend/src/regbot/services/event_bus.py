"""EventBus — fan-out of decoded Teensy events to active WebSocket subscribers."""

from __future__ import annotations

import asyncio
import logging

from regbot.protocol import Event

log = logging.getLogger(__name__)


class EventBus:
    """Simple async pub/sub. Each subscriber gets its own bounded asyncio.Queue.

    Late subscribers don't replay history; they see events from the moment they
    subscribe. If a subscriber can't keep up, its queue fills and oldest events
    are dropped — we'd rather lose a sample than block the read loop.
    """

    QUEUE_MAXSIZE = 256

    def __init__(self) -> None:
        self._queues: set[asyncio.Queue[Event]] = set()

    def subscribe(self) -> asyncio.Queue[Event]:
        q: asyncio.Queue[Event] = asyncio.Queue(maxsize=self.QUEUE_MAXSIZE)
        self._queues.add(q)
        return q

    def unsubscribe(self, queue: asyncio.Queue[Event]) -> None:
        self._queues.discard(queue)

    async def publish(self, event: Event) -> None:
        for q in list(self._queues):
            if q.full():
                # Drop the oldest to make room
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                q.put_nowait(event)
            except asyncio.QueueFull:
                # Still full somehow — drop this event for this subscriber
                pass

    @property
    def subscriber_count(self) -> int:
        return len(self._queues)
