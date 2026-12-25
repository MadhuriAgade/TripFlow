import json
import logging
import math
from datetime import datetime
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from mysql.connector import Error as MySQLError
from pydantic import BaseModel, StrictInt, field_validator

from backend.db import get_db_connection
from backend.security import require_user

router = APIRouter(prefix="/api/trips", tags=["Trips"])
logger = logging.getLogger("tripflow.trips")

SETTINGS_PATH = Path(__file__).resolve().parent.parent / "settings.json"


class TripStopInput(BaseModel):
    Place_ID: StrictInt
    Distance_From_Previous_Stop: float = 0.0

    @field_validator("Distance_From_Previous_Stop", mode="before")
    @classmethod
    def reject_boolean_distance(cls, value):
        if isinstance(value, bool):
            raise ValueError("Stop distance must be a number, not a boolean.")
        return value


class TripCreateRequest(BaseModel):
    Starting_Location: str
    Total_Distance_Km: float
    Estimated_Time: str
    stops: List[TripStopInput]

    @field_validator("Total_Distance_Km", mode="before")
    @classmethod
    def reject_boolean_total_distance(cls, value):
        if isinstance(value, bool):
            raise ValueError("Total distance must be a number, not a boolean.")
        return value


class AppRatingRequest(BaseModel):
    rating: StrictInt


def _read_max_distance_km() -> int:
    if not SETTINGS_PATH.exists():
        return 500
    try:
        with SETTINGS_PATH.open("r", encoding="utf-8") as file:
            data = json.load(file)
        value = data.get("max_distance_km", 500)
        return int(value) if isinstance(value, int) and not isinstance(value, bool) and value > 0 else 500
    except Exception:
        return 500


def _format_timestamp(value):
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def _raise_safe_trip_db_error(exc: Exception, action_label: str) -> None:
    logger.exception("Database error while attempting to %s: %s", action_label, exc)
    if isinstance(exc, RuntimeError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database configuration is not set up on the server.",
        ) from exc

    errno = getattr(exc, "errno", None)
    if errno in (1054, 1146):
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=(
                f"Unable to {action_label}: database schema is missing required v2 "
                "columns or tables. Apply database/migrate_v2.sql to your tripflow database."
            ),
        ) from exc
    if errno == 1452:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unable to {action_label}: invalid user or destination reference.",
        ) from exc
    if errno in (1264, 1406):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unable to {action_label}: submitted text or distance exceeds the column limit.",
        ) from exc
    if errno in (1045, 1049, 2002, 2003):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to connect to the TripFlow database right now.",
        ) from exc

    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail=f"Unable to {action_label} right now.",
    ) from exc


def _serialize_stop(row: dict) -> dict:
    lat_val = row.get("Latitude")
    lng_val = row.get("Longitude")
    dist_val = row.get("Distance_From_Previous_Stop", 0.0)
    return {
        "Trip_Place_ID": row.get("Trip_Place_ID"),
        "Trip_ID": row["Trip_ID"],
        "Place_ID": row["Place_ID"],
        "Place_Name": row.get("Place_Name", ""),
        "Place_Type": row.get("Place_Type", ""),
        "Address": row.get("Address", ""),
        "Latitude": float(lat_val) if lat_val is not None else None,
        "Longitude": float(lng_val) if lng_val is not None else None,
        "Stop_Order": row["Stop_Order"],
        "Visit_Order": row["Stop_Order"],
        "Distance_From_Previous_Stop": float(dist_val) if dist_val is not None else 0.0,
        "Stop_Status": row.get("Stop_Status", "Pending"),
        "Arrived_At": _format_timestamp(row.get("Arrived_At")),
    }


def _serialize_trip(trip_row: dict, stop_rows: list) -> dict:
    stops = [_serialize_stop(stop) for stop in stop_rows]
    next_pending = next((s for s in stops if s["Stop_Status"] != "Arrived"), None)
    arrived_count = sum(1 for s in stops if s["Stop_Status"] == "Arrived")
    pending_count = len(stops) - arrived_count
    trip_status = trip_row.get("Trip_Status", "Upcoming")
    raw_rating = trip_row.get("App_Rating")

    return {
        "Trip_ID": trip_row["Trip_ID"],
        "User_ID": trip_row["User_ID"],
        "Starting_Location": trip_row["Starting_Location"],
        "Trip_Status": trip_status,
        "Total_Distance_Km": float(trip_row["Total_Distance_Km"]),
        "Estimated_Time": trip_row["Estimated_Time"],
        "Created_At": _format_timestamp(trip_row.get("Created_At")),
        "Completed_At": _format_timestamp(trip_row.get("Completed_At")),
        "App_Rating": int(raw_rating) if raw_rating is not None else None,
        "Rated_At": _format_timestamp(trip_row.get("Rated_At")),
        "stops": stops,
        "total_stops": len(stops),
        "arrived_stops": arrived_count,
        "pending_stops": pending_count,
        "next_pending_stop": next_pending,
        "can_complete": trip_status == "In_Progress" and len(stops) > 0 and pending_count == 0,
    }


