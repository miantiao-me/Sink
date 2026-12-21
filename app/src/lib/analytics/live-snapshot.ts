import type { SinkAPI } from "../api/client";
import { APIError, isAbortError, type LogEvent } from "../api/types";

type LiveClient = Pick<SinkAPI, "views" | "counters" | "logEvents">;
type LiveRange = Pick<
  Parameters<LiveClient["views"]>[0],
  "startAt" | "endAt" | "filters" | "signal"
>;
type Activity =
  | { status: "unavailable" }
  | { status: "ready" | "error"; events: LogEvent[] };

function optionalDataFailure(error: unknown): undefined {
  if (isAbortError(error)) throw error;
  if (error instanceof APIError && error.code === "unauthorized") throw error;
  return undefined;
}

export async function loadLiveSnapshot(api: LiveClient, range: LiveRange) {
  const [views, counters, events] = await Promise.all([
    api.views({ ...range, unit: "minute" }),
    api.counters(range).catch(optionalDataFailure),
    api.logEvents({ ...range, limit: 30 }).catch(optionalDataFailure),
  ]);

  const windowVisitors =
    counters?.[0]?.visitors ??
    views.reduce((max, row) => Math.max(max, row.visitors), 0);

  // A missing endpoint and a failed request need different recovery paths.
  const activity = resolveActivity(events);
  return { views, windowVisitors, activity, updatedAt: Date.now() };
}

function resolveActivity(events: LogEvent[] | null | undefined): Activity {
  if (events === null) return { status: "unavailable" };
  if (events === undefined) return { status: "error", events: [] };
  return { status: "ready", events };
}
