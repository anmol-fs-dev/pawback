from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "Pawback API"
    environment: Literal["development", "staging", "production", "test"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    frontend_url: str = "http://localhost:5173"
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Database
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/pawback"
    test_database_url: str | None = None
    test_db_schema: str = "pawback_test"
    # Object Storage (supabase | local)
    storage_provider: Literal["supabase", "local"] = "local"
    supabase_url: str | None = None
    supabase_publishable_key: str | None = None
    supabase_secret_key: str | None = None
    supabase_storage_bucket: str = "pet-photos"
    local_storage_dir: str = "storage"
    max_photo_size_mb: int = 5

    # Security
    secret_key: str = "dev-only-insecure-secret-change-in-production-min-32-chars"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    password_reset_expire_minutes: int = 30
    email_verification_expire_hours: int = 24
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None
    refresh_cookie_name: str = "pawback_refresh"
    csrf_cookie_name: str = "pawback_csrf"
    csrf_header_name: str = "X-CSRF-Token"

    # Commerce / Manufacturing Defaults
    default_shipping_paise: int = 4900
    free_shipping_threshold_paise: int = 59900
    tax_rate_bps: int = 0
    manufacturing_lead_time_text: str = (
        "Made to order in 2–4 business days after artwork verification."
    )

    # Razorpay Payment Gateway (Test Mode only)
    razorpay_key_id: str | None = None
    razorpay_key_secret: str | None = None
    razorpay_webhook_secret: str | None = None
    razorpay_mode: Literal["test"] = "test"
    razorpay_api_base_url: str = "https://api.razorpay.com/v1"

    # Brute-force & rate limiting
    max_failed_login_attempts: int = 5
    account_lockout_minutes: int = 15
    auth_rate_limit_per_minute: int = 20

    # Email
    email_provider: Literal["console", "smtp"] = "console"
    email_from: str = "noreply@pawback.in"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_use_tls: bool = True

    # Optional dev/bootstrap admin seed
    seed_admin_email: str | None = None
    seed_admin_password: str | None = None
    seed_admin_name: str = "Platform Admin"
    seed_admin_phone: str = "+919876543210"

    @field_validator(
        "cookie_domain",
        "smtp_host",
        "smtp_username",
        "smtp_password",
        "supabase_url",
        "supabase_publishable_key",
        "supabase_secret_key",
        "test_database_url",
        "razorpay_key_id",
        "razorpay_key_secret",
        "razorpay_webhook_secret",
        mode="before",
    )
    @classmethod
    def empty_str_to_none(cls, v: object) -> object:
        if isinstance(v, str) and not v.strip():
            return None
        return v

    @field_validator("razorpay_key_id", mode="after")
    @classmethod
    def enforce_razorpay_test_key(cls, v: str | None) -> str | None:
        if v and v.startswith("rzp_live_"):
            raise ValueError(
                "Live Razorpay keys are forbidden. Use Test Mode keys (rzp_test_...) only."
            )
        return v

    @field_validator("database_url", "test_database_url", mode="after")
    @classmethod
    def normalize_postgres_driver(cls, v: str | None) -> str | None:
        if not v:
            return v
        if v.startswith("postgres://"):
            return "postgresql+psycopg://" + v[len("postgres://") :]
        if v.startswith("postgresql://"):
            return "postgresql+psycopg://" + v[len("postgresql://") :]
        return v

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.is_production and (
        "dev-only" in settings.secret_key
        or "CHANGE_ME" in settings.secret_key
        or len(settings.secret_key) < 32
    ):
        raise RuntimeError(
            "SECRET_KEY must be set to a strong 32+ character random value in production."
        )
    return settings
