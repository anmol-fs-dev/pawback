"""Add Razorpay Test Mode payment & fulfilment state tracking.

Revision ID: 0007_razorpay_payments
Revises: 0006_tag_design_studio
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0007_razorpay_payments"
down_revision: str | None = "0006_tag_design_studio"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Extend existing orders table with separate payment & fulfilment states + Razorpay refs.
    op.add_column(
        "orders",
        sa.Column("payment_state", sa.String(length=24), nullable=False, server_default="pending"),
    )
    op.add_column(
        "orders",
        sa.Column(
            "fulfilment_status",
            sa.String(length=32),
            nullable=False,
            server_default="awaiting_payment",
        ),
    )
    op.add_column("orders", sa.Column("razorpay_order_id", sa.String(length=64), nullable=True))
    op.add_column("orders", sa.Column("razorpay_payment_id", sa.String(length=64), nullable=True))
    op.add_column("orders", sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "orders",
        sa.Column("checkout_idempotency_key", sa.String(length=128), nullable=True),
    )

    op.create_check_constraint(
        "ck_orders_payment_state",
        "orders",
        "payment_state IN ('pending', 'authorized', 'captured', 'failed', 'refunded')",
    )
    op.create_check_constraint(
        "ck_orders_fulfilment_status",
        "orders",
        "fulfilment_status IN ('awaiting_payment', 'production_queue', 'in_production', "
        "'quality_check', 'ready_to_dispatch', 'dispatched', 'delivered', 'cancelled')",
    )
    op.create_index(op.f("ix_orders_payment_state"), "orders", ["payment_state"])
    op.create_index(op.f("ix_orders_fulfilment_status"), "orders", ["fulfilment_status"])
    op.create_index(
        op.f("ix_orders_razorpay_order_id"),
        "orders",
        ["razorpay_order_id"],
        unique=True,
    )
    op.create_index(op.f("ix_orders_razorpay_payment_id"), "orders", ["razorpay_payment_id"])
    op.create_index(
        "uq_orders_owner_idempotency_key",
        "orders",
        ["owner_id", "checkout_idempotency_key"],
        unique=True,
        postgresql_where=sa.text("checkout_idempotency_key IS NOT NULL"),
    )

    # Backfill existing PAID orders so they remain unlocked & in production_queue.
    op.execute(
        "UPDATE orders SET payment_state = 'captured', fulfilment_status = 'production_queue' "
        "WHERE payment_status = 'PAID'"
    )
    op.execute("UPDATE orders SET payment_state = 'failed' WHERE payment_status = 'FAILED'")
    op.execute(
        "UPDATE orders SET payment_state = 'refunded', fulfilment_status = 'cancelled' "
        "WHERE payment_status = 'REFUNDED'"
    )

    # Payment attempts linked to Pawback orders (supports retries without duplicating orders).
    op.create_table(
        "payments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "order_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("orders.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("provider", sa.String(length=32), nullable=False, server_default="razorpay"),
        sa.Column("razorpay_order_id", sa.String(length=64), nullable=False),
        sa.Column("razorpay_payment_id", sa.String(length=64), nullable=True),
        sa.Column("amount_paise", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(length=8), nullable=False, server_default="INR"),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("signature_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("method", sa.String(length=40), nullable=True),
        sa.Column("failure_code", sa.String(length=80), nullable=True),
        sa.Column("failure_reason", sa.String(length=300), nullable=True),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=True),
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
            "status IN ('pending', 'authorized', 'captured', 'failed', 'refunded')",
            name="ck_payments_status",
        ),
    )
    op.create_index(op.f("ix_payments_order_id"), "payments", ["order_id"])
    op.create_index("ix_payments_order_created", "payments", ["order_id", "created_at"])
    op.create_index(op.f("ix_payments_razorpay_order_id"), "payments", ["razorpay_order_id"])
    op.create_index(
        op.f("ix_payments_razorpay_payment_id"),
        "payments",
        ["razorpay_payment_id"],
        unique=True,
    )

    # Idempotency log for Razorpay webhook deliveries.
    op.create_table(
        "payment_webhook_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False, server_default="razorpay"),
        sa.Column("event_id", sa.String(length=128), nullable=False),
        sa.Column("event_type", sa.String(length=80), nullable=False),
        sa.Column("razorpay_order_id", sa.String(length=64), nullable=True),
        sa.Column("razorpay_payment_id", sa.String(length=64), nullable=True),
        sa.Column("payload_sha256", sa.String(length=64), nullable=False),
        sa.Column(
            "processing_status", sa.String(length=32), nullable=False, server_default="processed"
        ),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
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
    )
    op.create_index(
        op.f("ix_payment_webhook_events_event_id"),
        "payment_webhook_events",
        ["event_id"],
        unique=True,
    )
    op.create_index(
        op.f("ix_payment_webhook_events_event_type"),
        "payment_webhook_events",
        ["event_type"],
    )
    op.create_index(
        op.f("ix_payment_webhook_events_razorpay_order_id"),
        "payment_webhook_events",
        ["razorpay_order_id"],
    )
    op.create_index(
        op.f("ix_payment_webhook_events_razorpay_payment_id"),
        "payment_webhook_events",
        ["razorpay_payment_id"],
    )

    # Supabase PostgREST hardening: enable RLS on both new tables.
    op.execute("ALTER TABLE payments ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE payment_webhook_events ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("payment_webhook_events")
    op.drop_table("payments")

    op.drop_index("uq_orders_owner_idempotency_key", table_name="orders")
    op.drop_index(op.f("ix_orders_razorpay_payment_id"), table_name="orders")
    op.drop_index(op.f("ix_orders_razorpay_order_id"), table_name="orders")
    op.drop_index(op.f("ix_orders_fulfilment_status"), table_name="orders")
    op.drop_index(op.f("ix_orders_payment_state"), table_name="orders")
    op.drop_constraint("ck_orders_fulfilment_status", "orders", type_="check")
    op.drop_constraint("ck_orders_payment_state", "orders", type_="check")

    op.drop_column("orders", "checkout_idempotency_key")
    op.drop_column("orders", "paid_at")
    op.drop_column("orders", "razorpay_payment_id")
    op.drop_column("orders", "razorpay_order_id")
    op.drop_column("orders", "fulfilment_status")
    op.drop_column("orders", "payment_state")
