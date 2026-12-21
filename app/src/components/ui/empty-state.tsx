import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AlertTriangle, RotateCw } from "lucide-react-native";
import { useI18n } from "@/lib/i18n/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";
import { BklitButton } from "./button";

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.empty}>
      <View
        style={[
          styles.emptyIcon,
          {
            backgroundColor: colors.surfaceMuted,
            borderColor: colors.border,
          },
        ]}
      >
        {icon}
      </View>
      <Text style={[styles.emptyTitle, { color: colors.fg }]}>{title}</Text>
      {description ? (
        <Text style={[styles.emptyDesc, { color: colors.muted }]}>
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <BklitButton
          label={actionLabel}
          onPress={onAction}
          size="sm"
          style={styles.emptyBtn}
          variant="secondary"
        />
      ) : null}
    </View>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: colors.negativeBg,
          borderColor: colors.negative,
        },
      ]}
    >
      <AlertTriangle color={colors.negative} size={16} strokeWidth={2} />
      <Text style={[styles.bannerText, { color: colors.fg }]}>{message}</Text>
      {onRetry ? (
        <Pressable
          accessibilityLabel={t("common.retry")}
          hitSlop={8}
          onPress={onRetry}
          style={styles.retryBtn}
        >
          <RotateCw color={colors.negative} size={15} strokeWidth={2.2} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 56,
    gap: 8,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: -0.2,
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  emptyBtn: {
    marginTop: 8,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: BKLIT_RADIUS.control,
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: "continuous",
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  retryBtn: {
    padding: 4,
  },
});
