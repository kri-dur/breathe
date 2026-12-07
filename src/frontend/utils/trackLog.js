/** Track day-log helpers: schema normalize + weather caution. */

import { format, parse } from "date-fns";

/** Local calendar day key — never use `new Date("yyyy-MM-dd")` (UTC shift). */
export function localTodayKey(now = new Date()) {
  return format(now, "yyyy-MM-dd");
}

/** Parse a `yyyy-MM-dd` log id as a local calendar day (midnight local). */
export function parseLocalDay(dateKey, fallback = new Date()) {
  if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return fallback;
  }
  return parse(dateKey, "yyyy-MM-dd", fallback);
}

export const SYMPTOM_CHIPS = [
  { id: "cough", label: "Cough", icon: "fitness-outline" },
  { id: "wheeze", label: "Wheeze", icon: "pulse-outline" },
  { id: "shortness", label: "Short of breath", icon: "cloud-outline" },
  { id: "chest", label: "Chest tight", icon: "heart-outline" },
  { id: "fatigue", label: "Fatigue", icon: "battery-half-outline" },
];

/** Full trigger chip catalog — always shown; never hard-filtered by type. */
export const TRIGGER_CHIPS = [
  { id: "pollen", label: "Pollen", icon: "flower-outline" },
  { id: "dust", label: "Dust", icon: "cloudy-outline" },
  { id: "mold", label: "Mold", icon: "leaf-outline" },
  { id: "pets", label: "Pets", icon: "paw-outline" },
  { id: "cold_air", label: "Cold air", icon: "snow-outline" },
  { id: "smoke", label: "Smoke", icon: "flame-outline" },
  { id: "odors", label: "Strong odors", icon: "alert-outline" },
  { id: "exercise", label: "Exercise", icon: "walk-outline" },
  { id: "stress", label: "Stress", icon: "alert-circle-outline" },
  { id: "infection", label: "Infection", icon: "medkit-outline" },
];

const TRIGGER_CHIP_IDS = new Set(TRIGGER_CHIPS.map((c) => c.id));
const SYMPTOM_CHIP_IDS = new Set(SYMPTOM_CHIPS.map((c) => c.id));

/** Optional self-reported types (MedlinePlus-style). Mixed selection OK. */
export const ASTHMA_TYPES = [
  { id: "allergic", label: "Allergic" },
  { id: "nonallergic", label: "Nonallergic" },
  { id: "exercise", label: "Exercise-induced" },
  { id: "cough_induced", label: "Cough-induced" },
  { id: "occupational", label: "Occupational" },
];

const ASTHMA_TYPE_IDS = new Set(ASTHMA_TYPES.map((t) => t.id));

/** Soft preset chip ids per type — suggestions only, not a filter. */
export const TRIGGER_PRESETS = {
  allergic: ["pollen", "pets", "mold", "dust"],
  nonallergic: ["cold_air", "smoke", "stress", "infection", "odors"],
  exercise: ["exercise", "cold_air"],
  // Cough-variant / cough-predominant: irritants, cold air, post-viral, exercise
  cough_induced: ["cold_air", "infection", "smoke", "odors", "exercise", "stress"],
  occupational: ["smoke", "odors", "dust", "stress"],
};

/** Soft symptom ordering per type — full list always kept. */
export const SYMPTOM_PRESETS = {
  allergic: ["wheeze", "shortness", "chest", "cough", "fatigue"],
  nonallergic: ["shortness", "chest", "wheeze", "cough", "fatigue"],
  exercise: ["shortness", "chest", "wheeze", "cough", "fatigue"],
  cough_induced: ["cough", "chest", "shortness", "wheeze", "fatigue"],
  occupational: ["shortness", "wheeze", "chest", "cough", "fatigue"],
};

