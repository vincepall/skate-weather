// Skate Weather — Core Scoring, Hourly Drying Simulation & Forecast Model
// Ported from vince.skate-weather (Omarchy shell plugin) for web & mobile.

export const MAX_SPOTS = 12;
export const MAX_NAME_LEN = 64;
export const MAX_REGION_LEN = 80;
export const MAX_SEARCH_RESULTS = 6;
export const VALID_SPOT_TYPES = { outdoor: true, covered: true, indoor: true };
export const LIGHTS_ORDER = ["", "21:00", "22:00", "23:00", "24:00"];
export const SPOT_TYPE_ORDER = ["outdoor", "covered", "indoor"];

export function clamp(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

export function sanitizeText(value, maxLen = 120) {
  let s = String(value === undefined || value === null ? "" : value);
  s = s.replace(/[\x00-\x1F\x7F]/g, " ");
  s = s.replace(/[<>]/g, "");
  s = s.replace(/\s+/g, " ").trim();
  if (s.length > maxLen) s = s.slice(0, maxLen);
  return s;
}

export function normalizeSpotType(value) {
  const t = String(value || "outdoor").toLowerCase();
  return VALID_SPOT_TYPES[t] ? t : "outdoor";
}

// Accepts "" (daylight only) or "HH:MM" between 17:00 and 24:00 (e.g. "23:00").
export function normalizeLightsUntil(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(s);
  if (!m) return "";
  const h = parseInt(m[1], 10);
  let min = m[2] !== undefined ? parseInt(m[2], 10) : 0;
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 17 || h > 24 || min < 0 || min > 59) {
    return "";
  }
  if (h === 24 && min > 0) min = 0;
  return (h < 10 ? "0" : "") + h + ":" + (min < 10 ? "0" : "") + min;
}

export function hhmmToMinutes(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ""));
  if (!m) return -1;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

export function validCoord(lat, lon) {
  const la = Number(lat);
  const lo = Number(lon);
  return Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180;
}

export function spotIdFor(lat, lon) {
  return Number(lat).toFixed(4) + "," + Number(lon).toFixed(4);
}

export function normalizeTempRange(minC, maxC) {
  let lo = Number.isFinite(Number(minC)) ? Math.round(clamp(Number(minC), -5, 35)) : 15;
  let hi = Number.isFinite(Number(maxC)) ? Math.round(clamp(Number(maxC), 5, 45)) : 28;
  if (hi < lo + 2) hi = Math.min(45, lo + 2);
  if (lo > hi - 2) lo = Math.max(-5, hi - 2);
  return { minTempC: lo, maxTempC: hi };
}

export function defaultState() {
  return {
    unit: "C",
    theme: "auto",
    autoRefresh: true,
    idealTempMinC: 15,
    idealTempMaxC: 28,
    activeSpotId: "",
    spots: []
  };
}

export function parseState(raw) {
  const fallback = defaultState();
  if (!raw || String(raw).length > 65536) return fallback;
  try {
    const data = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!data || typeof data !== "object") return fallback;

    const unit = String(data.unit || "C").toUpperCase() === "F" ? "F" : "C";
    const theme = ["auto", "dark", "light"].includes(data.theme) ? data.theme : "auto";
    const autoRefresh = data.autoRefresh !== false;
    const range = normalizeTempRange(data.idealTempMinC, data.idealTempMaxC);
    const spots = [];
    const seen = {};

    if (Array.isArray(data.spots)) {
      for (let i = 0; i < data.spots.length && spots.length < MAX_SPOTS; i++) {
        const s = data.spots[i];
        if (!s || typeof s !== "object") continue;
        if (!validCoord(s.latitude, s.longitude)) continue;
        const lat = Math.round(Number(s.latitude) * 10000) / 10000;
        const lon = Math.round(Number(s.longitude) * 10000) / 10000;
        const id = spotIdFor(lat, lon);
        if (seen[id]) continue;
        seen[id] = true;
        const name = sanitizeText(s.name, MAX_NAME_LEN);
        if (!name) continue;
        spots.push({
          id,
          name,
          region: sanitizeText(s.region || "", MAX_REGION_LEN),
          latitude: lat,
          longitude: lon,
          spotType: normalizeSpotType(s.spotType),
          lightsUntil: normalizeLightsUntil(s.lightsUntil)
        });
      }
    }

    let activeSpotId = sanitizeText(data.activeSpotId || "", 40);
    if (activeSpotId && !seen[activeSpotId]) {
      activeSpotId = spots.length > 0 ? spots[0].id : "";
    }

    return {
      unit,
      theme,
      autoRefresh,
      idealTempMinC: range.minTempC,
      idealTempMaxC: range.maxTempC,
      activeSpotId,
      spots
    };
  } catch {
    return fallback;
  }
}

