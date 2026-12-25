import ast
import asyncio
import json
import os
import re
import sys
import tempfile
import unittest
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

from mysql.connector import Error as MySQLError

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

os.environ["SESSION_SECRET"] = "unit_test_tripflow_session_secret"
os.environ["COOKIE_SECURE"] = "false"

import backend.main as main_app
import backend.routes.admin as admin_module
import backend.routes.auth as auth_module
import backend.routes.places as places_module
import backend.routes.routes as routes_module
import backend.routes.trips as trips_module
import backend.security as security_module
from backend.security import create_session_token, hash_password, verify_password, verify_session_token


class _MockDBState:
    def __init__(self):
        self.users = [
            {
                "User_ID": 1,
                "Name": "Madhuri Agade",
                "Phone_Number": "9876543210",
                "Password_Hash": hash_password("Pass1234"),
                "Role": "User",
            },
            {
                "User_ID": 2,
                "Name": "Sakshi Bhakne",
                "Phone_Number": "9123456789",
                "Password_Hash": hash_password("Pass5678"),
                "Role": "User",
            },
            {
                "User_ID": 99,
                "Name": "Seeded Admin",
                "Phone_Number": "9999900000",
                "Password_Hash": hash_password("DbAdminPass123"),
                "Role": "Admin",
            },
        ]
        self.places = [
            {
                "Place_ID": 1,
                "Place_Name": "Kasba Ganpati",
                "Place_Type": "Religious",
                "Address": "159, Kasba Peth, Pune, Maharashtra 411011, India",
                "Latitude": Decimal("18.5196000"),
                "Longitude": Decimal("73.8568000"),
            },
            {
                "Place_ID": 2,
                "Place_Name": "Tambdi Jogeshwari Ganpati",
                "Place_Type": "Religious",
                "Address": "33, Budhwar Peth, Pune, Maharashtra 411002, India",
                "Latitude": Decimal("18.5162000"),
                "Longitude": Decimal("73.8548000"),
            },
            {
                "Place_ID": 3,
                "Place_Name": "Guruji Talim Ganpati",
                "Place_Type": "Religious",
                "Address": "Laxmi Road, Tulshibaug, Budhwar Peth, Pune, Maharashtra 411002, India",
                "Latitude": Decimal("18.5146000"),
                "Longitude": Decimal("73.8539000"),
            },
            {
                "Place_ID": 4,
                "Place_Name": "Tulshibaug Ganpati",
                "Place_Type": "Religious",
                "Address": "Tulshibaug Market, Budhwar Peth, Pune, Maharashtra 411002, India",
                "Latitude": Decimal("18.5138000"),
                "Longitude": Decimal("73.8545000"),
            },
            {
                "Place_ID": 5,
                "Place_Name": "Kesariwada Ganpati",
                "Place_Type": "Religious",
                "Address": "568, Narayan Peth, Kelkar Road, Pune, Maharashtra 411030, India",
                "Latitude": Decimal("18.5150000"),
                "Longitude": Decimal("73.8492000"),
            },
            {
                "Place_ID": 7,
                "Place_Name": "Shaniwar Wada",
                "Place_Type": "Tourist",
                "Address": "Shaniwar Peth, Pune, Maharashtra 411030, India",
                "Latitude": Decimal("18.5195000"),
                "Longitude": Decimal("73.8553000"),
            },
            {
                "Place_ID": 16,
                "Place_Name": "Ajanta Caves",
                "Place_Type": "Tourist",
                "Address": "Ajanta, Maharashtra 431117, India",
                "Latitude": Decimal("20.5519000"),
                "Longitude": Decimal("75.7033000"),
            },
            {
                "Place_ID": 17,
                "Place_Name": "Ellora Caves",
                "Place_Type": "Tourist",
                "Address": "Ellora, Maharashtra 431102, India",
                "Latitude": Decimal("20.0268000"),
                "Longitude": Decimal("75.1771000"),
            },
        ]
        self.trips = []
        self.trip_places = []
        self.next_user_id = 3
        self.next_place_id = 18
        self.next_trip_id = 1
        self.next_trip_place_id = 1


