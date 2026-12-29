from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class HealthRecordSource(StrEnum):
    OWNER_REPORTED = "OWNER_REPORTED"
    VETERINARIAN_ENTERED = "VETERINARIAN_ENTERED"
    DOCUMENT_SUPPORTED = "DOCUMENT_SUPPORTED"


class HealthVerificationStatus(StrEnum):
    UNVERIFIED = "UNVERIFIED"
    PENDING_REVIEW = "PENDING_REVIEW"
    VET_VERIFIED = "VET_VERIFIED"


class ReminderType(StrEnum):
    VACCINATION = "VACCINATION"
    DEWORMING = "DEWORMING"
    MEDICATION = "MEDICATION"
    APPOINTMENT = "APPOINTMENT"
    FOLLOW_UP = "FOLLOW_UP"
    GENERAL = "GENERAL"


class ReminderStatus(StrEnum):
    UPCOMING = "UPCOMING"
    COMPLETED = "COMPLETED"
    RESCHEDULED = "RESCHEDULED"
    DISMISSED = "DISMISSED"


class VaccinationRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "vaccination_records"
    __table_args__ = (
        CheckConstraint(
            "record_source IN ('OWNER_REPORTED', 'VETERINARIAN_ENTERED', 'DOCUMENT_SUPPORTED')",
            name="ck_vaccination_records_source",
        ),
        CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'PENDING_REVIEW', 'VET_VERIFIED')",
            name="ck_vaccination_records_verification",
        ),
        Index("ix_vaccination_records_pet_date", "pet_id", "administered_date"),
        Index("ix_vaccination_records_due_date", "next_due_date"),
    )

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    vaccine_name: Mapped[str] = mapped_column(String(120), nullable=False)
    vaccine_category: Mapped[str] = mapped_column(String(40), nullable=False, default="OTHER")
    administered_date: Mapped[date] = mapped_column(Date, nullable=False)
    # Strictly vet-instructed or owner-entered — never auto-prescribed.
    next_due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    veterinarian_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    clinic_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    batch_lot_number: Mapped[str | None] = mapped_column(String(80), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    record_source: Mapped[str] = mapped_column(
        String(32), nullable=False, default=HealthRecordSource.OWNER_REPORTED.value
    )
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default=HealthVerificationStatus.UNVERIFIED.value
    )
    document_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    entered_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    pet = relationship("Pet")


class DewormingRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "deworming_records"
    __table_args__ = (
        CheckConstraint(
            "record_source IN ('OWNER_REPORTED', 'VETERINARIAN_ENTERED', 'DOCUMENT_SUPPORTED')",
            name="ck_deworming_records_source",
        ),
        CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'PENDING_REVIEW', 'VET_VERIFIED')",
            name="ck_deworming_records_verification",
        ),
        Index("ix_deworming_records_pet_date", "pet_id", "administered_date"),
        Index("ix_deworming_records_due_date", "next_due_date"),
    )

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_name: Mapped[str] = mapped_column(String(120), nullable=False)
    administered_date: Mapped[date] = mapped_column(Date, nullable=False)
    dosage_info: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Strictly vet-instructed or owner-entered — never auto-prescribed.
    next_due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    veterinarian_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    clinic_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    record_source: Mapped[str] = mapped_column(
        String(32), nullable=False, default=HealthRecordSource.OWNER_REPORTED.value
    )
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default=HealthVerificationStatus.UNVERIFIED.value
    )
    document_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    entered_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    pet = relationship("Pet")


class HealthReminder(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "health_reminders"
    __table_args__ = (
        CheckConstraint(
            "reminder_type IN ('VACCINATION', 'DEWORMING', 'MEDICATION', 'APPOINTMENT', "
            "'FOLLOW_UP', 'GENERAL')",
            name="ck_health_reminders_type",
        ),
        CheckConstraint(
            "status IN ('UPCOMING', 'COMPLETED', 'RESCHEDULED', 'DISMISSED')",
            name="ck_health_reminders_status",
        ),
        Index("ix_health_reminders_pet_due", "pet_id", "due_date"),
        Index("ix_health_reminders_user_status", "user_id", "status"),
    )

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reminder_type: Mapped[str] = mapped_column(String(24), nullable=False)
    source_entity_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    source_entity_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    due_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default=ReminderStatus.UPCOMING.value
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    email_notified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)

    pet = relationship("Pet")
