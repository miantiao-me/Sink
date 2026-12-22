import { useEffect } from "react";
import {
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_SPACING } from "@/lib/theme/tokens";
import { BklitCard, Hairline } from "./bklit-card";

export function SkeletonBox({
  width,
  height,
  radius = 8,
  style,
}: {
  width: DimensionValue;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(0.65);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 0.7;
      return;
    }
    opacity.value = withRepeat(
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [opacity, reducedMotion]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          borderCurve: "continuous",
          backgroundColor: colors.surfaceMuted,
        },
        animStyle,
        style,
      ]}
    />
  );
}

/** Layout-aligned skeleton matching GroupedListRow + LinkRow dimensions. */
export function LinksListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <BklitCard>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx}>
          <View style={styles.linkRow}>
            <SkeletonBox height={40} radius={11} width={40} />
            <View style={styles.linkBody}>
              <SkeletonBox height={14} radius={6} width={idx % 2 === 0 ? "46%" : "58%"} />
              <SkeletonBox height={12} radius={5} width={idx % 2 === 0 ? "76%" : "64%"} />
            </View>
            <SkeletonBox height={26} radius={13} width={48} />
          </View>
          {idx < count - 1 ? <Hairline insetLeft={68} /> : null}
        </View>
      ))}
    </BklitCard>
  );
}

/** Layout-aligned skeleton matching LinkDetailScreen cards. */
export function LinkDetailSkeleton() {
  return (
    <View style={styles.stack}>
      <BklitCard padded>
        <View style={styles.heroSkeleton}>
          <SkeletonBox height={56} radius={16} width={56} />
          <SkeletonBox height={20} radius={7} width="54%" />
          <SkeletonBox height={14} radius={6} width="74%" />
          <View style={styles.heroBtnRow}>
            <SkeletonBox height={46} radius={12} style={styles.flex1} width="22%" />
            <SkeletonBox height={46} radius={12} style={styles.flex1} width="22%" />
            <SkeletonBox height={46} radius={12} style={styles.flex1} width="22%" />
            <SkeletonBox height={46} radius={12} style={styles.flex1} width="22%" />
          </View>
        </View>
      </BklitCard>

      <BklitCard padded>
        <View style={styles.chartSkeleton}>
          <View style={styles.rowBetween}>
            <SkeletonBox height={16} radius={6} width={90} />
            <SkeletonBox height={26} radius={13} width={110} />
          </View>
          <SkeletonBox height={184} radius={14} width="100%" />
        </View>
      </BklitCard>

      <BklitCard>
        {[0, 1, 2].map((i) => (
          <View key={i}>
            <View style={styles.detailRow}>
              <SkeletonBox height={14} radius={5} width={82} />
              <SkeletonBox height={14} radius={5} width="45%" />
            </View>
            {i < 2 ? <Hairline /> : null}
          </View>
        ))}
      </BklitCard>
    </View>
  );
}

/** Layout-aligned skeleton matching Analytics Overview KPI + charts + breakdown. */
export function AnalyticsSkeleton() {
  return (
    <View style={styles.stack}>
      <View style={styles.kpiRow}>
        {[0, 1, 2].map((i) => (
          <BklitCard key={i} style={styles.kpiCard}>
            <SkeletonBox height={12} radius={5} width="58%" />
            <SkeletonBox height={24} radius={7} width="72%" />
            <SkeletonBox height={12} radius={5} width="44%" />
          </BklitCard>
        ))}
      </View>

      <BklitCard padded>
        <View style={styles.chartSkeleton}>
          <View style={styles.rowBetween}>
            <SkeletonBox height={16} radius={6} width={110} />
            <SkeletonBox height={14} radius={5} width={96} />
          </View>
          <SkeletonBox height={200} radius={14} width="100%" />
        </View>
      </BklitCard>

      <BklitCard>
        {[0, 1, 2, 3].map((i) => (
          <View key={i}>
            <View style={styles.metricRow}>
              <View style={styles.rowBetween}>
                <SkeletonBox height={14} radius={5} width="42%" />
                <SkeletonBox height={14} radius={5} width={52} />
              </View>
              <SkeletonBox height={5} radius={3} width={`${85 - i * 16}%`} />
            </View>
            {i < 3 ? <Hairline /> : null}
          </View>
        ))}
      </BklitCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: BKLIT_SPACING.cardGap },
  flex1: { flex: 1 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 13,
    minHeight: 68,
  },
  linkBody: {
    flex: 1,
    gap: 7,
  },
  heroSkeleton: {
    alignItems: "center",
    gap: 12,
  },
  heroBtnRow: {
    flexDirection: "row",
    gap: 8,
    width: "100%",
    marginTop: 4,
  },
  chartSkeleton: {
    gap: 14,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 16,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    paddingHorizontal: 13,
    paddingVertical: 13,
    gap: 8,
  },
  metricRow: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 13,
    gap: 9,
  },
});
