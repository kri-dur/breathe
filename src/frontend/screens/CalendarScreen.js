import React from "react";
import { View, TouchableOpacity, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";

import CalendarView from "../components/CalendarView";
import { globalStyles, colors } from "../styles/theme";

export default function CalendarScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const selectedDate = route.params?.selectedDate;

  return (
    <View style={globalStyles.calendarScreen}>
      <View style={styles.topBar}>
        <Text style={styles.title}>Track</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate("FullCalendar", { selectedDate })}
          accessibilityLabel="Open full calendar"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.calBtn}
        >
          <Ionicons name="calendar-outline" size={26} color={colors.black} />
        </TouchableOpacity>
      </View>
      <CalendarView selectedDate={selectedDate} />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.black,
    fontFamily: "LexendExa_700Bold",
  },
  calBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
