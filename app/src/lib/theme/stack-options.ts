import {
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import { Platform } from "react-native";
import type { BklitSurfaceTokens } from "./tokens";

const USE_LIQUID_GLASS_NAV =
  Platform.OS === "ios" &&
  isGlassEffectAPIAvailable() &&
  isLiquidGlassAvailable();

export function buildNativeStackScreenOptions(colors: BklitSurfaceTokens) {
  // On iOS 26+ (Liquid Glass), omit explicit `headerTransparent` and title font
  // overrides so Expo Router's `usesSystemBackground` path stays enabled, keeping
  // `scrollEdgeAppearance.backgroundColor = nil` and native top scroll edge effects.
  if (USE_LIQUID_GLASS_NAV) {
    return {
      contentStyle: { backgroundColor: colors.bg },
      headerTintColor: colors.fg,
      headerShadowVisible: false,
      headerLargeTitleShadowVisible: false,
    };
  }

  return {
    contentStyle: { backgroundColor: colors.bg },
    headerTintColor: colors.fg,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerTitleStyle: {
      color: colors.fg,
      fontWeight: "600" as const,
    },
    headerLargeTitleStyle: {
      color: colors.fg,
      fontWeight: "700" as const,
    },
    ...(Platform.OS === "ios"
      ? {
          headerTransparent: true,
        }
      : {
          headerStyle: { backgroundColor: colors.bg },
        }),
  };
}
