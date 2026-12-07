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
  InputAccessoryView,
  Keyboard,
  KeyboardAvoidingView,
} from "react-native";
import { format, addDays } from "date-fns";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { colors } from "../styles/theme";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import AirDetailSheet from "./AirDetailSheet";
import {
  SYMPTOM_CHIPS,
  TRIGGER_CHIPS,
  CONTROLLER_OPTIONS,
  normalizeDayLog,
  serializeDayLog,
  stripBands,
  completionCount,
  aqiStripChrome,
  aqiStripLabel,
  aqiStripValue,
  normalizeUserProfile,
  orderTriggerChips,
  orderSymptomChips,
  splitTriggers,
  localTodayKey,
  parseLocalDay,
  medsStripSummary,
  peakZone,
  peakZoneColor,
} from "../utils/trackLog";

const SF_DEFAULT = { lat: 37.7749, lon: -122.4194 };

const CARD_PAD = 0; // iOS inset groups handle their own padding
const STRIP_GAP = 0;
/** Side inset so day column breathes on system gray canvas. */
const DAY_GAP = 16;
/** Vertical inset so top/bottom stay fully visible. */
const CARD_VERT_INSET = 4;
/** Date header above the day card (swipe + arrow notches). */
const DATE_WIDGET_H = 52;
/** Gap between date header and main day surface. */
const DATE_TO_CARD_GAP = 12;
/** System-native inset group radii. */
const RADIUS_CARD = 10;
const RADIUS_CONTROL = 10;
const RADIUS_CHIP = 8;
const BORDER_CREAM = colors.separator || "#C6C6C8";
/** Symmetric L/R slots for date chevrons (empty when no prior/next day). */
const DATE_ARROW_SLOT = 36;
/** iOS number-pad has no Return key — Done lives on this accessory. */
const PEAK_FLOW_ACCESSORY_ID = "breathe-peak-flow-done";

// Local demo: phone on same Wi‑Fi must hit the Mac LAN IP (not localhost).
// Release / non-dev builds use HTTPS. LAN override only in __DEV__.
const WEATHER_API_BASE = __DEV__
  ? "http://192.168.1.129:3000"
  : "https://breathe-9l3w.onrender.com";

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

async function resolveDeviceLocation() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") {
    return { ok: false, reason: "location_denied" };
  }
  let location = await Location.getLastKnownPositionAsync();
  if (!location) {
    location = await Location.getCurrentPositionAsync({});
  }
  if (!location?.coords) {
    return { ok: false, reason: "location_denied" };
  }
  const lat = location.coords.latitude;
  const lon = location.coords.longitude;
  let units = "metric";
  try {
    const geo = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon });
    const countryCode = geo[0]?.isoCountryCode || geo[0]?.country;
    if (countryCode === "US" || countryCode === "United States") {
      units = "imperial";
    }
  } catch {
    // keep metric
  }
  return { ok: true, lat, lon, units, locationSource: "gps" };
}

/** Monochrome ink for Status/Meds/Night — AQI uses its own chrome. */
function bandColor(band) {
  if (band === "flare") return colors.black;
  if (band === "caution") return colors.brown;
  if (band === "good") return colors.brown;
  return colors.statusMuted;
}

function hexWithAlpha(hex, alpha) {
  if (!hex || typeof hex !== "string" || !hex.startsWith("#")) return hex;
  const raw = hex.length === 9 ? hex.slice(0, 7) : hex;
  if (raw.length !== 7) return hex;
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, "0");
  return `${raw}${a}`;
}

/**
 * System-native inset list row (iOS Settings-style).
 * Full-width: icon + label left, value right — no 4-up squeeze / truncation.
 */
function StripCell({
  icon,
  label,
  value,
  band,
  accentColor,
  valueColor,
  iconColor,
  backgroundColor,
  accessibilityLabel,
  onPress,
  hero,
  showSeparator,
}) {
  const fallback = bandColor(band);
  const ink = iconColor || accentColor || fallback;
  const textColor = valueColor || (hero ? ink : colors.black);
  const Wrapper = onPress ? Pressable : View;
  const fill = backgroundColor || colors.white;
  return (
    <Wrapper
      style={[
        styles.stripRow,
        hero && styles.stripRowHero,
        { backgroundColor: fill },
        showSeparator && styles.stripRowSeparator,
      ]}
      accessibilityRole={onPress ? "button" : "summary"}
      accessibilityLabel={accessibilityLabel || `${label} ${value}`}
      onPress={onPress}
    >
      <View
        style={[
          styles.stripIconWell,
          hero && accentColor
            ? { backgroundColor: hexWithAlpha(accentColor, 0.22) }
            : null,
        ]}
      >
        <Ionicons name={icon} size={20} color={ink} />
      </View>
      <Text style={styles.stripLabel}>{label}</Text>
      <Text style={[styles.stripValue, { color: textColor }]}>{value}</Text>
      {onPress ? (
        <Ionicons
          name="chevron-forward"
          size={16}
          color={colors.statusMuted}
          style={styles.stripChevron}
        />
      ) : (
        <View style={styles.stripChevronSpacer} />
      )}
    </Wrapper>
  );
}

