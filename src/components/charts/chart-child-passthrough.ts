import {
  Children,
  cloneElement,
  createElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";

/** Marker on wrapper components whose single child should inherit clip classification. */
export const CHART_CLIP_PASSTHROUGH = "__chartClipPassthrough" as const;

export function isChartClipPassthrough(type: unknown): boolean {
  return (
    typeof type === "function" &&
    (type as { [CHART_CLIP_PASSTHROUGH]?: boolean })[CHART_CLIP_PASSTHROUGH] ===
      true
  );
}

const REACT_LAZY_TYPE = Symbol.for("react.lazy");

interface LazyComponentType {
  $$typeof: symbol;
  _init: (payload: unknown) => unknown;
  _payload: unknown;
}

function isLazyComponentType(type: unknown): type is LazyComponentType {
  return (
    typeof type === "object" &&
    type !== null &&
    (type as { $$typeof?: unknown }).$$typeof === REACT_LAZY_TYPE &&
    typeof (type as { _init?: unknown })._init === "function"
  );
}

/** Throws a thenable while the module loads, as React does when it renders one. */
function initLazyElement(
  child: ReactElement,
  type: LazyComponentType
): ReactElement {
  const resolved = type._init(type._payload);
  if (
    typeof resolved !== "function" &&
    !(typeof resolved === "object" && resolved !== null)
  ) {
    return child;
  }
  // Only forward a real key: `createElement` stringifies any non-undefined
  // key, so `key: null` would become the literal key "null" on every
  // unkeyed child (duplicate-key warnings, and it defeats the index fallback
  // in `renderKeyedChartLayers`).
  return createElement(resolved as Parameters<typeof createElement>[0], {
    ...(child.props as object),
    ...(child.key == null ? {} : { key: child.key }),
  });
}

/**
 * Unwrap a `React.lazy` element type to the component it resolves to.
 *
 * Chart children written in a Server Component (e.g. MDX docs) reach the
 * client chart as lazy client references, which hide `displayName` and the
 * `__isChartMarkers` / `__isPostOverlay` flags. Without unwrapping, markers,
 * axes and grids are classified as series and end up inside the reveal clip,
 * which cuts off marker count badges above the plot.
 */
export function resolveLazyChartChild(child: ReactElement): ReactElement {
  const type: unknown = child.type;
  if (!isLazyComponentType(type)) {
    return child;
  }
  try {
    return initLazyElement(child, type);
  } catch {
    // Module still loading (lazy init throws a thenable) — keep the lazy element.
    return child;
  }
}

function hasLazyChartChild(children: ReactNode): boolean {
  let found = false;
  Children.forEach(children, (child) => {
    if (found || !isValidElement(child)) {
      return;
    }
    found =
      child.type === Fragment
        ? hasLazyChartChild((child.props as { children?: ReactNode }).children)
        : isLazyComponentType(child.type);
  });
  return found;
}

/**
 * Unwrap every lazy chart child, including inside fragments. Suspends while a
 * child's module loads, so a chart never lays out children it can't identify.
 * Returns the same `children` when none are lazy.
 */
export function resolveLazyChartChildren(children: ReactNode): ReactNode {
  if (!hasLazyChartChild(children)) {
    return children;
  }
  return Children.map(children, (child) => {
    if (!isValidElement(child)) {
      return child;
    }
    if (child.type === Fragment) {
      const { children: nested } = child.props as { children?: ReactNode };
      return createElement(
        Fragment,
        { key: child.key },
        resolveLazyChartChildren(nested)
      );
    }
    const type: unknown = child.type;
    return isLazyComponentType(type) ? initLazyElement(child, type) : child;
  });
}

/**
 * True when a (resolved) chart child is still a `React.lazy` element whose
 * module has not loaded, so its classification may change on a later render.
 */
export function isUnresolvedLazyChartChild(child: ReactElement): boolean {
  return isLazyComponentType(child.type);
}

/**
 * Unwrap visibility wrappers so `Grid` / axes stay outside the series clip.
 *
 * Use the result to classify a child only — render {@link renderableChartChild}
 * instead, or a wrapper that hides its child (Studio layer toggles) is bypassed.
 */
export function resolveChartChildElement(child: ReactElement): ReactElement {
  const element = resolveLazyChartChild(child);
  if (isChartClipPassthrough(element.type)) {
    const inner = (element.props as { children?: unknown }).children;
    if (isValidElement(inner)) {
      return resolveChartChildElement(inner);
    }
  }
  return element;
}

/**
 * Element to render for a classified chart child: lazy references resolved,
 * passthrough wrappers kept so they can still render `null` when hidden.
 */
export function renderableChartChild(child: ReactElement): ReactElement {
  return resolveLazyChartChild(child);
}

/** Walk chart children, flattening React fragments (studio often groups layers in `<>...</>`). */
export function forEachChartChild(
  children: ReactNode,
  callback: (child: ReactElement, index: number) => void
) {
  let index = 0;
  const visit = (nodes: ReactNode) => {
    Children.forEach(nodes, (child) => {
      if (!isValidElement(child)) {
        return;
      }
      if (child.type === Fragment) {
        visit((child.props as { children?: ReactNode }).children);
        return;
      }
      callback(resolveLazyChartChild(child), index);
      index += 1;
    });
  };
  visit(children);
}

const CLIP_EXCLUDED_COMPONENT_NAMES = new Set([
  "Background",
  "Grid",
  "XAxis",
  "YAxis",
  "BarXAxis",
  "BarYAxis",
  "LiveXAxis",
  "LiveYAxis",
]);

const UNDERLAY_COMPONENT_NAMES = new Set([
  "ReferenceArea",
  "BarColumnTrack",
  "Weekends",
  "Deadline",
]);

/** Markers render after the interaction overlay so they stay clickable. */
export function isPostOverlayComponent(child: ReactElement): boolean {
  const childType = child.type as {
    displayName?: string;
    name?: string;
    __isChartMarkers?: boolean;
    __isPostOverlay?: boolean;
  };

  if (childType.__isChartMarkers || childType.__isPostOverlay) {
    return true;
  }

  const componentName =
    typeof child.type === "function"
      ? childType.displayName || childType.name || ""
      : "";

  return (
    componentName === "ChartMarkers" ||
    componentName === "MarkerGroup" ||
    componentName === "ChartBrush"
  );
}

/** Renders above grid/axes but below series; excluded from grow-clip reveal. */
export function isUnderlayComponent(child: ReactElement): boolean {
  const childType = child.type as { displayName?: string; name?: string };
  const componentName =
    typeof child.type === "function"
      ? childType.displayName || childType.name || ""
      : "";
  return UNDERLAY_COMPONENT_NAMES.has(componentName);
}

/** Grid and axes stay visible during series clip reveal (e.g. loading → ready). */
export function isClipExcludedComponent(child: ReactElement): boolean {
  const childType = child.type as { displayName?: string; name?: string };
  const componentName =
    typeof child.type === "function"
      ? childType.displayName || childType.name || ""
      : "";
  return CLIP_EXCLUDED_COMPONENT_NAMES.has(componentName);
}

/** SVG layer lists from chart shells need stable keys when rendered as arrays. */
export function renderKeyedChartLayers(children: ReactElement[]) {
  return children.map((child, index) =>
    cloneElement(child, { key: child.key ?? `chart-layer-${index}` })
  );
}
