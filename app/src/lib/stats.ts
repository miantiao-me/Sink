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
import { t, type AppMessageKey } from "./i18n";

export const ALL_DIMENSIONS: readonly StatsDimension[] = [
  "country",
  "referer",
  "device",
  "deviceType",
  "browser",
  "browserType",
  "os",
  "city",
  "region",
  "utm_source",
  "utm_campaign",
  "language",
  "timezone",
  "domain",
];

const DIMENSION_LABEL_KEYS: Record<StatsDimension, AppMessageKey> = {
  slug: "analytics.dim.slug",
  country: "analytics.dim.country",
  region: "analytics.dim.region",
  city: "analytics.dim.city",
  referer: "analytics.dim.referer",
  utm_source: "analytics.dim.utm_source",
  utm_campaign: "analytics.dim.utm_campaign",
  device: "analytics.dim.device",
  deviceType: "analytics.dim.deviceType",
  browser: "analytics.dim.browser",
  browserType: "analytics.dim.browserType",
  os: "analytics.dim.os",
  language: "analytics.dim.language",
  timezone: "analytics.dim.timezone",
  domain: "analytics.dim.domain",
};

export function getDimensionLabel(dimension: StatsDimension): string {
  return t(DIMENSION_LABEL_KEYS[dimension]);
}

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
        label: `${getDimensionLabel(dim)}: ${formatDimensionName(val, dim)}`,
      });
    }
  }
  return chips;
}

const WEEKDAY_KEYS: readonly AppMessageKey[] = [
  "time.weekday.mon",
  "time.weekday.tue",
  "time.weekday.wed",
  "time.weekday.thu",
  "time.weekday.fri",
  "time.weekday.sat",
  "time.weekday.sun",
];

export function getWeekdaysMon(): string[] {
  return WEEKDAY_KEYS.map((key) => t(key));
}

export interface RangeWindow {
  start: number;
  end: number;
  unit: StatsBucket;
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

const DAYS_BACK = { today: 0, last7d: 6, last30d: 29, last90d: 89 };

export function computeRangeWindow(
  preset: StatsRangePreset,
  customStart: Date,
  customEnd: Date,
  now = new Date()
): RangeWindow {
  const nowSec = Math.floor(now.getTime() / 1000);
  if (preset === "last24h") {
    return { start: nowSec - 86_400, end: nowSec, unit: "hour" };
  }

  const firstDay = startOfLocalDay(preset === "custom" ? customStart : now);
  if (preset === "thisMonth") {
    firstDay.setDate(1);
  } else if (preset !== "custom") {
    const daysBack = preset === "thisWeek"
      ? (firstDay.getDay() + 6) % 7
      : DAYS_BACK[preset];
    firstDay.setDate(firstDay.getDate() - daysBack);
  }

  const start = Math.floor(firstDay.getTime() / 1000);
  let end = nowSec;
  if (preset === "custom") {
    const lastDay = new Date(Math.max(firstDay.getTime(), customEnd.getTime()));
    end = Math.floor(lastDay.setHours(23, 59, 59, 0) / 1000);
    if (start <= nowSec) end = Math.min(end, nowSec);
  }

  return { start, end, unit: end - start <= 2 * 86_400 ? "hour" : "day" };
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
export function buildHeatmapGrid(
  rows: HeatmapRow[],
  metric: "visits" | "visitors" = "visits"
): {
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
    const delta = row[metric];
    const next = prev + delta;
    lookup.set(key, next);
    totalVisits += delta;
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
  rawName: string;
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
      rawName: row.name,
      count: row.count,
    };
  });
}

export interface RingMetricDatum extends RingData {
  rawName: string;
}

export function toRingMetricData(
  rows: MetricRow[],
  dimension: StatsDimension,
  seriesColors: readonly string[]
): RingMetricDatum[] {
  const top = rows.slice(0, 5);
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const maxValue = Math.max(total, 1);

  return top.map((row, index) => ({
    label: formatDimensionName(row.name, dimension),
    rawName: row.name,
    value: row.count,
    maxValue,
    color: seriesColors[index % seriesColors.length],
  }));
}
