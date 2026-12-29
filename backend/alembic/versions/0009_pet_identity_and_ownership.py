"""Permanent Pet ID (pet_code), caregivers, ownership transfers, and identity audit history.

Revision ID: 0009_pet_identity_and_ownership
Revises: 0008_pre_minted_tags
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0009_pet_identity_and_ownership"
down_revision: str | None = "0008_pre_minted_tags"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Add permanent immutable Pawback Pet ID + privacy boundary timestamp to pets.
    op.add_column("pets", sa.Column("pet_code", sa.String(length=24), nullable=True))
    op.add_column(
        "pets",
        sa.Column(
            "health_history_restricted_before",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
    )

    # Backfill unique PBID-XXXX-XXXX identifiers for all existing pets deterministically.
    op.execute(
        "UPDATE pets SET pet_code = 'PBID-' || "
        "UPPER(SUBSTRING(REPLACE(id::text, '-', ''), 1, 4)) || '-' || "
        "UPPER(SUBSTRING(REPLACE(id::text, '-', ''), 5, 4)) "
        "WHERE pet_code IS NULL"
    )
    op.alter_column("pets", "pet_code", nullable=False)
    op.create_index(op.f("ix_pets_pet_code"), "pets", ["pet_code"], unique=True)

    # 2. Granular pet_caregivers table.
    op.create_table(
        "pet_caregivers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "pet_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "relationship_label", sa.String(length=60), nullable=False, server_default="Caregiver"
        ),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="ACTIVE"),
        sa.Column("can_view_profile", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("can_edit_profile", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("can_view_health", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("can_edit_health", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("can_receive_reminders", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column(
            "invited_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "revoked_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("pet_id", "user_id", name="uq_pet_caregivers_pet_user"),
        sa.CheckConstraint("status IN ('ACTIVE', 'REVOKED')", name="ck_pet_caregivers_status"),
    )
    op.create_index(op.f("ix_pet_caregivers_pet_id"), "pet_caregivers", ["pet_id"])
    op.create_index(op.f("ix_pet_caregivers_user_id"), "pet_caregivers", ["user_id"])
    op.create_index("ix_pet_caregivers_user_status", "pet_caregivers", ["user_id", "status"])

    # 3. Two-step pet_ownership_transfers table (privacy-first opt-in for health history).
    op.create_table(
        "pet_ownership_transfers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "pet_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "from_owner_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "to_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("to_email", sa.String(length=255), nullable=False),
        sa.Column("include_health_history", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column(
            "revoke_existing_caregivers", sa.Boolean(), nullable=False, server_default="true"
        ),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="PENDING"),
        sa.Column("transfer_note", sa.Text(), nullable=True),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')",
            name="ck_pet_ownership_transfers_status",
        ),
    )
    op.create_index(op.f("ix_pet_ownership_transfers_pet_id"), "pet_ownership_transfers", ["pet_id"])
    op.create_index(
        op.f("ix_pet_ownership_transfers_from_owner_id"),
        "pet_ownership_transfers",
        ["from_owner_id"],
    )
    op.create_index(
        op.f("ix_pet_ownership_transfers_to_user_id"), "pet_ownership_transfers", ["to_user_id"]
    )
    op.create_index(
        "ix_pet_ownership_transfers_pet_status", "pet_ownership_transfers", ["pet_id", "status"]
    )
    op.create_index("ix_pet_ownership_transfers_to_email", "pet_ownership_transfers", ["to_email"])

    # 4. Append-only pet_identity_history audit log.
    op.create_table(
        "pet_identity_history",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "pet_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("pet_code_snapshot", sa.String(length=24), nullable=False),
        sa.Column("event_type", sa.String(length=48), nullable=False),
        sa.Column(
            "actor_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "subject_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "details",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.create_index(op.f("ix_pet_identity_history_pet_id"), "pet_identity_history", ["pet_id"])
    op.create_index(
        op.f("ix_pet_identity_history_event_type"), "pet_identity_history", ["event_type"]
    )
    op.create_index(
        "ix_pet_identity_history_pet_created", "pet_identity_history", ["pet_id", "created_at"]
    )

    # 5. Backfill PET_ID_ASSIGNED audit entry for existing pets.
    op.execute(
        "INSERT INTO pet_identity_history (id, pet_id, pet_code_snapshot, event_type, actor_user_id, details) "
        "SELECT gen_random_uuid(), id, pet_code, 'PET_ID_ASSIGNED', owner_id, "
        "jsonb_build_object('backfilled', true, 'pet_name', name) FROM pets"
    )

    # 6. Supabase PostgREST RLS hardening on all new tables.
    for tbl in ("pet_caregivers", "pet_ownership_transfers", "pet_identity_history"):
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("pet_identity_history")
    op.drop_table("pet_ownership_transfers")
    op.drop_table("pet_caregivers")
    op.drop_index(op.f("ix_pets_pet_code"), table_name="pets")
    op.drop_column("pets", "health_history_restricted_before")
    op.drop_column("pets", "pet_code")
