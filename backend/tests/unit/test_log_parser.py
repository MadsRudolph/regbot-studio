"""Verify the log parser against real REGBOT logs from the Balance Assignment repo."""

from pathlib import Path

import pytest

from regbot.stores.log_parser import parse_log_file, STANDARD_SCHEMA


REAL_LOGS = (
    Path(__file__).resolve().parents[3].parent
    / "REGBOT-Balance-Assignment"
    / "logs"
)


@pytest.mark.skipif(not REAL_LOGS.exists(), reason="REGBOT-Balance-Assignment repo not available in this checkout")
def test_parses_wheel_speed_log():
    log = next(REAL_LOGS.glob("test0_wheel_speed*.txt"))
    parsed = parse_log_file(log)

    assert parsed.schema == "standard18"
    assert parsed.sample_count > 100
    assert parsed.duration > 0.5
    # standard 18 columns → 18 named series
    assert len(parsed.series) == len(STANDARD_SCHEMA)
    # key series the auto-plot depends on
    for key in ("time", "vel_ref_left", "wheel_vel_left", "voltage_left", "tilt", "battery"):
        assert key in parsed.series
        assert len(parsed.series[key].values) == parsed.sample_count


@pytest.mark.skipif(not REAL_LOGS.exists(), reason="REGBOT-Balance-Assignment repo not available")
def test_parses_balance_log_with_tilt():
    log = next(REAL_LOGS.glob("test3a_balance_rest*.txt"))
    parsed = parse_log_file(log)
    tilt = parsed.series["tilt"].values
    # balance tests should have non-trivial tilt values at some point
    assert any(abs(v) > 0.01 for v in tilt)


def test_hex_events_column_is_parsed_as_number():
    from regbot.stores.log_parser import parse_log_text

    text = """%% header
0.01 2 1 0 0x3f -0.04 -0.04 -1.0 -1.0 0 0 0 0 0 0 0 0 12.3
0.02 2 1 0 0x0  -0.05 -0.05 -1.1 -1.1 0 0 0 0 0 0 0 0 12.3
"""
    parsed = parse_log_text(text, filename="tiny.txt")
    events = parsed.series["events_hex"].values
    assert events[0] == 63  # 0x3f
    assert events[1] == 0
