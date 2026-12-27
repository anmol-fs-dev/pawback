import hashlib
import hmac
import logging
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import httpx
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException, ConflictError, ForbiddenError, NotFoundError
from app.models.product import Product
from app.models.qr import QRInventoryStatus, QRTag, QRTagStatus
from app.models.studio import (
    CartItem,
    CustomizationStatus,
    FulfilmentStatus,
    Order,
    OrderItem,
    OrderStatus,
    Payment,
    PaymentState,
    PaymentStatus,
    PaymentWebhookEvent,
    TagCustomization,
    TagDesign,
    TagDesignVariant,
)
from app.models.user import User, UserRole
from app.schemas.payment import (
    CreatePaymentOrderRequest,
    CreatePaymentOrderResponse,
    PaymentStatusResponse,
    RecordPaymentFailureRequest,
    VerifyPaymentRequest,
    VerifyPaymentResponse,
)
from app.schemas.studio import OrderItemRead
from app.services.email_service import EmailService
from app.services.qr_service import build_public_qr_url, mask_token

logger = logging.getLogger("app.payments")

_FULFILMENT_PROGRESSION_LOCKED = {
    FulfilmentStatus.IN_PRODUCTION.value,
    FulfilmentStatus.QUALITY_CHECK.value,
    FulfilmentStatus.READY_TO_DISPATCH.value,
    FulfilmentStatus.DISPATCHED.value,
    FulfilmentStatus.DELIVERED.value,
}


def compute_hmac_sha256_hex(secret: str, payload: bytes | str) -> str:
    data = payload.encode("utf-8") if isinstance(payload, str) else payload
    return hmac.new(secret.encode("utf-8"), data, hashlib.sha256).hexdigest()