export function serializeState(state) {
  const range = normalizeTempRange(state ? state.idealTempMinC : 15, state ? state.idealTempMaxC : 28);
  const safe = {
    unit: state && state.unit === "F" ? "F" : "C",
    theme: state && ["auto", "dark", "light"].includes(state.theme) ? state.theme : "auto",
    autoRefresh: !(state && state.autoRefresh === false),
    idealTempMinC: range.minTempC,
    idealTempMaxC: range.maxTempC,
    activeSpotId: state && state.activeSpotId ? String(state.activeSpotId) : "",
    spots: []
  };
  const list = state && Array.isArray(state.spots) ? state.spots : [];
  for (let i = 0; i < list.length && safe.spots.length < MAX_SPOTS; i++) {
    const s = list[i];
    if (!s || !validCoord(s.latitude, s.longitude)) continue;
    safe.spots.push({
      id: spotIdFor(s.latitude, s.longitude),
      name: sanitizeText(s.name, MAX_NAME_LEN),
      region: sanitizeText(s.region || "", MAX_REGION_LEN),
      latitude: Math.round(Number(s.latitude) * 10000) / 10000,
      longitude: Math.round(Number(s.longitude) * 10000) / 10000,
      spotType: normalizeSpotType(s.spotType),
      lightsUntil: normalizeLightsUntil(s.lightsUntil)
    });
  }
  return JSON.stringify(safe);
}

