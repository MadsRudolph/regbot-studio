"""FastAPI app entry point.

Run locally:
    uvicorn regbot.main:app --reload --port 8000
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from regbot.api.rest import AppContainer, router as rest_router
from regbot.api.ws import router as ws_router
from regbot.config import settings
from regbot.protocol import Event
from regbot.services import EventBus, RobotStateTracker
from regbot.stores.missions import MissionStore
from regbot.stores.presets import PresetStore
from regbot.stores.runs import RunStore
from regbot.transport.client import TeensyClient

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):  # noqa: ANN201 — FastAPI accepts AsyncGenerator
    # ---- startup ----
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)-8s %(name)s | %(message)s",
    )

    settings.data_dir.mkdir(parents=True, exist_ok=True)
    (settings.data_dir / "presets").mkdir(exist_ok=True)
    (settings.data_dir / "runs").mkdir(exist_ok=True)
    (settings.data_dir / "missions").mkdir(exist_ok=True)

    container = AppContainer()
    container.client = TeensyClient()
    container.state = RobotStateTracker()
    container.presets = PresetStore(root=settings.data_dir / "presets")
    container.runs = RunStore(root=settings.data_dir / "runs")
    container.missions = MissionStore(root=settings.data_dir / "missions")
    container.bus = EventBus()

    # Seed a default preset if none exists
    if not container.presets.list():
        container.presets.save(PresetStore.default_preset())

    async def _fanout(event: Event) -> None:
        container.state.handle(event)
        await container.bus.publish(event)

    container.client.add_listener(_fanout)
    app.state.container = container

    log.info("RegBot backend ready — data dir: %s", settings.data_dir)
    yield

    # ---- shutdown ----
    await container.client.disconnect()
    log.info("RegBot backend stopped")


app = FastAPI(
    title="RegBot GUI v2",
    version="0.1.0",
    description="Modernized local web GUI for the DTU REGBOT — tuning, missions, calibration, simulation.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(rest_router)
app.include_router(ws_router)


@app.get("/")
async def root() -> dict[str, str]:
    return {"service": "regbot-gui-v2", "docs": "/docs"}
