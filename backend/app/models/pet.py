from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class PetSpecies(StrEnum):
    DOG = "DOG"
    CAT = "CAT"
    RABBIT = "RABBIT"
    BIRD = "BIRD"
    OTHER = "OTHER"


class PetGender(StrEnum):
    MALE = "MALE"
    FEMALE = "FEMALE"
    UNKNOWN = "UNKNOWN"


class SterilisationStatus(StrEnum):
    STERILISED = "STERILISED"
    NOT_STERILISED = "NOT_STERILISED"
    UNKNOWN = "UNKNOWN"


class MicrochipStatus(StrEnum):
    YES = "YES"
    NO = "NO"
    UNKNOWN = "UNKNOWN"


class PetStatus(StrEnum):
    ACTIVE = "ACTIVE"
    MISSING = "MISSING"
    RECOVERED = "RECOVERED"
    ARCHIVED = "ARCHIVED"


class Pet(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "pets"
    __table_args__ = (
        Index("ix_pets_owner_status", "owner_id", "status"),
        Index("ix_pets_status", "status"),
        CheckConstraint(
            "weight_value IS NULL OR (weight_value > 0 AND weight_value <= 500)",
            name="ck_pets_weight_positive",
        ),
        CheckConstraint(
            "weight_unit IS NULL OR weight_unit IN ('KG', 'LB')",
            name="ck_pets_weight_unit",
        ),
        CheckConstraint(
            "microchip_status IS NULL OR microchip_status IN ('YES', 'NO', 'UNKNOWN')",
            name="ck_pets_microchip_status",
        ),
    )

    # Permanent immutable human-facing Pawback Pet ID (distinct from UUID, QR token, QR serial).
    pet_code: Mapped[str] = mapped_column(String(24), nullable=False, unique=True, index=True)
    owner_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    species: Mapped[PetSpecies] = mapped_column(
        Enum(PetSpecies, name="pet_species", native_enum=True),
        nullable=False,
    )
    breed: Mapped[str | None] = mapped_column(String(120), nullable=True)
    gender: Mapped[PetGender | None] = mapped_column(
        Enum(PetGender, name="pet_gender", native_enum=True),
        nullable=True,
    )
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    approximate_age: Mapped[str | None] = mapped_column(String(60), nullable=True)
    weight_value: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    weight_unit: Mapped[str | None] = mapped_column(String(5), nullable=True)
    weight_recorded_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    colour: Mapped[str | None] = mapped_column(String(80), nullable=True)
    identifying_marks: Mapped[str | None] = mapped_column(Text, nullable=True)

    photo_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    photo_storage_key: Mapped[str | None] = mapped_column(Text, nullable=True)

    medical_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    public_medical_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    allergies: Mapped[str | None] = mapped_column(Text, nullable=True)
    medication: Mapped[str | None] = mapped_column(Text, nullable=True)
    dietary_restrictions: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    dietary_restrictions_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    behaviour_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    public_handling_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    missing_pet_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)

    microchip_status: Mapped[str | None] = mapped_column(String(16), nullable=True)
    microchip_number: Mapped[str | None] = mapped_column(String(80), nullable=True)
    sterilisation_status: Mapped[SterilisationStatus | None] = mapped_column(
        Enum(SterilisationStatus, name="sterilisation_status", native_enum=True),
        nullable=True,
    )

    # Privacy-first public profile visibility controls (PRD §7.15)
    public_show_phone: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    public_show_whatsapp: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    public_show_gender: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    public_show_breed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    public_show_medical: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    status: Mapped[PetStatus] = mapped_column(
        Enum(PetStatus, name="pet_status", native_enum=True),
        nullable=False,
        default=PetStatus.ACTIVE,
    )
    # Set True when transferred with include_health_history=False to hide prior records.
    health_history_restricted_before: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    emergency_contacts: Mapped[list["EmergencyContact"]] = relationship(
        back_populates="pet",
        cascade="all, delete-orphan",
        order_by="EmergencyContact.priority, EmergencyContact.created_at",
    )


class EmergencyContact(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "emergency_contacts"
    __table_args__ = (Index("ix_emergency_contacts_pet_priority", "pet_id", "priority"),)

    pet_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("pets.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    contact_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    pet: Mapped[Pet] = relationship(back_populates="emergency_contacts")
