import { expect, it } from "vitest";
import { loadLiveSnapshot } from "@/lib/analytics/live-snapshot";
import { APIError } from "@/lib/api/types";

const range = { startAt: 120, endAt: 180 };
const client = {
  views: async () => [{ time: "12:00", visits: 7, visitors: 3 }],
  counters: async () => [{ visits: 7, visitors: 5, referers: 1 }],
  logEvents: async () => null,
};

it("distinguishes missing activity support from empty data and transient errors", async () => {
  expect(await loadLiveSnapshot(client, range)).toMatchObject({
    windowVisitors: 5,
    activity: { status: "unavailable" },
  });
  const empty = await loadLiveSnapshot({ ...client, logEvents: async () => [] }, range);
  expect(empty.activity).toEqual({ status: "ready", events: [] });

  const fail = async () => { throw new APIError("transport"); };
  const partial = await loadLiveSnapshot({ ...client, logEvents: fail, counters: fail }, range);
  expect(partial.windowVisitors).toBe(3);
  expect(partial.activity.status).toBe("error");
});

it("propagates authentication failures and cancellation from optional requests", async () => {
  const auth = async () => { throw new APIError("unauthorized"); };
  const abort = async () => { throw new Error("Aborted"); };
  await expect(loadLiveSnapshot({ ...client, counters: auth }, range)).rejects.toMatchObject({
    code: "unauthorized",
  });
  await expect(loadLiveSnapshot({ ...client, logEvents: abort }, range)).rejects.toThrow("Aborted");
});
