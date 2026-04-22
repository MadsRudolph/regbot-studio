"""Runs store — persisted log bundles.

A run is a directory under `data/runs/<id>/` containing:

- `raw.txt`      the original log file as uploaded
- `parsed.json`  the output of `parse_log_file()` for quick reload
- `meta.json`    human metadata: name, description, notes, timestamps

Bundles are timestamped at import time so imports are naturally ordered.
"""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime
from pathlib import Path

from pydantic import BaseModel, Field

from regbot.stores.log_parser import ParsedLog, parse_log_text


class RunMeta(BaseModel):
    id: str
    name: str
    description: str = ""
    filename: str
    created_at: datetime = Field(default_factory=datetime.utcnow)
    duration: float = 0.0
    sample_count: int = 0
    schema: str = "standard18"


class RunStore:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def _dir(self, run_id: str) -> Path:
        return self.root / _safe_id(run_id)

    def list(self) -> list[RunMeta]:
        runs: list[RunMeta] = []
        for d in sorted(self.root.iterdir()):
            if not d.is_dir():
                continue
            meta_path = d / "meta.json"
            if not meta_path.exists():
                continue
            try:
                runs.append(RunMeta.model_validate_json(meta_path.read_text(encoding="utf-8")))
            except Exception:
                continue
        # newest first
        runs.sort(key=lambda r: r.created_at, reverse=True)
        return runs

    def get_meta(self, run_id: str) -> RunMeta:
        meta_path = self._dir(run_id) / "meta.json"
        if not meta_path.exists():
            raise FileNotFoundError(run_id)
        return RunMeta.model_validate_json(meta_path.read_text(encoding="utf-8"))

    def get_parsed(self, run_id: str) -> dict:
        parsed_path = self._dir(run_id) / "parsed.json"
        if not parsed_path.exists():
            raise FileNotFoundError(run_id)
        return json.loads(parsed_path.read_text(encoding="utf-8"))

    def delete(self, run_id: str) -> None:
        d = self._dir(run_id)
        if d.exists():
            for f in d.iterdir():
                f.unlink()
            d.rmdir()

    def import_log(self, *, name: str, filename: str, text: str, description: str = "") -> RunMeta:
        parsed: ParsedLog = parse_log_text(text, filename=filename)
        run_id = _make_id(name)
        d = self._dir(run_id)
        d.mkdir(parents=True, exist_ok=True)
        (d / "raw.txt").write_text(text, encoding="utf-8")
        (d / "parsed.json").write_text(
            json.dumps(parsed.to_jsonable()), encoding="utf-8"
        )
        meta = RunMeta(
            id=run_id,
            name=name,
            description=description,
            filename=filename,
            duration=parsed.duration,
            sample_count=parsed.sample_count,
            schema=parsed.schema,
        )
        (d / "meta.json").write_text(meta.model_dump_json(indent=2), encoding="utf-8")
        return meta


def _safe_id(s: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_\-]", "_", s)


def _make_id(name: str) -> str:
    ts = datetime.utcnow().strftime("%Y%m%d-%H%M%S")
    slug = _safe_id(name)[:40] or "run"
    suffix = uuid.uuid4().hex[:4]
    return f"{ts}_{slug}_{suffix}"
