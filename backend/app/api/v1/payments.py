from uuid import UUID

from fastapi import APIRouter, Depends, Header, Request, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.core.rate_limit import rate_limit_dependency
from app.db.session import get_db
from app.models.user import User
from app.schemas.payment import (
    CreatePaymentOrderRequest,
    CreatePaymentOrderResponse,
    PaymentStatusResponse,
    RecordPaymentFailureRequest,
    VerifyPaymentRequest,
    VerifyPaymentResponse,
    WebhookAckResponse,
)
from app.services.payment_service import PaymentService

router = APIRouter(prefix="/payments", tags=["Payments (Razorpay Test Mode)"])


@router.post(
    "/create-order",
    response_model=CreatePaymentOrderResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(rate_limit_dependency("payments_create", limit=15, window_seconds=60))],
    summary="Create or retry a Razorpay Test Mode order from server-validated cart/order data",
)
def create_payment_order(
    payload: CreatePaymentOrderRequest,
    current_user: User = Depends(get_current_user),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
) -> CreatePaymentOrderResponse:
    return PaymentService(db).create_razorpay_order(
        current_user, payload, idempotency_header=idempotency_key
    )


@router.post(
    "/verify",
    response_model=VerifyPaymentResponse,
    dependencies=[Depends(rate_limit_dependency("payments_verify", limit=20, window_seconds=60))],
    summary="Verify Razorpay payment signature (HMAC SHA256) and confirm capture server-side",
)
def verify_payment(
    payload: VerifyPaymentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VerifyPaymentResponse:
    return PaymentService(db).verify_payment(current_user, payload)


@router.post(
    "/record-failure",
    response_model=PaymentStatusResponse,
    dependencies=[Depends(rate_limit_dependency("payments_failure", limit=20, window_seconds=60))],
    summary="Record a failed checkout payment attempt as a distinct audit entry",
)
def record_payment_failure(
    payload: RecordPaymentFailureRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaymentStatusResponse:
    return PaymentService(db).record_payment_failure(current_user, payload)


@router.post(
    "/webhook",
    response_model=WebhookAckResponse,
    dependencies=[Depends(rate_limit_dependency("payments_webhook", limit=120, window_seconds=60))],
    summary="Receive and verify Razorpay webhook events using raw request body",
)
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str | None = Header(default=None, alias="X-Razorpay-Signature"),
    x_razorpay_event_id: str | None = Header(default=None, alias="X-Razorpay-Event-Id"),
    db: Session = Depends(get_db),
) -> WebhookAckResponse:
    raw_body = await request.body()
    result_status, event_id = PaymentService(db).handle_webhook(
        raw_body=raw_body,
        signature_header=x_razorpay_signature,
        event_id_header=x_razorpay_event_id,
    )
    return WebhookAckResponse(status=result_status, event_id=event_id)


@router.get(
    "/status/{order_id}",
    response_model=PaymentStatusResponse,
    dependencies=[Depends(rate_limit_dependency("payments_status", limit=60, window_seconds=60))],
    summary="Get authoritative payment and fulfilment status for an order",
)
def get_payment_status(
    order_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaymentStatusResponse:
    return PaymentService(db).get_payment_status(order_id, current_user)
