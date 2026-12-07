import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Share,
  Alert,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { format, parse } from "date-fns";
import { Ionicons } from "@expo/vector-icons";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { colors } from "../styles/theme";
import { normalizeUserProfile } from "../utils/trackLog";
import {
  weekDateKeys,
  buildWeekSeries,
  logsToCsv,
} from "../utils/exportLogs";

async function fetchLogsForDates(uid, dates) {
  const entries = await Promise.all(
    dates.map(async (date) => {
      try {
        const snap = await getDoc(doc(db, "users", uid, "logs", date));
        return [date, snap.exists() ? snap.data() : {}];
      } catch {
        return [date, {}];
      }
    })
  );
  return Object.fromEntries(entries);
}

function Bar({ value, max, color }) {
  const h = max > 0 ? Math.max(4, Math.round((value / max) * 72)) : 4;
  return (
    <View style={styles.barTrack}>
      <View
        style={[
          styles.barFill,
          { height: value > 0 ? h : 4, backgroundColor: color },
        ]}
      />
    </View>
  );
}

export default function TrendsScreen() {
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [series, setSeries] = useState([]);
  const [logsByDate, setLogsByDate] = useState({});
  const [personalBest, setPersonalBest] = useState(null);
  const [dateKeys, setDateKeys] = useState([]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const load = async () => {
        const user = auth.currentUser;
        if (!user?.uid) {
          setLoading(false);
          return;
        }
        setLoading(true);
        try {
          const keys = weekDateKeys();
          const [profileSnap, logs] = await Promise.all([
            getDoc(doc(db, "users", user.uid)),
            fetchLogsForDates(user.uid, keys),
          ]);
          if (cancelled) return;
          const profile = normalizeUserProfile(
            profileSnap.exists() ? profileSnap.data() : {}
          );
          setPersonalBest(profile.peakPersonalBest);
          setDateKeys(keys);
          setLogsByDate(logs);
          setSeries(
            buildWeekSeries(logs, keys, profile.peakPersonalBest)
          );
        } catch (err) {
          console.error("Trends load failed:", err);
          if (!cancelled) Alert.alert("Trends", "Couldn’t load this week.");
        } finally {
          if (!cancelled) setLoading(false);
        }
      };
      load();
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const maxRescue = Math.max(1, ...series.map((d) => d.rescueUses || 0));
  const peaks = series
    .map((d) => d.peakFlow)
    .filter((v) => v != null && Number.isFinite(v));
  const maxPeak = peaks.length ? Math.max(...peaks, 1) : 1;

  const openDay = (date) => {
    navigation.navigate("MainTabs", {
      screen: "Track",
      params: { selectedDate: date },
    });
  };

  const shareCsv = async () => {
    try {
      const csv = logsToCsv(logsByDate, dateKeys, personalBest);
      const from = dateKeys[0] || "";
      const to = dateKeys[dateKeys.length - 1] || "";
      await Share.share({
        title: `Breathe log ${from}–${to}`,
        message: `Breathe week export (${from} to ${to})\n\n${csv}`,
      });
    } catch (err) {
      Alert.alert("Share failed", err.message || "Couldn’t share CSV.");
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={10}
          style={styles.iconBtn}
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={24} color={colors.black} />
        </Pressable>
        <Text style={styles.title}>This week</Text>
        <Pressable
          onPress={shareCsv}
          hitSlop={10}
          style={styles.iconBtn}
          accessibilityLabel="Share CSV"
          disabled={loading}
        >
          <Ionicons name="share-outline" size={22} color={colors.brown} />
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.black} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.caption}>
            Last 7 days — data only, not advice. Tap a day to open Track.
          </Text>

          {!series.some((d) => d.hasLog) ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No logs this week yet</Text>
              <Text style={styles.emptyBody}>
                Track a day to see rescue, night, and peak here. Empty days stay
                blank — we don’t invent zeros.
              </Text>
            </View>
          ) : null}

          <Text style={styles.section}>Rescue uses</Text>
          <View style={styles.chartRow}>
            {series.map((d) => (
              <Pressable
                key={`r-${d.date}`}
                style={styles.dayCol}
                onPress={() => openDay(d.date)}
              >
                <Bar
                  value={d.rescueUses || 0}
                  max={maxRescue}
                  color={colors.black}
                />
                <Text style={styles.dayVal}>{d.rescueUses || 0}</Text>
                <Text style={styles.dayLabel}>
                  {format(parse(d.date, "yyyy-MM-dd", new Date()), "EEE")}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.section}>Night symptoms</Text>
          <View style={styles.chartRow}>
            {series.map((d) => (
              <Pressable
                key={`n-${d.date}`}
                style={styles.dayCol}
                onPress={() => openDay(d.date)}
              >
                <View
                  style={[
                    styles.nightDot,
                    d.night === true && styles.nightYes,
                    d.night === false && styles.nightNo,
                  ]}
                />
                <Text style={styles.dayLabel}>
                  {format(parse(d.date, "yyyy-MM-dd", new Date()), "EEE")}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.section}>Peak flow</Text>
          <View style={styles.chartRow}>
            {series.map((d) => (
              <Pressable
                key={`p-${d.date}`}
                style={styles.dayCol}
                onPress={() => openDay(d.date)}
              >
                <Bar
                  value={d.peakFlow || 0}
                  max={maxPeak}
                  color={colors.brown}
                />
                <Text style={styles.dayVal}>
                  {d.peakFlow != null ? d.peakFlow : "—"}
                </Text>
                {d.peakPct != null ? (
                  <Text style={styles.pct}>{`${d.peakPct}%`}</Text>
                ) : null}
                <Text style={styles.dayLabel}>
                  {format(parse(d.date, "yyyy-MM-dd", new Date()), "EEE")}
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable style={styles.exportBtn} onPress={shareCsv}>
            <Ionicons name="download-outline" size={18} color={colors.white} />
            <Text style={styles.exportText}>Share CSV</Text>
          </Pressable>
          <Text style={styles.footnote}>
            Export includes symptoms, triggers, meds, peak, night, and AQI when
            stored. Shared via your device share sheet — nothing is uploaded by
            Breathe.
          </Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.beige,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingTop: 56,
    paddingBottom: 8,
  },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 20,
    fontFamily: "LexendExa_700Bold",
    color: colors.black,
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  caption: {
    color: colors.statusMuted,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "LexendExa_400Regular",
    marginBottom: 16,
    textAlign: "center",
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    padding: 14,
    marginBottom: 8,
  },
  emptyTitle: {
    fontFamily: "LexendExa_700Bold",
    fontSize: 14,
    color: colors.black,
    marginBottom: 4,
  },
  emptyBody: {
    fontFamily: "LexendExa_400Regular",
    fontSize: 13,
    color: colors.statusMuted,
    lineHeight: 18,
  },
  section: {
    marginTop: 18,
    marginBottom: 10,
    fontSize: 15,
    fontFamily: "LexendExa_700Bold",
    color: colors.black,
  },
  chartRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  dayCol: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  barTrack: {
    height: 76,
    width: 18,
    justifyContent: "flex-end",
    alignItems: "center",
  },
  barFill: {
    width: 14,
    borderRadius: 6,
    minHeight: 4,
  },
  dayVal: {
    fontSize: 11,
    fontFamily: "LexendExa_400Regular",
    color: colors.black,
  },
  pct: {
    fontSize: 9,
    fontFamily: "LexendExa_400Regular",
    color: colors.statusMuted,
  },
  dayLabel: {
    fontSize: 10,
    fontFamily: "LexendExa_400Regular",
    color: colors.statusMuted,
  },
  nightDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.chipBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    marginBottom: 8,
  },
  nightYes: {
    backgroundColor: colors.statusCaution,
    borderColor: colors.statusCaution,
  },
  nightNo: {
    backgroundColor: colors.chipSelected,
    borderColor: colors.black,
  },
  exportBtn: {
    marginTop: 28,
    backgroundColor: colors.black,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  exportText: {
    color: colors.white,
    fontFamily: "LexendExa_700Bold",
    fontSize: 15,
  },
  footnote: {
    marginTop: 12,
    fontSize: 12,
    lineHeight: 17,
    color: colors.statusMuted,
    fontFamily: "LexendExa_400Regular",
    textAlign: "center",
  },
});
