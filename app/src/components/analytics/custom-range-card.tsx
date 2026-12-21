import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { ArrowRight } from "lucide-react-native";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { BklitButton, BklitCard } from "@/components/ui";
import { formatCapsuleDate } from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";

interface CustomRangeCardProps {
  start: Date;
  end: Date;
  onChangeStart: (date: Date) => void;
  onChangeEnd: (date: Date) => void;
  onApply: () => void;
}

export function CustomRangeCard({
  start,
  end,
  onChangeStart,
  onChangeEnd,
  onApply,
}: CustomRangeCardProps) {
  const { colors, isDark, chartTheme } = useAppTheme();
  const { t } = useI18n();
  const [pickingEdge, setPickingEdge] = useState<"start" | "end" | null>(null);
  const [today] = useState(() => new Date());

  const sameYear = start.getFullYear() === end.getFullYear();

  const handleChange = (event: DateTimePickerEvent, selected?: Date) => {
    const edge = pickingEdge;
    if (Platform.OS === "android") {
      setPickingEdge(null);
      if (event.type !== "set") return;
    }
    if (!selected || !edge) return;

    if (edge === "start") {
      onChangeStart(selected);
      if (selected > end) onChangeEnd(selected);
    } else {
      onChangeEnd(selected);
      if (selected < start) onChangeStart(selected);
    }
  };

  return (
    <BklitCard style={styles.card}>
      <View style={styles.row}>
        <Pressable
          onPress={() =>
            setPickingEdge((e) => (e === "start" ? null : "start"))
          }
          style={[
            styles.chip,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor:
                pickingEdge === "start"
                  ? chartTheme.linePrimary
                  : colors.border,
            },
          ]}
        >
          <Text style={[styles.chipText, { color: colors.fg }]}>
            {formatCapsuleDate(start, sameYear)}
          </Text>
        </Pressable>

        <ArrowRight color={colors.subtle} size={14} strokeWidth={2} />

        <Pressable
          onPress={() => setPickingEdge((e) => (e === "end" ? null : "end"))}
          style={[
            styles.chip,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor:
                pickingEdge === "end" ? chartTheme.linePrimary : colors.border,
            },
          ]}
        >
          <Text style={[styles.chipText, { color: colors.fg }]}>
            {formatCapsuleDate(end, sameYear)}
          </Text>
        </Pressable>

        <View style={styles.spacer} />

        <BklitButton
          label={t("common.apply")}
          onPress={() => {
            setPickingEdge(null);
            onApply();
          }}
          size="sm"
        />
      </View>

      {pickingEdge ? (
        <DateTimePicker
          display={Platform.OS === "ios" ? "inline" : "default"}
          maximumDate={today}
          mode="date"
          onChange={handleChange}
          themeVariant={isDark ? "dark" : "light"}
          value={pickingEdge === "start" ? start : end}
        />
      ) : null}
    </BklitCard>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  spacer: { flex: 1 },
});
