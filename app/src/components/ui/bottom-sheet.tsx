import { type ReactNode, useEffect } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useI18n } from "@/lib/i18n/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";
import { Hairline } from "./bklit-card";

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
}

export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: BottomSheetProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const layout = useAdaptiveLayout();
  const translateY = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      translateY.value = 0;
    }
  }, [translateY, visible]);

  const dismissGesture = Gesture.Pan()
    .activeOffsetY([6, 999])
    .onUpdate((e) => {
      "worklet";
      translateY.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      "worklet";
      if (e.translationY > 75 || e.velocityY > 600) {
        translateY.value = withTiming(360, { duration: 150 }, () => {
          scheduleOnRN(onClose);
        });
      } else {
        translateY.value = withSpring(0, { damping: 26, stiffness: 320 });
      }
    });

  const dragStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  if (!visible) return null;

  return (
    <Modal
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <GestureHandlerRootView style={styles.root}>
        <Animated.View
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(140)}
          style={StyleSheet.absoluteFill}
        >
          <Pressable
            accessibilityLabel={t("common.dismiss_sheet")}
            onPress={onClose}
            style={styles.backdrop}
          />
        </Animated.View>

        <GestureDetector gesture={dismissGesture}>
          <Animated.View
            entering={SlideInDown.springify().damping(28).stiffness(320)}
            exiting={SlideOutDown.duration(160)}
            style={[
              styles.sheet,
              layout.isRegularWidth && styles.sheetRegular,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                paddingBottom: Math.max(20, layout.insets.bottom + 12),
                paddingLeft: layout.isRegularWidth ? 0 : layout.insets.left,
                paddingRight: layout.isRegularWidth ? 0 : layout.insets.right,
              },
              dragStyle,
            ]}
          >
            <View style={styles.handleRow}>
              <View
                style={[styles.handle, { backgroundColor: colors.border }]}
              />
            </View>

            {title || subtitle ? (
              <>
                <View style={styles.header}>
                  {title ? (
                    <Text
                      ellipsizeMode="middle"
                      numberOfLines={1}
                      style={[styles.title, { color: colors.fg }]}
                    >
                      {title}
                    </Text>
                  ) : null}
                  {subtitle ? (
                    <Text
                      ellipsizeMode="middle"
                      numberOfLines={1}
                      style={[styles.subtitle, { color: colors.muted }]}
                    >
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                <Hairline insetLeft={0} />
              </>
            ) : null}

            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              style={styles.bodyScroll}
            >
              {children}
            </ScrollView>
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.48)",
  },
  sheet: {
    maxHeight: "85%",
    borderTopLeftRadius: BKLIT_RADIUS.card + 4,
    borderTopRightRadius: BKLIT_RADIUS.card + 4,
    borderCurve: "continuous",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  bodyScroll: {
    flexShrink: 1,
  },
  sheetRegular: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    marginBottom: 16,
    borderRadius: BKLIT_RADIUS.card + 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  handleRow: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    paddingHorizontal: BKLIT_SPACING.cardPad + 2,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
  },
});
