import type { ReactNode } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

interface BklitCardProps {
  title?: string;
  note?: string;
  right?: ReactNode;
  padded?: boolean;
  /** Chart cards use slightly tighter horizontal padding so Skia axes breathe. */
  variant?: "default" | "chart";
  dangerBorder?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

export function BklitCard({
  title,
  note,
  right,
  padded = false,
  variant = "default",
  dangerBorder = false,
  style,
  children,
}: BklitCardProps) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: dangerBorder ? colors.negative : colors.border,
          borderWidth: dangerBorder ? 1 : StyleSheet.hairlineWidth,
        },
        variant === "chart" && styles.chartCard,
        padded && styles.padded,
        style,
      ]}
    >
      {title || note || right ? (
        <View
          style={[
            styles.cardHeader,
            variant === "chart" && styles.chartHeader,
          ]}
        >
          <View style={styles.cardHeaderText}>
            {title ? (
              <Text style={[styles.cardTitle, { color: colors.fg }]}>
                {title}
              </Text>
            ) : null}
            {note ? (
              <Text style={[styles.cardNote, { color: colors.muted }]}>
                {note}
              </Text>
            ) : null}
          </View>
          {right ? <View style={styles.cardHeaderRight}>{right}</View> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function SectionLabel({
  children,
  style,
}: {
  children: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.sectionWrap, style]}>
      <Text style={[styles.sectionLabel, { color: colors.muted }]}>
        {children}
      </Text>
    </View>
  );
}

export function Hairline({
  insetLeft = BKLIT_SPACING.cardPad,
  insetRight = 0,
}: {
  insetLeft?: number;
  insetRight?: number;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: colors.border,
        marginLeft: insetLeft,
        marginRight: insetRight,
      }}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: BKLIT_RADIUS.card,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  chartCard: {
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: 10,
  },
  padded: {
    padding: BKLIT_SPACING.cardPad,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingTop: BKLIT_SPACING.cardPad,
    paddingBottom: 8,
  },
  chartHeader: {
    paddingHorizontal: 8,
    paddingTop: 0,
    paddingBottom: 6,
  },
  cardHeaderText: {
    flex: 1,
    gap: 2,
  },
  cardHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  cardNote: {
    fontSize: 12,
    lineHeight: 16,
  },
  sectionWrap: {
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.3,
    textTransform: "uppercase",
  },
});
