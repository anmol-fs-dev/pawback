from datetime import date, datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class MedicalDocumentCategory(StrEnum):
    VACCINATION_CERT = "VACCINATION_CERT"
    DEWORMING_RECORD = "DEWORMING_RECORD"
    PRESCRIPTION = "PRESCRIPTION"
    DIAGNOSTIC_REPORT = "DIAGNOSTIC_REPORT"
    BLOOD_TEST = "BLOOD_TEST"
    IMAGING = "IMAGING"
    SURGERY_RECORD = "SURGERY_RECORD"
    CONSULTATION_NOTE = "CONSULTATION_NOTE"
    OTHER = "OTHER"


class MedicalEventCategory(StrEnum):
    MEDICAL_HISTORY = "MEDICAL_HISTORY"
    ALLERGY = "ALLERGY"
    CONDITION = "CONDITION"
    SURGERY = "SURGERY"
    PRESCRIPTION = "PRESCRIPTION"
    DIAGNOSTIC_REPORT = "DIAGNOSTIC_REPORT"
    BLOOD_TEST = "BLOOD_TEST"
    IMAGING = "IMAGING"
    CONSULTATION_NOTE = "CONSULTATION_NOTE"
    MEDICATION = "MEDICATION"


class MedicalDocument(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Private medical document metadata. Raw bytes live in a private object bucket."""

    __tablename__ = "medical_documents"
    __table_args__ = (
        CheckConstraint(
            "category IN ('VACCINATION_CERT', 'DEWORMING_RECORD', 'PRESCRIPTION', "
            "'DIAGNOSTIC_REPORT', 'BLOOD_TEST', 'IMAGING', 'SURGERY_RECORD', "
            "'CONSULTATION_NOTE', 'OTHER')",
            name="ck_medical_documents_category",
        ),
        CheckConstraint(
            "mime_type IN ('application/pdf', 'image/jpeg', 'image/png')",
            name="ck_medical_documents_mime",
        ),
        CheckConstraint(
            "record_source IN ('OWNER_REPORTED', 'VETERINARIAN_ENTERED', 'DOCUMENT_SUPPORTED')",
            name="ck_medical_documents_source",
        ),
        CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'PENDING_REVIEW', 'VET_VERIFIED')",
            name="ck_medical_documents_verification",
        ),
        Index("ix_medical_documents_pet_created", "pet_id", "created_at"),
    )

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    uploaded_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    category: Mapped[str] = mapped_column(String(32), nullable=False, default="OTHER")
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    event_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # Internal private storage key — NEVER serialized in API responses or exposed publicly.
    storage_key: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    original_filename: Mapped[str] = mapped_column(String(180), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(40), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    related_event_id: Mapped[UUID | None] = mapped_column(PG_UUID(as_uuid=True), nullable=True)
    record_source: Mapped[str] = mapped_column(String(32), nullable=False, default="OWNER_REPORTED")
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="UNVERIFIED"
    )
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    pet = relationship("Pet")


class MedicalEvent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Structured private medical record entry linked to the permanent Pet ID."""

    __tablename__ = "medical_events"
    __table_args__ = (
        CheckConstraint(
            "event_category IN ('MEDICAL_HISTORY', 'ALLERGY', 'CONDITION', 'SURGERY', "
            "'PRESCRIPTION', 'DIAGNOSTIC_REPORT', 'BLOOD_TEST', 'IMAGING', "
            "'CONSULTATION_NOTE', 'MEDICATION')",
            name="ck_medical_events_category",
        ),
        CheckConstraint(
            "record_source IN ('OWNER_REPORTED', 'VETERINARIAN_ENTERED', 'DOCUMENT_SUPPORTED')",
            name="ck_medical_events_source",
        ),
        CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'PENDING_REVIEW', 'VET_VERIFIED')",
            name="ck_medical_events_verification",
        ),
        Index("ix_medical_events_pet_date", "pet_id", "event_date"),
    )

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    entered_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    event_category: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    event_date: Mapped[date] = mapped_column(Date, nullable=False)
    severity_or_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    veterinarian_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    clinic_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    medication_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    dosage_notes: Mapped[str | None] = mapped_column(String(160), nullable=True)
    document_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("medical_documents.id", ondelete="SET NULL"),
        nullable=True,
    )
    record_source: Mapped[str] = mapped_column(String(32), nullable=False, default="OWNER_REPORTED")
    verification_status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="UNVERIFIED"
    )
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    pet = relationship("Pet")
    document = relationship("MedicalDocument")


class HealthcareAccessLog(UUIDPrimaryKeyMixin, Base):
    """Append-only audit trail for private medical document & record access/mutations."""

    __tablename__ = "healthcare_access_logs"
    __table_args__ = (Index("ix_healthcare_access_logs_pet_created", "pet_id", "created_at"),)

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    action: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )
