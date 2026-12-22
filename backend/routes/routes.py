import json
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from mysql.connector import Error as MySQLError
from pydantic import BaseModel, StrictInt

from backend.db import get_db_connection
from backend.security import require_user

router = APIRouter(prefix="/api/routes", tags=["Routes"])

SETTINGS_PATH = Path(__file__).resolve().parent.parent / "settings.json"
GOOGLE_DIRECTIONS_URL = "https://maps.googleapis.com/maps/api/directions/json"
GOOGLE_ROUTES_V2_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"

MANACHE_5_CANONICAL_ORDER = [
    "Kasba Ganpati",
    "Tambdi Jogeshwari Ganpati",
    "Guruji Talim Ganpati",
    "Tulshibaug Ganpati",
    "Kesariwada Ganpati",
]


class RouteCalculateRequest(BaseModel):
    starting_location: str
    place_ids: List[StrictInt]
    preserve_order: bool = False


def _read_settings() -> dict:
    default_settings = {"max_distance_km": 500, "recommended_trip": None}
    if not SETTINGS_PATH.exists():
        return default_settings
    try:
        with SETTINGS_PATH.open("r", encoding="utf-8") as file:
            data = json.load(file)
        if not isinstance(data, dict):
            return default_settings
        raw_limit = data.get("max_distance_km", 500)
        limit = (
            raw_limit
            if isinstance(raw_limit, int)
            and not isinstance(raw_limit, bool)
            and raw_limit > 0
            else 500
        )
        return {
            "max_distance_km": limit,
            "recommended_trip": data.get("recommended_trip"),
        }
    except (OSError, ValueError):
        return default_settings


PLACEHOLDER_KEYS = {
    "your_google_maps_api_key",
    "your_browser_restricted_google_maps_js_key",
    "your_google_maps_demo_key",
    "replace_with_google_maps_api_key",
    "replace_with_google_maps_browser_key",
    "replace_with_google_maps_demo_key",
}


def _get_google_maps_demo_key() -> str:
    raw_key = (os.getenv("GOOGLE_MAPS_DEMO_KEY") or "").strip()
    if not raw_key or raw_key in PLACEHOLDER_KEYS:
        return ""
    return raw_key


def _get_google_maps_api_key() -> str:
    raw_key = (os.getenv("GOOGLE_MAPS_API_KEY") or "").strip()
    if raw_key and raw_key not in PLACEHOLDER_KEYS:
        return raw_key
    return _get_google_maps_demo_key()


def _get_google_maps_browser_key() -> tuple[str, bool]:
    raw_key = (os.getenv("GOOGLE_MAPS_BROWSER_KEY") or "").strip()
    if raw_key and raw_key not in PLACEHOLDER_KEYS:
        return raw_key, False
    demo_key = _get_google_maps_demo_key()
    if demo_key:
        return demo_key, True
    return "", False


def _format_duration_minutes(total_minutes: int) -> str:
    minutes_int = max(0, int(total_minutes))
    if minutes_int < 60:
        return f"{minutes_int} mins"
    hours = minutes_int // 60
    rem_mins = minutes_int % 60
    hour_label = "hr" if hours == 1 else "hrs"
    if rem_mins == 0:
        return f"{hours} {hour_label}"
    return f"{hours} {hour_label} {rem_mins} mins"


def _format_place_location(place: dict) -> str:
    lat = place.get("Latitude")
    lng = place.get("Longitude")
    if lat is not None and lng is not None:
        return f"{float(lat)},{float(lng)}"
    address = str(place.get("Address") or "").strip()
    if address:
        return address
    return str(place.get("Place_Name") or "").strip()


def _manache_5_reference_names(settings: dict) -> List[str]:
    rec = settings.get("recommended_trip")
    if isinstance(rec, dict):
        title = str(rec.get("title") or "").lower()
        names = rec.get("place_names")
        if "manache 5" in title and isinstance(names, list) and len(names) >= 2:
            cleaned = [str(n).strip() for n in names if str(n).strip()]
            if cleaned:
                return cleaned
    return MANACHE_5_CANONICAL_ORDER


def _apply_manache_5_rule(
    places: List[dict], settings: dict
) -> tuple[List[dict], bool]:
    """Enforce traditional visiting order when the selected stops are Manache 5 Ganpati."""
    canonical = _manache_5_reference_names(settings)
    canonical_lower = [name.lower() for name in canonical]
    selected_lower = [str(p["Place_Name"]).strip().lower() for p in places]

    if len(places) >= 2 and set(selected_lower) == set(canonical_lower):
        order_index = {name: idx for idx, name in enumerate(canonical_lower)}
        sorted_places = sorted(
            places,
            key=lambda p: order_index[str(p["Place_Name"]).strip().lower()],
        )
        return sorted_places, True

    return places, False


