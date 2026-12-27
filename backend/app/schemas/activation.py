from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.pet import PetGender, PetSpecies
from app.models.qr import QRInventoryStatus, QRTagStatus


class ClaimVerifyRequest(BaseModel):
    public_token: str | None = Field(default=None, max_length=64)
    serial_number: str | None = Field(default=None, max_length=40)
    claim_code: str = Field(min_length=4, max_length=24)

    @field_validator("public_token", "serial_number")
    @classmethod
    def strip_optional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None

    @field_validator("claim_code")
    @classmethod
    def strip_code(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Claim code is required.")
        return cleaned


class ClaimVerifyResponse(BaseModel):
    claim_session_token: str
    expires_in_seconds: int
    serial_number: str
    public_token: str
    masked_token: str
    sales_channel: str
    design_name: str | None = None
    product_name: str | None = None


class ActivationPetInput(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    species: PetSpecies
    breed: str | None = Field(default=None, max_length=120)
    gender: PetGender | None = None
    approximate_age: str | None = Field(default=None, max_length=60)
    colour: str | None = Field(default=None, max_length=80)
    identifying_marks: str | None = Field(default=None, max_length=500)
    public_medical_notes: str | None = Field(default=None, max_length=500)
    public_handling_instructions: str | None = Field(default=None, max_length=500)
    missing_pet_instructions: str | None = Field(default=None, max_length=500)
    public_show_phone: bool = True
    public_show_whatsapp: bool = True
    public_show_medical: bool = True
    public_show_breed: bool = True
    public_show_gender: bool = False
    emergency_contact_name: str | None = Field(default=None, max_length=120)
    emergency_contact_phone: str | None = Field(default=None, max_length=32)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Pet name is required.")
        return cleaned


class ActivateTagRequest(BaseModel):
    claim_session_token: str = Field(min_length=16, max_length=2048)
    existing_pet_id: UUID | None = None
    new_pet: ActivationPetInput | None = None
    label: str | None = Field(default=None, max_length=80)


class ActivateTagResponse(BaseModel):
    tag_id: UUID
    serial_number: str
    public_token: str
    public_url: str
    pet_id: UUID
    pet_name: str
    status: QRTagStatus
    claimed_at: datetime


class OwnerTagSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    serial_number: str
    public_token: str
    masked_token: str
    public_url: str
    label: str | None = None
    status: QRTagStatus
    inventory_status: str
    sales_channel: str
    pet_id: UUID | None = None
    pet_name: str | None = None
    batch_code: str | None = None
    design_name: str | None = None
    product_name: str | None = None
    claimed_at: datetime | None = None
    activated_at: datetime | None = None
    created_at: datetime
    needs_activation: bool


class RetailBatchCreateRequest(BaseModel):
    batch_name: str = Field(min_length=2, max_length=120)
    product_id: UUID
    design_id: UUID | None = None
    quantity: int = Field(ge=1, le=500)
    sales_channel: Literal["RETAIL", "PARTNER"] = "RETAIL"
    allocated_partner: str | None = Field(default=None, max_length=160)
    internal_notes: str | None = Field(default=None, max_length=1000)

    @field_validator("batch_name")
    @classmethod
    def clean_batch_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Batch name is required.")
        return cleaned


class RetailBatchRead(BaseModel):
    id: UUID
    batch_code: str
    batch_name: str
    product_id: UUID
    product_name: str
    design_id: UUID | None = None
    design_name: str | None = None
    quantity: int
    allocated_partner: str | None = None
    allocation_date: datetime | None = None
    batch_status: str
    internal_notes: str | None = None
    exported_at: datetime | None = None
    created_at: datetime
    unclaimed_count: int = 0
    active_count: int = 0
    allocated_count: int = 0
    sold_count: int = 0
    blocked_count: int = 0


class RetailBatchAllocateRequest(BaseModel):
    allocated_partner: str = Field(min_length=2, max_length=160)
    internal_notes: str | None = Field(default=None, max_length=1000)


class AdminQRInventoryItem(BaseModel):
    id: UUID
    serial_number: str
    public_token_masked: str
    public_url: str
    status: QRTagStatus
    inventory_status: str
    sales_channel: str
    pet_id: UUID | None = None
    pet_name: str | None = None
    owner_email: str | None = None
    design_name: str | None = None
    batch_code: str | None = None
    allocated_partner: str | None = None
    claimed_at: datetime | None = None
    failed_claim_attempts: int = 0
    is_locked: bool = False
    created_at: datetime


class AdminQRTagStateUpdateRequest(BaseModel):
    status: QRTagStatus | None = None
    inventory_status: QRInventoryStatus | None = None
    reason: str | None = Field(default=None, max_length=300)
