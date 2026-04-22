# RegBot GUI v2 — Design Spec

Compact decision log. See [README.md](README.md) for how to run and what the app does.

## Goal

Replace the legacy PyQt5 GUI at `../regbot_gui/` with a modern web app that a Linear Control Design student can use to:

1. Tune the 9 REGBOT controllers (wheel vel, turn, wall vel/turn, position, edge, balance, balance vel/pos) with **live Bode/step/Nyquist previews** computed from the current parameters.
2. Write and upload missions.
3. Calibrate sensors (IR, Edge, IMU, motors, servos).
4. Capture logs after a run, and **overlay multiple runs** for comparison.
5. Save/load named **controller presets**.
6. **Dry-run** a controller against the plant model before sending it to the robot.

Deployment is local, single-user. Runs in a browser via `vite dev` + `uvicorn`.

## Tech stack

| Layer    | Choice                                                                 |
|----------|------------------------------------------------------------------------|
| Backend  | Python 3.11+, FastAPI, uvicorn, pydantic v2, aioserial, python-control, numpy |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Zustand, React Query, uPlot (telemetry), Plotly.js (Bode/step/Nyquist) |
| Transport | WebSocket for live telemetry, REST for CRUD                          |

## Scope

**v1 tabs:** Control · Mission · Calibration · Log · Simulation · Presets
**Persistent:** status bar (battery, state, connection, heartbeat freshness).

**Deferred to follow-up sub-specs:** Debug, Joy/Gamepad, Wifi-standalone, List, Bridge.

## Architecture — 6 backend layers, strict one-way deps

```
api → services → {domain, stores, simulation, transport+protocol}
              ↑
domain has NO dependencies (pure data types)
transport does NOT know about Controller (speaks bytes)
simulation does NOT know about FastAPI (library code)
```

### Layer responsibilities