def _parse_routes_v2_duration_seconds(raw_duration: str) -> int:
    text = str(raw_duration or "").strip()
    if text.endswith("s"):
        text = text[:-1]
    try:
        return max(0, round(float(text)))
    except ValueError:
        return 0


def _to_routes_v2_waypoint(location_str: str) -> dict:
    parts = [p.strip() for p in str(location_str).split(",")]
    if len(parts) == 2:
        try:
            lat = float(parts[0])
            lng = float(parts[1])
            if -90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0:
                return {"location": {"latLng": {"latitude": lat, "longitude": lng}}}
        except ValueError:
            pass
    return {"address": str(location_str)}


def _fetch_google_routes_v2(
    origin: str,
    destination: str,
    waypoints: List[str],
    optimize_waypoints: bool,
    api_key: str,
) -> dict:
    """Query Google Maps Routes API v2 (computeRoutes), supported by Maps Demo Key."""
    payload = {
        "origin": _to_routes_v2_waypoint(origin),
        "destination": _to_routes_v2_waypoint(destination),
        "travelMode": "DRIVE",
    }
    if waypoints:
        payload["intermediates"] = [_to_routes_v2_waypoint(w) for w in waypoints]
        if optimize_waypoints and len(waypoints) > 1:
            payload["optimizeWaypointOrder"] = True

    field_mask = ",".join(
        [
            "routes.distanceMeters",
            "routes.duration",
            "routes.polyline.encodedPolyline",
            "routes.optimizedIntermediateWaypointIndex",
            "routes.legs.distanceMeters",
            "routes.legs.duration",
            "routes.legs.startLocation.latLng",
            "routes.legs.endLocation.latLng",
        ]
    )

    body_bytes = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        GOOGLE_ROUTES_V2_URL,
        data=body_bytes,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": field_mask,
        },
    )

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            raw_body = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        err_msg = ""
        try:
            err_json = json.loads(exc.read().decode("utf-8"))
            err_msg = str((err_json.get("error") or {}).get("message") or "").strip()
            if api_key and api_key in err_msg:
                err_msg = err_msg.replace(api_key, "[REDACTED]")
        except Exception:
            err_msg = ""
        if exc.code in (401, 403, 429):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=(
                    f"Google Routes API error (HTTP {exc.code}). "
                    "Verify your Maps Demo Key or API key quota/restrictions."
                ),
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST if exc.code == 400 else status.HTTP_502_BAD_GATEWAY,
            detail=f"Google Routes API request failed (HTTP {exc.code})."
            + (f" {err_msg}" if err_msg else ""),
        ) from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach Google Maps Routes API service.",
        ) from exc

    try:
        data = json.loads(raw_body)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Invalid JSON response received from Google Routes API.",
        ) from exc

    routes_list = data.get("routes") or []
    if not routes_list:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google Routes API could not find a driving route for the selected places.",
        )

    route = routes_list[0]
    normalized_legs = []
    for leg in route.get("legs") or []:
        start_ll = (leg.get("startLocation") or {}).get("latLng") or {}
        end_ll = (leg.get("endLocation") or {}).get("latLng") or {}
        normalized_leg = {
            "distance": {"value": int(leg.get("distanceMeters") or 0)},
            "duration": {"value": _parse_routes_v2_duration_seconds(leg.get("duration"))},
        }
        if "latitude" in start_ll and "longitude" in start_ll:
            normalized_leg["start_location"] = {
                "lat": float(start_ll["latitude"]),
                "lng": float(start_ll["longitude"]),
            }
        if "latitude" in end_ll and "longitude" in end_ll:
            normalized_leg["end_location"] = {
                "lat": float(end_ll["latitude"]),
                "lng": float(end_ll["longitude"]),
            }
        normalized_legs.append(normalized_leg)

    encoded_poly = (route.get("polyline") or {}).get("encodedPolyline")
    return {
        "waypoint_order": route.get("optimizedIntermediateWaypointIndex") or [],
        "overview_polyline": {"points": encoded_poly} if encoded_poly else {},
        "legs": normalized_legs,
    }


