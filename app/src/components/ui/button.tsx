import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";

type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";

interface BklitButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function BklitButton({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
}: BklitButtonProps) {
  const { colors } = useAppTheme();
  const isDisabled = disabled || loading;

  const palette = {
    primary: {
      bg: colors.primary,
      fg: colors.primaryFg,
      border: "transparent",
    },
    secondary: {
      bg: colors.surfaceMuted,
      fg: colors.fg,
      border: colors.border,
    },
    ghost: {
      bg: "transparent",
      fg: colors.fg,
      border: "transparent",
    },
    destructive: {
      bg: colors.negativeBg,
      fg: colors.negative,
      border: "transparent",
    },
  }[variant];

  const height = size === "sm" ? 36 : size === "lg" ? 50 : 44;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          height,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: variant === "secondary" ? StyleSheet.hairlineWidth : 0,
          opacity: isDisabled ? 0.42 : pressed ? 0.8 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} size="small" />
      ) : (
        <>
          {icon}
          <Text
            numberOfLines={1}
            style={[
              size === "sm" ? styles.labelSm : styles.labelMd,
              { color: palette.fg },
            ]}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

interface IconButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
  children: ReactNode;
  variant?: "surface" | "ghost" | "primary";
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  onPress,
  accessibilityLabel,
  children,
  variant = "surface",
  size = 40,
  disabled = false,
  style,
}: IconButtonProps) {
  const { colors } = useAppTheme();

  const bg =
    variant === "primary"
      ? colors.primary
      : variant === "surface"
        ? colors.card
        : "transparent";

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      disabled={disabled}
      hitSlop={6}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.iconButton,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          borderColor: variant === "surface" ? colors.border : "transparent",
          borderWidth: variant === "surface" ? StyleSheet.hairlineWidth : 0,
          opacity: disabled ? 0.4 : pressed ? 0.72 : 1,
          transform: [{ scale: pressed && !disabled ? 0.94 : 1 }],
        },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
  },
  fullWidth: {
    width: "100%",
  },
  labelMd: {
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  labelSm: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: -0.1,
  },
  iconButton: {
    alignItems: "center",
    justifyContent: "center",
  },
});
