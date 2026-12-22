# TripFlow 

## 1. Project Overview

During festivals, holidays and special occasions, people often want to visit multiple religious places and tourist attractions in a single day. However, planning such trips can be difficult because visitors have to search for different places, calculate distances and decide the visiting order manually.

Sometimes, people select destinations that are located very far from each other or outside the city, making the trip too long and difficult to complete in a single day. Existing map applications provide routes and directions, but they do not provide a simple system for planning multiple destinations according to a distance limit defined by an administrator.

To solve this problem, we propose **TripFlow**, a web-based application that helps users search for and select multiple tourist and religious places for a single trip.

The system uses Google Maps integration to calculate distances and estimated travel times between selected destinations. The administrator sets the maximum permitted distance for a trip. The system checks whether the total route distance is within the defined limit.

- If the distance is within the permitted limit, the system generates a suitable trip plan.
- If the distance exceeds the permitted limit, the system informs the user that the selected trip is too long.

In this way, TripFlow makes trip planning easier, more organized and time-efficient.

## 2. Project Objectives

The main objective of TripFlow is to develop a simple web-based application that helps users plan visits to multiple tourist and religious places within an administrator-defined distance limit.

The system aims to:

- Provide a platform where users can search for different tourist and religious places.
- Allow users to select multiple destinations for a single trip.
- Display important place details such as name, category, address, description, and photographs.
- Integrate Google Maps to display interactive locations and calculate real driving distances and estimated travel times.
- Allow the administrator to define the maximum permitted distance for a trip.
- Automatically validate the total route distance against the administrator-defined limit.
- Suggest an optimized visiting order for ordinary trips while preserving the traditional Manache 5 Ganpati order.
- Display the complete route, total distance, estimated travel time, and interactive map.
- Allow users to save, start, resume, mark stop arrivals on, and complete their trips.
- Provide an admin panel to manage destination records, maximum permitted distance, and featured trips.

## 3. Functional Modules Breakdown

### Module 1: User Registration & Login Management

This module manages users and administrators accessing TripFlow.

- New users register using their Full Name, 10-digit Phone Number, and Password (hashed with Argon2).
- Users and Administrators log in through a unified login form using Phone Number and Password.
- Server-side signed HttpOnly session cookies isolate user data (`USER` trips) and restrict Admin operations to the configured administrator account.

### Module 2: Place Search, Catalogue & Trip Management

This module allows users to explore destinations, plan routes, and track trips.

- Users search destinations across curated Pune, Maharashtra, and All-India catalogues loaded from MySQL (`PLACE` entity).
- Google Maps (`Routes API v2` + `Maps JavaScript API`) calculates genuine driving routes, ETAs, numbered markers, and polylines.
- Trips staying within the administrator distance limit can be saved (`TRIP` and `TRIP_PLACE`), started, resumed across browser reloads, marked arrived stop-by-stop, and completed.

## 4. Database Structure

Strictly four ER entities in MySQL 8.0 (`database/schema.sql` and `database/seed_places.sql`):

1. `USER` (`User_ID`, `Name`, `Phone_Number`, `Password_Hash`)
2. `PLACE` (`Place_ID`, `Place_Name`, `Place_Type`, `Address`, `Latitude`, `Longitude`)
3. `TRIP` (`Trip_ID`, `User_ID`, `Starting_Location`, `Trip_Status`, `Total_Distance_Km`, `Estimated_Time`, `Created_At`, `Completed_At`)
4. `TRIP_PLACE` (`Trip_Place_ID`, `Trip_ID`, `Place_ID`, `Stop_Order`, `Distance_From_Previous_Stop`, `Stop_Status`, `Arrived_At`)

## 5. Local Setup & Installation

### Prerequisites
- Python 3.10+
- MySQL 8.0 (or MySQL Workbench)
- A Google Maps API key or no-cost Google Maps Demo Key (`GOOGLE_MAPS_DEMO_KEY`)

### Step 1: Database Setup
1. Create the database in MySQL:
   ```sql
   CREATE DATABASE IF NOT EXISTS tripflow;
   ```
2. Run `database/schema.sql` and then `database/seed_places.sql` in MySQL Workbench (if upgrading an older schema with existing tables, run `database/migrate_v2.sql`).

### Step 2: Python Environment Setup
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### Step 3: Environment Configuration (`.env`)
Copy `.env.example` to `.env` in the project root and set:
- MySQL credentials (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=tripflow`)
- `SESSION_SECRET` (random hex secret)
- `ADMIN_PHONE` and `ADMIN_PASSWORD_HASH` (Argon2 hash)
- `GOOGLE_MAPS_DEMO_KEY` (for single-key Maps JS + Routes API v2 prototyping) **or** separate `GOOGLE_MAPS_API_KEY` + `GOOGLE_MAPS_BROWSER_KEY`

### Step 4: Run the Application
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```
Open `http://127.0.0.1:8000/` in your browser.