def _fetch_google_directions(
    origin: str,
    destination: str,
    waypoints: List[str],
    optimize_waypoints: bool,
    api_key: str,
    prefer_routes_v2: bool = False,
) -> dict:
    """Query Google Maps Routes API v2 (for Demo Keys) or Directions REST API."""
    if prefer_routes_v2:
        return _fetch_google_routes_v2(
            origin=origin,
            destination=destination,
            waypoints=waypoints,
            optimize_waypoints=optimize_waypoints,
            api_key=api_key,
        )
    params = {
        "origin": origin,
        "destination": destination,
        "mode": "driving",
        "key": api_key,
    }
    if waypoints:
        prefix = "optimize:true|" if optimize_waypoints else ""
        params["waypoints"] = prefix + "|".join(waypoints)

    url = f"{GOOGLE_DIRECTIONS_URL}?{urllib.parse.urlencode(params)}"
    request = urllib.request.Request(url, method="GET")

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            http_status = getattr(response, "status", 200)
            raw_body = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Google Maps service returned HTTP {exc.code}.",
        ) from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach Google Maps routing service.",
        ) from exc

    if http_status != 200:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Google Maps service returned unexpected HTTP {http_status}.",
        )

    try:
        data = json.loads(raw_body)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Invalid JSON response received from Google Maps.",
        ) from exc

    google_status = data.get("status", "UNKNOWN_ERROR")
    if google_status != "OK":
        safe_msg = str(data.get("error_message") or "").strip()
        if api_key and api_key in safe_msg:
            safe_msg = safe_msg.replace(api_key, "[REDACTED]")
        if google_status in ("REQUEST_DENIED", "OVER_DAILY_LIMIT", "OVER_QUERY_LIMIT"):
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Google Maps API error ({google_status}). Check API key configuration and billing.",
            )
        detail_msg = (
            f"Google Maps could not find a route ({google_status})."
            + (f" {safe_msg}" if safe_msg else "")
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=detail_msg,
        )

    routes = data.get("routes") or []
    if not routes:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Google Maps returned no routes for the selected destinations.",
        )

    return routes[0]


def _order_stops_from_directions(
    places: List[dict],
    waypoint_order: list,
    optimize_applied: bool,
) -> List[dict]:
    """Map intermediate waypoint indices cleanly so every stop appears exactly once."""
    if len(places) <= 1:
        return list(places)

    intermediate_places = places[:-1]
    final_place = places[-1]

    is_valid_permutation = (
        optimize_applied
        and isinstance(waypoint_order, list)
        and len(waypoint_order) == len(intermediate_places)
        and all(
            isinstance(idx, int)
            and not isinstance(idx, bool)
            and 0 <= idx < len(intermediate_places)
            for idx in waypoint_order
        )
        and len(set(waypoint_order)) == len(intermediate_places)
    )

    if is_valid_permutation:
        ordered_intermediates = [intermediate_places[idx] for idx in waypoint_order]
    else:
        ordered_intermediates = list(intermediate_places)

    return ordered_intermediates + [final_place]


@router.get("/map-config")
def get_browser_map_config():
    """Return optional browser-restricted Maps JS key or Demo Key without exposing server keys."""
    browser_key, is_demo = _get_google_maps_browser_key()
    if not browser_key:
        return {"enabled": False, "mode": "unconfigured", "browser_api_key": None}
    return {
        "enabled": True,
        "mode": "demo-key" if is_demo else "browser-key",
        "browser_api_key": browser_key,
    }


