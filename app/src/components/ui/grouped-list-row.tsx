import { memo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";
import { Hairline } from "./bklit-card";

interface GroupedListRowProps {
  isFirst: boolean;
  isLast: boolean;
  hairlineInset?: number;
  children: ReactNode;
}

/**
 * Renders one virtualized slice of a Bklit grouped card inside a FlatList,
 * applying continuous corner radius only on the first/last rows.
 */
export const GroupedListRow = memo(function GroupedListRow({
  isFirst,
  isLast,
  hairlineInset = BKLIT_SPACING.cardPad,
  children,
}: GroupedListRowProps) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        styles.slice,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
        isFirst && styles.first,
        isLast && styles.last,
      ]}
    >
      {children}
      {!isLast ? <Hairline insetLeft={hairlineInset} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  slice: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  first: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: BKLIT_RADIUS.card,
    borderTopRightRadius: BKLIT_RADIUS.card,
    borderCurve: "continuous",
  },
  last: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: BKLIT_RADIUS.card,
    borderBottomRightRadius: BKLIT_RADIUS.card,
    borderCurve: "continuous",
  },
});