export function normalizeAsthmaTypes(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const id of raw) {
    if (typeof id !== "string" || !ASTHMA_TYPE_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** First-seen union across selected types, preserving each preset’s order. */
function orderedSuggestionIds(asthmaTypes, presets, catalogIds) {
  const out = [];
  const seen = new Set();
  for (const type of normalizeAsthmaTypes(asthmaTypes)) {
    for (const id of presets[type] || []) {
      if (!catalogIds.has(id) || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function softOrderChips(catalog, suggestedOrdered, priorIds) {
  const catalogIds = new Set(catalog.map((c) => c.id));
  const suggestedRank = new Map();
  (Array.isArray(suggestedOrdered) ? suggestedOrdered : []).forEach((id, i) => {
    if (catalogIds.has(id) && !suggestedRank.has(id)) suggestedRank.set(id, i);
  });
  const prior = new Set(
    (Array.isArray(priorIds) ? priorIds : []).filter(
      (id) => typeof id === "string" && catalogIds.has(id)
    )
  );
  const indexOf = (id) => catalog.findIndex((c) => c.id === id);
  return [...catalog].sort((a, b) => {
    const aSug = suggestedRank.has(a.id);
    const bSug = suggestedRank.has(b.id);
    if (aSug && bSug) return suggestedRank.get(a.id) - suggestedRank.get(b.id);
    if (aSug !== bSug) return aSug ? -1 : 1;
    const aPrior = prior.has(a.id);
    const bPrior = prior.has(b.id);
    if (aPrior !== bPrior) return aPrior ? -1 : 1;
    return indexOf(a.id) - indexOf(b.id);
  });
}

/** Suggested trigger chip ids for the selected type(s) (union; mixed OK). */
export function suggestedTriggerIds(asthmaTypes = []) {
  return new Set(
    orderedSuggestionIds(asthmaTypes, TRIGGER_PRESETS, TRIGGER_CHIP_IDS)
  );
}

/** Suggested symptom chip ids for the selected type(s) (union; mixed OK). */
export function suggestedSymptomIds(asthmaTypes = []) {
  return new Set(
    orderedSuggestionIds(asthmaTypes, SYMPTOM_PRESETS, SYMPTOM_CHIP_IDS)
  );
}

/**
 * Soft-default ordering: suggested-by-type first (preset order), then chips
 * seen in prior logs, then the rest — full catalog always returned.
 */
export function orderTriggerChips(asthmaTypes = [], priorTriggerIds = []) {
  return softOrderChips(
    TRIGGER_CHIPS,
    orderedSuggestionIds(asthmaTypes, TRIGGER_PRESETS, TRIGGER_CHIP_IDS),
    priorTriggerIds
  );
}

export function orderSymptomChips(asthmaTypes = [], priorSymptomIds = []) {
  return softOrderChips(
    SYMPTOM_CHIPS,
    orderedSuggestionIds(asthmaTypes, SYMPTOM_PRESETS, SYMPTOM_CHIP_IDS),
    priorSymptomIds
  );
}

export function splitTriggers(triggers = []) {
  const list = Array.isArray(triggers)
    ? triggers.filter((t) => typeof t === "string" && t.trim())
    : [];
  const chipIds = [];
  const custom = [];
  const seenChip = new Set();
  const seenCustom = new Set();
  for (const raw of list) {
    const t = raw.trim();
    if (TRIGGER_CHIP_IDS.has(t)) {
      if (!seenChip.has(t)) {
        seenChip.add(t);
        chipIds.push(t);
      }
    } else {
      const key = t.toLowerCase();
      if (!seenCustom.has(key)) {
        seenCustom.add(key);
        custom.push(t);
      }
    }
  }
  return { chipIds, custom };
}

export const CONTROLLER_OPTIONS = [
  { id: "taken", label: "Taken" },
  { id: "missed", label: "Missed" },
  { id: "na", label: "N/A" },
];

const CHIP_LABELS = Object.fromEntries(
  SYMPTOM_CHIPS.map((c) => [c.id, c.label])
);

/** Map legacy free-text symptom strings onto known chips when possible. */
export function normalizeDayLog(raw = {}) {
  const symptomsRaw = Array.isArray(raw.symptoms) ? raw.symptoms : [];
  const chipIds = new Set(
    Array.isArray(raw.symptomChips) ? raw.symptomChips : []
  );
  const otherTexts = [];

  for (const entry of symptomsRaw) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    const match = SYMPTOM_CHIPS.find(
      (c) =>
        c.id === lower ||
        c.label.toLowerCase() === lower ||
        lower.includes(c.label.toLowerCase()) ||
        lower.includes(c.id)
    );
    if (match) chipIds.add(match.id);
    else otherTexts.push(trimmed);
  }

  // Prefer explicit otherSymptoms; else leftovers from free text
  const otherSymptoms = Array.isArray(raw.otherSymptoms)
    ? raw.otherSymptoms.filter((s) => typeof s === "string" && s.trim())
    : otherTexts;

  let peakFlow = raw.peakFlow;
  if (peakFlow != null && peakFlow !== "") {
    const n = Number(peakFlow);
    peakFlow = Number.isFinite(n) ? n : null;
  } else {
    peakFlow = null;
  }

  // Rescue: distinguish unset vs intentional zero via rescueLogged.
  // Migration: rescueUses present (incl. 0 written with flag) or uses > 0 ⇒ logged.
  // Missing rescueUses without flag stays unset — do not backfill blanks to zero.
  let rescueUses = 0;
  let rescueLogged = false;
  if (raw.rescueLogged === true) {
    rescueLogged = true;
    const n = Number(raw.rescueUses);
    rescueUses = Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } else if (raw.rescueUses != null && raw.rescueUses !== "") {
    const n = Number(raw.rescueUses);
    if (Number.isFinite(n) && n >= 0) {
      rescueUses = Math.floor(n);
      // Historical: any stored uses value (including explicit 0) counts as logged
      // only when > 0 OR rescueLogged was set. Bare missing stays unset.
      if (n > 0) rescueLogged = true;
    }
  }

  const controllerTaken = ["taken", "missed", "na"].includes(raw.controllerTaken)
    ? raw.controllerTaken
    : null;

  const nightSymptoms =
    typeof raw.nightSymptoms === "boolean" ? raw.nightSymptoms : null;

  const triggers = Array.isArray(raw.triggers)
    ? raw.triggers.filter((t) => typeof t === "string")
    : [];

  return {
    ...raw,
    symptomChips: [...chipIds],
    otherSymptoms,
    // Keep symptoms as a flat display/search list for backward compatibility
    symptoms: [
      ...[...chipIds].map((id) => CHIP_LABELS[id] || id),
      ...otherSymptoms,
    ],
    triggers,
    rescueUses,
    rescueLogged,
    controllerTaken,
    peakFlow,
    nightSymptoms,
    weather: raw.weather || null,
  };
}

/** Payload to persist (merge-friendly). */
export function serializeDayLog(log) {
  const normalized = normalizeDayLog(log);
  return {
    symptomChips: normalized.symptomChips,
    otherSymptoms: normalized.otherSymptoms,
    symptoms: normalized.symptoms,
    triggers: normalized.triggers,
    rescueUses: normalized.rescueUses,
    rescueLogged: !!normalized.rescueLogged,
    controllerTaken: normalized.controllerTaken,
    peakFlow: normalized.peakFlow,
    nightSymptoms: normalized.nightSymptoms,
    weather: normalized.weather || null,
  };
}

/** Meds strip copy: nicknames when set; short verbs otherwise. */
export function medsStripSummary(log, meds = {}) {
  const n = normalizeDayLog(log);
  const rescueName =
    typeof meds.rescueName === "string" && meds.rescueName.trim()
      ? meds.rescueName.trim()
      : "Rescue";
  const controllerName =
    typeof meds.controllerName === "string" && meds.controllerName.trim()
      ? meds.controllerName.trim()
      : "Controller";

  const truncate = (s, max = 10) =>
    s.length > max ? `${s.slice(0, max - 1)}…` : s;

  if (n.controllerTaken === "missed") {
    return n.rescueLogged && n.rescueUses > 0
      ? `${truncate(rescueName)}×${n.rescueUses}`
      : "Missed";
  }
  if (n.rescueLogged && n.rescueUses > 0) {
    return `${truncate(rescueName)}×${n.rescueUses}`;
  }
  if (n.controllerTaken === "taken") {
    return meds.controllerName?.trim()
      ? `${truncate(controllerName)} ✓`
      : "Taken";
  }
  if (n.rescueLogged && n.rescueUses === 0) {
    return meds.rescueName?.trim() ? `${truncate(rescueName)} 0` : "R×0";
  }
  if (n.controllerTaken === "na") return "N/A";
  return "—";
}

/** Short EPA-style band meaning for Air detail (descriptive only). */
export function aqiBandMeaning(weather) {
  const level = weather?.aqi;
  const scale = weather?.aqiScale || weather?.scale;
  if (level == null) return "No air quality reading for this day yet.";
  // EPA 0–500 preferred
  if (scale === "epa" || scale === "airnow" || level > 5) {
    if (level <= 50) return "Good — air quality is satisfactory for most people.";
    if (level <= 100)
      return "Moderate — unusually sensitive people may notice effects.";
    if (level <= 150)
      return "Unhealthy for sensitive groups — people with lung disease may be affected.";
    if (level <= 200) return "Unhealthy — more people may experience effects.";
    if (level <= 300) return "Very unhealthy — health alert conditions.";
    return "Hazardous — emergency conditions; everyone may be affected.";
  }
  // OWM 1–5 fallback — clearly not EPA
  const n = Number(level);
  if (n <= 1) return "OpenWeather 1 — typically lower pollution (not an EPA AQI).";
  if (n === 2) return "OpenWeather 2 — fair (not an EPA AQI).";
  if (n === 3) return "OpenWeather 3 — moderate (not an EPA AQI).";
  if (n === 4) return "OpenWeather 4 — poor (not an EPA AQI).";
  return "OpenWeather 5 — very poor (not an EPA AQI).";
}

/** Outdoor RH from weather APIs is a weak solo flare predictor (CDC dust-mite
 * guidance is ~30–50% *indoor*). Keep humidity from always tripping caution
 * on mild coastal days (~65–75%). */
const HUMIDITY_HIGH_CAUTION = 80;
const HUMIDITY_LOW_CAUTION = 20;
const HUMIDITY_HIGH_EXTREME = 90;
const HUMIDITY_LOW_EXTREME = 15;

export function isEpaAqiScale(weather) {
  if (!weather) return false;
  if (weather.aqiScale === "epa" || weather.aqiSource === "airnow") return true;
  if (weather.aqiScale === "openweather" || weather.aqiSource === "openweather") {
    return false;
  }
  // Legacy day logs may store a 0–500 AQI without scale metadata. Values > 5
  // cannot be OWM’s 1–5 index — treat as EPA so risk/colors aren’t wrong.
  const aqi = Number(weather.AQI);
  return Number.isFinite(aqi) && aqi > 5;
}

/** EPA AirNow category band from 0–500 (or categoryNumber 1–6). */
export function epaAqiBand(weather) {
  if (!weather) return null;
  const num = Number(weather.categoryNumber);
  if (Number.isFinite(num) && num >= 1 && num <= 6) {
    return ["good", "moderate", "sensitive", "unhealthy", "very_unhealthy", "hazardous"][
      num - 1
    ];
  }
  const aqi = Number(weather.AQI);
  if (!Number.isFinite(aqi)) return null;
  if (aqi <= 50) return "good";
  if (aqi <= 100) return "moderate";
  if (aqi <= 150) return "sensitive";
  if (aqi <= 200) return "unhealthy";
  if (aqi <= 300) return "very_unhealthy";
  return "hazardous";
}

/** Official-ish AirNow hex for EPA scale; soft greens/ambers for OWM fallback. */
export function aqiCategoryColor(weather, palette) {
  const p = palette || {};
  if (!weather || weather.AQI == null) return p.statusMuted || "#9A9285";
  if (isEpaAqiScale(weather)) {
    const band = epaAqiBand(weather);
    const map = {
      good: p.aqiGood || "#00E400",
      moderate: p.aqiModerate || "#FFFF00",
      sensitive: p.aqiSensitive || "#FF7E00",
      unhealthy: p.aqiUnhealthy || "#FF0000",
      very_unhealthy: p.aqiVeryUnhealthy || "#8F3F97",
      hazardous: p.aqiHazardous || "#7E0023",
    };
    return map[band] || p.statusMuted || "#9A9285";
  }
  const aqi = Number(weather.AQI);
  if (aqi >= 5) return p.aqiUnhealthy || "#FF0000";
  if (aqi >= 4) return p.aqiSensitive || "#FF7E00";
  if (aqi >= 3) return p.statusCaution || "#C4922A";
  if (aqi >= 2) return p.aqiModerate || "#FFFF00";
  return p.aqiGood || "#00E400";
}

function parseHexColor(hex) {
  if (!hex || typeof hex !== "string" || !hex.startsWith("#")) return null;
  const raw = hex.length === 9 ? hex.slice(1, 7) : hex.slice(1);
  if (raw.length !== 6) return null;
  const n = Number.parseInt(raw, 16);
  if (!Number.isFinite(n)) return null;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHexColor({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

function mixRgb(a, b, tTowardB) {
  const t = Math.max(0, Math.min(1, tTowardB));
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  };
}

/** Relative luminance (sRGB), 0–1. */
function relativeLuminance({ r, g, b }) {
  const lin = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(fg, bg) {
  const L1 = relativeLuminance(fg);
  const L2 = relativeLuminance(bg);
  const light = Math.max(L1, L2);
  const dark = Math.min(L1, L2);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Glanceable AQI strip chrome: pastel cell + high-contrast icon/value ink
 * so Ionicons stay visible on AirNow yellows/greens and dark purples.
 */
export function aqiStripChrome(weather, palette) {
  const accentHex = aqiCategoryColor(weather, palette);
  const accent = parseHexColor(accentHex) || { r: 154, g: 146, b: 133 };
  const white = { r: 255, g: 255, b: 255 };
  const nearBlack = { r: 26, g: 26, b: 26 };
  // Soft pastel fill (always light) so ink can stay dark or saturated
  const bg = mixRgb(accent, white, 0.78);
  const border = mixRgb(accent, white, 0.45);
  const L = relativeLuminance(accent);

  let ink;
  if (L >= 0.55) {
    // Lime / yellow AirNow bands — black ink for WCAG-ish contrast on pastel
    ink = nearBlack;
  } else if (L <= 0.18) {
    // Hazardous maroon — lift ink so the SVG isn’t lost in a dark tint
    ink = mixRgb(accent, white, 0.28);
    if (contrastRatio(ink, bg) < 3) ink = nearBlack;
  } else {
    // Orange / red / purple — prefer category hue when contrast vs pastel is OK
    ink = accent;
    if (contrastRatio(ink, bg) < 3) {
      ink = mixRgb(accent, nearBlack, 0.45);
    }
    if (contrastRatio(ink, bg) < 3) ink = nearBlack;
  }

  return {
    accent: accentHex,
    background: toHexColor(bg),
    border: toHexColor(border),
    icon: toHexColor(ink),
    value: toHexColor(ink),
  };
}

/** Prefer aqiStripChrome().value; kept for callers that only need ink. */
export function aqiValueTextColor(weather, paletteOrColor) {
  if (paletteOrColor && typeof paletteOrColor === "object" && !paletteOrColor.r) {
    return aqiStripChrome(weather, paletteOrColor).value;
  }
  // Legacy: second arg was category hex — ignore and compute from weather
  return aqiStripChrome(weather).value;
}

export function aqiStripLabel(weather) {
  if (!weather) return "AQI";
  return isEpaAqiScale(weather) ? "AQI" : "OWM 1–5";
}

/** Compact strip value: number + short category. */
export function aqiStripValue(weather) {
  if (weather?.AQI == null) return "—";
  const n = weather.AQI;
  if (isEpaAqiScale(weather)) {
    const band = epaAqiBand(weather);
    const short = {
      good: "Good",
      moderate: "Mod",
      sensitive: "USG",
      unhealthy: "Unh",
      very_unhealthy: "VU",
      hazardous: "Haz",
    }[band];
    return short ? `${n} ${short}` : String(n);
  }
  const cat = weather.category || "";
  return cat ? `${n} ${cat}` : String(n);
}

/** True when AQI alone warrants caution / flare for the active scale. */
export function aqiRiskLevel(weather) {
  if (!weather || weather.AQI == null) return "good";
  const aqi = Number(weather.AQI);
  if (!Number.isFinite(aqi)) return "good";
  if (isEpaAqiScale(weather)) {
    // EPA AirNow 0–500
    if (aqi >= 151) return "flare";
    if (aqi >= 101) return "caution";
    return "good";
  }
  // OpenWeather Map index 1–5
  if (aqi >= 4) return "flare";
  if (aqi >= 3) return "caution";
  return "good";
}

export function humidityRiskLevel(weather) {
  if (!weather || weather.humidity == null) return "good";
  const h = Number(weather.humidity);
  if (!Number.isFinite(h)) return "good";
  if (h >= HUMIDITY_HIGH_EXTREME || h <= HUMIDITY_LOW_EXTREME) return "caution";
  if (h > HUMIDITY_HIGH_CAUTION || h < HUMIDITY_LOW_CAUTION) return "caution";
  return "good";
}

/** Humidity only affects overall status when extreme, or when paired with
 * another outdoor stressor (poor air / rain). Mid-range outdoor RH is ignored. */
function humidityAffectsOverall(weather) {
  if (!weather || weather.humidity == null) return false;
  const h = Number(weather.humidity);
  if (!Number.isFinite(h)) return false;
  if (h >= HUMIDITY_HIGH_EXTREME || h <= HUMIDITY_LOW_EXTREME) return true;
  const outdoorStress =
    aqiRiskLevel(weather) !== "good" || weather.rain === "Yes";
  if (
    outdoorStress &&
    (h > HUMIDITY_HIGH_CAUTION || h < HUMIDITY_LOW_CAUTION)
  ) {
    return true;
  }
  return false;
}

export function weatherRiskReasons(weather) {
  if (!weather) return [];
  const reasons = [];
  const aqiLevel = aqiRiskLevel(weather);
  if (aqiLevel !== "good") reasons.push("Air quality");

  if (weather.humidity != null) {
    const h = Number(weather.humidity);
    if (Number.isFinite(h)) {
      // Only surface humidity in the banner when it would affect status
      // (extreme alone, or elevated + other outdoor stress).
      if (humidityAffectsOverall(weather)) {
        if (h > HUMIDITY_HIGH_CAUTION || h >= HUMIDITY_HIGH_EXTREME) {
          reasons.push("High outdoor humidity");
        } else if (h < HUMIDITY_LOW_CAUTION || h <= HUMIDITY_LOW_EXTREME) {
          reasons.push("Low outdoor humidity");
        }
      }
    }
  }

  const imperial = weather.units === "imperial";
  if (
    (imperial && weather.temp > 86) ||
    (!imperial && weather.temp > 30)
  ) {
    reasons.push("High temp");
  }
  if (
    (imperial && weather.temp < 50) ||
    (!imperial && weather.temp < 10)
  ) {
    reasons.push("Low temp");
  }
  if (weather.rain === "Yes") reasons.push("Rain");
  return reasons;
}

/** overall | aqi | humidity | temp band for strip coloring */
export function stripBands(weather, log) {
  const reasons = weatherRiskReasons(weather);
  const aqiLevel = aqiRiskLevel(weather);

  let overall = "good";
  if (reasons.length >= 2 || aqiLevel === "flare") overall = "flare";
  else if (reasons.length >= 1) overall = "caution";

  if (
    (log?.rescueUses || 0) >= 3 ||
    log?.nightSymptoms === true ||
    (log?.symptomChips || []).length >= 3
  ) {
    overall = overall === "good" ? "caution" : "flare";
  }

  const aqi = aqiLevel;

  // Strip cell: show caution for outdoor RH outside a wider comfort band;
  // does not by itself drive overall status (see humidityAffectsOverall).
  let humidity = "good";
  if (weather?.humidity != null) {
    const h = Number(weather.humidity);
    if (
      Number.isFinite(h) &&
      (h > HUMIDITY_HIGH_CAUTION || h < HUMIDITY_LOW_CAUTION)
    ) {
      humidity = "caution";
    }
  }

  let temp = "good";
  if (weather) {
    const imperial = weather.units === "imperial";
    if (
      (imperial && (weather.temp > 86 || weather.temp < 50)) ||
      (!imperial && (weather.temp > 30 || weather.temp < 10))
    ) {
      temp = "caution";
    }
  }

  return { overall, aqi, humidity, temp, reasons };
}

export function completionCount(log) {
  const n = normalizeDayLog(log);
  let done = 0;
  const total = 6;
  if (n.controllerTaken) done += 1;
  // Intentional zero rescue counts once explicitly logged
  if (n.rescueLogged) done += 1;
  if (n.peakFlow != null) done += 1;
  if (n.symptomChips.length > 0 || n.otherSymptoms.length > 0) done += 1;
  if (n.nightSymptoms !== null) done += 1;
  if (n.triggers.length > 0) done += 1;
  return { done, total };
}

/** True if the day has any clinical Track entry (not weather-only). */
export function dayHasClinicalLog(raw = {}) {
  const n = normalizeDayLog(raw);
  return (
    n.symptomChips.length > 0 ||
    n.otherSymptoms.length > 0 ||
    (Array.isArray(raw.symptoms) && raw.symptoms.length > 0) ||
    n.triggers.length > 0 ||
    !!n.controllerTaken ||
    n.peakFlow != null ||
    n.nightSymptoms != null ||
    !!n.rescueLogged ||
    (n.rescueUses || 0) > 0
  );
}

/** NHLBI-style peak % of personal best → Green / Yellow / Red (display only). */
export function peakZone(peakFlow, personalBest) {
  const peak = Number(peakFlow);
  const best = Number(personalBest);
  if (!Number.isFinite(peak) || !Number.isFinite(best) || best <= 0) {
    return null;
  }
  const pct = Math.round((peak / best) * 100);
  let zone = "Green";
  if (pct < 50) zone = "Red";
  else if (pct < 80) zone = "Yellow";
  return { pct, zone };
}

export function peakZoneColor(zone, palette = {}) {
  if (zone === "Green") return palette.statusGood || "#5B8C5A";
  if (zone === "Yellow") return palette.statusCaution || "#C4922A";
  if (zone === "Red") return palette.statusFlare || "#94262c";
  return palette.statusMuted || "#9A9285";
}

/** Normalize user profile fields shared by Account + onboarding. */
export function normalizeUserProfile(raw = {}) {
  const meds =
    raw.meds && typeof raw.meds === "object" && !Array.isArray(raw.meds)
      ? raw.meds
      : {};
  let peakPersonalBest = raw.peakPersonalBest;
  if (peakPersonalBest != null && peakPersonalBest !== "") {
    const n = Number(peakPersonalBest);
    peakPersonalBest = Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  } else {
    peakPersonalBest = null;
  }
  const plan =
    raw.actionPlan && typeof raw.actionPlan === "object"
      ? raw.actionPlan
      : {};
  return {
    asthmaTypes: normalizeAsthmaTypes(raw.asthmaTypes),
    meds: {
      rescueName:
        typeof meds.rescueName === "string" ? meds.rescueName.trim() : "",
      controllerName:
        typeof meds.controllerName === "string"
          ? meds.controllerName.trim()
          : "",
    },
    peakPersonalBest,
    onboardingCompletedAt: raw.onboardingCompletedAt || null,
    actionPlan: {
      greenText: typeof plan.greenText === "string" ? plan.greenText : "",
      yellowText: typeof plan.yellowText === "string" ? plan.yellowText : "",
      redText: typeof plan.redText === "string" ? plan.redText : "",
      clinician: typeof plan.clinician === "string" ? plan.clinician : "",
      contacts: Array.isArray(plan.contacts) ? plan.contacts : [],
      notes: typeof plan.notes === "string" ? plan.notes : "",
      updatedAt: plan.updatedAt || null,
    },
  };
}

export function actionPlanIsEmpty(plan) {
  if (!plan) return true;
  return !(
    (plan.greenText && plan.greenText.trim()) ||
    (plan.yellowText && plan.yellowText.trim()) ||
    (plan.redText && plan.redText.trim()) ||
    (plan.clinician && plan.clinician.trim()) ||
    (plan.notes && plan.notes.trim()) ||
    (Array.isArray(plan.contacts) &&
      plan.contacts.some(
        (c) =>
          (c?.name && String(c.name).trim()) ||
          (c?.phone && String(c.phone).trim())
      ))
  );
}
