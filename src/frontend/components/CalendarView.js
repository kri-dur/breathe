import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  Dimensions,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Alert,
} from "react-native";
import { format, addDays, parse } from "date-fns";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { colors } from "../styles/theme";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import {
  SYMPTOM_CHIPS,
  TRIGGER_CHIPS,
  CONTROLLER_OPTIONS,
  normalizeDayLog,
  serializeDayLog,
  weatherRiskReasons,
  stripBands,
  completionCount,
} from "../utils/trackLog";

const SCREEN_WIDTH = Dimensions.get("window").width;
const CARD_WIDTH = SCREEN_WIDTH * 0.88;
const SPACING = 16;
const SNAP_INTERVAL = CARD_WIDTH + SPACING;
const SIDE_PADDING = (SCREEN_WIDTH - CARD_WIDTH) / 2;

// Local demo: phone on same Wi‑Fi must hit the Mac LAN IP (not localhost).
// Flip WEATHER_API_BASE back to the Render URL for production.
const WEATHER_API_BASE = "http://192.168.1.129:3000";
// const WEATHER_API_BASE = "https://breathe-9l3w.onrender.com";

async function fetchWeather(lat, lon, units = "metric") {
  try {
    const res = await fetch(
      `${WEATHER_API_BASE}/api/weatherToday?lat=${lat}&lon=${lon}&units=${units}`
    );
    if (!res.ok) throw new Error("Weather fetch failed");
    return await res.json();
  } catch (err) {
    console.error("Weather fetch error:", err);
    return null;
  }
}

function bandColor(band) {
  if (band === "flare") return colors.statusFlare;
  if (band === "caution") return colors.statusCaution;
  if (band === "good") return colors.statusGood;
  return colors.statusMuted;
}

