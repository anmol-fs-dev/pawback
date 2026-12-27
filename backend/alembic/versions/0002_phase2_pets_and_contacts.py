"""Phase 2: pets and emergency_contacts tables with Supabase RLS.

Revision ID: 0002_phase2_pets_and_contacts
Revises: 0001_phase1_foundation
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002_phase2_pets_and_contacts"
down_revision: str | None = "0001_phase1_foundation"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

pet_species_enum = postgresql.ENUM("DOG", "CAT", "OTHER", name="pet_species", create_type=False)
pet_gender_enum = postgresql.ENUM("MALE", "FEMALE", "UNKNOWN", name="pet_gender", create_type=False)
sterilisation_enum = postgresql.ENUM(
    "STERILISED",
    "NOT_STERILISED",
    "UNKNOWN",
    name="sterilisation_status",
    create_type=False,
)
pet_status_enum = postgresql.ENUM(
    "ACTIVE",
    "MISSING",
    "RECOVERED",
    "ARCHIVED",
    name="pet_status",
    create_type=False,
)


def upgrade() -> None:
    bind = op.get_bind()
    pet_species_enum.create(bind, checkfirst=True)
    pet_gender_enum.create(bind, checkfirst=True)
    sterilisation_enum.create(bind, checkfirst=True)
    pet_status_enum.create(bind, checkfirst=True)

    op.create_table(
        "pets",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("owner_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("species", pet_species_enum, nullable=False),
        sa.Column("breed", sa.String(length=120), nullable=True),
        sa.Column("gender", pet_gender_enum, nullable=True),
        sa.Column("date_of_birth", sa.Date(), nullable=True),
        sa.Column("approximate_age", sa.String(length=60), nullable=True),
        sa.Column("colour", sa.String(length=80), nullable=True),
        sa.Column("identifying_marks", sa.Text(), nullable=True),
        sa.Column("photo_url", sa.Text(), nullable=True),
        sa.Column("photo_storage_key", sa.Text(), nullable=True),
        sa.Column("medical_notes", sa.Text(), nullable=True),
        sa.Column("public_medical_notes", sa.Text(), nullable=True),
        sa.Column("allergies", sa.Text(), nullable=True),
        sa.Column("medication", sa.Text(), nullable=True),
        sa.Column("behaviour_notes", sa.Text(), nullable=True),
        sa.Column("public_handling_instructions", sa.Text(), nullable=True),
        sa.Column("missing_pet_instructions", sa.Text(), nullable=True),
        sa.Column("microchip_number", sa.String(length=80), nullable=True),
        sa.Column("sterilisation_status", sterilisation_enum, nullable=True),
        sa.Column("public_show_phone", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column(
            "public_show_whatsapp", sa.Boolean(), nullable=False, server_default=sa.text("false")
        ),
        sa.Column("public_show_gender", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("public_show_breed", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "public_show_medical", sa.Boolean(), nullable=False, server_default=sa.text("true")
        ),
        sa.Column("status", pet_status_enum, nullable=False, server_default="ACTIVE"),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["owner_id"],
            ["users.id"],
            name=op.f("fk_pets_owner_id_users"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_pets")),
    )
    op.create_index(op.f("ix_pets_owner_id"), "pets", ["owner_id"], unique=False)
    op.create_index("ix_pets_owner_status", "pets", ["owner_id", "status"], unique=False)
    op.create_index("ix_pets_status", "pets", ["status"], unique=False)

    op.create_table(
        "emergency_contacts",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("pet_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("contact_name", sa.String(length=120), nullable=False),
        sa.Column("phone", sa.String(length=20), nullable=False),
        sa.Column("priority", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["pet_id"],
            ["pets.id"],
            name=op.f("fk_emergency_contacts_pet_id_pets"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_emergency_contacts")),
    )
    op.create_index(
        op.f("ix_emergency_contacts_pet_id"), "emergency_contacts", ["pet_id"], unique=False
    )
    op.create_index(
        "ix_emergency_contacts_pet_priority",
        "emergency_contacts",
        ["pet_id", "priority"],
        unique=False,
    )

    # Supabase PostgREST hardening: enable RLS with no anon/public policies.
    op.execute("ALTER TABLE pets ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE emergency_contacts ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("ix_emergency_contacts_pet_priority", table_name="emergency_contacts")
    op.drop_index(op.f("ix_emergency_contacts_pet_id"), table_name="emergency_contacts")
    op.drop_table("emergency_contacts")

    op.drop_index("ix_pets_status", table_name="pets")
    op.drop_index("ix_pets_owner_status", table_name="pets")
    op.drop_index(op.f("ix_pets_owner_id"), table_name="pets")
    op.drop_table("pets")

    bind = op.get_bind()
    pet_status_enum.drop(bind, checkfirst=True)
    sterilisation_enum.drop(bind, checkfirst=True)
    pet_gender_enum.drop(bind, checkfirst=True)
    pet_species_enum.drop(bind, checkfirst=True)
