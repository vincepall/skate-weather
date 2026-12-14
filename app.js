import * as Model from "./model.js";
import { ICONS, weatherIcon, groundIcon, spotTypeIcon } from "./icons.js";

const CONFIG_KEY = "skate-weather-config-v1";
const CACHE_KEY = "skate-weather-cache-v1";
const AUTO_REFRESH_MS = 30 * 60 * 1000;

const appEl = document.getElementById("app");

const state = {
  config: loadConfig(),
  detectedSpot: null,
  usingCurrentLocation: false,
  reportsById: {},
  lastRawForecast: null,
  lastForecastSpots: [],
  lastUpdatedAt: 0,
  fetchingWeather: false,
  detectingLocation: false,
  selectedDayOffset: 0,
  settingsOpen: false,
  guideExpanded: false,
  searchQuery: "",
  searchingPlaces: false,
  searchResults: [],
  statusMessage: ""
};

let searchTimer = null;
let searchAbort = null;
let refreshInterval = null;
let toastTimer = null;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function loadConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) return Model.parseState(raw);
  } catch {
    // ignore storage errors
  }
  return Model.defaultState();
}

function saveConfig(patch = {}) {
  const merged = {
    ...state.config,
    ...patch
  };
  state.config = Model.parseState(merged);
  applyTheme();
  try {
    localStorage.setItem(CONFIG_KEY, Model.serializeState(state.config));
  } catch {
    // ignore storage errors
  }
  setupAutoRefresh();
}

function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const cached = JSON.parse(raw);
    if (cached && cached.raw && Array.isArray(cached.spots) && cached.spots.length > 0) {
      state.lastRawForecast = cached.raw;
      state.lastForecastSpots = cached.spots;
      state.lastUpdatedAt = Number(cached.updatedAt) || 0;
      const parsed = Model.parseBatchForecast(
        state.lastRawForecast,
        state.lastForecastSpots,
        scoringPrefs()
      );
      if (Object.keys(parsed).length > 0) {
        state.reportsById = parsed;
      }
    }
  } catch {
    // ignore cache errors
  }
}

function saveCache(rawObj, spots) {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        updatedAt: Date.now(),
        spots,
        raw: rawObj
      })
    );
  } catch {
    // ignore cache quota errors
  }
}

function applyTheme() {
  const theme = state.config.theme || "auto";
  document.documentElement.setAttribute("data-theme", theme);
}

function showStatus(msg, durationMs = 4000) {
  state.statusMessage = msg;
  if (toastTimer) clearTimeout(toastTimer);
  if (msg && durationMs > 0) {
    toastTimer = setTimeout(() => {
      state.statusMessage = "";
      render();
    }, durationMs);
  }
  render();
}

function scoringPrefs() {
  return {
    idealTempMinC: state.config.idealTempMinC,
    idealTempMaxC: state.config.idealTempMaxC
  };
}

function getEffectiveSpots() {
  const list = state.config.spots.slice();
  if (state.detectedSpot) {
    const found = list.some((s) => s.id === state.detectedSpot.id);
    if (!found && (list.length === 0 || state.usingCurrentLocation)) {
      list.push(state.detectedSpot);
    }
  }
  return list;
}

function getActiveSpot() {
  if (state.usingCurrentLocation && state.detectedSpot) return state.detectedSpot;
  const list = getEffectiveSpots();
  if (list.length === 0) return null;
  const targetId = state.config.activeSpotId || "";
  return list.find((s) => s.id === targetId) || list[0];
}

function isSpotSaved(spotId) {
  return state.config.spots.some((s) => s.id === spotId);
}

function tierLabel(tier) {
  if (tier === "prime") return "Prime skate weather";
  if (tier === "good") return "Good to skate";
  if (tier === "fair") return "Marginal conditions";
  return "Poor — wet or harsh";
}

function groundLabel(ground) {
  if (ground === "wet") return "Wet ground";
  if (ground === "damp") return "Damp ground";
  if (ground === "drying") return "Drying fast";
  return "Dry ground";
}

function spotTypeLabel(type) {
  const t = Model.normalizeSpotType(type);
  if (t === "indoor") return "Indoor";
  if (t === "covered") return "Covered";
  return "Outdoor";
}

function lightsLabel(lightsUntil) {
  const l = Model.normalizeLightsUntil(lightsUntil);
  return l || "Daylight";
}

function windowSummaryText(info) {
  if (!info) return "";
  if (info.mode === "indoor") return "Indoor spot — dry all day";
  if (info.dryAt && info.bestStart && info.bestEnd) {
    return `Dry ~${info.dryAt} · Best ${info.bestStart}–${info.bestEnd}`;
  }
  if (info.bestStart && info.bestEnd) {
    return `Best window: ${info.bestStart}–${info.bestEnd}`;
  }
  if (info.dryAt) {
    return `Ground drying around ${info.dryAt}`;
  }
  return "No dry daylight/lit window";
}

