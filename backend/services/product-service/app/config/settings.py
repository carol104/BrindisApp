from dataclasses import dataclass
import json
import os


DEFAULT_DATABASE_URL = "postgresql://postgres:postgres_password@localhost:5435/miapp_db"
DEFAULT_CORS_ORIGINS = ("http://localhost:5173", "http://localhost:81")


def _normalize_database_url(raw_url: str) -> str:
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://") :]
    return url


def _normalize_origin(origin: str) -> str:
    return origin.strip().rstrip("/")


def _parse_cors_origins(raw_origins: str | None) -> list[str]:
    if not raw_origins or not raw_origins.strip():
        return list(DEFAULT_CORS_ORIGINS)

    cleaned = raw_origins.strip()
    if cleaned.startswith("["):
        try:
            parsed = json.loads(cleaned)
            if isinstance(parsed, list):
                origins = [
                    _normalize_origin(str(item))
                    for item in parsed
                    if _normalize_origin(str(item))
                ]
                return origins or list(DEFAULT_CORS_ORIGINS)
        except json.JSONDecodeError:
            pass

    origins = [
        _normalize_origin(origin)
        for origin in cleaned.split(",")
        if _normalize_origin(origin)
    ]
    return origins or list(DEFAULT_CORS_ORIGINS)


@dataclass(frozen=True)
class Settings:
    database_url: str
    cors_origins: list[str]
    app_title: str = "AppWhisky - Product Service API"
    app_version: str = "1.0.0"

    @classmethod
    def from_env(cls) -> "Settings":
        raw_db_url = os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)
        raw_cors = os.getenv("CORS_ORIGINS")
        return cls(
            database_url=_normalize_database_url(raw_db_url),
            cors_origins=_parse_cors_origins(raw_cors),
        )


settings = Settings.from_env()
