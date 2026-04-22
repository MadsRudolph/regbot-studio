"""Parse REGBOT text-format log files (the ones produced by the legacy GUI's
'Log → Save' button and consumed by the MATLAB helper scripts).

Standard log has 18 columns — see `../REGBOT-Balance-Assignment/logs/*.txt`:

    1    time [s]
    2    mission index
    3    state
    4    thread/line
    5    events (hex bit-flags)
    6-7  motor velocity ref   left, right [m/s]
    8-9  motor voltage        left, right [V]
    10-11 wheel velocity      left, right [m/s]
    12-13 wheel delay         left, right [s]
    14-15 pose                x, y [m]
    16    pose heading        [rad]
    17    tilt                [rad]
    18    battery voltage     [V]

If the column count differs from 18 we fall back to unnamed series `c1..cN`
so the rest of the pipeline still works on custom log schemas.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Sequence


# Canonical schema — keep these keys stable; the frontend auto-plot uses them.
STANDARD_SCHEMA: list[tuple[str, str, str]] = [
    # (key, label, unit)
    ("time", "Time", "s"),
    ("mission", "Mission", ""),
    ("state", "State", ""),
    ("thread_line", "Thread/line", ""),
    ("events_hex", "Events", ""),
    ("vel_ref_left", "Velocity ref (L)", "m/s"),
    ("vel_ref_right", "Velocity ref (R)", "m/s"),
    ("voltage_left", "Motor voltage (L)", "V"),
    ("voltage_right", "Motor voltage (R)", "V"),
    ("wheel_vel_left", "Wheel velocity (L)", "m/s"),
    ("wheel_vel_right", "Wheel velocity (R)", "m/s"),
    ("delay_left", "Wheel delay (L)", "s"),
    ("delay_right", "Wheel delay (R)", "s"),
    ("pose_x", "Pose x", "m"),
    ("pose_y", "Pose y", "m"),
    ("pose_heading", "Heading", "rad"),
    ("tilt", "Tilt", "rad"),
    ("battery", "Battery", "V"),
]


@dataclass(frozen=True, slots=True)
class LogSeries:
    key: str
    label: str = ""
    unit: str = ""
    values: Sequence[float] = ()


@dataclass
class ParsedLog:
    filename: str
    header_lines: list[str] = field(default_factory=list)
    time: list[float] = field(default_factory=list)
    series: dict[str, LogSeries] = field(default_factory=dict)
    duration: float = 0.0
    sample_count: int = 0
    schema: str = "standard18"  # or "generic"

    def to_jsonable(self) -> dict[str, object]:
        return {
            "filename": self.filename,
            "headerLines": self.header_lines,
            "duration": self.duration,
            "sampleCount": self.sample_count,
            "schema": self.schema,
            "time": self.time,
            "series": [
                {"key": s.key, "label": s.label, "unit": s.unit, "values": list(s.values)}
                for s in self.series.values()
            ],
        }


def parse_log_file(path: Path) -> ParsedLog:
    return parse_log_text(path.read_text(encoding="utf-8", errors="replace"), filename=path.name)


def parse_log_text(text: str, filename: str = "log.txt") -> ParsedLog:
    header: list[str] = []
    rows: list[list[float]] = []

    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("%"):
            header.append(line)
            continue
        tokens = line.split()
        values: list[float] = []
        for tok in tokens:
            if tok.lower().startswith("0x"):
                try:
                    values.append(float(int(tok, 16)))
                except ValueError:
                    values.append(float("nan"))
            else:
                try:
                    values.append(float(tok))
                except ValueError:
                    values.append(float("nan"))
        if values:
            rows.append(values)

    if not rows:
        return ParsedLog(filename=filename, header_lines=header)

    n_cols = min(len(r) for r in rows)  # be defensive against trailing-space lines
    if n_cols >= 18:
        schema = STANDARD_SCHEMA
        schema_name = "standard18"
    else:
        schema = [
            ("time" if i == 0 else f"c{i + 1}", f"c{i + 1}" if i else "Time", "" if i else "s")
            for i in range(n_cols)
        ]
        schema_name = "generic"

    n_rows = len(rows)
    columns: list[list[float]] = [[0.0] * n_rows for _ in range(n_cols)]
    for r, row in enumerate(rows):
        for c in range(n_cols):
            columns[c][r] = row[c]

    series: dict[str, LogSeries] = {}
    for i, (key, label, unit) in enumerate(schema[:n_cols]):
        series[key] = LogSeries(key=key, label=label, unit=unit, values=columns[i])

    time_values = list(columns[0])
    duration = time_values[-1] - time_values[0] if time_values else 0.0

    return ParsedLog(
        filename=filename,
        header_lines=header,
        time=time_values,
        series=series,
        duration=duration,
        sample_count=n_rows,
        schema=schema_name,
    )


