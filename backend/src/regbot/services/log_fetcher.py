"""Fetch the Teensy's log buffer over the current connection.

Mirrors what the legacy GUI does when you click "Log → Get log":

  1. Send `log\n`.
  2. The Teensy streams back `%`-prefixed header lines (column descriptions)
     followed by numeric data lines (one sample per line), then a final
     `logend` marker.
  3. We reassemble those into the canonical REGBOT log text format and hand
     it to `RunStore.import_log` so it's parsed + persisted like an uploaded file.
"""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass

from regbot.protocol import UnknownEvent
from regbot.protocol.commands import RawCommand
from regbot.services.event_bus import EventBus
from regbot.transport.client import TeensyClient

log = logging.getLogger(__name__)


@dataclass(slots=True)
class LogFetchResult:
    text: str  # full text with `%% logfile from REGBOT:` prelude — safe to pass to RunStore.import_log
    header_lines: int
    data_lines: int
    saw_logend: bool
    timed_out: bool


async def fetch_log_from_teensy(
    client: TeensyClient,
    bus: EventBus,
    *,
    timeout: float = 45.0,
    quiet_timeout: float = 2.5,
) -> LogFetchResult:
    """Send `log\\n` and collect the reply.

    Stops on:
      - `logend` marker (normal end-of-transfer)
      - `timeout` seconds of total wall time (hard cap)
      - `quiet_timeout` seconds of silence after at least one data line was seen
        (defensive fallback if the Teensy firmware skipped the `logend`)
    """
    queue = bus.subscribe()
    header_lines: list[str] = []
    data_lines: list[str] = []
    saw_logend = False
    timed_out = False

    try:
        await client.send(RawCommand(line="log\n"))

        loop = asyncio.get_event_loop()
        hard_deadline = loop.time() + timeout
        last_data_at: float | None = None

        while True:
            now = loop.time()
            if now >= hard_deadline:
                timed_out = True
                log.warning("fetch_log: hard timeout after %.1fs", timeout)
                break

            # Compute how long to wait. If we've already received data, wake up
            # after `quiet_timeout` of silence; otherwise just wait to the hard
            # deadline.
            if last_data_at is not None:
                wait = min(quiet_timeout, hard_deadline - now)
            else:
                wait = hard_deadline - now
            if wait <= 0:
                timed_out = True
                break

            try:
                event = await asyncio.wait_for(queue.get(), timeout=wait)
            except asyncio.TimeoutError:
                if last_data_at is not None and (loop.time() - last_data_at) >= quiet_timeout:
                    log.info("fetch_log: quiet timeout, assuming transfer done")
                else:
                    timed_out = True
                break

            if not isinstance(event, UnknownEvent):
                continue

            raw = event.raw.strip()
            if not raw:
                continue

            if raw == "logend":
                saw_logend = True
                break

            if raw.startswith("%"):
                header_lines.append(raw)
                last_data_at = loop.time()
            elif _looks_numeric(raw):
                data_lines.append(raw)
                last_data_at = loop.time()
            # else: ignore — probably unrelated UnknownEvent chatter
    finally:
        bus.unsubscribe(queue)

    # Reassemble as the canonical REGBOT log text file.
    body_parts = ["%% logfile from REGBOT:"]
    body_parts.extend(header_lines)
    body_parts.extend(data_lines)
    text = "\n".join(body_parts) + "\n"

    return LogFetchResult(
        text=text,
        header_lines=len(header_lines),
        data_lines=len(data_lines),
        saw_logend=saw_logend,
        timed_out=timed_out,
    )


def _looks_numeric(s: str) -> bool:
    c = s[0]
    if c.isdigit() or c == ".":
        return True
    if c == "-" and len(s) > 1 and (s[1].isdigit() or s[1] == "."):
        return True
    return False
