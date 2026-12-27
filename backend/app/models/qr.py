from datetime import datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class QRTagStatus(StrEnum):
    UNCLAIMED = "UNCLAIMED"
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    SUSPENDED = "SUSPENDED"
    REVOKED = "REVOKED"
    REPLACED = "REPLACED"
    RETIRED = "RETIRED"


class QRInventoryStatus(StrEnum):
    AVAILABLE = "AVAILABLE"
    ALLOCATED = "ALLOCATED"
    SOLD = "SOLD"
    RETURNED = "RETURNED"
    BLOCKED = "BLOCKED"


class QRSalesChannel(StrEnum):
    ONLINE = "ONLINE"
    ONLINE_LATER = "ONLINE_LATER"
    GIFT = "GIFT"
    RETAIL = "RETAIL"
    PARTNER = "PARTNER"


class RetailBatchStatus(StrEnum):
    GENERATED = "GENERATED"
    ALLOCATED = "ALLOCATED"
    PARTIAL = "PARTIAL"
    CLOSED = "CLOSED"


class RetailBatch(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "retail_batches"
    __table_args__ = (
        CheckConstraint(
            "batch_status IN ('GENERATED', 'ALLOCATED', 'PARTIAL', 'CLOSED')",
            name="ck_retail_batches_status",
        ),
        CheckConstraint("quantity > 0", name="ck_retail_batches_qty_positive"),
    )

    batch_code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    batch_name: Mapped[str] = mapped_column(String(120), nullable=False)
    product_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("products.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    design_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("tag_designs.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    allocated_partner: Mapped[str | None] = mapped_column(String(160), nullable=True)
    allocation_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    batch_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default=RetailBatchStatus.GENERATED.value
    )
    internal_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    exported_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    product = relationship("Product")
    design = relationship("TagDesign")


class QRTag(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "qr_tags"
    __table_args__ = (
        Index("ix_qr_tags_pet_status", "pet_id", "status"),
        Index("ix_qr_tags_status", "status"),
        Index("ix_qr_tags_inventory_status", "inventory_status"),
        Index("ix_qr_tags_sales_channel", "sales_channel"),
        Index("ix_qr_tags_batch_id", "batch_id"),
        CheckConstraint(
            "inventory_status IN ('AVAILABLE', 'ALLOCATED', 'SOLD', 'RETURNED', 'BLOCKED')",
            name="ck_qr_tags_inventory_status",
        ),
        CheckConstraint(
            "sales_channel IN ('ONLINE', 'ONLINE_LATER', 'GIFT', 'RETAIL', 'PARTNER')",
            name="ck_qr_tags_sales_channel",
        ),
    )

    pet_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="RESTRICT"),
        nullable=True,
        index=True,
    )
    owner_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    design_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("tag_designs.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    batch_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("retail_batches.id", ondelete="SET NULL"),
        nullable=True,
    )
    serial_number: Mapped[str] = mapped_column(String(40), nullable=False, unique=True, index=True)
    # 128-bit CSPRNG URL-safe token (~22 chars): compact for physical QR engraving, unguessable.
    public_token: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    label: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[QRTagStatus] = mapped_column(
        Enum(QRTagStatus, name="qr_tag_status", native_enum=True),
        nullable=False,
        default=QRTagStatus.ACTIVE,
    )
    inventory_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default=QRInventoryStatus.SOLD.value
    )
    sales_channel: Mapped[str] = mapped_column(
        String(24), nullable=False, default=QRSalesChannel.ONLINE.value
    )
    # Keyed HMAC-SHA256 hash only — plaintext claim codes are NEVER persisted.
    claim_code_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    claimed_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    failed_claim_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    claim_locked_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    replaced_by_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("qr_tags.id", ondelete="SET NULL"),
        nullable=True,
    )

    pet = relationship("Pet")
    design = relationship("TagDesign")
    batch = relationship("RetailBatch")
