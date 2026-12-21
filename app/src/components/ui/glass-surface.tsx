import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
  type GlassStyle,
} from "expo-glass-effect";
import { type ReactNode, useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useAppTheme } from "@/lib/theme/provider";

export const LIQUID_GLASS_ENABLED =
  Platform.OS === "ios" &&
  isGlassEffectAPIAvailable() &&
  isLiquidGlassAvailable();

interface GlassSurfaceProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** `regular` for general controls/overlays; `clear` only over rich media like camera. */
  glassStyle?: GlassStyle;
  /** Enables tactile Liquid Glass touch response on interactive buttons/pills. */
  interactive?: boolean;
  /** Optional accent tint (reserve sparingly for primary actions or status). */
  tintColor?: string;
  /** Fallback solid/translucent background when Liquid Glass isn't available. */
  fallbackBackgroundColor?: string;
  /** Hide hairline border in fallback mode (e.g. solid tinted primary pills). */
  hideFallbackBorder?: boolean;
  elevated?: boolean;
}

/**
 * Unified floating control surface: renders native iOS 26+ Liquid Glass where
 * available and falls back to crisp elevated Bklit surfaces on Android / older iOS.
 * Reserve strictly for navigation, floating controls, and overlays — never content cards.
 */
export function GlassSurface({
  children,
  style,
  glassStyle = "regular",
  interactive = false,
  tintColor,
  fallbackBackgroundColor,
  hideFallbackBorder = false,
  elevated = false,
}: GlassSurfaceProps) {
  const { colors, scheme, isDark } = useAppTheme();
  const [reduceTransparency, setReduceTransparency] = useState(false);

  useEffect(() => {
    if (!LIQUID_GLASS_ENABLED) return;
    let mounted = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((enabled) => {
        if (mounted) setReduceTransparency(enabled);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceTransparencyChanged",
      setReduceTransparency
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  if (LIQUID_GLASS_ENABLED && !reduceTransparency) {
    return (
      <GlassView
        colorScheme={scheme}
        glassEffectStyle={glassStyle}
        isInteractive={interactive}
        style={[elevated && styles.shadow, style]}
        tintColor={tintColor}
      >
        {children}
      </GlassView>
    );
  }

  const fallbackBg =
    fallbackBackgroundColor ??
    tintColor ??
    (isDark ? "rgba(26, 26, 30, 0.94)" : "rgba(255, 255, 255, 0.96)");

  return (
    <View
      style={[
        {
          backgroundColor: fallbackBg,
          borderColor: hideFallbackBorder ? "transparent" : colors.border,
          borderWidth: hideFallbackBorder ? 0 : StyleSheet.hairlineWidth,
        },
        elevated && styles.shadow,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: "#000000",
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