@router.post("/calculate")
def calculate_route(
    payload: RouteCalculateRequest, session: dict = Depends(require_user)
):
    """Calculate genuine driving distance, ETA, and stop order via Google Maps API."""
    starting_location = payload.starting_location.strip()
    if len(starting_location) < 2 or len(starting_location) > 255:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Starting location must be between 2 and 255 characters.",
        )

    if not payload.place_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least one destination before calculating a route.",
        )

    seen_ids = set()
    for pid in payload.place_ids:
        if pid <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="All destination IDs must be positive integers.",
            )
        if pid in seen_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Duplicate destination ID {pid} is not allowed.",
            )
        seen_ids.add(pid)

    api_key = _get_google_maps_api_key()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Maps API key is not configured on the server.",
        )

    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        placeholders = ", ".join(["%s"] * len(payload.place_ids))
        cursor.execute(
            f"SELECT Place_ID, Place_Name, Place_Type, Address, Latitude, Longitude "
            f"FROM PLACE WHERE Place_ID IN ({placeholders})",
            tuple(payload.place_ids),
        )
        rows = cursor.fetchall()
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database configuration error: {exc}",
        ) from exc
    except MySQLError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error while loading destinations: {exc}",
        ) from exc
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()

    places_by_id = {row["Place_ID"]: row for row in rows}
    missing_ids = [str(pid) for pid in payload.place_ids if pid not in places_by_id]
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown destination IDs: {', '.join(missing_ids)}.",
        )

    settings = _read_settings()
    input_places = [places_by_id[pid] for pid in payload.place_ids]
    working_places, is_manache_5 = _apply_manache_5_rule(input_places, settings)
    effective_preserve_order = bool(payload.preserve_order or is_manache_5)

    intermediate_locs = [_format_place_location(p) for p in working_places[:-1]]
    destination_loc = _format_place_location(working_places[-1])
    optimize_waypoints = (
        not effective_preserve_order and len(intermediate_locs) > 1
    )

    using_demo_key = bool(_get_google_maps_demo_key()) and not (
        (os.getenv("GOOGLE_MAPS_API_KEY") or "").strip()
        and (os.getenv("GOOGLE_MAPS_API_KEY") or "").strip() not in PLACEHOLDER_KEYS
    )

    if using_demo_key:
        directions_route = _fetch_google_routes_v2(
            origin=starting_location,
            destination=destination_loc,
            waypoints=intermediate_locs,
            optimize_waypoints=optimize_waypoints,
            api_key=api_key,
        )
    else:
        try:
            directions_route = _fetch_google_directions(
                origin=starting_location,
                destination=destination_loc,
                waypoints=intermediate_locs,
                optimize_waypoints=optimize_waypoints,
                api_key=api_key,
            )
        except HTTPException as exc:
            if exc.status_code == status.HTTP_502_BAD_GATEWAY and "REQUEST_DENIED" in str(exc.detail):
                try:
                    directions_route = _fetch_google_routes_v2(
                        origin=starting_location,
                        destination=destination_loc,
                        waypoints=intermediate_locs,
                        optimize_waypoints=optimize_waypoints,
                        api_key=api_key,
                    )
                except HTTPException:
                    raise exc
            else:
                raise

    ordered_stops = _order_stops_from_directions(
        working_places,
        directions_route.get("waypoint_order", []),
        optimize_applied=optimize_waypoints,
    )
    legs = directions_route.get("legs") or []
    if len(legs) != len(ordered_stops):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Google Maps route leg count did not match selected destinations.",
        )

    total_meters = 0
    total_seconds = 0
    formatted_stops = []
    previous_label = starting_location

    first_leg_start = (legs[0].get("start_location") or {}) if legs else {}
    start_coordinates = None
    if (
        isinstance(first_leg_start.get("lat"), (int, float))
        and isinstance(first_leg_start.get("lng"), (int, float))
    ):
        start_coordinates = {
            "lat": float(first_leg_start["lat"]),
            "lng": float(first_leg_start["lng"]),
        }

    for idx, (stop, leg) in enumerate(zip(ordered_stops, legs), start=1):
        meters = (leg.get("distance") or {}).get("value", 0)
        seconds = (leg.get("duration") or {}).get("value", 0)
        total_meters += meters
        total_seconds += seconds

        leg_km = round(meters / 1000.0, 2)
        leg_minutes = max(1, round(seconds / 60.0)) if seconds > 0 else 0

        end_loc = leg.get("end_location") or {}
        lat_val = stop.get("Latitude")
        lng_val = stop.get("Longitude")
        if lat_val is None and isinstance(end_loc.get("lat"), (int, float)):
            lat_val = end_loc["lat"]
        if lng_val is None and isinstance(end_loc.get("lng"), (int, float)):
            lng_val = end_loc["lng"]

        formatted_stops.append(
            {
                "Stop_Order": idx,
                "Place_ID": stop["Place_ID"],
                "Place_Name": stop["Place_Name"],
                "Place_Type": stop["Place_Type"],
                "Address": stop["Address"],
                "Latitude": float(lat_val) if lat_val is not None else None,
                "Longitude": float(lng_val) if lng_val is not None else None,
                "from_location": previous_label,
                "distance_km": leg_km,
                "duration_minutes": leg_minutes,
                "estimated_time": _format_duration_minutes(leg_minutes),
            }
        )
        previous_label = stop["Place_Name"]

    total_distance_km = round(total_meters / 1000.0, 2)
    total_duration_minutes = max(1, round(total_seconds / 60.0)) if total_seconds > 0 else 0
    max_distance_km = settings["max_distance_km"]
    overview_polyline = (
        (directions_route.get("overview_polyline") or {}).get("points")
        if isinstance(directions_route.get("overview_polyline"), dict)
        else None
    )

    if total_distance_km > max_distance_km:
        excess_km = round(total_distance_km - max_distance_km, 2)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Calculated route distance ({total_distance_km} km) exceeds the "
                f"administrator maximum limit of {max_distance_km} km by {excess_km} km. "
                "Please remove or modify selected destinations."
            ),
        )

    return {
        "source": "google-maps",
        "starting_location": starting_location,
        "start_coordinates": start_coordinates,
        "overview_polyline": overview_polyline,
        "preserve_order": effective_preserve_order,
        "manache_5_order_preserved": is_manache_5,
        "max_distance_km": max_distance_km,
        "total_distance_km": total_distance_km,
        "total_duration_minutes": total_duration_minutes,
        "estimated_time": _format_duration_minutes(total_duration_minutes),
        "ordered_place_ids": [s["Place_ID"] for s in formatted_stops],
        "ordered_stops": formatted_stops,
    }
