import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent

def get_database_url() -> str:
    raw_url = os.getenv("DATABASE_URL", f"sqlite+aiosqlite:///{BASE_DIR}/room.db")
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
    if raw_url.startswith("postgresql://") and not raw_url.startswith("postgresql+asyncpg://"):
        return raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return raw_url

class Settings(BaseSettings):
    PROJECT_NAME: str = "Room"
    DATABASE_URL: str = get_database_url()
    SECRET_KEY: str = os.getenv("SECRET_KEY", "room-super-secret-production-quality-key-2026")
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

settings = Settings()
settings.LOCAL_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
