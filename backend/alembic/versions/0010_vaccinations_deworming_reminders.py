"""Vaccination tracker, deworming tracker, and reusable health reminders.

Revision ID: 0010_vax_deworming_reminders
Revises: 0009_pet_identity_and_ownership
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0010_vax_deworming_reminders"
down_revision: str | None = "0009_pet_identity_and_ownership"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "vaccination_records",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "pet_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("vaccine_name", sa.String(length=120), nullable=False),
        sa.Column("vaccine_category", sa.String(length=40), nullable=False, server_default="OTHER"),
        sa.Column("administered_date", sa.Date(), nullable=False),
        sa.Column("next_due_date", sa.Date(), nullable=True),
        sa.Column("veterinarian_name", sa.String(length=120), nullable=True),
        sa.Column("clinic_name", sa.String(length=160), nullable=True),
        sa.Column("batch_lot_number", sa.String(length=80), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "record_source", sa.String(length=32), nullable=False, server_default="OWNER_REPORTED"
        ),
        sa.Column(
            "verification_status", sa.String(length=24), nullable=False, server_default="UNVERIFIED"
        ),
        sa.Column("document_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "entered_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default="false"),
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
            "record_source IN ('OWNER_REPORTED', 'VETERINARIAN_ENTERED', 'DOCUMENT_SUPPORTED')",
            name="ck_vaccination_records_source",
        ),
        sa.CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'PENDING_REVIEW', 'VET_VERIFIED')",
            name="ck_vaccination_records_verification",
        ),
    )
    op.create_index(op.f("ix_vaccination_records_pet_id"), "vaccination_records", ["pet_id"])
    op.create_index(
        "ix_vaccination_records_pet_date", "vaccination_records", ["pet_id", "administered_date"]
    )
    op.create_index("ix_vaccination_records_due_date", "vaccination_records", ["next_due_date"])

    op.create_table(
        "deworming_records",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "pet_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("product_name", sa.String(length=120), nullable=False),
        sa.Column("administered_date", sa.Date(), nullable=False),
        sa.Column("dosage_info", sa.String(length=120), nullable=True),
        sa.Column("next_due_date", sa.Date(), nullable=True),
        sa.Column("veterinarian_name", sa.String(length=120), nullable=True),
        sa.Column("clinic_name", sa.String(length=160), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "record_source", sa.String(length=32), nullable=False, server_default="OWNER_REPORTED"
        ),
        sa.Column(
            "verification_status", sa.String(length=24), nullable=False, server_default="UNVERIFIED"
        ),
        sa.Column("document_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "entered_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default="false"),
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
            "record_source IN ('OWNER_REPORTED', 'VETERINARIAN_ENTERED', 'DOCUMENT_SUPPORTED')",
            name="ck_deworming_records_source",
        ),
        sa.CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'PENDING_REVIEW', 'VET_VERIFIED')",
            name="ck_deworming_records_verification",
        ),
    )
    op.create_index(op.f("ix_deworming_records_pet_id"), "deworming_records", ["pet_id"])
    op.create_index(
        "ix_deworming_records_pet_date", "deworming_records", ["pet_id", "administered_date"]
    )
    op.create_index("ix_deworming_records_due_date", "deworming_records", ["next_due_date"])

    op.create_table(
        "health_reminders",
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
        sa.Column("reminder_type", sa.String(length=24), nullable=False),
        sa.Column("source_entity_type", sa.String(length=40), nullable=True),
        sa.Column("source_entity_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="UPCOMING"),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("email_notified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("idempotency_key", sa.String(length=128), nullable=False),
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
        sa.UniqueConstraint("idempotency_key", name="uq_health_reminders_idem"),
        sa.CheckConstraint(
            "reminder_type IN ('VACCINATION', 'DEWORMING', 'MEDICATION', 'APPOINTMENT', "
            "'FOLLOW_UP', 'GENERAL')",
            name="ck_health_reminders_type",
        ),
        sa.CheckConstraint(
            "status IN ('UPCOMING', 'COMPLETED', 'RESCHEDULED', 'DISMISSED')",
            name="ck_health_reminders_status",
        ),
    )
    op.create_index(op.f("ix_health_reminders_pet_id"), "health_reminders", ["pet_id"])
    op.create_index(op.f("ix_health_reminders_user_id"), "health_reminders", ["user_id"])
    op.create_index(op.f("ix_health_reminders_due_date"), "health_reminders", ["due_date"])
    op.create_index("ix_health_reminders_pet_due", "health_reminders", ["pet_id", "due_date"])
    op.create_index("ix_health_reminders_user_status", "health_reminders", ["user_id", "status"])

    for tbl in ("vaccination_records", "deworming_records", "health_reminders"):
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("health_reminders")
    op.drop_table("deworming_records")
    op.drop_table("vaccination_records")
