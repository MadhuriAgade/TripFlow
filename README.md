# TripFlow – Smart Distance-Based Multi-Location Trip Planning System

## 1. Project Overview

During festivals, holidays, and weekend travel, visitors often want to combine multiple tourist attractions and religious places into a single day trip. **TripFlow** helps users search curated destinations, calculate driving distances and estimated travel times using Google Maps, validate routes against an administrator-defined maximum distance limit, save and start trips, track live GPS stop arrivals, complete trips, and submit an app experience rating.

## 2. Functional Modules Breakdown

### Module 1: User Authentication & Security
- User registration using Full Name, 10-digit Phone Number, and Password (hashed with Argon2).
- Unified login page (`login.html`) supporting normal Users and `.env`-configured Administrators.
- Signed `HttpOnly` HMAC-SHA256 session cookies (`tripflow_session`) isolating user data and protecting admin routes.

### Module 2: Destination Catalogue & Explore Page
- Public catalogue (`GET /api/places`) backed by MySQL `PLACE` records with curated photographs and category SVG fallbacks.
- Four sections: **Recommended Trips (Manache 5 Ganpati Darshan)**, **Explore Pune**, **Explore Maharashtra**, and **Explore India**.
- Search, duplicate prevention, homepage `?place=` preselection, and `sessionStorage` preservation through registration and login.

### Module 3: Route Calculation, Maps & Planner (`planner.html`)
- Manual starting location input or browser GPS current location capture (`Use My Current Location`).
- Live driving distance, ETA, polyline, numbered markers, and interactive map (`GET /api/routes/map-config` and `POST /api/routes/calculate`) using Google Routes API v2 (`GOOGLE_MAPS_DEMO_KEY`) or separated API/browser keys.
- Preserves canonical Manache 5 Ganpati visiting order; optimizes ordinary multi-stop routes; enforces the administrator's `max_distance_km` limit; falls back cleanly to clearly labelled Demo Mode when API credentials are absent.
- Supports **Confirm & Save Trip** (`POST /api/trips`) and immediate **Start Trip**.

### Module 4: My Trips Dashboard & Active GPS Navigation (`dashboard.html`, `active-trip.html`)
- **My Trips Dashboard** groups user trips into **Active Trips** (`Resume Trip`), **Upcoming Trips** (`Start Trip`), and **Completed Trips**.
- **Active Trip Navigation** (`active-trip.html`):
  - Interactive Google Map showing current GPS position (`watchPosition()`), destination markers, next pending destination, and remaining route.
  - Automatic arrival confirmation when GPS accuracy is valid (`<= 150 m` radius) plus manual **Mark Arrived** fallback.
  - Progress tracking saved in MySQL (`TRIP_PLACE.Stop_Status`) so trips resume cleanly across refreshes and re-logins.
  - Completion gate (`PUT /api/trips/{trip_id}/complete`) unlocking **Thank You for Visiting with TripFlow!** and a persistent **1–5 Star App Rating** (`POST /api/trips/{trip_id}/rate`).

### Module 5: Administrator Dashboard (`admin.html`)
- Live overview counts (Users, Destinations, Total/Upcoming/Active/Completed Trips, and Submitted App Ratings summary + table).
- Destination CRUD (`GET` with search/type filter, `POST`, `PUT`, `DELETE` with Featured Trip & saved-trip FK guards), Maximum Distance configuration, Featured Recommended Trip management, and Registered Users search.

## 3. Database Structure (Strictly 4 ER Entities)

Defined in [database/schema.sql](database/schema.sql) and [database/migrate_v2.sql](database/migrate_v2.sql):
1. **`USER`** (`User_ID`, `Name`, `Phone_Number`, `Password_Hash`)
2. **`PLACE`** (`Place_ID`, `Place_Name`, `Place_Type`, `Address`, `Latitude`, `Longitude`)
3. **`TRIP`** (`Trip_ID`, `User_ID`, `Starting_Location`, `Trip_Status`, `Total_Distance_Km`, `Estimated_Time`, `Created_At`, `Completed_At`, `App_Rating`, `Rated_At`)
4. **`TRIP_PLACE`** (`Trip_Place_ID`, `Trip_ID`, `Place_ID`, `Stop_Order`, `Distance_From_Previous_Stop`, `Stop_Status`, `Arrived_At`)

## 4. Local Setup & Running on Windows

### Step 1: Database Setup (MySQL Workbench / CLI)
1. Ensure database `tripflow` exists and run:
   - For a fresh setup: `database/schema.sql`, then `database/seed_places.sql`.
   - For an existing `tripflow` database: run `database/migrate_v2.sql` (non-destructive; safely adds missing v2 columns including `App_Rating` and `Rated_At`), then `database/seed_places.sql`.

### Step 2: Python Environment & `.env`
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```
Copy `.env.example` to `.env` and fill in your local values (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=tripflow`, `SESSION_SECRET`, `ADMIN_PHONE`, `ADMIN_PASSWORD_HASH`, and `GOOGLE_MAPS_DEMO_KEY` or `GOOGLE_MAPS_API_KEY` + `GOOGLE_MAPS_BROWSER_KEY`).

### Step 3: Start TripFlow
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```
Open `http://127.0.0.1:8000/` in your browser.

### Step 4: Run Safe Automated Tests (Mocked DB / No Live Mutations)
```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```
