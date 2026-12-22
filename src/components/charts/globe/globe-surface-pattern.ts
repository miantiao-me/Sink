import type { MultiLineString, MultiPoint, Position } from "geojson";

export type GlobePatternStyle =
  | "diagonal"
  | "diagonalDown"
  | "parallels"
  | "meridians"
  | "grid"
  | "dots";

/** Lat/lon window to fill; the whole world unless zoomed in. */
export interface SurfaceWindow {
  lon0: number;
  lon1: number;
  lat0: number;
  lat1: number;
}

const WORLD: SurfaceWindow = { lon0: -180, lon1: 180, lat0: -84, lat1: 86 };
/** Max distance between samples along a line, so arcs follow the rhumb. */
const SAMPLE_DEG = 2.5;
/** Smallest base spacing for any pattern, in degrees. */
export const MIN_PATTERN_SPACING = 0.25;
/**
 * Smallest base spacing for "dots": every dot is its own path segment, so a
 * world lattice at 1° (~45k dots) is too heavy to reproject each frame.
 */
export const MIN_DOT_SPACING = 2.5;

/** Lon/lat box `[[west, south], [east, north]]` as from `geoBounds`. */
export type SurfaceBox = [[number, number], [number, number]];

/** Base spacing clamped for the style, so lattices stay a sane size. */
export function patternBaseSpacing(
  style: GlobePatternStyle,
  spacing: number
): number {
  const safe = Number.isFinite(spacing) ? spacing : 2;
  return Math.max(
    style === "dots" ? MIN_DOT_SPACING : MIN_PATTERN_SPACING,
    safe
  );
}

const floorTo = (v: number, step: number) => Math.floor(v / step) * step;
const ceilTo = (v: number, step: number) => Math.ceil(v / step) * step;

function sampled(from: number, to: number, maxStep: number): number[] {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / maxStep));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}

function meridians(spacing: number, w: SurfaceWindow): Position[][] {
  const lines: Position[][] = [];
  for (let lon = ceilTo(w.lon0, spacing); lon <= w.lon1; lon += spacing) {
    // Meridians are great circles; a few points is enough.
    lines.push(sampled(w.lat0, w.lat1, 30).map((lat) => [lon, lat]));
  }
  return lines;
}

function parallels(spacing: number, w: SurfaceWindow): Position[][] {
  const lines: Position[][] = [];
  const step = SAMPLE_DEG;
  for (let lat = ceilTo(w.lat0, spacing); lat <= w.lat1; lat += spacing) {
    lines.push(sampled(w.lon0, w.lon1, step).map((lon) => [lon, lat]));
  }
  return lines;
}

/** Lines of constant lon ∓ lat; `direction` 1 runs south-west → north-east. */
function diagonals(
  spacing: number,
  w: SurfaceWindow,
  direction: 1 | -1
): Position[][] {
  // Offsets along the equator, spaced so lines sit `spacing` apart.
  const step = spacing * Math.SQRT2;
  const lats = sampled(w.lat0, w.lat1, SAMPLE_DEG);
  const latSpan = w.lat1 - w.lat0;
  const start = floorTo(w.lon0 - latSpan - Math.abs(w.lat0), step);
  const end = w.lon1 + latSpan + Math.abs(w.lat1);
  const lines: Position[][] = [];
  for (let offset = start; offset <= end; offset += step) {
    const line: Position[] = [];
    for (const lat of lats) {
      const lon = offset + direction * lat;
      if (lon >= w.lon0 - SAMPLE_DEG && lon <= w.lon1 + SAMPLE_DEG) {
        line.push([lon, lat]);
      }
    }
    if (line.length > 1) {
      lines.push(line);
    }
  }
  return lines;
}

const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Longitude spans of `boxes` that cover `lat` (antimeridian boxes split). */
function spansAt(
  boxes: readonly SurfaceBox[],
  lat: number,
  pad: number
): [number, number][] {
  const spans: [number, number][] = [];
  for (const [[west, south], [east, north]] of boxes) {
    if (lat < south - pad || lat > north + pad) {
      continue;
    }
    if (west <= east) {
      spans.push([west - pad, east + pad]);
    } else {
      spans.push([west - pad, 180], [-180, east + pad]);
    }
  }
  return spans;
}

