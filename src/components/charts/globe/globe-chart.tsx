"use client";

import {
  type GeoPermissibleObjects,
  geoArea,
  geoCentroid,
  geoDistance,
  geoPath,
} from "d3-geo";
import type {
  FeatureCollection,
  GeoJsonProperties,
  Geometry,
  Polygon,
} from "geojson";
import { cubicBezier, useReducedMotion } from "motion/react";
import React, {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cn } from "@/lib/utils";
import { useElementSize } from "../chart-parent-size";
import {
  type GlobeApi,
  GlobeApiContext,
  type GlobeDrawer,
  type GlobeDrawState,
  type GlobeFeature,
  type GlobeFeatureItem,
  type GlobeFeatureProperties,
  type GlobeFrameStore,
  GlobeFrameStoreContext,
  GlobeInteractionContext,
  type GlobeInteractionContextValue,
  type GlobeMarkerData,
  GlobeStableContext,
  type GlobeStableContextValue,
  type GlobeView,
  globeFeatureKey,
} from "./globe-context";
import {
  angleDelta,
  buildProjection,
  easeCamera,
  frameCentre,
  frameClipAngle,
  frameScale,
  type GlobeCamera,
  type GlobeCameraTween,
  type GlobeFlatProjection,
  type GlobeFrame,
  type GlobeMorph,
  IDLE_CAMERA,
  lerp,
} from "./globe-projection";

/** Duration (ms) and cubic-bezier of a view morph or camera flight. */
export interface GlobeTransition {
  duration?: number;
  ease?: readonly [number, number, number, number];
}

export interface GlobeChartProps {
  /**
   * GeoJSON FeatureCollection (e.g. countries from TopoJSON). Features with
   * `properties: null` are fine; layers receive them with `properties: {}`.
   */
  data: FeatureCollection<Geometry, GlobeFeatureProperties | GeoJsonProperties>;
  /** Controlled view: the 3D globe or the flat map. */
  view?: GlobeView;
  /** Initial view when uncontrolled. Default: "globe" */
  defaultView?: GlobeView;
  /** Called when the view changes (toggle, `setView`). */
  onViewChange?: (view: GlobeView) => void;
  /** Projection of the flat view. Default: "equirectangular" */
  flatProjection?: GlobeFlatProjection;
  /**
   * How the globe turns into the map. `blend` cross-fades the projections;
   * `unroll` flattens the sphere's curvature like peeling a ball.
   * Default: "blend"
   */
  morph?: GlobeMorph;
  /** Globe ↔ flat morph timing. Default: 1400ms, in-out cubic */
  transition?: GlobeTransition;
  /** Slide the centre longitude to 0° (Greenwich) as the map flattens. Default: true */
  recentre?: boolean;
  /** Straighten the globe's tilt before it flattens. Default: true */
  straightenFirst?: boolean;
  /** Globe rotation `[longitude, latitude]` in degrees. Default: [-10, -25] */
  rotate?: [number, number];
  /** Drag to rotate the globe / scroll the map. Default: true */
  draggable?: boolean;
  /**
   * Spin the globe at this many degrees per second while idle. Pauses on
   * hover, drag, keyboard focus inside the chart, while zoomed or focused, and
   * while the chart is offscreen; off under reduced motion. Default: false
   */
  autoRotate?: number | false;
  /** Globe radius as a fraction of the frame's short side (> 0). Default: 0.9 */
  globeSize?: number;
  /**
   * Shift the resting globe off-centre, as a fraction of the frame
   * `[x, y]` (e.g. `[-0.2, 0.05]` = left and slightly down) — to leave room
   * for overlaid UI. Slides back to the centre as you zoom in (fully by 1.5×)
   * or flatten to the map. Default: [0, 0]
   */
  globeOffset?: [number, number];
  /** CSS aspect ratio of the chart. Default: "16 / 9" */
  aspectRatio?: string;
  /** Click a region or marker to fly to it; click again, the background or press Escape to fly back. Default: false */
  clickToZoom?: boolean;
  /** Maximum zoom when fitting a focused region. Default: 6 */
  focusMaxZoom?: number;
  /** Zoom when focusing a marker. Default: 4 */
  markerZoom?: number;
  /** Space around a focused region, as a fraction of the frame. Default: 0.2 */
  focusPadding?: number;
  /** Click-to-zoom / zoom button flight timing. Default: 1100ms, in-out cubic */
  zoomTransition?: GlobeTransition;
  /** How far the camera pulls out mid-flight between two far-apart focuses (0–1). Default: 0.35 */
  flyArc?: number;
  /**
   * Wheel and pinch zoom (both views), as cooperative gestures so the page
   * still scrolls: the wheel zooms with Ctrl/⌘ held (trackpad pinch sends
   * this) or once already zoomed in; on touch, one finger swipes vertically
   * to scroll the page and two fingers pinch. Once zoomed in, one finger pans
   * freely. Default: false
   */
  zoomEnabled?: boolean;
  /** Minimum zoom (at least 0.1). Default: 1 */
  zoomMin?: number;
  /** Maximum zoom for wheel, pinch and `zoomIn`. Default: 8 */
  zoomMax?: number;
  /** Accessible label. Default: "World map" */
  ariaLabel?: string;
  className?: string;
  /** Layers: GlobeSphere, GlobeGraticule, GlobeFeature, GlobeMarker, GlobeTooltip, GlobeViewToggle, GlobeZoomControls */
  children: ReactNode;
}

