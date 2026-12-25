from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from backend.routes import admin, auth, places, routes, trips

app = FastAPI(title="TripFlow Backend")

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(places.router)
app.include_router(routes.router)
app.include_router(trips.router)


@app.get("/api")
def read_api_root():
    """Confirm that the TripFlow backend API is running."""
    return {"message": "TripFlow backend is running."}


@app.get("/health")
def health_check():
    """Return a basic service health status."""
    return {"status": "ok"}


FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