function dots(
  spacing: number,
  w: SurfaceWindow,
  boxes?: readonly SurfaceBox[]
): Position[] {
  const points: Position[] = [];
  let row = 0;
  for (let lat = ceilTo(w.lat0, spacing); lat <= w.lat1; lat += spacing) {
    // Only rows/dots inside the patterned regions' boxes; the clip path hides
    // the rest anyway.
    const spans = boxes ? spansAt(boxes, lat, spacing) : null;
    if (spans?.length === 0) {
      row++;
      continue;
    }
    // Widen the step toward the poles so dots stay evenly spread on the
    // sphere, keeping it a multiple of `spacing` so rows stay anchored.
    const stretch = Math.max(
      1,
      Math.round(1 / Math.max(0.15, Math.cos((lat * Math.PI) / 180)))
    );
    const lonStep = spacing * stretch;
    // Offset alternate rows by half a step (staggered lattice).
    const shift = row % 2 === 0 ? 0 : lonStep / 2;
    for (
      let lon = ceilTo(w.lon0 - shift, lonStep) + shift;
      lon <= w.lon1;
      lon += lonStep
    ) {
      if (spans) {
        const wrapped = wrapLon(lon);
        if (!spans.some(([a, b]) => wrapped >= a && wrapped <= b)) {
          continue;
        }
      }
      points.push([lon, lat]);
    }
    row++;
  }
  return points;
}

/**
 * The pattern's lattice inside `window`. For "dots", `boxes` (the patterned
 * regions' bounds) skips dots that would be clipped away anyway.
 */
export function surfaceGeometry(
  style: GlobePatternStyle,
  spacing: number,
  window: SurfaceWindow = WORLD,
  boxes?: readonly SurfaceBox[]
): MultiLineString | MultiPoint {
  switch (style) {
    case "dots":
      return { type: "MultiPoint", coordinates: dots(spacing, window, boxes) };
    case "meridians":
      return {
        type: "MultiLineString",
        coordinates: meridians(spacing, window),
      };
    case "parallels":
      return {
        type: "MultiLineString",
        coordinates: parallels(spacing, window),
      };
    case "grid":
      return {
        type: "MultiLineString",
        coordinates: [
          ...meridians(spacing, window),
          ...parallels(spacing, window),
        ],
      };
    case "diagonalDown":
      return {
        type: "MultiLineString",
        coordinates: diagonals(spacing, window, -1),
      };
    default:
      return {
        type: "MultiLineString",
        coordinates: diagonals(spacing, window, 1),
      };
  }
}

/**
 * Spacing + window for the current zoom. With `refine`, spacing halves per
 * doubling of zoom (so density on screen stays roughly constant) and the
 * lattice is only built around the camera, keeping the point count flat.
 */
export function surfaceLattice(
  baseSpacing: number,
  zoom: number,
  refine: boolean,
  focus: [number, number]
): { spacing: number; window: SurfaceWindow } {
  if (!refine || zoom < 2) {
    return { spacing: baseSpacing, window: WORLD };
  }
  const level = Math.floor(Math.log2(zoom));
  const spacing = Math.max(MIN_PATTERN_SPACING, baseSpacing / 2 ** level);
  // Visible half-extent shrinks ~1/zoom; pad generously for wide frames.
  const half = Math.min(180, 140 / zoom);
  const lonHalf = Math.min(
    180,
    half / Math.max(0.2, Math.cos((focus[1] * Math.PI) / 180))
  );
  return {
    spacing,
    window: {
      lon0: floorTo(focus[0] - lonHalf, spacing),
      lon1: ceilTo(focus[0] + lonHalf, spacing),
      lat0: Math.max(-89, floorTo(focus[1] - half, spacing)),
      lat1: Math.min(89, ceilTo(focus[1] + half, spacing)),
    },
  };
}
