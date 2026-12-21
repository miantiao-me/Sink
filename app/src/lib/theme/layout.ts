import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BKLIT_SPACING } from "./tokens";

/**
 * Scene-width threshold separating compact (iPhone / Duo outer / Split View half)
 * from regular (Duo inner display / iPad) layouts without reading UIScreen or idiom.
 */
export const REGULAR_WIDTH_MIN = 660;

export function useAdaptiveLayout() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const isRegularWidth = width >= REGULAR_WIDTH_MIN;
  const isCompactHeight = height < 500;

  // Handle left and right safe-area insets independently so content clears iPhone Duo's
  // vertical controls whether they sit on the trailing edge or flip in landscape / Split View.
  // On iOS, UIKit's horizontal safe-area insets already include breathing room beyond the
  // vertical bar / notch and align with system bars; on Android, display cutout insets sit
  // flush to the hardware edge, so add a small buffer when non-zero.
  const paddingLeft =
    Platform.OS === "ios"
      ? Math.max(BKLIT_SPACING.screen, insets.left)
      : insets.left > 0
        ? Math.max(BKLIT_SPACING.screen, insets.left + 8)
        : BKLIT_SPACING.screen;
  const paddingRight =
    Platform.OS === "ios"
      ? Math.max(BKLIT_SPACING.screen, insets.right)
      : insets.right > 0
        ? Math.max(BKLIT_SPACING.screen, insets.right + 8)
        : BKLIT_SPACING.screen;

  // On iPhone Duo outer display / inner landscape, vertical side controls expand left or right
  // safe-area insets while the bottom tab bar moves to the side strip.
  const hasVerticalSideBar =
    Platform.OS === "ios" && (insets.right >= 44 || insets.left >= 44);

  return {
    width,
    height,
    insets,
    isRegularWidth,
    isCompactHeight,
    hasVerticalSideBar,
    paddingLeft,
    paddingRight,
    /** Center gutter in 2-column regular layouts to keep interactive elements clear of the fold. */
    foldGap: isRegularWidth ? 20 : BKLIT_SPACING.cardGap,
  };
}
