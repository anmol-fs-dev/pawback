"""Phase 4: lost_status_history, scan_events, found_reports, notifications with RLS.

Revision ID: 0004_phase4_recovery
Revises: 0003_phase3_qr_tags
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0004_phase4_recovery"
down_revision: str | None = "0003_phase3_qr_tags"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

pet_status_existing = postgresql.ENUM(
    "ACTIVE", "MISSING", "RECOVERED", "ARCHIVED", name="pet_status", create_type=False
)
scan_event_type_enum = postgresql.ENUM(
    "SCAN",
    "CALL_CLICK",
    "WHATSAPP_CLICK",
    "FOUND_FORM_OPEN",
    name="scan_event_type",
    create_type=False,
)
found_report_status_enum = postgresql.ENUM(
    "NEW", "CONTACTED", "RESOLVED", "CLOSED", "SPAM", name="found_report_status", create_type=False
)
notification_channel_enum = postgresql.ENUM(
    "EMAIL", "WHATSAPP", "SMS", "IN_APP", name="notification_channel", create_type=False
)
notification_status_enum = postgresql.ENUM(
    "PENDING", "SENT", "FAILED", name="notification_status", create_type=False
)


def upgrade() -> None:
    bind = op.get_bind()
    scan_event_type_enum.create(bind, checkfirst=True)
    found_report_status_enum.create(bind, checkfirst=True)
    notification_channel_enum.create(bind, checkfirst=True)
    notification_status_enum.create(bind, checkfirst=True)

    op.create_table(
        "lost_status_history",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("pet_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("changed_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("previous_status", pet_status_existing, nullable=False),
        sa.Column("new_status", pet_status_existing, nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["changed_by_user_id"],
            ["users.id"],
            name=op.f("fk_lost_status_history_changed_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["pet_id"],
            ["pets.id"],
            name=op.f("fk_lost_status_history_pet_id_pets"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_lost_status_history")),
    )
    op.create_index(
        op.f("ix_lost_status_history_pet_id"), "lost_status_history", ["pet_id"], unique=False
    )
    op.create_index(
        "ix_lost_status_history_pet_created",
        "lost_status_history",
        ["pet_id", "created_at"],
        unique=False,
    )

    op.create_table(
        "scan_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("pet_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("qr_tag_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("event_type", scan_event_type_enum, nullable=False),
        sa.Column("scanned_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("anonymous_session_id", sa.String(length=64), nullable=True),
        sa.Column("approximate_location", sa.String(length=200), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["pet_id"],
            ["pets.id"],
            name=op.f("fk_scan_events_pet_id_pets"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["qr_tag_id"],
            ["qr_tags.id"],
            name=op.f("fk_scan_events_qr_tag_id_qr_tags"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_scan_events")),
    )
    op.create_index(op.f("ix_scan_events_pet_id"), "scan_events", ["pet_id"], unique=False)
    op.create_index(op.f("ix_scan_events_qr_tag_id"), "scan_events", ["qr_tag_id"], unique=False)
    op.create_index(
        "ix_scan_events_pet_scanned", "scan_events", ["pet_id", "scanned_at"], unique=False
    )
    op.create_index(
        "ix_scan_events_tag_type_scanned",
        "scan_events",
        ["qr_tag_id", "event_type", "scanned_at"],
        unique=False,
    )

    op.create_table(
        "found_reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("pet_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("qr_tag_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("finder_name", sa.String(length=120), nullable=False),
        sa.Column("finder_phone", sa.String(length=20), nullable=False),
        sa.Column("finder_email", sa.String(length=255), nullable=True),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("location_description", sa.Text(), nullable=True),
        sa.Column("latitude", sa.Numeric(precision=9, scale=6), nullable=True),
        sa.Column("longitude", sa.Numeric(precision=9, scale=6), nullable=True),
        sa.Column("location_consent", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("contact_consent", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("status", found_report_status_enum, nullable=False, server_default="NEW"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["pet_id"],
            ["pets.id"],
            name=op.f("fk_found_reports_pet_id_pets"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["qr_tag_id"],
            ["qr_tags.id"],
            name=op.f("fk_found_reports_qr_tag_id_qr_tags"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_found_reports")),
    )
    op.create_index(op.f("ix_found_reports_pet_id"), "found_reports", ["pet_id"], unique=False)
    op.create_index(
        op.f("ix_found_reports_qr_tag_id"), "found_reports", ["qr_tag_id"], unique=False
    )
    op.create_index(
        "ix_found_reports_pet_status", "found_reports", ["pet_id", "status"], unique=False
    )
    op.create_index("ix_found_reports_created_at", "found_reports", ["created_at"], unique=False)

    op.create_table(
        "notifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("event_type", sa.String(length=60), nullable=False),
        sa.Column("channel", notification_channel_enum, nullable=False, server_default="EMAIL"),
        sa.Column("recipient", sa.String(length=255), nullable=False),
        sa.Column("subject", sa.String(length=200), nullable=False),
        sa.Column("idempotency_key", sa.String(length=160), nullable=False),
        sa.Column("status", notification_status_enum, nullable=False, server_default="PENDING"),
        sa.Column("retry_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("next_retry_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("failure_reason", sa.Text(), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_notifications_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notifications")),
        sa.UniqueConstraint("idempotency_key", name=op.f("uq_notifications_idempotency_key")),
    )
    op.create_index(op.f("ix_notifications_user_id"), "notifications", ["user_id"], unique=False)
    op.create_index(
        "ix_notifications_user_created", "notifications", ["user_id", "created_at"], unique=False
    )
    op.create_index(
        "ix_notifications_status_retry",
        "notifications",
        ["status", "next_retry_at"],
        unique=False,
    )

    for tbl in ("lost_status_history", "scan_events", "found_reports", "notifications"):
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("ix_notifications_status_retry", table_name="notifications")
    op.drop_index("ix_notifications_user_created", table_name="notifications")
    op.drop_index(op.f("ix_notifications_user_id"), table_name="notifications")
    op.drop_table("notifications")

    op.drop_index("ix_found_reports_created_at", table_name="found_reports")
    op.drop_index("ix_found_reports_pet_status", table_name="found_reports")
    op.drop_index(op.f("ix_found_reports_qr_tag_id"), table_name="found_reports")
    op.drop_index(op.f("ix_found_reports_pet_id"), table_name="found_reports")
    op.drop_table("found_reports")

    op.drop_index("ix_scan_events_tag_type_scanned", table_name="scan_events")
    op.drop_index("ix_scan_events_pet_scanned", table_name="scan_events")
    op.drop_index(op.f("ix_scan_events_qr_tag_id"), table_name="scan_events")
    op.drop_index(op.f("ix_scan_events_pet_id"), table_name="scan_events")
    op.drop_table("scan_events")

    op.drop_index("ix_lost_status_history_pet_created", table_name="lost_status_history")
    op.drop_index(op.f("ix_lost_status_history_pet_id"), table_name="lost_status_history")
    op.drop_table("lost_status_history")

    bind = op.get_bind()
    notification_status_enum.drop(bind, checkfirst=True)
    notification_channel_enum.drop(bind, checkfirst=True)
    found_report_status_enum.drop(bind, checkfirst=True)
    scan_event_type_enum.drop(bind, checkfirst=True)
