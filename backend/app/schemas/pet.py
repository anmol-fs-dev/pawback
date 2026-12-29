from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.security import normalize_phone_e164
from app.models.pet import MicrochipStatus, PetGender, PetSpecies, PetStatus, SterilisationStatus

WeightUnitLiteral = Literal["KG", "LB"]
DietaryRestrictionLiteral = Literal[
    "GRAIN_FREE",
    "NO_CHICKEN",
    "NO_BEEF",
    "NO_DAIRY",
    "NO_GLUTEN",
    "NO_SOY",
    "LOW_FAT",
    "LOW_PROTEIN",
    "RENAL_DIET",
    "DIABETIC_DIET",
    "HYPOALLERGENIC",
    "VEGETARIAN",
    "OTHER",
]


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
    weight_value: Decimal | None = Field(default=None, gt=0, le=500)
    weight_unit: WeightUnitLiteral | None = None
    weight_recorded_at: date | None = None
    colour: str | None = Field(default=None, max_length=80)
    identifying_marks: str | None = Field(default=None, max_length=1000)

    medical_notes: str | None = Field(default=None, max_length=2000)
    public_medical_notes: str | None = Field(default=None, max_length=1000)
    allergies: str | None = Field(default=None, max_length=1000)
    medication: str | None = Field(default=None, max_length=1000)
    dietary_restrictions: list[DietaryRestrictionLiteral] | None = None
    dietary_restrictions_notes: str | None = Field(default=None, max_length=1000)
    # Multi-entry onboarding helpers persisted as OWNER_REPORTED / UNVERIFIED medical_events rows
    known_allergies: list[str] | None = Field(default=None, max_length=20)
    medical_conditions: list[str] | None = Field(default=None, max_length=20)
    behaviour_notes: str | None = Field(default=None, max_length=2000)
    public_handling_instructions: str | None = Field(default=None, max_length=1000)
    missing_pet_instructions: str | None = Field(default=None, max_length=1000)

    microchip_status: MicrochipStatus | None = None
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
        "dietary_restrictions_notes",
        "behaviour_notes",
        "public_handling_instructions",
        "missing_pet_instructions",
        "microchip_number",
    )
    @classmethod
    def clean_optionals(cls, v: str | None) -> str | None:
        return _strip_optional(v)

    @field_validator("known_allergies", "medical_conditions")
    @classmethod
    def clean_entry_lists(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        cleaned = [item.strip()[:160] for item in v if item and item.strip()]
        return cleaned or None

    @model_validator(mode="after")
    def validate_weight_and_age(self) -> "PetCreate":
        if self.weight_value is not None and self.weight_unit is None:
            self.weight_unit = "KG"
        if self.weight_value is not None and self.weight_recorded_at is None:
            self.weight_recorded_at = date.today()
        if self.weight_value is None:
            self.weight_unit = None
            self.weight_recorded_at = None
        if self.microchip_number and self.microchip_status is None:
            self.microchip_status = MicrochipStatus.YES
        return self


class PetUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    species: PetSpecies | None = None
    breed: str | None = Field(default=None, max_length=120)
    gender: PetGender | None = None
    date_of_birth: date | None = None
    approximate_age: str | None = Field(default=None, max_length=60)
    weight_value: Decimal | None = Field(default=None, gt=0, le=500)
    weight_unit: WeightUnitLiteral | None = None
    weight_recorded_at: date | None = None
    colour: str | None = Field(default=None, max_length=80)
    identifying_marks: str | None = Field(default=None, max_length=1000)

    medical_notes: str | None = Field(default=None, max_length=2000)
    public_medical_notes: str | None = Field(default=None, max_length=1000)
    allergies: str | None = Field(default=None, max_length=1000)
    medication: str | None = Field(default=None, max_length=1000)
    dietary_restrictions: list[DietaryRestrictionLiteral] | None = None
    dietary_restrictions_notes: str | None = Field(default=None, max_length=1000)
    behaviour_notes: str | None = Field(default=None, max_length=2000)
    public_handling_instructions: str | None = Field(default=None, max_length=1000)
    missing_pet_instructions: str | None = Field(default=None, max_length=1000)

    microchip_status: MicrochipStatus | None = None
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
    pet_code: str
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
    pet_code: str
    owner_id: UUID
    name: str
    species: PetSpecies
    breed: str | None = None
    gender: PetGender | None = None
    date_of_birth: date | None = None
    approximate_age: str | None = None
    weight_value: Decimal | None = None
    weight_unit: str | None = None
    weight_recorded_at: date | None = None
    colour: str | None = None
    identifying_marks: str | None = None

    photo_url: str | None = None

    medical_notes: str | None = None
    public_medical_notes: str | None = None
    allergies: str | None = None
    medication: str | None = None
    dietary_restrictions: list[str] | None = None
    dietary_restrictions_notes: str | None = None
    behaviour_notes: str | None = None
    public_handling_instructions: str | None = None
    missing_pet_instructions: str | None = None

    microchip_status: str | None = None
    microchip_number: str | None = None
    sterilisation_status: SterilisationStatus | None = None

    public_show_phone: bool
    public_show_whatsapp: bool
    public_show_gender: bool
    public_show_breed: bool
    public_show_medical: bool

    status: PetStatus
    health_history_restricted_before: datetime | None = None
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