function WeatherStatusBanner({
  weather,
  weatherMeta,
  cautionReasons,
  width,
  onRetry,
  onUseDefault,
}) {
  if (cautionReasons.length > 0) {
    return (
      <View style={[styles.banner, { width }]} accessibilityRole="alert">
        <Ionicons name="warning-outline" size={18} color={colors.statusCaution} />
        <Text style={styles.bannerText}>
          Watch for: {cautionReasons.join(" · ")}
        </Text>
      </View>
    );
  }

  if (weather) {
    if (weatherMeta?.status === "default_location" || weather?.locationSource === "default_sf") {
      return (
        <View style={[styles.banner, { width }]} accessibilityRole="summary">
          <Ionicons name="location-outline" size={18} color={colors.statusCaution} />
          <View style={{ flex: 1 }}>
            <Text style={styles.bannerText}>
              Using San Francisco as a default location — enable location for your local air.
            </Text>
            {onRetry ? (
              <Pressable onPress={onRetry} style={styles.bannerAction} hitSlop={8}>
                <Text style={styles.bannerActionText}>Retry with location</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      );
    }
    // Drop green “steady” banner — strip Status/AQI already cover “am I OK?”
    return null;
  }

  if (weatherMeta?.status === "location_denied") {
    return (
      <View style={[styles.banner, { width }]} accessibilityRole="alert">
        <Ionicons name="location-outline" size={18} color={colors.statusCaution} />
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerText}>
            Location permission is off — air/weather needs your location.
          </Text>
          <View style={styles.bannerActions}>
            {onRetry ? (
              <Pressable onPress={onRetry} style={styles.bannerAction} hitSlop={8}>
                <Text style={styles.bannerActionText}>Retry</Text>
              </Pressable>
            ) : null}
            {onUseDefault ? (
              <Pressable onPress={onUseDefault} style={styles.bannerAction} hitSlop={8}>
                <Text style={styles.bannerActionText}>Use SF default</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  if (weatherMeta?.status === "error") {
    return (
      <View style={[styles.banner, { width }]} accessibilityRole="alert">
        <Ionicons name="cloud-offline-outline" size={18} color={colors.statusCaution} />
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerText}>Couldn’t load air/weather.</Text>
          {onRetry ? (
            <Pressable onPress={onRetry} style={styles.bannerAction} hitSlop={8}>
              <Text style={styles.bannerActionText}>Retry</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  return null;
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
          color={selected ? colors.black : colors.brown}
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
      showsVerticalScrollIndicator={false}
      // iOS rubber-band on this axis only; card blank area stays fixed
      bounces
      alwaysBounceHorizontal
      alwaysBounceVertical={false}
      overScrollMode="always"
      directionalLockEnabled
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.chipScrollContent}
      style={[styles.chipScroll, { width }]}
    >
      {children}
    </ScrollView>
  );
}

/**
 * Date header (same width as day card) — swipe or arrow notches change day.
 * Completion cue lives here so the card isn’t triple-stacked with status.
 */
function DateLabelPager({ days, selectedDate, onSelectDate, width, logs }) {
  const listRef = useRef(null);
  const skipSync = useRef(false);
  const selectedIndex = Math.max(
    0,
    days.findIndex((d) => d.date === selectedDate)
  );
  const pageWidth = Math.max(0, width - DATE_ARROW_SLOT * 2);
  const canPrev = selectedIndex > 0;
  const canNext = selectedIndex >= 0 && selectedIndex < days.length - 1;

  /** Horizontal day change only — kill any residual vertical offset/bounce. */
  const lockDateScrollY = useCallback((e) => {
    const offset = e?.nativeEvent?.contentOffset;
    if (!offset) return;
    const { x, y } = offset;
    if (typeof y === "number" && Math.abs(y) > 0.1) {
      const responder = listRef.current?.getScrollResponder?.();
      if (responder?.scrollTo) {
        responder.scrollTo({
          x: typeof x === "number" ? x : 0,
          y: 0,
          animated: false,
        });
      }
    }
  }, []);

  useEffect(() => {
    if (!listRef.current || days.length === 0 || pageWidth <= 0) return;
    if (skipSync.current) {
      skipSync.current = false;
      return;
    }
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({
        offset: selectedIndex * pageWidth,
        animated: false,
      });
    });
  }, [days.length, pageWidth, selectedIndex]);

  if (days.length === 0 || width <= 0 || pageWidth <= 0) return null;

  const goToIndex = (index) => {
    const clamped = Math.max(0, Math.min(index, days.length - 1));
    const next = days[clamped]?.date;
    if (!next || next === selectedDate) return;
    skipSync.current = true;
    listRef.current?.scrollToOffset({
      offset: clamped * pageWidth,
      animated: true,
    });
    onSelectDate(next);
  };

  return (
    <View
      style={[styles.dateWidget, { width, height: DATE_WIDGET_H }]}
      accessibilityRole="adjustable"
      accessibilityLabel="Selected day"
      accessibilityHint="Swipe or use arrows to change day"
      // Fixed header chrome — never a vertical scroll surface
      collapsable={false}
    >
      <View style={styles.dateArrowSlot}>
        {canPrev ? (
          <Pressable
            onPress={() => goToIndex(selectedIndex - 1)}
            style={styles.dateArrowHit}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Previous day"
          >
            <Ionicons name="chevron-back" size={14} color={colors.statusMuted} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        ref={listRef}
        style={[styles.datePagerList, { width: pageWidth, height: DATE_WIDGET_H }]}
        contentContainerStyle={styles.datePagerContent}
        data={days}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        // Horizontal day change only — no vertical rubber-band
        bounces
        alwaysBounceHorizontal
        alwaysBounceVertical={false}
        overScrollMode="never"
        directionalLockEnabled
        nestedScrollEnabled={false}
        scrollEventThrottle={16}
        onScroll={lockDateScrollY}
        onScrollEndDrag={lockDateScrollY}
        onMomentumScrollEnd={(e) => {
          lockDateScrollY(e);
          const index = Math.round(
            e.nativeEvent.contentOffset.x / pageWidth
          );
          const clamped = Math.max(0, Math.min(index, days.length - 1));
          const next = days[clamped]?.date;
          if (next && next !== selectedDate) {
            skipSync.current = true;
            onSelectDate(next);
          }
        }}
        keyExtractor={(item) => item.date}
        decelerationRate="fast"
        getItemLayout={(_, index) => ({
          length: pageWidth,
          offset: pageWidth * index,
          index,
        })}
        onScrollToIndexFailed={() => {}}
        renderItem={({ item }) => {
          const d = parseLocalDay(item.date);
          const { done, total } = completionCount(
            normalizeDayLog(logs?.[item.date] || {})
          );
          return (
            <View
              style={[styles.dateWidgetPage, { width: pageWidth }]}
              collapsable={false}
            >
              <Text style={styles.dateWidgetText} numberOfLines={1}>
                {format(d, "EEE, MMM d")}
              </Text>
              <Text style={styles.dateWidgetMeta} numberOfLines={1}>
                {`${done}/${total}`}
              </Text>
            </View>
          );
        }}
      />

      <View style={styles.dateArrowSlot}>
        {canNext ? (
          <Pressable
            onPress={() => goToIndex(selectedIndex + 1)}
            style={styles.dateArrowHit}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Next day"
          >
            <Ionicons
              name="chevron-forward"
              size={14}
              color={colors.statusMuted}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function DayCard({
  date,
  log,
  onPatch,
  canEdit,
  isPastLocked,
  onRequestUnlock,
  cardWidth,
  cardHeight,
  weatherMeta,
  onRetryWeather,
  onUseDefaultLocation,
  triggerChips = TRIGGER_CHIPS,
  symptomChips = SYMPTOM_CHIPS,
  meds = {},
  peakPersonalBest = null,
}) {
  const navigation = useNavigation();
  const data = normalizeDayLog(log);
  const weather = data.weather;
  const bands = stripBands(weather, data);
  const unit = weather?.units === "imperial" ? "°F" : "°C";
  // Prefer measured scroll viewport width (inset groups are full content width)
  const SECTION_INSET = 16;
  const [contentWidth, setContentWidth] = useState(() =>
    Math.max(200, cardWidth - SECTION_INSET * 2)
  );
  useEffect(() => {
    setContentWidth(Math.max(200, cardWidth - SECTION_INSET * 2));
  }, [cardWidth]);
  const innerWidth = contentWidth;
  const cautionReasons = bands.reasons || [];
  const { chipIds: selectedTriggerChips, custom: customTriggers } =
    splitTriggers(data.triggers);
  const aqiChrome = weather ? aqiStripChrome(weather, colors) : null;
  const zoneInfo = peakZone(data.peakFlow, peakPersonalBest);
  const hasMoreData =
    selectedTriggerChips.length > 0 ||
    customTriggers.length > 0 ||
    data.peakFlow != null;
  const [moreOpen, setMoreOpen] = useState(hasMoreData);
  const [peakDraft, setPeakDraft] = useState(
    data.peakFlow != null ? String(data.peakFlow) : ""
  );
  const [saving, setSaving] = useState(false);
  /** null | "symptom" | "trigger" */
  const [customKind, setCustomKind] = useState(null);
  const [otherDraft, setOtherDraft] = useState("");
  const [airOpen, setAirOpen] = useState(false);
  // Only enable vertical scroll when content overflows — blank whitespace stays fixed
  const scrollViewportH = useRef(0);
  const scrollContentH = useRef(0);
  const cardScrollRef = useRef(null);
  const [canScrollY, setCanScrollY] = useState(false);

  const recomputeScrollLock = useCallback(() => {
    const overflow = scrollContentH.current > scrollViewportH.current + 1;
    setCanScrollY((prev) => (prev === overflow ? prev : overflow));
  }, []);

  /** Kill residual sub-pixel horizontal drift on the vertical card scroller. */
  const lockCardScrollX = useCallback((e) => {
    const offset = e?.nativeEvent?.contentOffset;
    if (!offset) return;
    const { x, y } = offset;
    if (typeof x === "number" && Math.abs(x) > 0.1) {
      cardScrollRef.current?.scrollTo({ x: 0, y: y || 0, animated: false });
    }
  }, []);

  useEffect(() => {
    setPeakDraft(data.peakFlow != null ? String(data.peakFlow) : "");
  }, [date, data.peakFlow]);

  useEffect(() => {
    // Re-lock when day changes (content height may shrink)
    scrollContentH.current = 0;
    setCanScrollY(false);
    setMoreOpen(
      selectedTriggerChips.length > 0 ||
        customTriggers.length > 0 ||
        data.peakFlow != null
    );
    // Only reset collapse on day change — not while editing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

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
    const next = new Set(data.triggers);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    await patch({ triggers: [...next] });
  };

  const addCustomSymptom = async (text) => {
    const t = (text || "").trim();
    if (!t) return;
    if (
      data.otherSymptoms.some((s) => s.toLowerCase() === t.toLowerCase()) ||
      SYMPTOM_CHIPS.some((c) => c.label.toLowerCase() === t.toLowerCase())
    ) {
      Alert.alert("Already logged", "That symptom is already on today’s list.");
      return;
    }
    await patch({ otherSymptoms: [...data.otherSymptoms, t] });
  };

  const addCustomTrigger = async (text) => {
    const t = (text || "").trim();
    if (!t) return;
    const lower = t.toLowerCase();
    const chipMatch = TRIGGER_CHIPS.find(
      (c) => c.id === lower || c.label.toLowerCase() === lower
    );
    if (chipMatch) {
      if (!data.triggers.includes(chipMatch.id)) {
        await patch({ triggers: [...data.triggers, chipMatch.id] });
      } else {
        Alert.alert("Already logged", "That trigger is already on today’s list.");
      }
      return;
    }
    if (customTriggers.some((s) => s.toLowerCase() === lower)) {
      Alert.alert("Already logged", "That trigger is already on today’s list.");
      return;
    }
    await patch({ triggers: [...data.triggers, t] });
  };

  const submitCustom = async () => {
    const t = otherDraft.trim();
    if (!t) {
      setCustomKind(null);
      return;
    }
    if (customKind === "trigger") await addCustomTrigger(t);
    else await addCustomSymptom(t);
    setOtherDraft("");
    setCustomKind(null);
  };

  const openCustomPopup = (kind) => {
    if (!canEdit) return;
    const title = kind === "trigger" ? "Custom trigger" : "Custom symptom";
    const message =
      kind === "trigger"
        ? "Enter a trigger not in the list"
        : "Enter a symptom not in the list";
    if (Platform.OS === "ios" && Alert.prompt) {
      Alert.prompt(
        title,
        message,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Add",
            onPress: async (text) => {
              if (kind === "trigger") await addCustomTrigger(text);
              else await addCustomSymptom(text);
            },
          },
        ],
        "plain-text"
      );
      return;
    }
    setOtherDraft("");
    setCustomKind(kind);
  };

  const removeOther = async (text) => {
    await patch({
      otherSymptoms: data.otherSymptoms.filter((s) => s !== text),
    });
  };

  const removeCustomTrigger = async (text) => {
    await patch({
      triggers: data.triggers.filter((t) => t !== text),
    });
  };

  const peakCommitLock = useRef(false);
  const commitPeak = async () => {
    if (peakCommitLock.current) return;
    peakCommitLock.current = true;
    try {
      const trimmed = peakDraft.trim();
      if (!trimmed) {
        if (data.peakFlow != null) await patch({ peakFlow: null });
        return;
      }
      const n = Number(trimmed);
      if (!Number.isFinite(n) || n <= 0) {
        Alert.alert("Peak flow", "Enter a positive number, or clear the field.");
        return;
      }
      const rounded = Math.round(n);
      if (data.peakFlow === rounded) return;
      await patch({ peakFlow: rounded });
    } finally {
      setTimeout(() => {
        peakCommitLock.current = false;
      }, 250);
    }
  };
  const finishPeakEditing = () => {
    Keyboard.dismiss();
    commitPeak();
  };

  const medsSummary = medsStripSummary(data, meds);
  const aqiScaleHint = aqiStripLabel(weather);
  const airFooterParts = [];
  if (weather != null && weather.temp != null) {
    airFooterParts.push(`${Math.round(weather.temp)}${unit}`);
  }
  if (weather != null && weather.humidity != null) {
    airFooterParts.push(`${weather.humidity}% RH`);
  }
  const showPlanLink =
    bands.overall === "caution" || bands.overall === "flare";
  const hasSymptoms =
    data.symptomChips.length > 0 || data.otherSymptoms.length > 0;

  const setRescue = async (nextUses) => {
    const n = Math.max(0, Math.floor(Number(nextUses) || 0));
    await patch({ rescueUses: n, rescueLogged: true });
  };

  return (
    <View
      style={[
        styles.card,
        {
          width: cardWidth,
          height: cardHeight,
        },
      ]}
      // Card shell does not pan — only nested, axis-locked scrollers move
      collapsable={false}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "android" ? 12 : 0}
      >
      <ScrollView
        ref={cardScrollRef}
        style={styles.cardScroll}
        contentContainerStyle={styles.cardScrollContent}
        horizontal={false}
        scrollEnabled={canScrollY}
        // Light iOS overscroll only when content actually overflows
        bounces={canScrollY}
        alwaysBounceVertical={false}
        alwaysBounceHorizontal={false}
        overScrollMode={canScrollY ? "auto" : "never"}
        directionalLockEnabled
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        // Nested chip rows scroll horizontally; parent must not pick up X
        nestedScrollEnabled
        scrollEventThrottle={16}
        onScroll={lockCardScrollX}
        onScrollEndDrag={lockCardScrollX}
        onMomentumScrollEnd={lockCardScrollX}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          scrollViewportH.current = height;
          if (width > 0) {
            setContentWidth((prev) =>
              Math.abs(prev - width) > 0.5 ? width : prev
            );
          }
          recomputeScrollLock();
        }}
        onContentSizeChange={(_, h) => {
          scrollContentH.current = h;
          recomputeScrollLock();
        }}
      >
        <View style={styles.cardScrollInner}>
        {isPastLocked ? (
          <View style={[styles.lockBanner, { width: innerWidth }]}>
            <Text style={styles.lockBannerText}>
              Past day is locked — view only until you unlock.
            </Text>
            <Pressable
              onPress={onRequestUnlock}
              style={styles.lockBannerAction}
              accessibilityRole="button"
              accessibilityLabel="Edit this day"
            >
              <Text style={styles.lockBannerActionText}>Edit this day</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Banner only for caution / location / errors — not green “steady” */}
        <WeatherStatusBanner
          weather={weather}
          weatherMeta={weatherMeta}
          cautionReasons={cautionReasons}
          width={innerWidth}
          onRetry={onRetryWeather}
          onUseDefault={onUseDefaultLocation}
        />

        {showPlanLink ? (
          <Pressable
            style={[styles.planLink, { width: innerWidth }]}
            onPress={() =>
              navigation.navigate("ActionPlan", {
                focusZone: bands.overall === "flare" ? "Red" : "Yellow",
              })
            }
            accessibilityRole="link"
            accessibilityLabel="View my action plan"
          >
            <Text style={styles.planLinkText}>View my action plan</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.brown} />
          </Pressable>
        ) : null}

        {/* Status group — full-width native rows (readable; shape free) */}
        <View
          style={[styles.stripGroup, { width: innerWidth }]}
          accessibilityLabel="Day status"
        >
          {aqiChrome?.accent ? (
            <View
              style={[
                styles.airAccentBar,
                { backgroundColor: aqiChrome.accent },
              ]}
            />
          ) : null}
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
            showSeparator
          />
          <StripCell
            icon="leaf-outline"
            label="AQI"
            value={aqiStripValue(weather)}
            band={weather ? bands.aqi : "muted"}
            hero
            backgroundColor={aqiChrome?.background || colors.white}
            iconColor={aqiChrome?.icon}
            valueColor={aqiChrome?.value}
            accentColor={aqiChrome?.accent}
            accessibilityLabel={`Air quality ${aqiStripValue(weather)}${
              aqiScaleHint ? `, ${aqiScaleHint}` : ""
            }. Opens air detail.`}
            onPress={() => setAirOpen(true)}
            showSeparator
          />
          <StripCell
            icon="medkit-outline"
            label="Meds"
            value={medsSummary}
            band={
              data.controllerTaken === "missed" || data.rescueUses >= 3
                ? "caution"
                : data.controllerTaken ||
                    (data.rescueLogged && data.rescueUses > 0)
                  ? "good"
                  : data.rescueLogged
                    ? "good"
                    : "muted"
            }
            showSeparator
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

        {airFooterParts.length > 0 ? (
          <Pressable onPress={() => setAirOpen(true)}>
            <Text style={[styles.airFooter, { width: innerWidth }]}>
              {airFooterParts.join(" · ")} · Air
            </Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => setAirOpen(true)}>
            <Text style={[styles.airFooter, { width: innerWidth }]}>
              Tap AQI for air detail
            </Text>
          </Pressable>
        )}

        <View style={[styles.sectionHeader, { width: innerWidth }]}>
          <Text style={styles.sectionTitleInline}>Symptoms</Text>
          {canEdit ? (
            <TouchableOpacity
              onPress={() => openCustomPopup("symptom")}
              accessibilityLabel="Add custom symptom"
              style={styles.plusBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name="add-circle"
                size={26}
                color={aqiChrome?.accent || colors.black}
              />
            </TouchableOpacity>
          ) : null}
        </View>
        <ChipScrollRow width={innerWidth}>
          {symptomChips.map((c) => (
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
        {!hasSymptoms && canEdit ? (
          <Text style={styles.hint}>
            Tap a chip if you had symptoms — leave blank if none.
          </Text>
        ) : null}
        {data.otherSymptoms.length > 0 ? (
          <Text style={styles.hint}>Long-press a custom symptom to remove</Text>
        ) : null}

        <Text style={styles.sectionTitle}>Medications</Text>
        <View style={[styles.rowBetween, { width: innerWidth }]}>
          <View style={styles.inlineLabel}>
            <Ionicons name="flash-outline" size={18} color={colors.brown} />
            <Text style={styles.rowLabel}>
              {meds.rescueName?.trim() || "Rescue uses"}
            </Text>
          </View>
          <View style={styles.stepper}>
            <TouchableOpacity
              disabled={!canEdit || saving || (!data.rescueLogged && data.rescueUses <= 0)}
              onPress={() =>
                setRescue(Math.max(0, (data.rescueLogged ? data.rescueUses : 0) - 1))
              }
              style={styles.stepBtn}
              accessibilityLabel="Decrease rescue uses"
            >
              <Ionicons name="remove" size={20} color={colors.black} />
            </TouchableOpacity>
            <Text
              style={[
                styles.stepValue,
                !data.rescueLogged && styles.stepValueUnset,
              ]}
            >
              {data.rescueLogged ? String(data.rescueUses) : "—"}
            </Text>
            <TouchableOpacity
              disabled={!canEdit || saving}
              onPress={() =>
                setRescue((data.rescueLogged ? data.rescueUses : 0) + 1)
              }
              style={styles.stepBtn}
              accessibilityLabel="Increase rescue uses"
            >
              <Ionicons name="add" size={20} color={colors.black} />
            </TouchableOpacity>
          </View>
        </View>
        {canEdit ? (
          <Pressable
            onPress={() => setRescue(0)}
            style={styles.noneRescueBtn}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Log zero rescue uses"
          >
            <Text
              style={[
                styles.noneRescueText,
                data.rescueLogged && data.rescueUses === 0 && styles.noneRescueActive,
              ]}
            >
              {data.rescueLogged && data.rescueUses === 0
                ? "Logged none (0)"
                : "I needed none"}
            </Text>
          </Pressable>
        ) : null}
        {!data.rescueLogged ? (
          <Text style={styles.hint}>
            Rescue stays incomplete until you log a count or “none.”
          </Text>
        ) : null}

        <View style={[styles.controllerRow, { width: innerWidth }]}>
          <View style={styles.inlineLabel}>
            <Ionicons name="medical-outline" size={18} color={colors.brown} />
            <Text style={styles.rowLabel}>
              {meds.controllerName?.trim() || "Controller"}
            </Text>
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

        <TouchableOpacity
          style={[styles.moreToggle, { width: innerWidth }]}
          onPress={() => setMoreOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: moreOpen }}
          accessibilityLabel={
            moreOpen ? "Hide triggers and peak flow" : "More for today"
          }
        >
          <Text style={styles.moreToggleText}>More for today</Text>
          <Ionicons
            name={moreOpen ? "chevron-up" : "chevron-down"}
            size={18}
            color={colors.brown}
          />
        </TouchableOpacity>

        {moreOpen ? (
          <>
            <View style={[styles.sectionHeader, { width: innerWidth }]}>
              <Text style={styles.sectionTitleInline}>Triggers</Text>
              {canEdit ? (
                <TouchableOpacity
                  onPress={() => openCustomPopup("trigger")}
                  accessibilityLabel="Add custom trigger"
                  style={styles.plusBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name="add-circle"
                    size={26}
                    color={aqiChrome?.accent || colors.black}
                  />
                </TouchableOpacity>
              ) : null}
            </View>
            <ChipScrollRow width={innerWidth}>
              {triggerChips.map((c) => (
                <Chip
                  key={c.id}
                  label={c.label}
                  icon={c.icon}
                  selected={selectedTriggerChips.includes(c.id)}
                  onPress={() => canEdit && toggleTrigger(c.id)}
                  disabled={!canEdit || saving}
                />
              ))}
              {customTriggers.map((s) => (
                <Chip
                  key={`trig-custom-${s}`}
                  label={s}
                  icon="create-outline"
                  selected
                  onPress={() => {}}
                  onLongPress={() => canEdit && removeCustomTrigger(s)}
                  disabled={saving}
                />
              ))}
            </ChipScrollRow>
            {customTriggers.length > 0 ? (
              <Text style={styles.hint}>
                Long-press a custom trigger to remove
              </Text>
            ) : null}

            <Text style={styles.sectionTitle}>Peak flow</Text>
            <View style={styles.peakRow}>
              <TextInput
                value={peakDraft}
                onChangeText={(t) => setPeakDraft(t.replace(/[^\d]/g, ""))}
                placeholder="e.g. 420"
                placeholderTextColor={colors.statusMuted}
                keyboardType="number-pad"
                returnKeyType="done"
                blurOnSubmit
                enablesReturnKeyAutomatically
                inputAccessoryViewID={
                  Platform.OS === "ios" ? PEAK_FLOW_ACCESSORY_ID : undefined
                }
                editable={canEdit}
                style={[styles.input, styles.peakInput]}
                onSubmitEditing={finishPeakEditing}
                onBlur={commitPeak}
                accessibilityLabel="Peak flow"
              />
              {Platform.OS === "android" && canEdit ? (
                <TouchableOpacity
                  onPress={finishPeakEditing}
                  style={styles.peakSaveBtn}
                  accessibilityLabel="Save peak flow"
                >
                  <Text style={styles.peakSaveText}>Save</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {Platform.OS === "ios" ? (
              <InputAccessoryView nativeID={PEAK_FLOW_ACCESSORY_ID}>
                <View style={styles.keyboardAccessory}>
                  <View style={{ flex: 1 }} />
                  <TouchableOpacity
                    onPress={finishPeakEditing}
                    accessibilityRole="button"
                    accessibilityLabel="Done"
                    hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
                    style={styles.keyboardAccessoryBtn}
                  >
                    <Text style={styles.keyboardAccessoryDone}>Done</Text>
                  </TouchableOpacity>
                </View>
              </InputAccessoryView>
            ) : null}
            {zoneInfo ? (
              <View style={styles.zoneRow}>
                <View
                  style={[
                    styles.zonePill,
                    {
                      backgroundColor: hexWithAlpha(
                        peakZoneColor(zoneInfo.zone, colors),
                        0.18
                      ),
                      borderColor: peakZoneColor(zoneInfo.zone, colors),
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.zonePillText,
                      { color: peakZoneColor(zoneInfo.zone, colors) },
                    ]}
                  >
                    {`${zoneInfo.zone} · ${zoneInfo.pct}% of best`}
                  </Text>
                </View>
              </View>
            ) : peakPersonalBest == null ? (
              <Text style={styles.hint}>
                Add personal best in Account to see Green / Yellow / Red zones.
              </Text>
            ) : (
              <Text style={styles.hint}>
                Zones use your personal best; follow your written action plan.
              </Text>
            )}
            {zoneInfo ? (
              <Text style={styles.hint}>
                Zones use your personal best; follow your written action plan.
              </Text>
            ) : null}
          </>
        ) : null}

        {saving ? (
          <ActivityIndicator
            style={{ marginTop: 12 }}
            color={aqiChrome?.accent || colors.black}
            size="small"
          />
        ) : null}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      <AirDetailSheet
        visible={airOpen}
        onClose={() => setAirOpen(false)}
        weather={weather}
        weatherMeta={weatherMeta}
      />

      <Modal
        visible={customKind != null}
        transparent
        animationType="fade"
        onRequestClose={() => setCustomKind(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setCustomKind(null)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>
              {customKind === "trigger" ? "Custom trigger" : "Custom symptom"}
            </Text>
            <TextInput
              autoFocus
              value={otherDraft}
              onChangeText={setOtherDraft}
              placeholder={
                customKind === "trigger" ? "Type a trigger" : "Type a symptom"
              }
              placeholderTextColor={colors.statusMuted}
              style={styles.modalInput}
              onSubmitEditing={submitCustom}
              returnKeyType="done"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setCustomKind(null)}
                style={styles.modalBtn}
              >
                <Text style={styles.modalBtnCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={submitCustom} style={styles.modalBtn}>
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
  const [activeDate, setActiveDate] = useState(() => {
    const today = localTodayKey();
    if (selectedDate && selectedDate <= today) return selectedDate;
    return today;
  });
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [weatherMeta, setWeatherMeta] = useState(null);
  const [asthmaTypes, setAsthmaTypes] = useState([]);
  const [meds, setMeds] = useState({ rescueName: "", controllerName: "" });
  const [peakPersonalBest, setPeakPersonalBest] = useState(null);
  /** Past-day session unlock (confirm-to-edit). Cleared when leaving that day. */
  const [pastEditUnlocked, setPastEditUnlocked] = useState(null);

  const pageWidth = Math.max(
    280,
    viewport.width || Dimensions.get("window").width - 40
  );
  const cardWidth = Math.max(240, pageWidth - DAY_GAP);
  const reservedTop = DATE_WIDGET_H + DATE_TO_CARD_GAP + CARD_VERT_INSET * 2;
  const cardHeight = Math.max(280, (viewport.height || 400) - reservedTop);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, setUser);
    return unsub;
  }, []);

  useEffect(() => {
    const today = localTodayKey();
    if (selectedDate && selectedDate <= today) setActiveDate(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    setPastEditUnlocked((prev) => (prev === activeDate ? prev : null));
  }, [activeDate]);

  // Reload on Track focus so Account profile edits apply without remount.
  useFocusEffect(
    useCallback(() => {
      if (!user?.uid) {
        setAsthmaTypes([]);
        setMeds({ rescueName: "", controllerName: "" });
        setPeakPersonalBest(null);
        return undefined;
      }
      let cancelled = false;
      const loadProfile = async () => {
        try {
          const snap = await getDoc(doc(db, "users", user.uid));
          if (cancelled) return;
          const profile = normalizeUserProfile(
            snap.exists() ? snap.data() : {}
          );
          setAsthmaTypes(profile.asthmaTypes);
          setMeds(profile.meds);
          setPeakPersonalBest(profile.peakPersonalBest);
        } catch (err) {
          console.error("Failed to load profile:", err);
          if (!cancelled) {
            setAsthmaTypes([]);
            setMeds({ rescueName: "", controllerName: "" });
            setPeakPersonalBest(null);
          }
        }
      };
      loadProfile();
      return () => {
        cancelled = true;
      };
    }, [user?.uid])
  );

  const ensureTodayWeather = useCallback(
    async (uid, date, logData, options = {}) => {
      const todayStr = localTodayKey();
      if (date !== todayStr) {
        return { logData, weatherMeta: null };
      }
      if (logData.weather && !options.forceRefresh) {
        const source = logData.weather.locationSource;
        return {
          logData,
          weatherMeta: {
            status: source === "default_sf" ? "default_location" : "ok",
            locationSource: source || "cached",
          },
        };
      }

      let lat;
      let lon;
      let units = "metric";
      let locationSource = "gps";

      if (options.useDefaultLocation) {
        lat = SF_DEFAULT.lat;
        lon = SF_DEFAULT.lon;
        units = "imperial";
        locationSource = "default_sf";
      } else {
        try {
          const loc = await resolveDeviceLocation();
          if (!loc.ok) {
            return {
              logData,
              weatherMeta: { status: "location_denied" },
            };
          }
          lat = loc.lat;
          lon = loc.lon;
          units = loc.units;
          locationSource = loc.locationSource;
        } catch (err) {
          console.error("Location error:", err);
          return {
            logData,
            weatherMeta: { status: "error", message: "Location failed" },
          };
        }
      }

      const weather = await fetchWeather(lat, lon, units);
      if (!weather) {
        return {
          logData,
          weatherMeta: { status: "error", message: "Weather fetch failed" },
        };
      }

      const next = {
        ...logData,
        weather: { ...weather, locationSource },
      };
      const ref = doc(db, "users", uid, "logs", date);
      await setDoc(ref, serializeDayLog(next), { merge: true });
      return {
        logData: next,
        weatherMeta: {
          status: locationSource === "default_sf" ? "default_location" : "ok",
          locationSource,
        },
      };
    },
    []
  );

  const refreshTodayWeather = useCallback(
    async (opts = {}) => {
      if (!user) return;
      const todayStr = localTodayKey();
      const current = logs[todayStr] || {};
      const result = await ensureTodayWeather(user.uid, todayStr, current, {
        forceRefresh: true,
        ...opts,
      });
      setWeatherMeta(result.weatherMeta);
      setLogs((prev) => ({
        ...prev,
        [todayStr]: normalizeDayLog(result.logData),
      }));
    },
    [user, logs, ensureTodayWeather]
  );

  useEffect(() => {
    if (!user) return;

    setLoading(true);
    const generateDaysAndFetchLogs = async () => {
      const list = [];
      const newLogs = {};
      const todayStr = localTodayKey();
      // Prefer route date when valid; never `new Date("yyyy-MM-dd")` (UTC → prior local day).
      const prefer =
        selectedDate && selectedDate <= todayStr ? selectedDate : todayStr;
      const centerDate = parseLocalDay(prefer);

      const allDates = [];
      for (let i = -4; i <= 6; i++) {
        allDates.push(format(addDays(centerDate, i), "yyyy-MM-dd"));
      }
      const validDates = allDates.filter((date) => date <= todayStr);

      // Parallel Firestore reads (was ~11 sequential getDoc round trips)
      const snaps = await Promise.all(
        validDates.map(async (date) => {
          const ref = doc(db, "users", user.uid, "logs", date);
          const snap = await getDoc(ref);
          return {
            date,
            logData: normalizeDayLog(snap.exists() ? snap.data() : {}),
          };
        })
      );

      let todayMeta = null;
      for (const { date, logData: raw } of snaps) {
        list.push({ date });
        let logData = raw;
        if (date === todayStr) {
          const result = await ensureTodayWeather(user.uid, date, logData);
          logData = result.logData;
          todayMeta = result.weatherMeta;
        }
        newLogs[date] = normalizeDayLog(logData);
      }

      setDays(list);
      setLogs(newLogs);
      setWeatherMeta(todayMeta);
      setLoading(false);

      const found = list.find((d) => d.date === prefer);
      setActiveDate(found ? found.date : list[list.length - 1]?.date || prefer);
    };

    generateDaysAndFetchLogs();
  }, [selectedDate, user, ensureTodayWeather]);

  const patchLog = async (date, nextLog) => {
    const todayStr = localTodayKey();
    if (date !== todayStr && pastEditUnlocked !== date) {
      Alert.alert(
        "Day locked",
        "Unlock this past day before editing.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Edit this day",
            onPress: () => setPastEditUnlocked(date),
          },
        ]
      );
      return;
    }
    const ref = doc(db, "users", user.uid, "logs", date);
    const prev = logs[date] || {};
    const merged = normalizeDayLog({
      ...prev,
      ...nextLog,
      weather: nextLog.weather !== undefined ? nextLog.weather : prev.weather,
    });
    const hadClinical =
      (prev.symptomChips || []).length > 0 ||
      (prev.otherSymptoms || []).length > 0 ||
      (prev.symptoms || []).length > 0 ||
      prev.controllerTaken ||
      prev.peakFlow != null ||
      prev.nightSymptoms != null ||
      (prev.triggers || []).length > 0 ||
      !!prev.rescueLogged ||
      (prev.rescueUses || 0) > 0;
    const hasClinical =
      merged.symptomChips.length > 0 ||
      merged.otherSymptoms.length > 0 ||
      merged.controllerTaken ||
      merged.peakFlow != null ||
      merged.nightSymptoms != null ||
      merged.triggers.length > 0 ||
      !!merged.rescueLogged ||
      merged.rescueUses > 0;

    let toSave = merged;
    if (date === todayStr && !hadClinical && hasClinical && !merged.weather) {
      const result = await ensureTodayWeather(user.uid, date, merged);
      toSave = result.logData;
      if (result.weatherMeta) setWeatherMeta(result.weatherMeta);
    }

    const payload = serializeDayLog(toSave);
    await setDoc(ref, payload, { merge: true });
    setLogs((prevLogs) => ({
      ...prevLogs,
      [date]: normalizeDayLog({ ...toSave, ...payload }),
    }));
  };

  const todayStr = localTodayKey();
  const dayWeatherMeta = activeDate === todayStr ? weatherMeta : null;
  const isToday = activeDate === todayStr;
  const canEditDay = isToday || pastEditUnlocked === activeDate;
  const isPastLocked = !canEditDay;

  const requestPastUnlock = () => {
    Alert.alert(
      "Edit this day?",
      "Changing past logs can affect trends you share.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Edit this day",
          onPress: () => setPastEditUnlocked(activeDate),
        },
      ]
    );
  };

  const priorTriggerIds = [];
  const priorSymptomIds = [];
  for (const log of Object.values(logs)) {
    const { chipIds } = splitTriggers(log?.triggers);
    priorTriggerIds.push(...chipIds);
    if (Array.isArray(log?.symptomChips)) {
      priorSymptomIds.push(...log.symptomChips);
    }
  }
  const orderedTriggerChips = orderTriggerChips(asthmaTypes, priorTriggerIds);
  const orderedSymptomChips = orderSymptomChips(asthmaTypes, priorSymptomIds);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.brown} />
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
        <View
          style={[
            styles.trackColumn,
            {
              width: pageWidth,
              paddingHorizontal: DAY_GAP / 2,
              paddingBottom: CARD_VERT_INSET,
            },
          ]}
        >
          <DateLabelPager
            days={days}
            selectedDate={activeDate}
            onSelectDate={setActiveDate}
            width={cardWidth}
            logs={logs}
          />
          <View style={{ height: DATE_TO_CARD_GAP }} />
          <DayCard
            key={activeDate}
            date={activeDate}
            log={activeLog}
            onPatch={patchLog}
            canEdit={canEditDay}
            isPastLocked={isPastLocked}
            onRequestUnlock={requestPastUnlock}
            cardWidth={cardWidth}
            cardHeight={cardHeight}
            weatherMeta={dayWeatherMeta}
            onRetryWeather={
              activeDate === todayStr
                ? () => refreshTodayWeather({ useDefaultLocation: false })
                : undefined
            }
            onUseDefaultLocation={
              activeDate === todayStr
                ? () => refreshTodayWeather({ useDefaultLocation: true })
                : undefined
            }
            triggerChips={orderedTriggerChips}
            symptomChips={orderedSymptomChips}
            meds={meds}
            peakPersonalBest={peakPersonalBest}
          />
        </View>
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
  trackColumn: {
    flex: 1,
    alignItems: "center",
  },
  dateWidget: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "transparent",
    overflow: "hidden",
  },
  dateArrowSlot: {
    width: DATE_ARROW_SLOT,
    height: DATE_WIDGET_H,
    alignItems: "center",
    justifyContent: "center",
  },
  dateArrowHit: {
    alignItems: "center",
    justifyContent: "center",
    padding: 4,
  },
  datePagerList: {
    overflow: "hidden",
    flexGrow: 0,
  },
  datePagerContent: {
    height: DATE_WIDGET_H,
    alignItems: "center",
  },
  dateWidgetPage: {
    height: DATE_WIDGET_H,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    overflow: "hidden",
  },
  dateWidgetText: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.black,
    textAlign: "center",
    fontFamily: "LexendExa_700Bold",
  },
  dateWidgetMeta: {
    fontSize: 13,
    fontWeight: "400",
    color: colors.statusMuted,
    fontFamily: "LexendExa_400Regular",
    marginTop: 2,
  },
  card: {
    // Transparent on system grouped gray — white inset sections carry chrome
    backgroundColor: "transparent",
    overflow: "hidden",
  },
  cardScroll: {
    flex: 1,
    width: "100%",
    overflow: "hidden",
  },
  cardScrollContent: {
    paddingBottom: 28,
    paddingHorizontal: 16,
    width: "100%",
    maxWidth: "100%",
    flexGrow: 0,
    alignItems: "center",
    overflow: "hidden",
  },
  cardScrollInner: {
    width: "100%",
    maxWidth: "100%",
    overflow: "hidden",
    alignSelf: "stretch",
  },
  stripGroup: {
    backgroundColor: colors.white,
    borderRadius: RADIUS_CARD,
    overflow: "hidden",
    marginBottom: 16,
  },
  airAccentBar: {
    height: 3,
    width: "100%",
  },
  stripRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 12,
    backgroundColor: colors.white,
  },
  stripRowHero: {
    minHeight: 58,
  },
  stripRowSeparator: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER_CREAM,
  },
  stripIconWell: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.lightGray,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  stripLabel: {
    flexShrink: 0,
    fontSize: 17,
    color: colors.black,
    fontFamily: "LexendExa_400Regular",
  },
  stripValue: {
    flex: 1,
    flexShrink: 1,
    fontSize: 17,
    lineHeight: 22,
    textAlign: "right",
    fontFamily: "LexendExa_400Regular",
    color: colors.black,
  },
  stripChevron: {
    marginLeft: 2,
  },
  stripChevronSpacer: {
    width: 16,
  },
  airFooter: {
    textAlign: "center",
    color: colors.systemBlue || colors.statusMuted,
    fontSize: 15,
    marginBottom: 16,
    marginTop: -4,
    fontFamily: "LexendExa_400Regular",
  },
  planLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    borderRadius: RADIUS_CARD,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  planLinkText: {
    color: colors.systemBlue || colors.black,
    fontSize: 16,
    fontFamily: "LexendExa_400Regular",
  },
  noneRescueBtn: {
    alignSelf: "flex-start",
    marginTop: 8,
    marginBottom: 4,
    paddingVertical: 6,
  },
  noneRescueText: {
    color: colors.brown,
    fontSize: 14,
    fontFamily: "LexendExa_400Regular",
    textDecorationLine: "underline",
  },
  noneRescueActive: {
    textDecorationLine: "none",
    color: colors.black,
  },
  stepValueUnset: {
    color: colors.statusMuted,
  },
  peakRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    width: "100%",
  },
  peakSaveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: RADIUS_CONTROL,
    backgroundColor: colors.systemBlue || colors.black,
    minHeight: 44,
    justifyContent: "center",
  },
  peakSaveText: {
    color: colors.white,
    fontFamily: "LexendExa_700Bold",
    fontSize: 15,
  },
  zoneRow: {
    flexDirection: "row",
    marginTop: 10,
  },
  zonePill: {
    borderRadius: RADIUS_CONTROL,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: colors.white,
  },
  zonePillText: {
    fontSize: 14,
    fontFamily: "LexendExa_400Regular",
  },
  lockBanner: {
    backgroundColor: colors.white,
    borderRadius: RADIUS_CARD,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 16,
    gap: 8,
  },
  lockBannerText: {
    color: colors.brown,
    fontSize: 15,
    fontFamily: "LexendExa_400Regular",
    lineHeight: 21,
  },
  lockBannerAction: {
    alignSelf: "flex-start",
  },
  lockBannerActionText: {
    color: colors.systemBlue || colors.black,
    fontSize: 15,
    fontFamily: "LexendExa_400Regular",
  },
  moreToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    marginBottom: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: colors.white,
    borderRadius: RADIUS_CARD,
  },
  moreToggleText: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.black,
    fontFamily: "LexendExa_400Regular",
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: RADIUS_CARD,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  bannerOk: {
    backgroundColor: colors.white,
  },
  bannerText: {
    flex: 1,
    flexShrink: 1,
    color: colors.brown,
    fontSize: 15,
    fontWeight: "400",
    fontFamily: "LexendExa_400Regular",
    lineHeight: 21,
  },
  bannerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 6,
  },
  bannerAction: {
    marginTop: 4,
    alignSelf: "flex-start",
  },
  bannerActionText: {
    color: colors.systemBlue || colors.black,
    fontSize: 15,
    fontWeight: "400",
    fontFamily: "LexendExa_400Regular",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontWeight: "400",
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 4,
    color: colors.statusMuted,
    fontSize: 13,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    fontFamily: "LexendExa_400Regular",
  },
  sectionTitleInline: {
    fontWeight: "400",
    color: colors.statusMuted,
    fontSize: 13,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    fontFamily: "LexendExa_400Regular",
  },
  plusBtn: {
    minWidth: 44,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  chipScroll: {
    marginBottom: 6,
  },
  chipScrollContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS_CHIP,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER_CREAM,
    minHeight: 36,
  },
  chipSelected: {
    backgroundColor: colors.chipSelected,
    borderColor: colors.black,
  },
  chipDisabled: {
    opacity: 0.5,
  },
  chipText: {
    color: colors.brown,
    fontSize: 15,
    fontFamily: "LexendExa_400Regular",
  },
  chipTextSelected: {
    color: colors.black,
    fontWeight: "400",
    fontFamily: "LexendExa_400Regular",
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
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER_CREAM,
    backgroundColor: colors.chipBg,
    borderRadius: RADIUS_CONTROL,
    padding: 10,
    flex: 1,
    marginRight: 8,
    color: colors.black,
    minHeight: 44,
    fontFamily: "LexendExa_400Regular",
  },
  peakInput: {
    flex: 1,
    flexGrow: 1,
    flexShrink: 1,
    alignSelf: "stretch",
    maxWidth: "100%",
    marginRight: 0,
    marginLeft: 0,
  },
  keyboardAccessory: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.chipBg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BORDER_CREAM,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  keyboardAccessoryBtn: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  keyboardAccessoryDone: {
    color: colors.brown,
    fontSize: 17,
    fontWeight: "400",
    fontFamily: "LexendExa_400Regular",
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
    fontSize: 16,
    fontFamily: "LexendExa_400Regular",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.chipBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER_CREAM,
    alignItems: "center",
    justifyContent: "center",
  },
  stepValue: {
    minWidth: 28,
    textAlign: "center",
    fontWeight: "400",
    fontSize: 18,
    fontFamily: "LexendExa_400Regular",
  },
  controllerRow: {
    marginTop: 16,
    gap: 10,
  },
  hint: {
    color: colors.statusMuted,
    fontSize: 13,
    marginTop: 6,
    lineHeight: 18,
    fontFamily: "LexendExa_400Regular",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: RADIUS_CARD,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER_CREAM,
    padding: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.black,
    marginBottom: 12,
    fontFamily: "LexendExa_700Bold",
  },
  modalInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER_CREAM,
    backgroundColor: colors.chipBg,
    borderRadius: RADIUS_CONTROL,
    padding: 12,
    color: colors.black,
    minHeight: 44,
    fontFamily: "LexendExa_400Regular",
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
    fontFamily: "LexendExa_400Regular",
  },
  modalBtnAdd: {
    color: colors.black,
    fontWeight: "400",
    fontSize: 16,
    fontFamily: "LexendExa_400Regular",
  },
});
