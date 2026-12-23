import json
import re
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, StrictInt

from backend.db import get_db_connection
from backend.security import require_admin

router = APIRouter(prefix="/api/admin", tags=["Admin"])

SETTINGS_PATH = Path(__file__).resolve().parent.parent / "settings.json"


class MaxDistanceUpdateRequest(BaseModel):
    max_distance_km: StrictInt


class RecommendedTripUpdateRequest(BaseModel):
    title: str
    subtitle: str = ""
    place_names: List[str]


def _slugify_trip_id(title: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return slug or "featured-trip"


def _read_settings() -> dict:
    if not SETTINGS_PATH.exists():
        return {"max_distance_km": 500}
    with SETTINGS_PATH.open("r", encoding="utf-8") as file:
        return json.load(file)


def _write_settings(data: dict) -> None:
    with SETTINGS_PATH.open("w", encoding="utf-8") as file:
        json.dump(data, file, indent=2)
        file.write("\n")


@router.get("/dashboard")
def get_admin_dashboard(session: dict = Depends(require_admin)):
    """Return summary counts and current settings for authenticated admin."""
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT COUNT(*) AS count FROM `USER`")
        total_users = cursor.fetchone()["count"]

        cursor.execute("SELECT COUNT(*) AS count FROM PLACE")
        total_places = cursor.fetchone()["count"]

        cursor.execute("SELECT COUNT(*) AS count FROM TRIP")
        total_trips = cursor.fetchone()["count"]
    finally:
        cursor.close()
        conn.close()

    settings = _read_settings()
    return {
        "admin": session.get("name", "Administrator"),
        "total_users": total_users,
        "total_places": total_places,
        "total_trips": total_trips,
        "max_distance_km": settings.get("max_distance_km", 500),
        "recommended_trip": settings.get("recommended_trip"),
    }


@router.get("/users")
def list_registered_users(session: dict = Depends(require_admin)):
    """List registered users without exposing Password_Hash."""
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT User_ID, Name, Phone_Number FROM `USER` ORDER BY User_ID ASC"
        )
        users = cursor.fetchall()
    finally:
        cursor.close()
        conn.close()

    return {"users": users}


@router.get("/places")
def list_places_for_admin(session: dict = Depends(require_admin)):
    """Return available PLACE rows so admin can configure the featured trip."""
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT Place_ID, Place_Name, Place_Type, Address FROM PLACE ORDER BY Place_ID ASC"
        )
        places = cursor.fetchall()
    finally:
        cursor.close()
        conn.close()

    return {"places": places}


@router.put("/max-distance")
def update_max_distance(
    payload: MaxDistanceUpdateRequest, session: dict = Depends(require_admin)
):
    """Update maximum permitted route distance in backend/settings.json."""
    if (
        isinstance(payload.max_distance_km, bool)
        or not isinstance(payload.max_distance_km, int)
        or payload.max_distance_km <= 0
        or payload.max_distance_km > 20000
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum distance must be between 1 and 20,000 km.",
        )

    settings = _read_settings()
    settings["max_distance_km"] = payload.max_distance_km
    _write_settings(settings)

    return {
        "message": "Maximum distance updated successfully.",
        "max_distance_km": settings["max_distance_km"],
    }


@router.put("/recommended-trip")
def update_recommended_trip(
    payload: RecommendedTripUpdateRequest, session: dict = Depends(require_admin)
):
    """Update the featured recommended trip in backend/settings.json."""
    title = payload.title.strip()
    subtitle = payload.subtitle.strip()
    cleaned_names = [name.strip() for name in payload.place_names if name.strip()]

    if len(title) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Recommended trip title must be at least 3 characters.",
        )
    if not cleaned_names:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least one destination for the recommended trip.",
        )
    if len(set(name.lower() for name in cleaned_names)) != len(cleaned_names):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Recommended trip cannot contain duplicate destinations.",
        )

    # Verify all place names exist in the PLACE table
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        placeholders = ", ".join(["%s"] * len(cleaned_names))
        cursor.execute(
            f"SELECT Place_Name FROM PLACE WHERE Place_Name IN ({placeholders})",
            tuple(cleaned_names),
        )
        found_rows = cursor.fetchall()
    finally:
        cursor.close()
        conn.close()

    found_lookup = {row["Place_Name"].lower(): row["Place_Name"] for row in found_rows}
    missing = [name for name in cleaned_names if name.lower() not in found_lookup]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown places not found in database: {', '.join(missing)}",
        )

    canonical_names = [found_lookup[name.lower()] for name in cleaned_names]
    settings = _read_settings()
    settings["recommended_trip"] = {
        "id": _slugify_trip_id(title),
        "title": title,
        "subtitle": subtitle,
        "place_names": canonical_names,
    }
    _write_settings(settings)

    return {
        "message": "Featured recommended trip updated successfully.",
        "recommended_trip": settings["recommended_trip"],
    }
