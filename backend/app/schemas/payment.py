from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.models.studio import FulfilmentStatus, OrderStatus, PaymentState, PaymentStatus
from app.schemas.studio import OrderItemRead, ShippingAddressInput


class CreatePaymentOrderRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    order_id: UUID | None = None
    shipping_address: ShippingAddressInput | None = None
    notes: str | None = Field(default=None, max_length=500)
    idempotency_key: str | None = Field(default=None, max_length=128)
    # Optional client-displayed total strictly used for drift/tamper detection (never trusted).
    expected_total_paise: int | None = Field(default=None, ge=0)
    amount_paise: int | None = Field(default=None, ge=0)
    amount: int | None = Field(default=None, ge=0)


class CreatePaymentOrderResponse(BaseModel):
    order_id: UUID
    order_number: str
    razorpay_order_id: str
    razorpay_key_id: str
    amount_paise: int
    currency: str = "INR"
    mode: str = "test"
    payment_state: PaymentState
    fulfilment_status: FulfilmentStatus
    prefill_name: str
    prefill_email: str
    prefill_contact: str


class VerifyPaymentRequest(BaseModel):
    order_id: UUID
    razorpay_order_id: str = Field(min_length=4, max_length=64)
    razorpay_payment_id: str = Field(min_length=4, max_length=64)
    razorpay_signature: str = Field(min_length=16, max_length=256)


class RecordPaymentFailureRequest(BaseModel):
    order_id: UUID
    razorpay_order_id: str = Field(min_length=4, max_length=64)
    razorpay_payment_id: str | None = Field(default=None, max_length=64)
    error_code: str | None = Field(default=None, max_length=80)
    error_description: str | None = Field(default=None, max_length=300)
    method: str | None = Field(default=None, max_length=40)


class PaymentAttemptRead(BaseModel):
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


class PaymentStatusResponse(BaseModel):
    order_id: UUID
    order_number: str
    subtotal_paise: int
    shipping_paise: int
    tax_paise: int
    total_paise: int
    currency: str
    status: OrderStatus
    payment_status: PaymentStatus
    payment_state: PaymentState
    fulfilment_status: FulfilmentStatus
    razorpay_order_id: str | None = None
    razorpay_payment_id: str | None = None
    paid_at: datetime | None = None
    verified_captured: bool
    can_retry: bool
    message: str
    shipping_address_snapshot: dict[str, Any]
    notes: str | None = None
    items: list[OrderItemRead] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class VerifyPaymentResponse(BaseModel):
    verified: bool
    captured: bool
    order: PaymentStatusResponse


class WebhookAckResponse(BaseModel):
    status: str
    event_id: str | None = None