class _MockCursor:
    def __init__(self, state: _MockDBState):
        self.state = state
        self.rows = []
        self.lastrowid = None

    def execute(self, query, params=()):
        q = " ".join(query.split())
        if "SELECT COUNT(*) AS count FROM `USER`" in q:
            self.rows = [{"count": len(self.state.users)}]
        elif "SELECT COUNT(*) AS count FROM PLACE" in q:
            self.rows = [{"count": len(self.state.places)}]
        elif "COALESCE(SUM(CASE WHEN Trip_Status = 'Upcoming'" in q:
            rated = [t["App_Rating"] for t in self.state.trips if t["App_Rating"] is not None]
            self.rows = [
                {
                    "total_trips": len(self.state.trips),
                    "upcoming_trips": sum(1 for t in self.state.trips if t["Trip_Status"] == "Upcoming"),
                    "active_trips": sum(1 for t in self.state.trips if t["Trip_Status"] == "In_Progress"),
                    "completed_trips": sum(1 for t in self.state.trips if t["Trip_Status"] == "Completed"),
                    "total_ratings": len(rated),
                    "average_rating": (sum(rated) / len(rated)) if rated else None,
                }
            ]
        elif "FROM TRIP t INNER JOIN `USER` u ON u.User_ID = t.User_ID WHERE t.App_Rating IS NOT NULL" in q:
            umap = {u["User_ID"]: u["Name"] for u in self.state.users}
            self.rows = [
                {
                    "Trip_ID": t["Trip_ID"],
                    "Starting_Location": t["Starting_Location"],
                    "Total_Distance_Km": t["Total_Distance_Km"],
                    "App_Rating": t["App_Rating"],
                    "Rated_At": t["Rated_At"],
                    "User_Name": umap.get(t["User_ID"], "User"),
                }
                for t in reversed(self.state.trips)
                if t["App_Rating"] is not None
            ]
        elif "FROM TRIP t INNER JOIN `USER` u ON u.User_ID = t.User_ID ORDER BY t.Trip_ID DESC" in q:
            umap = {u["User_ID"]: u["Name"] for u in self.state.users}
            self.rows = [
                {
                    "Trip_ID": t["Trip_ID"],
                    "Starting_Location": t["Starting_Location"],
                    "Trip_Status": t["Trip_Status"],
                    "Total_Distance_Km": t["Total_Distance_Km"],
                    "Estimated_Time": t["Estimated_Time"],
                    "Created_At": t["Created_At"],
                    "Completed_At": t["Completed_At"],
                    "App_Rating": t["App_Rating"],
                    "User_Name": umap.get(t["User_ID"], "User"),
                }
                for t in reversed(self.state.trips)
            ]
        elif "SELECT User_ID, Role FROM `USER` WHERE User_ID = %s" in q:
            uid = params[0]
            self.rows = [{"User_ID": u["User_ID"], "Role": u.get("Role", "User")} for u in self.state.users if u["User_ID"] == uid]
        elif "FROM `USER` WHERE Phone_Number = %s" in q and "Password_Hash" in q:
            phone = params[0]
            self.rows = [dict(u) for u in self.state.users if u["Phone_Number"] == phone]
        elif "SELECT User_ID FROM `USER` WHERE Phone_Number = %s" in q:
            phone = params[0]
            self.rows = [{"User_ID": u["User_ID"]} for u in self.state.users if u["Phone_Number"] == phone]
        elif q.startswith("INSERT INTO `USER`"):
            name, phone, pw_hash = params
            uid = self.state.next_user_id
            self.state.next_user_id += 1
            self.state.users.append(
                {"User_ID": uid, "Name": name, "Phone_Number": phone, "Password_Hash": pw_hash, "Role": "User"}
            )
            self.lastrowid = uid
            self.rows = []
        elif "FROM `USER` WHERE Name LIKE %s OR Phone_Number LIKE %s" in q:
            pat = params[0].strip("%").lower()
            self.rows = [
                {"User_ID": u["User_ID"], "Name": u["Name"], "Phone_Number": u["Phone_Number"], "Role": u.get("Role", "User")}
                for u in self.state.users
                if pat in u["Name"].lower() or pat in u["Phone_Number"].lower()
            ]
        elif "FROM `USER` ORDER BY User_ID ASC" in q:
            self.rows = [
                {"User_ID": u["User_ID"], "Name": u["Name"], "Phone_Number": u["Phone_Number"], "Role": u.get("Role", "User")}
                for u in self.state.users
            ]
        elif "FROM PLACE WHERE Place_Type = %s AND (Place_Name LIKE %s OR Address LIKE %s)" in q:
            ptype, pat = params[0], params[1].strip("%").lower()
            self.rows = [
                dict(p)
                for p in self.state.places
                if p["Place_Type"] == ptype
                and (pat in p["Place_Name"].lower() or pat in p["Address"].lower())
            ]
        elif "FROM PLACE WHERE Place_Type = %s" in q:
            ptype = params[0]
            self.rows = [dict(p) for p in self.state.places if p["Place_Type"] == ptype]
        elif "FROM PLACE WHERE (Place_Name LIKE %s OR Address LIKE %s)" in q:
            pat = params[0].strip("%").lower()
            self.rows = [
                dict(p)
                for p in self.state.places
                if pat in p["Place_Name"].lower() or pat in p["Address"].lower()
            ]
        elif "FROM PLACE ORDER BY Place_ID ASC" in q:
            self.rows = [dict(p) for p in self.state.places]
        elif "FROM PLACE WHERE Place_ID IN" in q:
            wanted = set(params)
            self.rows = [dict(p) for p in self.state.places if p["Place_ID"] in wanted]
        elif "SELECT Place_ID FROM PLACE WHERE LOWER(Place_Name) = LOWER(%s) AND Place_ID != %s" in q:
            name, pid = params[0].lower(), params[1]
            self.rows = [
                {"Place_ID": p["Place_ID"]}
                for p in self.state.places
                if p["Place_Name"].lower() == name and p["Place_ID"] != pid
            ]
        elif "SELECT Place_ID FROM PLACE WHERE LOWER(Place_Name) = LOWER(%s)" in q:
            name = params[0].lower()
            self.rows = [{"Place_ID": p["Place_ID"]} for p in self.state.places if p["Place_Name"].lower() == name]
        elif "SELECT Place_Name FROM PLACE WHERE Place_Name IN" in q:
            wanted = {str(x).lower() for x in params}
            self.rows = [{"Place_Name": p["Place_Name"]} for p in self.state.places if p["Place_Name"].lower() in wanted]
        elif "FROM PLACE WHERE Place_ID = %s" in q:
            pid = params[0]
            self.rows = [dict(p) for p in self.state.places if p["Place_ID"] == pid]
        elif q.startswith("INSERT INTO PLACE"):
            pname, ptype, addr, lat, lng = params
            pid = self.state.next_place_id
            self.state.next_place_id += 1
            self.state.places.append(
                {
                    "Place_ID": pid,
                    "Place_Name": pname,
                    "Place_Type": ptype,
                    "Address": addr,
                    "Latitude": Decimal(str(lat)) if lat is not None else None,
                    "Longitude": Decimal(str(lng)) if lng is not None else None,
                }
            )
            self.lastrowid = pid
            self.rows = []
        elif q.startswith("UPDATE PLACE SET Place_Name = %s"):
            pname, ptype, addr, lat, lng, pid = params
            for p in self.state.places:
                if p["Place_ID"] == pid:
                    p.update(
                        {
                            "Place_Name": pname,
                            "Place_Type": ptype,
                            "Address": addr,
                            "Latitude": Decimal(str(lat)) if lat is not None else None,
                            "Longitude": Decimal(str(lng)) if lng is not None else None,
                        }
                    )
            self.rows = []
        elif q.startswith("DELETE FROM PLACE WHERE Place_ID = %s"):
            pid = params[0]
            self.state.places = [p for p in self.state.places if p["Place_ID"] != pid]
            self.rows = []
        elif q.startswith("INSERT INTO TRIP "):
            uid, start_loc, total_dist, est_time = params
            tid = self.state.next_trip_id
            self.state.next_trip_id += 1
            self.state.trips.append(
                {
                    "Trip_ID": tid,
                    "User_ID": uid,
                    "Starting_Location": start_loc,
                    "Trip_Status": "Upcoming",
                    "Total_Distance_Km": Decimal(str(total_dist)),
                    "Estimated_Time": est_time,
                    "Created_At": datetime(2026, 12, 24, 19, 30, 0),
                    "Completed_At": None,
                    "App_Rating": None,
                    "Rated_At": None,
                }
            )
            self.lastrowid = tid
            self.rows = []
        elif q.startswith("INSERT INTO TRIP_PLACE"):
            tid, pid, stop_order, dist_prev = params
            tpid = self.state.next_trip_place_id
            self.state.next_trip_place_id += 1
            self.state.trip_places.append(
                {
                    "Trip_Place_ID": tpid,
                    "Trip_ID": tid,
                    "Place_ID": pid,
                    "Stop_Order": stop_order,
                    "Distance_From_Previous_Stop": Decimal(str(dist_prev)),
                    "Stop_Status": "Pending",
                    "Arrived_At": None,
                }
            )
            self.lastrowid = tpid
            self.rows = []
        elif "FROM TRIP WHERE Trip_ID = %s" in q:
            tid = params[0]
            self.rows = [dict(t) for t in self.state.trips if t["Trip_ID"] == tid]
        elif "FROM TRIP WHERE User_ID = %s ORDER BY Trip_ID DESC" in q:
            uid = params[0]
            rows = [dict(t) for t in self.state.trips if t["User_ID"] == uid]
            rows.sort(key=lambda r: r["Trip_ID"], reverse=True)
            self.rows = rows
        elif "FROM TRIP_PLACE tp INNER JOIN PLACE p ON p.Place_ID = tp.Place_ID WHERE tp.Trip_ID = %s" in q:
            tid = params[0]
            pmap = {p["Place_ID"]: p for p in self.state.places}
            rows = []
            for tp in sorted(self.state.trip_places, key=lambda x: x["Stop_Order"]):
                if tp["Trip_ID"] == tid:
                    p = pmap[tp["Place_ID"]]
                    rows.append(
                        {
                            **tp,
                            "Place_Name": p["Place_Name"],
                            "Place_Type": p["Place_Type"],
                            "Address": p["Address"],
                            "Latitude": p["Latitude"],
                            "Longitude": p["Longitude"],
                        }
                    )
            self.rows = rows
        elif "FROM TRIP_PLACE tp INNER JOIN PLACE p ON p.Place_ID = tp.Place_ID WHERE tp.Trip_ID IN" in q:
            wanted = set(params)
            pmap = {p["Place_ID"]: p for p in self.state.places}
            rows = []
            for tp in self.state.trip_places:
                if tp["Trip_ID"] in wanted:
                    p = pmap[tp["Place_ID"]]
                    rows.append(
                        {
                            **tp,
                            "Place_Name": p["Place_Name"],
                            "Place_Type": p["Place_Type"],
                            "Address": p["Address"],
                            "Latitude": p["Latitude"],
                            "Longitude": p["Longitude"],
                        }
                    )
            rows.sort(key=lambda r: (-r["Trip_ID"], r["Stop_Order"]))
            self.rows = rows
        elif "SELECT Trip_Place_ID, Stop_Status FROM TRIP_PLACE WHERE Trip_ID = %s AND Place_ID = %s" in q:
            tid, pid = params
            self.rows = [dict(tp) for tp in self.state.trip_places if tp["Trip_ID"] == tid and tp["Place_ID"] == pid]
        elif q.startswith("UPDATE TRIP SET Trip_Status = 'In_Progress'"):
            tid, uid = params
            for t in self.state.trips:
                if t["Trip_ID"] == tid and t["User_ID"] == uid:
                    t["Trip_Status"] = "In_Progress"
            self.rows = []
        elif q.startswith("UPDATE TRIP_PLACE SET Stop_Status = 'Arrived'"):
            tid, pid = params
            for tp in self.state.trip_places:
                if tp["Trip_ID"] == tid and tp["Place_ID"] == pid:
                    tp["Stop_Status"] = "Arrived"
                    tp["Arrived_At"] = datetime(2026, 12, 24, 19, 45, 0)
            self.rows = []
        elif q.startswith("UPDATE TRIP SET Trip_Status = 'Completed'"):
            tid, uid = params
            for t in self.state.trips:
                if t["Trip_ID"] == tid and t["User_ID"] == uid:
                    t["Trip_Status"] = "Completed"
                    t["Completed_At"] = datetime(2026, 12, 24, 20, 0, 0)
            self.rows = []
        elif q.startswith("UPDATE TRIP SET App_Rating = %s"):
            rating, tid, uid = params
            for t in self.state.trips:
                if t["Trip_ID"] == tid and t["User_ID"] == uid and t["App_Rating"] is None:
                    t["App_Rating"] = rating
                    t["Rated_At"] = datetime(2026, 12, 24, 20, 5, 0)
            self.rows = []
        else:
            raise AssertionError(f"Unexpected SQL in test mock: {q}")

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return list(self.rows)

    def close(self):
        pass


