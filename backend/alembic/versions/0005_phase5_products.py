"""Phase 5 (no-payment scope): products table with indicative INR catalog & RLS.

Revision ID: 0005_phase5_products
Revises: 0004_phase4_recovery
Create Date: 2026-12-21
"""

from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import uuid4

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0005_phase5_products"
down_revision: str | None = "0004_phase4_recovery"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "products",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("slug", sa.String(length=80), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("material", sa.String(length=120), nullable=False),
        sa.Column("price_paise", sa.BigInteger(), nullable=False),
        sa.Column("image_url", sa.Text(), nullable=True),
        sa.Column("dimensions", sa.String(length=80), nullable=True),
        sa.Column("manufacturing_info", sa.Text(), nullable=True),
        sa.Column("stock_quantity", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_products")),
    )
    op.create_index(op.f("ix_products_slug"), "products", ["slug"], unique=True)
    op.create_index("ix_products_active_order", "products", ["is_active", "display_order"], unique=False)

    # Seed indicative PRD §7.27 product catalogue (stored in paise).
    now = datetime.now(UTC)
    products_tbl = sa.table(
        "products",
        sa.column("id", postgresql.UUID(as_uuid=True)),
        sa.column("slug", sa.String),
        sa.column("name", sa.String),
        sa.column("description", sa.Text),
        sa.column("material", sa.String),
        sa.column("price_paise", sa.BigInteger),
        sa.column("dimensions", sa.String),
        sa.column("manufacturing_info", sa.Text),
        sa.column("stock_quantity", sa.Integer),
        sa.column("is_active", sa.Boolean),
        sa.column("display_order", sa.Integer),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    op.bulk_insert(
        products_tbl,
        [
            {
                "id": uuid4(),
                "slug": "basic-waterproof-qr-tag",
                "name": "Basic Waterproof QR Tag",
                "description": "Affordable, splash-proof collar QR tag printed with high-contrast error-corrected artwork.",
                "material": "Waterproof laminated polymer",
                "price_paise": 9900,
                "dimensions": "30 mm diameter",
                "manufacturing_info": "Dispatched within 2–3 business days after artwork verification.",
                "stock_quantity": 250,
                "is_active": True,
                "display_order": 1,
                "created_at": now,
                "updated_at": now,
            },
            {
                "id": uuid4(),
                "slug": "acrylic-qr-tag",
                "name": "Acrylic QR Tag",
                "description": "Lightweight scratch-resistant acrylic tag ideal for cats and small-to-medium dogs.",
                "material": "3 mm UV-printed acrylic",
                "price_paise": 19900,
                "dimensions": "32 mm diameter",
                "manufacturing_info": "UV cured for outdoor fade resistance; stainless split ring included.",
                "stock_quantity": 180,
                "is_active": True,
                "display_order": 2,
                "created_at": now,
                "updated_at": now,
            },
            {
                "id": uuid4(),
                "slug": "stainless-steel-qr-tag",
                "name": "Stainless Steel QR Tag",
                "description": "Durable brushed stainless steel collar tag engineered for active outdoor dogs.",
                "material": "304 stainless steel",
                "price_paise": 29900,
                "dimensions": "35 mm diameter",
                "manufacturing_info": "Deep laser-marked QR code tested for outdoor scan reliability.",
                "stock_quantity": 120,
                "is_active": True,
                "display_order": 3,
                "created_at": now,
                "updated_at": now,
            },
            {
                "id": uuid4(),
                "slug": "premium-engraved-metal-tag",
                "name": "Premium Engraved Metal Tag",
                "description": "Heavy-duty anodized alloy tag with precision laser engraving and silent silicone rim.",
                "material": "Anodized alloy + silicone silencer",
                "price_paise": 39900,
                "dimensions": "38 mm diameter",
                "manufacturing_info": "Individually scan-tested prior to dispatch.",
                "stock_quantity": 80,
                "is_active": True,
                "display_order": 4,
                "created_at": now,
                "updated_at": now,
            },
        ],
    )

    op.execute("ALTER TABLE products ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("ix_products_active_order", table_name="products")
    op.drop_index(op.f("ix_products_slug"), table_name="products")
    op.drop_table("products")
