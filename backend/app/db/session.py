from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

_engine = None
_SessionLocal = None


def _build_connect_args(database_url: str) -> dict[str, object]:
    args: dict[str, object] = {}
    # Supabase Transaction Pooler (PgBouncer on port 6543) requires disabling prepared statements.
    if ":6543/" in database_url:
        args["prepare_threshold"] = None
    # Enforce SSL for hosted Supabase connections even if caller omitted sslmode.
    if (
        "supabase.co" in database_url or "pooler.supabase.com" in database_url
    ) and "sslmode=" not in database_url:
        args["sslmode"] = "require"
    return args


def get_engine():
    global _engine
    if _engine is None:
        settings = get_settings()
        _engine = create_engine(
            settings.database_url,
            connect_args=_build_connect_args(settings.database_url),
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=10,
            future=True,
        )
    return _engine


def get_session_factory():
    global _SessionLocal
    if _SessionLocal is None:
        _SessionLocal = sessionmaker(
            bind=get_engine(),
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
            class_=Session,
        )
    return _SessionLocal


def get_db() -> Generator[Session, None, None]:
    session = get_session_factory()()
    try:
        yield session
    finally:
        session.close()


def check_database_connection() -> bool:
    """Verify PostgreSQL connectivity for readiness health checks."""
    with get_engine().connect() as conn:
        conn.execute(text("SELECT 1"))
    return True
