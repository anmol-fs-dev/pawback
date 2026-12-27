from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.security import normalize_phone_e164
from app.models.pet import PetGender, PetSpecies, PetStatus, SterilisationStatus


def _strip_optional(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


class EmergencyContactCreate(BaseModel):
    contact_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=8, max_length=25)
    priority: int = Field(default=1, ge=1, le=20)
    is_public: bool = False

    @field_validator("contact_name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Contact name must be at least 2 characters.")
        return cleaned

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return normalize_phone_e164(v)


class EmergencyContactUpdate(BaseModel):
    contact_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=8, max_length=25)
    priority: int | None = Field(default=None, ge=1, le=20)
    is_public: bool | None = None

    @field_validator("contact_name")
    @classmethod
    def clean_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Contact name must be at least 2 characters.")
        return cleaned

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return normalize_phone_e164(v)


class EmergencyContactRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID
    contact_name: str
    phone: str
    priority: int
    is_public: bool
    created_at: datetime
    updated_at: datetime


class PetCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    species: PetSpecies
    breed: str | None = Field(default=None, max_length=120)
    gender: PetGender | None = None
    date_of_birth: date | None = None
    approximate_age: str | None = Field(default=None, max_length=60)
    colour: str | None = Field(default=None, max_length=80)
    identifying_marks: str | None = Field(default=None, max_length=1000)

    medical_notes: str | None = Field(default=None, max_length=2000)
    public_medical_notes: str | None = Field(default=None, max_length=1000)
    allergies: str | None = Field(default=None, max_length=1000)
    medication: str | None = Field(default=None, max_length=1000)
    behaviour_notes: str | None = Field(default=None, max_length=2000)
    public_handling_instructions: str | None = Field(default=None, max_length=1000)
    missing_pet_instructions: str | None = Field(default=None, max_length=1000)

    microchip_number: str | None = Field(default=None, max_length=80)
    sterilisation_status: SterilisationStatus | None = None

    # Privacy-first defaults (PRD §7.15)
    public_show_phone: bool = False
    public_show_whatsapp: bool = False
    public_show_gender: bool = True
    public_show_breed: bool = True
    public_show_medical: bool = True

    @field_validator("name")
    @classmethod
    def clean_pet_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Pet name is required.")
        return cleaned

    @field_validator(
        "breed",
        "approximate_age",
        "colour",
        "identifying_marks",
        "medical_notes",
        "public_medical_notes",
        "allergies",
        "medication",
        "behaviour_notes",
        "public_handling_instructions",
        "missing_pet_instructions",
        "microchip_number",
    )
    @classmethod
    def clean_optionals(cls, v: str | None) -> str | None:
        return _strip_optional(v)


class PetUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    species: PetSpecies | None = None
    breed: str | None = Field(default=None, max_length=120)
    gender: PetGender | None = None
    date_of_birth: date | None = None
    approximate_age: str | None = Field(default=None, max_length=60)
    colour: str | None = Field(default=None, max_length=80)
    identifying_marks: str | None = Field(default=None, max_length=1000)

    medical_notes: str | None = Field(default=None, max_length=2000)
    public_medical_notes: str | None = Field(default=None, max_length=1000)
    allergies: str | None = Field(default=None, max_length=1000)
    medication: str | None = Field(default=None, max_length=1000)
    behaviour_notes: str | None = Field(default=None, max_length=2000)
    public_handling_instructions: str | None = Field(default=None, max_length=1000)
    missing_pet_instructions: str | None = Field(default=None, max_length=1000)

    microchip_number: str | None = Field(default=None, max_length=80)
    sterilisation_status: SterilisationStatus | None = None

    public_show_phone: bool | None = None
    public_show_whatsapp: bool | None = None
    public_show_gender: bool | None = None
    public_show_breed: bool | None = None
    public_show_medical: bool | None = None

    @field_validator("name")
    @classmethod
    def clean_pet_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Pet name cannot be empty.")
        return cleaned


class PetSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    owner_id: UUID
    name: str
    species: PetSpecies
    breed: str | None = None
    photo_url: str | None = None
    status: PetStatus
    emergency_contact_count: int = 0
    active_qr_count: int = 0
    created_at: datetime
    updated_at: datetime


class PetRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    owner_id: UUID
    name: str
    species: PetSpecies
    breed: str | None = None
    gender: PetGender | None = None
    date_of_birth: date | None = None
    approximate_age: str | None = None
    colour: str | None = None
    identifying_marks: str | None = None

    photo_url: str | None = None

    medical_notes: str | None = None
    public_medical_notes: str | None = None
    allergies: str | None = None
    medication: str | None = None
    behaviour_notes: str | None = None
    public_handling_instructions: str | None = None
    missing_pet_instructions: str | None = None

    microchip_number: str | None = None
    sterilisation_status: SterilisationStatus | None = None

    public_show_phone: bool
    public_show_whatsapp: bool
    public_show_gender: bool
    public_show_breed: bool
    public_show_medical: bool

    status: PetStatus
    archived_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    emergency_contacts: list[EmergencyContactRead] = Field(default_factory=list)


class DashboardSummaryResponse(BaseModel):
    total_pets: int
    active_pets: int
    missing_pets: int
    recovered_pets: int
    archived_pets: int
    emergency_contacts_count: int
    active_qr_tags: int = 0
    total_scans: int = 0
    open_found_reports: int = 0
    recent_pets: list[PetSummary] = Field(default_factory=list)
