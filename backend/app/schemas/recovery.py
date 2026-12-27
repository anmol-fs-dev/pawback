from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.core.security import normalize_phone_e164
from app.models.pet import PetStatus
from app.models.recovery import FoundReportStatus, ScanEventType


class LostModeRequest(BaseModel):
    note: str | None = Field(default=None, max_length=1000)
    missing_pet_instructions: str | None = Field(default=None, max_length=1000)


class RecoveredRequest(BaseModel):
    note: str | None = Field(default=None, max_length=1000)


class LostStatusHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    previous_status: PetStatus
    new_status: PetStatus
    note: str | None = None
    created_at: datetime


class PublicScanEventRequest(BaseModel):
    anonymous_session_id: str | None = Field(default=None, max_length=64)
    approximate_location: str | None = Field(default=None, max_length=200)


class PublicContactEventRequest(BaseModel):
    event_type: ScanEventType
    anonymous_session_id: str | None = Field(default=None, max_length=64)

    @field_validator("event_type")
    @classmethod
    def reject_plain_scan(cls, v: ScanEventType) -> ScanEventType:
        if v == ScanEventType.SCAN:
            raise ValueError("Use the /scan endpoint for QR scan events.")
        return v


class EventRecordedResponse(BaseModel):
    recorded: bool
    deduplicated: bool = False


class ScanEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    qr_tag_id: UUID
    event_type: ScanEventType
    scanned_at: datetime
    approximate_location: str | None = None


class ScanSummaryResponse(BaseModel):
    total_scans: int
    call_clicks: int
    whatsapp_clicks: int
    found_form_opens: int
    last_scanned_at: datetime | None = None
    recent_events: list[ScanEventRead] = Field(default_factory=list)
    lost_status_history: list[LostStatusHistoryRead] = Field(default_factory=list)


class FoundReportCreate(BaseModel):
    finder_name: str = Field(min_length=2, max_length=120)
    finder_phone: str = Field(min_length=8, max_length=25)
    finder_email: EmailStr | None = None
    message: str = Field(min_length=5, max_length=2000)
    location_description: str | None = Field(default=None, max_length=1000)
    latitude: Decimal | None = Field(default=None, ge=-90, le=90)
    longitude: Decimal | None = Field(default=None, ge=-180, le=180)
    location_consent: bool = False
    contact_consent: bool = True

    @field_validator("finder_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Please enter your name.")
        return cleaned

    @field_validator("finder_phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return normalize_phone_e164(v)

    @field_validator("finder_email")
    @classmethod
    def normalize_email(cls, v: EmailStr | None) -> str | None:
        return v.strip().lower() if v is not None else None

    @field_validator("message")
    @classmethod
    def clean_message(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 5:
            raise ValueError("Please add a brief message about where/how you found the pet.")
        return cleaned

    @model_validator(mode="after")
    def enforce_location_consent(self) -> "FoundReportCreate":
        if not self.contact_consent:
            raise ValueError("Consent to contact you about this report is required.")
        if (self.latitude is not None or self.longitude is not None) and not self.location_consent:
            raise ValueError("Explicit location consent is required to share GPS coordinates.")
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Both latitude and longitude must be provided together.")
        return self


class FoundReportPublicReceipt(BaseModel):
    report_id: UUID
    status: FoundReportStatus
    message: str


class FoundReportRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    qr_tag_id: UUID
    finder_name: str
    finder_phone: str
    finder_email: str | None = None
    message: str
    location_description: str | None = None
    latitude: Decimal | None = None
    longitude: Decimal | None = None
    location_consent: bool
    contact_consent: bool
    status: FoundReportStatus
    created_at: datetime
    updated_at: datetime


class FoundReportStatusUpdate(BaseModel):
    status: FoundReportStatus
