"use client";

import NumberFlow from "@number-flow/react";
import { memo, type ReactNode, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useNumberFlowElementReady } from "../chart-stat-flow";
import { useTreemap } from "./treemap-context";
import { at } from "./treemap-geometry";
import { pathTo } from "./treemap-hierarchy";

export interface TreemapBreadcrumbItem {
  id: string;
  label: string;
  isCurrent: boolean;
}

/** The path to the open group, for a breadcrumb of your own. */
export function useTreemapBreadcrumbItems() {
  const { hierarchy, focus, zoomTo } = useTreemap();
  const items = useMemo(
    () =>
      pathTo(hierarchy, focus).map((index): TreemapBreadcrumbItem => {
        const { id, name } = at(hierarchy.nodes, index);
        return { id, label: name, isCurrent: index === focus.index };
      }),
    [hierarchy, focus]
  );
  return { items, zoomTo };
}

export interface TreemapBreadcrumbProps {
  /** Total of the open group on the right. Default: true */
  showValue?: boolean;
  className?: string;
  /** Replaces the built-in path; see `useTreemapBreadcrumbItems`. */
  children?: ReactNode;
}

function BreadcrumbPath() {
  const { items, zoomTo } = useTreemapBreadcrumbItems();
  return (
    <ol className="flex min-w-0 flex-wrap items-center gap-x-1.5">
      {items.map((item, index) => (
        <li className="flex items-center gap-x-1.5" key={item.id}>
          {index > 0 ? (
            <span aria-hidden="true" className="text-chart-label opacity-60">
              /
            </span>
          ) : null}
          {item.isCurrent ? (
            <span aria-current="page" className="font-medium text-foreground">
              {item.label}
            </span>
          ) : (
            <button
              className="cursor-pointer text-chart-label transition-colors hover:text-foreground"
              onClick={() => zoomTo(item.id)}
              type="button"
            >
              {item.label}
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}

function BreadcrumbTotal() {
  const { focus, format, formatOptions, prefix, suffix } = useTreemap();
  const ready = useNumberFlowElementReady();
  return (
    <span className="shrink-0 text-foreground tabular-nums">
      {ready ? (
        <NumberFlow
          format={formatOptions}
          isolate
          prefix={prefix}
          suffix={suffix}
          value={focus.value}
          willChange
        />
      ) : (
        format(focus.value)
      )}
    </span>
  );
}

/** Path to the open group and its total, above the chart. */
export const TreemapBreadcrumb = memo(function TreemapBreadcrumb({
  showValue = true,
  className,
  children,
}: TreemapBreadcrumbProps) {
  return (
    <nav
      aria-label="Drill-down path"
      className={cn(
        "mb-3 flex min-h-6 items-baseline justify-between gap-4 text-sm",
        className
      )}
    >
      {children ?? <BreadcrumbPath />}
      {showValue ? <BreadcrumbTotal /> : null}
    </nav>
  );
});

TreemapBreadcrumb.displayName = "TreemapBreadcrumb";