class RazorpayClient:
    """Thin wrapper over Razorpay's official REST API using httpx (Test Mode only)."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.base_url = settings.razorpay_api_base_url.rstrip("/")

    def _require_credentials(self) -> tuple[str, str]:
        if self.settings.razorpay_mode != "test":
            raise AppException(
                "Only Razorpay Test Mode is permitted in this environment.",
                code="PAYMENTS_LIVE_MODE_FORBIDDEN",
                status_code=503,
            )
        key_id = self.settings.razorpay_key_id
        key_secret = self.settings.razorpay_key_secret
        if not key_id or not key_secret:
            raise AppException(
                "Online payments are not configured yet. Please set Razorpay Test Mode keys.",
                code="PAYMENTS_NOT_CONFIGURED",
                status_code=503,
            )
        if key_id.startswith("rzp_live_"):
            raise AppException(
                "Live Razorpay keys are not allowed. Use Test Mode keys only.",
                code="PAYMENTS_LIVE_MODE_FORBIDDEN",
                status_code=503,
            )
        return key_id, key_secret

    def create_order(
        self,
        *,
        amount_paise: int,
        currency: str,
        receipt: str,
        notes: dict[str, str],
    ) -> dict[str, Any]:
        if amount_paise < 100:
            raise AppException(
                "Minimum order amount is ₹1.00 (100 paise).",
                code="AMOUNT_TOO_LOW",
                status_code=400,
            )
        key_id, key_secret = self._require_credentials()
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(
                    f"{self.base_url}/orders",
                    auth=(key_id, key_secret),
                    json={
                        "amount": amount_paise,
                        "currency": currency,
                        "receipt": receipt[:40],
                        "notes": notes,
                    },
                )
        except httpx.HTTPError as exc:
            logger.warning("Razorpay create_order network error: %s", exc)
            raise AppException(
                "Could not reach the payment gateway. Please try again shortly.",
                code="PAYMENT_GATEWAY_ERROR",
                status_code=502,
            ) from exc

        if resp.status_code == 401:
            logger.warning("Razorpay create_order auth failed (HTTP 401)")
            raise AppException(
                "Payment gateway authentication failed. Please check Razorpay Test Mode keys.",
                code="PAYMENT_GATEWAY_AUTH_FAILED",
                status_code=401,
            )
        if resp.status_code >= 400:
            logger.warning(
                "Razorpay create_order failed: status=%s body=%s",
                resp.status_code,
                resp.text[:300],
            )
            raise AppException(
                "Unable to initialize payment right now. Please try again.",
                code="PAYMENT_GATEWAY_ERROR",
                status_code=502,
            )
        return resp.json()

    def fetch_payment(self, razorpay_payment_id: str) -> dict[str, Any]:
        key_id, key_secret = self._require_credentials()
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.get(
                    f"{self.base_url}/payments/{razorpay_payment_id}",
                    auth=(key_id, key_secret),
                )
        except httpx.HTTPError as exc:
            logger.warning("Razorpay fetch_payment network error: %s", exc)
            raise AppException(
                "Could not verify payment status with the gateway. Please retry shortly.",
                code="PAYMENT_GATEWAY_ERROR",
                status_code=502,
            ) from exc

        if resp.status_code >= 400:
            logger.warning(
                "Razorpay fetch_payment failed: status=%s payment_id=%s",
                resp.status_code,
                razorpay_payment_id,
            )
            raise AppException(
                "Payment could not be verified with the payment gateway.",
                code="PAYMENT_VERIFICATION_FAILED",
                status_code=400,
            )
        return resp.json()


def _status_message(state: str, fulfilment: str) -> str:
    if state == PaymentState.CAPTURED.value:
        if fulfilment == FulfilmentStatus.PRODUCTION_QUEUE.value:
            return "Payment verified and captured. Your tag order is in the production queue."
        return f"Payment verified and captured. Fulfilment status: {fulfilment.replace('_', ' ')}."
    if state == PaymentState.AUTHORIZED.value:
        return (
            "Payment is authorized and awaiting capture confirmation. "
            "Your order will move to production once captured."
        )
    if state == PaymentState.FAILED.value:
        return "Payment did not go through. No duplicate order was created — you can retry safely."
    if state == PaymentState.REFUNDED.value:
        return "This payment has been refunded."
    return "Awaiting payment confirmation."


def _to_status_response(order: Order) -> PaymentStatusResponse:
    p_state = PaymentState(order.payment_state)
    f_status = FulfilmentStatus(order.fulfilment_status)
    return PaymentStatusResponse(
        order_id=order.id,
        order_number=order.order_number,
        subtotal_paise=order.subtotal_paise,
        shipping_paise=order.shipping_paise,
        tax_paise=order.tax_paise,
        total_paise=order.total_paise,
        currency=order.currency,
        status=order.status,
        payment_status=order.payment_status,
        payment_state=p_state,
        fulfilment_status=f_status,
        razorpay_order_id=order.razorpay_order_id,
        razorpay_payment_id=order.razorpay_payment_id,
        paid_at=order.paid_at,
        verified_captured=p_state == PaymentState.CAPTURED,
        can_retry=p_state in (PaymentState.PENDING, PaymentState.FAILED),
        message=_status_message(p_state.value, f_status.value),
        shipping_address_snapshot=order.shipping_address_snapshot,
        notes=order.notes,
        items=[OrderItemRead.model_validate(item) for item in order.items],
        created_at=order.created_at,
        updated_at=order.updated_at,
    )


class PaymentService:
    def __init__(
        self,
        db: Session,
        gateway: RazorpayClient | None = None,
    ) -> None:
        self.db = db
        self.settings = get_settings()
        self.gateway = gateway or RazorpayClient(self.settings)

    def _compute_totals(self, subtotal_paise: int) -> tuple[int, int, int, int]:
        if subtotal_paise <= 0:
            return 0, 0, 0, 0
        shipping = (
            0
            if subtotal_paise >= self.settings.free_shipping_threshold_paise
            else self.settings.default_shipping_paise
        )
        tax = round(subtotal_paise * self.settings.tax_rate_bps / 10_000)
        return subtotal_paise, shipping, tax, subtotal_paise + shipping + tax

    def _load_order(
        self,
        order_id: UUID,
        actor: User | None = None,
        *,
        for_update: bool = False,
    ) -> Order:
        stmt = select(Order).where(Order.id == order_id).options(selectinload(Order.items))
        if for_update:
            stmt = stmt.with_for_update()
        order = self.db.scalar(stmt)
        if order is None:
            raise NotFoundError("Order not found.", code="ORDER_NOT_FOUND")
        if (
            actor is not None
            and order.owner_id != actor.id
            and actor.role not in (UserRole.ADMIN, UserRole.SUPPORT)
        ):
            raise ForbiddenError("You do not have permission to access this order.")
        return order

    def _load_order_by_razorpay_id(
        self,
        razorpay_order_id: str,
        *,
        for_update: bool = False,
    ) -> Order | None:
        stmt = (
            select(Order)
            .where(Order.razorpay_order_id == razorpay_order_id)
            .options(selectinload(Order.items))
        )
        if for_update:
            stmt = stmt.with_for_update()
        return self.db.scalar(stmt)

    def _check_client_amount_tamper(
        self, payload: CreatePaymentOrderRequest, server_total_paise: int
    ) -> None:
        for submitted in (payload.expected_total_paise, payload.amount_paise, payload.amount):
            if submitted is not None and submitted != server_total_paise:
                raise AppException(
                    "Submitted amount does not match the server-calculated order total. "
                    "Please refresh your cart and try again.",
                    code="AMOUNT_MISMATCH",
                    status_code=409,
                )

    def _build_validated_order_from_cart(
        self,
        user: User,
        payload: CreatePaymentOrderRequest,
    ) -> Order:
        if payload.shipping_address is None:
            raise AppException(
                "Please provide your delivery address before checkout.",
                code="SHIPPING_ADDRESS_REQUIRED",
                status_code=400,
            )

        rows = list(
            self.db.scalars(
                select(CartItem)
                .where(CartItem.user_id == user.id)
                .options(
                    selectinload(CartItem.customization)
                    .selectinload(TagCustomization.design)
                    .selectinload(TagDesign.product),
                    selectinload(CartItem.customization).selectinload(TagCustomization.pet),
                    selectinload(CartItem.customization).selectinload(TagCustomization.qr_tag),
                )
                .order_by(CartItem.created_at.desc())
            ).all()
        )
        if not rows:
            raise AppException("Your cart is empty.", code="CART_EMPTY", status_code=400)

        validated_lines: list[tuple[CartItem, int, int, dict[str, Any]]] = []
        subtotal_paise = 0

        for row in rows:
            c = row.customization
            design = c.design
            product = design.product if design else None
            if not design or not design.is_active or not product or not product.is_active:
                raise AppException(
                    "One of the selected tag designs is no longer available.",
                    code="DESIGN_UNAVAILABLE",
                    status_code=400,
                )
            if product.stock_quantity < row.quantity:
                raise AppException(
                    f"Insufficient stock for {product.name}.",
                    code="OUT_OF_STOCK",
                    status_code=400,
                )
            if c.qr_tag.status == QRTagStatus.REVOKED:
                raise AppException(
                    "A tag in your cart uses a revoked QR code. Please update your design.",
                    code="INVALID_QR_TAG",
                    status_code=400,
                )

            # Recompute trusted unit price directly from live product + variant records.
            extra_paise = 0
            if c.variant_id is not None:
                variant = self.db.get(TagDesignVariant, c.variant_id)
                if variant is None or not variant.is_available:
                    raise AppException(
                        "Selected colour/finish variant is no longer available.",
                        code="VARIANT_UNAVAILABLE",
                        status_code=400,
                    )
                extra_paise = int(variant.additional_price_paise)

            unit_price = int(product.price_paise) + extra_paise
            line_total = unit_price * row.quantity
            subtotal_paise += line_total

            # Sync cached unit price if catalogue changed before order lock.
            if c.unit_price_paise != unit_price:
                c.unit_price_paise = unit_price

            setup_mode = str((c.customization_data or {}).get("setup_mode", "NOW"))
            snapshot: dict[str, Any] = {
                "product_name": product.name,
                "product_material": product.material,
                "design_name": design.name,
                "setup_mode": setup_mode,
                "serial_number": c.qr_tag.serial_number,
                "pet_name_registered": c.pet.name if c.pet else None,
                "qr_token_masked": mask_token(c.qr_tag.public_token),
                "qr_public_url": build_public_qr_url(c.qr_tag.public_token),
                "customization": c.customization_data,
                "artwork_url": c.artwork_url,
                "manufacturing_lead_time_text": self.settings.manufacturing_lead_time_text,
            }
            validated_lines.append((row, unit_price, line_total, snapshot))

        subtotal, shipping, tax, total = self._compute_totals(subtotal_paise)
        self._check_client_amount_tamper(payload, total)

        order_num = f"PB-{datetime.now(UTC).year}-{uuid4().hex[:6].upper()}"
        order = Order(
            owner_id=user.id,
            order_number=order_num,
            subtotal_paise=subtotal,
            shipping_paise=shipping,
            tax_paise=tax,
            total_paise=total,
            currency="INR",
            status=OrderStatus.PAYMENT_PENDING,
            payment_status=PaymentStatus.PENDING,
            payment_state=PaymentState.PENDING.value,
            fulfilment_status=FulfilmentStatus.AWAITING_PAYMENT.value,
            checkout_idempotency_key=(payload.idempotency_key or "").strip() or None,
            shipping_address_snapshot=payload.shipping_address.model_dump(),
            notes=(payload.notes or "").strip() or None,
        )
        self.db.add(order)
        self.db.flush()

        for row, unit_price, line_total, snapshot in validated_lines:
            c = row.customization
            setup_mode = str(snapshot.get("setup_mode", "NOW"))
            self.db.add(
                OrderItem(
                    order_id=order.id,
                    product_id=c.design.product_id,
                    design_id=c.design_id,
                    customization_id=c.id,
                    pet_id=c.pet_id,
                    qr_tag_id=c.qr_tag_id,
                    setup_mode=setup_mode,
                    quantity=row.quantity,
                    unit_price_paise=unit_price,
                    total_price_paise=line_total,
                    manufacturing_configuration_snapshot=snapshot,
                )
            )
        self.db.flush()
        return order

    def create_razorpay_order(
        self,
        user: User,
        payload: CreatePaymentOrderRequest,
        idempotency_header: str | None = None,
    ) -> CreatePaymentOrderResponse:
        # Validate test-mode credentials up front before mutating DB state.
        key_id, _ = self.gateway._require_credentials()

        idem_key = (payload.idempotency_key or idempotency_header or "").strip() or None
        order: Order | None = None

        if payload.order_id is not None:
            order = self._load_order(payload.order_id, user, for_update=True)
            if order.payment_state == PaymentState.CAPTURED.value:
                raise ConflictError("This order has already been paid.", code="ALREADY_PAID")
            if order.payment_state == PaymentState.REFUNDED.value:
                raise ConflictError("This order has been refunded.", code="ORDER_REFUNDED")
            if order.payment_state == PaymentState.AUTHORIZED.value:
                raise ConflictError(
                    "Payment for this order is authorized and awaiting capture.",
                    code="PAYMENT_AWAITING_CAPTURE",
                )
            self._check_client_amount_tamper(payload, order.total_paise)
        elif idem_key:
            existing = self.db.scalar(
                select(Order)
                .where(
                    Order.owner_id == user.id,
                    Order.checkout_idempotency_key == idem_key,
                )
                .options(selectinload(Order.items))
                .with_for_update()
            )
            if existing is not None:
                if existing.payment_state == PaymentState.CAPTURED.value:
                    raise ConflictError(
                        "This checkout has already been paid.",
                        code="ALREADY_PAID",
                    )
                if existing.payment_state == PaymentState.AUTHORIZED.value:
                    raise ConflictError(
                        "Payment is authorized and awaiting capture.",
                        code="PAYMENT_AWAITING_CAPTURE",
                    )
                self._check_client_amount_tamper(payload, existing.total_paise)
                # Refresh shipping/notes snapshot if user edited address before retry.
                if payload.shipping_address is not None:
                    existing.shipping_address_snapshot = payload.shipping_address.model_dump()
                if payload.notes is not None:
                    existing.notes = payload.notes.strip() or None
                order = existing

        if order is None:
            payload_with_key = payload.model_copy(update={"idempotency_key": idem_key})
            order = self._build_validated_order_from_cart(user, payload_with_key)

        # Reuse existing Razorpay order when retrying a pending/failed order with matching total.
        if order.razorpay_order_id and order.payment_state in (
            PaymentState.PENDING.value,
            PaymentState.FAILED.value,
        ):
            rp_order_id = order.razorpay_order_id
        else:
            rp_order = self.gateway.create_order(
                amount_paise=order.total_paise,
                currency=order.currency,
                receipt=order.order_number,
                notes={
                    "pawback_order_id": str(order.id),
                    "order_number": order.order_number,
                },
            )
            rp_order_id = str(rp_order.get("id") or "")
            if not rp_order_id:
                raise AppException(
                    "Payment gateway did not return a valid order reference.",
                    code="PAYMENT_GATEWAY_ERROR",
                    status_code=502,
                )
            order.razorpay_order_id = rp_order_id
            self.db.add(
                Payment(
                    order_id=order.id,
                    provider="razorpay",
                    razorpay_order_id=rp_order_id,
                    amount_paise=order.total_paise,
                    currency=order.currency,
                    status=PaymentState.PENDING.value,
                    signature_verified=False,
                )
            )

        self.db.commit()
        return CreatePaymentOrderResponse(
            order_id=order.id,
            order_number=order.order_number,
            razorpay_order_id=rp_order_id,
            razorpay_key_id=key_id,
            amount_paise=order.total_paise,
            currency=order.currency,
            mode=self.settings.razorpay_mode,
            payment_state=PaymentState(order.payment_state),
            fulfilment_status=FulfilmentStatus(order.fulfilment_status),
            prefill_name=order.shipping_address_snapshot.get("full_name", user.full_name),
            prefill_email=user.email,
            prefill_contact=order.shipping_address_snapshot.get("phone", user.phone),
        )

    def _upsert_payment_attempt(
        self,
        *,
        order: Order,
        razorpay_order_id: str,
        razorpay_payment_id: str | None,
        status: str,
        signature_verified: bool = False,
        method: str | None = None,
        failure_code: str | None = None,
        failure_reason: str | None = None,
        captured_at: datetime | None = None,
    ) -> Payment:
        payment: Payment | None = None
        if razorpay_payment_id:
            payment = self.db.scalar(
                select(Payment).where(Payment.razorpay_payment_id == razorpay_payment_id)
            )
        if payment is None:
            payment = self.db.scalar(
                select(Payment)
                .where(
                    Payment.order_id == order.id,
                    Payment.razorpay_order_id == razorpay_order_id,
                    Payment.razorpay_payment_id.is_(None),
                    Payment.status == PaymentState.PENDING.value,
                )
                .order_by(Payment.created_at.desc())
                .limit(1)
            )
        if payment is None:
            payment = Payment(
                order_id=order.id,
                provider="razorpay",
                razorpay_order_id=razorpay_order_id,
                razorpay_payment_id=razorpay_payment_id,
                amount_paise=order.total_paise,
                currency=order.currency,
                status=status,
                signature_verified=signature_verified,
            )
            self.db.add(payment)
        else:
            if razorpay_payment_id and not payment.razorpay_payment_id:
                payment.razorpay_payment_id = razorpay_payment_id
            # Never downgrade a captured/refunded payment attempt record.
            if payment.status not in (PaymentState.CAPTURED.value, PaymentState.REFUNDED.value):
                payment.status = status
            elif status == PaymentState.REFUNDED.value:
                payment.status = status
            if signature_verified:
                payment.signature_verified = True

        if method:
            payment.method = str(method)[:40]
        if failure_code:
            payment.failure_code = str(failure_code)[:80]
        if failure_reason:
            payment.failure_reason = str(failure_reason)[:300]
        if captured_at and not payment.captured_at:
            payment.captured_at = captured_at
        return payment

    def _apply_captured_transition(
        self,
        order: Order,
        *,
        razorpay_order_id: str,
        razorpay_payment_id: str,
        method: str | None = None,
        signature_verified: bool = True,
    ) -> None:
        now = datetime.now(UTC)
        already_captured = order.payment_state == PaymentState.CAPTURED.value

        if order.payment_state != PaymentState.REFUNDED.value:
            order.payment_state = PaymentState.CAPTURED.value
            order.payment_status = PaymentStatus.PAID
            if order.status in (OrderStatus.CREATED, OrderStatus.PAYMENT_PENDING):
                order.status = OrderStatus.PAID
            if order.fulfilment_status == FulfilmentStatus.AWAITING_PAYMENT.value:
                order.fulfilment_status = FulfilmentStatus.PRODUCTION_QUEUE.value
            order.razorpay_payment_id = razorpay_payment_id
            if not order.paid_at:
                order.paid_at = now

        self._upsert_payment_attempt(
            order=order,
            razorpay_order_id=razorpay_order_id,
            razorpay_payment_id=razorpay_payment_id,
            status=PaymentState.CAPTURED.value,
            signature_verified=signature_verified,
            method=method,
            captured_at=now,
        )

        # Lock customizations, decrement stock atomically, and clear cart once on first capture.
        if not already_captured:
            qty_by_product: dict[UUID, int] = {}
            for item in order.items:
                qty_by_product[item.product_id] = (
                    qty_by_product.get(item.product_id, 0) + item.quantity
                )
            if qty_by_product:
                products = list(
                    self.db.scalars(
                        select(Product)
                        .where(Product.id.in_(list(qty_by_product.keys())))
                        .with_for_update()
                    ).all()
                )
                for prod in products:
                    prod.stock_quantity = max(0, prod.stock_quantity - qty_by_product[prod.id])

            cust_ids = [item.customization_id for item in order.items if item.customization_id]
            if cust_ids:
                cust_rows = list(
                    self.db.scalars(
                        select(TagCustomization).where(TagCustomization.id.in_(cust_ids))
                    ).all()
                )
                for cust in cust_rows:
                    cust.status = CustomizationStatus.ORDERED
                self.db.execute(
                    delete(CartItem).where(
                        CartItem.user_id == order.owner_id,
                        CartItem.customization_id.in_(cust_ids),
                    )
                )

            # Mark purchased pre-minted tags as SOLD while preserving UNCLAIMED activation state.
            qr_ids = [item.qr_tag_id for item in order.items if item.qr_tag_id]
            if qr_ids:
                qr_rows = list(self.db.scalars(select(QRTag).where(QRTag.id.in_(qr_ids))).all())
                for qr_row in qr_rows:
                    if qr_row.inventory_status != QRInventoryStatus.BLOCKED.value:
                        qr_row.inventory_status = QRInventoryStatus.SOLD.value

            # Best-effort confirmation email (never blocks or rolls back payment capture).
            try:
                owner = self.db.get(User, order.owner_id)
                if owner and owner.email:
                    summary_lines = []
                    has_later = False
                    has_gift = False
                    for item in order.items:
                        snap = item.manufacturing_configuration_snapshot or {}
                        mode = getattr(item, "setup_mode", snap.get("setup_mode", "NOW"))
                        mode_note = ""
                        if mode == "LATER":
                            has_later = True
                            mode_note = " [Activate Later]"
                        elif mode == "GIFT":
                            has_gift = True
                            mode_note = " [Gift — Unclaimed]"
                        summary_lines.append(
                            f"- {snap.get('design_name', 'QR Tag')} "
                            f"({snap.get('product_material', '')}) x {item.quantity}{mode_note}"
                        )
                    activation_lines: list[str] = []
                    activate_url = f"{self.settings.frontend_url.rstrip('/')}/activate"
                    if has_later:
                        activation_lines.append(
                            "How to activate your tag later: No rush — when your package arrives, "
                            "scan the QR code on the tag, enter the concealed one-time activation "
                            "code from the card inside the sealed package, and link your pet "
                            f"profile. Activation guide: {activate_url}"
                        )
                    if has_gift:
                        activation_lines.append(
                            "Gift tag instructions: This tag stays unclaimed with zero buyer "
                            "contact details attached. The recipient simply scans the QR code, "
                            "enters the concealed one-time activation code inside the sealed "
                            "package, and activates it on their own Pawback account. "
                            f"Activation guide: {activate_url}"
                        )
                    EmailService().send_order_confirmation_email(
                        to_email=owner.email,
                        customer_name=owner.full_name,
                        order_id=str(order.id),
                        order_number=order.order_number,
                        total_paise=order.total_paise,
                        razorpay_payment_id=razorpay_payment_id,
                        items_summary="\n".join(summary_lines) or "- Custom QR Tag",
                        activation_instructions="\n\n".join(activation_lines) or None,
                    )
            except Exception as exc:  # pragma: no cover - defensive notification guard
                logger.warning(
                    "Order confirmation email failed for %s: %s", order.order_number, exc
                )

    def _apply_authorized_transition(
        self,
        order: Order,
        *,
        razorpay_order_id: str,
        razorpay_payment_id: str,
        method: str | None = None,
        signature_verified: bool = True,
    ) -> None:
        if order.payment_state not in (
            PaymentState.CAPTURED.value,
            PaymentState.REFUNDED.value,
        ):
            order.payment_state = PaymentState.AUTHORIZED.value
            order.payment_status = PaymentStatus.PENDING
            order.status = OrderStatus.PAYMENT_PENDING
            order.fulfilment_status = FulfilmentStatus.AWAITING_PAYMENT.value
            order.razorpay_payment_id = razorpay_payment_id

        self._upsert_payment_attempt(
            order=order,
            razorpay_order_id=razorpay_order_id,
            razorpay_payment_id=razorpay_payment_id,
            status=PaymentState.AUTHORIZED.value,
            signature_verified=signature_verified,
            method=method,
        )

    def _apply_failed_transition(
        self,
        order: Order,
        *,
        razorpay_order_id: str,
        razorpay_payment_id: str | None = None,
        method: str | None = None,
        failure_code: str | None = None,
        failure_reason: str | None = None,
    ) -> None:
        if order.payment_state not in (
            PaymentState.CAPTURED.value,
            PaymentState.REFUNDED.value,
        ):
            order.payment_state = PaymentState.FAILED.value
            order.payment_status = PaymentStatus.FAILED
            order.status = OrderStatus.PAYMENT_PENDING
            order.fulfilment_status = FulfilmentStatus.AWAITING_PAYMENT.value

        self._upsert_payment_attempt(
            order=order,
            razorpay_order_id=razorpay_order_id,
            razorpay_payment_id=razorpay_payment_id,
            status=PaymentState.FAILED.value,
            signature_verified=False,
            method=method,
            failure_code=failure_code,
            failure_reason=failure_reason,
        )

    def _apply_refunded_transition(
        self,
        order: Order,
        *,
        razorpay_order_id: str,
        razorpay_payment_id: str | None = None,
    ) -> None:
        was_captured = order.payment_state == PaymentState.CAPTURED.value
        can_restock = was_captured and order.fulfilment_status not in _FULFILMENT_PROGRESSION_LOCKED
        order.payment_state = PaymentState.REFUNDED.value
        order.payment_status = PaymentStatus.REFUNDED
        order.status = OrderStatus.REFUNDED
        if order.fulfilment_status not in _FULFILMENT_PROGRESSION_LOCKED:
            order.fulfilment_status = FulfilmentStatus.CANCELLED.value
        if can_restock:
            qty_by_product: dict[UUID, int] = {}
            for item in order.items:
                qty_by_product[item.product_id] = (
                    qty_by_product.get(item.product_id, 0) + item.quantity
                )
            if qty_by_product:
                products = list(
                    self.db.scalars(
                        select(Product)
                        .where(Product.id.in_(list(qty_by_product.keys())))
                        .with_for_update()
                    ).all()
                )
                for prod in products:
                    prod.stock_quantity += qty_by_product[prod.id]
        self._upsert_payment_attempt(
            order=order,
            razorpay_order_id=razorpay_order_id,
            razorpay_payment_id=razorpay_payment_id or order.razorpay_payment_id,
            status=PaymentState.REFUNDED.value,
            signature_verified=True,
        )

    def record_payment_failure(
        self, user: User, payload: RecordPaymentFailureRequest
    ) -> PaymentStatusResponse:
        """Record a failed checkout attempt as a distinct audit row without marking paid."""
        order = self._load_order(payload.order_id, user, for_update=True)
        if not order.razorpay_order_id or not hmac.compare_digest(
            payload.razorpay_order_id, order.razorpay_order_id
        ):
            raise AppException(
                "Payment reference does not match this order.",
                code="ORDER_REFERENCE_MISMATCH",
                status_code=400,
            )
        self._apply_failed_transition(
            order,
            razorpay_order_id=order.razorpay_order_id,
            razorpay_payment_id=(payload.razorpay_payment_id or "").strip() or None,
            method=(payload.method or "").strip() or None,
            failure_code=(payload.error_code or "").strip() or "CHECKOUT_FAILED",
            failure_reason=(payload.error_description or "").strip()
            or "Payment attempt failed in checkout.",
        )
        self.db.commit()
        return _to_status_response(order)

    def verify_payment(self, user: User, payload: VerifyPaymentRequest) -> VerifyPaymentResponse:
        order = self._load_order(payload.order_id, user, for_update=True)
        if not order.razorpay_order_id:
            raise AppException(
                "No payment order exists for this Pawback order.",
                code="PAYMENT_ORDER_MISSING",
                status_code=400,
            )

        # Idempotent fast path if already verified & captured via webhook or earlier call.
        if (
            order.payment_state == PaymentState.CAPTURED.value
            and payload.razorpay_order_id == order.razorpay_order_id
        ):
            return VerifyPaymentResponse(
                verified=True,
                captured=True,
                order=_to_status_response(order),
            )

        # Must match the exact Razorpay order ID stored server-side.
        if not hmac.compare_digest(payload.razorpay_order_id, order.razorpay_order_id):
            raise AppException(
                "Payment reference does not match this order.",
                code="ORDER_REFERENCE_MISMATCH",
                status_code=400,
            )

        _, key_secret = self.gateway._require_credentials()
        expected_sig = compute_hmac_sha256_hex(
            key_secret, f"{order.razorpay_order_id}|{payload.razorpay_payment_id}"
        )
        if not hmac.compare_digest(expected_sig, payload.razorpay_signature):
            self._apply_failed_transition(
                order,
                razorpay_order_id=order.razorpay_order_id,
                razorpay_payment_id=payload.razorpay_payment_id,
                failure_code="INVALID_SIGNATURE",
                failure_reason="Payment signature verification failed.",
            )
            self.db.commit()
            raise AppException(
                "Payment verification failed. If money was debited, "
                "your order will update automatically.",
                code="INVALID_PAYMENT_SIGNATURE",
                status_code=400,
            )

        # Server-to-server check with Razorpay: never mark paid based on client callback alone!
        rp_payment = self.gateway.fetch_payment(payload.razorpay_payment_id)
        rp_order_id = str(rp_payment.get("order_id") or "")
        rp_amount = int(rp_payment.get("amount") or -1)
        rp_currency = str(rp_payment.get("currency") or "").upper()
        rp_status = str(rp_payment.get("status") or "").lower()
        rp_method = rp_payment.get("method")

        if rp_order_id != order.razorpay_order_id:
            raise AppException(
                "Payment does not belong to this order.",
                code="PAYMENT_ORDER_MISMATCH",
                status_code=400,
            )
        if rp_amount != order.total_paise or rp_currency != order.currency.upper():
            raise AppException(
                "Payment amount does not match the order total.",
                code="AMOUNT_MISMATCH",
                status_code=400,
            )

        if rp_status == "captured":
            self._apply_captured_transition(
                order,
                razorpay_order_id=order.razorpay_order_id,
                razorpay_payment_id=payload.razorpay_payment_id,
                method=rp_method,
                signature_verified=True,
            )
            self.db.commit()
            return VerifyPaymentResponse(
                verified=True,
                captured=True,
                order=_to_status_response(order),
            )

        if rp_status == "authorized":
            self._apply_authorized_transition(
                order,
                razorpay_order_id=order.razorpay_order_id,
                razorpay_payment_id=payload.razorpay_payment_id,
                method=rp_method,
                signature_verified=True,
            )
            self.db.commit()
            return VerifyPaymentResponse(
                verified=True,
                captured=False,
                order=_to_status_response(order),
            )

        self._apply_failed_transition(
            order,
            razorpay_order_id=order.razorpay_order_id,
            razorpay_payment_id=payload.razorpay_payment_id,
            method=rp_method,
            failure_code=rp_payment.get("error_code"),
            failure_reason=rp_payment.get("error_description") or f"Payment status: {rp_status}",
        )
        self.db.commit()
        return VerifyPaymentResponse(
            verified=True,
            captured=False,
            order=_to_status_response(order),
        )

    def get_payment_status(self, order_id: UUID, actor: User) -> PaymentStatusResponse:
        order = self._load_order(order_id, actor)
        return _to_status_response(order)

    def handle_webhook(
        self,
        *,
        raw_body: bytes,
        signature_header: str | None,
        event_id_header: str | None,
    ) -> tuple[str, str]:
        webhook_secret = self.settings.razorpay_webhook_secret
        if not webhook_secret:
            raise AppException(
                "Webhook secret is not configured.",
                code="WEBHOOK_NOT_CONFIGURED",
                status_code=503,
            )
        if not signature_header:
            raise AppException(
                "Missing webhook signature.",
                code="INVALID_WEBHOOK_SIGNATURE",
                status_code=400,
            )

        expected_sig = compute_hmac_sha256_hex(webhook_secret, raw_body)
        if not hmac.compare_digest(expected_sig, signature_header.strip()):
            raise AppException(
                "Invalid webhook signature.",
                code="INVALID_WEBHOOK_SIGNATURE",
                status_code=400,
            )

        import json

        try:
            data: dict[str, Any] = json.loads(raw_body.decode("utf-8"))
        except (ValueError, UnicodeDecodeError) as exc:
            raise AppException(
                "Malformed webhook payload.",
                code="INVALID_WEBHOOK_PAYLOAD",
                status_code=400,
            ) from exc

        payload_hash = hashlib.sha256(raw_body).hexdigest()
        event_id = (event_id_header or "").strip() or payload_hash
        event_type = str(data.get("event") or "unknown")

        payment_entity: dict[str, Any] = (
            data.get("payload", {}).get("payment", {}).get("entity", {}) or {}
        )
        order_entity: dict[str, Any] = (
            data.get("payload", {}).get("order", {}).get("entity", {}) or {}
        )
        refund_entity: dict[str, Any] = (
            data.get("payload", {}).get("refund", {}).get("entity", {}) or {}
        )

        rp_order_id = payment_entity.get("order_id") or order_entity.get("id")
        rp_payment_id = payment_entity.get("id") or refund_entity.get("payment_id")

        # Strict idempotency check before applying any state change.
        existing_evt = self.db.scalar(
            select(PaymentWebhookEvent).where(PaymentWebhookEvent.event_id == event_id)
        )
        if existing_evt is not None:
            return "duplicate_ignored", event_id

        evt_row = PaymentWebhookEvent(
            provider="razorpay",
            event_id=event_id,
            event_type=event_type,
            razorpay_order_id=str(rp_order_id) if rp_order_id else None,
            razorpay_payment_id=str(rp_payment_id) if rp_payment_id else None,
            payload_sha256=payload_hash,
            processing_status="processing",
        )
        self.db.add(evt_row)
        try:
            self.db.flush()
        except IntegrityError:
            self.db.rollback()
            return "duplicate_ignored", event_id

        order: Order | None = None
        if rp_order_id:
            order = self._load_order_by_razorpay_id(str(rp_order_id), for_update=True)

        if order is None and refund_entity.get("payment_id"):
            order = self.db.scalar(
                select(Order)
                .where(Order.razorpay_payment_id == str(refund_entity["payment_id"]))
                .options(selectinload(Order.items))
                .with_for_update()
            )

        if order is None:
            evt_row.processing_status = "ignored_unknown_order"
            evt_row.processed_at = datetime.now(UTC)
            self.db.commit()
            return "ignored_unknown_order", event_id

        if event_type == "payment.captured":
            amount = int(payment_entity.get("amount") or -1)
            currency = str(payment_entity.get("currency") or "").upper()
            if amount != order.total_paise or currency != order.currency.upper():
                evt_row.processing_status = "rejected_amount_mismatch"
                evt_row.processed_at = datetime.now(UTC)
                self.db.commit()
                logger.warning(
                    "Webhook amount mismatch for order %s: expected=%s got=%s",
                    order.order_number,
                    order.total_paise,
                    amount,
                )
                return "rejected_amount_mismatch", event_id
            if rp_payment_id:
                self._apply_captured_transition(
                    order,
                    razorpay_order_id=order.razorpay_order_id or str(rp_order_id),
                    razorpay_payment_id=str(rp_payment_id),
                    method=payment_entity.get("method"),
                    signature_verified=True,
                )
        elif event_type == "order.paid":
            amount_paid = int(order_entity.get("amount_paid") or -1)
            currency = str(order_entity.get("currency") or order.currency).upper()
            if amount_paid >= order.total_paise and currency == order.currency.upper():
                pay_id = str(rp_payment_id or order.razorpay_payment_id or "")
                if pay_id:
                    self._apply_captured_transition(
                        order,
                        razorpay_order_id=order.razorpay_order_id or str(rp_order_id),
                        razorpay_payment_id=pay_id,
                        method=payment_entity.get("method"),
                        signature_verified=True,
                    )
        elif event_type == "payment.authorized":
            if rp_payment_id:
                self._apply_authorized_transition(
                    order,
                    razorpay_order_id=order.razorpay_order_id or str(rp_order_id),
                    razorpay_payment_id=str(rp_payment_id),
                    method=payment_entity.get("method"),
                    signature_verified=True,
                )
        elif event_type == "payment.failed":
            self._apply_failed_transition(
                order,
                razorpay_order_id=order.razorpay_order_id or str(rp_order_id),
                razorpay_payment_id=str(rp_payment_id) if rp_payment_id else None,
                method=payment_entity.get("method"),
                failure_code=payment_entity.get("error_code"),
                failure_reason=payment_entity.get("error_description"),
            )
        elif event_type == "refund.processed":
            self._apply_refunded_transition(
                order,
                razorpay_order_id=order.razorpay_order_id or str(rp_order_id or ""),
                razorpay_payment_id=str(rp_payment_id) if rp_payment_id else None,
            )

        evt_row.processing_status = "processed"
        evt_row.processed_at = datetime.now(UTC)
        self.db.commit()
        return "processed", event_id
