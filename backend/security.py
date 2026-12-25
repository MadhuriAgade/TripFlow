import base64
import hashlib
import hmac
import json
import os
import time
from pathlib import Path
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, Request, status

from backend.db import get_db_connection

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(dotenv_path=PROJECT_ROOT / ".env", interpolate=False)

SESSION_COOKIE_NAME = "tripflow_session"
SESSION_DURATION_SECONDS = 7200  # 2 hours

_password_hasher = PasswordHasher()


def hash_password(plain_password: str) -> str:
    """Hash a plain-text password using Argon2."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plain-text password against an Argon2 hash."""
    if not plain_password or not password_hash:
        return False
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def get_session_secret() -> str:
    """Read SESSION_SECRET from environment without any hardcoded fallback."""
    secret = os.getenv("SESSION_SECRET", "").strip()
    if not secret:
        raise RuntimeError("SESSION_SECRET environment variable is not configured.")
    return secret


def is_secure_cookie(request: Request) -> bool:
    """Determine cookie Secure flag for local HTTP dev vs HTTPS production."""
    env_flag = os.getenv("COOKIE_SECURE", "").strip().lower()
    if env_flag == "true":
        return True
    if env_flag == "false":
        return False
    return request.url.scheme == "https"


def _b64url_encode(raw_bytes: bytes) -> str:
    return base64.urlsafe_b64encode(raw_bytes).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode(encoded + padding)


def create_session_token(
    payload: dict, expires_in_seconds: int = SESSION_DURATION_SECONDS
) -> str:
    """Create an HMAC-SHA256 signed session token with an expiration timestamp."""
    secret = get_session_secret()
    token_data = dict(payload)
    token_data["exp"] = int(time.time()) + expires_in_seconds

    data_bytes = json.dumps(token_data, separators=(",", ":"), sort_keys=True).encode(
        "utf-8"
    )
    data_b64 = _b64url_encode(data_bytes)

    signature = hmac.new(
        secret.encode("utf-8"), data_b64.encode("ascii"), hashlib.sha256
    ).digest()
    sig_b64 = _b64url_encode(signature)
    return f"{data_b64}.{sig_b64}"


def verify_session_token(token: Optional[str]) -> Optional[dict]:
    """Verify HMAC-SHA256 signature and expiration of a session token."""
    if not token or "." not in token:
        return None

    secret = get_session_secret()
    try:
        data_b64, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(
            secret.encode("utf-8"), data_b64.encode("ascii"), hashlib.sha256
        ).digest()
        provided_sig = _b64url_decode(sig_b64)

        if not hmac.compare_digest(expected_sig, provided_sig):
            return None

        payload = json.loads(_b64url_decode(data_b64).decode("utf-8"))
        exp = payload.get("exp")
        if not isinstance(exp, (int, float)) or time.time() >= exp:
            return None

        return payload
    except Exception:
        return None


def get_optional_session(request: Request) -> Optional[dict]:
    """Return verified session payload from cookie if present and valid."""
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        return None
    try:
        return verify_session_token(token)
    except RuntimeError:
        return None


def get_current_session(request: Request) -> dict:
    """Require a valid, non-expired session cookie."""
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    try:
        session = verify_session_token(token)
    except RuntimeError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Server session configuration error.",
        )

    if session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session is invalid or has expired. Please login again.",
        )
    return session


def require_user(session: dict = Depends(get_current_session)) -> dict:
    """Allow access only to authenticated normal users."""
    if session.get("role") != "user":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User access required.",
        )
    return session


def get_admin_env_credentials() -> tuple[str, str]:
    """Return configured bootstrap (ADMIN_PHONE, ADMIN_PASSWORD_HASH) if valid, else ('', '')."""
    admin_phone = (os.getenv("ADMIN_PHONE") or "").strip()
    admin_hash = (os.getenv("ADMIN_PASSWORD_HASH") or "").strip()
    if (
        not admin_phone
        or not admin_hash
        or admin_phone.startswith("replace_with_")
        or admin_hash.startswith("replace_with_")
        or not admin_hash.startswith("$argon2")
    ):
        return "", ""
    return admin_phone, admin_hash


def require_admin(session: dict = Depends(get_current_session)) -> dict:
    """Verify administrator session signature, expiry, role claim, and server-side identity."""
    if session.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )

    auth_source = session.get("auth_source")
    user_id = session.get("user_id")

    if auth_source == "db" or (isinstance(user_id, int) and not isinstance(user_id, bool) and user_id > 0):
        conn = None
        cursor = None
        try:
            conn = get_db_connection()
            cursor = conn.cursor(dictionary=True)
            cursor.execute(
                "SELECT User_ID, Role FROM `USER` WHERE User_ID = %s",
                (user_id,),
            )
            row = cursor.fetchone()
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Unable to verify administrator identity right now.",
            ) from exc
        finally:
            if cursor is not None:
                cursor.close()
            if conn is not None:
                conn.close()

        if not row or str(row.get("Role") or "") != "Admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Administrator role verification failed.",
            )
        return session

    # Bootstrap administrator configured in server .env
    admin_phone, admin_hash = get_admin_env_credentials()
    session_phone = str(session.get("phone") or "").strip()
    if (
        not admin_phone
        or not admin_hash
        or session.get("sub") != "admin"
        or not session_phone
        or not hmac.compare_digest(session_phone, admin_phone)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator identity could not be verified on the server.",
        )
    return session