function recomputeCachedForecast() {
  if (!state.lastRawForecast || state.lastForecastSpots.length === 0) return;
  // Sync latest spot metadata (type / lights) into cached spots
  const byId = new Map(getEffectiveSpots().map((s) => [s.id, s]));
  const updatedSpots = state.lastForecastSpots.map((s) => byId.get(s.id) || s);
  state.lastForecastSpots = updatedSpots;
  const parsed = Model.parseBatchForecast(state.lastRawForecast, updatedSpots, scoringPrefs());
  if (Object.keys(parsed).length > 0) {
    state.reportsById = parsed;
  }
}

async function fetchAllWeather() {
  const spots = getEffectiveSpots();
  if (spots.length === 0) return;
  const url = Model.buildOpenMeteoUrl(spots);
  if (!url) return;

  state.fetchingWeather = true;
  render();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const parsed = Model.parseBatchForecast(data, spots, scoringPrefs());
    if (Object.keys(parsed).length > 0) {
      state.lastRawForecast = data;
      state.lastForecastSpots = spots.slice();
      state.lastUpdatedAt = Date.now();
      state.reportsById = parsed;
      saveCache(data, spots);
    }
  } catch (err) {
    showStatus("Could not fetch forecast. Check your connection and try again.");
  } finally {
    state.fetchingWeather = false;
    render();
  }
}

async function reverseGeocode(lat, lon) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(lon)}&localityLanguage=en`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = await res.json();
    const name = Model.sanitizeText(
      data.locality || data.city || data.principalSubdivision || "",
      Model.MAX_NAME_LEN
    );
    const regionParts = [];
    if (data.principalSubdivision && data.principalSubdivision !== name) {
      regionParts.push(Model.sanitizeText(data.principalSubdivision, 40));
    }
    if (data.countryName) {
      regionParts.push(Model.sanitizeText(data.countryName, 40));
    }
    return {
      name: name || "Current location",
      region: regionParts.join(", ")
    };
  } catch {
    return null;
  }
}

function useCurrentLocation() {
  state.usingCurrentLocation = true;
  state.selectedDayOffset = 0;

  if (state.detectedSpot) {
    if (!state.reportsById[state.detectedSpot.id]) {
      fetchAllWeather();
    } else {
      render();
    }
    return;
  }

  if (!("geolocation" in navigator)) {
    state.usingCurrentLocation = false;
    showStatus("Geolocation is not supported in this browser. Add a spot in Settings.");
    return;
  }

  state.detectingLocation = true;
  render();

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const lat = Math.round(pos.coords.latitude * 10000) / 10000;
      const lon = Math.round(pos.coords.longitude * 10000) / 10000;
      const place = await reverseGeocode(lat, lon);
      state.detectedSpot = {
        id: Model.spotIdFor(lat, lon),
        name: place ? place.name : "Current location",
        region: place ? place.region : `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
        latitude: lat,
        longitude: lon,
        spotType: "outdoor",
        lightsUntil: "",
        isAuto: true
      };
      state.detectingLocation = false;
      render();
      fetchAllWeather();
    },
    (err) => {
      state.detectingLocation = false;
      state.usingCurrentLocation = false;
      if (err && err.code === 1) {
        showStatus("Location access denied. Add a skate spot manually in Settings.");
      } else {
        showStatus("Unable to get current location. Add a spot in Settings.");
      }
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 }
  );
}

