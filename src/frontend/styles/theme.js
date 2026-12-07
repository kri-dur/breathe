import { StyleSheet } from "react-native";

export const colors = {
  sage: "#B2AC88",
  brown: "#8C6A4D",
  beige: "#f5ebda",
  lightGreen: "#eefae1",
  white: "#FFFFFF",
  black: "#000000",
  lightGray: "#EAEAEA",
  red: "#94262c",
  // Track status strip bands
  statusGood: "#5B8C5A",
  statusCaution: "#C4922A",
  statusFlare: "#94262c",
  statusMuted: "#9A9285",
  // Translucent glass fills (layout unchanged; materials only)
  chipBg: "rgba(255,252,247,0.55)",
  chipSelected: "rgba(217,229,200,0.72)",
  bannerBg: "rgba(255,248,238,0.58)",
  // EPA AirNow AQI category colors (official palette)
  aqiGood: "#00E400",
  aqiModerate: "#FFFF00",
  aqiSensitive: "#FF7E00",
  aqiUnhealthy: "#FF0000",
  aqiVeryUnhealthy: "#8F3F97",
  aqiHazardous: "#7E0023",
};

/** Liquid-glass material tokens — do not encode layout. */
export const glass = {
  fill: "rgba(255,253,249,0.42)",
  fillStrong: "rgba(255,253,249,0.62)",
  border: "rgba(255,255,255,0.55)",
  borderSoft: "rgba(229,222,210,0.65)",
  highlight: "rgba(255,255,255,0.72)",
  blurIntensity: 48,
  radiusCard: 22,
  radiusControl: 16,
  radiusChip: 24,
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
  },
  screen: {
    flex: 1,
    padding: 20,
    paddingTop: 60, // buffer at top
    backgroundColor: colors.lightGreen,
  },
  calendarScreen: {
    flex: 1,
    padding: 20,
    paddingTop: 60, // buffer at top
    backgroundColor: colors.beige,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: colors.black,
    marginBottom: 20,
    fontFamily: "LexendExa_700Bold",
  },
  textInput: {
    borderWidth: 1,
    borderColor: colors.brown,
    backgroundColor: colors.white,
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
    color: colors.black,
    fontFamily: "LexendExa_400Regular",
  },
  button: {
    backgroundColor: colors.sage,
    padding: 10,
    borderRadius: 10,
    alignItems: "center",
    marginVertical: 10,
  },
  buttonText: {
    color: colors.white,
    fontWeight: "bold",
    fontFamily: "LexendExa_400Regular",
  },
  sectionHeader: {
    fontSize: 20,
    fontWeight: "bold",
    marginVertical: 10,
    color: colors.black,
    fontFamily: "LexendExa_700Bold",
  },
});
