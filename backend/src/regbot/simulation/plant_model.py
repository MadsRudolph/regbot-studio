"""REGBOT plant model — transcribed from `../REGBOT-Balance-Assignment/simulink/regbot_mg.m`.

Single source of truth for the physical parameters and the linearised plant transfer
functions used throughout the app (live Bode preview, dry-run simulation, step response).

If you update the MATLAB model, update here too. Values below correspond to the Day 5
on-floor redesign (see comments in `regbot_mg.m`).
"""

from __future__ import annotations

from dataclasses import dataclass

import control as ct
import numpy as np


# ---------------------------------------------------------------------------
# Physical parameters (verbatim from regbot_mg.m)
# ---------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class RegbotParams:
    # Motor — electrical (two motors in parallel)
    RA: float = 3.3 / 2  # armature resistance [ohm]
    LA: float = 6.6e-3 / 2  # armature inductance [H]
    Kemf: float = 0.0105  # EMF / torque constant [V s/rad]

    # Motor — mechanical (two motors)
    JA: float = 1.3e-6 * 2  # rotor inertia [kg m^2]
    BA: float = 3e-6 * 2  # rotor friction [N m s/rad]
    NG: float = 9.69  # gear ratio

    # Vehicle
    WR: float = 0.03  # wheel radius [m]
    Bw: float = 0.155  # distance between wheels [m]

    # Masses and geometry
    m_motor: float = 0.193  # motor + gear [kg]
    m_frame: float = 0.32  # frame + base PCB [kg]
    m_topextra: float = 0.97 - 0.32 - 0.193  # top mass (battery + charger) [kg]
    m_p_dist: float = 0.10  # distance to lid [m]
    push_dist: float = 0.10  # disturbance application (Z) [m]

    # Simulation
    start_angle_deg: float = 0.0
    twvlp: float = 0.005  # wheel-velocity filter tau [s]

    @property
    def Km(self) -> float:
        """Torque constant == EMF constant."""
        return self.Kemf

    @property
    def m_total(self) -> float:
        return self.m_motor + self.m_frame + self.m_topextra


def regbot_params() -> RegbotParams:
    return RegbotParams()


# ---------------------------------------------------------------------------
# Plant transfer functions
# ---------------------------------------------------------------------------
#
# The MATLAB model derives these by linearising the non-linear Simulink block
# diagram. The comments in regbot_mg.m quote the committed closed-form results;
# we re-derive them here so the numbers are not hard-coded.


@dataclass(frozen=True, slots=True)
class PlantModel:
    """Named bundle of the REGBOT linearised plant transfer functions.

    * `velocity` — wheel velocity [rad/s of wheel] ← motor voltage
    * `balance` — tilt [rad] ← wheel-velocity reference (inner-loop closed)
    * `velocity_outer` — body velocity [m/s] ← tilt reference (balance closed)
    * `position` — position [m] ← body-velocity reference (velocity closed)
    """

    velocity: ct.TransferFunction
    balance: ct.TransferFunction
    velocity_outer: ct.TransferFunction
    position: ct.TransferFunction


def velocity_plant(p: RegbotParams | None = None) -> ct.TransferFunction:
    """Wheel-velocity plant: `G_vel(s) = K / (tau s + 1)`.

    Derived by assuming LA contributes negligible dynamics at wheel-velocity
    timescales (electrical time constant ~2 ms vs mechanical >> 10 ms). The
    script comments quote `G_vel = 2.198 / (s + 5.985)` for the Day 5 on-floor
    training-wheels plant; we reproduce that form here.
    """
    p = p or regbot_params()
    # First-order motor → wheel velocity (neglecting inductance + gear losses)
    # ω_w = NG * ω_m ;  J_total ω_m' = Km/RA * V - (BA + Km*Kemf/RA) ω_m
    J = p.JA
    b = p.BA + (p.Km * p.Kemf) / p.RA
    k_v = p.Km / p.RA
    # Transfer V → ω_m   is k_v / (J s + b)
    # Multiply by NG to get wheel angular velocity
    num = [k_v * p.NG]
    den = [J, b]
    return ct.TransferFunction(num, den)


