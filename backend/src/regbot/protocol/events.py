"""Typed events produced by the protocol decoder.

Each event carries the fields we care about in the backend + UI. The raw line
and source tag are preserved for debugging. Additional event types can be added
here as we port more of the legacy decoder branches.
"""

from __future__ import annotations

from typing import Annotated, Literal, Union

from pydantic import BaseModel, Field


class _EventBase(BaseModel):
    raw: str = ""
    source: str = ""


class HeartbeatEvent(_EventBase):
    type: Literal["heartbeat"] = "heartbeat"
    teensy_time: float
    device_id: int
    revision: int
    battery_voltage: float
    state: int
    hw_type: int
    cpu_load: float


class NameEvent(_EventBase):
    type: Literal["name"] = "name"
    device_type: str
    name: str


class VersionEvent(_EventBase):
    type: Literal["version"] = "version"
    version: str


class TemperatureEvent(_EventBase):
    type: Literal["temperature"] = "temperature"
    celsius: float


class PoseEvent(_EventBase):
    type: Literal["pose"] = "pose"
    t: float
    x: float
    y: float
    theta: float
    v_left: float
    v_right: float


class IMUEvent(_EventBase):
    type: Literal["imu"] = "imu"
    t: float
    gyro: tuple[float, float, float]
    accel: tuple[float, float, float]
    tilt: float | None = None


class LogSampleEvent(_EventBase):
    type: Literal["log_sample"] = "log_sample"
    t: float
    values: list[float]


class MessageEvent(_EventBase):
    """Free-form textual message from the robot (`message ...`)."""

    type: Literal["message"] = "message"
    text: str


class UnknownEvent(_EventBase):
    """Line passed framing + CRC but no decoder recognised the command."""

    type: Literal["unknown"] = "unknown"
    command: str


Event = Annotated[
    Union[
        HeartbeatEvent,
        NameEvent,
        VersionEvent,
        TemperatureEvent,
        PoseEvent,
        IMUEvent,
        LogSampleEvent,
        MessageEvent,
        UnknownEvent,
    ],
    Field(discriminator="type"),
]
