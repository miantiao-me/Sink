import * as Haptics from "expo-haptics";
import {
  Check,
  Copy,
  Lock,
  Pencil,
  ShieldAlert,
  Trash2,
} from "lucide-react-native";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Favicon, MONO_FONT } from "@/components/ui";
import type { LinkCounters, SinkLink } from "@/lib/api/types";
import {
  displayShortURL,
  formatCompactNumber,
  formatDestinationPreview,
  formatExpirationStatus,
  formatRelativeTime,
} from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

const ACTION_BTN_WIDTH = 72;
const ACTIONS_TOTAL_WIDTH = ACTION_BTN_WIDTH * 2;
const SWIPE_SPRING = { damping: 28, stiffness: 360, overshootClamping: true };

interface LinkRowProps {
  link: SinkLink;
  shortURL: string;
  showDomainPrefix?: boolean;
  selected?: boolean;
  counter?: LinkCounters;
  onPress: (link: SinkLink) => void;
  onLongPress: (link: SinkLink) => void;
  onQuickCopy: (link: SinkLink) => void;
  onEdit: (link: SinkLink) => void;
  onDelete: (link: SinkLink) => void;
  onSwipeOpen?: (close: () => void) => void;
}

/**
 * Lightweight, FlatList-friendly swipeable link row.
 * Uses `failOffsetY([-8, 8])` so vertical scrolling and Android fling inertia
 * are never intercepted by horizontal swipe recognition.
 */
