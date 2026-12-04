from contextlib import asynccontextmanager
import logging
from urllib.parse import urlparse
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import text

from backend.app.config import settings, validate_production_settings, Settings
from backend.app.database import engine, Base
import backend.app.models  # Ensure all models are registered
from backend.app.routers import auth, rooms, entries, media, chat, reports, dev, timeline

logger = logging.getLogger("room.startup")

async def ensure_schema_migrations(conn) -> None:
    """Safely apply idempotent column/constraint additions to existing DBs."""
    dialect = conn.dialect.name
    if dialect == "sqlite":
        res = await conn.execute(text("PRAGMA table_info(room_invites)"))
        cols = {row[1] for row in res.fetchall()}
        if "revoked_at" not in cols:
            await conn.execute(text("ALTER TABLE room_invites ADD COLUMN revoked_at DATETIME"))
        await conn.execute(
            text("CREATE UNIQUE INDEX IF NOT EXISTS uq_room_role ON room_members (room_id, role)")
        )
    else:
        await conn.execute(
            text("ALTER TABLE room_invites ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ")
        )
        await conn.execute(
            text("CREATE UNIQUE INDEX IF NOT EXISTS uq_room_role ON room_members (room_id, role)")
        )

@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_production_settings(settings)
    parsed_db = urlparse(settings.DATABASE_URL)
    db_target = parsed_db.hostname or ("sqlite" if "sqlite" in settings.DATABASE_URL else "unknown")
    logger.warning("Starting Room (%s) connected to database host: %s", settings.ENV, db_target)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await ensure_schema_migrations(conn)
    yield

def create_app(cfg: Settings = settings) -> FastAPI:
    validate_production_settings(cfg)

    application = FastAPI(
        title=cfg.PROJECT_NAME,
        description="Room — A private shared expense space for two friends",
        lifespan=lifespan
    )

    origins = [
        "http://localhost:3333",
        "http://127.0.0.1:3333",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://localhost:8080",
        "http://127.0.0.1:8080",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]

    application.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_origin_regex=r"https://.*\.onrender\.com",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(auth.router)
    application.include_router(rooms.router)
    application.include_router(entries.router)
    application.include_router(media.router)
    application.include_router(chat.router)
    application.include_router(chat.ws_router)
    application.include_router(reports.router)
    application.include_router(timeline.router)

    if not cfg.is_production:
        application.include_router(dev.router)

    @application.get("/api/health")
    async def health_check():
        return {
            "status": "healthy",
            "app": cfg.PROJECT_NAME,
            "tagline": "Shared money, shared clarity."
        }

    # Serve frontend build in production if available
    if cfg.FRONTEND_DIST_DIR.exists():
        assets_dir = cfg.FRONTEND_DIST_DIR / "assets"
        if assets_dir.exists():
            application.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @application.exception_handler(404)
        async def spa_404_fallback(request: Request, exc):
            path = request.url.path.lstrip("/")
            if path.startswith("api/") or path == "api" or path.startswith("ws/") or path == "ws" or request.method != "GET":
                detail = getattr(exc, "detail", "Not Found")
                return JSONResponse(status_code=404, content={"detail": detail})
            candidate = cfg.FRONTEND_DIST_DIR / path
            if path and candidate.exists() and candidate.is_file():
                return FileResponse(candidate)
            index_file = cfg.FRONTEND_DIST_DIR / "index.html"
            if index_file.exists():
                return FileResponse(index_file)
            return JSONResponse(status_code=404, content={"detail": "Frontend not found"})

    return application

app = create_app()
