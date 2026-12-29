(() => {
  "use strict";

  const STORAGE_KEYS = {
    reports: "tdrr_public_reports_v2",
    ownReports: "tdrr_own_reports_v2",
    upvotes: "tdrr_upvotes_v2",
    checklist: "tdrr_checklist_v2",
    lang: "tdrr_lang_v2",
    tileMode: "tdrr_tilemode_v2",
    taclobanWeather: "tdrr_weather_tacloban_v2",
    stationsWeather: "tdrr_weather_stations_v2",
  };

  const TRANSPARENT_TILE =
    "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

  const WMO_CODES = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Foggy",
    48: "Heavy fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Light rain",
    63: "Moderate rain",
    65: "Heavy rain",
    80: "Rain showers",
    81: "Moderate showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm w/ hail",
    99: "Severe thunderstorm",
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage unavailable or full
    }
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function statusClass(status) {
    if (status === "OPEN") return "open";
    if (status === "NEAR FULL") return "near-full";
    return "full";
  }

  function degToCompass(deg) {
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
  }

  function formatPhtFromEpoch(epochSec) {
    return (
      new Intl.DateTimeFormat("en-PH", {
        timeZone: "Asia/Manila",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(epochSec * 1000)) + " PHT"
    );
  }

  function formatPhtFromIso(isoStr) {
    if (!isoStr) return "N/A";
    const normalized =
      isoStr.endsWith("Z") || /[+-]\d\d:\d\d$/.test(isoStr)
        ? isoStr
        : `${isoStr}+08:00`;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return isoStr;
    return (
      new Intl.DateTimeFormat("en-PH", {
        timeZone: "Asia/Manila",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(d) + " PHT"
    );
  }

  function formatHourLabel(isoStr) {
    if (!isoStr) return "";
    const parts = isoStr.split("T");
    if (parts.length < 2) return isoStr;
    const h = Number(parts[1].slice(0, 2));
    if (Number.isNaN(h)) return parts[1].slice(0, 5);
    const suffix = h >= 12 ? "PM" : "AM";
    const hr12 = h % 12 === 0 ? 12 : h % 12;
    return `${hr12}${suffix}`;
  }

  function weatherSeverity(current) {
    if (!current) return "info";
    const wind = Number(current.wind_speed_10m || 0);
    const gusts = Number(current.wind_gusts_10m || 0);
    const rain = Number(current.precipitation || 0);
    const press = Number(current.surface_pressure || 1013);
    if (wind >= 55 || gusts >= 75 || rain >= 10 || press <= 998)
      return "danger";
    if (wind >= 30 || gusts >= 50 || rain >= 2 || press <= 1005) return "warn";
    return "info";
  }

  const state = {
    centers: clone(DEFAULT_CENTERS),
    reports: loadJSON(STORAGE_KEYS.reports, clone(DEFAULT_REPORTS)),
    ownReports: loadJSON(STORAGE_KEYS.ownReports, []),
    upvotes: loadJSON(STORAGE_KEYS.upvotes, []),
    checklist: loadJSON(STORAGE_KEYS.checklist, {}),
    lang: loadJSON(STORAGE_KEYS.lang, "en"),
    tileMode: loadJSON(STORAGE_KEYS.tileMode, "dark"),
    taclobanWeather: loadJSON(STORAGE_KEYS.taclobanWeather, null),
    stationsWeather: loadJSON(STORAGE_KEYS.stationsWeather, null),
    activeDrawer: null,
    centerFilter: "ALL",
    centerQuery: "",
    pickMode: false,
    pendingCoords: null,
    userCoords: null,
    reportDraft: {
      type: "Flooded Road",
      depth: REPORT_SEVERITY_OPTIONS["Flooded Road"][0],
      barangay: "",
      note: "",
    },
    radarEnabled: false,
    radarMode: "radar", // "radar" | "satellite"
    radarOpacity: 0.68,
    radarData: null,
    radarFrames: [],
    radarFrameIndex: 0,
    radarTimer: null,
    radarLayers: [],
    showPar: true,
    showStations: true,
    mapScope: "tacloban", // "tacloban" | "storm"
  };

  // DOM References
  const el = {
    alertBanner: document.getElementById("alertBanner"),
    alertText: document.getElementById("alertText"),
    alertActionBtn: document.getElementById("alertActionBtn"),
    openStormBtn: document.getElementById("openStormBtn"),
    stormPulseDot: document.getElementById("stormPulseDot"),
    nearestBtn: document.getElementById("nearestBtn"),
    openCentersBtn: document.getElementById("openCentersBtn"),
    openReportBtn: document.getElementById("openReportBtn"),
    openHotlinesBtn: document.getElementById("openHotlinesBtn"),
    openChecklistBtn: document.getElementById("openChecklistBtn"),
    mapDiv: document.getElementById("map"),
    viewTaclobanBtn: document.getElementById("viewTaclobanBtn"),
    viewStormBtn: document.getElementById("viewStormBtn"),
    pickModeBanner: document.getElementById("pickModeBanner"),
    cancelPickBtn: document.getElementById("cancelPickBtn"),
    routeBanner: document.getElementById("routeBanner"),
    routeBannerText: document.getElementById("routeBannerText"),
    gmapsRouteLink: document.getElementById("gmapsRouteLink"),
    clearRouteBtn: document.getElementById("clearRouteBtn"),
    radarBar: document.getElementById("radarBar"),
    radarPlayBtn: document.getElementById("radarPlayBtn"),
    radarPlayIcon: document.getElementById("radarPlayIcon"),
    radarPauseIcon: document.getElementById("radarPauseIcon"),
    radarLayerLabel: document.getElementById("radarLayerLabel"),
    radarTimestamp: document.getElementById("radarTimestamp"),
    radarScrubber: document.getElementById("radarScrubber"),
    radarCloseBtn: document.getElementById("radarCloseBtn"),
    radarLegendItem: document.getElementById("radarLegendItem"),
    tileToggle: document.getElementById("tileToggle"),
    drawerBackdrop: document.getElementById("drawerBackdrop"),
    sideDrawer: document.getElementById("sideDrawer"),
    drawerTitle: document.getElementById("drawerTitle"),
    drawerCloseBtn: document.getElementById("drawerCloseBtn"),
    drawerBody: document.getElementById("drawerBody"),
    toast: document.getElementById("toast"),
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add("hidden"), 3200);
  }

  // Initialize Leaflet Map with separate panes so dark filter NEVER inverts rain radar
  const map = L.map("map", {
    center: APP_CONFIG.CITY_CENTER,
    zoom: APP_CONFIG.CITY_ZOOM,
    zoomControl: true,
    minZoom: 4,
    maxZoom: 19,
  });

  map.createPane("baseMapPane");
  map.getPane("baseMapPane").style.zIndex = 200;

  map.createPane("parPane");
  map.getPane("parPane").style.zIndex = 260;

  map.createPane("hazardPane");
  map.getPane("hazardPane").style.zIndex = 300;

  map.createPane("radarPane");
  map.getPane("radarPane").style.zIndex = 360;
  map.getPane("radarPane").style.pointerEvents = "none";

  const osmLayer = L.tileLayer(
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
      pane: "baseMapPane",
      className: "base-map-tiles",
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    },
  );

  const cartoDarkLayer = APP_CONFIG.CARTO_API_KEY
    ? L.tileLayer(
        `https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${encodeURIComponent(
          APP_CONFIG.CARTO_API_KEY,
        )}`,
        {
          pane: "baseMapPane",
          className: "base-map-tiles",
          maxZoom: 20,
          attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
        },
      )
    : null;

  let activeBaseLayer = null;
  const parLayer = L.layerGroup().addTo(map);
  const hazardLayer = L.layerGroup().addTo(map);
  const stationLayer = L.layerGroup().addTo(map);
  const centerLayer = L.layerGroup().addTo(map);
  const reportLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const userLayer = L.layerGroup().addTo(map);

  const reportMarkersById = new Map();

  function applyTileMode(mode) {
    state.tileMode = mode;
    saveJSON(STORAGE_KEYS.tileMode, mode);

    if (activeBaseLayer) map.removeLayer(activeBaseLayer);
    el.mapDiv.classList.remove("tiles-dark", "tiles-lite");

    if (mode === "dark") {
      if (cartoDarkLayer) {
        activeBaseLayer = cartoDarkLayer;
      } else {
        activeBaseLayer = osmLayer;
        el.mapDiv.classList.add("tiles-dark");
      }
      if (!map.hasLayer(hazardLayer)) hazardLayer.addTo(map);
    } else if (mode === "osm") {
      activeBaseLayer = osmLayer;
      if (!map.hasLayer(hazardLayer)) hazardLayer.addTo(map);
    } else {
      activeBaseLayer = osmLayer;
      el.mapDiv.classList.add("tiles-lite");
      if (map.hasLayer(hazardLayer)) map.removeLayer(hazardLayer);
    }

    activeBaseLayer.addTo(map);
    el.tileToggle.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tile === mode);
    });
  }

  // Scope View Switcher (Tacloban vs PH / Bagyo)
  function switchMapScope(scope) {
    state.mapScope = scope;
    el.viewTaclobanBtn.classList.toggle("active", scope === "tacloban");
    el.viewStormBtn.classList.toggle("active", scope === "storm");

    if (scope === "storm") {
      map.flyTo(APP_CONFIG.STORM_CENTER, APP_CONFIG.STORM_ZOOM, {
        duration: 0.9,
      });
      if (!state.radarEnabled) {
        enableRadar(true);
      }
      renderStations();
    } else {
      map.flyTo(APP_CONFIG.CITY_CENTER, APP_CONFIG.CITY_ZOOM, {
        duration: 0.9,
      });
    }
  }

  // PAR Boundary Box
  function renderPar() {
    parLayer.clearLayers();
    if (!state.showPar) return;
    L.polyline(PAR_BOUNDARY, {
      pane: "parPane",
      color: "#60a5fa",
      weight: 1.5,
      dashArray: "7 7",
      opacity: 0.72,
    })
      .bindPopup(
        `<p class="popup-title">Philippine Area of Responsibility (PAR)</p>` +
          `<p class="popup-meta">Official monitoring zone ng PAGASA. Kapag pumasok ang bagyo dito, regular nang naglalabas ng Severe Weather Bulletin ang PAGASA.</p>`,
      )
      .addTo(parLayer);
  }

  // Hazard Polygons
  function renderHazards() {
    hazardLayer.clearLayers();
    HAZARD_ZONES.forEach((zone) => {
      const isHigh = zone.level === "high";
      L.polygon(zone.coords, {
        pane: "hazardPane",
        color: isHigh ? "#dc2626" : "#f59e0b",
        weight: 1.8,
        fillColor: isHigh ? "#dc2626" : "#f59e0b",
        fillOpacity: isHigh ? 0.24 : 0.16,
      })
        .bindPopup(
          `<p class="popup-title">${escapeHtml(zone.name)}</p>` +
            `<p class="popup-meta">${escapeHtml(zone.description)}</p>` +
            `<span class="badge ${isHigh ? "badge-full" : "badge-near-full"}">${
              isHigh ? "High Risk" : "Moderate Watch"
            }</span>`,
        )
        .addTo(hazardLayer);
    });
  }

  // Evacuation Centers
  function renderCenters() {
    centerLayer.clearLayers();
    state.centers.forEach((c) => {
      const cls = statusClass(c.status);
      const pct =
        c.capacity > 0
          ? Math.min(100, Math.round((c.occupancy / c.capacity) * 100))
          : 0;
      const icon = L.divIcon({
        className: "",
        html: `<div class="center-marker ${cls}" title="${escapeHtml(c.name)}"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      L.marker([c.lat, c.lng], { icon })
        .bindPopup(
          `<p class="popup-title">${escapeHtml(c.name)}</p>` +
            `<p class="popup-meta">${escapeHtml(c.barangay)}</p>` +
            `<span class="badge badge-${cls}">${escapeHtml(c.status)}</span> ` +
            `<span style="font-size:0.72rem;color:#a1a1aa">${c.occupancy} / ${c.capacity} (${pct}%)</span>` +
            `<p class="popup-meta" style="margin-top:6px">${escapeHtml(c.notes || "")}</p>` +
            `<div class="popup-actions">` +
            `<button type="button" class="btn btn-xs popup-route-btn" data-center-id="${escapeHtml(
              c.id,
            )}">Route Here</button>` +
            `</div>`,
          {
            autoPanPaddingTopLeft: [24, 72],
            autoPanPaddingBottomRight: [24, 80],
          },
        )
        .addTo(centerLayer);
    });
  }

  // Community Reports
  function buildReportPopupHtml(r) {
    const hasUpvoted = state.upvotes.includes(r.id);
    const isOwn = state.ownReports.includes(r.id);
    return (
      `<p class="popup-title">${escapeHtml(r.type)}</p>` +
      `<p class="popup-meta">${escapeHtml(r.barangay)} · ${escapeHtml(r.depth)}</p>` +
      `<p class="popup-meta">${escapeHtml(r.note || "Walang dagdag na detalye.")}</p>` +
      `<span class="badge badge-neutral">Community Report</span>` +
      `<div class="popup-actions">` +
      `<button type="button" class="btn-outline btn-xs popup-upvote-btn" data-report-id="${escapeHtml(
        r.id,
      )}">${hasUpvoted ? "Confirmed" : "Confirm"} (${r.upvotes})</button>` +
      (isOwn
        ? `<button type="button" class="btn-danger btn-xs popup-delete-btn" data-report-id="${escapeHtml(
            r.id,
          )}">Delete</button>`
        : "") +
      `</div>`
    );
  }

  function renderReports() {
    reportLayer.clearLayers();
    reportMarkersById.clear();

    state.reports.forEach((r) => {
      const icon = L.divIcon({
        className: "",
        html: `<div class="report-marker" title="${escapeHtml(r.type)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fca5a5" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 9v4M12 17h.01" />
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          </svg>
        </div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const marker = L.marker([r.lat, r.lng], { icon });
      marker.bindPopup(() => buildReportPopupHtml(r), {
        autoPanPaddingTopLeft: [24, 72],
        autoPanPaddingBottomRight: [24, 80],
      });
      marker.addTo(reportLayer);
      reportMarkersById.set(r.id, marker);
    });
  }

  // Regional Live Wind & Pressure Stations
  function renderStations() {
    stationLayer.clearLayers();
    if (!state.showStations || !state.stationsWeather?.list?.length) return;

    const showLabels = map.getZoom() <= 10;

    state.stationsWeather.list.forEach((st) => {
      // Avoid crowding downtown Tacloban when zoomed all the way in
      if (st.id === "tacloban" && map.getZoom() >= 12) return;

      const cur = st.current || {};
      const sev = weatherSeverity(cur);
      const cls = sev === "info" ? "" : sev;
      // Meteorological wind direction is FROM deg -> flow arrow points TO deg + 180
      const flowDeg = (Number(cur.wind_direction_10m || 0) + 180) % 360;
      const windVal = Math.round(Number(cur.wind_speed_10m || 0));
      const rainVal = Number(cur.precipitation || 0);
      const pressVal = Math.round(Number(cur.surface_pressure || 0));
      const label = showLabels
        ? `<span class="station-name">${escapeHtml(st.name)}</span>`
        : "";

      const icon = L.divIcon({
        className: "",
        html: `<div class="station-marker" title="${escapeHtml(st.name)} live conditions">
          <div class="station-pill ${cls}">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" style="transform:rotate(${flowDeg}deg)">
              <path d="M12 2L19 21L12 17L5 21L12 2Z" />
            </svg>
            <span>${windVal}</span>
          </div>
          ${label}
        </div>`,
        iconSize: [52, 34],
        iconAnchor: [26, 12],
      });

      const cond = WMO_CODES[cur.weather_code] || "Current reading";
      const marker = L.marker([st.lat, st.lng], { icon });
      marker.bindPopup(
        `<p class="popup-title">${escapeHtml(st.name)} — Live Station</p>` +
          `<p class="popup-meta">${escapeHtml(cond)} (${escapeHtml(
            formatPhtFromIso(cur.time),
          )})</p>` +
          `<p class="popup-meta">Wind: <strong>${windVal} km/h</strong> ${degToCompass(
            cur.wind_direction_10m || 0,
          )} (Gusts: ${Math.round(Number(cur.wind_gusts_10m || 0))} km/h)</p>` +
          `<p class="popup-meta">Rain: <strong>${rainVal.toFixed(
            1,
          )} mm/h</strong> · Pressure: <strong>${pressVal} hPa</strong></p>` +
          `<span class="badge ${
            sev === "danger"
              ? "badge-full"
              : sev === "warn"
                ? "badge-near-full"
                : "badge-open"
          }">${
            sev === "danger"
              ? "High Wind / Storm Alert"
              : sev === "warn"
                ? "Rain / Breezy"
                : "Normal"
          }</span>`,
        {
          autoPanPaddingTopLeft: [24, 72],
          autoPanPaddingBottomRight: [24, 80],
        },
      );
      marker.addTo(stationLayer);
    });
  }

  map.on("zoomend", () => {
    renderStations();
  });

  // Popup Delegated Events
  map.on("popupopen", (e) => {
    const node = e.popup.getElement();
    if (!node) return;

    const routeBtn = node.querySelector(".popup-route-btn");
    if (routeBtn) {
      routeBtn.addEventListener("click", () => {
        const target = state.centers.find(
          (c) => c.id === routeBtn.dataset.centerId,
        );
        if (target) drawRouteToCenter(target);
      });
    }

    const upvoteBtn = node.querySelector(".popup-upvote-btn");
    if (upvoteBtn) {
      upvoteBtn.addEventListener("click", () => {
        const id = upvoteBtn.dataset.reportId;
        toggleUpvote(id, true);
        const marker = reportMarkersById.get(id);
        const report = state.reports.find((r) => r.id === id);
        if (marker && report && marker.getPopup()) {
          marker.getPopup().setContent(buildReportPopupHtml(report));
          marker.getPopup().update();
        }
      });
    }

    const deleteBtn = node.querySelector(".popup-delete-btn");
    if (deleteBtn) {
      deleteBtn.addEventListener("click", () => {
        deleteOwnReport(deleteBtn.dataset.reportId);
      });
    }
  });

  // Live Weather Fetching (Open-Meteo — zero API key, CORS enabled)
  async function fetchTaclobanWeather() {
    const url =
      `${APP_CONFIG.OPEN_METEO_URL}?latitude=${APP_CONFIG.CITY_CENTER[0]}&longitude=${APP_CONFIG.CITY_CENTER[1]}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
      `&hourly=precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,surface_pressure,weather_code` +
      `&forecast_days=2&timezone=Asia%2FManila`;

    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("Weather request failed");
      const data = await res.json();
      state.taclobanWeather = { ...data, fetchedAt: new Date().toISOString() };
      saveJSON(STORAGE_KEYS.taclobanWeather, state.taclobanWeather);
      updateLiveBanner();
      if (state.activeDrawer === "storm") renderStormView();
    } catch {
      updateLiveBanner(true);
    }
  }

  async function fetchRegionalStations() {
    const lats = PH_STATIONS.map((s) => s.lat).join(",");
    const lngs = PH_STATIONS.map((s) => s.lng).join(",");
    const url =
      `${APP_CONFIG.OPEN_METEO_URL}?latitude=${lats}&longitude=${lngs}` +
      `&current=wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,precipitation,weather_code` +
      `&timezone=Asia%2FManila`;

    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error("Regional stations request failed");
      const raw = await res.json();
      const arr = Array.isArray(raw) ? raw : [raw];
      const list = PH_STATIONS.map((meta, idx) => ({
        ...meta,
        current: arr[idx]?.current || null,
      })).filter((item) => item.current);

      state.stationsWeather = { list, fetchedAt: new Date().toISOString() };
      saveJSON(STORAGE_KEYS.stationsWeather, state.stationsWeather);
      renderStations();
      if (state.activeDrawer === "storm") renderStormView();
    } catch {
      renderStations();
    }
  }

  function updateLiveBanner(isOfflineError = false) {
    const cur = state.taclobanWeather?.current;
    el.alertBanner.classList.remove("alert-info", "alert-warn", "alert-danger");
    el.stormPulseDot.classList.remove("warn", "danger");

    if (!cur) {
      el.alertBanner.classList.add("alert-info");
      el.alertText.textContent = isOfflineError
        ? "OFFLINE: Walang live weather data sa ngayon. Gumagana pa rin ang cached mapa, hotlines, at Go-Bag checklist."
        : "Checking live weather & storm telemetry for Tacloban City...";
      return;
    }

    const sev = weatherSeverity(cur);
    const wind = Math.round(Number(cur.wind_speed_10m || 0));
    const gusts = Math.round(Number(cur.wind_gusts_10m || 0));
    const rain = Number(cur.precipitation || 0).toFixed(1);
    const press = Math.round(Number(cur.surface_pressure || 0));
    const cond = WMO_CODES[cur.weather_code] || "Live Reading";
    const offlineTag = isOfflineError ? " (cached)" : "";

    if (sev === "danger") {
      el.alertBanner.classList.add("alert-danger");
      el.stormPulseDot.classList.add("danger");
      el.alertText.textContent = `STRONG WEATHER${offlineTag} — Tacloban: ${cond}, Wind ${wind} km/h (gusts ${gusts}), Rain ${rain} mm/h, ${press} hPa. Sundin ang opisyal na babala ng PAGASA/CDRRMO.`;
    } else if (sev === "warn") {
      el.alertBanner.classList.add("alert-warn");
      el.stormPulseDot.classList.add("warn");
      el.alertText.textContent = `WEATHER WATCH${offlineTag} — Tacloban: ${cond}, Wind ${wind} km/h (gusts ${gusts}), Rain ${rain} mm/h, ${press} hPa.`;
    } else {
      el.alertBanner.classList.add("alert-info");
      el.alertText.textContent = `LIVE TACLOBAN${offlineTag}: ${cond} · ${Math.round(
        Number(cur.temperature_2m || 0),
      )}°C · Wind ${wind} km/h · Rain ${rain} mm/h · ${press} hPa`;
    }
  }

  // Live RainViewer Radar Overlay
  function clearRadarLayers() {
    stopRadarAnimation();
    state.radarLayers.forEach((l) => {
      if (map.hasLayer(l)) map.removeLayer(l);
    });
    state.radarLayers = [];
  }

  function stopRadarAnimation() {
    if (state.radarTimer) {
      clearInterval(state.radarTimer);
      state.radarTimer = null;
    }
    el.radarPlayIcon.classList.remove("hidden");
    el.radarPauseIcon.classList.add("hidden");
  }

  function startRadarAnimation() {
    if (state.radarFrames.length <= 1) return;
    stopRadarAnimation();
    el.radarPlayIcon.classList.add("hidden");
    el.radarPauseIcon.classList.remove("hidden");
    state.radarTimer = setInterval(() => {
      const next = (state.radarFrameIndex + 1) % state.radarFrames.length;
      showRadarFrame(next);
    }, 850);
  }

  function showRadarFrame(index) {
    if (!state.radarFrames.length) return;
    const safeIdx = Math.max(0, Math.min(state.radarFrames.length - 1, index));
    state.radarFrameIndex = safeIdx;
    el.radarScrubber.value = String(safeIdx);

    state.radarLayers.forEach((layer, idx) => {
      layer.setOpacity(idx === safeIdx ? state.radarOpacity : 0);
    });

    const frame = state.radarFrames[safeIdx];
    const kind =
      frame.kind === "satellite"
        ? "CLOUD IR"
        : frame.kind === "nowcast"
          ? "FORECAST"
          : "RADAR";
    el.radarLayerLabel.textContent = kind;
    el.radarTimestamp.textContent = formatPhtFromEpoch(frame.time);
  }

  function rebuildRadarLayers() {
    clearRadarLayers();
    if (!state.radarData || !state.radarEnabled) return;

    const host = state.radarData.host || "https://tilecache.rainviewer.com";
    let frames = [];

    if (
      state.radarMode === "satellite" &&
      Array.isArray(state.radarData.satellite?.infrared) &&
      state.radarData.satellite.infrared.length > 0
    ) {
      frames = state.radarData.satellite.infrared.map((f) => ({
        ...f,
        kind: "satellite",
      }));
    } else {
      const past = Array.isArray(state.radarData.radar?.past)
        ? state.radarData.radar.past.map((f) => ({ ...f, kind: "past" }))
        : [];
      const nowcast = Array.isArray(state.radarData.radar?.nowcast)
        ? state.radarData.radar.nowcast.map((f) => ({ ...f, kind: "nowcast" }))
        : [];
      frames = [...past, ...nowcast];
    }

    state.radarFrames = frames;
    if (!frames.length) {
      el.radarLayerLabel.textContent = "RADAR";
      el.radarTimestamp.textContent = "No frames available";
      el.radarScrubber.max = "0";
      return;
    }

    frames.forEach((f) => {
      const colorScheme = f.kind === "satellite" ? "0/0_0" : "2/1_1";
      const layer = L.tileLayer(
        `${host}${f.path}/256/{z}/{x}/{y}/${colorScheme}.png`,
        {
          pane: "radarPane",
          opacity: 0,
          maxNativeZoom: 7,
          maxZoom: 18,
          errorTileUrl: TRANSPARENT_TILE,
          attribution: "Weather radar &copy; RainViewer",
        },
      );
      layer.addTo(map);
      state.radarLayers.push(layer);
    });

    el.radarScrubber.min = "0";
    el.radarScrubber.max = String(frames.length - 1);
    const latestPastIndex = frames.reduce(
      (acc, cur, i) => (cur.kind !== "nowcast" ? i : acc),
      frames.length - 1,
    );
    showRadarFrame(latestPastIndex);
  }

  async function enableRadar(showBar = true) {
    state.radarEnabled = true;
    el.radarLegendItem.classList.remove("hidden");
    if (showBar) el.radarBar.classList.remove("hidden");
    el.radarTimestamp.textContent = "Loading live radar...";

    try {
      const res = await fetch(APP_CONFIG.RAINVIEWER_URL, { cache: "no-store" });
      if (!res.ok) throw new Error("Radar API unavailable");
      state.radarData = await res.json();
      rebuildRadarLayers();
      if (state.activeDrawer === "storm") renderStormView();
    } catch {
      el.radarTimestamp.textContent = "Radar offline — showing station data";
      showToast(
        "Hindi ma-load ang live radar ngayon (offline o rate-limited).",
      );
    }
  }

  function disableRadar() {
    state.radarEnabled = false;
    clearRadarLayers();
    el.radarBar.classList.add("hidden");
    el.radarLegendItem.classList.add("hidden");
    if (state.activeDrawer === "storm") renderStormView();
  }

  // Pick Report Coordinates on Map
  map.on("click", (e) => {
    if (!state.pickMode) return;
    state.pendingCoords = {
      lat: Number(e.latlng.lat.toFixed(5)),
      lng: Number(e.latlng.lng.toFixed(5)),
    };
    setPickMode(false);
    openDrawer("report");
    showToast(
      `Lokasyon na-pin: ${state.pendingCoords.lat}, ${state.pendingCoords.lng}`,
    );
  });

  function setPickMode(enabled) {
    state.pickMode = enabled;
    el.pickModeBanner.classList.toggle("hidden", !enabled);
    el.mapDiv.style.cursor = enabled ? "crosshair" : "";
    if (enabled) closeDrawer();
  }

  function showUserMarker(coords) {
    userLayer.clearLayers();
    const icon = L.divIcon({
      className: "",
      html: `<div class="user-dot"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
    L.marker([coords.lat, coords.lng], { icon })
      .bindPopup("Iyong Lokasyon")
      .addTo(userLayer);
  }

  function getUserLocation(callback) {
    if (!navigator.geolocation) {
      const fallback = {
        lat: APP_CONFIG.CITY_CENTER[0],
        lng: APP_CONFIG.CITY_CENTER[1],
      };
      state.userCoords = fallback;
      showToast("Walang GPS sa device — Tacloban City Center ang ginamit.");
      callback(fallback, true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        state.userCoords = coords;
        showUserMarker(coords);
        callback(coords, false);
      },
      () => {
        const fallback = {
          lat: APP_CONFIG.CITY_CENTER[0],
          lng: APP_CONFIG.CITY_CENTER[1],
        };
        state.userCoords = fallback;
        showUserMarker(fallback);
        showToast("Walang GPS permission — Tacloban City Center ang ginamit.");
        callback(fallback, true);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  // Real Road Routing (OSRM) with clean offline Haversine fallback
  async function drawRouteToCenter(center, originOverride) {
    const run = async (origin) => {
      routeLayer.clearLayers();
      closeDrawer();

      const gmapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${center.lat},${center.lng}&travelmode=walking`;
      el.gmapsRouteLink.href = gmapsUrl;

      let routed = false;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const url = `${APP_CONFIG.OSRM_FOOT_URL}/${origin.lng},${origin.lat};${center.lng},${center.lat}?overview=full&geometries=geojson`;
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);

        if (res.ok) {
          const data = await res.json();
          if (data.code === "Ok" && data.routes?.length) {
            const r = data.routes[0];
            const latLngs = r.geometry.coordinates.map(([lng, lat]) => [
              lat,
              lng,
            ]);
            const line = L.polyline(latLngs, {
              color: "#60a5fa",
              weight: 4,
              opacity: 0.92,
            }).addTo(routeLayer);
            map.fitBounds(line.getBounds(), { padding: [60, 60] });
            const km = r.distance / 1000;
            const mins = Math.max(1, Math.round(r.duration / 60));
            el.routeBannerText.textContent = `${center.name} — ${km.toFixed(
              2,
            )} km (~${mins} min lakad, road route)`;
            routed = true;
          }
        }
      } catch {
        // Offline or timeout — fall back below
      }

      if (!routed) {
        const line = L.polyline(
          [
            [origin.lat, origin.lng],
            [center.lat, center.lng],
          ],
          {
            color: "#60a5fa",
            weight: 3.5,
            dashArray: "7 8",
          },
        ).addTo(routeLayer);
        map.fitBounds(line.getBounds(), { padding: [60, 60] });
        const km = haversineKm(origin.lat, origin.lng, center.lat, center.lng);
        const mins = Math.max(1, Math.round((km / 4.5) * 60));
        el.routeBannerText.textContent = `${center.name} — ${km.toFixed(
          2,
        )} km (~${mins} min, straight-line est.)`;
      }

      el.routeBanner.classList.remove("hidden");
    };

    if (originOverride) {
      run(originOverride);
    } else if (state.userCoords) {
      run(state.userCoords);
    } else {
      getUserLocation((coords) => run(coords));
    }
  }

  function findNearestCenter() {
    getUserLocation((origin) => {
      const openOnly = state.centers.filter((c) => c.status !== "FULL");
      const pool = openOnly.length ? openOnly : state.centers;
      let best = pool[0];
      let bestDist = Infinity;
      pool.forEach((c) => {
        const d = haversineKm(origin.lat, origin.lng, c.lat, c.lng);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      });
      drawRouteToCenter(best, origin);
    });
  }

  // Upvote / Delete Own Report
  function toggleUpvote(reportId, keepPopup = false) {
    const r = state.reports.find((item) => item.id === reportId);
    if (!r) return;
    const idx = state.upvotes.indexOf(reportId);
    if (idx === -1) {
      state.upvotes.push(reportId);
      r.upvotes += 1;
      showToast("Na-confirm ang report.");
    } else {
      state.upvotes.splice(idx, 1);
      r.upvotes = Math.max(0, r.upvotes - 1);
    }
    saveJSON(STORAGE_KEYS.upvotes, state.upvotes);
    saveJSON(STORAGE_KEYS.reports, state.reports);
    if (!keepPopup) renderReports();
    if (state.activeDrawer === "report") renderReportListOnly();
  }

  function deleteOwnReport(reportId) {
    if (!state.ownReports.includes(reportId)) return;
    state.reports = state.reports.filter((r) => r.id !== reportId);
    state.ownReports = state.ownReports.filter((id) => id !== reportId);
    state.upvotes = state.upvotes.filter((id) => id !== reportId);
    saveJSON(STORAGE_KEYS.reports, state.reports);
    saveJSON(STORAGE_KEYS.ownReports, state.ownReports);
    saveJSON(STORAGE_KEYS.upvotes, state.upvotes);
    map.closePopup();
    renderReports();
    if (state.activeDrawer === "report") renderReportListOnly();
    showToast("Natanggal na ang report mo.");
  }

  // Copy GPS Rescue SMS
  function copyRescueGps() {
    getUserLocation((coords) => {
      const msg =
        `EMERGENCY RESCUE REQUEST\n` +
        `Location: ${coords.lat}, ${coords.lng}\n` +
        `Map: https://maps.google.com/?q=${coords.lat},${coords.lng}\n` +
        `City: Tacloban City, Leyte\n` +
        `Details: [Bilang ng tao / kalagayan]`;

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(msg)
          .then(() => showToast("Na-copy na ang GPS rescue message."))
          .catch(() => fallbackCopy(msg));
      } else {
        fallbackCopy(msg);
      }
    });
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast("Na-copy na ang GPS rescue message.");
  }

  // Drawer Control
  const DRAWER_TITLES = {
    storm: "Live Bagyo & Weather Radar",
    centers: "Evacuation Centers",
    report: "Community Road & Flood Reports",
    hotlines: "Emergency Hotlines",
    checklist: "Go-Bag Checklist",
  };

  function openDrawer(view) {
    state.activeDrawer = view;
    el.drawerTitle.textContent = DRAWER_TITLES[view] || "Panel";
    el.drawerBackdrop.classList.remove("hidden");
    el.sideDrawer.classList.remove("hidden");
    renderDrawer();
  }

  function closeDrawer() {
    state.activeDrawer = null;
    el.drawerBackdrop.classList.add("hidden");
    el.sideDrawer.classList.add("hidden");
  }

  function renderDrawer() {
    if (state.activeDrawer === "storm") renderStormView();
    if (state.activeDrawer === "centers") renderCentersView();
    if (state.activeDrawer === "report") renderReportView();
    if (state.activeDrawer === "hotlines") renderHotlinesView();
    if (state.activeDrawer === "checklist") renderChecklistView();
  }

  // Drawer View: Live Bagyo & Weather Radar
  function renderStormView() {
    const cur = state.taclobanWeather?.current;
    const hourly = state.taclobanWeather?.hourly;
    const hasSat = Boolean(state.radarData?.satellite?.infrared?.length);

    let lowestPressStation = null;
    let strongestWindStation = null;
    if (state.stationsWeather?.list?.length) {
      state.stationsWeather.list.forEach((st) => {
        if (
          !lowestPressStation ||
          Number(st.current.surface_pressure) <
            Number(lowestPressStation.current.surface_pressure)
        ) {
          lowestPressStation = st;
        }
        if (
          !strongestWindStation ||
          Number(st.current.wind_gusts_10m) >
            Number(strongestWindStation.current.wind_gusts_10m)
        ) {
          strongestWindStation = st;
        }
      });
    }

    let forecastHtml = `<p class="card-sub">Walang forecast data ngayon (subukan i-refresh kapag may signal).</p>`;
    if (hourly?.time?.length) {
      const nowMs = Date.now();
      let startIdx = hourly.time.findIndex((t) => {
        const parsed = new Date(t.endsWith("Z") ? t : `${t}+08:00`).getTime();
        return parsed >= nowMs - 3600000;
      });
      if (startIdx < 0) startIdx = 0;
      const items = hourly.time.slice(startIdx, startIdx + 12);
      forecastHtml = `<div class="forecast-strip">${items
        .map((t, offset) => {
          const i = startIdx + offset;
          return `
            <div class="forecast-pill">
              <div class="fc-time">${escapeHtml(formatHourLabel(t))}</div>
              <div class="fc-rain">${Number(hourly.precipitation_probability?.[i] ?? 0)}%</div>
              <div class="fc-wind">${Math.round(Number(hourly.wind_speed_10m?.[i] ?? 0))} km/h</div>
            </div>
          `;
        })
        .join("")}</div>`;
    }

    const metricsHtml = cur
      ? `
        <div class="metrics-grid">
          <div class="metric-box">
            <div class="metric-label">Wind / Gusts</div>
            <div class="metric-value">${Math.round(cur.wind_speed_10m)} km/h</div>
            <div class="metric-hint">${degToCompass(cur.wind_direction_10m)} · Gusts ${Math.round(
              cur.wind_gusts_10m,
            )} km/h</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Pressure</div>
            <div class="metric-value">${Math.round(cur.surface_pressure)} hPa</div>
            <div class="metric-hint">${
              cur.surface_pressure <= 1000
                ? "Low — storm nearby"
                : "Normal / Monitor"
            }</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Rain Now</div>
            <div class="metric-value">${Number(cur.precipitation).toFixed(1)} mm/h</div>
            <div class="metric-hint">${escapeHtml(WMO_CODES[cur.weather_code] || "Current")}</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Temp / Humidity</div>
            <div class="metric-value">${Math.round(cur.temperature_2m)}°C</div>
            <div class="metric-hint">Humidity ${Math.round(cur.relative_humidity_2m)}%</div>
          </div>
        </div>
        <p class="card-sub">Updated: ${escapeHtml(formatPhtFromIso(cur.time))}</p>
      `
      : `<p class="card-sub">Naglo-load o offline ang live telemetry ng Tacloban City.</p>`;

    const regionSummaryHtml =
      lowestPressStation && strongestWindStation
        ? `
          <div class="card stack-sm">
            <h3 class="card-title">Philippine Live Extremes (14 Stations)</h3>
            <p class="card-sub">Lowest Pressure: <strong>${escapeHtml(
              lowestPressStation.name,
            )}</strong> (${Math.round(lowestPressStation.current.surface_pressure)} hPa)</p>
            <p class="card-sub">Strongest Gusts: <strong>${escapeHtml(
              strongestWindStation.name,
            )}</strong> (${Math.round(strongestWindStation.current.wind_gusts_10m)} km/h)</p>
            <p class="card-sub">I-zoom out o pindutin ang <strong>PH / Bagyo</strong> sa mapa para makita ang ulan, hangin, at PAR line.</p>
          </div>
        `
        : "";

    el.drawerBody.innerHTML = `
      <div class="card stack-sm">
        <div class="row-between">
          <h3 class="card-title">Live Radar &amp; Map View</h3>
          <button type="button" class="btn-outline btn-xs" data-action="refresh-weather">Refresh</button>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-xs" data-action="toggle-radar">${
            state.radarEnabled ? "Hide Radar" : "Show Live Radar"
          }</button>
          <button type="button" class="btn-outline btn-xs" data-action="focus-ph">PH / Bagyo View</button>
          <button type="button" class="btn-outline btn-xs" data-action="focus-tacloban">Tacloban View</button>
        </div>
        <div class="chip-row">
          <button type="button" class="chip ${
            state.radarMode === "radar" ? "active" : ""
          }" data-action="set-radar-mode" data-mode="radar">Rain Radar</button>
          <button type="button" class="chip ${
            state.radarMode === "satellite" ? "active" : ""
          }" data-action="set-radar-mode" data-mode="satellite" ${
            hasSat ? "" : "disabled"
          }>Cloud IR${hasSat ? "" : " (N/A)"}</button>
          <button type="button" class="chip ${
            state.showPar ? "active" : ""
          }" data-action="toggle-par">PAR Box</button>
          <button type="button" class="chip ${
            state.showStations ? "active" : ""
          }" data-action="toggle-stations">Wind Arrows</button>
        </div>
        <div class="range-row">
          <label class="field-label" for="radarOpacityRange" style="margin:0">Opacity</label>
          <input id="radarOpacityRange" type="range" min="0.2" max="0.95" step="0.05" value="${
            state.radarOpacity
          }" />
          <span class="card-sub">${Math.round(state.radarOpacity * 100)}%</span>
        </div>
      </div>

      <div class="card stack-sm">
        <h3 class="card-title">Tacloban City — Live Telemetry</h3>
        ${metricsHtml}
      </div>

      ${regionSummaryHtml}

      <div class="card stack-sm">
        <h3 class="card-title">Next 12 Hours (Rain Chance &amp; Wind)</h3>
        ${forecastHtml}
      </div>

      <div class="card stack-sm">
        <h3 class="card-title">Official Storm Bulletins &amp; Trackers</h3>
        <div class="link-list">
          ${OFFICIAL_STORM_LINKS.map(
            (l) => `
              <a class="ext-link-card" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">
                <div>
                  <strong>${escapeHtml(l.title)}</strong>
                  <small>${escapeHtml(l.sub)}</small>
                </div>
                <span aria-hidden="true">&#8599;</span>
              </a>
            `,
          ).join("")}
        </div>
        <p class="card-sub">Para sa opisyal na Storm Signal at landfall track, laging sumangguni sa PAGASA at Tacloban CDRRMO. Data source: Open-Meteo &amp; RainViewer.</p>
      </div>
    `;

    const opacitySlider = document.getElementById("radarOpacityRange");
    opacitySlider.addEventListener("input", (e) => {
      state.radarOpacity = Number(e.target.value);
      const valLabel = opacitySlider.nextElementSibling;
      if (valLabel)
        valLabel.textContent = `${Math.round(state.radarOpacity * 100)}%`;
      showRadarFrame(state.radarFrameIndex);
    });
  }

  // Drawer View: Evacuation Centers (Search input won't lose focus!)
  function renderCentersView() {
    el.drawerBody.innerHTML = `
      <p class="card-sub">Paalala: Sample reference status ito — kumpirmahin sa barangay o Tacloban CDRRMO bago lumipat.</p>
      <input id="centerSearchInput" class="input" type="search" placeholder="Hanapin ang center o barangay..." value="${escapeHtml(
        state.centerQuery,
      )}" />
      <div id="centerChips" class="chip-row">
        ${["ALL", "OPEN", "NEAR FULL", "FULL"]
          .map(
            (st) =>
              `<button type="button" class="chip ${
                state.centerFilter === st ? "active" : ""
              }" data-action="filter-center" data-status="${st}">${st}</button>`,
          )
          .join("")}
      </div>
      <div id="centersList" class="stack-sm"></div>
    `;

    const searchInput = document.getElementById("centerSearchInput");
    searchInput.addEventListener("input", (e) => {
      state.centerQuery = e.target.value;
      renderCentersListOnly();
    });

    renderCentersListOnly();
  }

  function renderCentersListOnly() {
    const container = document.getElementById("centersList");
    if (!container) return;

    const q = state.centerQuery.trim().toLowerCase();
    const filtered = state.centers.filter((c) => {
      const matchStatus =
        state.centerFilter === "ALL" || c.status === state.centerFilter;
      const matchText =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.barangay.toLowerCase().includes(q);
      return matchStatus && matchText;
    });

    container.innerHTML =
      filtered.length === 0
        ? `<div class="card"><p class="card-sub">Walang tumugmang evacuation center.</p></div>`
        : filtered
            .map((c) => {
              const cls = statusClass(c.status);
              const pct =
                c.capacity > 0
                  ? Math.min(100, Math.round((c.occupancy / c.capacity) * 100))
                  : 0;
              return `
                <div class="card stack-sm">
                  <div class="row-between">
                    <h3 class="card-title">${escapeHtml(c.name)}</h3>
                    <span class="badge badge-${cls}">${escapeHtml(c.status)}</span>
                  </div>
                  <p class="card-sub">${escapeHtml(c.barangay)}</p>
                  <p class="card-sub">Reference Capacity: <strong>${c.occupancy}</strong> / ${c.capacity} (${pct}%)</p>
                  <div class="progress-track">
                    <div class="progress-fill ${
                      cls === "open"
                        ? ""
                        : cls === "near-full"
                          ? "warn"
                          : "full"
                    }" style="width:${pct}%"></div>
                  </div>
                  ${c.notes ? `<p class="card-sub">${escapeHtml(c.notes)}</p>` : ""}
                  <div class="btn-row">
                    <button type="button" class="btn btn-xs" data-action="route-center" data-id="${escapeHtml(
                      c.id,
                    )}">Route Here</button>
                    <button type="button" class="btn-outline btn-xs" data-action="focus-center" data-id="${escapeHtml(
                      c.id,
                    )}">View on Map</button>
                  </div>
                </div>
              `;
            })
            .join("");

    // Keep chip active states in sync
    el.drawerBody.querySelectorAll("#centerChips .chip").forEach((chip) => {
      chip.classList.toggle(
        "active",
        chip.dataset.status === state.centerFilter,
      );
    });
  }

  // Drawer View: Community Reports (Draft-preserving + Smart Depth Options!)
  function renderReportView() {
    const coordsLabel = state.pendingCoords
      ? `${state.pendingCoords.lat}, ${state.pendingCoords.lng}`
      : "Wala pang napipiling lokasyon";

    const typeOptions = Object.keys(REPORT_SEVERITY_OPTIONS);
    const validDepths = REPORT_SEVERITY_OPTIONS[state.reportDraft.type] || [];
    if (!validDepths.includes(state.reportDraft.depth)) {
      state.reportDraft.depth = validDepths[0] || "";
    }

    el.drawerBody.innerHTML = `
      <form id="reportForm" class="card stack-sm" novalidate>
        <h3 class="card-title">Mag-submit ng Community Report</h3>
        <p class="card-sub">Naka-save ito lokal sa browser mo (walang login o admin). Puwede mong i-delete ang sarili mong report anumang oras.</p>

        <div>
          <label class="field-label" for="repType">Incident Type</label>
          <select id="repType" class="select">
            ${typeOptions
              .map(
                (t) =>
                  `<option value="${escapeHtml(t)}" ${
                    state.reportDraft.type === t ? "selected" : ""
                  }>${escapeHtml(t)}</option>`,
              )
              .join("")}
          </select>
        </div>

        <div>
          <label class="field-label" for="repDepth">Severity / Water Depth</label>
          <select id="repDepth" class="select">
            ${validDepths
              .map(
                (d) =>
                  `<option value="${escapeHtml(d)}" ${
                    state.reportDraft.depth === d ? "selected" : ""
                  }>${escapeHtml(d)}</option>`,
              )
              .join("")}
          </select>
        </div>

        <div>
          <label class="field-label" for="repBarangay">Barangay / Landmark</label>
          <input id="repBarangay" class="input" type="text" minlength="3" maxlength="80" placeholder="hal., Brgy. 71 / Naga-Naga" value="${escapeHtml(
            state.reportDraft.barangay,
          )}" required />
        </div>

        <div>
          <label class="field-label" for="repNote">Detalye (Optional)</label>
          <textarea id="repNote" class="textarea" maxlength="240" placeholder="Nadaraanan pa ba ng motor/kotse? May malapit bang poste o landmark?">${escapeHtml(
            state.reportDraft.note,
          )}</textarea>
        </div>

        <p class="card-sub">Coords: <strong id="draftCoordsLabel">${escapeHtml(
          coordsLabel,
        )}</strong></p>

        <div class="btn-row">
          <button type="button" class="btn-outline btn-xs" data-action="pick-map">Pick on Map</button>
          <button type="button" class="btn-outline btn-xs" data-action="use-gps">Use My GPS</button>
        </div>

        <button type="submit" class="btn">Submit Report</button>
      </form>

      <h3 class="section-heading">Mga Report sa Mapa (<span id="reportCount">${state.reports.length}</span>)</h3>
      <div id="reportsList" class="stack-sm"></div>
    `;

    const repType = document.getElementById("repType");
    const repDepth = document.getElementById("repDepth");
    const repBarangay = document.getElementById("repBarangay");
    const repNote = document.getElementById("repNote");

    repType.addEventListener("change", () => {
      state.reportDraft.type = repType.value;
      const newDepths = REPORT_SEVERITY_OPTIONS[repType.value] || [];
      state.reportDraft.depth = newDepths[0] || "";
      repDepth.innerHTML = newDepths
        .map(
          (d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`,
        )
        .join("");
    });

    repDepth.addEventListener("change", () => {
      state.reportDraft.depth = repDepth.value;
    });

    repBarangay.addEventListener("input", () => {
      state.reportDraft.barangay = repBarangay.value;
    });

    repNote.addEventListener("input", () => {
      state.reportDraft.note = repNote.value;
    });

    document.getElementById("reportForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const barangay = repBarangay.value.trim();
      const note = repNote.value.trim();

      if (barangay.length < 3) {
        showToast(
          "Ilagay ang maayos na barangay o landmark (min. 3 characters).",
        );
        repBarangay.focus();
        return;
      }

      if (!state.pendingCoords) {
        showToast(
          "Pumili muna ng lokasyon gamit ang Pick on Map o Use My GPS.",
        );
        return;
      }

      const newReport = {
        id: `rep-${Date.now()}`,
        type: repType.value,
        depth: repDepth.value,
        barangay,
        note,
        lat: state.pendingCoords.lat,
        lng: state.pendingCoords.lng,
        upvotes: 1,
        createdAt: new Date().toISOString(),
      };

      state.reports.push(newReport);
      state.ownReports.push(newReport.id);
      state.upvotes.push(newReport.id);
      state.pendingCoords = null;
      state.reportDraft = {
        type: "Flooded Road",
        depth: REPORT_SEVERITY_OPTIONS["Flooded Road"][0],
        barangay: "",
        note: "",
      };

      saveJSON(STORAGE_KEYS.reports, state.reports);
      saveJSON(STORAGE_KEYS.ownReports, state.ownReports);
      saveJSON(STORAGE_KEYS.upvotes, state.upvotes);

      renderReports();
      renderReportView();
      map.flyTo([newReport.lat, newReport.lng], 15);
      showToast("Na-save na ang report sa mapa.");
    });

    renderReportListOnly();
  }

  function renderReportListOnly() {
    const list = document.getElementById("reportsList");
    const countEl = document.getElementById("reportCount");
    if (countEl) countEl.textContent = String(state.reports.length);
    if (!list) return;

    list.innerHTML =
      state.reports.length === 0
        ? `<div class="card"><p class="card-sub">Walang aktibong report.</p></div>`
        : state.reports
            .slice()
            .reverse()
            .map((r) => {
              const upvoted = state.upvotes.includes(r.id);
              const isOwn = state.ownReports.includes(r.id);
              return `
                <div class="card stack-sm">
                  <div class="row-between">
                    <h3 class="card-title">${escapeHtml(r.type)}</h3>
                    <span class="badge badge-neutral">${isOwn ? "Your Report" : "Community"}</span>
                  </div>
                  <p class="card-sub">${escapeHtml(r.barangay)} · ${escapeHtml(r.depth)}</p>
                  ${r.note ? `<p class="card-sub">${escapeHtml(r.note)}</p>` : ""}
                  <div class="btn-row">
                    <button type="button" class="btn-outline btn-xs" data-action="upvote-report" data-id="${escapeHtml(
                      r.id,
                    )}">${upvoted ? "Confirmed" : "Confirm"} (${r.upvotes})</button>
                    <button type="button" class="btn-outline btn-xs" data-action="focus-report" data-id="${escapeHtml(
                      r.id,
                    )}">Locate</button>
                    ${
                      isOwn
                        ? `<button type="button" class="btn-danger btn-xs" data-action="delete-report" data-id="${escapeHtml(
                            r.id,
                          )}">Delete</button>`
                        : ""
                    }
                  </div>
                </div>
              `;
            })
            .join("");
  }

  // Drawer View: Emergency Hotlines
  function renderHotlinesView() {
    const items = EMERGENCY_HOTLINES.map(
      (h) => `
        <div class="card row-between">
          <div>
            <h3 class="card-title">${escapeHtml(h.name)}</h3>
            <p class="card-sub">${escapeHtml(h.number)}</p>
            <p class="card-sub">${escapeHtml(h.note)}</p>
          </div>
          <a class="btn btn-xs" href="tel:${escapeHtml(h.tel)}">Call</a>
        </div>
      `,
    ).join("");

    el.drawerBody.innerHTML = `
      <div class="card stack-sm">
        <h3 class="card-title">Quick Rescue Location</h3>
        <p class="card-sub">Kopyahin ang live GPS coordinates mo kasama ang ready-to-send SMS rescue template.</p>
        <button type="button" class="btn" data-action="copy-gps">Copy GPS Location</button>
      </div>
      ${items}
      <p class="card-sub">Paalala: Laging i-verify ang local landline/mobile numbers sa Tacloban CDRRMO.</p>
    `;
  }

  // Drawer View: Bilingual Go-Bag Checklist
  function renderChecklistView() {
    const doneCount = GOBAG_ITEMS.filter((item) =>
      Boolean(state.checklist[item.id]),
    ).length;
    const pct = Math.round((doneCount / GOBAG_ITEMS.length) * 100);
    const isWar = state.lang === "war";

    el.drawerBody.innerHTML = `
      <div class="card stack-sm">
        <div class="row-between">
          <span class="card-title">${isWar ? "Kahandaan" : "Preparedness"}: ${doneCount}/${GOBAG_ITEMS.length} (${pct}%)</span>
          <div class="chip-row">
            <button type="button" class="chip ${!isWar ? "active" : ""}" data-action="set-lang" data-lang="en">English</button>
            <button type="button" class="chip ${isWar ? "active" : ""}" data-action="set-lang" data-lang="war">Waray</button>
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${pct >= 80 ? "" : pct >= 40 ? "warn" : "full"}" style="width:${pct}%"></div>
        </div>
      </div>

      <div class="stack-sm">
        ${GOBAG_ITEMS.map((item) => {
          const checked = Boolean(state.checklist[item.id]);
          return `
            <label class="check-item ${checked ? "done" : ""}">
              <input type="checkbox" data-check-id="${escapeHtml(item.id)}" ${checked ? "checked" : ""} />
              <span>${escapeHtml(isWar ? item.war : item.en)}</span>
            </label>
          `;
        }).join("")}
      </div>

      <button type="button" class="btn-outline" data-action="reset-checklist">Reset Checklist</button>
    `;

    el.drawerBody.querySelectorAll("input[data-check-id]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.checklist[cb.dataset.checkId] = cb.checked;
        saveJSON(STORAGE_KEYS.checklist, state.checklist);
        renderChecklistView();
      });
    });
  }

  // Delegated Drawer Actions
  el.drawerBody.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === "refresh-weather") {
      showToast("Nagre-refresh ng live weather & radar...");
      fetchTaclobanWeather();
      fetchRegionalStations();
      if (state.radarEnabled) enableRadar(true);
    } else if (action === "toggle-radar") {
      if (state.radarEnabled) disableRadar();
      else enableRadar(true);
    } else if (action === "focus-ph") {
      switchMapScope("storm");
      closeDrawer();
    } else if (action === "focus-tacloban") {
      switchMapScope("tacloban");
      closeDrawer();
    } else if (action === "set-radar-mode") {
      state.radarMode = btn.dataset.mode;
      if (state.radarEnabled) rebuildRadarLayers();
      else enableRadar(true);
      renderStormView();
    } else if (action === "toggle-par") {
      state.showPar = !state.showPar;
      renderPar();
      renderStormView();
    } else if (action === "toggle-stations") {
      state.showStations = !state.showStations;
      renderStations();
      renderStormView();
    } else if (action === "filter-center") {
      state.centerFilter = btn.dataset.status;
      renderCentersListOnly();
    } else if (action === "route-center") {
      const target = state.centers.find((c) => c.id === btn.dataset.id);
      if (target) drawRouteToCenter(target);
    } else if (action === "focus-center") {
      const target = state.centers.find((c) => c.id === btn.dataset.id);
      if (target) {
        closeDrawer();
        map.flyTo([target.lat, target.lng], 15);
      }
    } else if (action === "pick-map") {
      setPickMode(true);
    } else if (action === "use-gps") {
      getUserLocation((coords) => {
        state.pendingCoords = coords;
        const lbl = document.getElementById("draftCoordsLabel");
        if (lbl) lbl.textContent = `${coords.lat}, ${coords.lng}`;
        showToast(`GPS captured: ${coords.lat}, ${coords.lng}`);
      });
    } else if (action === "upvote-report") {
      toggleUpvote(btn.dataset.id);
    } else if (action === "delete-report") {
      deleteOwnReport(btn.dataset.id);
    } else if (action === "focus-report") {
      const target = state.reports.find((r) => r.id === btn.dataset.id);
      if (target) {
        closeDrawer();
        map.flyTo([target.lat, target.lng], 16);
      }
    } else if (action === "copy-gps") {
      copyRescueGps();
    } else if (action === "set-lang") {
      state.lang = btn.dataset.lang;
      saveJSON(STORAGE_KEYS.lang, state.lang);
      renderChecklistView();
    } else if (action === "reset-checklist") {
      state.checklist = {};
      saveJSON(STORAGE_KEYS.checklist, state.checklist);
      renderChecklistView();
      showToast("Na-reset ang checklist.");
    }
  });

  // Top-level Events
  el.alertActionBtn.addEventListener("click", () => openDrawer("storm"));
  el.openStormBtn.addEventListener("click", () => openDrawer("storm"));
  el.nearestBtn.addEventListener("click", findNearestCenter);
  el.openCentersBtn.addEventListener("click", () => openDrawer("centers"));
  el.openReportBtn.addEventListener("click", () => openDrawer("report"));
  el.openHotlinesBtn.addEventListener("click", () => openDrawer("hotlines"));
  el.openChecklistBtn.addEventListener("click", () => openDrawer("checklist"));
  el.drawerCloseBtn.addEventListener("click", closeDrawer);
  el.drawerBackdrop.addEventListener("click", closeDrawer);
  el.viewTaclobanBtn.addEventListener("click", () =>
    switchMapScope("tacloban"),
  );
  el.viewStormBtn.addEventListener("click", () => switchMapScope("storm"));
  el.cancelPickBtn.addEventListener("click", () => setPickMode(false));
  el.clearRouteBtn.addEventListener("click", () => {
    routeLayer.clearLayers();
    el.routeBanner.classList.add("hidden");
  });

  el.radarPlayBtn.addEventListener("click", () => {
    if (state.radarTimer) stopRadarAnimation();
    else startRadarAnimation();
  });
  el.radarScrubber.addEventListener("input", (e) => {
    stopRadarAnimation();
    showRadarFrame(Number(e.target.value));
  });
  el.radarCloseBtn.addEventListener("click", disableRadar);

  el.tileToggle.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-tile]");
    if (btn) applyTileMode(btn.dataset.tile);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (state.pickMode) setPickMode(false);
      else if (state.activeDrawer) closeDrawer();
    }
  });

  // Boot App
  applyTileMode(state.tileMode);
  renderPar();
  renderHazards();
  renderCenters();
  renderReports();
  renderStations();
  updateLiveBanner();

  // Fetch Live Weather & Regional Storm Stations immediately (and refresh every 10 min)
  fetchTaclobanWeather();
  fetchRegionalStations();
  setInterval(
    () => {
      fetchTaclobanWeather();
      fetchRegionalStations();
      if (state.radarEnabled) enableRadar(true);
    },
    10 * 60 * 1000,
  );

  // Register Service Worker over HTTP/HTTPS
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
