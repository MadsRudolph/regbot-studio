"""Typed commands the backend sends to the Teensy."""

from __future__ import annotations

from typing import Annotated, Literal, Union

from pydantic import BaseModel, Field


class SubscribeCommand(BaseModel):
    type: Literal["subscribe"] = "subscribe"
    topic: str
    interval_ms: int  # 0 disables, -1 = subscribe to every sample


class StartCommand(BaseModel):
    type: Literal["start"] = "start"


class StopCommand(BaseModel):
    type: Literal["stop"] = "stop"


class SaveFlashCommand(BaseModel):
    """Persist current settings to Teensy EEPROM."""

    type: Literal["save_flash"] = "save_flash"


class RawCommand(BaseModel):
    """Escape hatch: send an already-formatted line (no newline)."""

    type: Literal["raw"] = "raw"
    line: str


Command = Annotated[
    Union[
        SubscribeCommand,
        StartCommand,
        StopCommand,
        SaveFlashCommand,
        RawCommand,
    ],
    Field(discriminator="type"),
]