const DEFAULT_EASE = [0.65, 0, 0.35, 1] as const;
const DEFAULT_ROTATE: [number, number] = [-10, -25];
const NO_OFFSET: [number, number] = [0, 0];
const CLICK_SLOP_PX = 4;
const WHEEL_ZOOM_SPEED = 0.002;

const SVG_LAYER_NAMES = new Set([
  "GlobeSphere",
  "GlobeGraticule",
  "GlobeFeature",
  "GlobeMarker",
]);

function layerName(type: unknown): string | null {
  if (typeof type === "function" || (typeof type === "object" && type)) {
    const named = type as {
      displayName?: string;
      name?: string;
      type?: { displayName?: string; name?: string };
    };
    return (
      named.displayName ??
      named.type?.displayName ??
      named.type?.name ??
      named.name ??
      null
    );
  }
  return null;
}

function separateChildren(children: ReactNode) {
  const svg: ReactNode[] = [];
  const overlay: ReactNode[] = [];
  for (const child of React.Children.toArray(children)) {
    if (React.isValidElement(child)) {
      const name = layerName(child.type);
      if (name && SVG_LAYER_NAMES.has(name)) {
        svg.push(child);
        continue;
      }
    }
    overlay.push(child);
  }
  return { svg, overlay };
}

function largestPolygon(feature: GlobeFeature): GeoPermissibleObjects {
  const { geometry } = feature;
  if (geometry?.type !== "MultiPolygon") {
    return feature;
  }
  let best: Polygon | null = null;
  let bestArea = -1;
  for (const coordinates of geometry.coordinates) {
    const polygon: Polygon = { type: "Polygon", coordinates };
    const area = geoArea(polygon);
    if (area > bestArea) {
      bestArea = area;
      best = polygon;
    }
  }
  return best ?? feature;
}

type Focus =
  | { kind: "feature"; index: number; key: string }
  | {
      kind: "point";
      key: string;
      coordinates: [number, number];
      zoom?: number;
    };

interface ProgressTween {
  from: number;
  to: number;
  start: number;
  duration: number;
}

interface DragState {
  pointerId: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
  target: EventTarget | null;
}

interface HoverTarget {
  featureIndex: number | null;
  markerKey: string | null;
}

const NO_HOVER: HoverTarget = { featureIndex: null, markerKey: null };

