from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.db.session import check_database_connection
from app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Liveness check")
def health_live() -> HealthResponse:
    settings = get_settings()
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        environment=settings.environment,
    )


@router.get(
    "/health/ready", response_model=HealthResponse, summary="Readiness check (includes database)"
)
def health_ready():
    settings = get_settings()
    try:
        check_database_connection()
        return HealthResponse(
            status="ok",
            service=settings.app_name,
            environment=settings.environment,
            database="connected",
        )
    except Exception:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=HealthResponse(
                status="degraded",
                service=settings.app_name,
                environment=settings.environment,
                database="unavailable",
            ).model_dump(),
        )