async function performSearch(query) {
  const q = Model.sanitizeText(query, 64);
  if (q.length < 2) {
    state.searchResults = [];
    state.searchingPlaces = false;
    renderSearchResultsOnly();
    return;
  }

  if (searchAbort) searchAbort.abort();
  searchAbort = new AbortController();
  state.searchingPlaces = true;
  renderSearchResultsOnly();

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      q
    )}&count=6&language=en&format=json`;
    const res = await fetch(url, { signal: searchAbort.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.searchResults = Model.parseGeocodingResults(data);
  } catch (err) {
    if (err && err.name === "AbortError") return;
    state.searchResults = [];
  } finally {
    state.searchingPlaces = false;
    renderSearchResultsOnly();
  }
}

function addSpot(place) {
  if (!place || !Model.validCoord(place.latitude, place.longitude)) return;
  const nextSpots = state.config.spots.slice();
  const exists = nextSpots.some((s) => s.id === place.id);
  if (!exists) {
    if (nextSpots.length >= Model.MAX_SPOTS) {
      showStatus(`Maximum of ${Model.MAX_SPOTS} saved spots reached.`);
      return;
    }
    nextSpots.push({
      id: place.id,
      name: Model.sanitizeText(place.name, Model.MAX_NAME_LEN),
      region: Model.sanitizeText(place.region || "", Model.MAX_REGION_LEN),
      latitude: place.latitude,
      longitude: place.longitude,
      spotType: Model.normalizeSpotType(place.spotType),
      lightsUntil: Model.normalizeLightsUntil(place.lightsUntil)
    });
  }
  state.usingCurrentLocation = false;
  state.searchQuery = "";
  state.searchResults = [];
  saveConfig({
    activeSpotId: place.id,
    spots: nextSpots
  });
  render();
  fetchAllWeather();
}

function removeSpot(spotId) {
  const nextSpots = state.config.spots.filter((s) => s.id !== spotId);
  let nextActive = state.config.activeSpotId || "";
  if (nextActive === spotId) {
    nextActive = nextSpots.length > 0 ? nextSpots[0].id : "";
  }
  saveConfig({
    activeSpotId: nextActive,
    spots: nextSpots
  });
  if (nextSpots.length > 0 || state.usingCurrentLocation) {
    render();
    fetchAllWeather();
  } else {
    state.reportsById = {};
    render();
  }
}

function selectSpot(spotId) {
  state.usingCurrentLocation = false;
  saveConfig({ activeSpotId: spotId });
  if (!state.reportsById[spotId]) {
    fetchAllWeather();
  } else {
    render();
  }
}

function cycleSpotType(spotId) {
  const nextSpots = state.config.spots.map((s) => {
    if (s.id !== spotId) return s;
    const cur = Model.normalizeSpotType(s.spotType);
    const nextType =
      Model.SPOT_TYPE_ORDER[(Model.SPOT_TYPE_ORDER.indexOf(cur) + 1) % Model.SPOT_TYPE_ORDER.length];
    return { ...s, spotType: nextType };
  });
  saveConfig({ spots: nextSpots });
  recomputeCachedForecast();
  render();
}

function cycleSpotLights(spotId) {
  const nextSpots = state.config.spots.map((s) => {
    if (s.id !== spotId) return s;
    const cur = Model.normalizeLightsUntil(s.lightsUntil);
    const nextLights =
      Model.LIGHTS_ORDER[(Model.LIGHTS_ORDER.indexOf(cur) + 1) % Model.LIGHTS_ORDER.length];
    return { ...s, lightsUntil: nextLights };
  });
  saveConfig({ spots: nextSpots });
  recomputeCachedForecast();
  render();
}

function adjustIdealTemp(which, deltaC) {
  let nextMin = state.config.idealTempMinC;
  let nextMax = state.config.idealTempMaxC;
  if (which === "min") {
    nextMin = Math.max(-5, Math.min(nextMax - 2, nextMin + deltaC));
  } else {
    nextMax = Math.min(45, Math.max(nextMin + 2, nextMax + deltaC));
  }
  if (nextMin === state.config.idealTempMinC && nextMax === state.config.idealTempMaxC) return;
  saveConfig({ idealTempMinC: nextMin, idealTempMaxC: nextMax });
  recomputeCachedForecast();
  render();
}

function cycleSpotSelection(delta) {
  const ranked = Model.rankSpots(
    state.config.spots,
    state.reportsById,
    state.selectedDayOffset
  );
  if (ranked.length < 2) return;
  const active = getActiveSpot();
  const curId = active ? active.id : "";
  const idx = Math.max(
    0,
    ranked.findIndex((s) => s.id === curId)
  );
  const next = (idx + delta + ranked.length) % ranked.length;
  selectSpot(ranked[next].id);
}

function setupAutoRefresh() {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
  }
  if (state.config.autoRefresh) {
    refreshInterval = setInterval(() => {
      if (document.visibilityState === "visible" && getEffectiveSpots().length > 0) {
        fetchAllWeather();
      }
    }, AUTO_REFRESH_MS);
  }
}

// --- RENDERING ---

function renderHourlyStrip(windowInfo) {
  if (!windowInfo || windowInfo.mode === "indoor" || !Array.isArray(windowInfo.hourly) || windowInfo.hourly.length < 3) {
    return "";
  }
  const hours = windowInfo.hourly;
  const bars = hours
    .map((h) => {
      const pct = Math.max(8, h.score);
      const cls = `hourly-bar bg-tier-${h.tier}${h.hasLight ? " lit" : ""}${
        h.inBestWindow ? " in-window" : ""
      }`;
      const title = `${h.hhmm} · Score ${h.score}/100`;
      return `<div class="hourly-bar-col" title="${escapeHtml(title)}"><div class="${cls}" style="height:${pct}%"></div></div>`;
    })
    .join("");

  const first = hours[0].hhmm;
  const mid = hours[Math.floor(hours.length / 2)].hhmm;
  const last = hours[hours.length - 1].hhmm;

  return `
    <div class="hourly-strip" aria-label="Hourly skate score timeline">
      <div class="hourly-bars">${bars}</div>
      <div class="hourly-axis">
        <span>${escapeHtml(first)}</span>
        <span>${escapeHtml(mid)}</span>
        <span>${escapeHtml(last)}</span>
      </div>
    </div>
  `;
}

function renderMainView() {
  const unit = state.config.unit;
  const activeSpot = getActiveSpot();
  const activeReport = activeSpot ? state.reportsById[activeSpot.id] || null : null;
  const todayData = activeReport ? activeReport.today : null;
  const forecastDays = activeReport && Array.isArray(activeReport.forecast) ? activeReport.forecast : [];
  const viewingFutureDay = state.selectedDayOffset > 0 && state.selectedDayOffset <= forecastDays.length;
  const heroData = viewingFutureDay ? forecastDays[state.selectedDayOffset - 1] : todayData;
  const heroWindowInfo = heroData ? heroData.windowInfo : activeReport ? activeReport.windowInfo : null;
  const rankedSpots = Model.rankSpots(
    state.config.spots,
    state.reportsById,
    viewingFutureDay ? state.selectedDayOffset : 0
  );

  const spotType = activeSpot ? Model.normalizeSpotType(activeSpot.spotType) : "outdoor";
  const heroTier = heroData ? heroData.tier : "prime";

  const headerHtml = `
    <header class="top-header">
      <div class="brand-mark tier-${heroTier}">
        ${ICONS.skateboard("icon-lg")}
      </div>
      <div class="header-titles">
        <div class="header-title-row">
          <h1 class="header-title">${escapeHtml(activeSpot ? activeSpot.name : "Skate Weather")}</h1>
          ${
            activeSpot && spotType !== "outdoor"
              ? `<span class="spot-badge">${spotTypeIcon(spotType, "icon-sm")} ${escapeHtml(
                  spotTypeLabel(spotType)
                )}</span>`
              : ""
          }
        </div>
        ${
          activeSpot && activeSpot.region
            ? `<p class="header-subtitle">${escapeHtml(activeSpot.region)}</p>`
            : ""
        }
      </div>
      <div class="header-actions">
        <button class="icon-btn${state.usingCurrentLocation ? " active" : ""}" data-action="use-location" title="Use current location" aria-label="Use current location">
          ${ICONS.locate(state.detectingLocation ? "spinning" : "")}
        </button>
        <button class="icon-btn" data-action="refresh" title="Refresh forecast (r)" aria-label="Refresh forecast">
          ${ICONS.refresh(state.fetchingWeather ? "spinning" : "")}
        </button>
        <button class="icon-btn" data-action="open-settings" title="Settings (s)" aria-label="Settings">
          ${ICONS.settings()}
        </button>
      </div>
    </header>
  `;

  const toastHtml = state.statusMessage
    ? `<div class="status-toast" role="status">${escapeHtml(state.statusMessage)}</div>`
    : "";

  let heroHtml = "";
  if (heroData) {
    const tempDisplay = viewingFutureDay
      ? `${weatherIcon(heroData.weatherKey, "icon-sm")} ${escapeHtml(
          Model.formatBareTemp(heroData.tempMin, unit)
        )} / ${escapeHtml(Model.formatTemp(heroData.tempMax, unit))}`
      : `${weatherIcon(
          activeReport ? activeReport.currentWeatherKey : heroData.weatherKey,
          "icon-sm"
        )} ${escapeHtml(
          Model.formatTemp(
            activeReport && activeReport.currentTemp !== null
              ? activeReport.currentTemp
              : heroData.tempMax,
            unit
          )
        )}`;

    const humidityVal =
      !viewingFutureDay && activeReport && activeReport.currentHumidity !== null
        ? activeReport.currentHumidity
        : heroData.humidity;

    const windVal =
      !viewingFutureDay && activeReport && activeReport.currentWindKmh !== null
        ? activeReport.currentWindKmh
        : heroData.windMaxKmh;

    const lightChip =
      heroWindowInfo &&
      heroWindowInfo.mode !== "indoor" &&
      (heroWindowInfo.lightsUntil || heroWindowInfo.sunsetHHMM)
        ? heroWindowInfo.lightsUntil
          ? `<span class="window-pill-light lit">${ICONS.lightbulb("icon-sm")} ${escapeHtml(
              heroWindowInfo.lightsUntil
            )}</span>`
          : `<span class="window-pill-light">${ICONS.sunset("icon-sm")} ${escapeHtml(
              heroWindowInfo.sunsetHHMM
            )}</span>`
        : "";

    heroHtml = `
      <section class="card" aria-label="Skate score summary">
        ${
          viewingFutureDay
            ? `<div class="day-banner">
                <span class="day-banner-label">${escapeHtml(
                  Model.formatDayName(heroData.date, "long")
                )}</span>
                <button class="btn btn-sm" data-action="back-to-today">
                  ${ICONS.back("icon-sm")} Today
                </button>
              </div>`
            : ""
        }

        <div class="hero-main">
          <div class="hero-score-block">
            <span class="hero-score tier-${heroData.tier}">${heroData.score}</span>
            <span class="hero-score-of">/ 100</span>
          </div>
          <div class="hero-details">
            <div class="hero-tier tier-${heroData.tier}">${escapeHtml(
      tierLabel(heroData.tier)
    )}</div>
            <div class="hero-metrics">
              <span class="metric-chip primary">${tempDisplay}</span>
              <span class="metric-chip">${ICONS.droplet("icon-sm")} ${humidityVal}%</span>
              <span class="metric-chip">${ICONS.wind("icon-sm")} ${escapeHtml(
      Model.formatWind(windVal, unit)
    )}</span>
              <span class="metric-chip${heroData.ground === "dry" ? " dry" : ""}">
                ${groundIcon(heroData.ground, "icon-sm")} ${escapeHtml(
      groundLabel(heroData.ground)
    )}
              </span>
            </div>
          </div>
        </div>

        <div class="score-bar-track" role="progressbar" aria-valuenow="${heroData.score}" aria-valuemin="0" aria-valuemax="100">
          <div class="score-bar-fill bg-tier-${heroData.tier}" style="width: ${Math.max(
      3,
      heroData.score
    )}%"></div>
        </div>

        ${
          heroWindowInfo
            ? `<div class="window-pill">
                <span class="window-pill-icon">${
                  heroWindowInfo.mode === "indoor"
                    ? ICONS.indoor("icon-sm")
                    : ICONS.clock("icon-sm")
                }</span>
                <span class="window-pill-text">${escapeHtml(
                  windowSummaryText(heroWindowInfo)
                )}</span>
                ${lightChip}
              </div>`
            : ""
        }

        ${renderHourlyStrip(heroWindowInfo)}

        <div class="rain-row">
          <span>${viewingFutureDay ? "Prev day" : "Yesterday"}: ${escapeHtml(
      Model.formatMm(heroData.precipYesterday)
    )}</span>
          <span>${viewingFutureDay ? "Rain" : "Today"}: ${escapeHtml(
      Model.formatMm(heroData.precipToday)
    )}</span>
        </div>
      </section>
    `;
  } else {
    const effectiveCount = getEffectiveSpots().length;
    const isLoading = state.fetchingWeather || state.detectingLocation;
    heroHtml = `
      <section class="card">
        <div class="empty-state">
          <p class="empty-text">
            ${
              isLoading
                ? "Fetching skate weather..."
                : effectiveCount === 0
                  ? "Choose a location to get started. Search for your local skateparks in Settings or use your current GPS location."
                  : "No weather data yet. Tap refresh or add a spot in Settings."
            }
          </p>
          ${
            !isLoading && effectiveCount === 0
              ? `<div class="empty-actions">
                  <button class="btn btn-primary" data-action="open-settings">
                    ${ICONS.plus("icon-sm")} Add spot
                  </button>
                  <button class="btn" data-action="use-location">
                    ${ICONS.locate("icon-sm")} Use current location
                  </button>
                </div>`
              : ""
          }
        </div>
      </section>
    `;
  }

  let forecastHtml = "";
  if (forecastDays.length > 0) {
    const rows = forecastDays
      .map((day, idx) => {
        const isExpanded = state.selectedDayOffset === idx + 1;
        return `
          <div class="forecast-item">
            <button class="forecast-row${isExpanded ? " selected" : ""}" data-action="toggle-day" data-day="${idx + 1}">
              <span class="forecast-day">${escapeHtml(Model.formatDayName(day.date, "short"))}</span>
              <span class="forecast-weather-icon">${weatherIcon(day.weatherKey, "icon-sm")}</span>
              <span class="forecast-temp">${escapeHtml(
                Model.formatBareTemp(day.tempMin, unit)
              )} / ${escapeHtml(Model.formatBareTemp(day.tempMax, unit))}</span>
              <span class="forecast-ground${day.ground === "dry" ? " dry" : ""}" title="${escapeHtml(
          groundLabel(day.ground)
        )}">${groundIcon(day.ground, "icon-sm")}</span>
              <div class="mini-bar-track">
                <div class="mini-bar-fill bg-tier-${day.tier}" style="width: ${Math.max(
          4,
          day.score
        )}%"></div>
              </div>
              <span class="forecast-score tier-${day.tier}">${day.score}</span>
              <span class="forecast-chevron">${
                isExpanded ? ICONS.chevronUp("icon-sm") : ICONS.chevronDown("icon-sm")
              }</span>
            </button>
            ${
              isExpanded
                ? `<div class="forecast-breakdown">
                    Prev ${escapeHtml(Model.formatMm(day.precipYesterday))} · Rain ${escapeHtml(
                    Model.formatMm(day.precipToday)
                  )} · Humidity ${day.humidity}% · Wind ${escapeHtml(
                    Model.formatWind(day.windMaxKmh, unit)
                  )}
                  </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    forecastHtml = `
      <section class="card" aria-label="7-Day Forecast">
        <div class="section-header">
          <h2 class="section-title">7-Day Forecast</h2>
        </div>
        <div class="forecast-cols" aria-hidden="true">
          <span>Day</span>
          <span></span>
          <span>Low / High</span>
          <span class="col-center">Ground</span>
          <span class="col-right">Skate Score</span>
        </div>
        <div class="forecast-list">${rows}</div>
      </section>
    `;
  }

  const rankedTitle =
    viewingFutureDay && heroData
      ? `Saved Spots · ${Model.formatDayName(heroData.date, "short")} (Best to Low)`
      : "Saved Spots (Best to Low)";

  let spotsContent = "";
  if (rankedSpots.length === 0) {
    spotsContent = `
      <div class="empty-state">
        <p class="empty-text">Save skate spots in Settings to rank them here.</p>
        ${
          state.detectedSpot
            ? `<div class="empty-actions">
                <button class="btn" data-action="save-detected">
                  ${ICONS.outdoor("icon-sm")} Save ${escapeHtml(
                Model.sanitizeText(state.detectedSpot.name, 28)
              )}
                </button>
              </div>`
            : ""
        }
      </div>
    `;
  } else {
    spotsContent = `
      <div class="spots-list">
        ${rankedSpots
          .map((s, idx) => {
            const isSelected = activeSpot && activeSpot.id === s.id;
            return `
              <button class="spot-row${isSelected ? " selected" : ""}" data-action="select-spot" data-id="${escapeHtml(
              s.id
            )}">
                <span class="spot-rank${idx === 0 ? " top" : ""}">
                  ${idx === 0 ? ICONS.trophy("icon-sm") : `#${idx + 1}`}
                </span>
                ${
                  s.spotType !== "outdoor"
                    ? `<span class="spot-type-mini" title="${escapeHtml(
                        spotTypeLabel(s.spotType)
                      )}">${spotTypeIcon(s.spotType, "icon-sm")}</span>`
                    : ""
                }
                <span class="spot-name">${escapeHtml(s.name)}</span>
                ${
                  s.hasData && s.tempC !== null
                    ? `<span class="spot-temp">${escapeHtml(Model.formatTemp(s.tempC, unit))}</span>`
                    : ""
                }
                ${
                  s.hasData
                    ? `<span class="spot-ground${s.ground === "dry" ? " dry" : ""}">${groundIcon(
                        s.ground,
                        "icon-sm"
                      )}</span>`
                    : ""
                }
                <span class="spot-score tier-${s.hasData ? s.tier : "none"}">${
              s.hasData ? s.score : "--"
            }</span>
              </button>
            `;
          })
          .join("")}
      </div>
    `;
  }

  const rankedHtml = `
    <section class="card" aria-label="Ranked saved spots">
      <div class="section-header">
        <h2 class="section-title">${escapeHtml(rankedTitle)}</h2>
        <button class="btn btn-sm" data-action="open-settings">
          ${ICONS.plus("icon-sm")} Add spot
        </button>
      </div>
      ${spotsContent}
    </section>
  `;

  const footerHtml = `
    <footer class="footer-note">
      Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo.com</a> (CC BY 4.0)
    </footer>
  `;

  return headerHtml + toastHtml + heroHtml + forecastHtml + rankedHtml + footerHtml;
}

function renderSearchResultsHtml() {
  if (state.searchingPlaces) {
    return `<p class="empty-text">Searching...</p>`;
  }
  if (state.searchQuery.trim().length >= 2 && state.searchResults.length === 0) {
    return `<p class="empty-text">No places found</p>`;
  }
  if (state.searchResults.length === 0) return "";
  return `
    <div class="search-results">
      ${state.searchResults
        .map(
          (r, idx) => `
          <button class="search-result-btn" data-action="add-search-result" data-idx="${idx}">
            <span class="search-result-plus">${ICONS.plus("icon-sm")}</span>
            <span class="search-result-name">${escapeHtml(r.name)}</span>
            <span class="search-result-region">${escapeHtml(r.region)}</span>
          </button>
        `
        )
        .join("")}
    </div>
  `;
}

function renderSearchResultsOnly() {
  const container = document.getElementById("search-results-container");
  if (container) {
    container.innerHTML = renderSearchResultsHtml();
  }
}

function renderSettingsView() {
  const { unit, theme, autoRefresh, idealTempMinC, idealTempMaxC, spots } = state.config;
  const activeSpot = getActiveSpot();
  const maxReached = spots.length >= Model.MAX_SPOTS;

  const savedSpotsHtml =
    spots.length === 0
      ? `<p class="empty-text">No saved spots yet. Search above to add one.</p>`
      : spots
          .map((s) => {
            const isActive = !state.usingCurrentLocation && activeSpot && activeSpot.id === s.id;
            const sType = Model.normalizeSpotType(s.spotType);
            const sLights = Model.normalizeLightsUntil(s.lightsUntil);
            return `
              <div class="saved-spot-card${isActive ? " active" : ""}">
                <div class="saved-spot-top">
                  <button class="saved-spot-select" data-action="select-spot" data-id="${escapeHtml(
                    s.id
                  )}">
                    <span class="${isActive ? "tier-prime" : "tier-none"}">
                      ${isActive ? ICONS.check("icon-sm") : spotTypeIcon(sType, "icon-sm")}
                    </span>
                    <span class="spot-name">${escapeHtml(s.name)}</span>
                  </button>
                </div>
                <div class="saved-spot-controls">
                  <button class="chip-btn" data-action="cycle-type" data-id="${escapeHtml(
                    s.id
                  )}" title="Switch spot type (Outdoor / Covered / Indoor)">
                    ${spotTypeIcon(sType, "icon-sm")} ${escapeHtml(spotTypeLabel(sType))}
                  </button>
                  ${
                    sType !== "indoor"
                      ? `<button class="chip-btn${
                          sLights ? " lit" : ""
                        }" data-action="cycle-lights" data-id="${escapeHtml(
                          s.id
                        )}" title="Set floodlight cutoff">
                          ${
                            sLights ? ICONS.lightbulb("icon-sm") : ICONS.sunset("icon-sm")
                          } ${escapeHtml(lightsLabel(sLights))}
                        </button>`
                      : ""
                  }
                  <button class="chip-btn chip-btn-danger" data-action="remove-spot" data-id="${escapeHtml(
                    s.id
                  )}" aria-label="Remove ${escapeHtml(s.name)}">
                    ${ICONS.trash("icon-sm")} Remove
                  </button>
                </div>
              </div>
            `;
          })
          .join("");

  return `
    <header class="top-header">
      <button class="icon-btn" data-action="close-settings" title="Back to forecast (Esc)" aria-label="Back to forecast">
        ${ICONS.back()}
      </button>
      <div class="header-titles">
        <h1 class="header-title">Settings</h1>
      </div>
    </header>

    ${
      state.statusMessage
        ? `<div class="status-toast" role="status">${escapeHtml(state.statusMessage)}</div>`
        : ""
    }

    <section class="card settings-group">
      <div class="setting-row">
        <span class="setting-label">Temperature unit</span>
        <div class="segmented" role="group" aria-label="Temperature unit">
          <button class="${unit === "C" ? "active" : ""}" data-action="set-unit" data-unit="C">°C</button>
          <button class="${unit === "F" ? "active" : ""}" data-action="set-unit" data-unit="F">°F</button>
        </div>
      </div>

      <div class="setting-row">
        <span class="setting-label">Theme</span>
        <div class="segmented" role="group" aria-label="Color theme">
          <button class="${theme === "auto" ? "active" : ""}" data-action="set-theme" data-theme="auto">Auto</button>
          <button class="${theme === "dark" ? "active" : ""}" data-action="set-theme" data-theme="dark">Dark</button>
          <button class="${theme === "light" ? "active" : ""}" data-action="set-theme" data-theme="light">Light</button>
        </div>
      </div>

      <div class="setting-label-wrap">
        <span class="setting-label">Preferred temperature</span>
        <div class="steppers-grid" style="margin-top:6px">
          <div class="stepper-box">
            <span class="stepper-label">Min</span>
            <div class="stepper-controls">
              <button class="stepper-btn" data-action="temp-step" data-which="min" data-delta="-1" aria-label="Decrease minimum temperature">−</button>
              <span class="stepper-val">${escapeHtml(Model.formatTemp(idealTempMinC, unit))}</span>
              <button class="stepper-btn" data-action="temp-step" data-which="min" data-delta="1" aria-label="Increase minimum temperature">+</button>
            </div>
          </div>
          <div class="stepper-box">
            <span class="stepper-label">Max</span>
            <div class="stepper-controls">
              <button class="stepper-btn" data-action="temp-step" data-which="max" data-delta="-1" aria-label="Decrease maximum temperature">−</button>
              <span class="stepper-val">${escapeHtml(Model.formatTemp(idealTempMaxC, unit))}</span>
              <button class="stepper-btn" data-action="temp-step" data-which="max" data-delta="1" aria-label="Increase maximum temperature">+</button>
            </div>
          </div>
        </div>
      </div>

      <div class="setting-row">
        <div class="setting-label-wrap">
          <span class="setting-label">Auto-refresh (30 min)</span>
          <span class="setting-desc">Periodically fetches forecasts from Open-Meteo</span>
        </div>
        <button class="switch${autoRefresh ? " checked" : ""}" role="switch" aria-checked="${autoRefresh}" data-action="toggle-autorefresh" aria-label="Toggle auto-refresh"></button>
      </div>
    </section>

    <section class="card">
      <h2 class="section-title">Add a Skate Spot</h2>
      <div class="search-wrap">
        <span class="search-icon">${ICONS.search("icon-sm")}</span>
        <input
          id="spot-search-input"
          class="search-input"
          type="search"
          autocomplete="off"
          placeholder="${
            maxReached ? `Maximum of ${Model.MAX_SPOTS} saved spots reached.` : "Search city or area..."
          }"
          value="${escapeHtml(state.searchQuery)}"
          ${maxReached ? "disabled" : ""}
        />
      </div>
      <div id="search-results-container">
        ${renderSearchResultsHtml()}
      </div>
    </section>

    <section class="card">
      <div class="section-header">
        <h2 class="section-title">${spots.length} ${
    spots.length === 1 ? "Saved Spot" : "Saved Spots"
  }</h2>
        ${
          state.detectedSpot && !isSpotSaved(state.detectedSpot.id)
            ? `<button class="btn btn-sm" data-action="save-detected">
                ${ICONS.outdoor("icon-sm")} Save ${escapeHtml(
                Model.sanitizeText(state.detectedSpot.name, 20)
              )}
              </button>`
            : ""
        }
      </div>
      ${savedSpotsHtml}
    </section>

    <section class="card">
      <button class="guide-toggle" data-action="toggle-guide" aria-expanded="${state.guideExpanded}">
        <span class="tier-prime">${ICONS.info("icon-sm")}</span>
        <span class="guide-toggle-title">Scoring &amp; Legend</span>
        <span class="tier-none">${
          state.guideExpanded ? ICONS.chevronUp("icon-sm") : ICONS.chevronDown("icon-sm")
        }</span>
      </button>
      ${
        state.guideExpanded
          ? `<div class="guide-body">
              <div class="guide-legend-grid">
                <span class="guide-legend-item">${groundIcon("dry", "icon-sm")} Dry</span>
                <span class="guide-legend-item">${groundIcon("drying", "icon-sm")} Drying</span>
                <span class="guide-legend-item">${groundIcon("damp", "icon-sm")} Damp</span>
                <span class="guide-legend-item">${groundIcon("wet", "icon-sm")} Wet</span>
                <span class="guide-legend-item">${ICONS.outdoor("icon-sm")} Outdoor</span>
                <span class="guide-legend-item">${ICONS.covered("icon-sm")} Covered</span>
                <span class="guide-legend-item">${ICONS.indoor("icon-sm")} Indoor</span>
                <span class="guide-legend-item">${ICONS.sunset("icon-sm")} Sunset</span>
                <span class="guide-legend-item">${ICONS.lightbulb("icon-sm")} Lights</span>
              </div>
              <p style="margin:0"><strong>Prev</strong> = previous day's rain · <strong>Rain</strong> = that day's rain.</p>
              <p style="margin:0">
                <strong>Score (0–100):</strong> Starts at 100. Rain today and yesterday's wet ground penalize the score; heat, sun, low humidity, and a breeze dry concrete faster (&gt;85% humidity slows drying). Your ideal temp range is ${escapeHtml(
                  Model.formatTemp(idealTempMinC, unit)
                )}–${escapeHtml(
              Model.formatTemp(idealTempMaxC, unit)
            )}, and strong wind/gusts reduce comfort. Covered spots avoid direct rain; indoor spots stay dry.
              </p>
              <p style="margin:0">
                <strong>Best window:</strong> Simulates hourly surface moisture and expands across all contiguous daylight/lit hours within 10 pts of the day's peak.
              </p>
              <p style="margin:0">Weather data by Open-Meteo.com (CC BY 4.0).</p>
            </div>`
          : ""
      }
    </section>
  `;
}

