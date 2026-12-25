/* =========================================================
   TripFlow Active Trip Navigation, GPS & Rating (active-trip.html)
   Supports live Google Maps display, Geolocation watchPosition,
   automatic + manual arrival confirmation, resume across reload,
   trip completion, and 1-5 star app rating.
   ========================================================= */

(function () {
  const activeAuthGate = document.getElementById("activeAuthGate");
  const activeAuthNotice = document.getElementById("activeAuthNotice");
  const activeAuthLinks = document.getElementById("activeAuthLinks");
  const activeWorkspace = document.getElementById("activeWorkspace");
  const activeLogoutBtn = document.getElementById("activeLogoutBtn");
  const activeGlobalStatus = document.getElementById("activeGlobalStatus");

  const activeTripTitle = document.getElementById("activeTripTitle");
  const activeTripSubtitle = document.getElementById("activeTripSubtitle");
  const activeProgressPill = document.getElementById("activeProgressPill");

  const completionScreenCard = document.getElementById("completionScreenCard");
  const completionSummaryText = document.getElementById("completionSummaryText");
  const completionStopsList = document.getElementById("completionStopsList");
  const appRatingHelper = document.getElementById("appRatingHelper");
  const ratingStarButtons = document.querySelectorAll(".rating-star-btn");
  const ratingStatus = document.getElementById("ratingStatus");
  const submitRatingBtn = document.getElementById("submitRatingBtn");

  const activeNavigationPanel = document.getElementById("activeNavigationPanel");
  const activeRouteHeading = document.getElementById("activeRouteHeading");
  const activeTripMetrics = document.getElementById("activeTripMetrics");
  const activeProgressBarFill = document.getElementById("activeProgressBarFill");
  const gpsStatusBadge = document.getElementById("gpsStatusBadge");
  const retryGpsBtn = document.getElementById("retryGpsBtn");
  const gpsPermissionHelp = document.getElementById("gpsPermissionHelp");

  const nextStopCard = document.getElementById("nextStopCard");
  const nextStopTitle = document.getElementById("nextStopTitle");
  const nextStopAddress = document.getElementById("nextStopAddress");
  const nextStopDistanceInfo = document.getElementById("nextStopDistanceInfo");
  const markNextArrivedBtn = document.getElementById("markNextArrivedBtn");
  const allStopsArrivedCard = document.getElementById("allStopsArrivedCard");
  const topCompleteTripBtn = document.getElementById("topCompleteTripBtn");

  const activeMapStatusTag = document.getElementById("activeMapStatusTag");
  const activeMapNote = document.getElementById("activeMapNote");
  const activeTripMapCanvas = document.getElementById("activeTripMapCanvas");
  const activeTripMapFallback = document.getElementById("activeTripMapFallback");
  const activeStopsRemainingBadge = document.getElementById("activeStopsRemainingBadge");
  const activeStopsList = document.getElementById("activeStopsList");
  const completeTripBtn = document.getElementById("completeTripBtn");

  const nextManeuverBanner = document.getElementById("nextManeuverBanner");
  const nextManeuverIcon = document.getElementById("nextManeuverIcon");
  const nextManeuverType = document.getElementById("nextManeuverType");
  const nextManeuverText = document.getElementById("nextManeuverText");
  const nextManeuverDistance = document.getElementById("nextManeuverDistance");
  const navRemainingSummary = document.getElementById("navRemainingSummary");
  const toggleFollowBtn = document.getElementById("toggleFollowBtn");
  const recenterMapBtn = document.getElementById("recenterMapBtn");
  const rerouteStatusBanner = document.getElementById("rerouteStatusBanner");
  const navTravelModeSelect = document.getElementById("navTravelModeSelect");
  const navPreferenceSelect = document.getElementById("navPreferenceSelect");
  const navInstructionsCard = document.getElementById("navInstructionsCard");
  const navInstructionsNote = document.getElementById("navInstructionsNote");
  const navStepsCountBadge = document.getElementById("navStepsCountBadge");
  const navInstructionsList = document.getElementById("navInstructionsList");

  const ARRIVAL_RADIUS_KM = 0.15; // 150 meters
  const MAX_ACCEPTABLE_ACCURACY_M = 150;
  const ROUTE_REFRESH_MIN_MS = 15000;
  const OFF_ROUTE_THRESHOLD_M = 120;
  const REROUTE_COOLDOWN_MS = 20000;
  const MIN_MOVEMENT_METERS = 5;

  let currentTrip = null;
  let selectedRating = 0;
  let isSubmittingRating = false;
  let isMarkingArrival = false;
  let isCompletingTrip = false;
  const inFlightPlaceIds = new Set();

  let currentPosition = null; // { lat, lng, accuracy }
  let gpsWatchId = null;
  let lastGpsTimestamp = 0;
  let gpsPermissionState = "unknown"; // unknown | granted | prompt | denied | unsupported
  let gpsPermissionListenerWired = false;
  let isFollowMode = true;
  let userAnimFrameId = null;
  let markerDisplayPos = null;

  let mapsStatus = "unconfigured"; // unconfigured | loading | ready | error
  let mapsMode = "unconfigured";
  let mapsAuthFailed = false;
  let navMapInstance = null;
  let navMarkers = [];
  let userMarker = null;
  let startMarker = null;
  let navDirectionsRenderer = null;
  let navRoutePolyline = null;
  let activeRouteStartCoords = null;
  let activeRouteEncodedPolyline = null;
  let decodedRoutePath = [];
  let activeRouteUsedDemoKey = false;
  let activeRouteRemainingKm = null;
  let activeRouteRemainingEta = null;
  let activeRouteSteps = [];
  let directionsErrorStatus = "";
  let directionsErrorDetail = "";
  let isFetchingActiveDirections = false;
  let lastRerouteAt = 0;
  let lastRerouteOrigin = null;
  let hasInitialMapBounds = false;
  let lastRouteRenderAt = 0;
  let lastRouteKey = "";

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

  function calculateHaversineKm(lat1, lng1, lat2, lng2) {
    const toRad = Math.PI / 180;
    const R = 6371;
    const dLat = (lat2 - lat1) * toRad;
    const dLng = (lng2 - lng1) * toRad;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) *
        Math.cos(lat2 * toRad) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function setGpsBadge(text, stateClass, helpMessage) {
    gpsStatusBadge.className = "gps-status-pill" + (stateClass ? " " + stateClass : "");
    gpsStatusBadge.textContent = text;
    if (gpsPermissionHelp) {
      if (helpMessage) {
        gpsPermissionHelp.textContent = helpMessage;
        gpsPermissionHelp.hidden = false;
      } else {
        gpsPermissionHelp.textContent = "";
        gpsPermissionHelp.hidden = true;
      }
    }
  }

  function setMapNote(message) {
    if (!activeMapNote) {
      return;
    }
    if (message) {
      activeMapNote.textContent = message;
      activeMapNote.hidden = false;
    } else {
      activeMapNote.textContent = "";
      activeMapNote.hidden = true;
    }
  }

  function setActiveMapFallback(message, tagText, isError) {
    activeTripMapCanvas.hidden = true;
    activeTripMapFallback.hidden = false;
    activeTripMapFallback.textContent = message;
    activeTripMapFallback.classList.toggle("is-error", Boolean(isError));
    activeMapStatusTag.textContent = tagText;
  }

  function clearNavMarkers() {
    navMarkers.forEach(function (marker) {
      marker.setMap(null);
    });
    navMarkers = [];
    if (startMarker) {
      startMarker.setMap(null);
      startMarker = null;
    }
  }

  function decodeGooglePolyline(encoded) {
    if (!encoded || typeof encoded !== "string") {
      return [];
    }
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    while (index < encoded.length) {
      let result = 0;
      let shift = 0;
      let byteVal = 0;
      do {
        byteVal = encoded.charCodeAt(index++) - 63;
        result |= (byteVal & 0x1f) << shift;
        shift += 5;
      } while (byteVal >= 0x20 && index < encoded.length);
      lat += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

      result = 0;
      shift = 0;
      do {
        byteVal = encoded.charCodeAt(index++) - 63;
        result |= (byteVal & 0x1f) << shift;
        shift += 5;
      } while (byteVal >= 0x20 && index < encoded.length);
      lng += (result & 1) !== 0 ? ~(result >> 1) : result >> 1;

      points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }
    return points;
  }

  function updateFollowButtonUI() {
    if (!toggleFollowBtn) {
      return;
    }
    toggleFollowBtn.textContent = isFollowMode ? "Follow Me: ON" : "Follow Me: OFF";
    toggleFollowBtn.setAttribute("aria-pressed", String(isFollowMode));
  }

  function showRerouteNotice(message) {
    if (!rerouteStatusBanner) {
      return;
    }
    if (message) {
      rerouteStatusBanner.textContent = message;
      rerouteStatusBanner.hidden = false;
    } else {
      rerouteStatusBanner.textContent = "";
      rerouteStatusBanner.hidden = true;
    }
  }

  function formatManeuverGlyph(maneuver) {
    const m = String(maneuver || "").toUpperCase();
    if (m.indexOf("LEFT") !== -1) {
      return "\u21B0";
    }
    if (m.indexOf("RIGHT") !== -1) {
      return "\u21B1";
    }
    if (m.indexOf("UTURN") !== -1) {
      return "\u21B6";
    }
    if (m.indexOf("ROUNDABOUT") !== -1) {
      return "\u21BB";
    }
    return "\u2191";
  }

  function renderTurnByTurnInstructions() {
    if (!nextManeuverBanner || !navInstructionsList) {
      return;
    }
    if (!currentTrip || currentTrip.Trip_Status === "Completed") {
      nextManeuverBanner.hidden = true;
      return;
    }

    const nextStop = currentTrip.next_pending_stop;
    const remDistText =
      typeof activeRouteRemainingKm === "number"
        ? activeRouteRemainingKm + " km remaining"
        : currentTrip.Total_Distance_Km + " km total";
    const remEtaText = activeRouteRemainingEta || currentTrip.Estimated_Time || "--";
    const nextDestText = nextStop ? "Next: " + nextStop.Place_Name : "All stops reached";

    if (navStepsCountBadge) {
      navStepsCountBadge.textContent =
        activeRouteSteps.length +
        (activeRouteSteps.length === 1 ? " step" : " steps");
    }

    navInstructionsList.textContent = "";
    if (!nextStop) {
      nextManeuverBanner.hidden = true;
      const doneLi = document.createElement("li");
      doneLi.className = "field-hint";
      doneLi.textContent = "All destinations arrived — click Complete Trip above.";
      navInstructionsList.appendChild(doneLi);
      return;
    }

    nextManeuverBanner.hidden = false;
    if (activeRouteSteps.length === 0) {
      nextManeuverIcon.textContent = "\u2191";
      nextManeuverType.textContent = "ROUTE GUIDANCE";
      nextManeuverText.textContent = directionsErrorStatus
        ? "Turn-by-turn steps unavailable (" + directionsErrorStatus + ")"
        : "Head toward " + nextStop.Place_Name;
      nextManeuverDistance.textContent = remEtaText;
      navRemainingSummary.textContent = remDistText + " • " + nextDestText;

      if (navInstructionsNote) {
        navInstructionsNote.textContent = directionsErrorStatus
          ? "Google Routes API did not return step instructions (" +
            (directionsErrorDetail || directionsErrorStatus) +
            "). Use destination markers and Mark Arrived."
          : "Turn-by-turn steps are shown whenever Google Routes API supplies maneuver details.";
      }
      const li = document.createElement("li");
      li.className = "field-hint";
      li.textContent = directionsErrorStatus
        ? "No turn-by-turn instructions returned by the API."
        : "Waiting for route step instructions from Google Routes API...";
      navInstructionsList.appendChild(li);
      return;
    }

    let firstStep = activeRouteSteps[0];
    if (currentPosition && activeRouteSteps.length > 1) {
      let closestIdx = 0;
      let bestDist = Infinity;
      activeRouteSteps.forEach(function (st, idx) {
        if (st.start_location && typeof st.start_location.lat === "number") {
          const d = calculateHaversineKm(
            currentPosition.lat,
            currentPosition.lng,
            st.start_location.lat,
            st.start_location.lng
          );
          if (d < bestDist) {
            bestDist = d;
            closestIdx = idx;
          }
        }
      });
      firstStep = activeRouteSteps[closestIdx] || activeRouteSteps[0];
    }

    nextManeuverIcon.textContent = formatManeuverGlyph(firstStep.maneuver);
    nextManeuverType.textContent = String(firstStep.maneuver || "PROCEED").replace(/_/g, " ");
    nextManeuverText.textContent =
      firstStep.instruction || "Continue toward " + (firstStep.target_place_name || nextStop.Place_Name);
    nextManeuverDistance.textContent = firstStep.distance_text || remEtaText;
    navRemainingSummary.textContent =
      remDistText + " • " + remEtaText + " • " + nextDestText;

    if (navInstructionsNote) {
      navInstructionsNote.textContent =
        "Genuine turn-by-turn instructions provided by Google Routes API v2.";
    }

    activeRouteSteps.forEach(function (step) {
      const li = document.createElement("li");
      li.className =
        "nav-step-item" + (step.step_number === firstStep.step_number ? " is-current-step" : "");

      const textWrap = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = step.step_number + ". " + (step.instruction || step.maneuver || "Continue");
      const metaSub = document.createElement("p");
      metaSub.className = "field-hint";
      metaSub.textContent =
        (step.maneuver ? String(step.maneuver).replace(/_/g, " ") + " • " : "") +
        "Toward " +
        (step.target_place_name || nextStop.Place_Name);

      textWrap.appendChild(title);
      textWrap.appendChild(metaSub);

      const distMeta = document.createElement("span");
      distMeta.className = "nav-step-meta";
      distMeta.textContent = step.distance_text + " (" + step.duration_text + ")";

      li.appendChild(textWrap);
      li.appendChild(distMeta);
      navInstructionsList.appendChild(li);
    });
  }

  function pointToSegmentDistanceMeters(p, a, b) {
    const toMetersLat = 111320;
    const toMetersLng = 111320 * Math.cos((p.lat * Math.PI) / 180);
    const px = p.lng * toMetersLng;
    const py = p.lat * toMetersLat;
    const ax = a.lng * toMetersLng;
    const ay = a.lat * toMetersLat;
    const bx = b.lng * toMetersLng;
    const by = b.lat * toMetersLat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const projX = ax + t * dx;
    const projY = ay + t * dy;
    return Math.hypot(px - projX, py - projY);
  }

  function minDistanceToPolylineMeters(pos, path) {
    if (!pos || !Array.isArray(path) || path.length === 0) {
      return Infinity;
    }
    if (path.length === 1) {
      return calculateHaversineKm(pos.lat, pos.lng, path[0].lat, path[0].lng) * 1000;
    }
    let minMeters = Infinity;
    for (let i = 0; i < path.length - 1; i++) {
      const dist = pointToSegmentDistanceMeters(pos, path[i], path[i + 1]);
      if (dist < minMeters) {
        minMeters = dist;
      }
    }
    return minMeters;
  }

  function maybeRerouteIfOffRoute() {
    if (
      !currentTrip ||
      currentTrip.Trip_Status !== "In_Progress" ||
      !currentPosition ||
      !currentTrip.next_pending_stop ||
      decodedRoutePath.length < 2 ||
      isFetchingActiveDirections
    ) {
      return;
    }
    if (currentPosition.accuracy > MAX_ACCEPTABLE_ACCURACY_M) {
      return;
    }
    const now = Date.now();
    if (now - lastRerouteAt < REROUTE_COOLDOWN_MS) {
      return;
    }
    if (lastRerouteOrigin) {
      const movedSinceRerouteM =
        calculateHaversineKm(
          lastRerouteOrigin.lat,
          lastRerouteOrigin.lng,
          currentPosition.lat,
          currentPosition.lng
        ) * 1000;
      if (movedSinceRerouteM < 30) {
        return;
      }
    }
    const deviationM = minDistanceToPolylineMeters(currentPosition, decodedRoutePath);
    const dynamicThresholdM = Math.max(OFF_ROUTE_THRESHOLD_M, currentPosition.accuracy);
    if (deviationM > dynamicThresholdM) {
      lastRerouteAt = now;
      lastRerouteOrigin = { lat: currentPosition.lat, lng: currentPosition.lng };
      showRerouteNotice(
        "Off route by ~" +
          Math.round(deviationM) +
          " m — recalculating remaining route from your current GPS location..."
      );
      loadBackendActiveDirections(true);
    }
  }

  function animateUserMarkerTo(targetPos) {
    if (!userMarker) {
      return;
    }
    if (!markerDisplayPos || typeof window.requestAnimationFrame !== "function") {
      markerDisplayPos = { lat: targetPos.lat, lng: targetPos.lng };
      userMarker.setPosition(markerDisplayPos);
      return;
    }
    const startPos = { lat: markerDisplayPos.lat, lng: markerDisplayPos.lng };
    const distM =
      calculateHaversineKm(startPos.lat, startPos.lng, targetPos.lat, targetPos.lng) *
      1000;
    if (distM < MIN_MOVEMENT_METERS) {
      return;
    }
    if (userAnimFrameId !== null) {
      window.cancelAnimationFrame(userAnimFrameId);
      userAnimFrameId = null;
    }
    const durationMs = 450;
    const startTime = performance.now();
    function stepAnim(now) {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const curLat = startPos.lat + (targetPos.lat - startPos.lat) * progress;
      const curLng = startPos.lng + (targetPos.lng - startPos.lng) * progress;
      markerDisplayPos = { lat: curLat, lng: curLng };
      if (userMarker) {
        userMarker.setPosition(markerDisplayPos);
      }
      if (progress < 1) {
        userAnimFrameId = window.requestAnimationFrame(stepAnim);
      } else {
        userAnimFrameId = null;
      }
    }
    userAnimFrameId = window.requestAnimationFrame(stepAnim);
  }

  function recenterMapOnUser() {
    isFollowMode = true;
    updateFollowButtonUI();
    if (!navMapInstance) {
      return;
    }
    if (currentPosition) {
      navMapInstance.panTo({ lat: currentPosition.lat, lng: currentPosition.lng });
      if ((navMapInstance.getZoom() || 0) < 15) {
        navMapInstance.setZoom(15);
      }
    } else if (activeRouteStartCoords) {
      navMapInstance.panTo(activeRouteStartCoords);
    }
  }

  async function loadBackendActiveDirections(isReroute) {
    if (!currentTrip || isFetchingActiveDirections) {
      return;
    }
    isFetchingActiveDirections = true;
    try {
      const reqBody = {
        trip_id: currentTrip.Trip_ID,
        travel_mode: navTravelModeSelect ? navTravelModeSelect.value : "DRIVE",
        route_preference: navPreferenceSelect ? navPreferenceSelect.value : "fastest",
      };
      if (currentPosition) {
        reqBody.origin_lat = currentPosition.lat;
        reqBody.origin_lng = currentPosition.lng;
      }
      const resp = await fetch("/api/routes/active-directions", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqBody),
      });
      const ct = resp.headers.get("content-type") || "";
      const data = ct.includes("application/json") ? await resp.json() : null;
      if (!resp.ok || !data || !data.overview_polyline) {
        const errDetail =
          (data && data.detail) ||
          "Verify Maps JavaScript API, Routes API, billing, and API key restrictions in Google Cloud Console.";
        if (isReroute && activeRouteEncodedPolyline) {
          showRerouteNotice(
            "Unable to reroute right now (" +
              errDetail +
              "). Keeping your existing planned route."
          );
          return;
        }
        directionsErrorStatus = "HTTP_" + resp.status;
        directionsErrorDetail = errDetail;
        activeRouteEncodedPolyline = null;
        decodedRoutePath = [];
        activeRouteSteps = [];
        renderTurnByTurnInstructions();
        drawNavigationMap(false);
        return;
      }

      directionsErrorStatus = "";
      directionsErrorDetail = "";
      activeRouteStartCoords = data.start_coordinates || activeRouteStartCoords;
      activeRouteEncodedPolyline = data.overview_polyline;
      decodedRoutePath = decodeGooglePolyline(data.overview_polyline);
      activeRouteUsedDemoKey = Boolean(data.used_demo_key);
      activeRouteRemainingKm =
        typeof data.remaining_distance_km === "number"
          ? data.remaining_distance_km
          : activeRouteRemainingKm;
      activeRouteRemainingEta =
        data.remaining_estimated_time || activeRouteRemainingEta;
      activeRouteSteps = Array.isArray(data.steps) ? data.steps : [];
      if (!isReroute) {
        hasInitialMapBounds = false;
      }

      if (isReroute) {
        showRerouteNotice(
          "Route updated from your current GPS location (" +
            (activeRouteRemainingKm !== null ? activeRouteRemainingKm + " km, " : "") +
            (activeRouteRemainingEta || "") +
            " remaining)."
        );
      } else {
        showRerouteNotice("");
      }

      renderTurnByTurnInstructions();
      drawNavigationMap(false);
    } catch (error) {
      if (isReroute && activeRouteEncodedPolyline) {
        showRerouteNotice(
          "Network error while recalculating route. Preserving existing route."
        );
        return;
      }
      directionsErrorStatus = "NETWORK_ERROR";
      directionsErrorDetail =
        "Unable to contact backend active-directions route service.";
      activeRouteEncodedPolyline = null;
      decodedRoutePath = [];
      activeRouteSteps = [];
      renderTurnByTurnInstructions();
      drawNavigationMap(false);
    } finally {
      isFetchingActiveDirections = false;
    }
  }

  function drawNavigationMap(forceRouteRefresh) {
    if (mapsAuthFailed || mapsStatus === "error") {
      setActiveMapFallback(
        "Google Maps JavaScript API could not authenticate. Verify your browser key or Demo Key. Manual arrival controls above remain available.",
        "Map Unavailable",
        true
      );
      return;
    }

    if (mapsStatus === "unconfigured") {
      setActiveMapFallback(
        "Interactive Google Maps navigation requires GOOGLE_MAPS_DEMO_KEY or GOOGLE_MAPS_BROWSER_KEY in .env. Use GPS proximity distance checks or Mark Arrived below.",
        "Map Key Not Set",
        false
      );
      return;
    }

    if (
      typeof window.google === "undefined" ||
      !window.google.maps ||
      typeof window.google.maps.Map !== "function"
    ) {
      setActiveMapFallback("Loading interactive Google Map...", "Loading Map", false);
      return;
    }

    if (!currentTrip || currentTrip.Trip_Status === "Completed") {
      return;
    }

    activeTripMapFallback.hidden = true;
    activeTripMapCanvas.hidden = false;
    if (directionsErrorStatus) {
      activeMapStatusTag.textContent =
        "Google Maps Markers Only (Live Directions Unavailable)";
      setMapNote(
        (directionsErrorDetail ||
          "Live route directions returned " + directionsErrorStatus + ".") +
          " Ensure Maps JavaScript API, Google Routes API, billing, and referrer/IP key restrictions are properly enabled."
      );
    } else if (activeRouteEncodedPolyline || navDirectionsRenderer) {
      activeMapStatusTag.textContent =
        mapsMode === "demo-key" || activeRouteUsedDemoKey
          ? "Google Maps Live Directions (Demo Key)"
          : "Google Maps Live Directions";
      setMapNote(
        mapsMode === "demo-key" || activeRouteUsedDemoKey
          ? "Live road polyline & markers rendered using GOOGLE_MAPS_DEMO_KEY (Maps JS + Google Routes API v2). Configure GOOGLE_MAPS_BROWSER_KEY separately for dedicated browser restriction."
          : ""
      );
    } else {
      activeMapStatusTag.textContent =
        mapsMode === "demo-key"
          ? "Google Maps (Demo Key — Loading Route)"
          : "Google Maps Live Navigation";
      setMapNote(
        mapsMode === "demo-key"
          ? "Map uses GOOGLE_MAPS_DEMO_KEY from .env while loading road geometry."
          : ""
      );
    }

    if (!navMapInstance) {
      navMapInstance = new window.google.maps.Map(activeTripMapCanvas, {
        center: { lat: 18.5204, lng: 73.8567 },
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false,
      });
      navMapInstance.addListener("dragstart", function () {
        if (isFollowMode) {
          isFollowMode = false;
          updateFollowButtonUI();
        }
      });
    }

    clearNavMarkers();
    const bounds = new window.google.maps.LatLngBounds();
    const infoWindow = new window.google.maps.InfoWindow();
    let plotted = 0;

    if (currentPosition) {
      const userPos = { lat: currentPosition.lat, lng: currentPosition.lng };
      if (!userMarker) {
        markerDisplayPos = userPos;
        userMarker = new window.google.maps.Marker({
          position: userPos,
          map: navMapInstance,
          label: "U",
          title: "Your Current GPS Location",
        });
      } else {
        userMarker.setMap(navMapInstance);
        animateUserMarkerTo(userPos);
      }
      bounds.extend(userPos);
      plotted += 1;
      if (isFollowMode) {
        navMapInstance.panTo(userPos);
      }
    }

    if (
      activeRouteStartCoords &&
      typeof activeRouteStartCoords.lat === "number" &&
      typeof activeRouteStartCoords.lng === "number"
    ) {
      const startPos = {
        lat: activeRouteStartCoords.lat,
        lng: activeRouteStartCoords.lng,
      };
      startMarker = new window.google.maps.Marker({
        position: startPos,
        map: navMapInstance,
        label: "S",
        title: "Start: " + (currentTrip.Starting_Location || "Starting Location"),
      });
      startMarker.addListener("click", function () {
        infoWindow.setContent(
          "<strong>Start:</strong> " +
            String(currentTrip.Starting_Location || "Starting Location").replace(/[<>&]/g, "")
        );
        infoWindow.open(navMapInstance, startMarker);
      });
      bounds.extend(startPos);
      plotted += 1;
    }

    const stops = currentTrip.stops || [];
    const pendingStops = [];
    stops.forEach(function (stop) {
      if (stop.Stop_Status !== "Arrived") {
        pendingStops.push(stop);
      }
      if (typeof stop.Latitude === "number" && typeof stop.Longitude === "number") {
        const pos = { lat: stop.Latitude, lng: stop.Longitude };
        const marker = new window.google.maps.Marker({
          position: pos,
          map: navMapInstance,
          label: stop.Stop_Status === "Arrived" ? "✓" : String(stop.Stop_Order),
          title: stop.Stop_Order + ". " + stop.Place_Name + " (" + stop.Stop_Status + ")",
        });
        marker.addListener("click", function () {
          infoWindow.setContent(
            "<strong>" +
              stop.Stop_Order +
              ". " +
              String(stop.Place_Name).replace(/[<>&]/g, "") +
              "</strong><br>Status: " +
              stop.Stop_Status
          );
          infoWindow.open(navMapInstance, marker);
        });
        navMarkers.push(marker);
        bounds.extend(pos);
        plotted += 1;
      }
    });

    if (navRoutePolyline) {
      navRoutePolyline.setMap(null);
      navRoutePolyline = null;
    }
    if (activeRouteEncodedPolyline) {
      const decodedPath = decodeGooglePolyline(activeRouteEncodedPolyline);
      if (decodedPath.length > 1) {
        navRoutePolyline = new window.google.maps.Polyline({
          path: decodedPath,
          geodesic: true,
          strokeColor: "#0F4C81",
          strokeOpacity: 0.9,
          strokeWeight: 4,
          map: navMapInstance,
        });
        decodedPath.forEach(function (pt) {
          bounds.extend(pt);
        });
        plotted += decodedPath.length;
      }
    }

    if (plotted > 1 && !navDirectionsRenderer && !hasInitialMapBounds) {
      navMapInstance.fitBounds(bounds);
      hasInitialMapBounds = true;
    } else if (plotted === 1 && !hasInitialMapBounds) {
      navMapInstance.setCenter(bounds.getCenter());
      navMapInstance.setZoom(13);
      hasInitialMapBounds = true;
    }

    const routeKey =
      (currentPosition ? "gps" : currentTrip.Starting_Location) +
      "|" +
      pendingStops
        .map(function (s) {
          return String(s.Place_ID);
        })
        .join(",");
    const now = Date.now();
    const shouldRefreshRoute =
      pendingStops.length > 0 &&
      (forceRouteRefresh || routeKey !== lastRouteKey || now - lastRouteRenderAt > ROUTE_REFRESH_MIN_MS);

    if (shouldRefreshRoute) {
      lastRouteKey = routeKey;
      lastRouteRenderAt = now;

      if (
        mapsMode !== "demo-key" &&
        typeof window.google.maps.DirectionsService === "function"
      ) {
        if (!navDirectionsRenderer) {
          navDirectionsRenderer = new window.google.maps.DirectionsRenderer({
            map: navMapInstance,
            suppressMarkers: true,
            polylineOptions: {
              strokeColor: "#0F4C81",
              strokeOpacity: 0.9,
              strokeWeight: 4,
            },
          });
        }

        const origin = currentPosition
          ? { lat: currentPosition.lat, lng: currentPosition.lng }
          : currentTrip.Starting_Location;
        const lastPending = pendingStops[pendingStops.length - 1];
        const destination =
          typeof lastPending.Latitude === "number" && typeof lastPending.Longitude === "number"
            ? { lat: lastPending.Latitude, lng: lastPending.Longitude }
            : lastPending.Address;
        const waypoints = pendingStops.slice(0, -1).map(function (s) {
          return {
            location:
              typeof s.Latitude === "number" && typeof s.Longitude === "number"
                ? { lat: s.Latitude, lng: s.Longitude }
                : s.Address,
            stopover: true,
          };
        });

        const dirService = new window.google.maps.DirectionsService();
        dirService.route(
          {
            origin: origin,
            destination: destination,
            waypoints: waypoints,
            optimizeWaypoints: false,
            travelMode: window.google.maps.TravelMode.DRIVING,
          },
          function (result, status) {
            if (status === "OK" && result && navDirectionsRenderer) {
              directionsErrorStatus = "";
              directionsErrorDetail = "";
              activeRouteEncodedPolyline = null;
              const legs = (result.routes && result.routes[0] && result.routes[0].legs) || [];
              if (legs[0] && legs[0].start_location) {
                activeRouteStartCoords = {
                  lat: legs[0].start_location.lat(),
                  lng: legs[0].start_location.lng(),
                };
              }
              navDirectionsRenderer.setDirections(result);
              activeMapStatusTag.textContent = "Google Maps Live Directions";
              setMapNote("");
            } else {
              if (navDirectionsRenderer) {
                navDirectionsRenderer.setMap(null);
                navDirectionsRenderer = null;
              }
              // Fall back to server Google Routes API v2 instead of failing with REQUEST_DENIED
              loadBackendActiveDirections();
            }
          }
        );
      } else {
        loadBackendActiveDirections();
      }
    } else if (pendingStops.length === 0) {
      if (navDirectionsRenderer) {
        navDirectionsRenderer.setMap(null);
        navDirectionsRenderer = null;
      }
      if (navRoutePolyline) {
        navRoutePolyline.setMap(null);
        navRoutePolyline = null;
      }
      activeRouteEncodedPolyline = null;
    }
  }

  async function loadBrowserMapConfig() {
    try {
      const response = await fetch("/api/routes/map-config", {
        method: "GET",
        credentials: "same-origin",
      });
      const contentType = response.headers.get("content-type") || "";
      if (!response.ok || !contentType.includes("application/json")) {
        mapsStatus = "unconfigured";
        drawNavigationMap(false);
        return;
      }

      const config = await response.json();
      if (!config || !config.enabled || !config.browser_api_key) {
        mapsStatus = "unconfigured";
        mapsMode = "unconfigured";
        drawNavigationMap(false);
        return;
      }

      mapsMode = config.mode || "browser-key";
      if (
        typeof window.google !== "undefined" &&
        window.google.maps &&
        typeof window.google.maps.Map === "function"
      ) {
        mapsStatus = "ready";
        drawNavigationMap(true);
        return;
      }

      mapsStatus = "loading";
      drawNavigationMap(false);

      window.gm_authFailure = function () {
        mapsAuthFailed = true;
        mapsStatus = "error";
        drawNavigationMap(false);
      };

      if (!document.getElementById("tripflowActiveMapsSdk")) {
        const sdk = document.createElement("script");
        sdk.id = "tripflowActiveMapsSdk";
        sdk.async = true;
        sdk.defer = true;
        sdk.src =
          "https://maps.googleapis.com/maps/api/js?key=" +
          encodeURIComponent(config.browser_api_key);
        sdk.addEventListener("load", function () {
          if (!mapsAuthFailed) {
            mapsStatus = "ready";
            drawNavigationMap(true);
          }
        });
        sdk.addEventListener("error", function () {
          mapsStatus = "error";
          drawNavigationMap(false);
        });
        document.head.appendChild(sdk);
      }
    } catch (error) {
      mapsStatus = "unconfigured";
      drawNavigationMap(false);
    }
  }

  function stopGpsWatch() {
    if (gpsWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchId);
      gpsWatchId = null;
    }
  }

  function updateNextStopProximityAndAutoArrive() {
    if (!currentTrip || currentTrip.Trip_Status !== "In_Progress") {
      return;
    }
    const nextStop = currentTrip.next_pending_stop;
    if (!nextStop) {
      nextStopDistanceInfo.textContent = "All destinations arrived!";
      return;
    }

    if (!currentPosition) {
      if (gpsPermissionState === "denied") {
        nextStopDistanceInfo.textContent =
          "GPS location permission is denied. Allow browser location access or click Mark Arrived manually.";
      } else if (gpsPermissionState === "granted") {
        nextStopDistanceInfo.textContent =
          "Location permission granted — waiting for GPS coordinates (destinations are never marked arrived automatically without valid GPS coordinates).";
      } else {
        nextStopDistanceInfo.textContent =
          "Waiting for GPS fix, or click Mark Arrived manually when you reach this destination.";
      }
      return;
    }

    if (
      typeof nextStop.Latitude !== "number" ||
      typeof nextStop.Longitude !== "number" ||
      !Number.isFinite(nextStop.Latitude) ||
      !Number.isFinite(nextStop.Longitude)
    ) {
      nextStopDistanceInfo.textContent =
        "Automatic GPS arrival is unavailable for " +
        nextStop.Place_Name +
        " because verified coordinates are not set in the PLACE table — use Mark Arrived manually.";
      return;
    }

    const distKm = calculateHaversineKm(
      currentPosition.lat,
      currentPosition.lng,
      nextStop.Latitude,
      nextStop.Longitude
    );
    const metersAway = Math.round(distKm * 1000);
    const accMeters = Math.round(currentPosition.accuracy || 0);

    if (accMeters > MAX_ACCEPTABLE_ACCURACY_M) {
      nextStopDistanceInfo.textContent =
        "Approx. " +
        distKm.toFixed(2) +
        " km away (GPS accuracy ±" +
        accMeters +
        " m is low; automatic arrival paused — use Mark Arrived if you are on site).";
      return;
    }

    nextStopDistanceInfo.textContent =
      distKm < 1
        ? metersAway + " meters away (GPS accuracy ±" + accMeters + " m)."
        : distKm.toFixed(2) + " km away (GPS accuracy ±" + accMeters + " m).";

    if (distKm <= ARRIVAL_RADIUS_KM && !isMarkingArrival) {
      markStopArrived(nextStop.Place_ID, null, true);
    }
  }

  function handleGeolocationError(err) {
    currentPosition = null;
    if (err && err.code === 1) {
      gpsPermissionState = "denied";
      const insecureHint = !window.isSecureContext
        ? "GPS requires HTTPS or http://localhost / http://127.0.0.1. Open TripFlow on localhost or HTTPS, or use Mark Arrived manually."
        : "Browser location permission was denied. Allow location access in your browser site settings and click Retry GPS Permission, or use Mark Arrived manually.";
      setGpsBadge(
        "Location permission denied",
        "is-error",
        insecureHint
      );
    } else if (err && err.code === 3) {
      setGpsBadge(
        "GPS request timed out",
        "is-error",
        "Location request timed out before getting a position fix. Click Retry GPS Permission or use Mark Arrived manually."
      );
    } else {
      setGpsBadge(
        "GPS location unavailable",
        "is-error",
        "Your device or browser could not determine current coordinates (POSITION_UNAVAILABLE). Click Retry GPS Permission or use Mark Arrived manually."
      );
    }
    updateNextStopProximityAndAutoArrive();
  }

  function wirePermissionStatusWatcher() {
    if (
      gpsPermissionListenerWired ||
      !navigator.permissions ||
      typeof navigator.permissions.query !== "function"
    ) {
      return;
    }
    gpsPermissionListenerWired = true;
    try {
      navigator.permissions
        .query({ name: "geolocation" })
        .then(function (permissionStatus) {
          gpsPermissionState = permissionStatus.state || gpsPermissionState;
          if (permissionStatus.state === "granted" && !currentPosition) {
            setGpsBadge(
              "Location permission granted — locating...",
              "",
              "Permission granted. Waiting for accurate coordinates before proximity arrival detection."
            );
          } else if (permissionStatus.state === "denied") {
            stopGpsWatch();
            handleGeolocationError({ code: 1 });
          }

          permissionStatus.onchange = function () {
            gpsPermissionState = permissionStatus.state || "unknown";
            if (!currentTrip || currentTrip.Trip_Status !== "In_Progress") {
              return;
            }
            if (permissionStatus.state === "denied") {
              stopGpsWatch();
              handleGeolocationError({ code: 1 });
            } else if (permissionStatus.state === "granted") {
              setGpsBadge(
                "Location permission granted — locating...",
                "",
                "Permission granted. Acquiring GPS coordinates..."
              );
              startGpsTracking();
            } else {
              startGpsTracking();
            }
          };
        })
        .catch(function () {
          // Permissions API query unavailable; rely on watchPosition callbacks
        });
    } catch (error) {
      // Ignore Permissions API errors
    }
  }

  function startGpsTracking() {
    if (!navigator.geolocation) {
      gpsPermissionState = "unsupported";
      setGpsBadge(
        "GPS unsupported in this browser",
        "is-error",
        "This browser does not support navigator.geolocation. Use Mark Arrived manually."
      );
      return;
    }

    if (window.isSecureContext === false) {
      gpsPermissionState = "denied";
      setGpsBadge(
        "GPS requires HTTPS or localhost",
        "is-error",
        "Geolocation is blocked on non-secure origins. Open TripFlow via http://127.0.0.1, http://localhost, or HTTPS, or use Mark Arrived manually."
      );
      updateNextStopProximityAndAutoArrive();
      return;
    }

    wirePermissionStatusWatcher();
    stopGpsWatch();
    if (gpsPermissionState === "granted") {
      setGpsBadge(
        "Location permission granted — locating...",
        "",
        "Acquiring GPS coordinates. Arrival only triggers once coordinates are within 150 m."
      );
    } else {
      setGpsBadge(
        "Requesting GPS permission...",
        "",
        "Allow browser location access if prompted, or click Mark Arrived manually."
      );
    }

    gpsWatchId = navigator.geolocation.watchPosition(
      function (position) {
        const ts = typeof position.timestamp === "number" ? position.timestamp : Date.now();
        if (ts < lastGpsTimestamp) {
          return;
        }
        lastGpsTimestamp = ts;
        gpsPermissionState = "granted";
        currentPosition = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy || 0,
        };
        const acc = Math.round(currentPosition.accuracy);
        if (acc > MAX_ACCEPTABLE_ACCURACY_M) {
          setGpsBadge(
            "GPS granted (low accuracy ±" + acc + " m)",
            "",
            "GPS accuracy is currently ±" +
              acc +
              " m (> " +
              MAX_ACCEPTABLE_ACCURACY_M +
              " m). Automatic arrival is paused until accuracy improves; you can still click Mark Arrived manually."
          );
        } else {
          setGpsBadge(
            "GPS permission granted • Tracking active (±" + acc + " m)",
            "is-active",
            ""
          );
        }
        updateNextStopProximityAndAutoArrive();
        maybeRerouteIfOffRoute();
        renderTurnByTurnInstructions();
        drawNavigationMap(false);
      },
      handleGeolocationError,
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
    );
  }

  function renderRatingSection(trip) {
    const existingRating = trip.App_Rating;
    ratingStarButtons.forEach(function (btn) {
      const val = Number(btn.getAttribute("data-rating"));
      const highlightVal = existingRating !== null && existingRating !== undefined ? existingRating : selectedRating;
      btn.classList.toggle("is-selected", val <= highlightVal && highlightVal > 0);
      btn.disabled = existingRating !== null && existingRating !== undefined;
    });

    if (existingRating !== null && existingRating !== undefined) {
      appRatingHelper.textContent =
        "You rated TripFlow " + existingRating + " out of 5 stars for this trip.";
      setStatus(ratingStatus, "success", "Thank You for Rating TripFlow!");
      submitRatingBtn.disabled = true;
      submitRatingBtn.textContent = "Rating Submitted";
    } else {
      appRatingHelper.textContent =
        "Select a 1 to 5 star rating for the TripFlow application.";
      clearStatus(ratingStatus);
      submitRatingBtn.disabled = selectedRating < 1 || selectedRating > 5;
      submitRatingBtn.textContent = "Submit Rating";
    }
  }

  function renderTripState(trip) {
    const stops = Array.isArray(trip && trip.stops) ? trip.stops.slice() : [];
    stops.sort(function (a, b) {
      return Number(a.Stop_Order || 0) - Number(b.Stop_Order || 0);
    });
    const total = stops.length;
    const arrived = stops.filter(function (s) {
      return s.Stop_Status === "Arrived";
    }).length;
    const pending = total - arrived;
    const nextStopFromStops =
      stops.find(function (s) {
        return s.Stop_Status !== "Arrived";
      }) || null;
    const canCompleteFromStops =
      trip.Trip_Status === "In_Progress" && total > 0 && pending === 0;

    // Keep serialized counts synchronized with actual TRIP_PLACE rows
    currentTrip = Object.assign({}, trip, {
      stops: stops,
      total_stops: total,
      arrived_stops: arrived,
      pending_stops: pending,
      next_pending_stop: nextStopFromStops,
      can_complete: canCompleteFromStops,
    });
    const pct = total > 0 ? Math.round((arrived / total) * 100) : 0;

    activeTripTitle.textContent = "Trip #" + trip.Trip_ID + " Navigation";
    activeTripSubtitle.textContent =
      "From " + trip.Starting_Location + " • Status: " + trip.Trip_Status;
    activeProgressPill.textContent = arrived + " of " + total + " completed";

    if (trip.Trip_Status === "Completed") {
      stopGpsWatch();
      activeNavigationPanel.hidden = true;
      if (navInstructionsCard) {
        navInstructionsCard.hidden = true;
      }
      completionScreenCard.hidden = false;

      completionSummaryText.textContent =
        "Trip #" +
        trip.Trip_ID +
        " from " +
        trip.Starting_Location +
        " is complete (" +
        trip.Total_Distance_Km +
        " km, " +
        trip.Estimated_Time +
        "). We hope you enjoyed travelling with TripFlow!";

      completionStopsList.textContent = "";
      (trip.stops || []).forEach(function (stop) {
        const li = document.createElement("li");
        li.className = "recommended-stop-pill";
        li.textContent = stop.Stop_Order + ". " + stop.Place_Name;
        completionStopsList.appendChild(li);
      });

      renderRatingSection(trip);
      return;
    }

    completionScreenCard.hidden = true;
    activeNavigationPanel.hidden = false;

    activeRouteHeading.textContent =
      "Starting Location: " + trip.Starting_Location;
    activeTripMetrics.textContent =
      trip.Total_Distance_Km +
      " km • " +
      trip.Estimated_Time +
      " • " +
      arrived +
      " of " +
      total +
      " destinations completed";
    activeProgressBarFill.style.width = pct + "%";
    activeStopsRemainingBadge.textContent = pending + " remaining";

    const nextStop = currentTrip.next_pending_stop;
    markNextArrivedBtn.disabled = false;
    markNextArrivedBtn.textContent = "Mark Arrived";

    if (nextStop) {
      nextStopCard.hidden = false;
      if (allStopsArrivedCard) {
        allStopsArrivedCard.hidden = true;
      }
      nextStopTitle.textContent =
        "Stop " + nextStop.Stop_Order + ": " + nextStop.Place_Name;
      nextStopAddress.textContent = nextStop.Address || "";
      updateNextStopProximityAndAutoArrive();
    } else {
      nextStopCard.hidden = true;
      nextStopDistanceInfo.textContent = "";
      if (allStopsArrivedCard) {
        allStopsArrivedCard.hidden = false;
      }
    }

    activeStopsList.textContent = "";
    (trip.stops || []).forEach(function (stop) {
      const arrivedDone = stop.Stop_Status === "Arrived";
      const isNext = nextStop && nextStop.Place_ID === stop.Place_ID;

      const li = document.createElement("li");
      li.className =
        "active-stop-item" +
        (arrivedDone ? " is-arrived" : "") +
        (isNext ? " is-next" : "");

      const main = document.createElement("div");
      main.className = "active-stop-main";

      const titleRow = document.createElement("div");
      titleRow.className = "active-stop-title-row";

      const num = document.createElement("span");
      num.className = "stop-number";
      num.textContent = String(stop.Stop_Order);

      const name = document.createElement("strong");
      name.textContent = stop.Place_Name;

      const statusBadge = document.createElement("span");
      statusBadge.className =
        "destination-type " + (arrivedDone ? "type-tourist" : "type-religious");
      statusBadge.textContent = arrivedDone ? "Arrived" : isNext ? "Next Stop" : "Pending";

      titleRow.appendChild(num);
      titleRow.appendChild(name);
      titleRow.appendChild(statusBadge);

      const sub = document.createElement("p");
      sub.className = "field-hint";
      sub.textContent =
        (stop.Address || "") + " • Segment: " + stop.Distance_From_Previous_Stop + " km";

      main.appendChild(titleRow);
      main.appendChild(sub);
      li.appendChild(main);

      if (!arrivedDone && trip.Trip_Status === "In_Progress") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-outline btn-sm";
        btn.textContent = "Mark Arrived";
        btn.addEventListener("click", function () {
          markStopArrived(stop.Place_ID, btn, false);
        });
        li.appendChild(btn);
      }

      activeStopsList.appendChild(li);
    });

    completeTripBtn.disabled = !canCompleteFromStops;
    completeTripBtn.textContent = canCompleteFromStops
      ? "Complete Trip"
      : "Complete Trip (" + pending + " pending)";
    if (topCompleteTripBtn) {
      topCompleteTripBtn.disabled = !canCompleteFromStops;
      topCompleteTripBtn.textContent = "Complete Trip";
    }

    drawNavigationMap(true);
    renderTurnByTurnInstructions();
  }

  async function refreshTripFromServer(tripId) {
    const resp = await fetch("/api/trips/" + tripId, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    const contentType = resp.headers.get("content-type") || "";
    if (!resp.ok || !contentType.includes("application/json")) {
      return null;
    }
    const payload = await resp.json();
    return payload && payload.trip ? payload.trip : null;
  }

  async function markStopArrived(placeId, triggerBtn, isAuto) {
    if (!currentTrip || isMarkingArrival || inFlightPlaceIds.has(placeId)) {
      return;
    }
    clearStatus(activeGlobalStatus);
    isMarkingArrival = true;
    inFlightPlaceIds.add(placeId);
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = "Saving...";
    }

    let requestSucceeded = false;
    try {
      const response = await fetch(
        "/api/trips/" + currentTrip.Trip_ID + "/stops/" + placeId + "/arrive",
        {
          method: "PUT",
          credentials: "same-origin",
        }
      );
      if (response.status === 401 || response.status === 403) {
        window.location.href = "login.html";
        return;
      }
      const contentType = response.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await response.json()
        : null;
      if (!response.ok) {
        setStatus(
          activeGlobalStatus,
          "error",
          (data && data.detail) ||
            "Unable to mark destination arrived (HTTP " + response.status + ")."
        );
        return;
      }

      requestSucceeded = true;
      let latestTrip = await refreshTripFromServer(currentTrip.Trip_ID).catch(
        function () {
          return null;
        }
      );
      if (!latestTrip && data && data.trip) {
        latestTrip = data.trip;
      }

      if (latestTrip) {
        renderTripState(latestTrip);
      }
      setStatus(
        activeGlobalStatus,
        "success",
        isAuto
          ? "GPS arrival detected! Destination marked Arrived."
          : (data && data.message) || "Destination marked Arrived."
      );
    } catch (error) {
      setStatus(
        activeGlobalStatus,
        "error",
        "Network error while updating stop arrival. Please try again."
      );
    } finally {
      isMarkingArrival = false;
      inFlightPlaceIds.delete(placeId);
      if (triggerBtn && (!requestSucceeded || document.body.contains(triggerBtn))) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = "Mark Arrived";
      }
    }
  }

  async function completeCurrentTrip() {
    if (!currentTrip || isCompletingTrip) {
      return;
    }
    clearStatus(activeGlobalStatus);
    isCompletingTrip = true;
    completeTripBtn.disabled = true;
    completeTripBtn.textContent = "Completing...";
    if (topCompleteTripBtn) {
      topCompleteTripBtn.disabled = true;
      topCompleteTripBtn.textContent = "Completing...";
    }

    let requestSucceeded = false;
    try {
      const response = await fetch(
        "/api/trips/" + currentTrip.Trip_ID + "/complete",
        {
          method: "PUT",
          credentials: "same-origin",
        }
      );
      if (response.status === 401 || response.status === 403) {
        window.location.href = "login.html";
        return;
      }
      const contentType = response.headers.get("content-type") || "";
      const data = contentType.includes("application/json")
        ? await response.json()
        : null;
      if (!response.ok) {
        setStatus(
          activeGlobalStatus,
          "error",
          (data && data.detail) ||
            "Unable to complete trip (HTTP " + response.status + ")."
        );
        return;
      }

      requestSucceeded = true;
      clearStatus(activeGlobalStatus);
      renderTripState(data.trip);
    } catch (error) {
      setStatus(
        activeGlobalStatus,
        "error",
        "Network error while completing trip. Please try again."
      );
    } finally {
      isCompletingTrip = false;
      if (!requestSucceeded) {
        completeTripBtn.disabled = currentTrip ? !currentTrip.can_complete : false;
        completeTripBtn.textContent = "Complete Trip";
        if (topCompleteTripBtn) {
          topCompleteTripBtn.disabled = currentTrip ? !currentTrip.can_complete : false;
          topCompleteTripBtn.textContent = "Complete Trip";
        }
      }
    }
  }

  async function submitAppRating() {
    if (!currentTrip || isSubmittingRating || selectedRating < 1 || selectedRating > 5) {
      return;
    }
    clearStatus(ratingStatus);
    isSubmittingRating = true;
    submitRatingBtn.disabled = true;
    submitRatingBtn.textContent = "Submitting...";

    try {
      const response = await fetch(
        "/api/trips/" + currentTrip.Trip_ID + "/rate",
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rating: selectedRating }),
        }
      );
      if (response.status === 401 || response.status === 403) {
        window.location.href = "login.html";
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setStatus(
          ratingStatus,
          "error",
          data.detail || "Unable to submit app rating."
        );
        submitRatingBtn.disabled = false;
        submitRatingBtn.textContent = "Submit Rating";
        return;
      }

      renderTripState(data.trip);
    } catch (error) {
      setStatus(
        ratingStatus,
        "error",
        "Network error while submitting app rating."
      );
      submitRatingBtn.disabled = false;
      submitRatingBtn.textContent = "Submit Rating";
    } finally {
      isSubmittingRating = false;
    }
  }

  async function initActiveTrip() {
    try {
      const meResp = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
      });
      const meCt = meResp.headers.get("content-type") || "";
      if (!meResp.ok || !meCt.includes("application/json")) {
        activeAuthNotice.textContent =
          "Active trip navigation requires the FastAPI backend. Please login.";
        activeAuthLinks.hidden = false;
        return;
      }
      const session = await meResp.json();
      if (!session.authenticated || session.role !== "user") {
        activeAuthNotice.textContent =
          "Please log in with your TripFlow user account to access active trip navigation.";
        activeAuthLinks.hidden = false;
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const rawTripId = params.get("trip_id");
      let tripData = null;

      if (rawTripId && Number.isInteger(Number(rawTripId)) && Number(rawTripId) > 0) {
        const resp = await fetch("/api/trips/" + Number(rawTripId), {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });
        const data = await resp.json();
        if (!resp.ok) {
          activeAuthNotice.textContent =
            data.detail || "Could not load the requested trip.";
          activeAuthLinks.hidden = false;
          return;
        }
        tripData = data.trip;

        // Automatically start if Upcoming trip was opened directly
        if (tripData && tripData.Trip_Status === "Upcoming") {
          const startResp = await fetch("/api/trips/" + tripData.Trip_ID + "/start", {
            method: "PUT",
            credentials: "same-origin",
          });
          if (startResp.ok) {
            const started = await startResp.json();
            tripData = started.trip;
          }
        }
      } else {
        const listResp = await fetch("/api/trips", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });
        const listData = await listResp.json();
        tripData = listData && listData.resume_trip ? listData.resume_trip : null;
        if (!tripData) {
          activeAuthNotice.textContent =
            "You do not have an active trip right now. Open My Trips to start an upcoming trip.";
          activeAuthLinks.hidden = false;
          return;
        }
      }

      activeAuthGate.hidden = true;
      activeWorkspace.hidden = false;
      renderTripState(tripData);

      if (tripData.Trip_Status === "In_Progress") {
        loadBrowserMapConfig();
        startGpsTracking();
      }
    } catch (error) {
      activeAuthNotice.textContent =
        "Unable to load active trip details from the server.";
      activeAuthLinks.hidden = false;
    }
  }

  markNextArrivedBtn.addEventListener("click", function () {
    if (currentTrip && currentTrip.next_pending_stop) {
      markStopArrived(currentTrip.next_pending_stop.Place_ID, markNextArrivedBtn, false);
    }
  });

  retryGpsBtn.addEventListener("click", startGpsTracking);
  if (toggleFollowBtn) {
    updateFollowButtonUI();
    toggleFollowBtn.addEventListener("click", function () {
      isFollowMode = !isFollowMode;
      updateFollowButtonUI();
      if (isFollowMode && currentPosition && navMapInstance) {
        navMapInstance.panTo({ lat: currentPosition.lat, lng: currentPosition.lng });
      }
    });
  }
  if (recenterMapBtn) {
    recenterMapBtn.addEventListener("click", recenterMapOnUser);
  }
  if (navTravelModeSelect) {
    navTravelModeSelect.addEventListener("change", function () {
      hasInitialMapBounds = false;
      loadBackendActiveDirections(false);
    });
  }
  if (navPreferenceSelect) {
    navPreferenceSelect.addEventListener("change", function () {
      hasInitialMapBounds = false;
      loadBackendActiveDirections(false);
    });
  }
  window.addEventListener("beforeunload", stopGpsWatch);
  completeTripBtn.addEventListener("click", completeCurrentTrip);
  if (topCompleteTripBtn) {
    topCompleteTripBtn.addEventListener("click", completeCurrentTrip);
  }
  submitRatingBtn.addEventListener("click", submitAppRating);

  ratingStarButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (currentTrip && currentTrip.App_Rating !== null && currentTrip.App_Rating !== undefined) {
        return;
      }
      selectedRating = Number(btn.getAttribute("data-rating")) || 0;
      ratingStarButtons.forEach(function (starBtn) {
        const v = Number(starBtn.getAttribute("data-rating"));
        starBtn.classList.toggle("is-selected", v <= selectedRating);
      });
      submitRatingBtn.disabled = selectedRating < 1 || selectedRating > 5;
    });
  });

  activeLogoutBtn.addEventListener("click", async function () {
    stopGpsWatch();
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
    } finally {
      window.location.href = "login.html";
    }
  });

  initActiveTrip();
})();
