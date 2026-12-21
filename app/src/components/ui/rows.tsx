import type { ReactNode } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { ChevronRight } from "lucide-react-native";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_SPACING } from "@/lib/theme/tokens";

export function FieldRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.fg }]}>{label}</Text>
      <View style={styles.fieldRight}>{children}</View>
    </View>
  );
}

export function ValueRow({
  label,
  value,
  mono = false,
  onPress,
  right,
}: {
  label: string;
  value?: string;
  mono?: boolean;
  onPress?: () => void;
  right?: ReactNode;
}) {
  const { colors } = useAppTheme();

  const inner = (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.fg }]}>{label}</Text>
      <View style={styles.valueRight}>
        {right ?? (
          <Text
            numberOfLines={2}
            style={[
              styles.value,
              mono && styles.mono,
              { color: colors.muted },
            ]}
          >
            {value}
          </Text>
        )}
        {onPress ? (
          <ChevronRight color={colors.subtle} size={16} strokeWidth={2} />
        ) : null}
      </View>
    </View>
  );

  if (!onPress) return inner;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.surfacePressed : "transparent",
      })}
    >
      {inner}
    </Pressable>
  );
}

export function ToggleRow({
  title,
  caption,
  value,
  onValueChange,
}: {
  title: string;
  caption?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
}) {
  const { colors, chartTheme } = useAppTheme();
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleText}>
        <Text style={[styles.label, { color: colors.fg }]}>{title}</Text>
        {caption ? (
          <Text numberOfLines={2} style={[styles.caption, { color: colors.muted }]}>
            {caption}
          </Text>
        ) : null}
      </View>
      <Switch
        ios_backgroundColor={colors.segmentTrack}
        onValueChange={onValueChange}
        thumbColor={Platform.OS === "android" ? "#ffffff" : undefined}
        trackColor={{
          false: colors.segmentTrack,
          true: chartTheme.linePrimary,
        }}
        value={value}
      />
    </View>
  );
}

export function ActionRow({
  icon,
  title,
  subtitle,
  trailing,
  destructive = false,
  showChevron = false,
  onPress,
}: {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  destructive?: boolean;
  showChevron?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();

  const body = (
    <View style={styles.row}>
      <View style={styles.actionLeft}>
        {icon ? (
          <View
            style={[
              styles.iconChip,
              {
                backgroundColor: destructive
                  ? colors.negativeBg
                  : colors.surfaceMuted,
              },
            ]}
          >
            {icon}
          </View>
        ) : null}
        <View style={styles.actionText}>
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              { color: destructive ? colors.negative : colors.fg },
            ]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={1}
              style={[styles.caption, { color: colors.muted }]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={styles.actionRight}>
        {trailing}
        {showChevron ? (
          <ChevronRight color={colors.subtle} size={16} strokeWidth={2} />
        ) : null}
      </View>
    </View>
  );

  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.surfacePressed : "transparent",
      })}
    >
      {body}
    </Pressable>
  );
}

export const MONO_FONT = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    minHeight: 50,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 11,
    minHeight: 52,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontSize: 15,
    fontWeight: "500",
    letterSpacing: -0.1,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
  },
  fieldRight: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  valueRight: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
  },
  value: {
    fontSize: 14,
    textAlign: "right",
    flexShrink: 1,
    fontVariant: ["tabular-nums"],
  },
  mono: {
    fontFamily: MONO_FONT,
    fontSize: 13,
  },
  actionLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  actionText: {
    flex: 1,
    gap: 2,
  },
  actionRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconChip: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
});