export const LinkRow = memo(function LinkRow({
  link,
  shortURL,
  showDomainPrefix = false,
  selected = false,
  counter,
  onPress,
  onLongPress,
  onQuickCopy,
  onEdit,
  onDelete,
  onSwipeOpen,
}: LinkRowProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const [justCopied, setJustCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);

  useEffect(() => {
    translateX.value = 0;
  }, [link.id, translateX]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const closeRow = useCallback(() => {
    translateX.value = withSpring(0, SWIPE_SPRING);
  }, [translateX]);

  const notifyOpen = useCallback(() => {
    onSwipeOpen?.(closeRow);
  }, [closeRow, onSwipeOpen]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-20, 20])
        .failOffsetY([-8, 8])
        .onBegin(() => {
          "worklet";
          startX.value = translateX.value;
        })
        .onUpdate((e) => {
          "worklet";
          const next = startX.value + e.translationX;
          translateX.value = Math.max(-ACTIONS_TOTAL_WIDTH, Math.min(0, next));
        })
        .onEnd((e) => {
          "worklet";
          const projected = translateX.value + e.velocityX * 0.06;
          if (projected < -ACTIONS_TOTAL_WIDTH * 0.42) {
            translateX.value = withSpring(-ACTIONS_TOTAL_WIDTH, SWIPE_SPRING);
            scheduleOnRN(notifyOpen);
          } else {
            translateX.value = withSpring(0, SWIPE_SPRING);
          }
        }),
    [notifyOpen, startX, translateX]
  );

  const foregroundStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  // Actions stay invisible at rest so tapping a row can never bleed red/gray behind it.
  const actionsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-28, -4, 0], [1, 0, 0], "clamp"),
  }));

  const hasPassword = Boolean(link.password && link.password.length > 0);
  const expStatus = formatExpirationStatus(link.expiration);
  const destinationPreview = formatDestinationPreview(link.url);
  const subtitle = link.comment
    ? `${link.comment} · ${destinationPreview}`
    : destinationPreview;
  const visibleTags = link.tags?.slice(0, 2) ?? [];
  const extraTagCount = Math.max(0, (link.tags?.length ?? 0) - 2);

  const handleCopy = () => {
    onQuickCopy(link);
    setJustCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setJustCopied(false);
    }, 1300);
  };

  const handleRowPress = () => {
    if (translateX.value < -4) {
      closeRow();
      return;
    }
    onPress(link);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.card }]}>
      <Animated.View style={[styles.actionsBackdrop, actionsStyle]}>
        <Pressable
          accessibilityLabel={t("links.a11y_edit_slug", { slug: link.slug })}
          onPress={() => {
            closeRow();
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
              () => {}
            );
            onEdit(link);
          }}
          style={[styles.swipeBtn, { backgroundColor: colors.cardPressed }]}
        >
          <Pencil color={colors.fg} size={17} strokeWidth={2} />
          <Text style={[styles.swipeLabel, { color: colors.fg }]}>
            {t("common.edit")}
          </Text>
        </Pressable>

        <Pressable
          accessibilityLabel={t("links.a11y_delete_slug", { slug: link.slug })}
          onPress={() => {
            closeRow();
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
              () => {}
            );
            onDelete(link);
          }}
          style={[styles.swipeBtn, { backgroundColor: colors.negative }]}
        >
          <Trash2 color="#ffffff" size={17} strokeWidth={2} />
          <Text style={[styles.swipeLabel, { color: "#ffffff" }]}>
            {t("common.delete")}
          </Text>
        </Pressable>
      </Animated.View>

      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[
            styles.foreground,
            { backgroundColor: colors.card },
            foregroundStyle,
          ]}
        >
          <Pressable
            accessibilityLabel={t("links.a11y_short_link", {
              url: displayShortURL(shortURL),
            })}
            accessibilityState={{ selected }}
            onLongPress={() => {
              closeRow();
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
                () => {}
              );
              onLongPress(link);
            }}
            onPress={handleRowPress}
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor:
                  pressed || selected ? colors.cardPressed : colors.card,
              },
            ]}
          >
            <Favicon
              customFavicon={link.favicon}
              radius={11}
              size={40}
              url={link.url}
            />

            <View style={styles.body}>
              <View style={styles.titleLine}>
                {showDomainPrefix && link.domain ? (
                  <Text
                    numberOfLines={1}
                    style={[styles.domainPrefix, { color: colors.muted }]}
                  >
                    {link.domain}/
                  </Text>
                ) : null}
                <Text
                  ellipsizeMode="middle"
                  numberOfLines={1}
                  style={[styles.slug, { color: colors.fg }]}
                >
                  {showDomainPrefix && link.domain
                    ? link.slug
                    : `/${link.slug}`}
                </Text>
                {hasPassword ? (
                  <Lock color={colors.muted} size={12} strokeWidth={2.2} />
                ) : null}
                {link.unsafe ? (
                  <ShieldAlert
                    color={colors.warning}
                    size={12}
                    strokeWidth={2.2}
                  />
                ) : null}
                {expStatus?.expired ? (
                  <View
                    style={[
                      styles.expiredDotBadge,
                      { backgroundColor: colors.negativeBg },
                    ]}
                  >
                    <Text
                      style={[styles.expiredText, { color: colors.negative }]}
                    >
                      {t("common.expired")}
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text
                ellipsizeMode="tail"
                numberOfLines={1}
                style={[styles.destination, { color: colors.muted }]}
              >
                {subtitle}
              </Text>

              {visibleTags.length > 0 || link.createdAt ? (
                <View style={styles.metaRow}>
                  {link.createdAt ? (
                    <Text style={[styles.timeText, { color: colors.subtle }]}>
                      {formatRelativeTime(link.createdAt)}
                    </Text>
                  ) : null}
                  {visibleTags.map((tag) => (
                    <View
                      key={tag}
                      style={[
                        styles.tagChip,
                        { backgroundColor: colors.surfaceMuted },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.tagText, { color: colors.muted }]}
                      >
                        #{tag}
                      </Text>
                    </View>
                  ))}
                  {extraTagCount > 0 ? (
                    <Text style={[styles.timeText, { color: colors.subtle }]}>
                      +{extraTagCount}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>

            <View style={styles.trailing}>
              {/* Reserve consistent width so async counter hydration never shifts text */}
              <View
                style={[
                  styles.visitPill,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.visitText,
                    { color: counter ? colors.fg : colors.subtle },
                  ]}
                >
                  {counter ? formatCompactNumber(counter.visits) : "—"}
                </Text>
              </View>

              <Pressable
                accessibilityLabel={t("links.a11y_copy_link", {
                  url: displayShortURL(shortURL),
                })}
                hitSlop={6}
                onPress={(e) => {
                  e.stopPropagation();
                  handleCopy();
                }}
                style={({ pressed }) => [
                  styles.copyBtn,
                  {
                    backgroundColor: justCopied
                      ? colors.positiveBg
                      : pressed
                        ? colors.surfaceMuted
                        : "transparent",
                  },
                ]}
              >
                {justCopied ? (
                  <Check color={colors.positive} size={16} strokeWidth={2.5} />
                ) : (
                  <Copy color={colors.muted} size={16} strokeWidth={1.9} />
                )}
              </Pressable>
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: "relative",
    overflow: "hidden",
  },
  actionsBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: ACTIONS_TOTAL_WIDTH,
    flexDirection: "row",
  },
  foreground: {
    width: "100%",
  },
  row: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: BKLIT_SPACING.cardPad,
    paddingRight: 10,
    paddingVertical: 12,
    minHeight: 68,
  },
  body: {
    flex: 1,
    gap: 3,
  },
  titleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  domainPrefix: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    maxWidth: 96,
  },
  slug: {
    fontFamily: MONO_FONT,
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  expiredDotBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  expiredText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.1,
  },
  destination: {
    fontSize: 13,
    letterSpacing: -0.1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 1,
  },
  timeText: {
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  tagChip: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    maxWidth: 88,
  },
  tagText: {
    fontSize: 11,
    fontWeight: "500",
  },
  trailing: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  visitPill: {
    minWidth: 38,
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BKLIT_RADIUS.pill,
  },
  visitText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  copyBtn: {
    width: 40,
    height: 40,
    borderRadius: 11,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  swipeBtn: {
    width: ACTION_BTN_WIDTH,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  swipeLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
});
