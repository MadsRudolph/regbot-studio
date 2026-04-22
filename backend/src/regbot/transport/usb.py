"""Async USB serial transport — replaces `../regbot_gui/uusb.py`."""

from __future__ import annotations

import asyncio
import logging

import aioserial

log = logging.getLogger(__name__)


class UsbTransport:
    """Line-oriented async USB transport. Raw bytes in/out; framing is the caller's job."""

    def __init__(self, device: str, baudrate: int = 115200) -> None:
        self.device = device
        self.baudrate = baudrate
        self._ser: aioserial.AioSerial | None = None
        self._send_lock = asyncio.Lock()

    async def open(self) -> None:
        if self._ser is not None:
            return
        self._ser = aioserial.AioSerial(port=self.device, baudrate=self.baudrate, timeout=0.1)
        log.info("USB opened on %s @ %d", self.device, self.baudrate)

    async def close(self) -> None:
        if self._ser is not None:
            self._ser.close()
            self._ser = None
            log.info("USB closed")

    @property
    def is_open(self) -> bool:
        return self._ser is not None and self._ser.is_open

    async def read_line(self) -> str | None:
        """Read one '\\n'-terminated line as ASCII string, or None on timeout."""
        if self._ser is None:
            return None
        data = await self._ser.readline_async()
        if not data:
            return None
        try:
            return data.decode("ascii", errors="replace")
        except Exception:
            return None

    async def write(self, frame: bytes) -> None:
        if self._ser is None:
            return
        async with self._send_lock:
            await self._ser.write_async(frame)
