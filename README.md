# RegBot Studio

A modern web-based GUI for the **DTU REGBOT** — the Teensy-based educational robot used in *34722 Linear Control Design 1*.

Replaces the legacy PyQt5 GUI with a React + FastAPI stack that keeps the protocol reliability of the original while adding live frequency-response analysis, a drag-and-drop mission builder, auto-plotted log imports, and one-click log retrieval from the robot.

> **Tech stack** — Python 3.11 · FastAPI · pydantic · `python-control` · aioserial · React 18 · TypeScript · Vite · Tailwind · Plotly

## What it does

- **Control** — Visual architecture diagram (grouped by mode: balance cascade / driving / sensor-guided), editable Kp / integrator / lead-lag / feedforward / output-limit, **live open-loop Bode + closed-loop step response** computed from the current parameters as you type. Save tunings as named presets; load any preset with one click; push to the Teensy EEPROM (`eew`) from the toolbar.

- **Mission** — Drag-and-drop route builder. Palette: `Forward`, `Turn`, `Wait`, `Stop`, `Servo`. Each step shows its type-specific fields inline (velocity + distance, turn angle with ±90°/180° presets, etc.) plus an explicit **balance on/off** toggle. Live 2-D trajectory preview updates as you edit. One-click **Upload** auto-saves + sends the mission lines to the robot.

- **Log** — Drop any REGBOT text log onto the tab → all the usual panels (wheel velocity ref vs actual, motor voltage, X–Y trajectory, heading, tilt, battery, state) auto-render. **One-click fetch from the robot** retrieves the log buffer over the live connection, saves it, and plots it immediately. **Overlay mode** lets you superimpose multiple runs on the same axes for A/B tuning comparisons.

- **Calibration** — Subtabs for **Motor test** (±9 V sliders per wheel), **Servos** (channel + position), **IMU zero**, **Line-edge** (two-point white/black), and **IR distance** (two-point per sensor). All wrap the existing Teensy calibration commands.

- **Simulation** — Dry-run any controller against the plant model (transcribed from the reference Simulink model) before sending to hardware. Side-by-side Bode / step / Nyquist with stability margins.

- **Presets** — Named controller snapshots on disk. Import the legacy `regbot.ini` format directly so existing tunings aren't lost.

## Quick start

```bash
# 1. Backend
cd backend
pip install -e .
uvicorn regbot.main:app --reload --port 8000

# 2. Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. Enter your device (e.g. `/dev/ttyACM0` on Linux, `COMx` on Windows) in the connection bar and click *Connect*.

## Architecture

Two processes on one laptop, talking to one Teensy:

```
 Browser  ──WebSocket+REST──▶  FastAPI backend  ──USB / Wi-Fi ASCII──▶  REGBOT (Teensy)
 (React)                        ├─ transport : bytes in/out
                                ├─ protocol  : line ↔ typed events
                                ├─ domain    : Controller, Mission, RobotState
                                ├─ simulation: python-control (Bode/step/Nyquist)
                                ├─ stores    : presets, runs, missions (JSON on disk)
                                └─ services  : event bus, log fetcher, state tracker
```

The backend owns the connection — there's exactly one `TeensyClient` per process, so the browser never touches a serial port and you can't accidentally double-connect. Live telemetry is broadcast over `/ws` as typed JSON events; REST handles CRUD.

The protocol/CRC/decoder logic is a careful port of the tested code from the legacy DTU GUI, lifted into async Python with pydantic types. Everything Qt-coupled (the 4700-line auto-generated `mainwindow.py`, the `UMain` global state, the 50 ms QTimer polling loop, the tab-index juggling) is gone.

See [SPEC.md](SPEC.md) for the full design doc with the layer-by-layer breakdown and REST/WebSocket shapes.

## Project layout

```
regbot-studio/
├── backend/                 FastAPI + Python
│   ├── pyproject.toml
│   ├── src/regbot/
│   │   ├── transport/       TeensyClient, USB, Wi-Fi, CRC
│   │   ├── protocol/        decoder, encoder, events, commands, mission_encoder
│   │   ├── domain/          Controller, Mission, RobotState
│   │   ├── simulation/      plant_model, closed_loop, analysis
│   │   ├── stores/          presets, runs, missions, log_parser, ini_compat
│   │   ├── services/        event_bus, log_fetcher, robot_state_tracker
│   │   └── api/             rest.py, ws.py, main.py
│   └── tests/               unit (CRC, simulation, log parser)
├── frontend/                React 18 + TS + Vite + Tailwind
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── tabs/            Control, Mission, Calibration, Log, Simulation, Presets
│       ├── components/      plots, control architecture, mission builder
│       ├── hooks/           useWebSocket
│       ├── stores/          Zustand
│       ├── lib/             API client
│       └── types/
└── data/                    runtime data (presets/, runs/, missions/) — gitignored
```

## Tests

```bash
cd backend
pytest
```

Covers CRC round-trip against the legacy framing, the plant-model transfer functions' stability margins using the committed controller gains, and the text-log parser against real REGBOT log files.

## Status

Functional for daily Linear Control Design use: connect, tune, run a mission, fetch the log, compare runs. Not yet in the UI but architecturally supported: Debug tab, gamepad/joystick, bridge diagnostics.

## Credits

- Built for the DTU *34722 Linear Control Design 1* course at the Technical University of Denmark.
- Protocol, CRC, decoder logic, and `regbot.ini` format selectively ported from the original PyQt5 GUI by **Jens Christian Andersen** (`jcan@dtu.dk`, MIT-licensed).
- Plant model transcribed from the reference Simulink model for the balance-robot assignment.

## License

[MIT](LICENSE) — same license as the upstream GUI it derives from.
