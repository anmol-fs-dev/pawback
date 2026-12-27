from datetime import datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.pet import PetGender, PetSpecies, PetStatus
from app.models.qr import QRTagStatus


class QRTagCreate(BaseModel):
    label: str | None = Field(default=None, max_length=80)

    @field_validator("label")
    @classmethod
    def clean_label(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class QRTagReplaceRequest(BaseModel):
    label: str | None = Field(default=None, max_length=80)
    activate_immediately: bool = True

    @field_validator("label")
    @classmethod
    def clean_label(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class QRTagDesignSummary(BaseModel):
    customization_id: UUID
    design_id: UUID
    design_name: str
    product_name: str
    product_material: str
    shape: str
    colour: str
    colour_hex: str
    finish: str
    pet_name_display: str
    font: str
    decoration: str
    qr_placement: str = "center"
    unit_price_paise: int
    artwork_url: str
    updated_at: datetime


class QRTagRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    pet_id: UUID | None = None
    serial_number: str
    public_token: str
    masked_token: str
    public_url: str
    label: str | None = None
    status: QRTagStatus
    inventory_status: str = "SOLD"
    sales_channel: str = "ONLINE"
    claimed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    activated_at: datetime | None = None
    revoked_at: datetime | None = None
    replaced_by_id: UUID | None = None
    latest_design: QRTagDesignSummary | None = None


class PublicLookupState(StrEnum):
    OK = "OK"
    UNCLAIMED_TAG = "UNCLAIMED_TAG"
    INACTIVE_TAG = "INACTIVE_TAG"
    ARCHIVED_PET = "ARCHIVED_PET"
    NOT_FOUND = "NOT_FOUND"


class PublicEmergencyContact(BaseModel):
    contact_name: str
    phone: str
    priority: int


class PublicPetProfile(BaseModel):
    """Strictly sanitized public view — NEVER exposes internal DB IDs or private owner data."""

    name: str
    species: PetSpecies
    breed: str | None = None
    gender: PetGender | None = None
    approximate_age: str | None = None
    colour: str | None = None
    identifying_marks: str | None = None
    photo_url: str | None = None
    public_medical_notes: str | None = None
    public_handling_instructions: str | None = None
    missing_pet_instructions: str | None = None
    status: PetStatus
    show_call_button: bool = False
    show_whatsapp_button: bool = False
    owner_phone: str | None = None
    whatsapp_url: str | None = None
    public_contacts: list[PublicEmergencyContact] = Field(default_factory=list)


class PublicPetLookupResponse(BaseModel):
    state: PublicLookupState
    message: str
    serial_number: str | None = None
    pet: PublicPetProfile | None = None
