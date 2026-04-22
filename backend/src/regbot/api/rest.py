"""REST routes — connection, controllers, presets, simulation."""

from __future__ import annotations

from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Annotated

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel

from regbot.config import settings
from regbot.domain.controller import CONTROLLER_KEYS, Controller
from regbot.domain.mission import Mission
from regbot.domain.robot_state import RobotState
from regbot.protocol.commands import (
    RawCommand,
    SaveFlashCommand,
    StartCommand,
    StopCommand,
    SubscribeCommand,
)
from regbot.protocol.mission_encoder import encode_mission
from regbot.services import EventBus, RobotStateTracker, fetch_log_from_teensy
from regbot.simulation import bode, nyquist, step
from regbot.stores import export_ini, import_ini
from regbot.stores.missions import MissionStore
from regbot.stores.presets import Preset, PresetStore
from regbot.stores.runs import RunMeta, RunStore
from regbot.transport.client import TeensyClient

router = APIRouter(prefix="/api", tags=["api"])


# ---------------------------------------------------------------------------
# Dependency injection — set up in main.py on startup
# ---------------------------------------------------------------------------


class AppContainer:
    """Wired-up singletons. Populated in main.py via `app.state`."""

    client: TeensyClient
    state: RobotStateTracker
    presets: PresetStore
    runs: RunStore
    missions: MissionStore
    bus: EventBus


def get_container(request: Request) -> AppContainer:
    return request.app.state.container


Container = Annotated[AppContainer, Depends(get_container)]


# ---------------------------------------------------------------------------
# Request/response models
# ---------------------------------------------------------------------------


class OpenConnectionRequest(BaseModel):
    transport: str  # "usb" | "wifi"
    device: str | None = None  # USB: /dev/ttyACM0 ; Wi-Fi: host
    port: int | None = None  # Wi-Fi only
    baud: int | None = None  # USB only


class BodeRequest(BaseModel):
    controller: Controller
    which: str = "open"  # "open" or "closed"


class StepRequest(BaseModel):
    controller: Controller
    duration: float = 5.0


class NyquistRequest(BaseModel):
    controller: Controller


class ImportIniRequest(BaseModel):
    ini_content: str
    preset_name: str


# ---------------------------------------------------------------------------
# Connection
# ---------------------------------------------------------------------------


@router.post("/connection/open")
async def open_connection(req: OpenConnectionRequest, container: Container) -> dict[str, object]:
    if req.transport == "usb":
        device = req.device or settings.default_usb_device
        baud = req.baud or settings.default_baud
        await container.client.connect_usb(device, baud)
    elif req.transport == "wifi":
        host = req.device or settings.default_bridge_host
        port = req.port or settings.default_bridge_port
        await container.client.connect_wifi(host, port)
    else:
        raise HTTPException(400, f"Unknown transport: {req.transport!r}")
    # Subscribe to heartbeat so status bar lights up
    await container.client.send(SubscribeCommand(topic="hbt", interval_ms=settings.hbt_interval_ms))
    return {"connected": container.client.is_connected, "transport": container.client.transport_kind}


@router.post("/connection/close")
async def close_connection(container: Container) -> dict[str, bool]:
    await container.client.disconnect()
    container.state.mark_disconnected()
    return {"connected": False}


@router.get("/connection/status", response_model=RobotState)
async def connection_status(container: Container) -> RobotState:
    return container.state.state


# ---------------------------------------------------------------------------
# Raw commands
# ---------------------------------------------------------------------------


@router.post("/commands/start")
async def start(container: Container) -> dict[str, bool]:
    await container.client.send(StartCommand())
    return {"sent": True}


@router.post("/commands/stop")
async def stop(container: Container) -> dict[str, bool]:
    await container.client.send(StopCommand())
    return {"sent": True}


@router.post("/commands/save-flash")
async def save_flash(container: Container) -> dict[str, bool]:
    await container.client.send(SaveFlashCommand())
    return {"sent": True}


@router.post("/commands/raw")
async def send_raw(line: Annotated[str, Body(embed=True)], container: Container) -> dict[str, bool]:
    await container.client.send(RawCommand(line=line))
    return {"sent": True}


# ---------------------------------------------------------------------------
# Controllers (metadata — live values come from the active preset)
# ---------------------------------------------------------------------------


@router.get("/controllers")
async def list_controllers() -> dict[str, str]:
    return CONTROLLER_KEYS


# ---------------------------------------------------------------------------
# Presets
# ---------------------------------------------------------------------------


@router.get("/presets")
async def list_presets(container: Container) -> list[str]:
    return container.presets.list()


@router.get("/presets/{name}", response_model=Preset)
async def get_preset(name: str, container: Container) -> Preset:
    try:
        return container.presets.load(name)
    except FileNotFoundError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.post("/presets", response_model=Preset)
async def save_preset(preset: Preset, container: Container) -> Preset:
    container.presets.save(preset)
    return preset


@router.delete("/presets/{name}")
async def delete_preset(name: str, container: Container) -> dict[str, bool]:
    container.presets.delete(name)
    return {"deleted": True}


