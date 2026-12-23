"""ANVIX FastAPI application entrypoint."""

import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Ensure local backend package imports resolve regardless of working directory
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from core.config import get_settings  # noqa: E402
from routers import (  # noqa: E402
    dashboard,
    auth,
    evaluator,
    health,
    learning_twin,
    reminders,
    mentor,
    simulation,
    smart_notes,
    visual_3d,
)


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description="ANVIX Adaptive AI Learning Twin — Phase 1 Backend Foundation",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(dashboard.router)
    app.include_router(learning_twin.router)
    app.include_router(reminders.router)
    app.include_router(mentor.router)
    app.include_router(smart_notes.router)
    app.include_router(simulation.router)
    app.include_router(visual_3d.router)
    app.include_router(evaluator.router)

    return app


app = create_app()
