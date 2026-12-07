import React from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, glass } from "../styles/theme";
import GlassPanel from "./GlassPanel";
import {
  aqiStripValue,
  aqiStripLabel,
  aqiBandMeaning,
  aqiStripChrome,
} from "../utils/trackLog";

/**
 * Air detail sheet — EPA meaning + outdoor RH framing. No map.
 * Glass materials only; sheet structure unchanged.
 */
export default function AirDetailSheet({ visible, onClose, weather, weatherMeta }) {
  const chrome = weather ? aqiStripChrome(weather, colors) : null;
  const unit = weather?.units === "imperial" ? "°F" : "°C";
  const source =
    weatherMeta?.locationSource ||
    weather?.locationSource ||
    (weatherMeta?.status === "default_location" ? "default_sf" : null);

  let sourceLabel = "Unknown source";
  if (source === "gps") sourceLabel = "Current location";
  else if (source === "default_sf") sourceLabel = "San Francisco default";
  else if (weatherMeta?.status === "ok") sourceLabel = "Cached / last fetch";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()}>
          <GlassPanel
            style={styles.sheet}
            contentStyle={styles.sheetContent}
            radius={glass.radiusCard}
            intensity={glass.blurIntensity + 8}
            shadow
          >
            <View style={styles.handle} />
            <View style={styles.header}>
              <Text style={styles.title}>Air detail</Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
                <Ionicons name="close" size={22} color={colors.brown} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.body}>
              {!weather ? (
                <View style={styles.empty}>
                  <Text style={styles.emptyTitle}>No air reading yet</Text>
                  <Text style={styles.emptyBody}>
                    When location and weather are available, AQI and outdoor
                    conditions show here. This is descriptive only — not medical
                    advice.
                  </Text>
                </View>
              ) : (
                <>
                  <View
                    style={[
                      styles.aqiCard,
                      chrome && { backgroundColor: chrome.background },
                      { borderColor: chrome?.border || glass.highlight },
                    ]}
                  >
                    <Text style={styles.aqiLabel}>
                      {aqiStripLabel(weather) === "OWM 1–5"
                        ? "OpenWeather index (not EPA)"
                        : "Air quality index"}
                    </Text>
                    <Text
                      style={[
                        styles.aqiValue,
                        chrome && { color: chrome.value },
                      ]}
                    >
                      {aqiStripValue(weather)}
                    </Text>
                    {weather.aqiCategoryName ? (
                      <Text style={styles.category}>{weather.aqiCategoryName}</Text>
                    ) : null}
                  </View>

                  <Text style={styles.section}>What this usually means</Text>
                  <Text style={styles.copy}>{aqiBandMeaning(weather)}</Text>

                  <Text style={styles.section}>Outdoor conditions</Text>
                  <Text style={styles.copy}>
                    {[
                      weather.temp != null
                        ? `${Math.round(weather.temp)}${unit}`
                        : null,
                      weather.humidity != null
                        ? `${weather.humidity}% outdoor RH`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </Text>
                  <Text style={styles.note}>
                    Outdoor humidity is not the same as indoor control. Dust-mite
                    guidance often targets roughly 30–50% indoors — outdoor RH
                    alone doesn’t manage your home air.
                  </Text>

                  <Text style={styles.section}>Reading source</Text>
                  <Text style={styles.copy}>{sourceLabel}</Text>
                  <Text style={styles.note}>
                    Prefer EPA AirNow when available. OpenWeather 1–5 is a
                    different scale and is labeled as such.
                  </Text>
                </>
              )}
            </ScrollView>
          </GlassPanel>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(92,83,74,0.28)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "78%",
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  sheetContent: {
    paddingBottom: 28,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(140,106,77,0.35)",
    marginTop: 10,
    marginBottom: 6,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.black,
    fontFamily: "LexendExa_700Bold",
  },
  body: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  empty: {
    paddingVertical: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.black,
    fontFamily: "LexendExa_700Bold",
    marginBottom: 6,
  },
  emptyBody: {
    fontSize: 14,
    color: colors.brown,
    lineHeight: 20,
    fontFamily: "LexendExa_400Regular",
  },
  aqiCard: {
    borderRadius: glass.radiusControl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.highlight,
    backgroundColor: glass.fillStrong,
    padding: 14,
    marginBottom: 14,
  },
  aqiLabel: {
    fontSize: 12,
    color: colors.statusMuted,
    fontFamily: "LexendExa_400Regular",
    marginBottom: 4,
  },
  aqiValue: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.black,
    fontFamily: "LexendExa_700Bold",
  },
  category: {
    marginTop: 4,
    fontSize: 13,
    color: colors.brown,
    fontFamily: "LexendExa_400Regular",
  },
  section: {
    marginTop: 12,
    marginBottom: 4,
    fontSize: 13,
    fontWeight: "700",
    color: colors.black,
    fontFamily: "LexendExa_700Bold",
  },
  copy: {
    fontSize: 14,
    color: colors.brown,
    lineHeight: 20,
    fontFamily: "LexendExa_400Regular",
  },
  note: {
    marginTop: 6,
    fontSize: 12,
    color: colors.statusMuted,
    lineHeight: 17,
    fontFamily: "LexendExa_400Regular",
  },
});
