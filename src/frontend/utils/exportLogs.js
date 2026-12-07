/** CSV + week aggregation for Trends / share export. */

import { format, parse, subDays } from "date-fns";
import {
  normalizeDayLog,
  peakZone,
  TRIGGER_CHIPS,
  SYMPTOM_CHIPS,
} from "./trackLog";

const TRIGGER_LABELS = Object.fromEntries(
  TRIGGER_CHIPS.map((c) => [c.id, c.label])
);
const SYMPTOM_LABELS = Object.fromEntries(
  SYMPTOM_CHIPS.map((c) => [c.id, c.label])
);

function csvEscape(value) {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function symptomSummary(log) {
  const n = normalizeDayLog(log);
  const chips = n.symptomChips.map((id) => SYMPTOM_LABELS[id] || id);
  return [...chips, ...n.otherSymptoms].join("; ");
}

function triggerSummary(log) {
  const n = normalizeDayLog(log);
  return n.triggers
    .map((t) => TRIGGER_LABELS[t] || t)
    .join("; ");
}

function aqiSummary(weather) {
  if (!weather) return "";
  const parts = [];
  if (weather.aqi != null) parts.push(`AQI ${weather.aqi}`);
  if (weather.aqiCategoryName) parts.push(weather.aqiCategoryName);
  else if (weather.aqiScale) parts.push(weather.aqiScale);
  return parts.join(" ");
}

/** Rolling last `days` calendar days ending at `endDate` (yyyy-MM-dd). */
export function weekDateKeys(endDate = format(new Date(), "yyyy-MM-dd"), days = 7) {
  const end = parse(endDate, "yyyy-MM-dd", new Date());
  const keys = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    keys.push(format(subDays(end, i), "yyyy-MM-dd"));
  }
  return keys;
}

export function buildWeekSeries(logsByDate, dateKeys, personalBest = null) {
  return dateKeys.map((date) => {
    const n = normalizeDayLog(logsByDate?.[date] || {});
    const zone = peakZone(n.peakFlow, personalBest);
    return {
      date,
      rescueUses: n.rescueUses,
      night: n.nightSymptoms,
      peakFlow: n.peakFlow,
      peakPct: zone?.pct ?? null,
      zone: zone?.zone ?? null,
      hasLog:
        n.symptomChips.length > 0 ||
        n.otherSymptoms.length > 0 ||
        n.triggers.length > 0 ||
        !!n.controllerTaken ||
        n.peakFlow != null ||
        n.nightSymptoms != null ||
        !!n.rescueLogged ||
        (n.rescueUses || 0) > 0,
      rescueLogged: !!n.rescueLogged,
    };
  });
}

export function logsToCsv(logsByDate, dateKeys, personalBest = null) {
  const header = [
    "date",
    "symptoms",
    "triggers",
    "rescueUses",
    "rescueLogged",
    "controller",
    "peakFlow",
    "peakPct",
    "zone",
    "night",
    "aqi",
  ];
  const rows = [header.join(",")];
  for (const date of dateKeys) {
    const raw = logsByDate?.[date] || {};
    const n = normalizeDayLog(raw);
    const zone = peakZone(n.peakFlow, personalBest);
    rows.push(
      [
        date,
        symptomSummary(n),
        triggerSummary(n),
        n.rescueLogged ? n.rescueUses : "",
        n.rescueLogged ? "yes" : "",
        n.controllerTaken || "",
        n.peakFlow != null ? n.peakFlow : "",
        zone?.pct ?? "",
        zone?.zone ?? "",
        n.nightSymptoms === true
          ? "yes"
          : n.nightSymptoms === false
            ? "no"
            : "",
        aqiSummary(n.weather),
      ]
        .map(csvEscape)
        .join(",")
    );
  }
  return rows.join("\n");
}
