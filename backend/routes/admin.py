import json
import logging
import math
import re
from datetime import datetime
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from mysql.connector import Error as MySQLError
from pydantic import BaseModel, StrictInt, field_validator

from backend.db import get_db_connection
from backend.security import require_admin

router = APIRouter(prefix="/api/admin", tags=["Admin"])
logger = logging.getLogger("tripflow.admin")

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


def _format_timestamp(value):
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def _read_settings() -> dict:
    if not SETTINGS_PATH.exists():
        return {"max_distance_km": 500}
    try:
        with SETTINGS_PATH.open("r", encoding="utf-8") as file:
            data = json.load(file)
        if not isinstance(data, dict):
            return {"max_distance_km": 500}
        return data
    except (OSError, ValueError):
        return {"max_distance_km": 500}


def _write_settings(data: dict) -> None:
    try:
        with SETTINGS_PATH.open("w", encoding="utf-8") as file:
            json.dump(data, file, indent=2)
            file.write("\n")
    except OSError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to save administrator settings right now.",
        ) from exc


def _raise_safe_db_error(exc: Exception, operation_label: str) -> None:
    logger.exception("Admin DB error during '%s': %s", operation_label, exc)
    if isinstance(exc, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database configuration is not complete on the server.",
        ) from exc

    errno = getattr(exc, "errno", None)
    if errno in (1054, 1146):
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                f"Unable to {operation_label}: database schema is missing required v2 "
                "columns or tables. Apply database/migrate_v2.sql to your tripflow database."
            ),
        ) from exc
    if errno in (1045, 1049, 2002, 2003):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to connect to the TripFlow database right now.",
        ) from exc

    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail=f"Unable to {operation_label} right now.",
    ) from exc


@router.get("/verify")
def verify_admin_access(session: dict = Depends(require_admin)):
    """Explicit server-side proof that the caller holds a verified Admin session."""
    return {
        "authenticated": True,
        "is_admin": True,
        "role": "admin",
        "auth_source": session.get("auth_source") or "env",
        "name": session.get("name", "Administrator"),
        "exp": session.get("exp"),
        "verification": "HMAC-SHA256 signed HttpOnly cookie with server-side admin identity verification",
    }


