from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

VaccineCategory = Literal["CORE", "NON_CORE", "BOOSTER", "OTHER"]
ReminderStatusLiteral = Literal["UPCOMING", "COMPLETED", "RESCHEDULED", "DISMISSED"]
ReminderTypeLiteral = Literal[
    "VACCINATION", "DEWORMING", "MEDICATION", "APPOINTMENT", "FOLLOW_UP", "GENERAL"
]


class VaccinationCreate(BaseModel):
    vaccine_name: str = Field(min_length=2, max_length=120)
    vaccine_category: VaccineCategory = "OTHER"
    administered_date: date
    next_due_date: date | None = None
    veterinarian_name: str | None = Field(default=None, max_length=120)
    clinic_name: str | None = Field(default=None, max_length=160)
    batch_lot_number: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("vaccine_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Vaccine name is required.")
        return cleaned


class VaccinationUpdate(BaseModel):
    vaccine_name: str | None = Field(default=None, min_length=2, max_length=120)
    vaccine_category: VaccineCategory | None = None
    administered_date: date | None = None
    next_due_date: date | None = None
    veterinarian_name: str | None = Field(default=None, max_length=120)
    clinic_name: str | None = Field(default=None, max_length=160)
    batch_lot_number: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=1000)


class VaccinationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    vaccine_name: str
    vaccine_category: str
    administered_date: date
    next_due_date: date | None = None
    veterinarian_name: str | None = None
    clinic_name: str | None = None
    batch_lot_number: str | None = None
    notes: str | None = None
    record_source: str
    verification_status: str
    document_id: UUID | None = None
    is_archived: bool
    created_at: datetime
    updated_at: datetime


class DewormingCreate(BaseModel):
    product_name: str = Field(min_length=2, max_length=120)
    administered_date: date
    dosage_info: str | None = Field(default=None, max_length=120)
    next_due_date: date | None = None
    veterinarian_name: str | None = Field(default=None, max_length=120)
    clinic_name: str | None = Field(default=None, max_length=160)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("product_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Product or medication name is required.")
        return cleaned


class DewormingUpdate(BaseModel):
    product_name: str | None = Field(default=None, min_length=2, max_length=120)
    administered_date: date | None = None
    dosage_info: str | None = Field(default=None, max_length=120)
    next_due_date: date | None = None
    veterinarian_name: str | None = Field(default=None, max_length=120)
    clinic_name: str | None = Field(default=None, max_length=160)
    notes: str | None = Field(default=None, max_length=1000)


class DewormingRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    product_name: str
    administered_date: date
    dosage_info: str | None = None
    next_due_date: date | None = None
    veterinarian_name: str | None = None
    clinic_name: str | None = None
    notes: str | None = None
    record_source: str
    verification_status: str
    document_id: UUID | None = None
    is_archived: bool
    created_at: datetime
    updated_at: datetime


class HealthReminderCreate(BaseModel):
    reminder_type: ReminderTypeLiteral = "GENERAL"
    title: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    due_date: date


class HealthReminderUpdate(BaseModel):
    status: ReminderStatusLiteral | None = None
    due_date: date | None = None
    title: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=1000)


class HealthReminderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    pet_name: str = ""
    pet_code: str = ""
    reminder_type: str
    source_entity_type: str | None = None
    source_entity_id: UUID | None = None
    title: str
    description: str | None = None
    due_date: date
    status: str
    is_overdue: bool = False
    completed_at: datetime | None = None
    email_notified_at: datetime | None = None
    created_at: datetime


class HealthTimelineEvent(BaseModel):
    id: str
    pet_id: UUID
    category: Literal["VACCINATION", "DEWORMING", "REMINDER", "MEDICAL_EVENT", "DOCUMENT"]
    title: str
    subtitle: str
    event_date: date
    record_source: str
    verification_status: str
    is_overdue: bool = False


class PetHealthOverview(BaseModel):
    pet_id: UUID
    pet_code: str
    pet_name: str
    health_history_restricted_before: datetime | None = None
    upcoming_vaccinations: list[VaccinationRead] = Field(default_factory=list)
    upcoming_deworming: list[DewormingRead] = Field(default_factory=list)
    upcoming_reminders: list[HealthReminderRead] = Field(default_factory=list)
    overdue_reminders: list[HealthReminderRead] = Field(default_factory=list)
    recent_timeline: list[HealthTimelineEvent] = Field(default_factory=list)
    medical_disclaimer: str = (
        "Pawback records owner-entered and veterinarian-provided dates for tracking only. "
        "It does not prescribe vaccines, medications, dosages, or clinical schedules."
    )
