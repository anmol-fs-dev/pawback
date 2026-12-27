"""Phase 3: qr_tags table with Supabase RLS.

Revision ID: 0003_phase3_qr_tags
Revises: 0002_phase2_pets_and_contacts
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003_phase3_qr_tags"
down_revision: str | None = "0002_phase2_pets_and_contacts"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

qr_tag_status_enum = postgresql.ENUM(
    "ACTIVE",
    "INACTIVE",
    "REVOKED",
    "REPLACED",
    name="qr_tag_status",
    create_type=False,
)


def upgrade() -> None:
    bind = op.get_bind()
    qr_tag_status_enum.create(bind, checkfirst=True)

    op.create_table(
        "qr_tags",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("pet_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("public_token", sa.String(length=64), nullable=False),
        sa.Column("label", sa.String(length=80), nullable=True),
        sa.Column("status", qr_tag_status_enum, nullable=False, server_default="ACTIVE"),
        sa.Column("activated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("replaced_by_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["pet_id"],
            ["pets.id"],
            name=op.f("fk_qr_tags_pet_id_pets"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["replaced_by_id"],
            ["qr_tags.id"],
            name=op.f("fk_qr_tags_replaced_by_id_qr_tags"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_qr_tags")),
    )
    op.create_index(op.f("ix_qr_tags_pet_id"), "qr_tags", ["pet_id"], unique=False)
    op.create_index(op.f("ix_qr_tags_public_token"), "qr_tags", ["public_token"], unique=True)
    op.create_index("ix_qr_tags_pet_status", "qr_tags", ["pet_id", "status"], unique=False)
    op.create_index("ix_qr_tags_status", "qr_tags", ["status"], unique=False)

    # Supabase PostgREST hardening: enable RLS with no anon/public policies.
    op.execute("ALTER TABLE qr_tags ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("ix_qr_tags_status", table_name="qr_tags")
    op.drop_index("ix_qr_tags_pet_status", table_name="qr_tags")
    op.drop_index(op.f("ix_qr_tags_public_token"), table_name="qr_tags")
    op.drop_index(op.f("ix_qr_tags_pet_id"), table_name="qr_tags")
    op.drop_table("qr_tags")

    bind = op.get_bind()
    qr_tag_status_enum.drop(bind, checkfirst=True)
