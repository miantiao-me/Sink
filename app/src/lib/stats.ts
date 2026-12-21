import type { HeatmapColumn, LiveLinePoint, RingData } from "@/components/charts";
import type {
  HeatmapRow,
  MetricRow,
  StatsBucket,
  StatsDimension,
  StatsFilters,
  StatsRangePreset,
  ViewDataPoint,
} from "./api/types";
import { formatDimensionName, parseStatsTime } from "./formatters";

export const ALL_DIMENSIONS: readonly StatsDimension[] = [
  "country",
  "referer",
  "deviceType",
  "browser",
  "os",
  "city",
  "region",
  "utm_source",
  "utm_campaign",
  "language",
  "domain",
];

export const DIMENSION_LABELS: Record<StatsDimension, string> = {
  slug: "Link",
  country: "Country",
  region: "Region",
  city: "City",
  referer: "Referrer",
  utm_source: "UTM Source",
  utm_campaign: "UTM Campaign",
  deviceType: "Device",
  browser: "Browser",
  os: "OS",
  language: "Language",
  domain: "Domain",
};

export interface FilterChipItem {
  key: keyof StatsFilters;
  label: string;
}

export function buildFilterChips(filters: StatsFilters): FilterChipItem[] {
  const chips: FilterChipItem[] = [];
  if (filters.slug) {
    chips.push({ key: "slug", label: `/${filters.slug}` });
  }
  for (const dim of ALL_DIMENSIONS) {
    const val = filters[dim];
    if (val !== undefined) {
      chips.push({
        key: dim,
        label: `${DIMENSION_LABELS[dim]}: ${formatDimensionName(val, dim)}`,
      });
    }
  }
  return chips;
}

export const WEEKDAYS_MON = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

export interface RangeWindow {
  start: number;
  end: number;
  unit: StatsBucket;
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

/**
 * Computes unix-second [start, end] and chart bucket granularity.
 * Uses startOfDay + 86399s for custom end to stay safe across DST transitions.
 */
export function computeRangeWindow(
  preset: StatsRangePreset,
  customStart: Date,
  customEnd: Date,
  now = new Date()
): RangeWindow {
  let startSec: number;
  let endSec: number;

  if (preset === "today") {
    const start = startOfLocalDay(now);
    startSec = Math.floor(start.getTime() / 1000);
    endSec = Math.floor(now.getTime() / 1000);
  } else if (preset === "last7d") {
    const start = startOfLocalDay(now);
    start.setDate(start.getDate() - 6);
    startSec = Math.floor(start.getTime() / 1000);
    endSec = Math.floor(now.getTime() / 1000);
  } else if (preset === "last30d") {
    const start = startOfLocalDay(now);
    start.setDate(start.getDate() - 29);
    startSec = Math.floor(start.getTime() / 1000);
    endSec = Math.floor(now.getTime() / 1000);
  } else {
    const start = startOfLocalDay(customStart);
    const endDay = new Date(
      customEnd.getFullYear(),
      customEnd.getMonth(),
      customEnd.getDate(),
      23,
      59,
      59,
      0
    );
    startSec = Math.floor(start.getTime() / 1000);
    endSec = Math.floor(endDay.getTime() / 1000);
    if (endSec < startSec) {
      const sameDayEnd = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate(),
        23,
        59,
        59,
        0
      );
      endSec = Math.floor(sameDayEnd.getTime() / 1000);
    }
    const nowSec = Math.floor(now.getTime() / 1000);
    if (endSec > nowSec && startSec <= nowSec) {
      endSec = nowSec;
    }
  }

  const unit: StatsBucket = endSec - startSec <= 2 * 86_400 ? "hour" : "day";
  return { start: startSec, end: endSec, unit };
}

/**
 * Computes the comparison window for KPI deltas:
 * - For "today", compares against the same elapsed time window yesterday
 *   (start - 24h .. end - 24h) rather than yesterday evening.
 * - For multi-day windows, compares against the immediately preceding equal span.
 */
export function computePreviousRange(
  range: RangeWindow,
  preset?: StatsRangePreset
): {
  start: number;
  end: number;
} {
  if (preset === "today") {
    return {
      start: Math.max(0, range.start - 86_400),
      end: Math.max(0, range.end - 86_400),
    };
  }
  const duration = Math.max(60, range.end - range.start);
  const end = range.start - 1;
  const start = Math.max(0, end - duration);
  return { start, end };
}

/**
 * Returns rounded percentage delta vs previous period, or `null` when
 * there is no meaningful baseline (both 0 or previous is 0).
 */
