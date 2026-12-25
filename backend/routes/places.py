import json
import re
from pathlib import Path

from fastapi import APIRouter, HTTPException, status
from mysql.connector import Error as MySQLError

from backend.db import get_db_connection

router = APIRouter(prefix="/api/places", tags=["Places"])

SETTINGS_PATH = Path(__file__).resolve().parent.parent / "settings.json"
FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend"

# Maps known Place_Name values (lowercased) to existing frontend slugs & local images
KNOWN_PLACE_METADATA = {
    "kasba ganpati": {
        "slug": "kasba-ganpati",
        "image": "assets/images/destinations/kasba-ganpati.jpg",
    },
    "tambdi jogeshwari ganpati": {
        "slug": "tambdi-jogeshwari-ganpati",
        "image": "assets/images/destinations/tambdi-jogeshwari-ganpati.jpg",
    },
    "guruji talim ganpati": {
        "slug": "guruji-talim-ganpati",
        "image": "assets/images/destinations/guruji-talim-ganpati.jpg",
    },
    "tulshibaug ganpati": {
        "slug": "tulshibaug-ganpati",
        "image": "assets/images/destinations/tulshibaug-ganpati.jpg",
    },
    "kesariwada ganpati": {
        "slug": "kesariwada-ganpati",
        "image": "assets/images/destinations/kesariwada-ganpati.jpg",
    },
    "shrimant dagdusheth halwai ganpati": {
        "slug": "dagdusheth-ganpati",
        "image": "assets/images/destinations/dagdusheth-ganpati.jpg",
    },
    "shaniwar wada": {
        "slug": "shaniwar-wada",
        "image": "assets/images/destinations/shaniwar-wada.jpg",
    },
    "aga khan palace": {
        "slug": "aga-khan-palace",
        "image": "assets/images/destinations/aga-khan-palace.jpg",
    },
    "sinhagad fort": {
        "slug": "sinhagad-fort",
        "image": "assets/images/destinations/sinhagad-fort.jpg",
    },
    "saras baug": {
        "slug": "saras-baug",
        "image": "assets/images/destinations/saras-baug.jpg",
    },
    "parvati hill": {
        "slug": "parvati-hill",
        "image": "assets/images/destinations/parvati-hill.jpg",
    },
    "chaturshringi temple": {
        "slug": "chaturshringi-temple",
        "image": "assets/images/destinations/chaturshringi-temple.jpg",
    },
    "pataleshwar cave temple": {
        "slug": "pataleshwar-cave-temple",
        "image": "assets/images/destinations/pataleshwar-cave-temple.jpg",
    },
    "shirdi": {
        "slug": "shirdi-temple",
        "image": "assets/images/shirdi-temple.jpg",
    },
    "shirdi sai baba temple": {
        "slug": "shirdi-temple",
        "image": "assets/images/shirdi-temple.jpg",
    },
    "trimbakeshwar temple": {
        "slug": "trimbakeshwar-temple",
        "image": "assets/images/destinations/trimbakeshwar-temple.jpg",
    },
    "ajanta caves": {
        "slug": "ajanta-caves",
        "image": "assets/images/ajanta-caves.jpg",
    },
    "ellora caves": {
        "slug": "ellora-caves",
        "image": "assets/images/ellora-caves.jpg",
    },
    "mahabaleshwar": {
        "slug": "mahabaleshwar",
        "image": "assets/images/mahabaleshwar.jpg",
    },
    "lonavala": {
        "slug": "lonavala",
        "image": "assets/images/destinations/lonavala.jpg",
    },
    "raigad fort": {
        "slug": "raigad-fort",
        "image": "assets/images/hero-raigad-fort.jpg",
    },
    "pandharpur vitthal temple": {
        "slug": "pandharpur-temple",
        "image": "assets/images/destinations/pandharpur-temple.jpg",
    },
    "gateway of india": {
        "slug": "gateway-of-india",
        "image": "assets/images/gateway-of-india.jpg",
    },
    "bhimashankar temple": {
        "slug": "bhimashankar-temple",
        "image": "assets/images/destinations/bhimashankar-temple.jpg",
    },
    "siddhivinayak temple": {
        "slug": "siddhivinayak-temple",
        "image": "assets/images/destinations/siddhivinayak-temple.jpg",
    },
    "taj mahal": {
        "slug": "taj-mahal",
        "image": "assets/images/destinations/taj-mahal.jpg",
    },
    "golden temple": {
        "slug": "golden-temple",
        "image": "assets/images/destinations/golden-temple.jpg",
    },
    "kashi vishwanath temple": {
        "slug": "kashi-vishwanath-temple",
        "image": "assets/images/destinations/kashi-vishwanath-temple.jpg",
    },
    "hawa mahal": {
        "slug": "hawa-mahal",
        "image": "assets/images/destinations/hawa-mahal.jpg",
    },
    "tirupati balaji temple": {
        "slug": "tirupati-balaji-temple",
        "image": "assets/images/destinations/tirupati-balaji-temple.jpg",
    },
    "mysore palace": {
        "slug": "mysore-palace",
        "image": "assets/images/destinations/mysore-palace.jpg",
    },
}


