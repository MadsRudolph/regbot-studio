"""Bode / Nyquist / step-response wrappers — the heart of features #1 and #8.

Everything here returns plain numpy arrays shaped for direct JSON serialisation
to the frontend's Plotly components.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import control as ct
import numpy as np

from regbot.domain.controller import Controller
from regbot.simulation.closed_loop import build_closed_loop, open_loop
from regbot.simulation.plant_model import frequency_grid, plant_for


LoopChoice = Literal["open", "closed"]


@dataclass(frozen=True, slots=True)
class BodeResult:
    omega: np.ndarray  # rad/s
    magnitude_db: np.ndarray
    phase_deg: np.ndarray
    gain_crossover: float | None  # rad/s where |L| = 0 dB
    phase_crossover: float | None  # rad/s where phase = -180
    gain_margin_db: float | None
    phase_margin_deg: float | None

    def to_jsonable(self) -> dict[str, object]:
        return {
            "omega": self.omega.tolist(),
            "magnitudeDb": self.magnitude_db.tolist(),
            "phaseDeg": self.phase_deg.tolist(),
            "gainCrossover": self.gain_crossover,
            "phaseCrossover": self.phase_crossover,
            "gainMarginDb": self.gain_margin_db,
            "phaseMarginDeg": self.phase_margin_deg,
        }


@dataclass(frozen=True, slots=True)
class StepResult:
    time: np.ndarray  # s
    output: np.ndarray
    rise_time: float | None
    settling_time: float | None
    overshoot_pct: float | None
    steady_state: float | None

    def to_jsonable(self) -> dict[str, object]:
        return {
            "time": self.time.tolist(),
            "output": self.output.tolist(),
            "riseTime": self.rise_time,
            "settlingTime": self.settling_time,
            "overshootPct": self.overshoot_pct,
            "steadyState": self.steady_state,
        }


@dataclass(frozen=True, slots=True)
class NyquistResult:
    real: np.ndarray
    imag: np.ndarray

    def to_jsonable(self) -> dict[str, object]:
        return {"real": self.real.tolist(), "imag": self.imag.tolist()}


def _loop_tf(controller: Controller, which: LoopChoice) -> ct.TransferFunction:
    plant = plant_for(controller.key)
    if which == "open":
        return open_loop(controller, plant)
    return build_closed_loop(controller, plant)


def bode(controller: Controller, *, which: LoopChoice = "open") -> BodeResult:
    """Magnitude/phase of L(s) or T(s) plus standard stability margins.

    `which="open"` is the usual choice when designing a compensator: margins come
    from the open-loop L(s) = C(s)P(s). Use `which="closed"` to inspect T(s).
    """
    tf = _loop_tf(controller, which)
    w = frequency_grid()
    mag, phase, _ = ct.frequency_response(tf, w)
    mag_db = 20.0 * np.log10(np.asarray(mag))
    phase_deg = np.rad2deg(np.asarray(phase))

    gm = pm = wg = wp = None
    try:
        margins = ct.margin(tf)
        gm_linear, pm_deg, wp_rad, wg_rad = margins  # gm is linear, not dB
        gm = float(20.0 * np.log10(gm_linear)) if np.isfinite(gm_linear) and gm_linear > 0 else None
        pm = float(pm_deg) if np.isfinite(pm_deg) else None
        wg = float(wg_rad) if np.isfinite(wg_rad) and wg_rad > 0 else None
        wp = float(wp_rad) if np.isfinite(wp_rad) and wp_rad > 0 else None
    except Exception:
        pass

    return BodeResult(
        omega=w,
        magnitude_db=mag_db,
        phase_deg=phase_deg,
        gain_crossover=wg,
        phase_crossover=wp,
        gain_margin_db=gm,
        phase_margin_deg=pm,
    )


def step(controller: Controller, *, duration: float = 5.0, n: int = 1000) -> StepResult:
    """Unit-step response of the *closed* loop."""
    tf = _loop_tf(controller, "closed")
    t = np.linspace(0.0, duration, n)
    t_out, y = ct.step_response(tf, T=t)

    y = np.asarray(y).squeeze()
    ss = float(y[-1]) if len(y) else None

    # Rise time: 10% → 90% of steady state
    rise_time = None
    settling_time = None
    overshoot = None
    if ss is not None and abs(ss) > 1e-9:
        try:
            y_norm = y / ss
            above_10 = np.argmax(y_norm >= 0.1)
            above_90 = np.argmax(y_norm >= 0.9)
            if above_90 > above_10 > 0:
                rise_time = float(t_out[above_90] - t_out[above_10])
            # Settling: within 2% of steady state for remainder
            tol = 0.02 * abs(ss)
            within = np.abs(y - ss) <= tol
            if within.any():
                # last index OUTSIDE the tolerance band
                outside = np.where(~within)[0]
                last_out = int(outside[-1]) if len(outside) else -1
                if last_out < len(t_out) - 1:
                    settling_time = float(t_out[last_out + 1])
            # Overshoot
            peak = float(np.max(y))
            if peak > ss:
                overshoot = float((peak - ss) / ss * 100.0)
        except Exception:
            pass

    return StepResult(
        time=np.asarray(t_out),
        output=y,
        rise_time=rise_time,
        settling_time=settling_time,
        overshoot_pct=overshoot,
        steady_state=ss,
    )


def nyquist(controller: Controller) -> NyquistResult:
    """Nyquist plot of the open-loop L(s)."""
    tf = _loop_tf(controller, "open")
    w = frequency_grid()
    resp = ct.frequency_response(tf, w)
    h = resp.fresp[0, 0, :] if hasattr(resp, "fresp") else np.asarray(resp[2])
    return NyquistResult(real=np.real(h), imag=np.imag(h))
