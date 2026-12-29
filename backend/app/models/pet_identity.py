from datetime import datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class CaregiverStatus(StrEnum):
    ACTIVE = "ACTIVE"
    REVOKED = "REVOKED"


class OwnershipTransferStatus(StrEnum):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    DECLINED = "DECLINED"
    CANCELLED = "CANCELLED"


class PetIdentityEventType(StrEnum):
    PET_CREATED = "PET_CREATED"
    PET_ID_ASSIGNED = "PET_ID_ASSIGNED"
    QR_TAG_LINKED = "QR_TAG_LINKED"
    QR_TAG_REPLACED = "QR_TAG_REPLACED"
    CAREGIVER_ADDED = "CAREGIVER_ADDED"
    CAREGIVER_UPDATED = "CAREGIVER_UPDATED"
    CAREGIVER_REVOKED = "CAREGIVER_REVOKED"
    OWNERSHIP_TRANSFER_INITIATED = "OWNERSHIP_TRANSFER_INITIATED"
    OWNERSHIP_TRANSFER_ACCEPTED = "OWNERSHIP_TRANSFER_ACCEPTED"
    OWNERSHIP_TRANSFER_DECLINED = "OWNERSHIP_TRANSFER_DECLINED"
    OWNERSHIP_TRANSFER_CANCELLED = "OWNERSHIP_TRANSFER_CANCELLED"
    PET_ARCHIVED = "PET_ARCHIVED"


class PetCaregiver(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Explicitly permissioned caregiver attached to a permanent Pet ID."""

    __tablename__ = "pet_caregivers"
    __table_args__ = (
        UniqueConstraint("pet_id", "user_id", name="uq_pet_caregivers_pet_user"),
        CheckConstraint("status IN ('ACTIVE', 'REVOKED')", name="ck_pet_caregivers_status"),
        Index("ix_pet_caregivers_user_status", "user_id", "status"),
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
    relationship_label: Mapped[str] = mapped_column(String(60), nullable=False, default="Caregiver")
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default=CaregiverStatus.ACTIVE.value
    )

    # Granular least-privilege permissions (never auto-grant everything)
    can_view_profile: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    can_edit_profile: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    can_view_health: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    can_edit_health: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    can_receive_reminders: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    invited_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_by_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    pet = relationship("Pet")
    user = relationship("User", foreign_keys=[user_id])


class PetOwnershipTransfer(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Two-step ownership transfer preserving permanent Pet ID and guarding private health data."""

    __tablename__ = "pet_ownership_transfers"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')",
            name="ck_pet_ownership_transfers_status",
        ),
        Index("ix_pet_ownership_transfers_pet_status", "pet_id", "status"),
        Index("ix_pet_ownership_transfers_to_email", "to_email"),
    )

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    from_owner_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    to_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    to_email: Mapped[str] = mapped_column(String(255), nullable=False)
    # Explicit opt-in required to expose previous owner's private healthcare history.
    include_health_history: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    revoke_existing_caregivers: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default=OwnershipTransferStatus.PENDING.value
    )
    transfer_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    pet = relationship("Pet")
    from_owner = relationship("User", foreign_keys=[from_owner_id])
    to_user = relationship("User", foreign_keys=[to_user_id])


class PetIdentityHistory(UUIDPrimaryKeyMixin, Base):
    """Append-only audit trail for permanent Pet ID, QR linkage, caregivers, and ownership."""

    __tablename__ = "pet_identity_history"
    __table_args__ = (Index("ix_pet_identity_history_pet_created", "pet_id", "created_at"),)

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    pet_code_snapshot: Mapped[str] = mapped_column(String(24), nullable=False)
    event_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    actor_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    subject_user_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )
