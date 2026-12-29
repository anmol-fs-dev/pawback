from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.user import UserRead, UserUpdate
from app.services.auth_service import AuthService
from app.services.user_service import UserService, build_user_read

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserRead, summary="Get current user profile")
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserRead:
    return build_user_read(db, current_user)


@router.put("/me", response_model=UserRead, summary="Update current user profile")
def update_my_profile(
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserRead:
    updated = UserService(db).update_profile(current_user, payload)
    return build_user_read(db, updated)


@router.post(
    "/me/verify-email", response_model=MessageResponse, summary="Trigger email verification"
)
def request_email_verification(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    AuthService(db).send_email_verification(current_user)
    return MessageResponse(
        message="If your email address is unverified, a verification link has been sent."
    )


@router.post(
    "/me/verify-phone", response_model=MessageResponse, summary="Phone verification status"
)
def request_phone_verification(current_user: User = Depends(get_current_user)) -> MessageResponse:
    return MessageResponse(
        message=(
            "Your phone number is already verified."
            if current_user.phone_verified
            else (
                "SMS OTP verification requires an SMS provider configured in production (Phase 4+)."
            )
        )
    )


@router.delete(
    "/me", response_model=MessageResponse, summary="Request DPDP account deletion/anonymization"
)
def delete_my_account(
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    from app.api.v1.auth import _clear_auth_cookies

    UserService(db).delete_own_account(current_user)
    _clear_auth_cookies(response)
    return MessageResponse(message="Your account has been deleted and personal details anonymized.")
