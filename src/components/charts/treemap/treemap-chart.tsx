"use client";

import {
  type CSSProperties,
  Fragment,
  isValidElement,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import {
  forEachChartChild,
  resolveChartChildElement,
} from "../chart-child-passthrough";
import {
  useElementSize,
  useIsomorphicLayoutEffect,
} from "../chart-parent-size";
import {
  type ChartStatFlowFormat,
  defaultChartStatFlowFormat,
} from "../chart-stat-flow";
import { useHydratedReducedMotion } from "../use-hydrated-reduced-motion";
import { useResolvedChartChildren } from "../use-resolved-chart-children";
import type { TreemapCellsProps } from "./treemap-cells";
import { buildTones, SOFT_INK, type TreemapColorBy } from "./treemap-colors";
import {
  createHoverStore,
  type TreemapContextValue,
  type TreemapPointer,
  TreemapProvider,
} from "./treemap-context";
import {
  TREEMAP_CONTOUR_DEFAULTS,
  type TreemapContoursProps,
} from "./treemap-contours";
import {
  NAME_WEIGHT,
  parseEasing,
  type Transition,
  TreemapEngine,
  type TreemapEnter,
  VALUE_WEIGHT,
} from "./treemap-engine";
import { at } from "./treemap-geometry";
import {
  TREEMAP_GROUP_DEFAULTS,
  type TreemapGroupsProps,
} from "./treemap-groups";
import {
  branchOf,
  buildHierarchy,
  type Hierarchy,
  isWithin,
  sameHierarchy,
  type TreemapNode,
} from "./treemap-hierarchy";
import {
  TREEMAP_LABEL_DEFAULTS,
  type TreemapLabelsProps,
} from "./treemap-labels";
import {
  createSceneBuilder,
  type Scene,
  type SceneConfig,
  type TreemapBoundary,
  type TreemapLayout,
} from "./treemap-scene";

export interface TreemapChartProps {
  /** One root node. Parents add up their children. */
  data: TreemapNode;
  /** How cells are arranged; switching morphs them. Default: `"squared"` */
  layout?: TreemapLayout;
  /** Outer shape of the convex layout. Default: `"rectangle"` */
  boundary?: TreemapBoundary;
  /** Corner radius of a rectangle or hexagon boundary, in px. Default: 16 */
  boundaryRadius?: number;
  /** Put larger siblings first. Turn off to keep cells in place in live data. Default: true */
  sort?: boolean;
  /** Levels to draw below the open group; 0 draws all. Default: 0 */
  levels?: number;
  /** Space between cells, in px. Default: 3 */
  gap?: number;
  /** Space between groups, in px. Default: 10 */
  groupGap?: number;
  /** Space inside each group's edge, in px. Default: 8 for bubbles, otherwise 0 */
  groupPadding?: number;
  /** What color stands for. Default: `"group"` */
  colorBy?: TreemapColorBy;
  /** One color per group. Default: `--chart-1` to `--chart-5` */
  colors?: readonly string[];
  /** How far smaller siblings fade into the background, 0 to 1. Default: 0.5 */
  fade?: number;
  /** Number format for labels, the tooltip and the breadcrumb total. */
  formatOptions?: ChartStatFlowFormat;
  prefix?: string;
  suffix?: string;
  /** Controlled open group: names from the root down, joined with " / ". */
  focusId?: string;
  onFocusChange?: (focusId: string) => void;
  /** Highlights a cell or group from outside, such as a legend. */
  hoveredId?: string | null;
  onHoverChange?: (id: string | null) => void;
  /** Bump to replay the entrance. */
  playKey?: number;
  /** Entrance animation. Default: `"unfold"` */
  enter?: TreemapEnter;
  /** Length of every transition, in ms. Default: 800 */
  animationDuration?: number;
  /** CSS easing for every transition. Default: ease-out to enter, ease-in-out to move */
  animationEasing?: string;
  /** Delay between the first and last cell to move, in ms. Default: 260 */
  stagger?: number;
  /** CSS aspect ratio of the chart. `"auto"` fills the parent's height. Default: `"16 / 9"` */
  aspectRatio?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

const nameOf = ({ type }: ReactElement) =>
  (type as { displayName?: string }).displayName ?? "";

interface Layers {
  above: ReactElement[];
  tooltips: ReactElement[];
  defs: ReactElement[];
  groups: ReactElement[];
  marks: ReactElement[];
  cells: TreemapCellsProps;
  groupProps: TreemapGroupsProps;
  labels: TreemapLabelsProps | null;
  contours: TreemapContoursProps | null;
}

/** Sorts children into layers and picks up the props the layout needs. */
function readLayers(children: ReactNode): Layers {
  const layers: Layers = {
    above: [],
    tooltips: [],
    defs: [],
    groups: [],
    marks: [],
    cells: {},
    groupProps: {},
    labels: null,
    contours: null,
  };
  forEachChartChild(children, (child, index) => {
    if (!isValidElement(child)) {
      return;
    }
    const element = resolveChartChildElement(child);
    const name = nameOf(element);
    const keyed = <Fragment key={child.key ?? index}>{child}</Fragment>;
    if (name === "TreemapBreadcrumb") {
      layers.above.push(keyed);
    } else if (name === "TreemapTooltip") {
      layers.tooltips.push(keyed);
    } else if (name === "TreemapGroups") {
      layers.groupProps = element.props as TreemapGroupsProps;
      layers.groups.push(keyed);
    } else if (name === "TreemapLabels") {
      layers.labels = element.props as TreemapLabelsProps;
    } else if (name === "TreemapContours") {
      layers.contours = element.props as TreemapContoursProps;
    } else if (name.includes("Pattern") || name.includes("Gradient")) {
      layers.defs.push(keyed);
    } else {
      if (name === "TreemapCells") {
        layers.cells = element.props as TreemapCellsProps;
      }
      layers.marks.push(keyed);
    }
  });
  return layers;
}

/** Longest wait for web fonts before drawing with whatever is there. */
const FONT_PATIENCE_MS = 1000;

/** Text widths in the chart's own font, or null until fonts have loaded. */
function useTextMeasure(ref: RefObject<HTMLElement | null>, ready: boolean) {
  const [fonts, setFonts] = useState(false);
  useEffect(() => {
    const done = () => setFonts(true);
    document.fonts.ready.then(done);
    const timer = window.setTimeout(done, FONT_PATIENCE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return useMemo(() => {
    if (!(ready && fonts)) {
      return null;
    }
    const context = document.createElement("canvas").getContext("2d");
    const family = ref.current
      ? getComputedStyle(ref.current).fontFamily
      : "sans-serif";
    const cache = new Map<string, number>();
    return (text: string, size: number, strong: boolean) => {
      // At the real size: some fonts get wider or narrower as they grow.
      const font = `${strong ? NAME_WEIGHT : VALUE_WEIGHT} ${size}px ${family}`;
      const key = `${font} ${text}`;
      let width = cache.get(key);
      if (width === undefined) {
        if (context) {
          context.font = font;
        }
        width = context?.measureText(text).width ?? text.length * size * 0.55;
        cache.set(key, width);
      }
      return width;
    };
  }, [ref, ready, fonts]);
}

/** Keeps the tree while its content stays the same, so inline data is fine. */
function useHierarchy(data: TreemapNode, sort: boolean): Hierarchy {
  const kept = useRef<Hierarchy | null>(null);
  return useMemo(() => {
    const next = buildHierarchy(data, sort);
    if (!(kept.current && sameHierarchy(kept.current, next))) {
      kept.current = next;
    }
    return kept.current;
  }, [data, sort]);
}

/** A value that only changes when its JSON does. */
function useStable<T>(value: T): T {
  const key = JSON.stringify(value);
  return useMemo(() => value, [key]);
}

function useFormat(
  options: ChartStatFlowFormat,
  prefix: string,
  suffix: string
) {
  return useMemo(() => {
    const { format } = new Intl.NumberFormat(undefined, options);
    return (value: number) => `${prefix}${format(value)}${suffix}`;
  }, [options, prefix, suffix]);
}

interface Shown {
  scene: Scene;
  morphKey: string;
  playKey: number;
}

/** What to play when the picture changes; sliders and resizes just apply. */
function transitionFor(
  previous: Shown | null,
  next: Shown,
  enter: TreemapEnter
): Transition {
  if (!previous || previous.playKey !== next.playKey) {
    return enter === "none" ? { kind: "cut" } : { kind: "enter", enter };
  }
  const { scene } = next;
  if (previous.scene.hierarchy !== scene.hierarchy) {
    return { kind: "morph" };
  }
  if (previous.scene.focus !== scene.focus) {
    return {
      kind: "zoom",
      from: previous.scene.focus,
      into: isWithin(scene.hierarchy, scene.focus, previous.scene.focus),
    };
  }
  return previous.morphKey === next.morphKey
    ? { kind: "cut" }
    : { kind: "morph" };
}

const EDGE = 1;
const DIM_OPACITY = "0.32";
const DIM_TRANSITION = "opacity 160ms ease-out";

const TreemapChartCore = memo(function TreemapChartCore({
  data,
  layout = "squared",
  boundary = "rectangle",
  boundaryRadius = 16,
  sort = true,
  levels = 0,
  gap = 3,
  groupGap = 10,
  groupPadding,
  colorBy = "group",
  colors: colorsProp,
  fade = 0.5,
  formatOptions: formatOptionsProp = defaultChartStatFlowFormat,
  prefix = "",
  suffix = "",
  focusId: focusIdProp,
  onFocusChange,
  hoveredId = null,
  onHoverChange,
  playKey = 0,
  enter = "unfold",
  animationDuration = 800,
  animationEasing,
  stagger = 260,
  aspectRatio = "16 / 9",
  className,
  style,
  children: childrenProp,
}: TreemapChartProps) {
  const children = useResolvedChartChildren(childrenProp);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const engineRef = useRef<TreemapEngine | null>(null);
  const shownRef = useRef<Shown | null>(null);
  const pointerRef = useRef("mouse");
  const [hover] = useState(createHoverStore);
  const patternId = `treemap${useId().replaceAll(":", "")}`;
  const reducedMotion = useHydratedReducedMotion();
  const { width, height } = useElementSize(containerRef, 60);
  const measure = useTextMeasure(containerRef, width > 0);
  const formatOptions = useStable(formatOptionsProp);
  const format = useFormat(formatOptions, prefix, suffix);
  const colors = useStable(colorsProp);
  const hierarchy = useHierarchy(data, sort);
  const layers = useMemo(() => readLayers(children), [children]);

  const root = at(hierarchy.nodes, 0);
  const [ownFocusId, setOwnFocusId] = useState(root.id);
  const requested = hierarchy.byId.get(focusIdProp ?? ownFocusId);
  // A leaf can't be opened, and a group may be gone from new data.
  const focus = requested && requested.height > 0 ? requested : root;
  const zoomTo = useCallback(
    (id: string) => {
      setOwnFocusId(id);
      onFocusChange?.(id);
    },
    [onFocusChange]
  );

  const { labels, contours, cells, groupProps } = layers;
  const config = useStable<SceneConfig>({
    layout,
    boundary,
    boundaryRadius,
    levels,
    gap,
    groupGap,
    groupPadding,
    radius: cells.radius ?? 6,
    groupNames:
      layers.groups.length > 0 &&
      (groupProps.labels ?? TREEMAP_GROUP_DEFAULTS.labels),
    smoothing: groupProps.smoothing ?? TREEMAP_GROUP_DEFAULTS.smoothing,
    labels: labels && {
      value: labels.showValue ?? TREEMAP_LABEL_DEFAULTS.showValue,
      minSize: labels.minSize ?? TREEMAP_LABEL_DEFAULTS.minSize,
      maxSize: labels.maxSize ?? TREEMAP_LABEL_DEFAULTS.maxSize,
    },
    contours: contours && {
      lines: contours.lines ?? TREEMAP_CONTOUR_DEFAULTS.lines,
      by: contours.by ?? TREEMAP_CONTOUR_DEFAULTS.by,
    },
  });
  // Settings that change the picture's structure morph.
  const morphKey = [
    layout,
    boundary,
    levels,
    config.groupNames,
    contours?.by,
    Boolean(contours),
  ].join();

  const build = useMemo(
    () => measure && createSceneBuilder({ hierarchy, format, measure }),
    [hierarchy, format, measure]
  );
  const scene = useMemo(
    () =>
      build && width > 0 && height > 0
        ? build(focus, config, {
            x: EDGE,
            y: EDGE,
            width: width - EDGE * 2,
            height: height - EDGE * 2,
          })
        : null,
    [build, focus, config, width, height]
  );
  const tones = useMemo(
    () => buildTones(hierarchy, { colorBy, colors, fade }),
    [hierarchy, colorBy, colors, fade]
  );

  useIsomorphicLayoutEffect(() => {
    if (!svgRef.current) {
      return;
    }
    engineRef.current = new TreemapEngine(svgRef.current);
    return () => {
      engineRef.current?.stop();
      engineRef.current = null;
      shownRef.current = null;
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    const engine = engineRef.current;
    if (!(engine && scene)) {
      return;
    }
    const previous = shownRef.current;
    const next = { scene, morphKey, playKey };
    shownRef.current = next;
    if (previous?.scene === scene && previous.playKey === playKey) {
      return;
    }
    const transition = transitionFor(previous, next, enter);
    if (transition.kind !== "cut") {
      hover.set(null);
      dim(svgRef.current, null);
      engine.outline(-1);
    }
    const heir = holdFocus(svgRef.current, scene);
    engine.show(scene, transition, {
      onSettle: heir,
      duration: reducedMotion ? 0 : animationDuration,
      stagger,
      ease: parseEasing(animationEasing),
    });
    markCells(svgRef.current, scene);
  }, [
    scene,
    playKey,
    morphKey,
    reducedMotion,
    enter,
    animationDuration,
    animationEasing,
    stagger,
    hover,
  ]);

  const pointTo = (next: TreemapPointer | null) => {
    if (next?.index !== hover.get()?.index) {
      const index = next?.index;
      dim(
        svgRef.current,
        index === undefined
          ? null
          : { hierarchy, branch: branchOf(hierarchy, focus.index, index) }
      );
      engineRef.current?.outline(index ?? -1);
      onHoverChange?.(
        index === undefined ? null : at(hierarchy.nodes, index).id
      );
    }
    hover.set(next);
  };

  // Highlights from outside. The pointer's own highlight is already there.
  const outside =
    hoveredId === null ? undefined : hierarchy.byId.get(hoveredId);
  useEffect(() => {
    if (!outside || hover.get()) {
      return;
    }
    const svg = svgRef.current;
    dim(svg, {
      hierarchy,
      branch: branchOf(hierarchy, focus.index, outside.index),
    });
    return () => {
      if (!hover.get()) {
        dim(svg, null);
      }
    };
  }, [outside, hierarchy, focus, hover]);

  // Touch has no "leave": a tap anywhere else puts the chart back.
  useEffect(() => {
    const onDown = (event: globalThis.PointerEvent) => {
      const inside = containerRef.current?.contains(event.target as Node);
      if (!inside && hover.get()) {
        dim(svgRef.current, null);
        engineRef.current?.outline(-1);
        hover.set(null);
        onHoverChange?.(null);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [hover, onHoverChange]);

  const pointAt = (index: number | null, clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    pointTo(
      index === null || !rect
        ? null
        : { index, x: clientX - rect.left, y: clientY - rect.top }
    );
  };

  const drill = (index: number) => {
    const branch = at(hierarchy.nodes, branchOf(hierarchy, focus.index, index));
    if (branch.height > 0) {
      zoomTo(branch.id);
    }
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "Escape" || event.key === "Backspace") {
      const parent = hierarchy.nodes[focus.parent];
      if (parent) {
        event.preventDefault();
        zoomTo(parent.id);
      }
      return;
    }
    const index = nodeAt(event.target);
    if (index === null || !scene) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      drill(index);
      return;
    }
    const step = ARROWS[event.key];
    if (step) {
      event.preventDefault();
      svgRef.current
        ?.querySelector<SVGGElement>(
          `[data-cell="${nextInDirection(scene, index, step)}"]`
        )
        ?.focus();
    }
  };

  const context = useMemo<TreemapContextValue>(
    () => ({
      hierarchy,
      focus,
      zoomTo,
      tones,
      config,
      format,
      formatOptions,
      prefix,
      suffix,
      patternId,
      containerRef,
      width,
      height,
      hover,
    }),
    [
      hierarchy,
      focus,
      zoomTo,
      tones,
      config,
      format,
      formatOptions,
      prefix,
      suffix,
      patternId,
      width,
      height,
      hover,
    ]
  );

  return (
    <TreemapProvider value={context}>
      <div className={cn("flex w-full flex-col", className)} style={style}>
        {layers.above}
        <div
          className="relative min-h-0 w-full flex-auto"
          ref={containerRef}
          style={{ aspectRatio }}
        >
          {/* biome-ignore lint/a11y/useSemanticElements lint/a11y/noNoninteractiveElementInteractions: SVG cannot be a fieldset; handlers are delegated from the focusable cells */}
          <svg
            aria-label={`Treemap of ${root.name}`}
            // Out of flow, so the drawing never decides the size it is drawn at.
            className="absolute inset-0 block size-full touch-manipulation select-none overflow-visible outline-none"
            onBlur={() => pointTo(null)}
            onClick={(event) => {
              const index = nodeAt(event.target);
              if (index === null) {
                return;
              }
              // First tap reads a cell, a second one on it opens the group.
              const read = hover.get()?.index === index;
              if (pointerRef.current === "touch" && !read) {
                pointAt(index, event.clientX, event.clientY);
                return;
              }
              drill(index);
            }}
            onFocus={(event) => {
              const target = event.target as Element;
              const index = nodeAt(target);
              const box = index === null ? null : scene?.bounds.get(index);
              if (index !== null && box && target.matches(":focus-visible")) {
                pointTo({
                  index,
                  x: box.x + box.width / 2,
                  y: box.y + box.height / 2,
                });
              }
            }}
            onKeyDown={onKeyDown}
            onPointerDown={(event: PointerEvent) => {
              pointerRef.current = event.pointerType;
            }}
            onPointerLeave={(event) => {
              if (event.pointerType !== "touch") {
                pointTo(null);
              }
            }}
            onPointerMove={(event) => {
              if (event.pointerType !== "touch") {
                pointAt(nodeAt(event.target), event.clientX, event.clientY);
              }
            }}
            ref={svgRef}
            role="group"
            style={{ WebkitTapHighlightColor: "transparent" }}
            tabIndex={-1}
          >
            {layers.defs.length > 0 ? <defs>{layers.defs}</defs> : null}
            {layers.groups}
            {layers.marks}
            <path
              data-hot-outline=""
              fill="none"
              pointerEvents="none"
              strokeLinejoin="round"
              strokeWidth={1.5}
              style={{ stroke: SOFT_INK }}
            />
          </svg>
          {layers.tooltips}
        </div>
      </div>
    </TreemapProvider>
  );
});

/** Squared, convex and bubble treemaps with drill-down. */
export function TreemapChart({ data, ...props }: TreemapChartProps) {
  return <TreemapChartCore {...props} data={data} />;
}

TreemapChart.displayName = "TreemapChart";

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** The cell, or the group whose name was hit. */
function nodeAt(target: EventTarget): number | null {
  const element = (target as Element).closest?.("[data-cell], [data-name]");
  const value =
    element?.getAttribute("data-cell") ?? element?.getAttribute("data-name");
  return value === null || value === undefined ? null : Number(value);
}

/** Closest cell in a direction, with sideways distance counting double. */
function nextInDirection(
  scene: Scene,
  index: number,
  [dx, dy]: readonly [number, number]
): number {
  const centre = (i: number) => {
    const box = scene.bounds.get(i);
    return box
      ? { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      : { x: 0, y: 0 };
  };
  const from = centre(index);
  let best = index;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const candidate of scene.cells.keys()) {
    const to = centre(candidate);
    const along = (to.x - from.x) * dx + (to.y - from.y) * dy;
    const across = Math.abs((to.x - from.x) * dy + (to.y - from.y) * dx);
    const score = along + across * 2;
    if (candidate !== index && along > 1 && score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

/** Names the visible cells, and makes one of them the tab stop. */
function markCells(svg: SVGSVGElement | null, scene: Scene) {
  const { hierarchy, focus, format } = scene;
  let stop = false;
  for (const cell of svg?.querySelectorAll<SVGElement>("[data-cell]") ?? []) {
    const index = Number(cell.getAttribute("data-cell"));
    const visible = scene.cells.has(index);
    const node = at(hierarchy.nodes, index);
    const parent = at(hierarchy.nodes, node.parent);
    const opens =
      visible &&
      at(hierarchy.nodes, branchOf(hierarchy, focus, index)).height > 0;
    const share = Math.round((node.value / parent.value) * 100);
    cell.setAttribute("role", opens ? "button" : "img");
    cell.setAttribute(
      "aria-label",
      `${node.name}, ${format(node.value)}, ${share}% of ${parent.name}`
    );
    cell.setAttribute("tabindex", visible && !stop ? "0" : "-1");
    cell.style.cursor = opens ? "pointer" : "";
    stop ||= visible;
  }
  for (const name of svg?.querySelectorAll<SVGElement>("[data-name]") ?? []) {
    name.style.cursor = "pointer";
  }
}

/**
 * Opening a group can remove the focused cell. The chart holds the focus until
 * the returned function hands it to that cell's closest relative.
 */
function holdFocus(svg: SVGSVGElement | null, scene: Scene) {
  const active = svg?.ownerDocument.activeElement;
  if (!(svg && active && svg.contains(active))) {
    return;
  }
  const index = nodeAt(active);
  if (index !== null && scene.cells.has(index)) {
    return;
  }
  svg.focus({ preventScroll: true });
  return () => {
    if (svg.ownerDocument.activeElement !== svg) {
      return;
    }
    const cells = [...scene.cells.keys()];
    const { hierarchy } = scene;
    const next =
      cells.find(
        (cell) =>
          index !== null &&
          (isWithin(hierarchy, cell, index) || isWithin(hierarchy, index, cell))
      ) ?? cells[0];
    svg
      .querySelector<SVGGElement>(`[data-cell="${next}"]`)
      ?.focus({ preventScroll: true });
  };
}

/** Fades everything outside one branch; null brings it all back. */
function dim(
  svg: SVGSVGElement | null,
  highlight: { hierarchy: Hierarchy; branch: number } | null
) {
  for (const node of svg?.querySelectorAll<SVGElement>(
    "[data-cell], [data-name]"
  ) ?? []) {
    const own = Number(
      node.getAttribute("data-cell") ?? node.getAttribute("data-name")
    );
    const faded =
      highlight !== null &&
      !isWithin(highlight.hierarchy, own, highlight.branch);
    node.style.transition = DIM_TRANSITION;
    node.style.opacity = faded ? DIM_OPACITY : "";
  }
}
