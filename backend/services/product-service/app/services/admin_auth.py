import hashlib
import hmac
import time

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ..config import settings

ADMIN_TOKEN_TTL_SECONDS = 8 * 60 * 60
_bearer_scheme = HTTPBearer(auto_error=False)


def admin_credentials_configured() -> bool:
    return bool(settings.admin_username and settings.admin_password)


def authenticate_admin(username: str, password: str) -> bool:
    if not admin_credentials_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="El acceso de administrador no está configurado en el servidor.",
        )
    username_matches = hmac.compare_digest(
        username.encode("utf-8"),
        (settings.admin_username or "").encode("utf-8"),
    )
    password_matches = hmac.compare_digest(
        password.encode("utf-8"),
        (settings.admin_password or "").encode("utf-8"),
    )
    return username_matches and password_matches


def create_admin_token() -> str:
    expires_at = int(time.time()) + ADMIN_TOKEN_TTL_SECONDS
    payload = f"{settings.admin_username}:{expires_at}"
    signature = hmac.new(
        (settings.admin_password or "").encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"{expires_at}.{signature}"


def _is_valid_admin_token(token: str) -> bool:
    if not admin_credentials_configured():
        return False
    try:
        expires_at_text, provided_signature = token.split(".", maxsplit=1)
        expires_at = int(expires_at_text)
    except (ValueError, TypeError):
        return False
    if expires_at <= int(time.time()):
        return False

    payload = f"{settings.admin_username}:{expires_at}"
    expected_signature = hmac.new(
        (settings.admin_password or "").encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(
        provided_signature.encode("utf-8"),
        expected_signature.encode("utf-8"),
    )


def require_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> None:
    if not admin_credentials_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="El acceso de administrador no está configurado en el servidor.",
        )
    if credentials is None or not _is_valid_admin_token(credentials.credentials):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="La sesión de administrador no es válida o ha vencido.",
            headers={"WWW-Authenticate": "Bearer"},
        )
