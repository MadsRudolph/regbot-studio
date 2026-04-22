"""Typed Controller domain model — replaces ucontrol.py::UControlUnit.

A REGBOT controller is a cascade:

    r --[pre-filter]-->(+)--[Kp]--[int]--[lead-fwd]-->(+)-->[out-limit]--> u
                        |                              ^
                        |       +----[lead-back]-------+
                        |       |
                        +--(-)--+ feedback from y
                        + [ff-path]  (optional, from r → output via ffKp)

Each of the following stages is independently enable-able:

* `kp`            — raw proportional gain
* `integrator`    — 1/(tau_i s) with optional clamp
* `lead_fwd`      — (tau_z s + 1) / (tau_p s + 1), forward path
* `lead_back`     — (tau_z s + 1) / (tau_p s + 1), feedback path
* `pre_filter`    — pole-zero filter on the reference before it enters
* `post_integrator` — extra integrator after Kp (balance loops use this)
* `feedforward`   — separate ff gain from r → output, optionally filtered
* `output_limit`  — hard clip on u

The legacy ini layout (regbot.ini) keyed these by short 4-char codes — see
`CONTROLLER_KEYS` below.
"""

from __future__ import annotations

from typing import Final

from pydantic import BaseModel, Field


CONTROLLER_KEYS: Final[dict[str, str]] = {
    "cvel": "Wheel velocity (left & right)",
    "ctrn": "Heading",
    "cwve": "IR forward distance",
    "cwth": "Wall distance",
    "cpos": "Position (drive distance)",
    "cedg": "Line edge",
    "cbal": "Balance",
    "cbav": "Balance velocity",
    "cbap": "Balance position",
}


class IntegratorConfig(BaseModel):
    """First-order integrator: 1/(tau s), optionally clamped to ±limit."""

    enabled: bool = False
    tau: float = Field(0.1, ge=0.0)
    limit: float = Field(1.0, ge=0.0)
    # Legacy field: "and zero" places a zero at the integrator output
    # (becomes a PI rather than a pure I). Preserved for regbot.ini compat.
    and_zero: bool = False


class LeadLagConfig(BaseModel):
    """Lead/lag compensator: (tau_z s + 1) / (tau_p s + 1)."""

    enabled: bool = False
    tau_zero: float = Field(0.0, ge=0.0)
    tau_pole: float = Field(0.0, ge=0.0)


class FeedforwardConfig(BaseModel):
    """Feedforward path: kp from reference to output, optionally filtered."""

    enabled: bool = False
    kp: float = 0.0
    filter: LeadLagConfig = Field(default_factory=LeadLagConfig)


class OutputLimit(BaseModel):
    """Symmetric output clip: ±value."""

    enabled: bool = False
    value: float = Field(1.0, ge=0.0)


class Controller(BaseModel):
    """Full REGBOT controller configuration for a single loop."""

    key: str = Field(..., description="4-char controller key, e.g. 'cvel'")
    name: str = ""
    enabled: bool = False

    kp: float = 0.0
    integrator: IntegratorConfig = Field(default_factory=IntegratorConfig)
    lead_fwd: LeadLagConfig = Field(default_factory=LeadLagConfig)
    lead_back: LeadLagConfig = Field(default_factory=LeadLagConfig)
    pre_filter: LeadLagConfig = Field(default_factory=LeadLagConfig)
    post_integrator: IntegratorConfig = Field(default_factory=IntegratorConfig)
    feedforward: FeedforwardConfig = Field(default_factory=FeedforwardConfig)
    output_limit: OutputLimit = Field(default_factory=OutputLimit)

    @classmethod
    def default_for(cls, key: str) -> "Controller":
        if key not in CONTROLLER_KEYS:
            raise ValueError(f"Unknown controller key: {key!r}")
        return cls(key=key, name=CONTROLLER_KEYS[key])

    def to_transfer_function_blocks(self) -> "ControllerTFSpec":
        """Convert to a spec the simulation layer can build a transfer function from.

        This is a cheap data shuffle — the actual python-control Transfer/StateSpace
        construction lives in `regbot.simulation.closed_loop`.
        """
        return ControllerTFSpec(
            kp=self.kp,
            integrator=_tf_pair_integrator(self.integrator),
            lead_fwd=_tf_pair_lead(self.lead_fwd),
            lead_back=_tf_pair_lead(self.lead_back),
            pre_filter=_tf_pair_lead(self.pre_filter),
            post_integrator=_tf_pair_integrator(self.post_integrator),
            ff_enabled=self.feedforward.enabled,
            ff_kp=self.feedforward.kp,
            ff_filter=_tf_pair_lead(self.feedforward.filter),
            out_limit=self.output_limit.value if self.output_limit.enabled else None,
        )


class ControllerTFSpec(BaseModel):
    """Plain-number view of a Controller, ready to hand to python-control."""

    kp: float
    integrator: tuple[float, float] | None  # (tau, limit), None if disabled
    lead_fwd: tuple[float, float] | None  # (tau_z, tau_p)
    lead_back: tuple[float, float] | None
    pre_filter: tuple[float, float] | None
    post_integrator: tuple[float, float] | None
    ff_enabled: bool
    ff_kp: float
    ff_filter: tuple[float, float] | None
    out_limit: float | None


def _tf_pair_integrator(cfg: IntegratorConfig) -> tuple[float, float] | None:
    if not cfg.enabled:
        return None
    return (cfg.tau, cfg.limit)


def _tf_pair_lead(cfg: LeadLagConfig) -> tuple[float, float] | None:
    if not cfg.enabled:
        return None
    return (cfg.tau_zero, cfg.tau_pole)
