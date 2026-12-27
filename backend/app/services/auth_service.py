from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import (
    AccountLockedError,
    AppException,
    ConflictError,
    ForbiddenError,
    UnauthorizedError,
)
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    needs_password_rehash,
    verify_password,
    verify_token_hash,
)
from app.models.user import (
    EmailVerificationToken,
    PasswordResetToken,
    RefreshSession,
    User,
    UserRole,
)
from app.repositories.session_repo import SessionRepository
from app.repositories.token_repo import TokenRepository
from app.repositories.user_repo import UserRepository
from app.schemas.auth import LoginRequest, RegisterRequest
from app.services.email_service import EmailService


@dataclass(frozen=True)
class IssuedAuthSession:
    user: User
    access_token: str
    expires_in: int
    refresh_token: str
    csrf_token: str


class AuthService:
    def __init__(self, db: Session, email_service: EmailService | None = None) -> None:
        self.db = db
        self.settings = get_settings()
        self.users = UserRepository(db)
        self.sessions = SessionRepository(db)
        self.tokens = TokenRepository(db)
        self.email_service = email_service or EmailService()

    def register(
        self,
        payload: RegisterRequest,
        *,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> IssuedAuthSession:
        existing = self.users.get_by_email(payload.email)
        if existing is not None:
            raise ConflictError(
                "An account with this email address already exists.", code="EMAIL_ALREADY_EXISTS"
            )

        now = datetime.now(UTC)
        user = User(
            full_name=payload.full_name,
            email=payload.email,
            phone=payload.phone,
            password_hash=hash_password(payload.password),
            role=UserRole.OWNER,
            email_verified=False,
            phone_verified=False,
            is_active=True,
            terms_accepted_at=now,
            privacy_accepted_at=now,
            last_login_at=now,
        )

        try:
            self.users.create(user)
            raw_verify_token = self._create_email_verification_token(user)
            auth_session = self._issue_session(user, ip_address=ip_address, user_agent=user_agent)
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise ConflictError(
                "An account with this email address already exists.", code="EMAIL_ALREADY_EXISTS"
            ) from exc

        # Email delivery failure must never fail registration persistence.
        try:
            self.email_service.send_verification_email(
                to_email=user.email,
                full_name=user.full_name,
                token=raw_verify_token,
            )
        except Exception:
            pass

        return auth_session

    def login(
        self,
        payload: LoginRequest,
        *,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> IssuedAuthSession:
        user = self.users.get_by_email(payload.email)
        now = datetime.now(UTC)

        if user is None or user.deleted_at is not None:
            # Perform dummy hash work to reduce timing side-channels.
            verify_password(
                payload.password,
                "$argon2id$v=19$m=65536,t=2,p=2$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
            )
            raise UnauthorizedError("Invalid email or password.", code="INVALID_CREDENTIALS")

        if user.locked_until is not None and user.locked_until > now:
            raise AccountLockedError(
                "Account temporarily locked due to too many failed attempts. "
                f"Try again after {user.locked_until.isoformat()}."
            )

        if not verify_password(payload.password, user.password_hash):
            user.failed_login_attempts += 1
            if user.failed_login_attempts >= self.settings.max_failed_login_attempts:
                user.locked_until = now + timedelta(minutes=self.settings.account_lockout_minutes)
                user.failed_login_attempts = 0
                self.db.commit()
                raise AccountLockedError()
            self.db.commit()
            raise UnauthorizedError("Invalid email or password.", code="INVALID_CREDENTIALS")

        if not user.is_active:
            raise ForbiddenError(
                "Your account has been suspended. Please contact support.", code="ACCOUNT_SUSPENDED"
            )

        user.failed_login_attempts = 0
        user.locked_until = None
        user.last_login_at = now
        if needs_password_rehash(user.password_hash):
            user.password_hash = hash_password(payload.password)

        auth_session = self._issue_session(user, ip_address=ip_address, user_agent=user_agent)
        self.db.commit()
        return auth_session

    def refresh(
        self,
        *,
        raw_refresh_token: str | None,
        csrf_header: str | None,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> IssuedAuthSession:
        if not raw_refresh_token:
            raise UnauthorizedError("Refresh session missing.", code="REFRESH_MISSING")

        stored = self.sessions.get_by_token_hash(hash_token(raw_refresh_token))
        now = datetime.now(UTC)
        if stored is None:
            raise UnauthorizedError("Invalid refresh session.", code="REFRESH_INVALID")

        # Refresh token reuse detection: revoke the entire family immediately.
        if stored.revoked_at is not None:
            self.sessions.revoke_family(stored.family_id, when=now)
            self.db.commit()
            raise UnauthorizedError(
                "Session has been revoked. Please sign in again.", code="REFRESH_REUSED"
            )

        if stored.expires_at <= now:
            stored.revoked_at = now
            self.db.commit()
            raise UnauthorizedError(
                "Session expired. Please sign in again.", code="REFRESH_EXPIRED"
            )

        if not csrf_header or not verify_token_hash(csrf_header, stored.csrf_token_hash):
            raise ForbiddenError("CSRF validation failed.", code="CSRF_INVALID")

        user = self.users.get_by_id(stored.user_id)
        if user is None or user.deleted_at is not None or not user.is_active:
            self.sessions.revoke_family(stored.family_id, when=now)
            self.db.commit()
            raise UnauthorizedError(
                "Account is inactive or unavailable.", code="ACCOUNT_UNAVAILABLE"
            )

        # Rotate refresh token within the same family.
        new_session = self._issue_session(
            user,
            family_id=stored.family_id,
            ip_address=ip_address,
            user_agent=user_agent,
            replaces=stored,
        )
        self.db.commit()
        return new_session

    def logout(self, *, raw_refresh_token: str | None, csrf_header: str | None) -> None:
        if not raw_refresh_token:
            return
        stored = self.sessions.get_by_token_hash(hash_token(raw_refresh_token))
        if stored is None:
            return
        if csrf_header and verify_token_hash(csrf_header, stored.csrf_token_hash):
            self.sessions.revoke_family(stored.family_id)
            self.db.commit()
        elif not csrf_header:
            raise ForbiddenError("CSRF token is required for logout.", code="CSRF_INVALID")

    def request_password_reset(self, email: str) -> None:
        user = self.users.get_by_email(email)
        if user is None or user.deleted_at is not None or not user.is_active:
            return

        self.tokens.invalidate_user_password_resets(user.id)
        raw_token = generate_opaque_token(32)
        reset_record = PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(UTC)
            + timedelta(minutes=self.settings.password_reset_expire_minutes),
        )
        self.tokens.create_password_reset(reset_record)
        self.db.commit()

        try:
            self.email_service.send_password_reset_email(
                to_email=user.email,
                full_name=user.full_name,
                token=raw_token,
            )
        except Exception:
            pass

    def reset_password(self, *, raw_token: str, new_password: str) -> None:
        record = self.tokens.get_password_reset_by_hash(hash_token(raw_token))
        now = datetime.now(UTC)
        if record is None or record.used_at is not None or record.expires_at <= now:
            raise AppException(
                "Reset link is invalid or has expired.", code="INVALID_RESET_TOKEN", status_code=400
            )

        user = self.users.get_by_id(record.user_id)
        if user is None or user.deleted_at is not None:
            raise AppException(
                "Reset link is invalid or has expired.", code="INVALID_RESET_TOKEN", status_code=400
            )

        user.password_hash = hash_password(new_password)
        user.failed_login_attempts = 0
        user.locked_until = None
        record.used_at = now
        # Invalidate all existing refresh sessions on password change.
        self.sessions.revoke_all_for_user(user.id, when=now)
        self.db.commit()

    def send_email_verification(self, user: User) -> None:
        if user.email_verified:
            return
        self.tokens.invalidate_user_email_verifications(user.id)
        raw_token = self._create_email_verification_token(user)
        self.db.commit()
        try:
            self.email_service.send_verification_email(
                to_email=user.email,
                full_name=user.full_name,
                token=raw_token,
            )
        except Exception:
            pass

    def verify_email(self, *, raw_token: str) -> User:
        record = self.tokens.get_email_verification_by_hash(hash_token(raw_token))
        now = datetime.now(UTC)
        if record is None or record.used_at is not None or record.expires_at <= now:
            raise AppException(
                "Verification link is invalid or has expired.",
                code="INVALID_VERIFICATION_TOKEN",
                status_code=400,
            )

        user = self.users.get_by_id(record.user_id)
        if user is None or user.deleted_at is not None:
            raise AppException(
                "Verification link is invalid or has expired.",
                code="INVALID_VERIFICATION_TOKEN",
                status_code=400,
            )

        if user.email.lower() != record.email_snapshot.lower():
            raise AppException(
                "This verification link no longer matches your current email address.",
                code="EMAIL_MISMATCH",
                status_code=400,
            )

        user.email_verified = True
        record.used_at = now
        self.db.commit()
        return user

    def _create_email_verification_token(self, user: User) -> str:
        raw_token = generate_opaque_token(32)
        record = EmailVerificationToken(
            user_id=user.id,
            email_snapshot=user.email,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(UTC)
            + timedelta(hours=self.settings.email_verification_expire_hours),
        )
        self.tokens.create_email_verification(record)
        return raw_token

    def _issue_session(
        self,
        user: User,
        *,
        family_id: UUID | None = None,
        ip_address: str | None = None,
        user_agent: str | None = None,
        replaces: RefreshSession | None = None,
    ) -> IssuedAuthSession:
        raw_refresh = generate_opaque_token(48)
        raw_csrf = generate_opaque_token(24)
        now = datetime.now(UTC)

        session_row = RefreshSession(
            user_id=user.id,
            family_id=family_id or uuid4(),
            token_hash=hash_token(raw_refresh),
            csrf_token_hash=hash_token(raw_csrf),
            user_agent=(user_agent or "")[:255] or None,
            ip_address=(ip_address or "")[:64] or None,
            expires_at=now + timedelta(days=self.settings.refresh_token_expire_days),
        )
        self.sessions.create(session_row)

        if replaces is not None:
            replaces.revoked_at = now
            replaces.replaced_by_id = session_row.id

        access_token, expires_in = create_access_token(user.id, user.role.value)
        return IssuedAuthSession(
            user=user,
            access_token=access_token,
            expires_in=expires_in,
            refresh_token=raw_refresh,
            csrf_token=raw_csrf,
        )
