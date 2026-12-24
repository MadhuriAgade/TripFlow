import hmac
import os
import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from mysql.connector import Error as MySQLError
from pydantic import BaseModel

from backend.db import get_db_connection
from backend.security import (
    SESSION_COOKIE_NAME,
    SESSION_DURATION_SECONDS,
    create_session_token,
    get_optional_session,
    hash_password,
    is_secure_cookie,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

PHONE_PATTERN = re.compile(r"^[0-9]{10}$")


class RegisterRequest(BaseModel):
    name: str
    phone: str
    password: str
    confirm_password: str


class LoginRequest(BaseModel):
    phone: str
    password: str
    account_type: Literal["user", "admin"] = "user"


def _set_no_cache_headers(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    response.headers["Pragma"] = "no-cache"


def _set_session_cookie(response: Response, request: Request, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=is_secure_cookie(request),
        max_age=SESSION_DURATION_SECONDS,
        path="/",
    )


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_user(payload: RegisterRequest, response: Response):
    """Register a new standard user account with Argon2 password hashing."""
    _set_no_cache_headers(response)
    name = " ".join(payload.name.split())
    phone = payload.phone.strip()
    password = payload.password
    confirm_password = payload.confirm_password

    if len(name) < 2 or len(name) > 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Full name must be between 2 and 100 characters.",
        )
    if not PHONE_PATTERN.match(phone):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid 10-digit phone number.",
        )
    if password.strip() == "" or len(password) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 6 characters long.",
        )
    if len(password) > 128:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be 128 characters or fewer.",
        )
    if password != confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match.",
        )

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT User_ID FROM `USER` WHERE Phone_Number = %s",
            (phone,),
        )
        existing = cursor.fetchone()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This phone number is already registered.",
            )

        password_hash = hash_password(password)
        cursor.execute(
            "INSERT INTO `USER` (Name, Phone_Number, Password_Hash) VALUES (%s, %s, %s)",
            (name, phone, password_hash),
        )
        conn.commit()
        user_id = cursor.lastrowid
    except HTTPException:
        if conn is not None:
            conn.rollback()
        raise
    except RuntimeError as exc:
        if conn is not None:
            conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database configuration is not set up yet.",
        ) from exc
    except MySQLError as exc:
        if conn is not None:
            conn.rollback()
        if getattr(exc, "errno", None) == 1062:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This phone number is already registered.",
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to complete registration right now.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()

    return {
        "message": "Registration successful. Please login to continue.",
        "user": {
            "user_id": user_id,
            "name": name,
            "phone": phone,
        },
    }


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response):
    """Common login endpoint supporting User (MySQL) and Admin (.env) accounts."""
    _set_no_cache_headers(response)
    phone = payload.phone.strip()
    password = payload.password

    if not PHONE_PATTERN.match(phone):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid 10-digit phone number.",
        )
    if password.strip() == "":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password is required.",
        )
    if len(password) > 128:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be 128 characters or fewer.",
        )

    # Admin login via .env credentials (never exposed to frontend)
    if payload.account_type == "admin":
        admin_phone = os.getenv("ADMIN_PHONE", "").strip()
        admin_hash = os.getenv("ADMIN_PASSWORD_HASH", "").strip()

        if (
            not admin_phone
            or not admin_hash
            or admin_phone.startswith("replace_with_")
            or admin_hash.startswith("replace_with_")
            or not admin_hash.startswith("$argon2")
        ):
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Admin account is not configured on the server.",
            )

        phone_matches = hmac.compare_digest(phone, admin_phone)
        password_matches = verify_password(password, admin_hash)

        if not (phone_matches and password_matches):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid admin phone number or password.",
            )

        try:
            token = create_session_token(
                {
                    "role": "admin",
                    "sub": "admin",
                    "name": "Administrator",
                    "phone": admin_phone,
                }
            )
        except RuntimeError:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Server session configuration error.",
            )

        _set_session_cookie(response, request, token)
        return {
            "message": "Admin login successful.",
            "role": "admin",
            "name": "Administrator",
            "redirect_url": "admin.html",
        }
# Automatically detect Admin credentials even if User login is selected.
    admin_phone = os.getenv("ADMIN_PHONE", "").strip()
    admin_hash = os.getenv("ADMIN_PASSWORD_HASH", "").strip()

    if (
        admin_phone
        and admin_hash.startswith("$argon2")
        and not admin_phone.startswith("replace_with_")
        and not admin_hash.startswith("replace_with_")
        and hmac.compare_digest(phone, admin_phone)
        and verify_password(password, admin_hash)
    ):
        try:
            token = create_session_token(
                {
                    "role": "admin",
                    "sub": "admin",
                    "name": "Administrator",
                    "phone": admin_phone,
                }
            )
        except RuntimeError:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Server session configuration error.",
            )

        _set_session_cookie(response, request, token)
        return {
            "message": "Admin login successful.",
            "role": "admin",
            "name": "Administrator",
            "redirect_url": "admin.html",
        }

    # Standard User login via MySQL USER table
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT User_ID, Name, Phone_Number, Password_Hash FROM `USER` WHERE Phone_Number = %s",
            (phone,),
        )
        user = cursor.fetchone()
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database configuration is not set up yet.",
        ) from exc
    except MySQLError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to verify account right now.",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()

    if not user or not verify_password(password, user["Password_Hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid phone number or password.",
        )

    try:
        token = create_session_token(
            {
                "role": "user",
                "sub": str(user["User_ID"]),
                "user_id": user["User_ID"],
                "name": user["Name"],
                "phone": user["Phone_Number"],
            }
        )
    except RuntimeError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Server session configuration error.",
        )

    _set_session_cookie(response, request, token)
    return {
        "message": "Login successful.",
        "role": "user",
        "user_id": user["User_ID"],
        "name": user["Name"],
        "redirect_url": "planner.html",
    }


@router.post("/logout")
def logout(request: Request, response: Response):
    """Clear the signed session cookie using matching security attributes."""
    _set_no_cache_headers(response)
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        samesite="lax",
        secure=is_secure_cookie(request),
        httponly=True,
    )
    return {"message": "Logged out successfully."}


@router.get("/me")
def get_current_auth_status(request: Request, response: Response):
    """Return current session verification status without exposing sensitive fields."""
    _set_no_cache_headers(response)
    session = get_optional_session(request)
    if not session:
        return {"authenticated": False, "role": None}

    return {
        "authenticated": True,
        "role": session.get("role"),
        "user_id": session.get("user_id"),
        "name": session.get("name"),
        "phone": session.get("phone"),
    }
