"""Application settings. Environment-overridable via REGBOT_* vars or .env file."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="REGBOT_", env_file=".env", extra="ignore")

    # Where the app stores presets, runs, missions
    data_dir: Path = Path(__file__).resolve().parents[3] / "data"

    # Teensy USB defaults (overridable per-session via API)
    default_usb_device: str = "/dev/ttyACM0"
    default_baud: int = 115200

    # Wi-Fi bridge defaults
    default_bridge_host: str = "localhost"
    default_bridge_port: int = 24001

    # Heartbeat subscription interval (ms)
    hbt_interval_ms: int = 400

    # CORS — permit the vite dev server by default
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]


settings = Settings()
