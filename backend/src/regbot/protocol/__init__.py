"""Layer 2 — protocol. Line ↔ typed event/command translation."""

from regbot.protocol.decoder import decode_line
from regbot.protocol.encoder import (
    encode_command,
    encode_emergency_stop,
    encode_save_flash,
    encode_start,
    encode_subscribe,
)
from regbot.protocol.events import (
    Event,
    HeartbeatEvent,
    IMUEvent,
    LogSampleEvent,
    MessageEvent,
    NameEvent,
    PoseEvent,
    TemperatureEvent,
    UnknownEvent,
    VersionEvent,
)

__all__ = [
    "Event",
    "HeartbeatEvent",
    "IMUEvent",
    "LogSampleEvent",
    "MessageEvent",
    "NameEvent",
    "PoseEvent",
    "TemperatureEvent",
    "UnknownEvent",
    "VersionEvent",
    "decode_line",
    "encode_command",
    "encode_emergency_stop",
    "encode_save_flash",
    "encode_start",
    "encode_subscribe",
]
