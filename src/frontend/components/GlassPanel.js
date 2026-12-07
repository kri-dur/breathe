import React from "react";
import { View, StyleSheet, Platform } from "react-native";
import { BlurView } from "expo-blur";
import { glass } from "../styles/theme";

/**
 * Material-only frosted shell. Wrap existing chrome — do not change layout.
 * Blur + translucent fill + soft highlight rim + optional soft shadow.
 */
export default function GlassPanel({
  children,
  style,
  contentStyle,
  intensity = glass.blurIntensity,
  tint = "light",
  radius = glass.radiusCard,
  highlight = true,
  shadow = true,
  pointerEvents,
  accessibilityRole,
  accessibilityLabel,
  accessibilityHint,
  ...rest
}) {
  return (
    <View
      style={[
        styles.shell,
        shadow && styles.softShadow,
        {
          borderRadius: radius,
          borderColor: glass.border,
          backgroundColor: glass.fill,
        },
        style,
      ]}
      pointerEvents={pointerEvents}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      {...rest}
    >
      <BlurView
        intensity={intensity}
        tint={tint}
        style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        {...(Platform.OS === "android"
          ? { experimentalBlurMethod: "dimezisBlurView" }
          : null)}
      />
      {/* Soft refraction rim — brighter top edge */}
      {highlight ? (
        <View
          pointerEvents="none"
          style={[
            styles.highlight,
            {
              borderRadius: radius,
              borderColor: glass.highlight,
            },
          ]}
        />
      ) : null}
      <View style={[styles.content, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
  },
  softShadow: {
    ...Platform.select({
      ios: {
        shadowColor: "#5C534A",
        shadowOpacity: 0.12,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      },
      android: {
        elevation: 3,
      },
      default: {},
    }),
  },
  highlight: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: "transparent",
  },
  content: {
    // Callers opt into flex via contentStyle (e.g. day card shell).
  },
});
