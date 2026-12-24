import asyncio
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

os.environ["SESSION_SECRET"] = "unit_test_sakshi_admin_secret"
os.environ["COOKIE_SECURE"] = "false"

import backend.main as main_app
import backend.routes.admin as admin_module
import backend.routes.auth as auth_module
import backend.security as security_module
from backend.security import create_session_token, hash_password


class _AdminMockState:
    def __init__(self):
        self.users = [
            {"User_ID": 1, "Name": "Sakshi User", "Phone_Number": "9876543210", "Password_Hash": hash_password("Pass1234"), "Role": "User"},
            {"User_ID": 99, "Name": "DB Admin", "Phone_Number": "9999900000", "Password_Hash": hash_password("DbAdminPass123"), "Role": "Admin"},
        ]
        self.places = [
            {"Place_ID": 1, "Place_Name": "Kasba Ganpati", "Place_Type": "Religious", "Address": "Kasba Peth, Pune", "Latitude": Decimal("18.5190539"), "Longitude": Decimal("73.8571827")},
        ]
        self.trips = [
            {"Trip_ID": 1, "User_ID": 1, "Starting_Location": "Pune", "Trip_Status": "Completed", "Total_Distance_Km": Decimal("5.50"), "Estimated_Time": "20 mins", "Created_At": datetime(2026, 12, 24, 12, 0), "Completed_At": datetime(2026, 12, 24, 13, 0), "App_Rating": 5, "Rated_At": datetime(2026, 12, 24, 13, 5)},
        ]
        self.next_user_id = 2
        self.next_place_id = 2


class _MockCursor:
    def __init__(self, state):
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
            self.rows = [{"total_trips": len(self.state.trips), "upcoming_trips": 0, "active_trips": 0, "completed_trips": len(self.state.trips), "total_ratings": len(rated), "average_rating": sum(rated) / len(rated) if rated else None}]
        elif "WHERE t.App_Rating IS NOT NULL" in q:
            umap = {u["User_ID"]: u["Name"] for u in self.state.users}
            self.rows = [{"Trip_ID": t["Trip_ID"], "Starting_Location": t["Starting_Location"], "Total_Distance_Km": t["Total_Distance_Km"], "App_Rating": t["App_Rating"], "Rated_At": t["Rated_At"], "User_Name": umap.get(t["User_ID"], "User")} for t in self.state.trips if t["App_Rating"] is not None]
        elif "FROM TRIP t INNER JOIN `USER` u ON u.User_ID = t.User_ID ORDER BY t.Trip_ID DESC" in q:
            umap = {u["User_ID"]: u["Name"] for u in self.state.users}
            self.rows = [{**t, "User_Name": umap.get(t["User_ID"], "User")} for t in self.state.trips]
        elif "SELECT User_ID, Role FROM `USER` WHERE User_ID = %s" in q:
            self.rows = [{"User_ID": u["User_ID"], "Role": u["Role"]} for u in self.state.users if u["User_ID"] == params[0]]
        elif "FROM `USER` WHERE Phone_Number = %s" in q and "Password_Hash" in q:
            self.rows = [dict(u) for u in self.state.users if u["Phone_Number"] == params[0]]
        elif "SELECT User_ID FROM `USER` WHERE Phone_Number = %s" in q:
            self.rows = [{"User_ID": u["User_ID"]} for u in self.state.users if u["Phone_Number"] == params[0]]
        elif q.startswith("INSERT INTO `USER`"):
            uid = self.state.next_user_id
            self.state.next_user_id += 1
            self.state.users.append({"User_ID": uid, "Name": params[0], "Phone_Number": params[1], "Password_Hash": params[2], "Role": "User"})
            self.lastrowid = uid
            self.rows = []
        elif "FROM `USER`" in q:
            self.rows = [{"User_ID": u["User_ID"], "Name": u["Name"], "Phone_Number": u["Phone_Number"], "Role": u["Role"]} for u in self.state.users]
        elif "FROM PLACE" in q:
            self.rows = [dict(p) for p in self.state.places]
        else:
            self.rows = []

    def fetchone(self):
        return self.rows[0] if self.rows else None

    def fetchall(self):
        return list(self.rows)

    def close(self):
        pass


class _MockConn:
    def __init__(self, state):
        self.state = state

    def cursor(self, dictionary=False):
        return _MockCursor(self.state)

    def commit(self):
        pass

    def rollback(self):
        pass

    def close(self):
        pass


