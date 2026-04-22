"""Incoming line → typed Event.

Ported from `../regbot_gui/umain.py::decodeCommand` — the if/elif tree is preserved
because it has been battle-tested for years. We just strip the Qt coupling and
return pydantic events instead of mutating global state.

Branches that are not yet fully typed fall through to `UnknownEvent`; that is the
expected extension point for porting more sensor decoders (pose, IMU, log
samples, etc.) — add a new case here and a matching `events.py` model.
"""

from __future__ import annotations

from regbot.protocol.events import (
    Event,
    HeartbeatEvent,
    IMUEvent,
    MessageEvent,
    NameEvent,
    PoseEvent,
    TemperatureEvent,
    UnknownEvent,
    VersionEvent,
)
from regbot.transport.crc import decode_framed_line


def decode_line(line: str) -> Event | None:
    """Decode one `;NN<payload>` line into an Event. Returns None on CRC failure."""
    frame = decode_framed_line(line.rstrip("\r\n"))
    if frame is None:
        return None

    body = frame.payload.strip()
    if not body or body.startswith("#"):
        # Comment / debug lines — ignored at the typed layer; a future DebugEvent
        # can be added if we want to surface them in the UI.
        return None

    tokens = body.split()
    if not tokens:
        return None

    kind = tokens[0]
    rest = tokens[1:]

    try:
        if kind == "hbt":
            return _decode_heartbeat(rest, frame.source, body)
        if kind == "dname":
            return _decode_name(rest, frame.source, body)
        if kind in ("version", "ver"):
            return _decode_version(rest, frame.source, body)
        if kind == "temp":
            return _decode_temperature(rest, frame.source, body)
        if kind in ("pose", "po"):
            return _decode_pose(rest, frame.source, body)
        if kind in ("imu", "ac", "gy"):
            return _decode_imu(rest, frame.source, body)
        if kind == "message":
            return MessageEvent(
                raw=body,
                source=frame.source,
                text=body[len("message") :].strip(),
            )
    except (ValueError, IndexError):
        # Malformed line — fall through to UnknownEvent so the caller sees raw text
        pass

    return UnknownEvent(raw=body, source=frame.source, command=kind)


# ---------------------------------------------------------------------------
# Per-kind decoders — keep them small and obvious.
# ---------------------------------------------------------------------------


def _decode_heartbeat(rest: list[str], source: str, raw: str) -> HeartbeatEvent:
    """`hbt <time> <deviceId> <revision> <battery> <state> <hwType> <load>`."""
    return HeartbeatEvent(
        raw=raw,
        source=source,
        teensy_time=float(rest[0]),
        device_id=int(rest[1]),
        revision=int(rest[2]),
        battery_voltage=float(rest[3]),
        state=int(rest[4]),
        hw_type=int(rest[5]),
        cpu_load=float(rest[6]),
    )


def _decode_name(rest: list[str], source: str, raw: str) -> NameEvent:
    """`dname <devType> <name>`."""
    return NameEvent(raw=raw, source=source, device_type=rest[0], name=rest[1])


def _decode_version(rest: list[str], source: str, raw: str) -> VersionEvent:
    return VersionEvent(raw=raw, source=source, version=" ".join(rest))


def _decode_temperature(rest: list[str], source: str, raw: str) -> TemperatureEvent:
    return TemperatureEvent(raw=raw, source=source, celsius=float(rest[0]))


def _decode_pose(rest: list[str], source: str, raw: str) -> PoseEvent:
    """`po <t> <x> <y> <theta> <vLeft> <vRight>` — at least 6 tokens."""
    t = float(rest[0])
    x = float(rest[1])
    y = float(rest[2])
    theta = float(rest[3])
    v_left = float(rest[4]) if len(rest) > 4 else 0.0
    v_right = float(rest[5]) if len(rest) > 5 else 0.0
    return PoseEvent(raw=raw, source=source, t=t, x=x, y=y, theta=theta, v_left=v_left, v_right=v_right)


def _decode_imu(rest: list[str], source: str, raw: str) -> IMUEvent:
    """`imu <t> <gx> <gy> <gz> <ax> <ay> <az> [tilt]`."""
    t = float(rest[0])
    gyro = (float(rest[1]), float(rest[2]), float(rest[3]))
    accel = (float(rest[4]), float(rest[5]), float(rest[6]))
    tilt = float(rest[7]) if len(rest) > 7 else None
    return IMUEvent(raw=raw, source=source, t=t, gyro=gyro, accel=accel, tilt=tilt)
