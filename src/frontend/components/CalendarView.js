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
  Modal,
  Pressable,
  Platform,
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
  stripBands,
  completionCount,
} from "../utils/trackLog";

const CARD_PAD = 14;
const STRIP_GAP = 8;
const STRIP_COLS = 4;
/** Side inset so white card rounded edges stay fully visible. */
const DAY_GAP = 20;
/** Vertical inset so top/bottom rounded corners stay fully visible. */
const CARD_VERT_INSET = 6;
/** Compact top date strip (weekday + day number cells). */
const DATE_CELL_W = 52;
const DATE_CELL_GAP = 8;
const DATE_STRIP_H = 72;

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

function StripCell({ icon, label, value, band, width }) {
  const tint = bandColor(band);
  return (
    <View style={[styles.stripCell, { width }]} accessibilityRole="summary">
      <Ionicons name={icon} size={18} color={tint} />
      <Text style={[styles.stripLabel, { color: colors.statusMuted }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.stripValue, { color: tint }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Chip({ label, icon, selected, onPress, disabled, onLongPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onLongPress}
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

/** Explicit horizontal chip scroller — only used for symptoms / triggers. */
function ChipScrollRow({ children, width }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.chipScrollContent}
      style={[styles.chipScroll, { width }]}
    >
      {children}
    </ScrollView>
  );
}

const DATE_SNAP = DATE_CELL_W + DATE_CELL_GAP;

/**
 * Top date strip — cream/chip language matching Track status chips & white card.
 * Horizontal snap selects the day; single source of truth via onSelectDate.
 */
function DateStrip({ days, selectedDate, onSelectDate, width }) {
  const listRef = useRef(null);
  const skipNextSnap = useRef(false);
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const selectedIndex = Math.max(
    0,
    days.findIndex((d) => d.date === selectedDate)
  );

  const scrollToSelected = useCallback(
    (animated) => {
      if (!listRef.current || days.length === 0 || width <= 0) return;
      listRef.current.scrollToOffset({
        offset: Math.max(0, selectedIndex * DATE_SNAP),
        animated,
      });
    },
    [days.length, selectedIndex, width]
  );

  useEffect(() => {
    requestAnimationFrame(() => scrollToSelected(false));
  }, [days.length, width]); // initial layout only

  useEffect(() => {
    if (skipNextSnap.current) {
      skipNextSnap.current = false;
      return;
    }
    requestAnimationFrame(() => scrollToSelected(true));
  }, [selectedIndex, scrollToSelected]);

  const onMomentumEnd = (e) => {
    const x = e.nativeEvent.contentOffset.x;
    const index = Math.round(x / DATE_SNAP);
    const clamped = Math.max(0, Math.min(index, days.length - 1));
    const next = days[clamped]?.date;
    if (next && next !== selectedDate) {
      skipNextSnap.current = true;
      onSelectDate(next);
    }
  };

  if (days.length === 0) return null;

  const sidePad = Math.max(12, (width - DATE_CELL_W) / 2);

  return (
    <View style={[styles.dateStripWrap, { width, height: DATE_STRIP_H }]}>
      <View style={styles.dateStripHeader}>
        <Ionicons name="calendar-outline" size={14} color={colors.statusMuted} />
        <Text style={styles.dateStripLabel}>Day</Text>
      </View>
      <FlatList
        ref={listRef}
        data={days}
        horizontal
        keyExtractor={(item) => item.date}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={DATE_SNAP}
        snapToAlignment="start"
        disableIntervalMomentum
        contentContainerStyle={{
          paddingHorizontal: sidePad,
          alignItems: "center",
        }}
        getItemLayout={(_, index) => ({
          length: DATE_SNAP,
          offset: DATE_SNAP * index,
          index,
        })}
        onMomentumScrollEnd={onMomentumEnd}
        onScrollToIndexFailed={() => {}}
        renderItem={({ item }) => {
          const selected = item.date === selectedDate;
          const isToday = item.date === todayStr;
          const d = parse(item.date, "yyyy-MM-dd", new Date());
          return (
            <TouchableOpacity
              onPress={() => onSelectDate(item.date)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={format(d, "EEEE, MMMM d")}
              style={[
                styles.dateCell,
                { width: DATE_CELL_W, marginRight: DATE_CELL_GAP },
                selected && styles.dateCellSelected,
              ]}
            >
              <Text
                style={[
                  styles.dateCellWeekday,
                  selected && styles.dateCellWeekdaySelected,
                ]}
              >
                {format(d, "EEE")}
              </Text>
              <Text
                style={[
                  styles.dateCellDay,
                  selected && styles.dateCellDaySelected,
                ]}
              >
                {format(d, "d")}
              </Text>
              {isToday ? (
                <View
                  style={[
                    styles.dateTodayDot,
                    selected && styles.dateTodayDotSelected,
                  ]}
                />
              ) : (
                <View style={styles.dateTodayDotPlaceholder} />
              )}
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

function DayCard({ date, log, onPatch, canEdit, cardWidth, cardHeight }) {
  const data = normalizeDayLog(log);
  const weather = data.weather;
  const bands = stripBands(weather, data);
  const { done, total } = completionCount(data);
  const unit = weather?.units === "imperial" ? "°F" : "°C";
  const innerWidth = Math.max(200, cardWidth - CARD_PAD * 2);
  const stripCellW =
    (innerWidth - STRIP_GAP * (STRIP_COLS - 1)) / STRIP_COLS;
  const [peakDraft, setPeakDraft] = useState(
    data.peakFlow != null ? String(data.peakFlow) : ""
  );
  const [saving, setSaving] = useState(false);
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherDraft, setOtherDraft] = useState("");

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

  const submitOther = async () => {
    const t = otherDraft.trim();
    if (!t) {
      setOtherOpen(false);
      return;
    }
    if (
      data.otherSymptoms.some((s) => s.toLowerCase() === t.toLowerCase()) ||
      SYMPTOM_CHIPS.some((c) => c.label.toLowerCase() === t.toLowerCase())
    ) {
      Alert.alert("Already logged", "That symptom is already on today’s list.");
      return;
    }
    await patch({ otherSymptoms: [...data.otherSymptoms, t] });
    setOtherDraft("");
    setOtherOpen(false);
  };

  const openOtherPopup = () => {
    if (!canEdit) return;
    if (Platform.OS === "ios" && Alert.prompt) {
      Alert.prompt(
        "Custom symptom",
        "Enter a symptom not in the list",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Add",
            onPress: async (text) => {
              const t = (text || "").trim();
              if (!t) return;
              if (
                data.otherSymptoms.some(
                  (s) => s.toLowerCase() === t.toLowerCase()
                ) ||
                SYMPTOM_CHIPS.some(
                  (c) => c.label.toLowerCase() === t.toLowerCase()
                )
              ) {
                Alert.alert(
                  "Already logged",
                  "That symptom is already on today’s list."
                );
                return;
              }
              await patch({ otherSymptoms: [...data.otherSymptoms, t] });
            },
          },
        ],
        "plain-text"
      );
      return;
    }
    setOtherDraft("");
    setOtherOpen(true);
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
    <View
      style={[
        styles.card,
        {
          width: cardWidth,
          height: cardHeight,
          padding: CARD_PAD,
        },
      ]}
    >
      <ScrollView
        style={styles.cardScroll}
        contentContainerStyle={{ paddingBottom: 12, width: innerWidth }}
        horizontal={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        directionalLockEnabled
        bounces
        alwaysBounceHorizontal={false}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        <Text style={styles.dateText}>
          {format(parse(date, "yyyy-MM-dd", new Date()), "EEEE, MMM d")}
        </Text>
        <Text style={styles.completionHint}>
          {done}/{total} logged
        </Text>

        {/* Warnings first */}
        {cautionReasons.length > 0 ? (
          <View
            style={[styles.banner, { width: innerWidth }]}
            accessibilityRole="alert"
          >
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
          <View style={[styles.banner, styles.bannerOk, { width: innerWidth }]}>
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

        {/* Status strip — wraps inside card width (no horizontal scroll) */}
        <View
          style={[styles.strip, { width: innerWidth }]}
          accessibilityLabel="Day status strip"
        >
          <StripCell
            width={stripCellW}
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
            width={stripCellW}
            icon="leaf-outline"
            label="AQI"
            value={weather?.category || "—"}
            band={weather ? bands.aqi : "muted"}
          />
          <StripCell
            width={stripCellW}
            icon="water-outline"
            label="Humidity"
            value={weather ? `${weather.humidity}%` : "—"}
            band={weather ? bands.humidity : "muted"}
          />
          <StripCell
            width={stripCellW}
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
            width={stripCellW}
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
            width={stripCellW}
            icon="speedometer-outline"
            label="Peak"
            value={data.peakFlow != null ? String(data.peakFlow) : "—"}
            band={data.peakFlow != null ? "good" : "muted"}
          />
          <StripCell
            width={stripCellW}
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

        <View style={[styles.sectionHeader, { width: innerWidth }]}>
          <Text style={styles.sectionTitleInline}>Symptoms</Text>
          {canEdit ? (
            <TouchableOpacity
              onPress={openOtherPopup}
              accessibilityLabel="Add custom symptom"
              style={styles.plusBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="add-circle" size={26} color={colors.sage} />
            </TouchableOpacity>
          ) : null}
        </View>
        <ChipScrollRow width={innerWidth}>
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
          {data.otherSymptoms.map((s) => (
            <Chip
              key={`other-${s}`}
              label={s}
              icon="create-outline"
              selected
              onPress={() => {}}
              onLongPress={() => canEdit && removeOther(s)}
              disabled={saving}
            />
          ))}
        </ChipScrollRow>
        {data.otherSymptoms.length > 0 ? (
          <Text style={styles.hint}>Long-press a custom symptom to remove</Text>
        ) : null}

        <Text style={styles.sectionTitle}>Triggers</Text>
        <ChipScrollRow width={innerWidth}>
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
        </ChipScrollRow>

        <Text style={styles.sectionTitle}>Medications</Text>
        <View style={[styles.rowBetween, { width: innerWidth }]}>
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

        <View style={[styles.controllerRow, { width: innerWidth }]}>
          <View style={styles.inlineLabel}>
            <Ionicons name="medical-outline" size={18} color={colors.brown} />
            <Text style={styles.rowLabel}>Controller</Text>
          </View>
          <View style={[styles.controllerChips, { width: innerWidth }]}>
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
        <View style={[styles.addRow, { width: innerWidth }]}>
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
        <View style={[styles.controllerChips, { width: innerWidth }]}>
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

      <Modal
        visible={otherOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setOtherOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setOtherOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Custom symptom</Text>
            <TextInput
              autoFocus
              value={otherDraft}
              onChangeText={setOtherDraft}
              placeholder="Type a symptom"
              placeholderTextColor={colors.statusMuted}
              style={styles.modalInput}
              onSubmitEditing={submitOther}
              returnKeyType="done"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setOtherOpen(false)}
                style={styles.modalBtn}
              >
                <Text style={styles.modalBtnCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitOther} style={styles.modalBtn}>
                <Text style={styles.modalBtnAdd}>Add</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export default function CalendarView({ selectedDate }) {
  const [user, setUser] = useState(null);
  const [logs, setLogs] = useState({});
  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeDate, setActiveDate] = useState(
    selectedDate || format(new Date(), "yyyy-MM-dd")
  );
  const [viewport, setViewport] = useState({ width: 0, height: 0 });

  const pageWidth = Math.max(
    280,
    viewport.width || Dimensions.get("window").width - 40
  );
  const cardWidth = Math.max(240, pageWidth - DAY_GAP);
  const cardAreaH = Math.max(
    280,
    (viewport.height || 400) - DATE_STRIP_H - CARD_VERT_INSET * 2
  );
  const cardHeight = cardAreaH;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setUser);
    return unsub;
  }, []);

  useEffect(() => {
    if (selectedDate) setActiveDate(selectedDate);
  }, [selectedDate]);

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

      const prefer = selectedDate || format(centerDate, "yyyy-MM-dd");
      const found = list.find((d) => d.date === prefer);
      setActiveDate(found ? found.date : list[list.length - 1]?.date || prefer);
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

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.sage} />
      </View>
    );
  }

  const activeLog = logs[activeDate] || {};

  return (
    <View
      style={styles.container}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (
          width > 0 &&
          height > 0 &&
          (width !== viewport.width || height !== viewport.height)
        ) {
          setViewport({ width, height });
        }
      }}
    >
      {viewport.width > 0 ? (
        <>
          <DateStrip
            days={days}
            selectedDate={activeDate}
            onSelectDate={setActiveDate}
            width={pageWidth}
          />
          <View
            style={[
              styles.cardShell,
              {
                width: pageWidth,
                height: cardAreaH + CARD_VERT_INSET * 2,
                paddingVertical: CARD_VERT_INSET,
                paddingHorizontal: DAY_GAP / 2,
              },
            ]}
          >
            <DayCard
              key={activeDate}
              date={activeDate}
              log={activeLog}
              onPatch={patchLog}
              canEdit
              cardWidth={cardWidth}
              cardHeight={cardHeight}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.beige,
    alignItems: "center",
    width: "100%",
    overflow: "visible",
  },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.beige,
  },
  dateStripWrap: {
    justifyContent: "flex-start",
  },
  dateStripHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: DAY_GAP / 2,
    marginBottom: 6,
  },
  dateStripLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.statusMuted,
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
  dateCell: {
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.chipBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
  },
  dateCellSelected: {
    backgroundColor: colors.white,
    borderColor: colors.sage,
    borderWidth: 1.5,
  },
  dateCellWeekday: {
    fontSize: 11,
    color: colors.statusMuted,
    fontWeight: "600",
  },
  dateCellWeekdaySelected: {
    color: colors.brown,
  },
  dateCellDay: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.black,
    marginTop: 1,
  },
  dateCellDaySelected: {
    color: colors.black,
  },
  dateTodayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.sage,
    marginTop: 3,
  },
  dateTodayDotSelected: {
    backgroundColor: colors.statusGood,
  },
  dateTodayDotPlaceholder: {
    width: 5,
    height: 5,
    marginTop: 3,
  },
  cardShell: {
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    // Keep radius visible; clip only inner scroll content
    overflow: "hidden",
  },
  cardScroll: {
    flex: 1,
  },
  dateText: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.black,
    textAlign: "center",
  },
  completionHint: {
    textAlign: "center",
    color: colors.statusMuted,
    fontSize: 12,
    marginTop: 4,
    marginBottom: 10,
  },
  strip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: STRIP_GAP,
    marginBottom: 8,
  },
  stripCell: {
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 10,
    backgroundColor: colors.chipBg,
  },
  stripLabel: {
    fontSize: 9,
    marginTop: 4,
    textTransform: "uppercase",
    letterSpacing: 0.2,
  },
  stripValue: {
    fontSize: 11,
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
    flexShrink: 1,
    color: colors.brown,
    fontSize: 13,
    fontWeight: "600",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    marginBottom: 8,
  },
  sectionTitle: {
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 8,
    color: colors.black,
    fontSize: 15,
  },
  sectionTitleInline: {
    fontWeight: "700",
    color: colors.black,
    fontSize: 15,
  },
  plusBtn: {
    minWidth: 44,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  chipScroll: {
    marginBottom: 4,
  },
  chipScrollContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingRight: 8,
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
  controllerChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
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
    flexShrink: 1,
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
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 14,
    padding: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.black,
    marginBottom: 12,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: colors.brown,
    borderRadius: 10,
    padding: 12,
    color: colors.black,
    minHeight: 44,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 16,
    marginTop: 14,
  },
  modalBtn: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  modalBtnCancel: {
    color: colors.statusMuted,
    fontSize: 16,
  },
  modalBtnAdd: {
    color: colors.statusGood,
    fontWeight: "700",
    fontSize: 16,
  },
});