function render() {
  appEl.innerHTML = state.settingsOpen ? renderSettingsView() : renderMainView();
}

// --- EVENT DELEGATION ---

appEl.addEventListener("click", (e) => {
  const target = e.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;

  switch (action) {
    case "use-location":
      useCurrentLocation();
      break;
    case "refresh":
      fetchAllWeather();
      break;
    case "open-settings":
      state.settingsOpen = true;
      state.searchQuery = "";
      state.searchResults = [];
      render();
      break;
    case "close-settings":
      state.settingsOpen = false;
      render();
      break;
    case "back-to-today":
      state.selectedDayOffset = 0;
      render();
      break;
    case "toggle-day": {
      const dayIdx = parseInt(target.dataset.day, 10);
      state.selectedDayOffset = state.selectedDayOffset === dayIdx ? 0 : dayIdx;
      render();
      break;
    }
    case "select-spot":
      selectSpot(target.dataset.id);
      if (state.settingsOpen) {
        state.settingsOpen = false;
        render();
      }
      break;
    case "save-detected":
      if (state.detectedSpot) addSpot(state.detectedSpot);
      break;
    case "set-unit":
      saveConfig({ unit: target.dataset.unit === "F" ? "F" : "C" });
      render();
      break;
    case "set-theme":
      saveConfig({ theme: target.dataset.theme });
      render();
      break;
    case "temp-step":
      adjustIdealTemp(target.dataset.which, parseInt(target.dataset.delta, 10));
      break;
    case "toggle-autorefresh":
      saveConfig({ autoRefresh: !state.config.autoRefresh });
      render();
      break;
    case "add-search-result": {
      const idx = parseInt(target.dataset.idx, 10);
      if (state.searchResults[idx]) addSpot(state.searchResults[idx]);
      break;
    }
    case "cycle-type":
      cycleSpotType(target.dataset.id);
      break;
    case "cycle-lights":
      cycleSpotLights(target.dataset.id);
      break;
    case "remove-spot":
      removeSpot(target.dataset.id);
      break;
    case "toggle-guide":
      state.guideExpanded = !state.guideExpanded;
      render();
      break;
  }
});

