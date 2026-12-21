import * as Haptics from "expo-haptics";
import { Clipboard, X, Zap } from "lucide-react-native";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { GlassSurface, MONO_FONT } from "@/components/ui";
import { formatDestinationPreview } from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";

interface ClipboardBannerProps {
  /** Concrete URL when already read (Android), or null when probed silently (iOS). */
  url: string | null;
  quickBusy?: boolean;
  onEdit: () => void;
  onQuickShorten: () => void;
  onDismiss: () => void;
}

/**
 * Floating Liquid Glass clipboard bar anchored above the bottom tab bar so
 * async clipboard detection never shifts list scroll position or causes jitter.
 */
export function ClipboardBanner({
  url,
  quickBusy = false,
  onEdit,
  onQuickShorten,
  onDismiss,
}: ClipboardBannerProps) {
  const { colors, chartTheme } = useAppTheme();
  const { t } = useI18n();
  const layout = useAdaptiveLayout();

  // Inside Expo Router <NativeTabs>, `insets.bottom` on iOS already includes the
  // floating bottom tab bar (or collapses to the home indicator when Duo moves
  // the tab bar to the vertical side strip). On Android, NativeTabs already
  // insets the screen above the bottom navigation bar.
  const bottomOffset =
    Platform.OS === "ios" ? Math.max(layout.insets.bottom + 8, 14) : 12;

  // On regular-width split screens, confine the pill to the primary pane width so
  // it never straddles the center fold.
  const horizontalStyle = layout.isRegularWidth
    ? {
        left: layout.paddingLeft,
        width: Math.min(
          440,
          Math.floor((layout.width - layout.foldGap) / 2 - layout.paddingLeft)
        ),
      }
    : {
        left: layout.paddingLeft,
        right: layout.paddingRight,
      };

  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      exiting={FadeOutDown.duration(160)}
      pointerEvents="box-none"
      style={[styles.floatingWrap, horizontalStyle, { bottom: bottomOffset }]}
    >
      <GlassSurface elevated interactive style={styles.container}>
        <Pressable
          accessibilityLabel={t("links.clipboard_a11y_edit")}
          disabled={quickBusy}
          onPress={onEdit}
          style={({ pressed }) => [
            styles.main,
            { opacity: pressed ? 0.72 : 1 },
          ]}
        >
          <View
            style={[styles.iconBox, { backgroundColor: colors.surfaceMuted }]}
          >
            <Clipboard
              color={chartTheme.linePrimary}
              size={15}
              strokeWidth={2}
            />
          </View>
          <View style={styles.textWrap}>
            <Text
              numberOfLines={1}
              style={[styles.label, { color: colors.fg }]}
            >
              {t("links.clipboard_title")}
            </Text>
            <Text
              ellipsizeMode="middle"
              numberOfLines={1}
              style={[styles.url, { color: colors.muted }]}
            >
              {url
                ? formatDestinationPreview(url)
                : t("links.clipboard_hint")}
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityLabel={t("links.clipboard_a11y_quick")}
          accessibilityRole="button"
          disabled={quickBusy}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
              () => {}
            );
            onQuickShorten();
          }}
          style={({ pressed }) => [
            styles.quickBtn,
            {
              backgroundColor: colors.primary,
              opacity: quickBusy ? 0.7 : pressed ? 0.82 : 1,
            },
          ]}
        >
          {quickBusy ? (
            <ActivityIndicator color={colors.primaryFg} size="small" />
          ) : (
            <>
              <Zap
                color={colors.primaryFg}
                fill={colors.primaryFg}
                size={12}
                strokeWidth={2}
              />
              <Text style={[styles.quickLabel, { color: colors.primaryFg }]}>
                {t("links.clipboard_shorten")}
              </Text>
            </>
          )}
        </Pressable>

        <Pressable
          accessibilityLabel={t("links.clipboard_a11y_dismiss")}
          disabled={quickBusy}
          hitSlop={8}
          onPress={onDismiss}
          style={styles.dismiss}
        >
          <X color={colors.muted} size={15} strokeWidth={2.2} />
        </Pressable>
      </GlassSurface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  floatingWrap: {
    position: "absolute",
    zIndex: 40,
    elevation: 8,
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BKLIT_RADIUS.pill,
    paddingLeft: 10,
    paddingRight: 8,
    paddingVertical: 8,
    gap: 8,
    overflow: "hidden",
  },
  main: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 36,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
    gap: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: -0.1,
  },
  url: {
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  quickBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minHeight: 34,
    minWidth: 78,
    paddingHorizontal: 12,
    borderRadius: BKLIT_RADIUS.pill,
  },
  quickLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: -0.1,
  },
  dismiss: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
});
