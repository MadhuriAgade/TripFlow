/* =========================================================
   TripFlow Admin Dashboard Controls (admin.html)
   Protected by FastAPI /api/auth/me and /api/admin/* endpoints
   ========================================================= */

(function () {
  const adminAuthGate = document.getElementById("adminAuthGate");
  const adminAuthNotice = document.getElementById("adminAuthNotice");
  const adminWorkspace = document.getElementById("adminWorkspace");
  const adminSessionName = document.getElementById("adminSessionName");
  const adminLogoutBtn = document.getElementById("adminLogoutBtn");
  const adminGlobalStatus = document.getElementById("adminGlobalStatus");

  const statTotalUsers = document.getElementById("statTotalUsers");
  const statTotalPlaces = document.getElementById("statTotalPlaces");
  const statTotalTrips = document.getElementById("statTotalTrips");
  const statMaxDistance = document.getElementById("statMaxDistance");

  const maxDistanceForm = document.getElementById("maxDistanceForm");
  const adminMaxDistanceInput = document.getElementById("adminMaxDistanceInput");
  const maxDistanceStatus = document.getElementById("maxDistanceStatus");

  const recommendedTripForm = document.getElementById("recommendedTripForm");
  const adminRecTitleInput = document.getElementById("adminRecTitleInput");
  const adminRecSubtitleInput = document.getElementById("adminRecSubtitleInput");
  const adminRecPlacesInput = document.getElementById("adminRecPlacesInput");
  const recommendedTripStatus = document.getElementById("recommendedTripStatus");

  const adminUsersCountBadge = document.getElementById("adminUsersCountBadge");
  const adminUsersTableBody = document.getElementById("adminUsersTableBody");

  function setStatus(element, type, message) {
    element.className = "form-status";
    if (type === "error") {
      element.classList.add("status-error");
    } else if (type === "success") {
      element.classList.add("status-success");
    }
    element.textContent = message;
  }

  function clearStatus(element) {
    element.className = "form-status";
    element.textContent = "";
  }

  async function verifyAdminSession() {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
      });

      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("application/json")) {
        adminAuthNotice.textContent =
          "Administrator authentication requires the FastAPI backend. Redirecting to login...";
        setTimeout(function () {
          window.location.href = "login.html";
        }, 1200);
        return false;
      }

      const session = await response.json();
      if (!session.authenticated || session.role !== "admin") {
        window.location.href = "login.html";
        return false;
      }

      adminSessionName.textContent = session.name || "Administrator";
      adminAuthGate.hidden = true;
      adminWorkspace.hidden = false;
      return true;
    } catch (error) {
      adminAuthNotice.textContent =
        "Unable to verify administrator session. Please login via the FastAPI server.";
      return false;
    }
  }

  async function loadDashboardData() {
    try {
      const response = await fetch("/api/admin/dashboard", {
        credentials: "same-origin",
      });

      if (response.status === 401 || response.status === 403) {
        window.location.href = "login.html";
        return;
      }

      const data = await response.json();
      if (!response.ok) {
        setStatus(
          adminGlobalStatus,
          "error",
          data.detail || "Unable to load admin dashboard summary."
        );
        return;
      }

      statTotalUsers.textContent = String(data.total_users);
      statTotalPlaces.textContent = String(data.total_places);
      statTotalTrips.textContent = String(data.total_trips);
      statMaxDistance.textContent = data.max_distance_km + " km";
      adminMaxDistanceInput.value = String(data.max_distance_km);

      if (data.recommended_trip) {
        adminRecTitleInput.value = data.recommended_trip.title || "";
        adminRecSubtitleInput.value = data.recommended_trip.subtitle || "";
        adminRecPlacesInput.value = (
          data.recommended_trip.place_names || []
        ).join("\n");
      }
    } catch (error) {
      setStatus(
        adminGlobalStatus,
        "error",
        "Error loading dashboard data from backend."
      );
    }
  }

  async function loadRegisteredUsers() {
    try {
      const response = await fetch("/api/admin/users", {
        credentials: "same-origin",
      });

      if (response.status === 401 || response.status === 403) {
        window.location.href = "login.html";
        return;
      }

      const data = await response.json();
      if (!response.ok) {
        setStatus(
          adminGlobalStatus,
          "error",
          data.detail || "Unable to load registered users."
        );
        return;
      }

      const users = data.users || [];
      adminUsersCountBadge.textContent =
        users.length + (users.length === 1 ? " user" : " users");
      adminUsersTableBody.textContent = "";

      if (users.length === 0) {
        const emptyRow = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 3;
        td.textContent = "No registered users found yet.";
        emptyRow.appendChild(td);
        adminUsersTableBody.appendChild(emptyRow);
        return;
      }

      users.forEach(function (user) {
        const row = document.createElement("tr");

        const idCell = document.createElement("td");
        idCell.textContent = String(user.User_ID);

        const nameCell = document.createElement("td");
        nameCell.textContent = user.Name;

        const phoneCell = document.createElement("td");
        phoneCell.textContent = user.Phone_Number;

        row.appendChild(idCell);
        row.appendChild(nameCell);
        row.appendChild(phoneCell);
        adminUsersTableBody.appendChild(row);
      });
    } catch (error) {
      adminUsersTableBody.textContent = "";
      const row = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 3;
      td.textContent = "Unable to load user list.";
      row.appendChild(td);
      adminUsersTableBody.appendChild(row);
    }
  }

  maxDistanceForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    clearStatus(maxDistanceStatus);

    const parsedDistance = Number(adminMaxDistanceInput.value);
    if (!Number.isInteger(parsedDistance) || parsedDistance <= 0) {
      setStatus(
        maxDistanceStatus,
        "error",
        "Please enter a valid whole number greater than 0 km."
      );
      return;
    }

    try {
      const response = await fetch("/api/admin/max-distance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ max_distance_km: parsedDistance }),
      });
      const data = await response.json();

      if (!response.ok) {
        setStatus(
          maxDistanceStatus,
          "error",
          data.detail || "Could not update maximum distance."
        );
        return;
      }

      statMaxDistance.textContent = data.max_distance_km + " km";
      setStatus(
        maxDistanceStatus,
        "success",
        data.message || "Maximum distance updated."
      );
    } catch (error) {
      setStatus(
        maxDistanceStatus,
        "error",
        "Network error while updating maximum distance."
      );
    }
  });

  recommendedTripForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    clearStatus(recommendedTripStatus);

    const title = adminRecTitleInput.value.trim();
    const subtitle = adminRecSubtitleInput.value.trim();
    const placeNames = adminRecPlacesInput.value
      .split(/\r?\n/)
      .map(function (line) {
        return line.trim();
      })
      .filter(Boolean);

    if (title.length < 3) {
      setStatus(
        recommendedTripStatus,
        "error",
        "Trip title must be at least 3 characters."
      );
      return;
    }
    if (placeNames.length === 0) {
      setStatus(
        recommendedTripStatus,
        "error",
        "Enter at least one destination name."
      );
      return;
    }

    try {
      const response = await fetch("/api/admin/recommended-trip", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          title: title,
          subtitle: subtitle,
          place_names: placeNames,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setStatus(
          recommendedTripStatus,
          "error",
          data.detail || "Could not update recommended trip."
        );
        return;
      }

      setStatus(
        recommendedTripStatus,
        "success",
        data.message || "Recommended trip updated."
      );
    } catch (error) {
      setStatus(
        recommendedTripStatus,
        "error",
        "Network error while updating recommended trip."
      );
    }
  });

  adminLogoutBtn.addEventListener("click", async function () {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      window.location.href = "login.html";
    }
  });

  verifyAdminSession().then(function (isAdmin) {
    if (isAdmin) {
      loadDashboardData();
      loadRegisteredUsers();
    }
  });
})();
