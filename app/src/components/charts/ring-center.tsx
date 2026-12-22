import { Group, matchFont, Text } from "@shopify/react-native-skia";
import { useMemo } from "react";
import { Platform } from "react-native";
import { useDerivedValue } from "react-native-reanimated";
import { NumberFlow } from "./number-flow";
import { useRing } from "./ring-context";

export interface RingCenterProps {
  /** Label under the value while no ring is touched. Default: "Total". */
  defaultLabel?: string;
  /** Default: en-US grouping. */
  formatValue?: (value: number) => string;
  /** Before the number, e.g. "$". */
  prefix?: string;
  /** After the number, e.g. "%". */
  suffix?: string;
  /** Default: theme foreground. */
  valueColor?: string;
  /** Default: theme label. */
  labelColor?: string;
}

const fontFamily = Platform.select({
  ios: "Helvetica Neue",
  default: "sans-serif",
});

const defaultFormat = (value: number) =>
  Math.round(value).toLocaleString("en-US");

/**
 * The total in the middle of the rings, or the touched ring's value and
 * label. The value rolls like web NumberFlow; all on the UI thread.
 */
export function RingCenter({
  defaultLabel = "Total",
  formatValue = defaultFormat,
  prefix = "",
  suffix = "",
  valueColor,
  labelColor,
}: RingCenterProps) {
  const { data, totalValue, baseInnerRadius, theme, activeIndex } = useRing();

  const valueSize = Math.round(
    Math.min(34, Math.max(14, baseInnerRadius * 0.42))
  );
  const fonts = useMemo(
    () => ({
      value: matchFont({ fontFamily, fontSize: valueSize, fontWeight: "700" }),
      label: matchFont({ fontFamily, fontSize: 12, fontWeight: "500" }),
    }),
    [valueSize]
  );

  // Slot n (past the last ring) is the resting total.
  const slots = useMemo(() => {
    const entries = [
      ...data.map((d) => ({ value: d.value, label: d.label })),
      { value: totalValue, label: defaultLabel },
    ];
    return entries.map((e) => {
      const value = `${prefix}${formatValue(e.value)}${suffix}`;
      return {
        value,
        number: e.value,
        label: e.label,
        labelWidth: fonts.label.getTextWidth(e.label),
      };
    });
  }, [data, totalValue, defaultLabel, prefix, suffix, formatValue, fonts]);

  const slot = useDerivedValue(() => {
    const i = activeIndex.value;
    return i >= 0 && i < slots.length - 1 ? i : slots.length - 1;
  });
  const value = useDerivedValue(() => slots[slot.value]?.value ?? "");
  const number = useDerivedValue(() => slots[slot.value]?.number ?? 0);
  const label = useDerivedValue(() => slots[slot.value]?.label ?? "");
  const labelX = useDerivedValue(
    () => -(slots[slot.value]?.labelWidth ?? 0) / 2
  );

  // Centre the value + label block on cap heights.
  const gap = 6;
  const capValue = valueSize * 0.72;
  const block = capValue + gap + 12 * 0.72;
  const valueBaseline = -block / 2 + capValue;
  return (
    <Group>
      <NumberFlow
        align="center"
        color={valueColor ?? theme.foreground}
        font={fonts.value}
        maxIntegerDigits={9}
        text={value}
        value={number}
        y={valueBaseline}
      />
      <Text
        color={labelColor ?? theme.label}
        font={fonts.label}
        text={label}
        x={labelX}
        y={block / 2}
      />
    </Group>
  );
}