def _slugify_place_name(place_name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", place_name.lower()).strip("-")
    return slug or "place"


def _default_image_for_type(place_type: str) -> str:
    if str(place_type or "").strip().lower() == "religious":
        return "assets/images/religious-destinations.svg"
    return "assets/images/tourist-destinations.svg"


def _resolve_verified_image(meta_image: str | None, slug: str, place_type: str) -> str:
    candidates = []
    if meta_image:
        candidates.append(str(meta_image).replace("\\", "/").lstrip("/"))
    candidates.extend(
        [
            f"assets/images/destinations/{slug}.jpg",
            f"assets/images/destinations/{slug}.png",
            f"assets/images/{slug}.jpg",
        ]
    )
    for normalized in candidates:
        if (FRONTEND_DIR / normalized).is_file():
            return normalized
    return _default_image_for_type(place_type)


def _enrich_place_row(row: dict) -> dict:
    place_name = str(row["Place_Name"]).strip()
    place_type = str(row["Place_Type"]).strip()
    meta = KNOWN_PLACE_METADATA.get(place_name.lower(), {})

    slug = meta.get("slug") or _slugify_place_name(place_name)
    image = _resolve_verified_image(meta.get("image"), slug, place_type)

    lat_val = row.get("Latitude")
    lng_val = row.get("Longitude")

    return {
        "Place_ID": row["Place_ID"],
        "Place_Name": place_name,
        "Place_Type": place_type,
        "Address": row["Address"],
        "Latitude": float(lat_val) if lat_val is not None else None,
        "Longitude": float(lng_val) if lng_val is not None else None,
        "slug": slug,
        "image": image,
        "alt": f"{place_name} ({place_type} destination)",
    }


def _read_planner_settings() -> dict:
    default_settings = {"max_distance_km": 500, "recommended_trip": None}
    if not SETTINGS_PATH.exists():
        return default_settings
    try:
        with SETTINGS_PATH.open("r", encoding="utf-8") as file:
            data = json.load(file)
        if not isinstance(data, dict):
            return default_settings
        return {
            "max_distance_km": data.get("max_distance_km", 500),
            "recommended_trip": data.get("recommended_trip"),
        }
    except (OSError, ValueError):
        return default_settings


@router.get("")
def list_public_places():
    """Return all PLACE rows from MySQL with frontend metadata and planner settings."""
    conn = None
    cursor = None
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT Place_ID, Place_Name, Place_Type, Address, Latitude, Longitude FROM PLACE ORDER BY Place_ID ASC"
        )
        rows = cursor.fetchall()
    except RuntimeError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Database environment configuration is incomplete.",
        )
    except MySQLError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to fetch destinations from the database.",
        )
    finally:
        if cursor is not None:
            cursor.close()
        if conn is not None:
            conn.close()

    places = [_enrich_place_row(row) for row in rows]
    settings = _read_planner_settings()

    return {
        "places": places,
        "max_distance_km": settings["max_distance_km"],
        "recommended_trip": settings["recommended_trip"],
    }