def _fetch_trip_and_verify_owner(cursor, trip_id: int, user_id: int) -> dict:
    cursor.execute(
        "SELECT Trip_ID, User_ID, Starting_Location, Trip_Status, Total_Distance_Km, "
        "Estimated_Time, Created_At, Completed_At, App_Rating, Rated_At "
        "FROM TRIP WHERE Trip_ID = %s",
        (trip_id,),
    )
    trip_row = cursor.fetchone()
    if not trip_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found.",
        )
    if trip_row["User_ID"] != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this trip.",
        )
    return trip_row


def _fetch_trip_stops(cursor, trip_id: int) -> list:
    cursor.execute(
        "SELECT tp.Trip_Place_ID, tp.Trip_ID, tp.Place_ID, tp.Stop_Order, "
        "tp.Distance_From_Previous_Stop, tp.Stop_Status, tp.Arrived_At, "
        "p.Place_Name, p.Place_Type, p.Address, p.Latitude, p.Longitude "
        "FROM TRIP_PLACE tp "
        "INNER JOIN PLACE p ON p.Place_ID = tp.Place_ID "
        "WHERE tp.Trip_ID = %s "
        "ORDER BY tp.Stop_Order ASC",
        (trip_id,),
    )
    return cursor.fetchall()


@router.post("", status_code=status.HTTP_201_CREATED)
def create_trip(payload: TripCreateRequest, session: dict = Depends(require_user)):
    """Save a confirmed trip and its ordered destinations in a database transaction."""
    starting_location = payload.Starting_Location.strip()
    estimated_time = payload.Estimated_Time.strip()
    total_distance = payload.Total_Distance_Km

    if len(starting_location) < 2 or len(starting_location) > 255:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Starting location must be between 2 and 255 characters.",
        )
    if len(estimated_time) < 1 or len(estimated_time) > 50:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Estimated travel time is required (up to 50 characters).",
        )
    if not math.isfinite(total_distance) or total_distance <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Total route distance must be greater than 0 km.",
        )

    max_distance_km = _read_max_distance_km()
    if total_distance > max_distance_km:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Total distance ({round(total_distance, 2)} km) exceeds the "
                f"maximum allowed limit of {max_distance_km} km."
            ),
        )

    if not payload.stops:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least one destination before confirming a trip.",
        )

    seen_ids = set()
    cleaned_stops = []
    for stop in payload.stops:
        if stop.Place_ID <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="All destination IDs must be positive integers.",
            )
        if stop.Place_ID in seen_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Duplicate destination Place_ID {stop.Place_ID} is not allowed in the same trip.",
            )
        if not math.isfinite(stop.Distance_From_Previous_Stop) or stop.Distance_From_Previous_Stop < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Segment distances must be 0 or greater.",
            )
        seen_ids.add(stop.Place_ID)
        cleaned_stops.append(
            (stop.Place_ID, round(float(stop.Distance_From_Previous_Stop), 2))
        )

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        place_ids = [item[0] for item in cleaned_stops]
        placeholders = ", ".join(["%s"] * len(place_ids))
        cursor.execute(
            f"SELECT Place_ID FROM PLACE WHERE Place_ID IN ({placeholders})",
            tuple(place_ids),
        )
        found_ids = {row["Place_ID"] for row in cursor.fetchall()}
        missing_ids = [str(pid) for pid in place_ids if pid not in found_ids]
        if missing_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown destination IDs: {', '.join(missing_ids)}.",
            )

        if not getattr(conn, "in_transaction", False):
            conn.start_transaction()
        cursor.execute(
            "INSERT INTO TRIP (User_ID, Starting_Location, Trip_Status, Total_Distance_Km, Estimated_Time) "
            "VALUES (%s, %s, 'Upcoming', %s, %s)",
            (
                session["user_id"],
                starting_location,
                round(float(total_distance), 2),
                estimated_time,
            ),
        )
        trip_id = cursor.lastrowid

        for stop_order, (place_id, leg_distance) in enumerate(cleaned_stops, start=1):
            cursor.execute(
                "INSERT INTO TRIP_PLACE "
                "(Trip_ID, Place_ID, Stop_Order, Distance_From_Previous_Stop, Stop_Status) "
                "VALUES (%s, %s, %s, %s, 'Pending')",
                (trip_id, place_id, stop_order, leg_distance),
            )

        conn.commit()

        trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])
        stop_rows = _fetch_trip_stops(cursor, trip_id)
    except HTTPException:
        if conn:
            conn.rollback()
        raise
    except (RuntimeError, MySQLError) as exc:
        if conn:
            conn.rollback()
        _raise_safe_trip_db_error(exc, "save trip")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {
        "message": "Trip confirmed and saved successfully.",
        "trip": _serialize_trip(trip_row, stop_rows),
    }


