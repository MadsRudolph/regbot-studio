"""Smoke tests for the simulation layer — verify Bode/step return the right shape
and that the committed gains from regbot_mg.m produce sane margins on cvel."""

import numpy as np

from regbot.domain.controller import (
    Controller,
    IntegratorConfig,
)
from regbot.simulation import bode, step, velocity_plant
from regbot.simulation.plant_model import regbot_params


def test_velocity_plant_is_first_order_with_positive_gain():
    p = regbot_params()
    g = velocity_plant(p)
    # At DC, G_vel(0) = NG * k_v / b — should be positive
    dc = g(0).real
    assert dc > 0


def test_bode_on_committed_cvel_has_reasonable_margins():
    # From regbot_mg.m: Kpwv = 13.2037, tiwv = 0.10 targeting wc ≈ 30 rad/s, PM ≥ 60°
    ctrl = Controller(
        key="cvel",
        name="wheel velocity",
        enabled=True,
        kp=13.2037,
        integrator=IntegratorConfig(enabled=True, tau=0.10, limit=1.0),
    )
    result = bode(ctrl, which="open")
    assert result.omega.size > 0
    assert result.magnitude_db.size == result.omega.size
    # Phase margin should be positive (stable design) and within 20-90 deg
    assert result.phase_margin_deg is not None
    assert 20.0 < result.phase_margin_deg < 90.0


def test_step_response_produces_a_finite_trajectory():
    ctrl = Controller(
        key="cvel",
        name="wheel velocity",
        enabled=True,
        kp=13.2037,
        integrator=IntegratorConfig(enabled=True, tau=0.10, limit=1.0),
    )
    result = step(ctrl, duration=2.0, n=400)
    assert result.time.size == 400
    assert np.all(np.isfinite(result.output))
    # A stable closed loop to a unit step should settle near 1
    assert 0.9 < result.output[-1] < 1.1
