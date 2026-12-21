import * as Haptics from "expo-haptics";
import { X } from "lucide-react-native";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaInsetsContext,
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";
import { useI18n } from "@/lib/i18n/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";
import { Hairline } from "./bklit-card";
import { GlassSurface, LIQUID_GLASS_ENABLED } from "./glass-surface";

const ZERO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 } as const;

/**
 * Container for native modal/pageSheet routes:
 * - On iOS, mounts a nested SafeAreaProvider so centered inner-display sheets
 *   measure their own local UIKit safeAreaInsets instead of inheriting the root
 *   window's vertical-bar insets, while outer-display sheets still clear side bars.
 * - On Android, applies SafeAreaView once and zeroes child inset context so inner
 *   scroll containers and bottom bars never double-apply safe-area padding.
 */
export function ModalSheetContainer({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  if (Platform.OS === "ios") {
    return (
      <SafeAreaProvider
        style={[styles.container, { backgroundColor: colors.bg }]}
      >
        {children}
      </SafeAreaProvider>
    );
  }
  return (
    <SafeAreaView
      edges={["top", "bottom", "left", "right"]}
      style={[styles.container, { backgroundColor: colors.bg }]}
    >
      <SafeAreaInsetsContext.Provider value={ZERO_INSETS}>
        {children}
      </SafeAreaInsetsContext.Provider>
    </SafeAreaView>
  );
}

interface ModalSheetHeaderProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  closeDisabled?: boolean;
  /** Primary pill CTA on the trailing side (e.g. "Create" / "Save"). */
  primaryAction?: {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    loading?: boolean;
  };
  /** When there is no primary action, place the close button on the right. */
  closePlacement?: "left" | "right";
  showGrabber?: boolean;
}

export function ModalSheetHeader({
  title,
  subtitle,
  onClose,
  closeDisabled = false,
  primaryAction,
  closePlacement,
  showGrabber = Platform.OS === "ios",
}: ModalSheetHeaderProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const layout = useAdaptiveLayout();
  const placement = closePlacement ?? (primaryAction ? "left" : "right");

  const closeButton = (
    <Pressable
      accessibilityLabel={t("common.close")}
      accessibilityRole="button"
      disabled={closeDisabled}
      hitSlop={8}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onClose();
      }}
      style={({ pressed }) => ({
        opacity: closeDisabled ? 0.38 : pressed && !LIQUID_GLASS_ENABLED ? 0.72 : 1,
      })}
    >
      <GlassSurface
        fallbackBackgroundColor={colors.surfaceMuted}
        interactive
        style={styles.closeBtn}
      >
        <X color={colors.fg} size={17} strokeWidth={2.3} />
      </GlassSurface>
    </Pressable>
  );

  const primaryDisabled = Boolean(
    primaryAction?.disabled || primaryAction?.loading
  );

  const primaryButton = primaryAction ? (
    <Pressable
      accessibilityLabel={primaryAction.label}
      accessibilityRole="button"
      accessibilityState={{
        disabled: primaryDisabled,
        busy: Boolean(primaryAction.loading),
      }}
      disabled={primaryDisabled}
      hitSlop={6}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        primaryAction.onPress();
      }}
      style={({ pressed }) => ({
        opacity: primaryDisabled
          ? 0.42
          : pressed && !LIQUID_GLASS_ENABLED
            ? 0.8
            : 1,
      })}
    >
      <GlassSurface
        fallbackBackgroundColor={colors.primary}
        hideFallbackBorder
        interactive={!primaryDisabled}
        style={styles.primaryPill}
        tintColor={primaryDisabled ? undefined : colors.primary}
      >
        {primaryAction.loading ? (
          <ActivityIndicator
            color={primaryDisabled && LIQUID_GLASS_ENABLED ? colors.fg : colors.primaryFg}
            size="small"
          />
        ) : (
          <Text
            maxFontSizeMultiplier={1.35}
            style={[
              styles.primaryLabel,
              {
                color:
                  primaryDisabled && LIQUID_GLASS_ENABLED
                    ? colors.muted
                    : colors.primaryFg,
              },
            ]}
          >
            {primaryAction.label}
          </Text>
        )}
      </GlassSurface>
    </Pressable>
  ) : null;

  return (
    <View style={[styles.headerRoot, { backgroundColor: colors.bg }]}>
      {showGrabber ? (
        <View style={styles.grabberRow}>
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
        </View>
      ) : null}

      <View
        style={[
          styles.bar,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
          },
        ]}
      >
        <View style={styles.sideLeft}>
          {placement === "left" ? closeButton : null}
        </View>

        <View style={styles.center}>
          <Text
            maxFontSizeMultiplier={1.35}
            numberOfLines={1}
            style={[styles.title, { color: colors.fg }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              maxFontSizeMultiplier={1.35}
              numberOfLines={1}
              style={[styles.subtitle, { color: colors.muted }]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={styles.sideRight}>
          {primaryButton ?? (placement === "right" ? closeButton : null)}
        </View>
      </View>

      <Hairline insetLeft={0} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRoot: {
    width: "100%",
  },
  grabberRow: {
    alignItems: "center",
    paddingTop: 9,
    paddingBottom: 2,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 54,
    paddingVertical: 8,
    gap: 8,
  },
  sideLeft: {
    width: 86,
    alignItems: "flex-start",
    justifyContent: "center",
  },
  sideRight: {
    width: 86,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: "500",
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  primaryPill: {
    minWidth: 74,
    height: 36,
    paddingHorizontal: 16,
    borderRadius: BKLIT_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  primaryLabel: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: -0.1,
  },
});
