"""Tag Design Studio: tag_designs, variants, customizations, cart_items, orders, order_items.

Revision ID: 0006_tag_design_studio
Revises: 0005_phase5_products
Create Date: 2026-12-21
"""

from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import uuid4

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0006_tag_design_studio"
down_revision: str | None = "0005_phase5_products"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

tag_shape_enum = postgresql.ENUM(
    "ROUND", "BONE", "SHIELD", "PAW", "HEXAGON", "MILITARY", name="tag_shape", create_type=False
)
customization_status_enum = postgresql.ENUM(
    "DRAFT", "IN_CART", "ORDERED", name="customization_status", create_type=False
)
order_status_enum = postgresql.ENUM(
    "CREATED",
    "PAYMENT_PENDING",
    "PAID",
    "PROCESSING",
    "SHIPPED",
    "DELIVERED",
    "CANCELLED",
    "REFUNDED",
    name="order_status",
    create_type=False,
)
payment_status_enum = postgresql.ENUM(
    "DEFERRED",
    "PENDING",
    "PAID",
    "FAILED",
    "REFUNDED",
    name="payment_status",
    create_type=False,
)

# Seed catalogue definition across all 4 existing material products (20 distinct designs).
_FONTS_CLEAN = ["Manrope", "Inter", "Plus Jakarta Sans"]
_FONTS_LUXURY = ["Playfair Display", "Manrope", "Inter"]
_DECORATIONS = ["none", "paw", "heart", "bone", "star"]

