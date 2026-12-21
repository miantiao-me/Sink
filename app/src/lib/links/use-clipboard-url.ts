import * as Clipboard from "expo-clipboard";
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import {
  isAppCopiedText,
  isRecentAppClipboardWrite,
} from "../clipboard";
import {
  extractFirstURL,
  isOwnInstanceUrl,
  isValidDestinationURL,
} from "../formatters";

export type ClipboardOfferState =
  | { status: "hidden" }
  | { status: "available"; previewUrl: string | null };

export type ClipboardResolveResult =
  | { kind: "url"; url: string }
  | { kind: "alreadyShort" }
  | { kind: "invalid" };

/**
 * Probes the system clipboard when the Links screen is focused and active.
 * - On iOS 16+, only calls `hasUrlAsync()` during passive probing so returning to
 *   the app never triggers unsolicited system paste permission banners; actual
 *   clipboard reads happen only when the user explicitly taps the banner.
 * - On Android, reads the URL directly and suppresses app-originated or own-domain URLs.
 */
export function useClipboardUrl(blockedHosts: readonly string[]) {
  const isFocused = useIsFocused();
  const isFocusedRef = useRef(isFocused);
  isFocusedRef.current = isFocused;

  const [offer, setOffer] = useState<ClipboardOfferState>({ status: "hidden" });
  const dismissedUrlRef = useRef<string | null>(null);
  const iosDismissedThisSessionRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hostsKey = blockedHosts.join("|");
  const stableHosts = useMemo(
    () => blockedHosts.filter((h) => h.trim().length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hostsKey]
  );

  const probe = useCallback(async () => {
    if (!isFocusedRef.current) return;
    try {
      if (isRecentAppClipboardWrite()) {
        setOffer({ status: "hidden" });
        return;
      }

      if (Platform.OS === "ios") {
        if (iosDismissedThisSessionRef.current) return;
        const hasUrl = await Clipboard.hasUrlAsync();
        if (!hasUrl) {
          setOffer({ status: "hidden" });
          return;
        }
        setOffer({ status: "available", previewUrl: null });
        return;
      }

      // On Android, skip `hasStringAsync()` because URI-typed clips (`text/uri-list`)
      // return false there even though `getStringAsync()` coerces them to text.
      const raw = (await Clipboard.getStringAsync()).trim();
      const candidate = raw ? (extractFirstURL(raw) ?? raw) : "";
      if (
        !candidate ||
        !isValidDestinationURL(candidate) ||
        isAppCopiedText(candidate) ||
        isOwnInstanceUrl(candidate, stableHosts) ||
        candidate === dismissedUrlRef.current
      ) {
        setOffer({ status: "hidden" });
        return;
      }
      setOffer({ status: "available", previewUrl: candidate });
    } catch {
      setOffer({ status: "hidden" });
    }
  }, [stableHosts]);

  const scheduleAndroidRetryProbe = useCallback(() => {
    if (Platform.OS !== "android") return;
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    // Android 10+ / HyperOS may grant window focus ~150-300ms after onResume.
    retryTimerRef.current = setTimeout(() => {
      void probe();
    }, 280);
  }, [probe]);

  useEffect(() => {
    if (!isFocused) return;
    void probe();
    scheduleAndroidRetryProbe();
  }, [isFocused, probe, scheduleAndroidRetryProbe]);

  useEffect(() => {
    const changeSub = AppState.addEventListener("change", (state) => {
      if (state === "active" && isFocusedRef.current) {
        iosDismissedThisSessionRef.current = false;
        void probe();
        scheduleAndroidRetryProbe();
      }
    });

    const focusSub =
      Platform.OS === "android"
        ? AppState.addEventListener("focus", () => {
            if (!isFocusedRef.current) return;
            void probe();
            scheduleAndroidRetryProbe();
          })
        : null;

    const clipSub = Clipboard.addClipboardListener(() => {
      if (isRecentAppClipboardWrite()) {
        setOffer({ status: "hidden" });
        return;
      }
      iosDismissedThisSessionRef.current = false;
      if (isFocusedRef.current) {
        void probe();
      }
    });

    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      changeSub.remove();
      focusSub?.remove();
      clipSub.remove();
    };
  }, [probe, scheduleAndroidRetryProbe]);

  const dismiss = useCallback(() => {
    if (offer.status === "available" && offer.previewUrl) {
      dismissedUrlRef.current = offer.previewUrl;
    }
    iosDismissedThisSessionRef.current = true;
    setOffer({ status: "hidden" });
  }, [offer]);

  const consumeUrl = useCallback(async (): Promise<ClipboardResolveResult> => {
    let url = offer.status === "available" ? offer.previewUrl : null;
    if (!url) {
      // Single clipboard read on user gesture: avoids triggering two iOS paste prompts
      // when the user declines the first one.
      const pasted =
        Platform.OS === "ios"
          ? await Clipboard.getUrlAsync()
          : await Clipboard.getStringAsync();
      const raw = pasted?.trim() ?? "";
      url = raw ? (extractFirstURL(raw) ?? raw) : "";
    }

    iosDismissedThisSessionRef.current = true;
    setOffer({ status: "hidden" });

    if (!url || !isValidDestinationURL(url)) return { kind: "invalid" };
    if (isAppCopiedText(url) || isOwnInstanceUrl(url, stableHosts)) {
      return { kind: "alreadyShort" };
    }

    dismissedUrlRef.current = url;
    return { kind: "url", url };
  }, [offer, stableHosts]);

  return { offer, dismiss, consumeUrl };
}
