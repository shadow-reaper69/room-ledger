import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SECRET_KEY = "room-super-secret-production-quality-key-2026"

def get_database_url() -> str:
    raw_url = os.getenv("DATABASE_URL", f"sqlite+aiosqlite:///{BASE_DIR}/room.db")
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
    if raw_url.startswith("postgresql://") and not raw_url.startswith("postgresql+asyncpg://"):
        return raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return raw_url

class Settings(BaseSettings):
    PROJECT_NAME: str = "Room"
    ENV: str = os.getenv("ENV", "development")
    DATABASE_URL: str = get_database_url()
    SECRET_KEY: str = os.getenv("SECRET_KEY", DEFAULT_SECRET_KEY)
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    COOKIE_NAME: str = "room_session"

    # Storage settings
    STORAGE_TYPE: str = os.getenv("STORAGE_TYPE", "local")  # "local" or "s3"
    LOCAL_UPLOAD_DIR: Path = BASE_DIR / "uploads"
    S3_ENDPOINT: str = os.getenv("S3_ENDPOINT", "http://localhost:9000")
    S3_ACCESS_KEY: str = os.getenv("S3_ACCESS_KEY", "minioadmin")
    S3_SECRET_KEY: str = os.getenv("S3_SECRET_KEY", "minioadmin")
    S3_BUCKET: str = os.getenv("S3_BUCKET", "room-media")
    S3_REGION: str = os.getenv("S3_REGION", "us-east-1")

    # Invite lifetime in hours
    INVITE_EXPIRE_HOURS: int = 72

    # Frontend production build distribution directory
    FRONTEND_DIST_DIR: Path = BASE_DIR.parent / "frontend" / "dist"

    model_config = SettingsConfigDict(env_file=".env", extra="allow")

    @property
    def is_production(self) -> bool:
        return self.ENV.strip().lower() == "production"

def validate_production_settings(cfg: Settings) -> None:
    if cfg.is_production:
        if not cfg.SECRET_KEY or cfg.SECRET_KEY.strip() == "" or cfg.SECRET_KEY == DEFAULT_SECRET_KEY:
            raise RuntimeError(
                "Refusing to start in production without a secure custom SECRET_KEY."
            )

settings = Settings()
settings.LOCAL_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
