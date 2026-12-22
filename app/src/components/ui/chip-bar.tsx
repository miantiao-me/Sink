import * as Haptics from "expo-haptics";
import { X } from "lucide-react-native";
import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";
import { MONO_FONT } from "./rows";

interface FilterPillProps {
  label: string;
  active?: boolean;
  mono?: boolean;
  count?: number;
  icon?: ReactNode;
  removable?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function FilterPill({
  label,
  active = false,
  mono = false,
  count,
  icon,
  removable = false,
  onPress,
  style,
}: FilterPillProps) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      hitSlop={4}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: active ? colors.primary : colors.card,
          borderColor: active ? colors.primary : colors.border,
          opacity: pressed ? 0.78 : 1,
        },
        style,
      ]}
    >
      {icon}
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          mono && styles.mono,
          { color: active ? colors.primaryFg : colors.fg },
        ]}
      >
        {label}
      </Text>
      {count !== undefined ? (
        <Text
          style={[
            styles.count,
            { color: active ? colors.primaryFg : colors.muted },
          ]}
        >
          {count}
        </Text>
      ) : null}
      {removable ? (
        <X
          color={active ? colors.primaryFg : colors.muted}
          size={13}
          strokeWidth={2.2}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BKLIT_RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: -0.1,
  },
  mono: {
    fontFamily: MONO_FONT,
    fontSize: 12,
  },
  count: {
    fontSize: 11,
    fontWeight: "500",
    opacity: 0.78,
    fontVariant: ["tabular-nums"],
  },
});
