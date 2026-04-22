"""Keeps a live `RobotState` up to date from incoming heartbeat / name events."""

from __future__ import annotations

import time

from regbot.domain.robot_state import RobotState
from regbot.protocol import Event, HeartbeatEvent, NameEvent, VersionEvent


class RobotStateTracker:
    def __init__(self) -> None:
        self.state = RobotState()

    def handle(self, event: Event) -> None:
        if isinstance(event, HeartbeatEvent):
            self.state = self.state.model_copy(
                update={
                    "connected": True,
                    "teensy_time": event.teensy_time,
                    "device_id": event.device_id,
                    "battery_voltage": event.battery_voltage,
                    "state": event.state,
                    "cpu_load": event.cpu_load,
                    "hw_type": event.hw_type,
                    "last_heartbeat_at": time.monotonic(),
                }
            )
        elif isinstance(event, NameEvent):
            self.state = self.state.model_copy(
                update={"device_type": event.device_type, "name": event.name}
            )
        elif isinstance(event, VersionEvent):
            self.state = self.state.model_copy(update={"firmware_version": event.version})

    def mark_disconnected(self) -> None:
        self.state = self.state.model_copy(update={"connected": False, "transport": "none"})
