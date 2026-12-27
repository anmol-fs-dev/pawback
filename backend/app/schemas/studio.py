from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.studio import CustomizationStatus, OrderStatus, PaymentStatus, TagShape


class TagDesignVariantRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    design_id: UUID
    colour: str
    colour_hex: str
    finish: str
    shape: TagShape
    additional_price_paise: int
    is_available: bool


class TagDesignVariantCreate(BaseModel):
    colour: str = Field(min_length=2, max_length=40)
    colour_hex: str = Field(min_length=4, max_length=16, pattern=r"^#[0-9A-Fa-f]{3,8}$")
    finish: str = Field(min_length=2, max_length=40)
    shape: TagShape
    additional_price_paise: int = Field(default=0, ge=0, le=500_000)
    is_available: bool = True


class TagDesignRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    product_id: UUID
    product_slug: str
    product_name: str
    product_material: str
    base_price_paise: int
    starting_price_paise: int
    slug: str
    name: str
    description: str
    base_shape: TagShape
    preview_image_url: str | None = None
    template_configuration: dict[str, Any]
    is_active: bool
    display_order: int
    manufacturing_info: str | None = None
    dimensions: str | None = None
    stock_quantity: int = 0
    variants: list[TagDesignVariantRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class MaterialCategorySummary(BaseModel):
    product_id: UUID
    slug: str
    name: str
    material: str
    description: str
    image_url: str | None = None
    dimensions: str | None = None
    manufacturing_info: str | None = None
    stock_quantity: int
    starting_price_paise: int
    design_count: int
    available_finishes: list[str]
    available_shapes: list[TagShape]


class TagDesignCreate(BaseModel):
    product_id: UUID
    slug: str = Field(min_length=2, max_length=100, pattern=r"^[a-z0-9-]+$")
    name: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=5, max_length=2000)
    base_shape: TagShape = TagShape.ROUND
    preview_image_url: str | None = Field(default=None, max_length=1000)
    template_configuration: dict[str, Any] = Field(default_factory=dict)
    is_active: bool = True
    display_order: int = Field(default=0, ge=0, le=1000)
    variants: list[TagDesignVariantCreate] = Field(default_factory=list)


class TagDesignUpdate(BaseModel):
    product_id: UUID | None = None
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, min_length=5, max_length=2000)
    base_shape: TagShape | None = None
    preview_image_url: str | None = Field(default=None, max_length=1000)
    template_configuration: dict[str, Any] | None = None
    is_active: bool | None = None
    display_order: int | None = Field(default=None, ge=0, le=1000)


class CustomizationCreateRequest(BaseModel):
    pet_id: UUID | None = None
    setup_mode: Literal["NOW", "LATER", "GIFT"] = "NOW"
    design_id: UUID
    qr_tag_id: UUID | None = None
    tag_label: str | None = Field(default=None, max_length=80)
    shape: TagShape
    colour: str = Field(min_length=1, max_length=40)
    finish: str = Field(min_length=1, max_length=40)
    pet_name_display: str = Field(min_length=1, max_length=32)
    font: str = Field(min_length=1, max_length=60)
    decoration: str = Field(default="none", max_length=40)
    qr_placement: str = Field(default="center", pattern="^(center|bottom|back)$")
    owner_phone_print: str | None = Field(default=None, max_length=25)
    short_message: str | None = Field(default=None, max_length=40)

    @field_validator("pet_name_display")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Displayed pet name cannot be empty.")
        return cleaned


class TagCustomizationRead(BaseModel):
    id: UUID
    pet_id: UUID | None = None
    pet_name: str | None = None
    setup_mode: str = "NOW"
    qr_tag_id: UUID
    qr_serial_number: str = ""
    qr_public_token: str
    qr_public_url: str
    design_id: UUID
    design_name: str
    product_id: UUID
    product_name: str
    product_material: str
    variant_id: UUID | None = None
    customization_data: dict[str, Any]
    unit_price_paise: int
    preview_url: str | None = None
    artwork_url: str | None = None
    status: CustomizationStatus
    created_at: datetime
    updated_at: datetime


class CartAddRequest(BaseModel):
    customization_id: UUID
    quantity: int = Field(default=1, ge=1, le=20)


class CartItemUpdateRequest(BaseModel):
    quantity: int = Field(ge=1, le=20)


class CartItemRead(BaseModel):
    id: UUID
    quantity: int
    line_total_paise: int
    customization: TagCustomizationRead


class CartSummaryResponse(BaseModel):
    items: list[CartItemRead]
    item_count: int
    subtotal_paise: int
    shipping_paise: int
    free_shipping_threshold_paise: int
    tax_paise: int
    total_paise: int
    currency: str = "INR"
    manufacturing_lead_time_text: str


class ShippingAddressInput(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=10, max_length=25)
    address_line1: str = Field(min_length=4, max_length=200)
    address_line2: str | None = Field(default=None, max_length=200)
    city: str = Field(min_length=2, max_length=80)
    state: str = Field(min_length=2, max_length=80)
    postal_code: str = Field(min_length=4, max_length=12)
    country: str = Field(default="India", max_length=60)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str, info) -> str:
        import re

        cleaned = v.strip()
        country = str((info.data or {}).get("country", "India") or "India").strip().lower()
        digits = re.sub(r"[\s\-()]", "", cleaned)
        if digits.startswith("+91"):
            digits = digits[3:]
        elif digits.startswith("91") and len(digits) == 12:
            digits = digits[2:]
        if country in ("india", "in", "") and not re.fullmatch(r"[6-9][0-9]{9}", digits):
            raise ValueError("Enter a valid 10-digit Indian mobile number.")
        return cleaned

    @field_validator("postal_code")
    @classmethod
    def validate_postal_code(cls, v: str, info) -> str:
        import re

        cleaned = v.strip()
        country = str((info.data or {}).get("country", "India") or "India").strip().lower()
        if country in ("india", "in", "") and not re.fullmatch(r"[1-9][0-9]{5}", cleaned):
            raise ValueError("Enter a valid 6-digit Indian PIN code.")
        return cleaned


class CreateOrderRequest(BaseModel):
    shipping_address: ShippingAddressInput
    notes: str | None = Field(default=None, max_length=500)


class OrderItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    product_id: UUID
    design_id: UUID | None = None
    customization_id: UUID | None = None
    pet_id: UUID | None = None
    qr_tag_id: UUID
    setup_mode: str = "NOW"
    quantity: int
    unit_price_paise: int
    total_price_paise: int
    manufacturing_configuration_snapshot: dict[str, Any]


class OrderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    order_number: str
    subtotal_paise: int
    shipping_paise: int
    tax_paise: int
    total_paise: int
    currency: str
    status: OrderStatus
    payment_status: PaymentStatus
    payment_state: str = "pending"
    fulfilment_status: str = "awaiting_payment"
    razorpay_order_id: str | None = None
    razorpay_payment_id: str | None = None
    paid_at: datetime | None = None
    shipping_address_snapshot: dict[str, Any]
    notes: str | None = None
    items: list[OrderItemRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
