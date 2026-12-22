import {
  impactAsync,
  ImpactFeedbackStyle,
  selectionAsync,
} from "expo-haptics";
import { useCallback } from "react";

/**
 * Matches Bklit Mobile's native chart haptic feedback:
 * subtle tick on each scrubbed point, light tap when a two-finger range settles.
 */
export function useChartHaptics() {
  const onActiveIndexChange = useCallback((index: number | null) => {
    if (index !== null) {
      selectionAsync().catch(() => {});
    }
  }, []);

  const onSelectionChange = useCallback(() => {
    impactAsync(ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  return { onActiveIndexChange, onSelectionChange };
}