@router.get("/dashboard")
def get_admin_dashboard(session: dict = Depends(require_admin)):
    """Return summary counts, trip breakdowns, real submitted app ratings, and settings."""
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT COUNT(*) AS count FROM `USER`")
        total_users = cursor.fetchone()["count"]

        cursor.execute("SELECT COUNT(*) AS count FROM PLACE")
        total_places = cursor.fetchone()["count"]

        cursor.execute(
            "SELECT "
            "COUNT(*) AS total_trips, "
            "COALESCE(SUM(CASE WHEN Trip_Status = 'Upcoming' THEN 1 ELSE 0 END), 0) AS upcoming_trips, "
            "COALESCE(SUM(CASE WHEN Trip_Status = 'In_Progress' THEN 1 ELSE 0 END), 0) AS active_trips, "
            "COALESCE(SUM(CASE WHEN Trip_Status = 'Completed' THEN 1 ELSE 0 END), 0) AS completed_trips, "
            "COUNT(App_Rating) AS total_ratings, "
            "AVG(App_Rating) AS average_rating "
            "FROM TRIP"
        )
        trip_summary = cursor.fetchone() or {}

        cursor.execute(
            "SELECT t.Trip_ID, t.Starting_Location, t.Total_Distance_Km, "
            "t.App_Rating, t.Rated_At, u.Name AS User_Name "
            "FROM TRIP t "
            "INNER JOIN `USER` u ON u.User_ID = t.User_ID "
            "WHERE t.App_Rating IS NOT NULL "
            "ORDER BY t.Rated_At DESC, t.Trip_ID DESC"
        )
        rating_rows = cursor.fetchall()

        cursor.execute(
            "SELECT t.Trip_ID, t.Starting_Location, t.Trip_Status, t.Total_Distance_Km, "
            "t.Estimated_Time, t.Created_At, t.Completed_At, t.App_Rating, u.Name AS User_Name "
            "FROM TRIP t "
            "INNER JOIN `USER` u ON u.User_ID = t.User_ID "
            "ORDER BY t.Trip_ID DESC "
            "LIMIT 20"
        )
        recent_trip_rows = cursor.fetchall()
    except (RuntimeError, MySQLError) as exc:
        _raise_safe_db_error(exc, "load dashboard summary")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    total_ratings = int(trip_summary.get("total_ratings") or 0)
    raw_avg = trip_summary.get("average_rating")
    average_rating = (
        round(float(raw_avg), 2) if total_ratings > 0 and raw_avg is not None else None
    )

    submitted_ratings = [
        {
            "Trip_ID": row["Trip_ID"],
            "User_Name": row.get("User_Name") or "TripFlow User",
            "Starting_Location": row.get("Starting_Location") or "",
            "Total_Distance_Km": float(row.get("Total_Distance_Km") or 0.0),
            "App_Rating": int(row["App_Rating"]),
            "Rated_At": _format_timestamp(row.get("Rated_At")),
        }
        for row in rating_rows
    ]

    recent_trips = [
        {
            "Trip_ID": row["Trip_ID"],
            "User_Name": row.get("User_Name") or "TripFlow User",
            "Starting_Location": row.get("Starting_Location") or "",
            "Trip_Status": row.get("Trip_Status") or "Upcoming",
            "Total_Distance_Km": float(row.get("Total_Distance_Km") or 0.0),
            "Estimated_Time": row.get("Estimated_Time") or "",
            "App_Rating": int(row["App_Rating"]) if row.get("App_Rating") is not None else None,
            "Created_At": _format_timestamp(row.get("Created_At")),
            "Completed_At": _format_timestamp(row.get("Completed_At")),
        }
        for row in recent_trip_rows
    ]

    settings = _read_settings()
    return {
        "admin": session.get("name", "Administrator"),
        "total_users": int(total_users or 0),
        "total_places": int(total_places or 0),
        "total_trips": int(trip_summary.get("total_trips") or 0),
        "upcoming_trips": int(trip_summary.get("upcoming_trips") or 0),
        "active_trips": int(trip_summary.get("active_trips") or 0),
        "completed_trips": int(trip_summary.get("completed_trips") or 0),
        "rating_summary": {
            "total_ratings": total_ratings,
            "average_rating": average_rating,
        },
        "submitted_ratings": submitted_ratings,
        "recent_trips": recent_trips,
        "max_distance_km": settings.get("max_distance_km", 500),
        "recommended_trip": settings.get("recommended_trip"),
    }


@router.get("/users")
def list_registered_users(
    q: str = Query(default="", max_length=100),
    session: dict = Depends(require_admin),
):
    """List registered users (with optional search) without exposing Password_Hash."""
    search_term = q.strip()
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        if search_term:
            like_pattern = f"%{search_term}%"
            cursor.execute(
                "SELECT User_ID, Name, Phone_Number, Role FROM `USER` "
                "WHERE Name LIKE %s OR Phone_Number LIKE %s "
                "ORDER BY User_ID ASC",
                (like_pattern, like_pattern),
            )
        else:
            cursor.execute(
                "SELECT User_ID, Name, Phone_Number, Role FROM `USER` ORDER BY User_ID ASC"
            )
        users = cursor.fetchall()
    except (RuntimeError, MySQLError) as exc:
        _raise_safe_db_error(exc, "load registered users")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {"users": users}


