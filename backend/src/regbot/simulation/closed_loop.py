"""Convert a Controller (domain) + plant (TF) into an open/closed-loop TF."""

from __future__ import annotations

import control as ct

from regbot.domain.controller import Controller, ControllerTFSpec


def build_controller_tf(spec: ControllerTFSpec) -> ct.TransferFunction:
    """Build `C(s)` from a ControllerTFSpec.

    Structure (matches `regbot.domain.controller`):

        C(s) = pre_filter(s) · [ kp · integrator(s) · lead_fwd(s) ] · post_integrator(s)

    The feedback-path lead (`lead_back`) is handled separately by the closed-loop
    builder below because it sits inside the feedback path, not in series with C.
    The feedforward path is also applied by the closed-loop builder.
    """
    tf = ct.TransferFunction([spec.kp if spec.kp != 0 else 1.0], [1])

    if spec.pre_filter is not None:
        tau_z, tau_p = spec.pre_filter
        tf = _lead_lag_tf(tau_z, tau_p) * tf

    if spec.integrator is not None:
        tau, _limit = spec.integrator
        tf = tf * _integrator_tf(tau)

    if spec.lead_fwd is not None:
        tau_z, tau_p = spec.lead_fwd
        tf = tf * _lead_lag_tf(tau_z, tau_p)

    if spec.post_integrator is not None:
        tau, _limit = spec.post_integrator
        tf = tf * _integrator_tf(tau)

    return tf


def build_closed_loop(controller: Controller, plant: ct.TransferFunction) -> ct.TransferFunction:
    """Build `T(s) = C(s) P(s) / (1 + C(s) P(s) H(s))` where H is the feedback lead.

    If `lead_back` is disabled, H = 1 and this is the standard unity-feedback loop.
    """
    spec = controller.to_transfer_function_blocks()
    C = build_controller_tf(spec)

    if spec.lead_back is not None:
        tau_z, tau_p = spec.lead_back
        H = _lead_lag_tf(tau_z, tau_p)
    else:
        H = ct.TransferFunction([1], [1])

    open_loop = C * plant * H
    return ct.feedback(open_loop, 1)


def open_loop(controller: Controller, plant: ct.TransferFunction) -> ct.TransferFunction:
    """L(s) = C(s) · P(s) — used for Bode/Nyquist margin analysis."""
    spec = controller.to_transfer_function_blocks()
    C = build_controller_tf(spec)
    return C * plant


# ---------------------------------------------------------------------------
# Transfer-function primitives
# ---------------------------------------------------------------------------


def _integrator_tf(tau: float) -> ct.TransferFunction:
    """1 / (tau s) — classic I action. If tau == 0, returns unity."""
    if tau <= 0:
        return ct.TransferFunction([1], [1])
    return ct.TransferFunction([1], [tau, 0])


def _lead_lag_tf(tau_zero: float, tau_pole: float) -> ct.TransferFunction:
    """(tau_zero s + 1) / (tau_pole s + 1).

    If both are zero, returns unity. If tau_pole == 0 and tau_zero > 0, returns
    a pure differentiator (tau_z s + 1) — note this is improper and python-control
    will warn; callers should handle that at the UI level.
    """
    if tau_zero == 0 and tau_pole == 0:
        return ct.TransferFunction([1], [1])
    num = [tau_zero, 1] if tau_zero != 0 else [1]
    den = [tau_pole, 1] if tau_pole != 0 else [1]
    return ct.TransferFunction(num, den)
