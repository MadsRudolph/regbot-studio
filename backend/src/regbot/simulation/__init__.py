"""Layer 4 — simulation. python-control-based plant/controller analysis.

Independent of FastAPI; importable from notebooks or CLI tools.
"""

from regbot.simulation.analysis import (
    BodeResult,
    NyquistResult,
    StepResult,
    bode,
    nyquist,
    step,
)
from regbot.simulation.closed_loop import build_closed_loop, build_controller_tf
from regbot.simulation.plant_model import (
    PlantModel,
    regbot_params,
    velocity_plant,
    balance_plant,
    position_plant,
)

__all__ = [
    "BodeResult",
    "NyquistResult",
    "PlantModel",
    "StepResult",
    "balance_plant",
    "bode",
    "build_closed_loop",
    "build_controller_tf",
    "nyquist",
    "position_plant",
    "regbot_params",
    "step",
    "velocity_plant",
]
