/* =========================================================
   TripFlow Admin Dashboard Controls (admin.html)
   Protected by FastAPI /api/auth/me and /api/admin/* endpoints
   ========================================================= */

(function () {
  const adminAuthGate = document.getElementById("adminAuthGate");
  const adminAuthNotice = document.getElementById("adminAuthNotice");
  const adminWorkspace = document.getElementById("adminWorkspace");
  const adminSessionName = document.getElementById("adminSessionName");
  const adminRefreshBtn = document.getElementById("adminRefreshBtn");
  const adminLogoutBtn = document.getElementById("adminLogoutBtn");
  const adminGlobalStatus = document.getElementById("adminGlobalStatus");

  const statTotalUsers = document.getElementById("statTotalUsers");
  const statTotalPlaces = document.getElementById("statTotalPlaces");
  const statTotalTrips = document.getElementById("statTotalTrips");
  const statMaxDistance = document.getElementById("statMaxDistance");
  const statUpcomingTrips = document.getElementById("statUpcomingTrips");
  const statActiveTrips = document.getElementById("statActiveTrips");
  const statCompletedTrips = document.getElementById("statCompletedTrips");
  const statRatingsSummary = document.getElementById("statRatingsSummary");

  const adminRatingsCountBadge = document.getElementById("adminRatingsCountBadge");
  const adminAverageRatingText = document.getElementById("adminAverageRatingText");
  const adminRatingsTableBody = document.getElementById("adminRatingsTableBody");
  const adminTripsActivityCountBadge = document.getElementById("adminTripsActivityCountBadge");
  const adminTripsTableBody = document.getElementById("adminTripsTableBody");

  const maxDistanceForm = document.getElementById("maxDistanceForm");
  const adminMaxDistanceInput = document.getElementById("adminMaxDistanceInput");
  const maxDistanceStatus = document.getElementById("maxDistanceStatus");

  const recommendedTripForm = document.getElementById("recommendedTripForm");
  const adminRecTitleInput = document.getElementById("adminRecTitleInput");
  const adminRecSubtitleInput = document.getElementById("adminRecSubtitleInput");
  const adminRecPlacesInput = document.getElementById("adminRecPlacesInput");
  const recommendedTripStatus = document.getElementById("recommendedTripStatus");

  const adminUsersCountBadge = document.getElementById("adminUsersCountBadge");
  const adminUserSearchInput = document.getElementById("adminUserSearchInput");
  const adminUsersFilterInfo = document.getElementById("adminUsersFilterInfo");
  const adminUsersTableBody = document.getElementById("adminUsersTableBody");

  const adminPlacesCountBadge = document.getElementById("adminPlacesCountBadge");
  const adminPlaceStatus = document.getElementById("adminPlaceStatus");
  const adminPlaceForm = document.getElementById("adminPlaceForm");
  const adminPlaceNameInput = document.getElementById("adminPlaceNameInput");
  const adminPlaceTypeInput = document.getElementById("adminPlaceTypeInput");
  const adminPlaceAddressInput = document.getElementById("adminPlaceAddressInput");
  const adminPlaceLatInput = document.getElementById("adminPlaceLatInput");
  const adminPlaceLngInput = document.getElementById("adminPlaceLngInput");
  const adminPlaceSubmitBtn = document.getElementById("adminPlaceSubmitBtn");
  const adminPlaceCancelBtn = document.getElementById("adminPlaceCancelBtn");
  const adminPlaceSearchInput = document.getElementById("adminPlaceSearchInput");
  const adminPlaceFilterButtons = document.querySelectorAll("[data-admin-place-type]");
  const adminPlacesFilterInfo = document.getElementById("adminPlacesFilterInfo");
  const adminPlacesTableBody = document.getElementById("adminPlacesTableBody");

  let editingPlaceId = null;
  let pendingDeletePlaceId = null;
  let allAdminPlaces = [];
  let allAdminUsers = [];
  let activePlaceTypeFilter = "all";

  function setStatus(element, type, message) {
    if (!element) {
      return;
    }
    element.className = "form-status";
    if (type === "error") {
      element.classList.add("status-error");
    } else if (type === "success") {
      element.classList.add("status-success");
    }
    element.textContent = message;
  }

  function clearStatus(element) {
    if (!element) {
      return;
    }
    element.className = "form-status";
    element.textContent = "";
  }

  function formatDisplayDate(isoText) {
    if (!isoText) {
      return "--";
    }
    const dt = new Date(isoText);
    if (Number.isNaN(dt.getTime())) {
      return String(isoText);
    }
    return dt.toLocaleString();
  }

  async function fetchAdminJson(url, options) {
    const requestOptions = Object.assign(
      { credentials: "same-origin" },
      options || {}
    );
    const response = await fetch(url, requestOptions);

    if (response.status === 401 || response.status === 403) {
      window.location.href = "login.html";
      return { unauthorized: true, ok: false, status: response.status, data: null };
    }

    const contentType = response.headers.get("content-type") || "";
    let data = null;
    if (contentType.includes("application/json")) {
      try {
        data = await response.json();
      } catch (err) {
        data = null;
      }
    }

    return {
      unauthorized: false,
      ok: response.ok,
      status: response.status,
      data: data,
    };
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

  function renderSubmittedRatings(ratingSummary, ratings) {
    if (!adminRatingsTableBody) {
      return;
    }
    const totalRatings =
      ratingSummary && typeof ratingSummary.total_ratings === "number"
        ? ratingSummary.total_ratings
        : ratings.length;
    const avg =
      ratingSummary && typeof ratingSummary.average_rating === "number"
        ? ratingSummary.average_rating
        : null;

    if (statRatingsSummary) {
      statRatingsSummary.textContent =
        totalRatings > 0 && avg !== null
          ? avg + " / 5 (" + totalRatings + ")"
          : "0 submitted";
    }
    if (adminRatingsCountBadge) {
      adminRatingsCountBadge.textContent =
        totalRatings + (totalRatings === 1 ? " rating" : " ratings");
    }
    if (adminAverageRatingText) {
      adminAverageRatingText.textContent =
        totalRatings > 0 && avg !== null
          ? avg + " ★ (from " + totalRatings + " trip" + (totalRatings === 1 ? "" : "s") + ")"
          : "No ratings yet";
    }

    adminRatingsTableBody.textContent = "";
    if (!ratings || ratings.length === 0) {
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.textContent = "No genuine app ratings submitted yet.";
      emptyRow.appendChild(td);
      adminRatingsTableBody.appendChild(emptyRow);
      return;
    }

      ratings.forEach(function (item) {
      const row = document.createElement("tr");

      const tidCell = document.createElement("td");
      tidCell.textContent = "#" + String(item.Trip_ID);

      const userCell = document.createElement("td");
      userCell.textContent = item.User_Name || "TripFlow User";

      const startCell = document.createElement("td");
      startCell.textContent = item.Starting_Location || "--";

      const distCell = document.createElement("td");
      distCell.textContent = String(item.Total_Distance_Km) + " km";

      const rateCell = document.createElement("td");
      rateCell.textContent = String(item.App_Rating) + " / 5 ★";

      const dateCell = document.createElement("td");
      dateCell.textContent = formatDisplayDate(item.Rated_At);

      row.appendChild(tidCell);
      row.appendChild(userCell);
      row.appendChild(startCell);
      row.appendChild(distCell);
      row.appendChild(rateCell);
      row.appendChild(dateCell);
      adminRatingsTableBody.appendChild(row);
    });
  }

  function renderRecentTripsActivity(recentTrips) {
    if (!adminTripsTableBody) {
      return;
    }
    const items = Array.isArray(recentTrips) ? recentTrips : [];
    if (adminTripsActivityCountBadge) {
      adminTripsActivityCountBadge.textContent =
        items.length + (items.length === 1 ? " trip" : " trips");
    }
    adminTripsTableBody.textContent = "";
    if (items.length === 0) {
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 8;
      td.textContent = "No trip activity recorded yet.";
      emptyRow.appendChild(td);
      adminTripsTableBody.appendChild(emptyRow);
      return;
    }
    items.forEach(function (trip) {
      const row = document.createElement("tr");
      const idCell = document.createElement("td");
      idCell.textContent = "#" + String(trip.Trip_ID);

      const userCell = document.createElement("td");
      userCell.textContent = trip.User_Name || "TripFlow User";

      const startCell = document.createElement("td");
      startCell.textContent = trip.Starting_Location || "--";

      const statusCell = document.createElement("td");
      statusCell.textContent = String(trip.Trip_Status || "Upcoming").replace("_", " ");

      const distCell = document.createElement("td");
      distCell.textContent = String(trip.Total_Distance_Km) + " km";

      const durCell = document.createElement("td");
      durCell.textContent = trip.Estimated_Time || "--";

      const rateCell = document.createElement("td");
      rateCell.textContent =
        trip.App_Rating !== null && trip.App_Rating !== undefined
          ? String(trip.App_Rating) + " ★"
          : "--";

      const createdCell = document.createElement("td");
      createdCell.textContent = formatDisplayDate(trip.Created_At);

      row.appendChild(idCell);
      row.appendChild(userCell);
      row.appendChild(startCell);
      row.appendChild(statusCell);
      row.appendChild(distCell);
      row.appendChild(durCell);
      row.appendChild(rateCell);
      row.appendChild(createdCell);
      adminTripsTableBody.appendChild(row);
    });
  }

  async function loadDashboardData() {
    try {
      const result = await fetchAdminJson("/api/admin/dashboard");
      if (result.unauthorized) {
        return;
      }

      if (!result.ok || !result.data) {
        setStatus(
          adminGlobalStatus,
          "error",
          (result.data && result.data.detail) ||
            "Unable to load admin dashboard summary."
        );
        return;
      }

      const data = result.data;
      statTotalUsers.textContent = String(data.total_users);
      statTotalPlaces.textContent = String(data.total_places);
      statTotalTrips.textContent = String(data.total_trips);
      statMaxDistance.textContent = data.max_distance_km + " km";
      if (statUpcomingTrips) {
        statUpcomingTrips.textContent = String(data.upcoming_trips || 0);
      }
      if (statActiveTrips) {
        statActiveTrips.textContent = String(data.active_trips || 0);
      }
      if (statCompletedTrips) {
        statCompletedTrips.textContent = String(data.completed_trips || 0);
      }

      adminMaxDistanceInput.value = String(data.max_distance_km);

      if (data.recommended_trip) {
        adminRecTitleInput.value = data.recommended_trip.title || "";
        adminRecSubtitleInput.value = data.recommended_trip.subtitle || "";
        adminRecPlacesInput.value = (
          data.recommended_trip.place_names || []
        ).join("\n");
      }

      renderSubmittedRatings(data.rating_summary || null, data.submitted_ratings || []);
      renderRecentTripsActivity(data.recent_trips || []);
    } catch (error) {
      setStatus(
        adminGlobalStatus,
        "error",
        "Error loading dashboard data from backend."
      );
    }
  }

  function renderRegisteredUsersTable() {
    if (!adminUsersTableBody) {
      return;
    }

    const query = adminUserSearchInput
      ? adminUserSearchInput.value.trim().toLowerCase()
      : "";
    const filteredUsers = allAdminUsers.filter(function (user) {
      if (!query) {
        return true;
      }
      return (
        String(user.Name || "").toLowerCase().includes(query) ||
        String(user.Phone_Number || "").toLowerCase().includes(query) ||
        String(user.User_ID || "").includes(query)
      );
    });

    adminUsersCountBadge.textContent =
      allAdminUsers.length +
      (allAdminUsers.length === 1 ? " user" : " users");

    if (adminUsersFilterInfo) {
      adminUsersFilterInfo.textContent = query
        ? "Showing " +
          filteredUsers.length +
          " of " +
          allAdminUsers.length +
          " registered users"
        : "";
    }

    adminUsersTableBody.textContent = "";

    if (filteredUsers.length === 0) {
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 4;
      td.textContent =
        allAdminUsers.length === 0
          ? "No registered users found yet."
          : "No registered users match your search.";
      emptyRow.appendChild(td);
      adminUsersTableBody.appendChild(emptyRow);
      return;
    }

    filteredUsers.forEach(function (user) {
      const row = document.createElement("tr");

      const idCell = document.createElement("td");
      idCell.textContent = String(user.User_ID);

      const nameCell = document.createElement("td");
      nameCell.textContent = user.Name;

      const phoneCell = document.createElement("td");
      phoneCell.textContent = user.Phone_Number;

      const roleCell = document.createElement("td");
      roleCell.textContent = user.Role || "User";

      row.appendChild(idCell);
      row.appendChild(nameCell);
      row.appendChild(phoneCell);
      row.appendChild(roleCell);
      adminUsersTableBody.appendChild(row);
    });
  }

  async function loadRegisteredUsers() {
    try {
      const result = await fetchAdminJson("/api/admin/users");
      if (result.unauthorized) {
        return;
      }

      if (!result.ok || !result.data) {
        setStatus(
          adminGlobalStatus,
          "error",
          (result.data && result.data.detail) ||
            "Unable to load registered users."
        );
        return;
      }

      allAdminUsers = result.data.users || [];
      renderRegisteredUsersTable();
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
    if (
      !Number.isInteger(parsedDistance) ||
      parsedDistance <= 0 ||
      parsedDistance > 20000
    ) {
      setStatus(
        maxDistanceStatus,
        "error",
        "Please enter a whole number between 1 and 20,000 km."
      );
      return;
    }

    const submitBtn = maxDistanceForm.querySelector("button[type='submit']");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Updating...";
    }

    try {
      const result = await fetchAdminJson("/api/admin/max-distance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ max_distance_km: parsedDistance }),
      });
      if (result.unauthorized) {
        return;
      }

      if (!result.ok || !result.data) {
        setStatus(
          maxDistanceStatus,
          "error",
          (result.data && result.data.detail) ||
            "Could not update maximum distance."
        );
        return;
      }

      statMaxDistance.textContent = result.data.max_distance_km + " km";
      setStatus(
        maxDistanceStatus,
        "success",
        result.data.message || "Maximum distance updated."
      );
    } catch (error) {
      setStatus(
        maxDistanceStatus,
        "error",
        "Network error while updating maximum distance."
      );
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Update Maximum Distance";
      }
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

    if (title.length < 3 || title.length > 120) {
      setStatus(
        recommendedTripStatus,
        "error",
        "Trip title must be between 3 and 120 characters."
      );
      return;
    }
    if (subtitle.length > 255) {
      setStatus(
        recommendedTripStatus,
        "error",
        "Subtitle must be 255 characters or fewer."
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

    const submitBtn = recommendedTripForm.querySelector("button[type='submit']");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Updating...";
    }

    try {
      const result = await fetchAdminJson("/api/admin/recommended-trip", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title,
          subtitle: subtitle,
          place_names: placeNames,
        }),
      });
      if (result.unauthorized) {
        return;
      }

      if (!result.ok || !result.data) {
        setStatus(
          recommendedTripStatus,
          "error",
          (result.data && result.data.detail) ||
            "Could not update recommended trip."
        );
        return;
      }

      setStatus(
        recommendedTripStatus,
        "success",
        result.data.message || "Recommended trip updated."
      );
    } catch (error) {
      setStatus(
        recommendedTripStatus,
        "error",
        "Network error while updating recommended trip."
      );
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Update Recommended Trip";
      }
    }
  });

  function resetPlaceForm() {
    editingPlaceId = null;
    if (adminPlaceForm) {
      adminPlaceForm.reset();
    }
    if (adminPlaceSubmitBtn) {
      adminPlaceSubmitBtn.textContent = "Add Destination";
    }
    if (adminPlaceCancelBtn) {
      adminPlaceCancelBtn.hidden = true;
    }
  }

  function startEditPlace(place) {
    pendingDeletePlaceId = null;
    editingPlaceId = place.Place_ID;
    adminPlaceNameInput.value = place.Place_Name || "";
    adminPlaceTypeInput.value = place.Place_Type || "Tourist";
    adminPlaceAddressInput.value = place.Address || "";
    adminPlaceLatInput.value =
      place.Latitude !== null && place.Latitude !== undefined
        ? String(place.Latitude)
        : "";
    adminPlaceLngInput.value =
      place.Longitude !== null && place.Longitude !== undefined
        ? String(place.Longitude)
        : "";
    adminPlaceSubmitBtn.textContent = "Save Destination Changes";
    adminPlaceCancelBtn.hidden = false;
    clearStatus(adminPlaceStatus);
    renderAdminPlacesTable();
    adminPlaceForm.scrollIntoView({ behavior: "smooth" });
  }

  async function deleteAdminPlace(place, triggerBtn) {
    clearStatus(adminPlaceStatus);
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = "Deleting...";
    }

    try {
      const result = await fetchAdminJson("/api/admin/places/" + place.Place_ID, {
        method: "DELETE",
      });
      if (result.unauthorized) {
        return;
      }

      if (!result.ok || !result.data) {
        setStatus(
          adminPlaceStatus,
          "error",
          (result.data && result.data.detail) ||
            "Unable to delete destination."
        );
        pendingDeletePlaceId = null;
        renderAdminPlacesTable();
        return;
      }

      if (editingPlaceId === place.Place_ID) {
        resetPlaceForm();
      }
      pendingDeletePlaceId = null;
      setStatus(
        adminPlaceStatus,
        "success",
        result.data.message || "Destination deleted successfully."
      );
      await loadAdminPlaces();
      await loadDashboardData();
    } catch (error) {
      setStatus(
        adminPlaceStatus,
        "error",
        "Network error while deleting destination."
      );
      pendingDeletePlaceId = null;
      renderAdminPlacesTable();
    }
  }

  function renderAdminPlacesTable() {
    if (!adminPlacesTableBody) {
      return;
    }

    const query = adminPlaceSearchInput
      ? adminPlaceSearchInput.value.trim().toLowerCase()
      : "";
    const filteredPlaces = allAdminPlaces.filter(function (place) {
      const matchesType =
        activePlaceTypeFilter === "all" ||
        place.Place_Type === activePlaceTypeFilter;
      const matchesQuery =
        query === "" ||
        String(place.Place_Name || "").toLowerCase().includes(query) ||
        String(place.Address || "").toLowerCase().includes(query);
      return matchesType && matchesQuery;
    });

    adminPlacesCountBadge.textContent =
      allAdminPlaces.length +
      (allAdminPlaces.length === 1 ? " destination" : " destinations");

    if (adminPlacesFilterInfo) {
      adminPlacesFilterInfo.textContent =
        "Showing " +
        filteredPlaces.length +
        " of " +
        allAdminPlaces.length +
        " destinations";
    }

    adminPlacesTableBody.textContent = "";

    if (filteredPlaces.length === 0) {
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.textContent =
        allAdminPlaces.length === 0
          ? "No destinations found in database."
          : "No destinations match the selected search or type filter.";
      emptyRow.appendChild(td);
      adminPlacesTableBody.appendChild(emptyRow);
      return;
    }

    filteredPlaces.forEach(function (place) {
      const row = document.createElement("tr");

      const idCell = document.createElement("td");
      idCell.textContent = String(place.Place_ID);

      const nameCell = document.createElement("td");
      nameCell.textContent = place.Place_Name;

      const typeCell = document.createElement("td");
      const typeSpan = document.createElement("span");
      typeSpan.className =
        "destination-type " +
        (place.Place_Type === "Religious" ? "type-religious" : "type-tourist");
      typeSpan.textContent = place.Place_Type;
      typeCell.appendChild(typeSpan);

      const addrCell = document.createElement("td");
      addrCell.textContent = place.Address;

      const coordCell = document.createElement("td");
      coordCell.textContent =
        place.Latitude !== null && place.Longitude !== null
          ? place.Latitude + ", " + place.Longitude
          : "Not Set";

      const actionCell = document.createElement("td");
      const actionGroup = document.createElement("div");
      actionGroup.className = "next-stop-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-outline btn-sm";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", function () {
        startEditPlace(place);
      });
      actionGroup.appendChild(editBtn);

      if (pendingDeletePlaceId === place.Place_ID) {
        const confirmBtn = document.createElement("button");
        confirmBtn.type = "button";
        confirmBtn.className = "remove-stop-btn";
        confirmBtn.textContent = "Confirm Delete";
        confirmBtn.addEventListener("click", function () {
          deleteAdminPlace(place, confirmBtn);
        });

        const cancelDelBtn = document.createElement("button");
        cancelDelBtn.type = "button";
        cancelDelBtn.className = "btn btn-outline btn-sm";
        cancelDelBtn.textContent = "Cancel";
        cancelDelBtn.addEventListener("click", function () {
          pendingDeletePlaceId = null;
          renderAdminPlacesTable();
        });

        actionGroup.appendChild(confirmBtn);
        actionGroup.appendChild(cancelDelBtn);
      } else {
        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "remove-stop-btn";
        deleteBtn.textContent = "Delete";
        deleteBtn.setAttribute("aria-label", "Delete " + place.Place_Name);
        deleteBtn.addEventListener("click", function () {
          pendingDeletePlaceId = place.Place_ID;
          renderAdminPlacesTable();
        });
        actionGroup.appendChild(deleteBtn);
      }

      actionCell.appendChild(actionGroup);

      row.appendChild(idCell);
      row.appendChild(nameCell);
      row.appendChild(typeCell);
      row.appendChild(addrCell);
      row.appendChild(coordCell);
      row.appendChild(actionCell);
      adminPlacesTableBody.appendChild(row);
    });
  }

  async function loadAdminPlaces() {
    if (!adminPlacesTableBody) {
      return;
    }
    try {
      const result = await fetchAdminJson("/api/admin/places");
      if (result.unauthorized) {
        return;
      }

      if (!result.ok || !result.data) {
        setStatus(
          adminPlaceStatus,
          "error",
          (result.data && result.data.detail) || "Unable to load destinations."
        );
        return;
      }

      allAdminPlaces = result.data.places || [];
      renderAdminPlacesTable();
    } catch (error) {
      adminPlacesTableBody.textContent = "";
      const row = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.textContent = "Unable to load destination list.";
      row.appendChild(td);
      adminPlacesTableBody.appendChild(row);
    }
  }

  if (adminPlaceSearchInput) {
    adminPlaceSearchInput.addEventListener("input", function () {
      pendingDeletePlaceId = null;
      renderAdminPlacesTable();
    });
  }

  adminPlaceFilterButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      activePlaceTypeFilter =
        button.getAttribute("data-admin-place-type") || "all";
      adminPlaceFilterButtons.forEach(function (btn) {
        btn.classList.toggle("active", btn === button);
      });
      pendingDeletePlaceId = null;
      renderAdminPlacesTable();
    });
  });

  if (adminUserSearchInput) {
    adminUserSearchInput.addEventListener("input", renderRegisteredUsersTable);
  }

  if (adminPlaceCancelBtn) {
    adminPlaceCancelBtn.addEventListener("click", function () {
      resetPlaceForm();
      clearStatus(adminPlaceStatus);
      renderAdminPlacesTable();
    });
  }

  if (adminPlaceForm) {
    adminPlaceForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      clearStatus(adminPlaceStatus);

      const placeName = adminPlaceNameInput.value.trim();
      const placeType = adminPlaceTypeInput.value;
      const address = adminPlaceAddressInput.value.trim();
      const rawLat = adminPlaceLatInput.value.trim();
      const rawLng = adminPlaceLngInput.value.trim();

      if (placeName.length < 2 || placeName.length > 150) {
        setStatus(
          adminPlaceStatus,
          "error",
          "Destination name must be between 2 and 150 characters."
        );
        return;
      }
      if (address.length < 5 || address.length > 255) {
        setStatus(
          adminPlaceStatus,
          "error",
          "Address must be between 5 and 255 characters."
        );
        return;
      }
      if ((rawLat === "") !== (rawLng === "")) {
        setStatus(
          adminPlaceStatus,
          "error",
          "Provide both Latitude and Longitude, or leave both empty."
        );
        return;
      }

      let parsedLat = null;
      let parsedLng = null;
      if (rawLat !== "" && rawLng !== "") {
        parsedLat = Number(rawLat);
        parsedLng = Number(rawLng);
        if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
          setStatus(
            adminPlaceStatus,
            "error",
            "Latitude must be a valid number between -90 and 90."
          );
          return;
        }
        if (
          !Number.isFinite(parsedLng) ||
          parsedLng < -180 ||
          parsedLng > 180
        ) {
          setStatus(
            adminPlaceStatus,
            "error",
            "Longitude must be a valid number between -180 and 180."
          );
          return;
        }
      }

      const payload = {
        Place_Name: placeName,
        Place_Type: placeType,
        Address: address,
        Latitude: parsedLat,
        Longitude: parsedLng,
      };

      const isUpdating = editingPlaceId !== null;
      const targetUrl = isUpdating
        ? "/api/admin/places/" + editingPlaceId
        : "/api/admin/places";
      const targetMethod = isUpdating ? "PUT" : "POST";

      adminPlaceSubmitBtn.disabled = true;
      adminPlaceSubmitBtn.textContent = isUpdating ? "Saving..." : "Adding...";

      try {
        const result = await fetchAdminJson(targetUrl, {
          method: targetMethod,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (result.unauthorized) {
          return;
        }

        if (!result.ok || !result.data) {
          setStatus(
            adminPlaceStatus,
            "error",
            (result.data && result.data.detail) ||
              "Unable to save destination."
          );
          return;
        }

        setStatus(
          adminPlaceStatus,
          "success",
          result.data.message || "Destination saved successfully."
        );
        resetPlaceForm();
        await loadAdminPlaces();
        await loadDashboardData();
      } catch (error) {
        setStatus(
          adminPlaceStatus,
          "error",
          "Network error while saving destination."
        );
      } finally {
        adminPlaceSubmitBtn.disabled = false;
        adminPlaceSubmitBtn.textContent =
          editingPlaceId !== null
            ? "Save Destination Changes"
            : "Add Destination";
      }
    });
  }

  if (adminRefreshBtn) {
    adminRefreshBtn.addEventListener("click", async function () {
      clearStatus(adminGlobalStatus);
      adminRefreshBtn.disabled = true;
      adminRefreshBtn.textContent = "Refreshing...";
      try {
        await Promise.all([
          loadDashboardData(),
          loadRegisteredUsers(),
          loadAdminPlaces(),
        ]);
        setStatus(adminGlobalStatus, "success", "Dashboard data refreshed.");
      } finally {
        adminRefreshBtn.disabled = false;
        adminRefreshBtn.textContent = "Refresh Data";
      }
    });
  }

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
      loadAdminPlaces();
    }
  });
})();
