from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.pet import PetSpecies, PetStatus
from app.models.qr import QRTagStatus
from app.models.recovery import FoundReportStatus


class ProductBase(BaseModel):
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=5, max_length=2000)
    material: str = Field(min_length=2, max_length=120)
    price_paise: int = Field(ge=0, le=100_000_000)
    image_url: str | None = Field(default=None, max_length=1000)
    dimensions: str | None = Field(default=None, max_length=80)
    manufacturing_info: str | None = Field(default=None, max_length=1000)
    stock_quantity: int = Field(default=0, ge=0, le=1_000_000)
    is_active: bool = True
    display_order: int = Field(default=0, ge=0, le=1000)

    @field_validator("name", "description", "material")
    @classmethod
    def strip_text(cls, v: str) -> str:
        return v.strip()


class ProductCreate(ProductBase):
    pass


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, min_length=5, max_length=2000)
    material: str | None = Field(default=None, min_length=2, max_length=120)
    price_paise: int | None = Field(default=None, ge=0, le=100_000_000)
    image_url: str | None = Field(default=None, max_length=1000)
    dimensions: str | None = Field(default=None, max_length=80)
    manufacturing_info: str | None = Field(default=None, max_length=1000)
    stock_quantity: int | None = Field(default=None, ge=0, le=1_000_000)
    is_active: bool | None = None
    display_order: int | None = Field(default=None, ge=0, le=1000)


class ProductRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    slug: str
    name: str
    description: str
    material: str
    price_paise: int
    image_url: str | None = None
    dimensions: str | None = None
    manufacturing_info: str | None = None
    stock_quantity: int
    is_active: bool
    display_order: int
    created_at: datetime
    updated_at: datetime


class AdminDashboardResponse(BaseModel):
    total_users: int
    active_users: int
    total_pets: int
    active_pets: int
    missing_pets: int
    recovered_pets: int
    archived_pets: int
    active_qr_tags: int
    inactive_or_revoked_qr_tags: int
    total_scans: int
    total_contact_clicks: int
    total_found_reports: int
    open_found_reports: int
    active_products: int
    recent_audit_logs: list["AdminAuditLogRead"] = Field(default_factory=list)


class AdminPetItem(BaseModel):
    id: UUID
    name: str
    species: PetSpecies
    breed: str | None = None
    status: PetStatus
    owner_id: UUID
    owner_name: str
    owner_email: str
    active_qr_count: int
    created_at: datetime


class AdminQRTagItem(BaseModel):
    """Masks full public token in admin listings per PRD §7.35."""

    id: UUID
    pet_id: UUID
    pet_name: str
    owner_email: str
    masked_token: str
    label: str | None = None
    status: QRTagStatus
    created_at: datetime
    revoked_at: datetime | None = None


class AdminFoundReportItem(BaseModel):
    id: UUID
    pet_id: UUID
    pet_name: str
    owner_email: str
    finder_name: str
    finder_phone: str
    finder_email: str | None = None
    message: str
    location_description: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_consent: bool
    status: FoundReportStatus
    created_at: datetime


class AdminModerationActionRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=500)


class AdminReportModerationRequest(BaseModel):
    status: FoundReportStatus
    reason: str | None = Field(default=None, max_length=500)


class AdminAuditLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    actor_user_id: UUID | None = None
    action: str
    entity_type: str
    entity_id: str | None = None
    details: dict[str, Any]
    ip_address: str | None = None
    created_at: datetime


class DailyMetricPoint(BaseModel):
    date: str
    count: int


class AdminAnalyticsResponse(BaseModel):
    window_days: int
    registrations_by_day: list[DailyMetricPoint]
    scans_by_day: list[DailyMetricPoint]
    found_reports_by_day: list[DailyMetricPoint]
    total_scans: int
    call_clicks: int
    whatsapp_clicks: int
    found_form_opens: int
    total_found_reports: int
    missing_or_recovered_cases: int
    recovered_cases: int
    recovery_rate_percent: float | None = None
    contact_click_rate_percent: float | None = None
    data_note: str


class AdminOrderPaymentAttempt(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    razorpay_order_id: str
    razorpay_payment_id: str | None = None
    amount_paise: int
    currency: str
    status: str
    signature_verified: bool
    method: str | None = None
    failure_code: str | None = None
    failure_reason: str | None = None
    captured_at: datetime | None = None
    created_at: datetime


class AdminOrderItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    product_id: UUID
    customization_id: UUID | None = None
    pet_id: UUID | None = None
    qr_tag_id: UUID
    setup_mode: str = "NOW"
    quantity: int
    unit_price_paise: int
    total_price_paise: int
    manufacturing_configuration_snapshot: dict[str, Any]


class AdminOrderItemSummary(BaseModel):
    id: UUID
    order_number: str
    owner_id: UUID
    owner_name: str
    owner_email: str
    subtotal_paise: int
    shipping_paise: int
    tax_paise: int
    total_paise: int
    currency: str
    status: str
    payment_status: str
    payment_state: str
    fulfilment_status: str
    razorpay_order_id: str | None = None
    razorpay_payment_id: str | None = None
    paid_at: datetime | None = None
    shipping_address_snapshot: dict[str, Any]
    notes: str | None = None
    items: list[AdminOrderItemRead] = Field(default_factory=list)
    payments: list[AdminOrderPaymentAttempt] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class AdminOrderFulfilmentUpdateRequest(BaseModel):
    fulfilment_status: str = Field(
        pattern=(
            r"^(awaiting_payment|production_queue|in_production|quality_check|"
            r"ready_to_dispatch|dispatched|delivered|cancelled)$"
        )
    )
    reason: str | None = Field(default=None, max_length=500)
