import React, { useState, useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { useFonts } from "expo-font";
import {
  LexendExa_400Regular,
  LexendExa_700Bold,
} from "@expo-google-fonts/lexend-exa";
import { PassionsConflict_400Regular } from "@expo-google-fonts/passions-conflict";
import { auth, db } from "./firebase";

import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import CalendarScreen from "./screens/CalendarScreen";
import AuthScreen from "./screens/AuthScreen";
import WelcomeScreen from "./screens/WelcomeScreen";
import OnboardingScreen from "./screens/OnboardingScreen";
import AccountScreen from "./screens/AccountScreen";
import SplashScreen from "./screens/SplashScreen";
import FullCalendarScreen from "./screens/FullCalendarScreen";
import TrendsScreen from "./screens/TrendsScreen";
import ActionPlanScreen from "./screens/ActionPlanScreen";
import { colors } from "./styles/theme";
import { normalizeUserProfile } from "./utils/trackLog";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName="Track"
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color }) => {
          let iconName;
          if (route.name === "Track")
            iconName = focused ? "calendar" : "calendar-outline";
          else if (route.name === "Account")
            iconName = focused ? "person" : "person-outline";
          return <Ionicons name={iconName} size={30} color={color} />;
        },
        tabBarActiveTintColor: colors.sage,
        tabBarInactiveTintColor: "gray",
        tabBarLabelPosition: "below-icon",
        tabBarLabelStyle: {
          fontSize: 14,
          fontFamily: "LexendExa_400Regular",
        },
        tabBarStyle: {
          backgroundColor: "rgba(255,253,249,0.72)",
          borderTopColor: "rgba(255,255,255,0.55)",
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        headerShown: false,
      })}
    >
      <Tab.Screen name="Track" component={CalendarScreen} />
      <Tab.Screen name="Account" component={AccountScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [welcomeName, setWelcomeName] = useState("");
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [onboardingProfile, setOnboardingProfile] = useState({});

  const [fontsLoaded] = useFonts({
    LexendExa_400Regular,
    LexendExa_700Bold,
    PassionsConflict_400Regular,
  });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setCheckingAuth(false);
      if (!nextUser) {
        setShowWelcome(false);
        setWelcomeName("");
        setOnboardingChecked(false);
        setNeedsOnboarding(false);
        setOnboardingProfile({});
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (!user?.uid || showWelcome) {
        setOnboardingChecked(false);
        return;
      }
      setOnboardingChecked(false);
      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        if (cancelled) return;
        const profile = normalizeUserProfile(
          snap.exists() ? snap.data() : {}
        );
        setOnboardingProfile(profile);
        setNeedsOnboarding(!profile.onboardingCompletedAt);
      } catch (err) {
        console.error("Onboarding check failed:", err);
        if (!cancelled) {
          setOnboardingProfile({});
          setNeedsOnboarding(true);
        }
      } finally {
        if (!cancelled) setOnboardingChecked(true);
      }
    };
    check();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, showWelcome]);

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  if (checkingAuth) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onRegister={(name) => {
          setWelcomeName(name);
          setShowWelcome(true);
        }}
      />
    );
  }

  if (showWelcome) {
    return (
      <WelcomeScreen
        displayName={welcomeName || (user && user.displayName) || ""}
        onFinish={() => setShowWelcome(false)}
      />
    );
  }

  if (!onboardingChecked) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.sage} />
      </View>
    );
  }

  if (needsOnboarding) {
    return (
      <OnboardingScreen
        initialProfile={onboardingProfile}
        onComplete={() => {
          setNeedsOnboarding(false);
          setOnboardingProfile((p) => ({
            ...p,
            onboardingCompletedAt: new Date().toISOString(),
          }));
        }}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="MainTabs" component={MainTabs} />
          <Stack.Screen name="FullCalendar" component={FullCalendarScreen} />
          <Stack.Screen name="Trends" component={TrendsScreen} />
          <Stack.Screen name="ActionPlan" component={ActionPlanScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
