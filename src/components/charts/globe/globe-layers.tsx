"use client";

import {
  type GeoPermissibleObjects,
  geoBounds,
  geoDistance,
  geoGraticule,
  geoPath,
} from "d3-geo";
import { useEffect, useId, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { CHART_SCALE_VARS } from "../chart-scale";
import {
  type GlobeDrawer,
  type GlobeDrawState,
  type GlobeFeature as GlobeFeatureType,
  useGlobeInteraction,
  useGlobeStable,
} from "./globe-context";
import {
  type GlobePatternStyle,
  patternBaseSpacing,
  type SurfaceBox,
  surfaceGeometry,
  surfaceLattice,
} from "./globe-surface-pattern";

const SPHERE: GeoPermissibleObjects = { type: "Sphere" };
/** Markers fade out over this many degrees as they cross the horizon. */
const HORIZON_FADE_DEG = 6;

/** Register a per-frame drawer that always sees the latest props. */
function useGlobeDrawer(drawer: GlobeDrawer) {
  const { registerDrawer, invalidate } = useGlobeStable();
  const drawerRef = useRef(drawer);
  drawerRef.current = drawer;
  useEffect(
    () => registerDrawer((state) => drawerRef.current(state)),
    [registerDrawer]
  );
  // Prop changes redraw on the next frame.
  useEffect(() => {
    invalidate();
  });
}

/* -------------------------------------------------------------------------- */
/* GlobeSphere                                                                */
/* -------------------------------------------------------------------------- */

export interface GlobeSphereProps {
  /** Ocean fill (the globe disc / the flat map's frame). Default: "var(--muted)" */
  fill?: string;
  /** Default: 0.5 */
  fillOpacity?: number;
  /** Outline colour; omit for no outline. */
  stroke?: string;
  /** Default: 1 */
  strokeWidth?: number;
  className?: string;
}

export function GlobeSphere({
  fill = "var(--muted)",
  fillOpacity = 0.5,
  stroke,
  strokeWidth = 1,
  className,
}: GlobeSphereProps) {
  const ref = useRef<SVGPathElement>(null);
  useGlobeDrawer(({ path }) => {
    ref.current?.setAttribute("d", path(SPHERE) ?? "");
  });
  return (
    <path
      className={className}
      fill={fill}
      fillOpacity={fillOpacity}
      pointerEvents="none"
      ref={ref}
      stroke={stroke ?? "none"}
      strokeWidth={strokeWidth}
    />
  );
}

GlobeSphere.displayName = "GlobeSphere";

/* -------------------------------------------------------------------------- */
/* GlobeGraticule                                                             */
/* -------------------------------------------------------------------------- */

export interface GlobeGraticuleProps {
  /** Grid step `[longitude, latitude]` in degrees. Default: [10, 10] */
  step?: [number, number];
  /** Default: "var(--chart-grid)" */
  stroke?: string;
  /** Default: 0.5 */
  strokeWidth?: number;
  /** Fade out while the camera is focused or zoomed. Default: true */
  hideOnFocus?: boolean;
  className?: string;
}

export function GlobeGraticule({
  step = [10, 10],
  stroke = "var(--chart-grid)",
  strokeWidth = 0.5,
  hideOnFocus = true,
  className,
}: GlobeGraticuleProps) {
  const ref = useRef<SVGPathElement>(null);
  const [stepLon, stepLat] = step;
  const graticule = useMemo(
    () => geoGraticule().step([stepLon, stepLat])(),
    [stepLon, stepLat]
  );
  const { focusedKey } = useGlobeInteraction();
  useGlobeDrawer(({ path }) => {
    ref.current?.setAttribute("d", path(graticule) ?? "");
  });
  return (
    <path
      className={cn(
        "transition-opacity duration-300 motion-reduce:transition-none",
        className
      )}
      fill="none"
      opacity={hideOnFocus && focusedKey !== null ? 0 : 1}
      pointerEvents="none"
      ref={ref}
      stroke={stroke}
      strokeWidth={strokeWidth}
    />
  );
}

GlobeGraticule.displayName = "GlobeGraticule";

/* -------------------------------------------------------------------------- */
/* GlobeFeature                                                               */
/* -------------------------------------------------------------------------- */

export interface GlobeFeatureProps {
  /** One fill for every region (overrides `getFeatureColor`). */
  fill?: string;
  /** Per-region fill. Default: cycles the chart scale colours. */
  getFeatureColor?: (feature: GlobeFeatureType, index: number) => string;
  /** Border colour. Default: "var(--background)" */
  stroke?: string;
  /** Default: 0.5 */
  strokeWidth?: number;
  /** Opacity of other regions while one is hovered or focused. Default: 0.4 */
  fadedOpacity?: number;
  /**
   * Regions to hatch with the surface pattern, e.g. those with no data. The
   * pattern is drawn on the sphere, so it rotates and unrolls with the map.
   */
  getFeaturePattern?: (feature: GlobeFeatureType, index: number) => boolean;
  /** Default: "diagonal" */
  pattern?: GlobePatternStyle;
  /**
   * Distance between pattern lines in degrees (min 0.25; "dots" min 2.5 to
   * keep the dot count light). Default: 2
   */
  patternSpacing?: number;
  /** Pattern line width (dot radius for "dots") in px. Default: 0.75 */
  patternStrokeWidth?: number;
  /** Default: "var(--muted-foreground)" */
  patternColor?: string;
  /** Default: 0.45 */
  patternOpacity?: number;
  /** Keep pattern density on screen roughly constant while zoomed. Default: true */
  patternRefine?: boolean;
  className?: string;
}

export function GlobeFeature({
  fill,
  getFeatureColor,
  stroke = "var(--background)",
  strokeWidth = 0.5,
  fadedOpacity = 0.4,
  getFeaturePattern,
  pattern = "diagonal",
  patternSpacing = 2,
  patternStrokeWidth = 0.75,
  patternColor = "var(--muted-foreground)",
  patternOpacity = 0.45,
  patternRefine = true,
  className,
}: GlobeFeatureProps) {
  const { features, uid: chartUid } = useGlobeStable();
  // Per-layer ids, so two GlobeFeature layers don't share clip paths.
  const uid = `${chartUid}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { hoveredFeatureIndex, focusedFeatureIndex, dragging } =
    useGlobeInteraction();
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);
  const hatchRef = useRef<SVGPathElement>(null);
  const hatchCacheRef = useRef<{
    key: string;
    boxes: SurfaceBox[] | undefined;
    geometry: GeoPermissibleObjects;
  } | null>(null);

  const patterned = useMemo(() => {
    if (!getFeaturePattern) {
      return [];
    }
    const indices: number[] = [];
    features.forEach((item, index) => {
      if (getFeaturePattern(item.feature, index)) {
        indices.push(index);
      }
    });
    return indices;
  }, [features, getFeaturePattern]);
  const hasPattern = patterned.length > 0;
  const baseSpacing = patternBaseSpacing(pattern, patternSpacing);
  const dotsStyle = pattern === "dots";
  // Dots are only generated inside the patterned regions' boxes.
  const boxes = useMemo<SurfaceBox[] | undefined>(() => {
    if (!dotsStyle) {
      return undefined;
    }
    const out: SurfaceBox[] = [];
    for (const index of patterned) {
      const item = features[index];
      if (!item) {
        continue;
      }
      const box = geoBounds(item.feature) as SurfaceBox;
      if (box.flat().every(Number.isFinite)) {
        out.push(box);
      }
    }
    return out;
  }, [dotsStyle, features, patterned]);

  useGlobeDrawer((state: GlobeDrawState) => {
    const { path, projection, camera } = state;
    for (let i = 0; i < features.length; i++) {
      const item = features[i];
      const el = pathRefs.current[i];
      if (item && el) {
        el.setAttribute("d", path(item.feature) ?? "");
      }
    }
    const hatch = hatchRef.current;
    if (!(hasPattern && hatch)) {
      return;
    }
    // Lon/lat lattice through the same projection as the regions.
    const { spacing, window } = surfaceLattice(
      baseSpacing,
      camera.zoom,
      patternRefine,
      [camera.lon, camera.lat]
    );
    const key = `${pattern}|${spacing}|${window.lon0}|${window.lon1}|${window.lat0}|${window.lat1}`;
    if (
      hatchCacheRef.current?.key !== key ||
      hatchCacheRef.current.boxes !== boxes
    ) {
      hatchCacheRef.current = {
        key,
        boxes,
        geometry: surfaceGeometry(pattern, spacing, window, boxes),
      };
    }
    const hatchPath =
      pattern === "dots"
        ? geoPath(projection).digits(1).pointRadius(patternStrokeWidth)
        : path;
    hatch.setAttribute("d", hatchPath(hatchCacheRef.current.geometry) ?? "");
  });

  const spotlight = dragging
    ? focusedFeatureIndex
    : (focusedFeatureIndex ?? hoveredFeatureIndex);
  const opacityFor = (index: number) =>
    spotlight === null || spotlight === index ? 1 : fadedOpacity;
  const colorFor = (feature: GlobeFeatureType, index: number) =>
    fill ??
    getFeatureColor?.(feature, index) ??
    CHART_SCALE_VARS[index % CHART_SCALE_VARS.length] ??
    "var(--chart-1)";

  const clipId = `${uid}-pattern-clip`;
  const patternDimmed = spotlight !== null && !patterned.includes(spotlight);

  return (
    <g className={className} stroke={stroke} strokeWidth={strokeWidth}>
      {features.map((item, index) => (
        <path
          className="transition-[fill-opacity] duration-200 motion-reduce:transition-none"
          data-globe-feature={index}
          fill={colorFor(item.feature, index)}
          fillOpacity={opacityFor(index)}
          id={`${uid}-feature-${index}`}
          key={index}
          ref={(el) => {
            pathRefs.current[index] = el;
          }}
        />
      ))}
      {hasPattern && (
        <>
          <defs>
            <clipPath id={clipId}>
              {patterned.map((index) => (
                <use href={`#${uid}-feature-${index}`} key={index} />
              ))}
            </clipPath>
          </defs>
          <g
            clipPath={`url(#${clipId})`}
            opacity={patternOpacity * (patternDimmed ? fadedOpacity : 1)}
            pointerEvents="none"
          >
            <path
              fill={dotsStyle ? patternColor : "none"}
              ref={hatchRef}
              stroke={dotsStyle ? "none" : patternColor}
              strokeLinecap="round"
              strokeWidth={patternStrokeWidth}
            />
          </g>
        </>
      )}
    </g>
  );
}

