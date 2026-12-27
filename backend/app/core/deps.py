from collections.abc import Callable
from uuid import UUID

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.user import User, UserRole
from app.repositories.user_repo import UserRepository

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Authentication required.", code="TOKEN_MISSING")

    try:
        payload = decode_access_token(credentials.credentials)
        user_id = UUID(str(payload["sub"]))
    except jwt.ExpiredSignatureError as exc:
        raise UnauthorizedError("Access token expired.", code="TOKEN_EXPIRED") from exc
    except (jwt.InvalidTokenError, ValueError, KeyError) as exc:
        raise UnauthorizedError("Invalid authentication token.", code="TOKEN_INVALID") from exc

    user = UserRepository(db).get_by_id(user_id)
    if user is None or user.deleted_at is not None:
        raise UnauthorizedError("Account no longer exists.", code="ACCOUNT_UNAVAILABLE")
    if not user.is_active:
        raise ForbiddenError("Account has been suspended.", code="ACCOUNT_SUSPENDED")
    return user


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    allowed = set(allowed_roles)

    def _checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed:
            raise ForbiddenError(
                "You do not have permission to access this resource.", code="INSUFFICIENT_ROLE"
            )
        return current_user

    return _checker
