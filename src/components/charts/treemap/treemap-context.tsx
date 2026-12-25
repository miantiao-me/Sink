"use client";

import {
  createContext,
  type RefObject,
  useContext,
  useSyncExternalStore,
} from "react";
import type { ChartStatFlowFormat } from "../chart-stat-flow";
import type { TreemapTones } from "./treemap-colors";
import { at } from "./treemap-geometry";
import { type Hierarchy, pathTo, type TreemapItem } from "./treemap-hierarchy";
import type { SceneConfig } from "./treemap-scene";

export interface TreemapPointer {
  index: number;
  x: number;
  y: number;
}

/** Hover lives outside React state, so moving the pointer renders nothing. */
export function createHoverStore() {
  let state: TreemapPointer | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next: TreemapPointer | null) => {
      state = next;
      for (const listener of listeners) {
        listener();
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type HoverStore = ReturnType<typeof createHoverStore>;

export interface TreemapContextValue {
  hierarchy: Hierarchy;
  /** The node that fills the chart. */
  focus: TreemapItem;
  /** Drills into a group, or back out, by node id. */
  zoomTo: (id: string) => void;
  tones: TreemapTones;
  config: SceneConfig;
  format: (value: number) => string;
  formatOptions: ChartStatFlowFormat;
  prefix?: string;
  suffix?: string;
  /** Unique prefix for the ids of pattern fills. */
  patternId: string;
  containerRef: RefObject<HTMLDivElement | null>;
  width: number;
  height: number;
  hover: HoverStore;
}

const TreemapContext = createContext<TreemapContextValue | null>(null);

export const TreemapProvider = TreemapContext.Provider;

export function useTreemap(): TreemapContextValue {
  const context = useContext(TreemapContext);
  if (!context) {
    throw new Error("useTreemap must be used within TreemapChart");
  }
  return context;
}

/** What the tooltip knows about the cell or group under the pointer. */
export interface TreemapHoverInfo {
  id: string;
  name: string;
  value: number;
  formattedValue: string;
  /** Names from the first level down to the parent. */
  trail: string[];
  parentName: string | null;
  /** Share of the parent, 0 to 1. Null on the first level. */
  shareOfParent: number | null;
  /** Share of all the data, 0 to 1. */
  shareOfTotal: number;
  color: string;
  isGroup: boolean;
}

export function useTreemapPointer(): TreemapPointer | null {
  const { hover } = useTreemap();
  return useSyncExternalStore(hover.subscribe, hover.get, () => null);
}

export function describeItem(
  { hierarchy, tones, format }: TreemapContextValue,
  item: TreemapItem
): TreemapHoverInfo {
  const root = at(hierarchy.nodes, 0);
  const parent = hierarchy.nodes[item.parent];
  const nested = parent !== undefined && parent !== root;
  return {
    id: item.id,
    name: item.name,
    value: item.value,
    formattedValue: format(item.value),
    trail: pathTo(hierarchy, item)
      .slice(1, -1)
      .map((index) => at(hierarchy.nodes, index).name),
    parentName: nested ? parent.name : null,
    shareOfParent: nested ? item.value / parent.value : null,
    shareOfTotal: item.value / root.value,
    color: at(tones.nodes, item.index).tone,
    isGroup: item.height > 0,
  };
}

/** The hovered cell or group, or null. Re-renders on every hover change. */
export function useTreemapHover(): TreemapHoverInfo | null {
  const context = useTreemap();
  const pointer = useTreemapPointer();
  const item = pointer ? context.hierarchy.nodes[pointer.index] : undefined;
  return item ? describeItem(context, item) : null;
}
