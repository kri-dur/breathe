import { StyleSheet } from "react-native";

/**
 * System-native surface tokens (iOS grouped list feel).
 * AQI category colors remain the only vivid product accent.
 */
export const colors = {
  // Keep keys for callers; map to system-ish neutrals
  sage: "#8E8E93",
  sageSoft: "#D1D1D6",
  brown: "#3C3C43",
  beige: "#F2F2F7", // system grouped background
  lightGreen: "#F2F2F7",
  white: "#FFFFFF",
  black: "#000000",
  lightGray: "#E5E5EA",
  red: "#FF3B30",
  statusGood: "#3C3C43",
  statusCaution: "#8E8E93",
  statusFlare: "#000000",
  statusMuted: "#8E8E93",
  chipBg: "#FFFFFF",
  chipSelected: "#E5E5EA",
  bannerBg: "#FFFFFF",
  separator: "#C6C6C8",
  systemBlue: "#007AFF",
  // EPA AirNow — hero accent only
  aqiGood: "#00E400",
  aqiModerate: "#FFFF00",
  aqiSensitive: "#FF7E00",
  aqiUnhealthy: "#FF0000",
  aqiVeryUnhealthy: "#8F3F97",
  aqiHazardous: "#7E0023",
};

export const globalStyles = StyleSheet.create({
  appTitle: {
    fontSize: 50,
    color: colors.black,
    fontFamily: "PassionsConflict_400Regular",
    fontWeight: 400,
  },
  text: {
    marginTop: 10,
    color: colors.brown,
    fontFamily: "LexendExa_400Regular",
    fontSize: 15,
  },
  screen: {
    flex: 1,
    padding: 16,
    paddingTop: 60,
    backgroundColor: colors.beige,
  },
  calendarScreen: {
    flex: 1,
    padding: 16,
    paddingTop: 56,
    backgroundColor: colors.beige,
  },
  title: {
    fontSize: 34,
    fontWeight: "bold",
    color: colors.black,
    marginBottom: 16,
    fontFamily: "LexendExa_700Bold",
  },
  textInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
    backgroundColor: colors.white,
    padding: 12,
    borderRadius: 10,
    marginBottom: 10,
    color: colors.black,
    fontFamily: "LexendExa_400Regular",
    fontSize: 16,
    minHeight: 44,
  },
  button: {
    backgroundColor: colors.systemBlue,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: "center",
    marginVertical: 10,
  },
  buttonText: {
    color: colors.white,
    fontWeight: "600",
    fontFamily: "LexendExa_400Regular",
    fontSize: 16,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: "400",
    marginTop: 18,
    marginBottom: 8,
    marginLeft: 4,
    color: colors.statusMuted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    fontFamily: "LexendExa_400Regular",
  },
});