GlobeFeature.displayName = "GlobeFeature";

/* -------------------------------------------------------------------------- */
/* GlobeMarker                                                                */
/* -------------------------------------------------------------------------- */

export type GlobeMarkerPulse = "none" | "hover" | "always" | "onChange";

export interface GlobeMarkerProps {
  /** `[longitude, latitude]` */
  coordinates: [number, number];
  /** Name shown in the tooltip (and beside the marker with `showLabel`). */
  label: string;
  /** Optional value, shown in the tooltip and label (e.g. live users). */
  value?: number;
  /** Unique key for focus and hover. Default: `label` */
  id?: string;
  /** Marker diameter in px. It stays this size while the map zooms. Default: 6 */
  size?: number;
  /** Default: "var(--foreground)" */
  color?: string;
  /** Ring around the dot. Default: "var(--background)" */
  stroke?: string;
  /** Default: 1 */
  strokeWidth?: number;
  /**
   * Ripple ring: off, while hovered/focused, always, or once each time
   * `value` changes. Respects reduced motion. Default: "hover"
   */
  pulse?: GlobeMarkerPulse;
  /** Always draw the label beside the marker. Default: false */
  showLabel?: boolean;
  /** Format `value` in the label. Default: `String(value)` */
  formatValue?: (value: number) => string;
  className?: string;
}