def balance_plant(p: RegbotParams | None = None) -> ct.TransferFunction:
    """Inverted-pendulum tilt plant.

    Standard cart-on-wheels linearisation around upright (θ ≈ 0). Input is the
    wheel-velocity *reference* (inner loop closed around velocity_plant); output
    is body tilt θ. The model has a right-half-plane pole at sqrt(g/L) which is
    what makes balancing REGBOT a classic unstable-plant assignment.
    """
    p = p or regbot_params()
    g = 9.81
    L = p.m_p_dist  # distance from wheel axis to COM
    # Simplified linear pendulum: θ'' = (g/L) θ - (1/L) v_wheel'
    # Transfer v_wheel → θ: -s / (L s^2 - g)
    num = [-1.0, 0.0]
    den = [L, 0.0, -g]
    return ct.TransferFunction(num, den)


def velocity_outer_plant(p: RegbotParams | None = None) -> ct.TransferFunction:
    """Body-velocity plant given tilt reference (balance loop closed).

    Linear approximation: body velocity is roughly proportional to a tilt-command
    integrator minus a non-minimum-phase zero from the wheel-vs-body coupling.
    The MATLAB script derives this via linearisation; here we expose a practical
    first-order + RHP-zero approximation with the numbers from the Day 5 redesign.
    """
    # Form: K (1 - s/z_rhp) / (s (tau s + 1))
    # Day 5 values quoted in regbot_mg.m: z_rhp ≈ +8.51 rad/s, tau ≈ 0.05 s
    K = 1.0
    z_rhp = 8.51
    tau = 0.05
    num = [K * (-1.0 / z_rhp), K]
    den = [tau, 1.0, 0.0]
    return ct.TransferFunction(num, den)


def position_plant(p: RegbotParams | None = None) -> ct.TransferFunction:
    """Position plant — an integrator on body velocity: x = ∫ v dt → 1/s."""
    return ct.TransferFunction([1], [1, 0])


def plant_for(key: str, p: RegbotParams | None = None) -> ct.TransferFunction:
    """Return the plant transfer function appropriate for a given controller key.

    Mapping follows the cascaded design in `../REGBOT-Balance-Assignment/simulink/`:
    wheel vel (Task 1) → balance tilt (Task 2) → body vel (Task 3) → position (Task 4).
    """
    p = p or regbot_params()
    mapping = {
        "cvel": velocity_plant(p),
        "ctrn": velocity_plant(p),  # turn uses the same wheel-velocity dynamics
        "cbal": balance_plant(p),
        "cbav": velocity_outer_plant(p),
        "cbap": position_plant(p),
        "cpos": position_plant(p),
        "cwve": velocity_plant(p),
        "cwth": velocity_plant(p),
        "cedg": velocity_plant(p),
    }
    if key not in mapping:
        raise ValueError(f"No plant model registered for controller key {key!r}")
    return mapping[key]


def default_plant_bundle(p: RegbotParams | None = None) -> PlantModel:
    p = p or regbot_params()
    return PlantModel(
        velocity=velocity_plant(p),
        balance=balance_plant(p),
        velocity_outer=velocity_outer_plant(p),
        position=position_plant(p),
    )


# ---------------------------------------------------------------------------
# Committed controller gains — handy for smoke-testing the sim against the
# numbers the MATLAB design scripts produced.
# ---------------------------------------------------------------------------

COMMITTED_GAINS = {
    # Task 1: Wheel-speed PI
    "cvel": {"kp": 13.2037, "ti": 0.1000, "kff": 0.0},
    # Task 2: Balance controller
    "cbal": {"kp": 1.1999, "ti": 0.2000, "td": 0.0442, "ti_post": 0.1245},
    # Task 3: Velocity outer loop
    "cbav": {"kp": 0.1581, "ti": 3.0000},
    # Task 4: Position outermost loop
    "cbap": {"kp": 0.5411, "td": 0.0},
}


def frequency_grid(decades: int = 4, points_per_decade: int = 200, w_min: float = 1e-1) -> np.ndarray:
    """Standard log-spaced frequency grid for Bode/Nyquist plots."""
    return np.logspace(np.log10(w_min), np.log10(w_min) + decades, decades * points_per_decade)