appEl.addEventListener("input", (e) => {
  if (e.target && e.target.id === "spot-search-input") {
    state.searchQuery = e.target.value;
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => performSearch(state.searchQuery), 300);
  }
});

appEl.addEventListener("keydown", (e) => {
  if (e.target && e.target.id === "spot-search-input" && e.key === "Enter") {
    e.preventDefault();
    if (state.searchResults.length > 0) {
      addSpot(state.searchResults[0]);
    }
  }
});

window.addEventListener("keydown", (e) => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) {
    if (e.key === "Escape") e.target.blur();
    return;
  }
  if (e.key === "Escape") {
    if (state.settingsOpen) {
      state.settingsOpen = false;
      render();
    } else if (state.selectedDayOffset > 0) {
      state.selectedDayOffset = 0;
      render();
    }
  } else if (e.key === "r" || e.key === "R") {
    fetchAllWeather();
  } else if (e.key === "s" || e.key === "S") {
    state.settingsOpen = !state.settingsOpen;
    state.searchQuery = "";
    state.searchResults = [];
    render();
  } else if (!state.settingsOpen && (e.key === "j" || e.key === "ArrowDown")) {
    cycleSpotSelection(1);
  } else if (!state.settingsOpen && (e.key === "k" || e.key === "ArrowUp")) {
    cycleSpotSelection(-1);
  }
});

// --- INIT ---

applyTheme();
loadCache();
setupAutoRefresh();
render();

if (getEffectiveSpots().length > 0) {
  fetchAllWeather();
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
