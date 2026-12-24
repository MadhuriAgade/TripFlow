import os
from pathlib import Path

import mysql.connector
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ENV_PATH = PROJECT_ROOT / ".env"

load_dotenv(dotenv_path=ENV_PATH, interpolate=False)


def get_db_connection():
    """Create and return a MySQL connection using environment variables."""
    db_host = (os.getenv("DB_HOST") or "localhost").strip()
    raw_port = (os.getenv("DB_PORT") or "").strip()
    if raw_port == "":
        db_port = 3306
    else:
        try:
            db_port = int(raw_port)
        except ValueError as exc:
            raise RuntimeError(
                "Invalid DB_PORT environment variable; expected an integer port."
            ) from exc

    db_user = (os.getenv("DB_USER") or "").strip()
    db_name = (os.getenv("DB_NAME") or "").strip()
    db_password = os.getenv("DB_PASSWORD") or ""

    if not db_user:
        raise RuntimeError("DB_USER environment variable is not configured.")
    if not db_name:
        raise RuntimeError("DB_NAME environment variable is not configured.")

    return mysql.connector.connect(
        host=db_host,
        port=db_port,
        user=db_user,
        password=db_password,
        database=db_name,
    )