1. **transport/** — Owns the serial / TCP connection. `TeensyClient` is the single process-wide owner. Ported from `../regbot_gui/uusb.py` and `../regbot_gui/unet.py`, rewritten as async with `aioserial` and `asyncio.StreamReader/Writer`.
2. **protocol/** — Parses lines to typed events, serializes commands to lines. Decoder logic ported from `umain.decodeCommand` — if/elif tree preserved since it's battle-tested, just typed.
3. **domain/** — Plain pydantic models: `Controller`, `Mission`, `RobotState`. No I/O, no globals.
4. **simulation/** — `plant_model.py` is a transcription of `../REGBOT-Balance-Assignment/simulink/regbot_mg.m`. `analysis.py` wraps `python-control` for Bode / step / Nyquist / closed-loop build. Reusable from notebooks.
5. **stores/** — Disk persistence. `ini_compat.py` imports the legacy `regbot.ini` format so existing tuning isn't lost.
6. **services/** — Use cases. Glues transport + domain + stores + simulation together.
7. **api/** — FastAPI routers. Thin controllers over services.

## Data flow

- Browser opens `ws://localhost:8000/ws` → backend streams decoded events as JSON at 20–50 Hz.
- Browser edits a controller in the Control tab → `POST /api/controllers/{key}` → service validates, persists, sends `SetCtrl` commands over the wire.
- Browser clicks "preview Bode" → `POST /api/sim/bode {controller, loop}` → service builds closed-loop TF, returns `{freq[], mag[], phase[]}` as JSON → Plotly renders.
- Mission run finishes → `log_svc` bundles captured samples + params into `data/runs/<timestamp>/`.

## Code-reuse strategy — selective port

| Old GUI file                          | Fate                                               |
|---------------------------------------|----------------------------------------------------|
| `uusb.py`                             | Port → `backend/transport/usb.py` + `transport/crc.py` |
| `unet.py`, `ubridge.py`               | Port → `backend/transport/wifi.py`                 |
| `umain.py::decodeCommand`             | Port → `backend/protocol/decoder.py`               |
| `ucontrol.py::UControlUnit`           | Replace → `backend/domain/controller.py` (pydantic) |
| `regbot.ini` format                   | Read-only import in `backend/stores/ini_compat.py` |
| `upose.py`, `uimu.py` sensor decoders | Logic ported into `protocol/decoder.py`            |
| `mainwindow.py` (Qt Designer, 323 KB) | **Deleted.** Frontend owns the UI now.             |
| `upaint.py`, `upaintsupport.py`       | **Deleted.** Frontend owns drawing.                |
| `regbot_mg.m` (MATLAB plant model)    | Transcribe → `backend/simulation/plant_model.py`   |

## Frontend structure

```
src/
├── main.tsx                     # entry
├── App.tsx                      # shell + tab router
├── components/
│   ├── StatusBar.tsx            # battery, state, connection, heartbeat age
│   ├── ConnectionControl.tsx    # USB/Wi-Fi device, connect/disconnect
│   ├── plots/
│   │   ├── BodePlot.tsx         # Plotly — mag + phase
│   │   ├── StepPlot.tsx         # Plotly — step response
│   │   ├── NyquistPlot.tsx      # Plotly — Nyquist
│   │   └── TelemetryPlot.tsx    # uPlot — streaming
│   └── ui/                      # shadcn primitives
├── tabs/
│   ├── ControlTab.tsx           # 9 controllers + live preview panel
│   ├── MissionTab.tsx           # visual builder
│   ├── CalibrationTab.tsx       # IR / Edge / IMU / Motor / Servo
│   ├── LogTab.tsx               # capture + overlay runs
│   ├── SimulationTab.tsx        # dry-run panel
│   └── PresetsTab.tsx           # save / load / import INI
├── hooks/
│   ├── useWebSocket.ts
│   ├── useRobotState.ts
│   └── useSimulation.ts
├── stores/
│   ├── robotStore.ts            # Zustand — robot state from WS
│   └── uiStore.ts               # Zustand — tab, theme
├── lib/
│   ├── api.ts                   # REST client (React Query)
│   └── types.ts                 # mirror of backend pydantic types
└── types/
    └── events.ts                # WS event types
```

## WebSocket protocol (v1)

Server → client (one decoded event per WS message):

```json
{"type": "heartbeat", "time": 12.34, "deviceId": 47, "battery": 12.1, "state": 0, "load": 3.2}
{"type": "pose",      "t": 12.34, "x": 0.5, "y": 0.1, "theta": 0.3, "vLeft": 0.2, "vRight": 0.2}
{"type": "imu",       "t": 12.34, "gyro": [0.01, 0.02, 0.03], "accel": [0, 0, 9.81], "tilt": 0.04}
{"type": "logSample", "t": 12.34, ...}
{"type": "connection","state": "connected", "transport": "usb"}
```

Client → server: currently unused (all commands via REST). Can add `subscribe`/`unsubscribe` in later sub-specs.

## REST API sketch (v1)

| Method | Path                              | Purpose                                  |
|--------|-----------------------------------|------------------------------------------|
| POST   | `/api/connection/open`            | body: `{transport: "usb" | "wifi", device}` |
| POST   | `/api/connection/close`           |                                          |
| GET    | `/api/controllers`                | all 9 controllers                        |
| GET    | `/api/controllers/{key}`          | one                                      |
| PUT    | `/api/controllers/{key}`          | update params, push to robot             |
| POST   | `/api/controllers/save-flash`     | `eew`                                    |
| GET    | `/api/presets`                    | list preset names                        |
| GET    | `/api/presets/{name}`             |                                          |
| POST   | `/api/presets`                    | save current config as preset            |
| POST   | `/api/presets/{name}/load`        | apply to live controllers                |
| POST   | `/api/presets/import-ini`         | body: INI content                        |
| GET    | `/api/missions`                   |                                          |
| PUT    | `/api/missions/{name}`            |                                          |
| POST   | `/api/missions/{name}/upload`     | send mission to robot                    |
| POST   | `/api/missions/{name}/start`      |                                          |
| POST   | `/api/sim/bode`                   | body: `{controller, loop}` → freq/mag/phase |
| POST   | `/api/sim/step`                   | body: `{controller, loop, duration}` → t/y  |
| POST   | `/api/sim/nyquist`                |                                          |
| POST   | `/api/sim/dry-run`                | simulate full mission on plant           |
| GET    | `/api/runs`                       | list captured runs                       |
| GET    | `/api/runs/{id}`                  | metadata + samples                       |
| DELETE | `/api/runs/{id}`                  |                                          |

## Testing

- `tests/unit/` — no I/O: decoder round-trip, plant model numerics vs known values, controller math.
- `tests/integration/` — in-memory fake Teensy emitting scripted lines; end-to-end WebSocket test; simulation API smoke.
- Frontend: React Testing Library for tab component rendering, Playwright for a "happy path" e2e (optional in v1).

## Non-goals (v1)

- Multi-user / remote access / auth
- Simulating the full non-linear dynamics (linearized plant only)
- Mobile-first layout (responsive, but optimized for laptop / desktop)
- Electron/Tauri packaging (just a web app for now)
