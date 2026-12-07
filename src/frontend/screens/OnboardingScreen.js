import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { globalStyles, colors } from "../styles/theme";
import {
  ASTHMA_TYPES,
  normalizeAsthmaTypes,
  normalizeUserProfile,
} from "../utils/trackLog";

const STEPS = ["types", "meds", "peak", "done"];

export default function OnboardingScreen({ initialProfile, onComplete }) {
  const profile = normalizeUserProfile(initialProfile || {});
  const [step, setStep] = useState(0);
  const [asthmaTypes, setAsthmaTypes] = useState(profile.asthmaTypes);
  const [rescueName, setRescueName] = useState(profile.meds.rescueName);
  const [controllerName, setControllerName] = useState(
    profile.meds.controllerName
  );
  const [peakBest, setPeakBest] = useState(
    profile.peakPersonalBest != null ? String(profile.peakPersonalBest) : ""
  );
  const [saving, setSaving] = useState(false);

  const toggleType = (id) => {
    setAsthmaTypes((prev) => {
      const next = prev.includes(id)
        ? prev.filter((t) => t !== id)
        : [...prev, id];
      return normalizeAsthmaTypes(next);
    });
  };

  const finish = async (partial = {}) => {
    const user = auth.currentUser;
    if (!user?.uid) {
      onComplete?.();
      return;
    }
    setSaving(true);
    try {
      let peakPersonalBest = null;
      const trimmedPeak = (partial.peakBest ?? peakBest).trim();
      if (trimmedPeak) {
        const n = Number(trimmedPeak);
        if (!Number.isFinite(n) || n <= 0) {
          Alert.alert("Peak personal best", "Enter a positive number, or leave blank.");
          setSaving(false);
          return;
        }
        peakPersonalBest = Math.round(n);
      }
      await setDoc(
        doc(db, "users", user.uid),
        {
          asthmaTypes: normalizeAsthmaTypes(
            partial.asthmaTypes ?? asthmaTypes
          ),
          meds: {
            rescueName: (partial.rescueName ?? rescueName).trim(),
            controllerName: (partial.controllerName ?? controllerName).trim(),
          },
          peakPersonalBest,
          onboardingCompletedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      onComplete?.();
    } catch (err) {
      Alert.alert("Couldn’t save", err.message || "Try again.");
    } finally {
      setSaving(false);
    }
  };

  const skipAll = () => finish({ peakBest: "" });

  const next = () => {
    if (step >= STEPS.length - 2) {
      finish();
      return;
    }
    setStep((s) => s + 1);
  };

  const back = () => setStep((s) => Math.max(0, s - 1));

  const stepKey = STEPS[step];

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.brand}>Breathe</Text>
        <Text style={styles.progress}>{`Step ${step + 1} of 3`}</Text>

        {stepKey === "types" ? (
          <>
            <Text style={styles.heading}>Your asthma type</Text>
            <Text style={styles.sub}>
              Optional. Mixed is OK. Track will suggest matching triggers first —
              the full list stays available.
            </Text>
            <View style={styles.chipRow}>
              {ASTHMA_TYPES.map((t) => {
                const selected = asthmaTypes.includes(t.id);
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => toggleType(t.id)}
                    style={[styles.chip, selected && styles.chipSelected]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected,
                      ]}
                    >
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {stepKey === "meds" ? (
          <>
            <Text style={styles.heading}>Med nicknames</Text>
            <Text style={styles.sub}>
              Optional names you use day to day. You can change these later in
              Account.
            </Text>
            <Text style={styles.label}>Rescue</Text>
            <TextInput
              value={rescueName}
              onChangeText={setRescueName}
              placeholder="e.g. Albuterol"
              placeholderTextColor={colors.statusMuted}
              style={globalStyles.textInput}
            />
            <Text style={styles.label}>Controller</Text>
            <TextInput
              value={controllerName}
              onChangeText={setControllerName}
              placeholder="e.g. Symbicort"
              placeholderTextColor={colors.statusMuted}
              style={globalStyles.textInput}
            />
          </>
        ) : null}

        {stepKey === "peak" ? (
          <>
            <Text style={styles.heading}>Peak flow personal best</Text>
            <Text style={styles.sub}>
              Optional. Best reading over a couple of good weeks (L/min). Used
              only to show zones — not advice.
            </Text>
            <TextInput
              value={peakBest}
              onChangeText={(t) => setPeakBest(t.replace(/[^\d]/g, ""))}
              placeholder="e.g. 450"
              placeholderTextColor={colors.statusMuted}
              keyboardType="number-pad"
              style={globalStyles.textInput}
            />
            <Text style={styles.teaser}>
              Reminders stay off by default. You can turn them on later in
              Account when that lands.
            </Text>
          </>
        ) : null}

        {saving ? (
          <ActivityIndicator color={colors.black} style={{ marginTop: 20 }} />
        ) : (
          <View style={styles.actions}>
            {step > 0 ? (
              <Pressable onPress={back} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>Back</Text>
              </Pressable>
            ) : (
              <Pressable onPress={skipAll} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>Skip for now</Text>
              </Pressable>
            )}
            <Pressable onPress={next} style={globalStyles.button}>
              <Text style={globalStyles.buttonText}>
                {step >= STEPS.length - 2 ? "Finish" : "Continue"}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.beige,
  },
  content: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 72,
    paddingBottom: 40,
  },
  brand: {
    fontSize: 42,
    color: colors.black,
    fontFamily: "PassionsConflict_400Regular",
    textAlign: "center",
    marginBottom: 8,
  },
  progress: {
    textAlign: "center",
    color: colors.statusMuted,
    fontSize: 13,
    fontFamily: "LexendExa_400Regular",
    marginBottom: 24,
  },
  heading: {
    fontSize: 22,
    fontFamily: "LexendExa_700Bold",
    color: colors.black,
    textAlign: "center",
    marginBottom: 8,
  },
  sub: {
    textAlign: "center",
    color: colors.brown,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: "LexendExa_400Regular",
    marginBottom: 20,
  },
  label: {
    color: colors.black,
    fontFamily: "LexendExa_400Regular",
    marginBottom: 6,
    marginTop: 4,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: colors.chipBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    minHeight: 40,
    justifyContent: "center",
  },
  chipSelected: {
    backgroundColor: colors.chipSelected,
    borderColor: colors.black,
  },
  chipText: {
    color: colors.brown,
    fontSize: 14,
    fontFamily: "LexendExa_400Regular",
  },
  chipTextSelected: {
    color: colors.black,
  },
  teaser: {
    marginTop: 12,
    textAlign: "center",
    color: colors.statusMuted,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "LexendExa_400Regular",
  },
  actions: {
    marginTop: 28,
    gap: 8,
  },
  secondaryBtn: {
    alignItems: "center",
    paddingVertical: 12,
  },
  secondaryText: {
    color: colors.brown,
    fontSize: 15,
    fontFamily: "LexendExa_400Regular",
    textDecorationLine: "underline",
  },
});
