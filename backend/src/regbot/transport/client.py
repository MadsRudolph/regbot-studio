"""TeensyClient — the single owner of the robot connection.

One instance per process. The FastAPI app creates it on startup, hands it to the
services layer via DI, and calls `close()` on shutdown. Transport can be swapped
between USB and Wi-Fi at runtime without tearing down the client.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any, Callable, Literal, Protocol

from regbot.protocol import Event, decode_line, encode_command
from regbot.protocol.commands import Command
from regbot.transport.usb import UsbTransport
from regbot.transport.wifi import WifiTransport

log = logging.getLogger(__name__)


Transport = Literal["usb", "wifi"]


class _TransportProtocol(Protocol):
    is_open: bool

    async def open(self) -> None: ...
    async def close(self) -> None: ...
    async def read_line(self) -> str | None: ...
    async def write(self, frame: bytes) -> None: ...


EventListener = Callable[[Event], Any]  # callable may be sync or async


class TeensyClient:
    def __init__(self) -> None:
        self._transport: _TransportProtocol | None = None
        self._transport_kind: Transport | None = None
        self._read_task: asyncio.Task[None] | None = None
        self._listeners: list[EventListener] = []

    # -------- connection --------

    async def connect_usb(self, device: str, baud: int = 115200) -> None:
        await self.disconnect()
        t = UsbTransport(device, baud)
        await t.open()
        self._transport = t
        self._transport_kind = "usb"
        self._spawn_reader()

    async def connect_wifi(self, host: str, port: int) -> None:
        await self.disconnect()
        t = WifiTransport(host, port)
        await t.open()
        self._transport = t
        self._transport_kind = "wifi"
        self._spawn_reader()

    async def disconnect(self) -> None:
        if self._read_task is not None:
            self._read_task.cancel()
            try:
                await self._read_task
            except (asyncio.CancelledError, Exception):
                pass
            self._read_task = None
        if self._transport is not None:
            await self._transport.close()
        self._transport = None
        self._transport_kind = None

    @property
    def is_connected(self) -> bool:
        return self._transport is not None and self._transport.is_open

    @property
    def transport_kind(self) -> Transport | None:
        return self._transport_kind

    # -------- I/O --------

    async def send(self, cmd: Command) -> None:
        if self._transport is None or not self._transport.is_open:
            raise RuntimeError("Not connected")
        frame = encode_command(cmd)
        await self._transport.write(frame)

    # -------- listeners --------

    def add_listener(self, listener: EventListener) -> None:
        self._listeners.append(listener)

    def remove_listener(self, listener: EventListener) -> None:
        try:
            self._listeners.remove(listener)
        except ValueError:
            pass

    # -------- internals --------

    def _spawn_reader(self) -> None:
        self._read_task = asyncio.create_task(self._read_loop())

    async def _read_loop(self) -> None:
        assert self._transport is not None
        log.info("Teensy read loop started (transport=%s)", self._transport_kind)
        try:
            while self._transport is not None and self._transport.is_open:
                line = await self._transport.read_line()
                if line is None:
                    await asyncio.sleep(0.01)
                    continue
                event = decode_line(line)
                if event is None:
                    continue
                await self._broadcast(event)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("Teensy read loop crashed")
        finally:
            log.info("Teensy read loop stopped")

    async def _broadcast(self, event: Event) -> None:
        for listener in list(self._listeners):
            try:
                result = listener(event)
                if asyncio.iscoroutine(result):
                    await result
            except Exception:
                log.exception("Listener raised while handling %s", type(event).__name__)
