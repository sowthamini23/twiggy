import secrets
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Twiggy + Genie API"
    app_env: str = "development"
    debug: bool = False

    database_url: str = "postgresql+psycopg://postgres@localhost:5432/twiggy_genie"

    jwt_secret_key: str = Field(default_factory=lambda: secrets.token_urlsafe(48))
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440

    enable_eval_endpoint: bool = True

    ai_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    allowed_origins: str = (
        "http://localhost:5173,"
        "http://127.0.0.1:5173,"
        "https://twiggy-7i0yj9c9x-manasasowthamini54-5181s-projects.vercel.app"
    )
    cors_origins: str = ""
    order_step_seconds: int = 15
    confirmation_ttl_minutes: int = 10
    high_value_threshold_inr: float = 2000.0

    dataset_dir: str = str(ROOT_DIR / "dataset" / "twiggy_genie_v1")

    enable_order_simulator: bool = True
    mcp_server_url: str = "https://twiggy-bikn.onrender.com/mcp"

    @property
    def cors_origin_list(self) -> List[str]:
        origins = []
        for value in (self.allowed_origins, self.cors_origins):
            for origin in value.split(","):
                origin = origin.strip().rstrip("/")
                if origin and origin not in origins:
                    origins.append(origin)
        return origins

    @property
    def normalized_database_url(self) -> str:
        url = self.database_url
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+psycopg://", 1)
        if url.startswith("postgresql://") and "+psycopg" not in url:
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url

    @model_validator(mode="after")
    def validate_production_jwt_secret(self) -> "Settings":
        if self.app_env.strip().lower() in {"prod", "production"}:
            secret = self.jwt_secret_key.strip()
            placeholder = secret.lower().startswith(("change-", "your-", "example", "placeholder"))
            if "jwt_secret_key" not in self.model_fields_set or len(secret) < 32 or placeholder:
                raise ValueError(
                    "Production requires an explicitly configured JWT_SECRET_KEY of at least 32 characters."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


def reset_settings_cache() -> None:
    get_settings.cache_clear()
