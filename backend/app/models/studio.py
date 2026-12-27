from datetime import datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class TagShape(StrEnum):
    ROUND = "ROUND"
    BONE = "BONE"
    SHIELD = "SHIELD"
    PAW = "PAW"
    HEXAGON = "HEXAGON"
    MILITARY = "MILITARY"


class CustomizationStatus(StrEnum):
    DRAFT = "DRAFT"
    IN_CART = "IN_CART"
    ORDERED = "ORDERED"


class OrderStatus(StrEnum):
    CREATED = "CREATED"
    PAYMENT_PENDING = "PAYMENT_PENDING"
    PAID = "PAID"
    PROCESSING = "PROCESSING"
    SHIPPED = "SHIPPED"
    DELIVERED = "DELIVERED"
    CANCELLED = "CANCELLED"
    REFUNDED = "REFUNDED"


class PaymentStatus(StrEnum):
    DEFERRED = "DEFERRED"
    PENDING = "PENDING"
    PAID = "PAID"
    FAILED = "FAILED"
    REFUNDED = "REFUNDED"


class PaymentState(StrEnum):
    PENDING = "pending"
    AUTHORIZED = "authorized"
    CAPTURED = "captured"
    FAILED = "failed"
    REFUNDED = "refunded"


class FulfilmentStatus(StrEnum):
    AWAITING_PAYMENT = "awaiting_payment"
    PRODUCTION_QUEUE = "production_queue"
    IN_PRODUCTION = "in_production"
    QUALITY_CHECK = "quality_check"
    READY_TO_DISPATCH = "ready_to_dispatch"
    DISPATCHED = "dispatched"
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


class TagDesign(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "tag_designs"
    __table_args__ = (
        Index("ix_tag_designs_product_active", "product_id", "is_active"),
        Index("ix_tag_designs_display_order", "display_order"),
    )

    product_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("products.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    slug: Mapped[str] = mapped_column(String(100), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    base_shape: Mapped[TagShape] = mapped_column(
        Enum(TagShape, name="tag_shape", native_enum=True),
        nullable=False,
        default=TagShape.ROUND,
    )
    preview_image_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    template_configuration: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    product = relationship("Product")
    variants: Mapped[list["TagDesignVariant"]] = relationship(
        back_populates="design",
        cascade="all, delete-orphan",
        order_by="TagDesignVariant.additional_price_paise, TagDesignVariant.colour",
    )


class TagDesignVariant(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "tag_design_variants"
    __table_args__ = (
        Index("ix_tag_design_variants_design_avail", "design_id", "is_available"),
        UniqueConstraint(
            "design_id",
            "colour",
            "finish",
            "shape",
            name="uq_tag_design_variants_combo",
        ),
    )

    design_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("tag_designs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    colour: Mapped[str] = mapped_column(String(40), nullable=False)
    colour_hex: Mapped[str] = mapped_column(String(16), nullable=False)
    finish: Mapped[str] = mapped_column(String(40), nullable=False)
    shape: Mapped[TagShape] = mapped_column(
        Enum(TagShape, name="tag_shape", native_enum=True, create_type=False),
        nullable=False,
    )
    additional_price_paise: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    design: Mapped[TagDesign] = relationship(back_populates="variants")


class TagCustomization(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "tag_customizations"
    __table_args__ = (Index("ix_tag_customizations_user_status", "user_id", "status"),)

    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    pet_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    qr_tag_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("qr_tags.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    design_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("tag_designs.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    variant_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("tag_design_variants.id", ondelete="SET NULL"),
        nullable=True,
    )
    customization_data: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    unit_price_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    preview_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    artwork_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[CustomizationStatus] = mapped_column(
        Enum(CustomizationStatus, name="customization_status", native_enum=True),
        nullable=False,
        default=CustomizationStatus.DRAFT,
    )

    design = relationship("TagDesign")
    pet = relationship("Pet")
    qr_tag = relationship("QRTag")


class CartItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "cart_items"
    __table_args__ = (
        UniqueConstraint("user_id", "customization_id", name="uq_cart_items_user_customization"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    customization_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("tag_customizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)

    customization: Mapped[TagCustomization] = relationship("TagCustomization")


class Order(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "orders"
    __table_args__ = (Index("ix_orders_owner_created", "owner_id", "created_at"),)

    owner_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    order_number: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    subtotal_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    shipping_paise: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    tax_paise: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    total_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    status: Mapped[OrderStatus] = mapped_column(
        Enum(OrderStatus, name="order_status", native_enum=True),
        nullable=False,
        default=OrderStatus.CREATED,
    )
    payment_status: Mapped[PaymentStatus] = mapped_column(
        Enum(PaymentStatus, name="payment_status", native_enum=True),
        nullable=False,
        default=PaymentStatus.PENDING,
    )
    payment_state: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default=PaymentState.PENDING.value,
        index=True,
    )
    fulfilment_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=FulfilmentStatus.AWAITING_PAYMENT.value,
        index=True,
    )
    razorpay_order_id: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        unique=True,
        index=True,
    )
    razorpay_payment_id: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        index=True,
    )
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    checkout_idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    shipping_address_snapshot: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order",
        cascade="all, delete-orphan",
    )
    payments: Mapped[list["Payment"]] = relationship(
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="Payment.created_at.desc()",
    )


class OrderItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "order_items"

    order_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("products.id", ondelete="RESTRICT"),
        nullable=False,
    )
    design_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("tag_designs.id", ondelete="SET NULL"),
        nullable=True,
    )
    customization_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("tag_customizations.id", ondelete="SET NULL"),
        nullable=True,
    )
    pet_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="RESTRICT"),
        nullable=True,
    )
    qr_tag_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("qr_tags.id", ondelete="RESTRICT"),
        nullable=False,
    )
    setup_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="NOW")
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    unit_price_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    total_price_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    manufacturing_configuration_snapshot: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )

    order: Mapped[Order] = relationship(back_populates="items")


class Payment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "payments"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'authorized', 'captured', 'failed', 'refunded')",
            name="ck_payments_status",
        ),
        Index("ix_payments_order_created", "order_id", "created_at"),
    )

    order_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    provider: Mapped[str] = mapped_column(String(32), nullable=False, default="razorpay")
    razorpay_order_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    razorpay_payment_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True, unique=True, index=True
    )
    amount_paise: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), nullable=False, default="INR")
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default=PaymentState.PENDING.value
    )
    signature_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    method: Mapped[str | None] = mapped_column(String(40), nullable=True)
    failure_code: Mapped[str | None] = mapped_column(String(80), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    captured_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    order: Mapped[Order] = relationship(back_populates="payments")


class PaymentWebhookEvent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "payment_webhook_events"

    provider: Mapped[str] = mapped_column(String(32), nullable=False, default="razorpay")
    event_id: Mapped[str] = mapped_column(String(128), nullable=False, unique=True, index=True)
    event_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    razorpay_order_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    razorpay_payment_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    payload_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    processing_status: Mapped[str] = mapped_column(String(32), nullable=False, default="processed")
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