function hoverTargetOf(target: EventTarget | null): HoverTarget {
  const el = target instanceof Element ? target : null;
  const marker = el?.closest("[data-globe-marker]");
  if (marker) {
    return {
      featureIndex: null,
      markerKey: marker.getAttribute("data-globe-marker"),
    };
  }
  const feature = el?.closest("[data-globe-feature]");
  if (feature) {
    return {
      featureIndex: Number(feature.getAttribute("data-globe-feature")),
      markerKey: null,
    };
  }
  return NO_HOVER;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

const isFinitePoint = (p: readonly [number, number]) =>
  Number.isFinite(p[0]) && Number.isFinite(p[1]);

const noop = () => undefined;

/**
 * Cooperative touch: unzoomed, vertical swipes scroll the page while
 * horizontal drags rotate and two fingers pinch; zoomed in, one finger pans.
 */
function touchActionFor(zoomed: boolean, interactive: boolean): string {
  if (!interactive) {
    return "manipulation";
  }
  return zoomed ? "none" : "pan-y";
}

/**
 * A primary press on the map stage. Overlay content (toggles, legends,
 * sliders, labels) keeps its own pointer handling; right/middle clicks don't
 * drag.
 */
function isStagePress(
  event: ReactPointerEvent<HTMLDivElement>,
  svg: SVGSVGElement | null
): boolean {
  const { target } = event;
  if (!(svg && target instanceof Node && svg.contains(target))) {
    return false;
  }
  return event.pointerType !== "mouse" || event.button === 0;
}

/** Uid of the chart the user last pressed, for Escape. */
let lastInteractedGlobe: string | null = null;

/**
 * A choropleth on a 3D globe that unrolls into a flat world map. Compose it
 * from `GlobeSphere`, `GlobeGraticule`, `GlobeFeature`, `GlobeMarker`,
 * `GlobeTooltip`, `GlobeViewToggle` and `GlobeZoomControls`; drive it from
 * code with `useGlobe()`.
 */
export function GlobeChart({
  data,
  view: viewProp,
  defaultView = "globe",
  onViewChange,
  flatProjection = "equirectangular",
  morph = "blend",
  transition,
  recentre = true,
  straightenFirst = true,
  rotate = DEFAULT_ROTATE,
  draggable = true,
  autoRotate = false,
  globeSize: globeSizeProp = 0.9,
  globeOffset = NO_OFFSET,
  aspectRatio = "16 / 9",
  clickToZoom = false,
  focusMaxZoom = 6,
  markerZoom = 4,
  focusPadding = 0.2,
  zoomTransition,
  flyArc = 0.35,
  zoomEnabled = false,
  zoomMin: zoomMinProp = 1,
  zoomMax: zoomMaxProp = 8,
  ariaLabel = "World map",
  className,
  children,
}: GlobeChartProps) {
  const globeSize = globeSizeProp > 0 ? globeSizeProp : 0.9;
  const zoomMin = Math.max(0.1, zoomMinProp);
  const zoomMax = Math.max(zoomMin, zoomMaxProp);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const { width, height } = useElementSize(containerRef, 10);
  const reducedMotion = useReducedMotion() === true;
  const uid = `globe-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const [innerView, setInnerView] = useState<GlobeView>(defaultView);
  const view = viewProp ?? innerView;
  const [hover, setHover] = useState<HoverTarget>(NO_HOVER);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [dragging, setDragging] = useState(false);
  const [ready, setReady] = useState(false);
  // Bumped when the hovered marker re-registers (e.g. its value ticks).
  const [markerVersion, setMarkerVersion] = useState(0);

  // Everything the rAF loop reads lives in refs, so animation never re-renders.
  const config = {
    flatProjection,
    morph,
    morphDuration: reducedMotion ? 0 : (transition?.duration ?? 1400),
    morphEase: cubicBezier(...(transition?.ease ?? DEFAULT_EASE)),
    recentre,
    straightenFirst,
    draggable,
    autoRotate: reducedMotion ? 0 : autoRotate || 0,
    globeSize,
    globeOffset,
    clickToZoom,
    focusMaxZoom,
    markerZoom,
    focusPadding,
    zoomDuration: reducedMotion ? 0 : (zoomTransition?.duration ?? 1100),
    zoomEase: cubicBezier(...(zoomTransition?.ease ?? DEFAULT_EASE)),
    flyArc,
    zoomEnabled,
    zoomMin,
    zoomMax,
  };
  const configRef = useRef(config);
  configRef.current = config;
  const sizeRef = useRef({ width, height });
  sizeRef.current = { width, height };

  const progressRef = useRef(view === "flat" ? 1 : 0);
  const rotateRef = useRef<[number, number]>([rotate[0], rotate[1]]);
  const panRef = useRef(0);
  const cameraRef = useRef<GlobeCamera>(IDLE_CAMERA);
  const progressTweenRef = useRef<ProgressTween | null>(null);
  const cameraTweenRef = useRef<GlobeCameraTween | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  const focusRef = useRef<Focus | null>(null);
  focusRef.current = focus;
  const hoverRef = useRef(hover);
  hoverRef.current = hover;
  const dirtyRef = useRef(true);
  /** On screen and the tab visible; offscreen charts neither spin nor draw. */
  const visibleRef = useRef(true);
  /** Keyboard (focus-visible) focus is inside the chart; pauses autoRotate. */
  const focusWithinRef = useRef(false);
  /** Schedules a frame if the loop is idle; set by the loop effect. */
  const wakeRef = useRef<() => void>(noop);
  const drawersRef = useRef(new Set<GlobeDrawer>());
  const markersRef = useRef(new Map<string, GlobeMarkerData>());

  const features = useMemo<GlobeFeatureItem[]>(
    () =>
      data.features.map((input) => {
        // Normalise `properties: null` so layers can read properties safely.
        const feature = (
          input.properties ? input : { ...input, properties: {} }
        ) as GlobeFeature;
        const focusShape = largestPolygon(feature);
        return {
          feature,
          focusShape,
          centroid: geoCentroid(focusShape) as [number, number],
        };
      }),
    [data]
  );
  const featuresRef = useRef(features);
  featuresRef.current = features;

  /** Redraw on the next frame (wakes the loop if it is idle). */
  const invalidate = useCallback(() => {
    dirtyRef.current = true;
    wakeRef.current();
  }, []);

  // Rotation changes from props (docs controls) re-aim the globe.
  const [rotateLon, rotateLat] = rotate;
  useEffect(() => {
    rotateRef.current = [rotateLon, rotateLat];
    invalidate();
  }, [rotateLon, rotateLat, invalidate]);

  // Any prop or state change redraws on the next frame (and resumes spinning).
  useEffect(() => {
    invalidate();
  });

  // Per-frame values (progress, zoom) for hooks, without re-rendering here.
  const store = useMemo(() => {
    const listeners = new Set<() => void>();
    const state = { progress: progressRef.current, zoom: 1 };
    const value: GlobeFrameStore & {
      publish: (progress: number, zoom: number) => void;
    } = {
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      getProgress: () => state.progress,
      getZoom: () => state.zoom,
      publish: (progress, zoom) => {
        const p = Math.round(progress * 100) / 100;
        const z = Math.round(zoom * 100) / 100;
        if (p === state.progress && z === state.zoom) {
          return;
        }
        state.progress = p;
        state.zoom = z;
        for (const listener of listeners) {
          listener();
        }
      },
    };
    return value;
  }, []);
  const zoom = useSyncExternalStore(store.subscribe, store.getZoom, () => 1);
  const isZoomed = focus !== null || zoom > 1.001;

  const frameFor = useCallback(
    (progress: number, camera: GlobeCamera = cameraRef.current): GlobeFrame => {
      const cfg = configRef.current;
      const { width: w, height: h } = sizeRef.current;
      return {
        mode: cfg.morph,
        flat: cfg.flatProjection,
        progress,
        rotate: rotateRef.current,
        pan: panRef.current,
        camera,
        recentre: cfg.recentre,
        straightenFirst: cfg.straightenFirst,
        width: w,
        height: h,
        globeSize: cfg.globeSize,
        offset: cfg.globeOffset,
        padding: Math.min(16, Math.min(w, h) * 0.04),
      };
    },
    []
  );

  const draw = useCallback(() => {
    const { width: w, height: h } = sizeRef.current;
    if (w === 0 || h === 0) {
      return false;
    }
    const moving =
      progressTweenRef.current !== null ||
      cameraTweenRef.current !== null ||
      dragRef.current !== null;
    const frame = frameFor(progressRef.current);
    const projection = buildProjection(frame);
    // Coarser resampling while moving; full detail at rest.
    projection.precision(moving ? 0.8 : 0.3);
    const state: GlobeDrawState = {
      projection,
      path: geoPath(projection).digits(1),
      frame,
      camera: cameraRef.current,
      moving,
      clipAngle: frameClipAngle(frame),
      centre: frameCentre(frame),
    };
    for (const drawer of drawersRef.current) {
      drawer(state);
    }
    return true;
  }, [frameFor]);

  // One rAF loop: tween the morph and the camera, spin, draw when dirty. It
  // idles (no frames scheduled) once nothing moves; `invalidate` wakes it.
  useEffect(() => {
    let raf = 0;
    /** Previous frame time; 0 after idling, so a resumed spin doesn't jump. */
    let last = 0;
    let drawn = false;
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one rAF step: morph, camera, spin, draw
    const tick = (now: number) => {
      raf = 0;
      const dt = last === 0 ? 0 : Math.min(64, now - last);
      last = now;
      const cfg = configRef.current;

      const tween = progressTweenRef.current;
      if (tween) {
        const t =
          tween.duration <= 0
            ? 1
            : Math.min(1, (now - tween.start) / tween.duration);
        progressRef.current = lerp(tween.from, tween.to, cfg.morphEase(t));
        if (t >= 1) {
          progressRef.current = tween.to;
          progressTweenRef.current = null;
        }
        dirtyRef.current = true;
      }

      const camTween = cameraTweenRef.current;
      if (camTween) {
        const t =
          camTween.duration <= 0
            ? 1
            : Math.min(1, (now - camTween.start) / camTween.duration);
        cameraRef.current = easeCamera(camTween, cfg.zoomEase(t));
        if (t >= 1) {
          cameraRef.current = camTween.to;
          cameraTweenRef.current = null;
        }
        dirtyRef.current = true;
      }

      // Offscreen or hidden: stop here; the next wake catches up.
      if (!visibleRef.current) {
        last = 0;
        return;
      }

      // Spin only the free globe: not zoomed, dragged, hovered or focused.
      const hovered = hoverRef.current;
      const spinning =
        cfg.autoRotate !== 0 &&
        !dragRef.current &&
        !focusWithinRef.current &&
        !cameraTweenRef.current &&
        cameraRef.current.weight === 0 &&
        progressRef.current < 0.5 &&
        hovered.featureIndex === null &&
        hovered.markerKey === null;
      if (spinning) {
        const [lambda, phi] = rotateRef.current;
        rotateRef.current = [lambda + (cfg.autoRotate * dt) / 1000, phi];
        dirtyRef.current = true;
      }

      if (dirtyRef.current) {
        dirtyRef.current = false;
        if (draw() && !drawn) {
          drawn = true;
          setReady(true);
        }
        store.publish(progressRef.current, cameraRef.current.zoom);
      }

      if (spinning || progressTweenRef.current || cameraTweenRef.current) {
        raf = requestAnimationFrame(tick);
      } else {
        last = 0;
      }
    };
    wakeRef.current = () => {
      if (raf === 0) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      raf = 0;
      wakeRef.current = noop;
    };
  }, [draw, store]);

  // Keyboard focus inside the chart pauses autoRotate (a clicked toggle
  // doesn't: it's not focus-visible).
  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return;
    }
    const onFocusIn = (event: FocusEvent) => {
      const keyboard =
        event.target instanceof Element &&
        event.target.matches(":focus-visible");
      if (keyboard !== focusWithinRef.current) {
        focusWithinRef.current = keyboard;
        invalidate();
      }
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (!(next instanceof Node && el.contains(next))) {
        focusWithinRef.current = false;
        invalidate();
      }
    };
    el.addEventListener("focusin", onFocusIn);
    el.addEventListener("focusout", onFocusOut);
    return () => {
      el.removeEventListener("focusin", onFocusIn);
      el.removeEventListener("focusout", onFocusOut);
    };
  }, [invalidate]);

  // Pause drawing and spinning while offscreen or in a background tab.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return;
    }
    let intersecting = true;
    const update = () => {
      const visible = intersecting && !document.hidden;
      if (visible !== visibleRef.current) {
        visibleRef.current = visible;
        if (visible) {
          wakeRef.current();
        }
      }
    };
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((entries) => {
            const entry = entries.at(-1);
            if (entry) {
              intersecting = entry.isIntersecting;
              update();
            }
          });
    observer?.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  /** Zoom that fits `shape` once the morph reaches `atProgress`. */
  const fitZoom = useCallback(
    (item: GlobeFeatureItem, atProgress: number) => {
      const cfg = configRef.current;
      const { width: w, height: h } = sizeRef.current;
      const projection = buildProjection(
        frameFor(atProgress, {
          lon: item.centroid[0],
          lat: item.centroid[1],
          zoom: 1,
          weight: 1,
        })
      );
      const [[x0, y0], [x1, y1]] = geoPath(projection).bounds(item.focusShape);
      const k = Math.min(
        (w * (1 - 2 * cfg.focusPadding)) / Math.max(1, x1 - x0),
        (h * (1 - 2 * cfg.focusPadding)) / Math.max(1, y1 - y0)
      );
      return clamp(k, 1, cfg.focusMaxZoom);
    },
    [frameFor]
  );

  const cameraFor = useCallback(
    (next: Focus, atProgress: number): GlobeCamera | null => {
      if (next.kind === "point") {
        if (!isFinitePoint(next.coordinates)) {
          return null;
        }
        const [lon, lat] = next.coordinates;
        return {
          lon,
          lat,
          zoom: next.zoom ?? configRef.current.markerZoom,
          weight: 1,
        };
      }
      const item = featuresRef.current[next.index];
      if (!(item && isFinitePoint(item.centroid))) {
        return null;
      }
      return {
        lon: item.centroid[0],
        lat: item.centroid[1],
        zoom: fitZoom(item, atProgress),
        weight: 1,
      };
    },
    [fitZoom]
  );

  const flyCamera = useCallback((to: GlobeCamera) => {
    const current = cameraRef.current;
    // From the free view, start at the destination so only weight + zoom move.
    const from =
      current.weight === 0 ? { ...to, zoom: current.zoom, weight: 0 } : current;
    const travel =
      from.weight > 0
        ? Math.min(
            1,
            (geoDistance([from.lon, from.lat], [to.lon, to.lat]) * 180) /
              Math.PI /
              60
          )
        : 0;
    cameraTweenRef.current = {
      from,
      to,
      start: performance.now(),
      duration: configRef.current.zoomDuration,
      dip: configRef.current.flyArc * 0.75 * travel,
    };
    wakeRef.current();
  }, []);

  const setFocusState = useCallback((next: Focus | null) => {
    focusRef.current = next;
    setFocus(next);
  }, []);

  /** Fly back to the whole view from wherever the camera looks now. */
  const resetZoom = useCallback(() => {
    const cam = cameraRef.current;
    const tween = cameraTweenRef.current;
    const releasing = tween !== null && tween.to.weight === 0;
    if (
      !focusRef.current &&
      (releasing || (tween === null && cam.weight === 0 && cam.zoom === 1))
    ) {
      return;
    }
    // Fold the camera into the free view, so weight can ease to 0 (which
    // also releases the flat map's latitude shift) without a jump.
    const [r0, r1] = rotateRef.current;
    const lambda = r0 + angleDelta(r0, -cam.lon) * cam.weight;
    const phi = lerp(r1, -cam.lat, cam.weight);
    rotateRef.current = [lambda, phi];
    panRef.current = configRef.current.recentre ? lambda : 0;
    cameraTweenRef.current = {
      from: cam,
      to: { ...cam, zoom: 1, weight: 0 },
      start: performance.now(),
      duration: configRef.current.zoomDuration,
      dip: 0,
    };
    wakeRef.current();
    setFocusState(null);
  }, [setFocusState]);

  const focusOn = useCallback(
    (next: Focus) => {
      if (focusRef.current?.key === next.key) {
        resetZoom();
        return;
      }
      const atProgress = progressTweenRef.current?.to ?? progressRef.current;
      const camera = cameraFor(next, atProgress);
      if (!camera) {
        return;
      }
      setFocusState(next);
      flyCamera(camera);
    },
    [cameraFor, flyCamera, resetZoom, setFocusState]
  );

  const focusFeature = useCallback(
    (index: number) => {
      const item = featuresRef.current[index];
      if (item) {
        focusOn({
          kind: "feature",
          index,
          key: globeFeatureKey(item.feature, index),
        });
      }
    },
    [focusOn]
  );

  const focusPoint = useCallback(
    (coordinates: [number, number], key: string, pointZoom?: number) => {
      focusOn({ kind: "point", key, coordinates, zoom: pointZoom });
    },
    [focusOn]
  );

  /** Where an unfocused zoom should aim: the flight's target or the view centre. */
  const zoomAnchor = useCallback((): [number, number] => {
    const cam = cameraRef.current;
    const tween = cameraTweenRef.current;
    if (tween && tween.to.weight > 0) {
      return [tween.to.lon, tween.to.lat];
    }
    if (cam.weight > 0) {
      return [cam.lon, cam.lat];
    }
    return frameCentre(frameFor(progressRef.current));
  }, [frameFor]);

  const zoomTo = useCallback(
    (target: number) => {
      const cfg = configRef.current;
      const cam = cameraRef.current;
      const tween = cameraTweenRef.current;
      const base = tween ? tween.to.zoom : cam.zoom;
      const next = clamp(target, cfg.zoomMin, cfg.zoomMax);
      if (Math.abs(next - base) < 1e-3) {
        return;
      }
      if (next <= 1.001 && cfg.zoomMin >= 1) {
        resetZoom();
        return;
      }
      const [lon, lat] = zoomAnchor();
      // From the free view the camera is equivalent at weight 1, so start there.
      const from =
        cam.weight === 0 && !tween
          ? { lon, lat, zoom: cam.zoom, weight: 1 }
          : cam;
      cameraTweenRef.current = {
        from,
        to: { lon, lat, zoom: next, weight: 1 },
        start: performance.now(),
        duration: cfg.zoomDuration,
        dip: 0,
      };
      wakeRef.current();
    },
    [resetZoom, zoomAnchor]
  );

  const zoomIn = useCallback(
    (factor = 1.5) => {
      const base = cameraTweenRef.current?.to.zoom ?? cameraRef.current.zoom;
      zoomTo(base * factor);
    },
    [zoomTo]
  );
  const zoomOut = useCallback(
    (factor = 1.5) => {
      const base = cameraTweenRef.current?.to.zoom ?? cameraRef.current.zoom;
      zoomTo(base / factor);
    },
    [zoomTo]
  );

  /** Wheel / pinch: set zoom right away (no tween). */
  const zoomImmediate = useCallback(
    (target: number) => {
      const cfg = configRef.current;
      const next = clamp(target, cfg.zoomMin, cfg.zoomMax);
      if (next <= 1.001 && cfg.zoomMin >= 1) {
        resetZoom();
        return;
      }
      const cam = cameraRef.current;
      // Mid-flight, stay where the camera is rather than jumping to its target.
      const [lon, lat] = cam.weight > 0 ? [cam.lon, cam.lat] : zoomAnchor();
      cameraTweenRef.current = null;
      cameraRef.current = { lon, lat, zoom: next, weight: 1 };
      invalidate();
      store.publish(progressRef.current, next);
    },
    [invalidate, resetZoom, store, zoomAnchor]
  );

  const animateView = useCallback(
    (next: GlobeView) => {
      const to = next === "flat" ? 1 : 0;
      const from = progressRef.current;
      if (from === to && !progressTweenRef.current) {
        return;
      }
      // Interruptible: a reversal mid-flight runs for the remaining distance.
      const duration = configRef.current.morphDuration * Math.abs(to - from);
      progressTweenRef.current = {
        from,
        to,
        start: performance.now(),
        duration,
      };
      // Focused? Re-fit it for the view we're heading to.
      const current = focusRef.current;
      const camera = current ? cameraFor(current, to) : null;
      if (camera) {
        cameraTweenRef.current = {
          from: cameraRef.current,
          to: camera,
          start: performance.now(),
          duration,
          dip: 0,
        };
      }
      wakeRef.current();
    },
    [cameraFor]
  );

  // The view prop (or internal state) drives the morph.
  const firstViewRef = useRef(true);
  useEffect(() => {
    if (firstViewRef.current) {
      firstViewRef.current = false;
      return;
    }
    animateView(view);
  }, [view, animateView]);

  const setView = useCallback(
    (next: GlobeView) => {
      if (viewProp === undefined) {
        setInnerView(next);
      }
      onViewChange?.(next);
    },
    [viewProp, onViewChange]
  );

  const toggleView = useCallback(
    () => setView(view === "flat" ? "globe" : "flat"),
    [setView, view]
  );

  useEffect(() => {
    // Only the chart holding focus, or the one last pressed while nothing
    // else has focus, answers Escape.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      const el = containerRef.current;
      const active = document.activeElement;
      const focusedHere = el !== null && active !== null && el.contains(active);
      const idleFocus = active === null || active === document.body;
      if (focusedHere || (idleFocus && lastInteractedGlobe === uid)) {
        resetZoom();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (lastInteractedGlobe === uid) {
        lastInteractedGlobe = null;
      }
    };
  }, [resetZoom, uid]);

  // Turning click-to-zoom off releases a focus.
  useEffect(() => {
    if (!clickToZoom && focusRef.current) {
      resetZoom();
    }
  }, [clickToZoom, resetZoom]);

  // Cooperative wheel zoom: Ctrl/⌘ + wheel (trackpad pinch sends ctrlKey) or
  // any wheel once zoomed in; otherwise the page scrolls. Non-passive so a
  // zooming wheel doesn't also scroll the page.
  useEffect(() => {
    const el = containerRef.current;
    if (!(el && zoomEnabled)) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      const cfg = configRef.current;
      const zoomed =
        (cameraTweenRef.current?.to.zoom ?? cameraRef.current.zoom) >
        Math.max(1, cfg.zoomMin) + 1e-3;
      if (!(event.ctrlKey || event.metaKey || zoomed)) {
        return;
      }
      event.preventDefault();
      const cam = cameraRef.current;
      zoomImmediate(cam.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomEnabled, zoomImmediate]);

  const updateHover = useCallback((next: HoverTarget) => {
    const current = hoverRef.current;
    if (
      current.featureIndex !== next.featureIndex ||
      current.markerKey !== next.markerKey
    ) {
      hoverRef.current = next;
      setHover(next);
    }
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!isStagePress(event, svgRef.current)) {
      return;
    }
    lastInteractedGlobe = uid;
    if (event.pointerType !== "mouse") {
      // Touch has no hover: a tap shows the tooltip.
      updateHover(hoverTargetOf(target));
    }
    // One drag at a time: without pinch, extra fingers are ignored.
    if (dragRef.current && !configRef.current.zoomEnabled) {
      return;
    }
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    if (pointersRef.current.size === 2 && configRef.current.zoomEnabled) {
      const [a, b] = [...pointersRef.current.values()];
      if (a && b) {
        event.currentTarget.setPointerCapture(event.pointerId);
        pinchRef.current = {
          distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
          zoom: cameraRef.current.zoom,
        };
        dragRef.current = null;
        setDragging(false);
      }
      return;
    }
    // A third finger (or one left over from a pinch) doesn't start a drag.
    if (dragRef.current || pinchRef.current) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      target,
    };
  };

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: pinch, drag (camera / map / globe) and hover in one handler
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
    }
    const pinch = pinchRef.current;
    if (pinch) {
      const [a, b] = [...pointersRef.current.values()];
      if (a && b) {
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        zoomImmediate((pinch.zoom * distance) / pinch.distance);
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag) {
      if (event.pointerType === "mouse") {
        updateHover(hoverTargetOf(event.target));
      }
      return;
    }
    if (drag.pointerId !== event.pointerId) {
      return;
    }
    // Past the slop it's a drag, not a click, even when dragging is off.
    if (
      !drag.moved &&
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) <
        CLICK_SLOP_PX
    ) {
      return;
    }
    if (!configRef.current.draggable) {
      drag.moved = true;
      return;
    }
    if (!drag.moved) {
      drag.moved = true;
      setDragging(true);
      updateHover(NO_HOVER);
    }
    const degPerPx = 180 / Math.PI / frameScale(frameFor(progressRef.current));
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;

    if (cameraRef.current.weight > 0.5) {
      // Zoomed in: drag moves the camera.
      cameraTweenRef.current = null;
      const cam = cameraRef.current;
      cameraRef.current = {
        ...cam,
        weight: 1,
        lon: cam.lon - dx * degPerPx,
        lat: clamp(cam.lat + dy * degPerPx, -80, 80),
      };
    } else if (progressRef.current >= 0.5) {
      // Flat: scroll longitude (wraps forever).
      panRef.current += dx * degPerPx;
    } else {
      const [lambda, phi] = rotateRef.current;
      rotateRef.current = [
        lambda + dx * degPerPx,
        clamp(phi - dy * degPerPx, -80, 80),
      ];
    }
    invalidate();
  };

  const endPointer = (
    event: ReactPointerEvent<HTMLDivElement>,
    cancelled: boolean
  ) => {
    pointersRef.current.delete(event.pointerId);
    if (pinchRef.current) {
      if (pointersRef.current.size < 2) {
        pinchRef.current = null;
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current = null;
    setDragging(false);
    invalidate();
    if (drag.moved || cancelled || !configRef.current.clickToZoom) {
      return;
    }
    const target = hoverTargetOf(drag.target);
    if (target.markerKey !== null) {
      const marker = markersRef.current.get(target.markerKey);
      if (marker) {
        focusPoint(marker.coordinates, marker.key);
      }
    } else if (target.featureIndex === null) {
      resetZoom();
    } else {
      focusFeature(target.featureIndex);
    }
  };

  const registerDrawer = useCallback(
    (drawer: GlobeDrawer) => {
      drawersRef.current.add(drawer);
      invalidate();
      return () => {
        drawersRef.current.delete(drawer);
      };
    },
    [invalidate]
  );

  const registerMarker = useCallback((marker: GlobeMarkerData) => {
    markersRef.current.set(marker.key, marker);
    // The tooltip reads markers at render: refresh it when the hovered one
    // changes (live values).
    if (hoverRef.current.markerKey === marker.key) {
      setMarkerVersion((v) => v + 1);
    }
    return () => {
      if (markersRef.current.get(marker.key) === marker) {
        markersRef.current.delete(marker.key);
        if (hoverRef.current.markerKey === marker.key) {
          setMarkerVersion((v) => v + 1);
        }
      }
    };
  }, []);

  const stable = useMemo<GlobeStableContextValue>(
    () => ({
      features,
      width,
      height,
      uid,
      containerRef,
      registerDrawer,
      registerMarker,
      invalidate,
    }),
    [features, width, height, uid, registerDrawer, registerMarker, invalidate]
  );

  // `markerVersion` re-reads markersRef after the hovered marker re-registers.
  const hoveredMarker = useMemo(
    () =>
      hover.markerKey === null
        ? null
        : (markersRef.current.get(hover.markerKey) ?? null),
    [hover.markerKey, markerVersion]
  );
  const interaction = useMemo<GlobeInteractionContextValue>(
    () => ({
      hoveredFeatureIndex: hover.featureIndex,
      hoveredMarker,
      focusedFeatureIndex: focus?.kind === "feature" ? focus.index : null,
      focusedKey: focus?.key ?? null,
      dragging,
    }),
    [hover.featureIndex, hoveredMarker, focus, dragging]
  );

  const api = useMemo<GlobeApi>(
    () => ({
      view,
      setView,
      toggleView,
      getProgress: () => progressRef.current,
      zoom,
      zoomMin,
      zoomMax,
      zoomIn,
      zoomOut,
      resetZoom,
      focusFeature,
      focusPoint,
      focusedKey: focus?.key ?? null,
      isFocused: focus !== null,
      isZoomed,
    }),
    [
      view,
      setView,
      toggleView,
      zoom,
      zoomMin,
      zoomMax,
      zoomIn,
      zoomOut,
      resetZoom,
      focusFeature,
      focusPoint,
      focus,
      isZoomed,
    ]
  );

  const { svg, overlay } = useMemo(
    () => separateChildren(children),
    [children]
  );

  const dragCursor = dragging ? "grabbing" : "grab";
  const cursor = draggable ? dragCursor : undefined;
  const touchAction = touchActionFor(isZoomed, draggable || zoomEnabled);

  return (
    <GlobeStableContext.Provider value={stable}>
      <GlobeFrameStoreContext.Provider value={store}>
        <GlobeApiContext.Provider value={api}>
          <GlobeInteractionContext.Provider value={interaction}>
            <div
              className={cn(
                "relative w-full select-none overflow-hidden",
                className
              )}
              data-slot="globe-chart"
              onPointerCancel={(event) => endPointer(event, true)}
              onPointerDown={onPointerDown}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") {
                  updateHover(NO_HOVER);
                }
              }}
              onPointerMove={onPointerMove}
              onPointerUp={(event) => endPointer(event, false)}
              ref={containerRef}
              style={{
                aspectRatio,
                touchAction,
                cursor,
              }}
            >
              {width > 0 && height > 0 && (
                <>
                  <svg
                    aria-label={ariaLabel}
                    className="absolute inset-0 size-full"
                    height={height}
                    ref={svgRef}
                    role="img"
                    style={{
                      opacity: ready ? 1 : 0,
                      transition: reducedMotion
                        ? undefined
                        : "opacity 400ms ease-out",
                    }}
                    width={width}
                  >
                    {svg}
                  </svg>
                  {overlay}
                </>
              )}
            </div>
          </GlobeInteractionContext.Provider>
        </GlobeApiContext.Provider>
      </GlobeFrameStoreContext.Provider>
    </GlobeStableContext.Provider>
  );
}

GlobeChart.displayName = "GlobeChart";

export default GlobeChart;