function StripCell({ icon, label, value, band }) {
  const tint = bandColor(band);
  return (
    <View style={styles.stripCell} accessibilityRole="summary">
      <Ionicons name={icon} size={20} color={tint} />
      <Text style={[styles.stripLabel, { color: colors.statusMuted }]}>
        {label}
      </Text>
      <Text style={[styles.stripValue, { color: tint }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Chip({ label, icon, selected, onPress, disabled }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        selected && styles.chipSelected,
        disabled && styles.chipDisabled,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={14}
          color={selected ? colors.statusGood : colors.brown}
          style={{ marginRight: 4 }}
        />
      ) : null}
      <Text
        style={[styles.chipText, selected && styles.chipTextSelected]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function DayCard({ date, log, onPatch, canEdit }) {
  const data = normalizeDayLog(log);
  const weather = data.weather;
  const bands = stripBands(weather, data);
  const { done, total } = completionCount(data);
  const unit = weather?.units === "imperial" ? "°F" : "°C";
  const [otherDraft, setOtherDraft] = useState("");
  const [peakDraft, setPeakDraft] = useState(
    data.peakFlow != null ? String(data.peakFlow) : ""
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPeakDraft(data.peakFlow != null ? String(data.peakFlow) : "");
  }, [date, data.peakFlow]);

  const patch = async (partial) => {
    setSaving(true);
    try {
      await onPatch(date, { ...data, ...partial });
    } finally {
      setSaving(false);
    }
  };

  const toggleSymptom = async (id) => {
    const set = new Set(data.symptomChips);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    await patch({ symptomChips: [...set] });
  };

  const toggleTrigger = async (id) => {
    const set = new Set(data.triggers);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    await patch({ triggers: [...set] });
  };

  const addOther = async () => {
    const t = otherDraft.trim();
    if (!t) return;
    if (
      data.otherSymptoms.some((s) => s.toLowerCase() === t.toLowerCase()) ||
      SYMPTOM_CHIPS.some((c) => c.label.toLowerCase() === t.toLowerCase())
    ) {
      Alert.alert("Already logged", "That symptom is already on today’s list.");
      return;
    }
    await patch({ otherSymptoms: [...data.otherSymptoms, t] });
    setOtherDraft("");
  };

  const removeOther = async (text) => {
    await patch({
      otherSymptoms: data.otherSymptoms.filter((s) => s !== text),
    });
  };

  const savePeak = async () => {
    const trimmed = peakDraft.trim();
    if (!trimmed) {
      await patch({ peakFlow: null });
      return;
    }
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n <= 0) {
      Alert.alert("Peak flow", "Enter a positive number, or clear the field.");
      return;
    }
    await patch({ peakFlow: Math.round(n) });
  };

  const medsSummary =
    data.controllerTaken === "taken"
      ? data.rescueUses > 0
        ? `Ctrl · R×${data.rescueUses}`
        : "Ctrl OK"
      : data.controllerTaken === "missed"
        ? "Missed ctrl"
        : data.rescueUses > 0
          ? `R×${data.rescueUses}`
          : "—";

  const cautionReasons = bands.reasons;

  return (
    <View style={styles.card}>
      <ScrollView
        style={{ maxHeight: Dimensions.get("window").height * 0.72 }}
        contentContainerStyle={{ paddingBottom: 16 }}
        showsVerticalScrollIndicator
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.dateText}>
          {format(parse(date, "yyyy-MM-dd", new Date()), "EEEE, MMM d")}
        </Text>
        <Text style={styles.completionHint}>
          {done}/{total} logged
        </Text>

        {/* A — Glanceable day strip */}
        <View style={styles.strip} accessibilityLabel="Day status strip">
          <StripCell
            icon="shield-checkmark-outline"
            label="Status"
            value={
              bands.overall === "flare"
                ? "Flare"
                : bands.overall === "caution"
                  ? "Caution"
                  : "Good"
            }
            band={bands.overall}
          />
          <StripCell
            icon="leaf-outline"
            label="AQI"
            value={weather?.category || "—"}
            band={weather ? bands.aqi : "muted"}
          />
          <StripCell
            icon="water-outline"
            label="Humidity"
            value={weather ? `${weather.humidity}%` : "—"}
            band={weather ? bands.humidity : "muted"}
          />
          <StripCell
            icon="thermometer-outline"
            label="Temp"
            value={
              weather != null && weather.temp != null
                ? `${Math.round(weather.temp)}${unit}`
                : "—"
            }
            band={weather ? bands.temp : "muted"}
          />
          <StripCell
            icon="medkit-outline"
            label="Meds"
            value={medsSummary}
            band={
              data.controllerTaken === "missed" || data.rescueUses >= 3
                ? "caution"
                : data.controllerTaken || data.rescueUses > 0
                  ? "good"
                  : "muted"
            }
          />
          <StripCell
            icon="speedometer-outline"
            label="Peak"
            value={data.peakFlow != null ? String(data.peakFlow) : "—"}
            band={data.peakFlow != null ? "good" : "muted"}
          />
          <StripCell
            icon="moon-outline"
            label="Night"
            value={
              data.nightSymptoms === true
                ? "Yes"
                : data.nightSymptoms === false
                  ? "No"
                  : "—"
            }
            band={
              data.nightSymptoms === true
                ? "caution"
                : data.nightSymptoms === false
                  ? "good"
                  : "muted"
            }
          />
        </View>

        {/* Short weather caution banner */}
        {cautionReasons.length > 0 ? (
          <View style={styles.banner} accessibilityRole="alert">
            <Ionicons
              name="warning-outline"
              size={18}
              color={colors.statusCaution}
            />
            <Text style={styles.bannerText}>
              Watch for: {cautionReasons.join(" · ")}
            </Text>
          </View>
        ) : weather ? (
          <View style={[styles.banner, styles.bannerOk]}>
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color={colors.statusGood}
            />
            <Text style={[styles.bannerText, { color: colors.statusGood }]}>
              Air conditions look steady
            </Text>
          </View>
        ) : null}

        {/* B — Chip / clinical body */}
        <Text style={styles.sectionTitle}>Symptoms</Text>
        <View style={styles.chipRow}>
          {SYMPTOM_CHIPS.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              icon={c.icon}
              selected={data.symptomChips.includes(c.id)}
              onPress={() => canEdit && toggleSymptom(c.id)}
              disabled={!canEdit || saving}
            />
          ))}
        </View>
        {data.otherSymptoms.map((s) => (
          <View key={s} style={styles.otherRow}>
            <Text style={styles.otherText}>{s}</Text>
            {canEdit ? (
              <TouchableOpacity
                onPress={() => removeOther(s)}
                accessibilityLabel={`Remove ${s}`}
              >
                <Ionicons name="close-circle" size={22} color={colors.brown} />
              </TouchableOpacity>
            ) : null}
          </View>
        ))}
        {canEdit ? (
          <View style={styles.addRow}>
            <TextInput
              value={otherDraft}
              onChangeText={setOtherDraft}
              placeholder="Other…"
              placeholderTextColor={colors.statusMuted}
              style={styles.input}
              onSubmitEditing={addOther}
              returnKeyType="done"
            />
            <TouchableOpacity
              onPress={addOther}
              accessibilityLabel="Add other symptom"
              style={styles.iconBtn}
            >
              <Ionicons name="add-circle" size={28} color={colors.sage} />
            </TouchableOpacity>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Triggers</Text>
        <View style={styles.chipRow}>
          {TRIGGER_CHIPS.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              icon={c.icon}
              selected={data.triggers.includes(c.id)}
              onPress={() => canEdit && toggleTrigger(c.id)}
              disabled={!canEdit || saving}
            />
          ))}
        </View>

        <Text style={styles.sectionTitle}>Medications</Text>
        <View style={styles.rowBetween}>
          <View style={styles.inlineLabel}>
            <Ionicons name="flash-outline" size={18} color={colors.brown} />
            <Text style={styles.rowLabel}>Rescue uses</Text>
          </View>
          <View style={styles.stepper}>
            <TouchableOpacity
              disabled={!canEdit || saving || data.rescueUses <= 0}
              onPress={() =>
                patch({ rescueUses: Math.max(0, data.rescueUses - 1) })
              }
              style={styles.stepBtn}
              accessibilityLabel="Decrease rescue uses"
            >
              <Ionicons name="remove" size={20} color={colors.black} />
            </TouchableOpacity>
            <Text style={styles.stepValue}>{data.rescueUses}</Text>
            <TouchableOpacity
              disabled={!canEdit || saving}
              onPress={() => patch({ rescueUses: data.rescueUses + 1 })}
              style={styles.stepBtn}
              accessibilityLabel="Increase rescue uses"
            >
              <Ionicons name="add" size={20} color={colors.black} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.controllerRow}>
          <View style={styles.inlineLabel}>
            <Ionicons name="medical-outline" size={18} color={colors.brown} />
            <Text style={styles.rowLabel}>Controller</Text>
          </View>
          <View style={styles.chipRow}>
            {CONTROLLER_OPTIONS.map((o) => (
              <Chip
                key={o.id}
                label={o.label}
                selected={data.controllerTaken === o.id}
                onPress={() =>
                  canEdit &&
                  patch({
                    controllerTaken:
                      data.controllerTaken === o.id ? null : o.id,
                  })
                }
                disabled={!canEdit || saving}
              />
            ))}
          </View>
        </View>

        <Text style={styles.sectionTitle}>Peak flow</Text>
        <View style={styles.addRow}>
          <TextInput
            value={peakDraft}
            onChangeText={setPeakDraft}
            placeholder="e.g. 420"
            placeholderTextColor={colors.statusMuted}
            keyboardType="number-pad"
            editable={canEdit}
            style={styles.input}
            onEndEditing={savePeak}
          />
          {canEdit ? (
            <TouchableOpacity
              onPress={savePeak}
              style={styles.iconBtn}
              accessibilityLabel="Save peak flow"
            >
              <Ionicons name="checkmark-circle" size={28} color={colors.sage} />
            </TouchableOpacity>
          ) : null}
        </View>

        <Text style={styles.sectionTitle}>Night symptoms</Text>
        <View style={styles.chipRow}>
          <Chip
            label="Yes"
            icon="moon"
            selected={data.nightSymptoms === true}
            onPress={() =>
              canEdit &&
              patch({
                nightSymptoms: data.nightSymptoms === true ? null : true,
              })
            }
            disabled={!canEdit || saving}
          />
          <Chip
            label="No"
            icon="moon-outline"
            selected={data.nightSymptoms === false}
            onPress={() =>
              canEdit &&
              patch({
                nightSymptoms: data.nightSymptoms === false ? null : false,
              })
            }
            disabled={!canEdit || saving}
          />
        </View>

        {saving ? (
          <ActivityIndicator
            style={{ marginTop: 12 }}
            color={colors.sage}
            size="small"
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

export default function CalendarView({ selectedDate }) {
  const [user, setUser] = useState(null);
  const [logs, setLogs] = useState({});
  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);
  const listRef = useRef(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setUser);
    return unsub;
  }, []);

  const ensureTodayWeather = useCallback(async (uid, date, logData) => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    if (date !== todayStr || logData.weather) return logData;

    let lat = 37.7749;
    let lon = -122.4194;
    let units = "metric";
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        let location = await Location.getLastKnownPositionAsync();
        if (!location) {
          location = await Location.getCurrentPositionAsync({});
        }
        if (location) {
          lat = location.coords.latitude;
          lon = location.coords.longitude;
          const geo = await Location.reverseGeocodeAsync({
            latitude: lat,
            longitude: lon,
          });
          const countryCode = geo[0]?.isoCountryCode || geo[0]?.country;
          if (countryCode === "US" || countryCode === "United States") {
            units = "imperial";
          }
        }
      }
    } catch {
      // defaults
    }
    const weather = await fetchWeather(lat, lon, units);
    const next = { ...logData, weather };
    const ref = doc(db, "users", uid, "logs", date);
    await setDoc(ref, serializeDayLog(next), { merge: true });
    return next;
  }, []);

  useEffect(() => {
    if (!user) return;

    setLoading(true);
    const generateDaysAndFetchLogs = async () => {
      const list = [];
      const newLogs = {};
      const centerDate = selectedDate ? new Date(selectedDate) : new Date();
      centerDate.setHours(0, 0, 0, 0);

      const allDates = [];
      for (let i = -4; i <= 6; i++) {
        allDates.push(format(addDays(centerDate, i), "yyyy-MM-dd"));
      }
      const todayStr = format(new Date(), "yyyy-MM-dd");
      const validDates = allDates.filter((date) => date <= todayStr);

      for (const date of validDates) {
        list.push({ date });
        const ref = doc(db, "users", user.uid, "logs", date);
        const snap = await getDoc(ref);
        let logData = normalizeDayLog(snap.exists() ? snap.data() : {});
        logData = await ensureTodayWeather(user.uid, date, logData);
        newLogs[date] = normalizeDayLog(logData);
      }

      setDays(list);
      setLogs(newLogs);
      setLoading(false);

      setTimeout(() => {
        const index = list.findIndex(
          (d) => d.date === (selectedDate || format(centerDate, "yyyy-MM-dd"))
        );
        if (index !== -1) {
          listRef.current?.scrollToIndex({ index, animated: false });
          setCurrentIndex(index);
        }
      }, 0);
    };

    generateDaysAndFetchLogs();
  }, [selectedDate, user, ensureTodayWeather]);

  const patchLog = async (date, nextLog) => {
    const ref = doc(db, "users", user.uid, "logs", date);
    const prev = logs[date] || {};
    const merged = normalizeDayLog({
      ...prev,
      ...nextLog,
      weather: nextLog.weather !== undefined ? nextLog.weather : prev.weather,
    });

    // First clinical write today → refresh weather if missing
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const hadClinical =
      (prev.symptomChips || []).length > 0 ||
      (prev.otherSymptoms || []).length > 0 ||
      (prev.symptoms || []).length > 0 ||
      prev.controllerTaken ||
      prev.peakFlow != null ||
      prev.nightSymptoms != null ||
      (prev.triggers || []).length > 0 ||
      (prev.rescueUses || 0) > 0;
    const hasClinical =
      merged.symptomChips.length > 0 ||
      merged.otherSymptoms.length > 0 ||
      merged.controllerTaken ||
      merged.peakFlow != null ||
      merged.nightSymptoms != null ||
      merged.triggers.length > 0 ||
      merged.rescueUses > 0;

    let toSave = merged;
    if (date === todayStr && !hadClinical && hasClinical && !merged.weather) {
      toSave = await ensureTodayWeather(user.uid, date, merged);
    }

    const payload = serializeDayLog(toSave);
    await setDoc(ref, payload, { merge: true });
    setLogs((prevLogs) => ({
      ...prevLogs,
      [date]: normalizeDayLog({ ...toSave, ...payload }),
    }));
  };

  const scrollToIndex = (newIndex) => {
    if (newIndex < 0 || newIndex >= days.length) return;
    const date = days[newIndex]?.date;
    const todayStr = format(new Date(), "yyyy-MM-dd");
    if (date > todayStr) return;
    setCurrentIndex(newIndex);
    listRef.current?.scrollToIndex({ index: newIndex, animated: true });
  };

  const renderItem = ({ item }) => {
    const log = logs[item.date] || {};
    return (
      <View style={styles.page}>
        <DayCard date={item.date} log={log} onPatch={patchLog} canEdit />
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.sage} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {currentIndex > 0 && (
        <TouchableOpacity
          style={styles.arrowLeft}
          onPress={() => scrollToIndex(currentIndex - 1)}
          accessibilityLabel="Previous day"
        >
          <Ionicons name="chevron-back" size={28} color={colors.black} />
        </TouchableOpacity>
      )}

      <FlatList
        ref={listRef}
        data={days}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.date}
        renderItem={renderItem}
        snapToInterval={SNAP_INTERVAL}
        decelerationRate="fast"
        snapToAlignment="start"
        pagingEnabled={false}
        contentContainerStyle={{ paddingHorizontal: SIDE_PADDING }}
        getItemLayout={(_, index) => ({
          length: SNAP_INTERVAL,
          offset: SNAP_INTERVAL * index,
          index,
        })}
        onMomentumScrollEnd={(e) => {
          const offset = e.nativeEvent.contentOffset.x;
          setCurrentIndex(Math.round(offset / SNAP_INTERVAL));
        }}
      />

      {currentIndex < days.length - 1 && (
        <TouchableOpacity
          style={styles.arrowRight}
          onPress={() => scrollToIndex(currentIndex + 1)}
          accessibilityLabel="Next day"
        >
          <Ionicons name="chevron-forward" size={28} color={colors.black} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.beige,
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    position: "relative",
  },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.beige,
  },
  page: {
    width: CARD_WIDTH + SPACING,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    width: CARD_WIDTH,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
  },
  dateText: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.black,
    textAlign: "center",
  },
  completionHint: {
    textAlign: "center",
    color: colors.statusMuted,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 12,
  },
  strip: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  stripCell: {
    width: "23%",
    minWidth: 68,
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: colors.chipBg,
  },
  stripLabel: {
    fontSize: 10,
    marginTop: 4,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  stripValue: {
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.bannerBg,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  bannerOk: {
    backgroundColor: colors.lightGreen,
  },
  bannerText: {
    flex: 1,
    color: colors.brown,
    fontSize: 13,
    fontWeight: "600",
  },
  sectionTitle: {
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 8,
    color: colors.black,
    fontSize: 15,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: colors.chipBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#DDD4C6",
    minHeight: 36,
  },
  chipSelected: {
    backgroundColor: colors.chipSelected,
    borderColor: colors.sage,
  },
  chipDisabled: {
    opacity: 0.5,
  },
  chipText: {
    color: colors.brown,
    fontSize: 13,
  },
  chipTextSelected: {
    color: colors.black,
    fontWeight: "600",
  },
  otherRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    gap: 8,
  },
  otherText: {
    flex: 1,
    color: colors.black,
  },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.brown,
    borderRadius: 10,
    padding: 10,
    flex: 1,
    marginRight: 8,
    color: colors.black,
    minHeight: 44,
  },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  inlineLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rowLabel: {
    color: colors.black,
    fontSize: 15,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.chipBg,
    alignItems: "center",
    justifyContent: "center",
  },
  stepValue: {
    minWidth: 24,
    textAlign: "center",
    fontWeight: "700",
    fontSize: 16,
  },
  controllerRow: {
    marginTop: 12,
    gap: 8,
  },
  hint: {
    color: colors.statusMuted,
    fontSize: 12,
    marginTop: 6,
  },
  arrowLeft: {
    position: "absolute",
    top: "45%",
    left: 0,
    zIndex: 10,
    padding: 8,
  },
  arrowRight: {
    position: "absolute",
    top: "45%",
    right: 0,
    zIndex: 10,
    padding: 8,
  },
});
