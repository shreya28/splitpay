"""App settings, loaded from environment variables (or backend/.env in development)."""

import secrets
import warnings
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "development"
    database_url: str = "postgresql+psycopg://localhost/splitpay"
    jwt_secret: str = ""
    jwt_expiry_days: int = 7
    cors_origins: str = "http://localhost:3000"
    # Auth endpoints: max attempts per client IP per minute.
    auth_rate_limit_per_minute: int = 10
    # Behind a proxy (Vercel), take the client IP from X-Forwarded-For. Only enable behind a proxy you trust.
    trust_proxy_headers: bool = False
    # Serverless: don't keep idle connections; let the database's own pooler (e.g. Neon) handle pooling.
    db_null_pool: bool = False

    @property
    def is_production(self) -> bool:
        return self.env.lower() == "production"

    @property
    def sqlalchemy_url(self) -> str:
        """Hosted Postgres gives 'postgres://' or 'postgresql://' URLs; use the psycopg 3 driver."""
        url = self.database_url
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.is_production:
        if len(settings.jwt_secret) < 32:
            raise RuntimeError("JWT_SECRET must be set to at least 32 characters in production.")
    elif not settings.jwt_secret:
        warnings.warn(
            "JWT_SECRET is not set; using a random secret. Sessions will end when the server restarts.",
            stacklevel=2,
        )
        settings.jwt_secret = secrets.token_urlsafe(48)
    return settings