class _MockConn:
    def __init__(self, state: _MockDBState):
        self.state = state
        self.in_transaction = False

    def start_transaction(self):
        self.in_transaction = True

    def cursor(self, dictionary=False):
        return _MockCursor(self.state)

    def commit(self):
        self.in_transaction = False

    def rollback(self):
        self.in_transaction = False

    def close(self):
        pass


async def _asgi_request(method: str, path: str, body=None, cookie=None):
    raw = json.dumps(body).encode("utf-8") if body is not None else b""
    headers = [(b"host", b"127.0.0.1:8000")]
    if body is not None:
        headers.append((b"content-type", b"application/json"))
        headers.append((b"content-length", str(len(raw)).encode()))
    if cookie:
        headers.append((b"cookie", f"tripflow_session={cookie}".encode()))
    path_only, _, query_str = path.partition("?")
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path_only,
        "raw_path": path_only.encode(),
        "query_string": query_str.encode(),
        "headers": headers,
        "client": ("127.0.0.1", 50000),
        "server": ("127.0.0.1", 8000),
    }
    sent = False

    async def receive():
        nonlocal sent
        if not sent:
            sent = True
            return {"type": "http.request", "body": raw, "more_body": False}
        return {"type": "http.disconnect"}

    status_code = None
    resp_headers = {}
    chunks = []

    async def send(message):
        nonlocal status_code, resp_headers
        if message["type"] == "http.response.start":
            status_code = message["status"]
            resp_headers = {k.decode("utf-8").lower(): v.decode("utf-8") for k, v in message.get("headers", [])}
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    await main_app.app(scope, receive, send)
    raw_text = b"".join(chunks).decode("utf-8")
    data = json.loads(raw_text) if "application/json" in resp_headers.get("content-type", "") and raw_text else raw_text
    return status_code, data, resp_headers