_SEED_DESIGNS = [
    # --- Basic Waterproof Polymer (4) ---
    {
        "product_slug": "basic-waterproof-qr-tag",
        "slug": "polymer-classic-round",
        "name": "Classic Round",
        "description": "Featherlight waterproof round tag built for everyday walks and rainy monsoon outings.",
        "base_shape": "ROUND",
        "preview_image_url": "/images/tags/polymer.png",
        "dimensions_mm": "30 × 30 mm",
        "max_name_length": 14,
        "supports_phone": True,
        "supports_message": False,
        "fonts": _FONTS_CLEAN,
        "decorations": _DECORATIONS,
        "colours": [("Sage Green", "#5C8D76"), ("Forest Green", "#174C3C"), ("Navy Blue", "#1E3A5F"), ("White", "#FFFFFF"), ("Pastel Pink", "#E9B6C1")],
        "finishes": ["Matte", "Glossy"],
        "shapes": ["ROUND"],
        "extra_paise": 0,
    },
    {
        "product_slug": "basic-waterproof-qr-tag",
        "slug": "polymer-bone-shape",
        "name": "Bone Shape",
        "description": "Playful waterproof bone silhouette with generous room for your pup's name and scannable QR.",
        "base_shape": "BONE",
        "preview_image_url": "/images/tags/polymer.png",
        "dimensions_mm": "40 × 24 mm",
        "max_name_length": 16,
        "supports_phone": True,
        "supports_message": False,
        "fonts": _FONTS_CLEAN,
        "decorations": ["none", "paw", "heart", "star"],
        "colours": [("Sage Green", "#5C8D76"), ("Black", "#1D2421"), ("Navy Blue", "#1E3A5F"), ("White", "#FFFFFF")],
        "finishes": ["Matte"],
        "shapes": ["BONE"],
        "extra_paise": 1500,
    },
    {
        "product_slug": "basic-waterproof-qr-tag",
        "slug": "polymer-shield",
        "name": "Shield",
        "description": "Crisp badge-inspired waterproof shield tag with high-contrast QR framing.",
        "base_shape": "SHIELD",
        "preview_image_url": "/images/tags/polymer.png",
        "dimensions_mm": "30 × 34 mm",
        "max_name_length": 14,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_CLEAN,
        "decorations": _DECORATIONS,
        "colours": [("Forest Green", "#174C3C"), ("Navy Blue", "#1E3A5F"), ("Black", "#1D2421"), ("Sage Green", "#5C8D76")],
        "finishes": ["Matte", "Glossy"],
        "shapes": ["SHIELD"],
        "extra_paise": 1500,
    },
    {
        "product_slug": "basic-waterproof-qr-tag",
        "slug": "polymer-paw-print",
        "name": "Paw Print",
        "description": "Charming paw silhouette crafted in durable laminated polymer for cats and small dogs.",
        "base_shape": "PAW",
        "preview_image_url": "/images/tags/polymer.png",
        "dimensions_mm": "32 × 32 mm",
        "max_name_length": 12,
        "supports_phone": False,
        "supports_message": False,
        "fonts": _FONTS_CLEAN,
        "decorations": ["none", "heart", "star"],
        "colours": [("Pastel Pink", "#E9B6C1"), ("Sage Green", "#5C8D76"), ("White", "#FFFFFF"), ("Black", "#1D2421")],
        "finishes": ["Glossy", "Matte"],
        "shapes": ["PAW"],
        "extra_paise": 2000,
    },
    # --- Acrylic QR Tags (6) ---
    {
        "product_slug": "acrylic-qr-tag",
        "slug": "acrylic-minimal-round",
        "name": "Minimal Round",
        "description": "Clean UV-printed round acrylic disc with crisp edges and whisper-light collar feel.",
        "base_shape": "ROUND",
        "preview_image_url": "/images/tags/acrylic.png",
        "dimensions_mm": "32 × 32 mm",
        "max_name_length": 14,
        "supports_phone": True,
        "supports_message": False,
        "fonts": _FONTS_CLEAN,
        "decorations": _DECORATIONS,
        "colours": [("White", "#FFFFFF"), ("Sage Green", "#5C8D76"), ("Black", "#1D2421"), ("Navy Blue", "#1E3A5F")],
        "finishes": ["Glossy", "Matte"],
        "shapes": ["ROUND"],
        "extra_paise": 0,
    },
    {
        "product_slug": "acrylic-qr-tag",
        "slug": "acrylic-transparent",
        "name": "Transparent Acrylic",
        "description": "Modern crystal-clear frosted acrylic letting your pet's coat peek through behind crisp print.",
        "base_shape": "ROUND",
        "preview_image_url": "/images/tags/acrylic.png",
        "dimensions_mm": "32 × 32 mm",
        "max_name_length": 14,
        "supports_phone": True,
        "supports_message": False,
        "fonts": _FONTS_CLEAN,
        "decorations": _DECORATIONS,
        "colours": [("Transparent", "#EAF2EE"), ("White", "#FFFFFF")],
        "finishes": ["Transparent", "Glossy"],
        "shapes": ["ROUND", "HEXAGON"],
        "extra_paise": 2500,
    },
    {
        "product_slug": "acrylic-qr-tag",
        "slug": "acrylic-pastel-edition",
        "name": "Pastel Edition",
        "description": "Soft Scandinavian pastel hues paired with rounded edges and bright white QR panel.",
        "base_shape": "ROUND",
        "preview_image_url": "/images/tags/acrylic.png",
        "dimensions_mm": "32 × 32 mm",
        "max_name_length": 14,
        "supports_phone": True,
        "supports_message": False,
        "fonts": _FONTS_CLEAN,
        "decorations": ["none", "paw", "heart", "star"],
        "colours": [("Pastel Pink", "#E9B6C1"), ("Sage Green", "#93BCA9"), ("White", "#FFFFFF")],
        "finishes": ["Glossy", "Matte"],
        "shapes": ["ROUND", "PAW"],
        "extra_paise": 2000,
    },
    {
        "product_slug": "acrylic-qr-tag",
        "slug": "acrylic-hexagonal",
        "name": "Hexagonal",
        "description": "Geometric six-sided silhouette with contemporary edge clarity and durable UV ink.",
        "base_shape": "HEXAGON",
        "preview_image_url": "/images/tags/acrylic.png",
        "dimensions_mm": "34 × 30 mm",
        "max_name_length": 14,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_CLEAN,
        "decorations": _DECORATIONS,
        "colours": [("Forest Green", "#174C3C"), ("Black", "#1D2421"), ("Transparent", "#EAF2EE"), ("Navy Blue", "#1E3A5F")],
        "finishes": ["Glossy", "Matte"],
        "shapes": ["HEXAGON"],
        "extra_paise": 2500,
    },
    {
        "product_slug": "acrylic-qr-tag",
        "slug": "acrylic-bone-edition",
        "name": "Bone Edition",
        "description": "Classic bone profile reimagined in glossy shatter-resistant acrylic for energetic dogs.",
        "base_shape": "BONE",
        "preview_image_url": "/images/tags/acrylic.png",
        "dimensions_mm": "42 × 25 mm",
        "max_name_length": 16,
        "supports_phone": True,
        "supports_message": False,
        "fonts": _FONTS_CLEAN,
        "decorations": ["none", "paw", "heart", "star"],
        "colours": [("White", "#FFFFFF"), ("Sage Green", "#5C8D76"), ("Pastel Pink", "#E9B6C1"), ("Navy Blue", "#1E3A5F")],
        "finishes": ["Glossy"],
        "shapes": ["BONE"],
        "extra_paise": 2000,
    },
    {
        "product_slug": "acrylic-qr-tag",
        "slug": "acrylic-paw-edition",
        "name": "Paw Edition",
        "description": "Playful cut-acrylic paw tag sized comfortably for kittens, cats, and toy-breed dogs.",
        "base_shape": "PAW",
        "preview_image_url": "/images/tags/acrylic.png",
        "dimensions_mm": "33 × 33 mm",
        "max_name_length": 12,
        "supports_phone": False,
        "supports_message": False,
        "fonts": _FONTS_CLEAN,
        "decorations": ["none", "heart", "star"],
        "colours": [("Pastel Pink", "#E9B6C1"), ("Transparent", "#EAF2EE"), ("White", "#FFFFFF"), ("Sage Green", "#93BCA9")],
        "finishes": ["Glossy", "Transparent"],
        "shapes": ["PAW"],
        "extra_paise": 2500,
    },
    # --- Stainless Steel QR Tags (5) ---
    {
        "product_slug": "stainless-steel-qr-tag",
        "slug": "steel-classic-round",
        "name": "Classic Round",
        "description": "Timeless 304 stainless steel disc with deep laser-marked QR code built for years outdoors.",
        "base_shape": "ROUND",
        "preview_image_url": "/images/tags/steel.png",
        "dimensions_mm": "35 × 35 mm",
        "max_name_length": 16,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_CLEAN,
        "decorations": _DECORATIONS,
        "colours": [("Silver", "#C9D1D5"), ("Black", "#1D2421")],
        "finishes": ["Brushed", "Matte"],
        "shapes": ["ROUND"],
        "extra_paise": 0,
    },
    {
        "product_slug": "stainless-steel-qr-tag",
        "slug": "steel-military-tag",
        "name": "Military Tag",
        "description": "Dog-tag style rectangular steel plate with room for name, phone, and short care note.",
        "base_shape": "MILITARY",
        "preview_image_url": "/images/tags/steel.png",
        "dimensions_mm": "42 × 26 mm",
        "max_name_length": 18,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_CLEAN,
        "decorations": _DECORATIONS,
        "colours": [("Silver", "#C9D1D5"), ("Black", "#1D2421")],
        "finishes": ["Brushed", "Metallic"],
        "shapes": ["MILITARY"],
        "extra_paise": 3000,
    },
    {
        "product_slug": "stainless-steel-qr-tag",
        "slug": "steel-shield",
        "name": "Shield",
        "description": "Reinforced stainless steel shield profile engineered for large, adventurous breeds.",
        "base_shape": "SHIELD",
        "preview_image_url": "/images/tags/steel.png",
        "dimensions_mm": "34 × 38 mm",
        "max_name_length": 16,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_LUXURY,
        "decorations": _DECORATIONS,
        "colours": [("Silver", "#C9D1D5"), ("Black", "#1D2421")],
        "finishes": ["Brushed", "Metallic"],
        "shapes": ["SHIELD"],
        "extra_paise": 3000,
    },
    {
        "product_slug": "stainless-steel-qr-tag",
        "slug": "steel-brushed-minimal",
        "name": "Brushed Minimal",
        "description": "Hairline-brushed steel surface with ultra-clean typographic balance and zero visual clutter.",
        "base_shape": "ROUND",
        "preview_image_url": "/images/tags/steel.png",
        "dimensions_mm": "34 × 34 mm",
        "max_name_length": 14,
        "supports_phone": True,
        "supports_message": False,
        "fonts": _FONTS_CLEAN,
        "decorations": ["none", "paw", "star"],
        "colours": [("Silver", "#D0D7DA")],
        "finishes": ["Brushed"],
        "shapes": ["ROUND", "HEXAGON"],
        "extra_paise": 2000,
    },
    {
        "product_slug": "stainless-steel-qr-tag",
        "slug": "steel-hexagonal",
        "name": "Hexagonal",
        "description": "Architectural hexagonal steel tag combining sharp facets with durable laser etching.",
        "base_shape": "HEXAGON",
        "preview_image_url": "/images/tags/steel.png",
        "dimensions_mm": "36 × 32 mm",
        "max_name_length": 15,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_CLEAN,
        "decorations": _DECORATIONS,
        "colours": [("Silver", "#C9D1D5"), ("Black", "#1D2421")],
        "finishes": ["Brushed", "Matte"],
        "shapes": ["HEXAGON"],
        "extra_paise": 3500,
    },
    # --- Premium Engraved Metal Tags (5) ---
    {
        "product_slug": "premium-engraved-metal-tag",
        "slug": "premium-round",
        "name": "Premium Round",
        "description": "Weighted anodized alloy round tag finished with precision diamond-tip engraving.",
        "base_shape": "ROUND",
        "preview_image_url": "/images/tags/premium.png",
        "dimensions_mm": "38 × 38 mm",
        "max_name_length": 16,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_LUXURY,
        "decorations": _DECORATIONS,
        "colours": [("Black", "#1A1E1C"), ("Gold", "#C9A24B"), ("Rose Gold", "#C9928B"), ("Silver", "#C9D1D5")],
        "finishes": ["Metallic", "Brushed"],
        "shapes": ["ROUND"],
        "extra_paise": 0,
    },
    {
        "product_slug": "premium-engraved-metal-tag",
        "slug": "premium-black-engraved",
        "name": "Black Engraved",
        "description": "Stealth matte-black metal tag accented with a crisp bright-contrast QR panel.",
        "base_shape": "ROUND",
        "preview_image_url": "/images/tags/premium.png",
        "dimensions_mm": "38 × 38 mm",
        "max_name_length": 16,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_LUXURY,
        "decorations": _DECORATIONS,
        "colours": [("Black", "#151817")],
        "finishes": ["Matte", "Metallic"],
        "shapes": ["ROUND", "SHIELD", "HEXAGON"],
        "extra_paise": 4000,
    },
    {
        "product_slug": "premium-engraved-metal-tag",
        "slug": "premium-gold-finish",
        "name": "Gold Finish",
        "description": "Warm brushed champagne gold finish engineered to resist tarnish and daily wear.",
        "base_shape": "ROUND",
        "preview_image_url": "/images/tags/premium.png",
        "dimensions_mm": "36 × 36 mm",
        "max_name_length": 16,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_LUXURY,
        "decorations": ["none", "paw", "heart", "star"],
        "colours": [("Gold", "#C9A24B"), ("Rose Gold", "#C9928B")],
        "finishes": ["Brushed", "Metallic"],
        "shapes": ["ROUND", "SHIELD"],
        "extra_paise": 5000,
    },
    {
        "product_slug": "premium-engraved-metal-tag",
        "slug": "premium-personalised-shield",
        "name": "Personalised Shield",
        "description": "Heirloom-grade engraved crest tag supporting name, phone, and short care instruction.",
        "base_shape": "SHIELD",
        "preview_image_url": "/images/tags/premium.png",
        "dimensions_mm": "36 × 40 mm",
        "max_name_length": 16,
        "supports_phone": True,
        "supports_message": True,
        "fonts": _FONTS_LUXURY,
        "decorations": _DECORATIONS,
        "colours": [("Gold", "#C9A24B"), ("Black", "#1A1E1C"), ("Silver", "#C9D1D5"), ("Rose Gold", "#C9928B")],
        "finishes": ["Metallic", "Brushed"],
        "shapes": ["SHIELD"],
        "extra_paise": 5000,
    },
    {
        "product_slug": "premium-engraved-metal-tag",
        "slug": "premium-luxury-minimal",
        "name": "Luxury Minimal",
        "description": "Ultra-refined minimalist silhouette balancing delicate serif typography with instant scan speed.",
        "base_shape": "HEXAGON",
        "preview_image_url": "/images/tags/premium.png",
        "dimensions_mm": "36 × 32 mm",
        "max_name_length": 14,
        "supports_phone": True,
        "supports_message": False,
        "fonts": _FONTS_LUXURY,
        "decorations": ["none", "paw", "heart"],
        "colours": [("Black", "#1A1E1C"), ("Gold", "#C9A24B"), ("Rose Gold", "#C9928B")],
        "finishes": ["Matte", "Brushed"],
        "shapes": ["HEXAGON", "ROUND"],
        "extra_paise": 6000,
    },
]


