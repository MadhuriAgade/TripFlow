/* =========================================================
   TripFlow User Dashboard & Active Trip Tracking (dashboard.html)
   Connected to /api/auth/* and /api/trips/*
   ========================================================= */

(function () {
  const userAuthGate = document.getElementById("userAuthGate");
  const userAuthNotice = document.getElementById("userAuthNotice");
  const userAuthActions = document.getElementById("userAuthActions");
  const userDashboardWorkspace = document.getElementById("userDashboardWorkspace");
  const dashboardUserName = document.getElementById("dashboardUserName");
  const userLogoutBtn = document.getElementById("userLogoutBtn");
  const dashboardGlobalStatus = document.getElementById("dashboardGlobalStatus");

  const statUpcomingCount = document.getElementById("statUpcomingCount");
  const statActiveCount = document.getElementById("statActiveCount");
  const statCompletedCount = document.getElementById("statCompletedCount");
  const statAllTripsCount = document.getElementById("statAllTripsCount");

  const tripCompletedThankYou = document.getElementById("tripCompletedThankYou");
  const completionTitle = document.getElementById("completionTitle");
  const completionMessage = document.getElementById("completionMessage");

  const activeTripProgressBadge = document.getElementById("activeTripProgressBadge");
  const activeTripEmpty = document.getElementById("activeTripEmpty");
  const activeTripContent = document.getElementById("activeTripContent");
  const activeTripHeading = document.getElementById("activeTripHeading");
  const activeTripMeta = document.getElementById("activeTripMeta");
  const activeTripProgressBar = document.getElementById("activeTripProgressBar");
  const nextDestinationBox = document.getElementById("nextDestinationBox");
  const nextStopName = document.getElementById("nextStopName");
  const nextStopAddress = document.getElementById("nextStopAddress");
  const checkGpsProximityBtn = document.getElementById("checkGpsProximityBtn");
  const markNextArrivedBtn = document.getElementById("markNextArrivedBtn");
  const gpsStatusMessage = document.getElementById("gpsStatusMessage");
  const activeTripStopsList = document.getElementById("activeTripStopsList");
  const completeTripBtn = document.getElementById("completeTripBtn");

  const upcomingBadgeCount = document.getElementById("upcomingBadgeCount");
  const upcomingTripsList = document.getElementById("upcomingTripsList");
  const completedBadgeCount = document.getElementById("completedBadgeCount");
  const completedTripsList = document.getElementById("completedTripsList");

  let activeTrip = null;
  let allTripsData = null;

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

  function calculateGpsDistanceKm(lat1, lng1, lat2, lng2) {
    const toRad = Math.PI / 180;
    const earthRadiusKm = 6371;
    const dLat = (lat2 - lat1) * toRad;
    const dLng = (lng2 - lng1) * toRad;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) *
        Math.cos(lat2 * toRad) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDisplayDate(isoText) {
    if (!isoText) {
      return "";
    }
    try {
      const dt = new Date(isoText);
      if (Number.isNaN(dt.getTime())) {
        return isoText;
      }
      return dt.toLocaleString();
    } catch (error) {
      return isoText;
    }
  }

  async function verifyUserSession() {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
      });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("application/json")) {
        userAuthNotice.textContent =
          "My Trips requires the TripFlow FastAPI backend server. Please start the backend and log in.";
        userAuthActions.hidden = false;
        return false;
      }

      const session = await response.json();
      if (!session.authenticated) {
        userAuthNotice.textContent =
          "Please log in with your TripFlow user account to view and track your trips.";
        userAuthActions.hidden = false;
        return false;
      }

      if (session.role === "admin") {
        window.location.href = "admin.html";
        return false;
      }

      dashboardUserName.textContent = session.name || "Traveler";
      userAuthGate.hidden = true;
      userDashboardWorkspace.hidden = false;
      if (userLogoutBtn) {
        userLogoutBtn.hidden = false;
      }
      return true;
    } catch (error) {
      userAuthNotice.textContent =
        "Unable to verify your session. Ensure the TripFlow backend is running.";
      userAuthActions.hidden = false;
      return false;
    }
  }

  function renderActiveTripPanel(trip) {
    activeTrip = trip || null;
    gpsStatusMessage.textContent = "";

    if (!activeTrip) {
      activeTripProgressBadge.textContent = "No Active Trip";
      activeTripEmpty.hidden = false;
      activeTripContent.hidden = true;
      return;
    }

    activeTripEmpty.hidden = true;
    activeTripContent.hidden = false;

    const arrivedCount = activeTrip.arrived_stops || 0;
    const totalCount = activeTrip.total_stops || 0;
    const pct = totalCount > 0 ? Math.round((arrivedCount / totalCount) * 100) : 0;

    activeTripProgressBadge.textContent =
      arrivedCount + " of " + totalCount + " arrived (" + pct + "%)";
    activeTripHeading.textContent =
      "Trip #" + activeTrip.Trip_ID + " — From " + activeTrip.Starting_Location;
    activeTripMeta.textContent =
      activeTrip.Total_Distance_Km +
      " km • " +
      activeTrip.Estimated_Time +
      " • Started from " +
      activeTrip.Starting_Location;
    activeTripProgressBar.style.width = pct + "%";

    const nextStop = activeTrip.next_pending_stop;
    if (nextStop) {
      nextDestinationBox.hidden = false;
      nextStopName.textContent =
        "Stop " + nextStop.Stop_Order + ": " + nextStop.Place_Name;
      nextStopAddress.textContent =
        nextStop.Address +
        (nextStop.Distance_From_Previous_Stop
          ? " (" + nextStop.Distance_From_Previous_Stop + " km from previous stop)"
          : "");
      markNextArrivedBtn.disabled = false;
      markNextArrivedBtn.textContent = "Mark Arrived";
      checkGpsProximityBtn.disabled = false;
    } else {
      nextDestinationBox.hidden = true;
    }

    activeTripStopsList.textContent = "";
    (activeTrip.stops || []).forEach(function (stop) {
      const li = document.createElement("li");
      const isArrived = stop.Stop_Status === "Arrived";
      li.className = "active-stop-item" + (isArrived ? " is-arrived" : "");

      const mainInfo = document.createElement("div");
      mainInfo.className = "active-stop-main";

      const titleRow = document.createElement("div");
      titleRow.className = "active-stop-title-row";

      const orderSpan = document.createElement("span");
      orderSpan.className = "stop-number";
      orderSpan.textContent = String(stop.Stop_Order);

      const nameEl = document.createElement("strong");
      nameEl.textContent = stop.Place_Name;

      const statusBadge = document.createElement("span");
      statusBadge.className =
        "destination-type " + (isArrived ? "type-religious" : "type-tourist");
      statusBadge.textContent = isArrived ? "Arrived" : "Pending";

      titleRow.appendChild(orderSpan);
      titleRow.appendChild(nameEl);
      titleRow.appendChild(statusBadge);

      const subEl = document.createElement("p");
      subEl.className = "field-hint";
      subEl.textContent =
        stop.Address +
        (isArrived && stop.Arrived_At
          ? " • Arrived: " + formatDisplayDate(stop.Arrived_At)
          : "");

      mainInfo.appendChild(titleRow);
      mainInfo.appendChild(subEl);
      li.appendChild(mainInfo);

      if (!isArrived) {
        const stopArriveBtn = document.createElement("button");
        stopArriveBtn.type = "button";
        stopArriveBtn.className = "btn btn-outline btn-sm";
        stopArriveBtn.textContent = "Mark Arrived";
        stopArriveBtn.addEventListener("click", function () {
          markStopAsArrived(activeTrip.Trip_ID, stop.Place_ID, stopArriveBtn);
        });
        li.appendChild(stopArriveBtn);
      }

      activeTripStopsList.appendChild(li);
    });

    completeTripBtn.disabled = !activeTrip.can_complete;
    completeTripBtn.textContent = activeTrip.can_complete
      ? "Complete Trip"
      : "Visit All Destinations to Complete (" +
        arrivedCount +
        "/" +
        totalCount +
        ")";
  }

  function renderUpcomingTrips(upcoming) {
    upcomingBadgeCount.textContent = String(upcoming.length);
    upcomingTripsList.textContent = "";

    if (upcoming.length === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "summary-placeholder";
      emptyBox.textContent =
        "No upcoming saved trips. Calculate and save a route in the Trip Planner.";
      upcomingTripsList.appendChild(emptyBox);
      return;
    }

    upcoming.forEach(function (trip) {
      const card = document.createElement("article");
      card.className = "trip-history-item";

      const header = document.createElement("div");
      header.className = "trip-history-item-top";

      const title = document.createElement("strong");
      title.className = "trip-history-title";
      title.textContent =
        "Trip #" + trip.Trip_ID + " • From " + trip.Starting_Location;

      const meta = document.createElement("span");
      meta.className = "count-badge";
      meta.textContent =
        trip.Total_Distance_Km + " km • " + trip.Estimated_Time;

      header.appendChild(title);
      header.appendChild(meta);

      const stopsSummary = document.createElement("p");
      stopsSummary.className = "field-hint";
      stopsSummary.textContent =
        "Stops (" +
        trip.total_stops +
        "): " +
        (trip.stops || [])
          .map(function (s) {
            return s.Stop_Order + ". " + s.Place_Name;
          })
          .join(" → ");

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
      card.appendChild(header);
      card.appendChild(stopsSummary);
      card.appendChild(actions);
      upcomingTripsList.appendChild(card);
    });
  }

  function renderCompletedTrips(completed) {
    completedBadgeCount.textContent = String(completed.length);
    completedTripsList.textContent = "";

    if (completed.length === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "summary-placeholder";
      emptyBox.textContent =
        "No completed trips yet. Finish an active trip to see your travel history here.";
      completedTripsList.appendChild(emptyBox);
      return;
    }

    completed.forEach(function (trip) {
      const card = document.createElement("article");
      card.className = "trip-history-item is-completed";

      const header = document.createElement("div");
      header.className = "trip-history-item-top";

      const title = document.createElement("strong");
      title.className = "trip-history-title";
      title.textContent =
        "Trip #" + trip.Trip_ID + " • From " + trip.Starting_Location;

      const badge = document.createElement("span");
      badge.className = "destination-type type-religious";
      badge.textContent = "Completed";

      header.appendChild(title);
      header.appendChild(badge);

      const meta = document.createElement("p");
      meta.className = "field-hint";
      meta.textContent =
        trip.Total_Distance_Km +
        " km • " +
        trip.Estimated_Time +
        (trip.Completed_At
          ? " • Completed: " + formatDisplayDate(trip.Completed_At)
          : "");

      const stopsSummary = document.createElement("p");
      stopsSummary.className = "field-hint";
      stopsSummary.textContent =
        "Visited: " +
        (trip.stops || [])
          .map(function (s) {
            return s.Place_Name;
          })
          .join(" → ");

      card.appendChild(header);
      card.appendChild(meta);
      card.appendChild(stopsSummary);
      completedTripsList.appendChild(card);
    });
  }

  async function loadUserTrips() {
    clearStatus(dashboardGlobalStatus);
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
          data.detail || "Unable to load your saved trips."
        );
        return;
      }

      allTripsData = data;
      const upcoming = data.upcoming || [];
      const activeList = data.active || [];
      const completed = data.completed || [];
      const allTrips = data.trips || [];

      statUpcomingCount.textContent = String(upcoming.length);
      statActiveCount.textContent = String(activeList.length);
      statCompletedCount.textContent = String(completed.length);
      statAllTripsCount.textContent = String(allTrips.length);

      renderActiveTripPanel(data.resume_trip || activeList[0] || null);
      renderUpcomingTrips(upcoming);
      renderCompletedTrips(completed);
    } catch (error) {
      setStatus(
        dashboardGlobalStatus,
        "error",
        "Network error while loading your trips."
      );
    }
  }

  async function startSavedTrip(tripId, buttonEl) {
    clearStatus(dashboardGlobalStatus);
    tripCompletedThankYou.hidden = true;
    buttonEl.disabled = true;
    buttonEl.textContent = "Starting...";

    try {
      const response = await fetch("/api/trips/" + tripId + "/start", {
        method: "PUT",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) {
        setStatus(
          dashboardGlobalStatus,
          "error",
          data.detail || "Could not start this trip."
        );
        buttonEl.disabled = false;
        buttonEl.textContent = "Start Trip";
        return;
      }

      setStatus(
        dashboardGlobalStatus,
        "success",
        data.message || "Trip started! Mark destinations as you arrive."
      );
      await loadUserTrips();
      document
        .getElementById("activeTripSection")
        .scrollIntoView({ behavior: "smooth" });
    } catch (error) {
      setStatus(
        dashboardGlobalStatus,
        "error",
        "Network error while starting trip."
      );
      buttonEl.disabled = false;
      buttonEl.textContent = "Start Trip";
    }
  }

  async function markStopAsArrived(tripId, placeId, buttonEl) {
    clearStatus(dashboardGlobalStatus);
    if (buttonEl) {
      buttonEl.disabled = true;
      buttonEl.textContent = "Saving...";
    }

    try {
      const response = await fetch(
        "/api/trips/" + tripId + "/stops/" + placeId + "/arrive",
        {
          method: "PUT",
          credentials: "same-origin",
        }
      );
      const data = await response.json();
      if (!response.ok) {
        setStatus(
          dashboardGlobalStatus,
          "error",
          data.detail || "Unable to mark destination as arrived."
        );
        if (buttonEl) {
          buttonEl.disabled = false;
          buttonEl.textContent = "Mark Arrived";
        }
        return;
      }

      setStatus(
        dashboardGlobalStatus,
        "success",
        data.message || "Arrival saved."
      );
      await loadUserTrips();
    } catch (error) {
      setStatus(
        dashboardGlobalStatus,
        "error",
        "Network error while updating stop arrival."
      );
      if (buttonEl) {
        buttonEl.disabled = false;
        buttonEl.textContent = "Mark Arrived";
      }
    }
  }

  async function completeActiveTrip() {
    if (!activeTrip) {
      return;
    }
    clearStatus(dashboardGlobalStatus);
    completeTripBtn.disabled = true;
    completeTripBtn.textContent = "Completing...";

    try {
      const response = await fetch(
        "/api/trips/" + activeTrip.Trip_ID + "/complete",
        {
          method: "PUT",
          credentials: "same-origin",
        }
      );
      const data = await response.json();
      if (!response.ok) {
        setStatus(
          dashboardGlobalStatus,
          "error",
          data.detail || "Cannot complete trip yet."
        );
        await loadUserTrips();
        return;
      }

      const doneTrip = data.trip || activeTrip;
      completionTitle.textContent = "Thank You for Travelling with TripFlow!";
      completionMessage.textContent =
        "Trip #" +
        doneTrip.Trip_ID +
        " from " +
        doneTrip.Starting_Location +
        " (" +
        doneTrip.Total_Distance_Km +
        " km, " +
        doneTrip.Estimated_Time +
        ") has been completed and saved to your history.";
      tripCompletedThankYou.hidden = false;

      setStatus(
        dashboardGlobalStatus,
        "success",
        data.message || "Trip completed successfully."
      );
      await loadUserTrips();
    } catch (error) {
      setStatus(
        dashboardGlobalStatus,
        "error",
        "Network error while completing trip."
      );
      await loadUserTrips();
    }
  }

  if (markNextArrivedBtn) {
    markNextArrivedBtn.addEventListener("click", function () {
      if (activeTrip && activeTrip.next_pending_stop) {
        markStopAsArrived(
          activeTrip.Trip_ID,
          activeTrip.next_pending_stop.Place_ID,
          markNextArrivedBtn
        );
      }
    });
  }

  if (checkGpsProximityBtn) {
    checkGpsProximityBtn.addEventListener("click", function () {
      if (!activeTrip || !activeTrip.next_pending_stop) {
        return;
      }
      const nextStop = activeTrip.next_pending_stop;
      if (
        typeof nextStop.Latitude !== "number" ||
        typeof nextStop.Longitude !== "number"
      ) {
        gpsStatusMessage.textContent =
          "GPS coordinates are unavailable for " +
          nextStop.Place_Name +
          ". Use Mark Arrived to confirm manually.";
        return;
      }
      if (!navigator.geolocation) {
        gpsStatusMessage.textContent =
          "Browser geolocation is not supported on this device. Use Mark Arrived to confirm manually.";
        return;
      }

      checkGpsProximityBtn.disabled = true;
      gpsStatusMessage.textContent = "Checking your live GPS location...";
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          checkGpsProximityBtn.disabled = false;
          const distKm = calculateGpsDistanceKm(
            pos.coords.latitude,
            pos.coords.longitude,
            nextStop.Latitude,
            nextStop.Longitude
          );
          const distMeters = Math.round(distKm * 1000);
          if (distKm <= 0.5) {
            gpsStatusMessage.textContent =
              "You are within " +
              distMeters +
              " m of " +
              nextStop.Place_Name +
              ". Confirming arrival...";
            markStopAsArrived(
              activeTrip.Trip_ID,
              nextStop.Place_ID,
              markNextArrivedBtn
            );
          } else {
            gpsStatusMessage.textContent =
              "Current GPS distance to " +
              nextStop.Place_Name +
              ": " +
              distKm.toFixed(2) +
              " km (outside 500 m auto-arrival radius). You can use Mark Arrived manually anytime.";
          }
        },
        function () {
          checkGpsProximityBtn.disabled = false;
          gpsStatusMessage.textContent =
            "Location permission denied or unavailable. Use Mark Arrived to confirm manually.";
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  }

  if (completeTripBtn) {
    completeTripBtn.addEventListener("click", completeActiveTrip);
  }

  if (userLogoutBtn) {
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
  }

  verifyUserSession().then(function (ok) {
    if (ok) {
      loadUserTrips();
    }
  });
})();
