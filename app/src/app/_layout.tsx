import Constants, { ExecutionEnvironment } from "expo-constants";
import {
  DarkTheme,
  DefaultTheme,
  router,
  Stack,
  ThemeProvider,
  usePathname,
} from "expo-router";
import { ShareIntentProvider, useShareIntentContext } from "expo-share-intent";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef } from "react";
import { Alert, Platform, StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ToastProvider, useToast } from "@/components/ui";
import { extractFirstURL, isValidDestinationURL } from "@/lib/formatters";
import { LinksStoreProvider } from "@/lib/links/provider";
import { SessionProvider, useSession } from "@/lib/session/provider";
import { AppThemeProvider, useAppTheme } from "@/lib/theme/provider";
import { buildNativeStackScreenOptions } from "@/lib/theme/stack-options";

const IS_EXPO_GO =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

function isTabsRoute(pathname: string): boolean {
  return (
    pathname.startsWith("/links") ||
    pathname.startsWith("/analytics") ||
    pathname.startsWith("/settings")
  );
}

function RootNavigator() {
  const { colors, isDark } = useAppTheme();
  const toast = useToast();
  const pathname = usePathname();
  const {
    status,
    serverURL,
    serverDisplay,
    reauthRequired,
    dismissReauth,
    disconnect,
    instances,
  } = useSession();
  const { hasShareIntent, shareIntent, resetShareIntent } =
    useShareIntentContext();
  const pendingShareUrlRef = useRef<string | null>(null);
  const reauthAlertOpenRef = useRef(false);

  // Extract incoming shared URL from iOS Share Extension / Android Intent.
  useEffect(() => {
    if (!hasShareIntent) return;
    const rawWebUrl = shareIntent.webUrl?.trim() ?? "";
    const candidate =
      (rawWebUrl && isValidDestinationURL(rawWebUrl) ? rawWebUrl : null) ??
      (shareIntent.text ? extractFirstURL(shareIntent.text) : null);

    resetShareIntent();

    if (!candidate || !isValidDestinationURL(candidate)) {
      toast.show("No valid URL found in shared content", "error");
      return;
    }

    if (status === "connected" && isTabsRoute(pathname)) {
      router.push({
        pathname: "/link-editor",
        params: { prefillUrl: candidate, source: "share" },
      });
    } else {
      pendingShareUrlRef.current = candidate;
    }
  }, [hasShareIntent, pathname, resetShareIntent, shareIntent, status, toast]);

  // Drain deferred Share Intent only after the main tab stack is mounted so
  // IndexGate / ConnectScreen's `replace("/(tabs)/links")` never swallows it.
  useEffect(() => {
    if (
      status === "connected" &&
      isTabsRoute(pathname) &&
      pendingShareUrlRef.current
    ) {
      const url = pendingShareUrlRef.current;
      pendingShareUrlRef.current = null;
      router.push({
        pathname: "/link-editor",
        params: { prefillUrl: url, source: "share" },
      });
    }
  }, [pathname, status]);

  // Escalate mid-session 401 into a single clear re-authentication dialog.
  useEffect(() => {
    if (!reauthRequired) {
      reauthAlertOpenRef.current = false;
      return;
    }
    if (reauthAlertOpenRef.current) return;
    reauthAlertOpenRef.current = true;

    const hasOthers = instances.length > 1;
    Alert.alert(
      "Credentials Expired",
      `Your Site Token is no longer accepted by ${serverDisplay || "this instance"}.`,
      [
        { text: "Cancel", style: "cancel", onPress: dismissReauth },
        {
          text: "Update Token",
          onPress: () => {
            dismissReauth();
            router.push({
              pathname: "/add-instance",
              params: serverURL ? { url: serverURL } : undefined,
            });
          },
        },
        {
          text: hasOthers ? "Remove" : "Disconnect",
          style: "destructive",
          onPress: async () => {
            await disconnect();
            if (!hasOthers) {
              router.replace("/(auth)/connect");
            }
          },
        },
      ]
    );
  }, [
    disconnect,
    dismissReauth,
    instances.length,
    reauthRequired,
    serverDisplay,
    serverURL,
  ]);

  const modalSheetOptions = useMemo(
    () => ({
      presentation: "modal" as const,
      gestureEnabled: true,
      ...(Platform.OS === "ios"
        ? {
            headerShown: true,
            ...buildNativeStackScreenOptions(colors),
          }
        : {}),
    }),
    [colors]
  );

  // Sync Expo Router / React Navigation theme with app appearance so native iOS
  // UINavigationBar, floating UISearchBar, and Liquid Glass modal buttons adopt
  // the matching dark/light UIUserInterfaceStyle instead of defaulting to light.
  const navTheme = useMemo(
    () => ({
      ...(isDark ? DarkTheme : DefaultTheme),
      dark: isDark,
      colors: {
        ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
        primary: colors.fg,
        background: colors.bg,
        card: colors.card,
        text: colors.fg,
        border: colors.border,
        notification: colors.negative,
      },
    }),
    [colors, isDark]
  );

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)/connect" options={{ animation: "fade" }} />
        <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
        <Stack.Screen name="add-instance" options={modalSheetOptions} />
        <Stack.Screen name="link-editor" options={modalSheetOptions} />
        <Stack.Screen name="qr-code" options={modalSheetOptions} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ShareIntentProvider
          options={{
            disabled: IS_EXPO_GO,
            resetOnBackground: true,
          }}
        >
          <AppThemeProvider>
            <SessionProvider>
              <LinksStoreProvider>
                <ToastProvider>
                  <RootNavigator />
                </ToastProvider>
              </LinksStoreProvider>
            </SessionProvider>
          </AppThemeProvider>
        </ShareIntentProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
