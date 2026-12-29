"""Pet profile audit: missing recommended pet & parent fields (no duplicates).

Revision ID: 0012_pet_profile_fields
Revises: 0011_medical_records_docs
Create Date: 2026-12-29

Note: PostgreSQL does not support dropping native enum values safely in place, so
RABBIT and BIRD added to pet_species remain backward-compatible on downgrade.
All table columns, checks, and defaults are cleanly reversible.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0012_pet_profile_fields"
down_revision: str | None = "0011_medical_records_docs"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Extend existing pet_species enum for rabbits, birds, etc. (additive & safe)
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE pet_species ADD VALUE IF NOT EXISTS 'RABBIT'")
        op.execute("ALTER TYPE pet_species ADD VALUE IF NOT EXISTS 'BIRD'")

    # 2. Add missing recommended fields to pets (all nullable — never blocks registration)
    op.add_column("pets", sa.Column("weight_value", sa.Numeric(6, 2), nullable=True))
    op.add_column("pets", sa.Column("weight_unit", sa.String(length=5), nullable=True))
    op.add_column("pets", sa.Column("weight_recorded_at", sa.Date(), nullable=True))
    op.add_column("pets", sa.Column("microchip_status", sa.String(length=16), nullable=True))
    op.add_column(
        "pets",
        sa.Column("dietary_restrictions", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column("pets", sa.Column("dietary_restrictions_notes", sa.Text(), nullable=True))

    op.create_check_constraint(
        "ck_pets_weight_positive",
        "pets",
        "weight_value IS NULL OR (weight_value > 0 AND weight_value <= 500)",
    )
    op.create_check_constraint(
        "ck_pets_weight_unit",
        "pets",
        "weight_unit IS NULL OR weight_unit IN ('KG', 'LB')",
    )
    op.create_check_constraint(
        "ck_pets_microchip_status",
        "pets",
        "microchip_status IS NULL OR microchip_status IN ('YES', 'NO', 'UNKNOWN')",
    )

    # Factual backfill only: mark existing pets with a recorded microchip number as YES.
    op.execute(
        """
        UPDATE pets
        SET microchip_status = 'YES'
        WHERE microchip_number IS NOT NULL
          AND btrim(microchip_number) <> ''
          AND microchip_status IS NULL
        """
    )

    # 3. Add missing recommended pet-parent fields to users (reusing existing account table)
    op.add_column("users", sa.Column("city", sa.String(length=100), nullable=True))
    op.add_column("users", sa.Column("state", sa.String(length=100), nullable=True))
    op.add_column(
        "users",
        sa.Column(
            "preferred_language",
            sa.String(length=12),
            nullable=False,
            server_default="en",
        ),
    )
    op.add_column(
        "users",
        sa.Column(
            "notify_health_reminders",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
    )
    op.add_column(
        "users",
        sa.Column(
            "notify_recovery_alerts",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
    )
    op.add_column(
        "users",
        sa.Column(
            "marketing_opt_in",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "users",
        sa.Column("marketing_opt_in_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("emergency_contact_method", sa.String(length=20), nullable=True),
    )

    op.create_check_constraint(
        "ck_users_preferred_language",
        "users",
        "preferred_language IN ('en', 'hi', 'mr', 'gu', 'bn', 'ta', 'te', 'kn', 'ml', 'pa', 'other')",
    )
    op.create_check_constraint(
        "ck_users_emergency_contact_method",
        "users",
        "emergency_contact_method IS NULL OR "
        "emergency_contact_method IN ('PHONE_CALL', 'WHATSAPP', 'SMS', 'EMAIL', 'ANY')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_users_emergency_contact_method", "users", type_="check")
    op.drop_constraint("ck_users_preferred_language", "users", type_="check")
    op.drop_column("users", "emergency_contact_method")
    op.drop_column("users", "marketing_opt_in_at")
    op.drop_column("users", "marketing_opt_in")
    op.drop_column("users", "notify_recovery_alerts")
    op.drop_column("users", "notify_health_reminders")
    op.drop_column("users", "preferred_language")
    op.drop_column("users", "state")
    op.drop_column("users", "city")

    op.drop_constraint("ck_pets_microchip_status", "pets", type_="check")
    op.drop_constraint("ck_pets_weight_unit", "pets", type_="check")
    op.drop_constraint("ck_pets_weight_positive", "pets", type_="check")
    op.drop_column("pets", "dietary_restrictions_notes")
    op.drop_column("pets", "dietary_restrictions")
    op.drop_column("pets", "microchip_status")
    op.drop_column("pets", "weight_recorded_at")
    op.drop_column("pets", "weight_unit")
    op.drop_column("pets", "weight_value")