@router.get("")
def list_user_trips(session: dict = Depends(require_user)):
    """Return the authenticated user's upcoming, active, and completed trips."""
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT Trip_ID, User_ID, Starting_Location, Trip_Status, Total_Distance_Km, "
            "Estimated_Time, Created_At, Completed_At, App_Rating, Rated_At "
            "FROM TRIP WHERE User_ID = %s ORDER BY Trip_ID DESC",
            (session["user_id"],),
        )
        trip_rows = cursor.fetchall()

        stops_by_trip = {}
        if trip_rows:
            trip_ids = [row["Trip_ID"] for row in trip_rows]
            placeholders = ", ".join(["%s"] * len(trip_ids))
            cursor.execute(
                f"SELECT tp.Trip_Place_ID, tp.Trip_ID, tp.Place_ID, tp.Stop_Order, "
                f"tp.Distance_From_Previous_Stop, tp.Stop_Status, tp.Arrived_At, "
                f"p.Place_Name, p.Place_Type, p.Address, p.Latitude, p.Longitude "
                f"FROM TRIP_PLACE tp "
                f"INNER JOIN PLACE p ON p.Place_ID = tp.Place_ID "
                f"WHERE tp.Trip_ID IN ({placeholders}) "
                f"ORDER BY tp.Trip_ID DESC, tp.Stop_Order ASC",
                tuple(trip_ids),
            )
            for stop_row in cursor.fetchall():
                stops_by_trip.setdefault(stop_row["Trip_ID"], []).append(stop_row)
    except (RuntimeError, MySQLError) as exc:
        _raise_safe_trip_db_error(exc, "load trips")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    serialized = [
        _serialize_trip(trip_row, stops_by_trip.get(trip_row["Trip_ID"], []))
        for trip_row in trip_rows
    ]
    upcoming = [t for t in serialized if t["Trip_Status"] == "Upcoming"]
    active = [t for t in serialized if t["Trip_Status"] == "In_Progress"]
    completed = [t for t in serialized if t["Trip_Status"] == "Completed"]

    return {
        "upcoming": upcoming,
        "active": active,
        "completed": completed,
        "resume_trip": active[0] if active else None,
        "trips": serialized,
    }


@router.get("/{trip_id}")
def get_trip_details(trip_id: int, session: dict = Depends(require_user)):
    """Return full details and resume state for a single trip owned by the user."""
    if trip_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID.",
        )

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])
        stop_rows = _fetch_trip_stops(cursor, trip_id)
    except HTTPException:
        raise
    except (RuntimeError, MySQLError) as exc:
        _raise_safe_trip_db_error(exc, "load trip")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {"trip": _serialize_trip(trip_row, stop_rows)}


@router.put("/{trip_id}/start")
def start_trip(trip_id: int, session: dict = Depends(require_user)):
    """Transition an Upcoming saved trip to In_Progress (or resume if already In_Progress)."""
    if trip_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID.",
        )

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])

        if trip_row["Trip_Status"] == "Completed":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This trip has already been completed.",
            )

        max_distance_km = _read_max_distance_km()
        if float(trip_row["Total_Distance_Km"]) > max_distance_km:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Cannot start trip: route distance ({float(trip_row['Total_Distance_Km'])} km) "
                    f"exceeds current maximum distance ({max_distance_km} km)."
                ),
            )

        stop_rows = _fetch_trip_stops(cursor, trip_id)
        if not stop_rows:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot start a trip that has no destinations.",
            )

        if trip_row["Trip_Status"] == "Upcoming":
            cursor.execute(
                "UPDATE TRIP SET Trip_Status = 'In_Progress' WHERE Trip_ID = %s AND User_ID = %s",
                (trip_id, session["user_id"]),
            )
            conn.commit()
            trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])
            stop_rows = _fetch_trip_stops(cursor, trip_id)
    except HTTPException:
        if conn:
            conn.rollback()
        raise
    except (RuntimeError, MySQLError) as exc:
        if conn:
            conn.rollback()
        _raise_safe_trip_db_error(exc, "start trip")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {
        "message": "Trip is now in progress.",
        "active_trip_url": f"active-trip.html?trip_id={trip_id}",
        "trip": _serialize_trip(trip_row, stop_rows),
    }