def upgrade() -> None:
    bind = op.get_bind()
    tag_shape_enum.create(bind, checkfirst=True)
    customization_status_enum.create(bind, checkfirst=True)
    order_status_enum.create(bind, checkfirst=True)
    payment_status_enum.create(bind, checkfirst=True)

    op.create_table(
        "tag_designs",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("slug", sa.String(length=100), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("base_shape", tag_shape_enum, nullable=False, server_default="ROUND"),
        sa.Column("preview_image_url", sa.Text(), nullable=True),
        sa.Column("template_configuration", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], name=op.f("fk_tag_designs_product_id_products"), ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tag_designs")),
    )
    op.create_index(op.f("ix_tag_designs_product_id"), "tag_designs", ["product_id"], unique=False)
    op.create_index(op.f("ix_tag_designs_slug"), "tag_designs", ["slug"], unique=True)
    op.create_index("ix_tag_designs_product_active", "tag_designs", ["product_id", "is_active"], unique=False)
    op.create_index("ix_tag_designs_display_order", "tag_designs", ["display_order"], unique=False)

    op.create_table(
        "tag_design_variants",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("design_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("colour", sa.String(length=40), nullable=False),
        sa.Column("colour_hex", sa.String(length=16), nullable=False),
        sa.Column("finish", sa.String(length=40), nullable=False),
        sa.Column("shape", tag_shape_enum, nullable=False),
        sa.Column("additional_price_paise", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("is_available", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["design_id"], ["tag_designs.id"], name=op.f("fk_tag_design_variants_design_id_tag_designs"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tag_design_variants")),
        sa.UniqueConstraint("design_id", "colour", "finish", "shape", name="uq_tag_design_variants_combo"),
    )
    op.create_index(op.f("ix_tag_design_variants_design_id"), "tag_design_variants", ["design_id"], unique=False)
    op.create_index("ix_tag_design_variants_design_avail", "tag_design_variants", ["design_id", "is_available"], unique=False)

    op.create_table(
        "tag_customizations",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("pet_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("qr_tag_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("design_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("variant_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("customization_data", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("unit_price_paise", sa.BigInteger(), nullable=False),
        sa.Column("preview_url", sa.Text(), nullable=True),
        sa.Column("artwork_url", sa.Text(), nullable=True),
        sa.Column("status", customization_status_enum, nullable=False, server_default="DRAFT"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["design_id"], ["tag_designs.id"], name=op.f("fk_tag_customizations_design_id_tag_designs"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["pet_id"], ["pets.id"], name=op.f("fk_tag_customizations_pet_id_pets"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["qr_tag_id"], ["qr_tags.id"], name=op.f("fk_tag_customizations_qr_tag_id_qr_tags"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_tag_customizations_user_id_users"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["variant_id"], ["tag_design_variants.id"], name=op.f("fk_tag_customizations_variant_id_tag_design_variants"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tag_customizations")),
    )
    op.create_index(op.f("ix_tag_customizations_user_id"), "tag_customizations", ["user_id"], unique=False)
    op.create_index(op.f("ix_tag_customizations_pet_id"), "tag_customizations", ["pet_id"], unique=False)
    op.create_index(op.f("ix_tag_customizations_qr_tag_id"), "tag_customizations", ["qr_tag_id"], unique=False)
    op.create_index(op.f("ix_tag_customizations_design_id"), "tag_customizations", ["design_id"], unique=False)
    op.create_index("ix_tag_customizations_user_status", "tag_customizations", ["user_id", "status"], unique=False)

    op.create_table(
        "cart_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("customization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["customization_id"], ["tag_customizations.id"], name=op.f("fk_cart_items_customization_id_tag_customizations"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_cart_items_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_cart_items")),
        sa.UniqueConstraint("user_id", "customization_id", name="uq_cart_items_user_customization"),
    )
    op.create_index(op.f("ix_cart_items_user_id"), "cart_items", ["user_id"], unique=False)

    op.create_table(
        "orders",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("owner_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("order_number", sa.String(length=40), nullable=False),
        sa.Column("subtotal_paise", sa.BigInteger(), nullable=False),
        sa.Column("shipping_paise", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("tax_paise", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("total_paise", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(length=8), nullable=False, server_default="INR"),
        sa.Column("status", order_status_enum, nullable=False, server_default="CREATED"),
        sa.Column("payment_status", payment_status_enum, nullable=False, server_default="DEFERRED"),
        sa.Column("shipping_address_snapshot", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], name=op.f("fk_orders_owner_id_users"), ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_orders")),
    )
    op.create_index(op.f("ix_orders_owner_id"), "orders", ["owner_id"], unique=False)
    op.create_index(op.f("ix_orders_order_number"), "orders", ["order_number"], unique=True)
    op.create_index("ix_orders_owner_created", "orders", ["owner_id", "created_at"], unique=False)

    op.create_table(
        "order_items",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("order_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("design_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("customization_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("pet_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("qr_tag_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("unit_price_paise", sa.BigInteger(), nullable=False),
        sa.Column("total_price_paise", sa.BigInteger(), nullable=False),
        sa.Column("manufacturing_configuration_snapshot", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["customization_id"], ["tag_customizations.id"], name=op.f("fk_order_items_customization_id_tag_customizations"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["design_id"], ["tag_designs.id"], name=op.f("fk_order_items_design_id_tag_designs"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"], name=op.f("fk_order_items_order_id_orders"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["pet_id"], ["pets.id"], name=op.f("fk_order_items_pet_id_pets"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], name=op.f("fk_order_items_product_id_products"), ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["qr_tag_id"], ["qr_tags.id"], name=op.f("fk_order_items_qr_tag_id_qr_tags"), ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_order_items")),
    )
    op.create_index(op.f("ix_order_items_order_id"), "order_items", ["order_id"], unique=False)

    # Seed image URLs on existing products too for cohesive category photography
    product_image_map = {
        "basic-waterproof-qr-tag": "/images/tags/polymer.png",
        "acrylic-qr-tag": "/images/tags/acrylic.png",
        "stainless-steel-qr-tag": "/images/tags/steel.png",
        "premium-engraved-metal-tag": "/images/tags/premium.png",
    }
    product_rows = bind.execute(sa.text("SELECT id, slug FROM products")).fetchall()
    slug_to_id = {row[1]: row[0] for row in product_rows}
    for p_slug, img_url in product_image_map.items():
        if p_slug in slug_to_id:
            bind.execute(
                sa.text("UPDATE products SET image_url = :url WHERE id = :pid AND image_url IS NULL"),
                {"url": img_url, "pid": slug_to_id[p_slug]},
            )

    # Seed 20 distinct design templates + their manufacturer-supported variants
    now = datetime.now(UTC)
    design_tbl = sa.table(
        "tag_designs",
        sa.column("id", postgresql.UUID(as_uuid=True)),
        sa.column("product_id", postgresql.UUID(as_uuid=True)),
        sa.column("slug", sa.String),
        sa.column("name", sa.String),
        sa.column("description", sa.Text),
        sa.column("base_shape", tag_shape_enum),
        sa.column("preview_image_url", sa.Text),
        sa.column("template_configuration", postgresql.JSONB(astext_type=sa.Text())),
        sa.column("is_active", sa.Boolean),
        sa.column("display_order", sa.Integer),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    variant_tbl = sa.table(
        "tag_design_variants",
        sa.column("id", postgresql.UUID(as_uuid=True)),
        sa.column("design_id", postgresql.UUID(as_uuid=True)),
        sa.column("colour", sa.String),
        sa.column("colour_hex", sa.String),
        sa.column("finish", sa.String),
        sa.column("shape", tag_shape_enum),
        sa.column("additional_price_paise", sa.BigInteger),
        sa.column("is_available", sa.Boolean),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )

    designs_to_insert = []
    variants_to_insert = []
    for idx, d in enumerate(_SEED_DESIGNS, start=1):
        product_id = slug_to_id.get(d["product_slug"])
        if not product_id:
            continue
        design_id = uuid4()
        designs_to_insert.append(
            {
                "id": design_id,
                "product_id": product_id,
                "slug": d["slug"],
                "name": d["name"],
                "description": d["description"],
                "base_shape": d["base_shape"],
                "preview_image_url": d["preview_image_url"],
                "template_configuration": {
                    "dimensions_mm": d["dimensions_mm"],
                    "bleed_mm": 1.5,
                    "max_name_length": d["max_name_length"],
                    "supports_phone": d["supports_phone"],
                    "supports_message": d["supports_message"],
                    "max_message_length": 24,
                    "fonts": d["fonts"],
                    "decorations": d["decorations"],
                    "qr_placement": "center",
                    "qr_min_quiet_zone_modules": 4,
                    "colours": [{"name": c[0], "hex": c[1]} for c in d["colours"]],
                    "finishes": d["finishes"],
                    "shapes": d["shapes"],
                },
                "is_active": True,
                "display_order": idx,
                "created_at": now,
                "updated_at": now,
            }
        )
        for colour_name, colour_hex in d["colours"]:
            for finish in d["finishes"]:
                for shape in d["shapes"]:
                    shape_surcharge = 2000 if shape != d["base_shape"] else 0
                    finish_surcharge = 1500 if finish in ("Metallic", "Transparent") else 0
                    variants_to_insert.append(
                        {
                            "id": uuid4(),
                            "design_id": design_id,
                            "colour": colour_name,
                            "colour_hex": colour_hex,
                            "finish": finish,
                            "shape": shape,
                            "additional_price_paise": d["extra_paise"] + shape_surcharge + finish_surcharge,
                            "is_available": True,
                            "created_at": now,
                            "updated_at": now,
                        }
                    )

    if designs_to_insert:
        op.bulk_insert(design_tbl, designs_to_insert)
    if variants_to_insert:
        op.bulk_insert(variant_tbl, variants_to_insert)

    # Supabase PostgREST hardening: enable RLS on all 6 new tables.
    for tbl in (
        "tag_designs",
        "tag_design_variants",
        "tag_customizations",
        "cart_items",
        "orders",
        "order_items",
    ):
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index(op.f("ix_order_items_order_id"), table_name="order_items")
    op.drop_table("order_items")

    op.drop_index("ix_orders_owner_created", table_name="orders")
    op.drop_index(op.f("ix_orders_order_number"), table_name="orders")
    op.drop_index(op.f("ix_orders_owner_id"), table_name="orders")
    op.drop_table("orders")

    op.drop_index(op.f("ix_cart_items_user_id"), table_name="cart_items")
    op.drop_table("cart_items")

    op.drop_index("ix_tag_customizations_user_status", table_name="tag_customizations")
    op.drop_index(op.f("ix_tag_customizations_design_id"), table_name="tag_customizations")
    op.drop_index(op.f("ix_tag_customizations_qr_tag_id"), table_name="tag_customizations")
    op.drop_index(op.f("ix_tag_customizations_pet_id"), table_name="tag_customizations")
    op.drop_index(op.f("ix_tag_customizations_user_id"), table_name="tag_customizations")
    op.drop_table("tag_customizations")

    op.drop_index("ix_tag_design_variants_design_avail", table_name="tag_design_variants")
    op.drop_index(op.f("ix_tag_design_variants_design_id"), table_name="tag_design_variants")
    op.drop_table("tag_design_variants")

    op.drop_index("ix_tag_designs_display_order", table_name="tag_designs")
    op.drop_index("ix_tag_designs_product_active", table_name="tag_designs")
    op.drop_index(op.f("ix_tag_designs_slug"), table_name="tag_designs")
    op.drop_index(op.f("ix_tag_designs_product_id"), table_name="tag_designs")
    op.drop_table("tag_designs")

    bind = op.get_bind()
    payment_status_enum.drop(bind, checkfirst=True)
    order_status_enum.drop(bind, checkfirst=True)
    customization_status_enum.drop(bind, checkfirst=True)
    tag_shape_enum.drop(bind, checkfirst=True)
