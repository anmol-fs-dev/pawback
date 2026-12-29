"""Digital medical records, private medical documents, and healthcare access audit logs.

Revision ID: 0011_medical_records_docs
Revises: 0010_vax_deworming_reminders
Create Date: 2026-12-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0011_medical_records_docs"
down_revision: str | None = "0010_vax_deworming_reminders"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "medical_documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "pet_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "uploaded_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("category", sa.String(length=32), nullable=False, server_default="OTHER"),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("event_date", sa.Date(), nullable=True),
        sa.Column("storage_key", sa.Text(), nullable=False),
        sa.Column("original_filename", sa.String(length=180), nullable=False),
        sa.Column("mime_type", sa.String(length=40), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256_checksum", sa.String(length=64), nullable=False),
        sa.Column("related_event_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "record_source", sa.String(length=32), nullable=False, server_default="OWNER_REPORTED"
        ),
        sa.Column(
            "verification_status", sa.String(length=24), nullable=False, server_default="UNVERIFIED"
        ),
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True),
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
        sa.UniqueConstraint("storage_key", name="uq_medical_documents_storage_key"),
        sa.CheckConstraint(
            "category IN ('VACCINATION_CERT', 'DEWORMING_RECORD', 'PRESCRIPTION', "
            "'DIAGNOSTIC_REPORT', 'BLOOD_TEST', 'IMAGING', 'SURGERY_RECORD', "
            "'CONSULTATION_NOTE', 'OTHER')",
            name="ck_medical_documents_category",
        ),
        sa.CheckConstraint(
            "mime_type IN ('application/pdf', 'image/jpeg', 'image/png')",
            name="ck_medical_documents_mime",
        ),
        sa.CheckConstraint(
            "record_source IN ('OWNER_REPORTED', 'VETERINARIAN_ENTERED', 'DOCUMENT_SUPPORTED')",
            name="ck_medical_documents_source",
        ),
        sa.CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'PENDING_REVIEW', 'VET_VERIFIED')",
            name="ck_medical_documents_verification",
        ),
    )
    op.create_index(op.f("ix_medical_documents_pet_id"), "medical_documents", ["pet_id"])
    op.create_index(
        "ix_medical_documents_pet_created", "medical_documents", ["pet_id", "created_at"]
    )

    op.create_table(
        "medical_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "pet_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "entered_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("event_category", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("event_date", sa.Date(), nullable=False),
        sa.Column("severity_or_status", sa.String(length=40), nullable=True),
        sa.Column("veterinarian_name", sa.String(length=120), nullable=True),
        sa.Column("clinic_name", sa.String(length=160), nullable=True),
        sa.Column("medication_name", sa.String(length=120), nullable=True),
        sa.Column("dosage_notes", sa.String(length=160), nullable=True),
        sa.Column(
            "document_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("medical_documents.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "record_source", sa.String(length=32), nullable=False, server_default="OWNER_REPORTED"
        ),
        sa.Column(
            "verification_status", sa.String(length=24), nullable=False, server_default="UNVERIFIED"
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
            "event_category IN ('MEDICAL_HISTORY', 'ALLERGY', 'CONDITION', 'SURGERY', "
            "'PRESCRIPTION', 'DIAGNOSTIC_REPORT', 'BLOOD_TEST', 'IMAGING', "
            "'CONSULTATION_NOTE', 'MEDICATION')",
            name="ck_medical_events_category",
        ),
        sa.CheckConstraint(
            "record_source IN ('OWNER_REPORTED', 'VETERINARIAN_ENTERED', 'DOCUMENT_SUPPORTED')",
            name="ck_medical_events_source",
        ),
        sa.CheckConstraint(
            "verification_status IN ('UNVERIFIED', 'PENDING_REVIEW', 'VET_VERIFIED')",
            name="ck_medical_events_verification",
        ),
    )
    op.create_index(op.f("ix_medical_events_pet_id"), "medical_events", ["pet_id"])
    op.create_index("ix_medical_events_pet_date", "medical_events", ["pet_id", "event_date"])

    op.create_table(
        "healthcare_access_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "pet_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("pets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "actor_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("action", sa.String(length=48), nullable=False),
        sa.Column("entity_type", sa.String(length=40), nullable=False),
        sa.Column("entity_id", sa.String(length=64), nullable=True),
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
    op.create_index(
        op.f("ix_healthcare_access_logs_pet_id"), "healthcare_access_logs", ["pet_id"]
    )
    op.create_index(
        op.f("ix_healthcare_access_logs_action"), "healthcare_access_logs", ["action"]
    )
    op.create_index(
        "ix_healthcare_access_logs_pet_created",
        "healthcare_access_logs",
        ["pet_id", "created_at"],
    )

    for tbl in ("medical_documents", "medical_events", "healthcare_access_logs"):
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("healthcare_access_logs")
    op.drop_table("medical_events")
    op.drop_table("medical_documents")
