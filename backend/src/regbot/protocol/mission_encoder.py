"""Serialize `MissionLine` / `Mission` into the Teensy's mission-line format.

The legacy GUI's format (from `../regbot_gui/umission.py::toString`) is:

    "vel=0.3, acc=1.0, bal=1 : dist=0.5, time=2.0"

Two halves separated by `:`
  - LEFT half — actions (comma-separated `key=value`)
  - RIGHT half — continuation conditions (comma-separated, `=` / `<` / `>` ops)

Only fields that are set (not None) are emitted. If a line has no conditions,
the `:` is omitted.
"""

from __future__ import annotations

from regbot.domain.mission import Mission, MissionLine


def encode_mission_line(line: MissionLine) -> str:
    actions: list[str] = []
    if line.velocity is not None:
        actions.append(f"vel={_num(line.velocity)}")
    if line.acceleration is not None:
        actions.append(f"acc={_num(line.acceleration)}")
    if line.turn_rate is not None:
        actions.append(f"tr={_num(line.turn_rate)}")
    if line.balance:
        actions.append("bal=1")
    if line.servo_channel is not None and line.servo_position is not None:
        actions.append(f"servo={line.servo_channel}")
        actions.append(f"pservo={line.servo_position}")
    if line.chirp_amplitude is not None:
        actions.append(f"chirp={_num(line.chirp_amplitude)}")

    conditions: list[str] = []
    if line.distance is not None:
        conditions.append(f"dist={_num(line.distance)}")
    if line.time is not None:
        conditions.append(f"time={_num(line.time)}")
    if line.turn is not None:
        conditions.append(f"turn={_num(line.turn)}")
    if line.velocity_abs is not None:
        conditions.append(f"vel>{_num(line.velocity_abs)}")
    if line.ir_distance is not None:
        conditions.append(f"ir1<{_num(line.ir_distance)}")
    if line.line_crossed:
        conditions.append("xl=1")

    left = ", ".join(actions)
    right = ", ".join(conditions)
    if right:
        return f"{left} : {right}" if left else f": {right}"
    return left


def encode_mission(mission: Mission) -> list[str]:
    """Return a list of `mline <index> <content>` payloads, one per line.

    Terminate each with `\\n` before CRC-framing; the caller is expected to
    frame and send each line individually (matching how the legacy GUI did it).
    """
    out: list[str] = []
    for i, line in enumerate(mission.lines):
        content = encode_mission_line(line)
        out.append(f"mline {i} {content}\n")
    out.append("mgo\n")  # tell the robot "start running the mission"
    return out


def _num(v: float) -> str:
    if v == int(v):
        return f"{int(v)}"
    # Trim trailing zeros, keep up to 4 decimals
    return f"{v:.4f}".rstrip("0").rstrip(".")