class TestTripFlowCompleteE2E(unittest.TestCase):
    def setUp(self):
        self.state = _MockDBState()
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.orig_admin_settings = admin_module.SETTINGS_PATH
        self.orig_places_settings = places_module.SETTINGS_PATH
        self.orig_routes_settings = routes_module.SETTINGS_PATH
        self.orig_trips_settings = trips_module.SETTINGS_PATH

        tmp_settings = Path(self.tmp_dir.name) / "settings.json"
        tmp_settings.write_text(self.orig_admin_settings.read_text(encoding="utf-8"), encoding="utf-8")
        admin_module.SETTINGS_PATH = tmp_settings
        places_module.SETTINGS_PATH = tmp_settings
        routes_module.SETTINGS_PATH = tmp_settings
        trips_module.SETTINGS_PATH = tmp_settings

        conn_factory = lambda: _MockConn(self.state)
        self.patches = [
            patch.object(auth_module, "get_db_connection", side_effect=conn_factory),
            patch.object(admin_module, "get_db_connection", side_effect=conn_factory),
            patch.object(places_module, "get_db_connection", side_effect=conn_factory),
            patch.object(routes_module, "get_db_connection", side_effect=conn_factory),
            patch.object(trips_module, "get_db_connection", side_effect=conn_factory),
            patch.object(security_module, "get_db_connection", side_effect=conn_factory),
        ]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()
        admin_module.SETTINGS_PATH = self.orig_admin_settings
        places_module.SETTINGS_PATH = self.orig_places_settings
        routes_module.SETTINGS_PATH = self.orig_routes_settings
        trips_module.SETTINGS_PATH = self.orig_trips_settings
        self.tmp_dir.cleanup()

    def test_syntax_schema_pages_and_static_assets(self):
        py_files = [
            "backend/main.py",
            "backend/db.py",
            "backend/security.py",
            "backend/routes/auth.py",
            "backend/routes/admin.py",
            "backend/routes/places.py",
            "backend/routes/routes.py",
            "backend/routes/trips.py",
        ]
        for rel in py_files:
            ast.parse((PROJECT_ROOT / rel).read_text(encoding="utf-8"))

        schema_sql = (PROJECT_ROOT / "database" / "schema.sql").read_text(encoding="utf-8")
        migrate_sql = (PROJECT_ROOT / "database" / "migrate_v2.sql").read_text(encoding="utf-8")
        seed_sql = (PROJECT_ROOT / "database" / "seed_places.sql").read_text(encoding="utf-8")
        self.assertEqual(len(re.findall(r"CREATE TABLE IF NOT EXISTS", schema_sql)), 4)
        self.assertIn("App_Rating TINYINT NULL", schema_sql)
        self.assertIn("Rated_At TIMESTAMP NULL", schema_sql)
        self.assertIn("App_Rating", migrate_sql)
        self.assertIn("USE tripflow;", seed_sql)
        self.assertEqual(seed_sql.count("INSERT INTO PLACE (Place_Name, Place_Type, Address, Latitude, Longitude)"), 30)
        self.assertEqual(seed_sql.count("UPDATE PLACE SET Latitude ="), 30)

        for html_name in ("index.html", "explore.html", "planner.html", "login.html", "register.html", "dashboard.html", "active-trip.html", "admin.html"):
            txt = (PROJECT_ROOT / "frontend" / html_name).read_text(encoding="utf-8")
            self.assertNotIn("MCA First-Year", txt)
            self.assertNotIn("MCA-I", txt)

        css_txt = (PROJECT_ROOT / "frontend" / "css" / "style.css").read_text(encoding="utf-8")
        self.assertIn("[hidden] {\n  display: none !important;\n}", css_txt)
        active_js_txt = (PROJECT_ROOT / "frontend" / "js" / "active-trip.js").read_text(encoding="utf-8")
        self.assertIn("inFlightPlaceIds", active_js_txt)
        self.assertIn("refreshTripFromServer", active_js_txt)
        self.assertIn("wirePermissionStatusWatcher", active_js_txt)

        async def check_static():
            for route in (
                "/api",
                "/health",
                "/index.html",
                "/explore.html",
                "/planner.html",
                "/dashboard.html",
                "/active-trip.html",
                "/login.html",
                "/register.html",
                "/admin.html",
                "/js/script.js",
                "/js/dashboard.js",
                "/js/active-trip.js",
                "/js/admin.js",
                "/css/style.css",
            ):
                sc, _, _ = await _asgi_request("GET", route)
                self.assertEqual(sc, 200, f"Failed static route {route}")

        asyncio.run(check_static())

    def test_auth_places_routes_trips_rating_and_admin_e2e(self):
        async def scenario():
            # 1. Auth: register + login + logout + duplicate
            sc, reg, hdrs = await _asgi_request(
                "POST",
                "/api/auth/register",
                {"name": "  Aarav   Kulkarni ", "phone": "9000011111", "password": "Password1", "confirm_password": "Password1"},
            )
            self.assertEqual(sc, 201)
            self.assertEqual(reg["user"]["name"], "Aarav Kulkarni")
            self.assertIn("no-store", hdrs.get("cache-control", ""))

            sc, _, _ = await _asgi_request(
                "POST",
                "/api/auth/register",
                {"name": "Dup", "phone": "9000011111", "password": "Password1", "confirm_password": "Password1"},
            )
            self.assertEqual(sc, 409)

            sc, login_res, _ = await _asgi_request(
                "POST",
                "/api/auth/login",
                {"phone": "9000011111", "password": "Password1", "account_type": "user"},
            )
            self.assertEqual(sc, 200)
            uid = login_res["user_id"]
            user1_cookie = create_session_token({"role": "user", "auth_source": "db", "user_id": uid, "name": "Aarav Kulkarni", "phone": "9000011111"})
            user2_cookie = create_session_token({"role": "user", "auth_source": "db", "user_id": 2, "name": "Sakshi", "phone": "9123456789"})

            # 1b. Admin auth comprehensive suite (.env bootstrap + DB Role='Admin' + guards)
            test_admin_phone = "8888877777"
            test_admin_hash = hash_password("AdminSecret1!")
            with patch.dict(os.environ, {"ADMIN_PHONE": test_admin_phone, "ADMIN_PASSWORD_HASH": test_admin_hash}, clear=False):
                # Bootstrap admin succeeds with account_type='admin' AND even if user left radio on 'user'
                sc, adm1, adm1_hdrs = await _asgi_request(
                    "POST", "/api/auth/login",
                    {"phone": test_admin_phone, "password": "AdminSecret1!", "account_type": "admin"},
                )
                self.assertEqual(sc, 200)
                self.assertEqual(adm1["role"], "admin")
                self.assertEqual(adm1["redirect_url"], "admin.html")
                admin_cookie = adm1_hdrs.get("set-cookie", "").split("tripflow_session=", 1)[1].split(";", 1)[0]

                sc, adm_auto, _ = await _asgi_request(
                    "POST", "/api/auth/login",
                    {"phone": test_admin_phone, "password": "AdminSecret1!", "account_type": "user"},
                )
                self.assertEqual(sc, 200)
                self.assertEqual(adm_auto["role"], "admin")
                self.assertEqual(adm_auto["redirect_url"], "admin.html")

                # Wrong admin password rejected without leaking admin existence
                sc, bad_adm, _ = await _asgi_request(
                    "POST", "/api/auth/login",
                    {"phone": test_admin_phone, "password": "WrongPassword", "account_type": "admin"},
                )
                self.assertEqual(sc, 401)
                self.assertEqual(bad_adm["detail"], "Invalid phone number or password.")

                # Normal user cannot log in via account_type='admin'
                sc, usr_as_adm, _ = await _asgi_request(
                    "POST", "/api/auth/login",
                    {"phone": "9000011111", "password": "Password1", "account_type": "admin"},
                )
                self.assertEqual(sc, 401)

                # DB Role='Admin' user also succeeds
                sc, db_adm, _ = await _asgi_request(
                    "POST", "/api/auth/login",
                    {"phone": "9999900000", "password": "DbAdminPass123", "account_type": "admin"},
                )
                self.assertEqual(sc, 200)
                self.assertEqual(db_adm["auth_source"], "db")

                # Public registration always forces Role='User'
                new_u = next(u for u in self.state.users if u["Phone_Number"] == "9000011111")
                self.assertEqual(new_u["Role"], "User")

                # Proof of Admin checks: 401 unauth, 403 user, 401 expired, 401 tampered, 200 admin
                sc, _, _ = await _asgi_request("GET", "/api/admin/verify")
                self.assertEqual(sc, 401)
                sc, _, _ = await _asgi_request("GET", "/api/admin/verify", cookie=user1_cookie)
                self.assertEqual(sc, 403)
                expired_adm = create_session_token({"role": "admin", "auth_source": "env", "sub": "admin", "phone": test_admin_phone}, expires_in_seconds=-10)
                sc, _, _ = await _asgi_request("GET", "/api/admin/verify", cookie=expired_adm)
                self.assertEqual(sc, 401)
                sc, _, _ = await _asgi_request("GET", "/api/admin/verify", cookie=admin_cookie[:-3] + "xyz")
                self.assertEqual(sc, 401)
                sc, proof, _ = await _asgi_request("GET", "/api/admin/verify", cookie=admin_cookie)
                self.assertEqual(sc, 200)
                self.assertTrue(proof["is_admin"])

            # 2. Places API
            sc, pdata, _ = await _asgi_request("GET", "/api/places")
            self.assertEqual(sc, 200)
            self.assertGreaterEqual(len(pdata["places"]), 8)

            # 3. Routes calculation (Manache 5 fixed order & ordinary optimization with mocked Routes v2)
            with patch.dict(os.environ, {"GOOGLE_MAPS_DEMO_KEY": "", "GOOGLE_MAPS_API_KEY": "server_secret_key_test", "GOOGLE_MAPS_BROWSER_KEY": "browser_public_key_test"}, clear=False):
                sc, cfg_b, _ = await _asgi_request("GET", "/api/routes/map-config")
                self.assertEqual(sc, 200)
                self.assertTrue(cfg_b["enabled"])
                self.assertEqual(cfg_b["mode"], "browser-key")
                self.assertEqual(cfg_b["browser_api_key"], "browser_public_key_test")
                self.assertTrue(cfg_b["server_routing_enabled"])
                self.assertNotIn("server_secret_key_test", json.dumps(cfg_b))

            with patch.dict(os.environ, {"GOOGLE_MAPS_DEMO_KEY": "", "GOOGLE_MAPS_API_KEY": "server_secret_key_test", "GOOGLE_MAPS_BROWSER_KEY": ""}, clear=False):
                sc, cfg_u, _ = await _asgi_request("GET", "/api/routes/map-config")
                self.assertEqual(sc, 200)
                self.assertFalse(cfg_u["enabled"])
                self.assertEqual(cfg_u["mode"], "unconfigured")
                self.assertIsNone(cfg_u["browser_api_key"])
                self.assertTrue(cfg_u["server_routing_enabled"])

            with patch.dict(os.environ, {"GOOGLE_MAPS_DEMO_KEY": "demo_key_test", "GOOGLE_MAPS_API_KEY": "", "GOOGLE_MAPS_BROWSER_KEY": ""}, clear=False):
                sc, cfg, _ = await _asgi_request("GET", "/api/routes/map-config")
                self.assertTrue(cfg["enabled"] and cfg["mode"] == "demo-key")
                self.assertTrue(cfg["server_routing_enabled"])

                mock_m5 = {"waypoint_order": [], "overview_polyline": {"points": "m5"}, "legs": [{"distance": {"value": 1200}, "duration": {"value": 240}} for _ in range(5)]}
                with patch.object(routes_module, "_fetch_google_routes_v2", return_value=mock_m5):
                    sc, m5, _ = await _asgi_request(
                        "POST",
                        "/api/routes/calculate",
                        {"starting_location": "18.520400, 73.856700", "place_ids": [5, 1, 4, 2, 3], "preserve_order": False},
                        cookie=user1_cookie,
                    )
                    self.assertEqual(sc, 200)
                    self.assertTrue(m5["manache_5_order_preserved"])
                    self.assertEqual(m5["ordered_place_ids"], [1, 2, 3, 4, 5])

            # 4. Save Trip -> Reject Start/Complete rules -> Start -> Arrive -> Complete -> App Rating
            sc, saved, _ = await _asgi_request(
                "POST",
                "/api/trips",
                {
                    "Starting_Location": "Pune, Maharashtra",
                    "Total_Distance_Km": 6.0,
                    "Estimated_Time": "20 mins",
                    "stops": [
                        {"Place_ID": 1, "Distance_From_Previous_Stop": 2.5},
                        {"Place_ID": 7, "Distance_From_Previous_Stop": 3.5},
                    ],
                },
                cookie=user1_cookie,
            )
            self.assertEqual(sc, 201)
            tid = saved["trip"]["Trip_ID"]

            # Ownership isolation
            sc, _, _ = await _asgi_request("PUT", f"/api/trips/{tid}/start", cookie=user2_cookie)
            self.assertEqual(sc, 403)

            # Start trip -> active_trip_url + In_Progress
            sc, started, _ = await _asgi_request("PUT", f"/api/trips/{tid}/start", cookie=user1_cookie)
            self.assertEqual(sc, 200)
            self.assertEqual(started["trip"]["Trip_Status"], "In_Progress")
            self.assertEqual(started["active_trip_url"], f"active-trip.html?trip_id={tid}")

            # Cannot complete while 2 pending stops exist (must return HTTP 409)
            sc, comp_2, _ = await _asgi_request("PUT", f"/api/trips/{tid}/complete", cookie=user1_cookie)
            self.assertEqual(sc, 409)
            self.assertIn("2 destination(s) still pending", comp_2["detail"])

            # Active directions endpoint (Starting_Location & GPS coordinates) + key error handling
            mock_active = {
                "overview_polyline": {"points": "activePoly"},
                "legs": [
                    {"distance": {"value": 2500}, "duration": {"value": 420}, "start_location": {"lat": 18.5204, "lng": 73.8567}},
                    {"distance": {"value": 3500}, "duration": {"value": 600}, "start_location": {"lat": 18.5190, "lng": 73.8571}},
                ],
            }
            with patch.dict(os.environ, {"GOOGLE_MAPS_DEMO_KEY": "demo_key_test", "GOOGLE_MAPS_API_KEY": ""}, clear=False):
                with patch.object(routes_module, "_fetch_google_routes_v2", return_value=mock_active):
                    sc, ad1, _ = await _asgi_request("POST", "/api/routes/active-directions", {"trip_id": tid}, cookie=user1_cookie)
                    self.assertEqual(sc, 200)
                    self.assertEqual(ad1["overview_polyline"], "activePoly")
                    self.assertEqual(ad1["start_coordinates"], {"lat": 18.5204, "lng": 73.8567})
                    sc, _, _ = await _asgi_request("POST", "/api/routes/active-directions", {"trip_id": tid}, cookie=user2_cookie)
                    self.assertEqual(sc, 403)
            with patch.dict(os.environ, {"GOOGLE_MAPS_DEMO_KEY": "", "GOOGLE_MAPS_API_KEY": ""}, clear=False):
                sc, ad_err, _ = await _asgi_request("POST", "/api/routes/active-directions", {"trip_id": tid}, cookie=user1_cookie)
                self.assertEqual(sc, 503)

            # Arrival API failure modes handled cleanly
            sc, bad_stop, _ = await _asgi_request("PUT", f"/api/trips/{tid}/stops/99999/arrive", cookie=user1_cookie)
            self.assertEqual(sc, 404)
            self.assertIn("not part of this trip", bad_stop["detail"])
            with patch.object(trips_module, "get_db_connection", side_effect=MySQLError(errno=1054, msg="Unknown column 'App_Rating'")):
                sc, schema_err, _ = await _asgi_request("PUT", f"/api/trips/{tid}/stops/1/arrive", cookie=user1_cookie)
                self.assertEqual(sc, 500)
                self.assertIn("migrate_v2.sql", schema_err["detail"])

            # Mark stop 1 arrived -> 1 pending stop must still reject Complete Trip with HTTP 409
            sc, s1, _ = await _asgi_request("PUT", f"/api/trips/{tid}/stops/1/arrive", cookie=user1_cookie)
            self.assertEqual(sc, 200)
            self.assertFalse(s1["trip"]["can_complete"])
            self.assertEqual(s1["trip"]["arrived_stops"], 1)
            self.assertEqual(s1["trip"]["pending_stops"], 1)
            self.assertEqual(s1["trip"]["next_pending_stop"]["Place_ID"], 7)

            sc, comp_1, _ = await _asgi_request("PUT", f"/api/trips/{tid}/complete", cookie=user1_cookie)
            self.assertEqual(sc, 409)
            self.assertIn("1 destination(s) still pending", comp_1["detail"])

            # Cannot rate before completion
            sc, _, _ = await _asgi_request("POST", f"/api/trips/{tid}/rate", {"rating": 5}, cookie=user1_cookie)
            self.assertEqual(sc, 400)

            sc, s2, _ = await _asgi_request("PUT", f"/api/trips/{tid}/stops/7/arrive", cookie=user1_cookie)
            self.assertEqual(sc, 200)
            self.assertTrue(s2["trip"]["can_complete"])

            # Complete trip
            sc, comp, _ = await _asgi_request("PUT", f"/api/trips/{tid}/complete", cookie=user1_cookie)
            self.assertEqual(sc, 200)
            self.assertEqual(comp["trip"]["Trip_Status"], "Completed")
            self.assertIn("Thank You for Visiting with TripFlow!", comp["message"])

            # Invalid ratings rejected, valid rating saved, duplicate rating blocked (409)
            sc, _, _ = await _asgi_request("POST", f"/api/trips/{tid}/rate", {"rating": 6}, cookie=user1_cookie)
            self.assertEqual(sc, 400)
            sc, _, _ = await _asgi_request("POST", f"/api/trips/{tid}/rate", {"rating": True}, cookie=user1_cookie)
            self.assertEqual(sc, 422)

            sc, rated, _ = await _asgi_request("POST", f"/api/trips/{tid}/rate", {"rating": 5}, cookie=user1_cookie)
            self.assertEqual(sc, 200)
            self.assertEqual(rated["trip"]["App_Rating"], 5)
            self.assertEqual(rated["message"], "Thank You for Rating TripFlow!")

            sc, _, _ = await _asgi_request("POST", f"/api/trips/{tid}/rate", {"rating": 4}, cookie=user1_cookie)
            self.assertEqual(sc, 409)

            # 5. Admin Dashboard shows trip status breakdown + recent activity + ratings + enforces RBAC
            test_admin_phone = "8888877777"
            test_admin_hash = hash_password("AdminSecret1!")
            with patch.dict(os.environ, {"ADMIN_PHONE": test_admin_phone, "ADMIN_PASSWORD_HASH": test_admin_hash}, clear=False):
                sc, _, _ = await _asgi_request("GET", "/api/admin/dashboard", cookie=user1_cookie)
                self.assertEqual(sc, 403)

                sc, dash, _ = await _asgi_request("GET", "/api/admin/dashboard", cookie=admin_cookie)
                self.assertEqual(sc, 200)
                self.assertEqual(dash["completed_trips"], 1)
                self.assertEqual(dash["rating_summary"]["total_ratings"], 1)
                self.assertEqual(dash["rating_summary"]["average_rating"], 5.0)
                self.assertEqual(len(dash["submitted_ratings"]), 1)
                self.assertEqual(dash["submitted_ratings"][0]["App_Rating"], 5)
                self.assertEqual(len(dash["recent_trips"]), 1)
                self.assertEqual(dash["recent_trips"][0]["Trip_ID"], tid)

                # Users table never exposes Password_Hash
                sc, ulist, _ = await _asgi_request("GET", "/api/admin/users", cookie=admin_cookie)
                self.assertEqual(sc, 200)
                for urow in ulist["users"]:
                    self.assertNotIn("Password_Hash", urow)
                    self.assertIn("Role", urow)

                # Admin update max distance reflected immediately
                sc, md, _ = await _asgi_request("PUT", "/api/admin/max-distance", {"max_distance_km": 250}, cookie=admin_cookie)
                self.assertEqual(sc, 200)
                sc, pdata2, _ = await _asgi_request("GET", "/api/places")
                self.assertEqual(pdata2["max_distance_km"], 250)

                sc, _, _ = await _asgi_request(
                    "POST",
                    "/api/trips",
                    {"Starting_Location": "Pune", "Total_Distance_Km": 300.0, "Estimated_Time": "6 hrs", "stops": [{"Place_ID": 16, "Distance_From_Previous_Stop": 300.0}]},
                    cookie=user1_cookie,
                )
                self.assertEqual(sc, 400)

                # Admin logout clears cookie
                sc, _, lo_hdrs = await _asgi_request("POST", "/api/auth/logout", cookie=admin_cookie)
                self.assertEqual(sc, 200)
                self.assertIn("max-age=0", lo_hdrs.get("set-cookie", "").lower())

        asyncio.run(scenario())


if __name__ == "__main__":
    unittest.main()
