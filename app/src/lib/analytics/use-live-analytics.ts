import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  APIError,
  isAbortError,
  type LogEvent,
  type StatsFilters,
  type ViewDataPoint,
} from "../api/types";
import { useSession } from "../session/provider";
import { buildLiveSeries } from "../stats";

export type LiveWindowPreset = "15m" | "30m" | "1h";

export const LIVE_WINDOW_SECONDS: Record<LiveWindowPreset, number> = {
  "15m": 15 * 60,
  "30m": 30 * 60,
  "1h": 60 * 60,
};

const POLL_INTERVAL_MS = 10_000;

export type LiveLoadState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | {
      phase: "ready";
      views: ViewDataPoint[];
      /** True deduplicated visitors for the entire live window from `/api/stats/counters`. */
      windowVisitors: number;
      /** `null` when server doesn't expose `/api/logs/events`. */
      events: LogEvent[] | null;
      updatedAt: number;
    };

export function useLiveAnalytics({
  enabled,
  filters,
}: {
  enabled: boolean;
  filters: StatsFilters;
}) {
  const { api, handleAuthFailure } = useSession();
  const [windowPreset, setWindowPreset] = useState<LiveWindowPreset>("30m");
  const [paused, setPaused] = useState(false);
  const [appActive, setAppActive] = useState(
    () => AppState.currentState === "active"
  );
  const [state, setState] = useState<LiveLoadState>({ phase: "loading" });

  const abortRef = useRef<AbortController | null>(null);
  const windowSec = LIVE_WINDOW_SECONDS[windowPreset];

  // Clear stale instance data immediately when switching instances.
  useEffect(() => {
    abortRef.current?.abort();
    setState({ phase: "loading" });
  }, [api]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      setAppActive(next === "active");
    });
    return () => sub.remove();
  }, []);

  const poll = useCallback(async () => {
    if (!api) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const nowSec = Math.floor(Date.now() / 1000);
    const startSec = nowSec - windowSec;

    try {
      const [views, counterRows, events] = await Promise.all([
        api.views({
          unit: "minute",
          startAt: startSec,
          endAt: nowSec,
          filters,
          signal: controller.signal,
        }),
        api
          .counters({
            startAt: startSec,
            endAt: nowSec,
            filters,
            signal: controller.signal,
          })
          .catch(() => null),
        // Isolate logEvents errors so an events hiccup never hides the live pulse chart.
        api
          .logEvents({
            startAt: startSec,
            endAt: nowSec,
            limit: 30,
            filters,
            signal: controller.signal,
          })
          .catch((err) => {
            if (err instanceof APIError && err.code === "unauthorized") {
              throw err;
            }
            return null;
          }),
      ]);
      if (controller.signal.aborted) return;

      const dedupedVisitors =
        counterRows?.[0]?.visitors ??
        views.reduce((max, row) => Math.max(max, row.visitors), 0);

      setState({
        phase: "ready",
        views,
        windowVisitors: dedupedVisitors,
        events,
        updatedAt: Date.now(),
      });
    } catch (err) {
      if (isAbortError(err)) return;
      if (err instanceof APIError && err.code === "unauthorized") {
        handleAuthFailure();
        return;
      }
      const message =
        err instanceof APIError
          ? err.inAppMessage
          : err instanceof Error
            ? err.message
            : "Unable to stream live traffic.";
      setState((prev) =>
        prev.phase === "ready" ? prev : { phase: "error", message }
      );
    }
  }, [api, filters, handleAuthFailure, windowSec]);

  useEffect(() => {
    if (!enabled) {
      abortRef.current?.abort();
      return;
    }
    if (paused || !appActive) return;

    void poll();
    const id = setInterval(() => {
      void poll();
    }, POLL_INTERVAL_MS);
    return () => {
      clearInterval(id);
      abortRef.current?.abort();
    };
  }, [appActive, enabled, paused, poll]);

  const series = useMemo(() => {
    if (state.phase !== "ready") {
      return buildLiveSeries([], windowSec);
    }
    return buildLiveSeries(state.views, windowSec, state.updatedAt);
  }, [state, windowSec]);

  const windowVisitors =
    state.phase === "ready" ? state.windowVisitors : 0;

  return {
    windowPreset,
    setWindowPreset,
    windowSeconds: windowSec,
    paused,
    appActive,
    togglePaused: () => setPaused((p) => !p),
    state,
    series,
    windowVisitors,
    refresh: poll,
  };
}