@router.post("/presets/import-ini", response_model=Preset)
async def import_ini_endpoint(req: ImportIniRequest, container: Container) -> Preset:
    # Write to a temp file because configparser prefers a path
    with NamedTemporaryFile("w", suffix=".ini", delete=False, encoding="utf-8") as tmp:
        tmp.write(req.ini_content)
        tmp_path = Path(tmp.name)
    try:
        preset = import_ini(tmp_path, preset_name=req.preset_name)
        container.presets.save(preset)
        return preset
    finally:
        tmp_path.unlink(missing_ok=True)


@router.get("/presets/{name}/export-ini", response_class=None)
async def export_preset_as_ini(name: str, container: Container) -> dict[str, str]:
    preset = container.presets.load(name)
    with NamedTemporaryFile("w", suffix=".ini", delete=False, encoding="utf-8") as tmp:
        tmp_path = Path(tmp.name)
    try:
        export_ini(preset, tmp_path)
        return {"ini": tmp_path.read_text(encoding="utf-8")}
    finally:
        tmp_path.unlink(missing_ok=True)


# ---------------------------------------------------------------------------
# Simulation
# ---------------------------------------------------------------------------


@router.post("/sim/bode")
async def sim_bode(req: BodeRequest) -> dict[str, object]:
    try:
        result = bode(req.controller, which="open" if req.which == "open" else "closed")
    except Exception as exc:
        raise HTTPException(400, f"Bode computation failed: {exc}") from exc
    return result.to_jsonable()


@router.post("/sim/step")
async def sim_step(req: StepRequest) -> dict[str, object]:
    try:
        result = step(req.controller, duration=req.duration)
    except Exception as exc:
        raise HTTPException(400, f"Step simulation failed: {exc}") from exc
    return result.to_jsonable()


@router.post("/sim/nyquist")
async def sim_nyquist(req: NyquistRequest) -> dict[str, object]:
    try:
        result = nyquist(req.controller)
    except Exception as exc:
        raise HTTPException(400, f"Nyquist computation failed: {exc}") from exc
    return result.to_jsonable()


# ---------------------------------------------------------------------------
# Missions
# ---------------------------------------------------------------------------


@router.get("/missions")
async def list_missions(container: Container) -> list[str]:
    return container.missions.list()


@router.get("/missions/{name}", response_model=Mission)
async def get_mission(name: str, container: Container) -> Mission:
    try:
        return container.missions.load(name)
    except FileNotFoundError as exc:
        raise HTTPException(404, f"No mission {name!r}") from exc


@router.put("/missions/{name}", response_model=Mission)
async def save_mission(name: str, mission: Mission, container: Container) -> Mission:
    # Trust the path name over the body — prevents mismatches
    mission = mission.model_copy(update={"name": name})
    container.missions.save(mission)
    return mission


@router.delete("/missions/{name}")
async def delete_mission(name: str, container: Container) -> dict[str, bool]:
    container.missions.delete(name)
    return {"deleted": True}


@router.post("/missions/{name}/upload")
async def upload_mission(name: str, container: Container) -> dict[str, int]:
    """Serialize the named mission and stream each mline to the Teensy."""
    if not container.client.is_connected:
        raise HTTPException(409, "Not connected to the robot")
    try:
        mission = container.missions.load(name)
    except FileNotFoundError as exc:
        raise HTTPException(
            404,
            f"Mission {name!r} is not saved yet. Click Save first, then Upload.",
        ) from exc
    lines = encode_mission(mission)
    for payload in lines:
        await container.client.send(RawCommand(line=payload))
    return {"lines_sent": len(lines)}


# ---------------------------------------------------------------------------
# Calibration + motor test + servos
# ---------------------------------------------------------------------------


class RawCalRequest(BaseModel):
    """Fallback: send an arbitrary calibration-style text command to the Teensy."""

    command: str


@router.post("/cal/raw")
async def cal_raw(req: RawCalRequest, container: Container) -> dict[str, bool]:
    """Escape hatch for calibration commands we haven't codified yet.

    The Teensy firmware accepts a long list of commands (see legacy GUI modules
    `uirsensor.py`, `uimu.py`, `ulinesensor.py`, `uservo.py`, `umotortest.py`).
    The UI wraps the common ones; for less-used ones this endpoint just
    forwards the text.
    """
    if not container.client.is_connected:
        raise HTTPException(409, "Not connected")
    await container.client.send(RawCommand(line=req.command + ("\n" if not req.command.endswith("\n") else "")))
    return {"sent": True}


class MotorTestRequest(BaseModel):
    left_voltage: float
    right_voltage: float


@router.post("/motor-test")
async def motor_test(req: MotorTestRequest, container: Container) -> dict[str, bool]:
    if not container.client.is_connected:
        raise HTTPException(409, "Not connected")
    # Legacy motor-voltage command format: `motv L R`
    await container.client.send(
        RawCommand(line=f"motv {req.left_voltage:.3f} {req.right_voltage:.3f}\n")
    )
    return {"sent": True}


class ServoRequest(BaseModel):
    channel: int  # 1..5
    position: int  # -2000..+2000 (or 0 for disable)
    speed: int = 0  # 0 = instant


