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
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { updateProfile, updatePassword, signOut } from "firebase/auth";
import { globalStyles, colors } from "../styles/theme";
import { ASTHMA_TYPES, normalizeAsthmaTypes } from "../utils/trackLog";

export default function AccountScreen() {
  const user = auth.currentUser;
  const [displayName, setDisplayName] = useState(user.displayName || "");
  const [newPassword, setNewPassword] = useState("");
  const [asthmaTypes, setAsthmaTypes] = useState([]);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingTypes, setSavingTypes] = useState(false);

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
        const data = snap.exists() ? snap.data() : {};
        setAsthmaTypes(normalizeAsthmaTypes(data.asthmaTypes));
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
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.beige }}
        contentContainerStyle={{
          padding: 20,
          paddingBottom: 48,
          justifyContent: "center",
          flexGrow: 1,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[globalStyles.title, { textAlign: "center" }]}>Account</Text>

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
          <ActivityIndicator color={colors.sage} style={{ marginVertical: 12 }} />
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
  );
}

const styles = StyleSheet.create({
  hint: {
    textAlign: "center",
    color: colors.statusMuted,
    fontSize: 13,
    marginBottom: 12,
    fontFamily: "LexendExa_400Regular",
    lineHeight: 18,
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
    borderColor: "#DDD4C6",
    minHeight: 40,
    justifyContent: "center",
  },
  typeChipSelected: {
    backgroundColor: colors.chipSelected,
    borderColor: colors.sage,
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
