from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.user import EmailVerificationToken, PasswordResetToken


class TokenRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create_password_reset(self, token: PasswordResetToken) -> PasswordResetToken:
        self.db.add(token)
        self.db.flush()
        return token

    def get_password_reset_by_hash(self, token_hash: str) -> PasswordResetToken | None:
        stmt = select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
        return self.db.scalar(stmt)

    def invalidate_user_password_resets(self, user_id: UUID) -> None:
        now = datetime.now(UTC)
        stmt = (
            update(PasswordResetToken)
            .where(PasswordResetToken.user_id == user_id, PasswordResetToken.used_at.is_(None))
            .values(used_at=now)
        )
        self.db.execute(stmt)

    def create_email_verification(self, token: EmailVerificationToken) -> EmailVerificationToken:
        self.db.add(token)
        self.db.flush()
        return token

    def get_email_verification_by_hash(self, token_hash: str) -> EmailVerificationToken | None:
        stmt = select(EmailVerificationToken).where(EmailVerificationToken.token_hash == token_hash)
        return self.db.scalar(stmt)

    def invalidate_user_email_verifications(self, user_id: UUID) -> None:
        now = datetime.now(UTC)
        stmt = (
            update(EmailVerificationToken)
            .where(
                EmailVerificationToken.user_id == user_id, EmailVerificationToken.used_at.is_(None)
            )
            .values(used_at=now)
        )
        self.db.execute(stmt)
