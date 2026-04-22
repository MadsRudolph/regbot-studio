"""Commands → bytes on the wire (with `;NN` framing)."""

from __future__ import annotations

from regbot.protocol.commands import (
    Command,
    RawCommand,
    SaveFlashCommand,
    StartCommand,
    StopCommand,
    SubscribeCommand,
)
from regbot.transport.crc import encode_framed_line


def encode_subscribe(topic: str, interval_ms: int) -> bytes:
    return encode_framed_line(f"sub {topic} {interval_ms}\n")


def encode_start() -> bytes:
    return encode_framed_line("start\n")


def encode_emergency_stop() -> bytes:
    return encode_framed_line("stop\n")


def encode_save_flash() -> bytes:
    return encode_framed_line("eew\n")


def encode_raw(line: str) -> bytes:
    if not line.endswith("\n"):
        line += "\n"
    return encode_framed_line(line)


def encode_command(cmd: Command) -> bytes:
    if isinstance(cmd, SubscribeCommand):
        return encode_subscribe(cmd.topic, cmd.interval_ms)
    if isinstance(cmd, StartCommand):
        return encode_start()
    if isinstance(cmd, StopCommand):
        return encode_emergency_stop()
    if isinstance(cmd, SaveFlashCommand):
        return encode_save_flash()
    if isinstance(cmd, RawCommand):
        return encode_raw(cmd.line)
    raise TypeError(f"Unknown command type: {type(cmd)!r}")
