"""Mission persistence — one JSON file per mission under `data/missions/`."""

from __future__ import annotations

import re
from pathlib import Path

from regbot.domain.mission import Mission


class MissionStore:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, name: str) -> Path:
        safe = re.sub(r"[^a-zA-Z0-9_\-]", "_", name)
        return self.root / f"{safe}.json"

    def list(self) -> list[str]:
        return sorted(p.stem for p in self.root.glob("*.json"))

    def load(self, name: str) -> Mission:
        path = self._path(name)
        if not path.exists():
            raise FileNotFoundError(name)
        return Mission.model_validate_json(path.read_text(encoding="utf-8"))

    def save(self, mission: Mission) -> Path:
        path = self._path(mission.name)
        path.write_text(mission.model_dump_json(indent=2), encoding="utf-8")
        return path

    def delete(self, name: str) -> None:
        p = self._path(name)
        if p.exists():
            p.unlink()