@router.get("/places")
def list_places_for_admin(
    q: str = Query(default="", max_length=150),
    place_type: str = Query(default=""),
    session: dict = Depends(require_admin),
):
    """Return PLACE rows (with optional search and category filter) for admin management."""
    search_term = q.strip()
    cleaned_type = place_type.strip()
    if cleaned_type and cleaned_type not in ("Tourist", "Religious"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Place type filter must be Tourist or Religious.",
        )

    conditions = []
    params = []
    if cleaned_type:
        conditions.append("Place_Type = %s")
        params.append(cleaned_type)
    if search_term:
        like_pattern = f"%{search_term}%"
        conditions.append("(Place_Name LIKE %s OR Address LIKE %s)")
        params.extend([like_pattern, like_pattern])

    where_clause = f"WHERE {' AND '.join(conditions)} " if conditions else ""

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            f"SELECT Place_ID, Place_Name, Place_Type, Address, Latitude, Longitude "
            f"FROM PLACE {where_clause}ORDER BY Place_ID ASC",
            tuple(params),
        )
        rows = cursor.fetchall()
    except (RuntimeError, MySQLError) as exc:
        _raise_safe_db_error(exc, "load destinations")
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
        _raise_safe_db_error(exc, "add destination")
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
            "SELECT Place_ID, Place_Name FROM PLACE WHERE Place_ID = %s",
            (place_id,),
        )
        existing_row = cursor.fetchone()
        if not existing_row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Destination not found.",
            )
        previous_name = existing_row.get("Place_Name", "")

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
        _raise_safe_db_error(exc, "update destination")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    # Keep featured recommended trip place_names synchronized if renamed
    if previous_name and previous_name != place_name:
        settings = _read_settings()
        rec_trip = settings.get("recommended_trip")
        if isinstance(rec_trip, dict) and isinstance(rec_trip.get("place_names"), list):
            updated_names = [
                place_name if n.lower() == previous_name.lower() else n
                for n in rec_trip["place_names"]
            ]
            if updated_names != rec_trip["place_names"]:
                rec_trip["place_names"] = updated_names
                _write_settings(settings)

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


@router.delete("/places/{place_id}")
def delete_place(place_id: int, session: dict = Depends(require_admin)):
    """Delete an unused destination from the PLACE table."""
    if place_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid destination ID.",
        )

    settings = _read_settings()
    rec_trip = settings.get("recommended_trip")
    featured_names = {
        str(name).strip().lower()
        for name in (rec_trip.get("place_names") or [])
        if isinstance(rec_trip, dict)
    }

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT Place_ID, Place_Name FROM PLACE WHERE Place_ID = %s",
            (place_id,),
        )
        target_place = cursor.fetchone()
        if not target_place:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Destination not found.",
            )

        if target_place["Place_Name"].strip().lower() in featured_names:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Remove this destination from the Featured Recommended Trip before deleting it.",
            )

        cursor.execute("DELETE FROM PLACE WHERE Place_ID = %s", (place_id,))
        conn.commit()
    except HTTPException:
        if conn:
            conn.rollback()
        raise
    except MySQLError as exc:
        if conn:
            conn.rollback()
        if getattr(exc, "errno", None) == 1451:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete this destination because it is used in one or more saved trips.",
            ) from exc
        _raise_safe_db_error(exc, "delete destination")
    except RuntimeError as exc:
        if conn:
            conn.rollback()
        _raise_safe_db_error(exc, "delete destination")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {
        "message": f"Destination '{target_place['Place_Name']}' deleted successfully.",
        "deleted_place_id": place_id,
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

    if len(title) < 3 or len(title) > 120:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Recommended trip title must be between 3 and 120 characters.",
        )
    if len(subtitle) > 255:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Recommended trip subtitle must be 255 characters or fewer.",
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
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        placeholders = ", ".join(["%s"] * len(cleaned_names))
        cursor.execute(
            f"SELECT Place_Name FROM PLACE WHERE Place_Name IN ({placeholders})",
            tuple(cleaned_names),
        )
        found_rows = cursor.fetchall()
    except (RuntimeError, MySQLError) as exc:
        _raise_safe_db_error(exc, "verify recommended trip destinations")
    finally:
        if cursor:
            cursor.close()
        if conn:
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
