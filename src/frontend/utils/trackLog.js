/** Track day-log helpers: schema normalize + weather caution. */

export const SYMPTOM_CHIPS = [
  { id: "cough", label: "Cough", icon: "fitness-outline" },
  { id: "wheeze", label: "Wheeze", icon: "pulse-outline" },
  { id: "shortness", label: "Short of breath", icon: "cloud-outline" },
  { id: "chest", label: "Chest tight", icon: "heart-outline" },
  { id: "fatigue", label: "Fatigue", icon: "battery-half-outline" },
];

export const TRIGGER_CHIPS = [
  { id: "pollen", label: "Pollen", icon: "flower-outline" },
  { id: "cold_air", label: "Cold air", icon: "snow-outline" },
  { id: "exercise", label: "Exercise", icon: "walk-outline" },
  { id: "pets", label: "Pets", icon: "paw-outline" },
  { id: "smoke", label: "Smoke", icon: "flame-outline" },
  { id: "stress", label: "Stress", icon: "alert-circle-outline" },
];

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

  let rescueUses = raw.rescueUses;
  if (rescueUses == null) rescueUses = 0;
  else {
    const n = Number(rescueUses);
    rescueUses = Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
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
    controllerTaken: normalized.controllerTaken,
    peakFlow: normalized.peakFlow,
    nightSymptoms: normalized.nightSymptoms,
    weather: normalized.weather || null,
  };
}

export function weatherRiskReasons(weather) {
  if (!weather) return [];
  const reasons = [];
  if (weather.AQI >= 3) reasons.push("Air quality");
  if (weather.humidity > 60) reasons.push("High humidity");
  if (weather.humidity < 30) reasons.push("Low humidity");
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
  let overall = "good";
  if (reasons.length >= 2 || (weather && weather.AQI >= 4)) overall = "flare";
  else if (reasons.length >= 1) overall = "caution";

  if (
    (log?.rescueUses || 0) >= 3 ||
    log?.nightSymptoms === true ||
    (log?.symptomChips || []).length >= 3
  ) {
    overall = overall === "good" ? "caution" : "flare";
  }

  let aqi = "good";
  if (weather?.AQI >= 4) aqi = "flare";
  else if (weather?.AQI >= 3) aqi = "caution";

  let humidity = "good";
  if (weather?.humidity > 60 || weather?.humidity < 30) humidity = "caution";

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
  if (n.rescueUses > 0) done += 1;
  if (n.peakFlow != null) done += 1;
  if (n.symptomChips.length > 0 || n.otherSymptoms.length > 0) done += 1;
  if (n.nightSymptoms !== null) done += 1;
  if (n.triggers.length > 0) done += 1;
  return { done, total };
}
