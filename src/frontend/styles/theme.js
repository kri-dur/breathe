import { StyleSheet } from "react-native";

/**
 * Air-forward palette: monochrome cream UI; AQI category color is the
 * only vivid hero accent (wired at the Track strip / air chrome).
 */
export const colors = {
  // Legacy “sage” slots → warm taupe (no green chrome)
  sage: "#A89880",
  sageSoft: "#D4CBBE",
  brown: "#6F6356",
  beige: "#F6F1E8",
  lightGreen: "#F3EEE6", // cream, not green
  white: "#FFFDF9",
  black: "#2A2723",
  lightGray: "#EBE6DE",
  red: "#8B4A42",
  // Monochrome clinical bands (ink / taupe — not green/yellow chrome)
  statusGood: "#6F6356",
  statusCaution: "#8A7B6A",
  statusFlare: "#5C534A",
  statusMuted: "#9A9186",
  chipBg: "#F1EBE2",
  chipSelected: "#E5DED3",
  bannerBg: "#EFE8DE",
  // EPA AirNow — the only vivid accents in the product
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
    padding: 22,
    paddingTop: 60,
    backgroundColor: colors.beige,
  },
  calendarScreen: {
    flex: 1,
    padding: 22,
    paddingTop: 60,
    backgroundColor: colors.beige,
  },
  title: {
    fontSize: 30,
    fontWeight: "bold",
    color: colors.black,
    marginBottom: 22,
    fontFamily: "LexendExa_700Bold",
  },
  textInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E2DCD2",
    backgroundColor: colors.white,
    padding: 14,
    borderRadius: 14,
    marginBottom: 12,
    color: colors.black,
    fontFamily: "LexendExa_400Regular",
    fontSize: 15,
    minHeight: 48,
  },
  button: {
    backgroundColor: colors.black,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: "center",
    marginVertical: 10,
  },
  buttonText: {
    color: colors.white,
    fontWeight: "bold",
    fontFamily: "LexendExa_400Regular",
    fontSize: 15,
  },
  sectionHeader: {
    fontSize: 18,
    fontWeight: "bold",
    marginVertical: 12,
    color: colors.black,
    fontFamily: "LexendExa_700Bold",
  },
});