@router.put("/{trip_id}/stops/{place_id}/arrive")
def mark_stop_arrived(
    trip_id: int, place_id: int, session: dict = Depends(require_user)
):
    """Mark a destination stop in an active trip as Arrived."""
    if trip_id <= 0 or place_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip or destination ID.",
        )

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])

        if trip_row["Trip_Status"] != "In_Progress":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Start this trip before marking destinations as arrived.",
            )

        cursor.execute(
            "SELECT Trip_Place_ID, Stop_Status "
            "FROM TRIP_PLACE WHERE Trip_ID = %s AND Place_ID = %s",
            (trip_id, place_id),
        )
        stop_row = cursor.fetchone()
        if not stop_row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Destination is not part of this trip.",
            )

        if stop_row["Stop_Status"] != "Arrived":
            cursor.execute(
                "UPDATE TRIP_PLACE "
                "SET Stop_Status = 'Arrived', Arrived_At = CURRENT_TIMESTAMP "
                "WHERE Trip_ID = %s AND Place_ID = %s",
                (trip_id, place_id),
            )
            conn.commit()

        trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])
        stop_rows = _fetch_trip_stops(cursor, trip_id)
    except HTTPException:
        if conn:
            conn.rollback()
        raise
    except (RuntimeError, MySQLError) as exc:
        if conn:
            conn.rollback()
        _raise_safe_trip_db_error(exc, "update stop arrival")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {
        "message": "Destination marked as arrived.",
        "trip": _serialize_trip(trip_row, stop_rows),
    }


@router.put("/{trip_id}/complete")
def complete_trip(trip_id: int, session: dict = Depends(require_user)):
    """Mark an In_Progress trip as Completed once all destinations are Arrived."""
    if trip_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID.",
        )

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])

        if trip_row["Trip_Status"] == "Completed":
            stop_rows = _fetch_trip_stops(cursor, trip_id)
            return {
                "message": "Thank You for Visiting with TripFlow!",
                "trip": _serialize_trip(trip_row, stop_rows),
            }

        if trip_row["Trip_Status"] != "In_Progress":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only an active In_Progress trip can be completed.",
            )

        stop_rows = _fetch_trip_stops(cursor, trip_id)
        if not stop_rows:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot complete a trip with no destinations.",
            )
        pending = [s for s in stop_rows if s.get("Stop_Status") != "Arrived"]
        if pending:
            pending_names = ", ".join(str(s.get("Place_Name") or s.get("Place_ID")) for s in pending)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Cannot complete trip: {len(pending)} destination(s) still pending "
                    f"({pending_names}). Mark all stops Arrived first."
                ),
            )

        cursor.execute(
            "UPDATE TRIP SET Trip_Status = 'Completed', Completed_At = CURRENT_TIMESTAMP "
            "WHERE Trip_ID = %s AND User_ID = %s",
            (trip_id, session["user_id"]),
        )
        conn.commit()

        trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])
        stop_rows = _fetch_trip_stops(cursor, trip_id)
    except HTTPException:
        if conn:
            conn.rollback()
        raise
    except (RuntimeError, MySQLError) as exc:
        if conn:
            conn.rollback()
        _raise_safe_trip_db_error(exc, "complete trip")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {
        "message": "Thank You for Visiting with TripFlow!",
        "trip": _serialize_trip(trip_row, stop_rows),
    }


@router.post("/{trip_id}/rate")
def submit_app_rating(
    trip_id: int, payload: AppRatingRequest, session: dict = Depends(require_user)
):
    """Store a 1-5 star TripFlow app rating for a completed trip (one rating per trip)."""
    if trip_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID.",
        )
    if isinstance(payload.rating, bool) or payload.rating < 1 or payload.rating > 5:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please choose a valid rating between 1 and 5 stars.",
        )

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])

        if trip_row["Trip_Status"] != "Completed":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please complete this trip before submitting an app rating.",
            )

        if trip_row.get("App_Rating") is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You have already submitted an app rating for this trip.",
            )

        cursor.execute(
            "UPDATE TRIP "
            "SET App_Rating = %s, Rated_At = CURRENT_TIMESTAMP "
            "WHERE Trip_ID = %s AND User_ID = %s AND App_Rating IS NULL",
            (payload.rating, trip_id, session["user_id"]),
        )
        conn.commit()

        trip_row = _fetch_trip_and_verify_owner(cursor, trip_id, session["user_id"])
        stop_rows = _fetch_trip_stops(cursor, trip_id)
    except HTTPException:
        if conn:
            conn.rollback()
        raise
    except (RuntimeError, MySQLError) as exc:
        if conn:
            conn.rollback()
        _raise_safe_trip_db_error(exc, "submit app rating")
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()

    return {
        "message": "Thank You for Rating TripFlow!",
        "trip": _serialize_trip(trip_row, stop_rows),
    }
