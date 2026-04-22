"""FastAPI routers."""

from regbot.api.rest import router as rest_router
from regbot.api.ws import router as ws_router

__all__ = ["rest_router", "ws_router"]
