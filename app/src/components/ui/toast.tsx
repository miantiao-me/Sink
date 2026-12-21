import * as Haptics from "expo-haptics";
import { AlertCircle, Check } from "lucide-react-native";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { FullWindowOverlay } from "react-native-screens";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";
import { GlassSurface, LIQUID_GLASS_ENABLED } from "./glass-surface";

type ToastTone = "default" | "error";

interface ToastPayload {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  show: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  const layout = useAdaptiveLayout();
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast(null);
  }, []);

  const show = useCallback((message: string, tone: ToastTone = "default") => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const id = ++seqRef.current;
    setToast({ id, message, tone });
    if (tone === "error") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => {}
      );
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    const duration = tone === "error" ? 3400 : 2200;
    timerRef.current = setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ show }), [show]);

  // Clear Dynamic Island / status bar while staying snug when Duo moves chrome to the side.
  const topOffset = Math.max(layout.insets.top + 10, 16);

  const isError = toast?.tone === "error";
  const fgColor = isError
    ? "#ffffff"
    : LIQUID_GLASS_ENABLED
      ? colors.fg
      : colors.toastFg;

  const toastBanner = toast ? (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlay,
        {
          top: topOffset,
          left: layout.paddingLeft,
          right: layout.paddingRight,
        },
      ]}
    >
      <Animated.View
        entering={FadeInUp.duration(180)}
        exiting={FadeOutUp.duration(150)}
        key={toast.id}
      >
        <Pressable accessibilityRole="alert" onPress={dismiss}>
          <GlassSurface
            elevated
            fallbackBackgroundColor={
              isError ? colors.negative : colors.toastBg
            }
            hideFallbackBorder
            style={styles.pill}
            tintColor={isError ? colors.negative : undefined}
          >
            {isError ? (
              <AlertCircle color={fgColor} size={15} strokeWidth={2.2} />
            ) : (
              <Check
                color={LIQUID_GLASS_ENABLED ? colors.positive : fgColor}
                size={15}
                strokeWidth={2.5}
              />
            )}
            <Text numberOfLines={2} style={[styles.text, { color: fgColor }]}>
              {toast.message}
            </Text>
          </GlassSurface>
        </Pressable>
      </Animated.View>
    </View>
  ) : null;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* FullWindowOverlay renders above native iOS modals, pageSheets, and full-screen camera sheets. */}
      {toastBanner && Platform.OS === "ios" ? (
        <FullWindowOverlay>{toastBanner}</FullWindowOverlay>
      ) : (
        toastBanner
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside <ToastProvider>");
  }
  return ctx;
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    alignItems: "center",
    zIndex: 999,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: BKLIT_RADIUS.pill,
    maxWidth: "92%",
    overflow: "hidden",
  },
  text: {
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: -0.1,
    flexShrink: 1,
  },
});