export function computePercentDelta(
  current: number,
  previous: number
): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Maps minute-bucketed `/api/stats/views?unit=minute` rows into a dense
 * streaming series for Bklit `LiveLineChart`.
 */
export function buildLiveSeries(
  views: ViewDataPoint[],
  windowSeconds: number,
  nowMs = Date.now()
): {
  points: LiveLinePoint[];
  latestValue: number;
  totalVisits: number;
  totalVisitors: number;
} {
  const bucketLookup = new Map<number, { visits: number; visitors: number }>();
  let totalVisits = 0;
  let totalVisitors = 0;

  for (const row of views) {
    const parsed = parseStatsTime(row.time);
    if (!parsed) continue;
    const minuteSec = Math.floor(parsed.getTime() / 60_000) * 60;
    const prev = bucketLookup.get(minuteSec);
    bucketLookup.set(minuteSec, {
      visits: (prev?.visits ?? 0) + row.visits,
      visitors: (prev?.visitors ?? 0) + row.visitors,
    });
    totalVisits += row.visits;
    totalVisitors += row.visitors;
  }

  const endMinuteSec = Math.floor(nowMs / 60_000) * 60;
  const totalMinutes = Math.max(5, Math.ceil(windowSeconds / 60));
  const startMinuteSec = endMinuteSec - (totalMinutes - 1) * 60;

  const points: LiveLinePoint[] = [];
  for (let t = startMinuteSec; t <= endMinuteSec; t += 60) {
    points.push({
      time: t,
      value: bucketLookup.get(t)?.visits ?? 0,
    });
  }

  const latestValue = points.at(-1)?.value ?? 0;
  return { points, latestValue, totalVisits, totalVisitors };
}

/**
 * Maps Sink `/api/stats/heatmap` rows (weekday 1=Mon..7=Sun, hour 0..23)
 * into Bklit HeatmapChart's 24-column × 7-row structure.
 */
export function buildHeatmapGrid(rows: HeatmapRow[]): {
  columns: HeatmapColumn[];
  maxCount: number;
  totalVisits: number;
} {
  const lookup = new Map<string, number>();
  let maxCount = 0;
  let totalVisits = 0;

  for (const row of rows) {
    if (row.weekday < 1 || row.weekday > 7) continue;
    if (row.hour < 0 || row.hour > 23) continue;
    const key = `${row.weekday}-${row.hour}`;
    const prev = lookup.get(key) ?? 0;
    const next = prev + row.visits;
    lookup.set(key, next);
    totalVisits += row.visits;
    if (next > maxCount) maxCount = next;
  }

  // Reference Monday: 2026-01-05 (local time) so tooltip formats weekday & hour cleanly.
  const columns: HeatmapColumn[] = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const bins = [];
    for (let dayIdx = 0; dayIdx < 7; dayIdx += 1) {
      const weekday = dayIdx + 1;
      const count = lookup.get(`${weekday}-${hour}`) ?? 0;
      const date = new Date(2026, 0, 5 + dayIdx, hour, 0, 0, 0);
      bins.push({ bin: dayIdx, count, date });
    }
    columns.push({ bin: hour, bins });
  }

  return { columns, maxCount, totalVisits };
}

export function createHeatmapLevelMapper(maxCount: number): (count: number) => number {
  if (maxCount <= 0) return () => 0;
  return (count: number) => {
    if (count <= 0) return 0;
    const ratio = count / maxCount;
    if (ratio <= 0.25) return 1;
    if (ratio <= 0.5) return 2;
    if (ratio <= 0.75) return 3;
    return 4;
  };
}

export interface BarMetricDatum extends Record<string, unknown> {
  name: string;
  fullName: string;
  count: number;
}

export function toBarMetricData(
  rows: MetricRow[],
  dimension: StatsDimension
): BarMetricDatum[] {
  return rows.slice(0, 6).map((row) => {
    const fullName = formatDimensionName(row.name, dimension);
    const shortLabel =
      fullName.length > 9 ? `${fullName.slice(0, 8)}…` : fullName;
    return {
      name: shortLabel,
      fullName,
      count: row.count,
    };
  });
}

export function toRingMetricData(
  rows: MetricRow[],
  dimension: StatsDimension,
  seriesColors: readonly string[]
): RingData[] {
  const top = rows.slice(0, 5);
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const maxValue = Math.max(total, 1);

  return top.map((row, index) => ({
    label: formatDimensionName(row.name, dimension),
    value: row.count,
    maxValue,
    color: seriesColors[index % seriesColors.length],
  }));
}
