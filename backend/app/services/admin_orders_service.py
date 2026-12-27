import logging
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import ConflictError, NotFoundError
from app.models.audit import AdminAuditLog
from app.models.studio import (
    FulfilmentStatus,
    Order,
    OrderStatus,
    PaymentState,
)
from app.models.user import User
from app.schemas.admin import (
    AdminOrderFulfilmentUpdateRequest,
    AdminOrderItemRead,
    AdminOrderItemSummary,
    AdminOrderPaymentAttempt,
)
from app.services.email_service import EmailService

logger = logging.getLogger("app.admin_orders")

_PRODUCTION_STATES = {
    FulfilmentStatus.PRODUCTION_QUEUE.value,
    FulfilmentStatus.IN_PRODUCTION.value,
    FulfilmentStatus.QUALITY_CHECK.value,
    FulfilmentStatus.READY_TO_DISPATCH.value,
    FulfilmentStatus.DISPATCHED.value,
    FulfilmentStatus.DELIVERED.value,
}

_LEGACY_STATUS_MAP: dict[str, OrderStatus] = {
    FulfilmentStatus.AWAITING_PAYMENT.value: OrderStatus.PAYMENT_PENDING,
    FulfilmentStatus.PRODUCTION_QUEUE.value: OrderStatus.PAID,
    FulfilmentStatus.IN_PRODUCTION.value: OrderStatus.PROCESSING,
    FulfilmentStatus.QUALITY_CHECK.value: OrderStatus.PROCESSING,
    FulfilmentStatus.READY_TO_DISPATCH.value: OrderStatus.PROCESSING,
    FulfilmentStatus.DISPATCHED.value: OrderStatus.SHIPPED,
    FulfilmentStatus.DELIVERED.value: OrderStatus.DELIVERED,
    FulfilmentStatus.CANCELLED.value: OrderStatus.CANCELLED,
}


def _to_admin_order_summary(order: Order, owner: User | None) -> AdminOrderItemSummary:
    return AdminOrderItemSummary(
        id=order.id,
        order_number=order.order_number,
        owner_id=order.owner_id,
        owner_name=owner.full_name if owner else "Unknown",
        owner_email=owner.email if owner else "",
        subtotal_paise=order.subtotal_paise,
        shipping_paise=order.shipping_paise,
        tax_paise=order.tax_paise,
        total_paise=order.total_paise,
        currency=order.currency,
        status=order.status.value,
        payment_status=order.payment_status.value,
        payment_state=order.payment_state,
        fulfilment_status=order.fulfilment_status,
        razorpay_order_id=order.razorpay_order_id,
        razorpay_payment_id=order.razorpay_payment_id,
        paid_at=order.paid_at,
        shipping_address_snapshot=order.shipping_address_snapshot,
        notes=order.notes,
        items=[AdminOrderItemRead.model_validate(i) for i in order.items],
        payments=[AdminOrderPaymentAttempt.model_validate(p) for p in order.payments],
        created_at=order.created_at,
        updated_at=order.updated_at,
    )


class AdminOrdersService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_orders(
        self,
        *,
        search: str | None = None,
        payment_state: str | None = None,
        fulfilment_status: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[AdminOrderItemSummary], int]:
        stmt = select(Order, User).join(User, User.id == Order.owner_id)
        count_stmt = select(func.count(Order.id)).join(User, User.id == Order.owner_id)

        if search and search.strip():
            pattern = f"%{search.strip()}%"
            cond = or_(
                Order.order_number.ilike(pattern),
                Order.razorpay_order_id.ilike(pattern),
                Order.razorpay_payment_id.ilike(pattern),
                User.email.ilike(pattern),
                User.full_name.ilike(pattern),
            )
            stmt = stmt.where(cond)
            count_stmt = count_stmt.where(cond)

        if payment_state:
            stmt = stmt.where(Order.payment_state == payment_state)
            count_stmt = count_stmt.where(Order.payment_state == payment_state)

        if fulfilment_status:
            stmt = stmt.where(Order.fulfilment_status == fulfilment_status)
            count_stmt = count_stmt.where(Order.fulfilment_status == fulfilment_status)

        total = int(self.db.scalar(count_stmt) or 0)
        rows = self.db.execute(
            stmt.options(selectinload(Order.items), selectinload(Order.payments))
            .order_by(Order.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()

        return [_to_admin_order_summary(order, owner) for order, owner in rows], total

    def get_order_detail(self, order_id: UUID) -> AdminOrderItemSummary:
        row = self.db.execute(
            select(Order, User)
            .join(User, User.id == Order.owner_id)
            .where(Order.id == order_id)
            .options(selectinload(Order.items), selectinload(Order.payments))
        ).first()
        if row is None:
            raise NotFoundError("Order not found.", code="ORDER_NOT_FOUND")
        order, owner = row
        return _to_admin_order_summary(order, owner)

    def update_fulfilment(
        self,
        actor: User,
        order_id: UUID,
        payload: AdminOrderFulfilmentUpdateRequest,
        ip_address: str | None = None,
    ) -> AdminOrderItemSummary:
        order = self.db.scalar(
            select(Order)
            .where(Order.id == order_id)
            .options(selectinload(Order.items), selectinload(Order.payments))
            .with_for_update()
        )
        if order is None:
            raise NotFoundError("Order not found.", code="ORDER_NOT_FOUND")

        target = payload.fulfilment_status
        if target in _PRODUCTION_STATES and order.payment_state != PaymentState.CAPTURED.value:
            raise ConflictError(
                "Only verified captured orders can enter or progress through production.",
                code="PAYMENT_NOT_CAPTURED",
            )

        previous = order.fulfilment_status
        order.fulfilment_status = target
        if target in _LEGACY_STATUS_MAP and order.payment_state != PaymentState.REFUNDED.value:
            order.status = _LEGACY_STATUS_MAP[target]

        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="ORDER_FULFILMENT_UPDATED",
                entity_type="order",
                entity_id=str(order.id),
                details={
                    "order_number": order.order_number,
                    "from_status": previous,
                    "to_status": target,
                    "reason": (payload.reason or "").strip() or None,
                },
                ip_address=ip_address,
            )
        )
        self.db.commit()

        owner = self.db.get(User, order.owner_id)
        if previous != target and owner and owner.email:
            try:
                EmailService().send_order_status_email(
                    to_email=owner.email,
                    customer_name=owner.full_name,
                    order_id=str(order.id),
                    order_number=order.order_number,
                    fulfilment_status=target,
                    note=(payload.reason or "").strip() or None,
                )
            except Exception as exc:  # pragma: no cover - defensive notification guard
                logger.warning("Order status email failed for %s: %s", order.order_number, exc)

        return _to_admin_order_summary(order, owner)
