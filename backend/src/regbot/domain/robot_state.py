"""Live state of the connected robot — derived from heartbeat + name events."""

from __future__ import annotations

from enum import IntEnum
from typing import Literal

from pydantic import BaseModel, Field


class RobotStateEnum(IntEnum):
    """Mirrors the state codes from the Teensy firmware (see umain.py::415–437)."""

    EMERGENCY = -1
    STOPPED = 0
    RC_1 = 1
    RC_2 = 2
    # 3..9 = user programs running
    MISSION = 10
    # >10 = test run with id (state - 10)


class RobotState(BaseModel):
    connected: bool = False
    transport: Literal["none", "usb", "wifi"] = "none"

    device_id: int = -1
    name: str = "noname"
    device_type: str = "regbot"
    firmware_version: str = ""

    teensy_time: float = -1.0
    battery_voltage: float = 0.0
    state: int = 0  # raw state code
    cpu_load: float = 0.0
    hw_type: int = 0

    last_heartbeat_at: float | None = Field(
        None, description="monotonic time of most recent heartbeat"
    )

    def state_label(self) -> str:
        if self.state < 0:
            return "Emergency"
        if self.state == 0:
            return "Stopped"
        if self.state in (1, 2):
            return "RC"
        if self.state == 10:
            return "Mission"
        if self.state > 10:
            return f"Test run ({self.state - 10})"
        return "Running"
