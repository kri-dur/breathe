import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { colors } from "../styles/theme";
import {
  normalizeUserProfile,
  actionPlanIsEmpty,
} from "../utils/trackLog";

export default function ActionPlanScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const focusZone = route.params?.focusZone; // Green | Yellow | Red | undefined
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [greenText, setGreenText] = useState("");
  const [yellowText, setYellowText] = useState("");
  const [redText, setRedText] = useState("");
  const [clinician, setClinician] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const user = auth.currentUser;
      if (!user?.uid) {
        setLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (cancelled) return;
        const profile = normalizeUserProfile(
          snap.exists() ? snap.data() : {}
        );
        const p = profile.actionPlan;
        setGreenText(p.greenText);
        setYellowText(p.yellowText);
        setRedText(p.redText);
        setClinician(p.clinician);
        setNotes(p.notes);
        const c0 = Array.isArray(p.contacts) ? p.contacts[0] : null;
        setContactName(c0?.name ? String(c0.name) : "");
        setContactPhone(c0?.phone ? String(c0.phone) : "");
      } catch (err) {
        console.error(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    const user = auth.currentUser;
    if (!user?.uid) return;
    setSaving(true);
    try {
      const contacts = [];
      if (contactName.trim() || contactPhone.trim()) {
        contacts.push({
          name: contactName.trim(),
          phone: contactPhone.trim(),
        });
      }
      await setDoc(
        doc(db, "users", user.uid),
        {
          actionPlan: {
            greenText: greenText.trim(),
            yellowText: yellowText.trim(),
            redText: redText.trim(),
            clinician: clinician.trim(),
            notes: notes.trim(),
            contacts,
            updatedAt: new Date().toISOString(),
          },
        },
        { merge: true }
      );
      Alert.alert("Saved", "Your action plan notes were updated.");
    } catch (err) {
      Alert.alert("Error", err.message || "Couldn’t save.");
    } finally {
      setSaving(false);
    }
  };

  const empty = actionPlanIsEmpty({
    greenText,
    yellowText,
    redText,
    clinician,
    notes,
    contacts: [{ name: contactName, phone: contactPhone }],
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "android" ? 24 : 0}
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.iconBtn}
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={24} color={colors.black} />
          </Pressable>
          <Text style={styles.title}>Action plan</Text>
          <View style={styles.iconBtn} />
        </View>

        {loading ? (
          <ActivityIndicator color={colors.black} style={{ marginTop: 40 }} />
        ) : (
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.disclaimer}>
              Paste or type what your clinician gave you. Breathe doesn’t write
              your plan or tell you what to take.
            </Text>

            {empty ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No plan text yet</Text>
                <Text style={styles.emptyBody}>
                  Add green / yellow / red notes and a contact when you have
                  them. Empty is OK — this is your notebook, not advice.
                </Text>
              </View>
            ) : null}

            <ZoneBlock
              label="Green zone"
              hint="When you’re doing well"
              value={greenText}
              onChange={setGreenText}
              accent={colors.statusGood}
              highlight={focusZone === "Green"}
            />
            <ZoneBlock
              label="Yellow zone"
              hint="Caution — follow your written plan"
              value={yellowText}
              onChange={setYellowText}
              accent={colors.statusCaution}
              highlight={focusZone === "Yellow"}
            />
            <ZoneBlock
              label="Red zone"
              hint="Danger signs your clinician listed"
              value={redText}
              onChange={setRedText}
              accent={colors.statusFlare}
              highlight={focusZone === "Red"}
            />

            <Text style={styles.section}>Clinician / clinic</Text>
            <TextInput
              value={clinician}
              onChangeText={setClinician}
              placeholder="Name or clinic"
              placeholderTextColor={colors.statusMuted}
              style={styles.input}
            />

            <Text style={styles.section}>Emergency contact</Text>
            <TextInput
              value={contactName}
              onChangeText={setContactName}
              placeholder="Name"
              placeholderTextColor={colors.statusMuted}
              style={styles.input}
            />
            <TextInput
              value={contactPhone}
              onChangeText={setContactPhone}
              placeholder="Phone"
              placeholderTextColor={colors.statusMuted}
              keyboardType="phone-pad"
              style={styles.input}
            />

            <Text style={styles.section}>Other notes</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Optional"
              placeholderTextColor={colors.statusMuted}
              multiline
              style={[styles.input, styles.multiline]}
            />

            <Pressable
              style={styles.saveBtn}
              onPress={save}
              disabled={saving}
            >
              <Text style={styles.saveText}>
                {saving ? "Saving…" : "Save plan"}
              </Text>
            </Pressable>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ZoneBlock({ label, hint, value, onChange, accent, highlight }) {
  return (
    <View
      style={[
        styles.zone,
        highlight && { borderColor: accent, borderWidth: 2 },
      ]}
    >
      <Text style={[styles.zoneLabel, { color: accent }]}>{label}</Text>
      <Text style={styles.zoneHint}>{hint}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Your clinician’s instructions…"
        placeholderTextColor={colors.statusMuted}
        multiline
        style={[styles.input, styles.multiline]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.beige },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 18,
    fontFamily: "LexendExa_700Bold",
    color: colors.black,
  },
  content: { padding: 20, paddingBottom: 48 },
  disclaimer: {
    textAlign: "center",
    color: colors.brown,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: "LexendExa_400Regular",
    marginBottom: 16,
  },
  emptyCard: {
    backgroundColor: colors.chipBg,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    padding: 14,
    marginBottom: 16,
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
  zone: {
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    padding: 12,
    marginBottom: 12,
  },
  zoneLabel: {
    fontFamily: "LexendExa_700Bold",
    fontSize: 14,
  },
  zoneHint: {
    fontFamily: "LexendExa_400Regular",
    fontSize: 12,
    color: colors.statusMuted,
    marginBottom: 8,
    marginTop: 2,
  },
  section: {
    marginTop: 8,
    marginBottom: 6,
    fontFamily: "LexendExa_700Bold",
    fontSize: 14,
    color: colors.black,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    backgroundColor: colors.chipBg,
    borderRadius: 12,
    padding: 12,
    color: colors.black,
    fontFamily: "LexendExa_400Regular",
    marginBottom: 8,
    minHeight: 44,
  },
  multiline: {
    minHeight: 88,
    textAlignVertical: "top",
  },
  saveBtn: {
    marginTop: 16,
    backgroundColor: colors.black,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  saveText: {
    color: colors.white,
    fontFamily: "LexendExa_700Bold",
    fontSize: 15,
  },
});
