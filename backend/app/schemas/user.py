from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.security import normalize_phone_e164
from app.models.user import EmergencyContactMethod, PreferredContactMethod, UserRole

PreferredLanguageLiteral = Literal[
    "en", "hi", "mr", "gu", "bn", "ta", "te", "kn", "ml", "pa", "other"
]


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: EmailStr
    phone: str
    role: UserRole
    email_verified: bool
    phone_verified: bool
    is_active: bool
    profile_photo_url: str | None = None
    city: str | None = None
    state: str | None = None
    preferred_language: str = "en"
    preferred_contact_method: PreferredContactMethod
    notify_health_reminders: bool = True
    notify_recovery_alerts: bool = True
    marketing_opt_in: bool = False
    marketing_opt_in_at: datetime | None = None
    emergency_contact_method: str | None = None
    # Derived dynamically from registered non-archived pets (never manually entered).
    pet_count: int = 0
    created_at: datetime
    updated_at: datetime
    last_login_at: datetime | None = None


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=25)
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    preferred_language: PreferredLanguageLiteral | None = None
    preferred_contact_method: PreferredContactMethod | None = None
    notify_health_reminders: bool | None = None
    notify_recovery_alerts: bool | None = None
    marketing_opt_in: bool | None = None
    emergency_contact_method: EmergencyContactMethod | None = None

    @field_validator("full_name")
    @classmethod
    def strip_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("city", "state")
    @classmethod
    def strip_location(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: EmailStr | None) -> str | None:
        return v.strip().lower() if v is not None else None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return normalize_phone_e164(v)


class AdminUserStatusUpdate(BaseModel):
    is_active: bool
    reason: str | None = Field(default=None, max_length=500)


class AdminUserDetail(UserRead):
    failed_login_attempts: int
    locked_until: datetime | None = None
    terms_accepted_at: datetime | None = None
    privacy_accepted_at: datetime | None = None
    deleted_at: datetime | None = None
