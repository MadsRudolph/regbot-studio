"""Controller presets — named bundles of all 9 Controller configs, stored as JSON."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from pydantic import BaseModel, Field

from regbot.domain.controller import CONTROLLER_KEYS, Controller


class Preset(BaseModel):
    name: str
    description: str = ""
    created_at: datetime = Field(default_factory=datetime.utcnow)
    controllers: dict[str, Controller]  # key → Controller


class PresetStore:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, name: str) -> Path:
        safe = "".join(c if c.isalnum() or c in "-_" else "_" for c in name)
        return self.root / f"{safe}.json"

    def list(self) -> list[str]:
        return sorted(p.stem for p in self.root.glob("*.json"))

    def load(self, name: str) -> Preset:
        path = self._path(name)
        if not path.exists():
            raise FileNotFoundError(f"No preset named {name!r}")
        return Preset.model_validate_json(path.read_text(encoding="utf-8"))

    def save(self, preset: Preset) -> Path:
        path = self._path(preset.name)
        path.write_text(preset.model_dump_json(indent=2), encoding="utf-8")
        return path

    def delete(self, name: str) -> None:
        path = self._path(name)
        if path.exists():
            path.unlink()

    @staticmethod
    def default_preset(name: str = "default") -> Preset:
        """Preset with all 9 controllers at their pydantic defaults (i.e., disabled)."""
        ctrls = {key: Controller.default_for(key) for key in CONTROLLER_KEYS}
        return Preset(name=name, description="All controllers disabled — safe baseline", controllers=ctrls)
