"""Optional bootstrap script to seed an initial ADMIN account from environment variables.

Usage:
    python -m app.db.init_db
"""

import logging
from datetime import UTC, datetime

from app.core.config import get_settings
from app.core.security import hash_password, normalize_phone_e164
from app.db.session import get_session_factory
from app.models.user import User, UserRole
from app.repositories.user_repo import UserRepository

logger = logging.getLogger("app.init_db")


def seed_admin_if_configured() -> None:
    settings = get_settings()
    if not settings.seed_admin_email or not settings.seed_admin_password:
        logger.info("SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set; skipping admin seed.")
        return

    email = settings.seed_admin_email.strip().lower()
    with get_session_factory()() as db:
        repo = UserRepository(db)
        if repo.get_by_email(email) is not None:
            logger.info("Admin user %s already exists; skipping.", email)
            return

        now = datetime.now(UTC)
        admin = User(
            full_name=settings.seed_admin_name.strip(),
            email=email,
            phone=normalize_phone_e164(settings.seed_admin_phone),
            password_hash=hash_password(settings.seed_admin_password),
            role=UserRole.ADMIN,
            email_verified=True,
            phone_verified=False,
            is_active=True,
            terms_accepted_at=now,
            privacy_accepted_at=now,
        )
        repo.create(admin)
        db.commit()
        logger.info("Seeded admin account: %s", email)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    seed_admin_if_configured()
