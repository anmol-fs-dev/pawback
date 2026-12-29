from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

DocumentCategoryLiteral = Literal[
    "VACCINATION_CERT",
    "DEWORMING_RECORD",
    "PRESCRIPTION",
    "DIAGNOSTIC_REPORT",
    "BLOOD_TEST",
    "IMAGING",
    "SURGERY_RECORD",
    "CONSULTATION_NOTE",
    "OTHER",
]

EventCategoryLiteral = Literal[
    "MEDICAL_HISTORY",
    "ALLERGY",
    "CONDITION",
    "SURGERY",
    "PRESCRIPTION",
    "DIAGNOSTIC_REPORT",
    "BLOOD_TEST",
    "IMAGING",
    "CONSULTATION_NOTE",
    "MEDICATION",
]


class MedicalDocumentRead(BaseModel):
    """Strictly omits raw storage_key to avoid leaking internal object storage paths."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    category: str
    title: str
    notes: str | None = None
    event_date: date | None = None
    original_filename: str
    mime_type: str
    file_size_bytes: int
    sha256_checksum: str
    related_event_id: UUID | None = None
    record_source: str
    verification_status: str
    is_archived: bool
    created_at: datetime


class SignedDocumentAccessResponse(BaseModel):
    document_id: UUID
    original_filename: str
    mime_type: str
    expires_in_seconds: int
    access_url: str
    uses_authenticated_proxy: bool = False


class MedicalEventCreate(BaseModel):
    event_category: EventCategoryLiteral
    title: str = Field(min_length=2, max_length=160)
    summary: str | None = Field(default=None, max_length=2000)
    event_date: date
    severity_or_status: str | None = Field(default=None, max_length=40)
    veterinarian_name: str | None = Field(default=None, max_length=120)
    clinic_name: str | None = Field(default=None, max_length=160)
    medication_name: str | None = Field(default=None, max_length=120)
    dosage_notes: str | None = Field(default=None, max_length=160)
    document_id: UUID | None = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Title is required.")
        return cleaned


class MedicalEventUpdate(BaseModel):
    event_category: EventCategoryLiteral | None = None
    title: str | None = Field(default=None, min_length=2, max_length=160)
    summary: str | None = Field(default=None, max_length=2000)
    event_date: date | None = None
    severity_or_status: str | None = Field(default=None, max_length=40)
    veterinarian_name: str | None = Field(default=None, max_length=120)
    clinic_name: str | None = Field(default=None, max_length=160)
    medication_name: str | None = Field(default=None, max_length=120)
    dosage_notes: str | None = Field(default=None, max_length=160)
    document_id: UUID | None = None


class MedicalEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    event_category: str
    title: str
    summary: str | None = None
    event_date: date
    severity_or_status: str | None = None
    veterinarian_name: str | None = None
    clinic_name: str | None = None
    medication_name: str | None = None
    dosage_notes: str | None = None
    document_id: UUID | None = None
    record_source: str
    verification_status: str
    is_archived: bool
    created_at: datetime
    updated_at: datetime


class HealthcareAccessLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    actor_user_id: UUID | None = None
    action: str
    entity_type: str
    entity_id: str | None = None
    details: dict
    created_at: datetime
