"""Async TCP transport for the REGBOT Wi-Fi bridge — replaces `../regbot_gui/unet.py`."""

from __future__ import annotations

import asyncio
import logging

log = logging.getLogger(__name__)


class WifiTransport:
    """Line-oriented async TCP transport to the Wi-Fi bridge."""

    def __init__(self, host: str, port: int) -> None:
        self.host = host
        self.port = port
        self._reader: asyncio.StreamReader | None = None
        self._writer: asyncio.StreamWriter | None = None
        self._send_lock = asyncio.Lock()

    async def open(self) -> None:
        if self._reader is not None:
            return
        self._reader, self._writer = await asyncio.open_connection(self.host, self.port)
        log.info("Wi-Fi bridge opened on %s:%d", self.host, self.port)

    async def close(self) -> None:
        if self._writer is not None:
            try:
                self._writer.close()
                await self._writer.wait_closed()
            except Exception:
                pass
        self._reader = None
        self._writer = None
        log.info("Wi-Fi bridge closed")

    @property
    def is_open(self) -> bool:
        return self._writer is not None and not self._writer.is_closing()

    async def read_line(self) -> str | None:
        if self._reader is None:
            return None
        try:
            data = await self._reader.readline()
        except (ConnectionResetError, asyncio.IncompleteReadError):
            return None
        if not data:
            return None
        return data.decode("ascii", errors="replace")

    async def write(self, frame: bytes) -> None:
        if self._writer is None:
            return
        async with self._send_lock:
            self._writer.write(frame)
            await self._writer.drain()
