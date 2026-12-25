/* =========================================================
   TripFlow My Trips Dashboard Controls (dashboard.html)
   Lists Upcoming, Active (In_Progress), and Completed trips
   and starts/resumes navigation on active-trip.html
   ========================================================= */

(function () {
  const dashboardAuthGate = document.getElementById("dashboardAuthGate");
  const dashboardAuthNotice = document.getElementById("dashboardAuthNotice");
  const dashboardLoginPrompt = document.getElementById("dashboardLoginPrompt");
  const dashboardWorkspace = document.getElementById("dashboardWorkspace");
  const dashboardUserName = document.getElementById("dashboardUserName");
  const userLogoutBtn = document.getElementById("userLogoutBtn");
  const dashboardGlobalStatus = document.getElementById("dashboardGlobalStatus");

  const activeCountBadge = document.getElementById("activeCountBadge");
  const activeTripsList = document.getElementById("activeTripsList");
  const upcomingCountBadge = document.getElementById("upcomingCountBadge");
  const upcomingTripsList = document.getElementById("upcomingTripsList");
  const completedCountBadge = document.getElementById("completedCountBadge");
  const completedTripsList = document.getElementById("completedTripsList");

  function setStatus(el, type, message) {
    if (!el) {
      return;
    }
    el.className = "form-status";
    if (type === "error") {
      el.classList.add("status-error");
    } else if (type === "success") {
      el.classList.add("status-success");
    }
    el.textContent = message;
  }

  function clearStatus(el) {
    if (!el) {
      return;
    }
    el.className = "form-status";
    el.textContent = "";
  }

  function formatDisplayDate(isoText) {
    if (!isoText) {
      return "";
    }
    const dt = new Date(isoText);
    if (Number.isNaN(dt.getTime())) {
      return String(isoText);
    }
    return dt.toLocaleString();
  }

  async function verifyUserSession() {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
      });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("application/json")) {
        dashboardAuthNotice.textContent =
          "My Trips requires the TripFlow backend. Please start the FastAPI server and log in.";
        dashboardLoginPrompt.hidden = false;
        return false;
      }

      const session = await response.json();
      if (!session.authenticated || session.role !== "user") {
        dashboardAuthNotice.textContent =
          "Please log in with your TripFlow user account to view and manage your saved trips.";
        dashboardLoginPrompt.hidden = false;
        return false;
      }

      dashboardUserName.textContent = session.name || "TripFlow User";
      dashboardAuthGate.hidden = true;
      dashboardWorkspace.hidden = false;
      return true;
    } catch (error) {
      dashboardAuthNotice.textContent =
        "Unable to verify your session right now. Please make sure the FastAPI server is running.";
      dashboardLoginPrompt.hidden = false;
      return false;
    }
  }

  async function startSavedTrip(tripId, buttonEl) {
    clearStatus(dashboardGlobalStatus);
    if (buttonEl) {
      buttonEl.disabled = true;
      buttonEl.textContent = "Starting...";
    }

    try {
      const response = await fetch("/api/trips/" + tripId + "/start", {
        method: "PUT",
        credentials: "same-origin",
      });
      const contentType = response.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await response.json()
        : null;

      if (response.status === 401 || response.status === 403) {
        window.location.href = "login.html";
        return;
      }

      if (!response.ok) {
        setStatus(
          dashboardGlobalStatus,
          "error",
          (data && data.detail) || "Unable to start trip."
        );
        if (buttonEl) {
          buttonEl.disabled = false;
          buttonEl.textContent = "Start Trip";
        }
        return;
      }

      const targetUrl =
        (data && data.active_trip_url) ||
        "active-trip.html?trip_id=" + tripId;
      window.location.href = targetUrl;
    } catch (error) {
      setStatus(
        dashboardGlobalStatus,
        "error",
        "Network error while starting trip."
      );
      if (buttonEl) {
        buttonEl.disabled = false;
        buttonEl.textContent = "Start Trip";
      }
    }
  }

  function renderActiveTrips(activeList) {
    activeCountBadge.textContent =
      activeList.length + (activeList.length === 1 ? " active" : " active");
    activeTripsList.textContent = "";

    if (activeList.length === 0) {
      const p = document.createElement("p");
      p.className = "field-hint";
      p.textContent =
        "No trip is currently in progress. Start an Upcoming trip below or create a new trip in the Planner.";
      activeTripsList.appendChild(p);
      return;
    }

    activeList.forEach(function (trip) {
      const total = trip.total_stops || 0;
      const arrived = trip.arrived_stops || 0;
      const pending = trip.pending_stops || 0;
      const pct = total > 0 ? Math.round((arrived / total) * 100) : 0;

      const card = document.createElement("div");
      card.className = "trip-history-item";

      const top = document.createElement("div");
      top.className = "trip-history-item-top";

      const title = document.createElement("strong");
      title.className = "trip-history-title";
      title.textContent =
        "Trip #" + trip.Trip_ID + " — From " + trip.Starting_Location;

      const badge = document.createElement("span");
      badge.className = "count-badge";
      badge.textContent = arrived + " of " + total + " completed";

      top.appendChild(title);
      top.appendChild(badge);

      const barWrap = document.createElement("div");
      barWrap.className = "progress-bar-wrap";
      barWrap.style.margin = "8px 0";
      const barFill = document.createElement("div");
      barFill.className = "progress-bar-fill";
      barFill.style.width = pct + "%";
      barWrap.appendChild(barFill);

      const meta = document.createElement("p");
      meta.className = "field-hint";
      const nextStopName = trip.next_pending_stop
        ? "Next stop: " + trip.next_pending_stop.Place_Name
        : "All stops arrived — ready to complete";
      meta.textContent =
        trip.Total_Distance_Km +
        " km • " +
        trip.Estimated_Time +
        " • " +
        pending +
        " remaining • " +
        nextStopName;

      const actions = document.createElement("div");
      actions.className = "planner-actions";

      const resumeLink = document.createElement("a");
      resumeLink.href = "active-trip.html?trip_id=" + trip.Trip_ID;
      resumeLink.className = "btn btn-primary btn-sm";
      resumeLink.textContent = "Resume Trip";

      actions.appendChild(resumeLink);
      card.appendChild(top);
      card.appendChild(barWrap);
      card.appendChild(meta);
      card.appendChild(actions);
      activeTripsList.appendChild(card);
    });
  }

  function renderUpcomingTrips(upcoming) {
    upcomingCountBadge.textContent =
      upcoming.length + (upcoming.length === 1 ? " trip" : " trips");
    upcomingTripsList.textContent = "";

    if (upcoming.length === 0) {
      const p = document.createElement("p");
      p.className = "field-hint";
      p.textContent =
        "No upcoming trips saved yet. Plan a route and click Confirm & Save Trip.";
      upcomingTripsList.appendChild(p);
      return;
    }

    upcoming.forEach(function (trip) {
      const card = document.createElement("div");
      card.className = "trip-history-item";

      const top = document.createElement("div");
      top.className = "trip-history-item-top";

      const title = document.createElement("strong");
      title.className = "trip-history-title";
      title.textContent =
        "Trip #" + trip.Trip_ID + " — From " + trip.Starting_Location;

      const stats = document.createElement("span");
      stats.className = "count-badge";
      stats.textContent = trip.Total_Distance_Km + " km";

      top.appendChild(title);
      top.appendChild(stats);

      const meta = document.createElement("p");
      meta.className = "field-hint";
      const stopNames = (trip.stops || [])
        .map(function (s) {
          return s.Stop_Order + ". " + s.Place_Name;
        })
        .join(" → ");
      meta.textContent = trip.Estimated_Time + " • Stops: " + stopNames;

      const actions = document.createElement("div");
      actions.className = "planner-actions";

      const startBtn = document.createElement("button");
      startBtn.type = "button";
      startBtn.className = "btn btn-primary btn-sm";
      startBtn.textContent = "Start Trip";
      startBtn.addEventListener("click", function () {
        startSavedTrip(trip.Trip_ID, startBtn);
      });

      actions.appendChild(startBtn);
      card.appendChild(top);
      card.appendChild(meta);
      card.appendChild(actions);
      upcomingTripsList.appendChild(card);
    });
  }

  function renderCompletedTrips(completed) {
    completedCountBadge.textContent =
      completed.length +
      (completed.length === 1 ? " completed" : " completed");
    completedTripsList.textContent = "";

    if (completed.length === 0) {
      const p = document.createElement("p");
      p.className = "field-hint";
      p.textContent = "No completed trips yet.";
      completedTripsList.appendChild(p);
      return;
    }

    completed.forEach(function (trip) {
      const card = document.createElement("div");
      card.className = "trip-history-item is-completed";

      const top = document.createElement("div");
      top.className = "trip-history-item-top";

      const title = document.createElement("strong");
      title.className = "trip-history-title";
      title.textContent =
        "Trip #" + trip.Trip_ID + " — From " + trip.Starting_Location;

      const stats = document.createElement("span");
      stats.className = "count-badge";
      stats.textContent = trip.Total_Distance_Km + " km • Completed";

      top.appendChild(title);
      top.appendChild(stats);

      const meta = document.createElement("p");
      meta.className = "field-hint";
      const stopNames = (trip.stops || [])
        .map(function (s) {
          return s.Place_Name;
        })
        .join(", ");
      const completedDate = formatDisplayDate(trip.Completed_At);
      const ratingLabel =
        trip.App_Rating !== null && trip.App_Rating !== undefined
          ? "Rating: " + trip.App_Rating + "/5 stars"
          : "Not rated yet";
      meta.textContent =
        (completedDate ? "Completed on " + completedDate + " • " : "") +
        trip.Estimated_Time +
        " • " +
        ratingLabel +
        " • Visited: " +
        stopNames;

      const actions = document.createElement("div");
      actions.className = "planner-actions";

      const summaryLink = document.createElement("a");
      summaryLink.href = "active-trip.html?trip_id=" + trip.Trip_ID;
      summaryLink.className = "btn btn-outline btn-sm";
      summaryLink.textContent =
        trip.App_Rating !== null && trip.App_Rating !== undefined
          ? "View Trip Summary"
          : "View Summary & Rate";

      actions.appendChild(summaryLink);
      card.appendChild(top);
      card.appendChild(meta);
      card.appendChild(actions);
      completedTripsList.appendChild(card);
    });
  }

  async function loadUserTrips() {
    try {
      const response = await fetch("/api/trips", {
        method: "GET",
        credentials: "same-origin",
      });
      if (response.status === 401 || response.status === 403) {
        window.location.href = "login.html";
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setStatus(
          dashboardGlobalStatus,
          "error",
          data.detail || "Unable to load saved trips."
        );
        return;
      }

      renderActiveTrips(data.active || []);
      renderUpcomingTrips(data.upcoming || []);
      renderCompletedTrips(data.completed || []);
    } catch (error) {
      setStatus(
        dashboardGlobalStatus,
        "error",
        "Network error while loading trips."
      );
    }
  }

  userLogoutBtn.addEventListener("click", async function () {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      window.location.href = "login.html";
    }
  });

  verifyUserSession().then(function (ok) {
    if (ok) {
      loadUserTrips();
    }
  });
})();