@router.post("/cal/servo")
async def servo_set(req: ServoRequest, container: Container) -> dict[str, bool]:
    if not container.client.is_connected:
        raise HTTPException(409, "Not connected")
    await container.client.send(
        RawCommand(line=f"servo {req.channel} {req.position} {req.speed}\n")
    )
    return {"sent": True}


@router.post("/cal/imu/zero")
async def imu_zero(container: Container) -> dict[str, bool]:
    """Request the Teensy to zero the IMU bias (take current reading as 'still')."""
    if not container.client.is_connected:
        raise HTTPException(409, "Not connected")
    await container.client.send(RawCommand(line="imu zero\n"))
    return {"sent": True}


@router.post("/cal/edge/calibrate-white")
async def edge_calibrate_white(container: Container) -> dict[str, bool]:
    if not container.client.is_connected:
        raise HTTPException(409, "Not connected")
    await container.client.send(RawCommand(line="edge calw\n"))
    return {"sent": True}


@router.post("/cal/edge/calibrate-black")
async def edge_calibrate_black(container: Container) -> dict[str, bool]:
    if not container.client.is_connected:
        raise HTTPException(409, "Not connected")
    await container.client.send(RawCommand(line="edge calb\n"))
    return {"sent": True}


class IRCalRequest(BaseModel):
    sensor: int  # 1 or 2
    distance_cm: float  # usually 20 or 80


@router.post("/cal/ir")
async def ir_calibrate(req: IRCalRequest, container: Container) -> dict[str, bool]:
    if not container.client.is_connected:
        raise HTTPException(409, "Not connected")
    # `irc <sensor> <cm>` — marks the current raw ADC reading as corresponding to `cm`
    await container.client.send(RawCommand(line=f"irc {req.sensor} {req.distance_cm}\n"))
    return {"sent": True}


# ---------------------------------------------------------------------------
# Runs (imported logs — auto-plotted in the Log tab)
# ---------------------------------------------------------------------------


@router.get("/runs", response_model=list[RunMeta])
async def list_runs(container: Container) -> list[RunMeta]:
    return container.runs.list()


@router.get("/runs/{run_id}")
async def get_run(run_id: str, container: Container) -> dict[str, object]:
    try:
        meta = container.runs.get_meta(run_id)
        parsed = container.runs.get_parsed(run_id)
    except FileNotFoundError as exc:
        raise HTTPException(404, f"No run {run_id!r}") from exc
    return {"meta": meta.model_dump(mode="json"), "parsed": parsed}


@router.delete("/runs/{run_id}")
async def delete_run(run_id: str, container: Container) -> dict[str, bool]:
    container.runs.delete(run_id)
    return {"deleted": True}


class FetchLogRequest(BaseModel):
    name: str | None = None  # optional — auto-timestamped if omitted
    description: str = ""


@router.post("/runs/fetch-from-robot", response_model=RunMeta)
async def fetch_log_as_run(req: FetchLogRequest, container: Container) -> RunMeta:
    """Ask the Teensy to dump its log buffer, save it as a run, and return the meta.

    One-click equivalent of the legacy GUI's "Log → Get log" → "Save as .txt"
    → "File → Import" sequence.
    """
    if not container.client.is_connected:
        raise HTTPException(409, "Not connected to the robot")

    result = await fetch_log_from_teensy(container.client, container.bus)

    if result.data_lines == 0:
        raise HTTPException(
            422,
            (
                "Robot returned no log data. "
                "Check that log flags are configured and a mission has been run. "
                f"(header_lines={result.header_lines}, saw_logend={result.saw_logend}, "
                f"timed_out={result.timed_out})"
            ),
        )

    import datetime

    auto_name = (req.name or "").strip() or f"robot_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}"
    description = (req.description or "").strip() or (
        f"Fetched from robot — {result.data_lines} samples, {result.header_lines} header lines"
        + ("" if result.saw_logend else " (no logend marker)")
    )
    meta = container.runs.import_log(
        name=auto_name,
        filename=f"{auto_name}.txt",
        text=result.text,
        description=description,
    )
    return meta


@router.post("/runs/import", response_model=RunMeta)
async def import_run(
    container: Container,
    file: UploadFile = File(...),
    name: str = Form(""),
    description: str = Form(""),
) -> RunMeta:
    """Upload a REGBOT text log. Auto-parses it and returns the stored run metadata.

    The parsed series are persisted to disk, then the Log tab fetches them via
    GET /runs/{id} and auto-plots.
    """
    raw_bytes = await file.read()
    try:
        text = raw_bytes.decode("utf-8", errors="replace")
    except Exception as exc:
        raise HTTPException(400, f"Could not decode upload as text: {exc}") from exc

    display_name = name.strip() or Path(file.filename or "run").stem
    return container.runs.import_log(
        name=display_name,
        filename=file.filename or "upload.txt",
        text=text,
        description=description,
    )


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------


@router.get("/health")
async def health(container: Container) -> dict[str, object]:
    return {
        "ok": True,
        "connected": container.client.is_connected,
        "transport": container.client.transport_kind,
        "subscribers": container.bus.subscriber_count,
        "runs": len(container.runs.list()),
    }
