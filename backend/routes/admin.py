import json
import math
import re
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from mysql.connector import Error as MySQLError
from pydantic import BaseModel, StrictInt, field_validator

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


class AdminPlaceRequest(BaseModel):
    Place_Name: str
    Place_Type: str
    Address: str
    Latitude: Optional[float] = None
    Longitude: Optional[float] = None

    @field_validator("Latitude", "Longitude", mode="before")
    @classmethod
    def reject_boolean_coordinate(cls, value):
        if isinstance(value, bool):
            raise ValueError("Coordinate must be a valid number, not a boolean.")
        return value


def _serialize_admin_place(row: dict) -> dict:
    lat_val = row.get("Latitude")
    lng_val = row.get("Longitude")
    return {
        "Place_ID": row["Place_ID"],
        "Place_Name": row["Place_Name"],
        "Place_Type": row["Place_Type"],
        "Address": row["Address"],
        "Latitude": float(lat_val) if lat_val is not None else None,
        "Longitude": float(lng_val) if lng_val is not None else None,
    }


def _validate_place_payload(payload: AdminPlaceRequest) -> tuple:
    place_name = payload.Place_Name.strip()
    place_type = payload.Place_Type.strip()
    address = payload.Address.strip()
    lat = payload.Latitude
    lng = payload.Longitude

    if len(place_name) < 2 or len(place_name) > 150:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Place name must be between 2 and 150 characters.",
        )
    if place_type not in ("Tourist", "Religious"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Place type must be either Tourist or Religious.",
        )
    if len(address) < 5 or len(address) > 255:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Address must be between 5 and 255 characters.",
        )
    if (lat is None) != (lng is None):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide both Latitude and Longitude, or leave both empty.",
        )
    if lat is not None and lng is not None:
        if not math.isfinite(lat) or not (-90.0 <= lat <= 90.0):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Latitude must be between -90 and 90.",
            )
        if not math.isfinite(lng) or not (-180.0 <= lng <= 180.0):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Longitude must be between -180 and 180.",
            )
        lat = round(float(lat), 7)
        lng = round(float(lng), 7)

    return place_name, place_type, address, lat, lng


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
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT COUNT(*) AS count FROM `USER`")
        total_users = cursor.fetchone()["count"]

        cursor.execute("SELECT COUNT(*) AS count FROM PLACE")
        total_places = cursor.fetchone()["count"]

        cursor.execute("SELECT COUNT(*) AS count FROM TRIP")
        total_trips = cursor.fetchone()["count"]
    except (RuntimeError, MySQLError) as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {exc}",
        ) from exc
    finally:
        if cursor:
            cursor.close()
        if conn:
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
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT User_ID, Name, Phone_Number FROM `USER` ORDER BY User_ID ASC"
        )
        users = cursor.fetchall()
    except (RuntimeError, MySQLError) as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {exc}",
        ) from exc
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {"users": users}


@router.get("/places")
def list_places_for_admin(session: dict = Depends(require_admin)):
    """Return available PLACE rows so admin can configure destinations and featured trip."""
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT Place_ID, Place_Name, Place_Type, Address, Latitude, Longitude FROM PLACE ORDER BY Place_ID ASC"
        )
        rows = cursor.fetchall()
    except (RuntimeError, MySQLError) as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {exc}",
        ) from exc
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {"places": [_serialize_admin_place(row) for row in rows]}


@router.post("/places", status_code=status.HTTP_201_CREATED)
def create_place(payload: AdminPlaceRequest, session: dict = Depends(require_admin)):
    """Create a new destination in the PLACE table."""
    place_name, place_type, address, lat, lng = _validate_place_payload(payload)

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT Place_ID FROM PLACE WHERE LOWER(Place_Name) = LOWER(%s)",
            (place_name,),
        )
        if cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A destination with this name already exists.",
            )

        cursor.execute(
            "INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude) "
            "VALUES (%s, %s, %s, %s, %s)",
            (place_name, place_type, address, lat, lng),
        )
        new_id = cursor.lastrowid
        conn.commit()

        cursor.execute(
            "SELECT Place_ID, Place_Name, Place_Type, Address, Latitude, Longitude "
            "FROM PLACE WHERE Place_ID = %s",
            (new_id,),
        )
        created_row = cursor.fetchone()
    except HTTPException:
        if conn:
            conn.rollback()
        raise
    except (RuntimeError, MySQLError) as exc:
        if conn:
            conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {exc}",
        ) from exc
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    place_payload = (
        _serialize_admin_place(created_row)
        if created_row
        else {
            "Place_ID": new_id,
            "Place_Name": place_name,
            "Place_Type": place_type,
            "Address": address,
            "Latitude": lat,
            "Longitude": lng,
        }
    )
    return {
        "message": "Destination added successfully.",
        "place": place_payload,
    }


@router.put("/places/{place_id}")
def update_place(
    place_id: int, payload: AdminPlaceRequest, session: dict = Depends(require_admin)
):
    """Update an existing destination in the PLACE table."""
    if place_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid destination ID.",
        )

    place_name, place_type, address, lat, lng = _validate_place_payload(payload)

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT Place_ID FROM PLACE WHERE Place_ID = %s",
            (place_id,),
        )
        if not cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Destination not found.",
            )

        cursor.execute(
            "SELECT Place_ID FROM PLACE WHERE LOWER(Place_Name) = LOWER(%s) AND Place_ID != %s",
            (place_name, place_id),
        )
        if cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another destination with this name already exists.",
            )

        cursor.execute(
            "UPDATE PLACE "
            "SET Place_Name = %s, Place_Type = %s, Address = %s, Latitude = %s, Longitude = %s "
            "WHERE Place_ID = %s",
            (place_name, place_type, address, lat, lng, place_id),
        )
        conn.commit()

        cursor.execute(
            "SELECT Place_ID, Place_Name, Place_Type, Address, Latitude, Longitude "
            "FROM PLACE WHERE Place_ID = %s",
            (place_id,),
        )
        updated_row = cursor.fetchone()
    except HTTPException:
        if conn:
            conn.rollback()
        raise
    except (RuntimeError, MySQLError) as exc:
        if conn:
            conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error: {exc}",
        ) from exc
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    place_payload = (
        _serialize_admin_place(updated_row)
        if updated_row
        else {
            "Place_ID": place_id,
            "Place_Name": place_name,
            "Place_Type": place_type,
            "Address": address,
            "Latitude": lat,
            "Longitude": lng,
        }
    )
    return {
        "message": "Destination updated successfully.",
        "place": place_payload,
    }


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
