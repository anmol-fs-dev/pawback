from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.user import RefreshSession


class SessionRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, session: RefreshSession) -> RefreshSession:
        self.db.add(session)
        self.db.flush()
        return session

    def get_by_token_hash(self, token_hash: str) -> RefreshSession | None:
        stmt = select(RefreshSession).where(RefreshSession.token_hash == token_hash)
        return self.db.scalar(stmt)

    def revoke_family(self, family_id: UUID, *, when: datetime | None = None) -> None:
        now = when or datetime.now(UTC)
        stmt = (
            update(RefreshSession)
            .where(RefreshSession.family_id == family_id, RefreshSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        self.db.execute(stmt)

    def revoke_all_for_user(self, user_id: UUID, *, when: datetime | None = None) -> None:
        now = when or datetime.now(UTC)
        stmt = (
            update(RefreshSession)
            .where(RefreshSession.user_id == user_id, RefreshSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        self.db.execute(stmt)
