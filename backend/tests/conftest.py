import os
import re
from collections.abc import Generator
from dataclasses import dataclass

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

# Force test environment before app imports
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("EMAIL_PROVIDER", "console")
os.environ.setdefault("AUTH_RATE_LIMIT_PER_MINUTE", "200")

from app.core.config import get_settings
from app.core.rate_limit import rate_limiter
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app


@dataclass
class RecordedEmail:
    to: str
    subject: str
    body_text: str


class InMemoryEmailProvider:
    def __init__(self) -> None:
        self.sent: list[RecordedEmail] = []

    def send_email(
        self, *, to: str, subject: str, body_text: str, body_html: str | None = None
    ) -> None:
        self.sent.append(RecordedEmail(to=to, subject=subject, body_text=body_text))

    def extract_token(self, recipient: str, param: str = "token") -> str | None:
        pattern = re.compile(rf"[?&]{param}=([A-Za-z0-9_\-]+)")
        for email in reversed(self.sent):
            if email.to == recipient:
                match = pattern.search(email.body_text)
                if match:
                    return match.group(1)
        return None


def _get_test_db_url() -> str | None:
    return os.environ.get("TEST_DATABASE_URL") or get_settings().test_database_url


@pytest.fixture(scope="session")
def test_engine():
    db_url = _get_test_db_url()
    if not db_url:
        pytest.skip("TEST_DATABASE_URL not configured; skipping PostgreSQL integration tests.")

    settings = get_settings()
    schema_name = settings.test_db_schema
    connect_args: dict[str, object] = {}
    if ":6543/" in db_url:
        connect_args["prepare_threshold"] = None
    if ("supabase.co" in db_url or "pooler.supabase.com" in db_url) and "sslmode=" not in db_url:
        connect_args["sslmode"] = "require"

    # Isolate tests in their own PostgreSQL schema using SQLAlchemy schema_translate_map
    # so every DDL/DML statement is explicitly qualified as "<schema>".<table>.
    # This works reliably through Supabase Supavisor/PgBouncer (which ignores libpq
    # startup `options=-csearch_path=...` parameters) and never touches `public`.
    base_engine = create_engine(db_url, connect_args=connect_args, pool_pre_ping=True, future=True)
    try:
        with base_engine.begin() as conn:
            conn.execute(text("SELECT 1"))
            conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema_name}" CASCADE'))
            conn.execute(text(f'CREATE SCHEMA "{schema_name}"'))
    except Exception as exc:
        base_engine.dispose()
        pytest.skip(f"PostgreSQL test database unreachable ({exc}); skipping DB integration tests.")

    engine = base_engine.execution_options(schema_translate_map={None: schema_name})
    # Also ensure SQLAlchemy native ENUM types are created inside the test schema.
    for enum_type in {
        col.type
        for table in Base.metadata.tables.values()
        for col in table.columns
        if hasattr(col.type, "schema") and getattr(col.type, "native_enum", False)
    }:
        enum_type.schema = schema_name
    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)
    with base_engine.begin() as conn:
        conn.execute(text(f'DROP SCHEMA IF EXISTS "{schema_name}" CASCADE'))
    base_engine.dispose()


@pytest.fixture()
def db_session(test_engine) -> Generator[Session, None, None]:
    TestingSession = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    session = TestingSession()
    try:
        yield session
    finally:
        session.rollback()
        # Clean tables between tests for isolation
        for table in reversed(Base.metadata.sorted_tables):
            session.execute(table.delete())
        session.commit()
        session.close()


@pytest.fixture()
def email_sink(monkeypatch) -> InMemoryEmailProvider:
    provider = InMemoryEmailProvider()
    import app.services.email_service as email_mod

    monkeypatch.setattr(email_mod, "get_email_provider", lambda: provider)
    return provider


@pytest.fixture()
def client(
    db_session: Session, email_sink: InMemoryEmailProvider
) -> Generator[TestClient, None, None]:
    rate_limiter.reset()
    app = create_app()

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
