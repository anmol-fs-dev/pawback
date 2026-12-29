from fastapi import APIRouter, Cookie, Depends, Header, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.exceptions import AppException, error_response
from app.core.rate_limit import get_client_ip, rate_limit_dependency
from app.core.security import generate_opaque_token
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    AuthTokenResponse,
    CsrfResponse,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    VerifyEmailRequest,
)
from app.schemas.common import MessageResponse
from app.schemas.user import UserRead
from app.services.auth_service import AuthService, IssuedAuthSession
from app.services.user_service import build_user_read

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _set_auth_cookies(response: Response, auth_session: IssuedAuthSession) -> None:
    settings = get_settings()
    max_age = settings.refresh_token_expire_days * 24 * 60 * 60
    refresh_cookie_path = f"{settings.api_v1_prefix}/auth"

    response.set_cookie(
        key=settings.refresh_cookie_name,
        value=auth_session.refresh_token,
        max_age=max_age,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=settings.cookie_domain,
        path=refresh_cookie_path,
    )
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=auth_session.csrf_token,
        max_age=max_age,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=settings.cookie_domain,
        path="/",
    )


def _clear_auth_cookies(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.refresh_cookie_name,
        domain=settings.cookie_domain,
        path=f"{settings.api_v1_prefix}/auth",
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
    )
    response.delete_cookie(
        key=settings.csrf_cookie_name,
        domain=settings.cookie_domain,
        path="/",
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
    )


def _to_token_response(issued: IssuedAuthSession) -> AuthTokenResponse:
    return AuthTokenResponse(
        access_token=issued.access_token,
        expires_in=issued.expires_in,
        csrf_token=issued.csrf_token,
        user=UserRead.model_validate(issued.user),
    )


def _auth_rate_limit():
    settings = get_settings()
    return rate_limit_dependency(
        "auth", limit=settings.auth_rate_limit_per_minute, window_seconds=60
    )


@router.get("/csrf", response_model=CsrfResponse, summary="Read or initialize CSRF cookie")
def get_csrf_token(request: Request, response: Response) -> CsrfResponse:
    settings = get_settings()
    existing = request.cookies.get(settings.csrf_cookie_name)
    if existing:
        return CsrfResponse(csrf_token=existing)
    token = generate_opaque_token(24)
    response.set_cookie(
        key=settings.csrf_cookie_name,
        value=token,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=settings.cookie_domain,
        path="/",
    )
    return CsrfResponse(csrf_token=token)


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(_auth_rate_limit())],
    summary="Register a new pet owner account",
)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    issued = AuthService(db).register(
        payload,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )
    _set_auth_cookies(response, issued)
    return _to_token_response(issued)


@router.post(
    "/login",
    response_model=AuthTokenResponse,
    dependencies=[Depends(_auth_rate_limit())],
    summary="Sign in with email and password",
)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    issued = AuthService(db).login(
        payload,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("User-Agent"),
    )
    _set_auth_cookies(response, issued)
    return _to_token_response(issued)


@router.post(
    "/refresh",
    response_model=AuthTokenResponse,
    summary="Rotate refresh cookie and issue a new access token",
)
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    csrf_header: str | None = Header(default=None, alias="X-CSRF-Token"),
    pawback_refresh: str | None = Cookie(default=None),
) -> AuthTokenResponse:
    settings = get_settings()
    raw_refresh = pawback_refresh or request.cookies.get(settings.refresh_cookie_name)
    try:
        issued = AuthService(db).refresh(
            raw_refresh_token=raw_refresh,
            csrf_header=csrf_header,
            ip_address=get_client_ip(request),
            user_agent=request.headers.get("User-Agent"),
        )
    except AppException as exc:
        if exc.code in {
            "REFRESH_INVALID",
            "REFRESH_REUSED",
            "REFRESH_EXPIRED",
            "ACCOUNT_UNAVAILABLE",
        }:
            err_resp = error_response(exc.status_code, exc.code, exc.message, exc.details)
            _clear_auth_cookies(err_resp)
            return err_resp  # type: ignore[return-value]
        raise
    _set_auth_cookies(response, issued)
    return _to_token_response(issued)


@router.post(
    "/logout", response_model=MessageResponse, summary="Revoke session and clear auth cookies"
)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    csrf_header: str | None = Header(default=None, alias="X-CSRF-Token"),
) -> MessageResponse:
    settings = get_settings()
    raw_refresh = request.cookies.get(settings.refresh_cookie_name)
    AuthService(db).logout(raw_refresh_token=raw_refresh, csrf_header=csrf_header)
    _clear_auth_cookies(response)
    return MessageResponse(message="Signed out successfully.")


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    dependencies=[Depends(_auth_rate_limit())],
    summary="Send a password reset email if the account exists",
)
def forgot_password(
    payload: ForgotPasswordRequest, db: Session = Depends(get_db)
) -> MessageResponse:
    AuthService(db).request_password_reset(payload.email)
    return MessageResponse(
        message="If an account matches that email address, a password reset link has been sent."
    )


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    dependencies=[Depends(_auth_rate_limit())],
    summary="Reset password using a valid reset token",
)
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)) -> MessageResponse:
    AuthService(db).reset_password(raw_token=payload.token, new_password=payload.new_password)
    return MessageResponse(
        message="Your password has been reset. Please sign in with your new password."
    )


@router.post(
    "/verify-email",
    response_model=UserRead,
    dependencies=[Depends(_auth_rate_limit())],
    summary="Verify email address using verification token",
)
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)) -> UserRead:
    user = AuthService(db).verify_email(raw_token=payload.token)
    return UserRead.model_validate(user)


@router.post(
    "/resend-verification",
    response_model=MessageResponse,
    dependencies=[Depends(_auth_rate_limit())],
    summary="Resend email verification link to the current user",
)
def resend_verification(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    AuthService(db).send_email_verification(current_user)
    return MessageResponse(
        message="If your email is not yet verified, a verification link has been sent."
    )


@router.get("/me", response_model=UserRead, summary="Get the currently authenticated user")
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserRead:
    return build_user_read(db, current_user)
