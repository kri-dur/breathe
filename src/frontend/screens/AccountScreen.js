import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Button,
  Alert,
  StyleSheet,
  Pressable,
  TouchableWithoutFeedback,
  Keyboard,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { updateProfile, updatePassword, signOut } from "firebase/auth";
import { globalStyles, colors } from "../styles/theme";
import {
  ASTHMA_TYPES,
  normalizeAsthmaTypes,
  normalizeUserProfile,
} from "../utils/trackLog";

export default function AccountScreen() {
  const navigation = useNavigation();
  const user = auth.currentUser;
  const [displayName, setDisplayName] = useState(user.displayName || "");
  const [newPassword, setNewPassword] = useState("");
  const [asthmaTypes, setAsthmaTypes] = useState([]);
  const [rescueName, setRescueName] = useState("");
  const [controllerName, setControllerName] = useState("");
  const [peakBest, setPeakBest] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingTypes, setSavingTypes] = useState(false);
  const [savingExtras, setSavingExtras] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!user?.uid) {
        setLoadingProfile(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (cancelled) return;
        const profile = normalizeUserProfile(
          snap.exists() ? snap.data() : {}
        );
        setAsthmaTypes(profile.asthmaTypes);
        setRescueName(profile.meds.rescueName);
        setControllerName(profile.meds.controllerName);
        setPeakBest(
          profile.peakPersonalBest != null
            ? String(profile.peakPersonalBest)
            : ""
        );
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to load profile:", err);
        }
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const handleUpdateName = async () => {
    try {
      await updateProfile(user, { displayName });
      await setDoc(
        doc(db, "users", user.uid),
        { name: displayName },
        { merge: true }
      );
      Alert.alert("Success", "Name updated successfully.");
    } catch (err) {
      Alert.alert("Error", err.message);
    }
  };

  const toggleAsthmaType = async (id) => {
    const next = asthmaTypes.includes(id)
      ? asthmaTypes.filter((t) => t !== id)
      : [...asthmaTypes, id];
    const normalized = normalizeAsthmaTypes(next);
    setAsthmaTypes(normalized);
    setSavingTypes(true);
    try {
      await setDoc(
        doc(db, "users", user.uid),
        { asthmaTypes: normalized },
        { merge: true }
      );
    } catch (err) {
      Alert.alert("Error", err.message || "Couldn’t save asthma types.");
    } finally {
      setSavingTypes(false);
    }
  };

  const saveTrackingExtras = async () => {
    setSavingExtras(true);
    try {
      let peakPersonalBest = null;
      const trimmed = peakBest.trim();
      if (trimmed) {
        const n = Number(trimmed);
        if (!Number.isFinite(n) || n <= 0) {
          Alert.alert(
            "Peak personal best",
            "Enter a positive number, or clear the field."
          );
          setSavingExtras(false);
          return;
        }
        peakPersonalBest = Math.round(n);
      }
      await setDoc(
        doc(db, "users", user.uid),
        {
          meds: {
            rescueName: rescueName.trim(),
            controllerName: controllerName.trim(),
          },
          peakPersonalBest,
        },
        { merge: true }
      );
      Alert.alert("Saved", "Medications and peak personal best updated.");
    } catch (err) {
      Alert.alert("Error", err.message || "Couldn’t save.");
    } finally {
      setSavingExtras(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (newPassword.length < 6) {
      Alert.alert("Error", "Password should be at least 6 characters.");
      return;
    }
    try {
      await updatePassword(user, newPassword);
      setNewPassword("");
      Alert.alert(
        "Success",
        "Password updated successfully.\n\nIf you use a password manager, update the saved password there."
      );
    } catch (err) {
      Alert.alert("Error", err.message);
    }
  };

  const handleLogout = () => {
    signOut(auth);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[globalStyles.title, { textAlign: "center" }]}>
          Account
        </Text>

        <View style={styles.linkRow}>
          <Pressable
            style={styles.trendsLink}
            onPress={() => navigation.navigate("Trends")}
            accessibilityRole="button"
            accessibilityLabel="Open week trends and export"
          >
            <Text style={styles.trendsLinkText}>Week & export</Text>
          </Pressable>
          <Pressable
            style={styles.trendsLink}
            onPress={() => navigation.navigate("ActionPlan")}
            accessibilityRole="button"
            accessibilityLabel="Open my action plan"
          >
            <Text style={styles.trendsLinkText}>Action plan</Text>
          </Pressable>
        </View>
        <Text style={styles.lockNote}>
          Past Track days stay locked until you confirm edit — so history you
          share stays trustworthy. Action plan text is yours / your
          clinician’s only.
        </Text>

        <Text style={[globalStyles.sectionHeader, { textAlign: "center" }]}>
          Change Display Name
        </Text>
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          style={globalStyles.textInput}
        />
        <Pressable style={globalStyles.button} onPress={handleUpdateName}>
          <Text style={globalStyles.buttonText}>Update Name</Text>
        </Pressable>

        <Text
          style={[
            globalStyles.sectionHeader,
            { textAlign: "center", marginTop: 30 },
          ]}
        >
          Asthma type
        </Text>
        <Text style={styles.hint}>
          Optional. Pick any that fit — mixed is OK. Track will suggest matching
          triggers first; the full list always stays available.
        </Text>
        {loadingProfile ? (
          <ActivityIndicator
            color={colors.black}
            style={{ marginVertical: 12 }}
          />
        ) : (
          <View style={styles.typeRow}>
            {ASTHMA_TYPES.map((t) => {
              const selected = asthmaTypes.includes(t.id);
              return (
                <Pressable
                  key={t.id}
                  onPress={() => !savingTypes && toggleAsthmaType(t.id)}
                  disabled={savingTypes}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.typeChip, selected && styles.typeChipSelected]}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      selected && styles.typeChipTextSelected,
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text
          style={[
            globalStyles.sectionHeader,
            { textAlign: "center", marginTop: 30 },
          ]}
        >
          My medications
        </Text>
        <Text style={styles.hint}>Nicknames for rescue and controller.</Text>
        <Text style={styles.fieldLabel}>Rescue</Text>
        <TextInput
          value={rescueName}
          onChangeText={setRescueName}
          placeholder="e.g. Albuterol"
          placeholderTextColor={colors.statusMuted}
          style={globalStyles.textInput}
        />
        <Text style={styles.fieldLabel}>Controller</Text>
        <TextInput
          value={controllerName}
          onChangeText={setControllerName}
          placeholder="e.g. Symbicort"
          placeholderTextColor={colors.statusMuted}
          style={globalStyles.textInput}
        />

        <Text
          style={[
            globalStyles.sectionHeader,
            { textAlign: "center", marginTop: 20 },
          ]}
        >
          Peak flow personal best
        </Text>
        <Text style={styles.hint}>
          L/min. Used only to show zones on trends/export — not advice.
        </Text>
        <TextInput
          value={peakBest}
          onChangeText={(t) => setPeakBest(t.replace(/[^\d]/g, ""))}
          placeholder="e.g. 450"
          placeholderTextColor={colors.statusMuted}
          keyboardType="number-pad"
          style={globalStyles.textInput}
        />
        <Pressable
          style={globalStyles.button}
          onPress={saveTrackingExtras}
          disabled={savingExtras}
        >
          <Text style={globalStyles.buttonText}>
            {savingExtras ? "Saving…" : "Save meds & peak best"}
          </Text>
        </Pressable>

        <Text
          style={[
            globalStyles.sectionHeader,
            { textAlign: "center", marginTop: 30 },
          ]}
        >
          Change Password
        </Text>
        <TextInput
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          placeholder="New password"
          style={globalStyles.textInput}
        />
        <Pressable style={globalStyles.button} onPress={handleUpdatePassword}>
          <Text style={globalStyles.buttonText}>Update Password</Text>
        </Pressable>

        <View style={{ marginTop: 40 }}>
          <Button title="Log Out" color="#d90429" onPress={handleLogout} />
        </View>
      </ScrollView>
    </TouchableWithoutFeedback>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.beige,
  },
  scroll: {
    flex: 1,
    backgroundColor: colors.beige,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 48,
    justifyContent: "center",
    flexGrow: 1,
  },
  linkRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginBottom: 8,
  },
  trendsLink: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.chipSelected,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.black,
  },
  trendsLinkText: {
    color: colors.black,
    fontFamily: "LexendExa_700Bold",
    fontSize: 14,
  },
  lockNote: {
    textAlign: "center",
    color: colors.statusMuted,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 16,
    fontFamily: "LexendExa_400Regular",
  },
  hint: {
    textAlign: "center",
    color: colors.statusMuted,
    fontSize: 13,
    marginBottom: 12,
    fontFamily: "LexendExa_400Regular",
    lineHeight: 18,
  },
  fieldLabel: {
    color: colors.black,
    fontFamily: "LexendExa_400Regular",
    marginBottom: 4,
  },
  typeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  typeChip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: colors.chipBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5DED2",
    minHeight: 40,
    justifyContent: "center",
  },
  typeChipSelected: {
    backgroundColor: colors.chipSelected,
    borderColor: colors.black,
  },
  typeChipText: {
    color: colors.brown,
    fontSize: 14,
    fontFamily: "LexendExa_400Regular",
  },
  typeChipTextSelected: {
    color: colors.black,
  },
});
