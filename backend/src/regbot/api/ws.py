"""WebSocket live telemetry stream.

One connection per browser tab. Subscribes to the process-wide EventBus and
forwards every decoded Event as JSON. The bus drops events on slow subscribers
rather than blocking the Teensy read loop.
"""

from __future__ import annotations

import asyncio
import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

log = logging.getLogger(__name__)

router = APIRouter(tags=["ws"])


@router.websocket("/ws")
async def telemetry_stream(ws: WebSocket) -> None:
    await ws.accept()
    bus = ws.app.state.container.bus
    queue = bus.subscribe()
    log.info("WS client connected (total subscribers=%d)", bus.subscriber_count)
    try:
        # send a hello so the UI knows the socket is alive even without a robot
        await ws.send_text(json.dumps({"type": "hello", "subscribers": bus.subscriber_count}))

        while True:
            try:
                event = await asyncio.wait_for(queue.get(), timeout=15.0)
            except asyncio.TimeoutError:
                # keep the connection warm through idle periods
                await ws.send_text(json.dumps({"type": "keepalive"}))
                continue
            await ws.send_text(event.model_dump_json())
    except WebSocketDisconnect:
        pass
    except Exception:
        log.exception("WS stream crashed")
    finally:
        bus.unsubscribe(queue)
        log.info("WS client disconnected")
