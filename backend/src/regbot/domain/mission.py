"""Mission — a sequence of MissionLine steps the robot executes autonomously."""

from __future__ import annotations

from pydantic import BaseModel, Field


class MissionLine(BaseModel):
    """Single mission step. Mirrors the per-line parameters of `../regbot_gui/umission.py`.

    Fields are intentionally optional so the UI can build partial lines incrementally.
    The encoder (regbot.protocol.encoder) is responsible for turning this into the
    Teensy's line format (comma-separated with `:` continuation conditions).
    """

    index: int = 0
    comment: str = ""

    # Primary motion command
    velocity: float | None = None  # m/s
    acceleration: float | None = None  # m/s^2
    turn_rate: float | None = None  # rad/s
    balance: bool = False

    # Continuation conditions (mission advances when any is met)
    distance: float | None = None  # m
    time: float | None = None  # s
    turn: float | None = None  # rad
    velocity_abs: float | None = None  # |v|>= threshold
    line_crossed: bool = False
    ir_distance: float | None = None

    # Actuators
    servo_channel: int | None = None
    servo_position: int | None = None  # -2000..+2000

    # Analysis helpers
    chirp_amplitude: float | None = None
    chirp_start_freq: float | None = None
    chirp_end_freq: float | None = None
    chirp_duration: float | None = None


class Mission(BaseModel):
    name: str
    description: str = ""
    lines: list[MissionLine] = Field(default_factory=list)
