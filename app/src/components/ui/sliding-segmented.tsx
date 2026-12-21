import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SlidingSegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
  style?: StyleProp<ViewStyle>;
}

const TRACK_PADDING = 3;
const THUMB_SPRING = { mass: 1, stiffness: 320, damping: 28 };

/**
 * Native counterpart of Bklit Studio's SlidingToggleControl:
 * recessed neutral track + crisp sliding thumb with mass:1 spring and haptics.
 */
export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = "md",
  style,
}: SlidingSegmentedControlProps<T>) {
  const { colors, isDark } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const innerWidth = Math.max(0, trackWidth - TRACK_PADDING * 2);
  const itemWidth = options.length > 0 ? innerWidth / options.length : 0;

  const translateX = useSharedValue(0);
  const lastIndexRef = useRef(selectedIndex);

  useEffect(() => {
    if (itemWidth <= 0) return;
    const target = selectedIndex * itemWidth;
    const indexChanged = lastIndexRef.current !== selectedIndex;
    lastIndexRef.current = selectedIndex;
    if (!indexChanged || reducedMotion) {
      translateX.value = target;
      return;
    }
    translateX.value = withSpring(target, THUMB_SPRING);
  }, [itemWidth, reducedMotion, selectedIndex, translateX]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    width: itemWidth,
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    if (width > 0 && Math.abs(width - trackWidth) > 0.5) {
      setTrackWidth(width);
      const nextItemWidth = (width - TRACK_PADDING * 2) / Math.max(1, options.length);
      translateX.value = selectedIndex * nextItemWidth;
    }
  };

  const height = size === "sm" ? 32 : 38;

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.track,
        {
          height,
          backgroundColor: colors.segmentTrack,
          borderRadius: BKLIT_RADIUS.control,
        },
        style,
      ]}
    >
      {itemWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              backgroundColor: colors.segmentThumb,
              borderColor: isDark ? colors.border : "rgba(0,0,0,0.06)",
              borderRadius: BKLIT_RADIUS.control - 2,
            },
            thumbStyle,
          ]}
        />
      ) : null}

      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            key={option.value}
            onPress={() => {
              if (option.value === value) return;
              Haptics.selectionAsync().catch(() => {});
              onChange(option.value);
            }}
            style={styles.option}
          >
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              numberOfLines={1}
              style={[
                size === "sm" ? styles.labelSm : styles.labelMd,
                {
                  color: active ? colors.fg : colors.muted,
                  fontWeight: active ? "600" : "500",
                },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    alignItems: "center",
    padding: TRACK_PADDING,
    borderCurve: "continuous",
    position: "relative",
  },
  thumb: {
    position: "absolute",
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    left: TRACK_PADDING,
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: "continuous",
  },
  option: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  labelMd: {
    fontSize: 13,
    letterSpacing: -0.1,
  },
  labelSm: {
    fontSize: 12,
    letterSpacing: -0.1,
  },
});
