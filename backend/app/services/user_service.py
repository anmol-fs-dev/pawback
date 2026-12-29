from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.models.audit import AdminAuditLog
from app.models.pet import Pet, PetStatus
from app.models.user import User, UserRole
from app.repositories.session_repo import SessionRepository
from app.repositories.user_repo import UserRepository
from app.schemas.user import AdminUserStatusUpdate, UserRead, UserUpdate
from app.services.auth_service import AuthService


def build_user_read(db: Session, user: User) -> UserRead:
    count = (
        db.scalar(
            select(func.count(Pet.id)).where(
                Pet.owner_id == user.id,
                Pet.status != PetStatus.ARCHIVED,
            )
        )
        or 0
    )
    read = UserRead.model_validate(user)
    read.pet_count = int(count)
    return read


class UserService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)
        self.sessions = SessionRepository(db)

    def update_profile(self, user: User, payload: UserUpdate) -> User:
        email_changed = False
        if payload.email is not None and payload.email.lower() != user.email.lower():
            existing = self.users.get_by_email(payload.email)
            if existing is not None and existing.id != user.id:
                raise ConflictError(
                    "An account with this email address already exists.",
                    code="EMAIL_ALREADY_EXISTS",
                )
            user.email = payload.email.lower()
            user.email_verified = False
            email_changed = True

        if payload.phone is not None and payload.phone != user.phone:
            user.phone = payload.phone
            user.phone_verified = False

        if payload.full_name is not None:
            user.full_name = payload.full_name

        if payload.preferred_contact_method is not None:
            user.preferred_contact_method = payload.preferred_contact_method

        if "city" in payload.model_fields_set:
            user.city = payload.city
        if "state" in payload.model_fields_set:
            user.state = payload.state
        if payload.preferred_language is not None:
            user.preferred_language = payload.preferred_language
        if payload.notify_health_reminders is not None:
            user.notify_health_reminders = payload.notify_health_reminders
        if payload.notify_recovery_alerts is not None:
            user.notify_recovery_alerts = payload.notify_recovery_alerts
        if payload.marketing_opt_in is not None:
            if payload.marketing_opt_in != user.marketing_opt_in:
                user.marketing_opt_in = payload.marketing_opt_in
                user.marketing_opt_in_at = datetime.now(UTC) if payload.marketing_opt_in else None
        if "emergency_contact_method" in payload.model_fields_set:
            user.emergency_contact_method = (
                payload.emergency_contact_method.value
                if payload.emergency_contact_method is not None
                else None
            )

        self.db.commit()
        self.db.refresh(user)

        if email_changed:
            AuthService(self.db).send_email_verification(user)

        return user

    def delete_own_account(self, user: User) -> None:
        """DPDP-friendly deletion: anonymize PII and revoke sessions while keeping FK integrity."""
        now = datetime.now(UTC)
        user.full_name = "Deleted User"
        user.email = f"deleted-{user.id}@anonymized.invalid"
        user.phone = "+0000000000"
        user.profile_photo_url = None
        user.is_active = False
        user.email_verified = False
        user.phone_verified = False
        user.deleted_at = now
        self.sessions.revoke_all_for_user(user.id, when=now)
        self.db.commit()

    def list_users_for_admin(
        self,
        *,
        search: str | None = None,
        role: UserRole | None = None,
        is_active: bool | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[User], int]:
        return self.users.list_paginated(
            search=search,
            role=role,
            is_active=is_active,
            page=page,
            page_size=page_size,
        )

    def get_user_for_admin(self, user_id: UUID) -> User:
        user = self.users.get_by_id(user_id)
        if user is None or user.deleted_at is not None:
            raise NotFoundError("User not found.", code="USER_NOT_FOUND")
        return user

    def set_user_active_status(
        self,
        *,
        actor: User,
        target_user_id: UUID,
        payload: AdminUserStatusUpdate,
        ip_address: str | None = None,
    ) -> User:
        if actor.id == target_user_id and not payload.is_active:
            raise ForbiddenError("You cannot suspend your own account.", code="CANNOT_SUSPEND_SELF")

        target = self.get_user_for_admin(target_user_id)
        previous_state = target.is_active
        target.is_active = payload.is_active
        if not payload.is_active:
            self.sessions.revoke_all_for_user(target.id)

        audit = AdminAuditLog(
            actor_user_id=actor.id,
            action="USER_STATUS_CHANGED",
            entity_type="user",
            entity_id=str(target.id),
            details={
                "previous_is_active": previous_state,
                "new_is_active": payload.is_active,
                "reason": payload.reason,
            },
            ip_address=ip_address,
        )
        self.db.add(audit)
        self.db.commit()
        self.db.refresh(target)
        return target
