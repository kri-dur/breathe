import { StyleSheet } from "react-native";

/** Calm clinical palette — soft sage, warm cream, quiet ink. */
export const colors = {
  sage: "#B7B59A",
  sageSoft: "#D8D6C4",
  brown: "#7A6A58",
  beige: "#F7F2E9",
  lightGreen: "#F0F3EA",
  white: "#FFFDF8",
  black: "#2C2A26",
  lightGray: "#EDE9E1",
  red: "#A33B40",
  // Track status — muted clinical bands
  statusGood: "#6A8F6A",
  statusCaution: "#C4A05A",
  statusFlare: "#A33B40",
  statusMuted: "#9B948A",
  chipBg: "#F3EEE4",
  chipSelected: "#E2E6D6",
  bannerBg: "#F0E8DB",
  // EPA AirNow AQI category colors (official palette — keep for accuracy)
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
    backgroundColor: colors.lightGreen,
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
    backgroundColor: colors.sage,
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