async def _req(method, path, body=None, cookie=None):
    raw = json.dumps(body).encode("utf-8") if body is not None else b""
    headers = [(b"host", b"127.0.0.1:8000")]
    if body is not None:
        headers.append((b"content-type", b"application/json"))
    if cookie:
        headers.append((b"cookie", f"tripflow_session={cookie}".encode()))
    scope = {"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": method, "scheme": "http", "path": path, "raw_path": path.encode(), "query_string": b"", "headers": headers, "client": ("127.0.0.1", 50000), "server": ("127.0.0.1", 8000)}
    sent = False
    async def recv():
        nonlocal sent
        if not sent:
            sent = True
            return {"type": "http.request", "body": raw, "more_body": False}
        return {"type": "http.disconnect"}
    code, resp_hdrs, chunks = None, {}, []
    async def send(m):
        nonlocal code, resp_hdrs
        if m["type"] == "http.response.start":
            code = m["status"]
            resp_hdrs = {k.decode().lower(): v.decode() for k, v in m.get("headers", [])}
        elif m["type"] == "http.response.body":
            chunks.append(m.get("body", b""))
    await main_app.app(scope, recv, send)
    txt = b"".join(chunks).decode("utf-8")
    return code, json.loads(txt) if "application/json" in resp_hdrs.get("content-type", "") and txt else txt, resp_hdrs


class TestSakshiAuthAdmin(unittest.TestCase):
    def setUp(self):
        self.state = _AdminMockState()
        self.tmp = tempfile.TemporaryDirectory()
        self.orig = admin_module.SETTINGS_PATH
        s = Path(self.tmp.name) / "settings.json"
        s.write_text(self.orig.read_text(encoding="utf-8"), encoding="utf-8")
        admin_module.SETTINGS_PATH = s
        factory = lambda: _MockConn(self.state)
        self.patches = [
            patch.object(auth_module, "get_db_connection", side_effect=factory),
            patch.object(admin_module, "get_db_connection", side_effect=factory),
        ]
        for p in self.patches:
            p.start()

    def tearDown(self):
        for p in self.patches:
            p.stop()
        admin_module.SETTINGS_PATH = self.orig
        self.tmp.cleanup()

    def test_admin_auth_rbac_and_dashboard(self):
        async def run():
            admin_phone = "8888877777"
            admin_hash = hash_password("AdminSecret1!")
            with patch.dict(os.environ, {"ADMIN_PHONE": admin_phone, "ADMIN_PASSWORD_HASH": admin_hash}, clear=False):
                sc, reg, _ = await _req("POST", "/api/auth/register", {"name": "Public User", "phone": "9000011111", "password": "Password1", "confirm_password": "Password1"})
                self.assertEqual(sc, 201)
                self.assertEqual(self.state.users[-1]["Role"], "User")

                sc, ul, ul_hdrs = await _req("POST", "/api/auth/login", {"phone": "9000011111", "password": "Password1", "account_type": "user"})
                self.assertEqual(sc, 200)
                user_ck = ul_hdrs["set-cookie"].split("tripflow_session=", 1)[1].split(";", 1)[0]

                sc, _, _ = await _req("GET", "/api/admin/verify")
                self.assertEqual(sc, 401)
                sc, _, _ = await _req("GET", "/api/admin/verify", cookie=user_ck)
                self.assertEqual(sc, 403)
                sc, _, _ = await _req("GET", "/api/admin/dashboard", cookie=user_ck)
                self.assertEqual(sc, 403)

                sc, al, al_hdrs = await _req("POST", "/api/auth/login", {"phone": admin_phone, "password": "AdminSecret1!", "account_type": "admin"})
                self.assertEqual(sc, 200)
                self.assertEqual(al["redirect_url"], "admin.html")
                adm_ck = al_hdrs["set-cookie"].split("tripflow_session=", 1)[1].split(";", 1)[0]

                sc, al_auto, _ = await _req("POST", "/api/auth/login", {"phone": admin_phone, "password": "AdminSecret1!", "account_type": "user"})
                self.assertEqual(sc, 200)
                self.assertEqual(al_auto["role"], "admin")

                sc, verify, _ = await _req("GET", "/api/admin/verify", cookie=adm_ck)
                self.assertEqual(sc, 200)
                self.assertTrue(verify["is_admin"])

                sc, dash, _ = await _req("GET", "/api/admin/dashboard", cookie=adm_ck)
                self.assertEqual(sc, 200)
                self.assertEqual(len(dash["submitted_ratings"]), 1)
                self.assertEqual(len(dash["recent_trips"]), 1)

                sc, users_res, _ = await _req("GET", "/api/admin/users", cookie=adm_ck)
                self.assertEqual(sc, 200)
                self.assertTrue(all("Password_Hash" not in u for u in users_res["users"]))

        asyncio.run(run())


if __name__ == "__main__":
    unittest.main()