export function parseGeocodingResults(data) {
  try {
    const obj = typeof data === "string" ? JSON.parse(data) : data;
    const results = obj && Array.isArray(obj.results) ? obj.results : [];
    const out = [];
    const seen = {};
    for (let i = 0; i < results.length && out.length < MAX_SEARCH_RESULTS; i++) {
      const r = results[i];
      if (!r || !validCoord(r.latitude, r.longitude)) continue;
      const name = sanitizeText(r.name, MAX_NAME_LEN);
      if (!name) continue;
      const lat = Math.round(Number(r.latitude) * 10000) / 10000;
      const lon = Math.round(Number(r.longitude) * 10000) / 10000;
      const id = spotIdFor(lat, lon);
      if (seen[id]) continue;
      seen[id] = true;
      const parts = [];
      if (r.admin1) parts.push(sanitizeText(r.admin1, 40));
      if (r.country) parts.push(sanitizeText(r.country, 40));
      out.push({
        id,
        name,
        region: parts.join(", "),
        latitude: lat,
        longitude: lon,
        spotType: "outdoor",
        lightsUntil: ""
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function celsiusToFahrenheit(c) {
  return (Number(c) * 9) / 5 + 32;
}

export function displayTempValue(c, unit) {
  const n = Number(c);
  if (!Number.isFinite(n)) return null;
  return Math.round(unit === "F" ? celsiusToFahrenheit(n) : n);
}

export function formatTemp(c, unit) {
  const val = displayTempValue(c, unit);
  if (val === null) return "--";
  return `${val}°${unit === "F" ? "F" : "C"}`;
}

export function formatBareTemp(c, unit) {
  const val = displayTempValue(c, unit);
  if (val === null) return "--";
  return `${val}°`;
}

export function formatMm(mm) {
  let n = Number(mm);
  if (!Number.isFinite(n) || n < 0) n = 0;
  const rounded = Math.round(n * 10) / 10;
  return `${rounded} mm`;
}

export function formatWind(kmh, unit) {
  let n = Number(kmh);
  if (!Number.isFinite(n) || n < 0) n = 0;
  const val = Math.round(unit === "F" ? n * 0.621371 : n);
  return `${val} ${unit === "F" ? "mph" : "km/h"}`;
}

export function weatherKeyForCode(code) {
  const c = Number(code);
  if (!Number.isFinite(c)) return "partly-cloudy";
  if (c === 0) return "clear";
  if (c === 1 || c === 2) return "partly-cloudy";
  if (c === 3) return "cloudy";
  if (c === 45 || c === 48) return "fog";
  if ((c >= 51 && c <= 65) || (c >= 80 && c <= 81)) return "rain";
  if (c === 66 || c === 67 || c === 82) return "heavy-rain";
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return "snow";
  if (c >= 95 && c <= 99) return "storm";
  return "partly-cloudy";
}

export function tierForScore(score) {
  if (score >= 80) return "prime";
  if (score >= 60) return "good";
  if (score >= 40) return "fair";
  return "poor";
}

export function tempComfortPenalty(skateTemp, minTempC, maxTempC) {
  const range = normalizeTempRange(minTempC, maxTempC);
  const lo = range.minTempC;
  const hi = range.maxTempC;
  if (skateTemp >= lo && skateTemp <= hi) return 0;
  if (skateTemp < lo) {
    const below = lo - skateTemp;
    if (below <= 5) return below * 2.5;
    if (below <= 10) return 12.5 + (below - 5) * 4.0;
    return 32.5 + (below - 10) * 5.0;
  }
  const above = skateTemp - hi;
  if (above <= 5) return above * 3.0;
  return 15.0 + (above - 5) * 5.0;
}

export function windComfortPenalty(windMaxKmh, windGustsKmh) {
  const w = Math.max(0, Number(windMaxKmh) || 0);
  const g = Math.max(w, Number(windGustsKmh) || w);
  let p = 0;
  if (w > 22) p += (w - 22) * 0.8;
  if (g > 32) p += (g - 32) * 0.45;
  return clamp(p, 0, 22);
}

// Computes the 0-100 Skate Weather score for a single day.
export function computeSkateScore(params) {
  const spotType = normalizeSpotType(params.spotType);
  const precipToday = Math.max(0, Number(params.precipToday) || 0);
  const precipProbToday = clamp(params.precipProbToday || 0, 0, 100);
  const precipYesterday = Math.max(0, Number(params.precipYesterday) || 0);
  const tempMax = Number.isFinite(Number(params.tempMax)) ? Number(params.tempMax) : 20;
  const tempMin = Number.isFinite(Number(params.tempMin)) ? Number(params.tempMin) : tempMax - 6;
  const sunshineHours = clamp(Number(params.sunshineHours) || 0, 0, 16);
  const humidityMean = Number.isFinite(Number(params.humidityMean))
    ? clamp(Number(params.humidityMean), 5, 100)
    : 60;
  const windMaxKmh = Math.max(0, Number(params.windMaxKmh) || 0);
  const windGustsKmh = Math.max(windMaxKmh, Number(params.windGustsKmh) || windMaxKmh);
  const weatherCode = Number.isFinite(Number(params.weatherCode)) ? Number(params.weatherCode) : 0;
  const skateTemp = tempMax * 0.75 + tempMin * 0.25;

  if (spotType === "indoor") {
    const travelPenalty = weatherCode >= 95 || precipToday >= 20 || windGustsKmh >= 65 ? 6 : 0;
    const indoorScore = Math.round(clamp(96 - travelPenalty, 0, 100));
    return {
      score: indoorScore,
      tier: tierForScore(indoorScore),
      ground: "dry",
      skateTemp: Math.round(skateTemp * 10) / 10,
      dryingPower: 1.0,
      windPenalty: 0
    };
  }

  const windPenalty =
    windComfortPenalty(windMaxKmh, windGustsKmh) * (spotType === "covered" ? 0.6 : 1.0);
  const tempPenalty = tempComfortPenalty(skateTemp, params.idealTempMinC, params.idealTempMaxC);

  if (spotType === "covered") {
    const splashPenalty =
      precipToday >= 8.0 && windGustsKmh >= 35
        ? 10
        : precipToday >= 4.0 && windGustsKmh >= 40
          ? 6
          : 0;
    const coveredScore = Math.round(clamp(100 - splashPenalty - tempPenalty - windPenalty, 0, 100));
    return {
      score: coveredScore,
      tier: tierForScore(coveredScore),
      ground: splashPenalty > 0 ? "drying" : "dry",
      skateTemp: Math.round(skateTemp * 10) / 10,
      dryingPower: 1.0,
      windPenalty: Math.round(windPenalty)
    };
  }

  // Outdoor spot scoring
  let todayRainPenalty = 0;
  if (precipToday >= 5.0) {
    todayRainPenalty = clamp(75 + (precipToday - 5.0) * 1.5, 75, 92);
  } else if (precipToday >= 1.5) {
    todayRainPenalty = 55 + ((precipToday - 1.5) / 3.5) * 20;
  } else if (precipToday >= 0.3) {
    todayRainPenalty = 35 + ((precipToday - 0.3) / 1.2) * 20;
  } else if (precipToday > 0.05) {
    todayRainPenalty = 12 + ((precipToday - 0.05) / 0.25) * 23;
  } else if (precipProbToday >= 50) {
    todayRainPenalty = ((precipProbToday - 50) / 50) * 15;
  }

  if (weatherCode >= 95) {
    todayRainPenalty = Math.max(todayRainPenalty, 78);
  } else if (
    (weatherCode >= 71 && weatherCode <= 77) ||
    weatherCode === 85 ||
    weatherCode === 86 ||
    weatherCode === 66 ||
    weatherCode === 67
  ) {
    todayRainPenalty = Math.max(todayRainPenalty, 70);
  }

  let baseYesterdayPenalty = 0;
  if (precipYesterday >= 8.0) {
    baseYesterdayPenalty = clamp(48 + (precipYesterday - 8.0) * 1.0, 48, 62);
  } else if (precipYesterday >= 2.0) {
    baseYesterdayPenalty = 32 + ((precipYesterday - 2.0) / 6.0) * 16;
  } else if (precipYesterday > 0.15) {
    baseYesterdayPenalty = 14 + ((precipYesterday - 0.15) / 1.85) * 18;
  }

  const tempDry = clamp((tempMax - 10) / 20, 0, 1);
  const sunDry = clamp(sunshineHours / 8, 0, 1);
  const rhDry = clamp((95 - humidityMean) / 55, 0, 1);
  const windDry = clamp((windMaxKmh - 5) / 20, 0, 1);
  let dryingPower = 0.35 * tempDry + 0.2 * sunDry + 0.3 * rhDry + 0.15 * windDry;
  if (humidityMean > 85) {
    dryingPower *= clamp((105 - humidityMean) / 20, 0.2, 1.0);
  }
  const yesterdayRainPenalty = baseYesterdayPenalty * (1 - 0.78 * dryingPower);

  const score = Math.round(
    clamp(100 - todayRainPenalty - yesterdayRainPenalty - tempPenalty - windPenalty, 0, 100)
  );

  let ground = "dry";
  if (precipToday >= 0.3 || (weatherCode >= 61 && weatherCode <= 86)) {
    ground = "wet";
  } else if (yesterdayRainPenalty >= 22) {
    ground = "damp";
  } else if (yesterdayRainPenalty >= 8 || precipToday > 0.05) {
    ground = "drying";
  }

  return {
    score,
    tier: tierForScore(score),
    ground,
    skateTemp: Math.round(skateTemp * 10) / 10,
    dryingPower: Math.round(dryingPower * 100) / 100,
    windPenalty: Math.round(windPenalty)
  };
}

export function extractHHMM(isoStr) {
  const s = String(isoStr || "");
  const idx = s.indexOf("T");
  return idx >= 0 ? s.slice(idx + 1, idx + 6) : "";
}

export function extractHourNum(isoStr) {
  const hhmm = extractHHMM(isoStr);
  const h = parseInt(hhmm.slice(0, 2), 10);
  return Number.isFinite(h) ? h : 12;
}

export function simulateHourly(hourly, spotType, prefs) {
  const type = normalizeSpotType(spotType);
  const pMin = prefs ? prefs.idealTempMinC : 15;
  const pMax = prefs ? prefs.idealTempMaxC : 28;
  if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) {
    return [];
  }

  const times = hourly.time;
  const temps = hourly.temperature_2m || [];
  const precips = hourly.precipitation || [];
  const rhs = hourly.relative_humidity_2m || [];
  const winds = hourly.wind_speed_10m || [];
  const codes = hourly.weather_code || [];

  let moisture = 0;
  const out = [];

  for (let i = 0; i < times.length; i++) {
    const p = Math.max(0, Number(precips[i]) || 0);
    const t = Number.isFinite(Number(temps[i])) ? Number(temps[i]) : 18;
    const rh = Number.isFinite(Number(rhs[i])) ? clamp(Number(rhs[i]), 5, 100) : 60;
    const w = Math.max(0, Number(winds[i]) || 0);
    const code = Number(codes[i]) || 0;

    if (type === "outdoor") {
      if (p > 0.05) {
        moisture = Math.min(6.0, moisture + p);
      } else {
        const tempDry = clamp((t - 8) / 22, 0, 1);
        const rhDry = clamp((95 - rh) / 55, 0, 1);
        const windDry = clamp((w - 4) / 20, 0, 1);
        const evap =
          (0.1 + 0.42 * tempDry + 0.38 * rhDry + 0.2 * windDry) * (rh > 85 ? 0.35 : 1.0);
        moisture = Math.max(0, moisture - evap);
      }
    } else {
      moisture = 0;
    }

    const rainPen = type === "outdoor" && p > 0.05 ? clamp(35 + p * 22, 35, 92) : 0;
    const dampPen = type === "outdoor" && p <= 0.05 ? clamp(moisture * 18, 0, 55) : 0;
    const tPen = tempComfortPenalty(t, pMin, pMax);
    const wPen = windComfortPenalty(w, w * 1.25) * (type === "covered" ? 0.6 : 1.0);
    const stormPen = type === "outdoor" && code >= 95 ? 75 : 0;
    const hScore = Math.round(
      clamp(100 - Math.max(rainPen, stormPen) - dampPen - tPen - wPen, 0, 100)
    );

    const iso = String(times[i] || "");
    out.push({
      time: iso,
      date: iso.slice(0, 10),
      hhmm: extractHHMM(iso),
      hour: extractHourNum(iso),
      temp: t,
      precip: p,
      moisture: Math.round(moisture * 100) / 100,
      score: hScore,
      tier: tierForScore(hScore)
    });
  }
  return out;
}

export function computeWindowForDate(
  hourEntries,
  dateStr,
  currentTimeStr,
  spotType,
  sunriseStr,
  sunsetStr,
  lightsUntil
) {
  const type = normalizeSpotType(spotType);
  const lights = normalizeLightsUntil(lightsUntil);
  const sunsetHHMM = extractHHMM(sunsetStr);
  const sunriseHHMM = extractHHMM(sunriseStr);

  if (type === "indoor") {
    return {
      mode: "indoor",
      dryAt: "",
      bestStart: "09:00",
      bestEnd: "21:00",
      bestAvgScore: 96,
      currentlyDry: true,
      sunsetHHMM,
      lightsUntil: "",
      hourly: []
    };
  }
  if (!Array.isArray(hourEntries) || hourEntries.length === 0) return null;

  let sunriseMin = hhmmToMinutes(sunriseHHMM);
  if (sunriseMin < 0) sunriseMin = 7 * 60 + 30;
  let sunsetMin = hhmmToMinutes(sunsetHHMM);
  if (sunsetMin < 0) sunsetMin = 18 * 60;
  const lightsEndMin = hhmmToMinutes(lights);
  const visibleStartMin = Math.min(sunriseMin, lightsEndMin > 0 ? 7 * 60 : sunriseMin);
  const visibleEndMin = Math.max(sunsetMin + 20, lightsEndMin);

  const curDate = String(currentTimeStr || "").slice(0, 10);
  const curMin = hhmmToMinutes(extractHHMM(currentTimeStr));
  const isToday = curDate !== "" && dateStr === curDate;

  const dayHours = [];
  for (let i = 0; i < hourEntries.length; i++) {
    const e = hourEntries[i];
    if (e.date !== dateStr) continue;
    const hrMin = hhmmToMinutes(e.hhmm);
    if (isToday && curMin >= 0 && hrMin < curMin - 59) continue;
    dayHours.push({
      hhmm: e.hhmm,
      hrMin,
      temp: e.temp,
      precip: e.precip,
      moisture: e.moisture,
      score: e.score,
      tier: e.tier,
      hasLight: hrMin >= visibleStartMin && hrMin < visibleEndMin
    });
  }
  if (dayHours.length === 0) return null;

  let refEntry = dayHours[0];
  if (!isToday) {
    for (let r = 0; r < dayHours.length; r++) {
      if (dayHours[r].hasLight) {
        refEntry = dayHours[r];
        break;
      }
    }
  }
  const startsDry = !refEntry || (refEntry.moisture <= 0.15 && refEntry.precip <= 0.05);

  let dryAt = "";
  if (!startsDry) {
    for (let j = 0; j < dayHours.length; j++) {
      if (dayHours[j].hrMin < refEntry.hrMin) continue;
      if (dayHours[j].moisture <= 0.15 && dayHours[j].precip <= 0.05) {
        dryAt = dayHours[j].hhmm;
        break;
      }
    }
  }

  let bestSeedAvg = -1;
  let bestSeedIdx = -1;
  for (let s = 0; s + 2 <= dayHours.length; s++) {
    if (!dayHours[s].hasLight || !dayHours[s + 1].hasLight) continue;
    const avg2 = (dayHours[s].score + dayHours[s + 1].score) / 2;
    if (avg2 > bestSeedAvg) {
      bestSeedAvg = avg2;
      bestSeedIdx = s;
    }
  }

  let bestStart = "";
  let bestEnd = "";
  let bestAvg = 0;
  let winStart = -1;
  let winEnd = -1;

  if (bestSeedIdx >= 0 && bestSeedAvg >= 50) {
    const peakScore = Math.max(dayHours[bestSeedIdx].score, dayHours[bestSeedIdx + 1].score);
    const threshold = Math.max(50, Math.round(peakScore - 10));
    winStart = bestSeedIdx;
    winEnd = bestSeedIdx + 1;
    while (
      winStart > 0 &&
      dayHours[winStart - 1].hasLight &&
      dayHours[winStart - 1].score >= threshold
    ) {
      winStart--;
    }
    while (
      winEnd + 1 < dayHours.length &&
      dayHours[winEnd + 1].hasLight &&
      dayHours[winEnd + 1].score >= threshold
    ) {
      winEnd++;
    }
    let sum = 0;
    for (let w = winStart; w <= winEnd; w++) sum += dayHours[w].score;
    bestAvg = Math.round(sum / (winEnd - winStart + 1));

    bestStart = dayHours[winStart].hhmm;
    const endIdx = winEnd + 1;
    if (endIdx < dayHours.length) {
      bestEnd = dayHours[endIdx].hhmm;
    } else {
      const lastHr = Math.min(24, Math.floor(dayHours[dayHours.length - 1].hrMin / 60) + 1);
      bestEnd = (lastHr < 10 ? "0" : "") + lastHr + ":00";
    }
  }

  const hourlyTimeline = dayHours.map((h, idx) => ({
    ...h,
    inBestWindow: winStart >= 0 && idx >= winStart && idx <= winEnd
  }));

  return {
    mode: type,
    dryAt,
    bestStart,
    bestEnd,
    bestAvgScore: bestAvg,
    currentlyDry: startsDry,
    sunsetHHMM,
    lightsUntil: lights,
    hourly: hourlyTimeline
  };
}

export function parseSingleForecast(obj, spotType, lightsUntil, prefs) {
  if (!obj || typeof obj !== "object" || !obj.daily || !Array.isArray(obj.daily.time)) {
    return null;
  }
  const type = normalizeSpotType(spotType);
  const pMin = prefs ? prefs.idealTempMinC : 15;
  const pMax = prefs ? prefs.idealTempMaxC : 28;
  const daily = obj.daily;
  const times = daily.time;
  if (times.length < 2) return null;

  const maxArr = daily.temperature_2m_max || [];
  const minArr = daily.temperature_2m_min || [];
  const precipArr = daily.precipitation_sum || [];
  const probArr = daily.precipitation_probability_max || [];
  const sunArr = daily.sunshine_duration || [];
  const rhArr = daily.relative_humidity_2m_mean || [];
  const windArr = daily.wind_speed_10m_max || [];
  const gustArr = daily.wind_gusts_10m_max || [];
  const codeArr = daily.weather_code || [];
  const sunriseArr = daily.sunrise || [];
  const sunsetArr = daily.sunset || [];

  const currentTime = obj.current && obj.current.time ? String(obj.current.time) : "";
  const hourEntries = simulateHourly(obj.hourly, type, {
    idealTempMinC: pMin,
    idealTempMaxC: pMax
  });

  const days = [];
  for (let i = 1; i < times.length && days.length < 8; i++) {
    const dateStr = sanitizeText(times[i], 16);
    const precipToday = Number(precipArr[i]) || 0;
    const precipYesterday = Number(precipArr[i - 1]) || 0;
    const tempMax = Number(maxArr[i]);
    const tempMin = Number(minArr[i]);
    const precipProb = Number(probArr[i]) || 0;
    const sunSec = Number(sunArr[i]) || 0;
    const humidityMean = Number.isFinite(Number(rhArr[i]))
      ? clamp(Number(rhArr[i]), 5, 100)
      : 60;
    const windMaxKmh = Math.max(0, Number(windArr[i]) || 0);
    const windGustsKmh = Math.max(windMaxKmh, Number(gustArr[i]) || windMaxKmh);
    const code = Number(codeArr[i]) || 0;

    const scored = computeSkateScore({
      spotType: type,
      precipToday,
      precipProbToday: precipProb,
      precipYesterday,
      tempMax,
      tempMin,
      sunshineHours: sunSec / 3600,
      humidityMean,
      windMaxKmh,
      windGustsKmh,
      weatherCode: code,
      idealTempMinC: pMin,
      idealTempMaxC: pMax
    });

    const dayWindow = computeWindowForDate(
      hourEntries,
      dateStr,
      currentTime,
      type,
      sunriseArr[i] || "",
      sunsetArr[i] || "",
      lightsUntil
    );

    days.push({
      date: dateStr,
      tempMax: Number.isFinite(tempMax) ? tempMax : 20,
      tempMin: Number.isFinite(tempMin) ? tempMin : 14,
      precipToday: Math.max(0, precipToday),
      precipYesterday: Math.max(0, precipYesterday),
      precipProb: clamp(precipProb, 0, 100),
      sunshineHours: Math.round((sunSec / 3600) * 10) / 10,
      humidity: Math.round(humidityMean),
      windMaxKmh: Math.round(windMaxKmh),
      windGustsKmh: Math.round(windGustsKmh),
      weatherCode: code,
      weatherKey: weatherKeyForCode(code),
      score: scored.score,
      tier: scored.tier,
      ground: scored.ground,
      dryingPower: scored.dryingPower,
      windowInfo: dayWindow
    });
  }

  if (days.length === 0) return null;

  let currentTemp = null;
  let currentHumidity = days[0].humidity;
  let currentWindKmh = days[0].windMaxKmh;
  let currentCode = days[0].weatherCode;
  if (obj.current && Number.isFinite(Number(obj.current.temperature_2m))) {
    currentTemp = Number(obj.current.temperature_2m);
    if (Number.isFinite(Number(obj.current.relative_humidity_2m))) {
      currentHumidity = Math.round(clamp(Number(obj.current.relative_humidity_2m), 5, 100));
    }
    if (Number.isFinite(Number(obj.current.wind_speed_10m))) {
      currentWindKmh = Math.round(Math.max(0, Number(obj.current.wind_speed_10m)));
    }
    if (Number.isFinite(Number(obj.current.weather_code))) {
      currentCode = Number(obj.current.weather_code);
    }
  }

  return {
    today: days[0],
    forecast: days.slice(1, 8),
    currentTemp,
    currentHumidity,
    currentWindKmh,
    currentWeatherKey: weatherKeyForCode(currentCode),
    windowInfo: days[0].windowInfo
  };
}

export function parseBatchForecast(rawOrObj, spots, prefs) {
  if (!rawOrObj || !Array.isArray(spots) || spots.length === 0) {
    return {};
  }
  try {
    const parsed = typeof rawOrObj === "string" ? JSON.parse(rawOrObj) : rawOrObj;
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const out = {};
    for (let i = 0; i < spots.length && i < list.length; i++) {
      const spot = spots[i];
      if (!spot || !spot.id) continue;
      const report = parseSingleForecast(list[i], spot.spotType, spot.lightsUntil, prefs);
      if (report) out[spot.id] = report;
    }
    return out;
  } catch {
    return {};
  }
}

export function buildOpenMeteoUrl(spots) {
  if (!Array.isArray(spots) || spots.length === 0) return "";
  const lats = [];
  const lons = [];
  for (let i = 0; i < spots.length && i < MAX_SPOTS; i++) {
    const s = spots[i];
    if (!s || !validCoord(s.latitude, s.longitude)) continue;
    lats.push(String(Number(s.latitude).toFixed(4)));
    lons.push(String(Number(s.longitude).toFixed(4)));
  }
  if (lats.length === 0) return "";
  return (
    "https://api.open-meteo.com/v1/forecast" +
    "?latitude=" +
    lats.join(",") +
    "&longitude=" +
    lons.join(",") +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunshine_duration,relative_humidity_2m_mean,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset" +
    "&hourly=temperature_2m,precipitation,relative_humidity_2m,wind_speed_10m,weather_code" +
    "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code" +
    "&past_days=1" +
    "&forecast_days=8" +
    "&timezone=auto"
  );
}

export function rankSpots(spots, reportsById, dayOffset = 0) {
  const offset = parseInt(dayOffset, 10) || 0;
  const ranked = [];
  if (!Array.isArray(spots)) return ranked;
  const map = reportsById || {};
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    if (!s || !s.id) continue;
    const r = map[s.id] || null;
    let dayObj = null;
    let tempC = null;
    if (r) {
      if (offset > 0 && Array.isArray(r.forecast) && offset - 1 < r.forecast.length) {
        dayObj = r.forecast[offset - 1];
        tempC = dayObj ? dayObj.tempMax : null;
      } else {
        dayObj = r.today || null;
        tempC = r.currentTemp !== null ? r.currentTemp : dayObj ? dayObj.tempMax : null;
      }
    }
    ranked.push({
      id: s.id,
      name: s.name,
      region: s.region || "",
      latitude: s.latitude,
      longitude: s.longitude,
      spotType: normalizeSpotType(s.spotType),
      lightsUntil: normalizeLightsUntil(s.lightsUntil),
      score: dayObj ? dayObj.score : -1,
      tier: dayObj ? dayObj.tier : "none",
      ground: dayObj ? dayObj.ground : "",
      tempC,
      weatherKey: dayObj ? dayObj.weatherKey : "partly-cloudy",
      hasData: !!dayObj
    });
  }
  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.name.localeCompare(b.name);
  });
  return ranked;
}

export function formatDayName(dateString, style = "short") {
  if (!dateString) return "";
  const parts = String(dateString).split("-");
  if (parts.length !== 3) return dateString;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  if (Number.isNaN(d.getTime())) return dateString;
  return new Intl.DateTimeFormat(undefined, { weekday: style }).format(d);
}
