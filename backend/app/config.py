import os
from pathlib import Path
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlparse, urlunparse
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent
DEFAULT_SECRET_KEY = "room-super-secret-production-quality-key-2026"

def normalize_database_url(raw_url: str) -> str:
    url = (raw_url or "").strip()
    if not url:
        return f"sqlite+aiosqlite:///{BASE_DIR}/room.db"

    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgresql://") and not url.startswith("postgresql+asyncpg://"):
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)

    if url.startswith("postgresql+asyncpg://"):
        # Safely percent-encode raw special characters (e.g. '@' in password) before urlparse
        scheme, rest = url.split("://", 1)
        if "/" in rest:
            authority, path_and_query = rest.split("/", 1)
            path_part = "/" + path_and_query
        else:
            authority, path_part = rest, ""

        if "@" in authority:
            userinfo, hostinfo = authority.rsplit("@", 1)
            if ":" in userinfo:
                user, password = userinfo.split(":", 1)
                if any(ch in password for ch in "@:/?#[]"):
                    password = quote(unquote(password), safe="")
                userinfo = f"{user}:{password}"
            authority = f"{userinfo}@{hostinfo}"

        url = f"{scheme}://{authority}{path_part}"

        # asyncpg expects ssl=require rather than libpq's sslmode=require
        parsed = urlparse(url)
        if parsed.query:
            params = []
            for k, v in parse_qsl(parsed.query, keep_blank_values=True):
                if k == "sslmode":
                    if v in ("require", "verify-ca", "verify-full"):
                        params.append(("ssl", "require"))
                    elif v == "disable":
                        params.append(("ssl", "disable"))
                elif k in ("pgbouncer", "connection_limit"):
                    continue
                else:
                    params.append((k, v))
            url = urlunparse(parsed._replace(query=urlencode(params)))
    return url

def get_database_url() -> str:
    raw_url = os.getenv("DATABASE_URL") or f"sqlite+aiosqlite:///{BASE_DIR}/room.db"
    return normalize_database_url(raw_url)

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
    FRONTEND_DIST_DIR: Path = ROOT_DIR / "frontend" / "dist"

    model_config = SettingsConfigDict(env_file=(ROOT_DIR / ".env", ".env"), extra="allow")

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def _normalize_db_url(cls, v: str) -> str:
        return normalize_database_url(v)

    @property
    def is_production(self) -> bool:
        return self.ENV.strip().lower() == "production"

def validate_production_settings(cfg: Settings) -> None:
    if cfg.is_production:
        if not cfg.SECRET_KEY or cfg.SECRET_KEY.strip() == "" or cfg.SECRET_KEY == DEFAULT_SECRET_KEY:
            raise RuntimeError(
                "Refusing to start in production without a secure custom SECRET_KEY."
            )
        if "sqlite" in cfg.DATABASE_URL:
            raise RuntimeError(
                "Refusing to start in production with SQLite (ephemeral storage loses user data). "
                "Set DATABASE_URL to your Supabase PostgreSQL connection string."
            )

settings = Settings()
settings.LOCAL_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
