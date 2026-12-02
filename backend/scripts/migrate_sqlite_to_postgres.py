"""Migrate existing SQLite data (backend/room.db) into PostgreSQL / Supabase.

Usage:
    DATABASE_URL="postgresql://..." .\venv\Scripts\python backend/scripts/migrate_sqlite_to_postgres.py
"""
import asyncio
import os
import sqlite3
from datetime import date, datetime, timezone
from pathlib import Path
import sys

from sqlalchemy import Date, DateTime, Boolean, Enum as SAEnum
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import create_async_engine

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR))

from backend.app.config import normalize_database_url
from backend.app.database import Base
import backend.app.models  # noqa: F401
from backend.app.main import ensure_schema_migrations

SQLITE_PATH = ROOT_DIR / "backend" / "room.db"


def _coerce_value(col, val):
    if val is None:
        return None
    col_type = col.type
    if isinstance(col_type, Boolean):
        return bool(val)
    if isinstance(col_type, Date) and not isinstance(col_type, DateTime):
        if isinstance(val, date):
            return val
        return date.fromisoformat(str(val)[:10])
    if isinstance(col_type, DateTime):
        if isinstance(val, datetime):
            dt = val
        else:
            dt = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    if isinstance(col_type, SAEnum):
        enum_cls = col_type.enum_class
        if enum_cls is not None and not isinstance(val, enum_cls):
            return enum_cls(val)
    return val


async def migrate(target_db_url: str, sqlite_path: Path = SQLITE_PATH) -> dict[str, int]:
    if not sqlite_path.exists():
        raise FileNotFoundError(f"Source SQLite DB not found: {sqlite_path}")

    async_url = normalize_database_url(target_db_url)
    is_pooler = "supabase" in async_url or ":6543" in async_url
    connect_args = {"statement_cache_size": 0} if is_pooler else {}

    pg_engine = create_async_engine(
        async_url,
        echo=False,
        pool_pre_ping=True,
        connect_args=connect_args,
    )

    async with pg_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await ensure_schema_migrations(conn)

    src = sqlite3.connect(str(sqlite_path))
    src.row_factory = sqlite3.Row

    counts: dict[str, int] = {}
    try:
        src_tables = {
            r[0]
            for r in src.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        }

        async with pg_engine.begin() as conn:
            for table in Base.metadata.sorted_tables:
                if table.name not in src_tables:
                    counts[table.name] = 0
                    continue

                src_cols_info = src.execute(f"PRAGMA table_info({table.name})").fetchall()
                src_col_names = {c["name"] for c in src_cols_info}

                rows = src.execute(f"SELECT * FROM {table.name}").fetchall()
                if not rows:
                    counts[table.name] = 0
                    continue

                records = []
                for row in rows:
                    rec = {}
                    for col in table.columns:
                        if col.name in src_col_names:
                            rec[col.name] = _coerce_value(col, row[col.name])
                    records.append(rec)

                stmt = pg_insert(table).values(records).on_conflict_do_nothing()
                res = await conn.execute(stmt)
                counts[table.name] = res.rowcount if res.rowcount is not None else len(records)
    finally:
        src.close()
        await pg_engine.dispose()

    return counts


if __name__ == "__main__":
    db_url = os.getenv("SUPABASE_DATABASE_URL") or os.getenv("DATABASE_URL")
    if not db_url or "sqlite" in db_url:
        print("Error: set DATABASE_URL (or SUPABASE_DATABASE_URL) to your Supabase PostgreSQL URL.")
        sys.exit(1)

    migrated = asyncio.run(migrate(db_url))
    print("Migration completed. Inserted row counts:")
    for tbl, cnt in migrated.items():
        print(f"  {tbl}: {cnt}")
