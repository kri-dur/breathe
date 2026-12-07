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
import { colors } from "../styles/theme";
import {
  aqiStripValue,
  aqiStripLabel,
  aqiBandMeaning,
  aqiStripChrome,
} from "../utils/trackLog";

/**
 * Air detail sheet — EPA meaning + outdoor RH framing. No map.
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
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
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
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.beige,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: "78%",
    paddingBottom: 28,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D0C6B8",
    marginTop: 10,
    marginBottom: 6,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  title: {
    fontFamily: "LexendExa_700Bold",
    fontSize: 17,
    color: colors.black,
  },
  body: { paddingHorizontal: 20, paddingBottom: 24 },
  empty: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
  },
  emptyTitle: {
    fontFamily: "LexendExa_700Bold",
    fontSize: 14,
    marginBottom: 6,
  },
  emptyBody: {
    fontFamily: "LexendExa_400Regular",
    fontSize: 13,
    color: colors.statusMuted,
    lineHeight: 18,
  },
  aqiCard: {
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    backgroundColor: colors.chipBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    marginBottom: 14,
  },
  aqiLabel: {
    fontFamily: "LexendExa_400Regular",
    fontSize: 12,
    color: colors.statusMuted,
  },
  aqiValue: {
    fontFamily: "LexendExa_700Bold",
    fontSize: 32,
    color: colors.black,
    marginTop: 4,
  },
  category: {
    fontFamily: "LexendExa_400Regular",
    fontSize: 13,
    color: colors.brown,
    marginTop: 4,
  },
  section: {
    fontFamily: "LexendExa_700Bold",
    fontSize: 14,
    color: colors.black,
    marginTop: 12,
    marginBottom: 4,
  },
  copy: {
    fontFamily: "LexendExa_400Regular",
    fontSize: 14,
    color: colors.brown,
    lineHeight: 20,
  },
  note: {
    fontFamily: "LexendExa_400Regular",
    fontSize: 12,
    color: colors.statusMuted,
    lineHeight: 17,
    marginTop: 6,
  },
});
