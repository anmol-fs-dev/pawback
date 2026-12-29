from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class PetCaregiverCreate(BaseModel):
    user_email: EmailStr
    relationship_label: str = Field(default="Caregiver", min_length=2, max_length=60)
    can_view_profile: bool = True
    can_edit_profile: bool = False
    can_view_health: bool = False
    can_edit_health: bool = False
    can_receive_reminders: bool = False

    @field_validator("relationship_label")
    @classmethod
    def clean_label(cls, v: str) -> str:
        cleaned = v.strip()
        return cleaned or "Caregiver"


class PetCaregiverUpdate(BaseModel):
    relationship_label: str | None = Field(default=None, min_length=2, max_length=60)
    can_view_profile: bool | None = None
    can_edit_profile: bool | None = None
    can_view_health: bool | None = None
    can_edit_health: bool | None = None
    can_receive_reminders: bool | None = None


class PetCaregiverRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    user_id: UUID
    user_name: str
    user_email: str
    relationship_label: str
    status: str
    can_view_profile: bool
    can_edit_profile: bool
    can_view_health: bool
    can_edit_health: bool
    can_receive_reminders: bool
    revoked_at: datetime | None = None
    created_at: datetime


class OwnershipTransferCreate(BaseModel):
    to_email: EmailStr
    include_health_history: bool = False
    revoke_existing_caregivers: bool = True
    transfer_note: str | None = Field(default=None, max_length=500)


class OwnershipTransferRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    pet_code: str
    pet_name: str
    from_owner_id: UUID
    from_owner_name: str
    from_owner_email: str
    to_user_id: UUID | None = None
    to_email: str
    include_health_history: bool
    revoke_existing_caregivers: bool
    status: str
    transfer_note: str | None = None
    responded_at: datetime | None = None
    created_at: datetime


class PetIdentityHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    pet_code_snapshot: str
    event_type: str
    actor_user_id: UUID | None = None
    actor_name: str | None = None
    subject_user_id: UUID | None = None
    subject_name: str | None = None
    details: dict[str, Any]
    created_at: datetime


class PetAccessSummary(BaseModel):
    pet_id: UUID
    pet_code: str
    is_primary_owner: bool
    can_view_profile: bool
    can_edit_profile: bool
    can_view_health: bool
    can_edit_health: bool
    can_receive_reminders: bool
    health_history_restricted_before: datetime | None = None


class SharedPetSummary(BaseModel):
    id: UUID
    pet_code: str
    name: str
    species: str
    breed: str | None = None
    photo_url: str | None = None
    status: str
    relationship_label: str
    can_view_profile: bool
    can_edit_profile: bool
    can_view_health: bool
    can_edit_health: bool
    can_receive_reminders: bool