export function GlobeMarker({
  coordinates,
  label,
  value,
  id,
  size = 6,
  color = "var(--foreground)",
  stroke = "var(--background)",
  strokeWidth = 1,
  pulse = "hover",
  showLabel = false,
  formatValue = String,
  className,
}: GlobeMarkerProps) {
  const key = id ?? label;
  const { registerMarker, width } = useGlobeStable();
  const { hoveredMarker, focusedKey } = useGlobeInteraction();
  const ref = useRef<SVGGElement>(null);
  const [lon, lat] = coordinates;

  useEffect(
    () => registerMarker({ key, label, coordinates: [lon, lat], value }),
    [registerMarker, key, label, lon, lat, value]
  );

  // Count value changes so "onChange" replays its ripple.
  const changesRef = useRef({ value, count: 0 });
  if (changesRef.current.value !== value) {
    changesRef.current = { value, count: changesRef.current.count + 1 };
  }
  const changes = changesRef.current.count;

  useGlobeDrawer(({ projection, clipAngle, centre }) => {
    const el = ref.current;
    if (!el) {
      return;
    }
    let opacity = 1;
    if (clipAngle !== null) {
      const distance = (geoDistance([lon, lat], centre) * 180) / Math.PI;
      opacity = Math.max(
        0,
        Math.min(1, (clipAngle - distance) / HORIZON_FADE_DEG)
      );
    }
    const point = projection([lon, lat]);
    if (!point || opacity <= 0) {
      el.setAttribute("visibility", "hidden");
      return;
    }
    el.setAttribute("visibility", "visible");
    el.setAttribute("opacity", opacity.toFixed(3));
    el.setAttribute(
      "transform",
      `translate(${point[0].toFixed(1)},${point[1].toFixed(1)})`
    );
  });

  const r = size / 2;
  const active = hoveredMarker?.key === key || focusedKey === key;
  const fontSize = width < 480 ? 10 : 11;
  const text = value === undefined ? label : `${label} · ${formatValue(value)}`;

  return (
    <g
      className={cn("cursor-pointer", className)}
      data-globe-marker={key}
      ref={ref}
      visibility="hidden"
    >
      {(pulse === "always" || (pulse === "hover" && active)) && (
        <circle
          className="origin-center animate-ping [transform-box:fill-box] motion-reduce:hidden"
          fill={color}
          opacity={0.35}
          r={r}
        />
      )}
      {pulse === "onChange" && changes > 0 && (
        <circle
          className="origin-center animate-[ping_1s_cubic-bezier(0,0,0.2,1)_1_forwards] [transform-box:fill-box] motion-reduce:hidden"
          fill={color}
          key={changes}
          opacity={0.45}
          r={r}
        />
      )}
      {/* Larger invisible hit target (fingers). */}
      <circle fill="transparent" r={Math.max(10, r + 5)} />
      <circle fill={color} r={r} stroke={stroke} strokeWidth={strokeWidth} />
      {showLabel && (
        <text
          className="font-medium"
          fill="var(--foreground)"
          fontSize={fontSize}
          paintOrder="stroke"
          pointerEvents="none"
          stroke="var(--background)"
          strokeLinejoin="round"
          strokeWidth={3}
          x={r + 5}
          y={fontSize / 3}
        >
          {text}
        </text>
      )}
    </g>
  );
}

GlobeMarker.displayName = "GlobeMarker";
