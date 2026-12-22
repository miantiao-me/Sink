"use client";

import type { GeoPath, GeoPermissibleObjects, GeoProjection } from "d3-geo";
import type { Feature, Geometry } from "geojson";
import {
  createContext,
  type RefObject,
  useContext,
  useSyncExternalStore,
} from "react";
import type { GlobeCamera, GlobeFrame } from "./globe-projection";

export interface GlobeFeatureProperties {
  name?: string;
  id?: string | number;
  [key: string]: unknown;
}

export type GlobeFeature = Feature<Geometry, GlobeFeatureProperties>;

export type GlobeView = "globe" | "flat";

/** Stable key for a feature: `id`, `properties.id`, `properties.name`, else index. */
export function globeFeatureKey(feature: GlobeFeature, index: number): string {
  return String(
    feature.id ?? feature.properties?.id ?? feature.properties?.name ?? index
  );
}

/** A region plus what click-to-zoom fits and centres on. */
export interface GlobeFeatureItem {
  feature: GlobeFeature;
  /** Largest polygon (mainland USA, not Alaska). */
  focusShape: GeoPermissibleObjects;
  centroid: [number, number];
}

/** Everything a layer needs to redraw itself for the current frame. */
export interface GlobeDrawState {
  projection: GeoProjection;
  /** Path generator for `projection`, 1-decimal output. */
  path: GeoPath;
  frame: GlobeFrame;
  camera: GlobeCamera;
  /** True while the view morphs, the camera flies or the user drags. */
  moving: boolean;
  /** Visible cap in degrees from the view centre; `null` = whole sphere. */
  clipAngle: number | null;
  /** [lon, lat] at the centre of the frame. */
  centre: [number, number];
}

export type GlobeDrawer = (state: GlobeDrawState) => void;

/** Marker data the tooltip shows; registered by `GlobeMarker`. */
export interface GlobeMarkerData {
  key: string;
  label: string;
  coordinates: [number, number];
  value?: number;
}

export interface GlobeStableContextValue {
  features: readonly GlobeFeatureItem[];
  width: number;
  height: number;
  /** Prefix for ids inside this chart (patterns, clip paths). */
  uid: string;
  containerRef: RefObject<HTMLDivElement | null>;
  /** Run `drawer` on every frame that changes; returns an unregister. */
  registerDrawer: (drawer: GlobeDrawer) => () => void;
  registerMarker: (marker: GlobeMarkerData) => () => void;
  /** Redraw on the next animation frame. */
  invalidate: () => void;
}

export interface GlobeInteractionContextValue {
  hoveredFeatureIndex: number | null;
  hoveredMarker: GlobeMarkerData | null;
  focusedFeatureIndex: number | null;
  focusedKey: string | null;
  dragging: boolean;
}

export interface GlobeApi {
  /** The view the chart is showing or heading to. */
  view: GlobeView;
  setView: (view: GlobeView) => void;
  toggleView: () => void;
  /** Live morph progress: 0 = globe, 1 = flat. Use `useGlobeProgress` to subscribe. */
  getProgress: () => number;
  /** Camera zoom (1 = whole view), rounded to 2 decimals. */
  zoom: number;
  zoomMin: number;
  zoomMax: number;
  /** Zoom in about the view centre (globe or flat). Default factor: 1.5 */
  zoomIn: (factor?: number) => void;
  /** Zoom out about the view centre. Default factor: 1.5 */
  zoomOut: (factor?: number) => void;
  /** Release any focus and zoom back to the whole view. */
  resetZoom: () => void;
  /** Fly to a feature by index (fits it in the frame). */
  focusFeature: (index: number) => void;
  /** Fly to `[lon, lat]`; `key` identifies it for `focusedKey`. */
  focusPoint: (
    coordinates: [number, number],
    key: string,
    zoom?: number
  ) => void;
  /** Key of the focused feature or point, else null. */
  focusedKey: string | null;
  isFocused: boolean;
  /** Zoomed in (by focus, buttons, wheel or pinch). */
  isZoomed: boolean;
}

/** Tiny external store for per-frame values (progress, zoom). */
export interface GlobeFrameStore {
  subscribe: (listener: () => void) => () => void;
  getProgress: () => number;
  getZoom: () => number;
}

const noop = () => undefined;

export const GlobeStableContext = createContext<GlobeStableContextValue | null>(
  null
);

export const GlobeInteractionContext =
  createContext<GlobeInteractionContextValue>({
    hoveredFeatureIndex: null,
    hoveredMarker: null,
    focusedFeatureIndex: null,
    focusedKey: null,
    dragging: false,
  });

export const GlobeApiContext = createContext<GlobeApi>({
  view: "globe",
  setView: noop,
  toggleView: noop,
  getProgress: () => 0,
  zoom: 1,
  zoomMin: 1,
  zoomMax: 1,
  zoomIn: noop,
  zoomOut: noop,
  resetZoom: noop,
  focusFeature: noop,
  focusPoint: noop,
  focusedKey: null,
  isFocused: false,
  isZoomed: false,
});

export const GlobeFrameStoreContext = createContext<GlobeFrameStore>({
  subscribe: () => noop,
  getProgress: () => 0,
  getZoom: () => 1,
});

export function useGlobeStable(): GlobeStableContextValue {
  const value = useContext(GlobeStableContext);
  if (!value) {
    throw new Error("Globe layers must be rendered inside <GlobeChart>.");
  }
  return value;
}

export function useGlobeInteraction(): GlobeInteractionContextValue {
  return useContext(GlobeInteractionContext);
}

/**
 * View, zoom and focus controls for the nearest `GlobeChart` — build your own
 * toggles, zoom buttons or "fly to" lists with it.
 */
export function useGlobe(): GlobeApi {
  return useContext(GlobeApiContext);
}

/** Morph progress (0 = globe, 1 = flat), re-rendering as it animates. */
export function useGlobeProgress(): number {
  const store = useContext(GlobeFrameStoreContext);
  return useSyncExternalStore(store.subscribe, store.getProgress, () => 0);
}
