"""Pre-minted unclaimed QR tags, claim credentials, gift/setup-later, and retail batches.

Revision ID: 0008_pre_minted_tags
Revises: 0007_razorpay_payments
Create Date: 2026-12-28
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0008_pre_minted_tags"
down_revision: str | None = "0007_razorpay_payments"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # 1. Extend existing qr_tag_status enum safely without recreating or breaking existing rows.
    with op.get_context().autocommit_block():
        for new_val in ("UNCLAIMED", "SUSPENDED", "RETIRED"):
            op.execute(f"ALTER TYPE qr_tag_status ADD VALUE IF NOT EXISTS '{new_val}'")

    # 2. Retail batches table (supports offline retail/vet/rescue pre-minted stock).
    op.create_table(
        "retail_batches",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("batch_code", sa.String(length=40), nullable=False),
        sa.Column("batch_name", sa.String(length=120), nullable=False),
        sa.Column(
            "product_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("products.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "design_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("tag_designs.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("allocated_partner", sa.String(length=160), nullable=True),
        sa.Column("allocation_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "batch_status", sa.String(length=24), nullable=False, server_default="GENERATED"
        ),
        sa.Column("internal_notes", sa.Text(), nullable=True),
        sa.Column(
            "created_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("exported_at", sa.DateTime(timezone=True), nullable=True),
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
            "batch_status IN ('GENERATED', 'ALLOCATED', 'PARTIAL', 'CLOSED')",
            name="ck_retail_batches_status",
        ),
        sa.CheckConstraint("quantity > 0", name="ck_retail_batches_qty_positive"),
    )
    op.create_index(op.f("ix_retail_batches_batch_code"), "retail_batches", ["batch_code"], unique=True)
    op.create_index(op.f("ix_retail_batches_product_id"), "retail_batches", ["product_id"])
    op.create_index(op.f("ix_retail_batches_design_id"), "retail_batches", ["design_id"])

    # 3. Extend qr_tags to represent unclaimed tags with separate activation & inventory states.
    op.alter_column("qr_tags", "pet_id", existing_type=postgresql.UUID(as_uuid=True), nullable=True)

    op.add_column(
        "qr_tags",
        sa.Column(
            "owner_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.add_column(
        "qr_tags",
        sa.Column(
            "design_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("tag_designs.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.add_column(
        "qr_tags",
        sa.Column(
            "batch_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("retail_batches.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.add_column("qr_tags", sa.Column("serial_number", sa.String(length=40), nullable=True))
    op.add_column(
        "qr_tags",
        sa.Column("inventory_status", sa.String(length=24), nullable=False, server_default="SOLD"),
    )
    op.add_column(
        "qr_tags",
        sa.Column("sales_channel", sa.String(length=24), nullable=False, server_default="ONLINE"),
    )
    op.add_column("qr_tags", sa.Column("claim_code_hash", sa.String(length=128), nullable=True))
    op.add_column("qr_tags", sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "qr_tags",
        sa.Column(
            "claimed_by_user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.add_column(
        "qr_tags",
        sa.Column("failed_claim_attempts", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "qr_tags",
        sa.Column("claim_locked_until", sa.DateTime(timezone=True), nullable=True),
    )

    # Backfill unique serial_number and owner_user_id for all existing active/historical tags.
    op.execute(
        "UPDATE qr_tags SET serial_number = 'PB-' || UPPER(SUBSTRING(REPLACE(id::text, '-', ''), 1, 10)) "
        "WHERE serial_number IS NULL"
    )
    op.execute(
        "UPDATE qr_tags q SET owner_user_id = p.owner_id FROM pets p "
        "WHERE q.pet_id = p.id AND q.owner_user_id IS NULL"
    )
    op.alter_column("qr_tags", "serial_number", nullable=False)

    op.create_check_constraint(
        "ck_qr_tags_inventory_status",
        "qr_tags",
        "inventory_status IN ('AVAILABLE', 'ALLOCATED', 'SOLD', 'RETURNED', 'BLOCKED')",
    )
    op.create_check_constraint(
        "ck_qr_tags_sales_channel",
        "qr_tags",
        "sales_channel IN ('ONLINE', 'ONLINE_LATER', 'GIFT', 'RETAIL', 'PARTNER')",
    )
    op.create_index(op.f("ix_qr_tags_serial_number"), "qr_tags", ["serial_number"], unique=True)
    op.create_index(op.f("ix_qr_tags_owner_user_id"), "qr_tags", ["owner_user_id"])
    op.create_index(op.f("ix_qr_tags_design_id"), "qr_tags", ["design_id"])
    op.create_index(op.f("ix_qr_tags_batch_id"), "qr_tags", ["batch_id"])
    op.create_index("ix_qr_tags_inventory_status", "qr_tags", ["inventory_status"])
    op.create_index("ix_qr_tags_sales_channel", "qr_tags", ["sales_channel"])

    # 4. Allow pet_id to be nullable for gift / set-up-later customizations & order items.
    op.alter_column(
        "tag_customizations",
        "pet_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=True,
    )
    op.alter_column(
        "order_items",
        "pet_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=True,
    )
    op.add_column(
        "order_items",
        sa.Column("setup_mode", sa.String(length=24), nullable=False, server_default="NOW"),
    )

    # 5. Supabase PostgREST hardening: enable RLS on the new retail_batches table.
    op.execute("ALTER TABLE retail_batches ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_column("order_items", "setup_mode")
    # Note: PostgreSQL does not support dropping enum values safely without rebuilding the type.
    op.alter_column(
        "order_items",
        "pet_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=False,
    )
    op.alter_column(
        "tag_customizations",
        "pet_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=False,
    )

    op.drop_index("ix_qr_tags_sales_channel", table_name="qr_tags")
    op.drop_index("ix_qr_tags_inventory_status", table_name="qr_tags")
    op.drop_index(op.f("ix_qr_tags_batch_id"), table_name="qr_tags")
    op.drop_index(op.f("ix_qr_tags_design_id"), table_name="qr_tags")
    op.drop_index(op.f("ix_qr_tags_owner_user_id"), table_name="qr_tags")
    op.drop_index(op.f("ix_qr_tags_serial_number"), table_name="qr_tags")
    op.drop_constraint("ck_qr_tags_sales_channel", "qr_tags", type_="check")
    op.drop_constraint("ck_qr_tags_inventory_status", "qr_tags", type_="check")

    op.drop_column("qr_tags", "claim_locked_until")
    op.drop_column("qr_tags", "failed_claim_attempts")
    op.drop_column("qr_tags", "claimed_by_user_id")
    op.drop_column("qr_tags", "claimed_at")
    op.drop_column("qr_tags", "claim_code_hash")
    op.drop_column("qr_tags", "sales_channel")
    op.drop_column("qr_tags", "inventory_status")
    op.drop_column("qr_tags", "serial_number")
    op.drop_column("qr_tags", "batch_id")
    op.drop_column("qr_tags", "design_id")
    op.drop_column("qr_tags", "owner_user_id")

    op.alter_column("qr_tags", "pet_id", existing_type=postgresql.UUID(as_uuid=True), nullable=False)
    op.drop_table("retail_batches")
