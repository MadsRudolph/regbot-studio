"""Import / export the legacy `regbot.ini` format so existing tuning isn't lost.

The old GUI stored each controller in its own `[cvel]`/`[ctrn]`/... section with
keys like `kp`, `i_use`, `i_tau`, `lead_fwd_use`, etc. See
`../regbot_gui/ucontrol.py::UControlUnit.saveToIniFile` for the full field map.
"""

from __future__ import annotations

import configparser
from pathlib import Path

from regbot.domain.controller import (
    CONTROLLER_KEYS,
    Controller,
    FeedforwardConfig,
    IntegratorConfig,
    LeadLagConfig,
    OutputLimit,
)
from regbot.stores.presets import Preset


def import_ini(path: Path, preset_name: str | None = None) -> Preset:
    """Read a `regbot.ini` and return a Preset with all 9 controllers populated.

    Unknown sections are ignored; missing controllers get default (disabled) values.
    """
    cfg = configparser.ConfigParser()
    cfg.read(path, encoding="utf-8")

    controllers: dict[str, Controller] = {}
    for key in CONTROLLER_KEYS:
        controllers[key] = _controller_from_section(cfg, key)

    name = preset_name or path.stem
    return Preset(
        name=name,
        description=f"Imported from {path.name}",
        controllers=controllers,
    )


def export_ini(preset: Preset, path: Path) -> None:
    cfg = configparser.ConfigParser()
    for key, ctrl in preset.controllers.items():
        _controller_to_section(cfg, key, ctrl)
    with path.open("w", encoding="utf-8") as f:
        cfg.write(f)


# ---------------------------------------------------------------------------
# Field-by-field mapping
# ---------------------------------------------------------------------------


def _controller_from_section(cfg: configparser.ConfigParser, key: str) -> Controller:
    if not cfg.has_section(key):
        return Controller.default_for(key)

    def f(opt: str, default: float = 0.0) -> float:
        try:
            return cfg.getfloat(key, opt)
        except (configparser.NoOptionError, ValueError):
            return default

    def b(opt: str, default: bool = False) -> bool:
        try:
            return cfg.getboolean(key, opt)
        except (configparser.NoOptionError, ValueError):
            return default

    def s(opt: str, default: str = "") -> str:
        try:
            return cfg.get(key, opt)
        except configparser.NoOptionError:
            return default

    return Controller(
        key=key,
        name=s("name", CONTROLLER_KEYS[key]),
        enabled=b("use"),
        kp=f("kp"),
        integrator=IntegratorConfig(
            enabled=b("i_use"),
            tau=f("i_tau"),
            limit=f("i_limit", 1.0),
        ),
        lead_fwd=LeadLagConfig(
            enabled=b("lead_fwd_use"),
            tau_zero=f("lead_fwd_tau_zero"),
            tau_pole=f("lead_fwd_tau_pole"),
        ),
        lead_back=LeadLagConfig(
            enabled=b("lead_back_use"),
            tau_zero=f("lead_back_tau_zero"),
            tau_pole=f("lead_back_tau_pole"),
        ),
        pre_filter=LeadLagConfig(
            enabled=b("pre_filt_use"),
            tau_zero=f("pre_filt_tau_zero"),
            tau_pole=f("pre_filt_tau_pole"),
        ),
        post_integrator=IntegratorConfig(
            enabled=b("post_filt_i_use"),
            tau=f("post_filt_i_tau"),
            limit=f("post_filt_i_limit", 1.0),
            and_zero=b("post_filt_and_zero"),
        ),
        feedforward=FeedforwardConfig(
            enabled=b("ff_use"),
            kp=f("ff_kp"),
            filter=LeadLagConfig(
                enabled=b("ff_filt_use"),
                tau_zero=f("ff_filt_tau_zero"),
                tau_pole=f("ff_filt_tau_pole"),
            ),
        ),
        output_limit=OutputLimit(
            enabled=b("out_limit_use"),
            value=f("out_limit", 1.0),
        ),
    )


def _controller_to_section(cfg: configparser.ConfigParser, key: str, ctrl: Controller) -> None:
    cfg[key] = {
        "name": ctrl.name,
        "use": str(ctrl.enabled),
        "kp": str(ctrl.kp),
        "i_use": str(ctrl.integrator.enabled),
        "i_tau": str(ctrl.integrator.tau),
        "i_limit": str(ctrl.integrator.limit),
        "lead_fwd_use": str(ctrl.lead_fwd.enabled),
        "lead_fwd_tau_zero": str(ctrl.lead_fwd.tau_zero),
        "lead_fwd_tau_pole": str(ctrl.lead_fwd.tau_pole),
        "lead_back_use": str(ctrl.lead_back.enabled),
        "lead_back_tau_zero": str(ctrl.lead_back.tau_zero),
        "lead_back_tau_pole": str(ctrl.lead_back.tau_pole),
        "pre_filt_use": str(ctrl.pre_filter.enabled),
        "pre_filt_tau_zero": str(ctrl.pre_filter.tau_zero),
        "pre_filt_tau_pole": str(ctrl.pre_filter.tau_pole),
        "post_filt_i_use": str(ctrl.post_integrator.enabled),
        "post_filt_i_tau": str(ctrl.post_integrator.tau),
        "post_filt_i_limit": str(ctrl.post_integrator.limit),
        "post_filt_and_zero": str(ctrl.post_integrator.and_zero),
        "ff_use": str(ctrl.feedforward.enabled),
        "ff_kp": str(ctrl.feedforward.kp),
        "ff_filt_use": str(ctrl.feedforward.filter.enabled),
        "ff_filt_tau_zero": str(ctrl.feedforward.filter.tau_zero),
        "ff_filt_tau_pole": str(ctrl.feedforward.filter.tau_pole),
        "out_limit_use": str(ctrl.output_limit.enabled),
        "out_limit": str(ctrl.output_limit.value),
    }
