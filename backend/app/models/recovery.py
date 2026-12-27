from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.pet import PetStatus


class ScanEventType(StrEnum):
    SCAN = "SCAN"
    CALL_CLICK = "CALL_CLICK"
    WHATSAPP_CLICK = "WHATSAPP_CLICK"
    FOUND_FORM_OPEN = "FOUND_FORM_OPEN"


class FoundReportStatus(StrEnum):
    NEW = "NEW"
    CONTACTED = "CONTACTED"
    RESOLVED = "RESOLVED"
    CLOSED = "CLOSED"
    SPAM = "SPAM"


class NotificationChannel(StrEnum):
    EMAIL = "EMAIL"
    WHATSAPP = "WHATSAPP"
    SMS = "SMS"
    IN_APP = "IN_APP"


class NotificationStatus(StrEnum):
    PENDING = "PENDING"
    SENT = "SENT"
    FAILED = "FAILED"


class LostStatusHistory(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "lost_status_history"
    __table_args__ = (Index("ix_lost_status_history_pet_created", "pet_id", "created_at"),)

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    changed_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    previous_status: Mapped[PetStatus] = mapped_column(
        Enum(PetStatus, name="pet_status", native_enum=True, create_type=False),
        nullable=False,
    )
    new_status: Mapped[PetStatus] = mapped_column(
        Enum(PetStatus, name="pet_status", native_enum=True, create_type=False),
        nullable=False,
    )
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )


class ScanEvent(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "scan_events"
    __table_args__ = (
        Index("ix_scan_events_pet_scanned", "pet_id", "scanned_at"),
        Index("ix_scan_events_tag_type_scanned", "qr_tag_id", "event_type", "scanned_at"),
    )

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    qr_tag_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("qr_tags.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    event_type: Mapped[ScanEventType] = mapped_column(
        Enum(ScanEventType, name="scan_event_type", native_enum=True),
        nullable=False,
    )
    scanned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )
    anonymous_session_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    approximate_location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
    )


class FoundReport(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "found_reports"
    __table_args__ = (
        Index("ix_found_reports_pet_status", "pet_id", "status"),
        Index("ix_found_reports_created_at", "created_at"),
    )

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    qr_tag_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("qr_tags.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    finder_name: Mapped[str] = mapped_column(String(120), nullable=False)
    finder_phone: Mapped[str] = mapped_column(String(20), nullable=False)
    finder_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    location_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    location_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    contact_consent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    status: Mapped[FoundReportStatus] = mapped_column(
        Enum(FoundReportStatus, name="found_report_status", native_enum=True),
        nullable=False,
        default=FoundReportStatus.NEW,
    )


class Notification(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_user_created", "user_id", "created_at"),
        Index("ix_notifications_status_retry", "status", "next_retry_at"),
    )

    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type: Mapped[str] = mapped_column(String(60), nullable=False)
    channel: Mapped[NotificationChannel] = mapped_column(
        Enum(NotificationChannel, name="notification_channel", native_enum=True),
        nullable=False,
        default=NotificationChannel.EMAIL,
    )
    recipient: Mapped[str] = mapped_column(String(255), nullable=False)
    subject: Mapped[str] = mapped_column(String(200), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    status: Mapped[NotificationStatus] = mapped_column(
        Enum(NotificationStatus, name="notification_status", native_enum=True),
        nullable=False,
        default=NotificationStatus.PENDING,
    )
    retry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_retry_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
